"""Quien escogió mostrar la cédula en persona puede cambiar de idea y verificarse en la app (C13), sin perder la fecha
que ya propuso. Y mientras nadie ha visto la cédula, la identidad no se da por verificada."""

from datetime import timedelta

from sqlalchemy import select

from app.core import reloj
from app.modulos.avisos.modelos import Aviso
from app.modulos.dinero_entrega.modelos import Entrega
from tests.dinero_entrega import ayudas as a


def _en_persona(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=5)
    a.sortear(cliente, db, esc)
    boleto = a.boleto_ganador(cliente, esc)
    r = a.verificar(cliente, esc, boleto, biometria_autorizada=False)
    assert r.status_code == 200, r.text
    return esc, boleto, r.json()


def _proponer_ganador(cliente, esc, boleto):
    r = cliente.post(
        f"/premios/{boleto}/entrega/contrapropuesta",
        headers=esc.laura.h,
        json={"fecha": (reloj.hoy_bogota() + timedelta(days=3)).isoformat(), "franja": "09:00-12:00"},
    )
    assert r.status_code == 200, r.text
    return r.json()


def _ver(cliente, esc, boleto):
    return cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()


def test_en_persona_no_dice_que_ya_esta_verificada(cliente, db):
    _, _, p = _en_persona(cliente, db)
    # Ya puede acordar la entrega, pero nadie ha visto su cédula.
    assert p["pasos"]["identidad"] == "hecho" and p["fechas"]["identidad"] is None
    assert p["verificacion"]["verificada"] is False
    assert p["verificacion"]["en_la_app"] == "disponible"
    titulos = {x.titulo for x in db.scalars(select(Aviso))}
    assert "Verificamos tu identidad" not in titulos
    assert "Quien ganó ya verificó su identidad" not in titulos
    assert "Quien ganó te muestra la cédula al recibir" in titulos


def test_cambia_a_la_app_y_conserva_la_fecha(cliente, db):
    esc, boleto, _ = _en_persona(cliente, db)
    antes = _proponer_ganador(cliente, esc, boleto)
    plazo = db.scalar(select(Entrega.vence_en))
    r = a.verificar(cliente, esc, boleto)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["verificacion"] == {
        "modalidad": "proveedor",
        "intentos": 2,
        "rechazo": None,
        "verificada": True,
        "en_la_app": None,
    }
    assert p["fechas"]["identidad"] is not None
    assert (p["estado"], p["entrega"]["fecha"]) == (antes["estado"], antes["entrega"]["fecha"])
    db.expire_all()
    assert db.scalar(select(Entrega.vence_en)) == plazo
    # El rifador ya no tiene que mirar la cédula el día de la entrega.
    vista = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert vista["ganador"]["verificacion_en_persona"] is False
    # Ya verificada: no se envía otra vez.
    assert a.verificar(cliente, esc, boleto).status_code == 409


def test_si_las_fotos_no_sirven_sigue_en_persona(cliente, db):
    esc, boleto, _ = _en_persona(cliente, db)
    _proponer_ganador(cliente, esc, boleto)
    p = a.verificar(cliente, esc, boleto, "rechazada", motivo_codigo="respaldo_borroso").json()
    assert p["estado"] == "propuesta_ganador" and p["pasos"]["identidad"] == "hecho"
    assert p["verificacion"]["modalidad"] == "en_persona"
    assert p["verificacion"]["en_la_app"] == "rechazada"
    assert p["verificacion"]["rechazo"]["fotos_a_repetir"] == ["cedula_reverso"]
    # Puede quedarse en persona…
    p = a.verificar(cliente, esc, boleto, biometria_autorizada=False).json()
    assert p["verificacion"]["en_la_app"] == "disponible" and p["verificacion"]["rechazo"] is None
    # …o volver a intentarlo.
    assert a.verificar(cliente, esc, boleto).json()["verificacion"]["verificada"] is True


def test_el_equipo_revisa_sin_frenar_la_entrega(cliente, db):
    esc, boleto, _ = _en_persona(cliente, db)
    _proponer_ganador(cliente, esc, boleto)
    p = a.verificar(cliente, esc, boleto, "en_revision").json()
    assert p["estado"] == "propuesta_ganador" and p["verificacion"]["en_la_app"] == "en_revision"
    assert a.verificar(cliente, esc, boleto).status_code == 409
    ruta = f"/admin/entregas/{esc.rifa.codigo}"
    det = cliente.get(ruta, headers=esc.eq.andrea.h).json()
    assert det["acciones"]["decidir_verificacion"] is True and det["ganador_datos"]["imagenes"]

    def decidir(**datos):
        r = cliente.post(f"{ruta}/verificacion/decision", headers=esc.eq.andrea.h, json=datos)
        assert r.status_code == 200, r.text
        return r.json()

    assert decidir(decision="rechazar", motivo_codigo="selfie_no_coincide")["estado_interno"] == "propuesta_ganador"
    assert _ver(cliente, esc, boleto)["verificacion"]["en_la_app"] == "rechazada"
    a.verificar(cliente, esc, boleto, "en_revision")
    det = decidir(decision="aprobar")
    assert det["estado_interno"] == "propuesta_ganador"
    assert det["ganador_datos"]["verificado"]["modalidad"] == "manual"
    assert _ver(cliente, esc, boleto)["verificacion"]["verificada"] is True
    titulos = [x.titulo for x in db.scalars(select(Aviso).where(Aviso.usuario_id == esc.laura.u.id))]
    assert titulos.count("Verificamos tu identidad") == 1 and "Falta repetir una foto" in titulos


def test_con_la_cedula_vista_ya_no_hace_falta(cliente, db):
    esc, boleto, _ = _en_persona(cliente, db)
    assert a.proponer(cliente, esc).status_code == 200
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    a.ir_a(reloj.ahora() + timedelta(days=2))
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta",
        headers=esc.rifador.h,
        json=a.con_codigo(cliente, esc, cedula_vista_en_persona=True),
    )
    assert r.status_code == 200, r.text
    v = _ver(cliente, esc, boleto)["verificacion"]
    assert v["verificada"] is True and v["en_la_app"] is None
    assert a.verificar(cliente, esc, boleto).status_code == 409
