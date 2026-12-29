"""Los textos legales de otro país: una persona del equipo los carga y otra anota quién los revisó. Hasta entonces nadie
los ve, y el panel dice qué le falta a cada país para abrir."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.core import reloj
from app.modulos.internacional import servicio, textos
from app.modulos.internacional.modelos import Pais, TextoLegal
from tests.soporte_control.ayudas import codigo_error, eventos_bitacora
from tests.soporte_control.ayudas import equipo_que_entra as equipo

ABOGADO = {"revisado_por_abogado": "Abogada de ejemplo", "tarjeta_profesional": "TP-0001"}


def _cuerpo(clave="terminos", idioma="es", **mas):
    return {
        "clave": clave,
        "idioma": idioma,
        "titulo": "Términos de ejemplo",
        "corto": [{"titulo": "Qué es", "texto": "Un texto de ejemplo."}],
        "puntos": [{"titulo": "1. Objeto", "texto": "Un texto de ejemplo para la prueba."}],
        **mas,
    }


@pytest.fixture
def dos(db):
    yield [equipo(db, "superadministrador", *n)[1] for n in (("Daniel", "Cárdenas"), ("Sofía", "Lara"))]
    db.rollback()
    db.execute(delete(TextoLegal).where((TextoLegal.pais != "CO") | (TextoLegal.cargado_por.is_not(None))))
    db.commit()


def _pais(cliente, h, codigo="MX"):
    return next(p for p in cliente.get("/admin/configuracion", headers=h).json()["paises"] if p["codigo"] == codigo)


def _cargar(cliente, h, pais="MX", **k):
    return cliente.post(f"/admin/configuracion/paises/{pais}/textos", json=_cuerpo(**k), headers=h)


def test_un_texto_cargado_no_se_publica_hasta_que_otra_persona_anota_la_revision(cliente, db, dos):
    ha, hb = dos
    r = _cargar(cliente, ha)
    assert r.status_code == 201, r.text
    t = r.json()
    assert (t["publicado"], t["revision"], t["idioma"]) == (False, "por_revisar", "es")
    assert cliente.get("/textos-legales/terminos?pais=MX").status_code == 404
    revisar = f"/admin/configuracion/paises/MX/textos/{t['id']}/revision"
    assert codigo_error(cliente.post(revisar, json=ABOGADO, headers=ha)) == "MISMA_PERSONA"
    assert cliente.post(revisar, json={"revisado_por_abogado": ""}, headers=hb).status_code == 422
    r = cliente.post(revisar, json=ABOGADO, headers=hb)
    assert r.status_code == 200 and r.json()["publicado"] is True and r.json()["revision"] == "revisado"
    assert cliente.post(revisar, json=ABOGADO, headers=hb).json()["publicado"] is True  # repetir no cambia nada
    publico = cliente.get("/textos-legales/terminos?pais=MX")
    assert publico.status_code == 200 and publico.json()["huella"] == t["huella"]
    assert "Abogada" not in publico.text
    acciones = ("texto_legal.cargado", "texto_legal.revisado")
    assert [eventos_bitacora(db, a)[-1].datos["pais"] for a in acciones] == ["MX", "MX"]
    assert len(eventos_bitacora(db, "texto_legal.revisado")) == 1


def test_el_panel_dice_que_le_falta_a_cada_pais(cliente, db, dos):
    ha, hb = dos
    falta = {f["clave"]: f["listo"] for f in _pais(cliente, ha)["que_falta"]}
    assert falta == {
        "autoridad": False,
        "terminos": False,
        "terminos-rifadores": False,
        "politica-datos": False,
        "reglas": False,
    }
    t = _cargar(cliente, ha).json()
    assert not next(f for f in _pais(cliente, ha)["que_falta"] if f["clave"] == "terminos")["listo"]
    cliente.post(f"/admin/configuracion/paises/MX/textos/{t['id']}/revision", json=ABOGADO, headers=hb)
    assert next(f for f in _pais(cliente, ha)["que_falta"] if f["clave"] == "terminos")["listo"]
    # Tener los textos no abre el país: siguen faltando sus reglas.
    cambio = {"motivo_codigo": "norma_autoridad", "motivo_detalle": "Un motivo de ejemplo para la prueba."}
    r = cliente.post(
        "/admin/configuracion/cambios",
        json={**cambio, "seccion": "pais", "objeto": "MX", "cambio": {"activo": True}},
        headers=ha,
    )
    assert codigo_error(r) == "PAIS_SIN_REGLAS"


def test_un_pais_con_reglas_pero_sin_textos_tampoco_se_abre(cliente, db, dos, monkeypatch):
    monkeypatch.setattr(servicio, "CON_REGLAS", frozenset({"CO", "MX"}))
    cuerpo = {
        "motivo_codigo": "norma_autoridad",
        "motivo_detalle": "Un motivo de ejemplo para la prueba.",
        "seccion": "pais",
        "objeto": "MX",
        "cambio": {"autoridad": "Autoridad de ejemplo", "activo": True},
    }
    r = cliente.post("/admin/configuracion/cambios", json=cuerpo, headers=dos[0])
    assert r.status_code == 409 and codigo_error(r) == "PAIS_SIN_TEXTOS"
    assert r.json()["error"]["detalles"]["faltan"] == ["politica-datos", "terminos", "terminos-rifadores"]


def test_en_colombia_un_texto_nuevo_espera_la_revision_y_su_fecha(cliente, db, dos):
    ha, hb = dos
    antes = cliente.get("/textos-legales/terminos").json()
    manana = (reloj.hoy_bogota() + timedelta(days=1)).isoformat()
    t = _cargar(cliente, ha, "CO", vigente_desde=manana).json()
    assert cliente.get("/textos-legales/terminos").json()["huella"] == antes["huella"]
    r = cliente.post(f"/admin/configuracion/paises/CO/textos/{t['id']}/revision", json=ABOGADO, headers=hb)
    assert r.status_code == 200
    assert cliente.get("/textos-legales/terminos").json()["huella"] == antes["huella"]  # vale desde mañana
    lista = cliente.get("/admin/configuracion/paises/CO/textos", headers=ha).json()
    assert {"terminos", "terminos-rifadores", "politica-datos"} == {x["clave"] for x in lista}
    assert next(x for x in lista if x["id"] == t["id"])["vigente_desde"] == manana


def test_lo_que_no_se_puede_cargar(cliente, db, dos):
    ha, _ = dos
    ayer = (reloj.hoy_bogota() - timedelta(days=1)).isoformat()
    assert codigo_error(_cargar(cliente, ha, vigente_desde=ayer)) == "FECHA_PASADA"
    assert _cargar(cliente, ha, clave="otra").status_code == 422
    assert _cargar(cliente, ha, idioma="fr").status_code == 422
    assert _cargar(cliente, ha, puntos=[]).status_code == 422
    assert _cargar(cliente, ha, "ZZ").status_code == 404
    assert _cargar(cliente, ha).status_code == 201
    assert _cargar(cliente, ha).status_code == 409  # el mismo texto otra vez
    otro = _cargar(cliente, ha, titulo="Términos corregidos")
    assert otro.status_code == 201 and otro.json()["version"].endswith("-2")
    moderacion = equipo(db, "moderacion")[1]
    assert _cargar(cliente, moderacion, titulo="Sin permiso").status_code == 403
    ruta = f"/admin/configuracion/paises/MX/textos/{uuid.uuid4()}/revision"
    assert cliente.post(ruta, json=ABOGADO, headers=ha).status_code == 404


def test_la_base_no_deja_publicar_lo_cargado_sin_revision(db, dos, cliente):
    _cargar(cliente, dos[0])
    fila = db.scalar(select(TextoLegal).where(TextoLegal.pais == "MX"))
    fila.publicado = True
    with pytest.raises(IntegrityError, match="publicado_con_revision"):
        db.commit()
    db.rollback()


def test_los_textos_de_colombia_siguen_publicados(db):
    assert textos.vigente(db, "terminos", "es").publicado is True
    assert db.get(Pais, "CO").activo
