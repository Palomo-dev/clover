"""Quién autoriza cada rifa: la tabla oficial (Decreto 1068 de 2015, art. 2.7.3.3) y que quede escrito en la rifa."""

import importlib.util
from pathlib import Path

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.jugadores.modelos import Municipio
from app.modulos.rifas import autoridades, garantias, lugares
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador

pytestmark = pytest.mark.usefixtures("db")

COLJUEGOS = ("coljuegos", "Coljuegos", "Coljuegos")
BOGOTA = ("loteria_bogota", "Lotería de Bogotá", "la Lotería de Bogotá")
ANTIOQUIA = ("sociedad_departamental", "Entidad de juegos de Antioquia", "la entidad de juegos de Antioquia")


def _quien(db, tipo: str, codigos: list[str]) -> tuple[str, str, str]:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, lugar=(tipo, codigos))
    a = lugares.autoridad(db, rifa)
    return a["clave"], a["nombre"], a["texto"]


@pytest.mark.parametrize(
    ("tipo", "codigos", "esperado"),
    [
        ("municipio", ["05001"], ("alcaldia", "Alcaldía de Medellín", "la Alcaldía de Medellín")),
        ("municipio", ["11001"], BOGOTA),
        ("departamento", ["11"], BOGOTA),
        ("municipio", ["05001", "05266"], ANTIOQUIA),
        ("departamento", ["05"], ANTIOQUIA),
        ("municipio", ["05001", "11001"], ANTIOQUIA),
        ("municipio", ["05001", "05266", "11001"], COLJUEGOS),
        ("departamento", ["05", "11"], COLJUEGOS),
        ("municipio", ["05001", "76001"], COLJUEGOS),
        ("departamento", ["05", "76"], COLJUEGOS),
        ("pais", [], COLJUEGOS),
    ],
)
def test_la_tabla_oficial(db, tipo, codigos, esperado):
    assert _quien(db, tipo, codigos) == esperado


def test_la_migracion_llena_las_de_antes_con_la_misma_tabla(db):
    ruta = Path(__file__).parents[1] / "alembic" / "versions" / "0058_quien_autoriza.py"
    spec = importlib.util.spec_from_file_location("m0058", ruta)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    filas = db.scalars(select(Municipio).order_by(Municipio.codigo)).all()
    municipios = {f.codigo: f.nombre for f in filas}
    deptos = {f.departamento_codigo: f.departamento for f in filas}
    casos = [("municipio", [c]) for c in municipios] + [("departamento", [c]) for c in deptos]
    casos += [("municipio", ["05001", "11001"]), ("municipio", ["05001", "05266", "11001"]), ("pais", [])]
    for tipo, codigos in casos:
        lugares_ = [
            {
                "codigo": c,
                "nombre": lugares.municipios.nombre_propio(municipios.get(c) or deptos[c]),
                "departamento": lugares.municipios.nombre_propio(deptos[c[:2]]),
            }
            for c in codigos
        ]
        clave, nombre = autoridades.de_lugar(tipo, lugares_)
        assert m._autoridad(tipo, codigos, municipios, deptos) == (str(clave), nombre), codigos


def test_queda_escrito_al_fijar_el_nivel_y_sigue_al_lugar(db, monkeypatch):
    monkeypatch.setattr(garantias.niveles, "hay_operador", lambda: True)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, lugar=("municipio", ["11001"]))
    assert rifa.autoridad is None  # en borrador todavía puede cambiar de nivel
    garantias.fijar_nivel(db, rifa, NivelGarantias.CINCO_GARANTIAS)
    assert (rifa.autoridad, rifa.autoridad_nombre) == ("loteria_bogota", "Lotería de Bogotá")
    lugares.fijar(db, rifa, "municipio", ["05001"])
    assert (rifa.autoridad, rifa.autoridad_nombre) == ("alcaldia", "Alcaldía de Medellín")


def test_una_verificada_nunca_nombra_autoridad(cliente, db):
    rifador, t = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.EN_REVISION, nivel=NivelGarantias.VERIFICADA)
    lugares.fijar(db, rifa, "municipio", ["05001"])
    db.commit()
    assert rifa.autoridad is None and lugares.autoridad(db, rifa) is None
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(t)).json()["autoriza"] is None
    with pytest.raises(IntegrityError, match="verificada_sin_autoridad"):
        db.execute(
            text("UPDATE rifas SET autoridad = 'coljuegos', autoridad_nombre = 'Coljuegos' WHERE id = :i"),
            {"i": rifa.id},
        )
    db.rollback()


@pytest.mark.nivel("verificada")
def test_un_borrador_sin_nivel_sigue_el_de_la_plataforma(cliente, db):
    """Todavía no se envía y ya se ve en el panel: si saldría «Verificada», tampoco nombra autoridades."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, lugar=("municipio", ["05001"]))
    rifa.nivel_garantias = None
    db.commit()
    _, ta = crear_admin(db)
    assert cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(ta)).json()["autoriza"] is None


def test_se_ve_en_la_rifa_en_el_tramite_y_en_lo_que_se_radica(cliente, db):
    rifador, t = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.APROBADA, lugar=("municipio", ["05001"]))
    _, ta = crear_admin(db)
    alcaldia = {"clave": "alcaldia", "nombre": "Alcaldía de Medellín", "texto": "la Alcaldía de Medellín"}
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(t)).json()["autoriza"] == alcaldia
    assert cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(ta)).json()["autoriza"] == alcaldia
    filas = cliente.get("/admin/tramites", headers=cabeceras(ta)).json()["items"]
    assert [f["autoriza"] for f in filas if f["rifa_codigo"] == rifa.codigo] == [alcaldia]
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=cabeceras(ta), json={})
    assert r.status_code == 200, r.text
    db.refresh(rifa)
    assert (rifa.autoridad, rifa.autoridad_nombre) == ("alcaldia", "Alcaldía de Medellín")
    solicitud = db.scalar(
        text("SELECT solicitud FROM tramites_operador WHERE rifa_id = :i AND tipo = 'radicar_rifa'"), {"i": rifa.id}
    )
    assert solicitud["autoridad"] == alcaldia


def test_el_texto_sale_de_lo_guardado():
    assert autoridades.salida("coljuegos", "Coljuegos")["texto"] == "Coljuegos"
