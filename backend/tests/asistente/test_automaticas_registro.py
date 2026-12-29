"""R28 · Registro de las automáticas: lo que nunca contesta, el enlace a la conversación, reportar y el aviso de lo que
se le pasa a la persona. Y las conversaciones guardadas del asistente. Con la mensajería real."""

import uuid
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.asistente import automaticas, trabajos
from app.modulos.asistente.modelos import RegistroAutomatico
from app.modulos.social_contenido.modelos import Bloqueo
from app.modulos.social_mensajes.modelos import Mensaje
from tests.asistente.conftest import conversar, preguntar
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a
from tests.social_mensajes.ayudas import abrir, enviar, escuchar

TEMAS = ["fecha", "precio", "ganador", "autorizacion"]
TODAS = "/rifador/respuestas-automaticas/registro"


@pytest.mark.parametrize(
    "texto",
    [
        "¿Cuándo van a tener la autorización?",
        "¿Para qué fecha les dan el permiso de Coljuegos?",
        "¿Ya casi sale la autorización?",
        "¿La autorización se demora mucho?",
        "¿Van a pedir el permiso?",
        "¿Cuándo será legal la rifa?",
    ],
)
def test_nunca_dice_cuando_tendra_autorizacion(texto: str) -> None:
    assert automaticas.clasificar(texto)[1] == "cuando_autorizacion"


@pytest.mark.parametrize(
    ("texto", "nunca"),
    [
        ("¿Te puedo pagar por Nequi?", "pago_por_fuera"),
        ("Paga aquí [enlace de pago oculto]", "pago_por_fuera"),
        ("¿Me mandas el link para pagar?", "pago_por_fuera"),
        ("[enlace de contacto oculto]", "datos_personales"),
        ("¿Me aseguras que gano?", "promesa"),
        ("¿Cuál es el celular del ganador?", "datos_personales"),
        ("Quiero poner una queja", "queja"),
        ("¿Me devuelven la plata?", "queja"),
        ("Quiero que me hagan la devolución", "queja"),
    ],
)
def test_lo_demas_que_nunca_contesta(texto: str, nunca: str) -> None:
    assert automaticas.clasificar(texto)[1] == nunca


@pytest.mark.parametrize(
    ("texto", "tema"),
    [
        ("¿Es legal? ¿tiene póliza?", "autorizacion"),
        ("¿Cuándo es el sorteo? ¿Tiene autorización?", None),
        ("¿Cuándo es el sorteo?", "fecha"),
        ("¿Cuánto vale el boleto?", "precio"),
    ],
)
def test_lo_que_si_puede_contestar(texto: str, tema: str | None) -> None:
    obtenido, nunca = automaticas.clasificar(texto)
    assert nunca is None and (tema is None or obtenido == tema)


def test_un_enlace_solo_no_es_un_pago_por_fuera() -> None:
    assert automaticas.clasificar("¿Me pasas el link de la rifa?") == (None, None)
    assert automaticas.clasificar("https://ejemplo.com/moto") == (None, None)


def _activar(cliente: Any, token: str, codigo: str, **k: Any) -> None:
    cuerpo = {"activa": True, "modo": "al_instante", "temas": TEMAS, **k}
    r = cliente.put(f"/rifador/rifas/{codigo}/respuestas-automaticas", json=cuerpo, headers=cabeceras(token))
    assert r.status_code == 200, r.text


@pytest.mark.mensajeria_real
def test_registro_de_todas_mis_rifas(cliente: Any, db: Any) -> None:
    rifador, t_rif = crear_rifador(db)
    moto, casa = crear_rifa(db, rifador), crear_rifa(db, rifador)
    _activar(cliente, t_rif, moto.codigo)
    _activar(cliente, t_rif, casa.codigo)
    _laura, t_laura = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    conv = abrir(cliente, t_laura, rifa_codigo=moto.codigo)
    with escuchar("automatica.pasada") as pasadas:
        assert enviar(cliente, t_laura, conv["id"], "¿Cuánto vale el boleto?").status_code == 201
        assert pasadas == []
        enviar(cliente, t_laura, conv["id"], "¿Cuándo van a tener la autorización?")
    assert pasadas[0]["motivo"] == "cuando_autorizacion" and pasadas[0]["conversacion_id"] == conv["id"]
    assert pasadas[0]["rifa_codigo"] == moto.codigo and pasadas[0]["rifador_id"] == str(rifador.id)
    r = cliente.get(TODAS, headers=cabeceras(t_rif))
    assert r.status_code == 200, r.text
    todas = r.json()
    assert todas["total"] == 2 and "Restrepo" not in r.text and "Laura" not in r.text
    pasada, respondida = todas["items"]
    assert pasada["estado"] == "pasada" and "autorización" in pasada["motivo"] and pasada["respuesta"] is None
    assert respondida["rifa"]["codigo"] == moto.codigo and respondida["se_puede_reportar"] is True
    # «Ver la conversación»: el id abre el chat, y el mensaje está ahí con su marca.
    assert cliente.get(f"/conversaciones/{respondida['conversacion_id']}", headers=cabeceras(t_rif)).status_code == 200
    m = db.get(Mensaje, uuid.UUID(respondida["respuesta_mensaje_id"]))
    assert str(m.conversacion_id) == conv["id"]
    chat = cliente.get(f"/conversaciones/{conv['id']}/mensajes", headers=cabeceras(t_laura)).text
    assert chat.count("Respuesta automática · Inteligencia artificial") >= 2
    # Filtros.
    assert cliente.get(f"{TODAS}?estado=pasada", headers=cabeceras(t_rif)).json()["total"] == 1
    assert cliente.get(f"{TODAS}?rifa={casa.codigo}", headers=cabeceras(t_rif)).json()["total"] == 0
    assert cliente.get(f"{TODAS}?estado=otra", headers=cabeceras(t_rif)).status_code == 422
    # Permisos: otro rifador, un comprador y sin sesión.
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    assert cliente.get(TODAS, headers=cabeceras(t_otro)).json()["total"] == 0
    assert cliente.get(f"{TODAS}?rifa={moto.codigo}", headers=cabeceras(t_otro)).status_code == 404
    assert cliente.get(TODAS, headers=cabeceras(t_laura)).status_code == 403
    assert cliente.get(TODAS).status_code == 401


@pytest.mark.mensajeria_real
def test_reportar_una_respuesta(cliente: Any, db: Any) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, t_rif, rifa.codigo)
    _, t_laura = crear_usuario(db)
    conv = abrir(cliente, t_laura, rifa_codigo=rifa.codigo)
    enviar(cliente, t_laura, conv["id"], "¿Cuánto vale el boleto?")
    [item] = cliente.get(TODAS, headers=cabeceras(t_rif)).json()["items"]
    url = "/asistente/respuestas-automaticas/reporte"
    cuerpo = {"mensaje_id": item["respuesta_mensaje_id"], "motivo_codigo": "no_respondio"}
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    _, t_diana = crear_usuario(db)
    for token in (t_otro, t_diana):
        assert cliente.post(url, json=cuerpo, headers=cabeceras(token)).status_code == 404
    assert cliente.post(url, json={"motivo_codigo": "tono"}, headers=cabeceras(t_rif)).status_code == 422
    r = cliente.post(url, json=cuerpo, headers=cabeceras(t_rif))
    assert r.status_code in (200, 201), r.text
    assert r.json()["caso"].startswith("AS-") and r.json()["reporte"]["codigo"] == r.json()["caso"]
    [item] = cliente.get(TODAS, headers=cabeceras(t_rif)).json()["items"]
    assert item["reporte"]["texto"] == "Reportada · la revisa el equipo de Clover"
    assert item["se_puede_reportar"] is False


@pytest.mark.mensajeria_real
def test_si_se_bloquean_mientras_espera_no_se_envia(cliente: Any, db: Any) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, t_rif, rifa.codigo, modo="espera")
    laura, t_laura = crear_usuario(db)
    conv = abrir(cliente, t_laura, rifa_codigo=rifa.codigo)
    enviar(cliente, t_laura, conv["id"], "¿Cuánto vale el boleto?")
    db.add(Bloqueo(bloqueador_id=laura.id, bloqueado_id=rifador.id))
    db.commit()
    ir_a(reloj.ahora() + timedelta(minutes=11))
    trabajos.TRABAJOS["responder_automaticas"](db)
    db.expire_all()
    reg = db.scalar(select(RegistroAutomatico))
    assert reg.estado == "cancelada" and reg.enviado_ref is None
    [item] = cliente.get(TODAS, headers=cabeceras(t_rif)).json()["items"]
    assert item["estado_texto"] == "No se envió" and item["respuesta"] is None


@pytest.mark.mensajeria_real
def test_apagarlas_no_dice_que_contesto_la_persona(cliente: Any, db: Any) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, t_rif, rifa.codigo, modo="espera")
    _, t_laura = crear_usuario(db)
    conv = abrir(cliente, t_laura, rifa_codigo=rifa.codigo)
    enviar(cliente, t_laura, conv["id"], "¿Cuánto vale el boleto?")
    _activar(cliente, t_rif, rifa.codigo, activa=False, modo="espera")
    [item] = cliente.get(TODAS, headers=cabeceras(t_rif)).json()["items"]
    assert item["estado"] == "cancelada" and item["estado_texto"] == "No se envió: estaban apagadas"


def test_conversaciones_guardadas_abrir_y_borrar(cliente: Any, db: Any) -> None:
    _, t_rif = crear_rifador(db)
    _, t_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    conv = conversar(cliente, t_rif, app="rifadores")
    vacia = conversar(cliente, t_rif, app="rifadores")
    assert preguntar(cliente, t_rif, conv, "¿Cómo publico una rifa?").status_code == 200
    lista = cliente.get("/asistente/conversaciones?app=rifadores", headers=cabeceras(t_rif)).json()
    titulos = {c["id"]: c["titulo"] for c in lista["items"]}
    assert (
        titulos[conv] == "¿Cómo publico una rifa?" and titulos.get(vacia, "Conversación nueva") == "Conversación nueva"
    )
    url = f"/asistente/conversaciones/{conv}"
    assert cliente.get(url, headers=cabeceras(t_rif)).json()["titulo"] == "¿Cómo publico una rifa?"
    assert cliente.get(url, headers=cabeceras(t_otro)).status_code == 404
    assert cliente.delete(url, headers=cabeceras(t_otro)).status_code == 404
    assert cliente.delete(url, headers=cabeceras(t_rif)).status_code in (200, 204)
    assert cliente.get(url, headers=cabeceras(t_rif)).status_code == 404
