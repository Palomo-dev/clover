"""Fraude (A9): las reglas señalan y nunca bloquean; bloquear lo decide una persona con permiso y motivo."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select, text

from app.core import eventos, modulos, reloj
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.pagos.modelos import Pago
from app.modulos.soporte_control import alertas, reglas
from app.modulos.soporte_control.modelos import SopAlerta, SopBloqueo
from tests.fabricas import crear_rifa, crear_rifador, poblar_numeros, vender, vender_masivo
from tests.soporte_control.ayudas import codigo_error, comprador, equipo, eventos_bitacora


def _reservas_vencidas(db, rifa, usuario, n: int) -> None:  # type: ignore[no-untyped-def]
    for i in range(n):
        db.add(
            Reserva(
                rifa_id=rifa.id,
                usuario_id=usuario.id,
                estado="vencida",
                numeros=[900 + i],
                precio_unitario=rifa.precio_boleto,
                monto_total=rifa.precio_boleto,
                expira_en=reloj.ahora() - timedelta(minutes=1),
            )
        )
    db.commit()


def _pagos(db, rifa, usuario, estados: list[str]) -> None:  # type: ignore[no-untyped-def]
    for estado in estados:
        db.add(
            Pago(
                referencia=f"PG-{uuid.uuid4().hex[:10].upper()}",
                tipo="compra_boletos",
                estado=estado,
                monto=80_000,
                medio="pse",
                pagador_id=usuario.id,
                rifa_id=rifa.id,
                pasarela="simulada",
            )
        )
        db.commit()


def _escenario(db):  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    crear_rifador(db, "Otra Empresa S.A.S.")  # misma cuenta bancaria (banco, tipo y 4321) y mismo documento
    rifa = crear_rifa(db, rifador)
    a, _ = comprador(db, documento="52123456")
    b, _ = comprador(db, nombre="Karen")
    b.tipo_documento, b.numero_documento = "ce", "52123456"  # otra cuenta con el mismo número
    db.commit()
    c, _ = comprador(db, nombre="Juan")
    _reservas_vencidas(db, rifa, a, 5)
    _pagos(db, rifa, c, ["aprobado", "rechazado", "rechazado", "rechazado"])
    vender_masivo(db, rifa, 101, c)
    return rifa, a, b, c


def test_las_reglas_abren_alertas_y_no_bloquean_a_nadie(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _rifa, a, b, c = _escenario(db)
    _, hop = equipo(db, "operaciones")
    r = cliente.post("/admin/fraude/evaluaciones", headers=hop)
    assert r.status_code == 200, r.text
    por_regla = r.json()["por_regla"]
    assert por_regla["reservas_vencidas"] == 1
    assert por_regla["pagos_rechazados"] == 1
    assert por_regla["compra_masiva"] == 1
    assert por_regla["documento_compartido"] >= 1
    assert por_regla["cuenta_bancaria_compartida"] == 1
    assert r.json()["bloqueos"] == 0
    # Señalan, no condenan: ningún bloqueo, nadie bloqueado.
    assert db.scalar(select(func.count()).select_from(SopBloqueo)) == 0
    for u in (a, b, c):
        assert alertas.cuenta_bloqueada(db, u.id) is False
    # Cada alerta explica por qué y trae evidencia sin documentos completos.
    doc = db.scalar(
        select(SopAlerta).where(
            SopAlerta.regla == "documento_compartido", SopAlerta.evidencia["documento_ultimos4"].astext == "3456"
        )
    )
    assert doc is not None and "terminado en 3456" in doc.explicacion
    assert "52123456" not in str(doc.evidencia)
    assert doc.estado == "abierta" and doc.nivel == "alto"
    # Quedan en la bitácora como de una regla automática, sin persona.
    ev = eventos_bitacora(db, "alerta.abierta")
    assert ev and all(e.actor_id is None and e.actor_rol == "regla_automatica" for e in ev)
    # El resumen de A9 las cuenta y avisa que son sugerencias.
    resumen = cliente.get("/admin/casos/resumen", headers=hop).json()
    assert resumen["alertas"] >= 5 and "nada se bloquea" in resumen["aviso_alertas"]


def test_las_reglas_no_repiten_alertas_abiertas_ni_descartadas_con_la_misma_evidencia(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifa, a, _, _ = _escenario(db)
    _, hop = equipo(db, "operaciones")
    cliente.post("/admin/fraude/evaluaciones", headers=hop)
    r = cliente.post("/admin/fraude/evaluaciones", headers=hop)
    assert r.json()["alertas_nuevas"] == 0
    alerta = db.scalar(select(SopAlerta).where(SopAlerta.regla == "reservas_vencidas"))
    r = cliente.post(
        f"/admin/casos/{alerta.codigo}/decision",
        json={"decision": "descartar", "motivo_codigo": "falso_positivo_compra", "motivo_detalle": "Compra verificada"},
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "descartada"
    assert cliente.post("/admin/fraude/evaluaciones", headers=hop).json()["por_regla"]["reservas_vencidas"] == 0
    # Si la evidencia crece, se abre una nueva.
    _reservas_vencidas(db, rifa, a, 1)
    assert cliente.post("/admin/fraude/evaluaciones", headers=hop).json()["por_regla"]["reservas_vencidas"] == 1


def test_bloquear_exige_persona_permiso_y_motivo_y_queda_en_la_bitacora(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifa, a, b, _ = _escenario(db)
    yo, hop = equipo(db, "operaciones")
    cliente.post("/admin/fraude/evaluaciones", headers=hop)
    alerta = db.scalar(
        select(SopAlerta).where(
            SopAlerta.regla == "documento_compartido", SopAlerta.evidencia["documento_ultimos4"].astext == "3456"
        )
    )
    url = f"/admin/casos/{alerta.codigo}/decision"
    # Sin motivo: no.
    r = cliente.post(url, json={"decision": "bloquear", "usuarios": [b.codigo]}, headers=hop)
    assert r.status_code == 422 and codigo_error(r) == "MOTIVO_REQUERIDO"
    # Sin cuentas: no.
    r = cliente.post(
        url,
        json={"decision": "bloquear", "motivo_codigo": "cuentas_duplicadas", "motivo_detalle": "Mismo documento"},
        headers=hop,
    )
    assert r.status_code == 422 and codigo_error(r) == "CUENTAS_REQUERIDAS"
    # Una cuenta que no está en la alerta: no.
    extra, _ = comprador(db, nombre="Diana")
    r = cliente.post(
        url,
        json={
            "decision": "bloquear",
            "usuarios": [extra.codigo],
            "motivo_codigo": "cuentas_duplicadas",
            "motivo_detalle": "Mismo documento",
        },
        headers=hop,
    )
    assert r.status_code == 422 and codigo_error(r) == "CUENTA_FUERA_DE_LA_ALERTA"
    # Finanzas ve la alerta pero no decide.
    _, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    r = cliente.post(
        url,
        json={"decision": "descartar", "motivo_codigo": "falso_positivo_familia", "motivo_detalle": "Son familia"},
        headers=hfin,
    )
    assert r.status_code == 403
    assert db.scalar(select(func.count()).select_from(SopBloqueo)) == 0
    # Una persona de Operaciones bloquea solo a b, con motivo; pide pausar una entrega (sin dinero_entrega: no pausa).
    r = cliente.post(
        url,
        json={
            "decision": "bloquear",
            "usuarios": [b.codigo],
            "motivo_codigo": "cuentas_duplicadas",
            "motivo_detalle": "Mismo documento que otra cuenta",
            "pausar_entrega_rifa": rifa.codigo,
        },
        headers=hop,
    )
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert cuerpo["estado"] == "accion_tomada" and cuerpo["decision"] == "bloquear"
    assert cuerpo["decision_datos"]["bloqueadas"] == [b.codigo]
    assert cuerpo["decision_datos"]["entrega_pausada"] == {
        "rifa_codigo": rifa.codigo,
        "pausada": False,
    }  # sin entrega activa
    assert cuerpo["decidida_por"]["nombre"] == "Andrea Gómez"
    db.expire_all()
    assert alertas.cuenta_bloqueada(db, b.id) is True
    assert alertas.cuenta_bloqueada(db, a.id) is False
    ev = eventos_bitacora(db, "cuenta.bloqueada")
    assert len(ev) == 1 and ev[0].actor_id == yo.id and ev[0].datos["motivo_codigo"] == "cuentas_duplicadas"
    assert eventos_bitacora(db, "alerta.decidida")[0].actor_id == yo.id
    # Ya decidida: no se decide otra vez.
    r = cliente.post(
        url, json={"decision": "descartar", "motivo_codigo": "otro", "motivo_detalle": "x" * 25}, headers=hop
    )
    assert r.status_code == 409 and codigo_error(r) == "ALERTA_CERRADA"
    # «Deshacer»: levantar el bloqueo con motivo.
    r = cliente.post(
        f"/admin/usuarios/{b.codigo}/bloqueo/levantamiento",
        json={"motivo_codigo": "bloqueo_por_error", "motivo_detalle": "Eran hermanos"},
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "levantado"
    db.expire_all()
    assert alertas.cuenta_bloqueada(db, b.id) is False
    assert eventos_bitacora(db, "cuenta.desbloqueada")


def test_bloqueo_directo_y_sus_limites(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, _ = comprador(db)
    _, hop = equipo(db, "operaciones")
    colega, _ = equipo(db, "finanzas", "Camila", "Ríos")
    cuerpo = {"motivo_codigo": "suplantacion", "motivo_detalle": "Documento de otra persona"}
    r = cliente.post(f"/admin/usuarios/{colega.codigo}/bloqueo", json=cuerpo, headers=hop)
    assert r.status_code == 409 and codigo_error(r) == "CUENTA_DEL_EQUIPO"
    assert cliente.post(f"/admin/usuarios/{u.codigo}/bloqueo", json=cuerpo, headers=hop).status_code == 201
    r = cliente.post(f"/admin/usuarios/{u.codigo}/bloqueo", json=cuerpo, headers=hop)
    assert r.status_code == 409 and codigo_error(r) == "CUENTA_YA_BLOQUEADA"
    lista = cliente.get("/admin/bloqueos", headers=hop).json()
    assert lista["total"] == 1 and lista["items"][0]["usuario"]["codigo"] == u.codigo
    _, hmod = equipo(db, "moderacion", "Santiago", "Mejía")
    r = cliente.post(
        f"/admin/usuarios/{u.codigo}/bloqueo/levantamiento",
        json={"motivo_codigo": "bloqueo_por_error", "motivo_detalle": "Error de digitación"},
        headers=hmod,
    )
    assert r.status_code == 403  # moderación no tiene reclamos.bloquear


def test_evento_de_pago_rechazado_dispara_la_regla_al_momento(db) -> None:  # type: ignore[no-untyped-def]
    reglas_registradas = eventos.suscriptores("pago.estado_cambiado")
    if reglas.al_cambiar_pago not in reglas_registradas:
        eventos.suscribir("pago.estado_cambiado", reglas.al_cambiar_pago)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    c, _ = comprador(db)
    _pagos(db, rifa, c, ["rechazado", "rechazado", "rechazado"])
    eventos.publicar(
        db,
        "pago.estado_cambiado",
        {
            "referencia": "PG-X",
            "tipo": "compra_boletos",
            "desde": "pendiente",
            "hacia": "rechazado",
            "pagador_id": str(c.id),
            "rifa_id": str(rifa.id),
        },
    )
    db.commit()
    alerta = db.scalar(select(SopAlerta).where(SopAlerta.regla == "pagos_rechazados"))
    assert alerta is not None and str(c.id) in alerta.usuarios
    assert "Los últimos 3 pagos" in alerta.explicacion
    assert db.scalar(select(func.count()).select_from(SopBloqueo)) == 0


def test_bloqueo_en_chat_reportado_por_mensajes_y_su_decision(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    if reglas.al_contacto_bloqueado not in eventos.suscriptores("mensaje.contacto_bloqueado"):
        eventos.suscribir("mensaje.contacto_bloqueado", reglas.al_contacto_bloqueado)
    decididas: list[dict] = []
    # Solo mientras dura esta prueba: un oyente suelto les queda puesto a las que siguen.
    oyentes = [*eventos.suscriptores("alerta.decidida"), lambda _db, d: decididas.append(d)]
    monkeypatch.setitem(eventos._suscriptores, "alerta.decidida", oyentes)
    rifador, _ = crear_rifador(db, "Electro Antioquia S.A.S.")
    rifa = crear_rifa(db, rifador)
    ganador, _ = comprador(db, nombre="Juan")
    eventos.publicar(
        db,
        "mensaje.contacto_bloqueado",
        {
            "emisor_id": str(rifador.id),
            "receptor_id": str(ganador.id),
            "rifa_codigo": rifa.codigo,
            "tipo": "enlace_pago",
            "extracto": "págalo aquí: [enlace de pago bloqueado]",
            "conversacion_ref": "CONV-1",
            "mensaje_ref": "MSG-1",
        },
    )
    db.commit()
    _, hop = equipo(db, "operaciones")
    cola = cliente.get("/admin/casos?pestana=chats", headers=hop).json()
    assert cola["total"] == 1
    item = cola["items"][0]
    assert item["asunto"] == "Enlace de pago bloqueado" and item["nivel"] == "alto"
    detalle = cliente.get(f"/admin/casos/{item['codigo']}", headers=hop).json()
    assert "Electro Antioquia S.A.S." in detalle["explicacion"]
    assert detalle["decisiones"] == ["escalar", "levantar_bloqueo", "mantener_bloqueo"]
    # Levantar el bloqueo pide motivo de su lista.
    url = f"/admin/casos/{item['codigo']}/decision"
    r = cliente.post(url, json={"decision": "levantar_bloqueo"}, headers=hop)
    assert r.status_code == 422
    r = cliente.post(
        url,
        json={
            "decision": "mantener_bloqueo",
            "mensaje_al_usuario": "La entrega del premio no tiene ningún costo.",
            "mensaje_para": ganador.codigo,
            "proponer_advertencia": True,
        },
        headers=hop,
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "accion_tomada"
    assert r.json()["decision_datos"]["advertencia_propuesta"] is True
    assert decididas and decididas[-1]["mensaje_ref"] == "MSG-1" and decididas[-1]["proponer_advertencia"] is True
    # El rifador no quedó bloqueado: la advertencia la decide Sanciones.
    assert alertas.cuenta_bloqueada(db, rifador.id) is False


def test_escalar_una_alerta(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _escenario(db)
    _, hop = equipo(db, "operaciones")
    cliente.post("/admin/fraude/evaluaciones", headers=hop)
    alerta = db.scalar(select(SopAlerta).where(SopAlerta.regla == "compra_masiva"))
    r = cliente.post(
        f"/admin/casos/{alerta.codigo}/escalamiento",
        json={"area": "cumplimiento", "motivo_codigo": "posible_fraude", "motivo_detalle": "Revisar con Cumplimiento"},
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "escalada" and r.json()["area"] == "cumplimiento"
    assert poblar_numeros is not None


def test_compra_masiva_cuenta_varias_compras_seguidas_de_la_misma_persona(db) -> None:  # type: ignore[no-untyped-def]
    """Una compra de 100 está permitida y no es sospechosa; repetirla en la misma ventana, sí."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    una, _ = comprador(db)
    otra, _ = comprador(db, nombre="Karen")

    def compra(quien, desde: int, cuantos: int) -> None:  # type: ignore[no-untyped-def]
        """Boletos de una sola compra: comparten la reserva."""
        boletos = vender(db, rifa, list(range(desde, desde + cuantos)), quien)
        reserva = uuid.uuid4()
        db.execute(text("SET LOCAL session_replication_role = replica"))
        for b in boletos:
            db.get(Boleto, b.id).reserva_id = reserva
        db.commit()

    compra(una, 0, 100)
    compra(otra, 200, 50)
    assert reglas.compra_masiva(db) == 0, "una sola compra de 100 no abre alerta"
    compra(otra, 300, 50)
    assert reglas.compra_masiva(db) == 0, "dos compras que suman 100 justos tampoco"
    compra(una, 400, 1)
    assert reglas.compra_masiva(db) == 1
    db.commit()
    alerta = db.scalar(select(SopAlerta).where(SopAlerta.regla == "compra_masiva"))
    assert alerta.evidencia["boletos"] == 101 and alerta.evidencia["compras"] == 2

    # El umbral es un parámetro.
    db.execute(
        text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = 'sop_regla_compra_masiva'"),
        {"v": '{"ventana_minutos": 10, "boletos": 99, "compras": 2}'},
    )
    db.commit()
    assert reglas.compra_masiva(db) == 1, "con 99, la segunda persona también pasa"
    # Fuera de la ventana no cuenta.
    reloj.fijar_desplazamiento(timedelta(minutes=30))
    db.execute(text("DELETE FROM sop_alertas"))
    assert reglas.compra_masiva(db) == 0
    db.rollback()


@pytest.mark.skipif("social_mensajes" not in {m.nombre for m in modulos.activos()}, reason="sin sanciones")
def test_la_advertencia_de_un_caso_la_aprueba_otra_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    if reglas.al_contacto_bloqueado not in eventos.suscriptores("mensaje.contacto_bloqueado"):
        eventos.suscribir("mensaje.contacto_bloqueado", reglas.al_contacto_bloqueado)
    rifador, _ = crear_rifador(db, "Electro Antioquia S.A.S.")
    rifa = crear_rifa(db, rifador)
    ganador, _ = comprador(db, nombre="Juan")
    datos = {
        "emisor_id": str(rifador.id),
        "receptor_id": str(ganador.id),
        "rifa_codigo": rifa.codigo,
        "tipo": "enlace_pago",
        "extracto": "págalo aquí: [enlace de pago bloqueado]",
        "conversacion_ref": "CONV-9",
        "mensaje_ref": "MSG-9",
    }
    eventos.publicar(db, "mensaje.contacto_bloqueado", datos)
    db.commit()
    _, ha = equipo(db, "operaciones")
    _, hb = equipo(db, "superadministrador", "Daniel", "Cárdenas")
    caso = cliente.get("/admin/casos?pestana=chats", headers=ha).json()["items"][0]["codigo"]
    ajena, _ = comprador(db, nombre="Karen")
    cuerpo = {"decision": "mantener_bloqueo", "proponer_advertencia": True}
    r = cliente.post(f"/admin/casos/{caso}/decision", json={**cuerpo, "advertencia_para": ajena.codigo}, headers=ha)
    assert r.status_code == 422 and codigo_error(r) == "CUENTA_REQUERIDA"
    r = cliente.post(f"/admin/casos/{caso}/decision", json=cuerpo, headers=ha)
    assert r.status_code == 200, r.text
    sancion = r.json()["decision_datos"]["advertencia"]
    pendientes = cliente.get("/admin/sanciones?pestana=pendientes", headers=hb).json()["items"]
    assert [s["codigo"] for s in pendientes] == [sancion]
    url = f"/admin/sanciones/{sancion}/segunda-aprobacion"
    r = cliente.post(url, json={}, headers=ha)
    assert r.status_code in (403, 409) and codigo_error(r) in ("MISMA_PERSONA", "SIN_PERMISO"), r.text
    assert not eventos_bitacora(db, "sancion.aplicada")
    r = cliente.post(url, json={}, headers=hb)
    assert r.status_code == 200, r.text
    assert cliente.get(f"/admin/sanciones/{sancion}", headers=hb).json()["sancion"]["estado"] == "vigente"
    assert len(eventos_bitacora(db, "sancion.aplicada")) == 1
    assert cliente.post(url, json={}, headers=hb).status_code == 409
    assert cliente.get("/admin/sanciones?pestana=pendientes", headers=hb).json()["items"] == []
