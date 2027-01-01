"""El rifador que pagó por adelantado vuelve al resumen de su rifa: ahí se le dice si el pago se aprobó o no."""

from app.modulos.avisos.configuracion import config_avisos
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import TipoPago
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import crear_rifa, crear_rifador


def test_vuelve_al_resumen_de_esa_rifa_con_su_pago(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR)
    pago = pagos.crear_pago(db, TipoPago.PAGO_PREVIO_RIFA, 1_000_000, "pse", rifador, rifa_id=rifa.id)
    db.commit()
    r = cliente.get(f"/pagos/{pago.referencia}/vuelta", follow_redirects=False)
    assert r.status_code == 303
    base = config_avisos().url_rifadores.rstrip("/")
    assert r.headers["location"] == f"{base}/crear/resumen?rifa={rifa.codigo}&pago={pago.referencia}"
    # Volver no aprueba nada.
    db.expire_all()
    assert pago.estado == "pendiente" and rifa.estado == EstadoRifa.BORRADOR
