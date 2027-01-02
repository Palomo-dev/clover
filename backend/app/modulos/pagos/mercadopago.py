"""Mercado Pago: se paga en las pantallas de Clover o, si falta algún dato, en la página de Mercado Pago. Clover se
entera por su aviso firmado o preguntando.

Su documentación: https://www.mercadopago.com.co/developers/es/docs/checkout-api-payments/overview. Lo que hay que
saber:

- Aquí solo tiene tarjeta y PSE: su API no cobra con Nequi ni con Daviplata en Colombia. Habla en pesos, no en centavos.
- La tarjeta va del teléfono a Mercado Pago, que responde un código de un solo uso. La marca, que también pide para
  cobrar, se averigua con ese código y los primeros seis números que él devuelve: el número nunca pasa por Clover.
- PSE pide la dirección completa de quien paga (con barrio y código postal), su celular y su IP. Sin todo eso no se le
  puede cobrar en Clover, y el reparto le busca otra pasarela (`servicio.formulario`).
- El aviso solo dice de qué pago habla, y su firma solo cubre ese número: qué pasó se pregunta siempre.
- Devuelve por su API, pero no avisa con nuestra referencia cómo terminó: se le pregunta (`ordenes.preguntar`).
- No hay reporte del día: el corte se arma preguntándole por cada pago que Clover conoce. Los contracargos llegan por
  aviso; la evidencia la entrega una persona.

Las llaves de prueba empiezan por `TEST-` o, en otras cuentas, por `APP_USR-`, igual que las de verdad. Por eso, antes
de la primera orden, se le pregunta a Mercado Pago de quién es la llave: en `produccion` no sirve la de un usuario de
prueba, y fuera de ella es la única que sirve. Si no se puede saber, no se cobra. **Sus términos excluyen los juegos de
azar: no se usa con dinero real sin permiso escrito** (`docs/PROVEEDORES.md`).
"""

import hashlib
import hmac
import ipaddress
import json
import re
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote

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
    Direccion,
    EstadoCobro,
    Formulario,
    LineaReporte,
    NoSeCobro,
    OrdenDevolucion,
    Pagador,
    RespuestaContracargo,
)

SITIO = "https://api.mercadopago.com"
TERMINOS = "https://www.mercadopago.com.co/ayuda/terminos-y-politicas_194"
DATOS = "https://www.mercadopago.com.co/privacidad"
SEGUNDOS = 15.0
_VIEJO = 86_400  # segundos: repite sus avisos durante horas, y repetir uno solo hace que se pregunte otra vez
_ID = re.compile(r"\d{1,20}")
_PRUEBA, _CUALQUIERA = "TEST-", "APP_USR-"
# Devuelto o reclamado antes de que Clover supiera que se cobró: esa plata ya no está, así que no hay boleto.
_RESULTADO = {
    "approved": "aprobado",
    "rejected": "rechazado",
    "cancelled": "rechazado",
    "refunded": "rechazado",
    "charged_back": "rechazado",
}
_MOTIVO = {
    "rejected": "El banco no aprobó el pago.",
    "cancelled": "Mercado Pago anuló el cobro.",
    "refunded": "Mercado Pago devolvió el cobro.",
    "charged_back": "El titular reclamó este cobro.",
}
_TARJETAS = {"credit_card", "debit_card", "prepaid_card"}
_DOCUMENTOS = {"cc": "CC", "ce": "CE"}
_TOPES_BANCOLOMBIA = (1_000, 30_000_000)  # los del botón, en su documentación
_NO_ACEPTO = {400, 401, 403, 404, 422}  # cualquier otro error deja en duda si lo hizo
_ES_DE_PRUEBA: Memoria[bool] = Memoria(4)  # huella de la llave → si es de un usuario de prueba
_MEDIOS: Memoria[list[dict[str, Any]]] = Memoria(4, segundos=3600)


def firma_aviso(id_: str, peticion: str, ts: str, secreto: str) -> str:
    """Lo que no venga en el aviso se omite, con su nombre."""
    partes = [("id", id_), ("request-id", peticion), ("ts", ts)]
    texto = "".join(f"{nombre}:{valor};" for nombre, valor in partes if valor)
    return hmac.new(secreto.encode(), texto.encode(), hashlib.sha256).hexdigest()


def _sin_centavos(valor: Any) -> int | None:
    """None si no son pesos enteros: Clover nunca redondea lo que cobró otro."""
    numero = isinstance(valor, int | float) and not isinstance(valor, bool)
    return int(valor) if numero and valor == int(valor) else None


def _lista(valor: Any) -> list[Any]:
    """Su documentación muestra un objeto donde sus bibliotecas reciben una lista."""
    return valor if isinstance(valor, list) else [valor] if isinstance(valor, dict) else []


def _es_del_medio(medio: dict[str, Any], primeros: str) -> bool:
    for reglas in _lista(medio.get("settings")):
        rango = reglas.get("bin") or {}
        si, no = rango.get("pattern"), rango.get("exclusion_pattern")
        if si and re.match(si, primeros) and not (no and re.match(no, primeros)):
            return True
    return False


class PasarelaMercadoPago:
    nombre = "mercadopago"
    real = True
    medios = frozenset({"tarjeta", "pse", "bancolombia"})

    def __init__(self, transporte: Transporte | None = None) -> None:
        self._transporte = transporte or transporte_urllib

    # ---- llaves ----

    @staticmethod
    def _llave(nombre: str) -> str:
        return getattr(obtener_settings(), f"mercadopago_{nombre}").get_secret_value().strip()

    def _huella(self) -> str:
        return hashlib.sha256(self._llave("llave_privada").encode()).hexdigest()

    def exigir_listo(self) -> None:
        """No le habla a nadie: se llama con una transacción abierta. De quién es la llave lo mira `_comprobar`."""
        produccion = obtener_settings().es_produccion
        privada, publica = self._llave("llave_privada"), self._llave("llave_publica")
        forma = _PRUEBA if privada.startswith(_PRUEBA) else _CUALQUIERA
        bien = privada.startswith(forma) and publica.startswith(forma) and self._llave("secreto_avisos")
        equivocada = produccion if forma == _PRUEBA else _ES_DE_PRUEBA.si_hay(self._huella()) is produccion
        if not bien or equivocada:
            raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)

    def _comprobar(self) -> None:
        """Ninguna orden sale sin saber si la llave cobra de verdad. Si no se puede saber, no sale."""
        self.exigir_listo()
        if self._llave("llave_privada").startswith(_PRUEBA):
            return
        try:
            _ES_DE_PRUEBA.dar(self._huella(), self._de_un_usuario_de_prueba)
        except Exception as e:
            raise ErrorClover(
                "PASARELA_NO_CONFIGURADA", "No pudimos comprobar la pasarela de pagos. Intenta de nuevo.", 503
            ) from e
        self.exigir_listo()

    def _de_un_usuario_de_prueba(self) -> bool:
        r = self._mandar("GET", "/users/me")
        etiquetas = json.loads(r.cuerpo).get("tags") if r.estado == 200 else None
        if not isinstance(etiquetas, list):
            raise ConnectionError(f"Mercado Pago respondió {r.estado} y no dijo de quién es la llave.")
        return "test_user" in etiquetas

    # ---- cobrar ----

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        """Su página (Checkout Pro), solo con el medio que la persona eligió."""
        if cobro.medio == "bancolombia":  # su documentación solo lo muestra pagando desde las pantallas de Clover
            raise OrdenRechazada("Mercado Pago cobra con Bancolombia solo desde las pantallas de Clover.")
        otros = ["ticket", "bank_transfer"] if cobro.medio == "tarjeta" else ["ticket", "credit_card", "debit_card"]
        articulo = {"title": cobro.descripcion, "quantity": 1, "unit_price": cobro.monto, "currency_id": cobro.moneda}
        cuerpo: dict[str, Any] = {
            "items": [articulo],
            "external_reference": cobro.referencia,
            "payment_methods": {"excluded_payment_types": [{"id": x} for x in otros]},
        }
        if cobro.vence:
            vence = cobro.vence.astimezone(UTC).isoformat(timespec="milliseconds")
            cuerpo |= {"expires": True, "expiration_date_to": vence}
        if cobro.volver_a:
            cuerpo["back_urls"] = dict.fromkeys(("success", "pending", "failure"), cobro.volver_a)
        r = self._pedir("POST", "/checkout/preferences", cuerpo, cobro.referencia)
        if r.estado in _NO_ACEPTO:
            raise OrdenRechazada("Mercado Pago no aceptó los datos del pago.")
        # Con las llaves `TEST-`, `init_point` abre la página que cobra de verdad: la de prueba es la otra.
        cual = "sandbox_init_point" if self._llave("llave_privada").startswith(_PRUEBA) else "init_point"
        url = self._leer(r, 200, 201).get(cual)
        if not isinstance(url, str) or not url.startswith("https://"):
            raise ValueError("Mercado Pago no dio la página de pago.")
        return CobroAbierto(url)

    # ---- cobrar en las pantallas de Clover ----

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        self._comprobar()
        if not pagador.correo or (medio == "pse" and not self._alcanza_para_pse(pagador)):
            return None
        if medio == "bancolombia" and not obtener_settings().url_api.startswith("https://"):
            return None  # a donde vuelve la persona desde el banco
        tarjeta = medio == "tarjeta"
        return Formulario(
            terminos_url=TERMINOS,
            datos_url=DATOS,
            llave_publica=self._llave("llave_publica") if tarjeta else None,
            tarjetas_url=f"{SITIO}/v1/card_tokens" if tarjeta else None,
            bancos=self._bancos() if medio == "pse" else [],
        )

    @staticmethod
    def _alcanza_para_pse(pagador: Pagador) -> bool:
        """Con sus topes de letras: lo que no cabe no se recorta, porque ya no sería la dirección de la persona."""
        d = pagador.direccion or Direccion()
        topes = [(pagador.nombres, 32), (pagador.apellidos, 32), (d.calle, 18), (d.barrio, 18), (d.ciudad, 18)]
        return bool(
            pagador.correo
            and pagador.tipo_documento in _DOCUMENTOS
            and pagador.documento
            and re.fullmatch(r"\+573\d{9}", pagador.celular or "")
            and all(0 < len(texto) <= tope for texto, tope in [*topes, (d.numero, 5), (pagador.documento, 15)])
            and len(d.codigo_postal) == 5
            and obtener_settings().url_api.startswith("https://")  # a donde avisa y a donde vuelve la persona
        )

    def cobrar(self, cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> EstadoCobro:
        cuerpo: dict[str, Any] = {
            "transaction_amount": cobro.monto,
            "description": cobro.descripcion,
            "external_reference": cobro.referencia,
            "payer": {"email": pagador.correo},
        }
        if pagador.tipo_documento in _DOCUMENTOS and pagador.documento:
            tipo = _DOCUMENTOS[pagador.tipo_documento]
            cuerpo["payer"]["identification"] = {"type": tipo, "number": pagador.documento}
        try:
            self._comprobar()
            if cobro.medio == "tarjeta":
                cuerpo |= self._con_tarjeta(cobro, datos)
            elif cobro.medio == "bancolombia":
                cuerpo |= self._con_bancolombia(cobro)
            else:
                self._con_pse(cuerpo, cobro, datos, pagador)
        except OrdenRechazada:
            raise
        except Exception as e:
            raise NoSeCobro from e
        r = self._pedir("POST", "/v1/payments", cuerpo, cobro.referencia, ensayo=cobro.medio == "pse")
        if r.estado in _NO_ACEPTO:
            raise OrdenRechazada("Mercado Pago no aceptó los datos del pago.")
        return self._estado(self._leer(r, 200, 201), cobro.referencia)

    def _con_tarjeta(self, cobro: Cobro, datos: DatosDeCobro) -> dict[str, Any]:
        """La marca sale del código, no del teléfono. Si no queda claro cuál es, no se adivina: se cobra con otra."""
        r = self._pedir("GET", f"/v1/card_tokens/{quote(datos.token or '', safe='')}")
        if r.estado in _NO_ACEPTO:
            raise OrdenRechazada("Mercado Pago no reconoce esa tarjeta.")
        primeros = str(self._leer(r).get("first_six_digits") or "")
        suyos = [
            m
            for m in self._medios()
            if m.get("payment_type_id") in _TARJETAS and m.get("status") == "active" and _es_del_medio(m, primeros)
        ]
        if not re.fullmatch(r"\d{6,8}", primeros) or len(suyos) != 1:
            raise OrdenRechazada("Mercado Pago no reconoce esa tarjeta.")
        medio = suyos[0]
        cuotas = datos.cuotas if medio["payment_type_id"] == "credit_card" else 1
        # Aprueba o rechaza de una vez: en revisión podría tardar días, y los números no esperan tanto.
        pago = {"token": datos.token, "installments": cuotas, "payment_method_id": medio["id"], "binary_mode": True}
        if "issuer_id" in (medio.get("additional_info_needed") or []):
            pago["issuer_id"] = self._emisor(medio["id"], cobro.monto, primeros)
        return pago

    def _emisor(self, medio: str, monto: int, primeros: str) -> Any:
        ruta = f"/v1/payment_methods/installments?payment_method_id={quote(medio)}&amount={monto}&bin={primeros}"
        emisores = {(x.get("issuer") or {}).get("id") for x in self._leer(self._pedir("GET", ruta))} - {None}
        if len(emisores) != 1:
            raise OrdenRechazada("Mercado Pago no dice qué banco dio esa tarjeta.")
        return emisores.pop()

    def _con_pse(self, cuerpo: dict[str, Any], cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> None:
        d, celular = pagador.direccion, (pagador.celular or "").removeprefix("+57")
        if d is None or not cobro.volver_a or not self._alcanza_para_pse(pagador):
            raise OrdenRechazada("Mercado Pago pide más datos para pagar con PSE.")
        if datos.persona != "natural":  # a una empresa le pide el NIT, y Clover solo tiene la cédula
            raise OrdenRechazada("Mercado Pago solo recibe PSE de personas naturales.")
        try:
            ip = str(ipaddress.ip_address(datos.ip or ""))
        except ValueError as e:
            raise OrdenRechazada("Mercado Pago pide la dirección IP de quien paga.") from e
        cuerpo["payer"] |= {
            "entity_type": "individual",
            "first_name": pagador.nombres,
            "last_name": pagador.apellidos,
            "phone": {"area_code": celular[:3], "number": celular[3:]},
            "address": {
                "zip_code": d.codigo_postal,
                "street_name": d.calle,
                "street_number": d.numero,
                "neighborhood": d.barrio,
                "city": d.ciudad,
                "federal_unit": d.departamento,
            },
        }
        cuerpo |= {
            "payment_method_id": "pse",
            "transaction_details": {"financial_institution": datos.banco},
            "additional_info": {"ip_address": ip},
            "callback_url": cobro.volver_a,
            "notification_url": self._avisos(),
        }

    @staticmethod
    def _avisos() -> str:
        """Manda sobre la que se pone en su panel. `source_news`: que avise firmado, y no a la manera vieja."""
        return f"{obtener_settings().url_api.rstrip('/')}/pasarela/notificaciones?source_news=webhooks"

    def _con_bancolombia(self, cobro: Cobro) -> dict[str, Any]:
        """La persona aprueba en la página de Bancolombia y vuelve, como con PSE. El pago les vence a los 12 minutos."""
        minimo, maximo = _TOPES_BANCOLOMBIA
        if not cobro.volver_a or not minimo <= cobro.monto <= maximo:
            raise OrdenRechazada("Mercado Pago no recibe ese valor con Bancolombia.")
        return {
            "payment_method_id": "boton_bancolombia",
            "point_of_interaction": {"type": "CHECKOUT"},
            "callback_url": cobro.volver_a,
            "notification_url": self._avisos(),
        }

    def _medios(self) -> list[dict[str, Any]]:
        return _MEDIOS.dar(self._huella(), lambda: self._leer(self._pedir("GET", "/v1/payment_methods")))

    def _bancos(self) -> list[dict[str, str]]:
        pse = next((m for m in self._medios() if m.get("id") == "pse"), {})
        bancos = [
            {"codigo": str(b["id"]), "nombre": str(b["description"]).strip()}
            for b in _lista(pse.get("financial_institutions"))
        ]
        if not bancos:
            raise ValueError("Mercado Pago no dio los bancos de PSE.")
        return sorted(bancos, key=lambda b: b["nombre"])

    # ---- cómo va un pago ----

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        p = self._pago(referencia_pasarela) if referencia_pasarela else self._por_referencia(referencia)
        return self._estado(p, referencia)

    @staticmethod
    def _estado(p: dict[str, Any], referencia: str) -> EstadoCobro:
        if p.get("external_reference") != referencia:
            raise LookupError("Ese pago de Mercado Pago es de otra compra.")
        estado = str(p.get("status"))
        resultado = _RESULTADO.get(estado, "pendiente")
        if resultado == "aprobado" and obtener_settings().es_produccion and p.get("live_mode") is not True:
            raise ValueError("Mercado Pago no dice que ese pago sea de verdad.")
        de_bancolombia = ((p.get("payment_method") or {}).get("data") or {}).get("external_resource_url")
        banco = (p.get("transaction_details") or {}).get("external_resource_url") or de_bancolombia
        return EstadoCobro(
            resultado,
            _sin_centavos(p.get("transaction_amount")),
            str(p.get("currency_id") or ""),
            str(p["id"]),
            _MOTIVO.get(estado) if resultado == "rechazado" else None,
            banco if isinstance(banco, str) and banco.startswith("https://") else None,
        )

    def _pago(self, id_: str) -> dict[str, Any]:
        if not _ID.fullmatch(id_):
            raise LookupError("Ese no es un identificador de Mercado Pago.")
        p = self._leer(self._pedir("GET", f"/v1/payments/{id_}"))
        if str(p.get("id")) != id_:
            raise ValueError("Mercado Pago respondió otra cosa.")
        return p

    def _por_referencia(self, referencia: str) -> dict[str, Any]:
        """Con una referencia puede haber varios intentos: manda el que cobró, y si no, el que sigue en curso."""
        ruta = "/v1/payments/search?sort=date_created&criteria=desc&external_reference="
        hallados = self._leer(self._pedir("GET", ruta + quote(referencia, safe="")))["results"]
        suyos = [p for p in hallados if p.get("external_reference") == referencia]
        if not suyos:
            raise CobroDesconocido("Mercado Pago no tiene un cobro con esa referencia.")
        orden = {"aprobado": 0, "pendiente": 1, "rechazado": 2}
        return min(suyos, key=lambda p: orden[_RESULTADO.get(str(p.get("status")), "pendiente")])

    # ---- la red ----

    def _pedir(
        self,
        metodo: str,
        ruta: str,
        cuerpo: dict[str, Any] | None = None,
        repetible: str | None = None,
        ensayo: bool = False,
    ) -> Respuesta:
        """`repetible`: nuestra referencia; con ella, la misma orden dos veces se hace una. `ensayo`: así pide los PSE
        de prueba."""
        self._comprobar()
        extra = {"X-Idempotency-Key": repetible} if repetible else {}
        if ensayo and not obtener_settings().es_produccion:
            extra["x-test-token"] = "true"
        return self._mandar(metodo, ruta, cuerpo, extra)

    def _mandar(
        self, metodo: str, ruta: str, cuerpo: dict[str, Any] | None = None, extra: dict[str, str] | None = None
    ) -> Respuesta:
        cabeceras = {"Accept": "application/json", "Authorization": f"Bearer {self._llave('llave_privada')}"}
        cabeceras |= extra or {}
        if cuerpo is not None:
            cabeceras["Content-Type"] = "application/json"
        crudo = b"" if cuerpo is None else json.dumps(cuerpo).encode()
        return self._transporte(metodo, f"{SITIO}{ruta}", cabeceras, crudo, SEGUNDOS)

    @staticmethod
    def _leer(r: Respuesta, *buenas: int) -> Any:
        if r.estado not in (buenas or (200,)):
            raise ConnectionError(f"Mercado Pago respondió {r.estado}.")
        return json.loads(r.cuerpo)

    # ---- avisos ----

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        aviso, id_ = self._firmado(cuerpo, cabeceras)
        tipo = aviso.get("type")
        if tipo not in ("payment", "topic_chargebacks_wh"):
            return Aviso(f"{tipo}-{id_}"[:120], IGNORADO)
        if not _ID.fullmatch(id_):
            raise AvisoIlegible
        try:
            return self._de_un_pago(id_) if tipo == "payment" else self._contracargo(id_, aviso["data"])
        except (OSError, ValueError, KeyError) as e:  # lo repite en unos minutos
            raise ErrorClover("PASARELA_NO_RESPONDE", "No pudimos preguntar por ese pago.", 503) from e

    def _firmado(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> tuple[dict[str, Any], str]:
        """El aviso y el identificador que firmó. Nada más del cuerpo viene firmado."""
        secreto = self._llave("secreto_avisos")
        try:
            aviso = json.loads(cuerpo)
            id_ = str(aviso["data"]["id"])
            firma = dict(x.strip().split("=", 1) for x in str(cabeceras.get("x-signature") or "").split(","))
            ts, dice = firma["ts"], firma["v1"]
            hace = time.time() - int(ts) / (1000 if len(ts) > 11 else 1)  # lo manda en segundos o en milésimas
        except (ValueError, KeyError, TypeError, AttributeError) as e:  # ni siquiera tiene la forma de los suyos
            raise FirmaInvalida from e
        buena = firma_aviso(id_, str(cabeceras.get("x-request-id") or ""), ts, secreto)
        if not secreto or not hmac.compare_digest(buena.encode(), dice.lower().encode()) or abs(hace) > _VIEJO:
            raise FirmaInvalida
        return aviso, id_

    def _de_un_pago(self, id_: str) -> Aviso:
        p = self._pago(id_)
        estado, referencia = str(p.get("status")), str(p.get("external_reference") or "")
        # No numera lo que pasó: un aviso por cada estado del pago. Lo devuelto y lo reclamado tienen su propio camino.
        evento = f"{id_}-{estado}"[:120]
        if estado not in ("approved", "rejected", "cancelled") or not referencia.startswith("PG-"):
            return Aviso(evento, IGNORADO)
        dice = self._estado(p, referencia)
        datos = {
            "referencia": referencia,
            "resultado": dice.resultado,
            "monto": dice.monto,
            "moneda": dice.moneda,
            "referencia_pasarela": dice.referencia_pasarela,
            "motivo": dice.motivo,
        }
        return Aviso(evento, "pago", datos)

    def _contracargo(self, id_: str, datos: dict[str, Any]) -> Aviso:
        """Solo que llegó: cómo termina lo anota una persona. El pago tiene que figurar reclamado en Mercado Pago."""
        evento = f"contracargo-{id_}"
        p = self._pago(str(datos.get("payment_id") or ""))
        referencia = str(p.get("external_reference") or "")
        if p.get("status") != "charged_back" or not referencia.startswith("PG-"):
            return Aviso(f"{evento}-{p.get('status')}"[:120], IGNORADO)
        reclamo = self._leer(self._pedir("GET", f"/v1/chargebacks/{id_}"))
        monto = _sin_centavos(reclamo.get("amount"))
        return Aviso(
            evento, "contracargo", {"referencia_contracargo": id_, "pago_referencia": referencia, "monto": monto}
        )

    # ---- devolver ----

    def devolver(self, orden: OrdenDevolucion) -> str:
        suyo = orden.pago_referencia_pasarela
        if not suyo or not orden.pago_referencia:
            raise OrdenRechazada("Ese pago no tiene el número de Mercado Pago: hay que devolverlo desde su panel.")
        p = self._pago(suyo)
        if p.get("external_reference") != orden.pago_referencia:
            raise OrdenRechazada("Ese pago de Mercado Pago es de otra compra.")
        # Sin valor devuelve todo lo que cobró; con él, una parte.
        cuerpo = {} if _sin_centavos(p.get("transaction_amount")) == orden.valor else {"amount": orden.valor}
        r = self._pedir("POST", f"/v1/payments/{suyo}/refunds", cuerpo, orden.referencia)
        if r.estado in _NO_ACEPTO - {401, 403}:
            if p.get("transaction_amount_refunded"):  # pudo ser esta misma, en un intento que no se alcanzó a anotar
                raise ConnectionError("Mercado Pago ya devolvió algo de ese pago: hay que mirarlo.")
            raise OrdenRechazada("Mercado Pago no aceptó la devolución.")
        dicho = self._leer(r, 200, 201)
        if dicho.get("status") in ("rejected", "cancelled"):
            raise OrdenRechazada("Mercado Pago no pudo devolver el pago.")
        if _sin_centavos(dicho.get("amount")) != orden.valor:
            raise ValueError("Mercado Pago dice que devolvió otro valor.")
        return str(dicho["id"])

    def consultar_devolucion(self, orden: OrdenDevolucion, suya: str) -> str:
        pago = orden.pago_referencia_pasarela or ""
        if not _ID.fullmatch(pago) or not _ID.fullmatch(suya):
            raise LookupError("Ese no es un identificador de Mercado Pago.")
        dice = self._leer(self._pedir("GET", f"/v1/payments/{pago}/refunds/{suya}"))
        if str(dice.get("id")) != suya or _sin_centavos(dice.get("amount")) != orden.valor:
            raise ValueError("Mercado Pago respondió otra cosa.")
        finales = {"approved": "hecha", "rejected": "fallida", "cancelled": "fallida"}
        return finales.get(str(dice.get("status")), "pendiente")

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        raise OrdenRechazada("Mercado Pago no recibe la evidencia desde Clover. Envíasela desde su panel.")

    def leer_reporte(self, db: Session, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
        """Pregunta por cada pago que Clover dio por cobrado en ese lapso. Con uno que no responda, no hay reporte."""
        from app.modulos.pagos.modelos import EstadoPago, Pago

        en_devolucion = [EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO]
        cobrados = select(Pago.referencia, Pago.referencia_pasarela, Pago.resuelto_en, Pago.estado).where(
            Pago.pasarela == self.nombre,
            Pago.estado.in_([EstadoPago.APROBADO, *en_devolucion]),
            Pago.referencia_pasarela.is_not(None),
            Pago.resuelto_en < hasta,
            *([Pago.resuelto_en >= desde] if desde else []),
        )
        lineas = []
        for referencia, suya, cuando, estado in db.execute(cobrados.order_by(Pago.resuelto_en)).all():
            p = self._pago(suya)
            # Uno devuelto solo cuenta como cobrado si Clover lo devolvió: si no, sale como diferencia en el corte.
            cobro = {"approved", "in_mediation", "charged_back"} | ({"refunded"} if estado in en_devolucion else set())
            if p.get("status") not in cobro:
                continue
            monto = _sin_centavos(p.get("transaction_amount"))
            if monto is None:
                raise ValueError("Mercado Pago no dice cuánto cobró.")
            moneda = str(p.get("currency_id") or MONEDA)
            lineas.append(LineaReporte("cobro", referencia, suya, monto, cuando, moneda=moneda))
        return lineas
