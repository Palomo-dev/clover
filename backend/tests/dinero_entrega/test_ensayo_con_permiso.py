"""D-1: los simuladores del banco y de la pasarela mueven dinero en los libros. Solo los usa quien maneja finanzas."""

import pytest

from app.modulos.dinero_entrega.modelos import CortePasarela
from tests.fabricas import cabeceras, crear_admin, crear_fiscalizador, crear_rifador, crear_usuario

RUTAS = {
    "/ensayo/banco/MV-000001/resultado": {"resultado": "pagada"},
    "/ensayo/pasarela/devoluciones/DV-000001/resultado": {"resultado": "hecha"},
    "/ensayo/pasarela/contracargos": {"pago_referencia": "PG-X"},
    "/ensayo/pasarela/contracargos/CB-000001/resultado": {"resultado": "ganado"},
    "/ensayo/pasarela/corte": {},
}


@pytest.mark.parametrize("ruta", RUTAS)
def test_sin_permiso_de_finanzas_no_se_puede(cliente, db, ruta):
    tokens = [crear_usuario(db)[1], crear_rifador(db)[1], crear_fiscalizador(db)[1]]
    for token in tokens:
        r = cliente.post(ruta, headers=cabeceras(token), json=RUTAS[ruta])
        assert r.status_code == 403, r.text
    assert cliente.post(ruta, json=RUTAS[ruta]).status_code == 401
    assert db.query(CortePasarela).count() == 0


@pytest.mark.parametrize("ruta", RUTAS)
def test_quien_maneja_finanzas_si_puede(cliente, db, ruta):
    r = cliente.post(ruta, headers=cabeceras(crear_admin(db)[1]), json=RUTAS[ruta])
    assert r.status_code not in (401, 403, 422), r.text  # 404 en las que piden algo que aquí no existe
