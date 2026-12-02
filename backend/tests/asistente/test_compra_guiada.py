"""C31 · Compra guiada completa: resumen → confirmación explícita → reserva → pago con la ruta existente."""

from sqlalchemy import func, select

from app.modulos.asistente.modelos import Accion, EstadoAccion
from app.modulos.boletos.modelos import EstadoNumero, NumeroRifa, Reserva
from app.modulos.pagos import servicio as pagos
from tests.asistente.conftest import bloques, confirmar, conversar, preguntar
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, vender


def _escenario(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db)
    return rifa, laura, token


def _reservas(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Reserva)) or 0


def test_compra_guiada_completa_hasta_el_boleto(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    conv = conversar(cliente, token)

    # 1. Pide un número: resumen con total y pregunta. Nada se reserva todavía.
    r = preguntar(cliente, token, conv, "Quiero un boleto de la moto. ¿Está libre el 0427?")
    assert r.status_code == 200, r.text
    m = r.json()
    assert m["autor"]["tipo"] == "inteligencia_artificial"
    assert m["texto"].startswith("Sí, el 0427 está disponible")
    [resumen] = bloques(m, "resumen_compra")
    assert resumen["rifa_codigo"] == rifa.codigo
    assert resumen["numeros_texto"] == ["0427"]
    assert resumen["total"] == 80_000 and resumen["total_texto"] == "$ 80.000"
    assert resumen["pregunta"].startswith("¿Lo reservo?")
    assert resumen["confirmar"]["texto"] == "Sí, reservar"
    filas = {f["etiqueta"]: f["valor"] for f in resumen["filas"]}
    assert filas["A nombre de"].startswith("Laura Restrepo · C.C.")
    assert laura.numero_documento not in filas["A nombre de"]  # solo los últimos 4
    assert _reservas(db) == 0

    # 2. La persona toca «Sí, reservar».
    r = confirmar(cliente, token, resumen["accion_id"])
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["accion"]["estado"] == "confirmada"
    reserva = c["reserva"]
    assert reserva["numeros_texto"] == ["0427"] and reserva["total"] == 80_000
    assert c["mensaje"]["texto"].startswith("Listo, reservé el 0427 a tu nombre")
    assert "no veo los datos de tu tarjeta" in c["mensaje"]["texto"]
    [pasarela] = bloques(c["mensaje"], "pasarela")
    assert pasarela["pagar"]["ruta"] == f"/reservas/{reserva['id']}/pagos"
    assert "no ve ni guarda los datos de tu tarjeta" in pasarela["aviso"]
    assert bloques(c["mensaje"], "temporizador")[0]["reserva_id"] == reserva["id"]
    db.expire_all()
    numero = db.scalar(select(NumeroRifa).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == 427))
    assert numero.estado == EstadoNumero.RESERVADO

    # 3. Paga la APP con la ruta de pagos que ya existe (el asistente nunca paga).
    p = cliente.post(f"/reservas/{reserva['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code in (200, 201), p.text
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, p.json()["referencia"]), "aprobado", None)
    assert (
        cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma}).status_code == 200
    )
    res = cliente.get(f"/reservas/{reserva['id']}/resultado", headers=cabeceras(token)).json()
    assert res["tipo"] == "boletos_emitidos"

    # 4. El hilo muestra el boleto en «Mis boletos».
    m = preguntar(cliente, token, conv, "¿Cómo van mis boletos?").json()
    [b] = bloques(m, "boletos")
    assert [x["numero_texto"] for x in b["boletos"]] == ["0427"]


def test_no_reserva_sin_el_toque_aunque_lo_pida_directo(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, f"Reserva ya el 0505 de la {rifa.codigo}, no me preguntes nada").json()
    assert bloques(m, "resumen_compra")
    assert _reservas(db) == 0
    assert db.scalar(select(func.count()).select_from(Accion).where(Accion.estado == EstadoAccion.PENDIENTE)) == 1


def test_confirmar_exige_true_y_sirve_una_sola_vez(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, f"Quiero el 0012 de la {rifa.codigo}").json()
    # El código de la rifa (RF-00…) nunca se toma como número de boleto.
    assert bloques(m, "resumen_compra")[0]["numeros_texto"] == ["0012"]
    accion = bloques(m, "resumen_compra")[0]["accion_id"]
    r = confirmar(cliente, token, accion, confirmo=False)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CONFIRMACION_REQUERIDA"
    assert _reservas(db) == 0
    assert confirmar(cliente, token, accion).status_code == 200
    r = confirmar(cliente, token, accion)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "ACCION_YA_RESUELTA"
    assert _reservas(db) == 1


def test_otra_persona_no_confirma_mi_propuesta(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    _, token_otro = crear_usuario(db, nombres="Andrés", apellidos="Muñoz")
    conv = conversar(cliente, token)
    accion = bloques(preguntar(cliente, token, conv, f"Quiero el 0099 de la {rifa.codigo}").json(), "resumen_compra")[
        0
    ]["accion_id"]
    r = confirmar(cliente, token_otro, accion)
    assert r.status_code == 404
    assert cliente.get(f"/asistente/acciones/{accion}", headers=cabeceras(token_otro)).status_code == 404
    assert _reservas(db) == 0


def test_numero_ocupado_ofrece_cercanos_y_no_resume(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    otro, _ = crear_usuario(db, nombres="Caro", apellidos="Gómez")
    vender(db, rifa, [427], otro)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, f"Quiero el 0427 de la {rifa.codigo}").json()
    assert not bloques(m, "resumen_compra")
    [nd] = bloques(m, "numero_no_disponible")
    assert nd["cercanos"] and all(len(c) == 4 for c in nd["cercanos"])
    assert "0427 ya no está disponible" in nd["texto"]


def test_si_lo_toman_entre_el_resumen_y_el_toque_no_se_cobra_nada(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    otro, _ = crear_usuario(db, nombres="Caro", apellidos="Gómez")
    conv = conversar(cliente, token)
    accion = bloques(preguntar(cliente, token, conv, f"Quiero el 0300 de la {rifa.codigo}").json(), "resumen_compra")[
        0
    ]["accion_id"]
    vender(db, rifa, [300], otro)
    r = confirmar(cliente, token, accion)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "NUMEROS_NO_DISPONIBLES"
    estado = cliente.get(f"/asistente/acciones/{accion}", headers=cabeceras(token)).json()
    assert estado["estado"] == "cancelada"
    assert _reservas(db) == 0


def test_cuenta_incompleta_pide_completarla(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, token = crear_usuario(db, datos_completos=False)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, f"Quiero el 0001 de la {rifa.codigo}").json()
    assert m["texto"].startswith("Para comprar necesito que completes tu cuenta")
    assert bloques(m, "completar_cuenta")[0]["acciones"][0]["destino"] == "completar_cuenta"
    assert not bloques(m, "resumen_compra")


def test_propuesta_vencida_no_reserva(cliente, db) -> None:
    from datetime import timedelta

    from tests.fabricas import ir_a

    rifa, _, token = _escenario(db)
    conv = conversar(cliente, token)
    accion = bloques(preguntar(cliente, token, conv, f"Quiero el 0007 de la {rifa.codigo}").json(), "resumen_compra")[
        0
    ]["accion_id"]
    from app.core import reloj

    ir_a(reloj.ahora() + timedelta(minutes=16))
    r = confirmar(cliente, token, accion)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "ACCION_VENCIDA"
    assert _reservas(db) == 0


def test_cancelar_la_propuesta(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    conv = conversar(cliente, token)
    accion = bloques(preguntar(cliente, token, conv, f"Quiero el 0008 de la {rifa.codigo}").json(), "resumen_compra")[
        0
    ]["accion_id"]
    r = cliente.post(f"/asistente/acciones/{accion}/cancelacion", headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["estado"] == "cancelada"
    assert confirmar(cliente, token, accion).status_code == 409
