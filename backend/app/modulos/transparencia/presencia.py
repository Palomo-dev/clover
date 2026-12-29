"""Cuántas personas miran el sorteo en nuestro reproductor (§2.2 g), contadas por nosotros.

Cada reproductor avisa cada 30 segundos con un código al azar que solo sirve para no contarlo dos veces: no dice quién
es. El departamento lo anota CloudFront según la conexión. Al terminar queda el resumen y se borran los avisos.
"""

import uuid
from collections import Counter
from datetime import timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.transparencia.modelos import PresenciaTransmision, Transmision

VENTANA = timedelta(seconds=75)  # dos avisos y un respiro
LUGARES = 5


def _lugar(pais: str, departamento: str) -> str | None:
    if not pais.strip():
        return None
    if pais.strip().upper() != "CO":
        return "Fuera de Colombia"
    nombre = departamento.strip()[:60]
    return nombre if nombre and all(c.isalpha() or c in " .,-" for c in nombre) else None


def anotar(
    db: Session, tx: Transmision, sesion: uuid.UUID, destino: str, dispositivo: str, pais: str, departamento: str
) -> None:
    ahora = reloj.ahora()
    fila = insert(PresenciaTransmision).values(
        transmision_id=tx.id,
        sesion=sesion,
        destino=destino,
        dispositivo=dispositivo,
        lugar=_lugar(pais, departamento),
        primera_en=ahora,
        ultima_en=ahora,
    )
    db.execute(fila.on_conflict_do_update(index_elements=["transmision_id", "sesion"], set_={"ultima_en": ahora}))
    db.commit()


def _porcentajes(cuenta: Counter[str], total: int) -> dict[str, int] | None:
    return {k: round(n * 100 / total) for k, n in cuenta.most_common(LUGARES)} if cuenta and total else None


def contar(db: Session, tx: Transmision) -> dict[str, Any]:
    p = PresenciaTransmision
    de_esta = p.transmision_id == tx.id
    ahora: Counter[str] = Counter()
    for destino, n in db.execute(
        select(p.destino, func.count()).where(de_esta, p.ultima_en > reloj.ahora() - VENTANA).group_by(p.destino)
    ):
        ahora[destino] = n
    dispositivos: Counter[str] = Counter()
    lugares: Counter[str] = Counter()
    for dispositivo, lugar, n in db.execute(
        select(p.dispositivo, p.lugar, func.count()).where(de_esta).group_by(p.dispositivo, p.lugar)
    ):
        dispositivos[dispositivo] += n
        if lugar:
            lugares[lugar] += n
    return {
        "propia": {
            "conectados": ahora.total(),
            "unicos": dispositivos.total(),
            "por_destino": {"pagina": ahora["pagina"], "app": ahora["app"]},
            "por_dispositivo": _porcentajes(dispositivos, dispositivos.total()),
            "por_ubicacion": _porcentajes(lugares, lugares.total()),
        },
        "redes": {},
        "total": ahora.total(),
        "nota": "Cuenta los reproductores de la página y la app. Lo que se ve en cada red lo cuenta esa red.",
        "ensayo": False,
    }


def borrar(db: Session, tx: Transmision) -> None:
    db.execute(delete(PresenciaTransmision).where(PresenciaTransmision.transmision_id == tx.id))
