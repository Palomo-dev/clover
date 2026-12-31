"""A1 y A2 (revisión de dinero, 2026-12): un boleto o un pago se devuelve una sola vez, en cualquier orden de pedidos,
aprobaciones y contracargos, y con dos peticiones a la vez. La custodia nunca queda en contra."""

import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega import devoluciones
from app.modulos.dinero_entrega.modelos import (
    AsientoIdempotente,
    DestinatarioDevolucion,
    Devolucion,
    EstadoDestinatario,
)
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa
from tests.dinero_entrega import ayudas as a
from tests.fabricas import crear_usuario

MOTIVO = {"motivo_codigo": "comprador_menor", "motivo_detalle": "La compradora demostró ser menor de edad"}


def _boletos(db, pago) -> list[Boleto]:
    db.expire_all()
    return list(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id).order_by(Boleto.numero)))


def _pedir(cliente, esc, boletos=None, **k):
    datos = {"tipo": "boleto", "boletos": [str(b.id) for b in boletos], **MOTIVO} if boletos else {**MOTIVO, **k}
    return cliente.post("/admin/finanzas/devoluciones", headers=esc.eq.camila.h, json=datos)


def _toda_la_rifa(cliente, esc):
    return _pedir(cliente, esc, tipo="compradores_rifa", rifa_codigo=esc.rifa.codigo)


def _pagar(cliente, esc, codigo: str) -> None:
    for quien in (esc.eq.sofia, esc.eq.daniel):
        r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    r = cliente.post(
        f"/ensayo/pasarela/devoluciones/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": "hecha"}
    )
    assert r.status_code == 200, r.text


def _cancelar(db, esc) -> None:
    db.expire_all()
    rifa = ciclo.obtener(db, esc.rifa.codigo, bloquear=True)
    ciclo.cambiar_estado(db, rifa, EstadoRifa.CANCELADA, None, motivo="orden_de_autoridad")
    db.commit()


def _de_la_rifa(db, esc) -> Devolucion | None:
    db.expire_all()
    return db.scalar(select(Devolucion).where(Devolucion.rifa_id == esc.rifa.id, Devolucion.tipo == "compradores_rifa"))


def _devuelto(db) -> int:
    db.expire_all()
    q = select(func.coalesce(func.sum(DestinatarioDevolucion.valor), 0))
    return int(db.scalar(q.where(DestinatarioDevolucion.estado == EstadoDestinatario.DEVUELTA)))


def _contracargo(cliente, esc, pago, ref="CB-A1", **k):
    r = cliente.post(
        "/ensayo/pasarela/contracargos",
        headers=esc.eq.camila.h,
        json={"pago_referencia": pago.referencia, "referencia_contracargo": ref, **k},
    )
    assert r.status_code == 200, r.text
    lista = cliente.get("/admin/finanzas/contracargos", headers=esc.eq.camila.h).json()["items"]
    return max(lista, key=lambda x: x["id"])


def _resolver(cliente, esc, codigo: str, resultado: str) -> None:
    r = cliente.post(
        f"/ensayo/pasarela/contracargos/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": resultado}
    )
    assert r.status_code == 200, r.text


def _sana(db, esc) -> None:
    """La custodia es de los compradores: su saldo (débitos − créditos) nunca es positivo."""
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) <= 0
    a.libro_cuadra(db)


# ---- A1 ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("pagar_antes", [True, False])
def test_boleto_devuelto_y_luego_se_cancela_la_rifa(cliente, db, pagar_antes):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    a.comprar(cliente, db, esc.rifa, esc.laura, [500])  # se vendieron $160.000
    suelta = _pedir(cliente, esc, _boletos(db, esc.pago)).json()["id"]
    if pagar_antes:
        _pagar(cliente, esc, suelta)
    _cancelar(db, esc)
    general = _de_la_rifa(db, esc)
    assert general.valor == 80_000
    _pagar(cliente, esc, general.codigo)
    if not pagar_antes:
        _pagar(cliente, esc, suelta)
    assert _devuelto(db) == 160_000
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == 0
    _sana(db, esc)


def test_boleto_que_ya_esta_en_la_devolucion_general_no_se_pide_suelto(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    _cancelar(db, esc)
    general = _de_la_rifa(db, esc)
    r = _pedir(cliente, esc, _boletos(db, esc.pago))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BOLETO_YA_EN_DEVOLUCION"
    assert r.json()["error"]["detalles"]["devolucion"] == general.codigo
    # Pedirla otra vez a mano devuelve la misma: ya está cancelada.
    r = _toda_la_rifa(cliente, esc)
    assert r.status_code == 201 and r.json()["id"] == general.codigo


def test_no_se_devuelve_toda_la_rifa_mientras_se_vende(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=3)
    r = _toda_la_rifa(cliente, esc)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_CANCELADA"
    assert _de_la_rifa(db, esc) is None


def test_dos_pedidos_a_la_vez_con_listas_distintas(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    pago = a.comprar(cliente, db, esc.rifa, esc.laura, [500, 501, 502])
    b = [str(x.id) for x in _boletos(db, pago)]
    camila = esc.eq.camila.u.id
    db.commit()
    listas = [[b[0], b[1]], [b[1], b[2]], [b[2], b[0]], [b[1]], [b[0]], [b[2]]]
    barrera = threading.Barrier(len(listas))

    def intento(ids: list[str]) -> str:
        with nueva_sesion() as s:
            actor = s.get(Usuario, camila)
            barrera.wait(timeout=30)
            try:
                return devoluciones.pedir(s, actor, {"tipo": "boleto", "boletos": ids, **MOTIVO})["id"]
            except ErrorClover as e:
                return e.codigo

    with ThreadPoolExecutor(len(listas)) as ex:
        resultados = list(ex.map(intento, listas))
    assert any(r.startswith("MV-") for r in resultados), resultados
    assert {r for r in resultados if not r.startswith("MV-")} == {"BOLETO_YA_EN_DEVOLUCION"}
    db.expire_all()
    repetidos = db.execute(
        select(DestinatarioDevolucion.boleto_id).group_by(DestinatarioDevolucion.boleto_id).having(func.count() > 1)
    ).all()
    assert repetidos == []


def _firmar_a_la_vez(monkeypatch, modulo, firmar, codigo: str, quienes) -> list[str]:
    """Dos personas firman al mismo tiempo. La primera se demora con su firma a medio guardar: ahí llega la otra."""
    pedir = modulo.aprobaciones.pedir

    def _con_pausa(*x, **k):
        ap = pedir(*x, **k)
        time.sleep(0.7)
        return ap

    monkeypatch.setattr(modulo.aprobaciones, "pedir", _con_pausa)
    barrera = threading.Barrier(len(quienes))

    def intento(ident) -> str:
        with nueva_sesion() as s:
            actor = s.get(Usuario, ident)
            barrera.wait(timeout=30)
            try:
                return firmar(s, actor, codigo)["estado"]
            except ErrorClover as e:
                return f"{e.estado_http} {e.codigo}"

    with ThreadPoolExecutor(len(quienes)) as ex:
        return sorted(ex.map(intento, quienes))


def test_dos_primeras_firmas_a_la_vez(cliente, db, monkeypatch):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    codigo = _pedir(cliente, esc, _boletos(db, esc.pago)).json()["id"]
    quienes = [esc.eq.sofia.u.id, esc.eq.daniel.u.id]
    db.commit()
    salida = _firmar_a_la_vez(monkeypatch, devoluciones, devoluciones.aprobar, codigo, quienes)
    assert salida == ["409 YA_FIRMADA", "aprobacion_1"]
    db.expire_all()
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == codigo))
    assert dev.aprobacion_id is not None and dev.aprobado_por is None  # no salió plata con una sola firma
    assert db.scalar(select(func.count()).select_from(Aprobacion)) == 1
    # Quien llegó de segundo, al actualizar, sí puede dar la segunda firma.
    otro = esc.eq.sofia if dev.aprobacion1_por == esc.eq.daniel.u.id else esc.eq.daniel
    r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=otro.h, json={})
    assert r.status_code == 200 and r.json()["estado"] == "en_pago", r.text


def test_dos_segundas_firmas_a_la_vez_pagan_una_sola_vez(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    codigo = _pedir(cliente, esc, _boletos(db, esc.pago)).json()["id"]
    tercera, _ = crear_usuario(db, ("finanzas",), "Paula", "Rojas")
    r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=esc.eq.sofia.h, json={})
    assert r.status_code == 200, r.text
    quienes = [tercera.id, esc.eq.daniel.u.id]
    db.commit()
    barrera = threading.Barrier(2)

    def intento(ident) -> str:
        with nueva_sesion() as s:
            actor = s.get(Usuario, ident)
            barrera.wait(timeout=30)
            try:
                return devoluciones.aprobar(s, actor, codigo)["estado"]
            except ErrorClover as e:
                return str(e.estado_http)

    with ThreadPoolExecutor(2) as ex:
        assert sorted(ex.map(intento, quienes)) == ["409", "en_pago"]
    db.expire_all()
    clave = f"devolucion:{codigo}:aprobada"
    q = select(func.count()).select_from(AsientoIdempotente).where(AsientoIdempotente.clave == clave)
    assert db.scalar(q) == 1


def test_la_base_tambien_lo_impide(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    _pedir(cliente, esc, _boletos(db, esc.pago))
    db.expire_all()
    uno = db.scalar(select(DestinatarioDevolucion))
    otra = db.get(Devolucion, uno.devolucion_id)
    copia = Devolucion(
        id=uuid.uuid4(),
        tipo="boleto",
        rifa_id=otra.rifa_id,
        estado="por_aprobar",
        valor=80_000,
        comision=0,
        motivo_codigo=otra.motivo_codigo,
        motivo_detalle=otra.motivo_detalle,
        clave="copia",
        pedida_en=otra.pedida_en,
    )
    db.add(copia)
    db.flush()
    db.add(
        DestinatarioDevolucion(
            devolucion_id=copia.id,
            usuario_id=uno.usuario_id,
            pago_id=uno.pago_id,
            boleto_id=uno.boleto_id,
            valor=80_000,
            unico=uno.unico,
        )
    )
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


@pytest.mark.parametrize("final", ["abierto", "perdido"])
def test_no_se_devuelve_lo_que_el_banco_ya_reclamo(cliente, db, final):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    otro = a.comprar(cliente, db, esc.rifa, esc.laura, [500])
    codigo = _contracargo(cliente, esc, esc.pago)["id"]
    if final == "perdido":
        _resolver(cliente, esc, codigo, "perdido")
    else:
        r = _pedir(cliente, esc, _boletos(db, esc.pago))
        assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_CON_CONTRACARGO"
    _cancelar(db, esc)
    general = _de_la_rifa(db, esc)
    assert general.valor == otro.monto  # solo la compra que el banco no reclamó
    _pagar(cliente, esc, general.codigo)
    if final == "abierto":
        _resolver(cliente, esc, codigo, "perdido")
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == 0
    _sana(db, esc)


def test_contracargo_ganado_despues_de_cancelar_devuelve_lo_que_faltaba(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    a.comprar(cliente, db, esc.rifa, esc.laura, [500])
    codigo = _contracargo(cliente, esc, esc.pago)["id"]
    _cancelar(db, esc)
    _pagar(cliente, esc, _de_la_rifa(db, esc).codigo)
    r = cliente.post(
        f"/admin/finanzas/contracargos/{codigo}/respuesta",
        headers=esc.eq.camila.h,
        json={"evidencias": ["segundo_paso"]},
    )
    assert r.status_code == 200, r.text
    _resolver(cliente, esc, codigo, "ganado")
    db.expire_all()
    pendientes = list(db.scalars(select(Devolucion).where(Devolucion.estado == "por_aprobar")))
    assert [d.valor for d in pendientes] == [80_000]
    _pagar(cliente, esc, pendientes[0].codigo)
    assert _devuelto(db) == 160_000
    _sana(db, esc)


def test_contracargo_mientras_la_devolucion_espera_aprobacion(cliente, db):
    """El banco ya se lo está devolviendo: sale de la devolución y no se le paga por los dos lados."""
    esc = a.escenario(cliente, db, vendidos_extra=0)
    a.comprar(cliente, db, esc.rifa, esc.laura, [500])
    _cancelar(db, esc)
    general = _de_la_rifa(db, esc).codigo
    codigo = _contracargo(cliente, esc, esc.pago)["id"]
    assert _de_la_rifa(db, esc).valor == 80_000
    _pagar(cliente, esc, general)
    _resolver(cliente, esc, codigo, "perdido")
    assert _devuelto(db) == 80_000
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == 0
    _sana(db, esc)


def test_contracargo_de_algo_ya_devuelto_queda_para_revision(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    _pagar(cliente, esc, _pedir(cliente, esc, _boletos(db, esc.pago)).json()["id"])
    cc = _contracargo(cliente, esc, esc.pago)
    assert cc["revision"] == "ya_devuelto"
    _resolver(cliente, esc, cc["id"], "perdido")
    # Lo que se pagó dos veces lo asume Clover: no sale de la custodia de los demás compradores.
    assert a.saldo(db, "custodia_compradores", esc.rifa.id) == 0
    assert a.saldo(db, "perdidas_contracargos", esc.rifa.id) == 80_000
    _sana(db, esc)
    ruta = f"/admin/finanzas/contracargos/{cc['id']}/revision"
    r = cliente.post(ruta, headers=esc.eq.camila.h, json={"nota": "Se habló con el banco: queda como pérdida."})
    assert r.status_code == 200 and r.json()["revision"] is None and r.json()["revisado"]["que"] == "ya_devuelto"
    assert cliente.post(ruta, headers=esc.eq.camila.h, json={"nota": "Otra vez"}).status_code == 409


def test_devolucion_aprobada_antes_de_liquidar_no_la_cobra_el_rifador(cliente, db):
    """El boleto deja de contar al aprobarse la devolución, aunque la pasarela tarde en pagarla."""
    esc = a.escenario(cliente, db, vendidos_extra=10)
    otro = a.comprar(cliente, db, esc.rifa, esc.laura, [500])
    codigo = _pedir(cliente, esc, _boletos(db, otro)).json()["id"]
    for quien in (esc.eq.sofia, esc.eq.daniel):
        cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    assert a.liquidar(cliente, esc)["ventas"] == 11 * 80_000


# ---- A2 ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("cuantos", [2, 100])
def test_varios_boletos_en_un_pedido(cliente, db, cuantos):
    esc = a.escenario(cliente, db, vendidos_extra=cuantos)
    boletos = list(db.scalars(select(Boleto).where(Boleto.pago_id.is_(None)).order_by(Boleto.numero)))
    assert len(boletos) == cuantos
    r = _pedir(cliente, esc, boletos)
    assert r.status_code == 201, r.text
    assert r.json()["valor"] == cuantos * 80_000
    # Repetir el pedido, en otro orden, no abre otra.
    otra = _pedir(cliente, esc, boletos[::-1])
    assert otra.status_code == 201 and otra.json()["id"] == r.json()["id"]
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Devolucion)) == 1


def test_reconoce_las_claves_guardadas_antes(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=0)
    boletos = _boletos(db, esc.pago)
    codigo = _pedir(cliente, esc, boletos).json()["id"]
    db.expire_all()
    db.scalar(select(Devolucion)).clave = f"boletos:{boletos[0].id}"  # así se guardaban
    db.commit()
    assert _pedir(cliente, esc, boletos).json()["id"] == codigo
