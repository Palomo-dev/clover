"""Sanciones de A15 (proveedor «sanciones», dueño social_mensajes): el núcleo las respeta fuera del chat.

Definición de g3 A15 («Qué significa cada sanción»):
- Suspensión: no compra (reservar, asociar ni pagar una reserva), no crea ni envía ni publica rifas. SÍ entra a la app
  (conserva sus boletos, ve sus sorteos, reclama premios): la sesión sigue sirviendo. 403 CUENTA_SUSPENDIDA con la
  fecha de fin en el mensaje (la preventiva, sin fecha).
- Expulsión: cierra la cuenta. No pide código, no abre sesión y su sesión abierta no sirve (403 CUENTA_EXPULSADA),
  salvo para ver su sanción y apelarla (`usuario_para_apelar`). Levantada, todo vuelve a funcionar.
- Advertencia: nada cambia.

Se prueba con un proveedor falso para no depender de cómo social_mensajes llega a cada sanción (eso lo prueba
`tests/social_mensajes/test_integracion.py` con el flujo real de A14).
"""

import re
import uuid
from collections.abc import Iterator
from datetime import timedelta
from typing import Any

import pytest

from app.core import proveedores, reloj
from app.modulos.acceso import servicio as acceso
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


class SancionesFalsas:
    def __init__(self) -> None:
        self.por_usuario: dict[uuid.UUID, dict[str, Any]] = {}

    def vigente(self, db: Any, usuario: uuid.UUID) -> dict[str, Any] | None:
        return self.por_usuario.get(usuario)


@pytest.fixture
def sanciones() -> Iterator[SancionesFalsas]:
    anterior = proveedores._registrados.get("sanciones")  # con social_mensajes integrado, el real: se devuelve
    falsas = SancionesFalsas()
    proveedores.registrar("sanciones", falsas)
    try:
        yield falsas
    finally:
        proveedores._registrados.pop("sanciones", None)
        if anterior is not None:
            proveedores.registrar("sanciones", anterior)


def _codigo_del_buzon(cliente: Any, destino: str) -> str:
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": "correo"})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)  # type: ignore[union-attr]


def _ingresar(cliente: Any, correo: str, codigo: str) -> Any:
    return cliente.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": correo, "codigo": codigo, "app": "compradores"}
    )


def _error(r: Any) -> str:
    return r.json()["error"]["codigo"]


def test_suspension_entra_pero_no_compra_ni_crea_rifas(cliente, db, sanciones) -> None:  # type: ignore[no-untyped-def]
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, correo="laura.sancion@ejemplo.com", documento="1000004822")
    h = cabeceras(token)
    reserva = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [7]}, headers=h)
    assert reserva.status_code == 201, reserva.text
    rid = reserva.json()["id"]

    hasta = reloj.ahora() + timedelta(days=7)
    sanciones.por_usuario[laura.id] = {
        "tipo": "suspension",
        "hasta": hasta,
        "motivo": "pago_por_fuera",
        "codigo": "SN-00001",
        "preventiva": False,
    }
    # Entra y usa la app: la sesión sirve y puede pedir código y abrir otra (que reemplaza a la anterior).
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo}).status_code == 201
    r = _ingresar(cliente, laura.correo, _codigo_del_buzon(cliente, laura.correo))
    assert r.status_code == 201, r.text
    h = cabeceras(r.json()["token"])
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    # No reserva ni paga la reserva que hizo antes.
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [8]}, headers=h)
    assert r.status_code == 403 and _error(r) == "CUENTA_SUSPENDIDA", r.text
    error = r.json()["error"]
    assert hasta.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y") in error["mensaje"]
    assert "no puedes comprar boletos" in error["mensaje"]
    assert error["detalles"] == {
        "motivo": "cuenta_suspendida",
        "sancion": "SN-00001",
        "hasta": hasta.isoformat(),
        "preventiva": False,
    }
    r = cliente.post(f"/reservas/{rid}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 403 and _error(r) == "CUENTA_SUSPENDIDA"
    # Un rifador suspendido no crea rifas.
    sanciones.por_usuario[rifador.id] = {**sanciones.por_usuario[laura.id], "codigo": "SN-00002"}
    r = cliente.post("/rifador/rifas", headers=cabeceras(t_rif))
    assert r.status_code == 403 and _error(r) == "CUENTA_SUSPENDIDA"

    # Vence o se levanta: vuelve a comprar.
    sanciones.por_usuario.clear()
    r = cliente.post(f"/reservas/{rid}/pagos", json={"medio": "pse"}, headers=h)
    assert r.status_code == 201, r.text
    assert cliente.post("/rifador/rifas", headers=cabeceras(t_rif)).status_code == 201


def test_suspension_preventiva_sin_fecha(cliente, db, sanciones) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, documento="1000004823")
    sanciones.por_usuario[laura.id] = {
        "tipo": "suspension",
        "hasta": reloj.ahora() + timedelta(hours=72),
        "motivo": "estafa",
        "codigo": "SN-00003",
        "preventiva": True,
    }
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [1]}, headers=cabeceras(token))
    assert r.status_code == 403 and _error(r) == "CUENTA_SUSPENDIDA"
    assert "mientras revisamos un caso" in r.json()["error"]["mensaje"]
    assert r.json()["error"]["detalles"]["preventiva"] is True and r.json()["error"]["detalles"]["hasta"] is None


def test_expulsion_cierra_la_cuenta_y_levantada_vuelve(cliente, db, sanciones) -> None:  # type: ignore[no-untyped-def]
    laura, token = crear_usuario(db, correo="laura.expulsion@ejemplo.com", documento="1000004824")
    h = cabeceras(token)
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo}).status_code == 201
    codigo_previo = _codigo_del_buzon(cliente, laura.correo)

    sanciones.por_usuario[laura.id] = {"tipo": "expulsion", "hasta": None, "motivo": "estafa", "codigo": "SN-00004"}
    assert acceso.cuenta_expulsada(db, laura.id) is True
    # La sesión abierta no sirve: 403 con código propio (no es el bloqueo de A9).
    r = cliente.get("/usuarios/yo", headers=h)
    assert r.status_code == 403 and _error(r) == "CUENTA_EXPULSADA"
    assert "cerrada por una expulsión" in r.json()["error"]["mensaje"]
    assert r.json()["error"]["detalles"] == {"motivo": "cuenta_expulsada"}
    # Sin sesión cuenta como visitante (rutas públicas siguen respondiendo).
    assert cliente.get("/rifas", headers=h).status_code == 200
    # No pide código (no se manda) y el que pidió antes no le abre sesión.
    r = cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo})
    assert r.status_code == 403 and _error(r) == "CUENTA_EXPULSADA"
    assert r.json()["error"]["detalles"] == {"motivo": "cuenta_expulsada"}  # quien pide aún no probó ser el dueño
    assert len(cliente.get("/ensayo/buzon", params={"destino": laura.correo, "canal": "correo"}).json()) == 1
    r = _ingresar(cliente, laura.correo, codigo_previo)
    assert r.status_code == 403 and _error(r) == "CUENTA_EXPULSADA"
    assert r.json()["error"]["detalles"]["sancion"] == "SN-00004"
    assert "CUENTA_EXPULSADA" != "CUENTA_BLOQUEADA_POR_REVISION"

    # Se levanta: la sesión abierta vuelve a servir y entra con un código nuevo.
    sanciones.por_usuario.clear()
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": laura.correo}).status_code == 201
    r = _ingresar(cliente, laura.correo, _codigo_del_buzon(cliente, laura.correo))
    assert r.status_code == 201, r.text


def test_advertencia_no_cambia_nada_y_nadie_mas_se_entera(cliente, db, sanciones) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, documento="1000004825")
    otra, t_otra = crear_usuario(db, nombres="Marta", documento="1000004826")
    sanciones.por_usuario[laura.id] = {"tipo": "advertencia", "hasta": None, "motivo": "spam", "codigo": "SN-00005"}
    sanciones.por_usuario[otra.id] = {"tipo": "expulsion", "hasta": None, "motivo": "estafa", "codigo": "SN-00006"}
    assert cliente.get("/usuarios/yo", headers=cabeceras(token)).status_code == 200
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [3]}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    assert cliente.get("/usuarios/yo", headers=cabeceras(t_otra)).status_code == 403


def test_validar_compra_es_el_mismo_control_que_reservar(cliente: Any, db: Any, sanciones: SancionesFalsas) -> None:
    """`boletos.servicio.validar_compra` (contrato público, pedido 6 del asistente): lo que `reservar` exige a quien
    compra con sesión. No escribe nada."""
    from app.core.errores import ErrorClover
    from app.modulos.acceso.modelos import Rol
    from app.modulos.boletos import servicio as boletos

    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    cerrada = crear_rifa(db, rifador, estado="ventas_cerradas")
    laura, _ = crear_usuario(db)
    admin, _ = crear_usuario(db, (Rol.ADMINISTRADOR,), "Ana", "Admin")
    assert boletos.validar_compra(db, rifa, laura) is None

    def codigo(rifa_: Any, usuario: Any) -> str:
        with pytest.raises(ErrorClover) as e:
            boletos.validar_compra(db, rifa_, usuario)
        return e.value.codigo

    assert codigo(cerrada, laura) == "RIFA_NO_EN_VENTA"
    assert codigo(rifa, rifador) == "RIFADOR_NO_COMPRA"
    assert codigo(rifa, admin) == "SIN_PERMISO"
    sanciones.por_usuario[laura.id] = {
        "tipo": "suspension",
        "hasta": reloj.ahora() + timedelta(days=7),
        "motivo": "estafa",
        "codigo": "SN-00009",
        "preventiva": False,
    }
    assert codigo(rifa, laura) == "CUENTA_SUSPENDIDA"
