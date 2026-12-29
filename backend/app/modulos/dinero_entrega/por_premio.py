"""La entrega de cada premio de una rifa. En un combo hay una entrega por premio: cada una con su plazo, su cita, su
acta y su declaración. Un solo ganador, una sola verificación de identidad y un solo código para todos.

Con un solo premio todo funciona como antes: hay una entrega (orden 1) y no hace falta decir de cuál premio se habla.
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import IDENTIDAD_RESUELTA, Entrega, EstadoDeclaracion, EstadoEntrega
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import PremioRifa, Rifa

E = EstadoEntrega
FINALES = {E.CERRADA, E.ANULADA, E.PRESCRITA}


# ---- Lectura ------------------------------------------------------------------------------------------


def activas(db: Session, rifa_id: uuid.UUID, bloquear: bool = False) -> list[Entrega]:
    """Las entregas vigentes de la rifa, en el orden de sus premios. Al bloquear se bloquean todas (siempre en el mismo
    orden) y se vuelven a leer: así, dos personas que validan a la vez los dos últimos premios no se pisan."""
    q = select(Entrega).where(Entrega.rifa_id == rifa_id, Entrega.estado != E.ANULADA).order_by(Entrega.orden)
    if bloquear:
        db.flush()
        q = q.with_for_update().execution_options(populate_existing=True)
    return list(db.scalars(q))


def premio_de(db: Session, entrega: Entrega) -> PremioRifa | None:
    return db.get(PremioRifa, entrega.premio_id) if entrega.premio_id else None


def nombre(db: Session, rifa: Rifa, entrega: Entrega) -> str | None:
    p = premio_de(db, entrega) if rifa.es_combo else None
    return p.nombre if p is not None else rifa.nombre_premio


def valor(db: Session, rifa: Rifa, entrega: Entrega) -> int | None:
    p = premio_de(db, entrega) if rifa.es_combo else None
    return p.valor if p is not None else rifa.valor_premio


def categoria(db: Session, rifa: Rifa, entrega: Entrega) -> str | None:
    p = premio_de(db, entrega) if rifa.es_combo else None
    return p.categoria if p is not None else rifa.categoria


def es_vivienda(db: Session, rifa: Rifa, entrega: Entrega) -> bool:
    codigo = premios.codigos_categoria(db).get((categoria(db, rifa, entrega) or "").lower())
    return premios.tipo_de(codigo) == premios.VIVIENDA


# ---- Cuál premio ---------------------------------------------------------------------------------------


def _urgencia(entrega: Entrega) -> int:
    """Lo primero que tiene que mirar el equipo del panel."""
    if entrega.vencida_en is not None:
        return 0
    if entrega.estado == E.ACTA_POR_REVISAR:
        return 1 if entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA else 2
    if entrega.estado == E.IDENTIDAD_EN_REVISION:
        return 2
    return {E.CORRECCION_PEDIDA: 3, E.AGENDADA: 4}.get(entrega.estado, 5)  # type: ignore[call-overload]


def principal(entregas: list[Entrega], para: str = "rifador") -> Entrega:
    """El premio que se muestra cuando no se pide uno: el primero que falta (en el panel, el más urgente)."""
    pendientes = [e for e in entregas if e.estado not in FINALES]
    if para == "ganador":
        pendientes = [e for e in pendientes if e.recibido_confirmado_en is None] or pendientes
    if not pendientes:
        return entregas[-1]
    if para == "panel":
        return min(pendientes, key=lambda e: (_urgencia(e), e.vence_en, e.orden))
    return pendientes[0]


def elegir(entregas: list[Entrega], premio_id: uuid.UUID | None, exigir: bool, para: str = "rifador") -> Entrega:
    """`exigir`: lo que se hace con un premio de un combo pide decir cuál es."""
    if premio_id is not None:
        elegida = next((e for e in entregas if e.premio_id == premio_id), None)
        if elegida is None:
            raise NoEncontrado("No encontramos ese premio en la rifa.", "PREMIO_NO_ENCONTRADO")
        return elegida
    if exigir and len(entregas) > 1:
        raise ErrorClover(
            "PREMIO_REQUERIDO",
            "Esta rifa es un combo: di de cuál premio se trata (`?premio=`).",
            422,
            detalles={"premios": [str(e.premio_id) for e in entregas]},
        )
    return principal(entregas, para)


# ---- La lista de premios de un combo ----------------------------------------------------------------------


def _estado(entrega: Entrega, vivienda: bool) -> tuple[str, str]:
    """(código, texto) que ven quien ganó, el rifador y el panel en la lista de premios."""
    e = entrega.estado
    tramite = entrega.tramite or {}
    if e == E.CERRADA:
        return "validada", "Acta validada"
    if e == E.PRESCRITA:
        return "prescrito", "Prescrito"
    if e == E.ACTA_POR_REVISAR:
        return "acta_en_revision", "Acta en revisión"
    if e == E.CORRECCION_PEDIDA:
        return "por_corregir", "Acta por corregir"
    if entrega.vencida_en is not None:
        return "atrasado", "Atrasado"
    if e not in IDENTIDAD_RESUELTA:
        return "espera_identidad", "Por reclamar"
    if vivienda and tramite and not tramite.get("certificado"):
        return ("en_registro", "En registro") if tramite.get("registro") else ("en_escritura", "En escritura")
    if e == E.AGENDADA:
        return "cita_acordada", "Cita acordada"
    return "por_coordinar", "Por coordinar"


def vence_entrega(e: Entrega) -> str | None:
    """Hasta cuándo tiene el rifador para entregar. Corre desde que se verifica la identidad: antes no hay fecha."""
    return iso(e.vence_en) if e.estado in IDENTIDAD_RESUELTA else None


@en_su_moneda
def lista(db: Session, rifa: Rifa, entregas: list[Entrega], para: str) -> list[dict[str, Any]]:
    codigos = premios.codigos_categoria(db)
    salida = []
    for e in entregas:
        p = premio_de(db, e)
        codigo = codigos.get((p.categoria or "").lower()) if p else None
        vivienda = premios.tipo_de(codigo) == premios.VIVIENDA
        estado, texto = _estado(e, vivienda)
        if para == "ganador" and e.recibido_confirmado_en is not None and e.estado != E.CERRADA:
            estado, texto = "recibido", "Recibido"
        cita = (e.tramite or {}).get("cita")
        salida.append(
            {
                "id": str(e.premio_id) if e.premio_id else None,
                "orden": e.orden,
                "nombre": p.nombre if p else rifa.nombre_premio,
                "categoria_codigo": codigo,
                "valor": p.valor if p else rifa.valor_premio,
                "valor_texto": formato_pesos(p.valor) if p and p.valor else None,
                "entrega": e.codigo,
                "estado": estado,
                "estado_texto": texto,
                "estado_interno": e.estado,
                "vence": iso(e.vence_en),  # cambia de sentido al verificar la identidad: usar los dos de abajo
                "vence_reclamo": iso(e.plazo_reclamo),
                "vence_entrega": vence_entrega(e),
                "vencida": e.vencida_en is not None,
                "pausada": e.pausada_en is not None,
                "cita": {
                    "fecha": e.propuesta_fecha.isoformat(),
                    "franja": e.propuesta_franja,
                    "lugar": e.propuesta_lugar,
                }
                if e.estado == E.AGENDADA and e.propuesta_fecha
                else None,
                "cita_notaria": {k: cita[k] for k in ("notaria", "fecha", "hora")} if vivienda and cita else None,
                "acta_registrada_en": iso(e.acta_registrada_en),
                "recibido_en": iso(e.recibido_confirmado_en),
                "validada_en": iso(e.cerrada_en),
                "declaracion_estado": e.declaracion_estado,
            }
        )
    return salida


@en_su_moneda
def bloque(db: Session, rifa: Rifa, entregas: list[Entrega], para: str) -> dict[str, Any] | None:
    """El resumen del combo («Ya vas en 1 de 3»). `None` si la rifa tiene un solo premio."""
    if not rifa.es_combo:
        return None
    total = len(entregas)
    validadas = sum(1 for e in entregas if e.estado == E.CERRADA)
    recibidas = sum(1 for e in entregas if e.estado == E.CERRADA or e.recibido_confirmado_en is not None)
    if para == "ganador":
        hechas = recibidas
        texto = f"Ya tienes los {total}" if hechas == total else f"Ya vas en {hechas} de {total}"
        ayuda = "Cada premio tiene su fecha y su acta. Los recibes a medida que están listos."
    elif para == "rifador":
        hechas = validadas
        if hechas == total:
            texto, ayuda = f"Entregaste los {total}", f"Clover validó las {total} actas."
        elif hechas:
            texto, ayuda = f"Ya entregaste {hechas} de {total}", f"Cuando estén los {total}, te enviamos la plata."
        else:
            texto, ayuda = (
                f"{total} premios por entregar",
                "Coordina cada uno por aparte. Empieza por el que tengas listo.",
            )
    else:
        hechas = validadas
        texto = f"{hechas} de {total} premios entregados y validados"
        ayuda = f"El pago sale cuando estén los {total}. No se paga por partes."
    return {
        "nombre": rifa.nombre_premio,
        "valor": rifa.valor_premio,
        "valor_texto": formato_pesos(rifa.valor_premio) if rifa.valor_premio else None,
        "total": total,
        "entregados": hechas,
        "faltan": total - hechas,
        "texto": texto,
        "ayuda": ayuda,
        "premios": lista(db, rifa, entregas, para),
    }
