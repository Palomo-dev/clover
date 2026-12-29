"""Recorrido completo: ganador → verificación → coordinación → acta → cierre (A8) → liquidación → desembolso con
doble aprobación → banco → rifa liquidada. El libro cuadra en cada paso y el aviso del banco repetido no
duplica dinero."""

from sqlalchemy import func, select

from app.modulos.dinero_entrega.modelos import AsientoIdempotente
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.rifas.modelos import Rifa
from tests.dinero_entrega import ayudas as a


def test_recorrido_completo_ganador_a_desembolso(cliente, db):
    esc = a.escenario(cliente, db)
    rifa = esc.rifa
    confirmado = a.sortear(cliente, db, esc)
    assert "0427" in confirmado["mensaje"]
    a.libro_cuadra(db)

    # C12 · El premio aparece con sus tres pasos por hacer y el plazo.
    premios = cliente.get("/premios", headers=esc.laura.h).json()
    assert len(premios) == 1
    p = premios[0]
    assert p["numero"] == "0427" and p["variante"] == "inicial"
    assert p["pasos"] == {"identidad": "pendiente", "entrega": "pendiente", "declaracion": "pendiente"}
    assert p["titular"]["documento_ultimos4"] == "4821"
    assert p["dias_restantes"] in (365, 366) and "no tiene costo" in p["aviso"]  # un año, bisiesto o no
    boleto = p["boleto_id"]

    # R16 · El rifador no puede coordinar antes de la verificación.
    r = a.proponer(cliente, esc)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "COORDINACION_NO_DISPONIBLE"
    assert "verifique a quien ganó" in r.json()["error"]["mensaje"]
    vista = cliente.get(f"/rifador/rifas/{rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert vista["ganador"]["nombre_completo"] is None and vista["puede_proponer"] is False

    # C13 · Verificación aprobada por el proveedor simulado.
    r = a.verificar(cliente, esc, boleto)
    assert r.status_code == 200, r.text
    assert r.json()["pasos"]["identidad"] == "hecho" and r.json()["variante"] == "coordinar"

    # R16 → C14 · propuesta, contrapropuesta y aceptación.
    r = a.proponer(cliente, esc)
    assert r.status_code == 200, r.text
    assert r.json()["subestado"] == "propuesta_enviada"
    assert r.json()["ganador"]["nombre_completo"] == "Laura Restrepo"
    from datetime import timedelta

    from app.core import reloj

    fecha = (reloj.hoy_bogota() + timedelta(days=3)).isoformat()
    r = cliente.post(
        f"/premios/{boleto}/entrega/contrapropuesta",
        headers=esc.laura.h,
        json={"fecha": fecha, "franja": "12:00-15:00", "comentario": "Mejor en la tarde"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["entrega"]["propuesta_por"] == "ganador"
    assert r.json()["mensaje"] == "Enviamos tu propuesta. Te avisamos cuando Motos del Valle S.A.S. responda."
    r = cliente.post(f"/rifador/rifas/{rifa.codigo}/entrega/aceptacion", headers=esc.rifador.h)
    assert r.status_code == 200, r.text
    assert r.json()["subestado"] == "confirmada"
    assert r.json()["puede_registrar_acta"] is False  # el acta se llena el día de la entrega

    # C14 · La ganadora sube su declaración; el día de la entrega el rifador registra el acta.
    r = cliente.put(f"/premios/{boleto}/declaracion", headers=esc.laura.h, json={"archivo_ref": "declaracion.pdf"})
    assert r.status_code == 200 and r.json()["pasos"]["declaracion"] == "en_revision"
    a.ir_a(reloj.ahora() + timedelta(days=3))
    r = cliente.post(
        f"/rifador/rifas/{rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.con_codigo(cliente, esc)
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "Pendiente de validación" and r.json()["acta"]["numero"].startswith("AE-")
    r = cliente.post(f"/premios/{boleto}/recibido", headers=esc.laura.h, json={"confirmo": True})
    assert r.status_code == 200 and r.json()["variante"] == "completo"

    # A8 · Cola y detalle; el fiscalizador ve pero no cierra.
    cola = cliente.get("/admin/entregas", headers=esc.eq.andrea.h).json()
    assert cola["items"][0]["estado"] == "acta_por_revisar"
    r = cliente.post(f"/admin/entregas/{rifa.codigo}/cierre", headers=esc.eq.fiscal.h, json={"revisado": True})
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    r = cliente.post(
        f"/admin/entregas/{rifa.codigo}/cierre",
        headers=esc.eq.andrea.h,
        json={"revisado": True, "revision": {"acta_nombre_boleto": True, "acta_firmas": True}},
    )
    assert r.status_code == 200, r.text
    cierre = r.json()
    assert cierre["estado"] == "cerrada" and len(cierre["sin_marcar"]) == 3
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "premio_entregado"

    # A7 · Liquidación (sorteos) y desembolso: 71.672.000 > umbral → dos aprobaciones.
    liq = a.liquidar(cliente, esc)
    assert liq["desembolso"] == 71_672_000
    a.libro_cuadra(db)
    det = cliente.get(f"/admin/finanzas/desembolsos/{rifa.codigo}", headers=esc.eq.camila.h).json()
    assert det["estado"] == "por_pedir" and det["valor"] == 71_672_000 and det["aprobaciones_requeridas"] == 2
    assert det["acciones"]["aprobar"]["razon"] == "estado"

    r = cliente.post(f"/admin/finanzas/desembolsos/{rifa.codigo}/solicitud", headers=esc.eq.daniel.h)
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "por_aprobar" and r.json()["vence"]

    # Quien pide no aprueba.
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{rifa.codigo}/aprobacion",
        headers=esc.eq.daniel.h,
        json={
            "revisado": True,
            "motivo_codigo": "entrega_cerrada_conciliado",
            "motivo_detalle": "Acta revisada y cuenta verificada",
        },
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"

    r = cliente.post(
        f"/admin/finanzas/desembolsos/{rifa.codigo}/aprobacion",
        headers=esc.eq.camila.h,
        json={
            "revisado": True,
            "motivo_codigo": "entrega_cerrada_conciliado",
            "motivo_detalle": "Acta revisada y cuenta verificada",
        },
    )
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["estado"] == "aprobacion_1" and d["doble"]["aprobacion"].startswith("DA-")
    assert "Ni Daniel Cárdenas ni Camila Ríos" in d["doble"]["pie"]

    # Sin la segunda aprobación no sale dinero.
    assert a.saldo(db, "banco_clover", rifa.id) == 0
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{rifa.codigo}/aprobacion", headers=esc.eq.camila.h, json={"revisado": True}
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(
        f"/admin/finanzas/desembolsos/{rifa.codigo}/aprobacion", headers=esc.eq.daniel.h, json={"revisado": True}
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"

    r = cliente.post(
        f"/admin/finanzas/desembolsos/{rifa.codigo}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True}
    )
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["estado"] == "en_transferencia" and d["referencia_banco"].startswith("TR-")

    # El banco avisa dos veces: un solo asiento.
    r1 = a.aviso_banco(cliente, d["movimiento"], esc.eq.camila, evento_id="EV-BANCO-1")
    r2 = a.aviso_banco(cliente, d["movimiento"], esc.eq.camila, evento_id="EV-BANCO-1")
    r3 = a.aviso_banco(cliente, d["movimiento"], esc.eq.camila, evento_id="EV-BANCO-2")
    assert r1.json() == {"evento_id": "EV-BANCO-1", "duplicado": False, "efecto": "desembolso_transferido"}
    assert r2.json()["duplicado"] is True
    assert r3.json()["efecto"] == "sin_cambios"
    db.expire_all()
    asientos = db.scalar(
        select(func.count()).select_from(AsientoIdempotente).where(AsientoIdempotente.clave.like("desembolso:%"))
    )
    assert asientos == 1
    assert a.saldo(db, "rifador_por_pagar", rifa.id) == 0
    assert a.saldo(db, "banco_clover", rifa.id) == -71_672_000
    assert db.get(Rifa, rifa.id).estado == "liquidada"
    a.libro_cuadra(db)

    # R17 · Línea del desembolso y comprobante.
    r17 = cliente.get(f"/rifador/rifas/{rifa.codigo}/desembolso", headers=esc.rifador.h).json()
    assert r17["estado"] == "Transferido"
    assert [x["estado"] for x in r17["linea"]] == ["hecho", "hecho", "hecho", "hecho"]
    assert "doble aprobación" in r17["linea"][2]["nota"]
    assert r17["comprobante"]["referencia"].startswith("LQ-") and r17["comprobante"]["terminacion"] == "4321"

    # Bitácora íntegra.
    assert cliente.get("/admin/bitacora/integridad", headers=esc.eq.daniel.h).json()["integra"] is True
    movs = db.scalar(select(func.count()).select_from(MovimientoContable).where(MovimientoContable.rifa_id == rifa.id))
    assert movs > 0
