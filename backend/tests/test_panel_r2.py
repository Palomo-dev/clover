"""Panel, segunda ronda: A1 (contraseña + segundo factor, bloqueo, inactividad), A2 (pendientes) y A10 (bitácora)."""

import csv
import hashlib
import io
import re
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Rol, Sesion, TipoSesion, Usuario
from app.modulos.acceso.panel import fijar_contrasena
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.rifadores.modelos import EstadoVerificacion, VerificacionIdentidad
from app.modulos.soporte_control.modelos import SopExportacion
from app.modulos.sorteos.modelos import Sorteo
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_rifador, crear_usuario, ir_a

CLAVE = "clave-de-ensayo-larga"


def _persona(db, roles=(Rol.OPERACIONES,), usuario_panel="agomez", correo="andrea.gomez@clover.example"):
    u, token = crear_usuario(db, roles, "Andrea", "Gómez", correo=correo)
    u.usuario_panel = usuario_panel
    db.commit()
    fijar_contrasena(db, u, CLAVE)
    return u, token


def _codigo(cliente, destino: str) -> str:
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": "correo"})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)


def _ingresar(cliente, usuario="agomez", contrasena=CLAVE, destino="andrea.gomez@clover.example") -> dict:
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": usuario, "contrasena": contrasena})
    assert r.status_code == 201, r.text
    paso1 = r.json()
    r = cliente.post(
        "/acceso/panel/segundo-factor", json={"intento": paso1["intento"], "codigo": _codigo(cliente, destino)}
    )
    assert r.status_code == 201, r.text
    return r.json()


def _eventos(db, accion: str | None = None) -> int:
    q = select(func.count()).select_from(EventoAuditoria)
    if accion:
        q = q.where(EventoAuditoria.accion == accion)
    return db.scalar(q)


# ---- A1 ------------------------------------------------------------------------------------------------


def test_contrasena_y_codigo_abren_sesion_del_panel(cliente, db):
    u, _ = _persona(db)
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": "AGomez", "contrasena": CLAVE})
    assert r.status_code == 201, r.text
    paso1 = r.json()
    assert paso1["destino"] == "a•••@clover.example"
    assert paso1["canal"] == "correo" and paso1["intentos_restantes"] == 3
    codigo = _codigo(cliente, "andrea.gomez@clover.example")
    malo = "000000" if codigo != "000000" else "111111"
    r = cliente.post("/acceso/panel/segundo-factor", json={"intento": paso1["intento"], "codigo": malo})
    assert r.status_code == 400 and r.json()["error"]["codigo"] == "CODIGO_INCORRECTO"
    assert r.json()["error"]["detalles"]["intentos_restantes"] == 2
    r = cliente.post("/acceso/panel/segundo-factor", json={"intento": paso1["intento"], "codigo": codigo})
    assert r.status_code == 201, r.text
    sesion = r.json()
    assert sesion["usuario"]["usuario_panel"] == "agomez"
    assert "rifas.decidir" in sesion["usuario"]["permisos"]
    assert sesion["expira_inactividad"].endswith("-05:00")
    assert cliente.get("/usuarios/yo", headers=cabeceras(sesion["token"])).status_code == 200
    # El código ya se usó: no abre otra sesión.
    r = cliente.post("/acceso/panel/segundo-factor", json={"intento": paso1["intento"], "codigo": codigo})
    assert r.status_code == 400 and r.json()["error"]["codigo"] == "INTENTO_INEXISTENTE"
    db.expire_all()
    s = db.scalar(select(Sesion).where(Sesion.usuario_id == u.id, Sesion.tipo == TipoSesion.PANEL))
    assert s is not None and s.ultima_actividad is not None
    assert db.get(Usuario, u.id).ultimo_ingreso is not None
    # Ni la contraseña ni el código quedan en la bitácora.
    textos = " ".join(str(e.datos) for e in db.scalars(select(EventoAuditoria)))
    assert CLAVE not in textos and codigo not in textos
    assert _eventos(db, "panel.ingreso") == 1
    # También entra con el correo.
    assert _ingresar(cliente, usuario="andrea.gomez@clover.example")["token"]


def test_contrasena_mal_cinco_veces_bloquea_la_cuenta(cliente, db):
    _persona(db)
    for restantes in (4, 3, 2, 1):
        r = cliente.post("/acceso/panel/ingreso", json={"usuario": "agomez", "contrasena": "no-es-la-clave"})
        assert r.status_code == 401
        error = r.json()["error"]
        assert error["codigo"] == "CREDENCIALES_INVALIDAS"
        assert error["mensaje"] == "Usuario o contraseña incorrectos."
        assert error["detalles"]["intentos_restantes"] == restantes
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": "agomez", "contrasena": "no-es-la-clave"})
    assert r.status_code == 423 and r.json()["error"]["codigo"] == "CUENTA_BLOQUEADA"
    assert r.json()["error"]["detalles"]["bloqueado_hasta"]
    # Bloqueada: ni con la contraseña correcta.
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": "agomez", "contrasena": CLAVE})
    assert r.status_code == 423
    assert _eventos(db, "panel.cuenta_bloqueada") == 1
    # A los 30 minutos vuelve a entrar.
    ir_a(reloj.ahora() + timedelta(minutes=31))
    assert _ingresar(cliente)["token"]


def test_usuario_inexistente_recibe_el_mismo_error(cliente, db):
    _persona(db)
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": "nadie", "contrasena": CLAVE})
    assert r.status_code == 401
    assert r.json()["error"]["mensaje"] == "Usuario o contraseña incorrectos."
    # Un comprador con la misma «contraseña» tampoco entra al panel.
    _comprador, _ = crear_usuario(db, correo="laura@ejemplo.com")
    r = cliente.post("/acceso/panel/ingreso", json={"usuario": "laura@ejemplo.com", "contrasena": CLAVE})
    assert r.status_code == 401 and r.json()["error"]["codigo"] == "CREDENCIALES_INVALIDAS"


def test_fijar_contrasena_exige_largo_minimo(db):
    u, _ = crear_usuario(db, (Rol.OPERACIONES,))
    with pytest.raises(ErrorClover) as e:
        fijar_contrasena(db, u, "corta")
    assert e.value.codigo == "CONTRASENA_CORTA" and e.value.estado_http == 422
    assert db.get(Usuario, u.id).contrasena_huella is None


def test_cierre_por_inactividad(cliente, db):
    _persona(db)
    inicio = reloj.ahora()
    h = cabeceras(_ingresar(cliente)["token"])
    # Cada petición renueva la actividad.
    ir_a(inicio + timedelta(minutes=10))
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    ir_a(inicio + timedelta(minutes=24))
    assert cliente.get("/admin/pendientes", headers=h).status_code == 200
    # 16 minutos sin actividad: la sesión se cierra.
    ir_a(inicio + timedelta(minutes=40))
    r = cliente.get("/usuarios/yo", headers=h)
    assert r.status_code == 401
    assert r.json()["error"]["codigo"] == "NO_AUTENTICADO"
    assert r.json()["error"]["detalles"]["motivo"] == "inactividad"
    # Las sesiones de las apps no se cierran por inactividad.
    _, t_app = crear_usuario(db)
    ir_a(inicio + timedelta(hours=5))
    assert cliente.get("/usuarios/yo", headers=cabeceras(t_app)).status_code == 200


def test_ingreso_con_codigo_del_panel_sigue_en_ensayo(cliente, db):
    u, _ = _persona(db)
    destino = "andrea.gomez@clover.example"
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": destino}).status_code == 201
    r = cliente.post(
        "/acceso/sesiones",
        json={"canal": "correo", "destino": destino, "codigo": _codigo(cliente, destino), "app": "panel"},
    )
    assert r.status_code == 201, r.text
    db.expire_all()
    tipos = set(db.scalars(select(Sesion.tipo).where(Sesion.usuario_id == u.id)))
    assert tipos == {TipoSesion.APP, TipoSesion.PANEL_CODIGO}  # la de la fábrica y la del panel
    # También se cierra por inactividad.
    h = cabeceras(r.json()["token"])
    ir_a(reloj.ahora() + timedelta(minutes=16))
    assert cliente.get("/usuarios/yo", headers=h).json()["error"]["detalles"]["motivo"] == "inactividad"


def test_ingreso_con_codigo_del_panel_no_existe_en_produccion(cliente, db, monkeypatch):
    _persona(db)
    destino = "andrea.gomez@clover.example"
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": destino}).status_code == 201
    codigo = _codigo(cliente, destino)
    monkeypatch.setattr(obtener_settings(), "entorno", Entorno.PRODUCCION)
    r = cliente.post("/acceso/sesiones", json={"canal": "correo", "destino": destino, "codigo": codigo, "app": "panel"})
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "INGRESO_CON_CONTRASENA"


# ---- A2 · pendientes -----------------------------------------------------------------------------------


def test_pendientes_cuentan_las_colas_sin_escribir_en_la_bitacora(cliente, db):
    rifador, _ = crear_rifador(db)
    crear_rifa(db, rifador, estado="en_revision")
    crear_rifa(db, rifador, estado="en_revision", nombre="Moto 2")
    crear_rifa(db, rifador, estado="aprobada", nombre="Moto 3")
    en_venta = crear_rifa(db, rifador, estado="en_venta", nombre="Moto 4")
    ahora = reloj.ahora()
    db.add(
        VerificacionIdentidad(
            rifador_id=rifador.id,
            proveedor="simulado",
            referencia_proveedor="REF-1",
            biometria_autorizada=True,
            resultado="revision_manual",
            estado=EstadoVerificacion.EN_REVISION_MANUAL,
            enviada_en=ahora - timedelta(days=1),
            respuesta_estimada_en=ahora + timedelta(minutes=5),
        )
    )
    db.add(
        Sorteo(
            id=uuid.uuid4(),
            rifa_id=en_venta.id,
            intento=1,
            loteria_codigo="medellin",
            fecha_sorteo=ahora - timedelta(hours=2),
            cifras=3,
            estado="programado",
            duda="sin_lectura",
            duda_desde=ahora - timedelta(days=2),
        )
    )
    db.commit()
    _, t_op = crear_usuario(db, (Rol.OPERACIONES,))
    _, t_fiscal = crear_fiscalizador(db)
    antes = _eventos(db)
    r = cliente.get("/admin/pendientes", headers=cabeceras(t_op))
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["A3"]["pendientes"] == 1 and p["A3"]["vencen_hoy"] in (0, 1) and p["A3"]["vencidos"] == 0
    assert p["A3"]["mas_antiguo"] is not None
    assert p["A4"]["pendientes"] == 2 and p["A4"]["vencen_hoy"] is None and p["A4"]["mas_antiguo"]
    assert p["A5"]["pendientes"] == 1
    assert p["A6"]["pendientes"] == 1 and p["A6"]["vencidos"] == 1
    assert p["aprobaciones"]["pendientes"] == 0 and p["aprobaciones"]["mas_antiguo"] is None
    assert cliente.get("/admin/pendientes", headers=cabeceras(t_fiscal)).status_code == 200
    assert _eventos(db) == antes


# ---- A10 · bitácora -----------------------------------------------------------------------------------


def _sembrar_bitacora(db):
    andrea, _ = _persona(db)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    otra = crear_rifa(db, rifador, estado="en_revision", nombre="Otra moto")
    auditoria.registrar(db, "rifa.aprobada", "rifa", rifa.id, andrea, {})
    auditoria.registrar(db, "rifa.creada", "rifa", otra.codigo, rifador, {})
    auditoria.registrar(db, "reserva.asociada", "reserva", uuid.uuid4(), None, {"rifa": rifa.codigo})
    auditoria.registrar(db, "pago.creado", "pago", "PG-1", None, {"monto": 80_000})
    db.commit()
    return andrea, rifa, otra


def test_bitacora_paginada_con_nombres_y_codigo_de_rifa(cliente, db):
    _andrea, rifa, otra = _sembrar_bitacora(db)
    _, t = crear_usuario(db, (Rol.CUMPLIMIENTO,), "Valentina", "Ortiz")
    h = cabeceras(t)
    antes = _eventos(db)
    r = cliente.get("/admin/bitacora/eventos", params={"por_pagina": 2}, headers=h)
    assert r.status_code == 200, r.text
    pagina = r.json()
    assert pagina["total"] == antes and pagina["por_pagina"] == 2 and len(pagina["items"]) == 2
    assert pagina["items"][0]["id"] > pagina["items"][1]["id"]  # de la más reciente a la más antigua

    r = cliente.get("/admin/bitacora/eventos", params={"rifa_codigo": rifa.codigo}, headers=h).json()
    assert {e["accion"] for e in r["items"]} == {"rifa.aprobada", "reserva.asociada"}
    aprobada = next(e for e in r["items"] if e["accion"] == "rifa.aprobada")
    assert aprobada["rifa_codigo"] == rifa.codigo
    assert aprobada["actor"]["nombre"] == "Andrea Gómez"
    assert aprobada["actor"]["clave"] == "agomez" and aprobada["actor"]["roles"] == ["operaciones"]
    assert aprobada["codigo"] == f"BT-{aprobada['id']:07d}"

    r = cliente.get("/admin/bitacora/eventos", params={"quien": "agomez"}, headers=h).json()
    assert [e["accion"] for e in r["items"]] == ["rifa.aprobada"]
    r = cliente.get("/admin/bitacora/eventos", params={"quien": "sistema", "accion": "pago"}, headers=h).json()
    assert [e["accion"] for e in r["items"]] == ["pago.creado"] and r["items"][0]["actor"] is None
    r = cliente.get("/admin/bitacora/eventos", params={"q": otra.codigo}, headers=h).json()
    assert [e["rifa_codigo"] for e in r["items"]] == [otra.codigo]
    r = cliente.get(
        "/admin/bitacora/eventos", params={"hasta": (reloj.ahora() - timedelta(days=1)).isoformat()}, headers=h
    ).json()
    assert r["total"] == 0

    detalle = cliente.get(f"/admin/bitacora/eventos/{aprobada['id']}", headers=h)
    assert detalle.status_code == 200 and len(detalle.json()["huella_anterior"]) == 64
    assert cliente.get("/admin/bitacora/eventos/999999", headers=h).status_code == 404
    # La ruta de la primera ronda sigue igual.
    viejo = cliente.get("/admin/bitacora", params={"limite": 2}, headers=h).json()
    assert isinstance(viejo, list) and len(viejo) == 2 and "actor_id" in viejo[0]
    # Las consultas del equipo no escriben en la bitácora.
    assert _eventos(db) == antes


def test_las_consultas_del_fiscalizador_quedan_en_la_bitacora(cliente, db):
    _sembrar_bitacora(db)
    _, t_fiscal = crear_fiscalizador(db)
    antes = _eventos(db, "fiscalizacion.consulta")
    r = cliente.get("/admin/bitacora/eventos", params={"accion": "rifa"}, headers=cabeceras(t_fiscal))
    assert r.status_code == 200
    assert _eventos(db, "fiscalizacion.consulta") == antes + 1


def test_exportar_la_bitacora_deja_registro(cliente, db):
    _, rifa, _ = _sembrar_bitacora(db)
    _, t_fin = crear_usuario(db, (Rol.FINANZAS,), "Camila", "Ríos")
    r = cliente.post(
        "/admin/bitacora/exportaciones",
        headers=cabeceras(t_fin),
        json={"desde": (reloj.ahora() - timedelta(days=1)).isoformat(), "filtros": {"rifa_codigo": rifa.codigo}},
    )
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "text/csv; charset=utf-8"
    assert r.headers["x-huella"] == hashlib.sha256(r.content).hexdigest()
    filas = list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert {f["accion"] for f in filas} == {"rifa.aprobada", "reserva.asociada"}
    assert all(f["rifa_codigo"] == rifa.codigo for f in filas)
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "bitacora.exportada"))
    assert evento is not None and evento.datos["filas"] == 2
    assert evento.datos["filtros"]["rifa_codigo"] == rifa.codigo
    # La autoridad también exporta (fiscalizacion.exportar).
    _, t_fiscal = crear_fiscalizador(db)
    assert cliente.post("/admin/bitacora/exportaciones", headers=cabeceras(t_fiscal), json={}).status_code == 200
    # PDF: lo aporta soporte_control (integrado); otro formato sigue sin existir.
    r = cliente.post("/admin/bitacora/exportaciones", headers=cabeceras(t_fin), json={"formato": "pdf"})
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "application/pdf" and r.content.startswith(b"%PDF")
    # La huella es la misma que quedó guardada con la exportación.
    assert r.headers["x-huella"] == hashlib.sha256(r.content).hexdigest() == db.scalar(select(SopExportacion.huella))
    r = cliente.post("/admin/bitacora/exportaciones", headers=cabeceras(t_fin), json={"formato": "xlsx"})
    assert r.status_code == 200 and "clover-bitacora-" in r.headers["content-disposition"]
    r = cliente.post("/admin/bitacora/exportaciones", headers=cabeceras(t_fin), json={"formato": "doc"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FORMATO_NO_DISPONIBLE"


def test_bitacora_filtra_por_tipo_evento_y_origen(cliente, db):
    andrea, _ = crear_usuario(db, ("operaciones",), "Andrea", "Gómez")
    rifador, _ = crear_rifador(db)
    laura, _ = crear_usuario(db, nombres="Laura")
    for accion, actor in (
        ("rifa.aprobada", andrea),
        ("rifa.rechazada", andrea),
        ("sesion.abierta", laura),
        ("sesion.cerrada", laura),
        ("boleto.comprado", laura),
        ("rifa.creada", rifador),
        ("liquidacion.creada", None),
    ):
        auditoria.registrar(db, accion, "prueba", "1", actor, {})
    db.commit()
    _, t = crear_usuario(db, (Rol.ADMINISTRADOR,), "Valentina", "Ortiz")
    h = cabeceras(t)

    def acciones(**filtros):
        r = cliente.get("/admin/bitacora/eventos", params={"entidad": "prueba", **filtros}, headers=h)
        assert r.status_code == 200, r.text
        return {i["accion"]: (i["tipo"], i["evento"], i["origen"]) for i in r.json()["items"]}

    todas = acciones()
    assert todas["rifa.aprobada"] == ("aprobacion", None, "persona")
    assert todas["sesion.cerrada"] == ("ingreso", "cierre", "comprador")
    assert todas["liquidacion.creada"] == ("desembolso", None, "sistema")
    assert set(acciones(tipo="ingreso")) == {"sesion.abierta", "sesion.cerrada"}
    assert set(acciones(tipo=["ingreso", "desembolso"])) == {"sesion.abierta", "sesion.cerrada", "liquidacion.creada"}
    assert set(acciones(evento="compra")) == {"boleto.comprado"}
    assert set(acciones(origen="rifador")) == {"rifa.creada"}
    assert set(acciones(origen="comprador", tipo="ingreso", evento="cierre")) == {"sesion.cerrada"}
    for malo in ("tipo", "evento", "origen"):
        assert cliente.get("/admin/bitacora/eventos", params={malo: "nada"}, headers=h).status_code == 422

    # Al exportar valen los mismos filtros, y queda dicho cuáles.
    pedido = {"formato": "csv", "filtros": {"entidad": "prueba", "tipo": ["ingreso"], "evento": ["cierre"]}}
    r = cliente.post("/admin/bitacora/exportaciones", json=pedido, headers=h)
    assert r.status_code == 200, r.text
    assert "sesion.cerrada" in r.text and "sesion.abierta" not in r.text and "rifa.aprobada" not in r.text
    nota = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "bitacora.exportada")).one()
    assert nota.datos["filtros"]["tipo"] == "ingreso" and nota.datos["filas"] == 1
