"""Preguntas frecuentes: salen de los parámetros y no prometen de más."""

import pytest

from app.modulos.asistente import filtros
from app.modulos.catalogo.modelos import Parametro
from tests.fabricas import crear_admin


def _todas(cliente, app: str) -> dict[str, str]:
    r = cliente.get(f"/ayuda/preguntas?app={app}")
    assert r.status_code == 200, r.text
    filas = [p for s in r.json()["secciones"] for p in s["preguntas"]]
    assert len({p["clave"] for p in filas}) == len(filas) >= 10
    return {p["clave"]: p["respuesta"] for p in filas}


def test_la_respuesta_cambia_con_la_regla(cliente, db):
    crear_admin(db)
    assert "10 minutos" in _todas(cliente, "compradores")["comprar"]
    assert "30 %" in _todas(cliente, "rifadores")["valor"]
    db.get(Parametro, "reserva_minutos").valor = 15
    db.get(Parametro, "premio_minimo_pb").valor = 3500
    db.commit()
    assert "15 minutos" in _todas(cliente, "compradores")["comprar"]
    assert "35 %" in _todas(cliente, "rifadores")["valor"]


@pytest.mark.parametrize("cual", ["compradores", "rifadores"])
def test_no_afirma_garantias_de_mas(cliente, db, cual):
    for clave, texto in _todas(cliente, cual).items():
        assert not filtros.generaliza_garantias(texto), clave
        assert "coljuegos" not in texto.lower() and "legal" not in texto.lower(), clave


def test_solo_las_dos_apps(cliente, db):
    assert cliente.get("/ayuda/preguntas?app=panel").status_code == 422
    assert cliente.get("/ayuda/preguntas").status_code == 422
