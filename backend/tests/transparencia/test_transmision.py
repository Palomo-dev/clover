"""Transmisión: sale al aire a su hora, la caída de la principal pasa sola a la alterna, grabación sellada."""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.transparencia import sorteo, transmision
from app.modulos.transparencia.modelos import EventoTransmision, Huella, Transmision
from tests.fabricas import ir_a
from tests.transparencia import ayudas


def _tx(db: Session, e: ayudas.Escena) -> Transmision:
    db.expire_all()
    s = sorteo.sorteo_actual(db, e.rifa.id)
    tx = transmision.de_sorteo(db, s)
    assert tx is not None
    return tx


def test_caida_de_la_principal_pasa_sola_a_la_alterna(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52, segundos=120))
    ayudas.armar(cliente, e)
    hora = ayudas.hora_sorteo(e)
    # Sale al aire sola 5 minutos antes.
    ir_a(hora - timedelta(minutes=5))
    transmision.vigilar(db)
    tx = _tx(db, e)
    assert tx.estado == "en_vivo" and tx.senal_activa == "principal" and tx.principal == "al_aire"
    assert all(d["estado"] == "al_aire" for d in tx.destinos)
    # La principal cae.
    transmision.reportar_senal(db, tx, "principal", "caida")
    db.commit()
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["transmision"]["reconectando"] is True  # TC4d
    # A los 4 segundos todavía no conmuta.
    ir_a(reloj.ahora() + timedelta(seconds=4))
    transmision.vigilar(db)
    assert _tx(db, e).senal_activa == "principal"
    # A los 5 segundos, sola, sin nadie.
    ir_a(reloj.ahora() + timedelta(seconds=1))
    transmision.vigilar(db)
    tx = _tx(db, e)
    assert tx.senal_activa == "alterna" and tx.alterna == "al_aire" and tx.principal == "caida"
    en_orden = select(EventoTransmision).where(EventoTransmision.transmision_id == tx.id).order_by(EventoTransmision.id)
    tipos = [ev.tipo for ev in db.scalars(en_orden)]
    assert tipos[-2:] == ["principal_caida", "cambio_alterna"]
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["transmision"]["reconectando"] is False and p["transmision"]["senal"] == "alterna"
    # El sorteo no depende del video: sale a su hora igual.
    ir_a(hora)
    ayudas.ejecutar(db)
    assert sorteo.sorteo_actual(db, e.rifa.id).estado == "solicitado"
    # Volver a la principal está bloqueado mientras siga caída (TA2b).
    r = cliente.post(
        f"/admin/transparencia/transmisiones/{e.rifa.codigo}/senal", json={"hacia": "principal"}, headers=e.h("andrea")
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SENAL_CAIDA"
    vista = cliente.get(f"/admin/transparencia/transmisiones/{e.rifa.codigo}", headers=e.h("andrea")).json()
    assert vista["senales"]["principal"]["estado"] == "caida"


def test_un_sorteo_suspendido_no_sale_al_aire(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    ayudas.preparar_transmision(cliente, e)
    vista = cliente.get(base, headers=e.h("andrea")).json()
    assert vista["transmision"]["puede_empezar"] is True and vista["audiencia"] is None
    ir_a(ayudas.hora_sorteo(e) - timedelta(minutes=4))
    ayudas.ejecutar(db)
    assert sorteo.sorteo_actual(db, e.rifa.id).estado == "no_armado"
    r = cliente.post(f"{base}/inicio", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_SIN_HORA", r.text
    assert cliente.get(base, headers=e.h("andrea")).json()["transmision"]["puede_empezar"] is False


def test_sin_video_de_verdad_no_se_inventa_senal_ni_audiencia(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    ayudas.preparar_transmision(cliente, e)
    assert cliente.post(f"{base}/inicio", headers=e.h("andrea")).status_code == 200
    ir_a(reloj.ahora() + timedelta(minutes=3))
    vista = cliente.get(base, headers=e.h("andrea")).json()
    assert vista["audiencia"] is None and vista["transmision"]["ensayo"] is True
    assert all(d["ahora"] is None for d in vista["destinos"])
    s = vista["senales"]
    assert s["desfase_audio_video_ms"] is None and s["retraso_publico_s"] is None
    assert {(s[k]["via"], s[k]["mbps"], s[k]["calidad"]) for k in ("principal", "alterna")} == {(None, None, None)}
    assert cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()["transmision"]["conectados"] == 0
    db.expire_all()
    assert _tx(db, e).pico == 0


def test_finalizar_guarda_la_grabacion_y_su_huella_se_sella(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    hora = ayudas.hora_sorteo(e)
    ir_a(hora - timedelta(minutes=5))
    transmision.vigilar(db)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    ir_a(hora)
    ayudas.ejecutar(db)
    # Mientras se espera el número no se termina.
    assert cliente.post(f"{base}/fin", headers=e.h("andrea")).status_code == 409
    ir_a(hora + timedelta(minutes=14))
    ayudas.ejecutar(db)
    r = cliente.post(f"{base}/fin", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    g = r.json()["grabacion"]
    assert abs(g["duracion_segundos"] - 19 * 60) <= 5 and len(g["huella"]) == 64
    assert db.scalar(select(Huella).where(Huella.tipo == "grabacion")) is not None
    rep = cliente.get(f"/admin/transparencia/autoridad/transmisiones/{e.rifa.codigo}", headers=e.h("andrea")).json()
    assert rep["grabacion"]["huella"] == g["huella"]
    # A la autoridad tampoco se le dan personas que nadie contó.
    assert (rep["pico"], rep["unicos"], rep["por_ubicacion"]) == (None, None, None)


def test_la_conmutacion_tambien_ocurre_al_consultar_la_pagina(db: Session, cliente: TestClient) -> None:
    """Sin esperar al trabajo: la consulta de la página pública (cada pocos segundos en vivo) ya conmuta a los 5 s."""
    e = ayudas.escena(db)
    ayudas.armar(cliente, e)
    ir_a(ayudas.hora_sorteo(e) - timedelta(minutes=5))
    transmision.vigilar(db)
    transmision.reportar_senal(db, _tx(db, e), "principal", "caida")
    db.commit()
    ir_a(reloj.ahora() + timedelta(seconds=5))
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["transmision"]["senal"] == "alterna" and p["transmision"]["reconectando"] is False
    assert _tx(db, e).senal_activa == "alterna"


def test_avisos_solo_de_la_lista_y_ningun_numero_en_pantalla(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    r = cliente.post(f"{base}/aviso", json={"aviso": "Ganó el 31508"}, headers=e.h("andrea"))
    assert r.status_code == 422
    r = cliente.post(f"{base}/aviso", json={"aviso": "esperando_numero"}, headers=e.h("andrea"))
    assert r.status_code == 200 and r.json()["transmision"]["aviso_pantalla"] == "Estamos esperando el número"


def test_prueba_en_el_canal_alterno_y_minimo_de_redes(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    r = cliente.put(f"{base}/prueba", json={"items": {**ayudas.PRUEBA_OK, "audio_video": False}}, headers=e.h("andrea"))
    assert r.status_code == 200 and r.json()["prueba"]["hecha"] is False
    vista = cliente.get(base, headers=e.h("andrea")).json()
    redes = [d for d in vista["destinos"] if d["tipo"] == "red"]
    assert {d["clave"] for d in redes} == {"youtube", "facebook"} and vista["redes_minimo"] == 2
    assert vista["portada"]["titulo"] and vista["portada"]["descripcion"] and vista["portada"]["imagen"]
