"""R14 · Panel de la rifa: ventas en vivo de UNA rifa del rifador (solo lectura).

Contrato:
    ventas(db, rifa) -> dict              # hoy, total, compradores, compras, departamentos, últimos 7 días, reservas
    ventas_recientes(db, rifa, pag) -> Pagina[dict]   # una fila por compra, sin documento ni contacto
    de_todas(db, rifador) -> list[dict]   # las dos anteriores de cada rifa en venta (R6)
    numero(db, rifa, n) -> dict           # estado de un número y, si se vendió, el alias y cuándo

Una «compra» es un pago (los boletos que emitió). Los boletos sin pago (cargados a mano en ensayo) cuentan
cada uno como una compra. Los días se cuentan en hora de Bogotá. Nada de esto escribe en la base.
"""

import uuid
from datetime import date, time, timedelta
from typing import Any

from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import numeros
from app.modulos.boletos import servicio as boletos
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoReserva, Reserva
from app.modulos.jugadores import municipios
from app.modulos.jugadores.modelos import DatosJugador, Municipio, UbicacionCompra
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas import garantias
from app.modulos.rifas.modelos import EstadoRifa, Rifa

DIAS_GRAFICA = 7  # R14: «boletos por día de los últimos 7 días» (diseño de la pantalla, no regla legal)
MINIMO_COMPRADORES = 3  # con menos, el departamento diría dónde está una persona
MAXIMO_DEPARTAMENTOS = 6
ALIAS_SIN_ALIAS = "Comprador"
MEDIOS_VISIBLES = {
    "pse": "PSE",
    "tarjeta": "Tarjeta",
    "nequi": "Nequi",
    "daviplata": "Daviplata",
    "bre_b": "Llave Bre-B",
    "bancolombia": "Bancolombia",
}


def _vigentes(rifa_id: uuid.UUID) -> Any:
    return (Boleto.rifa_id == rifa_id, Boleto.estado != EstadoBoleto.ANULADO)


def _dia_bogota() -> Any:
    """Fecha del boleto en hora de Bogotá, calculada en SQL (no depende de la zona de la conexión)."""
    return cast(func.timezone(reloj.ZONA_NEGOCIO.key, Boleto.emitido_en), Date)


def _plural(n: int, uno: str, varios: str) -> str:
    return f"{n:,}".replace(",", ".") + f" {uno if n == 1 else varios}"


def por_departamento(db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
    """Boletos por departamento, de mayor a menor. El lugar es el de la compra; si no se supo, el del registro.

    Con pocos compradores se sabría dónde está una persona (las compras recientes dicen el alias): un departamento
    solo se nombra desde `MINIMO_COMPRADORES`; los demás van juntos. Si ninguno llega, la lista sale vacía."""
    de_la_rifa = select(Reserva.id).where(Reserva.rifa_id == rifa_id)
    lugar = (
        select(UbicacionCompra.reserva_id, UbicacionCompra.municipio)
        .where(UbicacionCompra.reserva_id.in_(de_la_rifa), UbicacionCompra.municipio.is_not(None))
        .order_by(UbicacionCompra.reserva_id, UbicacionCompra.registrada_en.desc())
        .distinct(UbicacionCompra.reserva_id)
        .subquery()
    )
    filas = db.execute(
        select(Municipio.departamento, func.count(), func.count(func.distinct(Boleto.titular_id)))
        .select_from(Boleto)
        .outerjoin(lugar, lugar.c.reserva_id == Boleto.reserva_id)
        .outerjoin(DatosJugador, DatosJugador.usuario_id == Boleto.titular_id)
        .outerjoin(Municipio, Municipio.codigo == func.coalesce(lugar.c.municipio, DatosJugador.municipio))
        .where(*_vigentes(rifa_id))
        .group_by(Municipio.departamento)
        .order_by(func.count().desc(), Municipio.departamento)
    ).all()
    con_nombre = [(d, int(n)) for d, n, personas in filas if d and personas >= MINIMO_COMPRADORES][
        :MAXIMO_DEPARTAMENTOS
    ]
    if not con_nombre:
        return []
    otros = sum(int(n) for _, n, _ in filas) - sum(n for _, n in con_nombre)
    salida = [{"nombre": municipios.nombre_propio(d), "boletos": n} for d, n in con_nombre]
    return salida + ([{"nombre": "Otros o sin dato", "boletos": otros}] if otros else [])


@en_su_moneda
def ventas(db: Session, rifa: Rifa) -> dict[str, Any]:
    ahora = reloj.ahora()
    hoy = ahora.date()
    emitidos = rifa.cantidad_boletos or 0
    total_boletos, total_recaudo = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))
    hoy_boletos, hoy_recaudo = numeros.ventas(db, [rifa.id], desde=reloj.en_bogota(hoy, time.min)).get(rifa.id, (0, 0))
    compradores = db.scalar(select(func.count(func.distinct(Boleto.titular_id))).where(*_vigentes(rifa.id))) or 0

    # La misma cuenta de `ventas_recientes`: un pago es una compra, y un boleto sin pago también.
    compra = func.coalesce(Boleto.pago_id, Boleto.id)
    compras = db.scalar(select(func.count(func.distinct(compra))).where(*_vigentes(rifa.id))) or 0

    desde = hoy - timedelta(days=DIAS_GRAFICA - 1)
    dia = _dia_bogota()
    por_fecha: dict[date, tuple[int, int]] = {
        f: (int(n), int(t))
        for f, n, t in db.execute(
            select(dia, func.count(), func.coalesce(func.sum(Boleto.precio_pagado), 0))
            .where(*_vigentes(rifa.id), Boleto.emitido_en >= reloj.en_bogota(desde, time.min))
            .group_by(dia)
        )
    }
    por_dia = []
    for i in range(DIAS_GRAFICA):
        f = desde + timedelta(days=i)
        n, t = por_fecha.get(f, (0, 0))
        por_dia.append({"fecha": f, "boletos": n, "recaudo": t})

    # Reservas que siguen vivas en este instante (las vencidas que el trabajo aún no liberó no cuentan).
    activas = (Reserva.rifa_id == rifa.id, Reserva.estado == EstadoReserva.ACTIVA, Reserva.expira_en > ahora)
    reservados = db.scalar(select(func.coalesce(func.sum(func.cardinality(Reserva.numeros)), 0)).where(*activas))
    proxima = db.scalar(select(func.min(Reserva.expira_en)).where(*activas))

    porcentaje = (total_boletos * 100) // emitidos if emitidos else 0
    return {
        "rifa_codigo": rifa.codigo,
        "estado": rifa.estado,
        "estado_visible": garantias.estado_visible(rifa),
        "actualizado_en": ahora,
        "emitidos": emitidos,
        "hoy": {
            "boletos": hoy_boletos,
            "recaudo": hoy_recaudo,
            "texto": f"{_plural(hoy_boletos, 'boleto', 'boletos')} · {formato_pesos(hoy_recaudo)}",
        },
        "total": {
            "boletos": total_boletos,
            "recaudo": total_recaudo,
            "porcentaje": porcentaje,
        },
        "compradores_distintos": compradores,
        "compras": compras,
        "por_departamento": por_departamento(db, rifa.id),
        "por_dia": por_dia,
        "reservados_ahora": int(reservados or 0),
        "proxima_reserva_vence": proxima.astimezone(reloj.ZONA_NEGOCIO) if proxima else None,
    }


def de_todas(db: Session, rifador: Usuario) -> list[dict[str, Any]]:
    """Las rifas en venta de esta persona, la que se sortea primero de primera."""
    q = select(Rifa).where(Rifa.rifador_id == rifador.id, Rifa.estado == EstadoRifa.EN_VENTA)
    tres = Paginacion(pagina=1, por_pagina=3)
    return [
        {"ventas": ventas(db, r), "recientes": ventas_recientes(db, r, tres).items}
        for r in db.scalars(q.order_by(Rifa.fecha_sorteo, Rifa.codigo))
    ]


def ventas_recientes(db: Session, rifa: Rifa, pag: Paginacion) -> Pagina[dict[str, Any]]:
    """Compras más recientes primero. De quien compró, solo el alias."""
    compra = func.coalesce(Boleto.pago_id, Boleto.id).label("compra")
    grupos = (
        select(
            compra,
            Boleto.titular_id,
            func.array_agg(Boleto.numero).label("numeros"),
            func.sum(Boleto.precio_pagado).label("total"),
            func.max(Boleto.emitido_en).label("hora"),
            Boleto.pago_id,
        )
        .where(*_vigentes(rifa.id))
        .group_by(compra, Boleto.pago_id, Boleto.titular_id)
        .subquery()
    )
    total = db.scalar(select(func.count()).select_from(grupos)) or 0
    filas = db.execute(
        select(
            grupos.c.titular_id,
            grupos.c.numeros,
            grupos.c.total,
            grupos.c.hora,
            Pago.medio,
            Usuario.alias,
        )
        .outerjoin(Pago, Pago.id == grupos.c.pago_id)
        .outerjoin(Usuario, Usuario.id == grupos.c.titular_id)
        .order_by(grupos.c.hora.desc(), grupos.c.compra)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    fichas = proveedores.obtener("relaciones").fichas(db, {f.titular_id for f in filas})
    items = []
    for titular, nums, monto, hora, medio, alias in filas:
        ordenados = sorted(nums)
        items.append(
            {
                "alias": alias or ALIAS_SIN_ALIAS,
                "nombre_publico": alias or ALIAS_SIN_ALIAS,  # quien rifa no ve el nombre de quien compra
                "foto_url": (fichas.get(titular) or {}).get("foto_url"),  # solo si la muestra
                "numeros": ", ".join(numeros.formato_numero(n, rifa.cantidad_boletos) for n in ordenados),
                "cantidad": len(ordenados),
                "total": int(monto),
                "medio": medio,
                "medio_visible": MEDIOS_VISIBLES.get(medio) if medio else None,
                "hora": hora.astimezone(reloj.ZONA_NEGOCIO),
            }
        )
    return pag.armar(items, total)


def numero(db: Session, rifa: Rifa, n: int) -> dict[str, Any]:
    """Un número de mi rifa. De quien lo compró, solo el alias: lo mismo que ya dicen las compras recientes."""
    visto = boletos.buscar_numero(db, rifa.codigo, n)
    fila = db.execute(
        select(Usuario.alias, Boleto.emitido_en)
        .select_from(Boleto)
        .outerjoin(Usuario, Usuario.id == Boleto.titular_id)
        .where(*_vigentes(rifa.id), Boleto.numero == n)
    ).first()
    return {
        "numero": n,
        "texto": visto["texto"],
        "estado": visto["estado"],
        "alias": (fila.alias or ALIAS_SIN_ALIAS) if fila else None,
        "comprado_en": fila.emitido_en.astimezone(reloj.ZONA_NEGOCIO) if fila else None,
    }
