"""Wompi (Bancolombia): se paga en las pantallas de Clover o, si falta algún dato, en la página de Wompi. Clover se
entera por su aviso firmado o preguntando.

Su documentación: https://docs.wompi.co/docs/colombia/. Lo que hay que saber:

- La página de pago es un enlace que arma Clover: abrirla no le habla a nadie. La firma impide cambiarle el valor.
- En las pantallas de Clover: la tarjeta va del teléfono a Wompi, que responde un código de un solo uso; Nequi le manda
  la aprobación al celular; PSE siempre pasa por la página del banco; Daviplata le manda un código por mensaje de
  texto al celular de esa cédula, y Clover se lo entrega a Wompi (`revisar_codigo`). Cada cobro
  lleva la aceptación de los términos y del uso de datos, que Wompi da para una sola vez.
- Un pago se pregunta por SU identificador, que llega con el aviso, al cobrar o cuando la persona vuelve
  (`servicio.volver`), o por nuestra referencia mientras no lo haya.
- No devuelve por su API (solo anula tarjetas, completas): la devolución queda «fallida» y la hace una persona.
- Tampoco entrega un reporte del día ni recibe evidencias de contracargos por su API. El corte se arma preguntándole
  por cada pago que Clover conoce: descubre un valor distinto, no un cobro que Clover nunca supo.

Las llaves de pruebas (`_test_`) no cobran. En `produccion` solo sirven las de verdad (`_prod_`), y fuera de ella solo
las de pruebas. **Su reglamento prohíbe los juegos de azar: no se usa con dinero real sin permiso escrito**
(`docs/PROVEEDORES.md`).
"""

import hashlib
import hmac
import json
import re
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote, urlencode, urlsplit

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import IGNORADO, Aviso, AvisoIlegible, FirmaInvalida, OrdenRechazada
from app.core.memoria import Memoria
from app.modulos.acceso.notificador_correo import Respuesta, Transporte, transporte_urllib
from app.modulos.pagos.pasarela import (
    MONEDA,
    Cobro,
    CobroAbierto,
    CobroDesconocido,
    DatosDeCobro,
    EstadoCobro,
    Formulario,
    LineaReporte,
    NoSeCobro,
    OrdenDevolucion,
    Pagador,
    RespuestaCodigo,
    RespuestaContracargo,
)

log = structlog.get_logger("clover.pagos")

PAGINA = "https://checkout.wompi.co/p/"
SEGUNDOS = 15.0
_ID = re.compile(r"[A-Za-z0-9-]{6,64}")
_RESULTADO = {"APPROVED": "aprobado", "DECLINED": "rechazado", "ERROR": "rechazado", "VOIDED": "rechazado"}
# Con una referencia puede haber varios intentos: manda el que cobró, y si no, el que sigue en curso.
_ORDEN = {"APPROVED": 0, "PENDING": 1}
_ENLACES: Memoria[dict[str, Any]] = Memoria(4, segundos=600)
_BANCOS: Memoria[list[dict[str, str]]] = Memoria(4, segundos=3600)
_MOTIVO = {"DECLINED": "El banco no aprobó el pago.", "VOIDED": "Wompi anuló el cobro."}
_LLAVES = {  # ajuste → cómo empieza la llave
    "wompi_llave_publica": "pub_{}_",
    "wompi_llave_privada": "prv_{}_",
    "wompi_secreto_eventos": "{}_events_",
    "wompi_secreto_integridad": "{}_integrity_",
}


def _acepta(direccion: str) -> bool:
    """El cortafuegos de Wompi responde 403 a toda la página si la dirección de regreso es una IP o localhost."""
    sitio = urlsplit(direccion).hostname or ""
    return bool(sitio) and sitio != "localhost" and ":" not in sitio and not sitio.replace(".", "").isdigit()


def firma_integridad(referencia: str, centavos: int, moneda: str, secreto: str, vence: str = "") -> str:
    return hashlib.sha256(f"{referencia}{centavos}{moneda}{vence}{secreto}".encode()).hexdigest()


def firma_aviso(aviso: dict[str, Any], secreto: str) -> str:
    """Los datos que el mismo aviso dice que firmó, en su orden, más la hora y el secreto."""
    partes = []
    for ruta in aviso["signature"]["properties"]:
        valor: Any = aviso["data"]
        for paso in ruta.split("."):
            valor = valor[paso]
        partes.append(str(valor))
    return hashlib.sha256(f"{''.join(partes)}{aviso['timestamp']}{secreto}".encode()).hexdigest()


def _de_centavos(centavos: Any) -> int | None:
    """None si no son pesos enteros: Clover nunca redondea lo que cobró otro."""
    entero = isinstance(centavos, int) and not isinstance(centavos, bool)
    return centavos // 100 if entero and centavos % 100 == 0 else None


class PasarelaWompi:
    nombre = "wompi"
    real = True
    medios = frozenset({"pse", "tarjeta", "nequi", "daviplata"})

    def __init__(self, transporte: Transporte | None = None) -> None:
        self._transporte = transporte or transporte_urllib

    # ---- llaves ----

    @staticmethod
    def _llave(nombre: str) -> str:
        return getattr(obtener_settings(), nombre).get_secret_value().strip()

    def exigir_listo(self) -> None:
        ambiente = "prod" if obtener_settings().es_produccion else "test"
        if not all(self._llave(n).startswith(inicio.format(ambiente)) for n, inicio in _LLAVES.items()):
            raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)

    # ---- cobrar ----

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        self.exigir_listo()
        centavos = cobro.monto * 100
        vence = f"{cobro.vence.astimezone(UTC):%Y-%m-%dT%H:%M:%S}.000Z" if cobro.vence else ""
        datos = {
            "public-key": self._llave("wompi_llave_publica"),
            "currency": cobro.moneda,
            "amount-in-cents": centavos,
            "reference": cobro.referencia,
            "signature:integrity": firma_integridad(
                cobro.referencia, centavos, cobro.moneda, self._llave("wompi_secreto_integridad"), vence
            ),
        }
        if vence:
            datos["expiration-time"] = vence
        if cobro.volver_a and _acepta(cobro.volver_a):
            datos["redirect-url"] = cobro.volver_a
        elif cobro.volver_a:  # sin vuelta la página al menos abre; el pago se confirma con el aviso
            log.warning("wompi_sin_vuelta", motivo="CLOVER_URL_API necesita un nombre, no una IP ni localhost")
        return CobroAbierto(f"{PAGINA}?{urlencode(datos)}")

    # ---- cobrar en las pantallas de Clover ----

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        self.exigir_listo()
        if not self._alcanza(medio, pagador):
            return None
        llave = self._llave("wompi_llave_publica")
        enlaces = _ENLACES.dar(llave, self._comercio)
        return Formulario(
            terminos_url=enlaces["presigned_acceptance"]["permalink"],
            datos_url=enlaces["presigned_personal_data_auth"]["permalink"],
            llave_publica=llave if medio == "tarjeta" else None,
            tarjetas_url=f"{self._sitio()}/tokens/cards" if medio == "tarjeta" else None,
            bancos=_BANCOS.dar(llave, self._bancos) if medio == "pse" else [],
            documento=f"C.C. *{(pagador.documento or '')[-4:]}" if medio == "daviplata" else None,
        )

    @staticmethod
    def _alcanza(medio: str, pagador: Pagador) -> bool:
        """Wompi pide el correo para cobrar, en Daviplata además la cédula, y en PSE también el celular. Sin ellos se
        paga en su página, que los pregunta."""
        if not pagador.correo:
            return False
        cedula = bool(pagador.tipo_documento == "cc" and pagador.documento)
        return {"daviplata": cedula, "pse": bool(cedula and pagador.celular and pagador.nombre)}.get(medio, True)

    def cobrar(self, cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> EstadoCobro:
        self.exigir_listo()
        centavos = cobro.monto * 100
        cuerpo: dict[str, Any] = {
            "amount_in_cents": centavos,
            "currency": cobro.moneda,
            "reference": cobro.referencia,
            "customer_email": pagador.correo,
            "signature": firma_integridad(
                cobro.referencia, centavos, cobro.moneda, self._llave("wompi_secreto_integridad")
            ),
            "payment_method": self._medio(cobro, datos, pagador),
        }
        if cobro.medio == "pse":
            celular = (pagador.celular or "").lstrip("+")
            cuerpo["customer_data"] = {"phone_number": celular, "full_name": pagador.nombre}
            if cobro.volver_a and _acepta(cobro.volver_a):
                cuerpo["redirect_url"] = cobro.volver_a
        try:
            comercio = self._comercio()  # la aceptación sirve para un solo cobro
            cuerpo["acceptance_token"] = comercio["presigned_acceptance"]["acceptance_token"]
            cuerpo["accept_personal_auth"] = comercio["presigned_personal_data_auth"]["acceptance_token"]
        except Exception as e:
            raise NoSeCobro from e
        r = self._red("POST", "/transactions", "wompi_llave_privada", cuerpo)
        if 400 <= r.estado < 500 and r.estado not in (408, 409, 429):
            raise OrdenRechazada("Wompi no aceptó los datos del pago.")
        if r.estado not in (200, 201):
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        return self._estado(json.loads(r.cuerpo)["data"], cobro.referencia)

    @staticmethod
    def _medio(cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> dict[str, Any]:
        if cobro.medio == "tarjeta":
            return {"type": "CARD", "token": datos.token, "installments": datos.cuotas}
        if cobro.medio == "nequi":
            return {"type": "NEQUI", "phone_number": datos.celular}
        if cobro.medio == "daviplata":
            return {
                "type": "DAVIPLATA",
                "user_legal_id_type": "CC",
                "user_legal_id": pagador.documento,
                "payment_description": cobro.descripcion[:30],
            }
        return {
            "type": "PSE",
            "user_type": 1 if datos.persona == "juridica" else 0,
            "user_legal_id_type": "CC",
            "user_legal_id": pagador.documento,
            "financial_institution_code": datos.banco,
            "payment_description": cobro.descripcion[:30],
        }

    def _comercio(self) -> dict[str, Any]:
        r = self._red("GET", f"/merchants/{self._llave('wompi_llave_publica')}")
        if r.estado != 200:
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        return json.loads(r.cuerpo)["data"]

    def _bancos(self) -> list[dict[str, str]]:
        r = self._red("GET", "/pse/financial_institutions", "wompi_llave_publica")
        if r.estado != 200:
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        bancos = [
            {"codigo": str(b["financial_institution_code"]), "nombre": str(b["financial_institution_name"]).strip()}
            for b in json.loads(r.cuerpo)["data"]
        ]
        return [b for b in bancos if b["codigo"] != "0"]  # el 0 es «Seleccione su banco»

    # ---- el código de Daviplata ----

    def revisar_codigo(
        self, referencia: str, referencia_pasarela: str | None, codigo: str, llave: str | None
    ) -> RespuestaCodigo:
        servicios = self._servicios_del_codigo(referencia, referencia_pasarela)
        if servicios is None:
            return RespuestaCodigo(recibido=True)  # ya se resolvió
        r = self._con_codigo(servicios["code_otp_validate"], llave or servicios["token"], {"code": codigo})
        if r.estado == 401:  # se acabó el tiempo de ese código
            return RespuestaCodigo(recibido=False, agotado=True)
        if r.estado == 404:  # así responde cuando la transacción ya terminó
            return RespuestaCodigo(recibido=True)
        if r.estado not in (200, 422):
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        datos = json.loads(r.cuerpo).get("data") or {}
        t = datos.get("transaction") or {}
        if str(t.get("status") or datos.get("status")) != "PENDING" or (t.get("steps") or {}).get("ConfirmIntention"):
            return RespuestaCodigo(recibido=True)
        if r.estado == 422:
            return RespuestaCodigo(recibido=False, agotado=True)
        va = datos.get("attempts") or {}
        tope, llevan = va.get("limitValidateCode"), va.get("currentValidateCode")
        quedan = max(0, tope - llevan) if isinstance(tope, int) and isinstance(llevan, int) else None
        return RespuestaCodigo(recibido=False, quedan=quedan)

    def otro_codigo(self, referencia: str, referencia_pasarela: str | None, llave: str | None) -> str | None:
        servicios = self._servicios_del_codigo(referencia, referencia_pasarela)
        if servicios is None:
            return None
        r = self._con_codigo(servicios["code_otp_send"], llave or servicios["token"], {})
        if 400 <= r.estado < 500 and r.estado not in (408, 429):
            return None
        if r.estado != 200:
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        nueva = ((json.loads(r.cuerpo).get("data") or {}).get("authorization") or {}).get("access_token")
        return str(nueva or llave or servicios["token"])

    def _servicios_del_codigo(self, referencia: str, suya: str | None) -> dict[str, str] | None:
        """Las direcciones y la llave de ESE cobro. None si ya no está pendiente."""
        t = self._transaccion(suya) if suya else self._por_referencia(referencia)
        if self._estado(t, referencia).resultado != "pendiente":
            return None
        servicios = ((t.get("payment_method") or {}).get("extra") or {}).get("url_services")
        if not isinstance(servicios, dict):  # las da un momento después de crear el cobro
            raise ConnectionError("Wompi todavía no dice cómo entregar el código.")
        return servicios

    def _con_codigo(self, direccion: str, llave: str, cuerpo: dict[str, Any]) -> Respuesta:
        sitio = urlsplit(direccion)
        if sitio.scheme != "https" or not (sitio.hostname or "").endswith(".wompi.co"):
            raise ValueError("Esa dirección no es de Wompi.")
        cabeceras = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {llave}",
        }
        return self._transporte("POST", direccion, cabeceras, json.dumps(cuerpo).encode(), SEGUNDOS)

    # ---- cómo va un pago ----

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        t = self._transaccion(referencia_pasarela) if referencia_pasarela else self._por_referencia(referencia)
        return self._estado(t, referencia)

    @staticmethod
    def _estado(t: dict[str, Any], referencia: str) -> EstadoCobro:
        if t.get("reference") != referencia:
            raise LookupError("Esa transacción de Wompi es de otro pago.")
        resultado = _RESULTADO.get(str(t.get("status")), "pendiente")
        banco = ((t.get("payment_method") or {}).get("extra") or {}).get("async_payment_url")
        return EstadoCobro(
            resultado,
            _de_centavos(t.get("amount_in_cents")),
            str(t.get("currency") or ""),
            str(t["id"]),
            _MOTIVO.get(str(t.get("status"))) if resultado == "rechazado" else None,
            banco if isinstance(banco, str) and banco.startswith("https://") else None,
        )

    @staticmethod
    def _sitio() -> str:
        return f"https://{'production' if obtener_settings().es_produccion else 'sandbox'}.wompi.co/v1"

    def _red(self, metodo: str, ruta: str, llave: str | None = None, cuerpo: dict[str, Any] | None = None) -> Respuesta:
        cabeceras = {"Accept": "application/json"}
        if llave:
            cabeceras["Authorization"] = f"Bearer {self._llave(llave)}"
        if cuerpo is not None:
            cabeceras["Content-Type"] = "application/json"
        crudo = b"" if cuerpo is None else json.dumps(cuerpo).encode()
        return self._transporte(metodo, f"{self._sitio()}{ruta}", cabeceras, crudo, SEGUNDOS)

    def _por_referencia(self, referencia: str) -> dict[str, Any]:
        self.exigir_listo()
        r = self._red("GET", f"/transactions?reference={quote(referencia, safe='')}", "wompi_llave_privada")
        if r.estado != 200:
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        suyas = [t for t in json.loads(r.cuerpo)["data"] if t.get("reference") == referencia]
        if not suyas:
            raise CobroDesconocido("Wompi no tiene un cobro con esa referencia.")
        return min(suyas, key=lambda t: _ORDEN.get(str(t.get("status")), 2))

    def _transaccion(self, id_: str) -> dict[str, Any]:
        if not _ID.fullmatch(id_):
            raise LookupError("Ese no es un identificador de Wompi.")
        self.exigir_listo()
        r = self._red("GET", f"/transactions/{id_}", "wompi_llave_privada")
        if r.estado != 200:
            raise ConnectionError(f"Wompi respondió {r.estado}.")
        datos = json.loads(r.cuerpo)["data"]
        if not isinstance(datos, dict) or datos.get("id") != id_:
            raise ValueError("Wompi respondió otra cosa.")
        return datos

    # ---- avisos ----

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        secreto = self._llave("wompi_secreto_eventos")
        try:
            aviso = json.loads(cuerpo)
            dice, firma = str(aviso["signature"]["checksum"]), firma_aviso(aviso, secreto)
        except (ValueError, KeyError, TypeError, AttributeError) as e:  # ni siquiera tiene la forma de los suyos
            raise FirmaInvalida from e
        en_cabecera = str(cabeceras.get("x-event-checksum") or "")
        buenas = [hmac.compare_digest(firma.encode(), x.lower().encode()) for x in (dice, en_cabecera)]
        if not secreto or not all(buenas):
            raise FirmaInvalida
        t = (aviso.get("data") or {}).get("transaction") if aviso.get("event") == "transaction.updated" else None
        if not isinstance(t, dict):
            return Aviso(f"{aviso['timestamp']}-{firma[:24]}", IGNORADO)
        firmados = set(aviso["signature"]["properties"])
        if not {"transaction.id", "transaction.status", "transaction.amount_in_cents"} <= firmados:
            raise FirmaInvalida  # lo que decide el pago tiene que venir firmado
        id_, estado, referencia = str(t.get("id") or ""), str(t.get("status")), str(t.get("reference") or "")
        if not _ID.fullmatch(id_):
            raise AvisoIlegible
        # Wompi no numera sus avisos: uno por cada estado de la transacción.
        evento, resultado = f"{id_}-{estado}"[:120], _RESULTADO.get(estado)
        if resultado is None or not referencia.startswith("PG-"):
            return Aviso(evento, IGNORADO)
        datos = {
            "referencia": referencia,
            "resultado": resultado,
            "monto": _de_centavos(t.get("amount_in_cents")),
            "moneda": str(t.get("currency") or ""),
            "referencia_pasarela": id_,
            "motivo": _MOTIVO.get(estado) if resultado == "rechazado" else None,
        }
        return Aviso(evento, "pago", datos)

    # ---- lo que Wompi no hace por su API ----

    def devolver(self, orden: OrdenDevolucion) -> str:
        raise OrdenRechazada("Wompi no recibe devoluciones desde Clover: hay que pedírsela a Wompi.")

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        raise OrdenRechazada("Wompi no recibe la evidencia desde Clover. Envíasela por donde te avisó.")

    def leer_reporte(self, db: Session, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
        """Pregunta por cada pago que Clover dio por cobrado en ese lapso. Con uno que no responda, no hay reporte."""
        from app.modulos.pagos.modelos import EstadoPago, Pago

        cobrados = select(Pago.referencia, Pago.referencia_pasarela, Pago.resuelto_en).where(
            Pago.pasarela == self.nombre,
            Pago.estado.in_([EstadoPago.APROBADO, EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO]),
            Pago.referencia_pasarela.is_not(None),
            Pago.resuelto_en < hasta,
            *([Pago.resuelto_en >= desde] if desde else []),
        )
        lineas = []
        for referencia, suya, cuando in db.execute(cobrados.order_by(Pago.resuelto_en)).all():
            t = self._transaccion(suya)
            monto = _de_centavos(t.get("amount_in_cents"))
            if t.get("status") != "APPROVED":
                continue  # Clover lo tiene cobrado y Wompi no: sale como diferencia en el corte
            if monto is None:
                raise ValueError("Wompi no dice cuánto cobró.")
            moneda = str(t.get("currency") or MONEDA)
            lineas.append(LineaReporte("cobro", referencia, suya, monto, cuando, moneda=moneda))
        return lineas
