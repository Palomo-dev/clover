"""Integración del asistente con el núcleo y con los módulos ya integrados (la agrega la integradora, 01/12/2026).

- Proveedor de modelo: sin configuración rige el simulado; en producción el simulado no arranca y `claude` no cae al
  simulado; una conversación no abre conexiones de red.
- Propósito `video_contenido`: es de social_contenido (200 MB); el asistente ya no lo redefine y lo usa tal cual.
- `riesgo_rifas` cumple la interfaz y A4 (`GET /admin/rifas/{codigo}`) muestra la sugerencia.
- R28 con la mensajería REAL de social_mensajes (no la falsa ni el sustituto).
- La compra guiada respeta lo mismo que la compra normal con los proveedores reales: registro del jugador, ubicación,
  sesión única, bloqueo de A9 (soporte_control) y suspensión de A15 (social_mensajes).
"""

import inspect
import re
import socket
import sys
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import func, select

from app.core import config as config_nucleo
from app.core import proveedores as interfaces
from app.core import reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.archivos import tipos
from app.modulos.asistente import config as config_asistente
from app.modulos.asistente import proveedores, registro
from app.modulos.asistente.modelos import EstadoRegistro, RegistroAutomatico
from app.modulos.asistente.riesgo import RiesgoRifas
from app.modulos.boletos.modelos import Reserva
from app.modulos.jugadores.modelos import DatosJugador, UbicacionCompra
from app.modulos.social_contenido import adaptador_video
from app.modulos.social_mensajes.modelos import Sancion
from tests.asistente.conftest import MP4, bloques, confirmar, conversar, preguntar, subir
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, vender

MEDELLIN = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 25}


def _firma(fn: Any) -> list[str]:
    return [p for p in inspect.signature(fn).parameters if p != "self"]


def _reservas(db: Any) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Reserva)) or 0


# ---- 1. Proveedor de modelo --------------------------------------------------------------------------------------


class _Produccion:
    entorno = config_nucleo.Entorno.PRODUCCION


def test_sin_configuracion_rige_el_simulado_y_no_hay_red(cliente: Any, db: Any, monkeypatch: Any) -> None:
    assert config_asistente.ajustes().proveedor == config_asistente.NombreProveedor.SIMULADO
    assert isinstance(proveedores.proveedor_activo(), proveedores.ProveedorSimulado)

    intentos: list[Any] = []

    def sin_red(*a: Any, **k: Any) -> Any:
        intentos.append(a)
        raise OSError("red prohibida en esta prueba")

    monkeypatch.setattr(socket.socket, "connect", sin_red)
    monkeypatch.setattr(socket.socket, "connect_ex", sin_red)
    monkeypatch.setattr(socket, "create_connection", sin_red)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, token = crear_usuario(db)
    conv = conversar(cliente, token)
    for texto in ("Busco una moto", f"¿Qué garantías tiene la {rifa.codigo}?", f"Quiero el 0427 de la {rifa.codigo}"):
        assert preguntar(cliente, token, conv, texto).status_code == 200
    assert intentos == []


def test_en_produccion_el_simulado_no_arranca_y_claude_no_cae_al_simulado(monkeypatch: Any) -> None:
    monkeypatch.setattr(config_asistente, "obtener_settings", lambda: _Produccion())
    monkeypatch.delenv("CLOVER_ASISTENTE_PROVEEDOR", raising=False)
    config_asistente.ajustes.cache_clear()
    try:
        # Sin configuración: la API no arranca (al_iniciar lee los ajustes), con un mensaje claro.
        with pytest.raises(ValueError, match="no se permite en producción"):
            registro._al_iniciar()
        # Con `claude`: el proveedor activo es Claude (nunca el simulado); sin el paquete instalado, 503 claro.
        monkeypatch.setenv("CLOVER_ASISTENTE_PROVEEDOR", "claude")
        config_asistente.ajustes.cache_clear()
        activo = proveedores.proveedor_activo()
        assert isinstance(activo, proveedores.ProveedorClaude)
        monkeypatch.setitem(sys.modules, "anthropic", None)  # como si el paquete no estuviera instalado
        with pytest.raises(Exception) as e:
            activo._cliente_sdk()
        assert getattr(e.value, "codigo", "") == "ASISTENTE_NO_DISPONIBLE"
    finally:
        config_asistente.ajustes.cache_clear()


# ---- 2. Propósito de archivo `video_contenido` ------------------------------------------------------------------


def test_video_contenido_conserva_el_limite_de_social_contenido(cliente: Any, db: Any, se_oye: Any) -> None:
    assert tipos.LIMITES_POR_PROPOSITO["video_contenido"] == adaptador_video.LIMITE_VIDEO
    assert tipos.LIMITES_POR_PROPOSITO["video_contenido"].tamano_maximo == 200 * tipos.MB
    registro._al_iniciar()  # idempotente: volver a iniciar el asistente no lo toca
    assert tipos.LIMITES_POR_PROPOSITO["video_contenido"].tamano_maximo == 200 * tipos.MB
    with pytest.raises(ValueError):
        tipos.registrar_proposito("video_contenido", tipos.VIDEO)  # lo que hacía el asistente: ya no se puede
    # El asistente sí usa los videos de R20 para los subtítulos de R27.
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo, "video": "nuevo"})
    ref = subir(cliente, token, MP4, "video_contenido", "video-r20.mp4")
    se_oye("Esta es la moto que rifamos.")
    m = preguntar(cliente, token, conv, "Hazle subtítulos", [ref]).json()
    assert bloques(m, "subtitulos"), m


# ---- 3. Interfaces: riesgo_rifas (A4) y mensajería real (R28) ---------------------------------------------------


def test_riesgo_rifas_cumple_la_interfaz_y_a4_la_muestra(cliente: Any, db: Any) -> None:
    impl = interfaces.obtener("riesgo_rifas")
    assert isinstance(impl, RiesgoRifas) and not interfaces.es_sustituto("riesgo_rifas")
    assert _firma(impl.sugerencia) == _firma(interfaces.RiesgoRifas.sugerencia)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    _, t_admin = crear_admin(db)
    r = cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(t_admin))
    assert r.status_code == 200, r.text
    sug = r.json()["sugerencia"]
    assert sug is not None, "A4 debe traer la sugerencia del asistente"
    assert {"accion", "motivo", "confianza", "senales", "modelo", "cuando"} <= set(sug)
    assert 0 <= sug["confianza"] <= 100 and sug["modelo"] == "Señal de riesgo (reglas) v1"
    assert impl.sugerencia(db, "RF-99999") is None


@pytest.mark.mensajeria_real
def test_respuesta_automatica_por_la_mensajeria_real(cliente: Any, db: Any) -> None:
    assert not interfaces.es_sustituto("mensajeria")
    rifador, t_rif = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, t_laura = crear_usuario(db)
    vender(db, rifa, [427], laura)
    r = cliente.put(
        f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas",
        json={"activa": True, "modo": "al_instante", "temas": ["fecha", "precio"]},
        headers=cabeceras(t_rif),
    )
    assert r.status_code == 200, r.text
    conv = cliente.post("/conversaciones", json={"rifa_codigo": rifa.codigo}, headers=cabeceras(t_laura))
    assert conv.status_code in (200, 201), conv.text
    conv_id = conv.json()["id"]
    r = cliente.post(
        f"/conversaciones/{conv_id}/mensajes", json={"texto": "¿Cuánto vale el boleto?"}, headers=cabeceras(t_laura)
    )
    assert r.status_code == 201, r.text
    db.expire_all()
    reg = db.scalar(select(RegistroAutomatico).where(RegistroAutomatico.rifa_id == rifa.id))
    assert reg is not None and reg.estado == EstadoRegistro.RESPONDIDA and reg.enviado_ref, reg
    # La respuesta está en el chat real, marcada y en nombre del rifador; la ve Laura.
    hilo = cliente.get(f"/conversaciones/{conv_id}/mensajes", headers=cabeceras(t_laura))
    assert hilo.status_code == 200, hilo.text
    cuerpo = hilo.json()
    items = cuerpo["items"] if isinstance(cuerpo, dict) else cuerpo
    auto = [m for m in items if str(m.get("id")) == reg.enviado_ref]
    assert auto and auto[0]["texto"].startswith("Cada boleto cuesta $ 80.000.")
    assert "Respuesta automática" in str(auto[0])
    # R23 lee el hilo por la mensajería real.
    s = cliente.post(
        "/asistente/sugerencias-respuesta",
        json={"rifa_codigo": rifa.codigo, "conversacion_id": conv_id},
        headers=cabeceras(t_rif),
    )
    assert s.status_code == 200, s.text
    assert s.json()["fuente"] == "mensajeria"


# ---- 4. Compra guiada con los controles reales -----------------------------------------------------------------


def _ingresar(cliente: Any, correo: str) -> str:
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": correo}).status_code in (200, 201, 202)
    buzon = cliente.get("/ensayo/buzon", params={"destino": correo, "canal": "correo"}).json()
    codigo = re.search(r"\b(\d{6})\b", buzon[0]["cuerpo"]).group(1)
    r = cliente.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": correo, "codigo": codigo, "app": "compradores"}
    )
    assert r.status_code in (200, 201), r.text
    return r.json()["token"]


def _proponer(cliente: Any, token: str, codigo: str, numero: str) -> dict[str, Any]:
    conv = conversar(cliente, token)
    r = preguntar(cliente, token, conv, f"Quiero el {numero} de la {codigo}")
    assert r.status_code == 200, r.text
    return r.json()


def _accion(m: dict[str, Any]) -> str:
    [b] = bloques(m, "resumen_compra")
    return b["accion_id"]


def test_compra_guiada_respeta_los_controles_reales_de_la_compra_normal(cliente: Any, db: Any) -> None:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = crear_usuario(db, correo="laura.guiada@ejemplo.com", documento="1000004821")
    token = _ingresar(cliente, laura.correo)
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")

    # Registro del jugador (jugadores.exigir_para_comprar): sin registro no hay resumen.
    datos = db.get(DatosJugador, laura.id)
    confirmado = datos.confirmado_en
    datos.confirmado_en = reloj.ahora() - timedelta(days=400)
    db.commit()
    m = _proponer(cliente, token, rifa.codigo, "0101")
    assert not bloques(m, "resumen_compra") and bloques(m, "completar_registro")
    datos = db.get(DatosJugador, laura.id)
    datos.confirmado_en = confirmado
    db.commit()

    # Ubicación (jugadores.validar_ubicacion / registrar_ubicacion): la misma fila que una reserva normal.
    r = cliente.post(
        f"/asistente/acciones/{_accion(_proponer(cliente, token, rifa.codigo, '0102'))}/confirmacion",
        json={"confirmo": True, "ubicacion": MEDELLIN},
        headers=cabeceras(token),
    )
    assert r.status_code == 200, r.text
    db.expire_all()
    ub = db.scalar(select(UbicacionCompra).where(UbicacionCompra.reserva_id == r.json()["reserva"]["id"]))
    assert ub is not None and ub.etapa == "reserva" and ub.sin_ubicacion is False
    assert _reservas(db) == 1

    # Sesión única: una propuesta hecha con la sesión vieja no se confirma con ella.
    accion = _accion(_proponer(cliente, token, rifa.codigo, "0103"))
    nuevo = _ingresar(cliente, laura.correo)
    r = confirmar(cliente, token, accion)
    assert r.status_code == 401 and r.json()["error"]["codigo"] == "SESION_REEMPLAZADA"
    token = nuevo
    accion = _accion(_proponer(cliente, token, rifa.codigo, "0104"))

    # Bloqueo de A9 (soporte_control real): ni conversa ni confirma; levantado, sí.
    r = cliente.post(
        f"/admin/usuarios/{laura.codigo}/bloqueo",
        json={"motivo_codigo": "suplantacion", "motivo_detalle": "Documento de otra persona"},
        headers=cabeceras(t_op),
    )
    assert r.status_code == 201, r.text
    for r in (confirmar(cliente, token, accion), cliente.get("/asistente/conversaciones", headers=cabeceras(token))):
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_BLOQUEADA_POR_REVISION"
    assert _reservas(db) == 1
    r = cliente.post(
        f"/admin/usuarios/{laura.codigo}/bloqueo/levantamiento",
        json={"motivo_codigo": "bloqueo_por_error", "motivo_detalle": "Se confirmó su identidad"},
        headers=cabeceras(t_op),
    )
    assert r.status_code in (200, 201), r.text

    # Suspensión de A15 (social_mensajes real): entra y conversa, pero no hay resumen ni reserva, igual que en C4.
    db.add(
        Sancion(
            usuario_id=laura.id,
            tipo="suspension",
            estado="vigente",
            dias=7,
            desde=reloj.ahora(),
            hasta=reloj.ahora() + timedelta(days=7),
            motivo_codigo="estafa",
            detalle_usuario="Prueba de integración del asistente.",
        )
    )
    db.commit()
    assert interfaces.obtener("sanciones").vigente(db, laura.id)["tipo"] == "suspension"
    normal = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [105]}, headers=cabeceras(token))
    assert normal.status_code == 403 and normal.json()["error"]["codigo"] == "CUENTA_SUSPENDIDA"
    m = _proponer(cliente, token, rifa.codigo, "0105")
    assert not bloques(m, "resumen_compra"), m
    assert "suspendida" in m["texto"]
    r = confirmar(cliente, token, accion)  # la propuesta de antes de la sanción tampoco reserva
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_SUSPENDIDA"
    assert _reservas(db) == 1


def test_la_llave_enciende_a_claude_y_llega_al_cliente(monkeypatch):
    """Con la llave en `.env` basta: responde Claude y el SDK la recibe. Vacía, sigue el simulado."""
    from app.modulos.asistente.config import AjustesAsistente, NombreProveedor
    from app.modulos.asistente.proveedores import ProveedorClaude

    monkeypatch.delenv("CLOVER_ASISTENTE_PROVEEDOR", raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", " ")
    assert AjustesAsistente(_env_file=None).proveedor == NombreProveedor.SIMULADO
    monkeypatch.setenv("ANTHROPIC_API_KEY", "llave-inventada")
    con_llave = AjustesAsistente(_env_file=None)
    assert con_llave.proveedor == NombreProveedor.CLAUDE
    assert "llave-inventada" not in repr(con_llave)
    monkeypatch.setattr("app.modulos.asistente.proveedores.ajustes", lambda: con_llave)
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    assert ProveedorClaude()._cliente_sdk().api_key == "llave-inventada"
    # Decirlo de forma explícita manda.
    monkeypatch.setenv("ANTHROPIC_API_KEY", "llave-inventada")
    monkeypatch.setenv("CLOVER_ASISTENTE_PROVEEDOR", "simulado")
    assert AjustesAsistente(_env_file=None).proveedor == NombreProveedor.SIMULADO
