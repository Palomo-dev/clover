"""Relaciones entre usuarios: perfil social (alias y privacidad), seguimientos y bloqueos.

Contrato (estable; lo consume `social_mensajes` por el proveedor `relaciones`):

    RelacionesClover().esta_bloqueado(db, a, b)   -> True si cualquiera de los dos bloqueó al otro
    RelacionesClover().puede_escribir(db, de, a)  -> bloqueos + «Quién puede escribirte» de `a`
    RelacionesClover().sigue_a(db, x, y)          -> x sigue a y
    RelacionesClover().sigue_desde(db, x, y)      -> cuándo empezó a seguirlo, o None
    RelacionesClover().usuario_suspendido(db, u)  -> sanción vigente de suspensión o expulsión (proveedor «sanciones»)
    RelacionesClover().bloquear(db, de, a)        -> `de` bloquea a `a` (C29 «Bloquear también»); sin commit
    RelacionesClover().como_escribir(db, de, a)   -> «directo», «solicitud» o «no»
    RelacionesClover().fichas(db, ids)            -> alias y foto (si la muestra) de cada comprador
    RelacionesClover().seguidos / seguidores(db, u, q, limite) -> ids de compradores, sin bloqueos

«Amigos»: dos compradores que se siguen. No hay una tabla aparte: sale de los seguimientos.

Ninguna de esas lecturas escribe ni hace commit. Las operaciones (seguir, bloquear, privacidad) hacen commit.
"""

import re
import unicodedata
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import and_, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, aliased

from app.core import eventos, proveedores
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.archivos import enlaces
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_contenido import comun
from app.modulos.social_contenido.modelos import Bloqueo, PerfilSocial, QuienEscribe, Seguimiento

# Como un nombre: letras latinas (con tildes y ñ), números y, en medio, espacio, punto, guion o guion bajo.
_LETRA = "0-9A-Za-zÀ-ÖØ-öø-ɏ"
_RE_ALIAS = re.compile(rf"^[{_LETRA}][{_LETRA} ._-]{{1,18}}[{_LETRA}._]$")
TEXTO_ALIAS = "Usa entre 3 y 20 caracteres: letras, números, espacios, punto o guion."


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


def como_escribir(db: Session, de: uuid.UUID, a: uuid.UUID) -> str:
    """«directo», «solicitud» (eligió «Personas que sigo» y no lo sigue: decide ella) o «no»."""
    if puede_escribir(db, de, a):
        return "directo"
    if de != a and quien_escribe_de(db, a) == QuienEscribe.SEGUIDOS and not esta_bloqueado(db, de, a):
        return "solicitud"
    return "no"


def solo_del_panel(u: Usuario) -> bool:
    """Una cuenta del equipo de Clover que no compra ni rifa: no se sigue, ni sale en listas ni sugerencias."""
    return not u.tiene_rol(Rol.COMPRADOR, Rol.RIFADOR)


def son_amigos(db: Session, a: uuid.UUID, b: uuid.UUID) -> bool:
    return sigue_a(db, a, b) and sigue_a(db, b, a) and not es_rifador(db, a) and not es_rifador(db, b)


def _compradores_seguidos(usuario_id: uuid.UUID, q: str | None, siguiendo: bool) -> Any:
    """Compradores activos que `usuario_id` sigue (o que lo siguen), sin bloqueos y buscados por alias."""
    persona = Seguimiento.seguido_id if siguiendo else Seguimiento.seguidor_id
    dueno = Seguimiento.seguidor_id if siguiendo else Seguimiento.seguido_id
    consulta = (
        select(Usuario.id)
        .join(Seguimiento, persona == Usuario.id)
        .outerjoin(PerfilSocial, PerfilSocial.usuario_id == Usuario.id)
        .where(
            dueno == usuario_id,
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
            comun.es_comprador_sql(),
            ~Usuario.id.in_(ids_bloqueados_con_sub(usuario_id)),
        )
        .order_by(Seguimiento.creado_en.desc(), Usuario.id)
    )
    termino = (q or "").strip().lower()
    if termino:
        patron = f"%{comun.escapar_like(termino)}%"
        consulta = consulta.where(
            or_(
                func.lower(PerfilSocial.alias).like(patron, escape="\\"),
                and_(PerfilSocial.usuario_id.is_(None), func.lower(Usuario.alias).like(patron, escape="\\")),
            )
        )
    return consulta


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

    def sigue_desde(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> datetime | None:
        fila = db.get(Seguimiento, (seguidor, seguido))
        return fila.creado_en if fila else None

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

    def como_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> str:
        return como_escribir(db, de, a)

    def fichas(self, db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        if not ids:
            return {}
        filas = db.execute(
            select(PerfilSocial, Usuario.codigo)
            .join(Usuario, Usuario.id == PerfilSocial.usuario_id)
            .where(PerfilSocial.usuario_id.in_(ids))
        ).all()
        return {
            p.usuario_id: {
                "alias": p.alias,
                "foto_url": enlaces.foto_perfil(codigo, p.foto_ref) if p.mostrar_foto else None,
                "muestra_rifas": p.mostrar_rifas,
            }
            for p, codigo in filas
        }

    def seguidos(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return list(db.scalars(_compradores_seguidos(usuario, q, siguiendo=True).limit(limite)))

    def seguidores(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return list(db.scalars(_compradores_seguidos(usuario, q, siguiendo=False).limit(limite)))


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
    """El alias que la persona ya eligió en su cuenta o uno neutro («comprador.0214»). Nunca sale de su nombre."""
    base = re.sub(r"[^a-z0-9._]", "", re.sub(r"\s+", ".", comun.sin_tildes(u.alias or ""))).strip("._")[:16]
    if len(base) >= 3:
        return base
    return comun.ALIAS_AUTOMATICO + (u.codigo or "")[-4:].lower()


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
            mostrar_ciudad=False,
            mostrar_grupos=False,
            mostrar_rifas=False,
        )
        .on_conflict_do_nothing()
    )
    db.flush()
    perfil = db.get(PerfilSocial, usuario_id)
    assert perfil is not None
    return perfil


def perfil_por_alias(db: Session, alias: str) -> PerfilSocial | None:
    return db.scalar(select(PerfilSocial).where(func.lower(PerfilSocial.alias) == alias.strip().lower()))


def estrenar_perfil(db: Session, alias: str) -> PerfilSocial | None:
    """Quien nunca abrió su perfil sale en los chats como «comprador.0040». Al tocar ese nombre se crea su perfil,
    privado como todos. Si dos cuentas terminan igual, no se adivina cuál es."""
    fin = alias.strip().lower().removeprefix(comun.ALIAS_AUTOMATICO)
    if fin == alias.strip().lower() or not re.fullmatch(r"[a-z0-9]{4}", fin):
        return None
    sin_perfil = ~exists().where(PerfilSocial.usuario_id == Usuario.id)
    ids = db.scalars(
        select(Usuario.id)
        .where(
            func.lower(Usuario.codigo).like(f"%{fin}"), Usuario.alias.is_(None), sin_perfil, comun.es_comprador_sql()
        )
        .limit(2)
    ).all()
    if len(ids) != 1:
        return None
    perfil = perfil_de(db, ids[0])
    db.commit()
    return perfil


def al_actualizar_cuenta(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `usuario.cuenta_actualizada` (núcleo): el alias es uno solo. Si el que puso en su cuenta sirve
    como alias público y está libre, también cambia aquí; si no, el perfil conserva el que tenía."""
    if "alias" not in (datos.get("campos") or []):
        return
    usuario = db.get(Usuario, uuid.UUID(str(datos["usuario_id"])))
    perfil = db.get(PerfilSocial, usuario.id) if usuario else None
    alias = limpiar_alias(usuario.alias) if usuario else ""
    if perfil is None or not _RE_ALIAS.match(alias):
        return
    otro = perfil_por_alias(db, alias)
    if otro is None or otro.usuario_id == perfil.usuario_id:
        perfil.alias = alias
        perfil.actualizado_en = comun.ahora()


def limpiar_alias(alias: Any) -> str:
    """Sin espacios a los lados ni repetidos, y con cada tilde en su letra."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(alias or ""))).strip()


def validar_alias(db: Session, alias: Any, usuario_id: uuid.UUID) -> str:
    valor = limpiar_alias(alias)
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
        "mostrar_ciudad": perfil.mostrar_ciudad,
        "mostrar_grupos": perfil.mostrar_grupos,
        "mostrar_rifas": perfil.mostrar_rifas,
        "quien_escribe": perfil.quien_escribe,
        "opciones_quien_escribe": [
            {"valor": QuienEscribe.TODOS, "texto": "Todos"},
            {"valor": QuienEscribe.SEGUIDOS, "texto": "Personas que sigo"},
            {"valor": QuienEscribe.NADIE, "texto": "Nadie"},
        ],
        "nota": "Tu nombre, documento, celular, correo y boletos nunca se muestran a otros compradores.",
        "ayuda_premios": "Muestra la rifa y el número, nunca el valor que cobraste ni tus datos.",
        "ayuda_ciudad": "Solo la ciudad que escribiste en tu cuenta. Nunca tu dirección ni dónde estás.",
        "ayuda_grupos": "Los que tú elijas. Los grupos privados salen solo si los activas uno por uno.",
        "ayuda_rifas": "Las rifas en las que vas, nunca tus números ni cuánto gastas. Así te encuentran.",
        "ayuda_solicitudes": "Con «Personas que sigo», los demás te mandan una solicitud y tú decides.",
        "ayuda_quien_escribe": (
            "No cambia los canales de tus rifas, los grupos en los que ya estás ni los avisos de Clover. "
            "Las invitaciones a grupos siguen esta misma regla."
        ),
    }


_CAMPOS_PRIVACIDAD = (
    "mostrar_foto",
    "mostrar_intereses",
    "mostrar_siguiendo",
    "mostrar_premios",
    "mostrar_ciudad",
    "mostrar_grupos",
    "mostrar_rifas",
)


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


def _exigir_cupo_de_seguimientos(db: Session, usuario: Usuario) -> None:
    maximo = int(comun.parametro(db, "soc_seguimientos_por_dia"))
    hoy = db.scalar(
        select(func.count())
        .select_from(Seguimiento)
        .where(Seguimiento.seguidor_id == usuario.id, Seguimiento.creado_en >= comun.inicio_del_dia())
    )
    if (hoy or 0) >= maximo:
        raise ErrorClover(
            "DEMASIADOS_SEGUIMIENTOS",
            "Seguiste a muchas personas hoy. Mañana puedes seguir a más.",
            429,
            detalles={"limite": maximo},
        )


def seguir(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    if solo_del_panel(otro):
        raise NoEncontrado(comun.PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")
    if otro.id == usuario.id:
        raise ErrorClover("NO_A_TI_MISMO", "No puedes seguirte a ti.", 422)
    if esta_bloqueado(db, usuario.id, otro.id):
        # No se revela el bloqueo: lo mismo que si no existiera.
        raise NoEncontrado(comun.PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")
    perfil_de(db, usuario.id)
    if not sigue_a(db, usuario.id, otro.id):
        _exigir_cupo_de_seguimientos(db, usuario)
    nuevo = (
        db.execute(
            insert(Seguimiento)
            .values(seguidor_id=usuario.id, seguido_id=otro.id, creado_en=comun.ahora())
            .on_conflict_do_nothing()
            .returning(Seguimiento.seguidor_id)
        ).first()
        is not None
    )
    if nuevo:
        eventos.publicar(db, "seguimiento.creado", {"seguidor_id": str(usuario.id), "seguido_id": str(otro.id)})
    amigos = son_amigos(db, usuario.id, otro.id)
    if nuevo and amigos:
        # El seguido ya seguía a quien acaba de seguirlo: desde ahora son amigos.
        eventos.publicar(db, "amistad.creada", {"usuario_id": str(otro.id), "amigo_id": str(usuario.id)})
    db.commit()
    return {
        "siguiendo": True,
        "es_amigo": amigos,
        "seguidores": contar_seguidores(db, otro.id),
        "mensaje": frase(f"Ahora sigues a {nombre_visible(db, otro)}") if nuevo else None,
    }


def dejar_de_seguir(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    otro = comun.usuario_por_codigo(db, codigo)
    db.execute(delete(Seguimiento).where(Seguimiento.seguidor_id == usuario.id, Seguimiento.seguido_id == otro.id))
    db.commit()
    return {
        "siguiendo": False,
        "es_amigo": False,
        "seguidores": contar_seguidores(db, otro.id),
        "mensaje": None,
    }


def _contar(db: Session, dueno: Any, persona: Any, usuario_id: uuid.UUID, *condiciones: Any) -> int:
    """Solo cuentas activas: la cifra y la lista dicen lo mismo."""
    return (
        db.scalar(
            select(func.count())
            .select_from(Seguimiento)
            .join(Usuario, persona == Usuario.id)
            .where(dueno == usuario_id, Usuario.activo.is_(True), Usuario.eliminado_en.is_(None), *condiciones)
        )
        or 0
    )


def contar_seguidores(db: Session, usuario_id: uuid.UUID) -> int:
    return _contar(db, Seguimiento.seguido_id, Seguimiento.seguidor_id, usuario_id)


def contar_seguidos(db: Session, usuario_id: uuid.UUID) -> int:
    return _contar(db, Seguimiento.seguidor_id, Seguimiento.seguido_id, usuario_id)


def contar_rifadores_seguidos(db: Session, usuario_id: uuid.UUID) -> int:
    return _contar(db, Seguimiento.seguidor_id, Seguimiento.seguido_id, usuario_id, ~comun.es_comprador_sql())


def me_sigue_sql(usuario_id: uuid.UUID) -> Any:
    """Condición sobre `Usuario`: esa persona sigue a `usuario_id`."""
    vuelta = aliased(Seguimiento)
    return exists().where(vuelta.seguidor_id == Usuario.id, vuelta.seguido_id == usuario_id)


def lo_sigo_sql(usuario_id: uuid.UUID) -> Any:
    """Condición sobre `Usuario`: `usuario_id` sigue a esa persona."""
    ida = aliased(Seguimiento)
    return exists().where(ida.seguidor_id == usuario_id, ida.seguido_id == Usuario.id)


def contar_amigos(db: Session, usuario_id: uuid.UUID) -> int:
    if es_rifador(db, usuario_id):
        return 0
    return _contar(
        db,
        Seguimiento.seguidor_id,
        Seguimiento.seguido_id,
        usuario_id,
        comun.es_comprador_sql(),
        me_sigue_sql(usuario_id),
    )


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
