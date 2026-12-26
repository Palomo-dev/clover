"""Adaptador del proveedor de verificación de identidad (R3, R4).

    proveedor_identidad() -> ProveedorIdentidad   # el del entorno; en producción falla con un error claro

El resto del módulo pide la verificación sin saber quién responde. Solo existe el proveedor simulado:
en producción no hay proveedor contratado y `proveedor_identidad()` lanza
`PROVEEDOR_IDENTIDAD_NO_CONFIGURADO` (503).

Nunca se reciben ni se guardan imágenes: entran referencias opacas a las fotos (que en el cliente
viajan cifradas al proveedor) y sale una referencia opaca de la consulta del proveedor.
"""

from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.seguridad import codigo_alfanumerico
from app.modulos.rifadores.modelos import ResultadoProveedor


@dataclass(frozen=True)
class SolicitudVerificacion:
    cedula_frente_ref: str
    cedula_reverso_ref: str
    selfie_ref: str | None
    biometria_autorizada: bool
    # Solo el simulado los usa: qué respuesta debe dar (fuera de producción).
    escenario: str | None = None
    motivo_codigo: str | None = None


@dataclass(frozen=True)
class RespuestaProveedor:
    resultado: ResultadoProveedor
    referencia: str  # referencia opaca de la consulta en el proveedor (columna sensible)
    motivo_codigo: str | None = None  # solo si es rechazada
    datos: dict[str, Any] = field(default_factory=dict, repr=False)


class ProveedorIdentidad(Protocol):
    nombre: str

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor: ...


# Seguridad de cada comprobación, en puntos básicos. Se usa para decidir en el momento y no se guarda en el perfil.
# Otras claves que puede devolver un proveedor: fecha_nacimiento (AAAA-MM-DD) y rostro_repetido (sí o no).
_CLARO = {"rostro_pb": 9600, "vida_pb": 9700, "documento_pb": 9500, "fecha_nacimiento": "1985-06-15"}
_DUDOSO = {"rostro_pb": 7200, "vida_pb": 8800, "documento_pb": 8900}


class ProveedorIdentidadSimulado:
    """Desarrollo y ensayo: responde lo que pida el escenario (por defecto, aprobada).

    Sin autorización biométrica no hay comparación facial: siempre queda en revisión manual
    (videollamada con el equipo de Clover), sea cual sea el escenario.
    """

    nombre = "simulado"

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor:
        referencia = f"IDV-SIM-{codigo_alfanumerico(12)}"
        if not solicitud.biometria_autorizada:
            return RespuestaProveedor(
                ResultadoProveedor.REVISION_MANUAL,
                referencia,
                datos={"modalidad": "videollamada", "documento_pb": 9500},
            )
        escenario = ResultadoProveedor(solicitud.escenario or ResultadoProveedor.APROBADA)
        if escenario == ResultadoProveedor.RECHAZADA:
            return RespuestaProveedor(escenario, referencia, solicitud.motivo_codigo, _DUDOSO)
        return RespuestaProveedor(escenario, referencia, datos=_CLARO if escenario == "aprobada" else _DUDOSO)


class ProveedorIdentidadNoConfigurado:
    nombre = "no_configurado"

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor:
        raise ErrorClover(
            "PROVEEDOR_IDENTIDAD_NO_CONFIGURADO",
            "La verificación de identidad todavía no está disponible. "
            "Falta contratar e integrar el proveedor de identidad.",
            503,
        )


def proveedor_identidad() -> ProveedorIdentidad:
    if obtener_settings().es_produccion:
        return ProveedorIdentidadNoConfigurado()
    return ProveedorIdentidadSimulado()
