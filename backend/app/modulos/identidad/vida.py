"""Prueba de vida: el servidor pide mirar de frente y luego tres cosas en un orden al azar (girar a cada lado y
acercarse). Cada foto se revisa apenas llega y solo se avanza cuando se ve de verdad lo que se pidió.
"""

import random
import uuid
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any, NoReturn

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad import fotos, imagen, rostro
from app.modulos.identidad.imagen import Foto
from app.modulos.identidad.modelos import EstadoPrueba, Paso, PruebaVida
from app.modulos.identidad.rostro import Rostro

MINUTOS_PARA_HACERLA = 5
MINUTOS_PARA_USARLA = 60  # entre terminarla y enviar la verificación
FOTOS_MALAS_MAXIMO = 25

ANCHO_MINIMO = 0.20  # del lado corto de la foto
DE_FRENTE = 0.17  # giro máximo para dar por «de frente»
GIRO_MINIMO = 0.17  # cuánto debe girar respecto a la foto de frente
MAS_CERCA = 1.22  # cuánto debe crecer el rostro
MISMA_PERSONA = 0.363  # el corte que publica OpenCV para SFace
MISMA_PERSONA_DE_LADO = 0.22  # de lado se parece menos a sí misma


class MotivoRostro(StrEnum):
    SIN_ROSTRO = "sin_rostro"
    VARIAS_PERSONAS = "varias_personas"
    LEJOS = "lejos"
    OSCURA = "oscura"
    BORROSA = "borrosa"
    NO_DE_FRENTE = "no_de_frente"
    FALTA_GIRAR = "falta_girar"
    OTRO_LADO = "otro_lado"
    FALTA_ACERCARSE = "falta_acercarse"
    OTRA_PERSONA = "otra_persona"


_TEXTOS: dict[MotivoRostro, tuple[str, str]] = {
    MotivoRostro.SIN_ROSTRO: ("No vemos tu rostro", "Ponlo dentro del marco, sin gafas oscuras, gorra ni tapabocas."),
    MotivoRostro.VARIAS_PERSONAS: ("Vemos más de un rostro", "Busca un lugar donde solo salgas tú."),
    MotivoRostro.LEJOS: ("Estás muy lejos", "Acerca el celular hasta que tu rostro llene el marco."),
    MotivoRostro.OSCURA: ("Hay muy poca luz", "Ponte frente a una ventana o una lámpara."),
    MotivoRostro.BORROSA: ("La foto salió movida", "Sostén el celular con firmeza un momento."),
    MotivoRostro.NO_DE_FRENTE: ("Mira de frente", "Mira directo a la cámara, sin girar la cabeza."),
    MotivoRostro.FALTA_GIRAR: ("Gira un poco más", "Mueve la cabeza, no el celular."),
    MotivoRostro.OTRO_LADO: ("Es hacia el otro lado", "Gira la cabeza hacia el lado contrario."),
    MotivoRostro.FALTA_ACERCARSE: ("Acércate un poco más", "Acerca el celular a tu rostro."),
    MotivoRostro.OTRA_PERSONA: ("No parece la misma persona", "Empieza de nuevo y hazlo sin que nadie te ayude."),
}


class _NoSirve(Exception):
    def __init__(self, motivo: MotivoRostro) -> None:
        self.motivo = motivo


def _simulada() -> bool:
    modo = obtener_settings().identidad
    if modo == "proveedor":
        raise ErrorClover(
            "PROVEEDOR_IDENTIDAD_NO_CONFIGURADO",
            "La verificación de identidad todavía no está disponible. Falta contratar el proveedor de identidad.",
            503,
        )
    return modo == "simulado"


# ---- Mirar una foto -------------------------------------------------------------------------------------------


def _rostro_unico(foto: Foto) -> Rostro:
    vistos = rostro.caras(foto, 0.6)
    if not vistos:
        raise _NoSirve(MotivoRostro.OSCURA if imagen.medir(foto).luz < 45 else MotivoRostro.SIN_ROSTRO)
    r = vistos[0]
    # Alguien al fondo no estorba; dos rostros parecidos en tamaño, sí.
    if any(o.ancho > 0.55 * r.ancho for o in vistos[1:]):
        raise _NoSirve(MotivoRostro.VARIAS_PERSONAS)
    if r.ancho < ANCHO_MINIMO * min(foto.shape[:2]):
        raise _NoSirve(MotivoRostro.LEJOS)
    cara = imagen.medir(rostro.retrato(foto, r))
    if cara.luz < 45:
        raise _NoSirve(MotivoRostro.OSCURA)
    if cara.nitidez < 12:
        raise _NoSirve(MotivoRostro.BORROSA)
    return r


def _comprobar(paso: Paso, foto: Foto, de_frente: Foto | None) -> None:
    """Lanza `_NoSirve` si en la foto no se ve lo que pedía el paso."""
    r = _rostro_unico(foto)
    if paso == Paso.FRENTE or de_frente is None:
        if abs(r.giro) > DE_FRENTE:
            raise _NoSirve(MotivoRostro.NO_DE_FRENTE)
        return
    base = rostro.caras(de_frente, 0.6)[0]
    if paso == Paso.CERCA:
        crecio = (r.ancho / min(foto.shape[:2])) / (base.ancho / min(de_frente.shape[:2]))
        if crecio < MAS_CERCA:
            raise _NoSirve(MotivoRostro.FALTA_ACERCARSE)
        if abs(r.giro) > DE_FRENTE * 1.3:
            raise _NoSirve(MotivoRostro.NO_DE_FRENTE)
    else:
        # La foto no va en espejo: al girar a su izquierda, la nariz va hacia la derecha de la foto.
        giro = (r.giro - base.giro) * (1 if paso == Paso.IZQUIERDA else -1)
        if giro < -GIRO_MINIMO:
            raise _NoSirve(MotivoRostro.OTRO_LADO)
        if giro < GIRO_MINIMO:
            raise _NoSirve(MotivoRostro.FALTA_GIRAR)
    minimo = MISMA_PERSONA if paso == Paso.CERCA else MISMA_PERSONA_DE_LADO
    if rostro.semejanza(de_frente, base, foto, r) < minimo:
        raise _NoSirve(MotivoRostro.OTRA_PERSONA)


def _nota_de_vida(foto: Foto) -> int:
    """Puntos básicos: qué tan lejos está de ser una foto de una pantalla o de un papel. Los giros ya se cumplieron."""
    return rostro.puntos(rostro.en_vivo(foto, rostro.caras(foto, 0.6)[0]), rostro.ESCALA_VIDA)


# ---- La prueba, paso a paso -----------------------------------------------------------------------------------


def _salida(p: PruebaVida) -> dict[str, Any]:
    abierta = p.estado == EstadoPrueba.ABIERTA
    return {
        "id": p.id,
        "estado": p.estado,
        "pasos": p.pasos,
        "hechos": p.hechos,
        "siguiente": p.pasos[p.hechos] if abierta else None,
        "selfie_ref": p.selfie_ref if p.estado == EstadoPrueba.COMPLETA else None,
        "vence_en": p.vence_en,
    }


def _leer(db: Session, usuario: Usuario, referencia: str) -> bytes:
    _, contenido = archivos.abrir_contenido(db, usuario, referencia)
    with contenido:
        return contenido.read()


def _borrar(db: Session, usuario: Usuario | None, referencia: str | None) -> None:
    if not referencia or usuario is None:
        return
    try:
        archivos.eliminar(db, usuario, referencia)
    except ErrorClover:  # ya no está, o quedó en una verificación enviada: ahí se conserva
        db.rollback()


def _cerrar(db: Session, p: PruebaVida, estado: EstadoPrueba) -> None:
    p.estado = estado
    ref, p.selfie_ref = p.selfie_ref, None
    db.commit()
    _borrar(db, db.get(Usuario, p.usuario_id), ref)


def empezar(db: Session, usuario: Usuario, autoriza: bool) -> dict[str, Any]:
    if not autoriza:
        raise ErrorClover(
            "BIOMETRIA_SIN_AUTORIZAR",
            "Autoriza comparar tu rostro con la cédula para seguir. También puedes hacerlo con una persona.",
            422,
        )
    _simulada()
    # Dos toques seguidos no abren dos: se espera a la primera y se cierra.
    db.execute(select(Usuario.id).where(Usuario.id == usuario.id).with_for_update())
    anterior = db.scalar(
        select(PruebaVida).where(PruebaVida.usuario_id == usuario.id, PruebaVida.estado == EstadoPrueba.ABIERTA)
    )
    if anterior is not None:
        _cerrar(db, anterior, EstadoPrueba.VENCIDA)
    resto = [Paso.IZQUIERDA, Paso.DERECHA, Paso.CERCA]
    random.SystemRandom().shuffle(resto)
    p = PruebaVida(
        usuario_id=usuario.id,
        pasos=[str(Paso.FRENTE), *map(str, resto)],
        hechos=0,
        intentos=0,
        estado=EstadoPrueba.ABIERTA,
        vence_en=reloj.ahora() + timedelta(minutes=MINUTOS_PARA_HACERLA),
    )
    db.add(p)
    auditoria.registrar(db, "identidad.prueba_iniciada", "usuario", usuario.id, usuario, {})
    db.commit()
    return _salida(p)


def _rechazar(db: Session, usuario: Usuario, p: PruebaVida, paso: str, motivo: MotivoRostro) -> NoReturn:
    p.intentos += 1
    p.ultimo_motivo = motivo
    reinicia = motivo == MotivoRostro.OTRA_PERSONA or p.intentos >= FOTOS_MALAS_MAXIMO
    if reinicia:
        auditoria.registrar(
            db, "identidad.prueba_fallida", "usuario", usuario.id, usuario, {"paso": paso, "motivo": str(motivo)}
        )
        _cerrar(db, p, EstadoPrueba.FALLIDA)
    else:
        db.commit()
    titulo, que_hacer = _TEXTOS[motivo]
    raise ErrorClover(
        "ROSTRO_NO_SIRVE",
        f"{titulo}. {que_hacer}",
        422,
        detalles={"motivo": str(motivo), "titulo": titulo, "paso": paso, "reinicia": reinicia},
    )


def dar_paso(db: Session, usuario: Usuario, prueba_id: uuid.UUID, paso: str, referencia: str) -> dict[str, Any]:
    p = db.scalar(select(PruebaVida).where(PruebaVida.id == prueba_id).with_for_update())
    if p is None or p.usuario_id != usuario.id:
        raise NoEncontrado("No encontramos esa prueba.")
    if archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.IDENTIDAD}) is None:
        raise ErrorClover("ARCHIVO_INVALIDO", "Sube la foto antes de mandarla.", 422)
    if p.estado == EstadoPrueba.ABIERTA and reloj.ahora() > p.vence_en:
        _cerrar(db, p, EstadoPrueba.VENCIDA)
    if p.estado != EstadoPrueba.ABIERTA:
        _borrar(db, usuario, referencia)
        raise Conflicto("PRUEBA_CERRADA", "Se acabó el tiempo. Empieza de nuevo.", detalles={"estado": p.estado})
    if paso != p.pasos[p.hechos]:
        raise Conflicto("PASO_EQUIVOCADO", "Ese no es el paso que sigue.", detalles={"siguiente": p.pasos[p.hechos]})
    simulada = _simulada()
    nota = 9700
    if not simulada:
        try:
            foto = imagen.abrir(_leer(db, usuario, referencia))
            de_frente = imagen.abrir(_leer(db, usuario, p.selfie_ref)) if p.selfie_ref else None
            _comprobar(Paso(paso), foto, de_frente)
            if paso in (Paso.FRENTE, Paso.CERCA):
                nota = _nota_de_vida(foto)
        except _NoSirve as e:
            try:
                _rechazar(db, usuario, p, paso, e.motivo)
            finally:
                _borrar(db, usuario, referencia)
        except ErrorClover:  # la foto no se pudo abrir
            _borrar(db, usuario, referencia)
            raise
    if paso in (Paso.FRENTE, Paso.CERCA):
        # Cuenta la mejor de las dos: una sola puede salir con un brillo raro.
        p.vida_pb = max(p.vida_pb or 0, nota)
    p.hechos += 1
    if paso == Paso.FRENTE:
        p.selfie_ref = referencia
    if p.hechos == len(p.pasos):
        p.estado = EstadoPrueba.COMPLETA
        p.completada_en = reloj.ahora()
        auditoria.registrar(
            db, "identidad.prueba_completa", "usuario", usuario.id, usuario, {"fotos_repetidas": p.intentos}
        )
    db.commit()
    if paso != Paso.FRENTE:
        _borrar(db, usuario, referencia)
    return _salida(p)


def nota_de(db: Session, usuario: Usuario, selfie_ref: str) -> int | None:
    """La nota de vida de esa selfie, o None si no salió de una prueba terminada hace poco."""
    p = db.scalar(
        select(PruebaVida).where(
            PruebaVida.usuario_id == usuario.id,
            PruebaVida.selfie_ref == selfie_ref,
            PruebaVida.estado == EstadoPrueba.COMPLETA,
            PruebaVida.completada_en >= reloj.ahora() - timedelta(minutes=MINUTOS_PARA_USARLA),
        )
    )
    return p.vida_pb if p else None


def selfie_por_enviar(db: Session, usuario: Usuario, desde: datetime | None) -> str | None:
    """La de la última prueba terminada, si todavía se puede usar y no va en una verificación."""
    p = db.scalar(
        select(PruebaVida)
        .where(
            PruebaVida.usuario_id == usuario.id,
            PruebaVida.estado == EstadoPrueba.COMPLETA,
            PruebaVida.selfie_ref.is_not(None),
            PruebaVida.completada_en >= reloj.ahora() - timedelta(minutes=MINUTOS_PARA_USARLA),
        )
        .order_by(PruebaVida.completada_en.desc())
        .limit(1)
    )
    if p is None or p.selfie_ref is None or (desde and p.completada_en and p.completada_en <= desde):
        return None
    return None if fotos.en_uso(db, p.selfie_ref) else p.selfie_ref


def trabajo_vencer(db: Session) -> int:
    """Cierra las que quedaron a medias y borra la selfie de las que se terminaron y nunca se enviaron."""
    ahora = reloj.ahora()
    a_medias = db.scalars(
        select(PruebaVida)
        .where(PruebaVida.estado == EstadoPrueba.ABIERTA, PruebaVida.vence_en < ahora)
        .with_for_update(skip_locked=True)
        .limit(100)
    ).all()
    for p in a_medias:
        _cerrar(db, p, EstadoPrueba.VENCIDA)
    sin_enviar = db.scalars(
        select(PruebaVida)
        .where(
            PruebaVida.estado == EstadoPrueba.COMPLETA,
            PruebaVida.selfie_ref.is_not(None),
            PruebaVida.completada_en < ahora - timedelta(minutes=2 * MINUTOS_PARA_USARLA),
        )
        .with_for_update(skip_locked=True)
        .limit(100)
    ).all()
    for p in sin_enviar:
        # Si ya va en una verificación, `eliminar` responde que está en uso y la foto se queda.
        ref, p.selfie_ref = p.selfie_ref, None
        db.commit()
        _borrar(db, db.get(Usuario, p.usuario_id), ref)
    return len(a_medias) + len(sin_enviar)
