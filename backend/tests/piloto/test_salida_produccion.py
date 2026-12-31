"""C7: `cli verificar --produccion` dice todo lo que falta para salir, sin mostrar ningún valor secreto."""

import base64
import os
import subprocess
import sys
from dataclasses import replace
from pathlib import Path

import pytest
from pydantic import SecretStr
from sqlalchemy import update

from app.core.config import Settings
from app.modulos.acceso.notificador_correo import ConfigCorreo
from app.modulos.archivos.almacen_s3 import ConfigAlmacen
from app.modulos.avisos import canales
from app.modulos.avisos.configuracion import ConfigAvisos
from app.modulos.catalogo.modelos import CategoriaPremio, Parametro, TamanoRifa
from app.modulos.dinero_entrega import proveedores
from app.modulos.pagos import pasarela
from app.modulos.piloto import produccion
from app.modulos.transparencia.adaptadores.transmision_mux import ConfigMux
from tests.proveedores.falsos import BancoDePrueba, PasarelaDePrueba, PushDePrueba, SmsDePrueba

BACKEND = Path(__file__).resolve().parents[2]


def _config(**cambios) -> produccion.Config:
    s = {
        "entorno": "produccion",
        "database_url": "postgresql+psycopg://u:clave-de-la-base@db.interno:5432/clover",
        "modo_operador": "sin_operador",
        "secreto_app": "a" * 48,
        "pasarela_secreto": "p" * 48,
        "banco_secreto": "b" * 48,
        "boveda_claves": base64.b64encode(b"7" * 32).decode(),
        "cors_origenes": "https://clover.co",
        "url_publica": "https://clover.co",
        "url_verificador": "https://clover.co/verificar",
        "notificador": "correo",
        "almacen": "s3",
        "pasarela": "prueba",
        "banco": "prueba",
        "push": "prueba",
        "sms": "prueba",
        "identidad": "propio",
        "lector_documento": "propio",
        "analisis": "propio",
    } | cambios
    return produccion.Config(
        Settings(_env_file=None, **s) if not cambios else produccion.SettingsSinExigir(_env_file=None, **s),
        ConfigCorreo(
            _env_file=None,
            notificador="correo",
            ses_region="us-east-1",
            correo_remitente="Clover <hola@clover.co>",
            piloto_cerrado=False,
        ),
        ConfigAlmacen(
            _env_file=None,
            almacen="s3",
            s3_endpoint="https://s3.us-east-1.amazonaws.com",
            s3_bucket="b",
            s3_access_key_id="i",
            s3_secret_access_key=SecretStr("k"),
        ),
        ConfigAvisos(_env_file=None, url_rifadores="https://rifadores.clover.co", ses_tema_avisos="arn:aws:sns:x"),
        asistente_real=True,
        entorno={"CLOVER_TRN_SELLADOR": "opentimestamps"},
    )


@pytest.fixture(autouse=True)
def _reales(monkeypatch):
    monkeypatch.setitem(pasarela.PROVEEDORES, "prueba", PasarelaDePrueba)
    monkeypatch.setitem(proveedores.BANCOS, "prueba", BancoDePrueba)
    monkeypatch.setitem(canales.PUSH, "prueba", PushDePrueba)
    monkeypatch.setitem(canales.SMS, "prueba", SmsDePrueba)


def _impiden(c: produccion.Config) -> str:
    return "\n".join(f.que for f in produccion.de_configuracion(c) if f.impide)


def test_con_todo_puesto_nada_impide_salir():
    assert _impiden(_config()) == ""
    # Lo que se puede dejar para después sale aparte, sin impedir.
    avisos = "\n".join(f.que for f in produccion.de_configuracion(_config()))
    assert "operador" in avisos and "número aleatorio queda apagado" in avisos
    con_el_propio = replace(_config(), entorno={**_config().entorno, "CLOVER_TRN_GENERADOR": "propio"})
    assert _impiden(con_el_propio) == ""
    assert "visto bueno por escrito" in "\n".join(f.que for f in produccion.de_configuracion(con_el_propio))


def test_transmitir_con_mux_pide_sus_llaves():
    vacia = {"mux_token_id": "", "mux_token_secreto": "", "mux_secreto_avisos": "", "youtube_clave": ""}
    llena = {**{k: "x" for k in vacia}, "facebook_clave": ""}
    con_mux = replace(_config(), entorno={**_config().entorno, "CLOVER_TRN_TRANSMISION": "mux"})
    sin_llaves = _impiden(replace(con_mux, mux=ConfigMux(_env_file=None, **vacia)))
    assert all(
        v in sin_llaves for v in ("CLOVER_MUX_TOKEN_ID", "CLOVER_MUX_TOKEN_SECRETO", "CLOVER_MUX_SECRETO_AVISOS")
    )
    lista = replace(con_mux, mux=ConfigMux(_env_file=None, **llena))
    assert _impiden(lista) == ""
    avisos = "\n".join(f.que for f in produccion.de_configuracion(lista))
    assert "CLOVER_FACEBOOK_CLAVE" in avisos and "CLOVER_YOUTUBE_CLAVE" not in avisos
    assert "CLOVER_MUX_GRATIS" in _impiden(replace(con_mux, mux=ConfigMux(_env_file=None, mux_gratis=True, **llena)))


@pytest.mark.parametrize(
    ("cambio", "dice"),
    [
        ({"entorno": "ensayo"}, "CLOVER_ENTORNO"),
        ({"secreto_app": "cambia-este-secreto-de-la-app"}, "CLOVER_SECRETO_APP"),
        ({"pasarela_secreto": "corto"}, "CLOVER_PASARELA_SECRETO"),
        ({"banco_secreto": ""}, "CLOVER_BANCO_SECRETO"),
        ({"banco_secreto": "p" * 48}, "CLOVER_BANCO_SECRETO"),
        ({"boveda_claves": "ejemplo:Y2xhdmUtZGUtZWplbXBsby1zb2xvLXBhcmEtZW5zYXk="}, "CLOVER_BOVEDA_CLAVES"),
        ({"boveda_claves": "no-sirve"}, "CLOVER_BOVEDA_CLAVES"),
        ({"pasarela": "simulada"}, "CLOVER_PASARELA"),
        ({"pasarela": "una-que-no-existe"}, "CLOVER_PASARELA"),
        ({"banco": "simulado"}, "CLOVER_BANCO"),
        ({"modo_operador": "simulado"}, "CLOVER_MODO_OPERADOR"),
        ({"modo_operador": "aliado"}, "CLOVER_MODO_OPERADOR"),
        ({"identidad": "simulado"}, "CLOVER_IDENTIDAD"),
        ({"lector_documento": "proveedor"}, "CLOVER_LECTOR_DOCUMENTO"),
        ({"analisis": "simulado"}, "CLOVER_ANALISIS"),
        ({"registro_jugador_exigido": False}, "CLOVER_REGISTRO_JUGADOR_EXIGIDO"),
        ({"url_publica": "https://clover.example"}, "CLOVER_URL_PUBLICA"),
        ({"cors_origenes": "https://clover.example"}, "CLOVER_CORS_ORIGENES"),
    ],
)
def test_dice_que_falta_y_nada_mas(cambio, dice):
    faltas = [f for f in produccion.de_configuracion(_config(**cambio)) if f.impide]
    assert faltas and all(dice in f.que for f in faltas), faltas


def test_lo_que_vive_en_la_base(db):
    def dice() -> dict[str, str]:
        return {f.grupo: f.que for f in produccion.de_la_base(db)}

    antes = dice()
    assert "cuenta_bancos" in antes[produccion.BANCOS]
    assert "comision" in antes[produccion.SUPUESTOS]
    for tabla in (Parametro, TamanoRifa, CategoriaPremio):
        db.execute(update(tabla).values(fuente="ley"))
    despues = dice()
    db.rollback()  # el catálogo es de todas las pruebas
    assert produccion.SUPUESTOS not in despues and produccion.BANCOS not in despues


def test_el_comando_corre_aunque_produccion_no_arranque_y_no_muestra_secretos(tmp_path):
    secretos = ("valor-secreto-de-la-app", "valor-secreto-de-la-pasarela", "clave-que-no-se-ve")
    variables = {k: v for k, v in os.environ.items() if not k.startswith(("CLOVER_", "ANTHROPIC"))}
    variables |= {
        "PYTHONPATH": str(BACKEND),
        "PYTHONIOENCODING": "utf-8",
        "CLOVER_MODULOS": "piloto",
        "CLOVER_ENTORNO": "produccion",
        "CLOVER_SECRETO_APP": secretos[0],
        "CLOVER_PASARELA_SECRETO": secretos[1],
        "CLOVER_BOVEDA_CLAVES": secretos[0],
        "CLOVER_DATABASE_URL": f"postgresql+psycopg://u:{secretos[2]}@127.0.0.1:1/nada",
    }
    r = subprocess.run(
        [sys.executable, "-m", "app.modulos.piloto.cli", "verificar", "--produccion"],
        cwd=tmp_path, env=variables, capture_output=True, encoding="utf-8", timeout=90, check=False,
    )  # fmt: skip
    salida = r.stdout + r.stderr
    assert r.returncode == 1 and "Traceback" not in salida, salida
    for falta in ("CLOVER_PASARELA", "CLOVER_BANCO", "CLOVER_BOVEDA_CLAVES", "ANTHROPIC_API_KEY", "base de datos"):
        assert falta in r.stdout, salida
    assert not any(x in salida for x in secretos)
