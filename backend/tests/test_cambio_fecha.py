"""El cambio de fecha dice qué días juega la lotería: el panel advierte si se elige otro, pero no lo impide."""

from datetime import date

import pytest
from sqlalchemy import delete

from app.core.semilla_catalogo import sembrar_todo
from app.modulos.catalogo import motivos
from app.modulos.catalogo.modelos import Motivo
from tests import fabricas
from tests.fabricas import cabeceras, crear_admin, en_bogota, ir_a
from tests.test_lectura_resultados import FESTIVO, SIGUIENTE, _rifa
from tests.test_sorteos import _sesion_larga


@pytest.fixture(autouse=True)
def _reloj_y_sesiones(monkeypatch, cliente):  # el cliente, al arrancar, pone el reloj en hora: va primero
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)
    ir_a(en_bogota(date(2026, 12, 28), "10:00"))


def test_los_dias_de_la_loteria_ya_salen_corridos_por_los_festivos(cliente, db):
    _, t = crear_admin(db)
    rifa, _ = _rifa(db, FESTIVO)
    dias = cliente.get(f"/admin/sorteos/proximos/{rifa.codigo}", headers=cabeceras(t)).json()["fecha"]["dias_de_juego"]
    # Medellín juega los viernes. El 1 de enero es festivo: ese sorteo se corre al sábado.
    assert dias[:3] == [SIGUIENTE.isoformat(), "2027-01-08", "2027-01-15"]
    assert FESTIVO.isoformat() not in dias and dias[-1] <= "2027-03-02"


def test_migrar_deja_los_motivos_en_una_base_que_ya_existia(db):
    """Lo que corre `arranque migrar` después de alembic: agrega la lista que falta y no la repite."""
    db.execute(delete(Motivo).where(Motivo.lista == "cambio_fecha"))
    for _ in range(2):
        sembrar_todo(db)
        assert [m.codigo for m in motivos.listar(db, "cambio_fecha")] == ["festivo", "loteria_cambio"]


def test_un_dia_en_que_no_juega_se_acepta(cliente, db):
    """Un sorteo extraordinario: se advierte en el panel y decide la persona."""
    _, t = crear_admin(db)
    rifa, _ = _rifa(db, FESTIVO)
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/fecha-sorteo",
        headers=cabeceras(t),
        json={"fecha": "2027-01-06", "motivo": "La lotería anunció un sorteo extraordinario el miércoles"},
    )
    assert r.status_code == 200, r.text
    assert "2027-01-06" not in r.json()["fecha"]["dias_de_juego"]
