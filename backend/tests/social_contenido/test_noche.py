"""Los aprendizajes de la noche: la base de internet corta la transacción que se queda quieta, y lo que falla no se
repite sin parar."""

import time
from datetime import UTC, datetime, timedelta
from typing import Any

import numpy as np
import pytest
from sqlalchemy import func, select, text

from app import trabajos
from app.core import reloj
from app.core.db import motor, nueva_sesion
from app.modulos.social_contenido import correcciones, noche, red_gustos
from app.modulos.social_contenido.modelos import AjusteVision, AprendizajeNoche, RedGustos, Vista
from tests.fabricas import crear_usuario
from tests.social_contenido.test_correcciones import _ejemplos, _revisado
from tests.social_contenido.test_red_gustos import _ve, _videos

NOCHE = datetime(2027, 3, 1, 8, tzinfo=UTC)  # las 3 de la mañana en Bogotá
TABLA = {"red_de_gustos": RedGustos, "correcciones": AjusteVision}


def _correr(nombre: str) -> int:
    """Como lo corre el servidor, por una sola conexión, y con la base cortando a 1 segundo lo que se queda quieto."""
    hace = {"red_de_gustos": red_gustos.entrenar_de_noche, "correcciones": correcciones.aprender_de_noche}[nombre]

    def trabajo(db: Any) -> int:
        db.execute(text("SET idle_in_transaction_session_timeout = '1s'"))
        db.commit()
        return hace(db)

    trabajos.registrar_trabajo("pruebas.noche", trabajo)
    try:
        return trabajos._correr("pruebas.noche")
    finally:
        del trabajos._TRABAJOS["pruebas.noche"]
        motor().dispose()  # que la conexión con ese límite no le toque a nadie más


@pytest.fixture(params=list(TABLA))
def nombre(db: Any, request: Any, monkeypatch: Any) -> str:
    """Con qué aprender, a las 3 de la mañana."""
    if request.param == "red_de_gustos":
        monkeypatch.setattr(red_gustos, "MINIMO", 2)
        videos = _videos(db, ["Motos", "Viajes"] * 4, [None] * 8)
        for _ in range(2):
            u = crear_usuario(db)[0]
            _ve(db, u, videos[:6], 1.0, timedelta(days=2))
            _ve(db, u, videos[6:], 0.5)
        db.execute(Vista.__table__.update().values(vista_en=Vista.vista_en + (NOCHE - reloj.ahora())))
        db.commit()
    else:
        monkeypatch.setattr(correcciones, "MINIMO_VIDEOS", 1)
        _revisado(db, "celular-iphone")
        monkeypatch.setattr(correcciones, "traer", lambda s: s.execute(text("SELECT 1")) and _ejemplos(70))
        monkeypatch.setattr(correcciones, "VUELTAS", 2)
    monkeypatch.setattr(reloj, "ahora", lambda: NOCHE)
    return request.param


def _cambiar_la_cuenta(monkeypatch: Any, nombre: str, antes: Any) -> None:
    """`antes`: qué pasa justo cuando empieza a calcular."""
    donde, funcion = (red_gustos, "entrenar") if nombre == "red_de_gustos" else (correcciones, "examinar")
    original = getattr(donde, funcion)

    def cuenta(*a: Any) -> Any:
        antes()
        return original(*a)

    monkeypatch.setattr(donde, funcion, cuenta)


def _guardadas(db: Any, nombre: str) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(TABLA[nombre]))


def test_guarda_aunque_la_cuenta_dure_mas_de_lo_que_la_base_espera(db, nombre, monkeypatch) -> None:
    _cambiar_la_cuenta(monkeypatch, nombre, lambda: time.sleep(2))
    assert _correr(nombre) == 1 and _guardadas(db, nombre) == 1
    fila = db.scalars(select(AprendizajeNoche)).one()
    assert (fila.trabajo, fila.intentos, fila.listo, fila.falla) == (nombre, 1, True, None)
    assert _correr(nombre) == 0 and _guardadas(db, nombre) == 1


def test_si_falla_lo_intenta_tres_veces_separadas_y_queda_anotado(db, nombre, monkeypatch) -> None:
    intentos: list[datetime] = []

    def falla() -> None:
        intentos.append(reloj.ahora())
        raise np.linalg.LinAlgError("no da")

    _cambiar_la_cuenta(monkeypatch, nombre, falla)
    for medio_minuto in range(0, 240):  # el carril pasa cada 30 segundos; aquí, dos horas
        ahora = NOCHE + timedelta(seconds=30 * medio_minuto)
        monkeypatch.setattr(reloj, "ahora", lambda ahora=ahora: ahora)
        if medio_minuto % 20 == 0 or medio_minuto < 4:
            _correr(nombre)
    assert intentos == [NOCHE, NOCHE + noche.ESPERA, NOCHE + 2 * noche.ESPERA]
    db.expire_all()
    fila = db.scalars(select(AprendizajeNoche)).one()
    assert (fila.intentos, fila.listo, fila.falla) == (3, False, "LinAlgError") and _guardadas(db, nombre) == 0
    monkeypatch.undo()
    monkeypatch.setattr(reloj, "ahora", lambda: NOCHE + timedelta(days=1))
    assert noche.intentar(db, nombre, lambda: True, lambda: True) == 1  # mañana vuelve a empezar


def test_si_otra_copia_ya_guardo_no_guarda_dos(db, nombre, monkeypatch) -> None:
    def otra_copia() -> None:
        monkeypatch.undo()
        with nueva_sesion() as otra:
            comunes = {"version": 1, "sirve": False, "nota": 0.5, "nota_de_hoy": 0.5}
            if nombre == "red_de_gustos":
                fila: Any = RedGustos(entrenada_en=NOCHE, media=b"", pesos=[0.0] * 7, personas=1, vistas=1, **comunes)
            else:
                fila = AjusteVision(
                    aprendido_en=NOCHE, ajuste=b"", videos=1, examen_fijo=0.5, examen_fijo_de_hoy=0.5, **comunes
                )
            otra.add(fila)
            otra.commit()

    _cambiar_la_cuenta(monkeypatch, nombre, otra_copia)
    assert _correr(nombre) == 0 and _guardadas(db, nombre) == 1


def test_lo_que_se_corrige_mientras_calcula_queda_para_la_otra_noche(db, nombre, monkeypatch) -> None:
    """La hora que queda es la de leer, no la de guardar."""
    _cambiar_la_cuenta(monkeypatch, nombre, lambda: monkeypatch.setattr(reloj, "ahora", lambda: NOCHE + timedelta(1)))
    assert _correr(nombre) == 1
    columna = RedGustos.entrenada_en if nombre == "red_de_gustos" else AjusteVision.aprendido_en
    assert db.scalar(select(columna)) == NOCHE
