"""A11 con escritura: todo cambio pide motivo, queda pendiente y SOLO rige con la segunda aprobación de otra persona."""

from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.acceso import permisos
from app.modulos.catalogo import niveles
from app.modulos.catalogo.modelos import CategoriaPremio, Loteria, Parametro, TamanoRifa
from app.modulos.soporte_control import configuracion
from app.modulos.soporte_control.modelos import SopCambioConfig, SopCaso
from tests.fabricas import en_bogota, ir_a
from tests.soporte_control.ayudas import RECLAMO, codigo_error, comprador, equipo, eventos_bitacora

pytestmark = pytest.mark.usefixtures("restaurar_catalogo")

MOTIVO = {"motivo_codigo": "tarifa_proveedor", "motivo_detalle": "La pasarela avisó la nueva tarifa el 01/12/2026."}


def _dos_superadmins(db):  # type: ignore[no-untyped-def]
    a, ha = equipo(db, "superadministrador", "Daniel", "Cárdenas")
    b, hb = equipo(db, "superadministrador", "Sofía", "Lara")
    return (a, ha), (b, hb)


def _valor(db, clave):  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.get(Parametro, clave).valor


def _pedir(cliente, h, **cuerpo):  # type: ignore[no-untyped-def]
    return cliente.post("/admin/configuracion/cambios", json={**MOTIVO, **cuerpo}, headers=h)


def test_un_cambio_no_rige_sin_la_segunda_aprobacion_de_otra_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (a, ha), (b, hb) = _dos_superadmins(db)
    r = _pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 310})
    assert r.status_code == 201, r.text
    ap = r.json()
    assert ap["estado"] == "pendiente" and ap["accion"] == "configuracion.parametro"
    assert ap["datos"]["valor_anterior"] == 290 and ap["datos"]["valor"] == 310
    # Pedido no es cambio: el valor sigue vigente.
    assert _valor(db, "pasarela_pb") == 290
    assert cliente.get("/parametros").json() is not None
    # Quien pide no aprueba.
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", json={}, headers=ha)
    assert r.status_code == 409 and codigo_error(r) == "MISMA_PERSONA"
    assert _valor(db, "pasarela_pb") == 290
    # La vista de A11 lo muestra pendiente, y a quien lo pidió no le deja aprobar.
    vista = cliente.get("/admin/configuracion", headers=ha).json()
    fila = next(p for p in vista["parametros"] if p["clave"] == "pasarela_pb")
    assert fila["valor"] == 290 and fila["pendiente"]["codigo"] == ap["codigo"]
    assert vista["pendientes"][0]["puedes_aprobar"] is False
    # Otra persona con permiso aprueba: ahora sí rige.
    r = cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", json={"nota": "Leí el comunicado"}, headers=hb)
    assert r.status_code == 200, r.text
    assert r.json()["resultado"]["estado"] == "aplicado"
    assert _valor(db, "pasarela_pb") == 310
    # Historial: quién pidió, quién aprobó, antes y después; y la bitácora.
    hist = cliente.get("/admin/configuracion/historial", headers=hb).json()
    assert hist["total"] == 1
    h = hist["items"][0]
    assert (h["antes"], h["despues"], h["estado"]) == (290, 310, "aplicado")
    assert h["pedido_por"]["id"] == str(a.id) and h["aprobado_por"]["id"] == str(b.id)
    ev = eventos_bitacora(db, "configuracion.cambio_aplicado")
    assert ev and ev[-1].actor_id == b.id and ev[-1].datos["aprobacion"] == ap["codigo"]


def test_finanzas_propone_pero_no_aprueba(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    _, hfin2 = equipo(db, "finanzas", "Otra", "Persona")
    (_, hsa), _ = _dos_superadmins(db)
    r = _pedir(cliente, hfin, seccion="parametro", objeto="comision_plataforma_pb", cambio={"valor": 900})
    assert r.status_code == 201
    r2 = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hfin2)
    assert r2.status_code == 403 and codigo_error(r2) == "SIN_PERMISO"
    assert _valor(db, "comision_plataforma_pb") == 800
    # Finanzas no gestiona categorías, permisos ni roles (configuracion.editar).
    r3 = _pedir(cliente, hfin, seccion="categoria", objeto="viajes", cambio={"estado": "habilitada"})
    assert r3.status_code == 403
    assert cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hsa).status_code == 200
    assert _valor(db, "comision_plataforma_pb") == 900


def test_un_parametro_de_ley_solo_cambia_con_una_norma(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), _ = _dos_superadmins(db)
    r = _pedir(cliente, ha, seccion="parametro", objeto="derechos_explotacion_pb", cambio={"valor": 1500})
    assert r.status_code == 422 and codigo_error(r) == "NORMA_REQUERIDA"
    r = cliente.post(
        "/admin/configuracion/cambios",
        json={
            "seccion": "parametro",
            "objeto": "derechos_explotacion_pb",
            "cambio": {"valor": 1500},
            "motivo_codigo": "norma_autoridad",
            "motivo_detalle": "Decreto 0000 de 2027, artículo 5.",
        },
        headers=ha,
    )
    assert r.status_code == 201
    assert _valor(db, "derechos_explotacion_pb") == 1400


def test_validaciones_de_un_cambio(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), _ = _dos_superadmins(db)
    assert (
        codigo_error(_pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 290}))
        == "SIN_CAMBIOS"
    )
    assert (
        codigo_error(_pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 20000}))
        == "VALOR_INVALIDO"
    )
    assert (
        codigo_error(_pedir(cliente, ha, seccion="parametro", objeto="no_existe", cambio={"valor": 1}))
        == "PARAMETRO_INEXISTENTE"
    )
    r = cliente.post(
        "/admin/configuracion/cambios",
        json={"seccion": "parametro", "objeto": "pasarela_pb", "cambio": {"valor": 300}},
        headers=ha,
    )
    assert r.status_code == 422  # sin motivo
    ayer = (reloj.hoy_bogota() - timedelta(days=1)).isoformat()
    r = _pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 300}, vigente_desde=ayer)
    assert codigo_error(r) == "FECHA_PASADA"
    assert codigo_error(_pedir(cliente, ha, seccion="nada", objeto="x", cambio={"a": 1})) == "SECCION_INVALIDA"
    # Una sola pendiente por objeto.
    assert _pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 300}).status_code == 201
    r = _pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 305})
    assert r.status_code == 409 and codigo_error(r) == "APROBACION_PENDIENTE"


def test_vigente_desde_futuro_no_rige_hasta_esa_fecha(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), (_, hb) = _dos_superadmins(db)
    ir_a(en_bogota(date(2026, 12, 4), "10:00"))
    r = _pedir(
        cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 310}, vigente_desde="2027-01-01"
    )
    assert r.status_code == 201
    r = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hb)
    assert r.status_code == 200 and r.json()["resultado"]["estado"] == "programado"
    assert _valor(db, "pasarela_pb") == 290
    vista = cliente.get("/admin/configuracion", headers=ha).json()
    fila = next(p for p in vista["parametros"] if p["clave"] == "pasarela_pb")
    assert fila["programado"] == {"despues": 310, "vigente_desde": "2027-01-01"}
    # El trabajo no lo aplica antes de tiempo…
    assert configuracion.trabajo_aplicar_programados(db) == 0
    assert _valor(db, "pasarela_pb") == 290
    # …y sí el día de la vigencia.
    ir_a(en_bogota(date(2027, 1, 1), "00:05"))
    assert configuracion.trabajo_aplicar_programados(db) == 1
    assert _valor(db, "pasarela_pb") == 310
    db.expire_all()
    assert db.scalar(select(SopCambioConfig.estado)) == "aplicado"


def test_loterias_tamanos_y_categorias_con_doble_aprobacion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), (_, hb) = _dos_superadmins(db)

    def aprobar(r):  # type: ignore[no-untyped-def]
        assert r.status_code == 201, r.text
        r2 = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hb)
        assert r2.status_code == 200, r2.text
        db.expire_all()

    # Deshabilitar una lotería: no rige hasta aprobarse.
    r = _pedir(cliente, ha, seccion="loteria", objeto="boyaca", cambio={"habilitada": False})
    assert db.get(Loteria, "boyaca").habilitada is True
    aprobar(r)
    assert db.get(Loteria, "boyaca").habilitada is False
    # Agregar una lotería nueva.
    aprobar(
        _pedir(
            cliente,
            ha,
            seccion="loteria",
            objeto="cauca",
            cambio={"nombre": "Lotería del Cauca", "dia_semana": 5, "hora_sorteo": "22:30"},
        )
    )
    assert db.get(Loteria, "cauca").nombre == "Lotería del Cauca"
    r = _pedir(cliente, ha, seccion="loteria", objeto="boyaca", cambio={"habilitada": False})
    assert r.status_code == 422 and codigo_error(r) == "SIN_CAMBIOS"
    r = _pedir(cliente, ha, seccion="loteria", objeto="quindio", cambio={"habilitada": True})
    assert codigo_error(r) == "LOTERIA_INCOMPLETA"
    # Tamaño «por validar» → «habilitado».
    assert db.get(TamanoRifa, 100000).estado == "por_validar"
    r = _pedir(cliente, ha, seccion="tamano", objeto="100000", cambio={"estado": "habilitado"})
    assert db.get(TamanoRifa, 100000).estado == "por_validar"
    aprobar(r)
    assert db.get(TamanoRifa, 100000).estado == "habilitado"
    # Categorías: habilitar una «por validar» y agregar una nueva (con motivo y doble aprobación).
    aprobar(
        _pedir(
            cliente,
            ha,
            seccion="categoria",
            objeto="viajes",
            cambio={"estado": "habilitada"},
            motivo_codigo="comite_producto",
            motivo_detalle="Comité del 02/12/2026.",
        )
    )
    assert db.get(CategoriaPremio, "viajes").estado == "habilitada"
    aprobar(
        _pedir(
            cliente,
            ha,
            seccion="categoria",
            objeto="deportes",
            cambio={"nombre": "Deportes", "grupo": "deportes", "grupo_nombre": "Deportes"},
            motivo_codigo="comite_producto",
            motivo_detalle="Comité del 02/12/2026.",
        )
    )
    assert db.get(CategoriaPremio, "deportes").estado == "habilitada"
    vista = cliente.get("/admin/configuracion", headers=ha).json()
    assert any(c["codigo"] == "deportes" for c in vista["categorias"])
    assert "Armas y municiones" in vista["categorias_prohibidas"]
    assert cliente.get("/admin/configuracion/historial?seccion=loteria", headers=ha).json()["total"] == 2


def test_permisos_y_roles_con_doble_aprobacion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (a, ha), (_b, hb) = _dos_superadmins(db)
    fin, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    # Dar «reclamos.resolver» a Finanzas: hasta aprobarse, Finanzas no resuelve.
    _, hc = comprador(db)
    cliente.post("/cuenta/reclamos", json=RECLAMO, headers=hc)
    caso = db.scalar(select(SopCaso.codigo))
    r = _pedir(
        cliente,
        ha,
        seccion="permiso",
        objeto="finanzas",
        cambio={"permiso": "reclamos.resolver", "dar": True},
        motivo_codigo="solicitud_cumplimiento",
        motivo_detalle="Finanzas atiende cobros dobles.",
    )
    assert r.status_code == 201
    assert cliente.post(f"/admin/casos/{caso}/asignacion", json={}, headers=hfin).status_code == 403
    assert cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hb).status_code == 200
    assert cliente.post(f"/admin/casos/{caso}/asignacion", json={}, headers=hfin).status_code == 200
    # Quitarle al superadministrador lo que permite aprobar configuración: no.
    r = _pedir(
        cliente,
        ha,
        seccion="permiso",
        objeto="superadministrador",
        cambio={"permiso": "configuracion.aprobar", "dar": False},
    )
    assert r.status_code == 409 and codigo_error(r) == "PERMISO_PROTEGIDO"
    # Nadie pide un cambio sobre su propio rol.
    r = _pedir(
        cliente,
        ha,
        seccion="rol_persona",
        objeto=a.codigo,
        cambio={"rol": "operaciones"},
        motivo_codigo="ingreso_salida_equipo",
        motivo_detalle="Cambio de área en el equipo.",
    )
    assert r.status_code == 409 and codigo_error(r) == "SEPARACION_DE_FUNCIONES"
    # Cambiar el rol de otra persona: rige al aprobarse.
    r = _pedir(
        cliente,
        ha,
        seccion="rol_persona",
        objeto=fin.codigo,
        cambio={"rol": "cumplimiento"},
        motivo_codigo="ingreso_salida_equipo",
        motivo_detalle="Camila pasa a Cumplimiento.",
    )
    assert r.status_code == 201, r.text
    assert cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hb).status_code == 200
    db.expire_all()
    fin_actual = db.get(type(fin), fin.id)
    vars(fin_actual).pop("_clover_permisos_cache", None)
    assert permisos.roles_panel(fin_actual) == ["cumplimiento"]
    assert hfin is not None


def test_rechazar_un_cambio_pide_motivo_y_no_cambia_nada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), (_, hb) = _dos_superadmins(db)
    r = _pedir(cliente, ha, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 310})
    url = f"/admin/aprobaciones/{r.json()['id']}/rechazo"
    assert cliente.post(url, json={}, headers=hb).status_code == 422
    r = cliente.post(
        url, json={"motivo_codigo": "sin_soporte", "motivo_detalle": "Falta el comunicado firmado."}, headers=hb
    )
    assert r.status_code == 200 and r.json()["estado"] == "rechazada"
    assert _valor(db, "pasarela_pb") == 290
    assert cliente.get("/admin/configuracion/historial", headers=ha).json()["total"] == 0


def test_otros_roles_no_cambian_configuracion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, hop = equipo(db, "operaciones")
    r = _pedir(cliente, hop, seccion="parametro", objeto="pasarela_pb", cambio={"valor": 310})
    assert r.status_code == 403 and codigo_error(r) == "SIN_PERMISO"
    assert cliente.get("/admin/configuracion", headers=hop).status_code == 200


@pytest.mark.parametrize(
    ("clave", "malo", "bueno"),
    [
        ("cierre_ventas_regla", "cuando_sea", None),
        ("cierre_ventas_hora", "25:00", "22:00"),
        ("max_numeros_por_compra", 0, 50),
        ("compra_minima_tope_pesos", 0, 50_000),
        ("compra_minima_tope_boletos", 0, 50),
        ("plazo_reclamo_premio_meses", 0, 6),
        ("plazo_entrega_vivienda_dias", 0, 120),
        ("combo_minimo_premios", 1, 3),
        ("combo_maximo_premios", 11, 4),
        ("combo_tope_sin_poliza", 0, 80_000_000),
        ("vigencia_tradicion_dias", 0, 45),
        ("vigencia_avaluo_meses", 0, 6),
        ("prorroga_vivienda_dias", 0, 20),
        ("impuesto_premio_pb", 10_001, 1_900),
        (
            "sop_regla_compra_masiva",
            {"ventana_minutos": 10},
            {"ventana_minutos": 15, "boletos": 150, "compras": 3},
        ),
    ],
)
def test_los_parametros_de_venta_no_aceptan_valores_sin_sentido(cliente, db, clave, malo, bueno) -> None:  # type: ignore[no-untyped-def]
    (_, h), _ = _dos_superadmins(db)
    # Un parámetro de ley solo cambia con su norma: con ese motivo se llega a la comprobación del valor.
    norma = {"motivo_codigo": "norma_autoridad", "motivo_detalle": "Decreto 0000 de 2027, artículo 5."}
    r = _pedir(cliente, h, seccion="parametro", objeto=clave, cambio={"valor": malo}, **norma)
    assert r.status_code == 422 and codigo_error(r) == "VALOR_INVALIDO", r.text
    if bueno is not None:
        r = _pedir(cliente, h, seccion="parametro", objeto=clave, cambio={"valor": bueno}, **norma)
        assert r.status_code == 201, r.text


def test_pagina_de_resultados_de_la_loteria(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Null mientras nadie la escriba; la escribe el equipo con doble aprobación y sale en el resultado de la rifa."""
    from tests.fabricas import crear_admin, crear_rifa, crear_rifador
    from tests.test_sorteos import _cerrar

    (_, ha), (_, hb) = _dos_superadmins(db)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    codigo = rifa.loteria_codigo
    _cerrar(cliente, rifa, crear_admin(db)[1])  # deja programado el sorteo

    def _enlaces():  # type: ignore[no-untyped-def]
        db.expire_all()
        resultado = cliente.get(f"/rifas/{rifa.codigo}/resultado").json()["resultados_url"]
        en_vivo = cliente.get(f"/rifas/{rifa.codigo}/sorteo-en-vivo").json()["loteria"]["resultados_url"]
        catalogo = next(x for x in cliente.get("/loterias").json() if x["codigo"] == codigo)["resultados_url"]
        return resultado, en_vivo, catalogo

    assert _enlaces() == (None, None, None)
    for mala in ("http://loteria.example", "javascript:alert(1)", "https://sin-dominio", "https://a@b.example/x"):
        r = _pedir(cliente, ha, seccion="loteria", objeto=codigo, cambio={"resultados_url": mala})
        assert r.status_code == 422 and codigo_error(r) == "ENLACE_INVALIDO", mala
    url = "https://loteria.example/resultados"
    ap = _pedir(cliente, ha, seccion="loteria", objeto=codigo, cambio={"resultados_url": url}).json()
    assert _enlaces() == (None, None, None)
    assert cliente.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", json={}, headers=hb).status_code == 200
    assert _enlaces() == (url, url, url)


def test_el_premio_minimo_se_cambia_desde_el_panel_para_todas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    (_, ha), (_, hb) = _dos_superadmins(db)

    def publicado() -> int:
        db.expire_all()
        filas = cliente.get("/parametros").json()["parametros"]
        return next(p["valor"] for p in filas if p["clave"] == "premio_minimo_pb")

    assert publicado() == 3000
    r = _pedir(cliente, ha, seccion="parametro", objeto="premio_minimo_pb", cambio={"valor": 3500})
    assert r.status_code == 201, r.text
    assert publicado() == 3000
    r = cliente.post(f"/admin/aprobaciones/{r.json()['id']}/aprobacion", json={}, headers=hb)
    assert r.status_code == 200, r.text
    # Lo leen las apps y también la regla con la que se revisa cada rifa.
    assert publicado() == 3500
    for nivel in ("verificada", "cinco_garantias"):
        assert niveles.parametros_vigentes(db, nivel).premio_minimo_pb == 3500
