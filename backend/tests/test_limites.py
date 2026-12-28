"""El límite de consultas vive en PostgreSQL: vale igual para todos los procesos de la API y se limpia solo."""

import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import text

from app.core import limites
from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover


@pytest.fixture(autouse=True)
def _con_limite(monkeypatch):
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 30)


def _pasa(clave: str, maximo: int) -> bool:
    try:
        limites.contar(clave, maximo)
        return True
    except ErrorClover as e:
        assert (e.codigo, e.estado_http) == ("DEMASIADAS_CONSULTAS", 429)
        return False


def test_cuenta_por_clave_y_avisa_al_pasar_el_maximo():
    assert [_pasa("codigos:1.1.1.1", 3) for _ in range(5)] == [True, True, True, False, False]
    assert _pasa("codigos:2.2.2.2", 3) and _pasa("otro:1.1.1.1", 3)


def test_otro_proceso_ve_las_mismas_consultas():
    """Dos copias de la API no duplican el cupo."""
    assert _pasa("codigos:1.1.1.1", 3)
    orden = "from app.core import limites\nfor _ in range(2): limites.contar('codigos:1.1.1.1', 3)"
    entorno = {
        **os.environ,
        "CLOVER_DATABASE_URL": obtener_settings().database_url_pruebas,
        "CLOVER_LIMITE_CONSULTAS_MINUTO": "30",
    }
    subprocess.run([sys.executable, "-c", orden], env=entorno, check=True, timeout=60)  # noqa: S603
    assert not _pasa("codigos:1.1.1.1", 3)


def test_muchas_a_la_vez_no_se_cuelan():
    with ThreadPoolExecutor(max_workers=20) as ex:
        assert sum(ex.map(lambda _: _pasa("codigos:1.1.1.1", 5), range(20))) == 5


def test_lo_de_hace_mas_de_un_minuto_ya_no_cuenta_y_se_borra(db):
    assert [_pasa("codigos:1.1.1.1", 2) for _ in range(3)] == [True, True, False]
    assert limites.limpiar(db) == 0
    with nueva_sesion() as s:
        s.execute(
            text(
                "UPDATE consultas_recientes SET vence_en = vence_en - interval '61 seconds', "
                "momentos = ARRAY(SELECT m - interval '61 seconds' FROM unnest(momentos) m)"
            )
        )
        s.commit()
    assert _pasa("codigos:1.1.1.1", 2)
    db.execute(text("UPDATE consultas_recientes SET vence_en = now() - interval '1 second'"))
    db.commit()
    assert limites.limpiar(db) == 1
    assert db.scalar(text("SELECT count(*) FROM consultas_recientes")) == 0


def test_no_guarda_la_direccion_ni_la_cuenta(db):
    _pasa("codigos:203.0.113.77", 3)
    clave = db.scalar(text("SELECT clave FROM consultas_recientes"))
    assert len(clave) == 64 and "." not in clave


def test_la_ruta_responde_429_al_pasarse(cliente, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 2)
    estados = [cliente.get("/verificador/CLV-0000-XXXX").status_code for _ in range(3)]
    assert estados[2] == 429 and 429 not in estados[:2]
