"""Grupos públicos, pedir entrar, a quién invitar, foto, cierre y lo que se ve en el perfil (relaciones reales)."""

from datetime import timedelta
from typing import Any

import pytest

from app.core import reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.social_mensajes.modelos import Participante
from tests.fabricas import crear_usuario
from tests.social_mensajes.ayudas import (
    aprobar_fotos,
    comprador,
    enviar,
    escenario_rifa,
    escuchar,
    fijar_parametro,
    h,
    subir_foto,
)

pytestmark = pytest.mark.relaciones_reales


def _crear(cliente: Any, token: str, nombre: str = "Moteros del Valle", **k: Any) -> dict[str, Any]:
    r = cliente.post("/grupos", json={"nombre": nombre, **k}, headers=h(token))
    assert r.status_code == 201, r.text
    return r.json()


def _publico(cliente: Any, token: str, nombre: str = "Moteros del Valle", **k: Any) -> dict[str, Any]:
    return _crear(cliente, token, nombre, publico=True, categoria=_categoria(cliente), **k)


def _categoria(cliente: Any) -> str:
    from app.core.db import nueva_sesion
    from app.modulos.catalogo import servicio as catalogo

    with nueva_sesion() as s:
        return catalogo.categorias(s, solo_usables=False)[0].grupo


def _union(cliente: Any, token: str, g: dict[str, Any], **k: Any) -> Any:
    return cliente.post(f"/grupos/{g['id']}/union", json=k, headers=h(token))


def test_un_grupo_publico_pide_categoria_y_se_encuentra(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _, t_andres = comprador(db, "andres.m")
    r = cliente.post("/grupos", json={"nombre": "Moteros", "publico": True}, headers=h(t_laura))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CATEGORIA_REQUERIDA"
    r = cliente.post("/grupos", json={"nombre": "Moteros", "publico": True, "categoria": "x"}, headers=h(t_laura))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CATEGORIA_INVALIDA"
    g = _publico(cliente, t_laura, descripcion="Rutas y repuestos")
    privado = _crear(cliente, t_laura, "Moteros privados")

    def buscar(token: str, **q: Any) -> list[str]:
        r = cliente.get("/grupos/publicos", params=q, headers=h(token))
        assert r.status_code == 200, r.text
        return [x["id"] for x in r.json()["items"]]

    assert buscar(t_andres, q="moteros") == [g["id"]] and buscar(t_andres, categoria=_categoria(cliente)) == [g["id"]]
    assert buscar(t_andres, q="___") == [] and buscar(t_laura) == []  # en el que ya estoy no sale
    assert cliente.get("/grupos/publicos?q=mo", headers=h(t_andres)).status_code == 422
    assert cliente.get("/grupos/publicos").status_code == 401
    visto = cliente.get(f"/grupos/{g['id']}", headers=h(t_andres)).json()
    assert visto["puedes_pedir"] is True and visto["miembros"] == 1 and visto["enlace"] is None
    # Se ve cuántos son, no quiénes ni qué hablan. El privado no existe para él.
    assert cliente.get(f"/grupos/{g['id']}/miembros", headers=h(t_andres)).status_code == 404
    assert cliente.get(f"/conversaciones/{g['id']}/mensajes", headers=h(t_andres)).status_code == 404
    assert cliente.get(f"/grupos/{privado['id']}", headers=h(t_andres)).status_code == 404
    # Comunidad también lo trae.
    con = cliente.get("/comunidad/busqueda?q=moteros", headers=h(t_andres)).json()
    assert [x["id"] for x in con["grupos"]] == [g["id"]]


def test_pedir_entrar_y_que_lo_acepten(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    _, t_otro = comprador(db, "pablo.c")
    g = _publico(cliente, t_laura)
    with escuchar("grupo.solicitud_recibida") as pedidos, escuchar("grupo.solicitud_aceptada") as aceptadas:
        r = _union(cliente, t_andres, g)
        assert r.status_code == 200 and r.json()["mi_estado"] == "solicitado"
        assert _union(cliente, t_andres, g).status_code == 200  # repetir no duplica
        assert enviar(cliente, t_andres, g["id"]).status_code == 404
        assert cliente.get("/grupos", headers=h(t_andres)).json()["solicitudes_enviadas"][0]["id"] == g["id"]
        url = f"/grupos/{g['id']}/solicitudes"
        lista = cliente.get(url, headers=h(t_laura)).json()
        assert [x["nombre"] for x in lista["items"]] == ["andres.m"]
        assert cliente.get(f"/grupos/{g['id']}", headers=h(t_laura)).json()["solicitudes_pendientes"] == 1
        # Solo decide quien administra.
        for t in (t_andres, t_otro):
            assert cliente.get(url, headers=h(t)).status_code == 404
            assert cliente.post(f"{url}/{andres.id}/aceptacion", headers=h(t)).status_code == 404
            assert cliente.post(f"{url}/{andres.id}/rechazo", headers=h(t)).status_code == 404
        r = cliente.post(f"{url}/{andres.id}/aceptacion", headers=h(t_laura))
        assert r.status_code == 200 and r.json()["miembros"] == 2
    assert len(pedidos) == 1 and pedidos[0]["administradores"] == [str(laura.id)]
    assert len(aceptadas) == 1 and aceptadas[0]["usuario_id"] == str(andres.id)
    assert enviar(cliente, t_andres, g["id"]).status_code == 201
    # Un miembro que no administra tampoco decide.
    assert cliente.get(url, headers=h(t_andres)).status_code == 403


def test_no_aceptar_espera_cancelar_y_limite(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    g = _publico(cliente, t_laura)
    # La retiró ella misma: puede volver a pedirlo.
    _union(cliente, t_andres, g)
    assert cliente.delete(f"/grupos/{g['id']}/solicitud", headers=h(t_andres)).status_code == 204
    assert cliente.delete(f"/grupos/{g['id']}/solicitud", headers=h(t_andres)).status_code == 404
    assert _union(cliente, t_andres, g).json()["mi_estado"] == "solicitado"
    # No la aceptaron: espera unos días.
    url = f"/grupos/{g['id']}/solicitudes/{andres.id}/rechazo"
    assert cliente.post(url, headers=h(t_laura)).status_code == 204
    r = _union(cliente, t_andres, g)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SOLICITUD_EN_ESPERA"
    p = db.query(Participante).filter_by(usuario_id=andres.id).one()
    p.solicitud_rechazada_en = reloj.ahora() - timedelta(days=31)
    p.solicitado_en = reloj.ahora() - timedelta(days=32)
    db.commit()
    assert _union(cliente, t_andres, g).status_code == 200
    fijar_parametro(db, "solicitudes_grupo_por_dia", 1)
    otro = _publico(cliente, t_laura, "Tecno Envigado")
    r = _union(cliente, t_andres, otro)
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_SOLICITUDES"


def test_salir_es_volver_solo_con_invitacion(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    cliente.put(f"/seguimientos/{_codigo(cliente, t_laura)}", headers=h(t_andres))
    g = _publico(cliente, t_laura, invitar=[str(andres.id)])
    assert _union(cliente, t_andres, g).json()["mi_estado"] == "activo"
    cliente.post(f"/grupos/{g['id']}/salida", headers=h(t_andres))
    r = _union(cliente, t_andres, g)
    assert r.status_code == 403 and "invitarte" in r.json()["error"]["mensaje"]
    with escuchar("grupo.invitacion") as avisos:
        cliente.post(f"/grupos/{g['id']}/invitaciones", json={"usuarios": [str(andres.id)]}, headers=h(t_laura))
    assert len(avisos) == 1 and avisos[0]["usuario_id"] == str(andres.id)
    assert _union(cliente, t_andres, g).json()["mi_estado"] == "activo"


def _codigo(cliente: Any, token: str) -> str:
    return cliente.get("/cuenta/perfil-social", headers=h(token)).json()["codigo"]


def test_bloqueado_por_quien_lo_creo_no_lo_encuentra(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    g = _publico(cliente, t_laura)
    _union(cliente, t_andres, g)
    cliente.put(f"/bloqueos/{andres.codigo}", headers=h(t_laura))
    assert cliente.get("/grupos/publicos", headers=h(t_andres)).json()["items"] == []
    assert cliente.get(f"/grupos/{g['id']}", headers=h(t_andres)).status_code == 404
    assert cliente.get(f"/grupos/enlace/{g['enlace']['codigo']}", headers=h(t_andres)).status_code == 404
    assert _union(cliente, t_andres, g, enlace=g["enlace"]["codigo"]).status_code == 404
    assert cliente.get("/grupos", headers=h(t_andres)).json()["solicitudes_enviadas"] == []
    # Su solicitud tampoco le aparece ni se puede aceptar.
    assert cliente.get(f"/grupos/{g['id']}/solicitudes", headers=h(t_laura)).json()["total"] == 0
    r = cliente.post(f"/grupos/{g['id']}/solicitudes/{andres.id}/aceptacion", headers=h(t_laura))
    assert r.status_code == 404


def test_rifadores_menores_y_grupo_lleno(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    andres, t_andres = comprador(db, "andres.m")
    pablo, t_pablo = comprador(db, "pablo.c")
    g = _publico(cliente, e["t_laura"])
    assert _union(cliente, e["t_rif"], g).status_code == 403
    assert cliente.get("/grupos/publicos", headers=h(e["t_rif"])).status_code == 403
    andres.mayor_de_edad_declarado_en = None
    db.commit()
    assert _union(cliente, t_andres, g).json()["error"]["codigo"] == "MAYOR_DE_EDAD_REQUERIDO"
    _union(cliente, t_pablo, g)
    fijar_parametro(db, "grupo_miembros_maximo", 1)
    r = cliente.post(f"/grupos/{g['id']}/solicitudes/{pablo.id}/aceptacion", headers=h(e["t_laura"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "GRUPO_LLENO"


def test_foto_del_grupo(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _, t_andres = comprador(db, "andres.m")
    foto = subir_foto(cliente, t_laura, "foto_grupo")
    g = _crear(cliente, t_laura, foto_ref=foto)
    url = f"/grupos/{g['codigo']}/foto"
    assert g["foto_url"] is None and g["foto_en_revision"]["estado"] == "en_revision"
    aprobar_fotos(db)
    g = cliente.get(f"/grupos/{g['id']}", headers=h(t_laura)).json()
    assert g["foto_en_revision"] is None
    assert g["foto_url"].startswith(f"{url}?v=") and cliente.get(url, headers=h(t_laura)).status_code == 200
    assert cliente.get(url).status_code == 401 and cliente.get(url, headers=h(t_andres)).status_code == 404
    por_enlace = cliente.get(f"/grupos/enlace/{g['enlace']['codigo']}", headers=h(t_andres)).json()["foto_url"]
    assert cliente.get(por_enlace, headers=h(t_andres)).status_code == 200
    r = cliente.patch(
        f"/grupos/{g['id']}", json={"publico": True, "categoria": _categoria(cliente)}, headers=h(t_laura)
    )
    assert r.status_code == 200 and r.json()["publico"] is True
    assert cliente.get(url, headers=h(t_andres)).status_code == 200


def test_cerrar_el_grupo(cliente: Any, db: Any) -> None:
    _laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    g = _publico(cliente, t_laura)
    _union(cliente, t_andres, g)
    cliente.post(f"/grupos/{g['id']}/solicitudes/{andres.id}/aceptacion", headers=h(t_laura))
    assert cliente.post(f"/grupos/{g['id']}/cierre", headers=h(t_andres)).status_code == 403
    assert cliente.post(f"/grupos/{g['id']}/cierre", headers=h(t_laura)).status_code == 204
    assert cliente.post(f"/grupos/{g['id']}/cierre", headers=h(t_laura)).status_code == 409
    for t in (t_laura, t_andres):
        assert enviar(cliente, t, g["id"]).status_code == 409
    _, t_otro = comprador(db, "pablo.c")
    assert cliente.get("/grupos/publicos", headers=h(t_otro)).json()["items"] == []
    assert _union(cliente, t_otro, g).status_code == 404


def test_a_quien_invitar(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    pablo, _ = comprador(db, "pablo.c")
    for u in (andres, pablo):
        cliente.put(f"/seguimientos/{u.codigo}", headers=h(t_laura))
    cliente.put(f"/seguimientos/{laura.codigo}", headers=h(t_andres))  # Andrés recibe; Pablo no la sigue
    g = _crear(cliente, t_laura, invitar=[str(andres.id)])
    url = f"/grupos/{g['id']}/invitables"
    r = cliente.get(url, headers=h(t_laura))
    assert r.status_code == 200, r.text
    por = {x["nombre"]: (x["recibe_invitaciones"], x["ya_invitado"]) for x in r.json()["items"]}
    assert por == {"andres.m": (True, True), "pablo.c": (False, False)}
    assert [x["nombre"] for x in cliente.get(url + "?q=andr", headers=h(t_laura)).json()["items"]] == ["andres.m"]
    assert cliente.get(url, headers=h(t_andres)).status_code == 404  # invitado no es miembro
    para = cliente.get(f"/grupos/para-invitar?usuario={andres.codigo}", headers=h(t_laura)).json()
    assert para["recibe_invitaciones"] is True and para["items"][0]["ya_invitado"] is True
    cliente.put(f"/bloqueos/{laura.codigo}", headers=h(t_andres))
    assert cliente.get(f"/grupos/para-invitar?usuario={andres.codigo}", headers=h(t_laura)).status_code == 404


def test_grupos_en_el_perfil_solo_los_que_elige(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _andres, t_andres = comprador(db, "andres.m")
    cliente.get("/cuenta/perfil-social", headers=h(t_laura))
    privado = _crear(cliente, t_laura, "Familia Restrepo", descripcion="Cosas de la casa")
    publico = _publico(cliente, t_laura)
    cliente.put("/cuenta/privacidad", headers=h(t_laura), json={"mostrar_grupos": True})

    def en_perfil() -> dict[str, Any]:
        return cliente.get("/compradores/laura.r", headers=h(t_andres)).json()["grupos"]

    assert [x["id"] for x in en_perfil()["items"]] == [publico["id"]]
    ajustes = f"/conversaciones/{privado['id']}/ajustes"
    assert cliente.patch(ajustes, json={"en_perfil": True}, headers=h(t_laura)).json()["en_perfil"] is True
    uno = next(x for x in en_perfil()["items"] if x["id"] == privado["id"])
    assert uno["nombre"] == "Familia Restrepo" and uno["descripcion"] is None and uno["puedes_pedir"] is False
    cliente.patch(f"/conversaciones/{publico['id']}/ajustes", json={"en_perfil": False}, headers=h(t_laura))
    assert [x["id"] for x in en_perfil()["items"]] == [privado["id"]]
    mios = cliente.get("/cuenta/perfil-social", headers=h(t_laura)).json()["grupos"]
    assert {x["id"]: x["en_perfil"] for x in mios} == {privado["id"]: True, publico["id"]: False}


def test_hacerlo_publico_no_muestra_a_quien_entro_cuando_era_privado(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    cliente.put(f"/seguimientos/{laura.codigo}", headers=h(t_andres))
    cliente.put("/cuenta/privacidad", headers=h(t_andres), json={"mostrar_grupos": True})
    g = _crear(cliente, t_laura, invitar=[str(andres.id)])
    _union(cliente, t_andres, g)
    url = f"/grupos/{g['id']}"
    cuerpo = {"publico": True, "categoria": _categoria(cliente)}
    assert cliente.patch(url, json=cuerpo, headers=h(t_andres)).status_code == 403
    assert cliente.patch(url, json=cuerpo, headers=h(t_laura)).status_code == 200
    _, t_otro = comprador(db, "pablo.c")
    assert cliente.get("/compradores/andres.m", headers=h(t_otro)).json()["grupos"]["items"] == []


def test_grupo_de_seguidores_de_un_rifador(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _andres, t_andres = comprador(db, "andres.m")
    g = _crear(cliente, e["t_rif"], "Clientes del Valle", entrada="seguidores")
    perfil = f"/rifadores/{e['rifador'].codigo}/perfil"
    antes = cliente.get(perfil, headers=h(t_andres)).json()["grupos"]
    assert antes[0]["id"] == g["id"] and antes[0]["puedes_pedir"] is False
    assert _union(cliente, t_andres, g).status_code == 404
    cliente.put(f"/seguimientos/{e['rifador'].codigo}", headers=h(t_andres))
    assert cliente.get(perfil, headers=h(t_andres)).json()["grupos"][0]["puedes_pedir"] is True
    assert _union(cliente, t_andres, g).json()["mi_estado"] == "solicitado"
    # Quien no ha elegido nombre público sale con uno neutro: el nombre de su cédula no se muestra nunca.
    sin_alias, t_sin = crear_usuario(db, (Rol.COMPRADOR,), "Hermenegildo", "Quiñones")
    sin_alias.alias = None
    db.commit()
    cliente.put(f"/seguimientos/{e['rifador'].codigo}", headers=h(t_sin))
    r = cliente.get(f"/grupos/{g['id']}/invitables", headers=h(e["t_rif"]))
    nombres = {x["nombre"] for x in r.json()["items"]}
    assert len(nombres) == 2 and "andres.m" in nombres
    assert "Hermenegildo" not in r.text and "Quiñones" not in r.text


def test_un_grupo_publico_se_puede_reportar_sin_estar_adentro(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _, t_andres = comprador(db, "andres.m")
    motivo = cliente.get("/reportes/motivos?tipo=grupo", headers=h(t_andres)).json()["items"][0]["codigo"]
    abierto, privado = _publico(cliente, t_laura), _crear(cliente, t_laura, "Privado")
    for g, estado in ((abierto, 201), (privado, 404)):
        cuerpo = {"objeto_tipo": "grupo", "objeto_id": g["id"], "motivo_codigo": motivo}
        r = cliente.post("/reportes", json=cuerpo, headers=h(t_andres))
        assert r.status_code == estado, r.text
        assert "contexto" not in r.text


def test_quien_se_registro_como_rifador_crea_un_grupo(cliente: Any, db: Any) -> None:
    """En `POST /rifador/registro` ya declaró que es mayor de edad: no se le vuelve a pedir."""
    u, token = comprador(db, "ana.r")
    u.mayor_de_edad_declarado_en = None
    db.commit()
    r = cliente.post("/grupos", json={"nombre": "Moteros"}, headers=h(token))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "MAYOR_DE_EDAD_REQUERIDO"
    r = cliente.post(
        "/rifador/registro",
        headers=h(token),
        json={
            "tipo_persona": "natural",
            "nombre_completo": "Ana Ruiz",
            "numero_cedula": "1020304050",
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "autoriza_datos": True,
        },
    )
    assert r.status_code in (200, 201), r.text
    _crear(cliente, token, "Moteros")
