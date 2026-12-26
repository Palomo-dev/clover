"""Perfil del comprador visto por el rifador (R23), enlace de grupo con vencimiento, grupos cerrados, seguidores para
invitar (R25), novedades con foto (R24) y lista de bloqueados."""

import json
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import crear_rifa, crear_rifador, ir_a, vender
from tests.social_mensajes.ayudas import (
    abrir,
    comprador,
    enviar,
    escenario_rifa,
    h,
    relaciones_falsas,
    subir_foto,
)


def _grupo(cliente: Any, token: str, **k: Any) -> dict[str, Any]:
    r = cliente.post("/grupos", json={"nombre": "Moteros de Medellín", **k}, headers=h(token))
    assert r.status_code == 201, r.text
    return r.json()


def _acciones(db: Any) -> list[str]:
    db.expire_all()
    return list(db.scalars(select(EventoAuditoria.accion)))


# ---- Perfil del comprador ----------------------------------------------------------------------------------------


def test_el_rifador_ve_alias_y_compras_en_sus_rifas_y_nada_mas(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    laura = e["laura"]
    laura.telefono, laura.correo, laura.numero_documento = "+573001234567", "laura@correo.com", "1020304050"
    vender(db, e["rifa"], [12, 500], laura)
    anulado = db.scalar(select(Boleto).where(Boleto.numero == 500))
    anulado.estado = EstadoBoleto.ANULADO
    otro_rifador, _ = crear_rifador(db, nombre_titular="Otro S.A.S.")
    ajena = crear_rifa(db, otro_rifador)
    vender(db, ajena, [7], laura)
    db.commit()
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    r = cliente.get(f"/conversaciones/{conv['id']}/comprador", headers=h(e["t_rif"]))
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["alias"] == "laura.r" and p["codigo"] == laura.codigo
    [compra] = p["compras"]
    assert compra["rifa_codigo"] == e["rifa"].codigo and compra["numeros"] == ["0012", "0427"]
    assert p["boletos"] == compra["boletos"] == 2 and p["pagado"] == compra["pagado"] > 0
    assert p["primera_compra_texto"].startswith("Te compró por primera vez el ")
    assert p["te_sigue"] is False and p["te_sigue_desde"] is None and p["te_sigue_desde_texto"] is None
    crudo = json.dumps(p, ensure_ascii=False)
    for secreto in ("Laura", "Restrepo", "3001234567", "laura@correo.com", "1020304050", ajena.codigo, str(laura.id)):
        assert secreto not in crudo, secreto


def test_te_sigue_desde_y_sin_compras(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    diana, t_diana = comprador(db, "diana.s", "Diana", "Suárez")
    with relaciones_falsas() as rel:
        rel.siguen.add((diana.id, e["rifador"].id))
        conv = abrir(cliente, t_diana, rifa_codigo=e["rifa"].codigo)
        p = cliente.get(f"/conversaciones/{conv['id']}/comprador", headers=h(e["t_rif"])).json()
    assert p["te_sigue"] is True and p["te_sigue_desde_texto"].startswith("Te sigue desde el ")
    assert p["compras"] == [] and p["vacio"] == "Todavía no te ha comprado boletos."


@pytest.mark.relaciones_reales
def test_te_sigue_desde_con_seguimiento_real(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    r = cliente.put(f"/seguimientos/{e['rifador'].codigo}", headers=h(e["t_laura"]))
    assert r.status_code in (200, 201, 204), r.text
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    p = cliente.get(f"/conversaciones/{conv['id']}/comprador", headers=h(e["t_rif"])).json()
    assert p["te_sigue"] is True and p["te_sigue_desde"]


def test_nadie_mas_ve_el_perfil(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    _, t_diana = comprador(db, "diana.s")
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    url = f"/conversaciones/{conv['id']}/comprador"
    assert cliente.get(url).status_code == 401
    for token in (t_otro, t_diana, e["t_laura"]):
        assert cliente.get(url, headers=h(token)).status_code == 404
    with relaciones_falsas() as rel:
        rel.bloqueos.add(frozenset({e["laura"].id, e["rifador"].id}))
        r = cliente.get(url, headers=h(e["t_rif"]))
        assert r.status_code == 404 and r.json()["error"]["codigo"] == "PERFIL_NO_DISPONIBLE"
    # En un grupo no hay «comprador».
    g = _grupo(cliente, e["t_rif"])
    assert cliente.get(f"/conversaciones/{g['id']}/comprador", headers=h(e["t_rif"])).status_code == 404


# ---- Enlace de grupo ---------------------------------------------------------------------------------------------


def test_el_enlace_vence_y_entrar_sigue_siendo_solicitud(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _, t_andres = comprador(db, "andres.m")
    _, t_caro = comprador(db, "caro.g")
    g = _grupo(cliente, t_laura)
    url = f"/grupos/{g['id']}"
    assert g["enlace"]["activo"] is True and g["enlace"]["vence_en"] and g["enlace"]["vencido"] is False
    r = cliente.post(f"{url}/enlace", json={"dias": 1}, headers=h(t_laura))
    assert r.status_code == 200, r.text
    nuevo = r.json()
    assert nuevo["enlace"] == nuevo["codigo"] != g["enlace"]["codigo"] and nuevo["url"] == f"/g/{nuevo['enlace']}"
    assert cliente.get(f"/grupos/enlace/{g['enlace']['codigo']}", headers=h(t_andres)).status_code == 404
    assert cliente.get(f"/grupos/enlace/{nuevo['enlace']}", headers=h(t_andres)).json()["vence_en"]
    r = cliente.post(f"{url}/union", json={"enlace": nuevo["enlace"]}, headers=h(t_andres))
    assert r.status_code == 200 and cliente.get(url, headers=h(t_andres)).json().get("mi_rol") != "miembro"
    assert cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_andres)).status_code == 404
    ir_a(reloj.ahora() + timedelta(days=1, minutes=1))
    assert cliente.get(f"/grupos/enlace/{nuevo['enlace']}", headers=h(t_caro)).status_code == 404
    assert cliente.post(f"{url}/union", json={"enlace": nuevo["enlace"]}, headers=h(t_caro)).status_code == 404
    e = cliente.get(url, headers=h(t_laura)).json()["enlace"]
    assert e["activo"] is False and e["vencido"] is True and e["codigo"] is None
    assert cliente.post(f"{url}/enlace", json={"dias": 365}, headers=h(t_laura)).status_code == 422


def test_revocar_mata_el_codigo_para_siempre(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _, t_caro = comprador(db, "caro.g")
    g = _grupo(cliente, t_laura, invitar=[str(andres.id)])
    url, viejo = f"/grupos/{g['id']}", g["enlace"]["codigo"]
    cliente.post(f"{url}/union", json={}, headers=h(t_andres))
    for token, estado in ((t_andres, 403), (t_caro, 404)):  # un miembro y alguien de afuera
        assert cliente.delete(f"{url}/enlace", headers=h(token)).status_code == estado
        assert cliente.post(f"{url}/enlace", headers=h(token)).status_code == estado
    assert cliente.get(url, headers=h(t_andres)).json().get("enlace") is None
    assert cliente.delete(f"{url}/enlace", headers=h(t_laura)).status_code == 204
    assert cliente.delete(f"{url}/enlace", headers=h(t_laura)).status_code == 204  # se puede repetir
    assert cliente.get(f"/grupos/enlace/{viejo}", headers=h(t_caro)).status_code == 404
    r = cliente.patch(url, json={"enlace_activo": True}, headers=h(t_laura))
    assert r.status_code == 200 and r.json()["enlace"]["codigo"] not in (None, viejo)
    segundo = r.json()["enlace"]["codigo"]
    r = cliente.patch(url, json={"enlace_activo": False}, headers=h(t_laura))
    assert r.json()["enlace"]["codigo"] is None
    assert cliente.get(f"/grupos/enlace/{segundo}", headers=h(t_caro)).status_code == 404
    acciones = _acciones(db)
    assert acciones.count("grupo.enlace_revocado") == 1


def test_grupo_cerrado_se_lee_y_no_se_reabre(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _, t_caro = comprador(db, "caro.g")
    g = _grupo(cliente, t_laura, invitar=[str(andres.id)])
    url = f"/grupos/{g['id']}"
    cliente.post(f"{url}/union", json={}, headers=h(t_andres))
    enviar(cliente, t_andres, g["id"], "Nos vemos en el sorteo")
    assert cliente.post(f"{url}/cierre", headers=h(t_andres)).status_code == 403
    r = cliente.post(f"{url}/cierre", headers=h(t_laura))
    assert r.status_code in (200, 204), r.text
    for token in (t_laura, t_andres):
        [c] = cliente.get("/grupos", headers=h(token)).json()["cerrados"]
        assert c["id"] == g["id"] and c["estado"] == "cerrada" and c["miembros"] == 2
        assert cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(token)).status_code == 200
    assert cliente.get("/grupos", headers=h(t_caro)).json()["cerrados"] == []
    assert cliente.post(f"{url}/enlace", headers=h(t_laura)).status_code == 409
    assert enviar(cliente, t_andres, g["id"], "¿Hola?").status_code == 409


def test_seguidores_para_invitar_dicen_en_cuantas_rifas_compraron(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    diana, t_diana = comprador(db, "diana.s")
    with relaciones_falsas() as rel:
        rel.siguen |= {(e["laura"].id, e["rifador"].id), (diana.id, e["rifador"].id), (diana.id, e["laura"].id)}
        g = _grupo(cliente, e["t_rif"])
        r = cliente.get(f"/grupos/{g['id']}/invitables", headers=h(e["t_rif"]))
        assert r.status_code == 200, r.text
        compras = {i["nombre"]: i["rifas_que_te_compro"] for i in r.json()["items"]}
        assert compras == {"laura.r": 1, "diana.s": 0}
        # Un comprador no ve lo que compran los demás.
        g2 = _grupo(cliente, t_diana)
        items = cliente.get(f"/grupos/{g2['id']}/invitables", headers=h(t_diana)).json()["items"]
        assert items and all(i["rifas_que_te_compro"] is None for i in items)


# ---- Canal ---------------------------------------------------------------------------------------------------------


def test_novedad_con_foto_desde_el_chat_y_cuantos_la_vieron(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    canal = cliente.get(f"/rifas/{e['rifa'].codigo}/canal", headers=h(e["t_rif"])).json()
    foto = subir_foto(cliente, e["t_rif"])
    r = enviar(cliente, e["t_rif"], canal["id"], "Ya llegó la moto", adjuntos=[foto])
    assert r.status_code == 201, r.text
    n = r.json()
    assert n["lo_vieron"] == 0 and n["adjuntos"]
    r = enviar(cliente, e["t_rif"], canal["id"], "Llámame al 300 123 4567")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOVEDAD_CON_CONTACTO"
    otra = subir_foto(cliente, e["t_rif"])
    dos = subir_foto(cliente, e["t_rif"])
    r = enviar(cliente, e["t_rif"], canal["id"], "Dos fotos", adjuntos=[otra, dos])
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DEMASIADOS_ADJUNTOS"
    # La foto de otra persona no sirve.
    ajena = subir_foto(cliente, e["t_laura"])
    assert enviar(cliente, e["t_rif"], canal["id"], "Foto ajena", adjuntos=[ajena]).status_code in (403, 404, 422)


def test_borrar_novedad_queda_en_bitacora_y_no_al_terminar(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    base = f"/rifador/rifas/{e['rifa'].codigo}/canal/novedades"
    ids = []
    for texto in ("Primera", "Segunda"):
        r = cliente.post(base, json={"texto": texto}, headers=h(e["t_rif"]))
        assert r.status_code == 201 and r.json()["lo_vieron"] == 0, r.text
        ids.append(r.json()["id"])
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    for token in (t_otro, e["t_laura"]):
        assert cliente.delete(f"{base}/{ids[0]}", headers=h(token)).status_code in (403, 404)
    assert cliente.delete(f"{base}/{ids[0]}", headers=h(e["t_rif"])).status_code == 204
    assert "canal.novedad_borrada" in _acciones(db)
    e["rifa"].estado = EstadoRifa.PREMIO_ENTREGADO
    db.commit()
    r = cliente.delete(f"{base}/{ids[1]}", headers=h(e["t_rif"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "NOVEDAD_NO_SE_BORRA"
    assert cliente.delete(f"{base}/{ids[0]}", headers=h(e["t_rif"])).status_code == 204  # la ya borrada, sí


# ---- Bloqueados ----------------------------------------------------------------------------------------------------


@pytest.mark.relaciones_reales
def test_el_rifador_bloquea_ve_la_lista_y_desbloquea(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    perfil = cliente.get(f"/conversaciones/{conv['id']}/comprador", headers=h(e["t_rif"])).json()
    r = cliente.put(f"/bloqueos/{perfil['codigo']}", headers=h(e["t_rif"]))
    assert r.status_code in (200, 201, 204), r.text
    r = cliente.get("/cuenta/bloqueos", headers=h(e["t_rif"]))
    assert r.json()["items"][0]["nombre"] == "laura.r" and "Restrepo" not in r.text
    assert cliente.get("/cuenta/bloqueos", headers=h(e["t_laura"])).json()["items"] == []
    assert enviar(cliente, e["t_laura"], conv["id"], "¿Hola?").status_code == 403
    assert cliente.delete(f"/bloqueos/{perfil['codigo']}", headers=h(e["t_rif"])).status_code in (200, 204)
    assert enviar(cliente, e["t_laura"], conv["id"], "¿Hola?").status_code == 201


def test_ajustes_de_una_conversacion_ajena(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    url = f"/conversaciones/{conv['id']}/ajustes"
    for cambio in ({"archivada": True}, {"silenciada": True}, {"no_leida": True}, {"archivada": False}):
        assert cliente.patch(url, json=cambio, headers=h(t_otro)).status_code == 404
        assert cliente.patch(url, json=cambio, headers=h(e["t_rif"])).status_code == 200


# ---- El enlace antes de iniciar sesión -----------------------------------------------------------------------------


def test_sin_sesion_solo_se_ve_de_que_es_el_grupo(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    g = _grupo(cliente, t_laura)
    codigo = g["enlace"]["codigo"]
    r = cliente.get(f"/grupos/enlace/{codigo}")
    assert r.status_code == 200 and set(r.json()) == {"nombre", "tema", "descripcion", "miembros"}
    assert r.json()["nombre"] == g["nombre"] and r.json()["miembros"] == 1
    for dato in ("laura.r", str(laura.id), g["id"], codigo):
        assert dato not in r.text


def test_sin_sesion_un_enlace_vencido_anulado_o_inventado_responde_igual(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    respuestas = [cliente.get("/grupos/enlace/no-existe")]
    anulado = _grupo(cliente, t_laura)
    cliente.delete(f"/grupos/{anulado['id']}/enlace", headers=h(t_laura))
    respuestas.append(cliente.get(f"/grupos/enlace/{anulado['enlace']['codigo']}"))
    ir_a(reloj.ahora() + timedelta(days=2))
    vencido = _grupo(cliente, t_laura)
    codigo = cliente.post(f"/grupos/{vencido['id']}/enlace", json={"dias": 1}, headers=h(t_laura)).json()["enlace"]
    assert cliente.get(f"/grupos/enlace/{codigo}").status_code == 200
    ir_a(reloj.ahora() + timedelta(days=1, minutes=1))
    respuestas.append(cliente.get(f"/grupos/enlace/{codigo}"))
    assert {r.status_code for r in respuestas} == {404}
    assert respuestas[0].json()["error"]["codigo"] == "ENLACE_NO_VALIDO"
    assert all(r.json() == respuestas[0].json() for r in respuestas)


def test_probar_enlaces_tiene_limite(cliente: Any, monkeypatch: Any) -> None:
    from app.core import limites
    from app.core.config import obtener_settings

    limites._ventanas.clear()
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 60)
    codigos = [cliente.get(f"/grupos/enlace/x{i}").status_code for i in range(21)]
    limites._ventanas.clear()
    assert codigos[:20] == [404] * 20 and codigos[20] == 429
