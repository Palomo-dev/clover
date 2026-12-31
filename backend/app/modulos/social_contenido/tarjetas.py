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
from app.core.errores import NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.boletos.modelos import EstadoNumero, NumeroRifa
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import azar, garantias, lugares, premios
from app.modulos.rifas.catalogo_publico import ESTADOS_PUBLICOS
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, PremioRifa, Rifa, TipoEvidencia
from app.modulos.social_contenido import comun

LINEA_RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones"


def miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def quedan_muchos(db: Session, rifa: Rifa) -> tuple[bool, int, int]:
    """¿Es mentira decir que se acaban los boletos? Con los que quedan y el total."""
    _vendidos, disponibles = conteos(db, [rifa]).get(rifa.id, (0, rifa.cantidad_boletos or 0))
    total = rifa.cantidad_boletos or 1
    return disponibles * 10_000 >= int(comun.parametro(db, "soc_escasez_umbral_pb")) * total, disponibles, total


def conteos(db: Session, rifas: Iterable[Rifa]) -> dict[uuid.UUID, tuple[int, int]]:
    """{rifa_id: (vendidos, disponibles)}. Sin filas de números (no publicada): todo disponible.

    Se cuentan solo los que ya no están: contar los libres era leer casi toda la rifa para saber lo mismo."""
    lista = list(rifas)
    ids = [r.id for r in lista]
    if not ids:
        return {}
    filas = db.execute(
        select(NumeroRifa.rifa_id, NumeroRifa.estado, func.count())
        .where(
            NumeroRifa.rifa_id.in_(ids),
            NumeroRifa.estado.in_([e for e in EstadoNumero if e != EstadoNumero.DISPONIBLE]),
        )
        .group_by(NumeroRifa.rifa_id, NumeroRifa.estado)
    ).all()
    por: dict[uuid.UUID, dict[str, int]] = {}
    for rid, estado, n in filas:
        por.setdefault(rid, {})[estado] = int(n)
    salida = {}
    for r in lista:
        c = por.get(r.id, {})
        salida[r.id] = (c.get(EstadoNumero.VENDIDO, 0), max(0, (r.cantidad_boletos or 0) - sum(c.values())))
    return salida


def _loterias(db: Session) -> dict[str, str]:
    return {codigo: x.nombre for codigo, x in catalogo.todas_las_loterias(db).items()}


def _categorias(db: Session) -> dict[str, CategoriaPremio]:
    return {c.nombre.lower(): c for c in catalogo.todas_las_categorias(db)}


def portadas(db: Session, ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, str]:
    """{rifa_id: referencia de la primera foto del premio}. En un combo, la del premio principal. Solo fotos que se
    pueden abrir."""
    filas = db.execute(
        select(EvidenciaRifa.rifa_id, EvidenciaRifa.archivo_ref)
        .outerjoin(PremioRifa, PremioRifa.id == EvidenciaRifa.premio_id)
        .where(EvidenciaRifa.rifa_id.in_(list(ids)), EvidenciaRifa.tipo == TipoEvidencia.FOTO)
        .order_by(EvidenciaRifa.rifa_id, PremioRifa.orden, EvidenciaRifa.orden)
    ).all()
    existen = premios.fotos_que_existen(db, [e.archivo_ref for e in filas if e.archivo_ref])
    salida: dict[uuid.UUID, str] = {}
    for e in filas:
        if e.archivo_ref in existen:
            salida.setdefault(e.rifa_id, e.archivo_ref)
    return salida


def _rifa_publica(db: Session, codigo: str) -> Rifa | None:
    return db.scalar(select(Rifa).where(Rifa.codigo == codigo.strip().upper(), Rifa.estado.in_(ESTADOS_PUBLICOS)))


def rifa_publica(db: Session, codigo: str) -> Rifa:
    rifa = _rifa_publica(db, codigo)
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def referencia_portada(db: Session, codigo: str, *, equipo: bool = False) -> str:
    """La foto que se muestra sin sesión: solo de una rifa que ya es pública. El equipo ve la de cualquiera."""
    todas = select(Rifa).where(Rifa.codigo == codigo.strip().upper())
    rifa = db.scalar(todas) if equipo else _rifa_publica(db, codigo)
    ref = portadas(db, [rifa.id]).get(rifa.id) if rifa else None
    if ref is None:
        raise NoEncontrado("Esta rifa no tiene foto.", "FOTO_NO_ENCONTRADA")
    return ref


def referencia_foto(db: Session, codigo: str, n: int, orden: int | None = None) -> str:
    """La foto número `n` (desde 1) de la rifa o, con `orden`, la de ese premio del combo."""
    rifa = _rifa_publica(db, codigo)
    fotos: list[str] = []
    if rifa is not None:
        lista = premios.de_rifa(db, rifa.id)
        evs = list(db.scalars(select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id)))
        de_cada = premios.fotos_publicas(db, lista, evs)
        fotos = [ref for p in lista if orden is None or p.orden == orden for ref in de_cada[p.id]]
    if not 1 <= n <= len(fotos):
        raise NoEncontrado("Esta rifa no tiene esa foto.", "FOTO_NO_ENCONTRADA")
    return fotos[n - 1]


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
    donde = lugares.bloques(db, lista)
    fotos = portadas(db, [r.id for r in lista])
    de_combos = premios.de_combos(db, lista)
    codigos_premio = premios.codigos_categoria(db) if any(de_combos.values()) else {}
    portadas_premio = premios.portadas_de_combos(db, lista, de_combos)
    sellos = garantias.resumenes(db, lista)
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
            "foto_url": f"/rifas/{r.codigo}/portada" if r.id in fotos and r.estado in ESTADOS_PUBLICOS else None,
            "valor_premio": r.valor_premio,
            "valor_premio_texto": premios.texto_suma(de_combos[r.id], r.moneda)
            if de_combos[r.id]
            else (f"Premio de {formato_pesos(r.valor_premio, r.moneda)}" if r.valor_premio else None),
            "es_combo": r.es_combo,
            "premios": premios.breves(de_combos[r.id], codigos_premio, r.moneda, portadas_premio),
            "precio_boleto": r.precio_boleto,
            "precio_boleto_texto": formato_pesos(r.precio_boleto, r.moneda) if r.precio_boleto else None,
            "compra_minima": r.compra_minima,
            "pago_minimo": r.compra_minima * (r.precio_boleto or 0),
            "lugar": donde[r.id],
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
            "cierre_ventas_en": comun.en_bogota(r.cierre_ventas_en),
            "loteria": azar.nombre_sorteo(r, loterias.get(r.loteria_codigo or "", r.loteria_codigo)),
            "autorizacion": r.numero_autorizacion,
            "sello": sellos[r.id],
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
            "foto_url": enlaces.foto_perfil(codigo, p.foto_ref),
            "ciudad": p.ciudad,
        }
        for uid, codigo, p in filas
    }
