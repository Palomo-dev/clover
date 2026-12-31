"""Cuenta del rifador: el código que autoriza la cuenta bancaria, la revisión antes del código de registro, la
videollamada de identidad y el recordatorio del certificado. Lo normal y los abusos."""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import limites, reloj
from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.modulos.acceso.modelos import CodigoAcceso, MensajeSimulado, Rol, Usuario, UsuarioRol
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos.modelos import Aviso
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifadores import recordatorio_banco
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, VideollamadaIdentidad
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_fiscalizador,
    crear_rifador,
    crear_usuario,
    ir_a,
    registrar_cuenta,
    sesion_para,
    ultimo_codigo,
)

URL = "/rifador/cuenta-bancaria"
NUMERO = "000000004321"


def datos(numero: str = NUMERO, **k) -> dict:
    return {
        "banco": "Banco Ejemplo",
        "tipo": "ahorros",
        "numero": numero,
        "numero_confirmacion": numero,
        "certificacion_ref": "certificacion.pdf",
        **k,
    }


@pytest.fixture
def rifador(db):
    u, token = crear_rifador(db, con_cuenta=False)
    return u, cabeceras(token)


def error(r) -> str:
    return r.json()["error"]["codigo"]


def pedir(cliente, h, cuerpo=None):
    return cliente.post(f"{URL}/codigo", headers=h, json=cuerpo or datos())


def guardar(cliente, h, codigo, cuerpo=None):
    return cliente.put(URL, headers=h, json={**(cuerpo or datos()), "codigo": codigo})


def activas(db, u) -> int:
    db.expire_all()
    q = select(func.count()).select_from(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id)
    return db.scalar(q.where(CuentaBancaria.activa.is_(True)))


# ---- El código de la cuenta bancaria ------------------------------------------------------------------------


def test_la_cuenta_se_guarda_con_el_codigo(cliente, db, rifador):
    u, h = rifador
    r = pedir(cliente, h)
    assert r.status_code == 201, r.text
    c = r.json()
    assert c["canal"] == "correo" and c["destino"] == f"{u.correo[:2]}***@ejemplo.com" and c["cifras"] == 6
    assert c["cuenta"] == "terminada en 4321" and c["otros_canales"] == []
    assert activas(db, u) == 0  # pedir el código no guarda nada
    correo = db.scalar(select(MensajeSimulado).where(MensajeSimulado.destino == u.correo))
    assert "terminada en 4321" in correo.cuerpo and NUMERO not in correo.cuerpo

    sin = cliente.put(URL, headers=h, json=datos())
    assert sin.status_code == 422 and error(sin) == "CODIGO_REQUERIDO"
    r = guardar(cliente, h, ultimo_codigo(cliente, u.correo))
    assert r.status_code == 200, r.text
    v = r.json()
    dias = reloj.ahora().astimezone(reloj.ZONA_NEGOCIO).date() + timedelta(days=7)
    assert v["pagos_automaticos_desde"][:10] == dias.isoformat() and f"{dias:%d/%m/%Y}" in v["espera_texto"]
    assert v["verificada_en"] and NUMERO not in r.text
    assert db.scalar(select(func.count()).select_from(Aviso).where(Aviso.usuario_id == u.id, Aviso.tipo == "seguridad"))
    eventos = {e.accion: e.datos for e in db.scalars(select(EventoAuditoria))}
    assert eventos["rifador.cuenta_bancaria_registrada"]["codigo_por"] == "correo"
    for e in eventos.values():
        assert NUMERO not in str(e)

    ir_a(reloj.ahora() + timedelta(days=8))
    assert cliente.get(URL, headers=h).json()["espera_texto"] is None


def test_un_codigo_no_sirve_dos_veces_ni_vencido(cliente, db, rifador):
    u, h = rifador
    pedir(cliente, h)
    codigo = ultimo_codigo(cliente, u.correo)
    assert guardar(cliente, h, codigo).status_code == 200
    assert error(guardar(cliente, h, codigo)) == "CODIGO_INEXISTENTE"

    # Uno pedido antes y nunca usado tampoco revive cuando se gasta el último.
    pedir(cliente, h)
    viejo = ultimo_codigo(cliente, u.correo)
    pedir(cliente, h)
    nuevo = ultimo_codigo(cliente, u.correo)
    assert viejo != nuevo and guardar(cliente, h, nuevo).status_code == 200
    assert error(guardar(cliente, h, viejo)) == "CODIGO_INEXISTENTE"

    pedir(cliente, h)
    codigo = ultimo_codigo(cliente, u.correo)
    ir_a(reloj.ahora() + timedelta(minutes=11))
    assert error(guardar(cliente, h, codigo)) == "CODIGO_VENCIDO"


def test_el_codigo_solo_sirve_para_esa_persona_y_esa_cuenta(cliente, db, rifador):
    u, h = rifador
    otro, token = crear_rifador(db, "Otra Empresa S.A.S.", con_cuenta=False)
    pedir(cliente, h)
    codigo = ultimo_codigo(cliente, u.correo)
    assert error(guardar(cliente, cabeceras(token), codigo)) == "CODIGO_INEXISTENTE"
    for cambio in (datos("999999999999"), datos(tipo="corriente"), datos(banco="Otro Banco")):
        r = guardar(cliente, h, codigo, cambio)
        assert r.status_code == 409 and error(r) == "CODIGO_DE_OTROS_DATOS"
    assert activas(db, u) == activas(db, otro) == 0
    assert guardar(cliente, h, codigo).status_code == 200  # cambiar los datos no gastó intentos


def test_el_codigo_de_la_cuenta_no_abre_sesion_ni_al_reves(cliente, db, rifador):
    u, h = rifador
    pedir(cliente, h)
    de_cuenta = ultimo_codigo(cliente, u.correo)
    ingreso = {"canal": "correo", "destino": u.correo, "app": "rifadores"}
    assert error(cliente.post("/acceso/sesiones", json={**ingreso, "codigo": de_cuenta})) == "CODIGO_INEXISTENTE"

    cliente.post("/acceso/codigos", json={"canal": "correo", "destino": u.correo})
    de_ingreso = ultimo_codigo(cliente, u.correo)
    assert error(guardar(cliente, h, de_ingreso)) == "CODIGO_INCORRECTO"
    assert cliente.post("/acceso/sesiones", json={**ingreso, "codigo": de_ingreso}).status_code == 201


def test_topes_de_intentos_espera_y_envios(cliente, db, rifador, monkeypatch):
    u, h = rifador
    pedir(cliente, h)
    bueno = ultimo_codigo(cliente, u.correo)
    malo = "000000" if bueno != "000000" else "111111"
    r = guardar(cliente, h, malo)
    assert error(r) == "CODIGO_INCORRECTO" and r.json()["error"]["detalles"]["intentos_restantes"] == 2
    assert error(guardar(cliente, h, malo)) == "CODIGO_INCORRECTO"
    assert guardar(cliente, h, malo).status_code == 429
    assert error(guardar(cliente, h, bueno)) == "DEMASIADOS_INTENTOS"  # ni con el bueno
    assert error(pedir(cliente, h)) == "DEMASIADOS_INTENTOS"  # pedir otro no se salta el bloqueo

    ir_a(reloj.ahora() + timedelta(minutes=11))
    monkeypatch.setattr(obtener_settings(), "otp_reenvio_segundos", 60)
    assert pedir(cliente, h).status_code == 201
    r = pedir(cliente, h)
    assert r.status_code == 429 and error(r) == "ESPERA_PARA_REENVIAR"
    monkeypatch.setattr(obtener_settings(), "otp_reenvio_segundos", 0)
    for _ in range(4):
        assert pedir(cliente, h).status_code == 201
    assert error(pedir(cliente, h)) == "DEMASIADOS_ENVIOS"
    ir_a(reloj.ahora() + timedelta(days=1, minutes=1))
    assert pedir(cliente, h).status_code == 201


def test_dos_cambios_a_la_vez_dejan_una_sola_cuenta(cliente, db, rifador):
    u, h = rifador
    assert registrar_cuenta(cliente, h, datos("111111111111")).status_code == 200
    pedir(cliente, h)
    codigo = ultimo_codigo(cliente, u.correo)
    barrera = threading.Barrier(4)

    def cambiar(_: int) -> int:
        barrera.wait()
        return guardar(cliente, h, codigo).status_code

    with ThreadPoolExecutor(4) as hilos:
        estados = sorted(hilos.map(cambiar, range(4)))
    assert estados == [200, 400, 400, 400]
    assert activas(db, u) == 1
    assert cliente.get(URL, headers=h).json()["ultimos4"] == "4321"


def test_renovar_el_certificado_no_reinicia_la_espera(cliente, db, rifador):
    _u, h = rifador
    primera = registrar_cuenta(cliente, h, datos()).json()
    ir_a(reloj.ahora() + timedelta(days=5))
    misma = registrar_cuenta(cliente, h, datos(certificacion_ref="nueva.pdf")).json()
    assert misma["pagos_automaticos_desde"] == primera["pagos_automaticos_desde"]
    otra = registrar_cuenta(cliente, h, datos("222222222222")).json()
    assert otra["pagos_automaticos_desde"] > primera["pagos_automaticos_desde"]


# ---- A dónde sale el código y el aviso ----------------------------------------------------------------------


def _poner_celular(db, u: Usuario, celular: str, confirmado, cambiado=None) -> None:
    fila = db.get(Usuario, u.id)
    fila.celular, fila.celular_confirmado_en, fila.celular_cambiado_en = celular, confirmado, cambiado
    db.commit()


def test_con_dos_contactos_el_aviso_sale_por_el_otro(cliente, db, rifador):
    u, h = rifador
    _poner_celular(db, u, "+573001112233", reloj.ahora())
    r = pedir(cliente, h)
    assert (r.json()["canal"], r.json()["destino"], r.json()["otros_canales"]) == ("celular", "*** 2233", ["correo"])
    assert guardar(cliente, h, ultimo_codigo(cliente, "3001112233", "celular")).status_code == 200

    def llego(destino: str, texto: str) -> bool:
        db.expire_all()
        mensajes = db.scalars(select(MensajeSimulado).where(MensajeSimulado.destino == destino)).all()
        return any(texto in f"{m.asunto} {m.cuerpo}" for m in mensajes)

    assert llego(u.correo, "Registraste tu cuenta bancaria")
    nueva = datos("222222222222")
    assert pedir(cliente, h, {**nueva, "canal": "correo"}).json()["canal"] == "correo"
    assert guardar(cliente, h, ultimo_codigo(cliente, u.correo), nueva).status_code == 200
    from app.modulos.avisos.envios import enviar_pendientes

    enviar_pendientes(db)
    assert llego("+573001112233", "Cambiaste tu cuenta bancaria")


def test_un_contacto_sin_confirmar_o_recien_puesto_no_recibe_el_codigo(cliente, db, rifador):
    """Quien toma una sesión ajena no puede poner su propio celular y autorizar ahí su cuenta."""
    u, h = rifador
    _poner_celular(db, u, "+573009998877", None)  # vino del registro del jugador, sin código
    assert pedir(cliente, h).json()["canal"] == "correo"
    r = pedir(cliente, h, {**datos(), "canal": "celular"})
    assert r.status_code == 422 and error(r) == "CANAL_NO_DISPONIBLE"
    _poner_celular(db, u, "", None)
    db.get(Usuario, u.id).celular = None
    db.commit()

    # Cambia el correo, que es su único contacto: hasta los 7 días no puede tocar la cuenta.
    nuevo = "nuevo@ejemplo.com"
    pedir(cliente, h)
    pendiente = ultimo_codigo(cliente, u.correo)
    cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "correo", "destino": nuevo})
    cambio = {"canal": "correo", "destino": nuevo, "codigo": ultimo_codigo(cliente, nuevo)}
    assert cliente.post("/usuarios/yo/contacto/confirmacion", headers=h, json=cambio).status_code == 200
    r = pedir(cliente, h)
    assert r.status_code == 409 and error(r) == "CONTACTO_RECIEN_CAMBIADO"
    assert error(guardar(cliente, h, pendiente)) == "CODIGO_INEXISTENTE"  # el pedido al correo de antes ya no vale
    ir_a(reloj.ahora() + timedelta(days=7, minutes=1))
    assert pedir(cliente, h).status_code == 201


def test_el_celular_que_se_confirma_en_una_cuenta_con_correo_es_nuevo(cliente, db, rifador):
    u, h = rifador
    _poner_celular(db, u, "+573009998877", None)
    cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "celular", "destino": "3009998877"})
    cambio = {"canal": "celular", "destino": "3009998877", "codigo": ultimo_codigo(cliente, "3009998877", "celular")}
    assert cliente.post("/usuarios/yo/contacto/confirmacion", headers=h, json=cambio).status_code == 200
    db.expire_all()
    assert db.get(Usuario, u.id).celular_cambiado_en is not None
    assert pedir(cliente, h).json()["canal"] == "correo"


def test_quien_no_rifa_no_pide_codigos(cliente, db):
    _, token = crear_usuario(db)
    assert pedir(cliente, cabeceras(token)).status_code == 403
    assert cliente.post(f"{URL}/codigo", json=datos()).status_code == 401
    assert db.scalar(select(func.count()).select_from(CodigoAcceso)) == 0


# ---- Antes del código de registro ---------------------------------------------------------------------------

PREVIA = "/rifador/registro/validacion"


def previa(cliente, **k):
    base = {"tipo_persona": "natural", "cedula": "1.020.304.050", "canal": "correo", "destino": "ana@ejemplo.com"}
    r = cliente.post(PREVIA, json={**base, **k})
    assert r.status_code == 200, r.text
    return r.json()


def test_revisa_los_datos_antes_del_codigo(cliente, db):
    assert previa(cliente) == {
        "puede_seguir": True,
        "campos": [],
        "aviso": "Si ya tienes cuenta, el código te lleva a ella.",
    }
    r = previa(cliente, tipo_persona="juridica", nit="900.000.000-0", cedula="", destino="ana@")
    assert not r["puede_seguir"]
    assert [(c["campo"], c["codigo"]) for c in r["campos"]] == [
        ("nit", "NIT_DIGITO_INVALIDO"),
        ("cedula", "CAMPO_REQUERIDO"),
        ("destino", "CORREO_INVALIDO"),
    ]
    assert previa(cliente, canal="celular", destino="123")["campos"][0]["codigo"] == "CELULAR_INVALIDO"
    assert db.scalar(select(func.count()).select_from(CodigoAcceso)) == 0


def test_la_revision_previa_no_dice_quien_tiene_cuenta(cliente, db):
    con_cuenta, _ = crear_rifador(db)
    perfil = db.get(PerfilRifador, con_cuenta.id)
    perfil.nit = "900000000-5"
    db.commit()
    # El correo de alguien con cuenta responde idéntico a uno cualquiera.
    assert previa(cliente, destino=con_cuenta.correo) == previa(cliente, destino="nadie@ejemplo.com")
    # NIT ocupado: un mensaje que no dice cuál dato, y solo si todo lo demás está bien.
    empresa = {"tipo_persona": "juridica", "nit": "900.000.000-5"}
    r = previa(cliente, **empresa)
    assert [c["codigo"] for c in r["campos"]] == ["REGISTRO_NO_DISPONIBLE"] and r["campos"][0]["campo"] == "datos"
    assert "NIT" not in r["campos"][0]["mensaje"]
    assert [c["codigo"] for c in previa(cliente, **empresa, destino="x")["campos"]] == ["CORREO_INVALIDO"]


def test_cedula_de_otra_persona_verificada(cliente, db):
    u, _ = crear_rifador(db)
    p = db.get(PerfilRifador, u.id)
    p.tipo_persona, p.nit, p.documento_numero = "natural", None, "1020304050"
    p.estado_verificacion = "sin_enviar"
    db.commit()
    assert previa(cliente)["puede_seguir"]  # escribir la cédula de alguien no lo deja por fuera
    p.estado_verificacion = "aprobada"
    db.commit()
    assert previa(cliente)["campos"][0]["codigo"] == "REGISTRO_NO_DISPONIBLE"
    _, token = crear_usuario(db)
    r = cliente.post(
        "/rifador/registro",
        headers=cabeceras(token),
        json={
            "tipo_persona": "natural",
            "nombre_completo": "Ana Ruiz",
            "numero_cedula": "1020304050",
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "autoriza_datos": True,
        },
    )
    assert r.status_code == 409 and error(r) == "CEDULA_YA_REGISTRADA"


def test_la_revision_previa_tiene_tope_por_direccion(cliente, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 30)
    limites.reiniciar()
    cuerpo = {"tipo_persona": "natural", "cedula": "1020304050", "canal": "correo", "destino": "a@ejemplo.com"}
    estados = [cliente.post(PREVIA, json=cuerpo).status_code for _ in range(11)]
    assert estados == [200] * 10 + [429]


# ---- Videollamada -------------------------------------------------------------------------------------------


@pytest.fixture
def pedida(cliente, db):
    u, token = crear_rifador(db, verificado=False)
    h = cabeceras(token)
    r = cliente.post("/rifador/verificacion/videollamada", headers=h)
    assert r.status_code == 201, r.text
    _, t_admin = crear_admin(db)
    return u, h, cabeceras(t_admin), r.json()


def _agendar(cliente, admin, ident, cuando=None, enlace="https://sala.ejemplo.com/abc"):
    cuando = cuando or reloj.ahora() + timedelta(days=1)
    return cliente.put(
        f"/admin/videollamadas/{ident}/agenda", headers=admin, json={"cuando": cuando.isoformat(), "enlace": enlace}
    )


APROBAR = {
    "resultado": "aprobada",
    "nota": "Mostró su cédula original y es la misma persona.",
    "confirma_revision": True,
}


def test_videollamada_de_punta_a_punta(cliente, db, pedida):
    _u, h, admin, e = pedida
    assert e["estado"] == "en_revision_manual" and e["modalidad"] == "videollamada"
    assert e["videollamada"]["estado"] == "pedida" and e["videollamada"]["enlace"] is None
    assert e["videollamada"]["agendar_antes_de"] == e["respuesta_estimada"]["en"]
    assert error(cliente.post("/rifador/verificacion/videollamada", headers=h)) == "VERIFICACION_EN_REVISION"

    [f] = cliente.get("/admin/videollamadas", headers=admin).json()["items"]
    assert f["estado_visible"] == "Por agendar" and f["vencida"] is False
    url = f"/admin/videollamadas/{f['id']}/resultado"
    assert error(cliente.post(url, headers=admin, json=APROBAR)) == "VIDEOLLAMADA_SIN_AGENDAR"
    assert error(_agendar(cliente, admin, f["id"], reloj.ahora() - timedelta(hours=1))) == "HORA_PASADA"
    assert error(_agendar(cliente, admin, f["id"], enlace="http://sala.ejemplo.com")) == "ENLACE_INVALIDO"

    r = _agendar(cliente, admin, f["id"])
    assert r.status_code == 200 and r.json()["estado"] == "agendada", r.text
    v = cliente.get("/rifador/verificacion", headers=h).json()
    assert v["videollamada"]["enlace"] == "https://sala.ejemplo.com/abc" and "Tu videollamada es el" in v["cuerpo"]
    assert db.scalar(select(func.count()).select_from(Aviso).where(Aviso.titulo.like("Ya tienes hora%"))) == 1

    assert error(cliente.post(url, headers=admin, json=APROBAR)) == "VIDEOLLAMADA_PENDIENTE"
    ir_a(reloj.ahora() + timedelta(days=1, minutes=5))
    r = cliente.post(url, headers=admin, json=APROBAR)
    assert r.status_code == 200 and r.json()["resultado"] == "aprobada", r.text
    v = cliente.get("/rifador/verificacion", headers=h).json()
    assert v["estado"] == "aprobada" and v["videollamada"]["enlace"] is None
    assert error(cliente.post(url, headers=admin, json=APROBAR)) == "VIDEOLLAMADA_RESUELTA"
    assert cliente.get("/admin/videollamadas", headers=admin).json()["total"] == 0
    for ev in db.scalars(select(EventoAuditoria)):
        assert "sala.ejemplo.com" not in str(ev.datos)


def test_si_no_asistio_vuelve_a_quedar_por_agendar(cliente, db, pedida):
    _, h, admin, e = pedida
    ident = e["videollamada"]["id"]
    _agendar(cliente, admin, ident)
    url = f"/admin/videollamadas/{ident}/resultado"
    assert error(cliente.post(url, headers=admin, json={"resultado": "no_asistio"})) == "VIDEOLLAMADA_NO_HA_EMPEZADO"
    ir_a(reloj.ahora() + timedelta(days=1, minutes=20))
    r = cliente.post(url, headers=admin, json={"resultado": "no_asistio"})
    assert r.status_code == 200, r.text
    assert (r.json()["estado"], r.json()["inasistencias"], r.json()["enlace"]) == ("pedida", 1, None)
    assert cliente.get("/rifador/verificacion", headers=h).json()["estado"] == "en_revision_manual"
    ir_a(reloj.ahora() + timedelta(days=15))
    assert cliente.get("/admin/videollamadas", headers=admin).json()["items"][0]["vencida"] is True


def test_decidir_desde_la_cola_cierra_la_videollamada(cliente, db, pedida):
    _, _, admin, _e = pedida
    [v] = cliente.get("/admin/verificaciones", headers=admin).json()["items"]
    r = cliente.post(
        f"/admin/verificaciones/{v['id']}/decision",
        headers=admin,
        json={
            "decision": "rechazar",
            "motivo_codigo": "representante_no_coincide",
            "motivo": "Se presentó otra persona distinta al representante legal.",
        },
    )
    assert r.status_code == 200, r.text
    ll = db.scalar(select(VideollamadaIdentidad))
    assert (ll.estado, ll.resultado) == ("resuelta", "rechazada")
    # Rechazada: puede pedir otra, y es otra videollamada.
    _, h, _, _ = pedida
    assert cliente.post("/rifador/verificacion/videollamada", headers=h).status_code == 201


def test_sin_fotos_solo_se_aprueba_con_la_videollamada_agendada(cliente, db, pedida):
    _, _, admin, e = pedida
    [v] = cliente.get("/admin/verificaciones", headers=admin).json()["items"]
    url = f"/admin/verificaciones/{v['id']}/decision"
    aprobar = {"decision": "aprobar", "nota": APROBAR["nota"], "confirma_revision": True}
    assert error(cliente.post(url, headers=admin, json=aprobar)) == "VERIFICACION_SIN_FOTOS"
    _agendar(cliente, admin, e["videollamada"]["id"])
    # Con la cita puesta, tampoco desde la cola se aprueba antes de hablar.
    assert error(cliente.post(url, headers=admin, json=aprobar)) == "VIDEOLLAMADA_PENDIENTE"
    ir_a(reloj.ahora() + timedelta(days=1, minutes=5))
    sin_casilla = {k: x for k, x in APROBAR.items() if k != "confirma_revision"}
    resultado = f"/admin/videollamadas/{e['videollamada']['id']}/resultado"
    assert error(cliente.post(resultado, headers=admin, json=sin_casilla)) == "CONFIRMACION_REQUERIDA"
    assert cliente.post(url, headers=admin, json=aprobar).status_code == 200


def test_permisos_de_la_videollamada(cliente, db, pedida):
    u, h, _, e = pedida
    ident = e["videollamada"]["id"]
    assert cliente.get("/admin/videollamadas", headers=h).status_code == 403
    assert _agendar(cliente, h, ident).status_code == 403
    _, t_fis = crear_fiscalizador(db)
    assert cliente.get("/admin/videollamadas", headers=cabeceras(t_fis)).status_code == 200
    assert _agendar(cliente, cabeceras(t_fis), ident).status_code == 403
    # Alguien del equipo que también rifa no atiende la suya.
    from app.modulos.acceso.servicio import agregar_rol

    agregar_rol(db, db.get(Usuario, u.id), "operaciones")
    db.commit()
    r = _agendar(cliente, h, ident)
    assert r.status_code == 403 and "propia" in r.json()["error"]["mensaje"]


# ---- Recordatorio del certificado ---------------------------------------------------------------------------


def _avisos(u) -> int:
    with nueva_sesion() as db:
        return db.scalar(
            select(func.count()).select_from(Aviso).where(Aviso.usuario_id == u.id, Aviso.tipo == "cuenta")
        )


def test_recordatorio_para_subir_el_certificado_despues(cliente, db, rifador):
    u, h = rifador
    r = cliente.post(f"{URL}/recordatorio", headers=h)
    assert r.status_code == 200 and r.json()["enviado_a"] == f"{u.correo[:2]}***@ejemplo.com", r.text
    correo = db.scalar(select(MensajeSimulado).where(MensajeSimulado.asunto == "Registra tu cuenta bancaria en Clover"))
    assert "/cuenta/banco" in correo.cuerpo
    assert cliente.post(f"{URL}/recordatorio", headers=h).status_code == 200 and _avisos(u) == 1  # sin repetir

    assert recordatorio_banco.trabajo_recordar(db) == 0
    for enviados in (2, 3, 4):
        ir_a(reloj.ahora() + timedelta(days=3, minutes=1))
        assert recordatorio_banco.trabajo_recordar(db) == 1 and _avisos(u) == enviados
    ir_a(reloj.ahora() + timedelta(days=30))
    assert recordatorio_banco.trabajo_recordar(db) == 0  # tres y ya


def test_al_registrar_la_cuenta_se_apaga_el_recordatorio(cliente, db, rifador):
    u, h = rifador
    cliente.post(f"{URL}/recordatorio", headers=h)
    assert registrar_cuenta(cliente, h, datos()).status_code == 200
    ir_a(reloj.ahora() + timedelta(days=4))
    assert recordatorio_banco.trabajo_recordar(db) == 0 and _avisos(u) == 1
    r = cliente.post(f"{URL}/recordatorio", headers=h)
    assert r.status_code == 409 and error(r) == "CUENTA_YA_REGISTRADA"


# ---- La persona del equipo que confirma la cuenta --------------------------------------------------------------

PANEL = "/admin/cuentas-bancarias"


@pytest.fixture
def por_confirmar(cliente, db, rifador):
    """Como en producción: la cuenta queda guardada, pero falta que una persona la confirme."""
    u, h = rifador
    pedir(cliente, h)
    assert guardar(cliente, h, ultimo_codigo(cliente, u.correo)).status_code == 200
    fila = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id, CuentaBancaria.activa))
    fila.confirmada, fila.verificada_en = False, None
    db.commit()
    return u, h, fila.id


def _de_la_cuenta(db, u: Usuario) -> list[Aviso]:
    db.expire_all()
    q = select(Aviso).where(Aviso.usuario_id == u.id, Aviso.titulo.like("%cuenta bancaria"))
    return [a for a in db.scalars(q.order_by(Aviso.creado_en)) if a.titulo.startswith(("Confirmamos", "Corrige"))]


def test_una_persona_confirma_la_cuenta_y_se_le_avisa_a_quien_rifa(cliente, db, por_confirmar):
    u, h, cuenta_id = por_confirmar
    fin, t = crear_usuario(db, (Rol.FINANZAS,), "Camila", "Ríos")
    hf = cabeceras(t)
    [c] = cliente.get(PANEL, headers=hf).json()["items"]
    assert c["id"] == str(cuenta_id) and c["estado"] == "por_confirmar" and c["titular_coincide"] is True
    assert datos()["numero"] not in cliente.get(f"{PANEL}/{cuenta_id}", headers=hf).text  # el número no se ve
    r = cliente.post(f"{PANEL}/{cuenta_id}/decision", headers=hf, json={"decision": "confirmar"})
    assert r.status_code == 200, r.text
    assert r.json()["cuenta"]["estado"] == "confirmada" and r.json()["cuenta"]["revisada_por"] == "Camila Ríos"
    mia = cliente.get(URL, headers=h).json()
    assert mia["estado"] == "confirmada" and mia["confirmada"] is True and mia["verificada_en"]
    assert cliente.get(PANEL, headers=hf).json()["total"] == 0
    r = cliente.post(f"{PANEL}/{cuenta_id}/decision", headers=hf, json={"decision": "confirmar"})
    assert r.status_code == 409 and error(r) == "CUENTA_BANCARIA_YA_REVISADA"
    [a] = _de_la_cuenta(db, u)
    assert a.app == "rifadores" and "1111" not in a.titulo
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifador.cuenta_bancaria_confirmada"))
    assert evento.actor_id == fin.id and datos()["numero"] not in str(evento.datos)


def test_devolver_la_cuenta_pide_motivo_y_quien_rifa_lo_lee(cliente, db, por_confirmar):
    u, h, cuenta_id = por_confirmar
    _, t = crear_admin(db)
    url, ha = f"{PANEL}/{cuenta_id}/decision", cabeceras(t)
    assert cliente.post(url, headers=ha, json={"decision": "devolver"}).status_code == 422
    r = cliente.post(url, headers=ha, json={"decision": "devolver", "motivo_codigo": "otro"})
    assert r.status_code == 422  # «otro» pide el detalle
    motivo = {"motivo_codigo": "certificacion_ilegible", "motivo_detalle": "La parte de abajo sale borrosa."}
    r = cliente.post(url, headers=ha, json={"decision": "devolver", **motivo})
    assert r.status_code == 200, r.text
    mia = cliente.get(URL, headers=h).json()
    assert mia["estado"] == "devuelta" and mia["confirmada"] is False
    assert mia["motivo_devolucion"] == "La certificación no se lee completa. La parte de abajo sale borrosa."
    assert [d["estado"] for d in cliente.get("/rifador/documentos", headers=h).json()["items"]].count("rechazado") == 1
    [a] = _de_la_cuenta(db, u)
    assert "no se lee completa" in a.detalle and "no salen pagos" in a.detalle
    # Sube otra: la devuelta ya no se decide y la nueva entra a la cola del equipo.
    pedir(cliente, h, datos("222222222222"))
    assert guardar(cliente, h, ultimo_codigo(cliente, u.correo), datos("222222222222")).status_code == 200
    r = cliente.post(url, headers=ha, json={"decision": "confirmar"})
    assert r.status_code == 409 and error(r) == "CUENTA_BANCARIA_REEMPLAZADA"


def test_confirmar_cuentas_tiene_permiso_propio(cliente, db, por_confirmar):
    u, _, cuenta_id = por_confirmar
    url = f"{PANEL}/{cuenta_id}/decision"
    for rol in (Rol.OPERACIONES, Rol.CUMPLIMIENTO, Rol.MODERACION):
        _, t = crear_usuario(db, (rol,))
        assert cliente.post(url, headers=cabeceras(t), json={"decision": "confirmar"}).status_code == 403, rol
    # Nadie confirma la suya, aunque trabaje en finanzas.
    db.add(UsuarioRol(usuario_id=u.id, rol=Rol.FINANZAS))
    db.commit()
    r = cliente.post(url, headers=cabeceras(sesion_para(db, u)), json={"decision": "confirmar"})
    assert r.status_code == 403
    db.expire_all()
    assert db.get(CuentaBancaria, cuenta_id).confirmada is False


def test_la_lista_de_bancos_sale_de_los_parametros(cliente, db):
    _, token = crear_rifador(db)
    ruta = "/rifador/cuenta-bancaria/bancos"
    assert cliente.get(ruta).status_code == 401
    db.get(Parametro, "cuenta_bancos").valor = ["Zeta Ejemplo", "Ábaco Ejemplo", "banco Ejemplo"]
    db.commit()
    assert cliente.get(ruta, headers=cabeceras(token)).json() == ["Ábaco Ejemplo", "banco Ejemplo", "Zeta Ejemplo"]
