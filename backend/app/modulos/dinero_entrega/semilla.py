"""Semilla de ensayo del módulo (la llama `scripts.sembrar` después de la del núcleo). Idempotente y aditiva.

No inventa dinero: arma las entregas de las rifas que ya tienen ganador confirmado y los desembolsos de las que ya
están liquidadas, con las mismas reglas que la API.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modulos.dinero_entrega.modelos import Desembolso, Entrega


def ensayo(db: Session) -> list[str]:
    from app.modulos.dinero_entrega import desembolsos, entregas

    nuevas = entregas.trabajo_crear_entregas(db)
    desembolsos.sincronizar_todos(db)
    total_e = db.scalar(select(func.count()).select_from(Entrega)) or 0
    total_d = db.scalar(select(func.count()).select_from(Desembolso)) or 0
    return [f"dinero_entrega: {nuevas} entregas nuevas ({total_e} en total), {total_d} desembolsos"]
