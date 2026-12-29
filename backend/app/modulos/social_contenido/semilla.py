"""Datos de ejemplo para ensayo (los llama `scripts.sembrar` después de la semilla del núcleo).

Idempotente y aditivo: no toca lo que ya existe. Por cada rifa en venta (hasta 6) crea un video publicado; en la
primera, además, uno en revisión con riesgo alto para la cola de A13. Laura sigue a su rifador, y hay preguntas
(una respondida y dos pendientes) en la primera rifa. Los perfiles quedan privados por defecto.
"""

import tempfile
from datetime import timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import contenido, gustos, reconocimiento, relaciones, videos
from app.modulos.social_contenido.adaptador_video import PROPOSITO_VIDEO
from app.modulos.social_contenido.modelos import (
    EstadoVideo,
    Guardado,
    Pregunta,
    RifaGuardada,
    Seguimiento,
    TipoSenal,
    Video,
)

# Animaciones con los dibujos de la marca (`videos_ejemplo/generar.mjs`): se reproducen en iPhone, Android y web.
CARPETA_VIDEOS = Path(__file__).parent / "videos_ejemplo"
SEGUNDOS, ANCHO, ALTO = 15, 720, 1280
VIDEO_DE = {
    "Motos": "motos",
    "Electrodomésticos": "electrodomesticos",
    "Celulares": "tecnologia",
    "Tecnología": "tecnologia",
}


def contenido_de(rifa: Rifa) -> bytes:
    nombre = "combo" if rifa.es_combo else VIDEO_DE.get(rifa.categoria or "", "general")
    return (CARPETA_VIDEOS / f"{nombre}.mp4").read_bytes()


def _archivo(db: Session, dueno: Usuario, nombre: str, contenido: bytes) -> str:
    with tempfile.TemporaryFile() as tmp:
        tmp.write(contenido)
        tmp.seek(0)
        return archivos.subir(db, dueno, PROPOSITO_VIDEO, nombre, tmp, len(contenido)).referencia


def _video(db: Session, rifa: Rifa, texto: str, estado: str, horas_atras: int) -> Video:
    dueno = db.get(Usuario, rifa.rifador_id)
    assert dueno is not None
    contenido = contenido_de(rifa)
    ref = _archivo(db, dueno, f"{rifa.codigo.lower()}-{horas_atras}.mp4", contenido)
    ahora = reloj.ahora()
    recibido = ahora - timedelta(hours=horas_atras)
    chequeos = videos.calcular_chequeos(db, rifa, texto, ANCHO, ALTO, SEGUNDOS)
    v = Video(
        rifa_id=rifa.id,
        rifador_id=rifa.rifador_id,
        estado=estado,
        texto=texto,
        archivo_ref=ref,
        nombre_archivo=f"{rifa.codigo.lower()}.mp4",
        tamano=len(contenido),
        duracion_segundos=SEGUNDOS,
        ancho=ANCHO,
        alto=ALTO,
        fuente={"servicio": "simulado", "conversion": "ninguna", "semilla": True},
        chequeos=chequeos,
        riesgo=videos.riesgo_de(chequeos, 0),
        recibido_en=recibido,
        vence_en=recibido + timedelta(hours=24),
        publicado_en=recibido + timedelta(hours=1) if estado == EstadoVideo.PUBLICADO else None,
        decidido_en=recibido + timedelta(hours=1) if estado == EstadoVideo.PUBLICADO else None,
        historial=[{"en": recibido.isoformat(), "actor": "Clover", "texto": "Envió el video a revisión"}],
    )
    db.add(v)
    db.flush()
    return v


def _usuario(db: Session, correo: str) -> Usuario | None:
    return db.scalar(select(Usuario).where(func.lower(Usuario.correo) == correo))


def ensayo(db: Session) -> list[str]:
    # La semilla corre sin armar la app: registra aquí los propósitos de archivo (idempotente).
    from app.modulos.archivos import tipos
    from app.modulos.social_contenido import adaptador_video

    tipos.registrar_proposito(adaptador_video.PROPOSITO_VIDEO, adaptador_video.LIMITE_VIDEO)
    tipos.registrar_proposito(adaptador_video.PROPOSITO_PORTADA, adaptador_video.LIMITE_PORTADA)
    lineas: list[str] = []
    rifas = list(
        db.scalars(
            select(Rifa).where(Rifa.estado == EstadoRifa.EN_VENTA).order_by(Rifa.publicada_en, Rifa.codigo).limit(6)
        )
    )
    creados = 0
    for i, rifa in enumerate(rifas):
        if db.scalar(select(Video.id).where(Video.rifa_id == rifa.id).limit(1)):
            continue
        precio = f"{rifa.precio_boleto or 0:,}".replace(",", ".")
        texto = f"Así es {rifa.nombre_premio}. Sorteo con la lotería el día de la ficha. Boleto a $ {precio}."[:150]
        _video(db, rifa, texto, EstadoVideo.PUBLICADO, horas_atras=6 + i)
        creados += 1
        if i == 0:
            _video(db, rifa, "Aquí gana seguro el que se anima. ¡Últimos boletos!", EstadoVideo.EN_REVISION, 2)
            creados += 1
    lineas.append(f"Videos creados: {creados} (en {len(rifas)} rifas en venta)")
    # Con el analizador simulado: los premios de cada video ya reconocidos y cuánta gente se interesa en cada rifa.
    vistos = reconocimiento.reconocer_pendientes(db)
    contenido.declarar_pendientes(db)
    lineas.append(f"Premios reconocidos en {vistos} videos; {gustos.tomar_pulso(db)} rifas con interés reciente")

    laura = _usuario(db, "laura@ejemplo.com")
    if laura is not None:
        relaciones.perfil_de(db, laura.id)
        if rifas:
            # Guardó el primer video: con eso «Lo que te gusta» tiene algo que mostrar.
            guardado = db.scalar(
                select(Video).where(Video.rifa_id == rifas[0].id, Video.estado == EstadoVideo.PUBLICADO)
            )
            if guardado is not None:
                fila = {"usuario_id": laura.id, "video_id": guardado.id, "guardado_en": reloj.ahora()}
                db.execute(insert(Guardado).values(**fila).on_conflict_do_nothing())
                rifa_guardada = {"usuario_id": laura.id, "rifa_id": rifas[0].id, "guardada_en": reloj.ahora()}
                db.execute(insert(RifaGuardada).values(**rifa_guardada).on_conflict_do_nothing())
                gustos.al_hacer(db, laura.id, TipoSenal.GUARDADO, rifas[0].id, rifas[0].id)
            db.execute(
                insert(Seguimiento)
                .values(seguidor_id=laura.id, seguido_id=rifas[0].rifador_id)
                .on_conflict_do_nothing()
            )
        lineas.append("laura.r sigue al rifador de la primera rifa en venta (perfil privado por defecto)")

    if rifas and not db.scalar(select(Pregunta.id).where(Pregunta.rifa_id == rifas[0].id).limit(1)):
        preguntas: list[tuple[str, str, str | None]] = [
            (
                "andres.m@ejemplo.com",
                "¿El premio se entrega con todos los papeles a nombre de quien gane?",
                "Sí. Se entrega con factura y papeles a nombre de quien gane. Los trámites corren por nuestra cuenta.",
            ),
            ("juanca88@ejemplo.com", "¿Puedo recoger el premio en otra ciudad?", None),
            ("diana.s@ejemplo.com", "¿Qué pasa si no se venden todos los boletos?", None),
        ]
        ahora = reloj.ahora()
        hechas = 0
        for n, (correo, texto, respuesta) in enumerate(preguntas):
            autor = _usuario(db, correo)
            if autor is None:
                continue
            relaciones.perfil_de(db, autor.id)
            p: dict[str, Any] = {
                "rifa_id": rifas[0].id,
                "autor_id": autor.id,
                "texto": texto,
                "creada_en": ahora - timedelta(hours=10 - n),
            }
            if respuesta:
                p.update(
                    respuesta=respuesta, respondida_por=rifas[0].rifador_id, respondida_en=ahora - timedelta(hours=8)
                )
            db.add(Pregunta(**p))
            hechas += 1
        lineas.append(f"Preguntas creadas en {rifas[0].codigo}: {hechas}")
    db.commit()
    return lineas
