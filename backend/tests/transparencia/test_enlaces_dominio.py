"""Los enlaces que se comparten y los del QR usan el dominio propio, nunca uno ajeno."""

import importlib.util
from pathlib import Path

from app.modulos.social_mensajes.filtro import _clasificar_enlace
from app.modulos.transparencia import comun


def test_los_enlaces_publicos_van_al_dominio_de_clover_y_la_migracion_deja_los_mismos():
    ruta = Path(__file__).parents[2] / "alembic/versions/0069_enlaces_con_el_dominio.py"
    spec = importlib.util.spec_from_file_location("m0069", ruta)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    semilla = {p["clave"]: p["valor"] for p in comun.PARAMETROS}
    for clave, _, nuevo in m.ENLACES:
        assert semilla[clave] == nuevo and nuevo.startswith("https://goclover.app/")


def test_un_dominio_que_no_es_nuestro_no_pasa_por_clover():
    assert _clasificar_enlace("goclover.app", "/g/7KQ2M") == "clover"
    assert _clasificar_enlace("rifadores.goclover.app", "/") == "clover"
    assert _clasificar_enlace("clover.co", "/g/7KQ2M") != "clover"
    assert _clasificar_enlace("goclover.app.otro.com", "/") != "clover"
