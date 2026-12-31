"""Los regalos con el número al azar propio (lista cerrada más faro público): elige y cualquiera lo comprueba."""

import hashlib
import json
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.regalos import servicio, vistas
from app.modulos.regalos.modelos import Ronda
from app.modulos.transparencia.adaptadores import faro
from tests.regalos import ayudas as a
from tests.transparencia.test_azar_propio import _faro_en_hora, faro_de_prueba  # noqa: F401


@pytest.fixture(autouse=True)
def _misma_hora(faro_de_prueba, monkeypatch):  # type: ignore[no-untyped-def]  # noqa: F811
    """La hora adelantada de las pruebas es también la del faro, como en la vida real."""
    _faro_en_hora(faro_de_prueba, monkeypatch)


def _ronda(db) -> Ronda:  # type: ignore[no-untyped-def]
    db.expire_all()
    r = db.scalar(select(Ronda).order_by(Ronda.consecutivo.desc()))
    assert r is not None
    return r


def _a_mano(cliente, codigo: str) -> list[int]:  # type: ignore[no-untyped-def]
    """La cuenta hecha por fuera, solo con lo que se publica: la lista y el valor del faro."""
    v = a.bien(cliente.get(f"/regalos/{codigo}/prueba"))
    lista = cliente.get(v["lista"]).content
    huella = hashlib.sha256(lista).hexdigest()
    p = v["generador"]["prueba"]
    assert huella == v["huella_lista"] and p["semilla"].startswith(f"{huella}|")
    numero = int(hashlib.sha256(f"clover-azar-1|{p['semilla']}|{p['aleatoriedad']}".encode()).hexdigest(), 16)
    assert str(numero) == v["numero_aleatorio"]
    total, salen, i = len(json.loads(lista)["claves"]), [], 0
    while len(salen) < len(v["ganadores"]):
        cuenta = hashlib.sha256(f"clover-regalos-1.0|{huella}|{numero}|{i}".encode()).hexdigest()
        puesto, i = int(cuenta, 16) % total + 1, i + 1
        if puesto not in salen:
            salen.append(puesto)
    assert salen == [g["puesto"] for g in v["ganadores"]]
    return salen


@pytest.mark.parametrize("ahora", [True, False])
def test_elige_de_una_vez_y_programado(cliente, db, faro_de_prueba, ahora: bool) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    cuando = {} if not ahora else {"ahora_mismo": True, "elegir_en": None}
    codigo = a.bien(a.programar(cliente, esc, **cuando), 201)["codigo"]
    if not ahora:
        a.pasar(db, days=1, seconds=1)
    a.pasar(db, seconds=6)
    v = a.ver(cliente, esc, codigo)
    assert v["estado"] == "entregando" and len(v["ganadores"]) == 2
    _a_mano(cliente, codigo)
    comprobado = a.bien(cliente.get(f"/regalos/{codigo}/prueba"))
    assert comprobado["comprobacion"]["numero_valido"] is True and comprobado["comprobacion"]["da_lo_mismo"] is True
    pasos = " ".join(comprobado["como_repetir"]["explicado"])
    assert "faro público" in pasos and "SHA-256" in pasos


def test_la_ronda_del_faro_sale_despues_de_cerrar_la_lista(cliente, db, faro_de_prueba) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    a.bien(a.programar(cliente, esc, ahora_mismo=True, elegir_en=None), 201)
    r = _ronda(db)
    ronda = int(servicio.semilla(r, vistas.adaptadores.generador()).rsplit("|", 1)[1])
    assert r.lista_cerrada_en < faro.hora_de(ronda) <= max(r.lista_cerrada_en, r.elegir_en) + timedelta(seconds=3)
    # Si el trabajo cierra la lista tarde, la ronda sigue siendo una que todavía no había salido.
    r.elegir_en = r.lista_cerrada_en - timedelta(hours=2)
    ronda = int(servicio.semilla(r, vistas.adaptadores.generador()).rsplit("|", 1)[1])
    assert faro.hora_de(ronda) > r.lista_cerrada_en
    db.rollback()


def test_si_el_faro_se_calla_espera_y_despues_elige(cliente, db, faro_de_prueba, monkeypatch) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    monkeypatch.setattr(faro, "_CALLADO", 0.0)
    faro_de_prueba.caidos = set(faro.SERVIDORES)
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc, ahora_mismo=True, elegir_en=None), 201)["codigo"]
    a.pasar(db, minutes=15)
    assert a.ver(cliente, esc, codigo)["estado"] == "solicitado"
    faro_de_prueba.caidos = set()
    a.pasar(db, seconds=5)
    assert a.ver(cliente, esc, codigo)["estado"] == "entregando"
    _a_mano(cliente, codigo)


def test_una_prueba_de_otra_lista_no_sirve(cliente, db, faro_de_prueba) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    uno = a.elegido(cliente, db, esc)["codigo"]
    a.elegido(cliente, db, esc)
    r, otra = _ronda(db), servicio.por_codigo(db, uno)
    r.numero_aleatorio, r.azar_prueba = otra.numero_aleatorio, otra.azar_prueba
    assert vistas.repetir_cuenta(db, r)["numero_valido"] is False
    db.rollback()


def test_uno_pedido_con_el_generador_de_antes_termina_con_ese(cliente, db, faro_de_prueba, monkeypatch) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    """El día que se cambia de generador, el regalo que estaba esperando su número no se queda trancado."""
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "simulado")
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc, ahora_mismo=True, elegir_en=None), 201)["codigo"]
    assert _ronda(db).generador == "Generador simulado"
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "propio")
    a.pasar(db, seconds=100)
    assert a.ver(cliente, esc, codigo)["estado"] == "entregando"
    assert vistas.repetir_cuenta(db, _ronda(db))["numero_valido"] is True


def test_los_minutos_del_reloj_de_ensayo_no_cambian_la_lista(cliente, db, faro_de_prueba) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    codigo = a.elegido(cliente, db, esc)["codigo"]
    antes = _a_mano(cliente, codigo)
    a.pasar(db, days=3)
    assert _a_mano(cliente, codigo) == antes and reloj.ahora() is not None
