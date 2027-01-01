"""Segunda ronda del rifador: panel de la rifa (R14), sorteo y ganador (R15), liquidación (R17), historial y
documentos (R18), perfil público (R19), descartar borrador, contadores de R6, archivos en los pasos, plazos de
R4 con festivos y categorías de la lista única."""

import uuid
from datetime import date, timedelta

from sqlalchemy import select, text

from app.core import reloj
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import EstadoNumero, NumeroRifa, Reserva
from app.modulos.catalogo.modelos import Parametro
from app.modulos.pagos.modelos import Pago
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    ir_a,
    registrar_cuenta,
    vender,
    vender_masivo,
)

# ---- Fábricas propias -------------------------------------------------------------------------------


def _archivo(db, propietario, proposito: str) -> Archivo:
    a = Archivo(
        referencia=f"ARC-{uuid.uuid4().hex[:12].upper()}",
        propietario_id=propietario.id,
        proposito=proposito,
        nombre_original="archivo.jpg",
        tipo_contenido="image/jpeg",
        tamano=1234,
        sha256="0" * 64,
        ruta_interna=f"pruebas/{uuid.uuid4().hex}",
    )
    db.add(a)
    db.commit()
    return a


def _laura(db, alias: str | None = "laura.r", ciudad: str | None = "Medellín"):
    u, t = crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821")
    u.alias = alias
    u.ciudad = ciudad
    u.celular = "+573001234567"
    db.commit()
    return u, t


def _sortear(cliente, db, rifa: Rifa, numero: str = "5427") -> None:
    """Cierre de ventas, dos fuentes y confirmación por tres personas distintas (A6)."""
    _, t1 = crear_admin(db, "Julián", "Torres")
    _, t2 = crear_admin(db, "Valentina", "Ortiz")
    _, t3 = crear_admin(db, "Daniel", "Cárdenas")
    ir_a(rifa.cierre_ventas_en)
    cierre = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(t1))
    assert cierre.status_code == 200, cierre.text
    sorteo_id = cierre.json()["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    for fuente, token in ((1, t1), (2, t2)):
        r = cliente.post(
            f"/admin/sorteos/{sorteo_id}/capturas",
            headers=cabeceras(token),
            json={
                "fuente": fuente,
                "nombre_fuente": f"Fuente oficial {fuente}",
                "numero_premio_mayor": numero,
                "serie": "117",
                "evidencia_ref": f"evidencia-{fuente}.png",
            },
        )
        assert r.status_code == 200, r.text
    r = cliente.post(f"/admin/sorteos/{sorteo_id}/confirmacion", headers=cabeceras(t3))
    assert r.status_code == 200, r.text


def _texto_sin_datos_sensibles(texto: str) -> None:
    for dato in ("1000004821", "+573001234567", "@ejemplo.com", "BOV-SIM", "1000000000"):
        assert dato not in texto, dato


# ---- R14 · Panel de la rifa -----------------------------------------------------------------------------


def test_ventas_por_dia_hoy_total_y_reservas(cliente, db):
    ir_a(en_bogota(reloj.hoy_bogota(), "12:00"))
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    rifa = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    carlos, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427, 428], laura)
    vender(db, rifa, [5], carlos)
    vender(db, rifa, [6, 7], carlos)
    vender(db, rifa, [8], carlos)
    ahora = reloj.ahora()
    # 6 y 7 se vendieron hace 2 días; 8, hace 9 días (fuera de la gráfica de 7 días).
    db.execute(
        text("UPDATE boletos SET emitido_en = :t WHERE rifa_id = :r AND numero IN (6, 7)"),
        {"t": ahora - timedelta(days=2), "r": rifa.id},
    )
    db.execute(
        text("UPDATE boletos SET emitido_en = :t WHERE rifa_id = :r AND numero = 8"),
        {"t": ahora - timedelta(days=9), "r": rifa.id},
    )
    # Una reserva viva (2 números) y una vencida que el trabajo aún no liberó (no cuenta).
    viva = Reserva(
        rifa_id=rifa.id,
        usuario_id=carlos.id,
        estado="activa",
        numeros=[10, 11],
        precio_unitario=80_000,
        monto_total=160_000,
        expira_en=ahora + timedelta(minutes=10),
    )
    vieja = Reserva(
        rifa_id=rifa.id,
        usuario_id=carlos.id,
        estado="activa",
        numeros=[12],
        precio_unitario=80_000,
        monto_total=80_000,
        expira_en=ahora - timedelta(minutes=1),
    )
    db.add_all([viva, vieja])
    db.flush()
    for reserva in (viva, vieja):
        for n in reserva.numeros:
            fila = db.get(NumeroRifa, (rifa.id, n))
            fila.estado = EstadoNumero.RESERVADO
            fila.reserva_id = reserva.id
    db.commit()

    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas", headers=h)
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["hoy"] == {"boletos": 3, "recaudo": 240_000, "texto": "3 boletos · $ 240.000"}
    assert v["total"] == {"boletos": 6, "recaudo": 480_000, "porcentaje": 0}
    assert v["compradores_distintos"] == 2
    assert v["emitidos"] == 1000
    assert len(v["por_dia"]) == 7
    hoy = reloj.hoy_bogota()
    assert v["por_dia"][-1] == {"fecha": hoy.isoformat(), "boletos": 3, "recaudo": 240_000}
    assert v["por_dia"][-3] == {"fecha": (hoy - timedelta(days=2)).isoformat(), "boletos": 2, "recaudo": 160_000}
    assert v["por_dia"][0]["fecha"] == (hoy - timedelta(days=6)).isoformat()
    assert sum(d["boletos"] for d in v["por_dia"]) == 5  # el de hace 9 días no entra
    assert v["reservados_ahora"] == 2
    assert v["proxima_reserva_vence"].endswith("-05:00")
    assert v["actualizado_en"].endswith("-05:00")

    # Otro rifador no ve las ventas de esta rifa.
    _, token_otro = crear_rifador(db, nombre_titular="Otra Empresa S.A.S.")
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas", headers=cabeceras(token_otro)).status_code == 404


def test_ventas_por_departamento_sin_delatar_a_nadie(cliente, db):
    """Un departamento solo se nombra desde 3 compradores: con menos se sabría dónde vive una persona."""
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ruta, h = f"/rifador/rifas/{rifa.codigo}/ventas", cabeceras(token)
    paisas = [crear_usuario(db, nombres=n, municipio="05001")[0] for n in ("Ana", "Luis")]
    vender(db, rifa, [1, 2, 3], paisas[0])
    vender(db, rifa, [4], paisas[1])
    assert cliente.get(ruta, headers=h).json()["por_departamento"] == []  # dos personas: nada se dice
    tercera, _ = crear_usuario(db, nombres="Eva", municipio="05001")
    bogotana, _ = crear_usuario(db, nombres="Paz", municipio="11001")
    sin_lugar, _ = crear_usuario(db, nombres="Sol", municipio=None)
    vender(db, rifa, [5], tercera)
    vender(db, rifa, [6, 7], bogotana)
    vender(db, rifa, [8], sin_lugar)
    v = cliente.get(ruta, headers=h).json()
    assert v["por_departamento"] == [
        {"nombre": "Antioquia", "boletos": 5},
        {"nombre": "Otros o sin dato", "boletos": 3},
    ]
    assert sum(d["boletos"] for d in v["por_departamento"]) == v["total"]["boletos"]
    recientes = cliente.get(f"{ruta}/recientes", headers=h).json()
    assert v["compras"] == recientes["total"] == 8  # la misma cuenta que las compras recientes


def test_el_lugar_de_la_compra_pesa_mas_que_el_del_registro(cliente, db):
    from app.modulos.jugadores.modelos import UbicacionCompra

    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    for i, nombre in enumerate(("Ana", "Luis", "Eva")):
        u, _ = crear_usuario(db, nombres=nombre, municipio="05001")
        [b] = vender(db, rifa, [i], u)
        r = Reserva(
            rifa_id=rifa.id,
            usuario_id=u.id,
            estado="pagada",
            numeros=[i],
            precio_unitario=80_000,
            monto_total=80_000,
            expira_en=reloj.ahora(),
        )
        db.add(r)
        db.flush()
        b.reserva_id = r.id
        db.add(
            UbicacionCompra(
                etapa="reserva", reserva_id=r.id, registrada_en=reloj.ahora(), municipio="11001", sin_ubicacion=True
            )
        )
    db.commit()
    v = cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas", headers=cabeceras(token)).json()
    assert [d["boletos"] for d in v["por_departamento"]] == [3]
    assert v["por_departamento"][0]["nombre"].startswith("Bogotá")


def test_ventas_recientes_agrupa_por_compra_y_no_muestra_datos_sensibles(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    rifa = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    carlos, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")  # sin alias
    vender(db, rifa, [5], carlos)
    boletos = vender(db, rifa, [428, 427], laura)
    pago = Pago(
        referencia="PG-PRUEBAR2001",
        tipo="compra_boletos",
        estado="aprobado",
        monto=160_000,
        medio="nequi",
        pagador_id=laura.id,
        rifa_id=rifa.id,
        pasarela="simulada",
        detalle={},
    )
    db.add(pago)
    db.flush()
    for b in boletos:
        b.pago_id = pago.id
        b.emitido_en = reloj.ahora() + timedelta(minutes=1)
    db.commit()

    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas/recientes", headers=h, params={"por_pagina": 10})
    assert r.status_code == 200, r.text
    pagina = r.json()
    assert pagina["total"] == 2 and pagina["paginas"] == 1
    primera, segunda = pagina["items"]
    assert primera["alias"] == primera["nombre_publico"] == "laura.r"
    assert primera["numeros"] == "0427, 0428" and primera["cantidad"] == 2
    assert primera["total"] == 160_000
    assert primera["medio"] == "nequi" and primera["medio_visible"] == "Nequi"
    assert primera["hora"].endswith("-05:00")
    assert segunda["alias"] == "Comprador" and segunda["numeros"] == "0005" and segunda["medio"] is None
    assert set(primera) == {
        "alias", "nombre_publico", "foto_url", "numeros", "cantidad", "total", "medio", "medio_visible", "hora",
    }  # fmt: skip
    assert primera["foto_url"] is None  # no ha dicho que muestre su foto
    _texto_sin_datos_sensibles(r.text)
    assert "Restrepo" not in r.text

    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas/recientes", headers=h, params={"por_pagina": 1, "pagina": 2})
    assert r.json()["items"][0]["alias"] == "Comprador" and r.json()["paginas"] == 2


def test_todas_mis_rifas_y_sus_ventas_en_una_sola_peticion(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    una, otra = crear_rifa(db, rifador), crear_rifa(db, rifador)
    borrador = crear_rifa(db, rifador, "borrador")
    ajeno, _ = crear_rifador(db)
    crear_rifa(db, ajeno)
    vender(db, una, [1, 2, 3, 4], crear_usuario(db)[0])

    items = cliente.get("/rifador/rifas", headers=h, params={"con_detalle": True}).json()["items"]
    assert {i["codigo"] for i in items} == {una.codigo, otra.codigo, borrador.codigo}
    for i in items:
        assert i["detalle"] == cliente.get(f"/rifador/rifas/{i['codigo']}", headers=h).json()
    assert all(i["detalle"] is None for i in cliente.get("/rifador/rifas", headers=h).json()["items"])

    ventas = {v["ventas"]["rifa_codigo"]: v for v in cliente.get("/rifador/ventas", headers=h).json()}
    assert set(ventas) == {una.codigo, otra.codigo}  # solo las que están en venta, y solo las suyas
    assert ventas[una.codigo]["ventas"]["total"]["boletos"] == 4 and len(ventas[una.codigo]["recientes"]) == 3
    assert ventas[otra.codigo]["recientes"] == []


def test_un_numero_dice_el_alias_de_quien_lo_compro(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    carlos, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")  # sin alias
    vender(db, rifa, [427], laura)
    vender(db, rifa, [5], carlos)
    base = f"/rifador/rifas/{rifa.codigo}/numeros"
    h = cabeceras(token)

    r = cliente.get(f"{base}/427", headers=h)
    assert r.status_code == 200, r.text
    visto = r.json()
    assert set(visto) == {"numero", "texto", "estado", "alias", "comprado_en"}
    assert visto["texto"] == "0427" and visto["estado"] == "vendido" and visto["alias"] == "laura.r"
    assert visto["comprado_en"].endswith("-05:00")
    assert "Restrepo" not in r.text
    _texto_sin_datos_sensibles(r.text)

    assert cliente.get(f"{base}/5", headers=h).json()["alias"] == "Comprador"
    libre = cliente.get(f"{base}/428", headers=h).json()
    assert libre["estado"] == "disponible" and libre["alias"] is None and libre["comprado_en"] is None
    assert cliente.get(f"{base}/{rifa.cantidad_boletos}", headers=h).status_code in (404, 422)

    # Nadie más lo ve: ni otro rifador ni quien compra.
    _, ajeno = crear_rifador(db)
    assert cliente.get(f"{base}/427", headers=cabeceras(ajeno)).status_code == 404
    assert "alias" not in cliente.get(f"/rifas/{rifa.codigo}/numeros/427").json()


def test_enlace_para_compartir_en_el_detalle(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    d = cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token)).json()
    assert d["enlace"] == f"https://clover.example/r/{rifa.codigo}"
    assert d["puede_descartar"] is False


# ---- R15 · Ganador para coordinar la entrega -------------------------------------------------------------


def test_sorteo_del_rifador_trae_ganador_para_la_entrega_sin_documento(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    rifa = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427], laura)
    vender_masivo(db, rifa, 20, otro, excepto={427})

    ir_a(rifa.cierre_ventas_en)
    _, t_admin = crear_admin(db, "Julián", "Torres")
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(t_admin)).status_code == 200
    antes = cliente.get(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=h).json()
    linea = antes["reporte_previo"]["linea_tiempo"]
    assert [x["paso"] for x in linea] == [
        "ventas_cerradas",
        "lista_a_clover",
        "lista_al_operador",
        "sorteo",
        "resultado_publicado",
    ]
    assert [x["estado"] for x in linea] == ["hecho", "hecho", "hecho", "pendiente", "pendiente"]
    assert linea[3]["titulo"] == "Sorteo de la Lotería de Medellín"
    assert antes["reporte_previo"]["enviado_operador_en"].endswith("-05:00")
    assert antes["ventas_cerradas_en"].endswith("-05:00") and antes["resultado_publicado_en"] is None
    assert antes["ganador_entrega"] is None

    _sortear_desde_cerrada(cliente, db, rifa)
    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=h)
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["ganador"] == {"numero": "0427", "nombre_publico": "laura.r"}  # el alias, hasta que se verifique
    g = s["ganador_entrega"]
    assert g["numero"] == "0427" and g["nombre_completo"] is None
    assert g["ciudad"] == "Medellín"
    assert g["verificacion_identidad"] == "pendiente"
    assert g["resultado_publicado_en"] == s["resultado_publicado_en"] == s["resultado"]["confirmado_en"]
    assert g["notificado_en"] and g["identidad_verificada_en"] is None  # el aviso sale al confirmar el resultado
    assert [x["estado"] for x in g["linea_tiempo"]] == ["hecho", "hecho", "pendiente", "pendiente"]
    assert [x["estado"] for x in s["reporte_previo"]["linea_tiempo"]] == ["hecho"] * 5
    _texto_sin_datos_sensibles(r.text)


def _sortear_desde_cerrada(cliente, db, rifa: Rifa) -> None:
    _, t1 = crear_admin(db, "Valentina", "Ortiz")
    _, t2 = crear_admin(db, "Daniel", "Cárdenas")
    _, t3 = crear_admin(db, "Paula", "Mejía")
    sorteo_id = str(db.scalar(text("SELECT id FROM sorteos WHERE rifa_id = :r"), {"r": rifa.id}))
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    for fuente, token in ((1, t1), (2, t2)):
        r = cliente.post(
            f"/admin/sorteos/{sorteo_id}/capturas",
            headers=cabeceras(token),
            json={
                "fuente": fuente,
                "nombre_fuente": f"Fuente oficial {fuente}",
                "numero_premio_mayor": "5427",
                "serie": "117",
                "evidencia_ref": f"evidencia-{fuente}.png",
            },
        )
        assert r.status_code == 200, r.text
    assert cliente.post(f"/admin/sorteos/{sorteo_id}/confirmacion", headers=cabeceras(t3)).status_code == 200


# ---- R17 · Liquidación ----------------------------------------------------------------------------------


def test_liquidacion_con_linea_de_desembolso_umbral_y_cuenta_enmascarada(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427], laura)
    vender_masivo(db, rifa, 899, otro, excepto={427})
    _sortear(cliente, db, rifa)
    _, t_admin = crear_admin(db, "Finanzas", "Uno")
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_admin)).status_code == 201

    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    liq = r.json()
    assert liq["desembolso"] == 71_672_000
    linea = liq["linea_desembolso"]
    assert [x["paso"] for x in linea] == ["calculada", "entrega_registrada", "en_revision", "aprobado", "transferido"]
    assert [x["estado"] for x in linea] == ["hecho", "actual", "pendiente", "pendiente", "pendiente"]
    assert linea[0]["fecha"] == liq["calculada_en"] and linea[0]["fecha"].endswith("-05:00")
    assert all(x["fecha"] is None for x in linea[1:])
    umbral = db.get(Parametro, "umbral_doble_aprobacion").valor
    assert liq["doble_aprobacion"]["umbral"] == umbral
    assert liq["doble_aprobacion"]["requerida"] is (umbral < 71_672_000)
    assert liq["cuenta_destino"] == {
        "banco": "Banco Ejemplo",
        "tipo": "corriente",
        "tipo_visible": "Corriente",
        "ultimos4": "4321",
        "numero": "terminada en 4321",
        "titular": "Motos del Valle S.A.S.",
    }
    _texto_sin_datos_sensibles(r.text)

    # Con un umbral por encima del desembolso, no pide doble aprobación.
    db.execute(text("UPDATE parametros SET valor = '100000000' WHERE clave = 'umbral_doble_aprobacion'"))
    db.commit()
    liq = cliente.get(f"/rifador/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token)).json()
    assert liq["doble_aprobacion"]["requerida"] is False and liq["doble_aprobacion"]["umbral"] == 100_000_000


# ---- R18 · Historial y documentos ------------------------------------------------------------------------


def test_historial_con_ganador_y_entrega(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    sorteada = crear_rifa(db, rifador)
    laura, _ = _laura(db)
    vender(db, sorteada, [427, 1], laura)
    crear_rifa(db, rifador, nombre="Moto en venta")  # no sale en el historial
    liquidada = crear_rifa(
        db, rifador, estado="liquidada", nombre="Moto Yamaha XTZ 150 2026", fecha_sorteo=date(2026, 10, 9)
    )
    entregada_en = en_bogota(date(2026, 10, 23), "10:40")
    db.add(
        HistorialEstadoRifa(rifa_id=liquidada.id, desde="sorteada", hacia="premio_entregado", ocurrido_en=entregada_en)
    )
    db.commit()
    _sortear(cliente, db, sorteada)

    r = cliente.get("/rifador/historial", headers=h)
    assert r.status_code == 200, r.text
    pagina = r.json()
    assert pagina["total"] == 2
    por_codigo = {f["codigo"]: f for f in pagina["items"]}
    s = por_codigo[sorteada.codigo]
    assert s["estado"] == "sorteada" and s["ganador_numero"] == "0427" and s["entrega_fecha"] is None
    assert s["vendidos"] == 2 and s["loteria"] == "Lotería de Medellín"
    assert s["boletos_texto"] == "1.000 boletos a $ 80.000 · 2 vendidos"
    assert s["ganador_texto"] == "Ganó el N.º 0427" and s["portada"] is None
    assert s["fecha_sorteo"].endswith("-05:00")
    q = por_codigo[liquidada.codigo]
    assert q["estado_visible"] == "Liquidada" and q["entrega_fecha"].startswith("2026-10-23T10:40:00")
    assert q["entrega_fecha"].endswith("-05:00")
    # La más reciente primero.
    assert [f["codigo"] for f in pagina["items"]] == [sorteada.codigo, liquidada.codigo]

    # Paginado.
    r = cliente.get("/rifador/historial", headers=h, params={"por_pagina": 1})
    assert r.json()["paginas"] == 2 and len(r.json()["items"]) == 1


def test_documentos_del_rifador(cliente, db):
    rifador, token = crear_rifador(db)
    certificado = _archivo(db, rifador, "certificado_camara")
    perfil = db.get(PerfilRifador, rifador.id)
    perfil.certificado_camara_ref = certificado.referencia
    db.commit()
    crear_rifa(db, rifador)
    crear_rifa(db, rifador, estado="borrador", nombre="Borrador sin póliza pagada")

    r = cliente.get("/rifador/documentos", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    docs = r.json()
    tipos = [d["tipo"] for d in docs["items"]]
    assert tipos == ["certificado_camara", "verificacion_identidad", "certificacion_bancaria", "poliza"]
    assert docs["total"] == 4
    cert, identidad, banco, poliza = docs["items"]
    assert cert["estado"] == "verificado" and cert["grupo"] == "empresa" and cert["vence"] is None
    assert cert["fecha"].endswith("-05:00")
    assert identidad["nombre"] == "Cédula del representante legal" and identidad["estado_visible"] == "Verificado"
    assert identidad["detalle"].startswith("Andrés Gómez · Verificada ")
    assert banco["detalle"].startswith("Cuenta terminada en 4321")
    assert poliza["grupo"] == "rifas" and poliza["estado"] == "vigente" and poliza["vence"] is not None
    # Solo lleva archivo lo que él subió y sigue guardado; la cédula nunca.
    assert cert["archivo_ref"] == certificado.referencia and identidad["archivo_ref"] is None
    assert banco["archivo_ref"] is None and poliza["archivo_ref"] is None
    otro, _ = crear_usuario(db, nombres="Otra", apellidos="Persona", documento="1000004899")
    perfil.certificado_camara_ref = _archivo(db, otro, "certificado_camara").referencia
    db.commit()
    ajeno = cliente.get("/rifador/documentos", headers=cabeceras(token)).json()["items"][0]
    assert ajeno["tipo"] == "certificado_camara" and ajeno["archivo_ref"] is None
    assert poliza["nombre"] == "Póliza N.º 000000" and poliza["rifa_nombre"] == "Moto Yamaha MT-03 2027"
    _texto_sin_datos_sensibles(r.text)


# ---- R19 · Perfil público -------------------------------------------------------------------------------


def test_perfil_publico_ver_y_editar_con_foto_propia(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    r = cliente.get("/rifador/perfil-publico", headers=h)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["nombre_publico"] == "Motos del Valle S.A.S."
    assert p["insignia"]["activa"] is True and p["insignia"]["texto"] == "Rifador verificado"
    assert p["seguidores"] == 0 and p["rifas_realizadas"] == 0 and p["premios_entregados"] == 0
    assert p["descripcion"] is None and p["foto_ref"] is None and p["ciudad"] == "Cali"

    foto = _archivo(db, rifador, "foto_perfil")
    descripcion = (
        "Concesionario de motos en Cali desde 2009. Rifamos motos nuevas, con factura a nuestro nombre, "
        "y las entregamos matriculadas en nuestra sede. Premios de $ 32.000.000."
    )
    r = cliente.patch(
        "/rifador/perfil-publico",
        headers=h,
        json={"descripcion": descripcion, "foto_ref": foto.referencia, "ciudad": "  Santiago   de Cali "},
    )
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["descripcion"] == descripcion and p["foto_ref"] == foto.referencia
    assert p["ciudad"] == "Santiago de Cali" and p["mensaje"] == "Guardamos tu perfil."
    assert p["linea"].startswith("Santiago de Cali · En Clover desde ")
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifador.perfil_publico_actualizado"))
    assert evento is not None

    # Solo cambia lo que llega; la insignia y las cifras no se editan.
    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"rifas_realizadas": 99, "insignia": False})
    assert r.status_code == 200 and r.json()["rifas_realizadas"] == 0 and r.json()["foto_ref"] == foto.referencia
    # Quitar la foto.
    assert cliente.patch("/rifador/perfil-publico", headers=h, json={"foto_ref": None}).json()["foto_ref"] is None


def test_perfil_publico_rechaza_foto_ajena_y_datos_de_contacto(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    ajena = _archivo(db, otro, "foto_perfil")
    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"foto_ref": ajena.referencia})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    otro_proposito = _archivo(db, rifador, "evidencia")
    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"foto_ref": otro_proposito.referencia})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"

    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"descripcion": "Llámanos al 300 123 4567"})
    assert r.status_code == 422
    assert (
        r.json()["error"]["mensaje"] == "Quita el número de teléfono. Los datos de contacto no se publican en Clover."
    )
    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"descripcion": "Visita www.motosdelvalle.co"})
    assert r.json()["error"]["mensaje"] == "Quita el enlace. Tu perfil no puede llevar enlaces."
    r = cliente.patch("/rifador/perfil-publico", headers=h, json={"descripcion": "x" * 601})
    assert r.json()["error"]["mensaje"] == "Máximo 600 caracteres. Llevas 601."
    assert db.get(PerfilRifador, rifador.id).foto_ref is None


# ---- Descartar un borrador -------------------------------------------------------------------------------


def test_descartar_borrador_y_no_una_rifa_en_venta(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    assert cliente.get(f"/rifador/rifas/{codigo}", headers=h).json()["puede_descartar"] is True
    en_venta = crear_rifa(db, rifador)

    r = cliente.delete(f"/rifador/rifas/{codigo}", headers=h)
    assert r.status_code == 204, r.text
    db.expire_all()
    assert db.scalar(select(Rifa.estado).where(Rifa.codigo == codigo)) == "cancelada"
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifa.cancelada")) is not None

    lista = cliente.get("/rifador/rifas", headers=h).json()
    assert [f["codigo"] for f in lista["items"]] == [en_venta.codigo] and lista["total"] == 1
    con = cliente.get("/rifador/rifas", headers=h, params={"incluir_canceladas": "true"}).json()
    assert {f["codigo"] for f in con["items"]} == {codigo, en_venta.codigo}

    otra_vez = cliente.delete(f"/rifador/rifas/{codigo}", headers=h)
    assert otra_vez.status_code == 409 and otra_vez.json()["error"]["codigo"] == "RIFA_NO_DESCARTABLE"
    r = cliente.delete(f"/rifador/rifas/{en_venta.codigo}", headers=h)
    assert r.status_code == 409
    assert (
        r.json()["error"]["mensaje"]
        == "Tu rifa está «En venta» y ya no se puede descartar. Solo se descartan los borradores."
    )
    db.expire_all()
    assert db.get(Rifa, en_venta.id).estado == "en_venta"

    # Una rifa ajena no se puede descartar (ni se sabe que existe).
    _, token_otro = crear_rifador(db, nombre_titular="Otra Empresa S.A.S.")
    otro_borrador = cliente.post("/rifador/rifas", headers=cabeceras(token_otro)).json()["codigo"]
    assert cliente.delete(f"/rifador/rifas/{otro_borrador}", headers=h).status_code == 404


def test_no_se_descarta_un_borrador_con_pago_pendiente(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    pago = Pago(
        referencia="PG-PRUEBAR2002",
        tipo="pago_previo_rifa",
        estado="pendiente",
        monto=18_240_000,
        medio="pse",
        pagador_id=rifador.id,
        rifa_id=rifa.id,
        pasarela="simulada",
        detalle={},
    )
    db.add(pago)
    rifa.pago_previo_referencia = pago.referencia
    db.commit()
    r = cliente.delete(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_PREVIO_PENDIENTE"


# ---- R6 · Contadores --------------------------------------------------------------------------------------


def test_inicio_cuenta_mensajes_y_preguntas(cliente, db):
    """null mientras el dueño del contador no esté activo; con él, la cifra (0 aquí)."""
    from app.core import proveedores

    _, token = crear_rifador(db)
    i = cliente.get("/rifador/inicio", headers=cabeceras(token)).json()
    assert i["mensajes_sin_leer"] == (None if proveedores.es_sustituto("mensajeria") else 0)
    assert i["preguntas_sin_responder"] == (None if proveedores.es_sustituto("preguntas") else 0)


# ---- Archivos en los pasos y categorías -----------------------------------------------------------------


def test_archivos_de_los_pasos_se_validan_con_su_proposito(cliente, db):
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")

    fotos = [_archivo(db, rifador, "foto_premio").referencia for _ in range(3)]
    r = cliente.put(f"/rifador/rifas/{codigo}/premio?parcial=true", headers=h, json={"fotos": fotos})
    assert r.status_code == 200, r.text
    assert r.json()["premio"]["fotos"] == fotos
    r = cliente.put(
        f"/rifador/rifas/{codigo}/premio?parcial=true",
        headers=h,
        json={"fotos": [*fotos, _archivo(db, otro, "foto_premio").referencia]},
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    video_malo = _archivo(db, rifador, "foto_premio").referencia
    r = cliente.put(f"/rifador/rifas/{codigo}/premio?parcial=true", headers=h, json={"video": video_malo})
    assert r.status_code == 422
    video = _archivo(db, rifador, "video_premio").referencia
    assert (
        cliente.put(f"/rifador/rifas/{codigo}/premio?parcial=true", headers=h, json={"video": video}).status_code == 200
    )

    factura = _archivo(db, rifador, "evidencia").referencia
    url = f"/rifador/rifas/{codigo}/evidencias"
    r = cliente.post(url, headers=h, json={"tipo": "factura", "archivo_ref": factura, "datos": {}})
    assert r.status_code == 201, r.text
    ajena = _archivo(db, otro, "evidencia").referencia
    r = cliente.post(url, headers=h, json={"tipo": "propiedad", "archivo_ref": ajena, "datos": {}})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    # En ensayo el texto libre de la primera ronda se sigue aceptando.
    assert cliente.post(url, headers=h, json={"tipo": "propiedad", "archivo_ref": "propiedad.pdf"}).status_code == 201

    r = cliente.put(
        f"/rifador/rifas/{codigo}/poliza?parcial=true",
        headers=h,
        json={"modo": "propia", "documento_ref": _archivo(db, rifador, "evidencia").referencia},
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    poliza = _archivo(db, rifador, "poliza").referencia
    r = cliente.put(
        f"/rifador/rifas/{codigo}/poliza?parcial=true", headers=h, json={"modo": "propia", "documento_ref": poliza}
    )
    assert r.status_code == 200 and r.json()["poliza"]["documento_ref"] == poliza


def test_certificaciones_de_registro_y_cuenta_validan_el_archivo(cliente, db):
    usuario, token = crear_usuario(db, nombres="Andrés", apellidos="Gómez")
    h = cabeceras(token)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    registro = {
        "tipo_persona": "juridica",
        "razon_social": "Motos del Valle S.A.S.",
        "nit": "900.000.000-5",
        "representante_nombre": "Andrés Gómez",
        "representante_cedula": "1144556677",
        "certificado_camara_ref": _archivo(db, otro, "certificado_camara").referencia,
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    r = cliente.post("/rifador/registro", headers=h, json=registro)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    registro["certificado_camara_ref"] = _archivo(db, usuario, "certificado_camara").referencia
    assert cliente.post("/rifador/registro", headers=h, json=registro).status_code == 201

    cuenta = {
        "banco": "Banco Ejemplo",
        "tipo": "ahorros",
        "numero": "000000004321",
        "numero_confirmacion": "000000004321",
        "certificacion_ref": _archivo(db, usuario, "certificado_camara").referencia,
    }
    r = registrar_cuenta(cliente, h, cuenta)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    cuenta["certificacion_ref"] = _archivo(db, usuario, "certificacion_bancaria").referencia
    r = registrar_cuenta(cliente, h, cuenta)
    assert r.status_code == 200, r.text
    assert r.json()["creada_en"].endswith("-05:00")


def test_categoria_por_codigo_o_nombre_guarda_el_nombre(cliente, db):
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    url = f"/rifador/rifas/{codigo}/premio?parcial=true"
    r = cliente.put(url, headers=h, json={"categoria": "computadores-y-tecnologia"})
    assert r.status_code == 200, r.text
    assert r.json()["premio"]["categoria"] == "Computadores y tecnología"
    assert r.json()["premio"]["categoria_codigo"] == "computadores-y-tecnologia"
    db.expire_all()
    assert db.scalar(select(Rifa.categoria).where(Rifa.codigo == codigo)) == "Computadores y tecnología"
    r = cliente.put(url, headers=h, json={"categoria": "bicicletas y deporte"})
    assert r.json()["premio"]["categoria"] == "Bicicletas y deporte"
    assert r.json()["premio"]["categoria_codigo"] == "bicicletas-y-deporte"
    resumen = cliente.get(f"/rifador/rifas/{codigo}/resumen", headers=h).json()
    assert resumen["premio"]["categoria_codigo"] == "bicicletas-y-deporte"
    r = cliente.put(url, headers=h, json={"categoria": "Dinero"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CATEGORIA_NO_PERMITIDA"


# ---- R4 · Plazos de la revisión manual con festivos ------------------------------------------------------


def _verificar(cliente, h, biometria: bool = True):
    return cliente.post(
        "/rifador/verificacion",
        headers=h,
        json={
            "cedula_frente_ref": "frente.jpg",
            "cedula_reverso_ref": "reverso.jpg",
            "selfie_ref": "selfie.jpg" if biometria else None,
            "biometria_autorizada": biometria,
            "escenario": "revision_manual",
        },
    )


def test_plazo_de_revision_manual_salta_el_festivo(cliente, db):
    # Lunes 07/12/2026; el martes 08/12/2026 es festivo (Inmaculada Concepción).
    ir_a(en_bogota(date(2026, 12, 7), "10:15"))
    _, token = crear_rifador(db, verificado=False)
    r = _verificar(cliente, cabeceras(token))
    assert r.status_code == 201, r.text
    e = r.json()["respuesta_estimada"]
    assert e["texto"] == "10/12/2026 · 18:00"  # 2 días hábiles sin el festivo: miércoles 9 y jueves 10
    assert e["en"] == "2026-12-10T18:00:00-05:00"

    _, token = crear_rifador(db, nombre_titular="Otra Empresa S.A.S.", verificado=False)
    e = _verificar(cliente, cabeceras(token), biometria=False).json()["respuesta_estimada"]
    assert e["texto"] == "11/12/2026 · 18:00" and e["pie"] == "Hasta 3 días hábiles."


def test_plazo_de_revision_manual_sale_de_los_parametros(cliente, db):
    db.execute(text("UPDATE parametros SET valor = '1' WHERE clave = 'verificacion_dias_habiles'"))
    db.execute(text("""UPDATE parametros SET valor = '"17:00"' WHERE clave = 'verificacion_hora_limite'"""))
    db.execute(text("UPDATE parametros SET valor = '4' WHERE clave = 'verificacion_videollamada_dias_habiles'"))
    db.commit()
    ir_a(en_bogota(date(2026, 12, 7), "10:15"))
    _, token = crear_rifador(db, verificado=False)
    assert _verificar(cliente, cabeceras(token)).json()["respuesta_estimada"]["texto"] == "09/12/2026 · 17:00"
    _, token = crear_rifador(db, nombre_titular="Otra Empresa S.A.S.", verificado=False)
    e = _verificar(cliente, cabeceras(token), biometria=False).json()["respuesta_estimada"]
    assert e["texto"] == "14/12/2026 · 17:00" and e["pie"] == "Hasta 4 días hábiles."
    # Inicio muestra la misma fecha límite.
    i = cliente.get("/rifador/inicio", headers=cabeceras(token)).json()
    assert "14/12/2026" in i["aviso"]["texto"]
