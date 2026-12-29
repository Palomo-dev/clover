"""Escenario de las pruebas del respaldo: una rifa con respaldo activo, ya sorteada, que ganó Laura."""

from datetime import timedelta
from typing import Any

from sqlalchemy import select

from app.core import reloj
from app.modulos.dinero_entrega.modelos import Entrega
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.rifas.modelos import Rifa
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a

COTIZACION = {
    "proveedor": "Motos Medellín S.A.S.",
    "descripcion": "Moto Yamaha MT-03 2027",
    "valor": 31_500_000,
    "mismo_premio": True,
    "archivo_ref": "cotizacion.pdf",
}
COMPRA = {"mismo_o_equivalente": True, "rifador_no_entrego": True}
ACTA = {"acta_ref": "acta-clover.pdf", "foto_ref": "foto-entrega.jpg", "serial": "MT03-2027-88", "lugar": "Cali"}
PEDIDO = {"motivo": "no_entregado", "direccion": "Carrera 1 # 2-3, Cali"}


def bien(r) -> Any:  # type: ignore[no-untyped-def]
    assert r.status_code in (200, 201), r.text
    return r.json()


def error(r, estado: int, codigo: str) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    assert r.status_code == estado, r.text
    assert r.json()["error"]["codigo"] == codigo, r.text
    return r.json()["error"]


def sorteada(cliente, db, vendidos_extra: int = 899, **k: Any) -> tuple[a.Escenario, str]:
    """Rifa con respaldo, sorteada, con la identidad de Laura verificada. Devuelve también su boleto."""
    esc = a.escenario(cliente, db, vendidos_extra=vendidos_extra, **k)
    f.respaldar(db, esc.rifa)
    a.sortear(cliente, db, esc)
    boleto = a.boleto_ganador(cliente, esc)
    assert a.verificar(cliente, esc, boleto).status_code == 200
    return esc, boleto


def vencer(db, esc: a.Escenario) -> None:  # type: ignore[no-untyped-def]
    db.expire_all()
    e = db.scalar(select(Entrega).where(Entrega.rifa_id == esc.rifa.id))
    f.ir_a(e.vence_en + timedelta(minutes=1))


def pedir(cliente, esc: a.Escenario, boleto: str) -> str:
    return bien(cliente.post(f"/premios/{boleto}/respaldo", headers=esc.laura.h, json=PEDIDO))["caso"]["codigo"]


def por_aprobar(cliente, db, esc: a.Escenario, boleto: str, **cambios: Any) -> str:
    """Pedido, el rifador dijo que no, y cotizado."""
    vencer(db, esc)
    caso = pedir(cliente, esc, boleto)
    url = f"/admin/respaldos/casos/{caso}"
    h = esc.eq.andrea.h
    bien(cliente.post(f"{url}/llamadas", headers=h, json={"resultado": "no_va_a_entregar", "nota": "No tiene plata."}))
    bien(cliente.put(f"{url}/cotizacion", headers=h, json={**COTIZACION, **cambios}))
    return caso


def comprada(cliente, db, esc: a.Escenario, boleto: str, **cambios: Any) -> str:
    caso = por_aprobar(cliente, db, esc, boleto, **cambios)
    url = f"/admin/respaldos/casos/{caso}/compra"
    bien(cliente.post(url, headers=esc.eq.andrea.h, json=COMPRA))
    bien(cliente.post(url, headers=esc.eq.camila.h, json=COMPRA))
    return caso


def aportar_al_fondo(cliente, esc: a.Escenario, valor: int, referencia: str = "TRF-0001") -> None:
    datos = {
        "valor": valor,
        "referencia": referencia,
        "motivo_codigo": "aporte_inicial",
        "motivo_detalle": "Aporte inicial de Clover al fondo.",
    }
    ap = bien(cliente.post("/admin/respaldos/fondo/aportes", headers=esc.eq.camila.h, json=datos))
    bien(cliente.post(f"/admin/aprobaciones/{ap['codigo']}/aprobacion", headers=esc.eq.sofia.h, json={}))


def asientos(db, rifa: Rifa, clave: str) -> dict[str, int]:  # type: ignore[no-untyped-def]
    """{cuenta: débito - crédito} de los movimientos cuya descripción contiene `clave`."""
    db.expire_all()
    salida: dict[str, int] = {}
    for m in db.scalars(
        select(MovimientoContable).where(
            MovimientoContable.rifa_id == rifa.id, MovimientoContable.descripcion.contains(clave)
        )
    ):
        salida[m.cuenta] = salida.get(m.cuenta, 0) + m.debito - m.credito
    return salida


def hoy_mas(dias: int) -> str:
    return (reloj.hoy_bogota() + timedelta(days=dias)).isoformat()
