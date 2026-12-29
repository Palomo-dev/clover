"""Lo que la revisión automática le ofrece al resto (`proveedores.obtener("revision_automatica")`)."""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.revision_automatica import motor
from app.modulos.revision_automatica.modelos import Accion, Color, EstadoMuestra, Modo, Muestra, Revision

MINIMO_EXPLICACION = 20
COLOR_TEXTO = {Color.VERDE: "Todo claro", Color.AMARILLO: "Hay una duda", Color.ROJO: "Se frenó"}


def resumen(r: Revision) -> dict[str, Any]:
    """Lo que ve en su cola quien decide: el color y por qué."""
    return {
        "codigo": r.codigo,
        "color": r.color,
        "texto": COLOR_TEXTO[Color(r.color)] if r.color else "Sin revisar todavía",
        "accion": r.accion,
        "en_observacion": r.modo == Modo.OBSERVACION,
        "razones": [
            {"clave": c["clave"], "titulo": c["titulo"], "color": c["color"], "detalle": c["detalle"]}
            for c in sorted(r.condiciones, key=lambda c: c["color"] != Color.ROJO)
            if c["color"] != Color.VERDE
        ],
        "puntajes": [
            {"clave": c["clave"], "valor_pb": c["valor_pb"], "minimo_pb": c["minimo_pb"]}
            for c in r.condiciones
            if c.get("valor_pb") is not None and c.get("minimo_pb") is not None
        ],
        "version_reglas": r.version_reglas,
        "revisada_en": r.revisada_en.astimezone(reloj.ZONA_NEGOCIO) if r.revisada_en else None,
    }


class RevisionClover:
    def identidad(self, db: Session, verificacion: Any, perfil: Any, respuesta: Any) -> bool:
        """True si la identidad se aprueba sola. Si no, la ve una persona: nunca se rechaza aquí. Sin commit."""
        r = motor.revisar_identidad(db, verificacion, perfil, respuesta)
        return r is not None and r.accion == Accion.APROBADA_SOLA

    def de(self, db: Session, area: str, objeto_id: str) -> dict[str, Any] | None:
        r = motor.ultima(db, area, objeto_id)
        return resumen(r) if r is not None else None

    def de_varios(self, db: Session, area: str, objetos: list[str]) -> dict[str, dict[str, Any]]:
        filas = db.scalars(
            select(Revision)
            .where(Revision.area == area, Revision.objeto_id.in_(objetos), Revision.accion != Accion.DESCARTADA)
            .distinct(Revision.objeto_id)
            .order_by(Revision.objeto_id, Revision.creada_en.desc(), Revision.codigo.desc())
        )
        return {r.objeto_id: resumen(r) for r in filas}

    def exigir_para_aprobar(self, db: Session, area: str, objeto_id: str, actor: Any, explicacion: str | None) -> None:
        """Antes de que una persona apruebe: lo que la revisión frenó se aprueba explicando por qué, y lo que alguien
        marcó como error en la muestra lo mira otra persona."""
        r = motor.ultima(db, area, objeto_id)
        if r is None:
            return
        marco = db.scalar(
            select(Muestra.mirada_por).where(Muestra.revision_id == r.id, Muestra.estado == EstadoMuestra.ERROR)
        )
        if marco is not None and marco == uuid.UUID(str(actor.id)):
            raise Conflicto(
                "MISMA_PERSONA",
                "Tú marcaste este caso como error: lo confirma otra persona.",
                detalles={"revision": r.codigo},
            )
        if r.accion != Accion.FRENADA or len((explicacion or "").strip()) >= MINIMO_EXPLICACION:
            return
        frenos = [c for c in r.condiciones if c["color"] == Color.ROJO]
        raise ErrorClover(
            "REVISION_FRENADA",
            f"La revisión automática lo frenó: {frenos[0]['detalle']} Para aprobarlo, explica por qué con al menos "
            f"{MINIMO_EXPLICACION} caracteres.",
            422,
            detalles={
                "revision": r.codigo,
                "minimo": MINIMO_EXPLICACION,
                "razones": [{"clave": c["clave"], "detalle": c["detalle"]} for c in frenos],
            },
        )
