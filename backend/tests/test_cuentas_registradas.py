"""La lista de todas las cuentas del panel (A3): sale cualquiera desde que se registra, no solo quien envió cédula."""

from datetime import timedelta

from sqlalchemy import select

from app.core import reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.auditoria.modelos import EventoAuditoria
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


def _panel(db, rol=Rol.OPERACIONES):  # type: ignore[no-untyped-def]
    return cabeceras(crear_usuario(db, (rol,), "Andrea", "Gómez")[1])


def _pedir(cliente, h, **consulta):  # type: ignore[no-untyped-def]
    r = cliente.get("/admin/cuentas", params={"por_pagina": 100, **consulta}, headers=h)
    assert r.status_code == 200, r.text
    return {x["usuario_codigo"]: x for x in r.json()["items"]}


def test_salen_quien_compra_y_quien_no_termino_su_registro(cliente, db) -> None:  # type: ignore[no-untyped-def]
    h = _panel(db)
    compra, _ = crear_usuario(db, correo="compra.lista@ejemplo.com")
    nueva, _ = crear_usuario(db, correo="nueva.lista@ejemplo.com", datos_completos=False)
    a_medias, _ = crear_rifador(db, "Rifas a Medias S.A.S.", verificado=False)
    lista, _ = crear_rifador(db, "Rifas Listas S.A.S.")
    crear_rifa(db, lista)
    db.commit()

    todas = _pedir(cliente, h)
    assert todas[compra.codigo]["estado_visible"] == "Comprador"
    assert todas[nueva.codigo]["nombre"] is None
    assert todas[a_medias.codigo]["estado_visible"] == "No ha terminado el registro"
    assert todas[a_medias.codigo]["con_documentos"] is False
    assert todas[lista.codigo]["estado_visible"] == "Verificado" and todas[lista.codigo]["rifas"] == 1

    assert set(_pedir(cliente, h, tipo="compradores")) >= {compra.codigo, nueva.codigo}
    assert a_medias.codigo not in _pedir(cliente, h, tipo="compradores")
    sin_terminar = _pedir(cliente, h, tipo="sin_terminar")
    assert a_medias.codigo in sin_terminar and lista.codigo not in sin_terminar
    assert compra.codigo not in _pedir(cliente, h, tipo="rifadores")


def test_la_mas_nueva_va_primero_y_se_busca_por_nombre_codigo_o_correo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    h = _panel(db)
    vieja, _ = crear_usuario(db)
    vieja.creado_en = reloj.ahora() - timedelta(days=3)
    u, _ = crear_usuario(db, nombres="Zoraida", apellidos="Quintero", correo="zoraida.lista@ejemplo.com")
    u.creado_en = reloj.ahora()
    db.commit()
    primera = cliente.get("/admin/cuentas", params={"por_pagina": 1}, headers=h).json()
    assert primera["items"][0]["usuario_codigo"] == u.codigo and primera["total"] == 2
    for q in ("zoraida quin", u.codigo.lower(), "zoraida.lista@"):
        assert list(_pedir(cliente, h, q=q)) == [u.codigo]
    assert _pedir(cliente, h, q="%") == {} and _pedir(cliente, h, q="_oraida") == {}


def test_no_muestra_datos_completos_ni_al_equipo_ni_cuentas_eliminadas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    equipo, token = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    u, _ = crear_usuario(db, correo="oculta.lista@ejemplo.com")
    u.celular, u.celular_confirmado_en = "+573000000988", reloj.ahora()
    fuera, _ = crear_usuario(db)
    fuera.eliminado_en = reloj.ahora()
    db.commit()
    r = cliente.get("/admin/cuentas", params={"por_pagina": 100}, headers=cabeceras(token))
    assert "oculta.lista" not in r.text and "3000000988" not in r.text and u.numero_documento not in r.text
    codigos = {x["usuario_codigo"]: x for x in r.json()["items"]}
    assert codigos[u.codigo]["correo"] == "o•••@ejemplo.com" and codigos[u.codigo]["celular"].endswith("0988")
    assert equipo.codigo not in codigos and fuera.codigo not in codigos
    evento = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "panel.cuentas_consultadas")).first()
    assert evento is not None and evento.actor_id == equipo.id


def test_solo_quien_puede_ver_perfiles(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, comprador = crear_usuario(db)
    assert cliente.get("/admin/cuentas", headers=cabeceras(comprador)).status_code == 403
    assert cliente.get("/admin/cuentas").status_code == 401


def test_una_rifa_sin_enviar_se_ve_en_el_panel(cliente, db) -> None:  # type: ignore[no-untyped-def]
    h = _panel(db)
    _, token = crear_rifador(db, "Rifas Nuevas S.A.S.")
    db.commit()
    r = cliente.post("/rifador/rifas", json={}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    codigo = r.json()["codigo"]
    fila = cliente.get("/admin/rifas", params={"estado": "borrador"}, headers=h).json()["items"][0]
    assert fila["codigo"] == codigo and fila["creada_en"] and fila["enviada_en"] is None
    detalle = cliente.get(f"/admin/rifas/{codigo}", headers=h)
    assert detalle.status_code == 200 and detalle.json()["estado"] == "borrador"
