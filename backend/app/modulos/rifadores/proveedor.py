"""Adaptador del proveedor de verificación de identidad (R3, R4).

    proveedor_identidad() -> ProveedorIdentidad   # el del entorno; en producción falla con un error claro

El resto del módulo pide la verificación sin saber quién responde: el comparador propio (módulo `identidad`, que lee la
cédula y compara el rostro en este servidor), el simulado (solo pruebas) o ninguno: `PROVEEDOR_IDENTIDAD_NO_CONFIGURADO`
(503) si se pide un proveedor que no está contratado.

Aquí no se guardan imágenes ni rasgos del rostro: entran referencias a las fotos y salen seguridades y, si la persona lo
autorizó, el patrón de su cara, que solo guarda (cifrado) `identidad.caras_repetidas`.
"""

from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.seguridad import codigo_alfanumerico
from app.modulos.identidad.comparar import Fotos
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
    documento: str | None = field(default=None, repr=False)  # el del perfil, para compararlo con la cédula
    fotos: Fotos | None = field(default=None, repr=False)  # solo si el proveedor las pide


@dataclass(frozen=True)
class RespuestaProveedor:
    resultado: ResultadoProveedor
    referencia: str  # referencia opaca de la consulta en el proveedor (columna sensible)
    motivo_codigo: str | None = None  # solo si es rechazada
    datos: dict[str, Any] = field(default_factory=dict, repr=False)
    patron: Any = field(default=None, repr=False)  # el de la cara, solo con autorización


class ProveedorIdentidad(Protocol):
    nombre: str
    pide_fotos: bool

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor: ...


# Seguridad de cada comprobación, en puntos básicos. Se usa para decidir en el momento y no se guarda en el perfil.
# Otras claves que puede devolver un proveedor: fecha_nacimiento (AAAA-MM-DD) y rostro_repetido (qué mirar).
_CLARO = {"rostro_pb": 9600, "vida_pb": 9700, "documento_pb": 9500, "fecha_nacimiento": "1985-06-15"}
_DUDOSO = {"rostro_pb": 7200, "vida_pb": 8800, "documento_pb": 8900}


# Lo que dice el comparador, en los motivos de rechazo de A3.
_MOTIVO_A3 = {
    "cedula_no_coincide": "datos_no_coinciden",
    "selfie_no_coincide": "rostro_no_coincide",
    "foto_de_pantalla": "selfie_no_en_vivo",
    "prueba_de_vida": "selfie_no_en_vivo",
}


class ProveedorIdentidadPropio:
    """Lee la cédula y compara el rostro aquí mismo. Un rechazo es una sugerencia: lo decide una persona."""

    nombre = "propio"
    pide_fotos = True

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor:
        from app.modulos.identidad import comparar

        assert solicitud.fotos is not None  # quien llama las junta cuando `pide_fotos`
        r = comparar.verificar(solicitud.fotos, solicitud.documento, reloj.hoy_bogota())
        nacio = r.cedula.nacimiento
        datos: dict[str, Any] = {
            "documento_pb": r.cedula.documento_pb,
            "fecha_nacimiento": nacio.isoformat() if nacio else None,
        }
        if solicitud.biometria_autorizada:
            datos |= {"rostro_pb": r.rostro_pb, "vida_pb": r.vida_pb}
        else:
            datos["modalidad"] = "videollamada"
        resultado = {
            "aprobada": ResultadoProveedor.APROBADA,
            "rechazada": ResultadoProveedor.RECHAZADA,
        }.get(r.resultado, ResultadoProveedor.REVISION_MANUAL)
        patron = r.patron if solicitud.biometria_autorizada else None
        motivo = _MOTIVO_A3.get(r.motivo or "")
        return RespuestaProveedor(resultado, f"IDV-{codigo_alfanumerico(12)}", motivo, datos, patron)


class ProveedorIdentidadSimulado:
    """Desarrollo y ensayo: responde lo que pida el escenario (por defecto, aprobada).

    Sin autorización biométrica no hay comparación facial: siempre queda en revisión manual
    (videollamada con el equipo de Clover), sea cual sea el escenario.
    """

    nombre = "simulado"
    pide_fotos = False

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
    pide_fotos = False

    def verificar(self, solicitud: SolicitudVerificacion) -> RespuestaProveedor:
        raise ErrorClover(
            "PROVEEDOR_IDENTIDAD_NO_CONFIGURADO",
            "La verificación de identidad todavía no está disponible. "
            "Falta contratar e integrar el proveedor de identidad.",
            503,
        )


def proveedor_identidad() -> ProveedorIdentidad:
    s = obtener_settings()
    if s.identidad == "propio":
        return ProveedorIdentidadPropio()
    if s.es_produccion or s.identidad == "proveedor":
        return ProveedorIdentidadNoConfigurado()
    return ProveedorIdentidadSimulado()
