"""Adaptador ÚNICO de escritura sobre tablas del núcleo (catálogo y acceso) para A11.

Por qué existe: `docs/backend-modulos.md` no publica todavía un contrato para cambiar parámetros, loterías,
tamaños, categorías, permisos de rol ni roles de una persona. Mientras la integradora lo publica (pedido en
INTEGRAR.md), este archivo hace esas escrituras de forma aislada y SOLO se llama desde `al_aprobar` de una
acción con doble aprobación (configuracion.py), es decir, cuando dos personas distintas ya lo aprobaron.
Cada función: no hace commit, devuelve el valor anterior y el nuevo, y no toca nada más.

Cuando exista el contrato oficial, se reemplaza el cuerpo de estas funciones por la llamada y nada más cambia.
"""

from datetime import time
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, object_session

from app.core import reloj
from app.core.errores import NoEncontrado
from app.modulos.acceso.modelos import PermisoRol, Usuario, UsuarioRol
from app.modulos.catalogo.modelos import CategoriaPremio, FuenteLoteria, Loteria, Parametro, TamanoRifa
from app.modulos.internacional.modelos import Pais

# ---- Lecturas que necesitan las validaciones -------------------------------------------------------------


def parametro(db: Session, clave: str, bloquear: bool = False) -> Parametro:
    fila = db.get(Parametro, clave, with_for_update=bloquear) if bloquear else db.get(Parametro, clave)
    if fila is None:
        raise NoEncontrado(f"No existe el parámetro «{clave}».", "PARAMETRO_INEXISTENTE")
    return fila


def loteria(db: Session, codigo: str, bloquear: bool = False) -> Loteria | None:
    return db.get(Loteria, codigo, with_for_update=bloquear) if bloquear else db.get(Loteria, codigo)


def tamano(db: Session, cantidad: int, bloquear: bool = False) -> TamanoRifa | None:
    return db.get(TamanoRifa, cantidad, with_for_update=bloquear) if bloquear else db.get(TamanoRifa, cantidad)


def categoria(db: Session, codigo: str, bloquear: bool = False) -> CategoriaPremio | None:
    return db.get(CategoriaPremio, codigo, with_for_update=bloquear) if bloquear else db.get(CategoriaPremio, codigo)


def foto_loteria(lot: Loteria | None) -> dict[str, Any] | None:
    if lot is None:
        return None
    return {
        "nombre": lot.nombre,
        "dia_semana": lot.dia_semana,
        "hora_sorteo": lot.hora_sorteo.strftime("%H:%M"),
        "habilitada": lot.habilitada,
        "resultados_url": lot.resultados_url,
        "regla_festivo": lot.regla_festivo,
        **{clave: _lee_sola(lot, numero) for clave, numero in LECTURAS.items()},
    }


# «Lee sola»: hay permiso por escrito para que Clover lea esa página.
LECTURAS = {"lee_oficial": 1, "lee_segunda": 2}


def _lee_sola(lot: Loteria, numero: int) -> bool:
    db = object_session(lot)
    fila = db.get(FuenteLoteria, (lot.codigo, numero)) if db else None
    return bool(fila and fila.habilitada)


def foto_categoria(c: CategoriaPremio | None) -> dict[str, Any] | None:
    if c is None:
        return None
    return {"nombre": c.nombre, "grupo": c.grupo, "grupo_nombre": c.grupo_nombre, "estado": c.estado}


def pais(db: Session, codigo: str, bloquear: bool = False) -> Pais:
    fila = db.get(Pais, codigo, with_for_update=bloquear) if bloquear else db.get(Pais, codigo)
    if fila is None:
        raise NoEncontrado("No encontramos ese país.", "PAIS_NO_ENCONTRADO")
    return fila


def foto_pais(p: Pais) -> dict[str, Any]:
    return {"autoridad": p.autoridad, "idioma_legal": p.idioma_legal, "activo": p.activo}


def roles_de(u: Usuario) -> list[str]:
    return sorted(r.rol for r in u.roles)


# ---- Escrituras (solo desde al_aprobar) -----------------------------------------------------------------


def cambiar_parametro(db: Session, clave: str, valor: Any) -> tuple[Any, Any]:
    fila = parametro(db, clave, bloquear=True)
    antes = fila.valor
    fila.valor = valor
    fila.actualizado_en = reloj.ahora()
    db.flush()
    return antes, valor


def cambiar_loteria(db: Session, codigo: str, nuevo: dict[str, Any]) -> tuple[Any, Any]:
    lot = loteria(db, codigo, bloquear=True)
    antes = foto_loteria(lot)
    if lot is None:
        lot = Loteria(codigo=codigo, nombre=nuevo["nombre"], dia_semana=0, hora_sorteo=time(22, 0), habilitada=True)
        db.add(lot)
    if "nombre" in nuevo:
        lot.nombre = nuevo["nombre"]
    if "dia_semana" in nuevo:
        lot.dia_semana = int(nuevo["dia_semana"])
    if "hora_sorteo" in nuevo:
        hh, mm = (int(x) for x in str(nuevo["hora_sorteo"]).split(":"))
        lot.hora_sorteo = time(hh, mm)
    if "habilitada" in nuevo:
        lot.habilitada = bool(nuevo["habilitada"])
    if "resultados_url" in nuevo:
        lot.resultados_url = nuevo["resultados_url"]
    if "regla_festivo" in nuevo:
        lot.regla_festivo = nuevo["regla_festivo"]
    db.flush()
    for clave, numero in LECTURAS.items():
        fila = db.get(FuenteLoteria, (codigo, numero), with_for_update=True)
        if fila is None:
            fila = FuenteLoteria(loteria_codigo=codigo, fuente=numero, habilitada=False)
            db.add(fila)
        if clave in nuevo:
            fila.habilitada = bool(nuevo[clave])
    db.flush()
    return antes, foto_loteria(lot)


def cambiar_tamano(db: Session, cantidad: int, estado: str) -> tuple[Any, Any]:
    t = tamano(db, cantidad, bloquear=True)
    if t is None:
        raise NoEncontrado("No existe ese tamaño de rifa.", "TAMANO_INEXISTENTE")
    antes = t.estado
    t.estado = estado
    t.actualizado_en = reloj.ahora()
    db.flush()
    return antes, estado


def cambiar_categoria(db: Session, codigo: str, nuevo: dict[str, Any]) -> tuple[Any, Any]:
    c = categoria(db, codigo, bloquear=True)
    antes = foto_categoria(c)
    if c is None:
        c = CategoriaPremio(
            codigo=codigo,
            nombre=nuevo["nombre"],
            grupo=nuevo["grupo"],
            grupo_nombre=nuevo["grupo_nombre"],
            orden=int(nuevo.get("orden") or 99),
            estado=nuevo.get("estado") or "habilitada",
            fuente="supuesto",
            referencia="Agregada desde A11 con doble aprobación.",
        )
        db.add(c)
    elif "estado" in nuevo:
        c.estado = nuevo["estado"]
    db.flush()
    return antes, foto_categoria(c)


def cambiar_pais(db: Session, codigo: str, nuevo: dict[str, Any]) -> tuple[Any, Any]:
    p = pais(db, codigo, bloquear=True)
    antes = foto_pais(p)
    for campo in ("autoridad", "idioma_legal", "activo"):
        if campo in nuevo:
            setattr(p, campo, nuevo[campo])
    db.flush()
    return antes, foto_pais(p)


def cambiar_permiso(db: Session, rol: str, permiso: str, dar: bool) -> tuple[Any, Any]:
    tiene = db.get(PermisoRol, (rol, permiso)) is not None
    if dar and not tiene:
        db.add(PermisoRol(rol=rol, permiso=permiso))
    elif not dar and tiene:
        db.execute(delete(PermisoRol).where(PermisoRol.rol == rol, PermisoRol.permiso == permiso))
    db.flush()
    return tiene, dar


def cambiar_rol_persona(db: Session, usuario: Usuario, rol_nuevo: str, roles_panel: set[str]) -> tuple[Any, Any]:
    """Reemplaza los roles del panel de la persona por `rol_nuevo`; conserva los roles de las apps."""
    antes = roles_de(usuario)
    db.execute(
        delete(UsuarioRol).where(UsuarioRol.usuario_id == usuario.id, UsuarioRol.rol.in_(roles_panel - {rol_nuevo}))
    )
    if db.scalar(select(UsuarioRol).where(UsuarioRol.usuario_id == usuario.id, UsuarioRol.rol == rol_nuevo)) is None:
        db.add(UsuarioRol(usuario_id=usuario.id, rol=rol_nuevo))
    db.flush()
    db.expire(usuario, ["roles"])
    return antes, roles_de(usuario)
