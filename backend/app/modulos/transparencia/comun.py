"""Piezas comunes: parámetros, huellas canónicas, formatos y búsquedas."""

import calendar
import hashlib
import json
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.boletos.numeros import formato_numero
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import Rifa

LEY = "ley"
SUPUESTO = "supuesto"
NORMA = "Coljuegos, requerimientos técnicos de rifas (abril de 2025)"

PARAMETROS: list[dict[str, Any]] = [
    # --- Sello de boletos (§7) ---
    {
        "clave": "sello_algoritmo",
        "valor": "sha256",
        "unidad": "algoritmo",
        "fuente": LEY,
        "referencia": f"{NORMA}, §7.1.4 p. 48",
        "descripcion": "Algoritmo de la huella de cada boleto: SHA-256, como exige la norma.",
    },
    {
        "clave": "sello_lote_minutos",
        "valor": 5,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §1.2: lote de 5 minutos",
        "descripcion": "Ventana de cada lote de huellas que se sella con una sola raíz de Merkle.",
    },
    {
        "clave": "sello_reintentos_minutos",
        "valor": [10, 20, 30, 60],
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §1.2 (espera creciente); mesa TA3b",
        "descripcion": "Espera antes de cada reintento de un lote que falló; después del último se repite el último.",
    },
    {
        "clave": "sello_intentos_maximos",
        "valor": 6,
        "unidad": "intentos",
        "fuente": SUPUESTO,
        "referencia": "Mesas TR3b y TA3b («intento 3 de 6»)",
        "descripcion": "Intentos automáticos de un lote; después queda para revisión de una persona.",
    },
    {
        "clave": "sello_horas_aviso_demora",
        "valor": 24,
        "unidad": "horas",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §1.2; norma §2 p. 22 (detectar fallas y reportarlas por correo)",
        "descripcion": "Si un boleto sigue sin sello pasadas estas horas, se avisa al rifador y a la autoridad.",
    },
    {
        "clave": "sello_simulado_minutos_bloque",
        "valor": 2,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "Modo ensayo: el sellador simulado confirma el bloque pasados estos minutos",
        "descripcion": "Solo para el sellador simulado (ensayo).",
    },
    {
        "clave": "ots_calendarios",
        "valor": [
            "https://alice.btc.calendar.opentimestamps.org",
            "https://bob.btc.calendar.opentimestamps.org",
            "https://finney.calendar.eternitywall.com",
            "https://ots.btc.catallaxy.com",
        ],
        "unidad": "url",
        "fuente": SUPUESTO,
        "referencia": "opentimestamps.org, calendarios públicos gratuitos (consultado el 01/12/2026)",
        "descripcion": "Calendarios públicos de OpenTimestamps a los que se envía la raíz de cada lote.",
    },
    {
        "clave": "ots_minimo_calendarios",
        "valor": 2,
        "unidad": "calendarios",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §1.3 (usar 3 o 4 calendarios por redundancia)",
        "descripcion": "Respuestas mínimas para dar por enviado un lote a OpenTimestamps.",
    },
    {
        "clave": "ots_revision_minutos",
        "valor": 30,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §1.2 (se completa cada 30 min); mesa TA3a",
        "descripcion": "Cada cuánto se pide a los calendarios la prueba completa (.ots) de un lote pendiente.",
    },
    {
        "clave": "ots_segundos_espera",
        "valor": 15,
        "unidad": "segundos",
        "fuente": SUPUESTO,
        "referencia": "Tiempo de espera de cada calendario",
        "descripcion": "Tiempo máximo de respuesta de un calendario de OpenTimestamps.",
    },
    {
        "clave": "explorador_bitcoin_url",
        "valor": "https://mempool.space/es/block/{altura}",
        "unidad": "url",
        "fuente": SUPUESTO,
        "referencia": "Explorador público de bloques; solo se muestra como enlace, Clover no lo consulta",
        "descripcion": "Enlace a un bloque de Bitcoin en un explorador público.",
    },
    # --- Sorteo con número aleatorio (§3.3.3.1, §3.3.4, §8) ---
    {
        "clave": "gna_universo",
        "valor": "emitidos",
        "unidad": "emitidos|vendidos",
        "fuente": LEY,
        "referencia": (
            f"{NORMA}, §3.3.3.1 p. 36 y §3.3.4 p. 36: si el número corresponde a una boleta no vendida, el sorteo "
            "queda «próximo a reprogramar» (se sortea entre los emitidos). Duda: PLAN-transparencia §6 pregunta 5"
        ),
        "descripcion": "Entre qué números se sortea: todos los emitidos (norma) o solo los vendidos (variante TC3a).",
    },
    {
        "clave": "gna_disponible",
        "valor": True,
        "unidad": "sí/no",
        "fuente": SUPUESTO,
        "referencia": "Mesa TR1c: en alianza sin generador aprobado, la opción se ve apagada",
        "descripcion": "Si las rifas nuevas pueden elegir el sorteo con número aleatorio.",
    },
    {
        "clave": "gna_armado_desde_horas",
        "valor": 12,
        "unidad": "horas",
        "fuente": SUPUESTO,
        "referencia": "Mesa TA1a (se arma el día del sorteo)",
        "descripcion": "Desde cuántas horas antes de la hora autorizada se puede armar el sorteo.",
    },
    {
        "clave": "gna_armado_limite_minutos",
        "valor": 5,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §2.2 («antes de 19:55» para un sorteo a las 20:00)",
        "descripcion": "Minutos antes de la hora autorizada en que el sorteo ya debe estar armado.",
    },
    {
        "clave": "gna_espera_respuesta_minutos",
        "valor": 10,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §2.2 (sin respuesta en 10 minutos → procedimiento de falla)",
        "descripcion": "Minutos sin respuesta del generador antes de abrir el procedimiento de falla.",
    },
    {
        "clave": "gna_espera_maxima_minutos",
        "valor": 30,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "Mesa TA1e («seguir esperando hasta las 20:30»)",
        "descripcion": "Hasta cuántos minutos después de la solicitud se puede decidir seguir esperando.",
    },
    {
        "clave": "gna_reenvios_maximos",
        "valor": 1,
        "unidad": "reenvíos",
        "fuente": SUPUESTO,
        "referencia": "Mesa TA1e; pregunta abierta a Coljuegos (PLAN-transparencia §6 pregunta 5)",
        "descripcion": "Veces que se puede reenviar la MISMA solicitud sin respuesta. Nunca se pide un número nuevo.",
    },
    {
        "clave": "gna_saldo_minimo_solicitudes",
        "valor": 2,
        "unidad": "solicitudes",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §2.2 (el saldo está en la revisión previa)",
        "descripcion": "Solicitudes que debe alcanzar a pagar el saldo del servicio de azar para armar.",
    },
    {
        "clave": "gna_simulado_segundos_respuesta",
        "valor": 89,
        "unidad": "segundos",
        "fuente": SUPUESTO,
        "referencia": "Modo ensayo (mesa TC3b: solicitud 20:00:00, respuesta 20:01:29)",
        "descripcion": "Solo para el generador simulado: segundos hasta la respuesta.",
    },
    {
        "clave": "gna_reprogramacion_minimo_horas",
        "valor": 24,
        "unidad": "horas",
        "fuente": SUPUESTO,
        "referencia": "Norma §3.3.1.6 (la reprogramación la autoriza la autoridad); DUDAS D-22",
        "descripcion": "La nueva fecha de un sorteo reprogramado debe quedar al menos estas horas en el futuro.",
    },
    {
        "clave": "gna_hora_desde",
        "valor": "08:00",
        "unidad": "hora",
        "fuente": SUPUESTO,
        "referencia": "Decisión de producto, 25/12/2026; la norma no fija la hora",
        "descripcion": "Primera hora de Colombia a la que se puede poner un sorteo con número aleatorio. No cambia "
        "los sorteos ya programados.",
    },
    {
        "clave": "gna_hora_hasta",
        "valor": "22:00",
        "unidad": "hora",
        "fuente": SUPUESTO,
        "referencia": "Decisión de producto, 25/12/2026; la norma no fija la hora",
        "descripcion": "Última hora de Colombia a la que se puede poner un sorteo con número aleatorio. No cambia "
        "los sorteos ya programados.",
    },
    {
        "clave": "gna_hora_omision",
        "valor": "20:00",
        "unidad": "hora",
        "fuente": SUPUESTO,
        "referencia": "Decisión de producto, 25/12/2026",
        "descripcion": "Hora que propone Clover para el sorteo con número aleatorio si el rifador no elige otra.",
    },
    {
        "clave": "correo_autoridad",
        "valor": "",
        "unidad": "correo",
        "fuente": SUPUESTO,
        "referencia": f"{NORMA}, §2 p. 22 (detectar fallas y reportarlas por correo). Lo define la autoridad",
        "descripcion": "Correo de la autoridad competente para los avisos del sorteo y del sello de las rifas "
        "autorizadas. Vacío: los avisos quedan pendientes en el panel y salen cuando se configure.",
    },
    # --- Transmisión (§2.2) ---
    {
        "clave": "transmision_redes",
        "valor": ["youtube", "facebook"],
        "unidad": "redes",
        "fuente": SUPUESTO,
        "referencia": "Decisión del usuario al aprobar el diseño (transmite Clover en YouTube y Facebook)",
        "descripcion": "Redes en las que transmite Clover, además de la página pública y la app.",
    },
    {
        "clave": "transmision_redes_minimo",
        "valor": 2,
        "unidad": "redes",
        "fuente": LEY,
        "referencia": f"{NORMA}, §2.2 e) p. 23: «un mínimo de (2) dos simultáneamente»",
        "descripcion": "Redes sociales mínimas al mismo tiempo.",
    },
    {
        "clave": "transmision_segundos_conmutacion",
        "valor": 5,
        "unidad": "segundos",
        "fuente": SUPUESTO,
        "referencia": "PLAN-transparencia §3.2 (si la principal cae 5 segundos, pasa sola a la alterna)",
        "descripcion": "Segundos sin señal principal antes de pasar sola a la alterna.",
    },
    {
        "clave": "transmision_minutos_antes",
        "valor": 5,
        "unidad": "minutos",
        "fuente": SUPUESTO,
        "referencia": "Mesa TA2a (al aire desde 19:55 para un sorteo a las 20:00)",
        "descripcion": "Minutos antes de la hora autorizada en que sale al aire la transmisión.",
    },
    {
        "clave": "grabacion_meses_guardada",
        "valor": 24,
        "unidad": "meses",
        "fuente": SUPUESTO,
        "referencia": "Decisión de producto, 25/12/2026. POR CONFIRMAR CON EL ABOGADO: cuánto exige guardar la norma",
        "descripcion": "Meses que se guarda la grabación del sorteo, desde la fecha del sorteo. No cambia las "
        "grabaciones ya guardadas.",
    },
    {
        "clave": "sorteo_pagina_publica_url",
        "valor": "https://goclover.app/sorteos/{rifa}",
        "unidad": "url",
        "fuente": SUPUESTO,
        "referencia": f"{NORMA}, §3.3.3.1 p. 35 (enlace único en el dominio del operador; DUDAS D-28)",
        "descripcion": "Enlace único de la página pública del sorteo de cada rifa.",
    },
    {
        "clave": "verificador_url",
        "valor": "https://goclover.app/verificador/{codigo}?h={huella}",
        "unidad": "url",
        "fuente": SUPUESTO,
        "referencia": f"{NORMA}, §7.1.6 p. 48 (el QR permite la verificación)",
        "descripcion": "Contenido del QR del boleto: abre el verificador con el código y la huella.",
    },
]


def parametro(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave)


def donde_queda_el_numero() -> str:
    """Dónde se guarda el número al azar. Con el generador simulado no se nombra una cadena de bloques que no hay."""
    from app.modulos.transparencia import adaptadores

    generador = adaptadores.generador()
    if hasattr(generador, "donde_queda"):
        return str(generador.donde_queda)
    if getattr(generador, "es_real", False):
        return "el número queda en la cadena de bloques y cualquiera puede revisarlo"
    return "el número queda guardado con su prueba y cualquiera puede revisarlo"


# ------------------------------------------------------------------ huellas


def canonico(contenido: Any) -> bytes:
    """JSON canónico: claves ordenadas, sin espacios, UTF-8. Lo mismo en el servidor y en quien verifique."""
    return json.dumps(contenido, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sha256_hex(datos: bytes) -> str:
    return hashlib.sha256(datos).hexdigest()


def huella_de(contenido: Any) -> str:
    return sha256_hex(canonico(contenido))


def corta(huella: str | None) -> str | None:
    """«a3f9…5e2b», como en las mesas."""
    if not huella:
        return None
    h = huella.removeprefix("0x")
    return f"{h[:4]}…{h[-4:]}" if len(h) > 10 else h


def en_grupos(huella: str | None) -> str | None:
    """«a3f91c07 8e2d4b19 …» (mesa TC1c)."""
    if not huella:
        return None
    return " ".join(huella[i : i + 8] for i in range(0, len(huella), 8))


# ------------------------------------------------------------------ fechas


def iso(instante: datetime | None) -> str | None:
    return reloj.en_zona(instante).isoformat() if instante else None


def fecha_hora(instante: datetime | None) -> str | None:
    """«30/11/2026 · 23:58» en hora de Colombia."""
    if not instante:
        return None
    t = reloj.en_zona(instante)
    return t.strftime("%d/%m/%Y · %H:%M")


def instante(v: datetime) -> datetime:
    """Una fecha que llega sin zona es hora de Colombia."""
    return v if v.tzinfo else v.replace(tzinfo=reloj.ZONA_NEGOCIO)


def sumar_meses(dia: date, meses: int) -> date:
    total = dia.month - 1 + meses
    anio, mes = dia.year + total // 12, total % 12 + 1
    return date(anio, mes, min(dia.day, calendar.monthrange(anio, mes)[1]))


def hora_seg(instante: datetime | None) -> str | None:
    if not instante:
        return None
    return reloj.en_zona(instante).strftime("%H:%M:%S")


def miles(n: int | None) -> str | None:
    return None if n is None else f"{n:,}".replace(",", ".")


# ------------------------------------------------------------------ búsquedas


def rifa_por_codigo(db: Session, codigo: str) -> Rifa:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == (codigo or "").strip().upper()))
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def cifras(db: Session, cantidad: int | None) -> int:
    from app.modulos.catalogo.modelos import TamanoRifa

    if not cantidad:
        raise ErrorClover("RIFA_SIN_TAMANO", "La rifa no tiene cantidad de boletos.", 409)
    fila = db.get(TamanoRifa, cantidad)
    if fila is not None and fila.cifras:
        return int(fila.cifras)
    return len(str(cantidad - 1))


def numero_texto(numero: int | None, cifras_: int) -> str | None:
    """Con las cifras justas del tamaño: así queda en lo que se sella (huellas, listas y actas) y no cambia nunca."""
    return None if numero is None else str(numero).zfill(cifras_)


def numero_boleto(numero: int | None, cifras_: int) -> str | None:
    """Como lo ve la gente en su boleto (0427 aunque la rifa sea de 1.000): se compara y se muestra siempre igual."""
    return None if numero is None else formato_numero(numero, 10**cifras_)


def nuevo_id() -> uuid.UUID:
    return uuid.uuid4()


def ahora() -> datetime:
    return reloj.ahora()
