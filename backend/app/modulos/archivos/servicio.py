"""Archivos: subida, consulta, descarga y borrado, y el contrato que usan los demás módulos.

Contrato público (lo usan rifadores, rifas, sorteos, cuenta):

validar_referencia(db, referencia, propietario_id, propositos) -> Archivo | None
    - Si `referencia` empieza por «ARC-»: debe existir, no estar eliminada, ser del propietario y tener uno
      de esos propósitos; si no, ErrorClover ARCHIVO_INVALIDO (422).
    - Si es texto libre (como en la primera ronda): se acepta solo fuera de producción y devuelve None.
    - No hace commit.

Operaciones del módulo (hacen commit):

subir(db, usuario, proposito, nombre, origen, tamano) -> Archivo
    El contenido ya viene leído (con tope) en un archivo temporal `origen`. Valida propósito, tamaño y tipo
    real (firma mágica), calcula SHA-256, lo guarda en el almacén con nombre del servidor y deja bitácora.
obtener_visible(db, usuario, referencia) -> Archivo           (404 si no existe o no lo puede ver)
abrir_contenido(db, usuario, referencia) -> (Archivo, flujo)   (bitácora si quien descarga no es el dueño)
abrir_publico(db, referencia, propositos=None) -> (Archivo, flujo)
    Para contenido que quien llama ya decidió que es público (videos y fotos de la capa social). Sin permisos;
    nunca abre archivos sensibles ni de identidad; con `propositos`, solo esos. No hace commit.
eliminar(db, usuario, referencia) -> None                      (solo el dueño; 409 si ya está en uso)

Quién ve un archivo: su dueño; o alguien del panel con un rol que no sea de solo lectura; los de identidad
(sensibles), solo los roles que deciden perfiles (operaciones, cumplimiento, superadministrador,
administrador). A los demás se les responde 404, igual que si no existiera. Excepción: la autoridad (roles de solo
lectura) abre el contenido de la factura y de la póliza del premio de las rifas que fiscaliza, y queda «Consultó».
"""

import hashlib
import io
import re
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any, BinaryIO

import structlog
from PIL import Image, ImageOps
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.seguridad import codigo_alfanumerico
from app.modulos.acceso.dependencias import requiere_rol
from app.modulos.acceso.modelos import ROLES_PANEL, ROLES_SOLO_LECTURA, Rol, Usuario
from app.modulos.acceso.permisos import es_solo_lectura
from app.modulos.archivos.almacen import almacen_actual
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.archivos.tipos import (
    BYTES_FIRMA,
    JPG,
    LIMITES_POR_PROPOSITO,
    MB,
    MOV,
    MP4,
    NOMBRES_PROPOSITOS,
    PDF,
    PNG,
    LimiteArchivo,
    detectar_tipo,
)
from app.modulos.archivos.video_lugar import sin_lugar
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo

log = structlog.get_logger("clover.archivos")

PREFIJO_REFERENCIA = "ARC-"
LARGO_REFERENCIA = 12
TAMANO_PARTE = 1024 * 1024  # se lee y se escribe de a 1 MB

# Roles del panel que pueden ver documentos y evidencias de otros (no los de solo lectura).
ROLES_PANEL_VEN_ARCHIVOS = frozenset(ROLES_PANEL - ROLES_SOLO_LECTURA)
# Roles que pueden ver documentos de identidad (los que deciden perfiles).
ROLES_VEN_IDENTIDAD = (Rol.OPERACIONES, Rol.CUMPLIMIENTO, Rol.SUPERADMINISTRADOR, Rol.ADMINISTRADOR)
_requiere_rol_identidad = requiere_rol(*ROLES_VEN_IDENTIDAD)

_NO_ENCONTRADO = "No encontramos ese archivo."


# --- Contrato público ------------------------------------------------------------------------------------
def validar_referencia(
    db: Session, referencia: str | None, propietario_id: uuid.UUID, propositos: set[str] | list[str]
) -> Archivo | None:
    if not referencia:
        return None
    if not referencia.startswith(PREFIJO_REFERENCIA):
        if obtener_settings().es_produccion:
            raise ErrorClover("ARCHIVO_INVALIDO", "Sube el archivo antes de guardarlo.", 422)
        return None
    archivo = db.scalar(select(Archivo).where(Archivo.referencia == referencia, Archivo.eliminado_en.is_(None)))
    if archivo is None or archivo.propietario_id != propietario_id or archivo.proposito not in set(propositos):
        raise ErrorClover(
            "ARCHIVO_INVALIDO",
            "No encontramos ese archivo entre los tuyos, o no sirve para este paso. Súbelo de nuevo.",
            422,
            detalles={"referencia": referencia},
        )
    return archivo


# --- Validaciones ------------------------------------------------------------------------------------------
def limite_de(proposito: str | None) -> LimiteArchivo:
    limite = LIMITES_POR_PROPOSITO.get(proposito or "")
    if limite is None:
        raise ErrorClover(
            "PROPOSITO_INVALIDO",
            "Dinos para qué es el archivo: elige un propósito de la lista.",
            422,
            detalles={"permitidos": list(NOMBRES_PROPOSITOS)},
        )
    return limite


def error_demasiado_grande(limite: LimiteArchivo) -> ErrorClover:
    mb = limite.tamano_maximo / MB
    texto = f"{mb:.0f}" if mb >= 1 else f"{mb:.2f}".replace(".", ",")
    return ErrorClover(
        "ARCHIVO_DEMASIADO_GRANDE",
        f"El archivo pesa más de {texto} MB. Sube uno más liviano.",
        413,
        detalles={"tamano_maximo": limite.tamano_maximo},
    )


def _exigir_cupo(db: Session, usuario: Usuario, tamano: int, de_a_uno: bool = False) -> None:
    """Lo que esta persona tiene guardado más este archivo. `de_a_uno`: hasta que se confirme, nadie más sube a su
    nombre, y así dos subidas a la vez no se pasan. Al equipo del panel no le aplica: sube los soportes de otros."""
    if usuario.tiene_rol(*ROLES_PANEL):
        return
    if de_a_uno:
        db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(f"cupo:{usuario.id}", 0))))
    cupo = int(catalogo.parametro(db, "archivos_cupo_mb"))
    guardado = db.scalar(
        select(func.coalesce(func.sum(Archivo.tamano), 0)).where(
            Archivo.propietario_id == usuario.id, Archivo.eliminado_en.is_(None)
        )
    )
    if int(guardado or 0) + tamano > cupo * MB:
        texto = f"{cupo / 1000:g}".replace(".", ",") + " GB" if cupo >= 1000 else f"{cupo} MB"
        raise Conflicto(
            "CUPO_DE_ARCHIVOS_LLENO",
            f"Llegaste al tope de {texto} de archivos guardados. Escríbele a soporte para seguir subiendo.",
            detalles={"cupo_mb": cupo},
        )


def _error_tipo(limite: LimiteArchivo) -> ErrorClover:
    tipos = limite.nombres_tipos
    lista = ", ".join(tipos[:-1]) + f" o {tipos[-1]}" if len(tipos) > 1 else tipos[0]
    return ErrorClover(
        "TIPO_NO_PERMITIDO",
        f"Este archivo no es {lista}. Sube un archivo {lista}.",
        415,
        detalles={"permitidos": tipos},
    )


PUNTOS_FOTO_MAXIMO = 60_000_000  # más que la cámara de un celular; evita imágenes hechas para agotar la memoria
LADO_FOTO_PDF = 2400  # alcanza para leer un documento a mano


def _foto_como_pdf(origen: BinaryIO) -> io.BytesIO:
    """La foto de un documento firmado, derecha y en un PDF de una página, sin los datos de la cámara."""
    origen.seek(0)
    try:
        with Image.open(origen, formats=("JPEG", "PNG")) as foto:
            if foto.width * foto.height > PUNTOS_FOTO_MAXIMO:
                raise ErrorClover("FOTO_MUY_GRANDE", "La foto es demasiado grande. Toma otra o sube un PDF.", 422)
            derecha = ImageOps.exif_transpose(foto).convert("RGBA")
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as e:
        raise ErrorClover("FOTO_ILEGIBLE", "No pudimos abrir la foto. Toma otra o sube un PDF.", 422) from e
    derecha.thumbnail((LADO_FOTO_PDF, LADO_FOTO_PDF))
    hoja = Image.new("RGB", derecha.size, "white")  # un PNG transparente no debe salir en negro
    hoja.paste(derecha, mask=derecha.getchannel("A"))
    pdf = io.BytesIO()
    hoja.save(pdf, format="PDF", resolution=max(hoja.size) / 11, quality=88)
    return pdf


_CARACTERES_PROHIBIDOS = set('<>:"|?*')


def limpiar_nombre(nombre: str | None, extension: str) -> str:
    """Solo el último tramo del nombre, sin rutas ni caracteres de control. Es un dato para mostrar: el
    archivo se guarda SIEMPRE con un nombre generado por el servidor."""
    base = re.split(r"[\\/]", nombre or "")[-1]
    base = "".join(c for c in base if c.isprintable() and c not in _CARACTERES_PROHIBIDOS)
    base = base.strip(" .")[:160]
    return base or f"archivo.{extension}"


def _nueva_referencia(db: Session) -> str:
    for _ in range(8):
        ref = PREFIJO_REFERENCIA + codigo_alfanumerico(LARGO_REFERENCIA)
        if not db.scalar(select(exists().where(Archivo.referencia == ref))):
            return ref
    raise ErrorClover("ERROR_INTERNO", "No pudimos guardar el archivo. Inténtalo de nuevo.", 500)  # pragma: no cover


# --- Operaciones -------------------------------------------------------------------------------------------
def subir(
    db: Session, usuario: Usuario, proposito: str | None, nombre: str | None, origen: BinaryIO, tamano: int
) -> Archivo:
    limite = limite_de(proposito)
    if tamano > limite.tamano_maximo:
        raise error_demasiado_grande(limite)
    if tamano <= 0:
        raise ErrorClover("ARCHIVO_VACIO", "El archivo está vacío. Elige otro.", 422)
    origen.seek(0)
    tipo = detectar_tipo(origen.read(BYTES_FIRMA))
    if limite.fotos_a_pdf and tipo in (JPG, PNG):
        origen, tipo = _foto_como_pdf(origen), PDF
        nombre = re.sub(r"\.(jpe?g|png)$", "", nombre or "", flags=re.IGNORECASE) + ".pdf"
    if tipo is None or tipo not in limite.tipos:
        raise _error_tipo(limite)
    _exigir_cupo(db, usuario, tamano)
    if tipo in (MP4, MOV):
        sin_lugar(origen)

    sha = hashlib.sha256()
    leidos = 0

    def partes() -> Iterator[bytes]:
        nonlocal leidos
        origen.seek(0)
        while parte := origen.read(TAMANO_PARTE):
            leidos += len(parte)
            if leidos > limite.tamano_maximo:  # defensa extra: el origen creció
                raise error_demasiado_grande(limite)
            sha.update(parte)
            yield parte

    almacen = almacen_actual()
    ruta = almacen.guardar_partes(partes(), tipo.extension)
    try:
        _exigir_cupo(db, usuario, leidos, de_a_uno=True)
        archivo = Archivo(
            referencia=_nueva_referencia(db),
            propietario_id=usuario.id,
            proposito=str(proposito),
            nombre_original=limpiar_nombre(nombre, tipo.extension),
            tipo_contenido=tipo.tipo_contenido,
            tamano=leidos,
            sha256=sha.hexdigest(),
            ruta_interna=ruta,
            sensible=limite.sensible,
        )
        db.add(archivo)
        db.flush()
        datos: dict[str, Any] = {
            "proposito": archivo.proposito,
            "tipo_contenido": archivo.tipo_contenido,
            "tamano": archivo.tamano,
            "sha256": archivo.sha256,
        }
        if not archivo.sensible:
            datos["nombre"] = archivo.nombre_original
        auditoria.registrar(db, "archivo.subido", "archivo", archivo.referencia, usuario, datos)
        db.commit()
    except BaseException:
        db.rollback()
        almacen.borrar(ruta)
        raise
    db.refresh(archivo)
    return archivo


def guardar_del_servidor(db: Session, propietario_id: uuid.UUID, proposito: str, nombre: str, origen: Path) -> Archivo:
    """Un archivo que hizo el servidor a partir de otro (el video convertido), a nombre de la misma persona. No hace
    commit: si quien llama se devuelve, borra lo guardado con `borrar_contenido`."""
    with origen.open("rb") as flujo:
        tipo = detectar_tipo(flujo.read(BYTES_FIRMA))
        assert tipo is not None
        flujo.seek(0)
        sha = hashlib.file_digest(flujo, "sha256").hexdigest()
        flujo.seek(0)
        ruta = almacen_actual().guardar_partes(iter(lambda: flujo.read(TAMANO_PARTE), b""), tipo.extension)
    archivo = Archivo(
        referencia=_nueva_referencia(db),
        propietario_id=propietario_id,
        proposito=proposito,
        nombre_original=limpiar_nombre(nombre, tipo.extension),
        tipo_contenido=tipo.tipo_contenido,
        tamano=origen.stat().st_size,
        sha256=sha,
        ruta_interna=ruta,
        sensible=False,
    )
    db.add(archivo)
    db.flush()
    return archivo


def borrar_contenido(rutas: list[str]) -> None:
    """Lo guardado por algo que no se terminó: el registro ya no está, falta el contenido."""
    almacen = almacen_actual()
    for ruta in rutas:
        try:
            almacen.borrar(ruta)
        except Exception as exc:  # un huérfano en el almacén no es grave
            log.warning("archivo_no_borrado_del_almacen", tipo=type(exc).__name__)


def ve_identidad(usuario: Usuario) -> bool:
    """¿Su rol puede abrir los documentos de identidad de otras personas?"""
    try:
        _requiere_rol_identidad(usuario)
    except SinPermiso:
        return False
    return True


def _puede_ver(usuario: Usuario, archivo: Archivo) -> bool:
    if archivo.propietario_id == usuario.id:
        return True
    if archivo.sensible or archivo.proposito == PropositoArchivo.IDENTIDAD:
        return ve_identidad(usuario)
    return usuario.tiene_rol(*ROLES_PANEL_VEN_ARCHIVOS)


def _vigente(db: Session, referencia: str, bloquear: bool = False) -> Archivo:
    consulta = select(Archivo).where(Archivo.referencia == referencia, Archivo.eliminado_en.is_(None))
    if bloquear:
        consulta = consulta.with_for_update()
    archivo = db.scalar(consulta)
    if archivo is None:
        raise NoEncontrado(_NO_ENCONTRADO)
    return archivo


def de_referencia(db: Session, referencia: str) -> Archivo:
    """Para los trabajos del servidor: quien llama ya sabe que puede leerlo."""
    return _vigente(db, referencia)


def _foto_de_regalo(db: Session, usuario: Usuario, archivo: Archivo) -> bool:
    """La foto de un regalo la abre quien puede ver ese regalo: solo la imagen, no su ficha (trae el nombre con que
    la subieron). Ningún otro propósito entra por aquí."""
    return (
        archivo.proposito == "foto_regalo"
        and not archivo.sensible
        and proveedores.obtener("regalos").ve_foto(db, usuario, archivo.referencia)
    )


def tipo_contenido(db: Session, referencia: str | None) -> str | None:
    """El tipo de un archivo que sigue guardado; None si no existe. Solo para decir cómo se muestra."""
    if not referencia:
        return None
    return db.scalar(
        select(Archivo.tipo_contenido).where(Archivo.referencia == referencia, Archivo.eliminado_en.is_(None))
    )


def obtener_visible(db: Session, usuario: Usuario, referencia: str) -> Archivo:
    archivo = _vigente(db, referencia)
    if not _puede_ver(usuario, archivo):
        raise NoEncontrado(_NO_ENCONTRADO)  # no revela que existe
    return archivo


def _de_fiscalizacion(db: Session, usuario: Usuario, archivo: Archivo) -> dict[str, Any] | None:
    """La factura, la póliza o la resolución que la autoridad puede abrir; None si no es ninguna."""
    if not es_solo_lectura(usuario) or archivo.sensible or archivo.proposito == PropositoArchivo.IDENTIDAD:
        return None
    return proveedores.obtener("fiscalizacion").documento_de_rifa(db, usuario, archivo.referencia)


def abrir(archivo: Archivo) -> BinaryIO:
    """Si el archivo ya no está en el almacén se responde 404 y queda en el registro, para buscarlo en el respaldo."""
    try:
        return almacen_actual().abrir(archivo.ruta_interna)
    except FileNotFoundError:
        log.error("archivo_perdido", referencia=archivo.referencia, proposito=archivo.proposito)
        raise NoEncontrado(_NO_ENCONTRADO) from None


SEGUNDOS_ENLACE = 15 * 60  # alcanza para ver un video con pausas


def enlace_firmado(archivo: Archivo) -> str | None:
    """Un enlace corto para bajarlo del balde sin pasar por aquí, si quien llama YA decidió que se puede. None si el
    almacén no los da (disco local)."""
    firmar = getattr(almacen_actual(), "url_firmada", None)
    return firmar(archivo.ruta_interna, SEGUNDOS_ENLACE) if firmar else None


def abrir_contenido(db: Session, usuario: Usuario, referencia: str, anotar: bool = True) -> tuple[Archivo, BinaryIO]:
    """`anotar=False`: es otro pedazo de una consulta que ya quedó en la bitácora."""
    archivo = _vigente(db, referencia)
    fiscal = None
    if _foto_de_regalo(db, usuario, archivo):
        return archivo, abrir(archivo)  # la ve quien compró: no es una consulta del panel
    if not _puede_ver(usuario, archivo):
        fiscal = _de_fiscalizacion(db, usuario, archivo)
        if fiscal is None:
            raise NoEncontrado(_NO_ENCONTRADO)
    flujo = abrir(archivo)
    if anotar and archivo.propietario_id != usuario.id:
        # Acción del panel sobre un archivo ajeno: queda en la bitácora (sin contenido ni nombre).
        try:
            if fiscal is not None:
                auditoria.registrar(
                    db,
                    "fiscalizacion.consulta",
                    "rifa",
                    fiscal["rifa_codigo"],
                    usuario,
                    {**fiscal, "archivo": archivo.referencia},
                )
            else:
                auditoria.registrar(
                    db,
                    "archivo.consultado",
                    "archivo",
                    archivo.referencia,
                    usuario,
                    {"proposito": archivo.proposito, "sensible": archivo.sensible},
                )
            db.commit()
        except BaseException:
            flujo.close()
            raise
    return archivo, flujo


def contenido_propio(
    db: Session, referencia: str, propietario_id: uuid.UUID, propositos: set[str] | list[str]
) -> bytes | None:
    """Para que el servidor lea un archivo de su dueño (la factura). None con los nombres de muestra de las pruebas."""
    archivo = validar_referencia(db, referencia, propietario_id, propositos)
    if archivo is None:
        return None
    with abrir(archivo) as flujo:
        return flujo.read()


def publico(db: Session, referencia: str, propositos: set[str] | frozenset[str] | None = None) -> Archivo:
    """El registro de un archivo que quien llama YA decidió mostrar al público (video publicado, foto visible…).

    Sin permisos de usuario ni bitácora: la decisión es de quien llama. Aun así, nunca abre un archivo sensible
    ni de identidad, y si se pasan `propositos`, solo uno de esos (404 igual que si no existiera). No hace commit.
    """
    archivo = _vigente(db, referencia)
    if archivo.sensible or archivo.proposito == PropositoArchivo.IDENTIDAD:
        raise NoEncontrado(_NO_ENCONTRADO)
    if propositos is not None and archivo.proposito not in propositos:
        raise NoEncontrado(_NO_ENCONTRADO)
    return archivo


def abrir_publico(
    db: Session, referencia: str, propositos: set[str] | frozenset[str] | None = None
) -> tuple[Archivo, BinaryIO]:
    """Como `publico`, con el contenido abierto (lo cierra quien lo pide)."""
    archivo = publico(db, referencia, propositos)
    return archivo, abrir(archivo)


def en_uso(db: Session, referencia: str) -> bool:
    """¿Lo usa ya una rifa enviada a revisión (evidencia o póliza), un resultado de sorteo capturado, una entrega, una
    verificación de identidad, los papeles de un rifador o un video enviado?"""
    from app.core import proveedores
    from app.modulos.identidad import fotos
    from app.modulos.operador.modelos import TramiteOperador
    from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, RenovacionCertificado
    from app.modulos.rifas.modelos import EvidenciaRifa, Rifa
    from app.modulos.social_contenido.modelos import EstadoVideo, Video
    from app.modulos.sorteos.modelos import CapturaResultado

    en_rifa_enviada = exists().where(
        Rifa.enviada_en.is_not(None),
        or_(
            Rifa.poliza_documento_ref == referencia,
            exists().where(
                EvidenciaRifa.rifa_id == Rifa.id,
                or_(
                    EvidenciaRifa.archivo_ref == referencia,
                    EvidenciaRifa.datos["video"].astext == referencia,
                    EvidenciaRifa.datos["portada"].astext == referencia,
                ),
            ),
        ),
    )
    en_resultado = exists().where(CapturaResultado.evidencia_ref == referencia)
    en_tramite = exists().where(TramiteOperador.respuesta["documento_ref"].astext == referencia)
    en_papeles = or_(
        exists().where(PerfilRifador.certificado_camara_ref == referencia),
        exists().where(RenovacionCertificado.archivo_ref == referencia),
        exists().where(CuentaBancaria.certificacion_ref == referencia),
    )
    en_video = exists().where(
        Video.estado.in_((EstadoVideo.EN_REVISION, EstadoVideo.PUBLICADO)),
        or_(Video.archivo_ref == referencia, Video.portada_ref == referencia),
    )
    if db.scalar(select(or_(en_rifa_enviada, en_resultado, en_tramite, en_papeles, en_video))) or fotos.en_uso(
        db, referencia
    ):
        return True
    return any(proveedores.obtener(x).archivo_en_uso(db, referencia) for x in ("entregas", "regalos"))


def eliminar(db: Session, usuario: Usuario, referencia: str) -> None:
    archivo = _vigente(db, referencia, bloquear=True)
    if archivo.propietario_id != usuario.id:
        raise NoEncontrado(_NO_ENCONTRADO)
    if en_uso(db, referencia):
        raise Conflicto(
            "ARCHIVO_EN_USO",
            "Este archivo ya hace parte de algo que enviaste a revisión o de una entrega y no se puede borrar.",
            detalles={"referencia": referencia},
        )
    almacen = almacen_actual()
    archivo.eliminado_en = reloj.ahora()
    datos: dict[str, Any] = {"proposito": archivo.proposito}
    if not archivo.sensible:
        datos["nombre"] = archivo.nombre_original
    auditoria.registrar(db, "archivo.eliminado", "archivo", archivo.referencia, usuario, datos)
    db.commit()
    # El contenido se borra después de confirmar: si fallara, queda un huérfano en el almacén (no un
    # registro que apunta a un archivo que ya no está).
    try:
        almacen.borrar(archivo.ruta_interna)
    except Exception as exc:  # pragma: no cover
        log.warning("archivo_no_borrado_del_almacen", referencia=referencia, tipo=type(exc).__name__)


def borrar_del_todo(db: Session, referencias: list[str]) -> None:
    """Borra el contenido y deja el registro como eliminado. Lo usan las purgas: quien llama ya decidió que no se usan.
    No hace commit."""
    almacen = almacen_actual()
    for ref in referencias:
        archivo = db.scalar(select(Archivo).where(Archivo.referencia == ref, Archivo.eliminado_en.is_(None)))
        if archivo is None:
            continue
        archivo.eliminado_en = reloj.ahora()
        try:
            almacen.borrar(archivo.ruta_interna)
        except Exception as exc:  # un huérfano en el almacén es mejor que conservar el registro
            log.warning("archivo_no_borrado_del_almacen", referencia=ref, tipo=type(exc).__name__)


def a_salida(archivo: Archivo) -> dict[str, Any]:
    """Lo que sale por la API. Nunca la ruta interna."""
    return {
        "referencia": archivo.referencia,
        "proposito": archivo.proposito,
        "nombre": archivo.nombre_original,
        "tipo_contenido": archivo.tipo_contenido,
        "tamano": archivo.tamano,
        "sha256": archivo.sha256,
        "creado_en": archivo.creado_en,
        "url_contenido": f"/archivos/{archivo.referencia}/contenido",
    }
