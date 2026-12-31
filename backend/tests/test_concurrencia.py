"""Un número no se vende dos veces: reservas simultáneas por el mismo número y por conjuntos que se
cruzan, más la defensa en la base (índice único de boletos vigentes)."""

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core import reloj
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import servicio
from app.modulos.boletos.modelos import Boleto, NumeroRifa, Reserva
from tests.fabricas import crear_rifa, crear_rifador, crear_usuario, vender

HILOS = 20


def _en_paralelo(intentos: list[tuple[uuid.UUID, list[int]]], codigo: str) -> list[str]:
    """Cada hilo: su propia sesión de base y su propio comprador; todos arrancan a la vez."""
    barrera = threading.Barrier(len(intentos))

    def intento(par: tuple[uuid.UUID, list[int]]) -> str:
        usuario_id, pedidos = par
        with nueva_sesion() as s:
            usuario = s.get(Usuario, usuario_id)
            barrera.wait(timeout=30)
            try:
                return servicio.reservar(s, codigo, pedidos, 0, usuario)["id"]
            except ErrorClover as e:
                return e.codigo

    with ThreadPoolExecutor(max_workers=len(intentos)) as ex:
        return list(ex.map(intento, intentos))


def _compradores(db, n: int) -> list[uuid.UUID]:
    return [crear_usuario(db, nombres=f"Comprador{i}", apellidos="Prueba")[0].id for i in range(n)]


def test_veinte_hilos_por_el_mismo_numero_solo_uno_gana(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    compradores = _compradores(db, HILOS)

    resultados = _en_paralelo([(c, [427]) for c in compradores], rifa.codigo)

    ganadores = [r for r in resultados if r != "NUMEROS_NO_DISPONIBLES"]
    assert len(ganadores) == 1, resultados
    assert resultados.count("NUMEROS_NO_DISPONIBLES") == HILOS - 1
    db.expire_all()
    fila = db.scalar(select(NumeroRifa).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == 427))
    assert fila.estado == "reservado" and str(fila.reserva_id) == ganadores[0]
    reservas = list(db.scalars(select(Reserva).where(Reserva.rifa_id == rifa.id)))
    assert len(reservas) == 1 and reservas[0].numeros == [427]
    reservados = db.scalar(select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "reservado"))
    assert reservados == 1


def test_veinte_hilos_en_una_rifa_de_100000(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100_000, precio=5_000, valor_premio=200_000_000)
    compradores = _compradores(db, HILOS)

    resultados = _en_paralelo([(c, [75427]) for c in compradores], rifa.codigo)

    ganadores = [r for r in resultados if r != "NUMEROS_NO_DISPONIBLES"]
    assert len(ganadores) == 1, resultados
    db.expire_all()
    reservados = db.scalar(select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "reservado"))
    assert reservados == 1
    fila = db.scalar(select(NumeroRifa).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == 75427))
    assert str(fila.reserva_id) == ganadores[0]


def test_conjuntos_que_se_cruzan_no_comparten_numeros(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    compradores = _compradores(db, HILOS)
    pedidos = [[i, i + 1] for i in range(1, HILOS + 1)]  # {1,2}, {2,3}, {3,4}…

    resultados = _en_paralelo(list(zip(compradores, pedidos, strict=True)), rifa.codigo)

    assert all(r == "NUMEROS_NO_DISPONIBLES" or len(r) == 36 for r in resultados), (
        resultados
    )  # nada de errores inesperados (p. ej. interbloqueos)
    db.expire_all()
    reservas = list(db.scalars(select(Reserva).where(Reserva.rifa_id == rifa.id)))
    assert reservas, "al menos una reserva gana"
    vistos: set[int] = set()
    for r in reservas:
        assert not (vistos & set(r.numeros)), "un número quedó en dos reservas"
        vistos |= set(r.numeros)
    filas = list(
        db.execute(
            select(NumeroRifa.numero, NumeroRifa.reserva_id).where(
                NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "reservado"
            )
        )
    )
    assert {n for n, _ in filas} == vistos
    por_reserva = {r.id: set(r.numeros) for r in reservas}
    assert all(n in por_reserva[rid] for n, rid in filas)


def test_la_base_impide_dos_boletos_vigentes_del_mismo_numero(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = crear_usuario(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender(db, rifa, [427], laura)
    db.add(
        Boleto(
            rifa_id=rifa.id,
            numero=427,
            titular_id=otro.id,
            titular_nombre="Otro Comprador",
            titular_nombre_publico="Otro C.",
            precio_pagado=80_000,
            codigo_verificacion="ENSAYO-CLV-0427-ZZZZ",
            estado="vigente",
            emitido_en=reloj.ahora(),
        )
    )
    with pytest.raises(IntegrityError, match="uq_boletos_rifa_numero_vigente"):
        db.commit()
    db.rollback()


def test_compras_de_cien_que_se_cruzan_no_se_bloquean(db):
    """Cien números por compra, pedidos en orden contrario: sin candados en orden, se esperarían para siempre."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    compradores = _compradores(db, 10)
    pedidos = [
        list(range(i * 20, i * 20 + 100)) if i % 2 else list(range(i * 20 + 99, i * 20 - 1, -1)) for i in range(10)
    ]

    resultados = _en_paralelo(list(zip(compradores, pedidos, strict=True)), rifa.codigo)

    assert all(r == "NUMEROS_NO_DISPONIBLES" or len(r) == 36 for r in resultados), resultados
    ganadoras = [r for r in resultados if len(r) == 36]
    assert ganadoras
    db.expire_all()
    reservas = list(db.scalars(select(Reserva).where(Reserva.rifa_id == rifa.id)))
    todos = [n for r in reservas for n in r.numeros]
    assert len(reservas) == len(ganadoras) and len(todos) == len(set(todos)) == 100 * len(ganadoras)
    reservados = db.scalar(select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "reservado"))
    assert reservados == len(todos)


def test_diez_compras_de_cien_al_azar_caben_justo(db):
    """1.000 boletos y diez compras simultáneas de 100 al azar: nadie recibe un número repetido."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    compradores = _compradores(db, 10)
    barrera = threading.Barrier(10)

    def intento(usuario_id: uuid.UUID) -> list[int] | str:
        with nueva_sesion() as s:
            usuario = s.get(Usuario, usuario_id)
            barrera.wait(timeout=30)
            try:
                return servicio.reservar(s, rifa.codigo, [], 100, usuario)["numeros"]
            except ErrorClover as e:
                return e.codigo

    with ThreadPoolExecutor(max_workers=10) as ex:
        resultados = list(ex.map(intento, compradores))

    listas = [r for r in resultados if isinstance(r, list)]
    # Las últimas pueden no alcanzar a completar 100 mientras otra tiene números en la mano: reciben el error normal.
    assert all(r == "NUMEROS_NO_DISPONIBLES" for r in resultados if isinstance(r, str)), resultados
    todos = [n for r in listas for n in r]
    assert len(listas) >= 5 and len(todos) == len(set(todos)) == 100 * len(listas)


def test_el_numero_ajeno_se_dice_de_una_vez_sin_candados(db, monkeypatch):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    uno, otro = (db.get(Usuario, i) for i in _compradores(db, 2))
    servicio.reservar(db, rifa.codigo, [5], 0, uno)
    monkeypatch.setattr(servicio, "_vencer_reservas", lambda *_a: pytest.fail("siguió por el camino largo"))
    with pytest.raises(ErrorClover) as e:
        servicio.reservar(db, rifa.codigo, [5, 6], 0, otro)
    assert e.value.codigo == "NUMEROS_NO_DISPONIBLES"
    assert e.value.detalles["no_disponibles"] == [5] and e.value.detalles["disponibles_de_tu_seleccion"] == [6]


def test_un_numero_con_la_reserva_vencida_se_puede_volver_a_apartar(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    uno, otro = (db.get(Usuario, i) for i in _compradores(db, 2))
    vieja = db.get(Reserva, uuid.UUID(str(servicio.reservar(db, rifa.codigo, [5], 0, uno)["id"])))
    vieja.expira_en = reloj.ahora() - timedelta(seconds=1)
    db.commit()
    assert servicio.reservar(db, rifa.codigo, [5], 0, otro)["id"]
