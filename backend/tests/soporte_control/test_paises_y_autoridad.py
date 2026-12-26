"""Correo de la autoridad y datos de cada país: siempre con dos personas."""

import pytest
from sqlalchemy import select

from app.core import modulos
from app.modulos.catalogo.modelos import Parametro
from tests.soporte_control.ayudas import codigo_error, eventos_bitacora
from tests.soporte_control.ayudas import equipo_que_entra as equipo

URL = "/admin/configuracion/cambios"
MOTIVO = {"motivo_codigo": "norma_autoridad", "motivo_detalle": "La autoridad confirmó sus datos por escrito."}
CORREO = "juegos@autoridad.example"


@pytest.fixture(autouse=True)
def _como_estaba(db):  # type: ignore[no-untyped-def]
    from app.modulos.internacional.modelos import Pais

    foto = {p.codigo: (p.autoridad, p.idioma_legal, p.activo) for p in db.scalars(select(Pais))}
    param = db.get(Parametro, "correo_autoridad")
    valor = param.valor if param else None
    db.rollback()
    yield
    db.rollback()
    db.expire_all()
    for p in db.scalars(select(Pais)):
        p.autoridad, p.idioma_legal, p.activo = foto[p.codigo]
    if param := db.get(Parametro, "correo_autoridad"):
        param.valor = valor
    db.commit()


def _dos(db):  # type: ignore[no-untyped-def]
    return equipo(db, "superadministrador", "Daniel", "Cárdenas")[1], equipo(db, "superadministrador", "Sofía", "Lara")[
        1
    ]


def _pedir(cliente, h, **cuerpo):  # type: ignore[no-untyped-def]
    return cliente.post(URL, json={**MOTIVO, **cuerpo}, headers=h)


def _pais(cliente, h, codigo="CO"):  # type: ignore[no-untyped-def]
    return next(p for p in cliente.get("/admin/configuracion", headers=h).json()["paises"] if p["codigo"] == codigo)


@pytest.mark.skipif("transparencia" not in {m.nombre for m in modulos.activos()}, reason="sin transparencia")
def test_al_quedar_el_correo_salen_los_avisos_guardados(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.transparencia.modelos import AvisoAutoridad

    ha, hb = _dos(db)
    db.get(Parametro, "correo_autoridad").valor = ""
    from app.core import reloj

    db.add(AvisoAutoridad(asunto="Sorteo", texto="Hubo una falla.", creado_en=reloj.ahora(), intentos=0))
    db.commit()
    co = _pais(cliente, ha)
    assert co["correo_autoridad"] is None and co["avisos_guardados"] == 1
    cambio = {"seccion": "parametro", "objeto": "correo_autoridad"}
    for malo in ("no-es-un-correo", "a@b", "uno@x.example, dos@x.example"):
        r = _pedir(cliente, ha, **cambio, cambio={"valor": malo})
        assert r.status_code == 422 and codigo_error(r) == "VALOR_INVALIDO", (malo, r.text)
    r = _pedir(cliente, ha, **cambio, cambio={"valor": CORREO})
    assert r.status_code == 201, r.text
    aprobar = f"/admin/aprobaciones/{r.json()['id']}/aprobacion"
    assert codigo_error(cliente.post(aprobar, json={}, headers=ha)) == "MISMA_PERSONA"
    assert _pais(cliente, ha)["avisos_guardados"] == 1
    assert cliente.post(aprobar, json={}, headers=hb).status_code == 200
    co = _pais(cliente, ha)
    assert co["correo_autoridad"] == CORREO and co["avisos_guardados"] == 0
    db.expire_all()
    aviso = db.scalar(select(AvisoAutoridad))
    assert aviso.enviado_en is not None and aviso.destino == CORREO


def test_cambiar_los_datos_de_un_pais(cliente, db) -> None:  # type: ignore[no-untyped-def]
    ha, hb = _dos(db)
    pedido = {"seccion": "pais", "objeto": "co", "cambio": {"autoridad": "Autoridad de ejemplo"}}
    assert _pedir(cliente, equipo(db, "moderacion")[1], **pedido).status_code == 403
    r = _pedir(cliente, ha, **pedido)
    assert r.status_code == 201, r.text
    antes = _pais(cliente, ha)
    assert antes["autoridad"] != "Autoridad de ejemplo" and antes["pendiente"]["codigo"] == r.json()["codigo"]
    assert codigo_error(_pedir(cliente, ha, **pedido)) == "APROBACION_PENDIENTE"
    aprobar = f"/admin/aprobaciones/{r.json()['id']}/aprobacion"
    assert codigo_error(cliente.post(aprobar, json={}, headers=ha)) == "MISMA_PERSONA"
    assert cliente.post(aprobar, json={}, headers=hb).status_code == 200
    assert _pais(cliente, ha)["autoridad"] == "Autoridad de ejemplo"
    assert eventos_bitacora(db, "configuracion.cambio_aplicado")[-1].datos["seccion"] == "pais"
    assert codigo_error(_pedir(cliente, ha, **pedido)) == "SIN_CAMBIOS"


def test_no_se_abre_otro_pais_ni_se_cierra_el_unico(cliente, db) -> None:  # type: ignore[no-untyped-def]
    ha, _ = _dos(db)
    otro = next(p for p in cliente.get("/admin/configuracion", headers=ha).json()["paises"] if p["codigo"] != "CO")
    assert otro["se_puede_abrir"] is False and otro["por_que_no"]
    r = _pedir(cliente, ha, seccion="pais", objeto=otro["codigo"], cambio={"activo": True})
    assert r.status_code == 409 and codigo_error(r) == "PAIS_SIN_REGLAS"
    r = _pedir(cliente, ha, seccion="pais", objeto="CO", cambio={"activo": False})
    assert r.status_code == 409 and codigo_error(r) == "UNICO_PAIS_ABIERTO"
    for malo in ({"moneda": "USD"}, {"autoridad": ""}, {"idioma_legal": "fr"}, {"activo": "si"}):
        r = _pedir(cliente, ha, seccion="pais", objeto="CO", cambio=malo)
        assert r.status_code == 422 and codigo_error(r) == "CAMBIO_INVALIDO", (malo, r.text)


def test_si_nadie_mas_puede_aprobar_se_dice(cliente, db) -> None:  # type: ignore[no-untyped-def]
    ha = equipo(db, "superadministrador", "Daniel", "Cárdenas")[1]
    pedido = {"seccion": "parametro", "objeto": "pasarela_pb", "cambio": {"valor": 310}}
    r = _pedir(cliente, ha, **pedido)
    assert r.status_code == 201 and "nadie más" in r.json()["aviso"]
    assert codigo_error(cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=ha)) == (
        "MISMA_PERSONA"
    )
    for ruta in ("/admin/configuracion", "/admin/pendientes"):
        s = cliente.get(ruta, headers=ha).json()["segunda_aprobacion"]
        assert s["falta"] is True and s["personas"] == 1 and s["texto"]
    equipo(db, "superadministrador", "Sofía", "Lara")
    s = cliente.get("/admin/pendientes", headers=ha).json()["segunda_aprobacion"]
    assert s["falta"] is False and s["personas"] == 2
