"""Motivos estructurados del panel (COMUN §8.2): opción de una lista + detalle escrito.

Contrato público:
    listar(db, lista=None) -> list[Motivo]                              # activos, en orden
    validar(db, lista, motivo_codigo, motivo_detalle) -> Motivo         # 422 si no cumple

Errores (422):
- MOTIVO_REQUERIDO: falta el código o el detalle es más corto que `minimo_detalle` (detalles.minimo, .lista).
- MOTIVO_DESCONOCIDO: el código no está en la lista (detalles.lista, .codigos).
- MOTIVO_MUY_LARGO: el detalle pasa de MAXIMO_DETALLE caracteres (detalles.maximo).
- LISTA_MOTIVOS_DESCONOCIDA: la lista no existe (error de programación de quien llama; 500).
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.modulos.catalogo.modelos import Motivo

MAXIMO_DETALLE = 500  # igual que apps/panel/src/reglas/motivo.ts


def listar(db: Session, lista: str | None = None) -> list[Motivo]:
    q = select(Motivo).where(Motivo.activo.is_(True)).order_by(Motivo.lista, Motivo.orden, Motivo.codigo)
    if lista:
        q = q.where(Motivo.lista == lista)
    return list(db.scalars(q))


def validar(db: Session, lista: str, motivo_codigo: str | None, motivo_detalle: str | None) -> Motivo:
    opciones = listar(db, lista)
    if not opciones:
        raise ErrorClover(
            "LISTA_MOTIVOS_DESCONOCIDA", f"No existe la lista de motivos «{lista}».", 500, detalles={"lista": lista}
        )
    minimo = min(o.minimo_detalle for o in opciones)
    codigo = (motivo_codigo or "").strip()
    if not codigo:
        raise ErrorClover(
            "MOTIVO_REQUERIDO",
            "Elige un motivo de la lista.",
            422,
            detalles={"lista": lista, "minimo": minimo, "campo": "motivo_codigo"},
        )
    motivo = next((o for o in opciones if o.codigo == codigo), None)
    if motivo is None:
        raise ErrorClover(
            "MOTIVO_DESCONOCIDO",
            "Elige un motivo de la lista.",
            422,
            detalles={"lista": lista, "codigo": codigo, "codigos": [o.codigo for o in opciones]},
        )
    detalle = (motivo_detalle or "").strip()
    if not (motivo.detalle_opcional and not detalle) and len(detalle) < motivo.minimo_detalle:
        raise ErrorClover(
            "MOTIVO_REQUERIDO",
            f"Escribe el motivo con al menos {motivo.minimo_detalle} caracteres.",
            422,
            detalles={"lista": lista, "minimo": motivo.minimo_detalle, "campo": "motivo_detalle"},
        )
    if len(detalle) > MAXIMO_DETALLE:
        raise ErrorClover(
            "MOTIVO_MUY_LARGO",
            f"El motivo no puede pasar de {MAXIMO_DETALLE} caracteres.",
            422,
            detalles={"lista": lista, "maximo": MAXIMO_DETALLE},
        )
    return motivo
