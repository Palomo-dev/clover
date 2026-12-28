"""Adaptadores de proveedores externos del módulo. En local y ensayo son simulados; en producción fallan con un
error claro (503) hasta que haya un proveedor contratado.

    identidad_ganador() -> IdentidadGanador    verifica cédula + selfie del ganador contra el titular del boleto
    banco() -> Banco                           transfiere el desembolso a la cuenta del rifador

La pasarela (cobrar, devolver, reporte del día, contracargos) está en `pagos/pasarela.py`. Los resultados del banco y de
la pasarela NUNCA llegan en la respuesta de la orden: llegan después por un aviso firmado, que es idempotente.
El backend nunca ve datos de tarjeta. Las fotos de la cédula y el rostro solo las abre el comparador propio (módulo
`identidad`), en memoria y dentro de este servidor.
"""

import json
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, ClassVar, Protocol

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.externos import Aviso, OrdenRechazada, elegir, leer_firmado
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


# ---- Banco (desembolsos) -----------------------------------------------------------------------------


@dataclass(frozen=True)
class OrdenTransferencia:
    referencia: str  # la nuestra (TR-…), única por intento
    valor: int
    titular: str
    cuenta_ultimos4: str
    cuenta_boveda_ref: str | None  # referencia de la bóveda, no el número
    banco: str = ""
    tipo: str = ""  # ahorros | corriente
    numero: str | None = field(default=None, repr=False)  # completo; solo si el banco es `real`. Nunca se registra


@dataclass(frozen=True)
class EstadoTransferencia:
    resultado: str  # pendiente | pagada | devuelta
    valor: int | None = None  # pesos que de verdad pagó; obligatorio si está pagada
    motivo: str | None = None


class Banco(Protocol):
    nombre: str
    real: bool  # False: no mueve dinero

    def exigir_listo(self) -> None:
        """Lanza 503 si no hay banco con quién pagar. Se pregunta antes de aprobar."""

    def transferir(self, orden: OrdenTransferencia) -> str:
        """Acepta la orden y devuelve la referencia del banco. El resultado llega luego por aviso firmado. Con una
        `referencia` que ya recibió, no paga de nuevo. Lanza `OrdenRechazada` solo si es seguro que no pagará."""

    def consultar_transferencia(self, referencia: str, referencia_banco: str | None) -> EstadoTransferencia:
        """Cómo terminó una orden, con nuestra referencia y la suya. Lanza si no se pudo preguntar."""

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        """Comprueba la firma y traduce. Lanza `FirmaInvalida` o `AvisoIlegible`. Tipo `transferencia` (o `ignorado`),
        con `datos`: referencia, resultado (pagada | devuelta), valor, motivo."""


class BancoSimulado:
    """Acepta todo y se queda esperando a que alguien decida el resultado (o a que una prueba lo ponga aquí)."""

    nombre = "simulado"
    real = False
    estados: ClassVar[dict[str, EstadoTransferencia]] = {}

    def exigir_listo(self) -> None:
        return None

    def transferir(self, orden: OrdenTransferencia) -> str:
        if orden.valor <= 0:
            raise OrdenRechazada("El valor a transferir no es válido.")
        return f"BAN-SIM-{codigo_alfanumerico(10)}"

    def consultar_transferencia(self, referencia: str, referencia_banco: str | None) -> EstadoTransferencia:
        return self.estados.get(referencia, EstadoTransferencia("pendiente"))

    def leer_aviso(self, cuerpo: bytes, cabeceras: Mapping[str, str]) -> Aviso:
        datos = leer_firmado(cuerpo, cabeceras.get("x-firma"), _secreto_banco())
        return Aviso(datos["evento_id"], str(datos.get("tipo") or ""), datos)


class BancoNoConfigurado:
    nombre = "no_configurado"
    real = False

    def exigir_listo(self) -> None:
        raise ErrorClover(
            "BANCO_NO_CONFIGURADO",
            "Los desembolsos reales todavía no están disponibles. Falta integrar el banco.",
            503,
        )

    def _no_hay(self, *_: Any, **__: Any) -> Any:
        self.exigir_listo()

    transferir = consultar_transferencia = leer_aviso = _no_hay


# Agregar uno: su clase aquí y su banco de pruebas en `tests/proveedores/` (sin él, la suite falla).
BANCOS: dict[str, Callable[[], Banco]] = {"simulado": BancoSimulado}


def banco() -> Banco:
    return elegir(obtener_settings().banco, BANCOS, BancoNoConfigurado)


# ---- Avisos firmados simulados (ensayo y pruebas) ----------------------------------------------------


def _secreto_banco() -> str:
    s = obtener_settings()
    return s.banco_secreto or s.pasarela_secreto


def aviso_firmado(datos: dict[str, Any], evento_id: str | None = None) -> tuple[bytes, str]:
    """Arma el aviso firmado que mandaría la pasarela o el banco (los de tipo «transferencia»)."""

    def _texto(v: Any) -> Any:
        return v.isoformat() if isinstance(v, datetime) else v

    cuerpo = json.dumps(
        {"evento_id": evento_id or f"EV-{uuid.uuid4().hex[:16]}", **{k: _texto(v) for k, v in datos.items()}},
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")
    del_banco = datos.get("tipo") == "transferencia"
    return cuerpo, firmar(cuerpo, _secreto_banco() if del_banco else obtener_settings().pasarela_secreto)
