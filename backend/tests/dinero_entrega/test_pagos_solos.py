"""Pagos que salen solos: hasta el tope y con todo en verde; en caso de duda, a una persona. Cada orden sale una vez."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.db import nueva_sesion
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Parametro
from app.modulos.dinero_entrega import conciliacion
from app.modulos.dinero_entrega import desembolsos_automaticos as solos
from app.modulos.dinero_entrega.modelos import AsientoIdempotente, Desembolso
from app.modulos.rifadores.modelos import CuentaBancaria
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control.modelos import SopAlerta
from app.modulos.sorteos.modelos import EstadoDesembolso as EstadoLiquidado
from app.modulos.sorteos.modelos import Liquidacion
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a

MOTIVO = {"motivo": "El rifador llamó a cambiar la cuenta."}


def _pagado_antes(db, rifador) -> None:  # type: ignore[no-untyped-def]
    """Una rifa anterior del mismo rifador, ya pagada: sin esto sería su primer pago."""
    rifa = f.crear_rifa(db, rifador, estado="liquidada", con_numeros=False)
    columnas = [
        *("boletos_vendidos", "ventas", "costo_pasarela", "derechos_pagados", "derechos_causados"),
        *("devolucion_derechos", "comision_pagada", "comision_causada", "devolucion_comision", "poliza_pagada"),
        *("desembolso", "pagado_por_adelantado", "neto_despues_de_costos"),
    ]
    liq = Liquidacion(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        parametros={},
        estado_desembolso=EstadoLiquidado.TRANSFERIDO,
        calculada_en=reloj.ahora(),
        **dict.fromkeys(columnas, 1_000),
    )
    db.add(liq)
    db.flush()
    db.add(
        Desembolso(
            id=uuid.uuid4(),
            rifa_id=rifa.id,
            liquidacion_id=liq.id,
            estado="transferido",
            valor_liquidado=1_000,
            valor=1_000,
            ajustes=[],
            transferido_en=reloj.ahora(),
        )
    )
    db.commit()


def _listo(cliente, db, vendidos_extra: int = 0, antes: bool = True, **k):  # type: ignore[no-untyped-def]
    """Rifa entregada, conciliada y liquidada: solo falta pagarle al rifador."""
    esc = a.escenario(cliente, db, vendidos_extra=vendidos_extra, **k)
    if antes:
        _pagado_antes(db, esc.rifador.u)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    conciliacion.leer_corte(db, None, None)
    db.commit()
    r = cliente.post(f"/admin/finanzas/conciliacion/{esc.rifa.codigo}/cierre", headers=esc.eq.camila.h)
    assert r.status_code == 200, r.text
    _ver(cliente, esc)  # abre el desembolso
    return esc


def _d(db, esc) -> Desembolso:  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.scalar(select(Desembolso).where(Desembolso.rifa_id == esc.rifa.id))


def _ver(cliente, esc):  # type: ignore[no-untyped-def]
    return cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()


def _faltan(db, esc) -> list[str]:  # type: ignore[no-untyped-def]
    d = _d(db, esc)
    return solos.evaluar(db, db.get(Rifa, d.rifa_id), d).faltan


def _habil(db, hora: str) -> None:  # type: ignore[no-untyped-def]
    """Lleva el reloj a la próxima vez que sea esa hora en un día hábil."""
    from app.modulos.catalogo import servicio as catalogo

    dia = reloj.hoy_bogota()
    while not catalogo.es_habil(db, dia) or f.en_bogota(dia, hora) <= reloj.ahora():
        dia += timedelta(days=1)
    f.ir_a(f.en_bogota(dia, hora))


def test_con_todo_en_verde_sale_a_las_seis_y_queda_escrito(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    assert _faltan(db, esc) == []
    assert solos.programar_pendientes(db) == 1
    assert solos.programar_pendientes(db) == 0  # ya tiene fecha
    d = _d(db, esc)
    assert reloj.en_zona(d.programado_para) == f.en_bogota(reloj.hoy_bogota(), "18:00")
    v = _ver(cliente, esc)
    assert v["solo"]["texto"] == "Aprobado por el sistema · Sale hoy 18:00"
    assert v["solo"]["se_frena_hasta"].endswith("17:30:00-05:00") and v["acciones"]["frenar"] is True
    lista = cliente.get("/admin/finanzas/desembolsos?segmento=solos", headers=esc.eq.camila.h).json()
    assert [x["movimiento"] for x in lista["items"]] == [d.codigo] and lista["segmentos"]["por_aprobar"] == 0
    r17 = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["sale_solo"] is True and "$ 20.000.000 sale solo" in r17["pagos_solos_texto"]

    assert solos.sacar(db) == 0  # antes de la hora no sale nada
    _habil(db, "18:00")
    assert solos.sacar(db) == 1 and solos.sacar(db) == 0
    d = _d(db, esc)
    assert d.estado == "en_transferencia" and d.aprobado_por_sistema and d.aprobado_por is None
    assert d.intentos_transferencia == 1
    en_banco = a.saldo(db, "banco_clover", esc.rifa.id)
    assert a.aviso_banco(cliente, d.codigo, esc.eq.sofia).json()["efecto"] == "desembolso_transferido"
    assert a.saldo(db, "rifador_por_pagar", esc.rifa.id) == 0
    assert a.saldo(db, "banco_clover", esc.rifa.id) == en_banco - d.valor
    asientos = select(func.count()).where(AsientoIdempotente.clave == f"desembolso:{d.codigo}:transferido")
    assert db.scalar(asientos) == 1
    v = _ver(cliente, esc)
    assert v["solo"]["estado"] == "pagado" and all(c["cumplido"] for c in v["por_que_salio_solo"]["chequeos"])
    huellas = set(db.scalars(select(EventoAuditoria.accion).where(EventoAuditoria.entidad_id == d.codigo)))
    assert {"desembolso.programado", "desembolso.aprobado_por_el_sistema"} <= huellas
    a.libro_cuadra(db)


def test_dos_procesos_a_la_vez_mandan_una_sola_orden(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    _habil(db, "18:01")

    def correr(_: int) -> int:
        with nueva_sesion() as otra:
            return solos.sacar(otra)

    with ThreadPoolExecutor(4) as hilos:
        assert sum(hilos.map(correr, range(4))) == 1
    d = _d(db, esc)
    assert d.estado == "en_transferencia" and d.intentos_transferencia == 1


def test_por_encima_del_tope_lo_aprueban_dos_personas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    d = _d(db, esc)
    db.get(Parametro, "pago_solo_tope").valor = d.valor  # justo en el tope: sale
    db.commit()
    assert _faltan(db, esc) == []
    db.get(Parametro, "pago_solo_tope").valor = d.valor - 1  # un peso por encima: no
    db.commit()
    assert _faltan(db, esc) == ["valor"]
    assert solos.programar_pendientes(db) == 0
    # El tope nunca pasa del umbral que exige dos personas.
    db.get(Parametro, "pago_solo_tope").valor = 999_000_000
    db.commit()
    assert solos.tope(db) == 20_000_000


def test_lo_que_no_esta_en_verde_lo_ve_una_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db, antes=False)
    assert _faltan(db, esc) == ["no_es_el_primero"]
    assert solos.programar_pendientes(db) == 0 and _d(db, esc).estado == "por_pedir"
    assert _ver(cliente, esc)["por_que_salio_solo"]["texto"] == "Lo aprueba una persona"
    _pagado_antes(db, esc.rifador.u)
    assert _faltan(db, esc) == []

    cuenta = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id))
    cuando, titular = cuenta.creada_en, cuenta.titular
    cuenta.creada_en = reloj.ahora() - timedelta(days=6, hours=23)
    db.commit()
    assert _faltan(db, esc) == ["cuenta_estable"]
    cuenta.creada_en, cuenta.titular = cuando, "Otra Persona"
    db.commit()
    assert _faltan(db, esc) == ["cuenta_del_rifador"]
    cuenta.titular = titular.upper()  # mayúsculas y tildes no son otra persona
    db.commit()
    assert _faltan(db, esc) == []

    ahora = reloj.ahora()
    alerta = SopAlerta(
        clase="fraude",
        regla="pagos_rechazados",
        origen="regla",
        nivel="medio",
        confianza=70,
        titulo="Muchos pagos rechazados",
        explicacion="Señal sobre el rifador, no sobre esta rifa.",
        usuarios=[str(esc.rifador.u.id)],
        huella="prueba",
        estado="abierta",
        recibida_en=ahora,
        vence_en=ahora + timedelta(days=1),
        actualizado_en=ahora,
    )
    db.add(alerta)
    db.commit()
    assert _faltan(db, esc) == ["sin_alertas"]
    db.delete(alerta)
    db.commit()
    assert _faltan(db, esc) == []

    reclamo = {
        "tipo": "entrega",
        "rifa_codigo": esc.rifa.codigo,
        "asunto": "El premio llegó sin papeles",
        "descripcion": "La moto llegó sin la tarjeta de propiedad.",
    }
    r = cliente.post("/cuenta/reclamos", headers=esc.laura.h, json=reclamo)
    assert r.status_code == 201, r.text
    assert _faltan(db, esc) == ["sin_reclamos"]


def test_si_algo_cambia_antes_de_salir_pasa_a_una_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    d = _d(db, esc)
    d.valor -= 1  # ya no coincide con el libro
    db.commit()
    _habil(db, "18:00")
    assert solos.sacar(db) == 0
    d = _d(db, esc)
    assert d.estado == "por_aprobar" and d.programado_para is None and d.referencia_banco is None
    assert [c["codigo"] for c in d.evaluacion["chequeos"] if not c["cumplido"]] == ["libro"]


def test_si_el_banco_falla_lo_ve_una_persona(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    _habil(db, "18:00")

    class BancoCaido:
        def transferir(self, orden):  # type: ignore[no-untyped-def]
            raise TimeoutError("sin respuesta")

    monkeypatch.setattr("app.modulos.dinero_entrega.desembolsos.banco", lambda: BancoCaido())
    assert solos.sacar(db) == 0
    d = _d(db, esc)
    assert d.estado == "por_aprobar" and d.programado_para is None and d.aprobado_por_sistema is False


def test_frenar_un_pago_y_aprobarlo_a_mano(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    url = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    assert cliente.post(f"{url}/freno", headers=esc.eq.fiscal.h, json=MOTIVO).status_code == 403
    r = cliente.post(f"{url}/freno", headers=esc.eq.camila.h, json={"motivo": "no"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = cliente.post(f"{url}/freno", headers=esc.eq.camila.h, json=MOTIVO)
    assert r.status_code == 200 and r.json()["por_que_salio_solo"]["estado"] == "frenado", r.text
    r = cliente.post(f"{url}/freno", headers=esc.eq.camila.h, json=MOTIVO)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_NO_PROGRAMADO"
    assert solos.programar_pendientes(db) == 0  # el sistema no lo vuelve a tomar
    _habil(db, "18:00")
    assert solos.sacar(db) == 0
    # Andrea validó el acta: no lo aprueba ella. Una persona de Finanzas, sí.
    r = cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200 and r.json()["estado"] == "en_transferencia", r.text
    assert _d(db, esc).aprobado_por_sistema is False


def test_despues_de_las_cinco_y_media_ya_no_se_frena(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    _habil(db, "17:30")
    r = cliente.post(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/freno", headers=esc.eq.camila.h, json=MOTIVO)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "FRENO_FUERA_DE_HORA"
    # Retener sigue siendo posible mientras la orden no salga.
    retener = {"motivo_codigo": "investigacion_fraude", "motivo_detalle": "Llegó una alerta de última hora."}
    url = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}/retencion"
    assert cliente.post(url, headers=esc.eq.camila.h, json=retener).status_code == 200
    _habil(db, "18:00")
    assert solos.sacar(db) == 0 and _d(db, esc).referencia_banco is None


def test_apagar_es_de_una_persona_y_encender_de_dos(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = _listo(cliente, db)
    _habil(db, "10:00")
    solos.programar_pendientes(db)
    v = cliente.get("/admin/finanzas/pagos-solos", headers=esc.eq.camila.h).json()
    assert (v["encendido"], v["salen_hoy"], v["valor_hoy"]) == (True, 1, _d(db, esc).valor)
    assert cliente.post("/admin/finanzas/pagos-solos/apagado", headers=esc.laura.h, json=MOTIVO).status_code == 403
    v = cliente.post("/admin/finanzas/pagos-solos/apagado", headers=esc.eq.camila.h, json=MOTIVO).json()
    assert (v["encendido"], v["programados"]) == (False, 0)
    assert _d(db, esc).programado_para is None and solos.programar_pendientes(db) == 0
    pedir = {
        "accion": "configuracion.cambiar_parametro",
        "objeto_id": "pago_solo_encendido",
        "motivo_codigo": "otro",
        "motivo_detalle": "Ya se revisó el problema.",
        "datos": {"valor": True},
    }
    otro = a.Persona(*f.crear_usuario(db, ("superadministrador",), "Lucía", "Pardo"))
    r = cliente.post("/admin/aprobaciones", headers=esc.eq.daniel.h, json=pedir)
    assert r.status_code == 201, r.text
    assert solos.programar_pendientes(db) == 0  # con una sola persona sigue apagado
    r = cliente.post(f"/admin/aprobaciones/{r.json()['codigo']}/aprobacion", headers=otro.h, json={})
    assert r.status_code == 200, r.text
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Aprobacion)) == 1
    assert solos.programar_pendientes(db) == 1


@pytest.mark.parametrize(
    ("ahora", "sale"),
    [
        ("2026-12-24T09:00", "2026-12-24T18:00"),  # jueves hábil
        ("2026-12-24T17:29", "2026-12-24T18:00"),
        ("2026-12-24T17:30", "2026-12-28T18:00"),  # ya no se alcanza a frenar; el 25 es festivo y luego fin de semana
        ("2026-12-26T10:00", "2026-12-28T18:00"),  # sábado
    ],
)
def test_fecha_de_salida(db, ahora: str, sale: str) -> None:  # type: ignore[no-untyped-def]
    zona = reloj.ZONA_NEGOCIO
    salida = solos.proxima_salida(db, datetime.fromisoformat(ahora).replace(tzinfo=zona))
    assert salida == datetime.fromisoformat(sale).replace(tzinfo=zona)


def test_sin_cuenta_confirmada_no_sale_ningun_pago(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Mientras una persona no confirme la cuenta, ni sale solo ni lo puede transferir el equipo."""
    esc = _listo(cliente, db)
    cuenta = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id))
    url = f"/admin/cuentas-bancarias/{cuenta.id}/decision"
    devolver = {"decision": "devolver", "motivo_codigo": "banco_no_confirma"}
    r = cliente.post(url, headers=esc.eq.camila.h, json=devolver)
    assert r.status_code == 200, r.text
    _habil(db, "10:00")
    assert "cuenta_del_rifador" in _faltan(db, esc)
    assert solos.programar_pendientes(db) == 0 and _d(db, esc).programado_para is None

    r = cliente.post(url, headers=esc.eq.camila.h, json={"decision": "confirmar"})
    assert r.status_code == 200, r.text
    assert "cuenta_del_rifador" not in _faltan(db, esc)
