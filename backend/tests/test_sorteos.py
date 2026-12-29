"""Sorteos: cierre de ventas, reporte previo, resultado en dos fuentes, ganador y liquidación (A6, R15,
R17, C11)."""

from dataclasses import dataclass
from datetime import timedelta

import pytest
from sqlalchemy import func, select, text

from app.core import reloj
from app.core.seguridad import huella, token_opaco
from app.modulos.acceso.modelos import Sesion, Usuario
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto, EstadoNumero, NumeroRifa, Reserva
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from app.modulos.sorteos import servicio
from app.modulos.sorteos.modelos import ReporteVentas, Sorteo
from tests import fabricas
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_fiscalizador,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    ir_a,
    vender,
    vender_masivo,
)

# ---- Fábricas propias -----------------------------------------------------------------------------


def _sesion_larga(db, usuario: Usuario) -> str:
    """Sesión que sigue vigente cuando las pruebas adelantan el reloj hasta el sorteo (más de 30 días)."""
    token = token_opaco()
    db.add(Sesion(usuario_id=usuario.id, token_huella=huella(token), expira_en=reloj.ahora() + timedelta(days=400)))
    db.commit()
    return token


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)


@dataclass
class Equipo:
    """Andrea aprueba la rifa; Julián captura la fuente 1; Valentina, la 2; Daniel confirma."""

    aprobo: Usuario
    t_aprobo: str
    fuente1: Usuario
    t_fuente1: str
    fuente2: Usuario
    t_fuente2: str
    confirma: Usuario
    t_confirma: str


def _equipo(db) -> Equipo:
    a, ta = crear_admin(db, "Andrea", "Gómez")
    j, tj = crear_admin(db, "Julián", "Torres")
    v, tv = crear_admin(db, "Valentina", "Ortiz")
    d, td = crear_admin(db, "Daniel", "Cárdenas")
    return Equipo(a, ta, j, tj, v, tv, d, td)


def _aprobada_por(db, rifa: Rifa, admin: Usuario) -> None:
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=admin.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()


def _rifa(db, cantidad: int = 1000, **k):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_venta", cantidad=cantidad, **k)
    return rifa, rifador, token


def _laura(db):
    return crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821")


def _cerrar(cliente, rifa: Rifa, token: str) -> dict:
    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    return r.json()


def _capturar(cliente, sorteo_id: str, token: str, fuente: int, numero: str = "5427", serie: str | None = "117"):
    return cliente.post(
        f"/admin/sorteos/{sorteo_id}/capturas",
        headers=cabeceras(token),
        json={
            "fuente": fuente,
            "nombre_fuente": "Sitio oficial de la Lotería de Medellín"
            if fuente == 1
            else "Acta del sorteo publicada por la lotería",
            "numero_premio_mayor": numero,
            "serie": serie,
            "evidencia_ref": f"evidencia-fuente-{fuente}.png",
        },
    )


def _confirmar(cliente, sorteo_id: str, token: str):
    return cliente.post(f"/admin/sorteos/{sorteo_id}/confirmacion", headers=cabeceras(token))


def _jugar(cliente, sorteo_id: str, eq: Equipo, numero: str = "5427", serie: str = "117") -> dict:
    assert _capturar(cliente, sorteo_id, eq.t_fuente1, 1, numero, serie).status_code == 200
    assert _capturar(cliente, sorteo_id, eq.t_fuente2, 2, numero, serie).status_code == 200
    r = _confirmar(cliente, sorteo_id, eq.t_confirma)
    assert r.status_code == 200, r.text
    return r.json()


def _sortear(cliente, rifa: Rifa, eq: Equipo, numero: str = "5427") -> dict:
    cierre = _cerrar(cliente, rifa, eq.t_fuente1)
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    return _jugar(cliente, cierre["sorteo_id"], eq, numero)


# ---- Cierre de ventas -----------------------------------------------------------------------------


def test_cierre_anticipado_rechazado(cliente, db):
    rifa, _, _ = _rifa(db)
    _, token = crear_admin(db)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(token))
    assert r.status_code == 409
    error = r.json()["error"]
    assert error["codigo"] == "CIERRE_ANTICIPADO"
    assert "a las 23:00" in error["mensaje"]
    assert error["detalles"]["cierre_ventas_en"].startswith(
        f"{rifa.cierre_ventas_en.astimezone(reloj.ZONA_NEGOCIO):%Y-%m-%d}"
    )
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "en_venta"


def test_cierre_a_tiempo_cierra_reservas_y_genera_reporte(cliente, db):
    rifa, _, _ = _rifa(db)
    laura, _ = _laura(db)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427], laura)
    vender_masivo(db, rifa, 10, otro, excepto={427})
    anulado = vender(db, rifa, [700], otro)[0]
    db.execute(text("UPDATE boletos SET estado = 'anulado' WHERE id = :i"), {"i": anulado.id})
    # Una reserva activa de dos números al momento del cierre.
    reserva = Reserva(
        rifa_id=rifa.id,
        usuario_id=otro.id,
        numeros=[500, 501],
        precio_unitario=80_000,
        monto_total=160_000,
        expira_en=rifa.cierre_ventas_en + timedelta(minutes=5),
    )
    db.add(reserva)
    db.flush()
    db.execute(
        text(
            "UPDATE numeros_rifa SET estado = 'reservado', reserva_id = :r WHERE rifa_id = :f AND numero IN (500, 501)"
        ),
        {"r": reserva.id, "f": rifa.id},
    )
    db.commit()

    _, token = crear_admin(db)
    cierre = _cerrar(cliente, rifa, token)
    assert cierre["estado"] == "ventas_cerradas"
    assert cierre["reservas_cerradas"] == 1
    rep = cierre["reporte"]
    assert (rep["emitidos"], rep["vendidos"], rep["no_vendidos"], rep["anulados"]) == (1000, 11, 989, 1)
    assert rep["recaudo"] == 11 * 80_000
    assert rep["radicado_operador"].startswith("RAD-SIM-") and rep["enviado_al_operador"] is True
    assert cierre["cifras"] == 3

    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "ventas_cerradas"
    assert db.get(Reserva, reserva.id).estado == "vencida"
    estados = db.scalars(
        select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero.in_([500, 501]))
    ).all()
    assert set(estados) == {EstadoNumero.DISPONIBLE}
    sorteo = db.scalar(select(Sorteo).where(Sorteo.rifa_id == rifa.id))
    assert (sorteo.intento, sorteo.estado, sorteo.cifras) == (1, "programado", 3)
    assert sorteo.fecha_sorteo == rifa.fecha_sorteo and sorteo.loteria_codigo == "medellin"
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.tipo == "reportar_boleteria"))
    assert tramite.rifa_id == rifa.id and tramite.solicitud["vendidos"] == 11
    assert 427 in tramite.solicitud["numeros_vendidos"] and 700 not in tramite.solicitud["numeros_vendidos"]

    # Cerrar otra vez no se puede.
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_EN_VENTA"


def test_trabajo_cierra_las_rifas_vencidas(db):
    vencida, _, _ = _rifa(db)
    rifador, _ = crear_rifador(db)
    lejana = crear_rifa(
        db,
        rifador,
        estado="en_venta",
        fecha_sorteo=vencida.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date() + timedelta(days=7),
    )
    ir_a(vencida.cierre_ventas_en + timedelta(minutes=1))
    assert servicio.cerrar_ventas_vencidas(db) == 1
    assert servicio.cerrar_ventas_vencidas(db) == 0  # idempotente
    db.expire_all()
    assert db.get(Rifa, vencida.id).estado == "ventas_cerradas"
    assert db.get(Rifa, lejana.id).estado == "en_venta"
    rep = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == vencida.id))
    assert rep.generado_por is None and rep.radicado_operador


def test_un_error_inesperado_en_una_rifa_no_frena_el_cierre_de_las_demas(db, monkeypatch):
    con_error, _, _ = _rifa(db)
    rifador, _ = crear_rifador(db)
    dia = con_error.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date()
    sanas = [crear_rifa(db, rifador, estado="en_venta", fecha_sorteo=dia) for _ in range(2)]
    ids = [r.id for r in (con_error, *sanas)]
    cerrar = servicio._cerrar

    def _cerrar(sesion, codigo, actor):
        if codigo == con_error.codigo:
            sesion.execute(text("SELECT 1 / 0"))  # la base falla: no es un ErrorClover y la transacción queda rota
        return cerrar(sesion, codigo, actor)

    monkeypatch.setattr(servicio, "_cerrar", _cerrar)
    ir_a(con_error.cierre_ventas_en + timedelta(minutes=1))
    assert servicio.cerrar_ventas_vencidas(db) == 2
    db.expire_all()
    assert [db.get(Rifa, i).estado for i in ids] == ["en_venta", "ventas_cerradas", "ventas_cerradas"]

    monkeypatch.setattr(servicio, "_cerrar", cerrar)
    assert servicio.cerrar_ventas_vencidas(db) == 1  # la que falló se cierra en la vuelta siguiente


# ---- Cifras y fuentes -----------------------------------------------------------------------------


def test_cifras_ganadoras_para_100_1000_y_10000_boletos(cliente, db):
    eq = _equipo(db)
    laura, _ = _laura(db)
    esperado = {100: (2, 27), 1000: (3, 427), 10_000: (4, 5427)}
    for cantidad, (cifras, ganador) in esperado.items():
        rifa, _, _ = _rifa(db, cantidad=cantidad)
        vender(db, rifa, [ganador], laura)
        final = _sortear(cliente, rifa, eq, "5427")
        assert final["cifras"] == cifras
        assert final["numero_ganador"] == f"{ganador:04d}"
        assert final["serie"] == "117"
        assert final["resultado"] == "ganador_vendido"
        assert final["boleto_ganador"]["titular_nombre_publico"] == "Laura R."
        reloj.fijar_desplazamiento(timedelta(0))


def test_rifa_de_100000_gana_con_la_serie_y_el_numero(cliente, db):
    """Tamaño «por validar» (usable en ensayo): última cifra de la serie + las 4 del número → 75427."""
    eq = _equipo(db)
    laura, token_laura = _laura(db)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100_000, precio=5_000, valor_premio=200_000_000)
    vender(db, rifa, [75427, 5427], laura)
    final = _sortear(cliente, rifa, eq, "5427")
    assert final["cifras"] == 5
    assert (final["numero_premio_mayor"], final["serie"]) == ("5427", "117")
    assert final["numero_ganador"] == "75427" and final["resultado"] == "ganador_vendido"
    assert final["boleto_ganador"]["numero"] == "75427"
    assert "serie" in final["regla"]
    mio = cliente.get(f"/rifas/{rifa.codigo}/resultado", headers=cabeceras(token_laura)).json()
    assert mio["cifras_ganadoras"] == "75427" and mio["ganaste"] is True
    assert mio["mensaje"] == "El premio mayor fue 5427, serie 117: gana el boleto 75427."
    assert mio["tus_numeros"] == [{"numero": "75427", "estado": "ganador"}, {"numero": "05427", "estado": "no_ganador"}]


def test_mismo_numero_con_distinta_serie_no_coincide(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=20))
    assert _capturar(cliente, sid, eq.t_fuente1, 1, "5427", "117").status_code == 200
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5427", "171")
    assert r.json()["coinciden"] is False
    assert r.json()["diferencias"] == [{"campo": "serie", "fuente_1": "117", "fuente_2": "171"}]
    assert r.json()["numero_ganador"] is None and r.json()["boleto_ganador"] is None
    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RESULTADOS_NO_COINCIDEN"
    # La serie es obligatoria y de 3 cifras.
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5427", None)
    assert r.status_code == 422
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5427", "17")
    assert r.status_code == 422


def test_las_dos_fuentes_deben_coincidir(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    cierre = _cerrar(cliente, rifa, eq.t_fuente1)
    ir_a(rifa.fecha_sorteo + timedelta(minutes=20))
    sid = cierre["sorteo_id"]

    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "FALTAN_FUENTES"

    assert _capturar(cliente, sid, eq.t_fuente1, 1, "5427", "117").status_code == 200
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5472", "117")
    assert r.status_code == 200 and r.json()["coinciden"] is False
    assert r.json()["diferencias"] == [{"campo": "numero_premio_mayor", "fuente_1": "5427", "fuente_2": "5472"}]
    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RESULTADOS_NO_COINCIDEN"

    # Se reemplaza la fuente 2: ahora difiere la serie.
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5427", "118")
    assert r.json()["diferencias"] == [{"campo": "serie", "fuente_1": "117", "fuente_2": "118"}]
    assert _confirmar(cliente, sid, eq.t_confirma).status_code == 409

    r = _capturar(cliente, sid, eq.t_fuente2, 2, "5427", "117")
    assert r.json()["coinciden"] is True and r.json()["diferencias"] == []
    assert _confirmar(cliente, sid, eq.t_confirma).status_code == 200

    reemplazos = db.scalar(
        select(func.count()).select_from(EventoAuditoria).where(EventoAuditoria.accion == "sorteo.captura_reemplazada")
    )
    assert reemplazos == 2
    # Ya confirmado: no se captura más.
    r = _capturar(cliente, sid, eq.t_fuente2, 2, "1111", "117")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_CONFIRMADO"


def test_separacion_de_funciones(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    _aprobada_por(db, rifa, eq.aprobo)

    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(eq.t_aprobo))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    sid = _cerrar(cliente, rifa, eq.t_fuente1)["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=20))

    # Quien aprobó la rifa no captura.
    r = _capturar(cliente, sid, eq.t_aprobo, 1)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    assert _capturar(cliente, sid, eq.t_fuente1, 1).status_code == 200
    # La misma persona no captura las dos fuentes.
    r = _capturar(cliente, sid, eq.t_fuente1, 2)
    assert r.status_code == 403 and "Ya capturaste la fuente 1" in r.json()["error"]["mensaje"]
    assert _capturar(cliente, sid, eq.t_fuente2, 2).status_code == 200

    # Ni quien capturó ni quien aprobó confirman.
    for token in (eq.t_fuente1, eq.t_fuente2, eq.t_aprobo):
        r = _confirmar(cliente, sid, token)
        assert r.status_code == 403 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"

    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_aprobo)).json()
    assert vista["separacion"]["puedes_confirmar"] is False
    assert "aprobaste esta rifa" in vista["separacion"]["razon"]
    assert [p["nombre"] for p in vista["separacion"]["aprobaron_la_rifa"]] == ["Andrea Gómez"]
    assert vista["separacion"]["fuente_1"]["nombre"] == "Julián Torres"
    vista = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(eq.t_confirma)).json()
    assert vista["separacion"]["puedes_confirmar"] is True and vista["separacion"]["razon"] is None

    r = _confirmar(cliente, sid, eq.t_confirma)
    assert r.status_code == 200
    assert r.json()["separacion"]["confirmo"]["nombre"] == "Daniel Cárdenas"


def test_captura_antes_de_la_hora_del_sorteo(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    sid = _cerrar(cliente, rifa, eq.t_fuente1)["sorteo_id"]
    r = _capturar(cliente, sid, eq.t_fuente1, 1)
    assert r.status_code == 409
    assert r.json()["error"]["codigo"] == "RESULTADO_ANTES_DEL_SORTEO"
    assert "Lotería de Medellín" in r.json()["error"]["mensaje"] and "23:00" in r.json()["error"]["mensaje"]


# ---- Ganador --------------------------------------------------------------------------------------


def test_ganador_vendido_y_los_demas_no_ganadores(cliente, db):
    eq = _equipo(db)
    rifa, _, token_rifador = _rifa(db)
    laura, token_laura = _laura(db)
    otro, token_otro = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427, 12], laura)
    vender_masivo(db, rifa, 20, otro, excepto={427, 12})

    # Antes del cierre no hay sorteo programado.
    r = cliente.get(f"/rifas/{rifa.codigo}/resultado")
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "SORTEO_NO_PROGRAMADO"

    cierre = _cerrar(cliente, rifa, eq.t_fuente1)
    assert cliente.get(f"/rifas/{rifa.codigo}/resultado").json()["estado"] == "esperando_sorteo"
    ir_a(rifa.fecha_sorteo + timedelta(minutes=5))
    assert cliente.get(f"/rifas/{rifa.codigo}/resultado").json()["estado"] == "confirmando"
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    final = _jugar(cliente, cierre["sorteo_id"], eq, "5427")
    assert final["resultado"] == "ganador_vendido" and final["estado"] == "confirmado"
    assert final["numero_ganador"] == "0427"
    assert "N.º 0427" in final["mensaje"]

    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "sorteada"
    por_estado = dict(
        db.execute(select(Boleto.estado, func.count()).where(Boleto.rifa_id == rifa.id).group_by(Boleto.estado)).all()
    )
    assert por_estado == {"ganador": 1, "no_ganador": 21}
    ganador = db.scalar(select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.estado == "ganador"))
    assert ganador.numero == 427 and ganador.titular_id == laura.id
    assert db.scalar(select(TramiteOperador).where(TramiteOperador.tipo == "registrar_resultado")) is not None

    # Resultado público (C11): sin documentos.
    r = cliente.get(f"/rifas/{rifa.codigo}/resultado")
    assert r.status_code == 200
    pub = r.json()
    assert pub["numero_premio_mayor"] == "5427" and pub["serie"] == "117"
    assert pub["cifras_ganadoras"] == "427" and pub["numero_ganador"] == "0427"
    # C11: sin sesión (o para otra persona) solo se ve el número; la ganadora ve su nombre público.
    assert pub["ganador_vendido"] is True and pub["ganador_nombre_publico"] is None
    suyo = cliente.get(f"/rifas/{rifa.codigo}/resultado", headers=cabeceras(token_laura)).json()
    assert suyo["ganaste"] is True and suyo["ganador_nombre_publico"] == "Laura R."
    assert pub["boletos_vendidos"] == 22 and pub["loteria"] == "Lotería de Medellín"
    assert [f["fuente"] for f in pub["fuentes"]] == [1, 2] and pub["fuentes"][0]["evidencia_ref"]
    assert pub["confirmado_en"] and pub["tus_numeros"] is None
    assert pub["regla"].startswith("El ganador es el boleto cuyas últimas tres cifras coinciden")
    assert "1000004821" not in r.text and "Restrepo" not in r.text
    assert "documento" not in r.text

    mio = cliente.get(f"/rifas/{rifa.codigo}/resultado", headers=cabeceras(token_laura)).json()
    assert mio["ganaste"] is True
    assert mio["tus_numeros"] == [{"numero": "0427", "estado": "ganador"}, {"numero": "0012", "estado": "no_ganador"}]
    ajeno = cliente.get(f"/rifas/{rifa.codigo}/resultado", headers=cabeceras(token_otro)).json()
    assert ajeno["ganaste"] is False and len(ajeno["tus_numeros"]) == 20

    # R15 del rifador dueño.
    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=cabeceras(token_rifador))
    assert r.status_code == 200, r.text
    r15 = r.json()
    assert r15["estado_visible"] == "Sorteada"
    assert r15["cierre"]["vendidos"] == 22 and r15["cierre"]["no_vendidos"] == 978
    assert r15["cierre"]["recaudo"] == 22 * 80_000
    assert r15["reporte_previo"]["radicado"].startswith("RAD-SIM-")
    assert r15["ganador"] == {"numero": "0427", "nombre_publico": "Comprador"}  # sin alias
    assert "1000004821" not in r.text
    _, token_ajeno = crear_rifador(db)
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=cabeceras(token_ajeno)).status_code == 404


def test_ganador_no_vendido_y_segundo_intento(cliente, db):
    eq = _equipo(db)
    rifa, _, token_rifador = _rifa(db)
    laura, _ = _laura(db)
    vender(db, rifa, [234], laura)
    vender_masivo(db, rifa, 9, laura, excepto={234, 427})

    final = _sortear(cliente, rifa, eq, "5427")
    assert final["resultado"] == "ganador_no_vendido"
    assert final["numero_ganador"] == "0427" and final["boleto_ganador"] is None
    sig = final["siguiente_intento"]
    assert sig["intento"] == 2
    primera = rifa.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO)
    segunda = primera + timedelta(days=7)
    assert sig["fecha_sorteo"].startswith(segunda.strftime("%Y-%m-%dT23:00"))
    assert final["mensaje"] == (
        "El número 427 no se vendió. El premio se sortea de nuevo entre los 10 boletos vendidos con el "
        f"sorteo de la Lotería de Medellín del {segunda:%d/%m/%Y}."
    )

    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "ganador_no_vendido"
    assert set(db.scalars(select(Boleto.estado).where(Boleto.rifa_id == rifa.id))) == {"vigente"}

    pub = cliente.get(f"/rifas/{rifa.codigo}/resultado").json()
    assert pub["estado"] == "confirmado" and pub["ganador_vendido"] is False
    assert pub["ganador_nombre_publico"] is None
    assert pub["nuevo_sorteo"]["intento"] == 2 and pub["mensaje"].startswith("El número 427 no se vendió")
    r15 = cliente.get(f"/rifador/rifas/{rifa.codigo}/sorteo", headers=cabeceras(token_rifador)).json()
    assert r15["estado_visible"] == "Ganador no vendido" and r15["ganador"] is None
    vivo = cliente.get(f"/rifas/{rifa.codigo}/sorteo-en-vivo").json()
    assert vivo["loteria"]["intento"] == 2 and vivo["loteria"]["anterior"]["numero_ganador"] == "0427"
    assert vivo["rifa"]["fecha_sorteo"] == vivo["loteria"]["fecha"]

    # Intento 2: sale 1234 → gana el 0234, que sí se vendió.
    ir_a(segunda + timedelta(minutes=30))
    final2 = _jugar(cliente, sig["id"], eq, "1234")
    assert final2["intento"] == 2 and final2["resultado"] == "ganador_vendido"
    assert final2["numero_ganador"] == "0234"
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "sorteada"
    pub = cliente.get(f"/rifas/{rifa.codigo}/resultado").json()
    assert pub["intento"] == 2 and pub["numero_ganador"] == "0234" and pub["nuevo_sorteo"] is None


def test_ganador_no_vendido_sin_regla_de_nuevo_sorteo(cliente, db):
    eq = _equipo(db)
    rifa, _, _ = _rifa(db)
    congelados = dict(rifa.parametros_congelados)
    congelados["regla_ganador_no_vendido"] = "decide_el_panel"
    rifa.parametros_congelados = congelados
    db.commit()
    final = _sortear(cliente, rifa, eq, "5427")
    assert final["resultado"] == "ganador_no_vendido" and final["siguiente_intento"] is None
    assert "lo decide el panel" in final["mensaje"]
    db.expire_all()
    assert db.get(Rifa, rifa.id).estado == "ganador_no_vendido"
    assert db.scalar(select(func.count()).select_from(Sorteo).where(Sorteo.rifa_id == rifa.id)) == 1


# ---- Liquidación ----------------------------------------------------------------------------------


def test_liquidacion_del_ejemplo_de_la_moto(cliente, db):
    eq = _equipo(db)
    rifa, _, token_rifador = _rifa(db)
    laura, _ = _laura(db)
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender(db, rifa, [427], laura)
    vender_masivo(db, rifa, 899, otro, excepto={427})

    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(eq.t_confirma))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "RIFA_NO_SORTEADA"

    _sortear(cliente, rifa, eq, "5427")
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(eq.t_confirma))
    assert r.status_code == 201, r.text
    liq = r.json()
    assert liq["boletos_vendidos"] == 900 and liq["ventas"] == 72_000_000
    assert liq["costo_pasarela"] == 2_088_000
    assert (liq["derechos_pagados"], liq["derechos_causados"], liq["devolucion_derechos"]) == (
        11_200_000,
        10_080_000,
        1_120_000,
    )
    assert (liq["comision_pagada"], liq["comision_causada"], liq["devolucion_comision"]) == (
        6_400_000,
        5_760_000,
        640_000,
    )
    assert liq["desembolso"] == 71_672_000
    assert liq["pagado_por_adelantado"] == 18_240_000 and liq["poliza_pagada"] == 640_000
    assert liq["neto_despues_de_costos"] == 53_432_000 and liq["neto_despues_del_premio"] == 21_432_000
    assert liq["estado_desembolso"] == "espera_entrega"
    assert liq["nota"] == "Se desembolsa cuando la entrega del premio esté registrada."
    porcentajes = {p["clave"]: p for p in liq["porcentajes"]}
    assert porcentajes["derechos_explotacion_pb"]["texto"] == "14 %"
    assert porcentajes["derechos_explotacion_pb"]["fuente"] == "ley"
    assert porcentajes["pasarela_pb"]["texto"] == "2,9 %" and porcentajes["pasarela_pb"]["fuente"] == "supuesto"
    assert porcentajes["comision_plataforma_pb"]["texto"] == "8 %"

    # Asientos: una transacción que cuadra.
    movs = db.scalars(select(MovimientoContable).where(MovimientoContable.rifa_id == rifa.id)).all()
    assert len({m.transaccion_id for m in movs}) == 1
    assert sum(m.debito for m in movs) == sum(m.credito for m in movs) == 72_000_000 + 1_120_000 + 640_000
    saldo: dict[str, int] = {}
    for m in movs:
        saldo[m.cuenta] = saldo.get(m.cuenta, 0) + m.debito - m.credito
    assert saldo == {
        "custodia_compradores": 72_000_000,
        "pasarela_costos": -2_088_000,
        "rifador_por_pagar": -71_672_000,
        "derechos_por_pagar_operador": 1_120_000,
        "comision_cobrada_anticipada": 640_000,
    }
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.tipo == "liquidar_derechos"))
    assert tramite.solicitud["derechos_causados"] == 10_080_000

    # Dos veces no.
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(eq.t_confirma))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "LIQUIDACION_EXISTENTE"

    # R17 del rifador dueño, y lectura del panel.
    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token_rifador))
    assert r.status_code == 200 and r.json()["desembolso"] == 71_672_000
    _, token_ajeno = crear_rifador(db)
    assert cliente.get(f"/rifador/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token_ajeno)).status_code == 404
    _, token_fiscal = crear_fiscalizador(db)
    r = cliente.get(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token_fiscal))
    assert r.status_code == 200 and r.json()["desembolso"] == 71_672_000
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/liquidacion", headers=cabeceras(token_fiscal))
    assert r.status_code == 403


# ---- Permisos -------------------------------------------------------------------------------------


def test_fiscalizador_lee_pero_no_cierra_captura_ni_confirma(cliente, db):
    eq = _equipo(db)
    _, token_fiscal = crear_fiscalizador(db)
    rifa, _, _ = _rifa(db)
    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=cabeceras(token_fiscal))
    assert r.status_code == 403
    sid = _cerrar(cliente, rifa, eq.t_fuente1)["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=20))
    assert _capturar(cliente, sid, token_fiscal, 1).status_code == 403
    assert _capturar(cliente, sid, eq.t_fuente1, 1).status_code == 200
    assert _capturar(cliente, sid, eq.t_fuente2, 2).status_code == 200
    assert _confirmar(cliente, sid, token_fiscal).status_code == 403

    r = cliente.get("/admin/sorteos", params={"estado": "programado"}, headers=cabeceras(token_fiscal))
    assert r.status_code == 200
    pagina = r.json()
    assert (pagina["total"], pagina["pagina"], pagina["por_pagina"], pagina["paginas"]) == (1, 1, 20, 1)
    assert [s["id"] for s in pagina["items"]] == [sid] and pagina["items"][0]["coinciden"] is True
    vacia = cliente.get("/admin/sorteos", params={"estado": "confirmado"}, headers=cabeceras(token_fiscal)).json()
    assert vacia["items"] == [] and vacia["total"] == 0
    r = cliente.get("/admin/sorteos", params={"pagina": 2, "por_pagina": 1}, headers=cabeceras(token_fiscal))
    assert r.json()["items"] == [] and r.json()["total"] == 1
    r = cliente.get(f"/admin/sorteos/{sid}", headers=cabeceras(token_fiscal))
    assert r.status_code == 200
    assert r.json()["separacion"]["puedes_capturar"] is False
    assert r.json()["separacion"]["razon"] == "Tu rol solo permite consultar."
    assert r.json()["reporte"]["vendidos"] == 0
    # Un comprador no entra al panel.
    _, token_comprador = crear_usuario(db)
    assert cliente.get("/admin/sorteos", headers=cabeceras(token_comprador)).status_code == 403
