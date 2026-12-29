"""Pasarle un perfil, una rifa o una autorización a otra persona, y ver el documento completo (A3, A4, A5)."""

import pytest
from sqlalchemy import select

from app.modulos.auditoria.modelos import EventoAuditoria
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario
from tests.soporte_control.ayudas import codigo_error, eventos_bitacora
from tests.soporte_control.ayudas import equipo_que_entra as equipo
from tests.test_panel_fase2_a3a5 import _verificacion_en_revision

TURNO = {"motivo_codigo": "fin_de_turno"}


def _casos(db):  # type: ignore[no-untyped-def]
    v, _ = _verificacion_en_revision(db)
    rifador, _ = crear_rifador(db)
    revision = crear_rifa(db, rifador, estado="en_revision")
    aprobada = crear_rifa(db, rifador, estado="aprobada")
    return {
        "perfil": (f"/admin/verificaciones/{v.id}", "/admin/verificaciones", str(v.id)),
        "rifa": (f"/admin/rifas/{revision.codigo}", "/admin/rifas", revision.codigo),
        "autorizacion": (f"/admin/tramites/{aprobada.codigo}", "/admin/tramites", aprobada.codigo),
    }


@pytest.mark.parametrize("tipo", ["perfil", "rifa", "autorizacion"])
def test_pasar_un_caso_a_quien_pueda_atenderlo(cliente, db, tipo) -> None:  # type: ignore[no-untyped-def]
    url, _, _ = _casos(db)[tipo]
    yo, h = equipo(db, "operaciones", "Andrea", "Gómez")
    otra, _ = equipo(db, "operaciones", "Julián", "Torres")
    camila, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    personas = cliente.get(f"/admin/asignaciones/personas?tipo={tipo}", headers=h).json()["personas"]
    assert {p["codigo"] for p in personas} == {yo.codigo, otra.codigo}

    ruta = f"{url}/asignacion"
    r = cliente.post(ruta, json={"responsable": otra.codigo}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "MOTIVO_REQUERIDO"
    r = cliente.post(ruta, json={"responsable": camila.codigo, **TURNO}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "RESPONSABLE_SIN_PERMISO"
    r = cliente.post(ruta, json={"responsable": "US-NADIE", **TURNO}, headers=h)
    assert r.status_code == 404 and codigo_error(r) == "PERSONA_NO_ENCONTRADA"
    assert cliente.post(ruta, json={"responsable": otra.codigo, **TURNO}, headers=hfin).status_code == 403
    r = cliente.post(ruta, json=TURNO, headers=equipo(db, "fiscalizacion")[1])
    assert r.status_code == 403 and codigo_error(r) == "SOLO_LECTURA"

    r = cliente.post(ruta, json={"responsable": otra.codigo, **TURNO}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["responsable"]["codigo"] == otra.codigo and r.json()["por"]["codigo"] == yo.codigo
    r = cliente.post(ruta, json={"responsable": otra.codigo, **TURNO}, headers=h)
    assert r.status_code == 409 and codigo_error(r) == "YA_ES_RESPONSABLE"
    # Sin responsable queda a nombre de quien lo pide.
    assert cliente.post(ruta, json=TURNO, headers=h).json()["responsable"]["codigo"] == yo.codigo
    eventos = eventos_bitacora(db, "panel.caso_asignado")
    assert [e.datos["responsable"] for e in eventos] == [otra.codigo, yo.codigo]
    assert eventos[0].actor_id == yo.id and eventos[0].datos["motivo_codigo"] == "fin_de_turno"
    if tipo != "autorizacion":
        assert cliente.get(url, headers=h).json()["responsable"]["codigo"] == yo.codigo


def test_la_cola_dice_de_quien_es_cada_caso(cliente, db) -> None:  # type: ignore[no-untyped-def]
    casos = _casos(db)
    yo, h = equipo(db, "operaciones", "Andrea", "Gómez")
    for url, cola, objeto in casos.values():
        r = cliente.get(cola, headers=h)
        assert r.status_code == 200, (cola, r.text)
        cuerpo = r.json()
        filas = cuerpo if isinstance(cuerpo, list) else cuerpo["items"]
        fila = next(f for f in filas if objeto in (str(f.get("id")), f.get("codigo"), f.get("rifa_codigo")))
        assert fila["responsable"] is None
        assert cliente.post(f"{url}/asignacion", json=TURNO, headers=h).status_code == 200
        cuerpo = cliente.get(cola, headers=h).json()
        filas = cuerpo if isinstance(cuerpo, list) else cuerpo["items"]
        fila = next(f for f in filas if objeto in (str(f.get("id")), f.get("codigo"), f.get("rifa_codigo")))
        assert fila["responsable"]["codigo"] == yo.codigo


def test_un_caso_resuelto_no_se_pasa(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_venta")
    _, h = equipo(db, "operaciones")
    for que in ("rifas", "tramites"):
        r = cliente.post(f"/admin/{que}/{rifa.codigo}/asignacion", json=TURNO, headers=h)
        assert r.status_code == 409 and codigo_error(r) == "CASO_YA_RESUELTO"


def test_ver_el_documento_completo_pide_motivo_y_queda_registrado(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.rifadores.modelos import PerfilRifador

    v, token = _verificacion_en_revision(db)
    numero = db.get(PerfilRifador, v.rifador_id).documento_numero
    url = f"/admin/verificaciones/{v.id}"
    yo, h = equipo(db, "operaciones")
    ficha = cliente.get(url, headers=h)
    assert ficha.status_code == 200, ficha.text
    d = ficha.json()
    assert numero not in ficha.text and numero not in cliente.get("/admin/verificaciones", headers=h).text
    assert d["puedes_ver_documento"] is True and (d["intento"], d["intentos"]) == (1, 1)
    assert d["compras"] == {"cantidad": 0, "boletos": 0, "valor": 0} and d["reportes"]["total"] == 0
    assert "nacimiento" in d

    assert codigo_error(cliente.post(f"{url}/documento", json={}, headers=h)) == "MOTIVO_REQUERIDO"
    for sin in (equipo(db, "finanzas")[1], equipo(db, "moderacion")[1], cabeceras(token), crear_usuario(db)[1]):
        sin = cabeceras(sin) if isinstance(sin, str) else sin
        assert cliente.post(f"{url}/documento", json={"motivo_codigo": "x"}, headers=sin).status_code == 403
    r = cliente.post(f"{url}/documento", json={}, headers=equipo(db, "fiscalizacion")[1])
    assert r.status_code == 403 and codigo_error(r) == "SOLO_LECTURA"
    assert not eventos_bitacora(db, "panel.documento_consultado")

    motivo = {"motivo_codigo": "comprobar_identidad", "motivo_detalle": "La foto de la cédula no se lee bien."}
    r = cliente.post(f"{url}/documento", json=motivo, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["numero"] == numero and r.headers["cache-control"] == "no-store"
    (e,) = eventos_bitacora(db, "panel.documento_consultado")
    assert e.actor_id == yo.id and e.datos["motivo_codigo"] == "comprobar_identidad"
    assert all(numero not in str(x.datos) for x in db.scalars(select(EventoAuditoria)))
