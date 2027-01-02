"""Reportes de fiscalización del módulo: «Sorteos y pruebas», «Boletos sellados» y «Transmisiones».

Los campos son los del diseño aprobado (`app/documentos/ejemplos.py`). Se aportan con `auditoria.reportes.registrar`.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.documentos.archivos import Campo
from app.modulos.auditoria.reportes import ReporteFiscal
from app.modulos.boletos.modelos import Boleto
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import comun, senales, transmision
from app.modulos.transparencia.modelos import (
    Ancla,
    EstadoTransmision,
    Huella,
    ListaVendidos,
    Lote,
    SorteoGna,
    TipoHuella,
    Transmision,
)

MAXIMO_BOLETOS = 100_000


def _hora(v: datetime | None) -> datetime | None:
    return reloj.en_zona(v) if v else None


def _entre(q: Any, columna: Any, desde: datetime | None, hasta: datetime | None) -> Any:
    if desde:
        q = q.where(columna >= desde)
    if hasta:
        q = q.where(columna < hasta)
    return q


def _por_id(rifas: list[Rifa]) -> dict[uuid.UUID, Rifa]:
    return {r.id: r for r in rifas}


def _ganador(s: SorteoGna) -> str | None:
    if s.numero_ganador is None:
        return None
    numero = comun.numero_boleto(s.numero_ganador, s.cifras)
    return str(numero) if s.vendido else f"{numero} sin vender"


def sorteos(db: Session, rifas: list[Rifa], desde: datetime | None, hasta: datetime | None) -> list[dict[str, Any]]:
    """Un renglón por intento con número aleatorio, por la fecha del sorteo."""
    por_id = _por_id(rifas)
    listas = {
        x.rifa_id: x.cerrada_en for x in db.scalars(select(ListaVendidos).where(ListaVendidos.rifa_id.in_(por_id)))
    }
    q = _entre(select(SorteoGna).where(SorteoGna.rifa_id.in_(por_id)), SorteoGna.programado_para, desde, hasta)
    salida = []
    for s in db.scalars(q.order_by(SorteoGna.programado_para, SorteoGna.intento)):
        r = por_id[s.rifa_id]
        prueba = f"PS-{r.codigo.removeprefix('RF-')}" + (f"-{s.intento}" if s.intento > 1 else "")
        salida.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "lista": _hora(listas.get(r.id)),
                "pedido": _hora(s.solicitud_en),
                "recibido": _hora(s.recibido_en),
                "ganador": _ganador(s),
                "prueba": prueba if s.numero_aleatorio is not None else None,
                "transaccion": s.respuesta_ref,
            }
        )
    return salida


def boletos(db: Session, rifas: list[Rifa], desde: datetime | None, hasta: datetime | None) -> list[dict[str, Any]]:
    """Un renglón por boleto, por la fecha de su huella (la de la compra)."""
    por_id = _por_id(rifas)
    q = (
        select(Boleto.numero, Boleto.rifa_id, Huella.huella, Lote, Ancla.confirmado_en, Ancla.altura_block)
        .join(Boleto, Boleto.id == Huella.boleto_id)
        .outerjoin(Lote, Lote.id == Huella.lote_id)
        .outerjoin(Ancla, (Ancla.lote_id == Lote.id) & (Ancla.adaptador == Lote.adaptador))
        .where(Huella.tipo == TipoHuella.BOLETO, Boleto.rifa_id.in_(por_id))
    )
    q = _entre(q, Huella.calculada_en, desde, hasta)
    total = db.scalar(select(func.count()).select_from(q.order_by(None).subquery())) or 0
    if total > MAXIMO_BOLETOS:
        raise ErrorClover(
            "EXPORTACION_MUY_GRANDE",
            f"Son {comun.miles(total)} boletos. Acota las fechas o busca una sola rifa para exportar como mucho "
            f"{comun.miles(MAXIMO_BOLETOS)}.",
            422,
            detalles={"total": total, "maximo": MAXIMO_BOLETOS},
        )
    cifras = {r.id: comun.cifras(db, r.cantidad_boletos) for r in rifas}
    salida = []
    for numero, rifa_id, huella, lote, confirmado, bloque in db.execute(q.order_by(Huella.calculada_en, Boleto.numero)):
        salida.append(
            {
                "boleto": comun.numero_boleto(numero, cifras[rifa_id]),
                "rifa": por_id[rifa_id].codigo,
                "huella": huella,
                "lote": lote.codigo if lote else None,
                "sellado": _hora(confirmado),
                "bloque": bloque if confirmado else None,
                "estado": "Sellado" if confirmado else "En camino",
            }
        )
    return salida


def transmisiones(
    db: Session, rifas: list[Rifa], desde: datetime | None, hasta: datetime | None
) -> list[dict[str, Any]]:
    """Un renglón por transmisión que salió al aire."""
    por_id = _por_id(rifas)
    q = select(Transmision).where(Transmision.rifa_id.in_(por_id), Transmision.estado != EstadoTransmision.PROGRAMADA)
    filas = list(db.scalars(_entre(q, Transmision.inicio_en, desde, hasta).order_by(Transmision.inicio_en)))
    cortes = transmision.cortes(db, [x.id for x in filas])
    sorteos_por_id = {s.id: s for s in db.scalars(select(SorteoGna).where(SorteoGna.rifa_id.in_(por_id)))}

    def grabacion(t: Transmision) -> str:
        if (t.grabacion or {}).get("estado") == "procesando":
            return "Guardándose"
        hasta = transmision.guardada_hasta(db, sorteos_por_id[t.sorteo_id], t)
        if hasta:
            return f"Guardada hasta el {hasta:%d/%m/%Y}"
        return "En vivo" if t.fin_en is None else "Sin grabación"

    return [
        {
            "codigo": por_id[t.rifa_id].codigo,
            "nombre": por_id[t.rifa_id].nombre_premio,
            "senal": t.senal_activa.capitalize(),
            "inicio": _hora(t.inicio_en),
            "fin": _hora(t.fin_en),
            "personas": t.pico if senales.es_real(t) else None,
            "cortes": cortes[t.id]["total"],
            "cortes_principal": cortes[t.id]["principal"],
            "cortes_alterna": cortes[t.id]["alterna"],
            "grabacion": grabacion(t),
        }
        for t in filas
    ]


REPORTES = [
    ReporteFiscal(
        "sorteos-y-pruebas",
        "Sorteos y pruebas",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("lista", "Lista cerrada", "hora", 17),
            Campo("pedido", "Número pedido", "hora", 17),
            Campo("recibido", "Número recibido", "hora", 17),
            Campo("ganador", "Boleto ganador", ancho=14),
            Campo("prueba", "Prueba", ancho=14),
            Campo("transaccion", "Transacción", ancho=34),
        ],
        sorteos,
    ),
    ReporteFiscal(
        "boletos-sellados",
        "Boletos sellados",
        [
            Campo("boleto", "Boleto", ancho=10),
            Campo("rifa", "Rifa", ancho=11),
            Campo("huella", "Huella del boleto", ancho=40),
            Campo("lote", "Lote", ancho=10),
            Campo("sellado", "Sellado", "hora", 16),
            Campo("bloque", "Bloque", "numero", 11),
            Campo("estado", "Estado", ancho=12),
        ],
        boletos,
    ),
    ReporteFiscal(
        "transmisiones",
        "Transmisiones",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("senal", "Señal", ancho=16),
            Campo("inicio", "Empezó", "hora", 17),
            Campo("fin", "Terminó", "hora", 17),
            Campo("personas", "Personas viendo", "numero", 14),
            Campo("cortes", "Cortes", "numero", 9),
            Campo("cortes_principal", "Cortes señal principal", "numero", 13),
            Campo("cortes_alterna", "Cortes señal alterna", "numero", 13),
            Campo("grabacion", "Grabación", ancho=30),
        ],
        transmisiones,
    ),
]
