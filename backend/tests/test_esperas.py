"""Adivinar códigos y contraseñas se vuelve cada vez más lento, sin dejar por fuera a la dueña de la cuenta."""

from datetime import timedelta

import pytest

from app.core import limites, reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso import panel, servicio
from tests.fabricas import ir_a, ultimo_codigo
from tests.test_panel_r2 import CLAVE, _persona

ATACANTE, DUENA = "203.0.113.9", "198.51.100.4"


def _falla(funcion, *args) -> ErrorClover:
    with pytest.raises(ErrorClover) as e:
        funcion(*args)
    return e.value


def test_las_esperas_crecen_y_se_olvidan_al_dia():
    for minutos in (10, 30, 60, 60):
        assert [limites.intentar("x", 3, (10, 30, 60))[0] for _ in range(3)] == [2, 1, 0]
        assert limites.intentar("x", 3, (10, 30, 60))[0] == -1
        hasta = limites.en_espera("x", 3, (10, 30, 60))
        assert abs(hasta - reloj.ahora() - timedelta(minutes=minutos)) < timedelta(seconds=5)
        ir_a(hasta + timedelta(seconds=1))
        assert limites.en_espera("x", 3, (10, 30, 60)) is None
    ir_a(reloj.ahora() + timedelta(days=1, minutes=1))
    assert limites.intentar("x", 3, (10, 30, 60)) == (2, None)
    limites.perdonar("x")
    assert limites.intentar("x", 3, (10, 30, 60)) == (2, None)


def test_una_red_ipv6_es_una_sola_direccion():
    assert limites.red("2001:db8:1:2:aaaa::1") == limites.red("2001:db8:1:2:bbbb::9") == "2001:db8:1:2::/64"
    assert limites.red("2001:db8:1:3::1") != limites.red("2001:db8:1:2::1")
    assert limites.red("203.0.113.9") == "203.0.113.9" and limites.red("testclient") == "testclient"


def test_quien_falla_el_codigo_de_otra_persona_no_la_bloquea(cliente, db):
    destino = "laura.duena@ejemplo.com"
    servicio.solicitar_codigo(db, "correo", destino, DUENA)
    bueno = ultimo_codigo(cliente, destino)
    malo = "000000" if bueno != "000000" else "111111"
    for _ in range(2):
        assert _falla(servicio.ingresar, db, "correo", destino, malo, "compradores", ATACANTE).codigo == (
            "CODIGO_INCORRECTO"
        )
    for _ in range(2):
        e = _falla(servicio.ingresar, db, "correo", destino, malo, "compradores", ATACANTE)
        assert e.codigo == "DEMASIADOS_INTENTOS" and "10 minutos" in e.mensaje
    # Al atacante no le sirve ni el bueno, ni pedir otro.
    assert _falla(servicio.ingresar, db, "correo", destino, bueno, "compradores", ATACANTE).codigo == (
        "DEMASIADOS_INTENTOS"
    )
    assert _falla(servicio.solicitar_codigo, db, "correo", destino, ATACANTE).codigo == "DEMASIADOS_INTENTOS"
    token, _usuario, nueva = servicio.ingresar(db, "correo", destino, bueno, "compradores", DUENA)
    assert token and nueva


def test_un_codigo_no_aguanta_intentos_desde_muchas_partes(cliente, db):
    destino = "laura.duena@ejemplo.com"
    servicio.solicitar_codigo(db, "correo", destino, DUENA)
    bueno = ultimo_codigo(cliente, destino)
    malo = "000000" if bueno != "000000" else "111111"
    for i in range(9):
        _falla(servicio.ingresar, db, "correo", destino, malo, "compradores", f"203.0.113.{i}")
    assert _falla(servicio.ingresar, db, "correo", destino, bueno, "compradores", DUENA).codigo == "CODIGO_VENCIDO"


def test_nadie_le_llena_el_correo_a_otra_persona(db, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 30)
    destino = "laura.duena@ejemplo.com"

    def pedir(desde: str) -> str:
        ir_a(reloj.ahora() + timedelta(seconds=61))
        try:
            servicio.solicitar_codigo(db, "correo", destino, desde)
            return "ok"
        except ErrorClover as e:
            return e.codigo

    assert [pedir(ATACANTE) for _ in range(9)] == ["ok"] * 8 + ["MUCHOS_CODIGOS_HOY"]
    assert pedir(DUENA) == "ok"


def test_una_direccion_no_pide_sms_a_muchos_numeros(db, monkeypatch):
    """Cada mensaje de texto cuesta. El correo no tiene ese tope y las demás direcciones siguen."""
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 30)
    monkeypatch.setattr(servicio, "SMS_DIA_DIRECCION", 3)

    def pedir(n: int, desde: str) -> str:
        try:
            servicio.solicitar_codigo(db, "celular", f"30055501{n:02d}", desde)
            return "ok"
        except ErrorClover as e:
            return e.codigo

    assert [pedir(n, ATACANTE) for n in range(5)] == ["ok"] * 3 + ["MUCHOS_CODIGOS_HOY"] * 2
    assert pedir(9, DUENA) == "ok"
    servicio.solicitar_codigo(db, "correo", "laura.duena@ejemplo.com", ATACANTE)


def test_el_panel_responde_igual_exista_o_no_la_cuenta(db):
    _persona(db)

    def respuestas(usuario: str) -> list[tuple]:
        salida = []
        for _ in range(7):
            e = _falla(panel.ingresar_con_contrasena, db, usuario, "no-es-la-clave", ATACANTE)
            salida.append((e.codigo, e.estado_http, e.mensaje, e.detalles.get("intentos_restantes")))
        return salida

    de_verdad = respuestas("agomez")
    assert de_verdad == respuestas("no.existe")
    assert [c[0] for c in de_verdad] == ["CREDENCIALES_INVALIDAS"] * 4 + ["CUENTA_BLOQUEADA"] * 3
    # Y quien sí es la dueña entra desde su conexión.
    assert panel.ingresar_con_contrasena(db, "agomez", CLAVE, DUENA)["intento"]


def test_cambiar_la_contrasena_quita_la_espera(db):
    u = _persona(db)
    u = u[0] if isinstance(u, tuple) else u
    for _ in range(5):
        _falla(panel.ingresar_con_contrasena, db, "agomez", "no-es-la-clave", DUENA)
    panel.fijar_contrasena(db, u, CLAVE)
    assert panel.ingresar_con_contrasena(db, "agomez", CLAVE, DUENA)["intento"]
