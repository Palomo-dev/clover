"""Integración de social_mensajes con el núcleo y con social_contenido (la agrega la integradora, 01/12/2026).

- `sanciones` y `mensajeria` cumplen la interfaz de `app/core/proveedores.py` y dejan de ser el sustituto.
- Las sanciones rigen fuera del chat (pedido 1): suspendido desde A14 no compra; expulsado no entra ni usa su sesión,
  salvo para ver su sanción y apelarla; el tiempo real lo cierra con 4403.
- «Bloquear también» de C29 bloquea en el servidor con `relaciones.bloquear` real (pedido 2).
- A14 recibe reportes de `video`, `pregunta` y `perfil`, que registra social_contenido.
"""

import inspect
from typing import Any

import pytest

from app.core import proveedores
from app.modulos.social_contenido.relaciones import RelacionesClover
from app.modulos.social_mensajes.sanciones import ProveedorSanciones
from app.modulos.social_mensajes.servicio import ProveedorMensajeria
from tests.fabricas import crear_rifa, crear_rifador
from tests.social_contenido.ayudas import rifa_en_venta, video_directo
from tests.social_mensajes.ayudas import abrir, comprador, enviar, h
from tests.social_mensajes.test_sanciones import _escena, _sancionar


def _firma(fn: Any) -> list[str]:
    return [p for p in inspect.signature(fn).parameters if p != "self"]


def _metodos(protocolo: type) -> set[str]:
    return {n for n, v in vars(protocolo).items() if callable(v) and not n.startswith("_")}


def test_sanciones_y_mensajeria_cumplen_la_interfaz_y_reemplazan_al_sustituto(cliente: Any) -> None:
    for nombre, protocolo, clase in (
        ("sanciones", proveedores.Sanciones, ProveedorSanciones),
        ("mensajeria", proveedores.Mensajeria, ProveedorMensajeria),
    ):
        impl = proveedores.obtener(nombre)
        assert isinstance(impl, clase) and not proveedores.es_sustituto(nombre), nombre
        for metodo in _metodos(protocolo):
            assert _firma(getattr(impl, metodo)) == _firma(getattr(protocolo, metodo)), (nombre, metodo)
    # `relaciones.bloquear` (nuevo en la interfaz) también cumple la firma; el sustituto no bloquea y lo dice.
    assert _firma(RelacionesClover.bloquear) == _firma(proveedores.Relaciones.bloquear)
    assert proveedores.RelacionesSustituto().bloquear(None, None, None) is False  # type: ignore[arg-type]
    assert {"mensaje", "conversacion", "grupo", "canal", "video", "pregunta", "perfil"} <= set(
        proveedores.tipos_reportables()
    )


def test_suspendido_desde_a14_no_compra_pero_entra(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    assert _sancionar(cliente, e, "suspension", 7).status_code == 200
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [5]}, headers=h(e["t_juan"]))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_SUSPENDIDA", r.text
    assert r.json()["error"]["detalles"]["hasta"] and "suspendida hasta el" in r.json()["error"]["mensaje"]
    # Sigue entrando y leyendo.
    assert cliente.get("/usuarios/yo", headers=h(e["t_juan"])).status_code == 200
    assert cliente.get("/mensajes/bandeja", headers=h(e["t_juan"])).status_code == 200


def test_expulsado_no_entra_pero_ve_y_apela_su_sancion(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "expulsion").json()["sancion"]
    # Por aprobar = suspensión preventiva: todavía entra.
    assert cliente.get("/usuarios/yo", headers=h(e["t_juan"])).status_code == 200
    r = cliente.post(f"/admin/sanciones/{s['codigo']}/segunda-aprobacion", json={}, headers=h(e["t_santiago"]))
    assert r.status_code == 200, r.text
    r = cliente.get("/usuarios/yo", headers=h(e["t_juan"]))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_EXPULSADA"
    r = cliente.post("/acceso/codigos", json={"canal": "correo", "destino": e["juan"].correo})
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_EXPULSADA"
    # Tiempo real: 4403, no 4401.
    with cliente.websocket_connect("/mensajes/tiempo-real") as ws:
        ws.send_json({"tipo": "autenticar", "token": e["t_juan"]})
        assert ws.receive_json()["codigo"] == "CUENTA_EXPULSADA"
    r = cliente.get("/mensajes/eventos", headers=h(e["t_juan"]))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_EXPULSADA"
    # Única excepción: ver su sanción y apelarla con la sesión que tenía abierta.
    mias = cliente.get("/cuenta/sanciones", headers=h(e["t_juan"]))
    assert mias.status_code == 200 and mias.json()["vigente"]["tipo"] == "expulsion"
    texto = "No estaba vendiendo por fuera; era una broma con mi amiga y no pedí pago a nadie."
    r = cliente.post(f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": texto}, headers=h(e["t_juan"]))
    assert r.status_code == 201, r.text


@pytest.mark.relaciones_reales
def test_reportar_con_bloquear_tambien_bloquea_en_el_servidor(cliente: Any, db: Any) -> None:
    rel = proveedores.obtener("relaciones")
    assert isinstance(rel, RelacionesClover)
    laura, t_laura = comprador(db, "laura.r")
    juan, t_juan = comprador(db, "juanca88", "Juan Carlos", "Pineda")
    # Con el proveedor real, un comprador solo recibe de quien sigue: Laura sigue a Juan.
    assert cliente.put(f"/seguimientos/{juan.codigo}", headers=h(t_laura)).status_code in (200, 201, 204)
    conv = abrir(cliente, t_juan, usuario_id=str(laura.id))
    malo = enviar(cliente, t_juan, conv["id"], "Te vendo boletos más baratos por fuera").json()
    r = cliente.post(
        "/reportes",
        json={"objeto_tipo": "mensaje", "objeto_id": malo["id"], "motivo_codigo": "pago_por_fuera", "bloquear": True},
        headers=h(t_laura),
    )
    assert r.status_code == 201, r.text
    assert r.json()["bloqueo_aplicado"] is True and "bloquear_con" not in r.json()
    db.expire_all()
    assert rel.esta_bloqueado(db, laura.id, juan.id) and rel.esta_bloqueado(db, juan.id, laura.id)
    assert rel.puede_escribir(db, juan.id, laura.id) is False and rel.sigue_a(db, laura.id, juan.id) is False
    # Ya no se escriben, en ninguna dirección.
    assert enviar(cliente, t_juan, conv["id"], "¿Hola?").status_code == 403
    assert enviar(cliente, t_laura, conv["id"], "Hola").status_code == 403
    # Queda en la lista de bloqueos de Laura (C23) y se puede deshacer allá.
    assert cliente.delete(f"/bloqueos/{juan.codigo}", headers=h(t_laura)).status_code == 200


def test_a14_recibe_reportes_de_video_pregunta_y_perfil(cliente: Any, db: Any) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    video = video_directo(db, rifa)
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m", "Andrés", "Mejía")
    pregunta = cliente.post(
        f"/rifas/{rifa.codigo}/preguntas",
        json={"texto": "¿La moto se entrega matriculada o hay que pagar la matrícula aparte?"},
        headers=h(t_andres),
    )
    assert pregunta.status_code == 201, pregunta.text
    for tipo, objeto_id, motivo in (
        ("video", video.codigo, "video_no_coincide"),
        ("pregunta", pregunta.json()["codigo"], "spam"),
        ("perfil", rifador.codigo, "enganoso"),
    ):
        r = cliente.post(
            "/reportes", json={"objeto_tipo": tipo, "objeto_id": objeto_id, "motivo_codigo": motivo}, headers=h(t_laura)
        )
        assert r.status_code == 201, (tipo, r.text)
    _, t_andrea = comprador(db, "x")  # sin permiso del panel
    assert cliente.get("/admin/reportes", headers=h(t_andrea)).status_code == 403
    from app.modulos.acceso.modelos import Rol
    from tests.social_mensajes.ayudas import equipo

    _, t_op = equipo(db, Rol.OPERACIONES, "Andrea", "Gómez")
    cola = cliente.get("/admin/reportes", headers=h(t_op)).json()
    tipos = {i["objeto_tipo"] for i in cola["items"]}
    assert {"video", "pregunta", "perfil"} <= tipos, cola
    assert laura and andres and t_rif


def test_mensaje_filtrado_abre_alerta_de_contacto_en_a9(cliente: Any, db: Any) -> None:
    """Pedido 4: soporte_control escucha «mensaje.filtrado» y abre la alerta «contacto_fuera» de A9."""
    from sqlalchemy import select

    from app.modulos.soporte_control.modelos import SopAlerta

    laura, _t_laura = comprador(db, "laura.r")
    _juan, t_juan = comprador(db, "juanca88", "Juan Carlos", "Pineda")
    conv = abrir(cliente, t_juan, usuario_id=str(laura.id))
    assert enviar(cliente, t_juan, conv["id"], "Escríbeme al 300 123 4512").status_code == 201
    assert enviar(cliente, t_juan, conv["id"], "¿Viste la moto?").status_code == 201
    alertas = db.scalars(select(SopAlerta).where(SopAlerta.regla == "contacto_fuera")).all()
    assert len(alertas) == 1 and alertas[0].evidencia["tipo"] == "telefono"
    assert "3001234512" not in str(alertas[0].evidencia)  # el evento no lleva texto
