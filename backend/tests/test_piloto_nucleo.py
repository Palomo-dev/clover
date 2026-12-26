"""Pedidos del piloto al núcleo (infra/PEDIDOS.md §A): API en internet, pasarela que aprueba sola (D1-a), cabeceras,
límite del cuerpo, panel con contraseña, celular apagado, adaptadores elegidos por variable."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Rol
from app.modulos.pagos import servicio as pagos
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


@pytest.fixture
def con_entorno(monkeypatch) -> Iterator:  # type: ignore[no-untyped-def]
    """`con_entorno(VAR=valor, …)` → TestClient de una app armada con esas variables."""
    from app.main import crear_app
    from app.modulos.acceso.notificador_correo import config_correo
    from app.modulos.archivos.almacen_s3 import config_almacen
    from app.modulos.piloto import configuracion

    # El arranque seguro del piloto (secretos, CORS, URLs) se prueba en tests/piloto: aquí solo el núcleo.
    monkeypatch.setattr(configuracion, "verificar_arranque", lambda: None)
    clientes: list[TestClient] = []

    def armar(**variables: str) -> TestClient:
        for k, v in variables.items():
            monkeypatch.setenv(f"CLOVER_{k}", v)
        obtener_settings.cache_clear()
        config_correo.cache_clear()
        config_almacen.cache_clear()
        c = TestClient(crear_app())
        c.__enter__()
        clientes.append(c)
        return c

    yield armar
    for c in clientes:
        c.__exit__(None, None, None)
    monkeypatch.undo()
    obtener_settings.cache_clear()
    config_correo.cache_clear()
    config_almacen.cache_clear()


def _pago(cliente: TestClient, db, token: str) -> str:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    db.commit()
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [427]}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    return p.json()["referencia"]


# ---- N1 y D1-a ------------------------------------------------------------------------------------------------


def test_en_este_equipo_el_buzon_y_la_pasarela_manual_siguen(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Ensayo con notificador simulado y disco local (la API del 8000 de este equipo): nada cambia."""
    s = obtener_settings()
    assert not s.ensayo_en_internet and s.ingreso_celular
    assert cliente.get("/ensayo/buzon", params={"destino": "laura@ejemplo.com"}).status_code == 200
    _, token = crear_usuario(db)
    referencia = _pago(cliente, db, token)
    r = cliente.post(
        f"/ensayo/pasarela/{referencia}/resultado", json={"resultado": "rechazado"}, headers=cabeceras(token)
    )
    assert r.status_code == 200 and r.json()["efecto"]


def test_en_internet_la_pasarela_simulada_aprueba_sola_y_solo_el_panel_decide(con_entorno, db) -> None:  # type: ignore[no-untyped-def]
    c = con_entorno(EN_INTERNET="true")
    _, token = crear_usuario(db)
    _, t_admin = crear_usuario(db, roles=(Rol.ADMINISTRADOR,), correo="admin.piloto@clover.example")
    referencia = _pago(c, db, token)
    # El comprador ya no decide su pago; el panel con permiso sí puede probar un rechazo.
    r = c.post(f"/ensayo/pasarela/{referencia}/resultado", json={"resultado": "aprobado"}, headers=cabeceras(token))
    assert r.status_code == 403
    assert c.get(f"/pagos/{referencia}", headers=cabeceras(token)).json()["estado"] == "pendiente"
    db.execute(text("UPDATE parametros SET valor = '0' WHERE clave = 'pasarela_simulada_aprobacion_segundos'"))
    db.commit()
    assert c.get(f"/pagos/{referencia}", headers=cabeceras(token)).json()["estado"] == "aprobado"
    # El trabajo en segundo plano hace lo mismo con los demás (y no repite).
    otra = _pago(c, db, crear_usuario(db, correo="otra.compradora@ejemplo.com")[1])
    assert pagos.trabajo_aprobar_simulados(db) == 1
    assert pagos.trabajo_aprobar_simulados(db) == 0
    assert db.scalar(text("SELECT estado FROM pagos WHERE referencia = :r"), {"r": otra}) == "aprobado"
    ultimo = _pago(c, db, crear_usuario(db, correo="tercera@ejemplo.com")[1])
    r = c.post(f"/ensayo/pasarela/{ultimo}/resultado", json={"resultado": "rechazado"}, headers=cabeceras(t_admin))
    assert r.status_code == 200


def test_en_internet_el_buzon_no_existe_ni_la_documentacion(con_entorno) -> None:  # type: ignore[no-untyped-def]
    c = con_entorno(EN_INTERNET="true")
    assert c.get("/ensayo/buzon", params={"destino": "x@y.co"}).status_code == 404
    assert c.get("/ensayo/reloj").status_code == 401
    assert c.get("/docs").status_code == 404 and c.get("/openapi.json").status_code == 404
    assert "/ensayo/buzon" not in c.app.openapi()["paths"]
    assert "/ensayo/reloj" in c.app.openapi()["paths"]


def test_el_almacen_s3_tambien_cuenta_como_internet(con_entorno) -> None:  # type: ignore[no-untyped-def]
    c = con_entorno(ALMACEN="s3")
    assert obtener_settings().ensayo_en_internet
    assert c.get("/ensayo/buzon", params={"destino": "x@y.co"}).status_code == 404


# ---- N2, N3 ---------------------------------------------------------------------------------------------------


def test_los_adaptadores_se_eligen_por_variable(con_entorno) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.acceso.notificador import NotificadorSimulado, notificador
    from app.modulos.acceso.notificador_correo import NotificadorCorreo
    from app.modulos.archivos.almacen import AlmacenLocal, almacen_actual

    assert isinstance(notificador(), NotificadorSimulado) and isinstance(almacen_actual(), AlmacenLocal)
    con_entorno(
        NOTIFICADOR="correo",
        CORREO_PROVEEDOR="resend",
        RESEND_API_KEY="re_PRUEBA_sin_uso_00000000",
        CORREO_REMITENTE="Clover <hola@clover.test>",
    )
    assert isinstance(notificador(), NotificadorCorreo)
    con_entorno(ALMACEN="s3", S3_ENDPOINT="")
    with pytest.raises(ErrorClover):  # sin su configuración no cae al disco local: falla claro
        almacen_actual()


# ---- N9, N10 --------------------------------------------------------------------------------------------------


def test_en_internet_al_panel_no_se_entra_solo_con_codigo(con_entorno) -> None:  # type: ignore[no-untyped-def]
    c = con_entorno(EN_INTERNET="true")
    r = c.post(
        "/acceso/sesiones",
        json={"canal": "correo", "destino": "andrea.gomez@clover.example", "codigo": "123456", "app": "panel"},
    )
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "INGRESO_CON_CONTRASENA"


def test_con_correo_real_el_celular_se_apaga_de_frente(con_entorno, db) -> None:  # type: ignore[no-untyped-def]
    c = con_entorno(
        NOTIFICADOR="correo",
        CORREO_PROVEEDOR="resend",
        RESEND_API_KEY="re_PRUEBA_sin_uso_00000000",
        CORREO_REMITENTE="Clover <hola@clover.test>",
    )
    assert c.get("/entorno").json()["ingreso_celular"] is False
    r = c.post("/acceso/codigos", json={"canal": "celular", "destino": "3001234567"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "INGRESO_SOLO_CORREO"
    assert db.scalar(text("SELECT count(*) FROM codigos_acceso")) == 0


# ---- N4, N5 ---------------------------------------------------------------------------------------------------


def test_cabeceras_de_seguridad(cliente) -> None:  # type: ignore[no-untyped-def]
    r = cliente.get("/salud")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"
    assert "default-src 'none'" in r.headers["content-security-policy"]
    assert "strict-transport-security" in r.headers  # ensayo: fuera de local
    assert cliente.get("/acceso/panel/ingreso").headers.get("cache-control") == "no-store"
    assert "content-security-policy" not in cliente.get("/docs").headers
    assert "cache-control" not in r.headers


def test_cuerpo_de_mas_de_1_mb_se_rechaza(cliente) -> None:  # type: ignore[no-untyped-def]
    grande = b'{"canal":"correo","destino":"' + b"a" * (1024 * 1024) + b'"}'
    r = cliente.post("/acceso/codigos", content=grande, headers={"Content-Type": "application/json"})
    assert r.status_code == 413 and r.json()["error"]["codigo"] == "CUERPO_DEMASIADO_GRANDE"

    def trozos():  # type: ignore[no-untyped-def]
        for _ in range(20):
            yield b"a" * 65536

    r = cliente.post("/acceso/codigos", content=trozos(), headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    # Lo pequeño sigue pasando (por trozos también).
    r = cliente.post(
        "/acceso/codigos",
        content=iter([b'{"canal":"correo",', b'"destino":"ana@ejemplo.com"}']),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code in (200, 201), r.text
