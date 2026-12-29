"""R28 · Respuestas automáticas (configuración, solo datos de la rifa, siempre marcadas, registro, espera) y
R23 · respuestas sugeridas. Con el sustituto de la mensajería y con una mensajería falsa por la interfaz."""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import select

from app.core import eventos, reloj
from app.core import proveedores as interfaces
from app.core.errores import ErrorClover
from app.modulos.asistente import automaticas, trabajos
from app.modulos.asistente.modelos import Caso, EstadoRegistro, OrigenCaso, RegistroAutomatico
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a, vender


def _activar(cliente, token, rifa, modo="al_instante", temas=("fecha", "precio", "ganador", "autorizacion")) -> Any:
    return cliente.put(
        f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas",
        json={"activa": True, "modo": modo, "temas": list(temas)},
        headers=cabeceras(token),
    )


def _comprador_escribe(cliente, token, rifa, texto) -> dict[str, Any]:
    r = cliente.post(
        "/ensayo/asistente/mensaje-comprador",
        json={"rifa_codigo": rifa.codigo, "texto": texto},
        headers=cabeceras(token),
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_configuracion_inicial_con_ejemplos_en_vivo(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    c = cliente.get(f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas", headers=cabeceras(token)).json()
    assert c["activa"] is False and c["disponible"] is True and c["modo"] == "espera" and c["espera_minutos"] == 10
    temas = {t["codigo"]: t for t in c["temas"]}
    assert temas["precio"]["ejemplo"] == "Cada boleto cuesta $ 80.000. Quedan 1.000 de 1.000."
    assert (
        temas["fecha"]["ejemplo"].startswith("El sorteo es el ") and "Lotería de Medellín" in temas["fecha"]["ejemplo"]
    )
    assert (
        temas["autorizacion"]["ejemplo"]
        == "La rifa está autorizada con la Res. 0000 de 2026 y tiene póliza N.º 000000 por $ 32.000.000."
    )
    assert temas["entrega"]["activo"] is False
    assert "Pagos por fuera de Clover" in c["nunca_contesta"]
    assert c["etiqueta"] == "Respuesta automática · Inteligencia artificial"


def test_validaciones_al_guardar(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    r = _activar(cliente, token, rifa, temas=())
    assert (
        r.status_code == 422
        and r.json()["error"]["mensaje"] == "Elige al menos un tema o apaga las respuestas automáticas."
    )
    borrador = crear_rifa(db, rifador, estado="borrador")
    r = _activar(cliente, token, borrador)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_EN_VENTA"
    r = _activar(cliente, token, rifa)
    assert r.status_code == 200 and r.json()["primera_activacion"] is True
    assert _activar(cliente, token, rifa).json()["primera_activacion"] is False
    _otro, token_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    assert _activar(cliente, token_otro, rifa).status_code == 404
    assert cliente.get("/rifador/respuestas-automaticas", headers=cabeceras(token)).json()["items"][0]["activa"] is True


def test_responde_con_datos_de_la_rifa_y_pasa_lo_demas(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    vender(db, rifa, list(range(640)), crear_usuario(db, nombres="Otro", apellidos="C")[0])
    _activar(cliente, token_r, rifa)
    _, token = crear_usuario(db)
    r = _comprador_escribe(cliente, token, rifa, "Hola. ¿A qué hora es el sorteo?")
    assert r["registro"]["estado"] == "respondida" and r["registro"]["tema"] == "fecha"
    assert r["registro"]["etiqueta"] == "Respuesta automática · Inteligencia artificial"
    assert r["respuesta_para_el_comprador"].startswith("El sorteo es el ")
    r = _comprador_escribe(cliente, token, rifa, "¿Cuánto vale el boleto?")
    assert r["respuesta_para_el_comprador"] == "Cada boleto cuesta $ 80.000. Quedan 360 de 1.000."
    r = _comprador_escribe(cliente, token, rifa, "¿Te puedo pagar por transferencia directa y me guardas el número?")
    assert r["registro"]["estado"] == "pasada"
    assert r["registro"]["motivo"] == "No la contestó: es un pago por fuera de Clover. Te la pasamos."
    r = _comprador_escribe(cliente, token, rifa, "¿La moto viene con SOAT?")  # tema «entrega» apagado
    assert r["registro"]["estado"] == "pasada" and r["registro"]["motivo"].startswith("No la contestó: ese tema no")
    reg = cliente.get(
        f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas/registro", headers=cabeceras(token_r)
    ).json()
    assert reg["total"] == 4
    assert reg["resumen"] == "Últimos 7 días: 2 respondidas · 2 pasadas a ti"
    assert all(i["respuesta"] is None for i in reg["items"] if i["estado"] == "pasada")


def test_tarjeta_en_la_pregunta_no_se_guarda(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa)
    _, token = crear_usuario(db)
    r = cliente.post(
        "/ensayo/asistente/mensaje-comprador",
        json={"rifa_codigo": rifa.codigo, "texto": "pago con 4111 1111 1111 1111"},
        headers=cabeceras(token),
    )
    assert r.status_code == 422
    assert db.scalar(select(RegistroAutomatico)) is None


def test_modo_espera_contesta_si_el_rifador_no_responde(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa, modo="espera")
    _, token = crear_usuario(db)
    r = _comprador_escribe(cliente, token, rifa, "¿Cómo eligen al ganador?")
    assert r["registro"]["estado"] == "pendiente"
    assert trabajos.TRABAJOS["responder_automaticas"](db) == 0  # aún no pasan los 10 minutos
    ir_a(reloj.ahora() + timedelta(minutes=11))
    assert trabajos.TRABAJOS["responder_automaticas"](db) == 1
    db.expire_all()
    assert db.scalar(select(RegistroAutomatico)).estado == EstadoRegistro.RESPONDIDA


class MensajeriaFalsa:
    """Implementación de la interfaz `mensajeria` como la registraría social_mensajes."""

    def __init__(self) -> None:
        self.mensajes: dict[str, list[dict[str, Any]]] = {}
        self.enviados: list[dict[str, Any]] = []

    def contexto(self, db, conversacion_id, limite=20):  # type: ignore[no-untyped-def]
        return self.mensajes.get(conversacion_id, [])[-limite:]

    def enviar_automatico(self, db, conversacion_id, texto, en_nombre_de, etiqueta):  # type: ignore[no-untyped-def]
        self.enviados.append(
            {"conversacion": conversacion_id, "texto": texto, "en_nombre_de": en_nombre_de, "etiqueta": etiqueta}
        )
        return f"MSJ-{len(self.enviados)}"


def test_enganche_por_evento_y_mensajeria(cliente, db) -> None:
    falsa = MensajeriaFalsa()
    interfaces.registrar("mensajeria", falsa)
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa)
    laura, _ = crear_usuario(db)
    falsa.mensajes["C1"] = [
        {"id": "M1", "autor_id": str(laura.id), "texto": "¿Es legal? ¿tiene póliza?", "enviado_en": None}
    ]
    eventos.publicar(
        db,
        "mensaje.recibido",
        {
            "mensaje_id": "M1",
            "conversacion_id": "C1",
            "tipo_conversacion": "directa",
            "autor_id": str(laura.id),
            "destinatarios": [str(rifador.id)],
            "rifa_codigo": rifa.codigo,
            "es_automatico": False,
        },
    )
    db.commit()
    assert falsa.enviados == [
        {
            "conversacion": "C1",
            "texto": "La rifa está autorizada con la Res. 0000 de 2026 y tiene póliza N.º 000000 por $ 32.000.000.",
            "en_nombre_de": rifador.id,
            "etiqueta": "Respuesta automática · Inteligencia artificial",
        }
    ]
    reg = db.scalar(select(RegistroAutomatico))
    assert reg.enviado_ref == "MSJ-1" and reg.alias == f"comprador.{laura.codigo[-4:]}"
    # Un mensaje automático no dispara otra respuesta automática.
    eventos.publicar(
        db,
        "mensaje.recibido",
        {
            "mensaje_id": "M2",
            "conversacion_id": "C1",
            "rifa_codigo": rifa.codigo,
            "autor_id": str(rifador.id),
            "es_automatico": True,
        },
    )
    assert len(falsa.enviados) == 1


def test_si_el_rifador_contesta_antes_el_asistente_no_responde(cliente, db) -> None:
    falsa = MensajeriaFalsa()
    interfaces.registrar("mensajeria", falsa)
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa, modo="espera")
    laura, _ = crear_usuario(db)
    falsa.mensajes["C2"] = [{"id": "M1", "autor_id": str(laura.id), "texto": "¿Cuándo es el sorteo?"}]
    eventos.publicar(
        db,
        "mensaje.recibido",
        {
            "mensaje_id": "M1",
            "conversacion_id": "C2",
            "rifa_codigo": rifa.codigo,
            "autor_id": str(laura.id),
            "es_automatico": False,
        },
    )
    eventos.publicar(
        db,
        "mensaje.recibido",
        {
            "mensaje_id": "M2",
            "conversacion_id": "C2",
            "rifa_codigo": rifa.codigo,
            "autor_id": str(rifador.id),
            "es_automatico": False,
        },
    )
    db.commit()
    ir_a(reloj.ahora() + timedelta(minutes=11))
    trabajos.TRABAJOS["responder_automaticas"](db)
    db.expire_all()
    assert db.scalar(select(RegistroAutomatico)).estado == EstadoRegistro.CANCELADA
    assert falsa.enviados == []


def test_sin_mensajeria_el_registro_queda_y_no_rompe(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa)
    _, token = crear_usuario(db)
    r = _comprador_escribe(cliente, token, rifa, "¿Cuánto cuesta?")
    assert r["registro"]["estado"] == "respondida"
    assert db.scalar(select(RegistroAutomatico)).enviado_ref is None
    try:
        interfaces.obtener("mensajeria").enviar_automatico(db, "x", "y", uuid.uuid4(), "z")
    except ErrorClover as e:
        assert e.estado_http == 503


def test_reportar_una_respuesta_automatica_llega_a_a16(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _activar(cliente, token_r, rifa)
    _, token = crear_usuario(db)
    reg = _comprador_escribe(cliente, token, rifa, "¿Cuánto vale el boleto?")["registro"]
    _, token_intruso = crear_usuario(db, nombres="Intruso", apellidos="Z")
    cuerpo = {"registro_id": reg["id"], "motivo_codigo": "dato_equivocado", "detalle": "El precio no es ese"}
    assert (
        cliente.post(
            "/asistente/respuestas-automaticas/reporte", json=cuerpo, headers=cabeceras(token_intruso)
        ).status_code
        == 404
    )
    r = cliente.post("/asistente/respuestas-automaticas/reporte", json=cuerpo, headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["caso"].startswith("AS-")
    caso = db.scalar(select(Caso))
    assert caso.origen == OrigenCaso.AUTOMATICA_REPORTADA and caso.usuario_id == rifador.id and caso.rifa_id == rifa.id


def test_sugerencias_r23_ante_un_enlace_de_pago(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    r = cliente.post(
        "/asistente/sugerencias-respuesta",
        json={
            "rifa_codigo": rifa.codigo,
            "mensajes": [
                {"autor": "comprador", "texto": "Alguien me mandó este enlace para pagar más barato. ¿Es de ustedes?"}
            ],
        },
        headers=cabeceras(token),
    )
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["etiqueta"] == "Sugerida por el asistente · Inteligencia artificial"
    assert [x["texto"] for x in s["sugerencias"]] == automaticas._SEGURIDAD
    assert s["aviso"] == "Texto sugerido por el asistente. Revísalo y edítalo antes de enviar."


def test_sugerencias_r23_con_datos_y_solo_del_dueno(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    cuerpo = {"rifa_codigo": rifa.codigo, "mensajes": [{"autor": "comprador", "texto": "¿A qué hora es el sorteo?"}]}
    s = cliente.post("/asistente/sugerencias-respuesta", json=cuerpo, headers=cabeceras(token)).json()
    assert s["tema"] == "fecha" and s["sugerencias"][0]["texto"].startswith("El sorteo es el ")
    assert len(s["sugerencias"]) == 3
    _, token_otro = crear_rifador(db, nombre_titular="Otro S.A.S.")
    assert (
        cliente.post("/asistente/sugerencias-respuesta", json=cuerpo, headers=cabeceras(token_otro)).status_code == 404
    )
    _, token_comprador = crear_usuario(db)
    assert (
        cliente.post("/asistente/sugerencias-respuesta", json=cuerpo, headers=cabeceras(token_comprador)).status_code
        == 403
    )
