"""La bitácora es una sola cadena para toda la plataforma: quien la tiene tomada hace esperar a todas las compras. Por
eso se anota de último, después de los avisos, los gustos y los sellos, y en la misma transacción."""

import threading
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.core import eventos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto, NumeroRifa, Reserva
from app.modulos.pagos import servicio as pagos
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


@contextmanager
def _con_la_bitacora_tomada(db: Session) -> Iterator[list[str]]:
    """Las consultas que corren entre que se toma la bitácora y se suelta, sin contar las de la misma bitácora."""
    motor, corren, tomada = db.get_bind(), [], [False]

    def antes(_con, _cur, sql, parametros, *_):
        if "pg_advisory_xact_lock" in sql and auditoria._CANDADO_BITACORA in dict(parametros or {}).values():
            tomada[0] = True
        elif tomada[0] and "eventos_auditoria" not in sql and "SAVEPOINT" not in sql:
            corren.append(sql)

    def suelta(_con):
        tomada[0] = False

    event.listen(motor, "before_cursor_execute", antes)
    event.listen(motor, "commit", suelta)
    event.listen(motor, "rollback", suelta)
    try:
        yield corren
    finally:
        event.remove(motor, "before_cursor_execute", antes)
        event.remove(motor, "commit", suelta)
        event.remove(motor, "rollback", suelta)


def _reservar(cliente: TestClient, db: Session) -> tuple[str, str]:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, token = crear_usuario(db)
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [427]}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    return r.json()["id"], token


def _pagar(cliente: TestClient, reserva: str, token: str) -> str:
    p = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    return p.json()["referencia"]


def _avisar(cliente: TestClient, db: Session, referencia: str) -> dict:
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, referencia), "aprobado")
    r = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert r.status_code == 200, r.text
    return r.json()


def _acciones(db: Session) -> list[str]:
    db.expire_all()
    return list(db.scalars(select(EventoAuditoria.accion).order_by(EventoAuditoria.id)))


def test_comprar_casi_no_deja_tomada_la_bitacora(cliente: TestClient, db: Session) -> None:
    with _con_la_bitacora_tomada(db) as al_reservar:
        reserva, token = _reservar(cliente, db)
    with _con_la_bitacora_tomada(db) as al_pagar:
        referencia = _pagar(cliente, reserva, token)
    with _con_la_bitacora_tomada(db) as al_confirmar:
        assert _avisar(cliente, db, referencia)["efecto"] == "boletos_emitidos"
    assert al_reservar == []
    assert len(al_pagar) <= 1, al_pagar  # el vencimiento de la reserva
    assert len(al_confirmar) <= 1, al_confirmar  # qué efecto tuvo el aviso


def test_confirmar_anota_lo_mismo_y_la_cadena_sigue_integra(cliente: TestClient, db: Session) -> None:
    reserva, token = _reservar(cliente, db)
    referencia = _pagar(cliente, reserva, token)
    antes = len(_acciones(db))
    _avisar(cliente, db, referencia)
    nuevas = _acciones(db)[antes:]
    assert [a for a in nuevas if a in ("reserva.pagada", "boletos.emitidos", "pago.aprobado")] == [
        "reserva.pagada",
        "boletos.emitidos",
        "pago.aprobado",
    ]
    codigo = db.scalar(select(Boleto.codigo_verificacion).where(Boleto.reserva_id == reserva))
    emitidos = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "boletos.emitidos"))
    assert emitidos.datos["pago"] == referencia and emitidos.datos["codigos"] == [codigo]
    assert auditoria.verificar_cadena(db)["integra"] is True


def test_si_la_compra_no_se_aplica_no_queda_anotada_como_pagada(
    cliente: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Lo apartado para el final se pierde junto con la compra: no queda un boleto en la bitácora que no existe."""
    reserva, token = _reservar(cliente, db)
    referencia = _pagar(cliente, reserva, token)
    real = pagos._MANEJADORES[pagos.TipoPago.COMPRA_BOLETOS]

    def casi(s: Session, pago: pagos.Pago) -> str:
        real.al_aprobar(s, pago)
        raise pagos.PagoNoAplicable("Algo cambió en el último momento.")

    monkeypatch.setitem(pagos._MANEJADORES, pagos.TipoPago.COMPRA_BOLETOS, pagos._Manejador(casi, real.al_rechazar))
    assert _avisar(cliente, db, referencia)["efecto"] == "por_devolver"
    acciones = _acciones(db)
    assert "boletos.emitidos" not in acciones and "reserva.pagada" not in acciones and "pago.por_devolver" in acciones
    assert db.scalar(select(Boleto.id).where(Boleto.reserva_id == reserva)) is None
    assert auditoria.verificar_cadena(db)["integra"] is True


def test_lo_apartado_guarda_los_datos_del_momento_y_no_se_mezcla(db: Session) -> None:
    datos = {"numeros": [1]}
    with auditoria.apartar(db) as apartadas:
        assert auditoria.registrar(db, "uno", "cosa", "1", None, datos) is None
        datos["numeros"].append(2)
    auditoria.registrar(db, "dos", "cosa", "2")  # afuera se anota de una vez
    apartadas.anotar()
    apartadas.anotar()  # dos veces no repite
    db.commit()
    filas = db.scalars(select(EventoAuditoria).order_by(EventoAuditoria.id)).all()
    assert [(f.accion, f.datos) for f in filas] == [("dos", {}), ("uno", {"numeros": [1]})]


def test_lo_que_escuche_la_compra_tambien_queda_en_la_cadena(
    cliente: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Quien escucha «pago.estado_cambiado» anota por su cuenta, y si falla solo se pierde lo suyo."""

    def anota_y_falla(s: Session, d: dict) -> None:
        auditoria.registrar(s, "de.quien.escucha", "pago", d["referencia"])
        raise RuntimeError("falló")

    monkeypatch.setitem(
        eventos._suscriptores,
        "pago.estado_cambiado",
        [*eventos.suscriptores("pago.estado_cambiado"), anota_y_falla],
    )
    reserva, token = _reservar(cliente, db)
    _avisar(cliente, db, _pagar(cliente, reserva, token))
    acciones = _acciones(db)
    assert "de.quien.escucha" not in acciones and "boletos.emitidos" in acciones and "pago.aprobado" in acciones
    assert auditoria.verificar_cadena(db)["integra"] is True


@pytest.mark.parametrize("donde", ["al acabar de anotar", "en el último commit"])
def test_si_falla_despues_de_anotar_no_queda_ni_la_compra_ni_la_nota(
    cliente: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch, donde: str
) -> None:
    """Las notas van en la misma transacción de la compra: o quedan las dos o ninguna. Al repetir el aviso, quedan."""
    reserva, token = _reservar(cliente, db)
    referencia = _pagar(cliente, reserva, token)
    antes, real, anotadas = _acciones(db), auditoria.Apartadas.anotar, []

    def anotar(quien: auditoria.Apartadas) -> None:
        anotadas.extend(f["accion"] for f in quien._filas)
        real(quien)
        if donde == "al acabar de anotar":
            raise RuntimeError("se cayó")

    def al_guardar(s: Session) -> None:
        if anotadas and not s.in_nested_transaction():
            raise RuntimeError("se cayó")

    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, referencia), "aprobado")
    db.rollback()
    with monkeypatch.context() as m:
        m.setattr(auditoria.Apartadas, "anotar", anotar)
        if donde == "en el último commit":
            event.listen(Session, "before_commit", al_guardar)
        try:
            with pytest.raises(RuntimeError, match="se cayó"):
                cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
        finally:
            if donde == "en el último commit":
                event.remove(Session, "before_commit", al_guardar)
    assert "boletos.emitidos" in anotadas  # alcanzó a escribirlas
    assert _acciones(db) == antes
    assert db.scalar(select(Boleto.id).where(Boleto.reserva_id == reserva)) is None
    assert pagos.obtener_pago(db, referencia).estado != pagos.EstadoPago.APROBADO
    assert db.get_one(Reserva, reserva).estado == "activa"
    assert db.scalar(select(NumeroRifa.estado).where(NumeroRifa.reserva_id == reserva)) == "reservado"
    assert auditoria.verificar_cadena(db)["integra"] is True

    db.rollback()
    r = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert r.json()["efecto"] == "boletos_emitidos"
    assert _acciones(db).count("boletos.emitidos") == 1
    assert auditoria.verificar_cadena(db)["integra"] is True


def test_dos_compras_a_la_vez_dejan_la_cadena_integra(
    cliente: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Las dos llegan a la bitácora en el mismo instante: una espera a la otra y la cadena no se parte en dos."""
    compras = [_reservar(cliente, db) for _ in range(2)]
    referencias = [_pagar(cliente, reserva, token) for reserva, token in compras]
    avisos = [pagos.aviso_simulado(pagos.obtener_pago(db, r), "aprobado") for r in referencias]
    db.rollback()
    juntas, real = threading.Barrier(2), auditoria.Apartadas.anotar

    def anotar(quien: auditoria.Apartadas) -> None:
        juntas.wait(timeout=20)
        real(quien)

    monkeypatch.setattr(auditoria.Apartadas, "anotar", anotar)

    def confirmar(aviso: tuple[bytes, str]) -> str:
        cuerpo, firma = aviso
        r = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
        return r.json()["efecto"]

    with ThreadPoolExecutor(max_workers=2) as hilos:
        assert list(hilos.map(confirmar, avisos)) == ["boletos_emitidos"] * 2
    db.expire_all()
    emitidos = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "boletos.emitidos")).all()
    assert {e.datos["pago"] for e in emitidos} == set(referencias) and len(emitidos) == 2
    anteriores = db.scalars(select(EventoAuditoria.huella_anterior)).all()
    assert len(anteriores) == len(set(anteriores))  # ninguna nota se pegó de la misma que otra
    assert auditoria.verificar_cadena(db)["integra"] is True
