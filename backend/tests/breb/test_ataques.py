"""Lo que intentaría alguien para llevarse boletos sin pagar."""

import threading
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.db import nueva_sesion
from app.modulos.boletos.modelos import Boleto
from app.modulos.breb import cobros, transferencias
from app.modulos.breb.lector import SinRespuesta, leer
from app.modulos.breb.modelos import BrebCobro, BrebCorreo, BrebTransferencia
from app.modulos.pagos.modelos import Pago
from tests.breb.ayudas import correo, cuadra, pedir, persona, reservar, rifa_en_venta
from tests.fabricas import ir_a


def _boletos(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Boleto))


def _nada(db, c) -> None:
    """Nadie se llevó nada y el pago sigue esperando la plata de verdad."""
    assert _boletos(db) == 0
    assert db.scalar(select(Pago.estado).where(Pago.referencia == c.referencia)) == "pendiente"


def test_un_correo_falso_no_confirma_ni_le_quita_el_puesto_al_verdadero(cliente, db, listo):
    """El falso llega primero con el mismo comprobante: el verdadero tiene que pasar igual."""
    c = pedir(cliente, db)
    [falso] = listo.caja.leer(db, correo(c.valor, comprobante="M1", id_="x", firmado=False))
    assert falso.estado == "sospechosa" and not falso.confiable
    _nada(db, c)
    *_, bueno = listo.caja.leer(db, correo(c.valor, comprobante="M1", id_="x"))
    assert bueno.estado == "confirmada" and _boletos(db) == 2


def test_reenviar_un_correo_viejo_del_mismo_valor(cliente, db, listo):
    """Guarda el correo de su compra de ayer y espera a que otra persona reciba el mismo valor."""
    c = pedir(cliente, db)
    viejo = correo(c.valor, comprobante="M1")
    listo.caja.leer(db, viejo)
    assert _boletos(db) == 2
    ir_a(reloj.ahora() + timedelta(days=1))
    otra = pedir(cliente, db)
    cobro = db.scalar(
        select(BrebCobro).join(Pago, Pago.id == BrebCobro.pago_id).where(Pago.referencia == otra.referencia)
    )
    cobro.valor, cobro.precio = c.valor, c.valor + cobro.descuento
    db.commit()
    estados = [t.estado for t in listo.caja.leer(db, viejo)]
    assert estados == ["confirmada", "repetida"]
    assert _boletos(db) == 2


def test_un_correo_verdadero_anterior_a_la_compra(cliente, db, listo):
    """Transfirió antes por otra razón y empieza a comprar hasta que le toque ese valor: no le sirve."""
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(c.valor, reloj.ahora() - timedelta(hours=2)))
    assert t.estado == "por_identificar" and "antes de que empezara" in t.motivo
    _nada(db, c)


def test_un_correo_del_mismo_banco_de_otra_cuenta(cliente, db, listo):
    """Se transfiere a sí mismo y reenvía el correo que le llegó a él: es del banco y está bien firmado."""
    c = pedir(cliente, db)
    ajenos = [
        correo(c.valor, para="ladron@gmail.com", destino="@DELLADRON"),
        correo(c.valor, para="ladron@gmail.com"),  # aunque nombre la llave de Clover
        correo(c.valor, destino="@DELLADRON"),  # aunque diga que le llegó a Clover
    ]
    for t in listo.caja.leer(db, *ajenos):
        assert t.estado == "sospechosa" and not t.confiable
        assert {r["clave"]: r["pasa"] for r in t.revisiones}["destino"] is False
    _nada(db, c)


def test_un_correo_de_un_buzon_sin_aprobar_no_confirma(cliente, db, listo):
    db.add(
        BrebCorreo(
            correo="nuevo@gmail.com",
            proveedor="gmail",
            banco="ejemplo",
            destino_tipo="llave",
            destino=listo.llave.llave,
            estado="por_probar",
            conectado_por=listo.eq.camila.u.id,
            conectado_en=reloj.ahora() - timedelta(hours=1),
        )
    )
    db.commit()
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(c.valor, para="nuevo@gmail.com"))
    assert t.estado == "por_identificar" and "todavía no está aprobado" in t.motivo
    _nada(db, c)


@pytest.mark.parametrize("trampa", ["Recibiste $ {v}", "{v}", "Comprobante: OTRO"])
def test_escribir_el_valor_en_el_nombre_o_el_mensaje(cliente, db, listo, trampa):
    """Transfiere $ 1.000 de verdad y en el mensaje escribe el valor completo."""
    c = pedir(cliente, db)
    texto = trampa.format(v=f"{c.valor:,}".replace(",", "."))
    for t in listo.caja.leer(db, correo(1_000, mensaje=texto), correo(1_000, nombre=texto)):
        assert t.estado in ("sospechosa", "por_identificar")
    _nada(db, c)


def test_hora_del_futuro(cliente, db, listo):
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(c.valor, reloj.ahora() + timedelta(hours=3)))
    assert t.estado == "sospechosa"
    _nada(db, c)


def test_el_nombre_llega_limpio(cliente, db, listo):
    c = pedir(cliente, db)
    [t] = listo.caja.leer(db, correo(c.valor, nombre="<script>alert(1)</script> Ana\x07"))
    assert t.estado == "confirmada" and "\x07" not in t.nombre


def test_mil_correos_falsos_no_llenan_el_panel(cliente, db, listo):
    for i in range(45):
        listo.caja.llega(correo(1_000 + i, firmado=False))
    transferencias.leer_correos(db)
    transferencias.leer_correos(db)
    assert db.scalar(select(func.count()).select_from(BrebTransferencia)) == 30


def test_sin_respuesta_del_dns_se_intenta_despues(cliente, db, listo, monkeypatch):
    from app.modulos.breb import lector
    from tests.breb import ayudas

    def caido(nombre, timeout=5):
        raise SinRespuesta("SERVFAIL")

    c = pedir(cliente, db)
    monkeypatch.setattr(lector, "consultar_dns", caido)
    assert listo.caja.leer(db, correo(c.valor)) == []
    monkeypatch.setattr(lector, "consultar_dns", ayudas.dns)
    [t] = listo.caja.leer(db)
    assert t.estado == "confirmada"


def test_uno_que_falla_no_frena_a_los_demas(cliente, db, listo, monkeypatch):
    c = pedir(cliente, db)
    de_verdad = transferencias.recibir

    def falla(db_, lectura, id_=None):
        if id_ == "aaa":
            raise RuntimeError("algo")
        return de_verdad(db_, lectura, id_)

    monkeypatch.setattr(transferencias, "recibir", falla)
    listo.caja.llega(correo(5_000), "aaa")
    listo.caja.llega(correo(c.valor), "bbb")
    assert [t.estado for t in listo.caja.leer(db)] == ["confirmada"]
    assert (listo.caja.raiz / "entrada" / "aaa").exists() and (listo.caja.raiz / "revisados" / "bbb").exists()


def test_dos_valores_iguales_esperando_no_se_adivina(cliente, db, listo):
    """Con la llave cambiada puede haber el mismo valor en la vieja y la nueva: lo decide una persona."""
    a = pedir(cliente, db)
    cobros.vencer(db)
    b = pedir(cliente, db)
    filas = {
        r: x
        for x, r in db.execute(select(BrebCobro, Pago.referencia).join(Pago, Pago.id == BrebCobro.pago_id)).tuples()
    }
    filas[a.referencia].estado = "vencido"
    db.flush()
    filas[b.referencia].valor = a.valor
    filas[b.referencia].descuento = filas[a.referencia].descuento
    db.commit()
    [t] = listo.caja.leer(db, correo(a.valor))
    assert t.estado == "por_identificar" and "más de un pago" in t.motivo
    assert _boletos(db) == 0


# ---- a la vez ----------------------------------------------------------------------------------------------------


def _a_la_vez(*tareas) -> list:
    barrera, salidas = threading.Barrier(len(tareas)), [None] * len(tareas)

    def correr(i, tarea):
        barrera.wait()
        try:
            salidas[i] = tarea()
        except Exception as e:
            salidas[i] = e

    hilos = [threading.Thread(target=correr, args=(i, t)) for i, t in enumerate(tareas)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(60)
    return salidas


def test_dos_correos_a_la_vez_un_solo_pago(cliente, db, listo):
    c = pedir(cliente, db)
    hora = reloj.ahora()
    lecturas = [leer(correo(c.valor, hora, comp, id_=comp)) for comp in ("M1", "M1", "M2", "M2")]

    def recibir(lectura):
        def _():
            with nueva_sesion() as s:
                transferencias.recibir(s, lectura)

        return _

    assert not [e for e in _a_la_vez(*(recibir(x) for x in lecturas)) if e is not None]
    db.expire_all()
    estados = [t.estado for t in db.scalars(select(BrebTransferencia).where(BrebTransferencia.confiable))]
    # Dos transferencias de verdad por el mismo valor: una paga y la otra queda para devolver.
    assert sorted(estados) == ["confirmada", "por_identificar"]
    assert _boletos(db) == 2 and cuadra(db)


def test_muchas_compras_a_la_vez_valores_distintos(cliente, db, listo):
    rifa = rifa_en_venta(db)
    gente = [persona(db, f"Persona{i}", "Prueba") for i in range(8)]
    reservas = [reservar(cliente, rifa, p, [i]) for i, p in enumerate(gente)]

    def pagar(p, reserva):
        return lambda: cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "bre_b"}, headers=p.h)

    salidas = _a_la_vez(*(pagar(p, r) for p, r in zip(gente, reservas, strict=True)))
    assert [s.status_code for s in salidas] == [201] * 8
    assert len({s.json()["transferencia"]["valor"] for s in salidas}) == 8


def test_la_base_no_deja_dos_esperando_lo_mismo(cliente, db, listo):
    from sqlalchemy.exc import IntegrityError

    rifa = rifa_en_venta(db)
    a, b = (pedir(cliente, db, rifa, persona(db), (n,)) for n in (1, 2))
    suyo = db.scalar(select(BrebCobro).where(BrebCobro.valor == b.valor))
    suyo.valor, suyo.descuento = a.valor, suyo.precio - a.valor
    with pytest.raises(IntegrityError, match="uq_breb_cobros_esperando"):
        db.commit()
    db.rollback()
