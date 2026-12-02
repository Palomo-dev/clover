"""Escenario común de las pruebas del módulo dinero_entrega.

- Equipo del panel con roles finos: Andrea (operaciones) aprueba la rifa; Julián y Valentina (administradores)
  capturan las dos fuentes; Daniel (superadministrador) confirma; Camila y Sofía son de Finanzas.
- Laura compra por la API y la pasarela simulada (con pago real en `pagos`), así hay qué conciliar y contracargar.
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import MovimientoContable, Pago
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a, vender_masivo


@dataclass
class Persona:
    u: Usuario
    t: str

    @property
    def h(self) -> dict[str, str]:
        return cabeceras(self.t)


@dataclass
class Equipo:
    andrea: Persona  # operaciones, aprobó la rifa, cierra entregas
    julian: Persona  # captura fuente 1
    valentina: Persona  # captura fuente 2
    daniel: Persona  # superadministrador, confirma
    camila: Persona  # finanzas
    sofia: Persona  # finanzas
    fiscal: Persona  # fiscalización (solo lectura)


def equipo(db) -> Equipo:
    def p(roles: tuple[str, ...], nombres: str, apellidos: str) -> Persona:
        return Persona(*crear_usuario(db, roles, nombres, apellidos))

    return Equipo(
        p(("operaciones",), "Andrea", "Gómez"),
        p(("administrador",), "Julián", "Torres"),
        p(("administrador",), "Valentina", "Ortiz"),
        p(("superadministrador",), "Daniel", "Cárdenas"),
        p(("finanzas",), "Camila", "Ríos"),
        p(("finanzas",), "Sofía", "Mejía"),
        p(("fiscalizacion",), "Fiscal", "Uno"),
    )


@dataclass
class Escenario:
    eq: Equipo
    rifa: Rifa
    rifador: Persona
    laura: Persona
    pago: Pago


def comprar(cliente, db, rifa: Rifa, persona: Persona, numeros: list[int], resultado: str = "aprobado") -> Pago:
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros}, headers=persona.h)
    assert r.status_code == 201, r.text
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "tarjeta"}, headers=persona.h)
    assert p.status_code == 201, p.text
    db.expire_all()
    pago = pagos.obtener_pago(db, p.json()["referencia"])
    cuerpo, firma = pagos.aviso_simulado(pago, resultado)
    assert (
        cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma}).status_code == 200
    )
    db.expire_all()
    return pagos.obtener_pago(db, pago.referencia)


def escenario(
    cliente, db, vendidos_extra: int = 899, precio: int = 80_000, valor_premio: int = 32_000_000
) -> Escenario:
    eq = equipo(db)
    rifador = Persona(*crear_rifador(db))
    rifa = crear_rifa(db, rifador.u, estado="en_venta", precio=precio, valor_premio=valor_premio)
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=eq.andrea.u.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()
    laura = Persona(*crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    pago = comprar(cliente, db, rifa, laura, [427])
    if vendidos_extra:
        otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
        vender_masivo(db, rifa, vendidos_extra, otro, excepto={427})
    return Escenario(eq, rifa, rifador, laura, pago)


def sortear(cliente, db, esc: Escenario, numero: str = "5427", serie: str = "117") -> dict[str, Any]:
    eq, rifa = esc.eq, esc.rifa
    ir_a(rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/cierre-ventas", headers=eq.julian.h)
    assert r.status_code == 200, r.text
    sorteo_id = r.json()["sorteo_id"]
    ir_a(rifa.fecha_sorteo + timedelta(minutes=41))
    for fuente, quien in ((1, eq.julian), (2, eq.valentina)):
        c = cliente.post(
            f"/admin/sorteos/{sorteo_id}/capturas",
            headers=quien.h,
            json={
                "fuente": fuente,
                "nombre_fuente": f"Fuente {fuente}",
                "numero_premio_mayor": numero,
                "serie": serie,
                "evidencia_ref": f"evidencia-{fuente}.png",
            },
        )
        assert c.status_code == 200, c.text
    c = cliente.post(f"/admin/sorteos/{sorteo_id}/confirmacion", headers=eq.daniel.h)
    assert c.status_code == 200, c.text
    db.expire_all()
    return c.json()


def boleto_ganador(cliente, esc: Escenario) -> str:
    r = cliente.get("/premios", headers=esc.laura.h)
    assert r.status_code == 200, r.text
    assert len(r.json()) == 1
    return r.json()[0]["boleto_id"]


def verificar(cliente, esc: Escenario, boleto: str, escenario_: str = "aprobada", **extra: Any):
    return cliente.post(
        f"/premios/{boleto}/verificacion",
        headers=esc.laura.h,
        json={
            "cedula_frente_ref": "frente.jpg",
            "cedula_reverso_ref": "reverso.jpg",
            "selfie_ref": "selfie.jpg",
            "biometria_autorizada": True,
            "escenario": escenario_,
            **extra,
        },
    )


def proponer(cliente, esc: Escenario, dias: int = 2, **extra: Any):
    fecha = (reloj.hoy_bogota() + timedelta(days=dias)).isoformat()
    datos = {
        "fecha": fecha,
        "franja": "09:00-12:00",
        "lugar": "Calle 10 # 5-20, Cali",
        "quien_entrega": "Andrés Gómez",
        "telefono": "3001234567",
        **extra,
    }
    return cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/propuesta", headers=esc.rifador.h, json=datos)


ACTA = {
    "serial": "ME1RH0123",
    "foto_premio_ref": "foto-premio.jpg",
    "tarjeta_propiedad_ref": "tarjeta.pdf",
    "firma_entrega_ref": "firma-entrega.png",
    "firma_recibe_ref": "firma-recibe.png",
    "declaracion_rifador_aceptada": True,
    "autoriza_fotos": True,
}


def codigo(cliente, esc: Escenario) -> str:
    """A-18: el ganador pide un código nuevo (se muestra una sola vez) para dárselo al rifador."""
    boleto = boleto_ganador(cliente, esc)
    r = cliente.post(f"/premios/{boleto}/codigo", headers=esc.laura.h)
    assert r.status_code == 200, r.text
    return r.json()["codigo"]


def con_codigo(cliente, esc: Escenario, **extra: Any) -> dict[str, Any]:
    """El acta de ejemplo con el código de verificación del ganador."""
    return {**ACTA, "codigo_verificacion": codigo(cliente, esc), **extra}


def hasta_acta(cliente, db, esc: Escenario) -> str:
    """Ganador verificado, entrega agendada para pasado mañana, declaración subida y acta registrada ese día."""
    boleto = boleto_ganador(cliente, esc)
    assert verificar(cliente, esc, boleto).status_code == 200
    assert proponer(cliente, esc).status_code == 200
    r = cliente.post(
        f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={"direccion": "Carrera 1 # 2-3, Cali"}
    )
    assert r.status_code == 200, r.text
    assert (
        cliente.put(
            f"/premios/{boleto}/declaracion", headers=esc.laura.h, json={"archivo_ref": "declaracion.pdf"}
        ).status_code
        == 200
    )
    ir_a(reloj.ahora() + timedelta(days=2))
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=con_codigo(cliente, esc)
    )
    assert r.status_code == 200, r.text
    return boleto


def cerrar_entrega(cliente, esc: Escenario) -> dict[str, Any]:
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/cierre",
        headers=esc.eq.andrea.h,
        json={
            "revisado": True,
            "revision": {
                k: True
                for k in ("acta_nombre_boleto", "acta_firmas", "declaracion_firmada", "fecha_entrega", "serial_factura")
            },
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def liquidar(cliente, esc: Escenario) -> dict[str, Any]:
    r = cliente.post(f"/admin/rifas/{esc.rifa.codigo}/liquidacion", headers=esc.eq.camila.h)
    assert r.status_code == 201, r.text
    return r.json()


def libro_cuadra(db) -> None:
    """Débitos = créditos en total y en cada transacción."""
    db.expire_all()
    debitos, creditos = db.execute(
        select(func.sum(MovimientoContable.debito), func.sum(MovimientoContable.credito))
    ).one()
    assert debitos == creditos
    malas = db.execute(
        select(MovimientoContable.transaccion_id)
        .group_by(MovimientoContable.transaccion_id)
        .having(func.sum(MovimientoContable.debito) != func.sum(MovimientoContable.credito))
    ).all()
    assert malas == []


def saldo(db, cuenta: str, rifa_id=None) -> int:
    db.expire_all()
    q = select(func.coalesce(func.sum(MovimientoContable.debito - MovimientoContable.credito), 0)).where(
        MovimientoContable.cuenta == cuenta
    )
    if rifa_id is not None:
        q = q.where(MovimientoContable.rifa_id == rifa_id)
    return int(db.scalar(q))


def aviso_banco(cliente, desembolso: str, quien: Persona, resultado: str = "pagada", evento_id: str | None = None):
    return cliente.post(
        f"/ensayo/banco/{desembolso}/resultado", headers=quien.h, json={"resultado": resultado, "evento_id": evento_id}
    )
