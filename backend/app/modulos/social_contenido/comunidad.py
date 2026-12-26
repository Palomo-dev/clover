"""Comunidad («Tu gente en Clover»): personas y grupos que se sugieren, y la búsqueda por alias o nombre de grupo.

De dónde salen las sugerencias, y de nada más:
- **Rifas en común:** personas con boleto en una rifa en la que yo también voy, si muestran sus rifas.
- **Seguidos en común:** personas que siguen a alguien que yo sigo, si muestran a quién siguen.
- **Intereses en común:** personas con un interés igual a uno mío, si muestran sus intereses.
Nunca se usan la ubicación, los contactos del teléfono, lo que alguien gasta ni sus números.

Es solo entre compradores mayores de edad. No sale nadie bloqueado (en cualquier dirección), con una sanción que le
impida escribir, ni a quien ya sigo. La búsqueda mira el alias, que siempre es público, desde el principio y con un
mínimo de letras; un alias que Clover puso solo («comprador.0214») sale únicamente si se escribe completo.
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import array
from sqlalchemy.orm import Session

from app.core import proveedores
from app.core.errores import ErrorClover, SinPermiso
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import comun, perfiles, relaciones
from app.modulos.social_contenido.modelos import PerfilSocial, Seguimiento

_PESO = {"rifa": 5, "seguidos": 3, "intereses": 1}
_CANDIDATOS = 300  # por cada fuente, antes de ordenar
_GRUPOS = 6
NOTA_PERSONAS = "Solo sale quien elige mostrar sus rifas, sus intereses o a quién sigue."


def _exigir(usuario: Usuario) -> None:
    if usuario.tiene_rol(Rol.RIFADOR) or not usuario.tiene_rol(Rol.COMPRADOR):
        raise SinPermiso("Comunidad es para quienes compran boletos.")
    if usuario.mayor_de_edad_declarado_en is None:
        raise ErrorClover(
            "MAYOR_DE_EDAD_REQUERIDO", "Para encontrar gente en Clover confirma primero que eres mayor de edad.", 403
        )


def _personas(usuario: Usuario) -> Any:
    """Compradores que `usuario` puede encontrar."""
    return (
        select(Usuario, PerfilSocial)
        .join(PerfilSocial, PerfilSocial.usuario_id == Usuario.id)
        .where(
            Usuario.id != usuario.id,
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
            Usuario.mayor_de_edad_declarado_en.is_not(None),
            comun.es_comprador_sql(),
            ~Usuario.id.in_(relaciones.ids_bloqueados_con_sub(usuario.id)),
        )
    )


def _claves_intereses(db: Session, intereses: list[str] | None) -> tuple[dict[str, str], list[str]]:
    """({clave: nombre}, grupos) de mis intereses: quien eligió «Vehículos» coincide con quien eligió «Motos»."""
    claves: dict[str, str] = {}
    grupos: list[str] = []
    elegidos = set(intereses or [])
    if not elegidos:
        return claves, grupos
    for c in catalogo.categorias(db, solo_usables=False):
        if c.grupo in elegidos or c.codigo in elegidos:
            claves[c.codigo] = c.nombre
            claves[c.grupo] = c.grupo_nombre
            if c.grupo not in grupos:
                grupos.append(c.grupo)
    return claves, grupos


def _sugeridas(db: Session, usuario: Usuario, claves: dict[str, str], maximo: int) -> list[dict[str, Any]]:
    puntos: dict[uuid.UUID, int] = {}
    gente: dict[uuid.UUID, tuple[Usuario, PerfilSocial]] = {}
    razones: dict[uuid.UUID, list[dict[str, Any]]] = {}
    base = _personas(usuario).where(~relaciones.lo_sigo_sql(usuario.id))

    def sumar(u: Usuario, p: PerfilSocial, tipo: str, texto: str, veces: int = 1, **extra: Any) -> None:
        gente[u.id] = (u, p)
        puntos[u.id] = puntos.get(u.id, 0) + _PESO[tipo] * min(veces, 3)
        razones.setdefault(u.id, []).append({"tipo": tipo, "texto": texto, **extra})

    mias = list(db.scalars(perfiles.rifas_en_curso_de(usuario.id)))
    if mias:
        filas = db.execute(
            base.add_columns(Rifa.codigo, Rifa.nombre_premio)
            .join(Boleto, Boleto.titular_id == Usuario.id)
            .join(Rifa, Rifa.id == Boleto.rifa_id)
            .where(PerfilSocial.mostrar_rifas.is_(True), Rifa.id.in_(mias), Boleto.estado == EstadoBoleto.VIGENTE)
            .distinct(Usuario.id, Rifa.codigo)
            .order_by(Usuario.id, Rifa.codigo)
            .limit(_CANDIDATOS)
        ).all()
        for u, p, codigo, premio in filas:
            sumar(u, p, "rifa", premio, rifa={"codigo": codigo, "nombre_premio": premio})

    sigo = select(Seguimiento.seguido_id).where(Seguimiento.seguidor_id == usuario.id)
    en_comun = (
        select(Seguimiento.seguidor_id, func.count().label("n"))
        .where(Seguimiento.seguido_id.in_(sigo))
        .group_by(Seguimiento.seguidor_id)
        .subquery()
    )
    for u, p, n in db.execute(
        base.add_columns(en_comun.c.n)
        .join(en_comun, en_comun.c.seguidor_id == Usuario.id)
        .where(PerfilSocial.mostrar_siguiendo.is_(True))
        .order_by(en_comun.c.n.desc(), Usuario.id)
        .limit(_CANDIDATOS)
    ).all():
        texto = "Siguen a la misma persona" if n == 1 else f"Siguen a {n} de los mismos"
        sumar(u, p, "seguidos", texto, n)

    if claves:
        for u, p in db.execute(
            base.where(PerfilSocial.mostrar_intereses.is_(True), Usuario.intereses.op("?|")(array(sorted(claves))))
            .order_by(Usuario.creado_en.desc(), Usuario.id)
            .limit(_CANDIDATOS)
        ).all():
            iguales = [claves[i] for i in (u.intereses or []) if i in claves]
            sumar(u, p, "intereses", f"Les gusta {iguales[0]}", len(iguales))

    salida = []
    for uid in sorted(puntos, key=lambda i: (-puntos[i], gente[i][1].alias)):
        if len(salida) >= maximo:
            break
        if relaciones.usuario_suspendido(db, uid):
            continue
        u, p = gente[uid]
        principal = razones[uid][0]  # rifa, seguidos, intereses: en ese orden
        salida.append(
            {
                **_ficha(db, usuario, u, p),
                "razon": principal["texto"],
                "razones": razones[uid],
                "rifa": principal.get("rifa"),
            }
        )
    return salida


def _ficha(db: Session, usuario: Usuario, u: Usuario, p: PerfilSocial) -> dict[str, Any]:
    marca = perfiles.marcas(db, usuario.id, [u.id])[u.id]
    return {
        **perfiles._persona(db, u, p, con_ciudad=True),
        **marca,
        "es_amigo": marca["lo_sigo"] and marca["me_sigue"],
        "como_escribirle": relaciones.como_escribir(db, usuario.id, u.id),
    }


def ver(db: Session, usuario: Usuario) -> dict[str, Any]:
    _exigir(usuario)
    perfil = relaciones.perfil_de(db, usuario.id)
    assert perfil is not None
    db.commit()
    claves, grupos_interes = _claves_intereses(db, usuario.intereses)
    maximo = int(comun.parametro(db, "soc_comunidad_personas"))
    personas = _sugeridas(db, usuario, claves, maximo)
    grupos = proveedores.obtener("grupos").publicos(db, usuario.id, None, grupos_interes or None, _GRUPOS)
    return {
        "titulo": "Tu gente en Clover",
        "personas": personas,
        "personas_vacio": None
        if personas
        else "Todavía no hay gente para mostrarte. Elige tus intereses o ve por una rifa.",
        "personas_nota": NOTA_PERSONAS,
        "grupos": grupos,
        "grupos_vacio": None if grupos else "Todavía no hay grupos abiertos de lo que te gusta.",
        "muestro_mis_rifas": perfil.mostrar_rifas,
        "busqueda_minimo": int(comun.parametro(db, "soc_comunidad_busqueda_minimo")),
        "compartir": {
            "url": f"/compradores/{perfil.alias}",
            "texto": f"Búscame en Clover: {perfil.alias}. Solo para mayores de 18 años.",
        },
    }


def buscar(db: Session, usuario: Usuario, q: str) -> dict[str, Any]:
    _exigir(usuario)
    termino = (q or "").strip().lstrip("@").lower()
    minimo = int(comun.parametro(db, "soc_comunidad_busqueda_minimo"))
    if len(termino) < minimo:
        raise ErrorClover(
            "BUSQUEDA_CORTA", f"Escribe al menos {minimo} letras.", 422, detalles={"campo": "q", "minimo": minimo}
        )
    maximo = int(comun.parametro(db, "soc_comunidad_personas"))
    alias = func.lower(PerfilSocial.alias)
    consulta = _personas(usuario).where(
        alias.like(f"{comun.escapar_like(termino)}%", escape="\\"),
        (alias == termino) | ~alias.like(f"{comun.escapar_like(comun.ALIAS_AUTOMATICO)}%", escape="\\"),
    )
    filas = db.execute(consulta.order_by(func.length(PerfilSocial.alias), PerfilSocial.alias).limit(maximo)).all()
    personas = [_ficha(db, usuario, u, p) for u, p in filas if not relaciones.usuario_suspendido(db, u.id)]
    grupos = proveedores.obtener("grupos").publicos(db, usuario.id, termino, None, maximo)
    return {
        "personas": personas,
        "grupos": grupos,
        "vacio": None if personas or grupos else "No encontramos ese alias ni un grupo con ese nombre.",
    }
