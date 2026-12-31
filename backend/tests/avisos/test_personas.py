"""Amistades, solicitudes de mensaje y grupos: por las rutas de verdad, solo con alias, sin correo y agrupados."""

from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select

from app.core import eventos, reloj
from app.core.db import nueva_sesion
from app.modulos.acceso.modelos import Rol
from app.modulos.avisos import envios, negocio
from app.modulos.avisos.modelos import Aviso
from app.modulos.catalogo import servicio as catalogo
from tests.avisos.ayudas import a_las, avisos, buzon, centro, preferir, telefono, titulos
from tests.fabricas import crear_rifador, crear_usuario, ir_a
from tests.social_mensajes.ayudas import abrir, comprador, enviar, h

EVENTOS = (
    "amistad.creada",
    "mensaje.solicitud_recibida",
    "mensaje.solicitud_aceptada",
    "grupo.invitacion",
    "grupo.solicitud_recibida",
    "grupo.solicitud_aceptada",
)


@pytest.fixture(autouse=True)
def _solo_el_alias_y_nada_por_correo(app, db):
    yield
    db.expire_all()
    for a in db.scalars(select(Aviso)):
        texto = f"{a.titulo} {a.detalle} {a.enlace}"
        for dato in ("Laura", "Andrés", "Pablo", "Restrepo", "Mejía", "Motos del Valle", "10000"):
            assert dato not in texto, (dato, texto)
    assert buzon(db, "correo") == [] and buzon(db, "sms") == []


def _gente(db: Any) -> tuple[Any, ...]:
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m", "Andrés", "Mejía")
    pablo, t_pablo = comprador(db, "pablo.c", "Pablo", "Mejía")
    telefono(db, laura)
    telefono(db, andres)
    a_las(10)
    return laura, t_laura, andres, t_andres, pablo, t_pablo


def _seguir(cliente: Any, token: str, a: Any) -> None:
    r = cliente.put(f"/seguimientos/{a.codigo}", headers=h(token))
    assert r.status_code == 200, r.text


def _pedir_escribir(cliente: Any, token: str, a: Any) -> str:
    conv = abrir(cliente, token, usuario_id=str(a.id))
    assert conv["solicitud"]["estado"] == "pendiente"
    assert enviar(cliente, token, conv["id"], "Hola, soy Andrés Mejía").status_code == 201
    return conv["id"]


def _grupo(cliente: Any, token: str, nombre: str = "Moteros") -> str:
    with nueva_sesion() as s:
        categoria = catalogo.categorias(s, solo_usables=False)[0].grupo
    r = cliente.post("/grupos", json={"nombre": nombre, "publico": True, "categoria": categoria}, headers=h(token))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _unirse(cliente: Any, token: str, grupo: str) -> None:
    r = cliente.post(f"/grupos/{grupo}/union", json={}, headers=h(token))
    assert r.status_code == 200 and r.json()["mi_estado"] == "solicitado", r.text


def _push(db: Any) -> list[str]:
    envios.enviar_pendientes(db)
    return [m.asunto for m in buzon(db, "push")]


def test_los_seis_eventos_estan_suscritos():
    assert set(EVENTOS) <= set(negocio.SUSCRIPCIONES)


# ---- un evento, un aviso --------------------


def test_amistad(cliente, db):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    _seguir(cliente, t_laura, andres)
    assert avisos(db, andres) == [] and avisos(db, laura) == []  # seguir a alguien no es una amistad
    _seguir(cliente, t_andres, laura)
    (a,) = avisos(db, laura)
    assert (a.tipo, a.titulo, a.detalle) == ("amistad", "andres.m también te sigue", "Ya pueden escribirse directo.")
    assert centro(cliente, t_laura)["items"][0]["enlace"] == {
        "pantalla": "persona",
        "ruta": "/compradores/andres.m",
        "datos": {"alias": "andres.m"},
    }
    assert avisos(db, andres) == [] and _push(db) == ["andres.m también te sigue"]


def test_solicitud_de_mensaje_recibida(cliente, db):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    conv = _pedir_escribir(cliente, t_andres, laura)
    (a,) = avisos(db, laura)
    assert (a.tipo, a.titulo) == ("solicitud_mensaje", "andres.m quiere escribirte")
    destino = centro(cliente, t_laura)["items"][0]["enlace"]
    assert destino == {"pantalla": "solicitudes", "ruta": "/mensajes", "datos": {"conversacion": conv}}
    assert avisos(db, andres) == [] and _push(db) == ["andres.m quiere escribirte"]


def test_solicitud_de_mensaje_aceptada(cliente, db):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    conv = _pedir_escribir(cliente, t_andres, laura)
    for _ in range(2):
        cliente.post(f"/mensajes/solicitudes/{conv}/aceptacion", headers=h(t_laura))
    (a,) = avisos(db, andres)
    assert a.titulo == "laura.r aceptó tu solicitud" and a.enlace["ruta"] == f"/mensajes/{conv}"
    assert "laura.r aceptó tu solicitud" in _push(db)


def test_invitacion_a_un_grupo(cliente, db):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    _seguir(cliente, t_laura, andres)
    _seguir(cliente, t_andres, laura)
    g = _grupo(cliente, t_laura)
    r = cliente.post(f"/grupos/{g}/invitaciones", json={"usuarios": [str(andres.id)]}, headers=h(t_laura))
    assert r.status_code == 200, r.text
    (a,) = avisos(db, andres, "grupo")
    assert (a.titulo, a.detalle) == ("laura.r te invitó a Moteros", "Decide si entras.")
    assert a.enlace["pantalla"] == "invitaciones" and a.enlace["datos"] == {"conversacion": g}
    assert "laura.r te invitó a Moteros" in _push(db)


def test_si_invita_un_rifador_sale_su_nombre_y_no_alguien(cliente, db):
    """Quien solo rifa no tiene alias de comprador: el aviso decía «Alguien te invitó a…»."""
    laura, _t_laura, _andres, t_andres, *_ = _gente(db)
    g = _grupo(cliente, t_andres)
    rifador, _t = crear_rifador(db, "Rifas Cano")
    negocio.grupo_invitacion(db, {"invitado_por": str(rifador.id), "usuario_id": str(laura.id), "grupo_id": g})
    db.commit()
    assert titulos(db, laura) == ["Rifas Cano te invitó a Moteros"]


def test_alguien_pide_entrar_y_lo_aceptan(cliente, db):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    g = _grupo(cliente, t_laura)
    _unirse(cliente, t_andres, g)
    (a,) = avisos(db, laura)
    assert (a.tipo, a.titulo) == ("grupo", "andres.m quiere entrar a Moteros")
    assert a.enlace["pantalla"] == "grupo_solicitudes" and a.enlace["ruta"] == f"/mensajes/{g}"
    assert avisos(db, andres) == []
    r = cliente.post(f"/grupos/{g}/solicitudes/{andres.id}/aceptacion", headers=h(t_laura))
    assert r.status_code == 200, r.text
    (b,) = avisos(db, andres)
    assert b.titulo == "Ya estás en Moteros" and b.enlace["ruta"] == f"/mensajes/{g}"
    assert set(_push(db)) == {"andres.m quiere entrar a Moteros", "Ya estás en Moteros"}


# ---- lo que no avisa --------------------


@pytest.mark.parametrize("como", ["rechazo", "bloqueo"])
def test_rechazar_o_bloquear_no_avisa_a_nadie(cliente, db, como):
    laura, t_laura, andres, t_andres, *_ = _gente(db)
    conv = _pedir_escribir(cliente, t_andres, laura)
    antes = len(avisos(db, laura))
    assert cliente.post(f"/mensajes/solicitudes/{conv}/{como}", headers=h(t_laura)).status_code in (200, 204)
    assert avisos(db, andres) == [] and len(avisos(db, laura)) == antes


def test_no_aceptar_en_el_grupo_no_avisa(cliente, db):
    _, t_laura, andres, t_andres, *_ = _gente(db)
    g = _grupo(cliente, t_laura)
    _unirse(cliente, t_andres, g)
    r = cliente.post(f"/grupos/{g}/solicitudes/{andres.id}/rechazo", headers=h(t_laura))
    assert r.status_code == 204 and avisos(db, andres) == []


def test_quien_bloqueo_a_alguien_no_recibe_avisos_suyos(cliente, db):
    laura, t_laura, andres, *_ = _gente(db)
    g = _grupo(cliente, t_laura)
    assert cliente.put(f"/bloqueos/{andres.codigo}", headers=h(t_laura)).status_code == 200
    de_andres = {"usuario_id": str(andres.id), "grupo_id": g, "grupo_codigo": "x"}
    eventos.publicar(db, "grupo.solicitud_recibida", {**de_andres, "administradores": [str(laura.id)]})
    eventos.publicar(db, "amistad.creada", {"usuario_id": str(laura.id), "amigo_id": str(andres.id)})
    eventos.publicar(db, "grupo.invitacion", {**de_andres, "usuario_id": str(laura.id), "invitado_por": str(andres.id)})
    eventos.publicar(
        db,
        "mensaje.solicitud_recibida",
        {"conversacion_id": g, "conversacion_codigo": "x", "de_id": str(andres.id), "para_id": str(laura.id)},
    )
    db.commit()
    assert avisos(db, laura) == []


# ---- varios seguidos --------------------


def test_varias_solicitudes_seguidas_son_un_aviso_y_un_sonido(cliente, db):
    laura, t_laura, _, t_andres, _, t_pablo = _gente(db)
    _pedir_escribir(cliente, t_andres, laura)
    assert _push(db) == ["andres.m quiere escribirte"]
    _pedir_escribir(cliente, t_pablo, laura)
    assert titulos(db, laura) == ["2 personas quieren escribirte"] and len(_push(db)) == 1
    (a,) = centro(cliente, t_laura)["items"]
    assert a["enlace"] == {"pantalla": "solicitudes", "ruta": "/mensajes", "datos": {}}  # la cuenta interna no sale
    # Ya lo leyó: lo que llegue después empieza de cero.
    cliente.post("/avisos/lectura", headers=h(t_laura))
    _, t_nora = comprador(db, "nora.v", "Nora")
    _pedir_escribir(cliente, t_nora, laura)
    assert titulos(db, laura) == ["2 personas quieren escribirte", "nora.v quiere escribirte"]


def _publicar(db: Any, nombre: str, casos: list[dict[str, Any]]) -> None:
    for d in casos:
        eventos.publicar(db, nombre, d)
        eventos.publicar(db, nombre, d)  # repetido: no cuenta dos veces
    db.commit()


def test_cada_tipo_se_agrupa_por_su_lado(cliente, db):
    laura, t_laura, andres, _, pablo, _ = _gente(db)
    g1, g2 = _grupo(cliente, t_laura), _grupo(cliente, t_laura, "Carros")
    yo, ellos = str(laura.id), [str(andres.id), str(pablo.id)]
    _publicar(db, "amistad.creada", [{"usuario_id": yo, "amigo_id": x} for x in ellos])
    _publicar(
        db,
        "mensaje.solicitud_aceptada",
        [{"conversacion_id": g, "de_id": yo, "para_id": x} for g, x in zip((g1, g2), ellos, strict=True)],
    )
    _publicar(db, "grupo.invitacion", [{"grupo_id": g, "usuario_id": yo, "invitado_por": ellos[0]} for g in (g1, g2)])
    _publicar(db, "grupo.solicitud_aceptada", [{"grupo_id": g, "usuario_id": yo} for g in (g1, g2)])
    pide = [{"grupo_id": g1, "usuario_id": x, "administradores": [yo]} for x in ellos]
    _publicar(db, "grupo.solicitud_recibida", pide)
    assert sorted(titulos(db, laura)) == [
        "2 personas aceptaron tu solicitud",
        "2 personas quieren entrar a Moteros",
        "Te invitaron a 2 grupos",
        "Tienes 2 amistades nuevas",
        "Ya estás en 2 grupos nuevos",
    ]
    _publicar(db, "grupo.solicitud_recibida", [{**pide[0], "grupo_id": g2}])
    assert "3 solicitudes para entrar a tus grupos" in titulos(db, laura)


def test_si_sigue_sin_leer_despues_de_un_rato_vuelve_a_sonar_con_la_cuenta(db):
    laura, _, andres, _, pablo, _ = _gente(db)
    _publicar(db, "amistad.creada", [{"usuario_id": str(laura.id), "amigo_id": str(andres.id)}])
    assert len(_push(db)) == 1
    ir_a(reloj.ahora() + timedelta(minutes=31))
    _publicar(db, "amistad.creada", [{"usuario_id": str(laura.id), "amigo_id": str(andres.id)}])
    assert len(_push(db)) == 1  # la misma amistad, otra vez: nada
    _publicar(db, "amistad.creada", [{"usuario_id": str(laura.id), "amigo_id": str(pablo.id)}])
    assert titulos(db, laura) == ["Tienes 2 amistades nuevas"] and len(_push(db)) == 2


# ---- preferencia y app --------------------


def test_con_mensajes_apagado_queda_en_la_app_y_no_suena(db):
    laura, _, andres, *_ = _gente(db)
    preferir(db, laura, mensajes=False)
    _publicar(db, "amistad.creada", [{"usuario_id": str(laura.id), "amigo_id": str(andres.id)}])
    assert len(avisos(db, laura)) == 1 and _push(db) == []


def test_quien_rifa_ve_lo_de_sus_grupos_en_las_dos_apps(cliente, db):
    rifador, t_rif = crear_rifador(db)
    _, t_laura, andres, *_ = _gente(db)
    g = _grupo(cliente, t_laura)
    pide = {"grupo_id": g, "usuario_id": str(andres.id), "administradores": [str(rifador.id)]}
    _publicar(db, "grupo.solicitud_recibida", [pide])
    for app in ("compradores", "rifadores"):
        (a,) = centro(cliente, t_rif, app)["items"]
        assert a["titulo"] == "andres.m quiere entrar a Moteros" and a["enlace"]["ruta"] == f"/mensajes/{g}"


def test_de_quien_rifa_tambien_se_muestra_el_alias_o_nadie_en_particular(db):
    laura, *_ = _gente(db)
    rifador, _ = crear_rifador(db)
    _publicar(db, "amistad.creada", [{"usuario_id": str(laura.id), "amigo_id": str(rifador.id)}])
    (a,) = avisos(db, laura)
    assert a.titulo.endswith("también te sigue") and a.enlace["ruta"] == f"/rifadores/{rifador.codigo}"
    sin_alias, _ = crear_usuario(db, (Rol.COMPRADOR,), "Andrés", "Mejía")
    ana, _ = crear_usuario(db)
    _publicar(db, "amistad.creada", [{"usuario_id": str(ana.id), "amigo_id": str(sin_alias.id)}])
    assert titulos(db, ana) == ["Alguien también te sigue"]
