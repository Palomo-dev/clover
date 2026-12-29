"""Cada evento del negocio deja su aviso a quien corresponde, una sola vez y con textos que cumplen las reglas."""

import re
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import eventos, reloj
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.avisos import difusiones, envios, recordatorios, tareas
from app.modulos.avisos.modelos import Aviso, AvisoDifusion
from app.modulos.boletos.modelos import Boleto, Reserva
from app.modulos.pagos import servicio as pagos
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.sorteos.modelos import Sorteo
from tests.avisos.ayudas import PROHIBIDAS, a_las, avisos, buzon, centro, mover, preferir, telefono, titulos
from tests.dinero_entrega import ayudas as de
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a, vender


@pytest.fixture(autouse=True)
def _textos_limpios(app, db):
    """Al final de cada prueba, ningún aviso ni correo de este módulo dice lo que no se puede decir."""
    yield
    db.expire_all()
    for a in db.scalars(select(Aviso)):
        assert not PROHIBIDAS.search(f"{a.titulo} {a.detalle}"), (a.tipo, a.titulo, a.detalle)
        assert "Restrepo" not in a.titulo + a.detalle and "1000004821" not in a.titulo + a.detalle
    for m in db.scalars(select(MensajeSimulado)):
        texto = re.sub(r"https?://\S+", "", f"{m.asunto} {m.cuerpo}")  # el dominio sale de la configuración
        assert not (mala := PROHIBIDAS.search(texto)), (mala.group(), m.asunto, m.cuerpo)


# ---- comprar --------------------------------------------------------------------------------------


def test_compra_pagada_avisa_a_quien_compra_y_a_quien_rifa_con_su_alias(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    (a,) = avisos(db, esc.laura.u)
    boleto = db.scalar(select(Boleto).where(Boleto.pago_id == esc.pago.id))
    assert (a.tipo, a.titulo) == ("compra_aprobada", "Tu boleto 0427 está listo")
    assert a.enlace["ruta"] == f"/boletos/{boleto.id}" and esc.rifa.nombre_premio in a.detalle
    (correo,) = buzon(db, "correo", esc.laura.u.correo)
    codigo = boleto.codigo_verificacion.removeprefix("ENSAYO-")
    assert codigo in correo.cuerpo and codigo not in a.detalle
    (v,) = avisos(db, esc.rifador.u, "venta")
    assert v.titulo == "Alguien compró 1 boleto" and v.detalle == esc.rifa.nombre_premio  # sin alias, sin su nombre
    assert buzon(db, "correo", esc.rifador.u.correo) == []
    # La pasarela repite su aviso: nada nuevo.
    cuerpo, firma = pagos.aviso_simulado(esc.pago, "aprobado")
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert len(avisos(db, esc.laura.u)) == 1 and len(avisos(db, esc.rifador.u)) == 1
    esc.laura.u.alias = "laura.r"
    db.commit()
    de.comprar(cliente, db, esc.rifa, esc.laura, [10, 11, 12])
    assert "laura.r compró 3 boletos" in titulos(db, esc.rifador.u)
    assert "Tus 3 boletos están listos" in titulos(db, esc.laura.u)


def test_compra_rechazada_lleva_a_intentar_de_nuevo(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    pago = de.comprar(cliente, db, esc.rifa, esc.laura, [5], "rechazado")
    (a,) = avisos(db, esc.laura.u, "compra_rechazada")
    assert a.titulo == "Tu pago no pasó" and a.enlace["ruta"] == f"/compra/{pago.reserva_id}/fallido"
    assert len(avisos(db, esc.rifador.u)) == 1  # solo la venta de antes


def test_reserva_por_vencer_avisa_una_vez_y_no_si_ya_esta_pagando(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, t = crear_usuario(db)
    beto, tb = crear_usuario(db)
    for token, n in ((t, 5), (tb, 6)):
        r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [n]}, headers=cabeceras(token))
        assert r.status_code == 201
    cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(tb))
    assert tareas.reservas_por_vencer(db) == 0
    db.expire_all()
    reserva = db.scalar(select(Reserva).where(Reserva.usuario_id == ana.id))
    ir_a(reserva.expira_en - timedelta(minutes=2))
    assert tareas.reservas_por_vencer(db) == 1 and tareas.reservas_por_vencer(db) == 0
    (a,) = avisos(db, ana)
    assert a.titulo.startswith("Tu número se libera a las ") and a.enlace["ruta"] == f"/compra/{reserva.id}/pago"
    assert avisos(db, beto) == []


def test_devolucion_anuncia_y_luego_dice_cuanto(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    base = {"referencia": esc.pago.referencia, "tipo": "compra_boletos", "desde": "aprobado"}
    for _ in range(2):
        eventos.publicar(db, "pago.estado_cambiado", {**base, "hacia": "por_devolver"})
        eventos.publicar(db, "pago.estado_cambiado", {**base, "desde": "por_devolver", "hacia": "devuelto"})
    db.commit()
    assert titulos(db, esc.laura.u, "devolucion") == ["Vamos a devolverte un pago", "Te devolvimos $ 80.000"]


# ---- el sorteo ------------------------------------------------------------------------------------


def test_sorteo_cercano_solo_a_quien_tiene_boleto_y_el_mismo_dia(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, _ = crear_usuario(db)
    beto, _ = crear_usuario(db)
    vender(db, rifa, [1, 2], ana)
    dia = rifa.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).replace(minute=0)
    ir_a((dia - timedelta(days=1)).replace(hour=12))
    assert tareas.sorteos_cercanos(db) == 0
    ir_a(dia.replace(hour=8))
    assert tareas.sorteos_cercanos(db) == 0  # muy temprano
    ir_a(dia.replace(hour=9, minute=5))
    assert tareas.sorteos_cercanos(db) == 1 and tareas.sorteos_cercanos(db) == 0
    mover(db)
    mover(db)
    (a,) = avisos(db, ana, "sorteo_cercano")
    assert a.titulo == f"Hoy es el sorteo: {rifa.nombre_premio}" and a.detalle.startswith("Vas con 2 boletos.")
    assert avisos(db, beto) == [] and len(avisos(db, rifador, "sorteo_rifador")) == 1


def test_resultado_y_ganaste_van_cada_uno_a_quien_es(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    beto, _ = crear_usuario(db)
    vender(db, esc.rifa, [12, 13], beto)
    de.sortear(cliente, db, esc)
    mover(db)
    mover(db)
    (g,) = avisos(db, esc.laura.u, "ganaste")
    assert g.titulo == f"¡Ganaste {esc.rifa.nombre_premio}!" and g.detalle.startswith("Reclama antes del ")
    assert g.enlace["ruta"].endswith("/premio") and avisos(db, esc.laura.u, "resultado") == []
    (r,) = avisos(db, beto, "resultado")
    assert "salió el" in r.titulo and "427" in r.titulo and r.enlace["ruta"].endswith("/resultado")
    assert avisos(db, beto, "ganaste") == []
    asuntos = [m.asunto for m in buzon(db, "correo", esc.laura.u.correo)]
    assert sum("Ganaste" in x for x in asuntos) == 1
    (ganaste,) = [m for m in buzon(db, "correo", esc.laura.u.correo) if "Ganaste" in m.asunto]
    assert "código de verificación es" in ganaste.cuerpo
    assert titulos(db, esc.rifador.u, "entrega_rifador") == [f"Alguien ganó {esc.rifa.nombre_premio}"]


def test_numero_sin_vender_avisa_a_todos_sin_decir_que_perdieron(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    de.sortear(cliente, db, esc, numero="5999")
    mover(db)
    (a,) = avisos(db, esc.laura.u, "resultado")
    assert "nadie lo tenía" in a.titulo and avisos(db, esc.laura.u, "ganaste") == []
    assert any("sin vender" in t for t in titulos(db, esc.rifador.u, "sorteo_rifador"))


def test_resultado_corregido_vuelve_a_avisar_con_el_numero_nuevo(cliente, db):
    esc = de.escenario(cliente, db, vendidos_extra=0)
    beto, _ = crear_usuario(db)
    vender(db, esc.rifa, [12], beto)
    de.sortear(cliente, db, esc)
    mover(db)
    s = db.scalar(select(Sorteo).where(Sorteo.rifa_id == esc.rifa.id))
    datos = {
        "sorteo_id": str(s.id),
        "rifa_codigo": esc.rifa.codigo,
        "rifa_id": str(esc.rifa.id),
        "aprobacion": "AP-1",
        "resultado": "ganador_vendido",
    }
    eventos.publicar(db, "sorteo.corregido", datos)
    eventos.publicar(db, "sorteo.corregido", datos)
    db.commit()
    mover(db)
    assert len(avisos(db, beto, "resultado")) == 2
    assert avisos(db, beto, "resultado")[-1].titulo.endswith("corregimos el resultado")


def test_nueva_fecha_avisa_a_quien_tiene_boleto(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, _ = crear_usuario(db)
    vender(db, rifa, [1], ana)
    nueva = rifa.fecha_sorteo + timedelta(days=7)
    for _ in range(2):
        eventos.publicar(
            db,
            "sorteo.reprogramado",
            {"rifa_codigo": rifa.codigo, "rifa_id": str(rifa.id), "nueva_fecha": nueva.isoformat()},
        )
    db.commit()
    mover(db)
    (a,) = avisos(db, ana)
    assert a.tipo == "sorteo_nueva_fecha" and nueva.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y") in a.detalle
    assert len(buzon(db, "correo", ana.correo)) == 1


def test_una_difusion_grande_va_por_tandas_y_retoma_donde_quedo(db, monkeypatch):
    monkeypatch.setattr(difusiones, "TANDA", 2)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    gente = [crear_usuario(db)[0] for _ in range(5)]
    for i, u in enumerate(gente):
        vender(db, rifa, [i, i + 50], u)
    difusiones.abrir(db, "x", "sorteo_cercano", {"rifa_id": str(rifa.id), "dias": 0})
    db.commit()
    assert difusiones.repartir(db, tandas=1) == 2
    assert difusiones.repartir(db) == 3 and difusiones.repartir(db) == 0
    assert all(len(avisos(db, u)) == 1 for u in gente)
    db.expire_all()
    dif = db.scalar(select(AvisoDifusion))
    assert dif.avisados == 5 and dif.terminada_en is not None


# ---- la entrega -----------------------------------------------------------------------------------


def test_cada_paso_de_la_entrega_avisa_a_la_otra_parte(cliente, db):
    esc = de.escenario(cliente, db)
    de.sortear(cliente, db, esc)
    de.hasta_acta(cliente, db, esc)
    de.cerrar_entrega(cliente, esc)
    premio = esc.rifa.nombre_premio
    gano = titulos(db, esc.laura.u, "entrega")
    for esperado in (
        "Verificamos tu identidad",
        f"Te propusieron una fecha para {premio}",
        f"Entrega acordada: {premio}",
        "Tienes un código nuevo para tu premio",
        f"Registraron la entrega de {premio}",
        "Constancia de entrega de tu premio",
    ):
        assert gano.count(esperado) == 1, (esperado, gano)
    rifa = titulos(db, esc.rifador.u, "entrega_rifador")
    for esperado in (
        "Quien ganó ya verificó su identidad",
        f"Entrega acordada: {premio}",
        f"Validamos la entrega de {premio}",
    ):
        assert rifa.count(esperado) == 1, (esperado, rifa)
    for a in avisos(db, esc.laura.u) + avisos(db, esc.rifador.u):  # ni dirección, ni teléfono, ni código
        assert not any(x in a.titulo + a.detalle for x in ("Calle 10", "Carrera 1", "3001234567"))
        assert "-" not in a.detalle or "código" not in a.detalle.lower()


def test_liquidacion_y_desembolso_avisan_a_quien_rifa(cliente, db):
    esc = de.escenario(cliente, db)
    de.sortear(cliente, db, esc)
    de.hasta_acta(cliente, db, esc)
    de.cerrar_entrega(cliente, esc)
    de.liquidar(cliente, esc)
    from app.modulos.dinero_entrega.desembolsos import _avisar_rifador

    db.expire_all()
    _avisar_rifador(db, esc.rifa, "Transferimos tu desembolso", "Transferimos $ 10.000 a tu cuenta.")
    db.commit()
    a = avisos(db, esc.rifador.u, "dinero_rifador")[-1]
    assert a.titulo == "Transferimos tu desembolso" and a.enlace["ruta"] == f"/rifas/{esc.rifa.codigo}/liquidacion"
    assert "10.000" not in a.detalle
    (m,) = [m for m in buzon(db, "correo", esc.rifador.u.correo) if m.asunto == a.titulo]
    assert "$ 10.000" in m.cuerpo


# ---- la rifa y su revisión ------------------------------------------------------------------------


@pytest.mark.nivel("verificada")
@pytest.mark.parametrize(
    ("hacia", "titulo"),
    [
        (EstadoRifa.APROBADA, "Tu rifa está lista: "),
        (EstadoRifa.DEVUELTA, "Corrige tu rifa: "),
        (EstadoRifa.RECHAZADA, "No aprobamos tu rifa: "),
    ],
)
def test_revision_de_la_rifa(db, hacia, titulo):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision", nivel="verificada")
    if hacia == EstadoRifa.DEVUELTA:
        rifa.observaciones = "Corrige la factura de la moto"
    ciclo.cambiar_estado(db, rifa, hacia, None, "Revisión")
    db.commit()
    (a,) = avisos(db, rifador)
    assert a.titulo == titulo + rifa.nombre_premio and a.enlace["ruta"] == f"/rifas/{rifa.codigo}/revision"
    assert hacia != EstadoRifa.DEVUELTA or a.detalle == "Corrige la factura de la moto"
    assert len(buzon(db, "correo", rifador.correo)) == 1


def _seguir(db, seguidor, seguido):
    from app.modulos.social_contenido.modelos import Seguimiento

    db.add(Seguimiento(seguidor_id=seguidor.id, seguido_id=seguido.id))
    db.commit()


@pytest.mark.nivel("verificada")
def test_rifa_publicada_avisa_una_vez_a_quien_sigue_o_le_interesa(db):
    from app.modulos.catalogo import servicio as catalogo

    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="aprobada", nivel="verificada")
    categoria = next(
        c for c in catalogo.categorias(db, solo_usables=False) if rifa.categoria.lower() in (c.nombre.lower(), c.codigo)
    )
    sigue, _ = crear_usuario(db)
    interesa, _ = crear_usuario(db)
    las_dos, _ = crear_usuario(db)
    apagado, _ = crear_usuario(db)
    for u in (sigue, las_dos):
        _seguir(db, u, rifador)
        telefono(db, u)
    for u in (interesa, las_dos, apagado):
        u.intereses = [categoria.codigo]
    # Vienen encendidas: solo hace falta tocarlas para apagarlas.
    preferir(db, sigue, seguidos=False)
    preferir(db, apagado, novedades_rifas=False)
    a_las(10)
    ciclo.cambiar_estado(db, rifa, EstadoRifa.EN_VENTA, None, "Publicada")
    db.commit()
    mover(db)
    mover(db)
    assert titulos(db, sigue) == [f"Motos del Valle S.A.S. publicó una rifa: {rifa.nombre_premio}"]
    assert titulos(db, interesa) == [f"Rifa nueva: {rifa.nombre_premio}"]
    assert len(avisos(db, las_dos)) == 1 and avisos(db, apagado) == []
    assert [m.destino for m in buzon(db, "push")] == [f"tel-{las_dos.id}"]  # quien no lo activó solo lo ve en la app


def test_resumen_de_ventas_a_las_ocho_solo_a_quien_lo_pide(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, _ = crear_usuario(db)
    a_las(19)
    vender(db, rifa, [1, 2, 3], ana)
    db.execute(Boleto.__table__.update().values(emitido_en=reloj.ahora()))
    db.commit()
    assert tareas.resumenes_de_ventas(db) == 0
    ir_a(reloj.ahora() + timedelta(hours=1, minutes=1))
    assert tareas.resumenes_de_ventas(db) == 0  # apagado, como viene
    preferir(db, rifador, resumen_ventas=True)
    assert tareas.resumenes_de_ventas(db) == 1 and tareas.resumenes_de_ventas(db) == 0
    assert titulos(db, rifador, "resumen_ventas") == ["Hoy vendiste 3 boletos"]


# ---- mensajes, preguntas, videos ------------------------------------------------------------------


def test_mensaje_avisa_sin_copiar_el_texto_y_se_marca_al_leer_el_chat(cliente, db):
    from tests.social_mensajes.ayudas import abrir, enviar, escenario_rifa, h

    e = escenario_rifa(db)
    telefono(db, e["rifador"])
    a_las(10)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    assert enviar(cliente, e["t_laura"], conv["id"], "Mi cédula es 1000004821").status_code == 201
    assert enviar(cliente, e["t_laura"], conv["id"], "¿Hola?").status_code == 201
    (a,) = avisos(db, e["rifador"], "mensaje")
    assert a.titulo == "laura.r te escribió" and a.app == "rifadores" and a.enlace["ruta"] == f"/mensajes/{conv['id']}"
    assert avisos(db, e["laura"], "mensaje") == []
    envios.enviar_pendientes(db)
    assert len(buzon(db, "push")) == 1 and buzon(db, "correo", e["rifador"].correo) == []
    r = cliente.post(f"/conversaciones/{conv['id']}/lectura", json={}, headers=h(e["t_rif"]))
    assert r.status_code == 200, r.text
    assert avisos(db, e["rifador"], "mensaje")[0].leido_en is not None
    enviar(cliente, e["t_rif"], conv["id"], "Sí, claro")
    (b,) = avisos(db, e["laura"], "mensaje")
    assert b.titulo == "Motos del Valle S.A.S. te escribió" and b.app == "compradores"


def test_chat_silenciado_no_avisa(cliente, db):
    from app.modulos.social_mensajes.modelos import Participante
    from tests.social_mensajes.ayudas import abrir, enviar, escenario_rifa

    e = escenario_rifa(db)
    conv = abrir(cliente, e["t_laura"], rifa_codigo=e["rifa"].codigo)
    db.scalar(
        select(Participante).where(
            Participante.conversacion_id == uuid.UUID(conv["id"]), Participante.usuario_id == e["rifador"].id
        )
    ).silenciada = True
    db.commit()
    enviar(cliente, e["t_laura"], conv["id"], "Hola")
    assert avisos(db, e["rifador"], "mensaje") == []


def test_novedad_del_canal_a_quien_tiene_boleto_y_no_lo_callo(cliente, db):
    from app.modulos.social_mensajes.modelos import Participante
    from tests.social_mensajes.ayudas import escenario_rifa

    e = escenario_rifa(db)
    beto, _ = crear_usuario(db)
    vender(db, e["rifa"], [5], beto)
    from app.modulos.social_mensajes import canal

    conv = canal.asegurar_canal(db, e["rifa"])
    db.add(Participante(conversacion_id=conv.id, usuario_id=beto.id, rol="lector", estado="activo", silenciada=True))
    db.commit()
    eventos.publicar(
        db,
        "canal.novedad_publicada",
        {
            "mensaje_id": str(uuid.uuid4()),
            "conversacion_id": str(conv.id),
            "rifa_codigo": e["rifa"].codigo,
            "rifador_id": str(e["rifador"].id),
        },
    )
    db.commit()
    mover(db)
    assert titulos(db, e["laura"]) == [f"Novedad en el canal de {e['rifa'].nombre_premio}"] and avisos(db, beto) == []


def test_pregunta_y_respuesta(cliente, db):
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    karen, t = crear_usuario(db)
    karen.alias = "karen.h"
    db.commit()
    r = cliente.post(f"/rifas/{rifa.codigo}/preguntas", headers=cabeceras(t), json={"texto": "¿Sale con matrícula?"})
    assert r.status_code == 201, r.text
    (p,) = avisos(db, rifador, "pregunta")
    assert p.titulo.endswith("te hizo una pregunta") and p.detalle == "¿Sale con matrícula?"
    for texto in ("Sí, con matrícula y SOAT.", "Sí, con matrícula."):  # editar la respuesta no vuelve a avisar
        cliente.put(
            f"/rifador/preguntas/{r.json()['codigo']}/respuesta", headers=cabeceras(t_rif), json={"texto": texto}
        )
    (a,) = avisos(db, karen, "respuesta_pregunta")
    assert a.titulo == "Respondieron tu pregunta" and a.enlace["ruta"] == f"/rifas/{rifa.codigo}/preguntas"


def test_una_pregunta_que_el_asistente_no_contesto_le_llega_a_quien_rifa(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = str(uuid.uuid4())
    datos = {
        "registro_id": str(uuid.uuid4()),
        "rifa_codigo": rifa.codigo,
        "rifador_id": str(rifador.id),
        "conversacion_id": conv,
        "motivo": "queja",
    }
    for _ in range(2):  # el mismo registro no avisa dos veces
        eventos.publicar(db, "automatica.pasada", datos)
    db.commit()
    (a,) = avisos(db, rifador, "pregunta")
    assert a.titulo == "Una pregunta espera tu respuesta" and a.app == "rifadores"
    assert rifa.nombre_premio in a.detalle and a.detalle.endswith("Es una queja: respóndela tú.")
    assert a.enlace["ruta"] == f"/mensajes/{conv}"
    # Un motivo sin frase propia tampoco deja ver la clave.
    eventos.publicar(
        db, "automatica.pasada", {**datos, "registro_id": str(uuid.uuid4()), "motivo": "cuando_autorizacion"}
    )
    db.commit()
    assert "cuando_autorizacion" not in "".join(x.detalle for x in avisos(db, rifador, "pregunta"))


def test_video_publicado_o_no(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    base = {
        "video_id": str(uuid.uuid4()),
        "rifa_id": str(rifa.id),
        "rifa_codigo": rifa.codigo,
        "rifador_id": str(rifador.id),
    }
    eventos.publicar(db, "video.publicado", {**base, "video_codigo": "VD-1", "estado": "publicado"})
    eventos.publicar(db, "video.publicado", {**base, "video_codigo": "VD-1", "estado": "publicado"})
    eventos.publicar(db, "video.rechazado", {**base, "video_codigo": "VD-2", "estado": "rechazado"})
    db.commit()
    assert sorted(titulos(db, rifador)) == ["Tu video no se publicó", "Tu video ya está en Descubrir"]


# ---- la cuenta y el soporte -----------------------------------------------------------------------


def _codigo(db, destino):
    return re.search(r"\b(\d{6})\b", buzon(db, "correo", destino)[-1].cuerpo).group(1)


def test_cambiar_el_correo_avisa_al_correo_anterior(cliente, db):
    u, t = crear_usuario(db)
    antes = u.correo
    r = cliente.post(
        "/usuarios/yo/contacto", json={"canal": "correo", "destino": "nueva@correo.com"}, headers=cabeceras(t)
    )
    assert r.status_code == 201, r.text
    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion",
        json={"canal": "correo", "destino": "nueva@correo.com", "codigo": _codigo(db, "nueva@correo.com")},
        headers=cabeceras(t),
    )
    assert r.status_code == 200, r.text
    (m,) = buzon(db, "correo", antes)
    assert m.asunto == "Cambiaste el correo de tu cuenta" and "nueva@correo.com" not in m.cuerpo
    assert titulos(db, u, "seguridad") == ["Cambiaste el correo de tu cuenta"]


def test_entrar_desde_otro_dispositivo_avisa_sin_correo(cliente, db):
    u, _ = crear_usuario(db)
    telefono(db, u)
    for _ in range(2):
        cliente.post("/acceso/codigos", json={"canal": "correo", "destino": u.correo})
        r = cliente.post(
            "/acceso/sesiones", json={"canal": "correo", "destino": u.correo, "codigo": _codigo(db, u.correo)}
        )
        assert r.status_code == 201, r.text
    envios.enviar_pendientes(db)
    assert set(titulos(db, u)) == {"Entraron a tu cuenta desde otro dispositivo"}
    assert not [m for m in buzon(db, "correo", u.correo) if "dispositivo" in m.asunto]
    assert buzon(db, "push")  # es urgente: suena a cualquier hora


def test_bloqueo_de_la_cuenta_y_su_vuelta(db):
    u, _ = crear_usuario(db)
    eventos.publicar(db, "cuenta.bloqueada", {"usuario_id": str(u.id), "usuario_codigo": u.codigo})
    eventos.publicar(db, "cuenta.desbloqueada", {"usuario_id": str(u.id), "usuario_codigo": u.codigo})
    db.commit()
    assert titulos(db, u, "cuenta") == ["Bloqueamos tu cuenta", "Tu cuenta ya está activa"]


def test_reclamo_respondido_lleva_al_reclamo_en_cada_app(cliente, db):
    from app.modulos.soporte_control import comun

    u, t = crear_usuario(db)
    comun.avisar(db, u, "Respondimos tu caso CLV-2026-0001", "Ábrela en Cuenta y soporte.", reclamo="CLV-2026-0001")
    db.commit()
    (a,) = centro(cliente, t)["items"]
    assert a["enlace"]["ruta"] == "/perfil/cuenta/reclamos/CLV-2026-0001"
    assert centro(cliente, t, "rifadores")["items"][0]["enlace"]["ruta"] == "/perfil"


def test_eliminar_la_cuenta_borra_sus_avisos(cliente, db):
    u, _ = crear_usuario(db)
    from app.modulos.avisos import servicio

    servicio.avisar(db, u.id, "cuenta", "Hola")
    db.commit()
    eventos.publicar(db, "usuario.cuenta_eliminada", {"usuario_id": str(u.id)})
    db.commit()
    assert avisos(db, u) == []


# ---- «Recuérdame el sorteo» -------------------------------------------------------------------------


def _con_recordatorio(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, t = crear_usuario(db)
    r = cliente.put(f"/rifas/{rifa.codigo}/recordatorio", headers=cabeceras(t))
    assert r.status_code == 200, r.text
    dia = rifa.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).replace(minute=0, second=0)
    return rifa, ana, t, r.json(), dia


def test_recordar_el_sorteo_avisa_el_dia_antes_sin_tener_boleto(cliente, db):
    rifa, ana, t, estado, dia = _con_recordatorio(cliente, db)
    ruta, vispera = f"/rifas/{rifa.codigo}/recordatorio", (dia - timedelta(days=1)).replace(hour=9)
    assert estado["activo"] and estado["avisa_en"] == vispera.isoformat() and estado["texto"]
    assert cliente.put(ruta, headers=cabeceras(t)).json() == estado  # dos veces es lo mismo
    ir_a(vispera - timedelta(minutes=5))
    assert recordatorios.avisar(db) == 0
    ir_a(vispera + timedelta(minutes=5))
    assert recordatorios.avisar(db) == 1 and recordatorios.avisar(db) == 0
    (a,) = avisos(db, ana, "sorteo_cercano")
    assert a.titulo == f"Mañana es el sorteo: {rifa.nombre_premio}"
    assert a.enlace["ruta"] == f"/rifas/{rifa.codigo}/sorteo"
    # Cambia la fecha: se recuerda la nueva.
    db.expire_all()
    rifa.fecha_sorteo += timedelta(days=7)
    db.commit()
    ir_a(vispera + timedelta(days=7, minutes=5))
    assert recordatorios.avisar(db) == 1 and len(avisos(db, ana, "sorteo_cercano")) == 2


def test_sin_ganador_se_puede_pedir_el_aviso_de_la_nueva_fecha(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, t = crear_usuario(db)
    ruta = f"/rifas/{rifa.codigo}/recordatorio"
    ir_a(rifa.fecha_sorteo + timedelta(hours=1))
    assert cliente.put(ruta, headers=cabeceras(t)).status_code == 409  # todavía no hay resultado
    rifa.estado = EstadoRifa.GANADOR_NO_VENDIDO
    db.commit()
    r = cliente.put(ruta, headers=cabeceras(t))
    assert r.status_code == 200, r.text
    assert r.json()["activo"] and r.json()["fecha_sorteo"] is None and "nueva fecha" in r.json()["texto"]
    assert recordatorios.avisar(db) == 0
    nueva = (rifa.fecha_sorteo + timedelta(days=7)).astimezone(reloj.ZONA_NEGOCIO)
    db.add(
        Sorteo(
            rifa_id=rifa.id,
            tipo=rifa.tipo_sorteo,
            loteria_codigo=rifa.loteria_codigo,
            intento=2,
            fecha_sorteo=nueva,
            cifras=4,
            estado="programado",
        )
    )
    db.commit()
    assert cliente.get(ruta, headers=cabeceras(t)).json()["fecha_sorteo"] == nueva.isoformat()
    # La ficha pública también muestra la nueva, no la que ya pasó.
    assert cliente.get(f"/rifas/{rifa.codigo}").json()["sorteo"]["fecha_sorteo"] == nueva.isoformat()
    ir_a((nueva - timedelta(days=1)).replace(hour=9, minute=5, second=0))
    assert recordatorios.avisar(db) == 1 and recordatorios.avisar(db) == 0
    (a,) = avisos(db, ana, "sorteo_cercano")
    assert a.titulo.startswith("Mañana es el sorteo")


def test_quitar_el_recordatorio_o_cancelar_la_rifa_no_avisa(cliente, db):
    rifa, ana, t, _, dia = _con_recordatorio(cliente, db)
    ruta = f"/rifas/{rifa.codigo}/recordatorio"
    assert cliente.get(ruta).status_code == 401
    for _ in range(2):
        r = cliente.delete(ruta, headers=cabeceras(t))
        assert r.status_code == 200 and r.json()["activo"] is False and r.json()["avisa_en"] is None
    ir_a((dia - timedelta(days=1)).replace(hour=10))
    assert recordatorios.avisar(db) == 0
    # Activado la víspera, después de la hora: llega la mañana del sorteo. Si se cancela, no llega.
    r = cliente.put(ruta, headers=cabeceras(t)).json()
    assert r["avisa_en"] == dia.replace(hour=9).isoformat()
    ir_a(dia.replace(hour=9, minute=5))
    rifa.estado = EstadoRifa.CANCELADA
    db.commit()
    assert recordatorios.avisar(db) == 0 and avisos(db, ana, "sorteo_cercano") == []


def test_el_recordatorio_respeta_las_horas_de_silencio(cliente, db):
    _rifa, ana, _, _, dia = _con_recordatorio(cliente, db)
    telefono(db, ana)
    ir_a((dia - timedelta(days=1)).replace(hour=23))  # el trabajo estuvo quieto y corre de noche
    assert recordatorios.avisar(db) == 1
    envios.enviar_pendientes(db)
    assert len(avisos(db, ana, "sorteo_cercano")) == 1 and buzon(db, "push") == []
    ir_a(dia.replace(hour=9))
    envios.enviar_pendientes(db)
    assert len(buzon(db, "push")) == 1


def test_no_se_activa_un_recordatorio_de_un_sorteo_que_ya_paso(cliente, db):
    rifa, _, _, _, _dia = _con_recordatorio(cliente, db)
    _, otro = crear_usuario(db)
    ir_a(rifa.fecha_sorteo + timedelta(minutes=1))
    r = cliente.put(f"/rifas/{rifa.codigo}/recordatorio", headers=cabeceras(otro))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_YA_PASO"
