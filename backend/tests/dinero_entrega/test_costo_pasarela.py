"""El costo de la pasarela al conciliar: el que ella reporta si lo trae; si no, el estimado con el parámetro."""

import pytest
from sqlalchemy import func, select, update

from app.core.dinero import porcentaje
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from app.modulos.dinero_entrega import conciliacion, libro
from app.modulos.dinero_entrega.modelos import LineaCorte
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.sorteos import servicio as sorteos
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a
from tests.dinero_entrega.test_fallas_conciliacion import _otro_dia


def _cerrada(cliente, db):
    """Dos compras de $ 80.000, ya en el reporte, y las ventas cerradas."""
    esc = a.escenario(cliente, db, vendidos_extra=0)
    otro = a.comprar(cliente, db, esc.rifa, esc.laura, [500])
    f.ir_a(esc.rifa.cierre_ventas_en)
    sorteos.cerrar_ventas(db, esc.rifa.codigo, None)
    _otro_dia()
    conciliacion.leer_corte(db, None)
    db.commit()
    return esc, [esc.pago.referencia, otro.referencia]


def _reportar(db, costos: dict[str, int]) -> None:
    for referencia, costo in costos.items():
        db.execute(update(LineaCorte).where(LineaCorte.referencia_pago == referencia).values(costo=costo))
    db.commit()


def _conciliar(cliente, esc) -> dict:
    r = cliente.post(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/cierre", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    return r.json()


def _saldo(db, cuenta: str) -> int:
    M = MovimientoContable
    return db.scalar(select(func.coalesce(func.sum(M.debito - M.credito), 0)).where(M.cuenta == cuenta))


def _estimado(db, monto: int) -> int:
    return porcentaje(monto, catalogo.parametros(db).pasarela_pb)


@pytest.mark.parametrize("cuantos", [0, 1, 2], ids=["sin_reporte", "uno_de_dos", "todos"])
def test_usa_el_costo_reportado_y_estima_solo_lo_que_falte(cliente, db, cuantos):
    esc, refs = _cerrada(cliente, db)
    reales = dict(zip(refs, (3_731, 2_975), strict=True))
    _reportar(db, dict(list(reales.items())[:cuantos]))
    costo = sum(list(reales.values())[:cuantos]) + _estimado(db, 80_000 * (2 - cuantos))
    esperado = {"valor": costo, "estimado": cuantos < 2}
    det = cliente.get(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["costo_pasarela"] == esperado
    r = _conciliar(cliente, esc)
    assert r["liquidado_banco"] == 160_000 - costo and r["costo_pasarela"] == esperado
    assert (_saldo(db, libro.PASARELA_COSTOS), _saldo(db, libro.BANCO)) == (costo, 160_000 - costo)
    a.libro_cuadra(db)


def test_si_el_costo_real_llega_despues_se_ajusta_una_sola_vez(cliente, db):
    esc, refs = _cerrada(cliente, db)
    assert _conciliar(cliente, esc)["acciones"]["conciliar"] is not True
    db.get(Parametro, "pasarela_pb").valor = 500  # cambiar el estimado no mueve lo ya conciliado
    db.commit()
    assert _conciliar(cliente, esc)["liquidado_banco"] == 160_000 - 4_640 == _saldo(db, libro.BANCO)
    _reportar(db, {refs[0]: 3_731, refs[1]: 2_975})
    det = cliente.get(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["acciones"]["conciliar"] is True
    for _ in range(2):
        r = _conciliar(cliente, esc)
        assert r["liquidado_banco"] == 160_000 - 6_706 and r["costo_pasarela"] == {"valor": 6_706, "estimado": False}
        assert (_saldo(db, libro.PASARELA_COSTOS), _saldo(db, libro.BANCO)) == (6_706, 160_000 - 6_706)
        a.libro_cuadra(db)


def test_lo_que_recibe_quien_rifa_no_cambia_con_el_costo_real(cliente, db):
    """A quien rifa se le descuenta el porcentaje que aceptó al publicar; la diferencia es de Clover."""
    from app.modulos.rifas import reglas
    from app.modulos.sorteos.servicio import _params_rifa

    esc, refs = _cerrada(cliente, db)
    antes = reglas.liquidar(_params_rifa(db, esc.rifa), 80_000, 2, esc.rifa.valor_premio, 0, 0, 0)
    _reportar(db, {refs[0]: 9_000, refs[1]: 9_000})
    _conciliar(cliente, esc)
    assert reglas.liquidar(_params_rifa(db, esc.rifa), 80_000, 2, esc.rifa.valor_premio, 0, 0, 0) == antes
