"""Suspender todas las ventas: una persona, de inmediato. Reanudarlas: dos personas."""

import pytest

from app.modulos.catalogo.modelos import Parametro
from app.modulos.pagos import servicio as pagos
from tests.fabricas import crear_rifa, crear_rifador
from tests.soporte_control.ayudas import codigo_error, comprador, eventos_bitacora
from tests.soporte_control.ayudas import equipo_que_entra as equipo

URL = "/admin/ventas/suspension"
FALLA = {"motivo_codigo": "falla_pasarela", "motivo_detalle": "La pasarela no confirma los pagos desde las 10:00."}
LISTO = {"motivo_codigo": "falla_resuelta", "motivo_detalle": "La pasarela confirmó que ya funciona."}


@pytest.fixture(autouse=True)
def _ventas_abiertas(db):  # type: ignore[no-untyped-def]
    yield
    db.rollback()
    db.get(Parametro, "ventas_suspendidas").valor = False
    db.commit()


def _reservar(cliente, rifa, h, numero):  # type: ignore[no-untyped-def]
    return cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [numero]}, headers=h)


def _borrar(cliente, h, cuerpo):  # type: ignore[no-untyped-def]
    return cliente.request("DELETE", URL, json=cuerpo, headers=h)


def test_suspender_es_inmediato_y_un_pago_en_curso_termina(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    _, laura = comprador(db)
    en_pago = _reservar(cliente, rifa, laura, 427).json()
    pago = cliente.post(f"/reservas/{en_pago['id']}/pagos", json={"medio": "tarjeta"}, headers=laura).json()
    sin_pagar = _reservar(cliente, rifa, laura, 428).json()

    u, h = equipo(db, "finanzas", "Camila", "Ríos")
    assert cliente.post(URL, json={}, headers=h).status_code == 422  # el motivo es obligatorio
    r = cliente.post(URL, json=FALLA, headers=h)
    assert r.status_code == 200, r.text
    e = r.json()
    assert e["suspendidas"] is True and e["por"]["codigo"] == u.codigo and e["motivo"]["codigo"] == "falla_pasarela"
    assert codigo_error(cliente.post(URL, json=FALLA, headers=h)) == "VENTAS_YA_SUSPENDIDAS"
    assert len(eventos_bitacora(db, "configuracion.ventas_suspendidas")) == 1

    # Ni reservar ni empezar a pagar; el texto se puede mostrar tal cual.
    for r in (
        _reservar(cliente, rifa, laura, 429),
        cliente.post(f"/reservas/{sin_pagar['id']}/pagos", json={"medio": "tarjeta"}, headers=laura),
    ):
        assert r.status_code == 409 and codigo_error(r) == "VENTAS_SUSPENDIDAS", r.text
        assert r.json()["error"]["mensaje"] == e["texto_publico"]
    entorno = cliente.get("/entorno").json()
    assert entorno["ventas_suspendidas"] is True and entorno["aviso_ventas"] == e["texto_publico"]

    # Lo que ya estaba en pago termina con su boleto.
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, pago["referencia"]), "aprobado")
    r = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert r.status_code == 200
    assert [b["numero"] for g in cliente.get("/boletos", headers=laura).json()["items"] for b in g["boletos"]]


def test_reanudar_pide_a_otra_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, ha = equipo(db, "cumplimiento", "Valentina", "Ortiz")
    assert codigo_error(_borrar(cliente, ha, LISTO)) == "VENTAS_ACTIVAS"
    assert cliente.post(URL, json=FALLA, headers=ha).status_code == 200
    r = _borrar(cliente, ha, LISTO)
    assert r.status_code == 202, r.text
    assert r.json()["suspendidas"] is True and r.json()["aviso"]
    ap = r.json()["reanudacion"]
    assert codigo_error(_borrar(cliente, ha, LISTO)) == "APROBACION_PENDIENTE"
    aprobar = f"/admin/aprobaciones/{ap['id']}/aprobacion"
    r = cliente.post(aprobar, json={}, headers=ha)
    assert r.status_code == 409 and codigo_error(r) == "MISMA_PERSONA"
    _, finanzas = equipo(db, "finanzas", "Camila", "Ríos")
    assert cliente.post(aprobar, json={}, headers=finanzas).status_code == 403
    assert cliente.get(URL, headers=ha).json()["suspendidas"] is True
    _, hb = equipo(db, "superadministrador", "Daniel", "Cárdenas")
    assert cliente.get(URL, headers=ha).json()["aviso"] is None
    assert cliente.post(aprobar, json={}, headers=hb).status_code == 200
    assert cliente.get(URL, headers=ha).json()["suspendidas"] is False
    assert cliente.get("/entorno").json()["ventas_suspendidas"] is False
    rifador, _ = crear_rifador(db)
    assert _reservar(cliente, crear_rifa(db, rifador), comprador(db)[1], 7).status_code == 201


def test_quien_puede_y_por_donde(cliente, db) -> None:  # type: ignore[no-untyped-def]
    for h in (equipo(db, "moderacion")[1], comprador(db)[1]):
        r = cliente.post(URL, json=FALLA, headers=h)
        assert r.status_code == 403 and codigo_error(r) == "SIN_PERMISO"
    r = cliente.post(URL, json=FALLA, headers=equipo(db, "fiscalizacion")[1])
    assert r.status_code == 403 and codigo_error(r) == "SOLO_LECTURA"
    # El interruptor no se cambia como un parámetro más.
    cambio = {"seccion": "parametro", "objeto": "ventas_suspendidas", "cambio": {"valor": True}, **FALLA}
    cambio["motivo_codigo"] = "tarifa_proveedor"
    r = cliente.post("/admin/configuracion/cambios", json=cambio, headers=equipo(db, "superadministrador")[1])
    assert r.status_code == 409 and codigo_error(r) == "USA_SUSPENDER_VENTAS"
