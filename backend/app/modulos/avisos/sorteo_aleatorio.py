"""«Avisarme cuando esté» el sorteo con número al azar (TR1c).

`pedir` lo guarda una vez por persona. `avisar` lo llama el reloj: cuando el sorteo se enciende, le cuenta una sola vez
a quien lo pidió; mientras siga apagado no hace nada.
"""

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import PedidoSorteoAleatorio

TANDA = 500


def _disponible(db: Session) -> bool:
    from app.modulos.transparencia import sorteo

    return sorteo.gna_disponible(db)


def pedir(db: Session, usuario: Usuario) -> None:
    if _disponible(db):
        raise Conflicto("SORTEO_ALEATORIO_DISPONIBLE", "El sorteo con número al azar ya está disponible.")
    fila = insert(PedidoSorteoAleatorio).values(usuario_id=usuario.id, pedido_en=reloj.ahora())
    # Si ya se le avisó una vez y se volvió a apagar, puede pedirlo de nuevo.
    db.execute(
        fila.on_conflict_do_update(
            index_elements=["usuario_id"],
            set_={"pedido_en": fila.excluded.pedido_en, "avisado_en": None},
            where=PedidoSorteoAleatorio.avisado_en.is_not(None),
        )
    )
    db.commit()


def avisar(db: Session) -> int:
    pendientes = (
        select(PedidoSorteoAleatorio)
        .where(PedidoSorteoAleatorio.avisado_en.is_(None))
        .order_by(PedidoSorteoAleatorio.pedido_en)
        .limit(TANDA)
        .with_for_update(skip_locked=True)
    )
    if not _disponible(db):
        return 0
    filas = list(db.scalars(pendientes))
    for p in filas:
        servicio.avisar(
            db,
            p.usuario_id,
            "sorteo_aleatorio_listo",
            "Ya puedes sortear con número al azar",
            "Nos pediste que te avisáramos. Lo eliges al crear tu rifa, en el paso del sorteo.",
            clave=f"sorteo_aleatorio:{p.pedido_en.isoformat()}",
            enlace=enlace("mis_rifas"),
        )
        p.avisado_en = reloj.ahora()
    db.commit()
    return len(filas)
