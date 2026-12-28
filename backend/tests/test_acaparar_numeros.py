"""A6 (revisión de dinero, 2026-12): nadie puede apartar una rifa entera sin pagar. Tope de números apartados a la vez
por persona y por dirección, y tope de reservas y de pagos por minuto. Una compra normal, con o sin sesión, sigue
igual."""

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core import limites
from app.core.config import obtener_settings
from app.modulos.boletos.modelos import NumeroRifa, Reserva
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


@pytest.fixture
def rifa(db):
    rifador, _ = crear_rifador(db)
    return crear_rifa(db, rifador)  # 1.000 números


@pytest.fixture
def con_limite(monkeypatch):
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 30)
    limites.reiniciar()
    yield
    limites.reiniciar()


def _reservar(cliente, rifa, al_azar: int, token: str | None = None):
    return cliente.post(
        f"/rifas/{rifa.codigo}/reservas", json={"al_azar": al_azar}, headers=cabeceras(token) if token else {}
    )


def _apartados(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(NumeroRifa).where(NumeroRifa.estado == "reservado"))


def test_el_ataque_de_las_nueve_peticiones_sin_sesion(cliente, db, rifa):
    grandes = [_reservar(cliente, rifa, 100) for _ in range(9)]
    assert {r.status_code for r in grandes} == {422}
    assert grandes[0].json()["error"]["codigo"] == "LIMITE_NUMEROS"
    assert "Ingresa a tu cuenta" in grandes[0].json()["error"]["mensaje"]
    respuestas = [_reservar(cliente, rifa, 20) for _ in range(9)]
    assert [r.status_code for r in respuestas] == [201] * 5 + [409] * 4
    assert respuestas[-1].json()["error"]["codigo"] == "DEMASIADOS_APARTADOS"
    assert _apartados(db) == 100  # el 10 % de la rifa, como mucho


def test_el_ataque_con_una_cuenta(cliente, db, rifa):
    _, token = crear_usuario(db)
    respuestas = [_reservar(cliente, rifa, 100, token) for _ in range(9)]
    assert [r.status_code for r in respuestas] == [201] + [409] * 8
    assert _apartados(db) == 100
    # Al soltarlos puede volver a elegir.
    cliente.delete(f"/reservas/{respuestas[0].json()['id']}", headers=cabeceras(token))
    assert _reservar(cliente, rifa, 100, token).status_code == 201


def test_a_la_vez_tampoco(cliente, db, rifa):
    _, token = crear_usuario(db)
    app = cliente.app
    barrera = threading.Barrier(6)

    def intento(con_sesion: bool) -> int:
        with TestClient(app) as c:
            barrera.wait(timeout=30)
            return _reservar(c, rifa, 60 if con_sesion else 20, token if con_sesion else None).status_code

    with ThreadPoolExecutor(6) as ex:
        assert sorted(ex.map(intento, [True] * 6)) == [201] + [409] * 5
    barrera.reset()
    for _ in range(4):
        assert _reservar(cliente, rifa, 20).status_code == 201
    with ThreadPoolExecutor(6) as ex:
        assert sorted(ex.map(intento, [False] * 6)) == [201] + [409] * 5


def test_quien_comparte_direccion_puede_ingresar_y_comprar(cliente, db, rifa):
    """Detrás de una misma dirección hay varias personas: con el cupo sin sesión lleno, quien ingresa sí compra."""
    for _ in range(5):
        assert _reservar(cliente, rifa, 20).status_code == 201
    assert _reservar(cliente, rifa, 1).status_code == 409
    for _ in range(3):
        _, token = crear_usuario(db)
        r = _reservar(cliente, rifa, 100, token)
        assert r.status_code == 201, r.text


def test_la_reserva_sin_sesion_cuenta_en_la_cuenta_al_ingresar(cliente, db, rifa):
    _, token = crear_usuario(db)
    anonima = _reservar(cliente, rifa, 20).json()
    assert _reservar(cliente, rifa, 90, token).status_code == 201
    r = cliente.post(
        f"/reservas/{anonima['id']}/asociacion",
        headers={**cabeceras(token), "X-Token-Reserva": anonima["token_reserva"]},
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DEMASIADOS_APARTADOS"


def test_no_se_guarda_la_direccion(cliente, db, rifa):
    _reservar(cliente, rifa, 1)
    db.expire_all()
    reserva = db.scalar(select(Reserva))
    assert reserva.direccion_huella and "testclient" not in reserva.direccion_huella


def test_tope_de_reservas_por_minuto_y_compra_normal(cliente, db, rifa, con_limite):
    _, token = crear_usuario(db)
    codigos = []
    for _ in range(12):
        r = _reservar(cliente, rifa, 1, token)
        codigos.append(r.status_code)
        if r.status_code == 201:
            cliente.delete(f"/reservas/{r.json()['id']}", headers=cabeceras(token))
    assert codigos == [201] * 10 + [429] * 2
    # Otra persona en la misma dirección compra normal, con sesión y sin ella.
    _, otra = crear_usuario(db)
    r = _reservar(cliente, rifa, 3, otra)
    assert r.status_code == 201
    assert _reservar(cliente, rifa, 2).status_code == 201
    ruta = f"/reservas/{r.json()['id']}/pagos"
    assert cliente.post(ruta, json={"medio": "pse"}, headers=cabeceras(otra)).status_code == 201


def test_tope_de_pagos_por_minuto(cliente, db, rifa, con_limite):
    _, token = crear_usuario(db)
    reserva = _reservar(cliente, rifa, 1, token).json()["id"]
    codigos = [
        cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=cabeceras(token)).status_code
        for _ in range(12)
    ]
    assert codigos[-1] == 429 and codigos[0] == 201 and codigos.count(429) == 2


def test_tope_por_direccion_sin_sesion(cliente, db, rifa, con_limite):
    codigos = []
    for _ in range(62):
        r = _reservar(cliente, rifa, 1)
        codigos.append(r.status_code)
        if r.status_code == 201:
            cliente.delete(f"/reservas/{r.json()['id']}", headers={"X-Token-Reserva": r.json()["token_reserva"]})
    assert codigos == [201] * 60 + [429] * 2
