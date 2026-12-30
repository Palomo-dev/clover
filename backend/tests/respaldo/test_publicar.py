"""«Entrega respaldada» se cumple con el respaldo de Clover o con la póliza de una aseguradora: firma, tope y código."""

from datetime import timedelta

import pytest

from app.core import reloj
from app.modulos.respaldo import servicio
from app.modulos.rifas.modelos import Rifa
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a
from tests.respaldo import ayudas as r

verificada = pytest.mark.nivel("verificada")


def _aprobada(db, rifador, **k) -> Rifa:  # type: ignore[no-untyped-def]
    return f.crear_rifa(db, rifador, estado="aprobada", nivel="verificada", con_numeros=False, **k)


@verificada
def test_firmar_publicar_y_verificar_el_codigo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, token = f.crear_rifador(db)
    h, rifa = f.cabeceras(token), _aprobada(db, rifador)
    url = f"/rifador/rifas/{rifa.codigo}/respaldo"
    v = r.bien(cliente.get(url, headers=h))
    assert v["estado"] == "pendiente" and v["acciones"]["firmar"] is True and v["enlace"] is None
    assert "$ 32.000.000" in v["compromiso"]["texto"] and v["dias_entrega"] == 30
    r.error(cliente.post(f"/rifador/rifas/{rifa.codigo}/publicacion", headers=h), 409, "RESPALDO_SIN_FIRMAR")
    # Sin publicar, el código no existe para nadie.
    r.error(cliente.get(f"/respaldos/{v['codigo']}"), 404, "RESPALDO_NO_EXISTE")

    r.error(cliente.post(f"{url}/firma", headers=h, json={"codigo": "0000", "acepta": True}), 422, "CODIGO_VENCIDO")
    r.bien(cliente.post(f"{url}/codigo", headers=h))
    clave = f.clave_de_firma()
    mala = "0000" if clave != "0000" else "1111"
    firma = {"codigo": clave, "acepta": True}
    r.error(cliente.post(f"{url}/firma", headers=h, json={**firma, "acepta": False}), 422, "COMPROMISO_SIN_ACEPTAR")
    for quedan in (4, 3, 2, 1, 0):
        e = r.error(cliente.post(f"{url}/firma", headers=h, json={**firma, "codigo": mala}), 422, "CODIGO_INCORRECTO")
        assert e["detalles"]["quedan"] == quedan
    r.error(cliente.post(f"{url}/firma", headers=h, json=firma), 429, "DEMASIADOS_INTENTOS")
    f.firmar_respaldo(cliente, h, rifa.codigo)
    v = r.bien(cliente.get(url, headers=h))
    assert v["estado"] == "firmado" and v["compromiso"]["huella"] and v["compromiso"]["firmante"]

    p = r.bien(cliente.post(f"/rifador/rifas/{rifa.codigo}/publicacion", headers=h))
    assert p["estado"] == "en_venta"
    codigo = v["codigo"]
    assert codigo == rifa.codigo.replace("RF-", "RC-")
    corto = codigo.removeprefix("RC-")
    for forma in (codigo, codigo.lower(), corto):
        pub = r.bien(cliente.get(f"/respaldos/{forma}"))
        assert (pub["codigo"], pub["estado"], pub["cubre_hasta"]) == (codigo, "activo", 32_000_000)
    assert "No es un seguro" in pub["aviso"] and pub["enlace"] == f"clover.example/rc/{corto}"
    r.error(cliente.get("/respaldos/RC-99999"), 404, "RESPALDO_NO_EXISTE")

    # La ficha pública: siguen siendo 5 garantías y la entrega dice que responde Clover, sin llamarlo póliza.
    filas = r.bien(cliente.get(f"/rifas/{rifa.codigo}/garantias"))["filas"]
    assert len(filas) == 5
    entrega = next(x for x in filas if x["clave"] == "poliza_vigente")
    assert entrega["titulo"] == "Entrega respaldada" and entrega["cumple"] is True and codigo in str(entrega)
    r.error(cliente.post(f"{url}/codigo", headers=h), 409, "RESPALDO_NO_FIRMABLE")


@verificada
def test_si_cambia_el_premio_despues_de_firmar_hay_que_firmar_otra_vez(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, token = f.crear_rifador(db)
    h, rifa = f.cabeceras(token), _aprobada(db, rifador)
    f.firmar_respaldo(cliente, h, rifa.codigo)
    rifa = db.merge(rifa)
    rifa.valor_premio = 30_000_000
    db.commit()
    v = r.bien(cliente.get(f"/rifador/rifas/{rifa.codigo}/respaldo", headers=h))
    assert v["estado"] == "pendiente" and v["cubre_hasta"] == 30_000_000


@verificada
def test_por_encima_del_tope_lo_aprueban_dos_personas_o_hay_poliza(cliente, db) -> None:  # type: ignore[no-untyped-def]
    eq = a.equipo(db)
    rifador, token = f.crear_rifador(db)
    h = f.cabeceras(token)
    rifa = _aprobada(db, rifador, valor_premio=60_000_000, precio=100_000)
    url, publicar = f"/rifador/rifas/{rifa.codigo}/respaldo", f"/rifador/rifas/{rifa.codigo}/publicacion"
    v = r.bien(cliente.get(url, headers=h))
    assert v["tope"]["superado"] is True and v["acciones"]["firmar"] is False
    r.error(cliente.post(f"{url}/codigo", headers=h), 409, "RESPALDO_SUPERA_TOPE")
    r.error(cliente.post(publicar, headers=h), 409, "RESPALDO_SUPERA_TOPE")

    r.bien(cliente.post(f"{url}/tope", headers=h))
    lista = r.bien(cliente.get("/admin/respaldos", headers=eq.andrea.h))
    assert [x["pendiente"] for x in lista["filas"]] == ["tope"]
    panel = f"/admin/respaldos/{v['codigo']}"
    motivo = {"motivo_codigo": "rifador_con_historia", "motivo_detalle": "Lleva cinco rifas entregadas a tiempo."}
    r.error(cliente.post(f"{panel}/tope", headers=eq.andrea.h, json={"tope": 55_000_000, **motivo}), 422,
            "TOPE_INVALIDO")  # fmt: skip
    ap = r.bien(cliente.post(f"{panel}/tope", headers=eq.andrea.h, json={"tope": 60_000_000, **motivo}))
    aprobar = f"/admin/aprobaciones/{ap['codigo']}/aprobacion"
    r.error(cliente.post(aprobar, headers=eq.andrea.h, json={}), 409, "MISMA_PERSONA")
    r.error(cliente.post(publicar, headers=h), 409, "RESPALDO_SUPERA_TOPE")
    r.bien(cliente.post(aprobar, headers=eq.camila.h, json={}))
    f.firmar_respaldo(cliente, h, rifa.codigo)
    assert r.bien(cliente.post(publicar, headers=h))["estado"] == "en_venta"


@verificada
def test_la_poliza_de_una_aseguradora_reemplaza_al_respaldo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    eq = a.equipo(db)
    rifador, token = f.crear_rifador(db)
    h, rifa = f.cabeceras(token), _aprobada(db, rifador, valor_premio=60_000_000, precio=100_000)
    url, publicar = f"/rifador/rifas/{rifa.codigo}/respaldo", f"/rifador/rifas/{rifa.codigo}/publicacion"
    poliza = {
        "aseguradora": "Aseguradora Ejemplo S.A.",
        "numero": "POL-778",
        "valor_asegurado": 60_000_000,
        "vigente_hasta": (reloj.hoy_bogota() + timedelta(days=400)).isoformat(),
        "documento_ref": "poliza.pdf",
    }
    menor = {**poliza, "valor_asegurado": 59_999_999}
    r.error(cliente.put(f"{url}/poliza", headers=h, json=menor), 422, "POLIZA_NO_CUBRE_PREMIO")
    corta = {**poliza, "vigente_hasta": reloj.hoy_bogota().isoformat()}
    r.error(cliente.put(f"{url}/poliza", headers=h, json=corta), 422, "POLIZA_VENCE_ANTES")
    v = r.bien(cliente.put(f"{url}/poliza", headers=h, json=poliza))
    assert v["poliza"]["estado"] == "en_revision"
    r.error(cliente.post(publicar, headers=h), 409, "RESPALDO_SUPERA_TOPE")  # todavía no la revisa nadie
    r.bien(cliente.post(f"/admin/respaldos/{v['codigo']}/poliza", headers=eq.andrea.h, json={"acepta": True}))
    assert r.bien(cliente.post(publicar, headers=h))["estado"] == "en_venta"
    # Con póliza, Clover no emite respaldo: ese código no existe.
    r.error(cliente.get(f"/respaldos/{v['codigo']}"), 404, "RESPALDO_NO_EXISTE")
    filas = r.bien(cliente.get(f"/rifas/{rifa.codigo}/garantias"))["filas"]
    entrega = next(x for x in filas if x["clave"] == "poliza_vigente")
    assert entrega["cumple"] is True and "POL-778" in str(entrega)


def test_cinco_garantias_elige_respaldo_en_vez_de_poliza(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, token = f.crear_rifador(db)
    h = f.cabeceras(token)
    rifa = f.crear_rifa(db, rifador, estado="borrador")
    url = f"/rifador/rifas/{rifa.codigo}"
    con_poliza = r.bien(cliente.get(f"{url}/resumen", headers=h))["pago_previo"]["total"]
    p = r.bien(cliente.put(f"{url}/poliza", headers=h, json={"modo": "respaldo"}))
    assert p["poliza"]["modo"] == "respaldo" and p["poliza"]["prima"] == 0
    # Sin cobro aparte: el pago previo baja justo lo que valía la prima.
    prima = 32_000_000 * 2 // 100
    assert con_poliza - r.bien(cliente.get(f"{url}/resumen", headers=h))["pago_previo"]["total"] == prima
    rifa = db.merge(rifa)
    rifa.valor_premio = 60_000_000
    rifa.precio_boleto = 120_000
    rifa.poliza_modo = None
    db.commit()
    r.error(cliente.put(f"{url}/poliza", headers=h, json={"modo": "respaldo"}), 409, "RESPALDO_SUPERA_TOPE")


@verificada
def test_anular_un_respaldo_cancela_la_rifa_y_abre_las_devoluciones(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(cliente, db, vendidos_extra=0)
    codigo = f.respaldar(db, esc.rifa)
    datos = {"motivo_codigo": "premio_no_existe", "motivo_detalle": "El rifador vendió la moto antes del sorteo."}
    ap = r.bien(cliente.post(f"/admin/respaldos/{codigo}/anulacion", headers=esc.eq.andrea.h, json=datos))
    r.bien(cliente.post(f"/admin/aprobaciones/{ap['codigo']}/aprobacion", headers=esc.eq.daniel.h, json={}))
    db.expire_all()
    assert db.get(Rifa, esc.rifa.id).estado == "cancelada"
    pub = r.bien(cliente.get(f"/respaldos/{codigo}"))
    assert pub["estado"] == "anulado" and "se devolvió" in pub["estado_texto"]
    devoluciones = r.bien(cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h))
    assert esc.rifa.codigo in str(devoluciones)


@verificada
def test_el_respaldo_se_cierra_solo_cuando_el_rifador_entrega(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(cliente, db)
    codigo = f.respaldar(db, esc.rifa)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    assert r.bien(cliente.get(f"/respaldos/{codigo}"))["estado"] == "activo"  # con el acta sin validar sigue activo
    a.cerrar_entrega(cliente, esc)
    pub = r.bien(cliente.get(f"/respaldos/{codigo}"))
    assert pub["estado"] == "cerrado" and pub["usos"] == 0
    assert servicio.freno(db, esc.rifador.u.id) is None


@verificada
def test_firmar_a_la_vez_deja_una_sola_firma(app, cliente, db) -> None:  # type: ignore[no-untyped-def]
    from concurrent.futures import ThreadPoolExecutor

    from fastapi.testclient import TestClient

    rifador, token = f.crear_rifador(db)
    h, rifa = f.cabeceras(token), _aprobada(db, rifador)
    url = f"/rifador/rifas/{rifa.codigo}/respaldo"
    with ThreadPoolExecutor(4) as hilos:
        vistas = list(hilos.map(lambda _: TestClient(app).get(url, headers=h).status_code, range(4)))
    assert vistas == [200] * 4  # cuatro primeras visitas a la vez crean una sola fila
    r.bien(cliente.post(f"{url}/codigo", headers=h))
    clave = f.clave_de_firma()
    cuerpo = {"codigo": clave, "acepta": True}
    with ThreadPoolExecutor(3) as hilos:
        estados = sorted(
            hilos.map(lambda _: TestClient(app).post(f"{url}/firma", headers=h, json=cuerpo).status_code, range(3))
        )
    assert estados == [200, 409, 409]
