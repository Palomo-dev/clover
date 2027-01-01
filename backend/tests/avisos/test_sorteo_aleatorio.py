"""«Avisarme cuando esté» el sorteo con número al azar: queda guardado y se avisa una sola vez cuando se enciende."""

from sqlalchemy import func, select

from app.modulos.avisos import negocio, sorteo_aleatorio
from app.modulos.avisos.modelos import PedidoSorteoAleatorio
from app.modulos.transparencia import sorteo
from tests.avisos.ayudas import avisos, titulos
from tests.fabricas import cabeceras, crear_rifador, crear_usuario

RUTA = "/rifador/avisos/sorteo-aleatorio"
TITULO = "Ya puedes sortear con número al azar"


def _encender(monkeypatch, si: bool) -> None:
    monkeypatch.setattr(sorteo, "gna_disponible", lambda db: si)


def _pedidos(db) -> int:
    return db.scalar(select(func.count()).select_from(PedidoSorteoAleatorio))


def test_se_avisa_una_vez_y_solo_a_quien_lo_pidio(cliente, db, monkeypatch):
    (ana, token), (beto, _t) = crear_rifador(db), crear_rifador(db)
    _encender(monkeypatch, False)
    for _ in range(2):
        assert cliente.put(RUTA, headers=cabeceras(token)).status_code == 204
    assert _pedidos(db) == 1
    assert sorteo_aleatorio.avisar(db) == 0
    assert not titulos(db, ana, "sorteo_aleatorio_listo")

    _encender(monkeypatch, True)
    assert [sorteo_aleatorio.avisar(db) for _ in range(2)] == [1, 0]
    (aviso,) = avisos(db, ana, "sorteo_aleatorio_listo")
    assert (aviso.titulo, aviso.app) == (TITULO, "rifadores")
    assert not titulos(db, beto, "sorteo_aleatorio_listo")


def test_si_ya_esta_disponible_lo_dice(cliente, db, monkeypatch):
    _, token = crear_rifador(db)
    _encender(monkeypatch, True)
    r = cliente.put(RUTA, headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_ALEATORIO_DISPONIBLE"
    assert _pedidos(db) == 0


def test_si_se_vuelve_a_apagar_puede_pedirlo_de_nuevo(cliente, db, monkeypatch):
    ana, token = crear_rifador(db)
    for _ in range(2):
        _encender(monkeypatch, False)
        assert cliente.put(RUTA, headers=cabeceras(token)).status_code == 204
        _encender(monkeypatch, True)
        assert sorteo_aleatorio.avisar(db) == 1
    assert titulos(db, ana, "sorteo_aleatorio_listo") == [TITULO, TITULO]


def test_solo_quien_rifa_y_se_borra_con_la_cuenta(cliente, db, monkeypatch):
    _encender(monkeypatch, False)
    assert cliente.put(RUTA).status_code == 401
    _, comprador = crear_usuario(db)
    assert cliente.put(RUTA, headers=cabeceras(comprador)).status_code == 403
    ana, token = crear_rifador(db)
    assert cliente.put(RUTA, headers=cabeceras(token)).status_code == 204
    negocio.cuenta_eliminada(db, {"usuario_id": str(ana.id)})
    db.commit()
    assert _pedidos(db) == 0
