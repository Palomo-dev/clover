"""Doble aprobación genérica (COMUN §8.3) con la acción «configuracion.cambiar_parametro», y motivos (§8.2)."""

from collections.abc import Iterator

import pytest
from sqlalchemy import select

from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Rol
from app.modulos.aprobaciones import servicio
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from tests.fabricas import cabeceras, crear_usuario

DETALLE = "El comité de producto aprobó la tarifa nueva para 2027."


def _pedido(clave: str = "comision_plataforma_pb", valor=900, **extra) -> dict:
    return {
        "accion": "configuracion.cambiar_parametro",
        "objeto_id": clave,
        "motivo_codigo": extra.pop("motivo_codigo", "comite_producto"),
        "motivo_detalle": extra.pop("motivo_detalle", DETALLE),
        "datos": {"valor": valor},
    }


@pytest.fixture
def equipo(db):
    _, t_fin = crear_usuario(db, (Rol.FINANZAS,), "Camila", "Ríos")
    _, t_super = crear_usuario(db, (Rol.SUPERADMINISTRADOR,), "Daniel", "Cárdenas")
    _, t_super2 = crear_usuario(db, (Rol.ADMINISTRADOR,), "Andrea", "Gómez")
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,), "Julián", "Torres")
    return {"fin": cabeceras(t_fin), "super": cabeceras(t_super), "super2": cabeceras(t_super2), "op": cabeceras(t_op)}


@pytest.fixture
def accion_temporal() -> Iterator[list[str]]:
    registradas: list[str] = []
    yield registradas
    for a in registradas:
        servicio._ACCIONES.pop(a, None)


def _acciones_bitacora(db) -> list[str]:
    return [e.accion for e in db.scalars(select(EventoAuditoria).order_by(EventoAuditoria.id))]


def test_quien_pide_no_aprueba_ni_rechaza(cliente, db, equipo):
    r = cliente.post("/admin/aprobaciones", headers=equipo["super"], json=_pedido())
    assert r.status_code == 201, r.text
    ap = r.json()
    assert ap["estado"] == "pendiente" and ap["codigo"].startswith("DA-")
    assert ap["puedes_aprobar"] is False and ap["puedes_cancelar"] is True
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super"], json={})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(
        f"/admin/aprobaciones/{ap['id']}/rechazo", headers=equipo["super"], json={"motivo_detalle": DETALLE}
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    assert catalogo.parametros(db).comision_plataforma_pb == 800


def test_otra_persona_aprueba_y_el_parametro_cambia(cliente, db, equipo):
    ap = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido()).json()
    assert ap["datos"]["valor_anterior"] == 800 and ap["motivo"]["texto"]
    assert ap["primera"]["quien"]["nombre"] == "Camila Ríos"
    pend = cliente.get("/admin/pendientes", headers=equipo["op"]).json()
    assert pend["aprobaciones"]["pendientes"] == 1 and pend["aprobaciones"]["mas_antiguo"]
    # Operaciones no tiene configuracion.aprobar.
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["op"], json={})
    assert r.status_code == 403 and r.json()["error"]["detalles"]["permiso"] == "configuracion.aprobar"
    # Desde el punto de vista de Daniel, puede aprobar.
    vista = cliente.get(f"/admin/aprobaciones/{ap['codigo']}", headers=equipo["super"]).json()
    assert vista["puedes_aprobar"] is True and vista["razon"] is None
    r = cliente.post(
        f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super"], json={"nota": "Leído y conforme."}
    )
    assert r.status_code == 200, r.text
    hecha = r.json()
    assert hecha["estado"] == "aprobada"
    assert hecha["segunda"]["quien"]["nombre"] == "Daniel Cárdenas" and hecha["segunda"]["nota"] == "Leído y conforme."
    assert hecha["resultado"] == {"clave": "comision_plataforma_pb", "antes": 800, "despues": 900}
    db.expire_all()
    assert catalogo.parametros(db).comision_plataforma_pb == 900
    publico = {p["clave"]: p["valor"] for p in cliente.get("/parametros").json()["parametros"]}
    assert publico["comision_plataforma_pb"] == 900
    acciones = _acciones_bitacora(db)
    assert {"aprobacion.pedida", "aprobacion.aprobada", "configuracion.parametro_cambiado"} <= set(acciones)
    # Ya aprobada: no se vuelve a aprobar.
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super2"], json={})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "TRANSICION_NO_PERMITIDA"
    pend = cliente.get("/admin/pendientes", headers=equipo["op"]).json()
    assert pend["aprobaciones"]["pendientes"] == 0


def test_rechazo_con_motivo(cliente, db, equipo):
    ap = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido()).json()
    url = f"/admin/aprobaciones/{ap['id']}/rechazo"
    r = cliente.post(url, headers=equipo["super"], json={"motivo_detalle": "corto"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    assert r.json()["error"]["detalles"]["minimo"] == 10
    r = cliente.post(url, headers=equipo["super"], json={"motivo_detalle": "La tarifa todavía no está firmada."})
    assert r.status_code == 200, r.text
    rechazada = r.json()
    assert rechazada["estado"] == "rechazada"
    assert rechazada["rechazo"]["motivo_detalle"] == "La tarifa todavía no está firmada."
    assert rechazada["rechazo"]["quien"]["nombre"] == "Daniel Cárdenas"
    assert catalogo.parametros(db).comision_plataforma_pb == 800
    assert "aprobacion.rechazada" in _acciones_bitacora(db)


def test_cancelacion_solo_de_quien_pidio(cliente, db, equipo):
    ap = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido()).json()
    url = f"/admin/aprobaciones/{ap['id']}/cancelacion"
    r = cliente.post(url, headers=equipo["super"])
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_QUIEN_PIDIO"
    r = cliente.post(url, headers=equipo["fin"])
    assert r.status_code == 200 and r.json()["estado"] == "cancelada" and r.json()["cancelada_en"]
    # Retirado el pedido, se puede pedir de nuevo.
    assert cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido()).status_code == 201
    assert "aprobacion.cancelada" in _acciones_bitacora(db)


def test_motivo_y_valor_se_validan_en_el_servidor(cliente, db, equipo):
    h = equipo["fin"]
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido(motivo_detalle="corto"))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    assert r.json()["error"]["detalles"] == {"lista": "configuracion", "minimo": 10, "campo": "motivo_detalle"}
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido(motivo_codigo=""))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido(motivo_codigo="porque_si"))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_DESCONOCIDO"
    for clave, valor in (
        ("comision_plataforma_pb", "nueve"),
        ("comision_plataforma_pb", True),
        ("comision_plataforma_pb", 12_000),
        ("comision_plataforma_pb", -1),
        ("devolver_si_no_se_autoriza", 1),
        ("medios_pago", []),
        ("verificacion_hora_limite", "6 pm"),
    ):
        r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido(clave, valor))
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "VALOR_INVALIDO", (clave, valor, r.text)
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido("comision_plataforma_pb", 800))
    assert r.json()["error"]["codigo"] == "SIN_CAMBIOS"
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido("no_existe", 1))
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "PARAMETRO_INEXISTENTE"
    r = cliente.post("/admin/aprobaciones", headers=h, json={**_pedido(), "accion": "rifa.borrar"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ACCION_DESCONOCIDA"
    # Valores válidos de otros tipos.
    for clave, valor in (("devolver_si_no_se_autoriza", False), ("verificacion_hora_limite", "17:30")):
        assert cliente.post("/admin/aprobaciones", headers=h, json=_pedido(clave, valor)).status_code == 201
    # Un solo pedido pendiente por objeto.
    assert cliente.post("/admin/aprobaciones", headers=h, json=_pedido()).status_code == 201
    r = cliente.post("/admin/aprobaciones", headers=h, json=_pedido(valor=950))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "APROBACION_PENDIENTE"


def test_si_la_accion_falla_al_aprobar_nada_cambia(cliente, db, equipo, accion_temporal):
    def al_aprobar(db_, aprobacion, actor):
        param = db_.get(Parametro, "pasarela_pb")
        param.valor = 1  # escribe algo… y luego falla
        db_.flush()
        raise ErrorClover("OPERADOR_NO_DISPONIBLE", "El operador no respondió. Inténtalo más tarde.", 503)

    servicio.registrar_accion(
        "prueba.falla", "parametro", "configuracion.proponer", "configuracion.aprobar", al_aprobar,
        lista_motivos="configuracion",
    )  # fmt: skip
    accion_temporal.append("prueba.falla")
    pedido = {**_pedido(), "accion": "prueba.falla", "objeto_id": "pasarela_pb"}
    ap = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=pedido).json()
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super"], json={})
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "OPERADOR_NO_DISPONIBLE"
    db.expire_all()
    assert catalogo.parametros(db).pasarela_pb == 290
    assert cliente.get(f"/admin/aprobaciones/{ap['id']}", headers=equipo["op"]).json()["estado"] == "pendiente"
    assert "aprobacion.aprobada" not in _acciones_bitacora(db)


def test_separacion_de_funciones_por_accion(cliente, db, equipo, accion_temporal):
    bloqueado = {}

    def separacion(db_, aprobacion, actor, paso):
        if paso == "aprobar" and actor.id == bloqueado.get("id"):
            return "Rechazaste esta rifa: la reapertura la aprueba otra persona."
        return None

    servicio.registrar_accion(
        "prueba.separada", "rifa", "configuracion.proponer", "configuracion.aprobar", lambda *_: {"ok": True},
        separacion=separacion, lista_motivos="reabrir_rifa", lista_rechazo="rechazo_reapertura",
    )  # fmt: skip
    accion_temporal.append("prueba.separada")
    yo = cliente.get("/usuarios/yo", headers=equipo["super"]).json()
    bloqueado["id"] = __import__("uuid").UUID(yo["id"])
    pedido = {
        "accion": "prueba.separada",
        "objeto_id": "RF-00142",
        "motivo_codigo": "rechazo_por_error",
        "motivo_detalle": "El rechazo se hizo sobre la rifa equivocada.",
        "datos": {"rifa_codigo": "RF-00142"},
    }
    ap = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=pedido).json()
    assert ap["rifa_codigo"] == "RF-00142"
    vista = cliente.get(f"/admin/aprobaciones/{ap['id']}", headers=equipo["super"]).json()
    assert vista["puedes_aprobar"] is False and "otra persona" in vista["razon"]
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super"], json={})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    # El rechazo usa la lista de motivos de rechazo declarada por la acción.
    r = cliente.post(
        f"/admin/aprobaciones/{ap['id']}/rechazo",
        headers=equipo["super2"],
        json={"motivo_codigo": "inventado", "motivo_detalle": "No hay pruebas nuevas en la apelación."},
    )
    assert r.json()["error"]["codigo"] == "MOTIVO_DESCONOCIDO"
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", headers=equipo["super2"], json={})
    assert r.status_code == 200 and r.json()["resultado"] == {"ok": True}


def test_listado_y_motivos(cliente, db, equipo):
    for valor in (900,):
        cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido(valor=valor))
    otra = cliente.post("/admin/aprobaciones", headers=equipo["fin"], json=_pedido("pasarela_pb", 300)).json()
    cliente.post(f"/admin/aprobaciones/{otra['id']}/cancelacion", headers=equipo["fin"])
    r = cliente.get("/admin/aprobaciones", params={"estado": "pendiente"}, headers=equipo["op"]).json()
    assert r["total"] == 1 and r["items"][0]["objeto_id"] == "comision_plataforma_pb"
    r = cliente.get(
        "/admin/aprobaciones",
        params={"accion": "configuracion.cambiar_parametro", "por_pagina": 1},
        headers=equipo["op"],
    ).json()
    assert r["total"] == 2 and r["paginas"] == 2 and len(r["items"]) == 1
    assert cliente.get("/admin/aprobaciones/DA-999999", headers=equipo["op"]).status_code == 404
    acciones = cliente.get("/admin/aprobaciones/acciones", headers=equipo["op"]).json()
    assert {"accion": "configuracion.cambiar_parametro", "permiso_aprobar": "configuracion.aprobar"}.items() <= next(
        a for a in acciones if a["accion"] == "configuracion.cambiar_parametro"
    ).items()

    motivos = cliente.get("/admin/motivos", params={"lista": "configuracion"}, headers=equipo["op"]).json()
    assert next(m["codigo"] for m in motivos) == "norma_autoridad" and len(motivos) == 7  # con «otro»
    assert all(m["minimo_detalle"] == 10 and m["lista"] == "configuracion" for m in motivos)
    perfil = cliente.get("/admin/motivos", params={"lista": "rechazo_perfil"}, headers=equipo["op"]).json()
    assert all(m["minimo_detalle"] == 20 for m in perfil)
    todas = cliente.get("/admin/motivos", headers=equipo["op"]).json()
    assert len({m["lista"] for m in todas}) > 10
