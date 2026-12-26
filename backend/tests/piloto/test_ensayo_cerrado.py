"""Herramientas de ensayo con la API en internet (notificador real). Comprueba el pedido N1 de infra/PEDIDOS.md.

Hoy `/ensayo/buzon` deja leer los códigos de cualquiera y otras rutas de ensayo aceptan cualquier sesión. Con
`CLOVER_NOTIFICADOR=correo` el buzón no debe existir y el resto de `/ensayo/*` debe exigir sesión del panel con
permiso (pedido N1, aplicado en el núcleo: app/core/seguridad_http.py). Con la API en internet la pasarela
simulada aprueba sola (decisión D1-a) y nadie fuera del panel decide el resultado de un pago.
"""

import pytest
from fastapi.testclient import TestClient

from app.core.config import obtener_settings
from app.modulos.acceso.modelos import Rol
from app.modulos.acceso.notificador_correo import config_correo
from app.modulos.piloto import configuracion
from tests.fabricas import cabeceras, crear_usuario


@pytest.fixture
def internet(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setenv("CLOVER_NOTIFICADOR", "correo")
    monkeypatch.setenv("CLOVER_CORREO_PROVEEDOR", "resend")
    monkeypatch.setenv("CLOVER_RESEND_API_KEY", "re_PRUEBA_sin_uso_00000000")
    monkeypatch.setenv("CLOVER_CORREO_REMITENTE", "Clover <hola@clover.test>")
    monkeypatch.setattr(configuracion, "verificar_arranque", lambda: None)  # se prueba aparte
    obtener_settings.cache_clear()
    config_correo.cache_clear()
    from app.main import crear_app

    with TestClient(crear_app()) as c:
        yield c
    obtener_settings.cache_clear()
    config_correo.cache_clear()


def test_el_buzon_no_existe_con_el_notificador_real(internet) -> None:  # type: ignore[no-untyped-def]
    r = internet.get("/ensayo/buzon", params={"destino": "ana@correo.com"})
    assert r.status_code == 404


def test_ver_el_reloj_exige_sesion(internet) -> None:  # type: ignore[no-untyped-def]
    assert internet.get("/ensayo/reloj").status_code == 401


def test_mover_el_reloj_exige_permiso_del_panel(internet, db) -> None:  # type: ignore[no-untyped-def]
    _, t_comprador = crear_usuario(db)
    _, t_admin = crear_usuario(db, roles=(Rol.ADMINISTRADOR,))
    assert internet.put("/ensayo/reloj", json={"reiniciar": True}).status_code == 401
    assert internet.put("/ensayo/reloj", json={"reiniciar": True}, headers=cabeceras(t_comprador)).status_code == 403
    assert internet.put("/ensayo/reloj", json={"reiniciar": True}, headers=cabeceras(t_admin)).status_code == 200


def test_la_pasarela_simulada_exige_permiso_del_panel(internet, db) -> None:  # type: ignore[no-untyped-def]
    _, t_comprador = crear_usuario(db)
    r = internet.post(
        "/ensayo/pasarela/PG-0000000000/resultado", json={"resultado": "aprobado"}, headers=cabeceras(t_comprador)
    )
    assert r.status_code == 403


def test_el_banco_simulado_exige_permiso_del_panel(internet, db) -> None:  # type: ignore[no-untyped-def]
    _, t_comprador = crear_usuario(db)
    r = internet.post("/ensayo/banco/DS-0001/resultado", json={"resultado": "exitosa"}, headers=cabeceras(t_comprador))
    assert r.status_code == 403
