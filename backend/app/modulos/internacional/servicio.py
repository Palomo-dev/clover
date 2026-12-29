"""Países y preferencias de la persona.

    paises(db) -> list[Pais] · activo(db, codigo) -> Pais     # 409 PAIS_NO_DISPONIBLE si no vendemos ahí
    idioma_valido(valor) -> str | None                        # 422 IDIOMA_NO_DISPONIBLE
    pedir_aviso(db, usuario_id, codigo) · quitar_aviso(…) · avisos_de(db, usuario_id)   # «Avísame cuando abran»
    interesados(db) -> {codigo: personas}
    sembrar(db)

Hoy solo Colombia está activa. Los demás países son datos para cuando llegue el momento: sin autoridad que los autorice
la base no deja activarlos. El lugar donde se vende cada rifa va aparte (`rifas/lugares.py`).
"""

import uuid
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.idiomas import IDIOMAS
from app.modulos.acceso.modelos import Usuario
from app.modulos.internacional import textos
from app.modulos.internacional.modelos import InteresPais, Pais, TextoLegal


def _p(codigo: str, nombre: str, moneda: str, simbolo: str, decimales: int, zona: str, indicativo: str) -> dict:
    return {
        "codigo": codigo,
        "nombre": nombre,
        "moneda": moneda,
        "moneda_simbolo": simbolo,
        "moneda_decimales": decimales,
        "zona_horaria": zona,
        "indicativo": indicativo,
        "autoridad": None,
        "idioma_legal": "es",
        "activo": False,
    }


PAISES_BASE: list[dict[str, Any]] = [
    # Los precios de Clover van en pesos enteros, sin centavos.
    {**_p("CO", "Colombia", "COP", "$", 0, "America/Bogota", "+57"), "autoridad": "Coljuegos", "activo": True},
    {**_p("BR", "Brasil", "BRL", "R$", 2, "America/Sao_Paulo", "+55"), "idioma_legal": "pt"},
    _p("EC", "Ecuador", "USD", "US$", 2, "America/Guayaquil", "+593"),
    {**_p("US", "Estados Unidos", "USD", "US$", 2, "America/New_York", "+1"), "idioma_legal": "en"},
    _p("MX", "México", "MXN", "$", 2, "America/Mexico_City", "+52"),
    _p("PE", "Perú", "PEN", "S/", 2, "America/Lima", "+51"),
]


# Los países con sus reglas en el código: límites, impuestos, loterías y textos revisados. Sin ellas no se abre,
# aunque dos personas lo aprueben.
CON_REGLAS = frozenset({"CO"})
SIN_REGLAS = (
    "Este país todavía no se puede abrir: faltan sus reglas (límites, impuestos, loterías y textos legales revisados)."
)


def paises(db: Session) -> list[Pais]:
    return list(db.scalars(select(Pais).order_by(Pais.activo.desc(), Pais.nombre)))


def activo(db: Session, codigo: str | None) -> Pais:
    pais = db.get(Pais, (codigo or "").strip().upper())
    if pais is None or not pais.activo:
        disponibles = [p.codigo for p in paises(db) if p.activo]
        raise Conflicto(
            "PAIS_NO_DISPONIBLE",
            "Por ahora Clover no está disponible en ese país.",
            detalles={"campo": "pais", "disponibles": disponibles},
        )
    return pais


def pais(db: Session, codigo: str) -> Pais:
    pais = db.get(Pais, codigo.strip().upper())
    if pais is None:
        raise NoEncontrado("No encontramos ese país.", "PAIS_NO_ENCONTRADO")
    return pais


def moneda_de(db: Session, usuario_id: uuid.UUID) -> str:
    """La del país de la cuenta: en esa ve sus totales."""
    q = select(Pais.moneda).join(Usuario, Usuario.pais == Pais.codigo).where(Usuario.id == usuario_id)
    return db.scalar(q) or "COP"


def textos_que_faltan(db: Session, pais: Pais, idioma: str) -> list[str]:
    """Los textos legales del país que no están publicados en ese idioma."""

    def claves(en: str) -> set[str]:
        q = select(TextoLegal.clave).where(
            TextoLegal.pais == pais.codigo, TextoLegal.idioma == en, TextoLegal.publicado.is_(True)
        )
        return set(db.scalars(q))

    return sorted(claves(pais.idioma_legal) - claves(idioma))


def sin_textos(db: Session, pais: Pais) -> list[str]:
    """Los que le faltan para abrir, en su idioma legal."""
    q = select(TextoLegal.clave).where(
        TextoLegal.pais == pais.codigo, TextoLegal.idioma == pais.idioma_legal, TextoLegal.publicado.is_(True)
    )
    return sorted(set(textos.CLAVES) - set(db.scalars(q)))


def avisos_de(db: Session, usuario_id: uuid.UUID) -> list[str]:
    q = select(InteresPais.pais).where(InteresPais.usuario_id == usuario_id)
    return list(db.scalars(q.order_by(InteresPais.pais)))


def pedir_aviso(db: Session, usuario_id: uuid.UUID, codigo: str) -> None:
    """Idempotente: guarda una sola vez a cada persona por país."""
    p = pais(db, codigo)
    if p.activo:
        raise Conflicto("PAIS_YA_ACTIVO", "Clover ya está en ese país.", detalles={"pais": p.codigo})
    fila = {"usuario_id": usuario_id, "pais": p.codigo, "pedido_en": reloj.ahora()}
    db.execute(insert(InteresPais).values(**fila).on_conflict_do_nothing())
    db.commit()


def quitar_aviso(db: Session, usuario_id: uuid.UUID, codigo: str) -> None:
    p = pais(db, codigo)
    db.execute(delete(InteresPais).where(InteresPais.usuario_id == usuario_id, InteresPais.pais == p.codigo))
    db.commit()


def interesados(db: Session) -> dict[str, int]:
    filas = db.execute(select(InteresPais.pais, func.count()).group_by(InteresPais.pais))
    return {pais: n for pais, n in filas}


def idioma_valido(valor: str | None) -> str | None:
    """None: sin preferencia (se usa el idioma del teléfono o del navegador)."""
    if valor is None:
        return None
    limpio = valor.strip().lower()
    if limpio not in IDIOMAS:
        raise ErrorClover(
            "IDIOMA_NO_DISPONIBLE",
            "Elige un idioma de la lista: español, inglés o portugués.",
            422,
            detalles={"campo": "idioma", "disponibles": list(IDIOMAS)},
        )
    return limpio


def sembrar(db: Session) -> None:
    for p in PAISES_BASE:
        db.execute(insert(Pais).values(**p).on_conflict_do_nothing())
    db.flush()
    textos.sembrar(db)
