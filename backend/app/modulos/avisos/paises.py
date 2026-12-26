"""«Avísame cuando abran»: cuando un país queda activo, se le cuenta una vez a quien lo pidió."""

import uuid
from typing import Any

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.modulos.avisos import difusiones, servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AvisoDifusion
from app.modulos.internacional.modelos import InteresPais, Pais

SECCION = "pais"  # `configuracion.cambio_aplicado` lo publica el panel para toda su configuración


def cambio_aplicado(db: Session, d: dict[str, Any]) -> None:
    if d.get("seccion") != SECCION:
        return
    pais = db.get(Pais, d["objeto"], populate_existing=True)
    if pais is not None and pais.activo:
        difusiones.abrir(db, f"pais_abierto:{pais.codigo}", "pais_abierto", {"pais": pais.codigo})


def lo_pidieron(db: Session, d: dict[str, Any]) -> Select[Any]:
    return select(InteresPais.usuario_id.label("persona")).where(InteresPais.pais == d["pais"])


def ya_abrio(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    pais = db.get(Pais, dif.datos["pais"])
    if pais is None or not pais.activo:
        return
    servicio.avisar(
        db,
        persona,
        "pais_abierto",
        f"Clover ya está en {pais.nombre}",
        "Nos pediste que te avisáramos. Puedes cambiar tu país en tu cuenta.",
        clave=dif.clave,
        enlace=enlace("cuenta"),
    )


difusiones.registrar("pais_abierto", lo_pidieron, ya_abrio)

SUSCRIPCIONES = {"configuracion.cambio_aplicado": cambio_aplicado}
