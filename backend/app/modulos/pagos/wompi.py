"""Wompi (Bancolombia): la persona paga en la página de Wompi y Clover se entera por su aviso firmado.

Su documentación: https://docs.wompi.co/docs/colombia/. Lo que hay que saber:

- La página de pago es un enlace que arma Clover: abrirla no le habla a nadie. La firma impide cambiarle el valor.
- Wompi dice cómo va un pago solo si se le da SU identificador, y ese llega con el aviso o cuando la persona vuelve
  (`servicio.volver`). Sin ninguno de los dos no hay cómo preguntar: a las 24 horas lo mira una persona.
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
from urllib.parse import urlencode, urlsplit

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import IGNORADO, Aviso, AvisoIlegible, FirmaInvalida, OrdenRechazada
from app.modulos.acceso.notificador_correo import Transporte, transporte_urllib
from app.modulos.pagos.pasarela import (
    MONEDA,
    Cobro,
    CobroAbierto,
    EstadoCobro,
    LineaReporte,
    OrdenDevolucion,
    RespuestaContracargo,
)

log = structlog.get_logger("clover.pagos")

PAGINA = "https://checkout.wompi.co/p/"
SEGUNDOS = 15.0
_ID = re.compile(r"[A-Za-z0-9-]{6,64}")
_RESULTADO = {"APPROVED": "aprobado", "DECLINED": "rechazado", "ERROR": "rechazado", "VOIDED": "rechazado"}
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
    medios = frozenset({"pse", "tarjeta", "nequi"})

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

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoCobro:
        if not referencia_pasarela:
            raise LookupError("Wompi no busca por nuestra referencia.")
        t = self._transaccion(referencia_pasarela)
        if t.get("reference") != referencia:
            raise LookupError("Esa transacción de Wompi es de otro pago.")
        resultado = _RESULTADO.get(str(t.get("status")), "pendiente")
        return EstadoCobro(
            resultado,
            _de_centavos(t.get("amount_in_cents")),
            str(t.get("currency") or ""),
            str(t["id"]),
            _MOTIVO.get(str(t.get("status"))) if resultado == "rechazado" else None,
        )

    def _transaccion(self, id_: str) -> dict[str, Any]:
        if not _ID.fullmatch(id_):
            raise LookupError("Ese no es un identificador de Wompi.")
        self.exigir_listo()
        sitio = "production" if obtener_settings().es_produccion else "sandbox"
        cabeceras = {"Authorization": f"Bearer {self._llave('wompi_llave_privada')}", "Accept": "application/json"}
        r = self._transporte("GET", f"https://{sitio}.wompi.co/v1/transactions/{id_}", cabeceras, b"", SEGUNDOS)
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
