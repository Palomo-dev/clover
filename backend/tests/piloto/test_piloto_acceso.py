"""Piloto cerrado de punta a punta: solo invitados con autorización reciben el código; nadie más se entera."""

import re

from sqlalchemy import select

from app.core.config import obtener_settings
from app.modulos.acceso.modelos import MensajeSimulado, Rol, Sesion
from app.modulos.catalogo.modelos import Parametro
from app.modulos.piloto import servicio as piloto
from app.modulos.piloto.modelos import PilEnvio
from tests.fabricas import cabeceras, crear_usuario
from tests.piloto.conftest import LLAVE, consentir, pedir_codigo


def _invitar(db, correo_: str) -> None:  # type: ignore[no-untyped-def]
    piloto.invitar(db, correo_, None)
    db.commit()


def _sin_tiempos(cuerpo: dict) -> dict:  # type: ignore[type-arg]
    return {k: v for k, v in cuerpo.items() if k not in ("expira_en", "reenviar_desde", "destino")}


def test_invitado_con_autorizacion_recibe_el_codigo_y_entra(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    _invitar(db, "ana@correo.com")
    consentir(cliente, "Ana@Correo.com")
    r = pedir_codigo(cliente, "ana@correo.com")
    assert r.status_code == 201, r.text
    assert correo.falso.destinos() == ["ana@correo.com"]
    enviado = correo.falso.llamadas[0]["json"]
    assert enviado["from"] == "Clover <hola@clover.test>" and "ninguna compra es real" in enviado["html"]
    s = cliente.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": "ana@correo.com", "codigo": correo.falso.codigo()}
    )
    assert s.status_code == 201, s.text
    assert s.json()["es_nuevo"] is True


def test_no_invitado_no_recibe_nada_y_la_respuesta_no_lo_delata(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    _invitar(db, "ana@correo.com")
    consentir(cliente, "ana@correo.com")
    consentir(cliente, "intruso@correo.com")  # aceptar el texto no basta: no está invitado
    invitado = pedir_codigo(cliente, "ana@correo.com")
    intruso = pedir_codigo(cliente, "intruso@correo.com")
    assert invitado.status_code == intruso.status_code == 201
    assert _sin_tiempos(invitado.json()) == _sin_tiempos(intruso.json())
    assert set(invitado.headers) == set(intruso.headers)
    assert correo.falso.destinos() == ["ana@correo.com"]  # al intruso no se le envió nada
    assert correo.rellenos == [1]  # se esperó como si se hubiera enviado
    # Y aunque pida, no puede entrar con ningún código.
    s = cliente.post("/acceso/sesiones", json={"canal": "correo", "destino": "intruso@correo.com", "codigo": "000000"})
    assert s.status_code in (400, 429)
    # El registro dice por qué no salió, sin el correo en claro.
    omitido = db.scalar(select(PilEnvio).where(PilEnvio.estado == "omitido"))
    assert omitido.motivo == "no_invitado" and omitido.destino is None
    assert omitido.destino_huella == piloto.huella_destino("intruso@correo.com")


def test_el_codigo_no_espera_la_autorizacion_pero_los_avisos_si(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    """La autorización se da al crear la cuenta, y para crearla hace falta el código."""
    _invitar(db, "ana@correo.com")
    assert pedir_codigo(cliente, "ana@correo.com").status_code == 201
    assert correo.falso.destinos() == ["ana@correo.com"]
    assert piloto.puede_recibir(db, "ana@correo.com") == (False, "sin_consentimiento")


def test_el_equipo_del_panel_recibe_codigo_sin_estar_en_la_lista(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    crear_usuario(db, roles=(Rol.ADMINISTRADOR,), correo="andrea@clover.test")
    assert pedir_codigo(cliente, "andrea@clover.test").status_code == 201
    assert correo.falso.destinos() == ["andrea@clover.test"]


def test_retirado_no_recibe_mas_y_pierde_sus_sesiones(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    u, token = crear_usuario(db, correo="beto@correo.com")
    _invitar(db, "beto@correo.com")
    consentir(cliente, "beto@correo.com")
    assert cliente.get("/usuarios/yo", headers=cabeceras(token)).status_code == 200
    _admin, t_admin = crear_usuario(db, roles=(Rol.ADMINISTRADOR,))
    r = cliente.post("/admin/piloto/invitados/retiro", json={"contacto": "beto@correo.com"}, headers=cabeceras(t_admin))
    assert r.status_code == 200, r.text
    assert cliente.get("/usuarios/yo", headers=cabeceras(token)).status_code == 401
    assert pedir_codigo(cliente, "beto@correo.com").status_code == 201
    assert correo.falso.llamadas == []
    db.expire_all()
    assert db.scalar(select(Sesion.revocada_en).where(Sesion.usuario_id == u.id)) is not None


def test_el_tope_diario_corta_para_todos_por_igual(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    db.get(Parametro, piloto.PARAM_TOPE).valor = 1
    db.commit()
    for c in ("ana@correo.com", "beto@correo.com"):
        _invitar(db, c)
        consentir(cliente, c)
    assert pedir_codigo(cliente, "ana@correo.com").status_code == 201
    beto = pedir_codigo(cliente, "beto@correo.com")
    intruso = pedir_codigo(cliente, "intruso@correo.com")
    assert beto.status_code == intruso.status_code == 503
    assert beto.json()["error"]["codigo"] == intruso.json()["error"]["codigo"] == "TOPE_DIARIO_CORREOS"
    assert correo.falso.destinos() == ["ana@correo.com"]
    assert (
        cliente.get("/admin/piloto/envios", headers=cabeceras(crear_usuario(db, roles=(Rol.ADMINISTRADOR,))[1])).json()[
            "enviados_hoy"
        ]
        == 1
    )


def test_el_registro_no_guarda_codigos_ni_correos_y_el_buzon_queda_vacio(cliente, db, correo) -> None:  # type: ignore[no-untyped-def]
    _invitar(db, "ana@correo.com")
    consentir(cliente, "ana@correo.com")
    pedir_codigo(cliente, "ana@correo.com")
    codigo = correo.falso.codigo()
    filas = db.execute(select(PilEnvio)).scalars().all()
    assert len(filas) == 1 and filas[0].estado == "enviado" and filas[0].proveedor_id == "re-id-1"
    volcado = " ".join(str(v) for f in filas for v in vars(f).values())
    assert codigo not in volcado and "ana@correo.com" not in volcado
    # Con el notificador real nada va al buzón simulado: aunque la ruta exista, no hay códigos que leer.
    assert db.scalar(select(MensajeSimulado)) is None
    assert cliente.get("/ensayo/buzon", params={"destino": "ana@correo.com"}).json() == []


def test_sin_quien_mande_sms_el_celular_esta_apagado(cliente, correo) -> None:  # type: ignore[no-untyped-def]
    r = pedir_codigo(cliente, "3001234567", canal="celular")
    assert r.status_code == 422
    assert r.json()["error"] == {
        "codigo": "INGRESO_SOLO_CORREO",
        "mensaje": "Por ahora el ingreso es solo con correo.",
        "detalles": {},
    }


def test_si_resend_falla_la_persona_ve_un_error_claro_y_queda_registro(cliente, db, correo, capsys) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.acceso.notificador_correo import Respuesta

    correo.falso.respuestas.extend([Respuesta(500), Respuesta(502), Respuesta(503)])
    _invitar(db, "ana@correo.com")
    consentir(cliente, "ana@correo.com")
    r = pedir_codigo(cliente, "ana@correo.com")
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "CORREO_NO_ENVIADO"
    assert len(correo.falso.llamadas) == 3 and len(correo.esperas) == 2
    db.expire_all()
    fallido = db.scalar(select(PilEnvio).where(PilEnvio.estado == "fallido"))
    assert fallido is not None and fallido.motivo == "resend respondió 503"
    salida = capsys.readouterr()
    assert LLAVE not in r.text + salida.out + salida.err


def test_la_llave_no_aparece_en_ninguna_respuesta_de_configuracion(cliente) -> None:  # type: ignore[no-untyped-def]
    for ruta in ("/entorno", "/parametros", "/piloto/consentimiento", "/openapi.json"):
        assert LLAVE not in cliente.get(ruta).text
    assert not re.search(r"re_[A-Za-z0-9]{20,}", cliente.get("/openapi.json").text)
    assert obtener_settings().secreto_app not in cliente.get("/openapi.json").text
