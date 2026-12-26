"""Qué se puede subir para cada propósito y cómo se reconoce el tipo REAL de un archivo.

El tipo se decide por los primeros bytes (firma mágica), nunca por la extensión del nombre ni por el
`Content-Type` que manda el cliente.
"""

from dataclasses import dataclass

from app.modulos.archivos.modelos import PropositoArchivo as P

MB = 1024 * 1024


@dataclass(frozen=True)
class TipoArchivo:
    tipo_contenido: str  # tipo MIME real
    extension: str  # la que usa el servidor al guardar


PDF = TipoArchivo("application/pdf", "pdf")
JPG = TipoArchivo("image/jpeg", "jpg")
PNG = TipoArchivo("image/png", "png")
WEBP = TipoArchivo("image/webp", "webp")
MP4 = TipoArchivo("video/mp4", "mp4")
MOV = TipoArchivo("video/quicktime", "mov")


@dataclass(frozen=True)
class LimiteArchivo:
    tipos: frozenset[TipoArchivo]
    tamano_maximo: int  # bytes
    sensible: bool = False
    fotos_a_pdf: bool = False  # se guarda solo PDF, pero recibe una foto JPG o PNG y la convierte

    @property
    def nombres_tipos(self) -> list[str]:
        tipos = self.tipos | {JPG, PNG} if self.fotos_a_pdf else self.tipos
        return sorted(t.extension.upper() for t in tipos)


_FOTOS = LimiteArchivo(frozenset({JPG, PNG, WEBP}), 10 * MB)
_VIDEO = LimiteArchivo(frozenset({MP4, MOV}), 100 * MB)
_DOCUMENTOS = LimiteArchivo(frozenset({PDF, JPG, PNG}), 10 * MB)
_IDENTIDAD = LimiteArchivo(frozenset({JPG, PNG}), 10 * MB, sensible=True)

# Tabla única: tipos permitidos y tamaño máximo por propósito (supuesto de producto, no regla legal).
LIMITES_POR_PROPOSITO: dict[str, LimiteArchivo] = {
    P.FOTO_PREMIO: _FOTOS,
    P.FOTO_PERFIL: _FOTOS,
    P.VIDEO_PREMIO: _VIDEO,
    P.EVIDENCIA: _DOCUMENTOS,
    P.POLIZA: _DOCUMENTOS,
    P.CERTIFICADO_CAMARA: _DOCUMENTOS,
    P.CERTIFICACION_BANCARIA: _DOCUMENTOS,
    P.EVIDENCIA_RESULTADO: _DOCUMENTOS,
    P.DOCUMENTO_REGISTRO: LimiteArchivo(frozenset({JPG, PNG, WEBP}), 10 * MB, sensible=True),
    P.IDENTIDAD: _IDENTIDAD,
}

# Lista que ve el contrato (OpenAPI de POST /archivos). Se amplía EN SITIO al registrar propósitos.
NOMBRES_PROPOSITOS: list[str] = list(LIMITES_POR_PROPOSITO)

FOTOS, VIDEO, DOCUMENTOS, IDENTIDAD = _FOTOS, _VIDEO, _DOCUMENTOS, _IDENTIDAD


def registrar_proposito(nombre: str, limite: LimiteArchivo) -> None:
    """Para módulos de extensión (en `al_iniciar`). Idempotente. Ej.: registrar_proposito("video_contenido", VIDEO).

    Usa `LimiteArchivo(tipos, tamano_maximo, sensible)` para límites propios. No cambia los del núcleo.
    Un propósito ya registrado (del núcleo o de otro módulo) no se redefine con un límite DISTINTO: `ValueError`
    (antes ganaba el último en registrarse y el límite cambiaba sin aviso). Registrarlo otra vez igual no hace nada;
    quien necesite otro límite registra un propósito con otro nombre.
    """
    import re

    if not re.fullmatch(r"[a-z][a-z0-9_]{2,31}", nombre):
        raise ValueError(f"Propósito inválido: {nombre}")
    actual = LIMITES_POR_PROPOSITO.get(nombre)
    if actual is not None and actual != limite:
        if nombre in _NUCLEO:
            raise ValueError(f"«{nombre}» es un propósito del núcleo: no se redefine")
        raise ValueError(
            f"«{nombre}» ya está registrado con otro límite ({actual.tamano_maximo // MB} MB, "
            f"{', '.join(actual.nombres_tipos)}): no se redefine. Úsalo tal cual o registra otro propósito."
        )
    LIMITES_POR_PROPOSITO[nombre] = limite
    if nombre not in NOMBRES_PROPOSITOS:
        NOMBRES_PROPOSITOS.append(nombre)


_NUCLEO = frozenset(LIMITES_POR_PROPOSITO)

# Bytes que hacen falta para reconocer cualquiera de los tipos.
BYTES_FIRMA = 16

# Marcas («brands») de ISO BMFF que son video MP4. HEIC/AVIF también empiezan con `ftyp` y NO se aceptan.
_MARCAS_MP4 = frozenset(
    {b"isom", b"iso2", b"iso3", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"M4V ", b"dash", b"mmp4"}
)


def tamano_maximo_global() -> int:
    """El mayor de los límites: tope del cuerpo antes de saber el propósito."""
    return max(lim.tamano_maximo for lim in LIMITES_POR_PROPOSITO.values())


def detectar_tipo(cabecera: bytes) -> TipoArchivo | None:
    """Reconoce el tipo por la firma mágica de los primeros bytes. None si no es uno de los nuestros."""
    if cabecera.startswith(b"%PDF-"):
        return PDF
    if cabecera.startswith(b"\x89PNG\r\n\x1a\n"):
        return PNG
    if cabecera.startswith(b"\xff\xd8\xff"):
        return JPG
    if len(cabecera) >= 12 and cabecera[:4] == b"RIFF" and cabecera[8:12] == b"WEBP":
        return WEBP
    if len(cabecera) >= 12 and cabecera[4:8] == b"ftyp":
        marca = cabecera[8:12]
        if marca == b"qt  ":
            return MOV
        if marca in _MARCAS_MP4:
            return MP4
    return None
