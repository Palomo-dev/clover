"""Reglas de la norma de Coljuegos sobre el premio (docs/coljuegos/PLAN.md, bloque a).

A-02 · plazo para reclamar (RQ-137, RQ-143): se cuenta desde la FECHA DEL SORTEO. Se lee de los parámetros:
       `plazo_reclamo_premio_meses` si existe (cae el mismo día del mes, N meses después); si no,
       `plazo_reclamo_premio_dias`. Ningún número del plazo está escrito aquí.
A-17 · estado del premio (RQ-137, RQ-140, RQ-269): pendiente_por_reclamar | prescrito | entregado, con el texto del
       reporte «Por pagar | Prescrito | Pagado».
A-18 · código único de verificación (RQ-138, RQ-143): se guarda solo su huella HMAC; vence con el plazo de reclamo; el
       rifador lo digita al registrar la entrega. Intentos fallidos limitados por parámetro.
A-19 · plazo de la declaración jurada (RQ-144, RQ-145): N días hábiles (con festivos) desde la entrega del premio.
"""

import calendar
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover
from app.core.seguridad import ALFABETO_CODIGO, comparar, huella_con_secreto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun
from app.modulos.dinero_entrega.modelos import Acta, Entrega, EstadoEntrega

E = EstadoEntrega
LARGO_CODIGO = 8  # largo del código (no es una regla de negocio: es el formato «XXXX-XXXX»)


# ---- Plazos -----------------------------------------------------------------------------------------


def fin_del_dia(instante: datetime | date) -> datetime:
    dia = instante.astimezone(reloj.ZONA_NEGOCIO).date() if isinstance(instante, datetime) else instante
    return datetime.combine(dia, time(23, 59), tzinfo=reloj.ZONA_NEGOCIO)


def sumar_meses(dia: date, meses: int) -> date:
    total = dia.month - 1 + meses
    anio, mes = dia.year + total // 12, total % 12 + 1
    return date(anio, mes, min(dia.day, calendar.monthrange(anio, mes)[1]))


def plazo_reclamo(db: Session, fecha_sorteo: datetime) -> datetime:
    """Último instante para reclamar: el plazo legal contado desde la fecha de realización del sorteo."""
    dia = fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date()
    meses = catalogo.parametro(db, "plazo_reclamo_premio_meses", None)
    if meses is not None:
        return fin_del_dia(sumar_meses(dia, int(meses)))
    return fin_del_dia(dia + timedelta(days=int(catalogo.parametros(db).plazo_reclamo_premio_dias)))


def plazo_entrega(db: Session, desde: datetime, categoria: str | None = None) -> datetime:
    """Plazo del rifador para entregar, desde que se verifica a quien ganó: `plazo_entrega_dias`, o
    `plazo_entrega_vivienda_dias` si el premio es una vivienda."""
    return fin_del_dia(desde + timedelta(days=catalogo.dias_de_entrega(db, categoria)))


def plazo_declaracion(db: Session, entregado_en: datetime) -> datetime:
    """Días hábiles con festivos desde la entrega del premio, hasta el final de ese día."""
    dias = int(comun.parametro(db, "declaracion_plazo_dias_habiles"))
    return catalogo.sumar_dias_habiles(db, entregado_en, dias, "23:59")


SIN_RECLAMO = {E.IDENTIDAD_PENDIENTE, E.IDENTIDAD_RECHAZADA}


def sin_reclamar_a_tiempo(entrega: Entrega, ahora: datetime) -> bool:
    """Pasó el plazo y el ganador no reclamó: no envió su verificación o se la rechazaron y no volvió a enviarla.
    Si la verificación está en revisión, el ganador sí reclamó (la demora es de Clover) y no prescribe."""
    return entrega.estado in SIN_RECLAMO and ahora > entrega.plazo_reclamo


# ---- A-17 · Estado del premio ---------------------------------------------------------------------

ESTADOS_PREMIO = {
    "pendiente_por_reclamar": ("Pendiente por reclamar", "Por pagar"),
    "prescrito": ("Prescrito", "Prescrito"),
    "entregado": ("Entregado", "Pagado"),
}


def estado_premio(entrega: Entrega, acta: Acta | None) -> dict[str, Any]:
    if entrega.estado == E.PRESCRITA:
        codigo = "prescrito"
    elif entrega.estado == E.CERRADA or acta is not None:
        codigo = "entregado"
    else:
        codigo = "pendiente_por_reclamar"
    texto, reporte = ESTADOS_PREMIO[codigo]
    return {
        "codigo": codigo,
        "texto": texto,
        "reporte": reporte,
        "fecha_pago": comun.iso(acta.entregado_en) if acta is not None and codigo == "entregado" else None,
        "prescrito_en": comun.iso(entrega.prescrita_en),
    }


# ---- A-18 · Código de verificación ----------------------------------------------------------------


def _normalizar(codigo: str | None) -> str:
    return "".join(c for c in (codigo or "").upper() if c.isalnum())


def _huella(entrega: Entrega, codigo: str) -> str:
    return huella_con_secreto(f"premio:{entrega.id}:{_normalizar(codigo)}", obtener_settings().secreto_app)


def nuevo_codigo(entregas: list[Entrega]) -> str:
    """Genera el código, guarda su huella y lo devuelve en claro UNA sola vez (para el correo o la pantalla).
    Es uno solo para todos los premios de un combo; cada entrega guarda su propia huella."""
    import secrets

    plano = "".join(secrets.choice(ALFABETO_CODIGO) for _ in range(LARGO_CODIGO))
    ahora = reloj.ahora()
    for entrega in entregas:
        entrega.codigo_huella = _huella(entrega, plano)
        entrega.codigo_generado_en = ahora
        entrega.codigo_vence_en = entrega.plazo_reclamo
        entrega.codigo_intentos = 0
    return f"{plano[:4]}-{plano[4:]}"


def exigir_codigo(db: Session, entrega: Entrega, codigo: str | None, todas: list[Entrega] | None = None) -> None:
    """Valida el código que digita el rifador. Un intento fallido queda contado aunque la operación falle, y cuenta
    para todos los premios del combo (`todas`): el código es el mismo y no se prueba una vez por premio."""
    maximo = int(comun.parametro(db, "codigo_verificacion_max_intentos"))
    if entrega.codigo_huella is None:
        raise Conflicto("CODIGO_NO_GENERADO", "Este premio todavía no tiene código de verificación.")
    if entrega.codigo_intentos >= maximo:
        raise Conflicto(
            "CODIGO_BLOQUEADO",
            "El código se bloqueó por intentos fallidos. Pídele a quien ganó que genere uno nuevo en su app.",
        )
    if entrega.codigo_vence_en is not None and reloj.ahora() > entrega.codigo_vence_en:
        raise Conflicto("CODIGO_VENCIDO", "El código de verificación venció junto con el plazo para reclamar.")
    if not comparar(_huella(entrega, codigo or ""), entrega.codigo_huella):
        fallidos = entrega.codigo_intentos + 1
        for e in todas or [entrega]:
            if e.codigo_validado_en is None:
                e.codigo_intentos = fallidos
        restantes = max(maximo - entrega.codigo_intentos, 0)
        raise ErrorClover(
            "CODIGO_INVALIDO",
            "El código no coincide. Pídeselo de nuevo a quien ganó: está en su correo y en su app."
            + (f" Te quedan {restantes} intentos." if restantes > 1 else " Te queda 1 intento." if restantes else ""),
            422,
            detalles={"restantes": restantes},
        )
    entrega.codigo_validado_en = reloj.ahora()


def codigo_publico(db: Session, entrega: Entrega) -> dict[str, Any]:
    """Lo que se puede mostrar sin el código: cuándo se generó, hasta cuándo vale, si ya se usó o se bloqueó."""
    maximo = int(comun.parametro(db, "codigo_verificacion_max_intentos"))
    return {
        "generado_en": comun.iso(entrega.codigo_generado_en),
        "vence": comun.iso(entrega.codigo_vence_en),
        "validado_en": comun.iso(entrega.codigo_validado_en),
        "bloqueado": entrega.codigo_validado_en is None and entrega.codigo_intentos >= maximo,
        "intentos_fallidos": entrega.codigo_intentos,
    }
