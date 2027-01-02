"""Sellado por lotes: envío, estados, fallas, reintentos con espera creciente, aviso de demora y lista de vendidos."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import adaptadores, sellado
from app.modulos.transparencia.modelos import Ancla, Huella, IntentoLote, ListaVendidos, Lote
from tests.fabricas import cabeceras, crear_fiscalizador, ir_a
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
    db.get(Parametro, "correo_autoridad").valor = "avisos@autoridad.test"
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
    assert "avisos@autoridad.test" in destinos and e.rifador.correo in destinos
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
    # «N de N válidos» sale de comprobarlos en ese momento, no de una frase fija.
    assert (d["comprobacion"]["boletos"], d["comprobacion"]["validos"]) == (4, 4)
    assert d["comprobacion"]["comprobado_en"] and "boletos_validos" not in d
    # El rifador ve el resumen de su rifa (TR3).
    t = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/sellos", headers=e.h("rifador")).json()
    assert t["sellando"] == 4 and t["demorado"] == 0


def test_un_boleto_cambiado_deja_de_contar_como_valido(db: Session) -> None:
    ayudas.escena(db, tipo="loteria", cerrar=False)
    ayudas.sellar_todo(db)
    lote = db.scalars(select(Lote)).one()
    huellas = list(db.scalars(select(Huella).where(Huella.lote_id == lote.id)))
    boletos = [h for h in huellas if h.tipo == "boleto"]
    assert len(boletos) >= 2
    with db.no_autoflush:
        assert sellado.comprobar_lote(lote, huellas)["validos"] == len(boletos)
        boletos[0].huella = "0" * 64
        boletos[1].prueba = None
        assert sellado.comprobar_lote(lote, huellas)["validos"] == len(boletos) - 2
    db.rollback()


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


def test_el_trabajo_no_deja_tomada_la_rifa_ni_la_bitacora(db: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    """Cerrar ventas tardó 76 s: el trabajo hacía todo en una transacción y retenía la rifa mientras armaba los PDF."""
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    db.execute(delete(Huella))
    db.commit()
    libres: list[str] = []

    def nadie_espera(en: str) -> None:
        with Session(db.get_bind()) as otra:
            otra.execute(select(Rifa.id).where(Rifa.id == e.rifa.id).with_for_update(nowait=True))
            assert otra.scalar(select(func.pg_try_advisory_xact_lock(auditoria._CANDADO_BITACORA))) is True, en
        libres.append(en)

    pdf_real, sellador = sellado.emitir_pdf, adaptadores.sellador()
    envio_real = sellador.enviar
    monkeypatch.setattr(sellado, "emitir_pdf", lambda *a: (nadie_espera("pdf"), pdf_real(*a))[1])
    monkeypatch.setattr(sellador, "enviar", lambda *a: (nadie_espera("envio"), envio_real(*a))[1])
    ir_a(reloj.ahora() + timedelta(hours=1))
    sellado.trabajo_sellos(db)  # guarda las huellas y los PDF
    sellado.trabajo_sellos(db)
    ir_a(reloj.ahora() + timedelta(hours=1))
    sellado.trabajo_sellos(db)  # arma el lote y lo envía
    assert libres.count("pdf") == len(e.boletos) and "envio" in libres


def test_la_lista_de_la_autoridad_dice_el_mismo_estado_que_cada_boleto(db: Session, cliente: TestClient) -> None:
    from app.core.paginacion import Paginacion

    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    _f, token = crear_fiscalizador(db)
    h = cabeceras(token)
    url = "/admin/transparencia/autoridad/boletos"

    def comparar(esperado: str) -> None:
        db.expire_all()
        lista = sellado.listar_boletos(db, Paginacion(1, 100))
        reales = {x.huella: sellado.estado_sello(db, x) for x in db.scalars(select(Huella)) if x.tipo == "boleto"}
        assert lista["total"] == len(reales) == 4
        por_api = cliente.get(url, params={"estado": esperado}, headers=h).json()
        assert por_api["total"] == 4
        for fila in por_api["boletos"]:
            assert fila["estado"] == reales[fila["huella"]]["estado"] == esperado

    comparar("pendiente")
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    comparar("sellando")
    ir_a(reloj.ahora() + timedelta(minutes=3))
    sellado.completar_sellos(db)
    db.commit()
    comparar("sellado")
    p = cliente.get(url, params={"por_pagina": 3, "pagina": 2}, headers=h).json()
    assert (p["total"], len(p["boletos"])) == (4, 1)
    b = e.boletos[0]
    p = cliente.get(url, params={"q": b.codigo_verificacion}, headers=h).json()
    assert p["total"] == 1
    assert cliente.get(url, params={"q": "NO-EXISTE"}, headers=h).json()["total"] == 0


def test_comprobar_un_boleto_vuelve_a_calcular_su_huella(db: Session, cliente: TestClient) -> None:
    """La lista muestra el sello guardado; la comprobación no se fía de él."""
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    ayudas.sellar_todo(db)
    _f, token = crear_fiscalizador(db)
    b = e.boletos[0]
    url = f"/admin/transparencia/autoridad/boletos/{b.codigo_verificacion}"
    bien = cliente.get(url, headers=cabeceras(token)).json()
    db.execute(text("SET LOCAL session_replication_role = replica"))
    db.execute(update(Boleto).where(Boleto.id == b.id).values(precio_pagado=Boleto.precio_pagado + 1))
    db.commit()
    mal = cliente.get(url, headers=cabeceras(token)).json()
    assert bien != mal and _coincide(bien) is True and _coincide(mal) is False


def _coincide(r: dict) -> bool:
    return r["huella_coincide"]
