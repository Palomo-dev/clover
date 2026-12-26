"""Quien le escribe a un rifador, visto por ese rifador (R23, «/mensajes/[id]/perfil»).

- Solo el rifador de esa conversación. Cualquier otra persona, otro rifador y el mismo comprador reciben 404.
- Con un bloqueo entre los dos también es 404: es la misma regla del perfil de un comprador (C22).
- Lleva el alias y lo que compró en las rifas de ESE rifador. Nunca su nombre, teléfono, documento ni correo, ni que
  compra en rifas de otros.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_mensajes import personas, servicio
from app.modulos.social_mensajes.modelos import RolParticipante, TipoConversacion

NUMEROS_MAXIMO = 100
NOTA = "Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos de quien gane, para entregarle el premio."


def _fecha(d: datetime) -> str:
    return f"{d.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}"


def ver(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    no = NoEncontrado("No encontramos a esta persona.", "PERFIL_NO_DISPONIBLE")
    conv = servicio.obtener(db, ident)
    acc = servicio.acceso(db, conv, usuario)
    soy_rifador = acc.participante is not None and acc.participante.rol == RolParticipante.RIFADOR
    if conv.tipo != TipoConversacion.RIFADOR or not soy_rifador:
        raise no
    otro = servicio.contraparte(db, conv, usuario.id)
    persona = personas.persona(db, otro) if otro else None
    cuenta = db.get(Usuario, otro) if otro else None
    rel = servicio.relaciones()
    if persona is None or cuenta is None or persona.es_rifador or rel.esta_bloqueado(db, usuario.id, cuenta.id):
        raise no
    compras = _compras(db, usuario, cuenta)
    primera = min((c["primera_compra_en"] for c in compras), default=None)
    sigue_desde = rel.sigue_desde(db, cuenta.id, usuario.id)
    return {
        "conversacion_id": str(conv.id),
        "codigo": persona.codigo,
        "alias": persona.nombre,
        "foto_url": persona.foto_url,
        "en_clover_desde": cuenta.creado_en.astimezone(reloj.ZONA_NEGOCIO).year,
        "te_sigue": sigue_desde is not None,
        "te_sigue_desde": sigue_desde,
        "te_sigue_desde_texto": f"Te sigue desde el {_fecha(sigue_desde)}" if sigue_desde else None,
        "compras": compras,
        "boletos": sum(c["boletos"] for c in compras),
        "pagado": sum(c["pagado"] for c in compras),
        "primera_compra_en": primera,
        "primera_compra_texto": f"Te compró por primera vez el {_fecha(primera)}" if primera else None,
        "vacio": None if compras else "Todavía no te ha comprado boletos.",
        "nota": NOTA,
    }


def _compras(db: Session, rifador: Usuario, comprador: Usuario) -> list[dict[str, Any]]:
    filas = db.execute(
        select(Rifa, Boleto.numero, Boleto.precio_pagado, Boleto.emitido_en)
        .join(Boleto, Boleto.rifa_id == Rifa.id)
        .where(
            Rifa.rifador_id == rifador.id,
            Boleto.titular_id == comprador.id,
            Boleto.estado != EstadoBoleto.ANULADO,
        )
        .order_by(Boleto.numero)
    ).all()
    por_rifa: dict[Any, dict[str, Any]] = {}
    for rifa, numero, precio, emitido_en in filas:
        c = por_rifa.setdefault(
            rifa.id,
            {
                "rifa_codigo": rifa.codigo,
                "rifa_titulo": rifa.nombre_premio,
                "rifa_estado": rifa.estado,
                "boletos": 0,
                "numeros": [],
                "pagado": 0,
                "primera_compra_en": emitido_en,
                "_ultima": emitido_en,
            },
        )
        c["boletos"] += 1
        c["pagado"] += precio
        c["primera_compra_en"] = min(c["primera_compra_en"], emitido_en)
        c["_ultima"] = max(c["_ultima"], emitido_en)
        if len(c["numeros"]) < NUMEROS_MAXIMO:
            c["numeros"].append(numeros.formato_numero(numero, rifa.cantidad_boletos or 0))
    salida = sorted(por_rifa.values(), key=lambda c: c["_ultima"], reverse=True)
    for c in salida:
        c.pop("_ultima")
    return salida
