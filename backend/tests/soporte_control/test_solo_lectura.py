"""El fiscalizador nunca escribe: recibe 403 SOLO_LECTURA en CADA ruta de escritura nueva del módulo.

Las rutas se recorren del propio router (si alguien agrega una, entra sola a esta prueba). Las únicas rutas POST
que la autoridad sí usa son las de exportar: no cambian datos del negocio, y dejan registro.
"""

import re

from sqlalchemy import func, select

from app.modulos.soporte_control import rutas_app, rutas_fiscalizacion, rutas_panel
from app.modulos.soporte_control.modelos import SopAlerta, SopBloqueo, SopCambioConfig, SopCaso, SopMensajeCaso
from tests.fabricas import cabeceras, crear_fiscalizador
from tests.soporte_control.ayudas import RECLAMO, comprador, equipo

ESCRITURAS = {"POST", "PUT", "PATCH", "DELETE"}
SOLO_EXPORTAR = {"/fiscalizacion/exportaciones"}


def _rutas_de_escritura() -> list[tuple[str, str]]:
    salida = []
    for router in (rutas_app.router, rutas_panel.router, rutas_fiscalizacion.router):
        for r in router.routes:
            for metodo in r.methods & ESCRITURAS:
                if r.path not in SOLO_EXPORTAR:
                    salida.append((metodo, r.path))
    return salida


def test_hay_rutas_de_escritura_para_recorrer() -> None:
    rutas = _rutas_de_escritura()
    assert len(rutas) == 16  # 6 de las apps y 10 del panel
    assert ("POST", "/admin/configuracion/cambios") in rutas
    assert ("POST", "/admin/usuarios/{codigo}/bloqueo") in rutas
    assert ("POST", "/cuenta/reclamos") in rutas


def test_el_fiscalizador_recibe_solo_lectura_en_cada_escritura(cliente, db) -> None:  # type: ignore[no-untyped-def]
    # Datos reales para que, si el permiso fallara, la escritura sí tuviera sobre qué actuar.
    u, h = comprador(db)
    numero = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h).json()["numero"]
    codigo = db.scalar(select(SopCaso.codigo))
    _, token = crear_fiscalizador(db)
    hf = cabeceras(token)
    antes = {
        m.__name__: db.scalar(select(func.count()).select_from(m))
        for m in (SopCaso, SopMensajeCaso, SopAlerta, SopBloqueo, SopCambioConfig)
    }
    cuerpos = {
        "/admin/configuracion/cambios": {
            "seccion": "parametro",
            "objeto": "pasarela_pb",
            "cambio": {"valor": 1},
            "motivo_codigo": "otro",
            "motivo_detalle": "x" * 30,
        },
        "/admin/usuarios/{codigo}/bloqueo": {"motivo_codigo": "suplantacion", "motivo_detalle": "x" * 30},
    }
    revisadas = 0
    for metodo, ruta in _rutas_de_escritura():
        url = ruta.replace("{numero}", numero).replace("{codigo}", u.codigo if "usuarios" in ruta else codigo)
        assert not re.search(r"{\w+}", url), url
        r = cliente.request(metodo, url, json=cuerpos.get(ruta, {"texto": "hola", "decision": "descartar"}), headers=hf)
        assert r.status_code == 403, (metodo, url, r.status_code, r.text)
        assert r.json()["error"]["codigo"] == "SOLO_LECTURA", (metodo, url, r.text)
        revisadas += 1
    assert revisadas == len(_rutas_de_escritura())
    db.expire_all()
    despues = {
        m.__name__: db.scalar(select(func.count()).select_from(m))
        for m in (SopCaso, SopMensajeCaso, SopAlerta, SopBloqueo, SopCambioConfig)
    }
    assert despues == antes  # nada cambió


def test_el_fiscalizador_tampoco_aprueba_cambios_de_configuracion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, hsa = equipo(db, "superadministrador", "Daniel", "Cárdenas")
    r = cliente.post(
        "/admin/configuracion/cambios",
        json={
            "seccion": "parametro",
            "objeto": "pasarela_pb",
            "cambio": {"valor": 310},
            "motivo_codigo": "tarifa_proveedor",
            "motivo_detalle": "Comunicado de la pasarela.",
        },
        headers=hsa,
    )
    assert r.status_code == 201
    _, token = crear_fiscalizador(db)
    for paso in ("aprobacion", "rechazo", "cancelacion"):
        r2 = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/{paso}", json={}, headers=cabeceras(token))
        assert r2.status_code == 403 and r2.json()["error"]["codigo"] == "SOLO_LECTURA", paso
