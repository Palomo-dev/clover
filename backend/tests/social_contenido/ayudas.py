"""Ayudas de las pruebas de social_contenido."""

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido.comun import sin_tildes
from app.modulos.social_contenido.modelos import EstadoVideo, Riesgo, Video
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario

MP4 = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2" + b"\x00\x00\x00\x08free" + b"\x00" * 64
PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
    b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)
TEXTO_OK = "Así es la Yamaha MT-03 2027 que rifamos. Sorteo con la Lotería de Medellín. Boleto a $ 80.000."


def subir_archivo(
    cliente: Any, token: str, contenido: bytes = MP4, proposito: str = "video_contenido", nombre: str = "moto.mp4"
) -> str:
    tipo = "video/mp4" if nombre.endswith(".mp4") else "image/png"
    r = cliente.post(
        "/archivos",
        headers=cabeceras(token),
        data={"proposito": proposito},
        files={"archivo": (nombre, contenido, tipo)},
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def datos_video(rifa: Rifa, ref: str, **k: Any) -> dict[str, Any]:
    return {
        "rifa_codigo": rifa.codigo,
        "archivo_ref": ref,
        "texto": TEXTO_OK,
        "duracion_segundos": 30,
        "ancho": 1080,
        "alto": 1920,
        **k,
    }


def enviar_video(cliente: Any, token: str, rifa: Rifa, **k: Any) -> dict[str, Any]:
    ref = subir_archivo(cliente, token)
    r = cliente.post("/rifador/videos", headers=cabeceras(token), json=datos_video(rifa, ref, **k))
    assert r.status_code == 201, r.text
    return r.json()


def moderador(db: Session, nombres: str = "Santiago", apellidos: str = "Mejía") -> tuple[Usuario, str]:
    return crear_usuario(db, (Rol.MODERACION,), nombres, apellidos)


def escenario(db: Session, cantidad: int = 100, **k: Any) -> tuple[Usuario, str, Rifa]:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=cantidad, precio=80_000, valor_premio=4_000_000, **k)
    return rifador, token, rifa


def video_directo(
    db: Session,
    rifa: Rifa,
    estado: str = EstadoVideo.PUBLICADO,
    publicado_en: datetime | None = None,
    texto: str = TEXTO_OK,
    riesgo: str = Riesgo.BAJO,
    recibido_en: datetime | None = None,
) -> Video:
    """Inserta un video sin pasar por la API (para pruebas del feed y del orden)."""
    ahora = reloj.ahora()
    recibido = recibido_en or ahora
    v = Video(
        rifa_id=rifa.id,
        rifador_id=rifa.rifador_id,
        estado=estado,
        texto=texto,
        archivo_ref="ARC-PRUEBA",
        duracion_segundos=30,
        ancho=1080,
        alto=1920,
        fuente={},
        chequeos=[],
        riesgo=riesgo,
        recibido_en=recibido,
        vence_en=recibido + timedelta(hours=24),
        historial=[],
        publicado_en=(publicado_en or ahora) if estado == EstadoVideo.PUBLICADO else None,
    )
    db.add(v)
    db.commit()
    db.refresh(v)
    return v


def rifa_en_venta(db: Session, rifador: Usuario, **k: Any) -> Rifa:
    k.setdefault("cantidad", 100)
    return crear_rifa(db, rifador, estado=EstadoRifa.EN_VENTA, **k)


def crear_usuario_con_alias(db: Session, *args: Any, **k: Any) -> tuple[Usuario, str]:
    """Como `crear_usuario`, con el alias que la persona puso en su cuenta: «Andrés Mejía» -> «andres.m»."""
    u, token = crear_usuario(db, *args, **k)
    u.alias = f"{sin_tildes(u.nombres or '').split()[0]}.{sin_tildes(u.apellidos or '')[:1]}"
    db.commit()
    return u, token
