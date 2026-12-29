"""Objetivos de reporte que este módulo registra (`proveedores.registrar_objetivo_reporte`): video, pregunta, perfil.

El identificador es el código público: `VD-00001`, `PR-00001` o el código del usuario (`US-…`).
`describir` no escribe; `ocultar` no hace commit (lo hace quien modera, en su transacción).
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import comun, relaciones
from app.modulos.social_contenido.modelos import EstadoVideo, OrigenOcultamiento, OrigenRetiro, Pregunta, Video
from app.modulos.social_contenido.videos import _nombre_panel, _retirar


def _actor(db: Session, actor_id: uuid.UUID | None) -> Usuario | None:
    return db.get(Usuario, actor_id) if actor_id else None


class ObjetivoVideo:
    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        v = db.scalar(select(Video).where(Video.codigo == objetivo_id.strip().upper()))
        if v is None:
            return None
        rifa = db.get(Rifa, v.rifa_id)
        return {
            "titulo": f"Video {v.codigo} · {rifa.nombre_premio if rifa else ''}".strip(" ·"),
            "dueno_id": str(v.rifador_id),
            "enlace": f"/admin/videos/{v.codigo}",
            "contexto": {
                "estado": v.estado,
                "titulo_video": v.titulo,
                "texto": v.texto,
                "rifa_codigo": rifa.codigo if rifa else None,
                "autorizacion": rifa.numero_autorizacion if rifa else None,
            },
        }

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        v = db.scalar(select(Video).where(Video.codigo == objetivo_id.strip().upper()).with_for_update())
        if v is None or v.estado not in (EstadoVideo.PUBLICADO, EstadoVideo.EN_REVISION):
            return False
        actor = _actor(db, actor_id)
        _retirar(db, v, OrigenRetiro.MODERACION, motivo, actor, _nombre_panel(actor))
        return True


class ObjetivoPregunta:
    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        p = db.scalar(select(Pregunta).where(Pregunta.codigo == objetivo_id.strip().upper()))
        if p is None:
            return None
        rifa = db.get(Rifa, p.rifa_id)
        return {
            "titulo": f"Pregunta {p.codigo} en {rifa.nombre_premio if rifa else 'una rifa'}",
            "dueno_id": str(p.autor_id),
            "enlace": f"/rifas/{rifa.codigo}/preguntas" if rifa else None,
            "contexto": {"texto": p.texto, "respuesta": p.respuesta, "oculta": p.oculta},
        }

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        p = db.scalar(select(Pregunta).where(Pregunta.codigo == objetivo_id.strip().upper()).with_for_update())
        if p is None or p.oculta:
            return False
        p.oculta = True
        p.oculta_origen = OrigenOcultamiento.MODERACION
        p.oculta_motivo = (motivo or "")[:500] or None
        p.oculta_por = actor_id
        p.oculta_en = comun.ahora()
        auditoria.registrar(
            db,
            "pregunta.ocultada",
            "pregunta",
            p.codigo,
            _actor(db, actor_id),
            {"origen": "moderacion", "motivo": p.oculta_motivo},
        )
        return True


class ObjetivoPerfil:
    """Perfil social de un usuario. Ocultar = quitar la foto y dejarlo privado (solo el alias)."""

    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        try:
            u = comun.usuario_por_codigo(db, objetivo_id)
        except ErrorClover:
            return None
        perfil = relaciones.perfil_de(db, u.id, crear=False)
        return {
            "titulo": f"Perfil de {relaciones.nombre_visible(db, u)}",
            "dueno_id": str(u.id),
            "enlace": f"/compradores/{perfil.alias}" if perfil else None,
            "contexto": {"alias": perfil.alias if perfil else None, "tiene_foto": bool(perfil and perfil.foto_ref)},
        }

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        try:
            u = comun.usuario_por_codigo(db, objetivo_id)
        except ErrorClover:
            return False
        perfil = relaciones.perfil_de(db, u.id, crear=False)
        if perfil is None:
            return False
        perfil.foto_ref = None
        perfil.mostrar_foto = perfil.mostrar_intereses = perfil.mostrar_siguiendo = perfil.mostrar_premios = False
        perfil.actualizado_en = comun.ahora()
        auditoria.registrar(
            db, "social.perfil_ocultado", "usuario", u.codigo, _actor(db, actor_id), {"motivo": (motivo or "")[:200]}
        )
        return True
