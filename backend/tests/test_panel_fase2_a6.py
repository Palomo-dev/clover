"""Panel · fase 2 · A6 (sorteos): permisos por ruta, capturas completas, nueva captura, corrección con doble
aprobación, calendario y datos del comprador ganador."""

import uuid
from dataclasses import dataclass
from datetime import date, timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.seguridad import huella, token_opaco
from app.modulos.acceso.modelos import Rol, Sesion, Usuario
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from app.modulos.sorteos import servicio as sorteos_servicio
from app.modulos.sorteos.modelos import CapturaResultado, Sorteo
from tests import fabricas
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_rifador, crear_usuario, ir_a, vender

# ---- Fábricas propias -----------------------------------------------------------------------------


def _sesion_larga(db, usuario: Usuario) -> str:
    token = token_opaco()
    db.add(Sesion(usuario_id=usuario.id, token_huella=huella(token), expira_en=reloj.ahora() + timedelta(days=400)))
    db.commit()
    return token


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)


@dataclass
class Equipo:
    """Andrea (Operaciones) aprueba la rifa; Julián (Operaciones) cierra y captura la fuente 1; Valentina
    (Cumplimiento) captura la 2; Daniel (Superadministrador) confirma."""

    aprobo: Usuario
    t_aprobo: str
    fuente1: Usuario
    t_fuente1: str
    fuente2: Usuario
    t_fuente2: str
    confirma: Usuario
    t_confirma: str


def _equipo(db) -> Equipo:
    a, ta = crear_usuario(db, (Rol.OPERACIONES,), "Andrea", "Gómez")
    j, tj = crear_usuario(db, (Rol.OPERACIONES,), "Julián", "Torres")
    v, tv = crear_usuario(db, (Rol.CUMPLIMIENTO,), "Valentina", "Ortiz")
    d, td = crear_usuario(db, (Rol.SUPERADMINISTRADOR,), "Daniel", "Cárdenas")
    return Equipo(a, ta, j, tj, v, tv, d, td)


def _rifa(db, eq: Equipo, cantidad: int = 1000, **k) -> Rifa:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_venta", cantidad=cantidad, **k)
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=eq.aprobo.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()
    return rifa


def _fecha(rifa: Rifa) -> date:
    return rifa.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date()


def _cerrar(cliente, rifa: Rifa, token: str) -> str:
    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    ir_a(rifa.fecha_sorteo + timedelta(minutes=30))
    return r.json()["sorteo_id"]


def _captura(fuente: int, numero: str = "5427", serie: str = "117", **k) -> dict:
    return {
        "fuente": fuente,
        "nombre_fuente": "Sitio oficial de la Lotería de Medellín" if fuente == 1 else "Transmisión del sorteo",
        "numero_premio_mayor": numero,
        "serie": serie,
        "evidencia_ref": f"evidencia-fuente-{fuente}-{numero}.png",
        **k,
    }


def _capturar(cliente, sid: str, token: str, fuente: int, numero: str = "5427", serie: str = "117", **k):
    return cliente.post(
        f"/admin/sorteos/{sid}/capturas", headers=cabeceras(token), json=_captura(fuente, numero, serie, **k)
    )


def _confirmar(cliente, sid: str, token: str):
    return cliente.post(f"/admin/sorteos/{sid}/confirmacion", headers=cabeceras(token))


def _jugar(cliente, sid: str, eq: Equipo, numero: str = "5427", serie: str = "117") -> dict:
    assert _capturar(cliente, sid, eq.t_fuente1, 1, numero, serie).status_code == 200
    assert _capturar(cliente, sid, eq.t_fuente2, 2, numero, serie).status_code == 200
    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 200, r.text
    return r.json()


def _pedir_correccion(cliente, sid: str, token: str, numero: str, serie: str = "117", **k):
    cuerpo = {
        "motivo_codigo": "fe_de_erratas",
        "motivo_detalle": "La lotería publicó una fe de erratas con el premio mayor correcto.",
        "fuentes": [_captura(1, numero, serie), _captura(2, numero, serie)],
        **k,
    }
    return cliente.post(f"/admin/sorteos/{sid}/correccion", headers=cabeceras(token), json=cuerpo)


def _estados_boletos(db, rifa: Rifa) -> dict[int, str]:
    db.expire_all()
    return dict(db.execute(select(Boleto.numero, Boleto.estado).where(Boleto.rifa_id == rifa.id)).all())


# ---- 1. Permisos por ruta ---------------------------------------------------------------------------


def test_permisos_por_ruta_de_a6(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    _, t_fiscal = crear_fiscalizador(db)
    _, t_moderacion = crear_usuario(db, (Rol.MODERACION,), "Santiago", "Mejía")
    _, t_finanzas = crear_usuario(db, (Rol.FINANZAS,), "Paula", "Rincón")
    laura, _ = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    vender(db, rifa, [427], laura)

    # Cierre de ventas: fiscalizador SOLO_LECTURA, finanzas SIN_PERMISO; cumplimiento sí puede.
    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(t_fiscal))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(t_finanzas))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"
    assert r.json()["error"]["detalles"]["permiso"] == "sorteos.capturar"
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(eq.t_fuente2))
    assert r.status_code == 200, r.text
    sid = r.json()["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=30))

    # Lecturas: fiscalizador sí; moderación no tiene sorteos.ver.
    assert cliente.get("/admin/sorteos", headers=cabeceras(t_fiscal)).status_code == 200
    assert cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(t_fiscal)).status_code == 200
    r = cliente.get("/admin/sorteos", headers=cabeceras(t_moderacion))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"

    # Capturas: cumplimiento captura; el fiscalizador no.
    r = _capturar(cliente, sid, t_fiscal, 1)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    assert _capturar(cliente, sid, eq.t_fuente1, 1).status_code == 200
    assert _capturar(cliente, sid, eq.t_fuente2, 2).status_code == 200

    # Confirmación: cumplimiento captura pero NO confirma; el fiscalizador es de solo lectura.
    _, t_cumplimiento = crear_usuario(db, (Rol.CUMPLIMIENTO,), "Camila", "Ruiz")
    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(t_cumplimiento)).json()
    assert vista["separacion"]["puedes_capturar"] is True and vista["separacion"]["puedes_confirmar"] is False
    assert vista["separacion"]["razon"] == "Tu rol captura fuentes pero no confirma el resultado."
    r = _confirmar(cliente, sid, t_cumplimiento)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"
    assert r.json()["error"]["detalles"]["permiso"] == "sorteos.confirmar"
    r = _confirmar(cliente, sid, t_fiscal)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    assert _confirmar(cliente, sid, eq.t_confirma).status_code == 200

    # Liquidación: POST pide finanzas.pedir (cumplimiento no lo tiene); GET pide finanzas.ver (lectura).
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_cumplimiento))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"
    assert r.json()["error"]["detalles"]["permiso"] == "finanzas.pedir"
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_fiscal))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_finanzas)).status_code == 201
    assert cliente.get(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_fiscal)).status_code == 200
    r = cliente.get(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(t_moderacion))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"


# ---- 2. Capturas completas --------------------------------------------------------------------------


def test_captura_con_numero_y_fecha_del_sorteo_de_la_loteria(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)
    fecha = _fecha(rifa)

    r = _capturar(
        cliente, sid, eq.t_fuente1, 1, numero_sorteo_loteria="4812", fecha_sorteo_loteria=str(fecha + timedelta(1))
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FECHA_SORTEO_NO_COINCIDE"
    assert r.json()["error"]["detalles"]["esperada"] == fecha.isoformat()

    r = _capturar(cliente, sid, eq.t_fuente1, 1, numero_sorteo_loteria="4812", fecha_sorteo_loteria=str(fecha))
    assert r.status_code == 200, r.text
    c1 = r.json()["capturas"][0]
    assert c1["numero_sorteo_loteria"] == "4812" and c1["fecha_sorteo_loteria"] == fecha.isoformat()
    assert c1["nueva_captura"] is None

    # La fuente 2 sin número del sorteo: no se compara ese campo.
    r = _capturar(cliente, sid, eq.t_fuente2, 2)
    assert r.json()["coinciden"] is True and r.json()["diferencias"] == []
    # La fuente 2 con otro número del sorteo: no coinciden y nadie confirma.
    r = _capturar(cliente, sid, eq.t_fuente2, 2, numero_sorteo_loteria="4813", fecha_sorteo_loteria=str(fecha))
    assert r.json()["coinciden"] is False
    assert r.json()["diferencias"] == [{"campo": "numero_sorteo_loteria", "fuente_1": "4812", "fuente_2": "4813"}]
    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RESULTADOS_NO_COINCIDEN"

    r = _capturar(cliente, sid, eq.t_fuente2, 2, numero_sorteo_loteria="4812", fecha_sorteo_loteria=str(fecha))
    detalle = r.json()
    assert detalle["coinciden"] is True
    # Las capturas reemplazadas quedan en `anteriores`, completas (de la bitácora).
    anteriores = detalle["anteriores"]
    assert [a["fuente"] for a in anteriores] == [2, 2]
    assert anteriores[0]["numero_sorteo_loteria"] is None and anteriores[0]["motivo"] == "nueva_captura"
    assert anteriores[1]["numero_sorteo_loteria"] == "4813"
    assert anteriores[1]["fecha_sorteo_loteria"] == fecha.isoformat()
    assert anteriores[1]["capturado_por"]["nombre"] == "Valentina Ortiz"
    assert anteriores[1]["reemplazada_por"]["nombre"] == "Valentina Ortiz" and anteriores[1]["reemplazada_en"]
    assert _confirmar(cliente, sid, eq.t_confirma).status_code == 200


# ---- 3. Pedir nueva captura -------------------------------------------------------------------------


def test_pedir_nueva_captura(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)
    assert _capturar(cliente, sid, eq.t_fuente1, 1, "7341", "112").status_code == 200
    assert _capturar(cliente, sid, eq.t_fuente2, 2, "7314", "112").status_code == 200
    url = f"/admin/sorteos/{sid}/pedidos-captura"
    cuerpo = {"fuente": 2, "nota": "Revisa el premio mayor en el minuto 00:14:32 de la transmisión."}

    # Cumplimiento captura pero no confirma: no pide nuevas capturas. El fiscalizador solo lee.
    r = cliente.post(url, headers=cabeceras(eq.t_fuente2), json=cuerpo)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SIN_PERMISO"
    _, t_fiscal = crear_fiscalizador(db)
    assert cliente.post(url, headers=cabeceras(t_fiscal), json=cuerpo).json()["error"]["codigo"] == "SOLO_LECTURA"
    # Quien aprobó la rifa tampoco.
    r = cliente.post(url, headers=cabeceras(eq.t_aprobo), json=cuerpo)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    r = cliente.post(url, headers=cabeceras(eq.t_confirma), json={"fuente": 2, "nota": "corto"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "NOTA_REQUERIDA"

    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_confirma)).json()
    assert vista["separacion"]["puedes_pedir_nueva_captura"] is True
    r = cliente.post(url, headers=cabeceras(eq.t_confirma), json=cuerpo)
    assert r.status_code == 200, r.text
    detalle = r.json()
    assert detalle["mensaje"] == "Le pedimos a Valentina Ortiz una nueva captura de la fuente 2. Queda en la bitácora."
    marcada = detalle["capturas"][1]["nueva_captura"]
    assert marcada["pedida_por"]["nombre"] == "Daniel Cárdenas" and marcada["nota"] == cuerpo["nota"]
    assert detalle["separacion"]["razon"] == "Se pidió una nueva captura de la fuente 2."
    r = cliente.post(url, headers=cabeceras(eq.t_confirma), json=cuerpo)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "NUEVA_CAPTURA_YA_PEDIDA"
    assert db.scalar(
        select(func.count()).select_from(EventoAuditoria).where(EventoAuditoria.accion == "sorteo.nueva_captura_pedida")
    )

    # Aunque ahora coincidieran, la captura marcada no cuenta hasta reemplazarla.
    db.expire_all()
    c2 = db.scalar(
        select(CapturaResultado).where(CapturaResultado.sorteo_id == uuid.UUID(sid), CapturaResultado.fuente == 2)
    )
    c2.numero_premio_mayor = "7341"
    db.commit()
    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "NUEVA_CAPTURA_PENDIENTE"

    # Valentina captura de nuevo: la marca se limpia y se confirma.
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "7341", "112")
    assert r.json()["capturas"][1]["nueva_captura"] is None
    assert r.json()["anteriores"][-1]["fuente"] == 2
    assert _confirmar(cliente, sid, eq.t_confirma).status_code == 200


# ---- 4. Detalle, lista y calendario ---------------------------------------------------------------


def test_detalle_y_lista_con_vendidos_y_comprador_ganador(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    laura, _ = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    vender(db, rifa, [427, 12], laura)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)

    pagina = cliente.get("/admin/sorteos", headers=cabeceras(eq.t_confirma)).json()
    fila = pagina["items"][0]
    assert fila["rifa_codigo"] == rifa.codigo and fila["vendidos"] == 2 and fila["emitidos"] == 1000
    assert fila["correccion_pendiente"] is False

    final = _jugar(cliente, sid, eq, "5427")
    ganador = final["boleto_ganador"]
    db.refresh(laura)
    assert ganador["numero"] == "0427" and ganador["estado"] == "ganador"
    assert ganador["comprador"] == {"codigo": laura.codigo, "alias": laura.alias}
    assert ganador["valor"] == 80_000 and ganador["comprado_en"].endswith("-05:00")
    assert final["vendidos"] == 2 and final["anteriores"] == [] and final["correccion"] is None
    # Daniel confirmó: puede pedir la corrección (lo que no puede es aprobarla).
    assert final["separacion"]["puedes_pedir_correccion"] is True
    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_fuente1)).json()
    assert vista["separacion"]["puedes_pedir_correccion"] is True and vista["separacion"]["razon_correccion"] is None
    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_aprobo)).json()
    assert vista["separacion"]["razon_correccion"] == "No puedes pedir la corrección: aprobaste esta rifa."


def test_calendario_del_mes(cliente, db):
    eq = _equipo(db)
    jugada = _rifa(db, eq)
    otra = _rifa(db, eq, fecha_sorteo=_fecha(jugada))  # misma fecha, sigue en venta
    sid = _cerrar(cliente, jugada, eq.t_fuente1)
    mes = f"{_fecha(jugada):%Y-%m}"
    url = "/admin/sorteos/calendario"

    dias = cliente.get(url, params={"mes": mes}, headers=cabeceras(eq.t_confirma)).json()
    assert dias == [
        {"fecha": _fecha(jugada).isoformat(), "sorteos": 2, "por_confirmar": 0, "por_capturar": 1, "rifas_en_venta": 1}
    ]
    assert _capturar(cliente, sid, eq.t_fuente1, 1).status_code == 200
    assert _capturar(cliente, sid, eq.t_fuente2, 2).status_code == 200
    _, t_fiscal = crear_fiscalizador(db)
    dias = cliente.get(url, params={"mes": mes}, headers=cabeceras(t_fiscal)).json()
    assert (dias[0]["por_confirmar"], dias[0]["por_capturar"]) == (1, 0)
    assert otra.estado == "en_venta"

    siguiente = (_fecha(jugada).replace(day=28) + timedelta(days=4)).replace(day=1)
    assert cliente.get(url, params={"mes": f"{siguiente:%Y-%m}"}, headers=cabeceras(t_fiscal)).json() == []
    r = cliente.get(url, params={"mes": "2026-13"}, headers=cabeceras(t_fiscal))
    assert r.status_code == 422


# ---- 5. Corrección con doble aprobación ---------------------------------------------------------------


def test_correccion_cambia_el_ganador_con_doble_aprobacion(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    laura, _ = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    karen, _ = crear_usuario(db, nombres="Karen", apellidos="Hoyos")
    vender(db, rifa, [427, 12], laura)
    vender(db, rifa, [985], karen)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)

    # Antes de confirmar no hay corrección.
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_NO_CONFIRMADO"
    _jugar(cliente, sid, eq, "5427")
    assert _estados_boletos(db, rifa) == {427: "ganador", 12: "no_ganador", 985: "no_ganador"}

    # Validaciones al pedir.
    r = _pedir_correccion(cliente, sid, eq.t_aprobo, "4985")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985", motivo_detalle="corto")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985", fuentes=[_captura(1, "4985"), _captura(2, "4958")])
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "RESULTADOS_NO_COINCIDEN"
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "5427")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "SIN_CAMBIOS"
    _, t_fiscal = crear_fiscalizador(db)
    r = _pedir_correccion(cliente, sid, t_fiscal, "4985")
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"

    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985")
    assert r.status_code == 201, r.text
    pedido = r.json()
    assert pedido["accion"] == "sorteo.corregir" and pedido["estado"] == "pendiente"
    assert pedido["rifa_codigo"] == rifa.codigo and pedido["objeto_id"] == sid
    assert pedido["datos"]["antes"]["numero_ganador"] == "0427"
    assert pedido["datos"]["despues"]["numero_ganador"] == "0985"
    assert pedido["datos"]["despues"]["ganador_vendido"] is True
    # Mientras tanto: aparece pendiente y la rifa no se liquida.
    fila = cliente.get("/admin/sorteos", headers=cabeceras(eq.t_confirma)).json()["items"][0]
    assert fila["correccion_pendiente"] is True
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(eq.t_fuente1))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CORRECCION_PENDIENTE"
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "4985")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "APROBACION_PENDIENTE"

    # Separación al aprobar.
    url = f"/admin/sorteos/{sid}/correccion/aprobacion"
    r = cliente.post(url, headers=cabeceras(eq.t_fuente1), json={"nota": "ok"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(url, headers=cabeceras(eq.t_confirma), json={"nota": "ok"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    assert "Confirmaste el resultado original" in r.json()["error"]["mensaje"]
    r = cliente.post(url, headers=cabeceras(eq.t_aprobo), json={"nota": "ok"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    r = cliente.post(url, headers=cabeceras(eq.t_fuente2), json={"reviso_evidencias": False})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "EVIDENCIAS_SIN_REVISAR"
    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_fuente2)).json()
    assert (
        vista["correccion"]["estado"] == "pendiente" and vista["correccion"]["pedida_por"]["nombre"] == "Julián Torres"
    )
    assert vista["numero_ganador"] == "0427"  # todavía no cambia

    r = cliente.post(
        url,
        headers=cabeceras(eq.t_fuente2),
        json={"nota": "Revisé la fe de erratas y la transmisión: 4985.", "reviso_evidencias": True},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "aprobada"
    assert r.json()["resultado"]["despues"]["numero_ganador"] == "0985"
    assert r.json()["resultado"]["mensaje"].startswith("Resultado corregido. El boleto N.º 0985")

    assert _estados_boletos(db, rifa) == {427: "no_ganador", 12: "no_ganador", 985: "ganador"}
    assert db.get(Rifa, rifa.id).estado == "sorteada"
    detalle = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_confirma)).json()
    assert detalle["numero_premio_mayor"] == "4985" and detalle["numero_ganador"] == "0985"
    assert detalle["boleto_ganador"]["titular_nombre_publico"] == "Karen H."
    assert detalle["separacion"]["confirmo"]["nombre"] == "Valentina Ortiz"
    assert [c["numero_premio_mayor"] for c in detalle["capturas"]] == ["4985", "4985"]
    assert [c["capturado_por"]["nombre"] for c in detalle["capturas"]] == ["Julián Torres", "Julián Torres"]
    assert [(a["fuente"], a["numero_premio_mayor"], a["motivo"]) for a in detalle["anteriores"]] == [
        (1, "5427", "correccion"),
        (2, "5427", "correccion"),
    ]
    assert detalle["correccion"]["estado"] == "aprobada" and detalle["correccion_pendiente"] is False
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "sorteo.corregido"))
    assert ev.datos["antes"]["numero_ganador"] == "0427" and ev.datos["despues"]["numero_ganador"] == "0985"
    assert ev.datos["boletos_reabiertos"] == 3
    # Resultado público y liquidación ya con el ganador corregido.
    pub = cliente.get(f"/rifas/{rifa.codigo}/resultado").json()
    assert pub["numero_ganador"] == "0985" and pub["numero_premio_mayor"] == "4985"
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(eq.t_fuente1)).status_code == 201
    # Con liquidación, ya no se corrige.
    r = _pedir_correccion(cliente, sid, eq.t_fuente1, "1111")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_LIQUIDADA"


def test_correccion_a_numero_no_vendido_y_de_vuelta_a_vendido(cliente, db):
    eq = _equipo(db)
    rifa = _rifa(db, eq)
    laura, _ = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    vender(db, rifa, [427, 12], laura)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)
    _jugar(cliente, sid, eq, "5427")

    # Por la vía genérica de aprobaciones: corregir a 5555 (el 555 no se vendió).
    r = cliente.post(
        "/admin/aprobaciones",
        headers=cabeceras(eq.t_fuente1),
        json={
            "accion": "sorteo.corregir",
            "objeto_id": sid,
            "motivo_codigo": "error_transcripcion",
            "motivo_detalle": "Las dos fuentes se transcribieron mal: el premio mayor fue 5555.",
            "datos": {"fuentes": [_captura(1, "5555"), _captura(2, "5555")]},
        },
    )
    assert r.status_code == 201, r.text
    assert r.json()["datos"]["despues"]["ganador_vendido"] is False
    r = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", headers=cabeceras(eq.t_fuente2), json={})
    assert r.status_code == 200, r.text

    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "ganador_no_vendido"
    assert set(_estados_boletos(db, rifa).values()) == {"vigente"}
    sorteos = list(db.scalars(select(Sorteo).where(Sorteo.rifa_id == rifa.id).order_by(Sorteo.intento)))
    assert [(s.intento, s.estado, s.resultado) for s in sorteos] == [
        (1, "confirmado", "ganador_no_vendido"),
        (2, "programado", None),
    ]
    # Quien rifa ve cuándo se sortea otra vez.
    r15 = sorteos_servicio.sorteo_rifador(db, rifa.codigo, db.get(Usuario, rifa.rifador_id))
    assert r15["siguiente_intento"]["intento"] == 2 and r15["siguiente_intento"]["fecha_sorteo"] > r15["fecha_sorteo"]

    # Otra corrección (rechazada primero): el resultado se mantiene.
    assert _pedir_correccion(cliente, sid, eq.t_fuente2, "6012").status_code == 201
    r = cliente.post(
        f"/admin/sorteos/{sid}/correccion/rechazo",
        headers=cabeceras(eq.t_fuente1),
        json={"motivo_codigo": "evidencia_no_muestra", "motivo_detalle": "La evidencia no muestra el número 6012."},
    )
    assert r.status_code == 200 and r.json()["estado"] == "rechazada"
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "ganador_no_vendido"

    # Ahora sí: corregir a 6012 (el 012 se vendió). El intento 2 sobra y se borra.
    assert _pedir_correccion(cliente, sid, eq.t_fuente2, "6012").status_code == 201
    r = cliente.post(f"/admin/sorteos/{sid}/correccion/aprobacion", headers=cabeceras(eq.t_fuente1), json={})
    assert r.status_code == 200, r.text
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "sorteada"
    assert _estados_boletos(db, rifa) == {427: "no_ganador", 12: "ganador"}
    assert db.scalar(select(func.count()).select_from(Sorteo).where(Sorteo.rifa_id == rifa.id)) == 1
    ev = db.scalars(
        select(EventoAuditoria).where(EventoAuditoria.accion == "sorteo.corregido").order_by(EventoAuditoria.id)
    ).all()[-1]
    assert ev.datos["intento_siguiente_borrado"]["intento"] == 2
    r = cliente.post(f"/admin/sorteos/{sid}/correccion/aprobacion", headers=cabeceras(eq.t_fuente1), json={})
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "CORRECCION_NO_ENCONTRADA"
