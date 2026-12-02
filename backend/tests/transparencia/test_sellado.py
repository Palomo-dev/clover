"""Sellado por lotes: envío, estados, fallas, reintentos con espera creciente, aviso de demora y lista de vendidos."""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.transparencia import adaptadores, sellado
from app.modulos.transparencia.modelos import Ancla, Huella, IntentoLote, ListaVendidos, Lote
from tests.fabricas import ir_a
from tests.transparencia import ayudas


def test_lote_se_arma_al_cerrar_la_ventana_y_solo_sale_la_raiz(db: Session) -> None:
    ayudas.escena(db, tipo="loteria", cerrar=False)
    # Dentro de la ventana todavía no se arma.
    assert sellado.armar_lotes(db) == 0
    ir_a(reloj.ahora() + timedelta(minutes=6))
    assert sellado.armar_lotes(db) == 1
    assert sellado.armar_lotes(db) == 0  # no se arma dos veces
    sellado.enviar_lotes(db)
    db.commit()
    lote = db.scalars(select(Lote)).one()
    assert lote.cantidad == 4 and lote.estado == "sellando"
    simulado = adaptadores.sellador()
    assert simulado.raices_enviadas == [bytes.fromhex(lote.raiz)]  # 32 bytes, nada más
    assert all(len(r) == 32 for r in simulado.raices_enviadas)


def test_estados_pendiente_sellando_sellado(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[0]
    r = cliente.get(f"/boletos/{b.id}/sello", headers=e.h("comprador"))
    assert r.status_code == 200 and r.json()["sello"]["estado"] == "pendiente"
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    s = cliente.get(f"/boletos/{b.id}/sello", headers=e.h("comprador")).json()["sello"]
    assert s["estado"] == "sellando" and s["bloque"] is None and s["sellado_junto_con"] == 3
    ir_a(reloj.ahora() + timedelta(minutes=3))
    assert sellado.completar_sellos(db) == 1
    db.commit()
    s = cliente.get(f"/boletos/{b.id}/sello", headers=e.h("comprador")).json()["sello"]
    assert s["estado"] == "sellado" and s["bloque"] and s["confirmacion"] == "confirmado"
    assert s["ensayo"] is True
    # Otra persona no ve el sello de este boleto por esta ruta.
    otro = cliente.get(f"/boletos/{b.id}/sello", headers=e.h("rifador"))
    assert otro.status_code == 404


def test_falla_reintentos_con_espera_creciente_y_revision(db: Session) -> None:
    ayudas.escena(db, tipo="loteria", cerrar=False)
    adaptadores.sellador().fallar(10)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    lote = db.scalars(select(Lote)).one()
    assert lote.estado == "falla" and lote.intentos == 1
    esperas = []
    inicio = reloj.ahora()
    for _ in range(5):
        siguiente = lote.proximo_intento_en
        assert siguiente is not None
        esperas.append(round((siguiente - reloj.ahora()).total_seconds() / 60))
        ir_a(siguiente - timedelta(seconds=30))
        assert sellado.enviar_lotes(db) == 0  # antes de su hora no se reintenta
        ir_a(siguiente + timedelta(seconds=1))
        sellado.enviar_lotes(db)
        db.commit()
        db.refresh(lote)
    assert esperas == [10, 20, 30, 60, 60]
    assert lote.intentos == 6 and lote.estado == "revision" and lote.proximo_intento_en is None
    intentos = db.scalar(select(func.count()).select_from(IntentoLote).where(IntentoLote.lote_id == lote.id))
    assert intentos == 6
    # El boleto se ve «demorado», pero sigue válido.
    h = db.scalars(select(Huella)).first()
    assert sellado.estado_sello(db, h)["estado"] == "demorado"
    del inicio


def test_reintento_manual_y_aviso_a_las_24_horas(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    adaptadores.sellador().fallar(1)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    lote = db.scalars(select(Lote)).one()
    # Aviso de demora a las 24 h: una sola vez, a la autoridad y al rifador.
    ir_a(reloj.ahora() + timedelta(hours=25))
    adaptadores.sellador().fallar(10)
    assert sellado.avisar_demoras(db) == 1
    assert sellado.avisar_demoras(db) == 0
    db.commit()
    destinos = set(db.scalars(select(MensajeSimulado.destino).where(MensajeSimulado.asunto.like("%demorado%"))))
    assert "autoridad@ensayo.clover.co" in destinos and e.rifador.correo in destinos
    # Reintento manual desde el panel (TA3b): queda en la bitácora con quien lo hizo.
    adaptadores.sellador().fallar(0)
    r = cliente.post(f"/admin/transparencia/lotes/{lote.codigo}/reintento", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "sellando"
    assert db.scalar(
        select(func.count()).select_from(EventoAuditoria).where(EventoAuditoria.accion == "transparencia.lote_enviado")
    )
    # El detalle del lote muestra sus intentos.
    d = cliente.get(f"/admin/transparencia/lotes/{lote.codigo}", headers=e.h("andrea")).json()
    assert [i["resultado"] for i in d["intentos_detalle"]] == ["falla", "ok"]
    # El rifador ve el resumen de su rifa (TR3).
    t = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/sellos", headers=e.h("rifador")).json()
    assert t["sellando"] == 4 and t["demorado"] == 0


def test_lista_de_vendidos_sellada_al_cierre_tambien_con_loteria(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", vendidos=[3, 9, 427])
    lista = db.scalars(select(ListaVendidos).where(ListaVendidos.rifa_id == e.rifa.id)).one()
    assert lista.vendidos == 3 and lista.emitidos == 1000
    r = cliente.get(f"/rifas/{e.rifa.codigo}/lista-vendidos").json()
    assert r["numeros"] == ["003", "009", "427"]
    assert "Laura" not in str(r)
    crudo = cliente.get(f"/rifas/{e.rifa.codigo}/lista-vendidos.json")
    from app.modulos.transparencia import comun

    assert comun.sha256_hex(crudo.content) == r["huella"]
    # Se sella una sola vez, aunque el barrido pase de nuevo.
    assert sellado.sellar_listas_pendientes(db) == 0


def test_la_huella_del_boleto_se_guarda_al_aprobarse_el_pago(db: Session) -> None:
    """Suscriptor de `pago.estado_cambiado` (enganche con la emisión mientras el núcleo no publique boleto.emitido)."""
    from app.modulos.boletos.modelos import Boleto
    from app.modulos.pagos.modelos import Pago

    e = ayudas.escena(db, tipo="loteria", cerrar=False, vendidos=[])
    pago = Pago(
        referencia="PG-TRN0000001",
        tipo="compra_boletos",
        estado="aprobado",
        monto=80_000,
        medio="pse",
        pagador_id=e.comprador.id,
        rifa_id=e.rifa.id,
        pasarela="simulada",
    )
    db.add(pago)
    db.flush()
    b = Boleto(
        rifa_id=e.rifa.id,
        numero=88,
        titular_id=e.comprador.id,
        titular_nombre="Laura Restrepo",
        titular_nombre_publico="Laura R.",
        pago_id=pago.id,
        precio_pagado=80_000,
        codigo_verificacion="ENSAYO-CLV-0088-ABCD",
        estado="vigente",
        emitido_en=reloj.ahora(),
    )
    db.add(b)
    db.flush()
    sellado.al_cambiar_pago(db, {"referencia": "PG-TRN0000001", "hacia": "aprobado"})
    db.commit()
    h = db.scalars(select(Huella).where(Huella.boleto_id == b.id)).one()
    assert h.contenido["pago"] == "PG-TRN0000001"


def test_ancla_guarda_lo_de_la_tabla_15_2_11(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    ayudas.sellar_todo(db)
    r = cliente.get(f"/admin/transparencia/autoridad/boletos/{e.boletos[0].codigo_verificacion}", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    fila = r.json()["registro"]
    for campo in (
        "id",
        "id_blockchain",
        "fecha_firma_blockchain",
        "registro_anchor",
        "id_anchor",
        "estado_anchor",
        "ruta_pdf",
        "hash_pdf",
        "altura_block",
        "hash_ots",
        "firma",
        "created_at",
        "updated_at",
    ):
        assert campo in fila
    assert fila["estado_anchor"] == "confirmado" and fila["altura_block"]
    assert r.json()["huella_coincide"] is True and r.json()["prueba_merkle_valida"] is True
    assert db.scalar(select(func.count()).select_from(Ancla)) == 1
