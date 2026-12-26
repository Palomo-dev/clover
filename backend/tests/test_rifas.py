"""Rifas: crear por pasos (R7 a R13), pago previo, revisión (A4), radicación (A5), publicación,
simulador (R8) y catálogo público (C1 a C3).

«Hoy» es el martes 10/11/2026, como en rifa/COMUN.md: la primera fecha válida con la Lotería de Medellín
es el 11/12/2026 y la rifa de ejemplo sortea el 15/01/2027.
"""

from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.modulos.operador.modelos import TramiteOperador
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas.modelos import Rifa
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_fiscalizador,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    ir_a,
    vender_masivo,
)

HOY = en_bogota(date(2026, 11, 10), "10:00")
SORTEO = date(2027, 1, 15)
FOTOS = ["foto-1.jpg", "foto-2.jpg", "foto-3.jpg", "foto-4.jpg", "foto-5.jpg"]
DESCRIPCION = (
    "Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre de Motos del Valle "
    "S.A.S. y garantía de fábrica. La entregamos en nuestra sede de Cali."
)


@pytest.fixture(autouse=True)
def _hoy(cliente) -> None:
    # Después de abrir el cliente: su arranque recarga el reloj de ensayo desde la base.
    ir_a(HOY)


def _premio(**cambios) -> dict:
    base = {
        "nombre": "Moto Yamaha MT-03 2027",
        "categoria": "Motos",
        "descripcion": DESCRIPCION,
        "valor": 32_000_000,
        "fotos": FOTOS,
        "video": "video-premio.mp4",
    }
    return {**base, **cambios}


def crear_completa(
    cliente,
    h,
    fecha: date = SORTEO,
    poliza: dict | None = None,
    cantidad: int = 1000,
    precio: int = 80_000,
    valor: int = 32_000_000,
) -> str:
    r = cliente.post("/rifador/rifas", headers=h)
    assert r.status_code == 201, r.text
    codigo = r.json()["codigo"]
    url = f"/rifador/rifas/{codigo}"
    pasos = [
        cliente.put(f"{url}/premio", headers=h, json=_premio(valor=valor)),
        cliente.put(f"{url}/numeros", headers=h, json={"cantidad": cantidad, "precio": precio}),
        cliente.put(f"{url}/sorteo", headers=h, json={"loteria": "medellin", "fecha": fecha.isoformat()}),
        cliente.post(
            f"{url}/evidencias",
            headers=h,
            json={
                "tipo": "factura",
                "archivo_ref": "factura-moto.pdf",
                "datos": {"numero_factura": "FE-0000", "a_nombre_de": "Motos del Valle S.A.S.", "valor": 32_000_000},
            },
        ),
        cliente.post(
            f"{url}/evidencias",
            headers=h,
            json={"tipo": "serial", "archivo_ref": "chasis.jpg", "datos": {"vin": "0" * 17, "numero_motor": "0" * 10}},
        ),
        cliente.post(
            f"{url}/evidencias", headers=h, json={"tipo": "propiedad", "archivo_ref": "certificado-inventario.pdf"}
        ),
        cliente.put(f"{url}/poliza", headers=h, json=poliza or {"modo": "aliada"}),
    ]
    for p in pasos:
        assert p.status_code in (200, 201), p.text
    return codigo


def pedir_pago(cliente, h, codigo: str) -> dict:
    r = cliente.post(
        f"/rifador/rifas/{codigo}/pago-previo",
        headers=h,
        json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True},
    )
    assert r.status_code == 201, r.text
    return r.json()


def pagar(cliente, h, codigo: str, resultado: str = "aprobado") -> dict:
    pago = pedir_pago(cliente, h, codigo)
    r = cliente.post(f"/ensayo/pasarela/{pago['referencia']}/resultado", headers=h, json={"resultado": resultado})
    assert r.status_code == 200, r.text
    return pago


def decidir(cliente, h_admin, codigo: str, decision: str, **k):
    return cliente.post(f"/admin/rifas/{codigo}/decision", headers=h_admin, json={"decision": decision, **k})


def _rifa(db, codigo: str) -> Rifa:
    db.expire_all()
    return db.scalar(select(Rifa).where(Rifa.codigo == codigo))


# ---- Recorrido completo ------------------------------------------------------------------------------


def test_recorrido_completo_de_borrador_a_en_venta(cliente, db):
    _rifador, token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(token_admin)
    codigo = crear_completa(cliente, h)

    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["estado"] == "borrador" and d["estado_visible"] == "Borrador"
    assert d["faltantes"] == []
    assert [p["completo"] for p in d["pasos"]] == [True, True, True, True, True, False]
    assert d["cupo"]["texto"] == "Al enviarla, usas 1 de tus 2 rifas de noviembre."
    assert d["sorteo"]["cierre_texto"] == "14/01/2027 · 23:00"
    assert d["poliza"]["vigente_hasta"] == "2027-05-15"
    assert d["premio"]["portada"] == "foto-1.jpg"

    res = cliente.get(f"/rifador/rifas/{codigo}/resumen", headers=h).json()
    assert res["puede_pagar"] is True
    filas = {f["concepto"]: f for f in res["pago_previo"]["filas"]}
    assert res["pago_previo"]["total"] == 18_240_000
    assert filas["derechos"]["monto"] == 11_200_000 and filas["derechos"]["chip"] == "Regla legal"
    assert filas["derechos"]["base"] == "14 % de $ 80.000.000"
    assert filas["comision"]["monto"] == 6_400_000 and filas["comision"]["fuente"] == "supuesto"
    assert filas["poliza"]["monto"] == 640_000
    assert "Porcentajes de ejemplo. Los valores finales los confirma Clover." in res["pago_previo"]["notas"]

    pago = pagar(cliente, h, codigo)
    assert pago["monto"] == 18_240_000 and pago["url_pasarela"].endswith(pago["referencia"])
    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["estado"] == "en_revision" and d["estado_visible"] == "En revisión"
    assert [x["titulo"] for x in d["linea_tiempo"]] == [
        "Enviada",
        "En revisión",
        "Radicada ante el operador",
        "Autorizada",
        "En venta",
    ]
    assert d["pago_previo"]["derechos"] == 11_200_000 and d["pago_previo"]["estado"] == "aprobado"
    rifa = _rifa(db, codigo)
    assert rifa.parametros_congelados["derechos_explotacion_pb"] == 1400 and rifa.enviada_en is not None
    saldos = pagos.saldos(db, rifa.id)
    assert saldos["pasarela_por_cobrar"] == 18_240_000
    assert saldos["derechos_por_pagar_operador"] == -11_200_000
    assert saldos["comision_cobrada_anticipada"] == -6_400_000
    assert saldos["poliza_por_pagar_aseguradora"] == -640_000

    cola = cliente.get("/admin/rifas", params={"estado": "en_revision"}, headers=ha).json()
    assert cola["total"] == 1 and cola["items"][0]["reglas"] == "6 de 6 cumplen"
    r = decidir(cliente, ha, codigo, "aprobar")
    assert r.status_code == 200 and r.json()["mensaje"] == "Rifa aprobada. Queda en la bitácora."
    assert cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()["estado_visible"] == "En revisión"

    r = cliente.post(f"/admin/rifas/{codigo}/radicacion", headers=ha)
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "autorizada" and r.json()["numero_autorizacion"] == "Res. 0000 de 2026"
    tipos = {t.tipo for t in db.scalars(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id))}
    assert tipos == {"radicar_rifa", "liquidar_derechos"}

    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["acciones"]["puede_publicar"] is True
    assert d["sello"]["completo"] is True and d["sello"]["resumen"] == "5 garantías · Res. 0000 de 2026"
    actual = next(x for x in d["linea_tiempo"] if x["estado"] == "actual")
    assert actual["titulo"] == "Autorizada"

    r = cliente.post(f"/rifador/rifas/{codigo}/publicacion", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "en_venta"

    catalogo = cliente.get("/rifas").json()
    assert catalogo["texto"] == "1 rifa en venta"
    tarjeta = catalogo["items"][0]
    assert tarjeta["codigo"] == codigo and tarjeta["disponibles"] == 1000
    assert tarjeta["sello"] == "5 garantías · Res. 0000 de 2026"
    # Subconjunto: la tarjeta suma campos aditivos (p. ej. el `id` del rifador).
    assert {"nombre": "Motos del Valle S.A.S.", "verificado": True}.items() <= tarjeta["rifador"].items()
    assert tarjeta["progreso"] == "0 % vendido · 1.000 disponibles"

    ficha = cliente.get(f"/rifas/{codigo}").json()
    assert ficha["estado_visible"] == "En venta" and ficha["valor_premio"] == 32_000_000
    assert ficha["sorteo"]["como_se_elige"] == (
        "El ganador sale de las 3 últimas cifras del número del premio mayor de la Lotería de Medellín. "
        "Si el premio mayor es 5427, gana el boleto N.º 0427."
    )
    garantias = cliente.get(f"/rifas/{codigo}/garantias").json()
    derechos = {x["etiqueta"]: x["valor"] for x in garantias["filas"][4]["comprobante"]}
    assert derechos["Base"] == "14 % de $ 80.000.000" and derechos["Valor"] == "$ 11.200.000"


# ---- R7 a R11 · Pasos ---------------------------------------------------------------------------------


def test_premio_pide_tres_fotos_salvo_en_autoguardado(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    r = cliente.put(f"/rifador/rifas/{codigo}/premio", headers=h, json=_premio(fotos=FOTOS[:2]))
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == "Sube al menos 3 fotos del premio. Llevas 2."
    r = cliente.put(
        f"/rifador/rifas/{codigo}/premio?parcial=true", headers=h, json={"nombre": "Moto", "fotos": FOTOS[:2]}
    )
    assert r.status_code == 200
    assert "Sube al menos 3 fotos del premio. Llevas 2." in [f["mensaje"] for f in r.json()["faltantes"]]
    r = cliente.put(f"/rifador/rifas/{codigo}/premio", headers=h, json=_premio(categoria="Dinero"))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CATEGORIA_NO_PERMITIDA"


def test_regla_del_40(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    url = f"/rifador/rifas/{codigo}"
    assert cliente.put(f"{url}/premio", headers=h, json=_premio()).status_code == 200
    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": 90_000})
    assert r.status_code == 422
    error = r.json()["error"]
    assert error["codigo"] == "REGLA_40_INCUMPLIDA"
    assert error["mensaje"] == (
        "Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. "
        "Baja el precio o la cantidad de boletos."
    )
    assert error["detalles"]["premio_minimo"] == 36_000_000 and error["detalles"]["precio_maximo"] == 80_000

    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": 80_000})
    assert r.status_code == 200
    numeros = r.json()["numeros"]
    assert numeros["regla_40"]["estado"] == "Cumple. Tu premio está justo en el mínimo."
    assert numeros["numeracion"] == "N.º 0000 a N.º 0999"
    assert numeros["ayuda_precio"] == (
        "En pesos, sin centavos. Con 1.000 boletos, el precio máximo para tu premio es $ 80.000."
    )
    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 500, "precio": 80_000})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "TAMANO_NO_PERMITIDO"
    r = cliente.put(f"{url}/numeros", headers=h, json={"precio": 0})
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "El precio debe ser mayor que $ 0."


def test_fechas_del_sorteo(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    url = f"/rifador/rifas/{codigo}/sorteo"
    # A 30 días exactos (jueves 10/12/2026, Lotería de Bogotá): no.
    r = cliente.put(url, headers=h, json={"loteria": "bogota", "fecha": "2026-12-10"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FECHA_SORTEO_MUY_CERCANA"
    # Un día que no juega la lotería: no.
    r = cliente.put(url, headers=h, json={"loteria": "medellin", "fecha": "2026-12-14"})
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == "La Lotería de Medellín juega los viernes. Elige otra fecha."
    # El día 31 sí.
    assert cliente.put(url, headers=h, json={"loteria": "medellin", "fecha": "2026-12-11"}).status_code == 200

    assert (
        cliente.put(f"/rifador/rifas/{codigo}/numeros?parcial=true", headers=h, json={"cantidad": 1000}).status_code
        == 200
    )
    r = cliente.put(url, headers=h, json={"loteria": "medellin", "fecha": SORTEO.isoformat()})
    sorteo = r.json()["sorteo"]
    assert sorteo["fecha_texto"] == "Viernes 15/01/2027 · 23:00"
    assert sorteo["como_se_elige"] == (
        "El ganador es el boleto que coincide con las 3 últimas cifras del número del premio mayor de la "
        "Lotería de Medellín del 15/01/2027."
    )
    assert sorteo["ejemplo"] == "Si el premio mayor es 5427, gana el boleto N.º 0427."
    assert sorteo["rango"] == "Tus boletos van del N.º 0000 al N.º 0999."
    assert sorteo["regla_no_vendido"] == (
        "Si ese boleto no se vendió, el premio se sortea de nuevo entre los boletos vendidos con el siguiente "
        "sorteo de la Lotería de Medellín, el 22/01/2027."
    )


def test_fecha_que_ya_no_es_valida_al_pagar(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h, fecha=date(2026, 12, 11))
    ir_a(en_bogota(date(2026, 11, 11), "09:00"))  # el 11/12 ya está a 30 días
    r = cliente.post(
        f"/rifador/rifas/{codigo}/pago-previo",
        headers=h,
        json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True},
    )
    assert r.status_code == 422
    assert r.json()["error"]["codigo"] == "FECHA_SORTEO_YA_NO_VALIDA"
    assert r.json()["error"]["mensaje"] == "La fecha del sorteo ya está a 30 días o menos. Elige otra."


def test_factura_a_nombre_de_otro_y_poliza_propia(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h)
    url = f"/rifador/rifas/{codigo}"
    r = cliente.post(
        f"{url}/evidencias",
        headers=h,
        json={"tipo": "factura", "archivo_ref": "f.pdf", "datos": {"a_nombre_de": "Distribuciones SP S.A.S."}},
    )
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == (
        "La factura está a nombre de otra persona o empresa. El premio debe estar facturado a nombre de "
        "Motos del Valle S.A.S."
    )
    propia = {
        "modo": "propia",
        "aseguradora": "Aseguradora (marcador)",
        "numero": "000000",
        "valor_asegurado": 25_000_000,
        "vigente_hasta": "2027-05-15",
        "documento_ref": "poliza.pdf",
    }
    r = cliente.put(f"{url}/poliza", headers=h, json=propia)
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == (
        "La póliza cubre $ 25.000.000. Debe cubrir al menos $ 32.000.000, el valor del premio."
    )
    r = cliente.put(
        f"{url}/poliza", headers=h, json={**propia, "valor_asegurado": 32_000_000, "vigente_hasta": "2027-02-15"}
    )
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == (
        "La póliza vence el 15/02/2027. Debe estar vigente al menos hasta el 15/05/2027."
    )
    r = cliente.put(f"{url}/poliza", headers=h, json={**propia, "valor_asegurado": 32_000_000})
    assert r.status_code == 200
    res = cliente.get(f"{url}/resumen", headers=h).json()
    assert res["pago_previo"]["total"] == 17_600_000


# ---- R12 · Pago previo ----------------------------------------------------------------------------------


def test_dos_rifas_al_mes(cliente, db):
    rifador, token = crear_rifador(db)
    crear_rifa(db, rifador, estado="en_revision")
    crear_rifa(db, rifador, estado="en_revision")
    h = cabeceras(token)
    codigo = crear_completa(cliente, h)
    res = cliente.get(f"/rifador/rifas/{codigo}/resumen", headers=h).json()
    assert res["puede_pagar"] is False
    r = cliente.post(
        f"/rifador/rifas/{codigo}/pago-previo",
        headers=h,
        json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True},
    )
    assert r.status_code == 409
    assert r.json()["error"]["codigo"] == "SIN_CUPO_MES"
    assert r.json()["error"]["mensaje"] == "Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026."


def test_pago_previo_rechazado_deja_el_borrador(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h)
    pago = pedir_pago(cliente, h, codigo)
    # Mientras el pago está pendiente no se paga dos veces ni se edita.
    r = cliente.post(
        f"/rifador/rifas/{codigo}/pago-previo",
        headers=h,
        json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True},
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_PREVIO_PENDIENTE"
    r = cliente.put(f"/rifador/rifas/{codigo}/numeros", headers=h, json={"cantidad": 1000, "precio": 70_000})
    assert r.status_code == 409

    cliente.post(f"/ensayo/pasarela/{pago['referencia']}/resultado", headers=h, json={"resultado": "rechazado"})
    rifa = _rifa(db, codigo)
    assert rifa.estado == "borrador" and rifa.pago_previo_referencia is None and rifa.enviada_en is None
    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["pago_previo"]["aviso"] == (
        "Tu pago no se aprobó. No se hizo ningún cobro. Intenta de nuevo o usa otro medio de pago."
    )
    assert pagos.saldos(db, rifa.id) == {}
    # Se puede intentar de nuevo.
    pagar(cliente, h, codigo)
    assert _rifa(db, codigo).estado == "en_revision"


def test_casillas_y_requisitos_del_rifador(cliente, db):
    _, token = crear_rifador(db, verificado=False)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h)
    url = f"/rifador/rifas/{codigo}/pago-previo"
    r = cliente.post(url, headers=h, json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": False})
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Marca las dos casillas para seguir."
    r = cliente.post(url, headers=h, json={"medio": "efectivo", "confirma_veracidad": True, "acepta_reglamento": True})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MEDIO_PAGO_INVALIDO"
    r = cliente.post(url, headers=h, json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "VERIFICACION_PENDIENTE"


# ---- A4 · Revisión -------------------------------------------------------------------------------------


def test_devolver_con_observaciones_y_reenviar_sin_pagar(cliente, db):
    _, token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(token_admin)
    codigo = crear_completa(cliente, h)
    pagar(cliente, h, codigo)
    assert decidir(cliente, ha, codigo, "devolver").status_code == 422  # sin motivo
    observacion = (
        "La foto no se lee: no se distinguen el número ni la fecha. Sube el PDF original o una foto nítida, "
        "con las cuatro esquinas a la vista."
    )
    r = decidir(cliente, ha, codigo, "devolver", motivo="Falta la factura o no se lee", observaciones=observacion)
    assert r.status_code == 200 and r.json()["estado"] == "devuelta"

    url = f"/rifador/rifas/{codigo}"
    d = cliente.get(url, headers=h).json()
    assert d["estado_visible"] == "Con observaciones"
    assert d["que_corregir"]["texto"] == observacion
    assert d["que_corregir"]["nota"] == "Lo demás está bien. No tienes que pagar de nuevo."
    # Lo pagado queda fijo.
    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": 70_000})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "BLOQUEADO_EN_CORRECCION"
    assert "No tienes que pagar de nuevo." in r.json()["error"]["mensaje"]
    assert cliente.put(f"{url}/premio", headers=h, json={"valor": 30_000_000}).status_code == 409
    # Evidencias y descripción sí.
    r = cliente.post(
        f"{url}/evidencias",
        headers=h,
        json={"tipo": "factura", "archivo_ref": "factura-legible.pdf", "datos": {"numero_factura": "FE-0000"}},
    )
    assert r.status_code == 201
    assert cliente.put(f"{url}/premio", headers=h, json={"descripcion": DESCRIPCION + " Con casco."}).status_code == 200

    r = cliente.post(f"{url}/reenvio", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "en_revision"
    titulos = [x["titulo"] for x in r.json()["linea_tiempo"]]
    assert titulos[:4] == ["Enviada", "Con observaciones", "Corregida", "En revisión"]
    rifa = _rifa(db, codigo)
    assert len(db.scalars(select(Pago).where(Pago.rifa_id == rifa.id)).all()) == 1


def test_rechazar_marca_el_pago_por_devolver_y_los_asientos_cuadran(cliente, db):
    _, token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(token_admin)
    codigo = crear_completa(cliente, h)
    pago = pagar(cliente, h, codigo)
    r = decidir(cliente, ha, codigo, "rechazar", motivo="El premio no le pertenece al rifador")
    assert r.status_code == 200 and r.json()["devolucion"] == 17_600_000
    db.expire_all()
    p = db.scalar(select(Pago).where(Pago.referencia == pago["referencia"]))
    assert p.estado == "por_devolver" and p.detalle["monto_por_devolver"] == 17_600_000
    saldos = pagos.saldos(db, _rifa(db, codigo).id)
    assert sum(saldos.values()) == 0
    assert saldos["derechos_por_pagar_operador"] == 0 and saldos["comision_cobrada_anticipada"] == 0
    assert saldos["poliza_por_pagar_aseguradora"] == -640_000  # la póliza no se devuelve
    assert saldos["devoluciones_por_pagar"] == -17_600_000
    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["estado_visible"] == "Rechazada" and d["acciones"]["puede_editar"] is False
    assert cliente.put(f"/rifador/rifas/{codigo}/premio", headers=h, json={"descripcion": "x"}).status_code == 409


def test_no_se_aprueba_si_una_regla_no_se_cumple(cliente, db):
    rifador, _token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    # La fábrica crea las evidencias completas: quitamos la factura para que falte una regla.
    from app.modulos.rifas.modelos import EvidenciaRifa

    db.query(EvidenciaRifa).filter(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura").delete()
    db.commit()
    r = decidir(cliente, cabeceras(token_admin), rifa.codigo, "aprobar")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REGLAS_NO_CUMPLIDAS"
    assert r.json()["error"]["mensaje"].startswith("No puedes aprobar: ")
    detalle = cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(token_admin)).json()
    assert {c["clave"]: c["cumple"] for c in detalle["chequeo"]}["factura"] is False


def test_fiscalizador_lee_pero_no_decide(cliente, db):
    rifador, token = crear_rifador(db)
    _, token_fiscal = crear_fiscalizador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    hf = cabeceras(token_fiscal)
    assert cliente.get("/admin/rifas", headers=hf).status_code == 200
    assert cliente.get(f"/admin/rifas/{rifa.codigo}", headers=hf).status_code == 200
    assert decidir(cliente, hf, rifa.codigo, "aprobar").status_code == 403
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=hf).status_code == 403
    assert cliente.get("/admin/rifas", headers=cabeceras(token)).status_code == 403


# ---- A5 · Radicación ---------------------------------------------------------------------------------


def test_radicacion_con_operador_aliado_no_disponible(cliente, db):
    _, token = crear_rifador(db)
    _, token_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(token_admin)
    codigo = crear_completa(cliente, h)
    pagar(cliente, h, codigo)
    assert decidir(cliente, ha, codigo, "aprobar").status_code == 200
    rifa = _rifa(db, codigo)
    rifa.modo_operador = "aliado"
    db.commit()
    r = cliente.post(f"/admin/rifas/{codigo}/radicacion", headers=ha)
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "OPERADOR_NO_DISPONIBLE"
    assert _rifa(db, codigo).estado == "aprobada"
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id))
    assert tramite.estado == "fallido" and tramite.modo == "aliado"


# ---- R13 · Publicación ---------------------------------------------------------------------------------


def test_publicar_un_borrador_no_se_puede(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    r = cliente.post(f"/rifador/rifas/{codigo}/publicacion", headers=h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "TRANSICION_NO_PERMITIDA"


def test_no_se_publica_despues_del_cierre(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="autorizada")
    rifa.cierre_ventas_en = HOY - timedelta(minutes=1)
    db.commit()
    r = cliente.post(f"/rifador/rifas/{rifa.codigo}/publicacion", headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CIERRE_VENTAS_PASADO"


def test_solo_el_rifador_ve_su_rifa(cliente, db):
    rifador, _ = crear_rifador(db)
    _, token_otro = crear_rifador(db, nombre_titular="Otra Empresa S.A.S.")
    _, token_comprador = crear_usuario(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token_otro)).status_code == 404
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token_comprador)).status_code == 403
    assert cliente.get("/rifador/rifas", headers=cabeceras(token_otro)).json()["items"] == []


# ---- R8 · Simulador -------------------------------------------------------------------------------------


def test_simulador_con_las_cifras_del_ejemplo(cliente):
    r = cliente.post("/simulaciones", json={"cantidad": 1000, "precio": 80_000, "valor_premio": 32_000_000})
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["pago_previo"]["total"] == 18_240_000
    todo, parcial = s["escenarios"]
    assert todo["te_quedan"] == 59_440_000 and todo["ganancia_estimada"] == 27_440_000
    assert parcial["te_quedan"] == 35_408_000 and parcial["titulo"] == "Si vendes el 60 %"
    conceptos = {c["concepto"]: c for c in s["conceptos"]}
    assert (
        conceptos["derechos"]["fuente"] == "ley"
        and conceptos["derechos"]["porcentaje_texto"] == "14 % del total emitido"
    )
    assert conceptos["comision"]["chip"] == "Supuesto"
    assert conceptos["pasarela"]["porcentaje_texto"] == "2,9 % de lo vendido"
    assert s["nota"] == "Porcentajes de ejemplo. Los valores finales los confirma Clover."

    s = cliente.post("/simulaciones", json={"cantidad": 1000, "precio": 90_000, "valor_premio": 32_000_000}).json()
    assert s["regla_40"]["cumple"] is False and s["cumple"] is False and s["cuentas_ocultas"] is None
    assert [e["ventas"] for e in s["escenarios"]] == [90_000_000, 54_000_000]
    assert s["aviso_no_cumple"].startswith(
        "Así no la puedes enviar: el premio debe valer al menos el 40 % de lo emitido, $ 36.000.000."
    )

    s = cliente.post(
        "/simulaciones", json={"cantidad": 1000, "precio": 80_000, "valor_premio": 32_000_000, "poliza": "propia"}
    ).json()
    assert s["pago_previo"]["total"] == 17_600_000 and s["escenarios"][0]["te_quedan"] == 60_080_000


# ---- C1 a C3 · Catálogo público ------------------------------------------------------------------------


def test_catalogo_con_filtros(cliente, db):
    motos, _ = crear_rifador(db)
    celulares, _ = crear_rifador(db, nombre_titular="Celulares del Eje S.A.S.")
    hogar, _ = crear_rifador(db, nombre_titular="Electro Hogar Cali S.A.S.")
    _, token_comprador = crear_usuario(db)
    moto = crear_rifa(db, motos)
    crear_rifa(
        db, celulares, nombre="Portátil 14 pulgadas", categoria="Computadores y tecnología", cantidad=100,
        precio=50_000, valor_premio=2_000_000, loteria="manizales",
    )  # fmt: skip
    crear_rifa(
        db, hogar, nombre="Lavadora 20 kg", categoria="Electrodomésticos", cantidad=100, precio=45_000,
        valor_premio=1_800_000, loteria="bogota",
    )  # fmt: skip
    borrador = crear_rifa(db, motos, estado="borrador", nombre="Moto en borrador")
    crear_rifa(db, hogar, estado="en_revision", nombre="Nevera en revisión")
    laura, _ = crear_usuario(db)
    vender_masivo(db, moto, 640, laura)

    def total(**params) -> int:
        r = cliente.get("/rifas", params=params)
        assert r.status_code == 200, r.text
        return r.json()["total"]

    todo = cliente.get("/rifas").json()
    assert todo["texto"] == "3 rifas en venta"
    assert total(categoria="Motos") == 1
    assert total(precio_max=50_000) == 2
    assert total(precio_min=50_000, precio_max=100_000) == 2
    assert total(cantidad=100) == 2
    assert total(loteria="bogota") == 1
    assert total(q="motos del valle") == 1
    assert total(q="lavadora") == 1
    assert total(q="yate") == 0
    assert (
        cliente.get("/rifas", params={"categoria": "Motos", "precio_max": 20_000}).json()["texto"] == "0 rifas en venta"
    )
    assert total(sorteo_hasta="2026-11-30") == 0
    baratas = cliente.get("/rifas", params={"orden": "precio"}).json()["items"]
    assert next(t["nombre"] for t in baratas) == "Lavadora 20 kg"
    tarjeta = next(t for t in todo["items"] if t["codigo"] == moto.codigo)
    assert tarjeta["progreso"] == "64 % vendido · 360 disponibles"
    assert tarjeta["loteria"]["nombre"] == "Lotería de Medellín"

    ficha = cliente.get(f"/rifas/{moto.codigo}", headers=cabeceras(token_comprador)).json()
    assert ficha["vendidos_texto"] == "640 de 1.000 vendidos · 64 %"
    assert ficha["en_vivo"] == "En vivo · 0 en reserva ahora"
    assert ficha["rifador"]["ciudad"] == "Cali"
    assert any(r["titulo"] == "Si el número ganador no se vendió" for r in ficha["reglas"])
    assert ficha["juego_responsable"] == "Juega con responsabilidad · +18 · Aplican condiciones"
    assert cliente.get(f"/rifas/{borrador.codigo}").status_code == 404
    assert cliente.get(f"/rifas/{borrador.codigo}/garantias").status_code == 404

    garantias = cliente.get(f"/rifas/{moto.codigo}/garantias").json()
    assert [f["titulo"] for f in garantias["filas"]] == [
        "Rifador verificado",
        "Premio verificado",
        "Autorizada · Res. 0000 de 2026",
        "Póliza vigente",
        "Derechos pagados",
    ]
    assert garantias["subtitulo"] == "Moto Yamaha MT-03 2027 · Motos del Valle S.A.S."


# ---- Tamaño de 100.000 (por validar) ----------------------------------------------------------------


def test_simulador_con_100_000_boletos(cliente):
    r = cliente.post("/simulaciones", json={"cantidad": 100_000, "precio": 5_000, "valor_premio": 200_000_000})
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["tamano_por_validar"] is True
    assert s["aviso_tamano"] == "Este tamaño está por validar con el operador y el abogado."
    assert s["regla_40"]["cumple"] is True
    assert s["pago_previo"] == {
        "derechos": 70_000_000,
        "comision": 40_000_000,
        "poliza": 4_000_000,
        "total": 114_000_000,
    }
    todo, parcial = s["escenarios"]
    assert todo["desembolso"] == 485_500_000 and todo["te_quedan"] == 371_500_000
    assert parcial["desembolso"] == 335_300_000 and parcial["te_quedan"] == 221_300_000
    assert s["numeracion"] == "N.º 00000 a N.º 99999"
    assert s["ayuda"] == (
        "Boletos del N.º 00000 al N.º 99999. Gana el que coincida con la última cifra de la serie y las 4 "
        "últimas cifras del número del premio mayor."
    )
    r = cliente.post("/simulaciones", json={"cantidad": 50_000, "precio": 5_000, "valor_premio": 200_000_000})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "TAMANO_NO_PERMITIDO"


def test_rifa_de_100_000_hasta_el_pago_previo(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = crear_completa(cliente, h, cantidad=100_000, precio=5_000, valor=200_000_000)
    d = cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()
    assert d["faltantes"] == []
    assert d["numeros"]["tamano_por_validar"] is True and d["numeros"]["numeracion"] == "N.º 00000 a N.º 99999"
    assert d["sorteo"]["ejemplo"] == "Si el premio mayor es 5427 con serie 117, gana el boleto N.º 75427."
    assert d["sorteo"]["rango"] == "Tus boletos van del N.º 00000 al N.º 99999."
    res = cliente.get(f"/rifador/rifas/{codigo}/resumen", headers=h).json()
    assert res["pago_previo"]["total"] == 114_000_000
    assert res["sorteo"]["ganador"] == (
        "La última cifra de la serie y las 4 últimas cifras del número del premio mayor"
    )
    pago = pagar(cliente, h, codigo)
    assert pago["monto"] == 114_000_000
    assert _rifa(db, codigo).estado == "en_revision"
    assert cliente.get("/rifas", params={"cantidad": 100_000}).json()["total"] == 0  # aún no está en venta
