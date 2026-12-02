"""Relaciones entre usuarios: perfil social (alias y privacidad), seguimientos y bloqueos.

Contrato (estable; lo consume `social_mensajes` por el proveedor `relaciones`):

    RelacionesClover().esta_bloqueado(db, a, b)   -> True si cualquiera de los dos bloqueó al otro
    RelacionesClover().puede_escribir(db, de, a)  -> bloqueos + «Quién puede escribirte» de `a`
    RelacionesClover().sigue_a(db, x, y)          -> x sigue a y
    RelacionesClover().usuario_suspendido(db, u)  -> sanción vigente de suspensión o expulsión (proveedor «sanciones»)
    RelacionesClover().bloquear(db, de, a)        -> `de` bloquea a `a` (C29 «Bloquear también»); sin commit

Ninguna de esas lecturas escribe ni hace commit. Las operaciones (seguir, bloquear, privacidad) hacen commit.
"""

import re
import uuid
from typing import Any

from sqlalchemy import and_, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import eventos, proveedores
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_contenido import comun
from app.modulos.social_contenido.modelos import Bloqueo, PerfilSocial, QuienEscribe, Seguimiento

_RE_ALIAS = re.compile(r"^[a-z0-9._]{3,20}$")
TEXTO_ALIAS = "Usa entre 3 y 20 caracteres: letras, números, punto o guion bajo."


def frase(texto: str) -> str:
    """Cierra con punto sin duplicarlo («… S.A.S.»)."""
    return texto if texto.endswith(".") else texto + "."


# ---- Lecturas puras (sin escribir) ---------------------------------------------------------------------------


def bloqueo_de(db: Session, bloqueador: uuid.UUID, bloqueado: uuid.UUID) -> bool:
    return db.get(Bloqueo, (bloqueador, bloqueado)) is not None


def esta_bloqueado(db: Session, a: uuid.UUID, b: uuid.UUID) -> bool:
    if a == b:
        return False
    return bool(
        db.scalar(
            select(
                exists().where(
                    or_(
                        and_(Bloqueo.bloqueador_id == a, Bloqueo.bloqueado_id == b),
                        and_(Bloqueo.bloqueador_id == b, Bloqueo.bloqueado_id == a),
                    )
                )
            )
        )
    )


def sigue_a(db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool:
    return db.get(Seguimiento, (seguidor, seguido)) is not None


def es_rifador(db: Session, usuario_id: uuid.UUID) -> bool:
    u = db.get(Usuario, usuario_id)
    return bool(u and u.tiene_rol(Rol.RIFADOR))


def quien_escribe_de(db: Session, usuario_id: uuid.UUID) -> str:
    """Lo guardado, o el valor por defecto sin crear el perfil: rifadores «todos», compradores «seguidos»."""
    perfil = db.get(PerfilSocial, usuario_id)
    if perfil is not None:
        return perfil.quien_escribe
    return QuienEscribe.TODOS if es_rifador(db, usuario_id) else QuienEscribe.SEGUIDOS


def puede_escribir(db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
    if de == a:
        return False
    if esta_bloqueado(db, de, a):
        return False
    regla = quien_escribe_de(db, a)
    if regla == QuienEscribe.NADIE:
        return False
    if regla == QuienEscribe.SEGUIDOS:
        return sigue_a(db, a, de)
    return True


def usuario_suspendido(db: Session, usuario_id: uuid.UUID) -> bool:
    sancion = proveedores.obtener("sanciones").vigente(db, usuario_id)
    return bool(sancion and sancion.get("tipo") in ("suspension", "expulsion"))


class RelacionesClover:
    """Implementación del proveedor `relaciones` (docs/backend-modulos.md §7)."""

    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        return esta_bloqueado(db, entre, y)

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        return puede_escribir(db, de, a)

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool:
        return sigue_a(db, seguidor, seguido)

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        return usuario_suspendido(db, usuario)

    def bloquear(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        """El mismo bloqueo de `PUT /bloqueos/{codigo}` (C23), sin commit. False si no se puede."""
        usuario, otro = db.get(Usuario, de), db.get(Usuario, a)
        if not comun.activo(usuario) or not comun.activo(otro) or de == a:
            return False
        if otro.tiene_rol(*_ROLES_PANEL_NO_BLOQUEABLES):  # type: ignore[union-attr]
            return False
        _bloquear_par(db, usuario, otro)  # type: ignore[arg-type]
        return True


def texto_no_escribe(db: Session, perfil_alias: str, de: uuid.UUID | None, a: uuid.UUID) -> str | None:
    """Por qué no puedes escribirle (C22), o None si puedes."""
    if de is None:
        return "Ingresa para escribirle."
    if puede_escribir(db, de, a):
        return None
    regla = quien_escribe_de(db, a)
    if regla == QuienEscribe.NADIE:
        return f"{perfil_alias} no recibe mensajes."
    if regla == QuienEscribe.SEGUIDOS:
        return f"{perfil_alias} solo recibe mensajes de personas que sigue."
    return f"{perfil_alias} no recibe mensajes."


# ---- Perfil social -----------------------------------------------------------------------------------------


def _alias_base(u: Usuario) -> str:
    if u.alias:
        base = comun.sin_tildes(u.alias)
    elif u.nombres:
        nombre = comun.sin_tildes(u.nombres.split()[0])
        inicial = comun.sin_tildes(u.apellidos.strip()[0]) if u.apellidos else ""
        base = f"{nombre}.{inicial}" if inicial else nombre
    else:
        base = "persona"
    base = re.sub(r"\s+", ".", base)
    base = re.sub(r"[^a-z0-9._]", "", base).strip("._")[:16]
    return base if len(base) >= 3 else (base + "clv")[:16]


def _alias_libre(db: Session, base: str) -> str:
    if not db.scalar(select(exists().where(func.lower(PerfilSocial.alias) == base))):
        return base
    n = 2
    while True:
        candidato = f"{base[: 20 - len(str(n)) - 1]}.{n}" if len(base) + len(str(n)) + 1 > 20 else f"{base}.{n}"
        if not db.scalar(select(exists().where(func.lower(PerfilSocial.alias) == candidato))):
            return candidato
        n += 1


def perfil_de(db: Session, usuario_id: uuid.UUID, crear: bool = True) -> PerfilSocial | None:
    """El perfil social; si no existe y `crear`, lo crea privado por defecto (no hace commit)."""
    perfil = db.get(PerfilSocial, usuario_id)
    if perfil is not None or not crear:
        return perfil
    u = db.get(Usuario, usuario_id)
    if u is None:
        raise NoEncontrado(comun.PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")
    alias = _alias_libre(db, _alias_base(u))
    db.execute(
        insert(PerfilSocial)
        .values(
            usuario_id=usuario_id,
            alias=alias,
            quien_escribe=QuienEscribe.TODOS if u.tiene_rol(Rol.RIFADOR) else QuienEscribe.SEGUIDOS,
            mostrar_foto=False,
            mostrar_intereses=False,
            mostrar_siguiendo=False,
            mostrar_premios=False,
        )
        .on_conflict_do_nothing()
    )
    db.flush()
    perfil = db.get(PerfilSocial, usuario_id)
    assert perfil is not None
    return perfil


def perfil_por_alias(db: Session, alias: str) -> PerfilSocial | None:
    return db.scalar(select(PerfilSocial).where(func.lower(PerfilSocial.alias) == alias.strip().lower()))


def validar_alias(db: Session, alias: Any, usuario_id: uuid.UUID) -> str:
    valor = str(alias or "").strip().lower()
    if not _RE_ALIAS.match(valor):
        raise ErrorClover("ALIAS_INVALIDO", TEXTO_ALIAS, 422, detalles={"campo": "alias"})
    otro = perfil_por_alias(db, valor)
    if otro is not None and otro.usuario_id != usuario_id:
        raise ErrorClover("ALIAS_OCUPADO", "Ese alias ya existe. Prueba con otro.", 409, detalles={"campo": "alias"})
    return valor


def privacidad(perfil: PerfilSocial) -> dict[str, Any]:
    return {
        "alias": {"visible": True, "fijo": True, "texto": "Siempre visible"},
        "mostrar_foto": perfil.mostrar_foto,
        "mostrar_intereses": perfil.mostrar_intereses,
        "mostrar_siguiendo": perfil.mostrar_siguiendo,
        "mostrar_premios": perfil.mostrar_premios,
        "quien_escribe": perfil.quien_escribe,
        "opciones_quien_escribe": [
            {"valor": QuienEscribe.TODOS, "texto": "Todos"},
            {"valor": QuienEscribe.SEGUIDOS, "texto": "Personas que sigo"},
            {"valor": QuienEscribe.NADIE, "texto": "Nadie"},
        ],
        "nota": "Tu nombre, documento, celular, correo y boletos nunca se muestran a otros compradores.",
        "ayuda_premios": "Muestra la rifa y el número, nunca el valor que cobraste ni tus datos.",
        "ayuda_quien_escribe": (
            "No cambia los canales de tus rifas, los grupos en los que ya estás ni los avisos de Clover. "
            "Las invitaciones a grupos siguen esta misma regla."
        ),
    }


_CAMPOS_PRIVACIDAD = ("mostrar_foto", "mostrar_intereses", "mostrar_siguiendo", "mostrar_premios")


def guardar_privacidad(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    perfil = perfil_de(db, usuario.id)
    assert perfil is not None
    cambios: dict[str, Any] = {}
    for campo in _CAMPOS_PRIVACIDAD:
        if campo in datos and datos[campo] is not None and bool(datos[campo]) != getattr(perfil, campo):
            setattr(perfil, campo, bool(datos[campo]))
            cambios[campo] = bool(datos[campo])
    if datos.get("quien_escribe") is not None:
        valor = str(datos["quien_escribe"])
        if valor not in {q.value for q in QuienEscribe}:
            raise ErrorClover(
                "OPCION_INVALIDA",
                "Elige quién puede escribirte: todos, personas que sigo o nadie.",
                422,
                detalles={"campo": "quien_escribe"},
            )
        if valor != perfil.quien_escribe:
            perfil.quien_escribe = valor
            cambios["quien_escribe"] = valor
    if cambios:
        perfil.actualizado_en = comun.ahora()
        auditoria.registrar(db, "social.privacidad_cambiada", "usuario", usuario.codigo, usuario, {"cambios": cambios})
    db.commit()
    salida = privacidad(perfil)
    salida["mensaje"] = "Guardamos tus cambios." if cambios else "No había cambios para guardar."
    return salida


# ---- Seguir --------------------------------------------------------------------------------------------------


def seguir(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    if otro.id == usuario.id:
        raise ErrorClover("NO_A_TI_MISMO", "No puedes seguirte a ti.", 422)
    if esta_bloqueado(db, usuario.id, otro.id):
        # No se revela el bloqueo: lo mismo que si no existiera.
        raise NoEncontrado(comun.PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")
    perfil_de(db, usuario.id)
    nuevo = (
        db.execute(
            insert(Seguimiento)
            .values(seguidor_id=usuario.id, seguido_id=otro.id)
            .on_conflict_do_nothing()
            .returning(Seguimiento.seguidor_id)
        ).first()
        is not None
    )
    if nuevo:
        eventos.publicar(db, "seguimiento.creado", {"seguidor_id": str(usuario.id), "seguido_id": str(otro.id)})
    db.commit()
    return {
        "siguiendo": True,
        "seguidores": contar_seguidores(db, otro.id),
        "mensaje": frase(f"Ahora sigues a {nombre_visible(db, otro)}") if nuevo else None,
    }


def dejar_de_seguir(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    db.execute(delete(Seguimiento).where(Seguimiento.seguidor_id == usuario.id, Seguimiento.seguido_id == otro.id))
    db.commit()
    return {"siguiendo": False, "seguidores": contar_seguidores(db, otro.id), "mensaje": None}


def contar_seguidores(db: Session, usuario_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(Seguimiento).where(Seguimiento.seguido_id == usuario_id)) or 0


def contar_seguidos(db: Session, usuario_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(Seguimiento).where(Seguimiento.seguidor_id == usuario_id)) or 0


def nombre_visible(db: Session, u: Usuario) -> str:
    """Nombre del rifador (R19) o alias social del comprador. Nunca el nombre legal de un comprador."""
    if u.tiene_rol(Rol.RIFADOR):
        from app.modulos.rifadores.modelos import PerfilRifador

        pr = db.get(PerfilRifador, u.id)
        if pr is not None:
            return pr.nombre_titular
    perfil = perfil_de(db, u.id, crear=False)
    return perfil.alias if perfil else _alias_base(u)


# ---- Bloqueos ------------------------------------------------------------------------------------------------


def bloquear(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    if otro.id == usuario.id:
        raise ErrorClover("NO_A_TI_MISMO", "No puedes bloquearte a ti.", 422)
    if otro.tiene_rol(*_ROLES_PANEL_NO_BLOQUEABLES):
        raise ErrorClover("NO_SE_PUEDE_BLOQUEAR", "No puedes bloquear al equipo de Clover.", 422)
    _bloquear_par(db, usuario, otro)
    nombre = nombre_visible(db, otro)
    db.commit()
    return {"bloqueado": True, "mensaje": frase(f"Bloqueaste a {nombre}")}


def _bloquear_par(db: Session, usuario: Usuario, otro: Usuario) -> bool:
    """`usuario` bloquea a `otro` y se cortan los seguimientos. Sin commit. True si el bloqueo es nuevo."""
    perfil_de(db, usuario.id)
    nuevo = (
        db.execute(
            insert(Bloqueo)
            .values(bloqueador_id=usuario.id, bloqueado_id=otro.id)
            .on_conflict_do_nothing()
            .returning(Bloqueo.bloqueador_id)
        ).first()
        is not None
    )
    # Al bloquear se cortan los seguimientos en las dos direcciones.
    db.execute(
        delete(Seguimiento).where(
            or_(
                and_(Seguimiento.seguidor_id == usuario.id, Seguimiento.seguido_id == otro.id),
                and_(Seguimiento.seguidor_id == otro.id, Seguimiento.seguido_id == usuario.id),
            )
        )
    )
    if nuevo:
        auditoria.registrar(db, "social.usuario_bloqueado", "usuario", otro.codigo, usuario, {})
        eventos.publicar(db, "usuario.bloqueado", {"bloqueador_id": str(usuario.id), "bloqueado_id": str(otro.id)})
    return nuevo


def desbloquear(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    hecho = (
        db.execute(
            delete(Bloqueo)
            .where(Bloqueo.bloqueador_id == usuario.id, Bloqueo.bloqueado_id == otro.id)
            .returning(Bloqueo.bloqueador_id)
        ).first()
        is not None
    )
    nombre = nombre_visible(db, otro)
    if hecho:
        auditoria.registrar(db, "social.usuario_desbloqueado", "usuario", otro.codigo, usuario, {})
        eventos.publicar(db, "usuario.desbloqueado", {"bloqueador_id": str(usuario.id), "bloqueado_id": str(otro.id)})
    db.commit()
    return {"bloqueado": False, "mensaje": frase(f"Desbloqueaste a {nombre}")}


_ROLES_PANEL_NO_BLOQUEABLES = (
    Rol.OPERACIONES,
    Rol.FINANZAS,
    Rol.MODERACION,
    Rol.CUMPLIMIENTO,
    Rol.SUPERADMINISTRADOR,
    Rol.ADMINISTRADOR,
)


def ids_bloqueados_con_sub(usuario_id: uuid.UUID) -> Any:
    """Subconsulta: ids con bloqueo en cualquier dirección con `usuario_id` (para excluir en listas)."""
    return (
        select(Bloqueo.bloqueado_id)
        .where(Bloqueo.bloqueador_id == usuario_id)
        .union(select(Bloqueo.bloqueador_id).where(Bloqueo.bloqueado_id == usuario_id))
    )
