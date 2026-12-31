"""Boletos: números (C4), reservas (C4–C6), pago (C6), resultado (C7, C8), mis boletos (C9, C10) y
verificador público (C15)."""

from datetime import timedelta

from sqlalchemy import event, func, select, text

from app.core import db as base
from app.core import proveedores, reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Rol
from app.modulos.boletos import numeros, servicio
from app.modulos.boletos.modelos import Boleto, NumeroRifa, Reserva
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.sorteos.modelos import Sorteo
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    ir_a,
    vender,
    vender_masivo,
)


def _reservar(cliente, rifa, numeros_, token=None, **extra):
    h = cabeceras(token) if token else {}
    return cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros_, **extra}, headers=h)


def _pagar(cliente, reserva_id, token, medio="pse"):
    return cliente.post(f"/reservas/{reserva_id}/pagos", json={"medio": medio}, headers=cabeceras(token))


def _avisar(cliente, db, referencia, resultado, evento_id=None):
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, referencia), resultado, evento_id)
    return cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})


def _estado_numero(db, rifa, n):
    db.expire_all()
    return db.scalar(select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == n))


def _preparar(db, documento="1000004821"):
    rifador, token_rifador = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, documento=documento)
    return rifador, token_rifador, rifa, laura, token


def _comprar(cliente, db, rifa, token, numeros_):
    r = _reservar(cliente, rifa, numeros_, token)
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    p = _pagar(cliente, rid, token)
    assert p.status_code == 201, p.text
    a = _avisar(cliente, db, p.json()["referencia"], "aprobado")
    assert a.status_code == 200 and a.json()["efecto"] == "boletos_emitidos", a.text
    return rid, p.json()["referencia"]


# ---- C4 · Números -------------------------------------------------------------------------------


def test_lo_comprado_sale_como_mio_y_sin_reserva_por_pagar(cliente, db):
    _, _, rifa, laura, token = _preparar(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender(db, rifa, [430], laura)
    vender(db, rifa, [431], otro)
    url = f"/rifas/{rifa.codigo}/numeros"
    rango = cliente.get(f"{url}/rango", params={"desde": 430, "hasta": 431}, headers=cabeceras(token)).json()
    assert [(n["tuyo"], n["estado"], n["reserva_id"]) for n in rango["numeros"]] == [
        (True, "vendido", None),
        (False, "vendido", None),
    ]
    b = cliente.get(f"{url}/430", headers=cabeceras(token)).json()
    assert b["mensaje"] == "0430 · Ya es tuyo" and b["reserva_id"] is None
    assert cliente.get(url, headers=cabeceras(token)).json()["mios"] == [430]
    assert cliente.get(f"{url}/430").json()["tuyo"] is False


def test_un_boleto_devuelto_no_cuenta_como_vendido_ni_se_vuelve_a_vender(cliente, db):
    _, _, rifa, laura, _ = _preparar(db)
    boletos = vender(db, rifa, [10, 11, 12], laura)
    db.execute(
        text("UPDATE boletos SET estado = 'anulado', anulado_en = :f, motivo_anulacion = 'Devuelto' WHERE id = :i"),
        {"f": reloj.ahora(), "i": boletos[0].id},
    )
    db.commit()
    c = cliente.get(f"/rifas/{rifa.codigo}/numeros").json()["conteos"]
    assert (c["vendidos"], c["disponibles"]) == (2, 997)
    assert numeros.conteos(db, rifa.id, 1000) == servicio.conteos_de_rifas(db, [rifa])[rifa.id]
    assert numeros.conteos(db, rifa.id, 1000).vendidos == 2
    assert _reservar(cliente, rifa, [10]).status_code == 409


def test_numeros_con_conteos_bloques_y_mios(cliente, db):
    _rifador, _, rifa, _laura, token = _preparar(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender_masivo(db, rifa, 100, otro)  # 0000–0099 vendidos: bloque sin disponibles
    vender(db, rifa, [426], otro)
    assert _reservar(cliente, rifa, [412]).status_code == 201  # reservado por otra persona (sin sesión)
    assert _reservar(cliente, rifa, [427], token).status_code == 201

    r = cliente.get(f"/rifas/{rifa.codigo}/numeros", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["conteos"] == {
        "emitidos": 1000,
        "disponibles": 897,
        "reservados": 2,
        "vendidos": 101,
        "porcentaje_vendido": 10,
    }
    assert c["disponibles_texto"] == "897 disponibles"
    assert c["rango"] == "0000 a 0999"
    assert len(c["bloques"]) == 10
    assert c["bloques"][0] == {
        "desde": 0,
        "hasta": 99,
        "rango": "0000–0099",
        "disponibles": 0,
        "reservados": 0,
        "vendidos": 100,
        "texto": "Sin disponibles",
    }
    b4 = c["bloques"][4]
    assert b4["rango"] == "0400–0499" and b4["texto"] == "97 disponibles"
    assert (b4["reservados"], b4["vendidos"]) == (2, 1)
    assert c["tamano_bloque"] == 100 and c["max_rango"] == 1000
    assert "reservados" not in c and "vendidos" not in c  # sin listas completas
    assert c["mios"] == [427]
    assert c["max_numeros_por_compra"] == 100 and c["reserva_minutos"] == 10
    assert (
        c["rifa"]["linea"]
        == f"$ 80.000 · 1.000 boletos · Sorteo {c['rifa']['sorteo_texto'][:10]} · Lotería de Medellín"
    )

    # Sin sesión no hay «mios».
    assert cliente.get(f"/rifas/{rifa.codigo}/numeros").json()["mios"] == []


def test_rango_de_numeros_y_buscador(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender(db, rifa, [426, 427], otro)
    assert _reservar(cliente, rifa, [412]).status_code == 201
    mia = _reservar(cliente, rifa, [428], token)
    assert mia.status_code == 201

    url = f"/rifas/{rifa.codigo}/numeros/rango"
    r = cliente.get(url, params={"desde": 400, "hasta": 499}, headers=cabeceras(token))
    assert r.status_code == 200, r.text
    rango = r.json()
    assert rango["rango"] == "0400–0499" and len(rango["numeros"]) == 100
    por_numero = {n["numero"]: n for n in rango["numeros"]}
    assert por_numero[412]["estado_texto"] == "Reservado"
    assert por_numero[426]["estado_texto"] == "Vendido"
    assert por_numero[428] == {
        "numero": 428,
        "texto": "0428",
        "estado": "reservado",
        "estado_texto": "Tuyo",
        "tuyo": True,
        "reserva_id": mia.json()["id"],
    }
    assert por_numero[429]["estado_texto"] == "Disponible"

    r = cliente.get(url, params={"desde": 0, "hasta": 1000})
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Esta rifa va de 0000 a 0999."

    b = cliente.get(f"/rifas/{rifa.codigo}/numeros/427").json()
    assert b["estado"] == "vendido"
    assert b["mensaje"] == "0427 ya se vendió. Cercanos disponibles:"
    assert b["cercanos_texto"] == ["0424", "0425", "0429"]
    assert b["bloque_desde"] == 400
    b = cliente.get(f"/rifas/{rifa.codigo}/numeros/430").json()
    assert b["mensaje"] == "0430 · Disponible" and b["cercanos_disponibles"] == []
    b = cliente.get(f"/rifas/{rifa.codigo}/numeros/412").json()
    assert b["mensaje"].startswith("El 0412 está reservado. Si no se paga en 10 minutos")
    b = cliente.get(f"/rifas/{rifa.codigo}/numeros/428", headers=cabeceras(token)).json()
    assert b["tuyo"] is True and b["reserva_id"] == mia.json()["id"]
    assert b["mensaje"] == "El 0428 está guardado para ti. Falta pagarlo."
    r = cliente.get(f"/rifas/{rifa.codigo}/numeros/1000")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NUMERO_FUERA_DE_RANGO"


def test_rifa_de_100000_numeros_con_cinco_cifras(cliente, db):
    import time

    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100_000, precio=5_000, valor_premio=200_000_000)
    _, token = crear_usuario(db)

    c = cliente.get(f"/rifas/{rifa.codigo}/numeros").json()
    assert c["rango"] == "00000 a 99999"
    assert c["tamano_bloque"] == 1000 and len(c["bloques"]) == 100
    assert c["bloques"][75]["rango"] == "75000–75999" and c["bloques"][75]["disponibles"] == 1000

    inicio = time.monotonic()
    r = _reservar(cliente, rifa, [75427], token, al_azar=9)
    duracion = time.monotonic() - inicio
    assert r.status_code == 201, r.text
    assert len(r.json()["numeros"]) == 10 and "75427" in r.json()["numeros_texto"]
    assert duracion < 20, f"reservar al azar en 100.000 tardó {duracion:.1f} s"

    rid = r.json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    assert _avisar(cliente, db, ref, "aprobado").json()["efecto"] == "boletos_emitidos"
    db.expire_all()
    codigo = db.scalar(select(Boleto.codigo_verificacion).where(Boleto.numero == 75427))
    assert codigo.startswith("ENSAYO-CLV-75427-")
    v = cliente.get(f"/verificador/{codigo}").json()
    assert v["numero_texto"] == "75427"
    assert cliente.get(f"/rifas/{rifa.codigo}/numeros/5").json()["texto"] == "00005"


def test_numeros_de_rifa_que_no_esta_en_venta_es_404(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="autorizada")
    r = cliente.get(f"/rifas/{rifa.codigo}/numeros")
    assert r.status_code == 404
    assert r.json()["error"]["codigo"] == "RIFA_NO_ENCONTRADA"


def test_conteos_vencen_reservas_antes_de_contar(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    assert _reservar(cliente, rifa, [5, 6], token).status_code == 201
    ir_a(reloj.ahora() + timedelta(minutes=11))
    c = cliente.get(f"/rifas/{rifa.codigo}/numeros").json()
    assert c["conteos"]["reservados"] == 0 and c["mios"] == []
    assert all(b["reservados"] == 0 for b in c["bloques"])


# ---- C4 · Reservar ------------------------------------------------------------------------------


def test_reserva_con_sesion(cliente, db):
    _, _, rifa, laura, token = _preparar(db)
    r = _reservar(cliente, rifa, [428, 427], token)
    assert r.status_code == 201, r.text
    res = r.json()
    assert res["numeros"] == [427, 428] and res["numeros_texto"] == ["0427", "0428"]
    assert res["precio_unitario"] == 80_000 and res["total"] == 160_000
    assert res["total_texto"] == "$ 160.000"
    assert res["token_reserva"] is None and res["siguiente_paso"] == "C6"
    assert 590 <= res["segundos_restantes"] <= 600
    assert _estado_numero(db, rifa, 427) == "reservado"
    reserva = db.get(Reserva, res["id"])
    assert reserva.usuario_id == laura.id and reserva.token_huella is None


def test_reserva_al_azar(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    r = _reservar(cliente, rifa, [427], token, al_azar=3)
    assert r.status_code == 201, r.text
    assert len(r.json()["numeros"]) == 4 and 427 in r.json()["numeros"]
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"al_azar": 2}, headers=cabeceras(token))
    assert r.status_code == 201 and len(set(r.json()["numeros"])) == 2


def test_limite_de_100_numeros(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    r = _reservar(cliente, rifa, list(range(101)), token)
    assert r.status_code == 422
    assert r.json()["error"] == {
        "codigo": "LIMITE_NUMEROS",
        "mensaje": "Puedes elegir hasta 100 números por compra.",
        "detalles": {"maximo": 100},
    }
    r = _reservar(cliente, rifa, list(range(50)), token, al_azar=51)
    assert r.json()["error"]["codigo"] == "LIMITE_NUMEROS"
    assert _reservar(cliente, rifa, list(range(100)), token).status_code == 201


def test_rango_y_repetidos(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    r = _reservar(cliente, rifa, [1000], token)
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == "Esta rifa va de 0000 a 0999."
    r = _reservar(cliente, rifa, [427, 427], token)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NUMEROS_REPETIDOS"
    assert cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": []}).status_code == 422


def test_el_rifador_duenio_no_compra_en_su_rifa(cliente, db):
    _, token_rifador, rifa, _, _ = _preparar(db)
    r = _reservar(cliente, rifa, [427], token_rifador)
    assert r.status_code == 403
    assert r.json()["error"]["codigo"] == "RIFADOR_NO_COMPRA"


def test_panel_no_compra(cliente, db):
    _, _, rifa, _, _ = _preparar(db)
    _, token_admin = crear_admin(db)
    _, token_fiscal = crear_usuario(db, (Rol.FISCALIZADOR,))
    for t in (token_admin, token_fiscal):
        r = _reservar(cliente, rifa, [427], t)
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"


def test_despues_del_cierre_no_se_reserva(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    r = _reservar(cliente, rifa, [427], token)
    assert r.status_code == 409
    assert r.json()["error"]["codigo"] == "VENTAS_CERRADAS"


def test_rifa_no_en_venta_no_se_reserva(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="ventas_cerradas")
    r = _reservar(cliente, rifa, [427])
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_EN_VENTA"


def test_numero_vendido_responde_con_cercanos(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    vender(db, rifa, [427], otro)
    r = _reservar(cliente, rifa, [427], token)
    assert r.status_code == 409
    err = r.json()["error"]
    assert err["codigo"] == "NUMEROS_NO_DISPONIBLES"
    assert err["mensaje"] == "El 0427 ya se vendió. Cercanos disponibles: 0425, 0426 y 0428."
    assert err["detalles"]["no_disponibles"] == [427]
    assert err["detalles"]["cercanos_disponibles"] == [425, 426, 428]


def test_reserva_parcial_se_deshace_completa(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    assert _reservar(cliente, rifa, [428]).status_code == 201
    r = _reservar(cliente, rifa, [427, 428], token)
    assert r.status_code == 409
    err = r.json()["error"]
    assert err["detalles"]["no_disponibles"] == [428]
    assert err["detalles"]["disponibles_de_tu_seleccion"] == [427]
    assert err["mensaje"].startswith("El 0428 lo reservó otra persona mientras elegías.")
    assert _estado_numero(db, rifa, 427) == "disponible"  # rollback: el 0427 no quedó tomado
    assert db.scalar(select(func.count()).select_from(Reserva)) == 1


def test_reserva_vencida_libera_y_otro_puede_tomarla(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    assert _reservar(cliente, rifa, [427]).status_code == 201
    ir_a(reloj.ahora() + timedelta(minutes=11))
    assert _reservar(cliente, rifa, [427], token).status_code == 201


# ---- C5 · Reserva anónima → asociación → pago ---------------------------------------------------


def test_reserva_anonima_asociacion_y_pago(cliente, db):
    _, _, rifa, laura, token = _preparar(db)
    r = _reservar(cliente, rifa, [427])
    assert r.status_code == 201
    res = r.json()
    rid, token_reserva = res["id"], res["token_reserva"]
    assert token_reserva and res["siguiente_paso"] == "C5"
    reserva = db.get(Reserva, rid)
    assert reserva.usuario_id is None and reserva.token_huella and reserva.token_huella != token_reserva

    assert cliente.get(f"/reservas/{rid}").status_code == 404
    assert cliente.get(f"/reservas/{rid}", headers={"X-Token-Reserva": "otro"}).status_code == 404
    d = cliente.get(f"/reservas/{rid}", headers={"X-Token-Reserva": token_reserva})
    assert d.status_code == 200
    assert d.json()["numeros"][0]["estado_texto"] == "Tuyo"
    assert d.json()["compra"]["titular_texto"] is None

    # Pagar sin asociar: la reserva no es de esta cuenta.
    assert _pagar(cliente, rid, token).status_code == 404

    h = {**cabeceras(token), "X-Token-Reserva": token_reserva}
    a = cliente.post(f"/reservas/{rid}/asociacion", headers=h)
    assert a.status_code == 200, a.text
    det = a.json()
    assert det["con_dueno"] is True
    assert det["compra"]["titular_texto"] == ("El boleto queda a nombre de Laura Restrepo · C.C. terminada en 4821.")
    assert det["compra"]["boton"] == "Pagar $ 80.000"
    assert [m["clave"] for m in det["medios_pago"]] == ["pse", "tarjeta", "nequi", "daviplata"]
    # El token ya no sirve: desde aquí manda la sesión.
    assert cliente.get(f"/reservas/{rid}", headers={"X-Token-Reserva": token_reserva}).status_code == 404

    p = _pagar(cliente, rid, token)
    assert p.status_code == 201, p.text
    pago = p.json()
    assert pago["estado"] == "pendiente" and pago["monto"] == 80_000
    assert pago["url_pasarela"] == f"/ensayo/pasarela/{pago['referencia']}"
    assert pago["resumen"]["numeros"] == ["0427"] and pago["resumen"]["cantidad"] == 1
    assert pago["resumen"]["loteria"] == "Lotería de Medellín"

    pend = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert pend["tipo"] == "confirmando_pago" and pend["titulo"] == "Estamos confirmando tu pago"

    assert _avisar(cliente, db, pago["referencia"], "aprobado").json()["efecto"] == "boletos_emitidos"
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "boletos_emitidos"
    assert out["titulo"] == "Compra confirmada"
    assert out["confirmacion"]["texto"].startswith("Tu boleto 0427 ya está a tu nombre. El sorteo es el ")
    assert "No se hizo ningún cobro." in out["confirmacion"]["pie"]
    talon = out["boletos"][0]
    assert talon["etiqueta"] == "BOLETO DIGITAL"
    assert talon["numero_texto"] == "0427"
    assert talon["codigo_verificacion"].startswith("CLV-0427-")
    assert talon["qr_contenido"].endswith("/" + talon["codigo_verificacion"])
    assert {"rotulo": "TITULAR", "valor": "Laura R."} in talon["datos"]
    assert {"rotulo": "LOTERÍA", "valor": "Medellín"} in talon["datos"]
    assert {"rotulo": "VALOR", "valor": "$ 80.000"} in talon["datos"]
    assert "4821" not in str(out)
    # La marca de prueba vive en la base, pero no sale en nada que vea una persona.
    assert "ensayo" not in str(out).lower()
    assert db.scalar(select(Boleto.codigo_verificacion).where(Boleto.numero == 427)).startswith("ENSAYO-")

    db.expire_all()
    boleto = db.scalar(select(Boleto).where(Boleto.rifa_id == rifa.id))
    assert boleto.titular_id == laura.id
    assert boleto.titular_nombre == "Laura Restrepo" and boleto.titular_nombre_publico == "Laura R."
    assert boleto.precio_pagado == 80_000
    assert _estado_numero(db, rifa, 427) == "vendido"
    movs = list(db.scalars(select(MovimientoContable).where(MovimientoContable.pago_id == boleto.pago_id)))
    assert {(m.cuenta, m.debito, m.credito) for m in movs} == {
        ("pasarela_por_cobrar", 80_000, 0),
        ("custodia_compradores", 0, 80_000),
    }
    assert all(m.rifa_id == rifa.id for m in movs)


def test_pagar_sin_datos_completos(cliente, db):
    _, _, rifa, _, _ = _preparar(db)
    _, token = crear_usuario(db, datos_completos=False)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    r = _pagar(cliente, rid, token)
    assert r.status_code == 422
    assert r.json()["error"]["codigo"] == "DATOS_INCOMPLETOS"
    assert r.json()["error"]["detalles"] == {"pantalla": "C5", "paso": 3}


def test_un_solo_pago_pendiente_y_medio_valido(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    r = _pagar(cliente, rid, token, medio="efectivo")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MEDIO_DE_PAGO_INVALIDO"
    assert _pagar(cliente, rid, token).status_code == 201
    r = _pagar(cliente, rid, token, medio="nequi")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAGO_EN_CURSO"


def test_cancelar_reserva_libera(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427, 428], token).json()["id"]
    r = cliente.delete(f"/reservas/{rid}", headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["estado"] == "cancelada"
    assert _estado_numero(db, rifa, 427) == "disponible"
    assert cliente.delete(f"/reservas/{rid}", headers=cabeceras(token)).status_code == 409


# ---- Manejador del pago -------------------------------------------------------------------------


def test_pago_rechazado_conserva_la_reserva_y_se_paga_con_la_misma(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    primero = _pagar(cliente, rid, token).json()["referencia"]
    a = _avisar(cliente, db, primero, "rechazado")
    assert a.json()["efecto"] == "reserva_sigue_activa" and a.json()["estado_pago"] == "rechazado"
    assert _estado_numero(db, rifa, 427) == "reservado"
    assert db.get(Reserva, rid).estado == "activa"

    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "pago_fallido" and out["titulo"] == "El pago no se completó"
    assert out["textos"][0] == "La pasarela de pagos rechazó el pago. No se hizo ningún cobro."
    assert out["textos"][1].startswith("Tu número sigue apartado por ")
    assert out["accion"] == "Intentar de nuevo" and out["hubo_cobro"] is False
    assert out["referencia_intento"] == primero and out["reclamo"]
    assert out["numeros"][0]["tuyo"] is True

    # Nadie más lo puede tomar mientras tanto.
    _otro, token_otro = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    assert _reservar(cliente, rifa, [427], token_otro).status_code == 409

    r = _pagar(cliente, rid, token, medio="nequi")
    assert r.status_code == 201, r.text
    segundo = r.json()["referencia"]
    assert segundo != primero
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "confirmando_pago"
    assert _avisar(cliente, db, segundo, "aprobado").json()["efecto"] == "boletos_emitidos"

    # Si la pasarela cobró también el que había rechazado, ese dinero se devuelve: no sale otro boleto.
    tarde = _avisar(cliente, db, primero, "aprobado", "EV-TARDE")
    assert tarde.json()["efecto"] == "por_devolver"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 1
    assert _estado_numero(db, rifa, 427) == "vendido"


def test_el_rechazado_que_llega_aprobado_no_suelta_ni_paga_la_reserva_que_sigue(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    primero = _pagar(cliente, rid, token).json()["referencia"]
    _avisar(cliente, db, primero, "rechazado")
    segundo = _pagar(cliente, rid, token).json()["referencia"]
    assert _avisar(cliente, db, primero, "aprobado", "EV-TARDE").json()["efecto"] == "por_devolver"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0
    assert _estado_numero(db, rifa, 427) == "reservado"
    assert _avisar(cliente, db, segundo, "aprobado").json()["efecto"] == "boletos_emitidos"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 1


def test_reintentar_no_aparta_los_numeros_sin_fin(cliente, db):
    """Por muchos pagos que se rechacen, nunca pasa de los minutos de la reserva más los que da un pago."""
    _, _, rifa, _, token = _preparar(db)
    inicio = reloj.ahora()
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    creada = db.get(Reserva, rid).creada_en
    tope = creada + timedelta(minutes=10) + servicio.ESPERA_DEL_PAGO
    for minuto in (1, 9, 20, 28):
        ir_a(inicio + timedelta(minutes=minuto))
        r = _pagar(cliente, rid, token)
        assert r.status_code == 201, r.text
        db.expire_all()
        assert db.get(Reserva, rid).expira_en <= tope
        assert _avisar(cliente, db, r.json()["referencia"], "rechazado").json()["efecto"] == "reserva_sigue_activa"
    ir_a(tope + timedelta(seconds=1))
    assert _pagar(cliente, rid, token).json()["error"]["codigo"] == "RESERVA_VENCIDA"
    numeros.trabajo_liberar_reservas(db)
    assert _estado_numero(db, rifa, 427) == "disponible"
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "pago_fallido" and out["accion"] == "Volver a elegir"


def test_pago_rechazado_con_las_ventas_cerradas_libera_los_numeros(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    rifa.cierre_ventas_en = reloj.ahora() + timedelta(minutes=2)
    db.commit()
    ir_a(reloj.ahora() + timedelta(minutes=3))
    assert _avisar(cliente, db, ref, "rechazado").json()["efecto"] == "numeros_liberados"
    assert _estado_numero(db, rifa, 427) == "disponible"


def test_pago_rechazado_de_quien_ya_no_puede_comprar_libera_los_numeros(cliente, db, monkeypatch):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    control = proveedores.obtener("juego_responsable")

    def en_pausa(*_a, **_k):
        raise ErrorClover("CUENTA_EN_PAUSA", "Tu cuenta está en pausa.", 403)

    monkeypatch.setattr(type(control), "exigir_puede_comprar", staticmethod(en_pausa))
    assert _avisar(cliente, db, ref, "rechazado").json()["efecto"] == "numeros_liberados"
    assert _estado_numero(db, rifa, 427) == "disponible"


def test_cobrar_otro_valor_si_suelta_los_numeros(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    aviso = {"evento_id": "EV-VALOR", "referencia": ref, "resultado": "aprobado", "monto": 8_000}
    assert pagos.aplicar_resultado(db, aviso)["efecto"] == "por_devolver"
    assert _estado_numero(db, rifa, 427) == "disponible"
    assert db.get(Reserva, rid).estado == "cancelada"


def test_pago_rechazado_y_reserva_soltada(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    _avisar(cliente, db, ref, "rechazado")
    assert cliente.delete(f"/reservas/{rid}", headers=cabeceras(token)).status_code == 200
    assert _estado_numero(db, rifa, 427) == "disponible"
    assert db.get(Reserva, rid).estado == "cancelada"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0

    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "pago_fallido"
    assert out["titulo"] == "El pago no se completó"
    assert out["textos"] == [
        "La pasarela de pagos rechazó el pago. No se hizo ningún cobro.",
        "Tus números quedaron libres. Si quieres, puedes volver a elegirlos.",
    ]
    assert out["numeros"][0]["estado_texto"] == "Disponible"
    assert out["referencia_texto"].startswith(f"Referencia del intento: {ref} · ")
    assert out["reclamo"] == "¿Ves un cobro en tu cuenta? Abre un reclamo"


def test_pago_aprobado_despues_de_vencer_la_reserva_se_devuelve(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    ir_a(reloj.ahora() + timedelta(minutes=21))
    assert numeros.trabajo_liberar_reservas(db) == 1

    # Mientras la pasarela no responde, no se promete que no hubo cobro.
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["textos"][0] == (
        "El tiempo se acabó antes de que se confirmara el pago. Si llega a hacerse el cobro, te devolvemos todo."
    )
    assert out["hubo_cobro"] is False and out["reclamo"]

    a = _avisar(cliente, db, ref, "aprobado")
    assert a.status_code == 200
    assert a.json()["efecto"] == "por_devolver" and a.json()["estado_pago"] == "por_devolver"
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0
    assert _estado_numero(db, rifa, 427) == "disponible"
    assert db.get(Reserva, rid).estado == "vencida"
    pago = pagos.obtener_pago(db, ref)
    saldos = pagos.saldos(db, rifa.id)
    assert saldos.get("devoluciones_por_pagar") == -pago.monto
    assert "custodia_compradores" not in saldos

    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "reserva_vencida" and out["titulo"] == "Tu reserva venció"
    assert out["hubo_cobro"] is True
    assert "Te devolvemos $ 80.000 completos." in out["cobro_texto"]


def test_pago_aprobado_sin_correr_el_trabajo_tambien_se_devuelve(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ref = _pagar(cliente, rid, token).json()["referencia"]
    ir_a(reloj.ahora() + timedelta(minutes=21))
    assert _avisar(cliente, db, ref, "aprobado").json()["efecto"] == "por_devolver"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0


def test_con_el_pago_en_curso_el_numero_sigue_apartado(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ir_a(reloj.ahora() + timedelta(minutes=9))
    ref = _pagar(cliente, rid, token).json()["referencia"]
    ir_a(reloj.ahora() + timedelta(minutes=15))  # 24 minutos después de reservar: el banco aún no responde
    assert numeros.trabajo_liberar_reservas(db) == 0
    _otro, token_otro = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    assert _reservar(cliente, rifa, [427], token_otro).status_code == 409
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "confirmando_pago"

    assert _avisar(cliente, db, ref, "aprobado").json()["efecto"] == "boletos_emitidos"
    assert _estado_numero(db, rifa, 427) == "vendido"


def test_reserva_vencida_resultado_c8(cliente, db):
    _, _, rifa, _, token = _preparar(db)
    rid = _reservar(cliente, rifa, [427], token).json()["id"]
    ir_a(reloj.ahora() + timedelta(minutes=11))
    d = cliente.get(f"/reservas/{rid}", headers=cabeceras(token)).json()
    assert d["estado"] == "vencida" and d["segundos_restantes"] == 0 and d["vigente"] is False
    _otro, token_otro = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    assert _reservar(cliente, rifa, [427], token_otro).status_code == 201
    out = cliente.get(f"/reservas/{rid}/resultado", headers=cabeceras(token)).json()
    assert out["tipo"] == "reserva_vencida"
    assert out["textos"][0] == "Pasaron los 10 minutos y no recibimos el pago. No se hizo ningún cobro."
    assert out["numeros"][0]["estado_texto"] == "Reservado"
    assert out["aviso_numeros"] == "El 0427 ya no está disponible. Puedes elegir otro."
    assert out["reclamo"] is None
    assert _pagar(cliente, rid, token).json()["error"]["codigo"] == "RESERVA_VENCIDA"


# ---- C9 · C10 · Mis boletos ---------------------------------------------------------------------


def _sorteo(db, rifa, premio_mayor: str, ganador: int):
    s = Sorteo(
        rifa_id=rifa.id,
        intento=1,
        loteria_codigo=rifa.loteria_codigo,
        fecha_sorteo=rifa.fecha_sorteo,
        cifras=2,
        estado="confirmado",
        numero_premio_mayor=premio_mayor,
        serie="117",
        numero_ganador=ganador,
        resultado="ganador_vendido",
        confirmado_en=rifa.fecha_sorteo,
    )
    db.add(s)
    db.commit()
    return s


def test_mis_boletos_agrupados_y_detalle(cliente, db):
    rifador, _, moto, laura, token = _preparar(db)
    otro, _ = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    _comprar(cliente, db, moto, token, [427])

    nevera = crear_rifa(
        db,
        rifador,
        estado="sorteada",
        cantidad=100,
        precio=60_000,
        valor_premio=3_200_000,
        nombre="Nevera Samsung 400 L",
        loteria="bogota",
    )
    vender(db, nevera, [58], laura)
    _sorteo(db, nevera, "4058", 58)
    tele = crear_rifa(
        db,
        rifador,
        estado="sorteada",
        cantidad=100,
        precio=40_000,
        valor_premio=2_600_000,
        nombre="Televisor 55 pulgadas 4K",
        loteria="boyaca",
    )
    vender(db, tele, [12], laura)
    vender(db, tele, [76], otro)
    _sorteo(db, tele, "9276", 76)

    r = cliente.get("/boletos", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["resumen"] == "3 rifas · 3 boletos"
    assert (c["total"], c["pagina"], c["paginas"]) == (3, 1, 1)
    assert [g["seccion"] for g in c["items"]] == ["requiere_accion", "proximos", "realizados"]
    assert c["items"][0]["rifa"]["nombre"] == "Nevera Samsung 400 L"
    gan, prox, no = c["items"]
    assert gan["estado_texto"] == "Ganador" and gan["accion"] == "Reclamar mi premio"
    assert gan["resultado_texto"] == "Ganaste con el 0058." and gan["boletos"][0]["ganador"] is True
    assert prox["estado_texto"] == "En venta" and prox["boletos"][0]["numero_texto"] == "0427"
    assert prox["progreso"]["texto"] == "1 de 1.000 vendidos"
    assert prox["cuenta_regresiva"].startswith("Faltan ") and prox["segundos_para_sorteo"] > 0
    assert prox["sorteo_texto"].endswith("· 23:00 · Lotería de Medellín")
    assert no["estado_texto"] == "No ganador" and no["resultado_texto"] == "Ganó el 0076"

    f = cliente.get("/boletos", params={"estado": "por_sortear"}, headers=cabeceras(token)).json()
    assert [g["seccion"] for g in f["items"]] == ["proximos"]
    f = cliente.get("/boletos", params={"estado": "sorteados"}, headers=cabeceras(token)).json()
    assert [g["seccion"] for g in f["items"]] == ["requiere_accion", "realizados"]
    f = cliente.get("/boletos", params={"por_pagina": 2, "pagina": 2}, headers=cabeceras(token)).json()
    assert (f["total"], f["paginas"], len(f["items"])) == (3, 2, 1)
    assert f["items"][0]["seccion"] == "realizados"

    # C10: detalle del 0427.
    bid = prox["boletos"][0]["id"]
    d = cliente.get(f"/boletos/{bid}", headers=cabeceras(token))
    assert d.status_code == 200, d.text
    det = d.json()
    assert det["talon"]["numero_texto"] == "0427"
    assert det["titular_texto"] == "Laura Restrepo · C.C. terminada en 4821"
    assert det["estado"]["texto"] == "En venta"
    assert det["cifras"] == 3
    assert det["como_se_elige"][1] == (
        "Esta rifa tiene 1.000 boletos (0000 a 0999), así que cuentan las 3 últimas cifras. "
        "Si el premio mayor termina en 427, ganas."
    )
    assert [p["titulo"] for p in det["linea_tiempo"]] == [
        "Compra",
        "Cierre de ventas",
        "Sorteo",
        "Resultado",
        "Entrega del premio",
    ]
    assert [p["estado"] for p in det["linea_tiempo"]] == ["hecho", "actual", "pendiente", "pendiente", "pendiente"]
    assert det["linea_tiempo"][4]["texto"] == "La coordina Motos del Valle S.A.S. con la persona ganadora."
    assert det["sello"]["filas"][0]["titulo"] == "Rifador verificado"
    assert "1000004821" not in d.text

    # Ganador: la nevera.
    gid = gan["boletos"][0]["id"]
    g = cliente.get(f"/boletos/{gid}", headers=cabeceras(token)).json()
    assert g["estado"]["texto"] == "Ganador" and g["acciones"][0] == "Reclamar mi premio"
    assert g["linea_tiempo"][3]["texto"] == "Premio mayor 4058, serie 117. Ganó el 0058."
    assert "Si el premio mayor termina en 58, ganas." in g["como_se_elige"][1]


def test_boleto_de_otro_usuario_es_404(cliente, db):
    _, _, rifa, _laura, token = _preparar(db)
    _comprar(cliente, db, rifa, token, [427])
    boleto = db.scalar(select(Boleto))
    _, token_otro = crear_usuario(db, nombres="Otro", apellidos="Comprador")
    r = cliente.get(f"/boletos/{boleto.id}", headers=cabeceras(token_otro))
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "BOLETO_NO_ENCONTRADO"
    assert cliente.get(f"/boletos/{boleto.id}").status_code == 401


def test_mis_boletos_vacio(cliente, db):
    _, token = crear_usuario(db)
    c = cliente.get("/boletos", headers=cabeceras(token)).json()
    assert c["vacio"] is True and c["resumen"] == "0 rifas · 0 boletos"
    assert c["items"] == [] and c["total"] == 0


# ---- C15 · Verificador público ------------------------------------------------------------------


def test_verificador_boleto_valido_sin_datos_personales(cliente, db):
    _, _, rifa, laura, token = _preparar(db)
    _comprar(cliente, db, rifa, token, [427])
    codigo = db.scalar(select(Boleto.codigo_verificacion))
    r = cliente.get(f"/verificador/{codigo}")
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["resultado"] == "valido" and v["titulo"] == "Boleto válido"
    assert v["numero_texto"] == "0427" and v["titular"] == "Laura R."
    assert v["estado_boleto_texto"] == "Participa en el sorteo"
    assert v["estado_rifa_texto"] == "En venta"
    assert v["rifador"] == "Motos del Valle S.A.S." and v["autorizacion"] == "Res. 0000 de 2026"
    assert v["consultado_texto"].startswith("Consultado el ")
    assert [p["titulo"] for p in v["historial"]] == [
        "Rifa autorizada",
        "En venta",
        "Cierre de ventas",
        "Sorteo",
        "Resultado",
        "Entrega del premio",
    ]
    assert v["historial"][1]["texto"].endswith("· 1 de 1.000 vendidos")
    assert v["historial"][1]["estado"] == "hecho" and v["historial"][1]["en_curso"] is True
    # Nunca documento, correo, celular ni nombre completo.
    for dato in ("1000004821", "4821", laura.correo, "Restrepo"):
        assert dato not in r.text
    # Minúsculas y sin el prefijo de ensayo también valen.
    assert cliente.get(f"/verificador/{codigo.lower()}").status_code == 200
    corto = codigo.removeprefix("ENSAYO-")
    assert cliente.get(f"/verificador/{corto}").json()["codigo"] == corto == v["codigo"]


def test_verificador_codigo_inexistente_y_formato(cliente, db):
    r = cliente.get("/verificador/CLV-0427-7KQ9")
    assert r.status_code == 404
    err = r.json()["error"]
    assert err["codigo"] == "CODIGO_NO_ENCONTRADO"
    assert err["mensaje"].startswith("No encontramos ese código. Revisa que esté completo")
    assert err["detalles"]["aviso"] == "Si alguien te vendió un boleto por fuera de la app de Clover, no es válido."
    r = cliente.get("/verificador/CLV-04")
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == "Escribe el código completo: CLV-0000-XXXX."


def test_verificador_boleto_anulado_sin_titular(cliente, db):
    _, _, rifa, laura, _ = _preparar(db)
    boleto = vender(db, rifa, [311], laura)[0]
    db.execute(
        text(
            "UPDATE boletos SET estado = 'anulado', anulado_en = :f, "
            "motivo_anulacion = 'El pago fue reversado por el banco' WHERE id = :i"
        ),
        {"f": reloj.ahora(), "i": boleto.id},
    )
    db.commit()
    r = cliente.get(f"/verificador/{boleto.codigo_verificacion}")
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["resultado"] == "anulado" and v["titulo"] == "Boleto anulado"
    assert v["titular"] is None and "Laura" not in r.text
    assert v["motivo_anulacion"] == "El pago fue reversado por el banco"
    assert v["texto"] == "Este boleto ya no participa en el sorteo. Ese número no se vuelve a vender."
    assert v["anulado_texto"] is not None


def test_verificador_tiene_limite_de_consultas(cliente, db, monkeypatch):
    from app.core.config import obtener_settings

    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 2)
    assert cliente.get("/verificador/CLV-0000-AAAA").status_code == 404
    assert cliente.get("/verificador/CLV-0000-AAAA").status_code == 404
    r = cliente.get("/verificador/CLV-0000-AAAA")
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_CONSULTAS"


def test_manejador_de_compra_registrado_al_importar():
    from app.modulos.boletos import servicio

    manejador = pagos._MANEJADORES["compra_boletos"]
    assert manejador.al_aprobar is servicio.al_aprobar and manejador.al_rechazar is servicio.al_rechazar


def test_numeros_sugiere_el_primer_bloque_con_disponibles(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, _ = crear_usuario(db)
    ruta = f"/rifas/{rifa.codigo}/numeros"
    r = cliente.get(ruta).json()
    assert r["bloque_sugerido"] == r["bloques"][0]
    primero = r["bloques"][0]
    vender(db, rifa, list(range(int(primero["desde"]), int(primero["hasta"]) + 1)), ana)
    r = cliente.get(ruta).json()
    assert r["bloques"][0]["disponibles"] == 0 and r["bloque_sugerido"] == r["bloques"][1]
    # Dentro de un tramo sin disponibles no hay qué sugerir.
    tramo = cliente.get(ruta, params={"desde": int(primero["desde"]), "hasta": int(primero["hasta"])}).json()
    assert tramo["bloque_sugerido"] is None


def test_mis_boletos_no_consulta_mas_por_tener_mas_rifas(cliente, db):
    """Con 1.571 boletos tardaba hasta 10 s: hacía varias consultas por cada rifa."""
    rifador, _, moto, laura, token = _preparar(db)
    vender(db, moto, [1], laura)

    def consultas() -> tuple[int, int]:
        n = 0

        def contar(*_):
            nonlocal n
            n += 1

        event.listen(base.motor(), "before_cursor_execute", contar)
        try:
            r = cliente.get("/boletos", headers=cabeceras(token))
        finally:
            event.remove(base.motor(), "before_cursor_execute", contar)
        assert r.status_code == 200, r.text
        return n, r.json()["total"]

    consultas()  # la primera calienta lo que se guarda en memoria
    antes, una = consultas()
    for i in range(5):
        otra = crear_rifa(db, rifador, nombre=f"Moto {i}", loteria="bogota" if i % 2 else "boyaca")
        vender(db, otra, [i + 1, i + 20], laura)
    despues, seis = consultas()
    assert (una, seis) == (1, 6)
    assert despues == antes
