"""Revisión de las fotos que ve mucha gente, antes de publicarlas.

- Pasan por revisión la foto de un grupo, la de una novedad del canal y las que se mandan a un grupo público. Las de
  un chat o un grupo privado se envían de una vez y se pueden reportar.
- El texto sale de una vez; la foto, cuando se aprueba. Mientras tanto solo la ve quien la subió, con su estado. A los
  demás se les dice cuántas fotos siguen en revisión.
- El grupo conserva la foto anterior hasta que se apruebe la nueva.
- `revision_automatica` (área «fotos») aprueba lo claro si está encendida; lo demás lo decide una persona en
  `/admin/fotos`. Una foto sin fila aquí es de antes de esta revisión: ya se veía y se sigue viendo.

    enviar_a_revision(db, conv, usuario, referencia, mensaje=None)   # sin commit
    de_mensajes(db, mensajes) · salida_adjuntos(m, fotos, lector_id) · la_puede_ver(db, m, referencia, usuario_id)
    del_grupo(db, conv, usuario) · retirar(db, …)
    aprobar_por_sistema(db, foto_id) · devolver_a_revision(db, foto_id, actor)      # los usa revision_automatica
    cola(db, pag, estado) · decidir(db, actor, codigo, decision, motivo_codigo, motivo_detalle)
"""

import uuid
from collections.abc import Iterable
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.analisis import CLARO_PB, AnalisisFoto, AnalisisNoDisponible, analisis
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.identidad import imagen
from app.modulos.identidad import texto as lector
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido.escucha import dicho
from app.modulos.social_contenido.vision import cuidado, qr
from app.modulos.social_mensajes import timbre
from app.modulos.social_mensajes.modelos import (
    Conversacion,
    EstadoFoto,
    EstadoMensaje,
    Foto,
    Mensaje,
    TipoConversacion,
)
from app.modulos.social_mensajes.reglas import LISTA_RECHAZAR_FOTO

TEXTO_ESTADO = {
    EstadoFoto.EN_REVISION: "Estamos revisando tu foto. Los demás la ven cuando la aprobemos.",
    EstadoFoto.PUBLICADA: "Publicada",
    EstadoFoto.RECHAZADA: "No publicamos esta foto",
    EstadoFoto.RETIRADA: "La quitaste",
}
_SIN_PUBLICAR = (EstadoFoto.EN_REVISION, EstadoFoto.RECHAZADA)
SEGURIDAD_LETRA = 80


def analizar(db: Session, f: Foto) -> AnalisisFoto:
    """Lo que ve el reconocedor propio (o, en las pruebas, `core/analisis.py`). `AnalisisNoDisponible` si no abre."""
    if analisis().nombre != "propio":
        return analisis().foto(f.referencia)
    try:
        archivo = archivos.de_referencia(db, f.referencia)
        with archivos.abrir(archivo) as flujo:
            foto = imagen.abrir(flujo.read(), ("JPEG", "PNG", "WEBP"))
    except (ErrorClover, OSError) as e:
        raise AnalisisNoDisponible("La foto no abre.") from e
    visto = cuidado.de_foto(foto)
    dice = " ".join(r.texto for r in lector.letreros(foto) if r.seguridad >= SEGURIDAD_LETRA)
    odio = next((h.frase for h in dicho.en_texto(dice) if h.tipo == "odio"), None)
    fuerte = [n for n, si in (("un arma", visto.armas), ("un desnudo", visto.desnudos)) if si]
    parece = "Parece que" if visto.sin_violencia_pb <= CLARO_PB else "No es claro si"
    detalles = {
        "adultos": "Parece que sale un menor de edad." if visto.menores else "",
        "contacto": "Muestra un código QR." if qr.ajeno(foto) else "",
        "violencia": f"{parece} sale {' y '.join(fuerte)}." if fuerte else f"Dice «{odio}»." if odio else "",
    }
    return AnalisisFoto(
        solo_adultos_pb=visto.solo_adultos_pb,
        sin_violencia_pb=0 if odio else visto.sin_violencia_pb,
        texto_en_pantalla=dice,
        detalles={k: v for k, v in detalles.items() if v},
    )


def pide_revision(conv: Conversacion) -> bool:
    """¿Las fotos que se mandan a esta conversación las puede ver cualquiera que llegue?"""
    return conv.tipo == TipoConversacion.CANAL or (conv.tipo == TipoConversacion.GRUPO and conv.publico)


def enviar_a_revision(
    db: Session, conv: Conversacion, usuario_id: uuid.UUID, referencia: str, mensaje: Mensaje | None = None
) -> Foto:
    if mensaje is None:
        _retirar(db, [f for f in _del_grupo(db, conv) if f.estado in _SIN_PUBLICAR])  # solo cuenta la última
    f = Foto(
        referencia=referencia,
        conversacion_id=conv.id,
        mensaje_id=mensaje.id if mensaje is not None else None,
        usuario_id=usuario_id,
        estado=EstadoFoto.EN_REVISION,
        subida_en=reloj.ahora(),
    )
    db.add(f)
    db.flush()
    db.refresh(f)
    eventos.publicar(db, "foto.recibida", {"foto_id": str(f.id), "conversacion_id": str(conv.id)})
    return f


def revisar_lo_anterior(db: Session, conv: Conversacion) -> None:
    """El grupo se volvió público: lo que se mandó en privado pasa a revisión antes de que lo vea gente nueva."""
    con_fila = set(db.scalars(select(Foto.referencia).where(Foto.conversacion_id == conv.id)))
    con_fotos = select(Mensaje).where(
        Mensaje.conversacion_id == conv.id,
        Mensaje.estado == EstadoMensaje.VISIBLE,
        func.jsonb_array_length(Mensaje.adjuntos) > 0,
    )
    for m in db.scalars(con_fotos.order_by(Mensaje.secuencia)).all():
        for ref in m.adjuntos:
            if ref not in con_fila and m.autor_id is not None:
                enviar_a_revision(db, conv, m.autor_id, ref, m)


# ---- Lo que ve cada quien --------------------------------------------------------------------------------------


def de_mensajes(db: Session, lista: Iterable[Mensaje]) -> dict[tuple[uuid.UUID, str], Foto]:
    ids = [m.id for m in lista if m.adjuntos]
    if not ids:
        return {}
    return {(f.mensaje_id, f.referencia): f for f in db.scalars(select(Foto).where(Foto.mensaje_id.in_(ids)))}  # type: ignore[misc]


def _texto(f: Foto) -> str:
    if f.estado == EstadoFoto.RECHAZADA and f.motivo_texto:
        return f"{TEXTO_ESTADO[EstadoFoto.RECHAZADA]}: {_minuscula(f.motivo_texto)}."
    return TEXTO_ESTADO[EstadoFoto(f.estado)]


def _minuscula(t: str) -> str:
    return t[:1].lower() + t[1:].rstrip(".")


def salida_adjuntos(
    m: Mensaje, fotos: dict[tuple[uuid.UUID, str], Foto], lector_id: uuid.UUID
) -> tuple[list[dict[str, Any]], int]:
    """(las fotos que esta persona ve, cuántas siguen en revisión)."""
    salida, esperan = [], 0
    for ref in m.adjuntos:
        f = fotos.get((m.id, ref))
        estado = EstadoFoto(f.estado) if f is not None else EstadoFoto.PUBLICADA
        esperan += estado == EstadoFoto.EN_REVISION
        if estado != EstadoFoto.PUBLICADA and m.autor_id != lector_id:
            continue
        item = {"referencia": ref, "url": f"/mensajes/adjuntos/{ref}", "estado": str(estado), "estado_texto": None}
        if f is not None and estado != EstadoFoto.PUBLICADA:
            item["estado_texto"] = _texto(f)
        salida.append(item)
    return salida, esperan


def la_puede_ver(db: Session, m: Mensaje, referencia: str, usuario_id: uuid.UUID) -> bool:
    if m.autor_id == usuario_id:
        return True
    f = db.scalar(select(Foto).where(Foto.mensaje_id == m.id, Foto.referencia == referencia))
    return f is None or f.estado == EstadoFoto.PUBLICADA


def _del_grupo(db: Session, conv: Conversacion) -> list[Foto]:
    q = select(Foto).where(Foto.conversacion_id == conv.id, Foto.mensaje_id.is_(None))
    return list(db.scalars(q.order_by(Foto.subida_en.desc(), Foto.codigo.desc())))


def del_grupo(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> dict[str, Any] | None:
    """La foto nueva del grupo mientras no se publica: solo para quien la subió."""
    f = next((x for x in _del_grupo(db, conv) if x.estado in _SIN_PUBLICAR), None)
    if f is None or f.usuario_id != usuario_id:
        return None
    return {
        "referencia": f.referencia,
        "url": f"/archivos/{f.referencia}/contenido",
        "estado": f.estado,
        "estado_texto": _texto(f),
        "subida_en": reloj.en_zona(f.subida_en),
    }


# ---- Cambios de estado (sin commit) ----------------------------------------------------------------------------


def _retirar(db: Session, lista: Iterable[Foto]) -> None:
    for f in lista:
        if f.estado in (EstadoFoto.EN_REVISION, EstadoFoto.PUBLICADA, EstadoFoto.RECHAZADA):
            f.estado = EstadoFoto.RETIRADA
    db.flush()


def retirar_del_grupo(db: Session, conv: Conversacion) -> None:
    _retirar(db, _del_grupo(db, conv))


def retirar_de_mensaje(db: Session, m: Mensaje) -> None:
    _retirar(db, db.scalars(select(Foto).where(Foto.mensaje_id == m.id)).all())


def _bloquear(db: Session, foto_id: uuid.UUID) -> Foto | None:
    return db.get(Foto, foto_id, with_for_update=True, populate_existing=True)


def _decidir(db: Session, f: Foto, estado: EstadoFoto, actor: Usuario | None, **extra: Any) -> None:
    ahora = reloj.ahora()
    f.estado, f.decidida_en, f.decidida_por = str(estado), ahora, actor.id if actor else None
    conv = db.get(Conversacion, f.conversacion_id, with_for_update=True, populate_existing=True)
    assert conv is not None
    if f.mensaje_id is None:
        if estado == EstadoFoto.PUBLICADA:
            _retirar(db, [x for x in _del_grupo(db, conv) if x.id != f.id and x.estado == EstadoFoto.PUBLICADA])
            conv.foto_ref = f.referencia
        elif conv.foto_ref == f.referencia:
            conv.foto_ref = None
    else:
        m = db.get(Mensaje, f.mensaje_id)
        assert m is not None
        m.cambiado_en = ahora
    accion = {EstadoFoto.PUBLICADA: "publicada", EstadoFoto.RECHAZADA: "rechazada"}.get(estado, "devuelta_a_revision")
    datos = {"objeto": _objeto(conv, f), "conversacion": conv.codigo, "automatica": actor is None, **extra}
    auditoria.registrar(db, f"foto.{accion}", "foto", f.codigo, actor, datos)
    if estado != EstadoFoto.EN_REVISION:
        eventos.publicar(
            db,
            "foto.decidida",
            {"foto_id": str(f.id), "estado": str(estado), "actor_id": str(actor.id) if actor else None},
        )
    db.flush()


def aprobar_por_sistema(db: Session, foto_id: uuid.UUID) -> bool:
    f = _bloquear(db, foto_id)
    if f is None or f.estado != EstadoFoto.EN_REVISION:
        return False
    _decidir(db, f, EstadoFoto.PUBLICADA, None)
    return True


def devolver_a_revision(db: Session, foto_id: uuid.UUID, actor: Usuario) -> bool:
    """La muestra encontró un error: deja de verse mientras la mira otra persona."""
    f = _bloquear(db, foto_id)
    if f is None or f.estado != EstadoFoto.PUBLICADA:
        return False
    _decidir(db, f, EstadoFoto.EN_REVISION, actor)
    f.decidida_en = f.decidida_por = None
    return True


# ---- Panel -----------------------------------------------------------------------------------------------------


def _objeto(conv: Conversacion, f: Foto) -> str:
    if f.mensaje_id is None:
        return "grupo"
    return "novedad" if conv.tipo == TipoConversacion.CANAL else "mensaje"


_OBJETO_VISIBLE = {
    "grupo": "Foto de un grupo",
    "novedad": "Foto de una novedad",
    "mensaje": "Foto en un grupo público",
}


def nombre_de(db: Session, f: Foto) -> str:
    conv = db.get(Conversacion, f.conversacion_id)
    assert conv is not None
    return _OBJETO_VISIBLE[_objeto(conv, f)]


def _fila(db: Session, f: Foto) -> dict[str, Any]:
    conv, quien = db.get(Conversacion, f.conversacion_id), db.get(Usuario, f.usuario_id)
    assert conv is not None and quien is not None
    rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
    m = db.get(Mensaje, f.mensaje_id) if f.mensaje_id else None
    objeto = _objeto(conv, f)
    return {
        "codigo": f.codigo,
        "estado": f.estado,
        "objeto": objeto,
        "objeto_visible": _OBJETO_VISIBLE[objeto],
        "foto_url": f"/archivos/{f.referencia}/contenido",
        "texto": m.texto if m is not None else None,
        "conversacion": {"codigo": conv.codigo, "nombre": conv.nombre, "publico": conv.publico},
        "rifa_codigo": rifa.codigo if rifa else None,
        "subida_por": {"codigo": quien.codigo, "nombre": quien.nombre_publico},
        "subida_en": reloj.en_zona(f.subida_en),
        "decidida_en": reloj.en_zona(f.decidida_en),
        "motivo_codigo": f.motivo_codigo,
        "motivo": f.motivo_texto,
        "motivo_detalle": f.motivo_detalle,
        "revision_automatica": proveedores.obtener("revision_automatica").de(db, "fotos", str(f.id)),
    }


def cola(db: Session, pag: Paginacion, estado: str) -> tuple[list[dict[str, Any]], int]:
    filtro = [] if estado == "todas" else [Foto.estado == estado]
    total = db.scalar(select(func.count()).select_from(Foto).where(*filtro)) or 0
    q = select(Foto).where(*filtro).order_by(Foto.subida_en, Foto.codigo).offset(pag.desde).limit(pag.por_pagina)
    return [_fila(db, f) for f in db.scalars(q)], total


def _avisar_rechazo(db: Session, f: Foto) -> None:
    conv, quien = db.get(Conversacion, f.conversacion_id), db.get(Usuario, f.usuario_id)
    assert conv is not None and quien is not None
    canal = conv.tipo == TipoConversacion.CANAL
    app = "rifadores" if canal else "ambas" if quien.tiene_rol(Rol.RIFADOR) else "compradores"
    donde = "de tu novedad" if canal else f"de {conv.nombre}" if f.mensaje_id is None else f"en {conv.nombre}"
    proveedores.obtener("avisos").avisar(
        db,
        f.usuario_id,
        "foto_revisada",
        f"No publicamos la foto {donde}",
        f"{(f.motivo_texto or '').rstrip('.')}. Puedes subir otra.",
        clave=f"foto:{f.codigo}:rechazada",
        app=app,
        enlace=("mi_conversacion" if canal else "conversacion", {"conversacion": conv.id}),
    )


def decidir(
    db: Session,
    actor: Usuario,
    codigo: str,
    decision: str,
    motivo_codigo: str | None = None,
    motivo_detalle: str | None = None,
) -> dict[str, Any]:
    """Publicar la foto o rechazarla con motivo. Una publicada también se puede quitar. Hace commit."""
    f = db.scalar(
        select(Foto).where(Foto.codigo == codigo.upper()).with_for_update().execution_options(populate_existing=True)
    )
    if f is None:
        raise NoEncontrado("No encontramos esa foto.", "FOTO_NO_ENCONTRADA")
    if f.usuario_id == actor.id:
        raise SinPermiso("No puedes decidir sobre tu propia foto. Pásala a otra persona del equipo.")
    aprobar = decision == "aprobar"
    if f.estado not in ((EstadoFoto.EN_REVISION,) if aprobar else (EstadoFoto.EN_REVISION, EstadoFoto.PUBLICADA)):
        raise Conflicto("FOTO_YA_DECIDIDA", "Esta foto ya no está en revisión.", detalles={"estado": f.estado})
    if aprobar:
        revision = proveedores.obtener("revision_automatica")
        revision.exigir_para_aprobar(db, "fotos", str(f.id), actor, motivo_detalle)
        explicacion = (motivo_detalle or "").strip()  # por qué se publica lo que frenó la revisión automática
        _decidir(db, f, EstadoFoto.PUBLICADA, actor, **({"explicacion": explicacion} if explicacion else {}))
        mensaje = "Foto publicada."
    else:
        m = motivos.validar(db, LISTA_RECHAZAR_FOTO, motivo_codigo, motivo_detalle)
        f.motivo_codigo, f.motivo_texto, f.motivo_detalle = m.codigo, m.texto, (motivo_detalle or "").strip() or None
        _decidir(db, f, EstadoFoto.RECHAZADA, actor, motivo_codigo=m.codigo)
        _avisar_rechazo(db, f)
        mensaje = "Foto rechazada. Le avisamos a quien la subió."
    db.commit()
    timbre.tocar()
    return {"mensaje": mensaje, "foto": _fila(db, f)}
