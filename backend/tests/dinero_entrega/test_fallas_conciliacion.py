"""A9 (revisión de dinero, 2026-12): se compara contra TODOS los reportes de la rifa, cada cobro cuenta una vez, y el
valor de cada pago también se cruza. El reporte se lee solo cada día y trae lo de ese día."""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from sqlalchemy import func, select, update

from app.core import reloj
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.dinero_entrega import conciliacion
from app.modulos.dinero_entrega.modelos import CortePasarela, LineaCorte, Partida
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a


def _otro_dia() -> None:
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=1), "07:00"))


def _tres_dias(cliente, db):
    """Tres días de ventas con su reporte cada mañana."""
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pagos = [esc.pago]
    for numero in (500, 501, None):
        _otro_dia()
        conciliacion.leer_corte(db, None)
        db.commit()
        if numero:
            pagos.append(a.comprar(cliente, db, esc.rifa, esc.laura, [numero]))
    db.expire_all()
    return esc, pagos


def _lineas(db) -> list[set[str]]:
    cortes = db.scalars(select(CortePasarela.id).order_by(CortePasarela.fecha)).all()
    return [set(db.scalars(select(LineaCorte.referencia_pago).where(LineaCorte.corte_id == c))) for c in cortes]


def _partidas(db) -> list[tuple[str, int, str]]:
    db.expire_all()
    return [(p.tipo, p.valor, p.estado) for p in db.scalars(select(Partida).order_by(Partida.creada_en))]


def test_no_se_lee_el_corte_de_un_dia_que_no_ha_llegado(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    manana = reloj.hoy_bogota() + timedelta(days=1)
    for ruta in ("/admin/finanzas/cortes", "/ensayo/pasarela/corte"):
        r = cliente.post(ruta, headers=esc.eq.camila.h, json={"fecha": manana.isoformat()})
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "CORTE_EN_EL_FUTURO", r.text
        assert r.json()["error"]["detalles"]["campo"] == "fecha"
    assert db.scalar(select(func.count()).select_from(CortePasarela)) == 0
    hoy = {"fecha": reloj.hoy_bogota().isoformat()}
    assert cliente.post("/admin/finanzas/cortes", headers=esc.eq.camila.h, json=hoy).status_code == 200


def test_el_mismo_corte_leido_dos_veces_a_la_vez(cliente, db, monkeypatch):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    db.commit()
    _otro_dia()  # el corte llega hasta las 06:00: sin esto la prueba dependía de la hora en que se corriera
    barrera = threading.Barrier(3)
    reporte = conciliacion._reporte

    def _los_tres_a_la_vez(*x):
        lineas = reporte(*x)
        barrera.wait(timeout=30)
        return lineas

    monkeypatch.setattr(conciliacion, "_reporte", _los_tres_a_la_vez)

    def leer(_: int) -> str:
        with nueva_sesion() as s:
            corte = conciliacion.leer_corte(s, s.get(Usuario, camila))
            s.commit()
            return str(corte.id)

    camila = esc.eq.camila.u.id
    with ThreadPoolExecutor(3) as ex:
        assert len(set(ex.map(leer, range(3)))) == 1
    db.expire_all()
    assert _lineas(db) == [{esc.pago.referencia}]


def test_tres_dias_con_tres_reportes_sin_partidas_falsas(cliente, db):
    esc, pagos = _tres_dias(cliente, db)
    assert _lineas(db) == [{p.referencia} for p in pagos]  # cada reporte trae solo lo de su día
    conciliacion.sincronizar_todas(db)
    conc = conciliacion.calcular(db, esc.rifa)
    assert (conc.pasarela_pagos, conc.pasarela_valor, conc.diferencia) == (3, 240_000, 0)
    assert _partidas(db) == []


def test_el_mismo_cobro_en_dos_reportes_cuenta_una_vez(cliente, db):
    esc, pagos = _tres_dias(cliente, db)
    primera = db.scalar(select(LineaCorte).where(LineaCorte.referencia_pago == pagos[0].referencia))
    ultimo = conciliacion.ultimo_corte(db)
    campos = ("tipo", "pasarela", "referencia_pago", "referencia_pasarela", "rifa_codigo", "monto", "ocurrido_en")
    db.add(LineaCorte(corte_id=ultimo.id, **{c: getattr(primera, c) for c in campos}))
    db.commit()
    conciliacion.sincronizar_todas(db)
    conc = conciliacion.calcular(db, esc.rifa)
    assert (conc.pasarela_pagos, conc.pasarela_valor, conc.diferencia) == (3, 240_000, 0)
    assert _partidas(db) == []
    a.libro_cuadra(db)


def test_un_valor_distinto_abre_partida(cliente, db):
    esc, pagos = _tres_dias(cliente, db)
    es = LineaCorte.referencia_pago == pagos[1].referencia
    db.execute(update(LineaCorte).where(es).values(monto=75_000))
    db.commit()
    assert conciliacion.sincronizar_todas(db) == 1
    assert _partidas(db) == [("valor_distinto", -5_000, "abierta")]
    conciliacion.sincronizar_todas(db)
    conciliacion.calcular(db, esc.rifa)
    assert len(_partidas(db)) == 1
    db.commit()
    det = cliente.get(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["diferencia"] == -5_000 and det["lista"][0]["acciones"] == ["marcar_explicada", "abrir_caso"]


def test_si_un_reporte_posterior_trae_el_cobro_la_partida_se_cierra_sola(cliente, db):
    _esc, pagos = _tres_dias(cliente, db)
    linea = db.scalar(select(LineaCorte).where(LineaCorte.referencia_pago == pagos[1].referencia))
    campos = ("tipo", "pasarela", "referencia_pago", "referencia_pasarela", "rifa_codigo", "monto")
    datos = {c: getattr(linea, c) for c in campos}
    db.delete(linea)
    db.commit()
    conciliacion.sincronizar_todas(db)
    assert _partidas(db) == [("boleto_sin_pago", -80_000, "abierta")]
    _otro_dia()
    corte = conciliacion.leer_corte(db, None)
    db.add(LineaCorte(corte_id=corte.id, ocurrido_en=corte.corte_en, **datos))
    db.commit()
    conciliacion.sincronizar_todas(db)
    assert _partidas(db) == [("boleto_sin_pago", -80_000, "resuelta")]


def test_el_reporte_se_lee_solo_cada_dia_y_recupera_los_que_falten(cliente, db):
    a.escenario(cliente, db, vendidos_extra=0)

    def cuantos() -> int:
        return db.scalar(select(func.count()).select_from(CortePasarela))

    _otro_dia()
    assert conciliacion.trabajo_leer_cortes(db) == 1 and conciliacion.trabajo_leer_cortes(db) == 0
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=1), "05:59"))
    assert conciliacion.trabajo_leer_cortes(db) == 0  # todavía no es la hora del corte
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=2), "07:00"))
    assert conciliacion.trabajo_leer_cortes(db) == 3 and cuantos() == 4


def test_si_un_dia_falla_no_se_salta(cliente, db, monkeypatch):
    a.escenario(cliente, db, vendidos_extra=0)
    _otro_dia()
    conciliacion.trabajo_leer_cortes(db)
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=2), "07:00"))
    normal = conciliacion.leer_corte

    def caida(*_, **__):
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Sin pasarela.", 503)

    monkeypatch.setattr(conciliacion, "leer_corte", caida)
    assert conciliacion.trabajo_leer_cortes(db) == 0
    monkeypatch.setattr(conciliacion, "leer_corte", normal)
    f.ir_a(reloj.ahora() + timedelta(hours=1))
    assert conciliacion.trabajo_leer_cortes(db) == 2
