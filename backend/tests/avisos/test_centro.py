"""Centro de avisos, un solo aviso por hecho, preferencias, silencio, reintentos y datos sensibles."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import proveedores, reloj
from app.modulos.acceso.modelos import DispositivoPush
from app.modulos.acceso.notificador_correo import ClienteResend, Respuesta
from app.modulos.avisos import canales, envios, servicio
from app.modulos.avisos.enlaces import RUTAS, enlace
from app.modulos.avisos.modelos import AvisoEnvio
from app.modulos.avisos.tipos import TIPOS
from tests.avisos.ayudas import a_las, avisos, buzon, centro, preferir, telefono, titulos
from tests.fabricas import cabeceras, crear_rifador, crear_usuario, ir_a
from tests.piloto.conftest import LLAVE, FalsoResend, config_real


def _avisar(db, u, tipo="cuenta", titulo="Hola", detalle="Detalle", **k):
    a = servicio.avisar(db, u.id, tipo, titulo, detalle, **k)
    db.commit()
    return a


# ---- la lista -------------------------------------------------------------------------------------


def test_lista_paginada_no_leidos_y_marcar_uno_o_todos(cliente, db):
    u, t = crear_usuario(db)
    for i in range(5):
        ir_a(reloj.ahora() + timedelta(minutes=1))
        _avisar(db, u, "compra_aprobada", f"Aviso {i}", clave=f"c:{i}", enlace=enlace("boletos"))
    p1 = centro(cliente, t, por_pagina=2)
    assert [a["titulo"] for a in p1["items"]] == ["Aviso 4", "Aviso 3"] and p1["total"] == 5
    assert [a["titulo"] for a in centro(cliente, t, por_pagina=2, pagina=3)["items"]] == ["Aviso 0"]
    primero = p1["items"][0]
    assert primero["icono"] == "boleto" and primero["leido"] is False
    assert primero["enlace"] == {"pantalla": "boletos", "ruta": "/boletos", "datos": {}}
    h = cabeceras(t)
    assert cliente.get("/avisos/no-leidos", headers=h).json() == {"no_leidos": 5}
    assert cliente.post(f"/avisos/{primero['id']}/lectura", headers=h).json() == {"no_leidos": 4}
    assert cliente.post(f"/avisos/{primero['id']}/lectura", headers=h).json() == {"no_leidos": 4}  # repetir no daña
    assert centro(cliente, t, solo_no_leidos=True)["total"] == 4
    assert cliente.post("/avisos/lectura", headers=h).json() == {"no_leidos": 0}
    assert centro(cliente, t)["total"] == 5 and all(a["leido"] for a in centro(cliente, t)["items"])


def test_cada_quien_ve_y_marca_solo_los_suyos(cliente, db):
    ana, _ = crear_usuario(db)
    _, t_beto = crear_usuario(db)
    a = _avisar(db, ana)
    assert centro(cliente, t_beto)["total"] == 0
    r = cliente.post(f"/avisos/{a.id}/lectura", headers=cabeceras(t_beto))
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "AVISO_NO_ENCONTRADO"
    cliente.post("/avisos/lectura", headers=cabeceras(t_beto))
    assert avisos(db, ana)[0].leido_en is None
    for metodo, ruta in (
        ("GET", "/avisos"),
        ("GET", "/avisos/no-leidos"),
        ("POST", "/avisos/lectura"),
        ("POST", f"/avisos/{uuid.uuid4()}/lectura"),
    ):
        assert cliente.request(metodo, ruta).status_code == 401


def test_cada_app_muestra_lo_suyo_y_los_de_cuenta_salen_en_las_dos(cliente, db):
    u, t = crear_rifador(db)
    _avisar(db, u, "venta", "Venta")
    _avisar(db, u, "compra_aprobada", "Compra")
    _avisar(db, u, "seguridad", "Seguridad", enlace=enlace("cuenta"))
    compradores, rifadores = centro(cliente, t), centro(cliente, t, "rifadores")
    assert {a["titulo"] for a in compradores["items"]} == {"Compra", "Seguridad"}
    assert {a["titulo"] for a in rifadores["items"]} == {"Venta", "Seguridad"}
    ruta = {a["titulo"]: (a["enlace"] or {}).get("ruta") for a in compradores["items"]}["Seguridad"]
    assert ruta == "/perfil/cuenta"
    assert {a["titulo"]: (a["enlace"] or {}).get("ruta") for a in rifadores["items"]}["Seguridad"] == "/perfil"
    assert cliente.get("/avisos?app=panel", headers=cabeceras(t)).status_code == 422


def test_todos_los_enlaces_se_pueden_armar():
    datos = dict.fromkeys(("boleto", "rifa", "reserva", "conversacion", "reclamo", "alias", "rifador", "regalo"), "x/1")
    for pantalla in RUTAS:
        ruta = enlace(pantalla, **datos)["ruta"]
        assert ruta.startswith("/") and "{" not in ruta and "x/1" not in ruta


# ---- un solo aviso por hecho ----------------------------------------------------------------------


def test_la_misma_clave_no_avisa_dos_veces_pero_si_a_otra_persona(db):
    ana, _ = crear_usuario(db)
    beto, _ = crear_usuario(db)
    telefono(db, ana)
    a_las(10)
    assert _avisar(db, ana, clave="hecho:1") is not None
    assert _avisar(db, ana, clave="hecho:1") is None
    assert _avisar(db, beto, clave="hecho:1") is not None
    envios.enviar_pendientes(db)
    envios.enviar_pendientes(db)
    assert len(avisos(db, ana)) == 1 and len(buzon(db, "correo", ana.correo)) == 1 and len(buzon(db, "push")) == 1


def test_avisar_nunca_rompe_la_operacion(db):
    u, _ = crear_usuario(db)
    u.ciudad = "Cali"
    assert servicio.avisar(db, u.id, "tipo_que_no_existe", "X") is None
    assert servicio.avisar(db, uuid.uuid4(), "cuenta", "X") is None
    db.commit()
    db.refresh(u)
    assert u.ciudad == "Cali" and avisos(db, u) == []


def test_los_mensajes_seguidos_de_un_chat_son_un_solo_aviso(app, db):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(10)
    for i in range(3):
        _avisar(db, u, "mensaje", "ana te escribió", clave=f"m:{i}", grupo="mensaje:x")
        envios.enviar_pendientes(db)
    assert len(avisos(db, u)) == 1 and len(buzon(db, "push")) == 1
    ir_a(reloj.ahora() + timedelta(minutes=31))  # sigue sin leerlo: vuelve a subir y a sonar
    _avisar(db, u, "mensaje", "ana te escribió", clave="m:4", grupo="mensaje:x")
    envios.enviar_pendientes(db)
    assert len(avisos(db, u)) == 1 and len(buzon(db, "push")) == 2
    proveedores.obtener("avisos").leer_grupo(db, u.id, "mensaje:x")
    db.commit()
    assert avisos(db, u)[0].leido_en is not None
    _avisar(db, u, "mensaje", "ana te escribió", clave="m:5", grupo="mensaje:x")
    assert len(avisos(db, u)) == 2


def test_muchas_ventas_son_muchos_avisos_y_un_solo_sonido(db):
    u, _ = crear_rifador(db)
    telefono(db, u)
    a_las(10)
    for i in range(6):
        _avisar(db, u, "venta", f"Venta {i}", clave=f"v:{i}", grupo="venta:RF1")
    envios.enviar_pendientes(db)
    assert len(avisos(db, u)) == 6 and len(buzon(db, "push")) == 1


# ---- preferencias ---------------------------------------------------------------------------------


@pytest.mark.parametrize("tipo", [t for t, d in TIPOS.items() if d.preferencia not in (None, "resultados", "premios")])
def test_apagar_una_preferencia_deja_el_aviso_solo_en_la_app(db, tipo):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(10)
    preferir(db, u, **{TIPOS[tipo].preferencia: False, "correo": True})
    _avisar(db, u, tipo, "Callado", clave="a")
    preferir(db, u, **{TIPOS[tipo].preferencia: True})
    _avisar(db, u, tipo, "Suena", clave="b")
    envios.enviar_pendientes(db)
    assert titulos(db, u) == ["Callado", "Suena"]
    fuera = [m.asunto for m in buzon(db) + buzon(db, "push")]
    assert "Callado" not in fuera
    assert ("Suena" in fuera) == (TIPOS[tipo].celular or TIPOS[tipo].correo != "no")


@pytest.mark.parametrize(
    "tipo", ["compra_aprobada", "resultado", "ganaste", "devolucion", "seguridad", "dinero_rifador"]
)
def test_lo_obligatorio_llega_aunque_apague_todo(cliente, db, tipo):
    u, t = crear_usuario(db)
    actuales = cliente.get("/usuarios/yo/notificaciones", headers=cabeceras(t)).json()
    todo = {k: False for k in actuales if k != "fijas"}
    r = cliente.put("/usuarios/yo/notificaciones", json=todo, headers=cabeceras(t))
    assert r.status_code == 200, r.text
    assert r.json()["premios"] is True and r.json()["resultados"] is True and r.json()["mensajes"] is False
    db.refresh(u)
    _avisar(db, u, tipo, "Importante")
    assert [m.asunto for m in buzon(db, "correo", u.correo)] == ["Importante"]


def test_las_rifas_nuevas_van_por_correo_salvo_a_quien_lo_apaga(db):
    u, _ = crear_usuario(db)
    preferir(db, u, correo=False)
    _avisar(db, u, "rifa_de_quien_sigo", "Uno", clave="1")
    preferir(db, u, correo=True)
    _avisar(db, u, "rifa_de_quien_sigo", "Dos", clave="2")
    [correo] = buzon(db, "correo", u.correo)
    assert correo.asunto == "Dos" and "Apágalos cuando quieras" in correo.cuerpo  # dice cómo dejar de recibirlos


# ---- de noche -------------------------------------------------------------------------------------


def test_de_noche_al_celular_solo_llega_lo_urgente(db):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(22)
    _avisar(db, u, "ganaste", "Urgente", clave="1")
    _avisar(db, u, "resultado", "Puede esperar", clave="2")
    envios.enviar_pendientes(db)
    assert [m.asunto for m in buzon(db, "push")] == ["Urgente"]
    assert {m.asunto for m in buzon(db)} == {"Urgente", "Puede esperar"}  # el correo no despierta a nadie
    espera = db.scalar(select(AvisoEnvio).where(AvisoEnvio.estado == "pendiente"))
    local = espera.proximo_intento_en.astimezone(reloj.ZONA_NEGOCIO)
    assert (local.hour, local.minute) == (7, 0)
    ir_a(espera.proximo_intento_en)
    envios.enviar_pendientes(db)
    assert {m.asunto for m in buzon(db, "push")} == {"Urgente", "Puede esperar"}


def test_lo_que_ya_leyo_no_suena_en_la_manana(db):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(3)  # antes de las 07:00 del mismo día
    a = _avisar(db, u, "resultado", "Visto")
    a.leido_en = reloj.ahora()
    db.commit()
    a_las(8)
    envios.enviar_pendientes(db)
    assert buzon(db, "push") == []
    motivos = {e.canal: e.motivo for e in db.scalars(select(AvisoEnvio))}
    assert motivos["push"] in ("ya_leido", "vencido")


# ---- celular y SMS --------------------------------------------------------------------------------


class _Push:
    def __init__(self, *errores):
        self.errores, self.enviados = list(errores), []

    def enviar(self, db, token, plataforma, titulo, cuerpo, datos, clave):
        if self.errores and (e := self.errores.pop(0)):
            raise e
        self.enviados.append((token, titulo, datos, clave))
        return "push-1"


@pytest.fixture
def push():
    p = _Push()
    canales.registrar_push(p)
    yield p
    canales.registrar_push(None)


def test_push_a_cada_telefono_y_se_olvida_el_que_ya_no_existe(db, push):
    u, _ = crear_usuario(db)
    otro, _ = crear_usuario(db)
    telefono(db, u, "tel-a")
    telefono(db, u, "tel-b")
    telefono(db, u, "tel-c")
    a_las(10)
    push.errores = [canales.ErrorCanal("no_registrado", destino_invalido=True)]
    _avisar(db, u, "ganaste", "¡Ganaste!", enlace=enlace("premio", boleto="b1"))
    # Antes de salir, un teléfono pasó a otra cuenta: a ese no le llega lo de esta persona.
    ultimo = db.scalar(select(AvisoEnvio).where(AvisoEnvio.canal == "push").order_by(AvisoEnvio.id.desc()))
    db.scalar(select(DispositivoPush).where(DispositivoPush.token == ultimo.contenido["destino"])).usuario_id = otro.id
    db.commit()
    envios.enviar_pendientes(db)
    assert len(push.enviados) == 1 and push.enviados[0][2]["enlace"]["ruta"] == "/boletos/b1/premio"
    db.expire_all()
    estados = sorted(e.motivo or "" for e in db.scalars(select(AvisoEnvio).where(AvisoEnvio.canal == "push")))
    assert estados == ["", "no_registrado", "sin_dispositivo"]
    assert len(db.scalars(select(DispositivoPush).where(DispositivoPush.usuario_id == u.id)).all()) == 1


def test_un_push_que_falla_se_reintenta_con_espera_y_al_final_se_rinde(db, push):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(10)
    push.errores = [canales.ErrorCanal("caido")] * 5
    _avisar(db, u, "venta", "Venta")
    for i in range(5):
        envios.enviar_pendientes(db)
        db.expire_all()
        e = db.scalar(select(AvisoEnvio))
        assert e.intentos == i + 1
        if i < 4:
            espera = e.proximo_intento_en - reloj.ahora()
            assert e.estado == "pendiente" and abs(espera - timedelta(minutes=2 ** (i + 1))) < timedelta(seconds=20)
            ir_a(e.proximo_intento_en + timedelta(seconds=1))
    assert e.estado == "fallido" and e.contenido is None and push.enviados == []


def test_sin_correo_va_por_sms_y_sin_proveedor_en_produccion_se_omite(db, monkeypatch):
    u, _ = crear_usuario(db)
    correo, u.correo, u.celular = u.correo, None, "+573001112233"
    u.celular_confirmado_en = reloj.ahora()
    db.commit()
    a_las(10)
    _avisar(db, u, "compra_aprobada", "Tu boleto está listo", "Moto.", clave="1")
    envios.enviar_pendientes(db)
    (m,) = buzon(db, "sms")
    assert m.destino == "+573001112233" and m.cuerpo == "Clover: Tu boleto está listo. Moto."
    monkeypatch.setattr(canales, "sms", lambda: None)
    _avisar(db, u, "compra_aprobada", "Otro", clave="2")
    envios.enviar_pendientes(db)
    db.expire_all()
    assert {(e.estado, e.motivo) for e in db.scalars(select(AvisoEnvio))} == {
        ("enviado", None),
        ("omitido", "sin_proveedor"),
    }
    assert all(e.contenido is None for e in db.scalars(select(AvisoEnvio))) and correo


# ---- correo real (transporte falso) ---------------------------------------------------------------


@pytest.fixture
def real(monkeypatch):
    falso = FalsoResend()
    monkeypatch.setattr(envios, "config_correo", lambda: config_real(piloto_cerrado=False))
    monkeypatch.setattr(envios, "politica_actual", lambda: None)
    return falso, ClienteResend(LLAVE, transporte=falso, esperar=lambda s: None, intentos=1)


def test_correo_real_con_html_texto_reintentos_y_sin_guardar_nada(db, real):
    falso, cliente_correo = real
    u, _ = crear_usuario(db)
    falso.respuestas = [Respuesta(503)]
    _avisar(db, u, "compra_aprobada", "Tu boleto 0427 está listo", "Moto", enlace=enlace("boletos"))
    assert buzon(db) == []
    assert envios.enviar_pendientes(db, cliente_correo) == 0
    db.expire_all()
    e = db.scalar(select(AvisoEnvio))
    assert e.estado == "pendiente" and e.intentos == 1 and e.contenido["destino"] == u.correo
    ir_a(e.proximo_intento_en + timedelta(seconds=1))
    assert envios.enviar_pendientes(db, cliente_correo) == 1
    envio = falso.llamadas[-1]
    assert envio["cabeceras"]["Idempotency-Key"] == falso.llamadas[0]["cabeceras"]["Idempotency-Key"]
    assert envio["json"]["subject"] == "Tu boleto 0427 está listo"
    assert "/boletos" in envio["json"]["text"] and "Ver mis boletos" in envio["json"]["html"]
    db.expire_all()
    e = db.scalar(select(AvisoEnvio))
    assert e.estado == "enviado" and e.contenido is None and e.proveedor_id
    assert envios.enviar_pendientes(db, cliente_correo) == 0


def test_correo_real_respeta_invitados_y_el_tope_del_dia(cliente, db, real, monkeypatch):
    from app.modulos.catalogo.modelos import Parametro
    from app.modulos.piloto import servicio as piloto
    from tests.piloto.conftest import consentir

    falso, cliente_correo = real
    politica = piloto.PoliticaPiloto()
    monkeypatch.setattr(envios, "politica_actual", lambda: politica)
    db.get(Parametro, piloto.PARAM_TOPE).valor = 2
    db.get(Parametro, piloto.PARAM_RESERVA).valor = 1
    db.commit()
    sin_permiso, _ = crear_usuario(db)
    _avisar(db, sin_permiso)
    assert db.scalar(select(AvisoEnvio)).motivo in ("no_invitado", "sin_consentimiento")
    ana, _ = crear_usuario(db, correo="ana@correo.com")
    piloto.invitar(db, "ana@correo.com", None)
    db.commit()
    consentir(cliente, "ana@correo.com")
    _avisar(db, ana, titulo="Uno", clave="1")
    _avisar(db, ana, titulo="Dos", clave="2")
    assert envios.enviar_pendientes(db, cliente_correo) == 1 and piloto.enviados_hoy(db) == 1
    db.expire_all()
    espera = db.scalar(select(AvisoEnvio).where(AvisoEnvio.estado == "pendiente"))
    assert espera.motivo == "tope_diario" and espera.proximo_intento_en.astimezone(
        reloj.ZONA_NEGOCIO
    ).date() == reloj.hoy_bogota() + timedelta(days=1)
    ir_a(espera.proximo_intento_en)
    assert envios.enviar_pendientes(db, cliente_correo) == 1 and len(falso.llamadas) == 2


# ---- sin datos sensibles --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("texto", "sale"),
    [
        ("Tu código es K7QM-2XW9.", "Tu código es •••."),
        ("Escríbele a ana.p@correo.com, ya", "Escríbele a •••, ya"),
        ("Llama al 300 111 2233", "Llama al •••"),
        ("Cédula 1.000.004.821 y 1000004821", "Cédula ••• y •••"),
        ("Tu código 123456", "Tu código •••"),
        ("Te devolvimos $ 32.000.000", "Te devolvimos $ 32.000.000"),
        ("Tu boleto 0427 de CLV-RF-0001 el 26/12/2026 a las 09:30", None),
        ("Tu cupo sube a $1.500.000.000", None),
    ],
)
def test_limpiar_tapa_codigos_correos_celulares_y_documentos(texto, sale):
    assert servicio.limpiar(texto) == (texto if sale is None else sale)


def test_el_codigo_de_entrega_va_solo_en_el_correo(app, db):
    u, _ = crear_usuario(db)
    telefono(db, u)
    a_las(10)
    proveedores.obtener("avisos").avisar(
        db,
        u.id,
        "ganaste",
        "¡Ganaste! K7QM-2XW9",
        "Tu código es K7QM-2XW9",
        cuerpo="Tu código de verificación es K7QM-2XW9.",
        destacado="K7QM-2XW9",
        enlace=("premio", {"boleto": "b1"}),
    )
    db.commit()
    envios.enviar_pendientes(db)
    assert "K7QM-2XW9" in buzon(db)[0].cuerpo
    (a,), (p,) = avisos(db, u), buzon(db, "push")
    assert "K7QM" not in a.titulo + a.detalle + p.asunto + p.cuerpo + buzon(db)[0].asunto
