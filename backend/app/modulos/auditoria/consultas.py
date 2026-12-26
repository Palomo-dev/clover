"""Consultas de la bitácora para el panel (A10, A12): filtros, paginación, nombres y exportación.

    Filtros(...)                                     # desde, hasta, entidad, entidad_id, actor_id, rifa_codigo,
                                                     # quien, accion, q, tipo, evento, origen
    pagina(db, filtros, pag) -> (list[dict], total)  # eventos enriquecidos, del más reciente al más antiguo
    evento(db, id) -> dict                           # detalle (con huella_anterior)
    exportar_csv(db, filtros, actor) -> (str, int)   # CSV + evento «bitacora.exportada» (hace commit)
    registrar_consulta_fiscal(db, lector, consulta, filtros)   # solo la autoridad: deja «fiscalizacion.consulta»

Las consultas del equipo no escriben en la bitácora; las de la autoridad (roles de solo lectura) sí, porque
la autoridad exige el registro de lo que consulta.
"""

import csv
import io
import json
import uuid
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import datetime
from typing import Any

from sqlalchemy import String, Text, and_, cast, func, or_, select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import clasificacion as C
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos.modelos import Sorteo

MAXIMO_EXPORTACION = 50_000  # filas por archivo; más que eso, acota las fechas


@dataclass(frozen=True)
class FormatoExtra:
    """Formato de exportación de la bitácora que aporta un módulo integrado (hoy «pdf» y «xlsx», de soporte_control).
    `generar(db, filtros, actor) -> (bytes, filas)` deja «bitacora.exportada» y hace commit."""

    generar: Callable[[Session, "Filtros", Usuario], tuple[bytes, int]]
    tipo_contenido: str
    extension: str


_FORMATOS_EXTRA: dict[str, FormatoExtra] = {}


def registrar_formato(formato: str, extra: FormatoExtra) -> None:
    """Lo llama el módulo dueño en `al_iniciar`. Idempotente. «csv» es del núcleo y no se reemplaza."""
    if formato == "csv":
        raise ValueError("El CSV de la bitácora es del núcleo.")
    _FORMATOS_EXTRA[formato] = extra


def formato_extra(formato: str) -> FormatoExtra | None:
    return _FORMATOS_EXTRA.get(formato)


@dataclass
class Filtros:
    desde: datetime | None = None
    hasta: datetime | None = None
    entidad: str | None = None
    entidad_id: str | None = None
    actor_id: uuid.UUID | None = None
    rifa_codigo: str | None = None
    quien: str | None = None
    accion: str | None = None
    q: str | None = None
    # Varios valores: con que coincida uno basta (app/modulos/auditoria/clasificacion.py).
    tipo: list[str] = field(default_factory=list)
    evento: list[str] = field(default_factory=list)
    origen: list[str] = field(default_factory=list)

    def usados(self) -> dict[str, Any]:
        return {
            k: ", ".join(v) if isinstance(v, list) else str(v)
            for k, v in asdict(self).items()
            if v not in (None, "", [])
        }


def _patron(texto: str) -> str:
    limpio = texto.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{limpio}%"


def _condiciones(db: Session, f: Filtros) -> list[Any]:
    E = EventoAuditoria
    conds: list[Any] = []
    if f.desde:
        conds.append(E.ocurrido_en >= f.desde)
    if f.hasta:
        conds.append(E.ocurrido_en <= f.hasta)
    if f.entidad:
        conds.append(E.entidad == f.entidad)
    if f.entidad_id:
        conds.append(E.entidad_id == f.entidad_id)
    for valores, columna in ((f.tipo, C.TIPO), (f.evento, C.EVENTO), (f.origen, C.ORIGEN)):
        if valores:
            conds.append(columna.in_(valores))
    if f.actor_id:
        conds.append(E.actor_id == f.actor_id)
    if f.accion:
        a = f.accion.strip()
        conds.append(or_(E.accion == a, E.accion.like(_patron(a)[1:-1] + ".%", escape="\\")))
    if f.rifa_codigo:
        codigo = f.rifa_codigo.strip().upper()
        opciones: list[Any] = [
            E.datos["rifa_codigo"].astext == codigo,
            E.datos["rifa"].astext == codigo,
            and_(E.entidad == "rifa", E.entidad_id == codigo),
        ]
        rifa_id = db.scalar(select(Rifa.id).where(Rifa.codigo == codigo))
        if rifa_id is not None:
            opciones.append(and_(E.entidad == "rifa", E.entidad_id == str(rifa_id)))
            opciones.append(
                and_(
                    E.entidad == "sorteo",
                    E.entidad_id.in_(select(cast(Sorteo.id, String)).where(Sorteo.rifa_id == rifa_id)),
                )
            )
        conds.append(or_(*opciones))
    if f.quien:
        texto = f.quien.strip()
        if texto.lower() == "sistema":
            conds.append(E.actor_id.is_(None))
        else:
            p = _patron(texto)
            ids = select(Usuario.id).where(
                or_(
                    func.concat_ws(" ", Usuario.nombres, Usuario.apellidos).ilike(p, escape="\\"),
                    Usuario.usuario_panel.ilike(p, escape="\\"),
                    Usuario.correo.ilike(p, escape="\\"),
                    Usuario.alias.ilike(p, escape="\\"),
                    Usuario.codigo.ilike(p, escape="\\"),
                )
            )
            conds.append(E.actor_id.in_(ids))
    if f.q:
        p = _patron(f.q)
        conds.append(
            or_(
                E.accion.ilike(p, escape="\\"),
                E.entidad.ilike(p, escape="\\"),
                E.entidad_id.ilike(p, escape="\\"),
                cast(E.datos, Text).ilike(p, escape="\\"),
            )
        )
    return conds


def codigo_evento(ident: int) -> str:
    return f"BT-{ident:07d}"


def _nombre(u: Usuario) -> str:
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.alias or u.usuario_panel or u.codigo


def _enriquecer(db: Session, eventos: list[EventoAuditoria], detalle: bool = False) -> list[dict[str, Any]]:
    actor_ids = {e.actor_id for e in eventos if e.actor_id}
    actores = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_(actor_ids)))} if actor_ids else {}
    rifa_uuids: set[uuid.UUID] = set()
    sorteo_uuids: set[uuid.UUID] = set()
    for e in eventos:
        if e.entidad in ("rifa", "sorteo") and e.entidad_id:
            try:
                ident = uuid.UUID(e.entidad_id)
            except ValueError:
                continue
            (rifa_uuids if e.entidad == "rifa" else sorteo_uuids).add(ident)
    codigos_rifa: dict[str, str] = {}
    if rifa_uuids:
        for rid, cod in db.execute(select(Rifa.id, Rifa.codigo).where(Rifa.id.in_(rifa_uuids))):
            codigos_rifa[str(rid)] = cod
    codigos_sorteo: dict[str, str] = {}
    if sorteo_uuids:
        for sid, cod in db.execute(
            select(Sorteo.id, Rifa.codigo).join(Rifa, Rifa.id == Sorteo.rifa_id).where(Sorteo.id.in_(sorteo_uuids))
        ):
            codigos_sorteo[str(sid)] = cod

    ids = [e.id for e in eventos]
    clases = {
        id_: (tipo, evento, origen)
        for id_, tipo, evento, origen in db.execute(
            select(EventoAuditoria.id, C.TIPO, C.EVENTO, C.ORIGEN).where(EventoAuditoria.id.in_(ids))
        )
    }
    salida = []
    for e in eventos:
        tipo, clase_evento, origen = clases[e.id]
        datos = e.datos or {}
        rifa_codigo = None
        if e.entidad == "rifa" and e.entidad_id:
            rifa_codigo = e.entidad_id if e.entidad_id.startswith("RF-") else codigos_rifa.get(e.entidad_id)
        elif e.entidad == "sorteo" and e.entidad_id:
            rifa_codigo = codigos_sorteo.get(e.entidad_id)
        if rifa_codigo is None:
            for clave in ("rifa_codigo", "rifa"):
                valor = datos.get(clave)
                if isinstance(valor, str) and valor.startswith("RF-"):
                    rifa_codigo = valor
                    break
        u = actores.get(e.actor_id) if e.actor_id else None
        actor = None
        if e.actor_id:
            actor = {
                "id": str(e.actor_id),
                "codigo": u.codigo if u else None,
                "nombre": _nombre(u) if u else "Usuario eliminado",
                "clave": u.usuario_panel if u else None,
                "roles": [r for r in (e.actor_rol or "").split(",") if r],
            }
        fila = {
            "id": e.id,
            "codigo": codigo_evento(e.id),
            "ocurrido_en": e.ocurrido_en,
            "actor_id": str(e.actor_id) if e.actor_id else None,
            "actor_rol": e.actor_rol,
            "actor": actor,
            "accion": e.accion,
            "entidad": e.entidad,
            "entidad_id": e.entidad_id,
            "rifa_codigo": rifa_codigo,
            "tipo": tipo,
            "evento": clase_evento,
            "origen": origen,
            "datos": datos,
            "huella": e.huella,
        }
        if detalle:
            fila["huella_anterior"] = e.huella_anterior
        salida.append(fila)
    return salida


def pagina(db: Session, f: Filtros, pag: Paginacion) -> tuple[list[dict[str, Any]], int]:
    conds = _condiciones(db, f)
    total = db.scalar(select(func.count()).select_from(EventoAuditoria).where(*conds)) or 0
    eventos = list(
        db.scalars(
            select(EventoAuditoria)
            .where(*conds)
            .order_by(EventoAuditoria.id.desc())
            .offset(pag.desde)
            .limit(pag.por_pagina)
        )
    )
    return _enriquecer(db, eventos), total


def evento(db: Session, ident: int) -> dict[str, Any]:
    e = db.get(EventoAuditoria, ident)
    if e is None:
        raise NoEncontrado("No encontramos ese registro de la bitácora.", "EVENTO_NO_ENCONTRADO")
    return _enriquecer(db, [e], detalle=True)[0]


def registrar_consulta_fiscal(db: Session, lector: Usuario, consulta: str, filtros: dict[str, Any]) -> None:
    """La autoridad deja rastro de lo que consulta; el equipo no (sus consultas no llenan la bitácora)."""
    if not permisos.es_solo_lectura(lector):
        return
    auditoria.registrar(db, "fiscalizacion.consulta", "bitacora", None, lector, {"consulta": consulta, **filtros})
    db.commit()


_COLUMNAS = [
    "codigo",
    "ocurrido_en",
    "accion",
    "entidad",
    "entidad_id",
    "rifa_codigo",
    "actor_codigo",
    "actor_nombre",
    "actor_roles",
    "datos",
    "huella",
]


def _celda(valor: Any) -> str:
    texto = "" if valor is None else str(valor)
    # Evita que una hoja de cálculo interprete una celda como fórmula.
    if texto[:1] in ("=", "+", "-", "@", "\t", "\r"):
        texto = "'" + texto
    return texto


def exportar_csv(db: Session, f: Filtros, actor: Usuario, formato: str = "csv") -> tuple[str, int]:
    if formato != "csv":
        raise ErrorClover(
            "FORMATO_NO_DISPONIBLE",
            "Por ahora la bitácora se exporta solo en CSV" + (", Excel o PDF." if "pdf" in _FORMATOS_EXTRA else "."),
            422,
            detalles={"formato": formato},
        )
    conds = _condiciones(db, f)
    total = db.scalar(select(func.count()).select_from(EventoAuditoria).where(*conds)) or 0
    if total > MAXIMO_EXPORTACION:
        raise ErrorClover(
            "EXPORTACION_MUY_GRANDE",
            f"Son {total} registros. Acota las fechas o los filtros para exportar como mucho {MAXIMO_EXPORTACION}.",
            422,
            detalles={"total": total, "maximo": MAXIMO_EXPORTACION},
        )
    eventos = list(db.scalars(select(EventoAuditoria).where(*conds).order_by(EventoAuditoria.id)))
    buffer = io.StringIO()
    escritor = csv.writer(buffer, lineterminator="\r\n")
    escritor.writerow(_COLUMNAS)
    for fila in _enriquecer(db, eventos):
        actor_fila = fila["actor"] or {}
        escritor.writerow(
            [
                _celda(fila["codigo"]),
                _celda(fila["ocurrido_en"].isoformat()),
                _celda(fila["accion"]),
                _celda(fila["entidad"]),
                _celda(fila["entidad_id"]),
                _celda(fila["rifa_codigo"]),
                _celda(actor_fila.get("codigo")),
                _celda(actor_fila.get("nombre") or ("Sistema" if not fila["actor_id"] else "")),
                _celda(" ".join(actor_fila.get("roles", []))),
                _celda(json.dumps(fila["datos"], ensure_ascii=False, sort_keys=True, default=str)),
                _celda(fila["huella"]),
            ]
        )
    auditoria.registrar(
        db,
        "bitacora.exportada",
        "bitacora",
        None,
        actor,
        {"formato": formato, "filas": len(eventos), "filtros": f.usados()},
    )
    db.commit()
    return "﻿" + buffer.getvalue(), len(eventos)
