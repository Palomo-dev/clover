"""`scripts.sembrar --reiniciar` borra la base entera: solo en este computador, nunca en producción ni en internet."""

import pytest

from app.core import migraciones
from app.core.config import Entorno, obtener_settings

LOCAL = "postgresql+psycopg://clover:x@127.0.0.1:55432/clover_test_nadie"


@pytest.fixture()
def _sin_tocar_nada(monkeypatch):
    def no(*_, **__):
        raise AssertionError("no debía llegar a la base")

    monkeypatch.setattr(migraciones, "create_engine", no)
    monkeypatch.setattr(migraciones.command, "upgrade", no)


@pytest.mark.parametrize(
    "cambio", [{"entorno": Entorno.PRODUCCION}, {"en_internet": True}, {"notificador": "correo"}, {"almacen": "s3"}]
)
def test_no_se_reinicia_en_produccion_ni_con_la_api_en_internet(monkeypatch, _sin_tocar_nada, cambio):
    otro = obtener_settings().model_copy(update=cambio)
    monkeypatch.setattr(migraciones, "obtener_settings", lambda: otro)
    with pytest.raises(RuntimeError, match="no se reinicia"):
        migraciones.reiniciar(LOCAL)


def test_no_se_reinicia_una_base_de_otra_maquina(_sin_tocar_nada):
    with pytest.raises(RuntimeError, match="de este computador"):
        migraciones.reiniciar("postgresql+psycopg://clover:x@base.ejemplo.rds.amazonaws.com:5432/clover")


def test_en_este_computador_si_se_puede():
    migraciones.exigir_base_de_ensayo(LOCAL)
