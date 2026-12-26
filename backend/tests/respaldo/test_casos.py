"""El respaldo cuando el rifador no entrega: lo pide quien ganó, dos personas compran, Clover entrega y cobra."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.dinero_entrega.modelos import Desembolso, Entrega
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.respaldo import servicio
from app.modulos.respaldo.modelos import CasoRespaldo, Respaldo
from tests import fabricas
from tests.dinero_entrega import ayudas as a
from tests.respaldo import ayudas as r


def _respaldo(db, esc) -> Respaldo:  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.scalar(select(Respaldo).where(Respaldo.rifa_id == esc.rifa.id))


def test_recorrido_completo_la_compra_sale_de_lo_vendido(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    ver = f"/premios/{boleto}/respaldo"
    antes = r.bien(cliente.get(ver, headers=esc.laura.h))
    assert antes["puede_pedir"] is False and antes["por_que_no"]["codigo"] == "PLAZO_VIGENTE"
    r.error(cliente.post(ver, headers=esc.laura.h, json=r.PEDIDO), 409, "PLAZO_VIGENTE")

    r.vencer(db, esc)
    assert r.bien(cliente.get(ver, headers=esc.laura.h))["puede_pedir"] is True
    caso = r.pedir(cliente, esc, boleto)
    r.error(cliente.post(ver, headers=esc.laura.h, json=r.PEDIDO), 409, "RESPALDO_YA_PEDIDO")
    assert _respaldo(db, esc).estado == "en_uso"
    codigo = _respaldo(db, esc).codigo
    assert codigo == esc.rifa.codigo.replace("RF-", "RC-")
    assert r.bien(cliente.get(f"/respaldos/{codigo}"))["estado"] == "en_uso"

    # Mientras dure el caso, el rifador no crea rifas.
    r.error(cliente.post("/rifador/rifas", headers=esc.rifador.h, json={}), 409, "ENTREGA_SIN_CUMPLIR")

    url, h = f"/admin/respaldos/casos/{caso}", esc.eq.andrea.h
    r.error(cliente.put(f"{url}/cotizacion", headers=h, json=r.COTIZACION), 409, "CASO_EN_OTRO_PASO")
    r.error(cliente.post(f"{url}/llamadas", headers=h, json={"resultado": "va_a_entregar"}), 422, "NOTA_REQUERIDA")
    r.bien(cliente.post(f"{url}/llamadas", headers=h, json={"resultado": "no_contesto"}))
    c = r.bien(cliente.post(f"{url}/llamadas", headers=h, json={"resultado": "no_contesto"}))
    assert c["caso"]["estado"] == "por_cotizar"  # dos intentos bastan

    cara = {**r.COTIZACION, "valor": 32_000_001}
    r.error(cliente.put(f"{url}/cotizacion", headers=h, json=cara), 422, "COTIZACION_SUPERA_RESPALDO")
    c = r.bien(cliente.put(f"{url}/cotizacion", headers=h, json=r.COTIZACION))["caso"]
    assert c["estado"] == "por_aprobar" and c["compra"]["de_ventas"] == 31_500_000 and c["compra"]["de_fondo"] == 0
    liquidado = db.scalar(select(Desembolso.valor).where(Desembolso.rifa_id == esc.rifa.id))
    assert c["compra"]["queda_para_el_rifador"] == liquidado - 31_500_000

    r.error(cliente.post(f"{url}/compra", headers=h, json={**r.COMPRA, "rifador_no_entrego": False}), 422,
            "REVISION_REQUERIDA")  # fmt: skip
    c = r.bien(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA))["caso"]
    assert c["estado"] == "por_aprobar" and c["compra"]["primera"] and c["compra"]["segunda"] is None
    r.error(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA), 409, "MISMA_PERSONA")
    c = r.bien(cliente.post(f"{url}/compra", headers=esc.eq.camila.h, json=r.COMPRA))["caso"]
    assert c["estado"] == "compra_aprobada" and c["compra"]["segunda"]
    assert r.asientos(db, esc.rifa, "Compra del premio") == {
        "rifador_por_pagar": 31_500_000,
        "premios_por_comprar": -31_500_000,
    }
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == esc.rifa.id))
    assert d.valor == liquidado - 31_500_000 == -a.saldo(db, "rifador_por_pagar", esc.rifa.id)

    # Ya comprado, el rifador no puede cerrar la entrega por su lado.
    r.error(
        cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.con_codigo(
            cliente, esc)), 409, "CLOVER_YA_COMPRO")  # fmt: skip
    r.error(cliente.post(f"{url}/rifador-entrego", headers=h), 409, "CASO_EN_OTRO_PASO")

    cita = {"fecha": r.hoy_mas(2), "franja": "08:00-12:00"}
    r.bien(cliente.put(f"{url}/cita", headers=h, json=cita))
    v = r.bien(cliente.post(f"{ver}/recibido", headers=esc.laura.h))
    assert v["caso"]["cita"]["franja"] == "08:00-12:00" and v["caso"]["recibido_en"]
    c = r.bien(cliente.post(f"{url}/entrega", headers=h, json={**r.ACTA, "declaracion_ref": "declaracion.pdf"}))
    assert c["caso"]["estado"] == "entregado" and c["respaldo"]["estado"] == "entregado_por_clover"
    r.error(cliente.post(f"{url}/entrega", headers=h, json=r.ACTA), 409, "CASO_EN_OTRO_PASO")
    assert a.saldo(db, "premios_por_comprar", esc.rifa.id) == 0
    assert db.scalar(select(Entrega.estado).where(Entrega.rifa_id == esc.rifa.id)) == "cerrada"
    publico = r.bien(cliente.get(f"/respaldos/{codigo}"))
    assert publico["estado_texto"] == "Cerrado: Clover entregó el premio" and publico["cerrado_en"]
    pasos = r.bien(cliente.get(ver, headers=esc.laura.h))["caso"]["pasos"]
    assert all(p["hecho"] and p["en"] for p in pasos)
    assert servicio.freno(db, esc.rifador.u.id) is None  # todo salió de lo vendido: no debe nada
    a.libro_cuadra(db)


def test_si_lo_vendido_no_alcanza_completa_el_fondo_y_se_cobra(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db, vendidos_extra=99)  # 100 boletos de $ 80.000 = $ 8.000.000
    caso = r.por_aprobar(cliente, db, esc, boleto)
    url = f"/admin/respaldos/casos/{caso}"
    disponible = db.scalar(select(Desembolso.valor).where(Desembolso.rifa_id == esc.rifa.id))
    falta = 31_500_000 - disponible
    r.bien(cliente.post(f"{url}/compra", headers=esc.eq.andrea.h, json=r.COMPRA))
    e = r.error(cliente.post(f"{url}/compra", headers=esc.eq.camila.h, json=r.COMPRA), 409, "FONDO_INSUFICIENTE")
    aporte = 40_000  # 0,5 % de $ 8.000.000
    assert e["detalles"] == {"saldo": aporte, "necesita": falta}
    assert r.asientos(db, esc.rifa, "Aporte al fondo") == {
        "comision_cobrada_anticipada": aporte,  # en cinco garantías la comisión se pagó antes de publicar
        "fondo_respaldo": -aporte,
    }

    declara = {"url": f"/premios/{boleto}/declaracion", "headers": esc.laura.h, "json": {"archivo_ref": "d.pdf"}}
    r.error(cliente.put(**declara), 409, "DECLARACION_NO_DISPONIBLE")
    r.aportar_al_fondo(cliente, esc, 50_000_000)
    c = r.bien(cliente.post(f"{url}/compra", headers=esc.eq.camila.h, json=r.COMPRA))["caso"]
    assert (c["compra"]["de_ventas"], c["compra"]["de_fondo"]) == (disponible, falta)
    fondo = r.bien(cliente.get("/admin/respaldos/fondo", headers=esc.eq.camila.h))
    assert fondo["saldo"] == 50_000_000 + aporte - falta and fondo["por_cobrar_a_rifadores"] == falta
    assert fondo["bajo_el_minimo"] is True
    r.error(cliente.post(f"{url}/entrega", headers=esc.eq.andrea.h, json=r.ACTA), 409, "FALTA_DECLARACION")
    r.bien(cliente.put(**declara))  # el rifador nunca agendó: quien ganó la sube igual, porque compró Clover
    r.bien(cliente.post(f"{url}/entrega", headers=esc.eq.andrea.h, json=r.ACTA))

    # Entregado, pero el rifador le debe al fondo: sigue sin poder crear rifas hasta que pague.
    r.error(cliente.post("/rifador/rifas", headers=esc.rifador.h, json={}), 409, "DEBE_AL_RESPALDO")
    cobro = {"valor": falta - 1, "referencia": "TRF-COBRO-1"}
    r.error(cliente.post(f"{url}/cobros", headers=esc.eq.andrea.h, json=cobro), 403, "SIN_PERMISO")
    pasado = {"valor": falta + 1, "referencia": "TRF-MAS"}
    r.error(cliente.post(f"{url}/cobros", headers=esc.eq.camila.h, json=pasado), 422, "COBRO_INVALIDO")
    for _ in range(2):  # la misma referencia no cobra dos veces
        c = r.bien(cliente.post(f"{url}/cobros", headers=esc.eq.camila.h, json=cobro))["caso"]
        assert c["cobro"] == {"debia": falta, "pago": falta - 1, "debe": 1}
    r.bien(cliente.post(f"{url}/cobros", headers=esc.eq.camila.h, json={"valor": 1, "referencia": "TRF-COBRO-2"}))
    assert servicio.freno(db, esc.rifador.u.id) is None
    assert -a.saldo(db, "fondo_respaldo") == 50_000_000 + aporte
    a.libro_cuadra(db)

    # El desembolso queda en cero: se cierra sin mandarle nada al banco.
    r.bien(cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.camila.h))
    db.expire_all()
    assert db.scalar(select(Desembolso.valor).where(Desembolso.rifa_id == esc.rifa.id)) == 0


def test_el_premio_equivalente_lo_decide_quien_gano(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    otro = {"mismo_premio": False, "descripcion": "Moto Honda CB 300F 2027", "valor": 30_000_000}
    r.vencer(db, esc)
    caso = r.pedir(cliente, esc, boleto)
    url, h, ver = f"/admin/respaldos/casos/{caso}", esc.eq.andrea.h, f"/premios/{boleto}/respaldo"
    r.bien(cliente.post(f"{url}/llamadas", headers=h, json={"resultado": "no_va_a_entregar", "nota": "No la tiene."}))
    cotizacion = {**r.COTIZACION, **otro}
    r.error(cliente.put(f"{url}/cotizacion", headers=h, json=cotizacion), 422, "EXPLICA_EL_EQUIVALENTE")
    cotizacion["por_que"] = "El modelo exacto está agotado en el país."
    # Puede costarle menos a Clover, pero no valer menos de lo que se prometió.
    r.error(cliente.put(f"{url}/cotizacion", headers=h, json=cotizacion), 422, "EQUIVALENTE_VALE_MENOS")
    cotizacion["valor_comercial"] = 30_000_000
    r.error(cliente.put(f"{url}/cotizacion", headers=h, json=cotizacion), 422, "EQUIVALENTE_VALE_MENOS")
    cotizacion["valor_comercial"] = 33_000_000
    c = r.bien(cliente.put(f"{url}/cotizacion", headers=h, json=cotizacion))["caso"]
    assert c["estado"] == "espera_ganador"
    r.error(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA), 409, "CASO_EN_OTRO_PASO")
    v = r.bien(cliente.get(ver, headers=esc.laura.h))
    assert v["caso"]["propuesta"]["descripcion"] == "Moto Honda CB 300F 2027"
    assert v["caso"]["propuesta"]["valor"] == 33_000_000  # lo que vale, no lo que paga Clover
    v = r.bien(cliente.post(f"{ver}/respuesta", headers=esc.laura.h, json={"acepta": False}))
    assert v["caso"]["estado"] == "por_cotizar" and v["caso"]["equivalente_aceptado"] is None
    r.bien(cliente.put(f"{url}/cotizacion", headers=h, json=cotizacion))
    v = r.bien(cliente.post(f"{ver}/respuesta", headers=esc.laura.h, json={"acepta": True}))
    assert v["caso"]["estado"] == "por_aprobar" and v["caso"]["propuesta"] is None
    assert v["caso"]["equivalente_aceptado"]["valor"] == 33_000_000
    assert [bool(p["en"]) for p in v["caso"]["pasos"]] == [True, True, False, False]


def test_si_el_rifador_entrega_antes_de_la_compra_el_caso_se_cancela(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    caso = r.por_aprobar(cliente, db, esc, boleto)
    url, h = f"/admin/respaldos/casos/{caso}", esc.eq.andrea.h
    r.bien(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA))  # 1 de 2
    r.error(cliente.post(f"{url}/rifador-entrego", headers=h), 409, "FALTA_ACTA")
    assert a.proponer(cliente, esc).status_code == 200
    acepta = {"direccion": "Carrera 1 # 2-3, Cali"}
    r.bien(cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json=acepta))
    r.bien(cliente.put(f"/premios/{boleto}/declaracion", headers=esc.laura.h, json={"archivo_ref": "d.pdf"}))
    a.ir_a(reloj.ahora() + timedelta(days=2))
    acta = f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta"
    r.bien(cliente.post(acta, headers=esc.rifador.h, json=a.con_codigo(cliente, esc)))
    a.cerrar_entrega(cliente, esc)
    c = r.bien(cliente.get(url, headers=h))
    assert c["caso"]["estado"] == "cancelado" and c["respaldo"]["estado"] == "cerrado"
    pendientes = r.bien(cliente.get("/admin/aprobaciones", headers=esc.eq.camila.h))
    assert not [x for x in pendientes["items"] if x["accion"] == "respaldo.comprar" and x["estado"] == "pendiente"]
    r.error(cliente.post(f"{url}/compra", headers=esc.eq.camila.h, json=r.COMPRA), 409, "CASO_EN_OTRO_PASO")
    a.libro_cuadra(db)


def test_la_segunda_aprobacion_a_la_vez_compra_una_sola_vez(app, cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db, vendidos_extra=99)
    r.aportar_al_fondo(cliente, esc, 50_000_000)
    caso = r.por_aprobar(cliente, db, esc, boleto)
    url = f"/admin/respaldos/casos/{caso}/compra"
    r.bien(cliente.post(url, headers=esc.eq.andrea.h, json=r.COMPRA))

    def aprobar(h):  # type: ignore[no-untyped-def]
        return TestClient(app).post(url, headers=h, json=r.COMPRA).status_code

    with ThreadPoolExecutor(4) as hilos:
        estados = list(hilos.map(aprobar, [esc.eq.camila.h, esc.eq.sofia.h] * 2))
    assert estados.count(200) == 1 and set(estados) <= {200, 409}, estados
    veces = select(func.count()).where(
        MovimientoContable.cuenta == "premios_por_comprar", MovimientoContable.credito > 0
    )
    assert db.scalar(veces) == 1
    a.libro_cuadra(db)


def test_pedir_dos_veces_a_la_vez_abre_un_solo_caso(app, cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    r.vencer(db, esc)

    def pedir(_: int) -> int:
        cuerpo = r.PEDIDO
        return TestClient(app).post(f"/premios/{boleto}/respaldo", headers=esc.laura.h, json=cuerpo).status_code

    with ThreadPoolExecutor(4) as hilos:
        assert sorted(hilos.map(pedir, range(4))) == [201, 409, 409, 409]
    assert db.scalar(select(func.count()).select_from(CasoRespaldo)) == 1


def test_rechazar_la_compra_la_devuelve_a_cotizacion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    caso = r.por_aprobar(cliente, db, esc, boleto)
    url, h = f"/admin/respaldos/casos/{caso}", esc.eq.andrea.h
    r.bien(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA))
    r.error(
        cliente.post(f"{url}/compra/rechazo", headers=esc.eq.camila.h, json={"motivo": "cara"}), 422, "MOTIVO_REQUERIDO"
    )
    motivo = {"motivo": "La cotización no trae el modelo ni el año."}
    c = r.bien(cliente.post(f"{url}/compra/rechazo", headers=esc.eq.camila.h, json=motivo))["caso"]
    assert c["estado"] == "por_cotizar" and c["compra"]["primera"] is None
    r.bien(cliente.put(f"{url}/cotizacion", headers=h, json={**r.COTIZACION, "valor": 30_000_000}))
    r.bien(cliente.post(f"{url}/compra", headers=h, json=r.COMPRA))
    c = r.bien(cliente.post(f"{url}/compra", headers=esc.eq.sofia.h, json=r.COMPRA))["caso"]
    assert c["compra"]["valor"] == c["compra"]["de_ventas"] == 30_000_000


def test_permisos_del_panel(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = r.sorteada(cliente, db)
    caso = r.por_aprobar(cliente, db, esc, boleto)
    codigo = _respaldo(db, esc).codigo
    rutas = ["/admin/respaldos", "/admin/respaldos/fondo", f"/admin/respaldos/{codigo}",
             f"/admin/respaldos/casos/{caso}"]  # fmt: skip
    for ruta in rutas:
        assert cliente.get(ruta).status_code == 401
        for ajeno in (esc.laura, esc.rifador):
            assert cliente.get(ruta, headers=ajeno.h).status_code == 403, ruta
        for quien in (esc.eq.andrea, esc.eq.fiscal):  # la autoridad consulta, pero no cambia nada
            assert cliente.get(ruta, headers=quien.h).status_code == 200, ruta
    # Finanzas ve y paga, pero no gestiona el caso; Operaciones no mueve la plata del fondo.
    llamada = {"resultado": "no_contesto"}
    assert cliente.post(f"{rutas[3]}/llamadas", headers=esc.eq.fiscal.h, json=llamada).status_code == 403
    assert "Carrera 1" not in str(cliente.get(rutas[3], headers=esc.eq.fiscal.h).json())
    assert cliente.post(f"{rutas[3]}/llamadas", headers=esc.eq.camila.h, json=llamada).status_code == 403
    aporte = {"valor": 1, "referencia": "TRF-9", "motivo_codigo": "otro", "motivo_detalle": "Una prueba de permisos."}
    assert cliente.post("/admin/respaldos/fondo/aportes", headers=esc.eq.andrea.h, json=aporte).status_code == 403
    # Lo de quien ganó y lo del rifador es solo de cada uno.
    assert cliente.get(f"/premios/{boleto}/respaldo", headers=esc.rifador.h).status_code == 404
    assert cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/respaldo", headers=esc.laura.h).status_code == 403
    mio = r.bien(cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/respaldo", headers=esc.rifador.h))
    assert mio["estado"] == "en_uso" and "Laura" not in str(mio) and "Carrera 1" not in str(mio)
    lista = r.bien(cliente.get("/admin/respaldos", headers=esc.eq.andrea.h))
    assert lista["segmentos"]["por_atender"] == 1 and lista["filas"][0]["pendiente"] == "caso"


def test_vigilar_avisa_por_vencer_y_no_repite(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, _ = r.sorteada(cliente, db)
    servicio.vigilar(db)
    assert _respaldo(db, esc).estado == "activo"
    e = db.scalar(select(Entrega).where(Entrega.rifa_id == esc.rifa.id))
    a.ir_a(e.vence_en - timedelta(days=7))
    assert servicio.vigilar(db) == 1
    assert _respaldo(db, esc).estado == "por_vencer"
    assert servicio.vigilar(db) == 0


def test_un_premio_ya_entregado_dice_que_la_entrega_se_cerro(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(cliente, db, vendidos_extra=10)
    fabricas.respaldar(db, esc.rifa)
    a.sortear(cliente, db, esc)
    boleto = a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    d = r.bien(cliente.get(f"/premios/{boleto}/respaldo", headers=esc.laura.h))
    assert d["respaldo"] and d["por_que_no"]["codigo"] == "ENTREGA_CERRADA"
    r.error(cliente.post(f"/premios/{boleto}/respaldo", headers=esc.laura.h, json=r.PEDIDO), 409, "ENTREGA_CERRADA")
