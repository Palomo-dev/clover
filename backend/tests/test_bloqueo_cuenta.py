"""Bloqueo de una cuenta decidido en A9 (soporte_control, proveedor «bloqueos_cuenta»): el núcleo lo respeta.

Bloqueada: no pide código, no abre sesión, su sesión abierta no sirve y no paga una reserva. Levantado el bloqueo,
todo vuelve a funcionar (la sesión abierta también). Sin soporte_control, el sustituto no bloquea a nadie
(tests/test_modulos_marco.py).
"""

import re

from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Rol
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario

CODIGO = "CUENTA_BLOQUEADA_POR_REVISION"


def _codigo_del_buzon(cliente, destino: str) -> str:  # type: ignore[no-untyped-def]
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": "correo"})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)


def _ingresar(cliente, correo: str, codigo: str):  # type: ignore[no-untyped-def]
    return cliente.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": correo, "codigo": codigo, "app": "compradores"}
    )


def _error(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["codigo"]


def test_cuenta_bloqueada_no_entra_ni_compra_y_desbloqueada_si(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, correo="laura.bloqueo@ejemplo.com", documento="1000004821")
    h = cabeceras(token)
    _, token_op = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    hop = cabeceras(token_op)

    reserva = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [7]}, headers=h)
    assert reserva.status_code == 201, reserva.text
    rid = reserva.json()["id"]
    # Pide un código ANTES del bloqueo: tampoco le servirá para entrar después.
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo}).status_code == 201
    codigo_previo = _codigo_del_buzon(cliente, laura.correo)

    r = cliente.post(
        f"/admin/usuarios/{laura.codigo}/bloqueo",
        json={"motivo_codigo": "suplantacion", "motivo_detalle": "Documento de otra persona"},
        headers=hop,
    )
    assert r.status_code == 201, r.text
    db.expire_all()
    assert acceso.cuenta_bloqueada(db, laura.id) is True

    # La sesión que ya tenía abierta no sirve: 403 con código estable y mensaje en español.
    r = cliente.get("/usuarios/yo", headers=h)
    assert r.status_code == 403 and _error(r) == CODIGO
    assert "bloqueada" in r.json()["error"]["mensaje"]
    assert r.json()["error"]["detalles"] == {"motivo": "cuenta_bloqueada"}
    # No paga la reserva que hizo antes.
    r = cliente.post(f"/reservas/{rid}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 403 and _error(r) == CODIGO
    # No pide código (y no se le manda ninguno).
    r = cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo})
    assert r.status_code == 403 and _error(r) == CODIGO
    recibidos = cliente.get("/ensayo/buzon", params={"destino": laura.correo, "canal": "correo"}).json()
    # El aviso del bloqueo y el código de antes: no salió ningún código nuevo.
    assert sorted(m["asunto"] for m in recibidos) == ["Bloqueamos tu cuenta", "Tu código de Clover"]
    # El código que pidió antes no le abre sesión (y queda usado).
    r = _ingresar(cliente, laura.correo, codigo_previo)
    assert r.status_code == 403 and _error(r) == CODIGO
    # El bloqueo de A9 no es el bloqueo temporal del panel por contraseñas (`CUENTA_BLOQUEADA`, 423).
    assert CODIGO != "CUENTA_BLOQUEADA"

    # Se levanta el bloqueo: la sesión abierta vuelve a servir y puede pagar.
    r = cliente.post(
        f"/admin/usuarios/{laura.codigo}/bloqueo/levantamiento",
        json={"motivo_codigo": "bloqueo_por_error", "motivo_detalle": "Se confirmó su identidad"},
        headers=hop,
    )
    assert r.status_code == 200, r.text
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    r = cliente.post(f"/reservas/{rid}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 201, r.text
    # Y entra de nuevo con un código.
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo}).status_code == 201
    r = _ingresar(cliente, laura.correo, _codigo_del_buzon(cliente, laura.correo))
    assert r.status_code == 201, r.text
    assert r.json()["usuario"]["codigo"] == laura.codigo


def test_una_cuenta_sin_bloqueo_no_se_entera(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Bloquear a otra persona no toca a nadie más."""
    laura, token = crear_usuario(db, documento="1000004821")
    otra, _ = crear_usuario(db, nombres="Marta", documento="1000009999")
    _, token_op = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    r = cliente.post(
        f"/admin/usuarios/{otra.codigo}/bloqueo",
        json={"motivo_codigo": "suplantacion", "motivo_detalle": "Documento de otra persona"},
        headers=cabeceras(token_op),
    )
    assert r.status_code == 201, r.text
    assert cliente.get("/usuarios/yo", headers=cabeceras(token)).status_code == 200
    assert acceso.cuenta_bloqueada(db, laura.id) is False
