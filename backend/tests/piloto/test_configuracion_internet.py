"""Arranque en internet: no arranca con secretos de ejemplo, CORS abierto, buzón simulado ni disco local."""

import base64

import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.modulos.acceso.notificador_correo import ConfigCorreo
from app.modulos.archivos.almacen_s3 import ConfigAlmacen
from app.modulos.piloto import configuracion
from app.modulos.piloto.configuracion import ConfigPiloto

SECRETO_APP = "s" * 48
SECRETO_PASARELA = "p" * 48


def _bien() -> tuple[Settings, ConfigPiloto, ConfigCorreo, ConfigAlmacen]:
    s = Settings(
        entorno="ensayo",
        database_url="postgresql+psycopg://u:clave@db.interno:5432/railway",
        secreto_app=SECRETO_APP,
        pasarela_secreto=SECRETO_PASARELA,
        boveda_claves="uno:" + base64.b64encode(b"1" * 32).decode(),
        cors_origenes="https://clover.example.co,https://rifadores.clover.example.co",
        url_publica="https://clover.co",
        url_verificador="https://clover.co/verificar",
    )
    correo = ConfigCorreo(notificador="correo", ses_region="us-east-1", correo_remitente="Clover <hola@clover.co>")
    almacen = ConfigAlmacen(
        almacen="s3",
        s3_endpoint="https://c.r2.cloudflarestorage.com",
        s3_bucket="b",
        s3_access_key_id="i",
        s3_secret_access_key=SecretStr("k"),
    )
    return s, ConfigPiloto(), correo, almacen


def test_en_local_sin_proveedores_reales_no_exige_nada() -> None:
    assert configuracion.problemas(Settings(), ConfigPiloto(), ConfigCorreo(), ConfigAlmacen()) == []


def test_configuracion_completa_pasa() -> None:
    assert configuracion.problemas(*_bien()) == []


def test_secretos_de_ejemplo_cors_abierto_y_buzon_no_pasan() -> None:
    s = Settings(entorno="ensayo", cors_origenes="*,http://localhost:3000")
    problemas = configuracion.problemas(s, ConfigPiloto(en_internet=True), ConfigCorreo(), ConfigAlmacen())
    texto = "\n".join(problemas)
    for variable in (
        "CLOVER_SECRETO_APP",
        "CLOVER_PASARELA_SECRETO",
        "CLOVER_BOVEDA_CLAVES",
        "CLOVER_NOTIFICADOR",
        "CLOVER_ALMACEN",
        "CLOVER_URL_PUBLICA",
        "CLOVER_DATABASE_URL",
    ):
        assert variable in texto, variable
    assert "«*»" in texto and "«http://localhost:3000»" in texto
    # Dice qué falta, nunca el valor.
    assert s.secreto_app not in texto and s.pasarela_secreto not in texto


def test_correo_real_sin_llave_ni_remitente() -> None:
    s, p, _, a = _bien()
    texto = "\n".join(configuracion.problemas(s, p, ConfigCorreo(notificador="correo", piloto_cerrado=False), a))
    assert "CLOVER_SES_REGION" in texto and "CLOVER_CORREO_REMITENTE" in texto
    assert "CLOVER_PILOTO_CERRADO" not in texto  # el registro abierto se permite desde el 30/12/2026


def test_el_arranque_se_niega_con_la_lista(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(configuracion, "config_piloto", lambda: ConfigPiloto(en_internet=True))
    with pytest.raises(RuntimeError) as e:
        configuracion.verificar_arranque()
    assert str(e.value).startswith("Configuración insegura para internet:")


def test_relleno_configurable() -> None:
    assert ConfigPiloto(piloto_relleno_ms="0-0").rango_relleno() == (0.0, 0.0)
    assert ConfigPiloto(piloto_relleno_ms="100-300").rango_relleno() == (0.1, 0.3)
    assert ConfigPiloto(piloto_relleno_ms="basura").rango_relleno() == (0.15, 0.45)
