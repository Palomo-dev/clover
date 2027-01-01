"""Fotos que ve mucha gente (grupos, novedades y grupos públicos): nadie más las ve hasta que se aprueban. Las de un
chat privado se envían de una vez."""

from types import SimpleNamespace
from typing import Any

import pytest
from sqlalchemy import select

from app.core import analisis as core_analisis
from app.core.analisis import SIMULADO
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos.modelos import Aviso
from app.modulos.catalogo.modelos import Parametro
from app.modulos.revision_automatica import motor
from app.modulos.revision_automatica.modelos import Accion, Area
from app.modulos.social_contenido.vision.cuidado import Cuidado
from app.modulos.social_mensajes import fotos
from app.modulos.social_mensajes.modelos import EstadoFoto, Foto
from tests.fabricas import crear_admin
from tests.social_mensajes.ayudas import abrir, comprador, enviar, equipo, escenario_rifa, h, subir_foto
from tests.social_mensajes.test_grupos_publicos import _crear, _publico, _union

COLA = "/admin/fotos"


def _encender(db: Any) -> None:
    db.get(Parametro, "rev_fotos_modo").valor = "encendida"
    db.commit()


def _novedad(cliente: Any, e: dict[str, Any], texto: str = "Ya llegó la moto") -> tuple[str, dict[str, Any], str]:
    canal = cliente.get(f"/rifas/{e['rifa'].codigo}/canal", headers=h(e["t_rif"])).json()["id"]
    foto = subir_foto(cliente, e["t_rif"])
    r = enviar(cliente, e["t_rif"], canal, texto, adjuntos=[foto])
    assert r.status_code == 201, r.text
    return canal, r.json(), foto


def _ultimo(cliente: Any, token: str, conv: str) -> dict[str, Any]:
    r = cliente.get(f"/conversaciones/{conv}/mensajes", headers=h(token))
    assert r.status_code == 200, r.text
    return next(m for m in r.json()["items"] if m["texto"] and "llegó la moto" in m["texto"])


def _decidir(cliente: Any, token: str, codigo: str, **cuerpo: Any) -> Any:
    return cliente.post(f"{COLA}/{codigo}/decision", json=cuerpo, headers=h(token))


def test_la_foto_de_una_novedad_espera_y_solo_la_ve_quien_la_subio(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    canal, n, foto = _novedad(cliente, e)
    [mia] = n["adjuntos"]
    assert mia["estado"] == "en_revision" and mia["estado_texto"].startswith("Estamos revisando")
    assert cliente.get(mia["url"], headers=h(e["t_rif"])).status_code == 200
    # El texto ya salió; la foto no, ni en la lista ni pidiéndola por su dirección.
    vista = _ultimo(cliente, e["t_laura"], canal)
    assert vista["adjuntos"] == [] and vista["fotos_en_revision"] == 1
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_laura"])).status_code == 404

    _, t = equipo(db, "moderacion", "Santiago")
    [f] = cliente.get(COLA, headers=h(t)).json()["items"]
    assert f["objeto"] == "novedad" and f["rifa_codigo"] == e["rifa"].codigo and f["texto"] == "Ya llegó la moto"
    assert cliente.get(f["foto_url"], headers=h(t)).status_code == 200
    r = _decidir(cliente, t, f["codigo"], decision="aprobar", motivo_detalle="Es la moto de la rifa.")
    assert r.status_code == 200, r.text
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "foto.publicada"))
    assert ev.datos["explicacion"] == "Es la moto de la rifa."
    vista = _ultimo(cliente, e["t_laura"], canal)
    assert [a["estado"] for a in vista["adjuntos"]] == ["publicada"] and vista["fotos_en_revision"] == 0
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_laura"])).status_code == 200
    r = _decidir(cliente, t, f["codigo"], decision="aprobar")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "FOTO_YA_DECIDIDA"


def test_rechazarla_pide_motivo_y_se_le_avisa_a_quien_la_subio(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    canal, _, foto = _novedad(cliente, e)
    santiago, t = equipo(db, "moderacion", "Santiago")
    codigo = cliente.get(COLA, headers=h(t)).json()["items"][0]["codigo"]
    assert _decidir(cliente, t, codigo, decision="rechazar").status_code == 422
    r = _decidir(cliente, t, codigo, decision="rechazar", motivo_codigo="menores", motivo_detalle="Hay un niño atrás.")
    assert r.status_code == 200, r.text
    [mia] = _ultimo(cliente, e["t_rif"], canal)["adjuntos"]
    assert mia["estado"] == "rechazada" and "menor de edad" in mia["estado_texto"]
    vista = _ultimo(cliente, e["t_laura"], canal)
    assert vista["adjuntos"] == [] and vista["fotos_en_revision"] == 0
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_laura"])).status_code == 404
    a = db.scalar(select(Aviso).where(Aviso.usuario_id == e["rifador"].id, Aviso.tipo == "foto_revisada"))
    assert a.app == "rifadores" and "atrás" not in a.detalle  # el detalle es solo para el equipo
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "foto.rechazada"))
    assert evento.actor_id == santiago.id


def test_en_un_chat_y_en_un_grupo_privado_se_envian_de_una_vez(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    foto = subir_foto(cliente, e["t_laura"])
    m = enviar(cliente, e["t_laura"], conv["id"], "Mira", adjuntos=[foto]).json()
    assert m["adjuntos"][0]["estado"] == "publicada" and m["fotos_en_revision"] == 0
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(e["t_rif"])).status_code == 200
    g = _crear(cliente, e["t_laura"])
    foto = subir_foto(cliente, e["t_laura"])
    m = enviar(cliente, e["t_laura"], g["id"], "Mira", adjuntos=[foto]).json()
    assert m["adjuntos"][0]["estado"] == "publicada"
    assert db.scalar(select(Foto)) is None


def test_en_un_grupo_publico_esperan_y_al_volverse_publico_tambien(cliente: Any, db: Any) -> None:
    from tests.social_mensajes.test_grupos_publicos import _categoria

    _, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m")
    g = _publico(cliente, t_laura)
    _union(cliente, t_andres, g)
    cliente.post(f"/grupos/{g['id']}/solicitudes/{andres.id}/aceptacion", headers=h(t_laura))
    foto = subir_foto(cliente, t_laura)
    enviar(cliente, t_laura, g["id"], "Ya llegó la moto", adjuntos=[foto])
    assert _ultimo(cliente, t_andres, g["id"])["fotos_en_revision"] == 1
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(t_andres)).status_code == 404

    privado = _crear(cliente, t_andres, "Paseos")
    vieja = subir_foto(cliente, t_andres)
    enviar(cliente, t_andres, privado["id"], "Ya llegó la moto", adjuntos=[vieja])
    r = cliente.patch(
        f"/grupos/{privado['id']}", json={"publico": True, "categoria": _categoria(cliente)}, headers=h(t_andres)
    )
    assert r.status_code == 200, r.text
    assert _ultimo(cliente, t_andres, privado["id"])["adjuntos"][0]["estado"] == "en_revision"


def test_el_grupo_conserva_su_foto_hasta_que_se_apruebe_la_nueva(cliente: Any, db: Any) -> None:
    _, t_laura = comprador(db, "laura.r")
    _, t = equipo(db, "operaciones", "Andrea")
    primera, segunda, tercera = (subir_foto(cliente, t_laura, "foto_grupo") for _ in range(3))
    g = _crear(cliente, t_laura, foto_ref=primera)
    url = f"/grupos/{g['id']}"
    [f] = cliente.get(COLA, headers=h(t)).json()["items"]
    assert _decidir(cliente, t, f["codigo"], decision="aprobar").status_code == 200

    for ref in (segunda, tercera):  # solo cuenta la última
        r = cliente.patch(url, json={"foto_ref": ref}, headers=h(t_laura))
        assert r.status_code == 200, r.text
    g = r.json()
    assert g["foto_url"] and g["foto_en_revision"]["referencia"] == tercera
    [f] = cliente.get(COLA, headers=h(t)).json()["items"]
    r = _decidir(cliente, t, f["codigo"], decision="rechazar", motivo_codigo="ajena")
    assert r.status_code == 200, r.text
    g = cliente.get(url, headers=h(t_laura)).json()
    assert g["foto_url"] and g["foto_en_revision"]["estado"] == "rechazada"
    r = cliente.patch(url, json={"foto_ref": None}, headers=h(t_laura))
    assert r.json()["foto_url"] is None and r.json()["foto_en_revision"] is None
    assert set(db.scalars(select(Foto.estado))) == {EstadoFoto.RETIRADA}


def test_encendida_publica_lo_claro_y_lo_dudoso_lo_ve_una_persona(cliente: Any, db: Any) -> None:
    _encender(db)
    e = escenario_rifa(db)
    canal, _, _foto = _novedad(cliente, e)
    motor.procesar(db)
    assert _ultimo(cliente, e["t_laura"], canal)["adjuntos"][0]["estado"] == "publicada"
    [f] = db.scalars(select(Foto))
    assert motor.ultima(db, Area.FOTOS, str(f.id)).accion == Accion.APROBADA_SOLA and f.decidida_por is None


@pytest.mark.parametrize(
    ("cambio", "clave", "color"),
    [
        ({"solo_adultos_pb": 5000}, "adultos", "amarillo"),
        ({"sin_violencia_pb": 5000}, "violencia", "rojo"),
        ({"sin_violencia_pb": 9000}, "violencia", "amarillo"),
        ({"texto_en_pantalla": "Escríbeme al 300 123 45 67"}, "contacto", "amarillo"),
        ({"texto_en_pantalla": "Ganas seguro"}, "promesas", "amarillo"),
    ],
)
def test_una_foto_dudosa_no_se_publica_sola(cliente: Any, db: Any, cambio: Any, clave: str, color: str) -> None:
    _encender(db)
    e = escenario_rifa(db)
    canal, _, foto = _novedad(cliente, e)
    SIMULADO.fijar(foto, **cambio)
    motor.procesar(db)
    assert _ultimo(cliente, e["t_laura"], canal)["fotos_en_revision"] == 1
    [f] = db.scalars(select(Foto))
    r = motor.ultima(db, Area.FOTOS, str(f.id))
    assert r.color == color and [c["clave"] for c in r.condiciones if c["color"] != "verde"] == [clave]


@pytest.fixture
def propio(monkeypatch: Any) -> None:
    ajustes = core_analisis.obtener_settings().model_copy(update={"analisis": "propio"})
    monkeypatch.setattr(core_analisis, "obtener_settings", lambda: ajustes)


@pytest.mark.parametrize(
    ("visto", "letrero", "clave", "detalle"),
    [
        (Cuidado(4000, 9950, menores=(0,)), "", "adultos", "Parece que sale un menor de edad."),
        (Cuidado(9900, 500, armas=(0,)), "", "violencia", "Parece que sale un arma."),
        (Cuidado(9900, 9000, desnudos=(0,)), "", "violencia", "No es claro si sale un desnudo."),
        (Cuidado(9900, 9950), "Escríbeme al 300 123 45 67", "contacto", None),
        (Cuidado(9900, 9950), "", None, None),
    ],
)
def test_el_reconocedor_propio_mira_la_foto(
    cliente: Any, db: Any, monkeypatch: Any, propio: None, visto: Any, letrero: str, clave: str | None, detalle: Any
) -> None:
    _encender(db)
    e = escenario_rifa(db)
    canal = _novedad(cliente, e)[0]
    monkeypatch.setattr(fotos.imagen, "abrir", lambda *_: None)  # la de la prueba no trae una imagen de verdad
    monkeypatch.setattr(fotos.cuidado, "de_foto", lambda foto: visto)
    renglones = [SimpleNamespace(texto=letrero, seguridad=99)] if letrero else []
    monkeypatch.setattr(fotos.lector, "letreros", lambda foto: renglones)
    motor.procesar(db)
    [f] = db.scalars(select(Foto))
    r = motor.ultima(db, Area.FOTOS, str(f.id))
    assert [c["clave"] for c in r.condiciones if c["color"] != "verde"] == ([clave] if clave else [])
    if detalle:
        assert next(c for c in r.condiciones if c["clave"] == clave)["detalle"] == detalle
    assert _ultimo(cliente, e["t_laura"], canal)["fotos_en_revision"] == (1 if clave else 0)


def test_una_foto_que_no_abre_la_mira_una_persona(cliente: Any, db: Any, propio: None) -> None:
    _encender(db)
    e = escenario_rifa(db)
    _novedad(cliente, e)
    motor.procesar(db)
    [f] = db.scalars(select(Foto))
    assert motor.ultima(db, Area.FOTOS, str(f.id)).sin_analisis and f.estado == EstadoFoto.EN_REVISION


def test_permiso_propio_y_nadie_decide_la_suya(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    _novedad(cliente, e)
    _, t_admin = crear_admin(db)
    codigo = cliente.get(COLA, headers=h(t_admin)).json()["items"][0]["codigo"]
    for rol in ("finanzas", "cumplimiento", "fiscalizacion"):
        _, t = equipo(db, rol, "Otra")
        assert _decidir(cliente, t, codigo, decision="aprobar").status_code == 403, rol
    assert cliente.get(COLA, headers=h(e["t_laura"])).status_code == 403
    f = db.scalar(select(Foto))
    admin, t = equipo(db, "moderacion", "Santiago")
    f.usuario_id = admin.id
    db.commit()
    assert _decidir(cliente, t, codigo, decision="aprobar").status_code == 403
