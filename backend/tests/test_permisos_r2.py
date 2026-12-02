"""A11 · Permisos del panel en el servidor: matriz, solo lectura del fiscalizador y SIN_PERMISO por rol."""

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.core.errores import instalar_manejadores
from app.modulos.acceso.dependencias import requiere_permiso
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.acceso.panel import fijar_contrasena
from app.modulos.acceso.permisos_base import PERMISOS_POR_ROL
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_rifador, crear_usuario

PEDIDO_CONFIG = {
    "accion": "configuracion.cambiar_parametro",
    "objeto_id": "comision_plataforma_pb",
    "motivo_codigo": "comite_producto",
    "motivo_detalle": "El comité de producto aprobó la tarifa nueva.",
    "datos": {"valor": 900},
}


def _app_de_prueba() -> FastAPI:
    """Una ruta de escritura protegida con el permiso de A3 (las rutas reales las cambia el integrador)."""
    app = FastAPI()
    instalar_manejadores(app)

    @app.post("/prueba/perfiles/{ident}/decision")
    def _decidir(ident: str, u: Usuario = Depends(requiere_permiso("perfiles.decidir"))) -> dict[str, str]:
        return {"ok": ident}

    @app.get("/prueba/perfiles")
    def _ver(u: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True))) -> dict[str, str]:
        return {"ok": "si"}

    return app


def test_matriz_de_permisos_coincide_con_permisos_base(cliente, db):
    _, token = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    r = cliente.get("/admin/permisos", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    from app.core import modulos

    # La matriz es la del núcleo MÁS los permisos nuevos que declaran los módulos de extensión activos.
    sumados = {rol: set(p) for rol, p in PERMISOS_POR_ROL.items()}
    for m in modulos.activos():
        for rol, lista in m.permisos.items():
            sumados.setdefault(rol, set()).update(lista)
    esperado = {rol: sorted(p) for rol, p in sumados.items()}
    assert {rol: sorted(p) for rol, p in cuerpo["matriz"].items()} == esperado
    assert set(cuerpo["roles"]) == set(sumados)
    assert set(cuerpo["solo_lectura"]) == {"fiscalizacion", "fiscalizador"}
    assert "configuracion.aprobar" in cuerpo["permisos"]


def test_usuario_publico_trae_permisos_y_solo_lectura(cliente, db):
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,))
    _, t_fiscal = crear_fiscalizador(db)
    _, t_comprador = crear_usuario(db)
    yo = cliente.get("/usuarios/yo", headers=cabeceras(t_op)).json()
    assert yo["solo_lectura"] is False
    from app.core import modulos

    de_modulos = {p for m in modulos.activos() for p in m.permisos.get("operaciones", [])}
    assert set(PERMISOS_POR_ROL["operaciones"]) | de_modulos == set(yo["permisos"])
    fiscal = cliente.get("/usuarios/yo", headers=cabeceras(t_fiscal)).json()
    assert fiscal["solo_lectura"] is True
    extra_fiscal = {
        p for m in modulos.activos() for r in ("fiscalizacion", "fiscalizador") for p in m.permisos.get(r, [])
    }
    assert set(fiscal["permisos"]) == {"fiscalizacion.exportar", "fiscalizacion.ver"} | extra_fiscal
    comprador = cliente.get("/usuarios/yo", headers=cabeceras(t_comprador)).json()
    assert comprador["permisos"] == [] and comprador["solo_lectura"] is False


def test_fiscalizador_lee_pero_toda_escritura_es_solo_lectura(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    _, t_super = crear_usuario(db, (Rol.SUPERADMINISTRADOR,), "Daniel", "Cárdenas")
    pedido = cliente.post("/admin/aprobaciones", headers=cabeceras(t_super), json=PEDIDO_CONFIG).json()
    for crear in (crear_fiscalizador, lambda d: crear_usuario(d, (Rol.FISCALIZACION,), "Fiscal", "Dos")):
        _, t = crear(db)
        h = cabeceras(t)
        # Lee: colas viejas y nuevas, bitácora, pendientes y aprobaciones.
        for ruta in (
            "/admin/rifas",
            f"/admin/rifas/{rifa.codigo}",
            "/admin/pendientes",
            "/admin/bitacora",
            "/admin/bitacora/eventos",
            "/admin/aprobaciones",
            "/admin/motivos?lista=configuracion",
            "/admin/permisos",
            "/admin/equipo",
        ):
            assert cliente.get(ruta, headers=h).status_code == 200, ruta
        # Toda escritura: 403 SOLO_LECTURA, con el mensaje para la persona.
        escrituras = [
            cliente.post(f"/admin/rifas/{rifa.codigo}/decision", headers=h, json={"decision": "aprobar"}),
            cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h),
            cliente.put("/ensayo/reloj", headers=h, json={"reiniciar": True}),
            cliente.post("/admin/aprobaciones", headers=h, json=PEDIDO_CONFIG),
            cliente.post(f"/admin/aprobaciones/{pedido['id']}/aprobacion", headers=h, json={}),
            cliente.post(
                f"/admin/aprobaciones/{pedido['id']}/rechazo",
                headers=h,
                json={"motivo_detalle": "No corresponde a la autoridad."},
            ),
            cliente.post(f"/admin/aprobaciones/{pedido['id']}/cancelacion", headers=h),
        ]
        for r in escrituras:
            assert r.status_code == 403, r.text
            assert r.json()["error"]["codigo"] == "SOLO_LECTURA"
            assert r.json()["error"]["mensaje"] == "Tu rol es de solo lectura: no puedes cambiar nada."


def test_rol_sin_permiso_recibe_sin_permiso(db):
    app = _app_de_prueba()
    _, t_mod = crear_usuario(db, (Rol.MODERACION,), "Santiago", "Mejía")
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    _, t_fiscal = crear_fiscalizador(db)
    with TestClient(app) as c:
        r = c.post("/prueba/perfiles/VR-1/decision", headers=cabeceras(t_mod))
        assert r.status_code == 403
        assert r.json()["error"]["codigo"] == "SIN_PERMISO"
        assert r.json()["error"]["detalles"]["permiso"] == "perfiles.decidir"
        assert c.post("/prueba/perfiles/VR-1/decision", headers=cabeceras(t_op)).status_code == 200
        # Moderación tampoco ve la cola de perfiles; la autoridad sí (fiscalizacion.ver en rutas de lectura).
        assert c.get("/prueba/perfiles", headers=cabeceras(t_mod)).json()["error"]["codigo"] == "SIN_PERMISO"
        assert c.get("/prueba/perfiles", headers=cabeceras(t_fiscal)).status_code == 200
        r = c.post("/prueba/perfiles/VR-1/decision", headers=cabeceras(t_fiscal))
        assert r.json()["error"]["codigo"] == "SOLO_LECTURA"


def test_sin_permiso_en_rutas_reales(cliente, db):
    _, t_mod = crear_usuario(db, (Rol.MODERACION,), "Santiago", "Mejía")
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,))
    _, t_comprador = crear_usuario(db)
    r = cliente.post("/admin/aprobaciones", headers=cabeceras(t_mod), json=PEDIDO_CONFIG)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"
    assert r.json()["error"]["detalles"]["permiso"] == "configuracion.proponer"
    # Operaciones no exporta la bitácora (no tiene bitacora.exportar).
    r = cliente.post("/admin/bitacora/exportaciones", headers=cabeceras(t_op), json={})
    assert r.status_code == 403 and r.json()["error"]["detalles"]["permiso"] == "bitacora.exportar"
    # Un comprador no entra a nada del panel.
    for ruta in ("/admin/pendientes", "/admin/permisos", "/admin/bitacora/eventos", "/admin/aprobaciones"):
        r = cliente.get(ruta, headers=cabeceras(t_comprador))
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO", ruta
    assert cliente.get("/admin/pendientes").status_code == 401


def test_rutas_del_panel_siguen_la_matriz_de_a11(cliente, db):
    """Fase 2: cada ruta pide su permiso. Quien tiene `rifas.ver` (o `fiscalizacion.ver`, en lectura) ve A4;
    finanzas y moderación no. El reloj de ensayo pide `ensayo.reloj` (operaciones y superadministrador)."""
    rifador, _ = crear_rifador(db)
    crear_rifa(db, rifador, estado="en_revision")
    for rol in (Rol.OPERACIONES, Rol.CUMPLIMIENTO, Rol.SUPERADMINISTRADOR, Rol.FISCALIZACION, Rol.ADMINISTRADOR):
        _, t = crear_usuario(db, (rol,))
        assert cliente.get("/admin/rifas", headers=cabeceras(t)).status_code == 200, rol
    for rol in (Rol.FINANZAS, Rol.MODERACION):
        _, t = crear_usuario(db, (rol,))
        r = cliente.get("/admin/rifas", headers=cabeceras(t))
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO", rol
    _, t_fin = crear_usuario(db, (Rol.FINANZAS,))
    assert cliente.put("/ensayo/reloj", headers=cabeceras(t_fin), json={"reiniciar": True}).status_code == 403
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,))
    assert cliente.put("/ensayo/reloj", headers=cabeceras(t_op), json={"reiniciar": True}).status_code == 200


def test_equipo_del_panel(cliente, db):
    andrea, t = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez", correo="andrea.gomez@clover.example")
    andrea.usuario_panel = "agomez"
    db.commit()
    fijar_contrasena(db, andrea, "clave-de-ensayo-larga")
    crear_usuario(db, (Rol.FINANZAS,), "Camila", "Ríos")
    crear_usuario(db)  # comprador: no es del equipo
    r = cliente.get("/admin/equipo", headers=cabeceras(t))
    assert r.status_code == 200, r.text
    por_nombre = {p["nombre"]: p for p in r.json()}
    assert set(por_nombre) == {"Andrea Gómez", "Camila Ríos"}
    assert por_nombre["Andrea Gómez"]["usuario_panel"] == "agomez"
    assert por_nombre["Andrea Gómez"]["clave"] == "agomez"
    assert por_nombre["Andrea Gómez"]["roles"] == ["operaciones"]
    assert por_nombre["Andrea Gómez"]["segundo_factor"] == "activo"
    assert por_nombre["Camila Ríos"]["segundo_factor"] == "inactivo"
    assert "contrasena" not in r.text
