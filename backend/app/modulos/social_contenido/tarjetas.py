"""Resúmenes de rifa y de rifador para las salidas del módulo, armados en lote (sin una consulta por fila).

Solo lectura de tablas del núcleo (`rifas`, `numeros_rifa`, `loterias`, `categorias_premio`, `perfiles_rifador`,
`usuarios`), como permite docs/arquitectura.md §1. Nunca escribe.
"""

import uuid
from collections.abc import Iterable
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dinero import formato_pesos
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import EstadoNumero, NumeroRifa
from app.modulos.catalogo.modelos import CategoriaPremio, Loteria
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import comun

LINEA_RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones"


def miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def conteos(db: Session, rifas: Iterable[Rifa]) -> dict[uuid.UUID, tuple[int, int]]:
    """{rifa_id: (vendidos, disponibles)}. Sin filas de números (no publicada): todo disponible."""
    lista = list(rifas)
    ids = [r.id for r in lista]
    if not ids:
        return {}
    filas = db.execute(
        select(NumeroRifa.rifa_id, NumeroRifa.estado, func.count())
        .where(NumeroRifa.rifa_id.in_(ids))
        .group_by(NumeroRifa.rifa_id, NumeroRifa.estado)
    ).all()
    por: dict[uuid.UUID, dict[str, int]] = {}
    for rid, estado, n in filas:
        por.setdefault(rid, {})[estado] = int(n)
    salida = {}
    for r in lista:
        c = por.get(r.id)
        total = r.cantidad_boletos or 0
        if not c:
            salida[r.id] = (0, total)
        else:
            salida[r.id] = (c.get(EstadoNumero.VENDIDO, 0), c.get(EstadoNumero.DISPONIBLE, 0))
    return salida


def _loterias(db: Session) -> dict[str, str]:
    return dict(db.execute(select(Loteria.codigo, Loteria.nombre)).all())


def _categorias(db: Session) -> dict[str, CategoriaPremio]:
    return {c.nombre.lower(): c for c in db.scalars(select(CategoriaPremio))}


def rifas(db: Session, lista: list[Rifa]) -> dict[uuid.UUID, dict[str, Any]]:
    """Resumen de cada rifa: lo que muestran C17, C19, C20, R20, R21 y A13."""
    if not lista:
        return {}
    cuentas = conteos(db, lista)
    loterias = _loterias(db)
    categorias = _categorias(db)
    codigos = dict(
        db.execute(select(Usuario.id, Usuario.codigo).where(Usuario.id.in_({r.rifador_id for r in lista}))).all()
    )
    salida: dict[uuid.UUID, dict[str, Any]] = {}
    for r in lista:
        vendidos, disponibles = cuentas.get(r.id, (0, r.cantidad_boletos or 0))
        total = r.cantidad_boletos or 0
        porcentaje = (vendidos * 100) // total if total else 0
        cat = categorias.get((r.categoria or "").lower())
        en_venta = r.estado == EstadoRifa.EN_VENTA
        salida[r.id] = {
            "codigo": r.codigo,
            "nombre_premio": r.nombre_premio,
            "valor_premio": r.valor_premio,
            "valor_premio_texto": f"Premio de {formato_pesos(r.valor_premio)}" if r.valor_premio else None,
            "precio_boleto": r.precio_boleto,
            "precio_boleto_texto": formato_pesos(r.precio_boleto) if r.precio_boleto else None,
            "cantidad_boletos": total,
            "cantidad_boletos_texto": miles(total),
            "vendidos": vendidos,
            "disponibles": disponibles,
            "porcentaje_vendido": porcentaje,
            "progreso_texto": (
                f"{porcentaje} % vendido · {miles(disponibles)} disponibles"
                if en_venta
                else f"Ventas cerradas · Sorteo {comun.fecha(r.fecha_sorteo)}"
            ),
            "fecha_sorteo": comun.en_bogota(r.fecha_sorteo),
            "fecha_sorteo_texto": comun.fecha(r.fecha_sorteo),
            "loteria": loterias.get(r.loteria_codigo or "", r.loteria_codigo),
            "autorizacion": r.numero_autorizacion,
            "sello": ciclo.sello_garantias(db, r)["resumen"],
            "categoria": r.categoria,
            "categoria_grupo": cat.grupo if cat else None,
            "estado": r.estado,
            "en_venta": en_venta,
            "rifador_codigo": codigos.get(r.rifador_id),
            "linea_responsable": LINEA_RESPONSABLE if en_venta else None,
        }
    return salida


def rifadores(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    if not ids:
        return {}
    filas = db.execute(
        select(Usuario.id, Usuario.codigo, PerfilRifador)
        .join(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
        .where(Usuario.id.in_(ids))
    ).all()
    return {
        uid: {
            "codigo": codigo,
            "nombre": p.nombre_titular,
            "verificado": p.verificado,
            "insignia": "Rifador verificado por Clover" if p.verificado else None,
            "foto_ref": p.foto_ref,
            "ciudad": p.ciudad,
        }
        for uid, codigo, p in filas
    }
