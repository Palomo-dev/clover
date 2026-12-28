"""C5: quién manda las notificaciones y los SMS se elige por configuración; reintentos y destinos que ya no existen."""

from datetime import timedelta
from typing import ClassVar

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.modulos.avisos import canales, envios
from app.modulos.avisos.modelos import AvisoEnvio
from tests.avisos.ayudas import a_las, ir_a, telefono
from tests.avisos.test_centro import _avisar
from tests.fabricas import crear_usuario


class _DePrueba:
    nombre = "prueba"
    real = True
    errores: ClassVar[list[Exception]] = []
    enviados: ClassVar[list[tuple[str, str]]] = []

    def _anotar(self, destino: str, clave: str) -> str:
        if self.errores:
            raise self.errores.pop(0)
        self.enviados.append((destino, clave))
        return f"id-{clave}"


class PushDePrueba(_DePrueba):
    def enviar(self, db, token, plataforma, titulo, cuerpo, datos, clave):
        return self._anotar(token, clave)


class SmsDePrueba(_DePrueba):
    def enviar(self, db, celular, texto, clave):
        return self._anotar(celular, clave)


@pytest.fixture(params=["push", "sms"])
def canal(request, db, monkeypatch):
    """Una persona a la que le llega un aviso por ese canal, con el proveedor puesto por configuración."""
    _DePrueba.errores.clear()
    _DePrueba.enviados.clear()
    monkeypatch.setitem(canales.PUSH, "prueba", PushDePrueba)
    monkeypatch.setitem(canales.SMS, "prueba", SmsDePrueba)
    monkeypatch.setattr(obtener_settings(), request.param, "prueba")
    u, _ = crear_usuario(db)
    if request.param == "push":
        telefono(db, u, "tel-a")
        destino, tipo = "tel-a", "venta"
    else:
        u.correo, u.celular, u.celular_confirmado_en = None, "+573001112233", reloj.ahora()
        destino, tipo = "+573001112233", "compra_aprobada"
    db.commit()
    a_las(10)
    _avisar(db, u, tipo, "Un aviso")
    yield request.param, destino
    _DePrueba.errores.clear()
    reloj.fijar_desplazamiento(timedelta(0))


def _envio(db) -> AvisoEnvio:
    db.expire_all()
    return db.scalar(select(AvisoEnvio))


def test_sale_por_el_que_dice_la_configuracion(db, canal):
    _, destino = canal
    assert envios.enviar_pendientes(db) == 1
    e = _envio(db)
    assert _DePrueba.enviados == [(destino, str(e.id))]
    assert (e.estado, e.proveedor_id, e.contenido) == ("enviado", f"id-{e.id}", None)


@pytest.mark.parametrize("error", [canales.ErrorCanal("caido"), TimeoutError("no contesta"), ValueError("raro")])
def test_si_falla_se_reintenta_con_la_misma_clave(db, canal, error):
    _, destino = canal
    _DePrueba.errores.append(error)
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.intentos) == ("pendiente", 1) and e.proximo_intento_en > reloj.ahora()
    assert destino not in (e.motivo or "")
    ir_a(e.proximo_intento_en + timedelta(seconds=1))
    assert envios.enviar_pendientes(db) == 1
    assert _DePrueba.enviados == [(destino, str(e.id))] and _envio(db).estado == "enviado"


def test_a_un_telefono_que_ya_no_existe_no_se_insiste(db, canal):
    _DePrueba.errores.append(canales.ErrorCanal("no_registrado", destino_invalido=True))
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.motivo, e.intentos, e.contenido) == ("fallido", "no_registrado", 1, None)
    assert envios.enviar_pendientes(db) == 0 and _DePrueba.enviados == []


@pytest.mark.parametrize("cambio", ["simulado en producción", "uno que no existe"])
def test_sin_proveedor_real_se_omite_y_se_dice(db, canal, monkeypatch, cambio):
    cual, _ = canal
    monkeypatch.setattr(obtener_settings(), cual, "simulado" if "producción" in cambio else "otro")
    if "producción" in cambio:
        monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.motivo) == ("omitido", "sin_proveedor") and _DePrueba.enviados == []
