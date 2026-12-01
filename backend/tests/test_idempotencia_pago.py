"""El aviso de la pasarela es idempotente: repetido, con otro evento o enviado a la vez desde dos hilos,
emite un solo boleto por número y un solo asiento. El libro siempre cuadra."""

import threading
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.modulos.boletos.modelos import Boleto, NumeroRifa
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import MovimientoContable, NotificacionPasarela
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


def _pago_pendiente(cliente, db, numeros_=(427, 428)):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, token = crear_usuario(db)
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": list(numeros_)}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    db.expire_all()
    return rifa, pagos.obtener_pago(db, p.json()["referencia"])


def _enviar(cliente, cuerpo: bytes, firma: str):
    return cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})


def _boletos(db, pago) -> list[Boleto]:
    db.expire_all()
    return list(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id)))


def _movimientos(db, pago) -> list[MovimientoContable]:
    return list(db.scalars(select(MovimientoContable).where(MovimientoContable.pago_id == pago.id)))


def _libro_cuadra(db) -> None:
    debitos, creditos = db.execute(
        select(func.sum(MovimientoContable.debito), func.sum(MovimientoContable.credito))
    ).one()
    assert debitos == creditos
    por_transaccion = db.execute(
        select(
            MovimientoContable.transaccion_id,
            func.sum(MovimientoContable.debito) - func.sum(MovimientoContable.credito),
        ).group_by(MovimientoContable.transaccion_id)
    ).all()
    assert all(diferencia == 0 for _, diferencia in por_transaccion)


def test_mismo_aviso_dos_veces(cliente, db):
    rifa, pago = _pago_pendiente(cliente, db)
    cuerpo, firma = pagos.aviso_simulado(pago, "aprobado", evento_id="EV-FIJO")

    primera = _enviar(cliente, cuerpo, firma)
    assert primera.status_code == 200, primera.text
    assert primera.json() == {
        "evento_id": "EV-FIJO",
        "duplicada": False,
        "efecto": "boletos_emitidos",
        "estado_pago": "aprobado",
    }
    segunda = _enviar(cliente, cuerpo, firma)
    assert segunda.status_code == 200
    assert segunda.json()["duplicada"] is True and segunda.json()["efecto"] == "boletos_emitidos"

    boletos = _boletos(db, pago)
    assert sorted(b.numero for b in boletos) == [427, 428]
    movs = _movimientos(db, pago)
    assert len(movs) == 2 and len({m.transaccion_id for m in movs}) == 1
    assert db.scalar(select(func.count()).select_from(NotificacionPasarela)) == 1

    # Otro evento para el mismo pago: no cambia nada.
    cuerpo2, firma2 = pagos.aviso_simulado(pago, "aprobado", evento_id="EV-OTRO")
    tercera = _enviar(cliente, cuerpo2, firma2)
    assert tercera.status_code == 200
    assert tercera.json()["duplicada"] is True and tercera.json()["efecto"] == "sin_cambios"
    # Ni siquiera un «rechazado» tardío deshace la compra.
    cuerpo3, firma3 = pagos.aviso_simulado(pago, "rechazado", evento_id="EV-TARDIO")
    assert _enviar(cliente, cuerpo3, firma3).json()["efecto"] == "sin_cambios"

    assert len(_boletos(db, pago)) == 2
    assert len(_movimientos(db, pago)) == 2
    vendidos = db.scalar(select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == "vendido"))
    assert vendidos == 2
    _libro_cuadra(db)


def test_mismo_aviso_desde_dos_hilos_a_la_vez(cliente, db, app):
    _, pago = _pago_pendiente(cliente, db)
    cuerpo, firma = pagos.aviso_simulado(pago, "aprobado", evento_id="EV-SIMULTANEO")
    barrera = threading.Barrier(2)

    def enviar(_: int):
        propio = TestClient(app)  # cada hilo con su cliente y su conexión a la base
        barrera.wait(timeout=30)
        return _enviar(propio, cuerpo, firma)

    with ThreadPoolExecutor(max_workers=2) as ex:
        respuestas = list(ex.map(enviar, range(2)))

    assert all(r.status_code == 200 for r in respuestas), [r.text for r in respuestas]
    assert sorted(r.json()["duplicada"] for r in respuestas) == [False, True]
    assert len(_boletos(db, pago)) == 2
    movs = _movimientos(db, pago)
    assert len(movs) == 2 and len({m.transaccion_id for m in movs}) == 1
    _libro_cuadra(db)


def test_firma_invalida(cliente, db):
    _, pago = _pago_pendiente(cliente, db)
    cuerpo, _ = pagos.aviso_simulado(pago, "aprobado", evento_id="EV-FALSO")
    r = _enviar(cliente, cuerpo, "firma-inventada")
    assert r.status_code == 401
    assert r.json()["error"]["codigo"] == "FIRMA_INVALIDA"
    assert cliente.post("/pasarela/notificaciones", content=cuerpo).status_code == 401
    assert _boletos(db, pago) == []
    assert db.scalar(select(func.count()).select_from(NotificacionPasarela)) == 0


def test_libro_cuadra_con_compras_rechazos_y_devoluciones(cliente, db):
    from datetime import timedelta

    from app.core import reloj
    from app.modulos.boletos import numeros
    from tests.fabricas import ir_a

    _, aprobado = _pago_pendiente(cliente, db, (1,))
    _, rechazado = _pago_pendiente(cliente, db, (2,))
    _, tardio = _pago_pendiente(cliente, db, (3,))
    _enviar(cliente, *pagos.aviso_simulado(aprobado, "aprobado"))
    _enviar(cliente, *pagos.aviso_simulado(rechazado, "rechazado"))
    ir_a(reloj.ahora() + timedelta(minutes=11))
    numeros.trabajo_liberar_reservas(db)
    r = _enviar(cliente, *pagos.aviso_simulado(tardio, "aprobado"))
    assert r.json()["efecto"] == "por_devolver"
    _libro_cuadra(db)
    assert pagos.saldos(db) == {
        "pasarela_por_cobrar": 160_000,
        "custodia_compradores": -80_000,
        "devoluciones_por_pagar": -80_000,
    }
