"""El cierre de ventas y un pago de la misma rifa toman los candados en el mismo orden: primero la rifa, después la
reserva. En orden contrario cada uno espera al otro y PostgreSQL mata a uno de los dos."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.db import nueva_sesion
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import numeros
from app.modulos.boletos import servicio as boletos
from app.modulos.boletos.modelos import Boleto, NumeroRifa, Reserva
from app.modulos.dinero_entrega import contracargos
from app.modulos.dinero_entrega.modelos import DestinatarioDevolucion
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import MovimientoContable, Pago
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos import servicio as sorteos
from app.modulos.sorteos.modelos import ReporteVentas
from tests.fabricas import crear_rifa, crear_rifador, crear_usuario, ir_a

pytestmark = pytest.mark.usefixtures("app")  # con todos los que escuchan los avisos internos, como en la vida real
ESPERA = 1.5


class _Cruce:
    """Hace que cada lado se detenga con su primer candado tomado hasta que el otro tenga el suyo (o pase el plazo)."""

    def __init__(self) -> None:
        self.rifa_tomada, self.reserva_tomada = threading.Event(), threading.Event()

    def con_la_rifa(self) -> None:
        self.rifa_tomada.set()
        self.reserva_tomada.wait(ESPERA)

    def con_la_reserva(self) -> None:
        self.reserva_tomada.set()
        self.rifa_tomada.wait(ESPERA)
        time.sleep(0.2)  # que el cierre alcance a pedir la reserva


@pytest.fixture
def cruce(monkeypatch) -> _Cruce:
    """El cierre corre un minuto después de la hora de cierre y el pago un minuto antes: justo el momento del cruce."""
    c = _Cruce()
    cerrar_reservas = numeros.cerrar_reservas_activas

    def _cerrar_reservas(db, rifa_id, motivo="cierre_de_ventas"):
        c.con_la_rifa()
        return cerrar_reservas(db, rifa_id, motivo)

    monkeypatch.setattr(numeros, "cerrar_reservas_activas", _cerrar_reservas)
    return c


def _despues_de(monkeypatch, modulo, nombre: str, hacer) -> None:
    original = getattr(modulo, nombre)

    def _con_pausa(*a, **k):
        salida = original(*a, **k)
        hacer()
        return salida

    monkeypatch.setattr(modulo, nombre, _con_pausa)


def _preparar(db, con_pago: bool = True, pedidos: tuple[int, ...] = (427,)):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = crear_usuario(db)
    ir_a(rifa.cierre_ventas_en - timedelta(minutes=1))
    reserva = boletos.reservar(db, rifa.codigo, list(pedidos), 0, laura)
    referencia = boletos.pagar_reserva(db, reserva["id"], laura, "nequi")["referencia"] if con_pago else None
    return rifa, laura.id, reserva["id"], referencia


def _a_la_vez(monkeypatch, rifa: Rifa, otro) -> list:
    """Corre el cierre y `otro(db)` en dos hilos. Devuelve lo que salió de cada uno; un interbloqueo sale como error."""
    ahora, hilo = reloj.ahora, threading.local()
    monkeypatch.setattr(reloj, "ahora", lambda: ahora() + getattr(hilo, "adelanto", timedelta(0)))

    def cerrar():
        hilo.adelanto = timedelta(minutes=2)
        with nueva_sesion() as s:
            return sorteos.cerrar_ventas(s, rifa.codigo, None)

    def lo_otro():
        with nueva_sesion() as s:
            return otro(s)

    with ThreadPoolExecutor(max_workers=2) as ex:
        tareas = [ex.submit(cerrar), ex.submit(lo_otro)]
        return [t.result(timeout=30) for t in tareas]


def _aviso(referencia: str, resultado: str, monto: int) -> dict:
    evento = f"ev-{referencia}-{resultado}"
    return {"evento_id": evento, "referencia": referencia, "resultado": resultado, "monto": monto}


def test_pago_aprobado_mientras_se_cierran_las_ventas(db, cruce, monkeypatch):
    rifa, _, reserva_id, referencia = _preparar(db)
    monto = db.scalar(select(Pago.monto).where(Pago.referencia == referencia))
    _despues_de(monkeypatch, boletos, "_codigos_verificacion", cruce.con_la_reserva)

    _, pago = _a_la_vez(monkeypatch, rifa, lambda s: pagos.aplicar_resultado(s, _aviso(referencia, "aprobado", monto)))

    # Gane quien gane, el boleto y el reporte dicen lo mismo: o quedó vendido y contado, o el dinero se devuelve.
    db.expire_all()
    vendidos = db.scalar(select(func.count()).select_from(Boleto).where(Boleto.rifa_id == rifa.id))
    assert db.scalar(select(ReporteVentas.vendidos).where(ReporteVentas.rifa_id == rifa.id)) == vendidos
    esperado = ("aprobado", "pagada", "vendido") if vendidos else ("por_devolver", "vencida", "disponible")
    numero = db.scalar(select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == 427))
    assert (pago["estado_pago"], db.get(Reserva, reserva_id).estado, numero) == esperado
    debitos, creditos = db.execute(
        select(func.sum(MovimientoContable.debito), func.sum(MovimientoContable.credito))
    ).one()
    assert debitos == creditos > 0


def test_pago_por_otro_valor_mientras_se_cierran_las_ventas(db, cruce, monkeypatch):
    """Suelta los números y además anota en el libro contable de la rifa: también necesita los dos candados."""
    rifa, _, _, referencia = _preparar(db)
    _despues_de(monkeypatch, boletos, "_cerrar_reserva", cruce.con_la_reserva)
    _, pago = _a_la_vez(monkeypatch, rifa, lambda s: pagos.aplicar_resultado(s, _aviso(referencia, "aprobado", 7)))
    assert pago["estado_pago"] == "por_devolver"


def test_pago_que_llega_tarde_mientras_se_cierran_las_ventas(db, cruce, monkeypatch):
    """No se aplica y se abre su devolución (que ya tomó el candado de la bitácora) antes de anotar en el libro."""
    rifa, _, _, referencia = _preparar(db)
    monto = db.scalar(select(Pago.monto).where(Pago.referencia == referencia))
    _despues_de(monkeypatch, pagos, "_cambiar_estado", cruce.con_la_reserva)
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    _, pago = _a_la_vez(monkeypatch, rifa, lambda s: pagos.aplicar_resultado(s, _aviso(referencia, "aprobado", monto)))
    assert pago["estado_pago"] == "por_devolver"


def test_contracargo_mientras_se_cancela_la_rifa(db, monkeypatch):
    """Cancelar toma la rifa y después sus pagos para devolverlos; el contracargo no puede tomarlos al revés."""
    c = _Cruce()
    rifa, _, _, referencia = _preparar(db, pedidos=(427, 428))
    monto = db.scalar(select(Pago.monto).where(Pago.referencia == referencia))
    pagos.aplicar_resultado(db, _aviso(referencia, "aprobado", monto))
    _despues_de(monkeypatch, contracargos, "_alcance", c.con_la_reserva)

    def cancelar():
        with nueva_sesion() as s:
            suya = ciclo.obtener(s, rifa.codigo, bloquear=True)
            c.con_la_rifa()
            ciclo.cambiar_estado(s, suya, EstadoRifa.CANCELADA, None, motivo="prueba")
            s.commit()

    def reclamar():
        aviso = {"referencia_contracargo": "CB-1", "pago_referencia": referencia, "numero": 427}
        with nueva_sesion() as s:
            efecto = contracargos.recibir(s, {**aviso, "monto": monto // 2})
            s.commit()
            return efecto

    with ThreadPoolExecutor(max_workers=2) as ex:
        tareas = [ex.submit(cancelar), ex.submit(reclamar)]
        assert [t.result(timeout=30) for t in tareas] == [None, "contracargo_registrado"]
    # El boleto que reclamó el banco no se devuelve otra vez, y el otro no se pierde.
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "cancelada"
    por_devolver = db.execute(
        select(Boleto.numero, DestinatarioDevolucion.valor)
        .join(DestinatarioDevolucion, DestinatarioDevolucion.boleto_id == Boleto.id)
        .where(DestinatarioDevolucion.unico.is_not(None))
    ).all()
    assert [tuple(f) for f in por_devolver] == [(428, monto // 2)]


def test_empezar_a_pagar_mientras_se_cierran_las_ventas(db, cruce, monkeypatch):
    rifa, laura_id, reserva_id, _ = _preparar(db, con_pago=False)
    _despues_de(monkeypatch, boletos, "_reserva_del_dueno", cruce.con_la_reserva)

    def pagar(s):
        try:
            return boletos.pagar_reserva(s, reserva_id, s.get(Usuario, laura_id), "nequi")["estado"]
        except boletos.Conflicto as e:
            return e.codigo

    _, resultado = _a_la_vez(monkeypatch, rifa, pagar)
    assert resultado in ("pendiente", "RESERVA_VENCIDA", "RIFA_NO_EN_VENTA")
