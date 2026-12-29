"""C5: quién manda las notificaciones y los SMS se elige por configuración; reintentos y destinos que ya no existen."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.modulos.avisos import canales, envios
from app.modulos.avisos.modelos import AvisoEnvio
from tests.avisos.ayudas import a_las, ir_a, telefono
from tests.avisos.test_centro import _avisar
from tests.fabricas import crear_usuario
from tests.proveedores import mesas


@pytest.fixture(params=sorted(mesas.CANALES), ids="-".join)
def canal(request, db, monkeypatch):
    """Una persona a la que le llega un aviso por ese canal, con el proveedor puesto por configuración."""
    cual, nombre = request.param
    mesa = mesas.CANALES[request.param]
    mesa.limpiar()
    monkeypatch.setitem(canales.PUSH if cual == "push" else canales.SMS, nombre, mesa.clase)
    monkeypatch.setattr(obtener_settings(), cual, nombre)
    u, _ = crear_usuario(db)
    if cual == "push":
        telefono(db, u, "tel-a")
        destino, tipo = "tel-a", "venta"
    else:
        u.correo, u.celular, u.celular_confirmado_en = None, "+573001112233", reloj.ahora()
        destino, tipo = "+573001112233", "compra_aprobada"
    db.commit()
    a_las(10)
    _avisar(db, u, tipo, "Un aviso")
    yield cual, destino, mesa
    mesa.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


def _envio(db) -> AvisoEnvio:
    db.expire_all()
    return db.scalar(select(AvisoEnvio))


def test_sale_por_el_que_dice_la_configuracion(db, canal):
    _, destino, mesa = canal
    assert envios.enviar_pendientes(db) == 1
    e = _envio(db)
    assert mesa.enviados == [(destino, str(e.id))]
    assert (e.estado, e.proveedor_id, e.contenido) == ("enviado", f"id-{e.id}", None)


@pytest.mark.parametrize("error", [canales.ErrorCanal("caido"), TimeoutError("no contesta"), ValueError("raro")])
def test_si_falla_se_reintenta_con_la_misma_clave(db, canal, error):
    _, destino, mesa = canal
    mesa.falla_una_vez(error)
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.intentos) == ("pendiente", 1) and e.proximo_intento_en > reloj.ahora()
    assert destino not in (e.motivo or "")
    ir_a(e.proximo_intento_en + timedelta(seconds=1))
    assert envios.enviar_pendientes(db) == 1
    assert mesa.enviados == [(destino, str(e.id))] and _envio(db).estado == "enviado"


def test_a_un_telefono_que_ya_no_existe_no_se_insiste(db, canal):
    _, _, mesa = canal
    mesa.ya_no_existe()
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.motivo, e.intentos, e.contenido) == ("fallido", "no_registrado", 1, None)
    assert envios.enviar_pendientes(db) == 0 and mesa.enviados == []


@pytest.mark.parametrize("cambio", ["simulado en producción", "uno que no existe"])
def test_sin_proveedor_real_se_omite_y_se_dice(db, canal, monkeypatch, cambio):
    cual, _, mesa = canal
    monkeypatch.setattr(obtener_settings(), cual, "simulado" if "producción" in cambio else "otro")
    if "producción" in cambio:
        monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    assert envios.enviar_pendientes(db) == 0
    e = _envio(db)
    assert (e.estado, e.motivo) == ("omitido", "sin_proveedor") and mesa.enviados == []
