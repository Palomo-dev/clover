"""Adaptadores de proveedores externos del módulo. En local y ensayo son simulados; en producción fallan con un
error claro (503) hasta que haya un proveedor contratado.

    identidad_ganador() -> IdentidadGanador    verifica cédula + selfie del ganador contra el titular del boleto
    banco() -> Banco                           transfiere el desembolso a la cuenta del rifador
    pasarela() -> PasarelaDinero               devuelve un pago al mismo medio y entrega el corte del día

Los resultados del banco y de la pasarela NUNCA llegan en la respuesta de la orden: llegan después por un aviso
firmado (HMAC) a `/dinero/avisos/banco` o `/dinero/avisos/pasarela`, que es idempotente.
El backend nunca ve datos de tarjeta. Las fotos de la cédula y el rostro solo las abre el comparador propio (módulo
`identidad`), en memoria y dentro de este servidor.
"""

import json
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.seguridad import codigo_alfanumerico, firmar
from app.modulos.identidad.comparar import Fotos

# ---- Identidad del ganador ---------------------------------------------------------------------------

ESCENARIOS_IDENTIDAD = ("aprobada", "en_revision", "rechazada", "no_coincide")

# Motivos de rechazo de C13 (lista `rechazo_ganador`) y la foto que hay que repetir.
FOTO_POR_MOTIVO = {
    "respaldo_borroso": "cedula_reverso",
    "frente_borroso": "cedula_frente",
    "cedula_no_coincide": "cedula_frente",
    "selfie_no_coincide": "selfie",
    "foto_de_pantalla": "selfie",
    "prueba_de_vida": "selfie",
}


@dataclass(frozen=True)
class SolicitudIdentidad:
    cedula_frente_ref: str
    cedula_reverso_ref: str
    selfie_ref: str
    documento_titular: str | None  # documento del titular del boleto (para comparar; no sale del servidor)
    escenario: str | None = None  # solo el simulado
    motivo_codigo: str | None = None
    fotos: Fotos | None = field(default=None, repr=False)  # solo si el proveedor las pide


@dataclass(frozen=True)
class RespuestaIdentidad:
    resultado: str  # aprobada | en_revision | rechazada
    referencia: str
    documento_coincide: bool | None
    documento_ultimos4: str | None
    mayor_de_edad: bool | None
    motivo_codigo: str | None = None
    datos: dict[str, Any] = field(default_factory=dict)


class IdentidadGanador(Protocol):
    nombre: str
    pide_fotos: bool

    def verificar(self, solicitud: SolicitudIdentidad) -> RespuestaIdentidad: ...


class IdentidadGanadorPropia:
    """Lee la cédula, compara el número con el del titular y el rostro con el de la cédula, aquí mismo."""

    nombre = "propio"
    pide_fotos = True

    def verificar(self, s: SolicitudIdentidad) -> RespuestaIdentidad:
        from app.modulos.identidad import comparar

        assert s.fotos is not None  # quien llama las junta cuando `pide_fotos`
        hoy = reloj.hoy_bogota()
        r = comparar.verificar(s.fotos, s.documento_titular, hoy)
        nacio = r.cedula.nacimiento
        # Sin documento del titular con qué comparar, la aprueba una persona.
        resultado = "en_revision" if r.resultado == "aprobada" and r.numero_coincide is None else r.resultado
        return RespuestaIdentidad(
            resultado,
            f"IDG-{codigo_alfanumerico(12)}",
            r.numero_coincide,
            r.cedula.numero[-4:],
            (hoy.year - nacio.year - ((hoy.month, hoy.day) < (nacio.month, nacio.day))) >= 18 if nacio else None,
            r.motivo,
            {"rostro_pb": r.rostro_pb, "vida_pb": r.vida_pb, "documento_pb": r.cedula.documento_pb},
        )


class IdentidadGanadorSimulada:
    """Responde según el escenario (por omisión, aprobada). «no_coincide» rechaza por documento distinto."""

    nombre = "simulado"
    pide_fotos = False

    def verificar(self, s: SolicitudIdentidad) -> RespuestaIdentidad:
        ref = f"IDG-SIM-{codigo_alfanumerico(12)}"
        ultimos4 = (s.documento_titular or "")[-4:] or None
        escenario = s.escenario or "aprobada"
        if escenario not in ESCENARIOS_IDENTIDAD:
            raise ErrorClover("ESCENARIO_INVALIDO", "Ese escenario del proveedor simulado no existe.", 422)
        if escenario == "no_coincide":
            return RespuestaIdentidad("rechazada", ref, False, None, True, "cedula_no_coincide")
        if escenario == "rechazada":
            return RespuestaIdentidad("rechazada", ref, True, ultimos4, True, s.motivo_codigo or "selfie_no_coincide")
        if escenario == "en_revision":
            return RespuestaIdentidad("en_revision", ref, True, ultimos4, True)
        return RespuestaIdentidad("aprobada", ref, True, ultimos4, True)


class IdentidadGanadorNoConfigurada:
    nombre = "no_configurado"
    pide_fotos = False

    def verificar(self, s: SolicitudIdentidad) -> RespuestaIdentidad:
        raise ErrorClover(
            "PROVEEDOR_IDENTIDAD_NO_CONFIGURADO",
            "La verificación de identidad todavía no está disponible. Falta contratar el proveedor de identidad.",
            503,
        )


def identidad_ganador() -> IdentidadGanador:
    """`CLOVER_IDENTIDAD`: `propio` (por omisión), `simulado` (solo pruebas) o `proveedor` (sin contratar)."""
    s = obtener_settings()
    if s.identidad == "propio":
        return IdentidadGanadorPropia()
    if s.es_produccion or s.identidad == "proveedor":
        return IdentidadGanadorNoConfigurada()
    return IdentidadGanadorSimulada()


# ---- Órdenes de dinero ------------------------------------------------------------------------------


class OrdenRechazada(Exception):
    """El proveedor CONFIRMÓ que no va a pagar esta orden. Cualquier otro error significa «no se sabe»: la orden se
    repite con la misma referencia, y el proveedor debe reconocerla y no pagar dos veces."""

    def __init__(self, motivo: str) -> None:
        super().__init__(motivo)
        self.motivo = motivo


# ---- Banco (desembolsos) -----------------------------------------------------------------------------


@dataclass(frozen=True)
class OrdenTransferencia:
    referencia: str  # la nuestra (TR-…), única por intento
    valor: int
    titular: str
    cuenta_ultimos4: str
    cuenta_boveda_ref: str | None  # referencia de la bóveda donde está el número completo (nunca el número)


class Banco(Protocol):
    nombre: str

    def exigir_listo(self) -> None:
        """Lanza 503 si no hay banco con quién pagar. Se pregunta antes de aprobar."""

    def transferir(self, orden: OrdenTransferencia) -> str:
        """Acepta la orden y devuelve la referencia del banco. El resultado llega luego por aviso firmado. Con una
        `referencia` que ya recibió, no paga de nuevo. Lanza `OrdenRechazada` solo si es seguro que no pagará."""


class BancoSimulado:
    nombre = "simulado"

    def exigir_listo(self) -> None:
        return None

    def transferir(self, orden: OrdenTransferencia) -> str:
        if orden.valor <= 0:
            raise OrdenRechazada("El valor a transferir no es válido.")
        return f"BAN-SIM-{codigo_alfanumerico(10)}"


class BancoNoConfigurado:
    nombre = "no_configurado"

    def exigir_listo(self) -> None:
        raise ErrorClover(
            "BANCO_NO_CONFIGURADO",
            "Los desembolsos reales todavía no están disponibles. Falta integrar el banco.",
            503,
        )

    def transferir(self, orden: OrdenTransferencia) -> str:
        self.exigir_listo()
        raise AssertionError("sin banco")


def banco() -> Banco:
    if obtener_settings().es_produccion:
        return BancoNoConfigurado()
    return BancoSimulado()


# ---- Pasarela (devoluciones y corte del día) ---------------------------------------------------------


@dataclass(frozen=True)
class OrdenDevolucion:
    referencia: str  # la nuestra (DV-…)
    pago_referencia: str | None
    valor: int


class PasarelaDinero(Protocol):
    nombre: str

    def exigir_listo(self) -> None:
        """Lanza 503 si no hay pasarela con quién devolver. Se pregunta antes de aprobar."""

    def devolver(self, orden: OrdenDevolucion) -> str:
        """Pide devolver al mismo medio de pago. El resultado llega luego por aviso firmado. Con una `referencia` que
        ya recibió, no devuelve de nuevo. Lanza `OrdenRechazada` solo si es seguro que no lo hará."""


class PasarelaDineroSimulada:
    nombre = "simulada"

    def exigir_listo(self) -> None:
        return None

    def devolver(self, orden: OrdenDevolucion) -> str:
        return f"DEV-SIM-{codigo_alfanumerico(10)}"


class PasarelaDineroNoConfigurada:
    nombre = "no_configurada"

    def exigir_listo(self) -> None:
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Todavía no hay pasarela de pagos real configurada.", 503)

    def devolver(self, orden: OrdenDevolucion) -> str:
        self.exigir_listo()
        raise AssertionError("sin pasarela")


def pasarela() -> PasarelaDinero:
    if obtener_settings().es_produccion:
        return PasarelaDineroNoConfigurada()
    return PasarelaDineroSimulada()


# ---- Avisos firmados simulados (ensayo y pruebas) ----------------------------------------------------


def aviso_firmado(datos: dict[str, Any], evento_id: str | None = None) -> tuple[bytes, str]:
    """Arma el aviso firmado con el secreto de la pasarela (el banco simulado usa el mismo en ensayo)."""

    def _texto(v: Any) -> Any:
        return v.isoformat() if isinstance(v, datetime) else v

    cuerpo = json.dumps(
        {"evento_id": evento_id or f"EV-{uuid.uuid4().hex[:16]}", **{k: _texto(v) for k, v in datos.items()}},
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")
    return cuerpo, firmar(cuerpo, obtener_settings().pasarela_secreto)
