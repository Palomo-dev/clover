"""El buscador de las apps de compradores: rifadores y rifas en una sola respuesta liviana, mientras se escribe.

    buscar(db, q, ...) -> dict

Un rifador verificado sale aunque hoy no tenga rifas. Si no hay nada, se arregla la letra mal (`corregido`) y, si no,
van las más parecidas (`parecidas`), dichas como lo que son. Nadie paga por salir primero: van antes las que tienen lo
buscado en el nombre del premio y luego la del sorteo más cercano.

Quien está en pausa o se autoexcluyó no recibe nada: `oculto` dice por qué.
"""

from dataclasses import dataclass
from typing import Any

from sqlalchemy import case, exists, false, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador
from app.modulos.rifas import busqueda, catalogo_publico, lugares, premios
from app.modulos.rifas import servicio as srv
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido.modelos import Bloqueo, PerfilSocial, Seguimiento
from app.modulos.social_mensajes.modelos import EstadoSancion, Sancion, TipoSancion

PARECIDAS = 3


@dataclass(frozen=True)
class _Quien:
    """Desde dónde y quién busca."""

    persona: LugarPersona
    usuario: Usuario | None
    pais: str


# ---- Qué se puede mostrar -----------------------------------------------------------------------------------------


def _rifas_visibles(quien: _Quien) -> Any:
    """En venta y que se puedan comprar donde está la persona, igual que en el catálogo."""
    base = select(Rifa).where(Rifa.estado == EstadoRifa.EN_VENTA, Rifa.pais == quien.pais)
    return base.where(lugares.filtro(quien.persona)) if quien.pais == lugares.PAIS else base


def _rifadores_visibles(quien: _Quien) -> Any:
    """Verificados, o con algo en venta; ni suspendidos ni bloqueados con quien busca."""
    vende = exists().where(Rifa.rifador_id == PerfilRifador.usuario_id, Rifa.estado == EstadoRifa.EN_VENTA)
    suspendido = exists().where(
        Sancion.usuario_id == PerfilRifador.usuario_id,
        Sancion.tipo.in_([TipoSancion.SUSPENSION, TipoSancion.EXPULSION]),
        Sancion.estado.in_([EstadoSancion.VIGENTE, EstadoSancion.POR_APROBAR]),
        or_(Sancion.hasta.is_(None), Sancion.hasta > reloj.ahora()),
    )
    consulta = (
        select(PerfilRifador, Usuario)
        .join(Usuario, Usuario.id == PerfilRifador.usuario_id)
        .where(
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
            Usuario.pais == quien.pais,
            or_(PerfilRifador.estado_verificacion == EstadoVerificacion.APROBADA, vende),
            ~suspendido,
        )
    )
    if quien.usuario is not None:
        yo = quien.usuario.id
        consulta = consulta.where(
            ~exists().where(
                or_(
                    (Bloqueo.bloqueador_id == yo) & (Bloqueo.bloqueado_id == PerfilRifador.usuario_id),
                    (Bloqueo.bloqueador_id == PerfilRifador.usuario_id) & (Bloqueo.bloqueado_id == yo),
                )
            )
        )
    return consulta


def _primeras(db: Session, consulta: Any, llave: Any, pag: Paginacion) -> tuple[list[Any], int]:
    """Las llaves de esa página y cuántas hay en total, en una sola lectura."""
    filas = db.execute(
        consulta.with_only_columns(llave, func.count().over(), maintain_column_froms=True)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    if filas:
        return [f[0] for f in filas], filas[0][1]
    if pag.pagina == 1:
        return [], 0
    return [], db.scalar(select(func.count()).select_from(consulta.order_by(None).subquery())) or 0


def _en_orden(ids: list[Any], filas: Any, llave: Any) -> list[Any]:
    por_id = {llave(f): f for f in filas}
    return [por_id[i] for i in ids]


@dataclass(frozen=True)
class _Hallado:
    rifas: list[Any]
    total_rifas: int
    rifadores: list[Any]
    total_rifadores: int

    @property
    def algo(self) -> bool:
        return bool(self.total_rifas or self.total_rifadores)


# ---- Cómo sale cada una -------------------------------------------------------------------------------------------


def _rifas(db: Session, filas: list[Rifa], persona: LugarPersona) -> list[dict[str, Any]]:
    if not filas:
        return []
    ids = [r.id for r in filas]
    portadas = catalogo_publico.portadas(db, ids)
    loterias = catalogo.todas_las_loterias(db)
    donde = lugares.bloques(db, filas)
    grupos = {c.nombre.lower(): c.grupo for c in catalogo.categorias(db, solo_usables=False)}
    duenos = {
        i: (codigo, p)
        for i, codigo, p in db.execute(
            select(Usuario.id, Usuario.codigo, PerfilRifador)
            .join(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
            .where(Usuario.id.in_({r.rifador_id for r in filas}))
        ).all()
    }
    salida = []
    for r in filas:
        codigo, perfil = duenos[r.rifador_id]
        loteria = loterias.get(r.loteria_codigo or "")
        salida.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "categoria": r.categoria,
                "grupo": grupos.get((r.categoria or "").lower()),
                "es_combo": r.es_combo,
                "portada_url": f"/rifas/{r.codigo}/portada" if r.id in portadas else None,
                "rifador": {
                    "id": codigo,
                    "nombre": perfil.nombre_titular,
                    "verificado": perfil.verificado,
                    "foto_url": enlaces.foto_perfil(codigo, perfil.foto_ref),
                },
                "precio": r.precio_boleto,
                "moneda": r.moneda,
                "fecha_sorteo": srv.bogota(r.fecha_sorteo),
                "loteria": loteria.nombre if loteria else None,
                "lugar": donde[r.id]["texto"],
                "puede_comprar_aqui": lugares.puede_comprar(donde[r.id], persona),
                "estado": r.estado,
                "estado_texto": catalogo_publico.ESTADO_VISIBLE_COMPRADOR.get(EstadoRifa(r.estado), r.estado),
            }
        )
    return salida


def _rifadores(db: Session, filas: list[Any], quien: _Quien) -> list[dict[str, Any]]:
    if not filas:
        return []
    ids = [p.usuario_id for p, _ in filas]
    en_venta = dict(
        db.execute(
            select(Rifa.rifador_id, func.count())
            .where(Rifa.rifador_id.in_(ids), Rifa.estado == EstadoRifa.EN_VENTA)
            .group_by(Rifa.rifador_id)
        ).all()
    )
    alias = dict(
        db.execute(select(PerfilSocial.usuario_id, PerfilSocial.alias).where(PerfilSocial.usuario_id.in_(ids))).all()
    )
    sigo: set[Any] = set()
    if quien.usuario is not None:
        sigo = set(
            db.scalars(
                select(Seguimiento.seguido_id).where(
                    Seguimiento.seguidor_id == quien.usuario.id, Seguimiento.seguido_id.in_(ids)
                )
            )
        )
    return [
        {
            "codigo": u.codigo,
            "nombre": p.nombre_titular,
            "alias": busqueda.alias_elegido(alias.get(p.usuario_id)),
            "ciudad": p.ciudad,
            "verificado": p.verificado,
            "foto_url": enlaces.foto_perfil(u.codigo, p.foto_ref),
            "rifas_en_venta": en_venta.get(p.usuario_id, 0),
            "lo_sigo": p.usuario_id in sigo,
        }
        for p, u in filas
    ]


# ---- Buscar -------------------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class _Consultas:
    rifas: Any
    rifadores: Any


def _consultas(db: Session, q: str, buscadas: list[str], quien: _Quien) -> _Consultas:
    """Las dos búsquedas, ordenadas. Un código («RF-00142») trae esa rifa y a quien la hace."""
    visibles = _rifas_visibles(quien)
    if comienzo := busqueda.empieza_codigo(q):
        completo = busqueda.codigo(q)
        # Con el código entero sale aunque ya no esté en venta: quien tiene un boleto la busca así.
        esa = select(Rifa).where(Rifa.codigo == completo, Rifa.estado.in_(catalogo_publico.ESTADOS_PUBLICOS))
        if db.scalar(esa.with_only_columns(Rifa.id)) is not None:
            suyo = _rifadores_visibles(quien).where(
                PerfilRifador.usuario_id == select(Rifa.rifador_id).where(Rifa.codigo == completo).scalar_subquery()
            )
            return _Consultas(esa, suyo)
        return _Consultas(
            visibles.where(Rifa.codigo.startswith(comienzo)).order_by(Rifa.codigo),
            _rifadores_visibles(quien).where(false()),
        )
    if not buscadas:
        return _Consultas(visibles.where(false()), _rifadores_visibles(quien).where(false()))
    es_ella = busqueda.rifas(db, buscadas)
    if numero := busqueda.codigo(q):  # «142» puede ser un código o parte del nombre
        es_ella = or_(es_ella, Rifa.codigo == numero)
    primero = case((busqueda.en_el_nombre(buscadas), 0), else_=1)
    comienza = case((busqueda.nombre_empieza(buscadas), 0), else_=1)
    vende = exists().where(Rifa.rifador_id == PerfilRifador.usuario_id, Rifa.estado == EstadoRifa.EN_VENTA)
    return _Consultas(
        visibles.where(es_ella).order_by(primero, Rifa.fecha_sorteo, Rifa.codigo),
        _rifadores_visibles(quien)
        .where(busqueda.rifadores(buscadas))
        .order_by(comienza, case((vende, 0), else_=1), func.lower(PerfilRifador.nombre_titular), Usuario.codigo),
    )


def _hallar(db: Session, q: str, buscadas: list[str], quien: _Quien, pag: Paginacion) -> _Hallado:
    c = _consultas(db, q, buscadas, quien)
    return _Hallado(*_primeras(db, c.rifas, Rifa.id, pag), *_primeras(db, c.rifadores, Usuario.id, pag))


def _parecidas(db: Session, buscadas: list[str], quien: _Quien, con_rifadores: bool) -> dict[str, Any]:
    """Lo más parecido: el mismo tipo de premio o un nombre cercano. Si nada se parece, las del sorteo más cercano, y
    `son` dice «otras» para no llamarlas parecidas."""
    visibles = _rifas_visibles(quien).order_by(Rifa.fecha_sorteo, Rifa.codigo)
    busqueda.fijar_parecido(db, busqueda.PARECIDO_NOMBRE)
    grupos = {c.grupo for p in buscadas for c in busqueda.categorias(db, p)}
    del_grupo = [c.nombre for c in catalogo.categorias(db, solo_usables=False) if c.grupo in grupos]
    cerca = [busqueda.nombre_parecido(p) for p in buscadas if len(p) > 3]
    condiciones = [*cerca, *([premios.en_categorias(del_grupo)] if del_grupo else [])]
    filas = list(db.scalars(visibles.where(or_(*condiciones)).limit(PARECIDAS))) if condiciones else []
    son = "parecidas" if filas else "otras"
    if not filas:
        filas = list(db.scalars(visibles.limit(PARECIDAS)))
    suyos: list[Any] = []
    largas = [p for p in buscadas if len(p) > 3]
    if con_rifadores and largas:
        suyos = db.execute(
            _rifadores_visibles(quien)
            .where(or_(*(busqueda.rifador_parecido(p) for p in largas)))
            .order_by(func.lower(PerfilRifador.nombre_titular))
            .limit(PARECIDAS)
        ).all()
    return {"son": son, "rifas": _rifas(db, filas, quien.persona), "rifadores": _rifadores(db, suyos, quien)}


def _pagina(items: list[dict[str, Any]], total: int, pag: Paginacion) -> dict[str, Any]:
    return pag.armar(items, total).model_dump()


def buscar(
    db: Session,
    q: str,
    persona: LugarPersona,
    pag: Paginacion,
    usuario: Usuario | None = None,
    solo: str | None = None,
    exacto: bool = False,
    pais: str | None = None,
) -> dict[str, Any]:
    """`solo`: «rifas» o «rifadores», para bajar por una de las dos listas. `exacto`: sin arreglar la letra mal."""
    quien = _Quien(persona, usuario, (pais or lugares.PAIS).upper())
    oculto = proveedores.obtener("juego_responsable").bloqueo(db, usuario) if usuario else None
    buscadas = busqueda.palabras(q)
    salida: dict[str, Any] = {
        "palabras": busqueda.raices(buscadas),
        "corregido": None,
        "rifadores": _pagina([], 0, pag),
        "rifas": _pagina([], 0, pag),
        "parecidas": None,
        "tu_lugar": persona.salida(),
        "oculto": oculto,
    }
    if oculto or not (buscadas or busqueda.empieza_codigo(q)):
        return salida

    hallado = _hallar(db, q, buscadas, quien, pag)
    es_codigo = busqueda.empieza_codigo(q) is not None
    if not (hallado.algo or exacto or es_codigo) and (bien := busqueda.corregir(db, buscadas)):
        arreglada = " ".join(bien)
        otro = _hallar(db, arreglada, bien, quien, pag)
        if otro.algo:
            hallado = otro
            salida["palabras"], salida["corregido"] = busqueda.raices(bien), arreglada

    # Los totales de las dos van siempre: son las cuentas de las pestañas.
    suyos, en_venta = [], []
    if solo != "rifas" and hallado.rifadores:
        filas = db.execute(
            select(PerfilRifador, Usuario)
            .join(Usuario, Usuario.id == PerfilRifador.usuario_id)
            .where(Usuario.id.in_(hallado.rifadores))
        ).all()
        suyos = _en_orden(hallado.rifadores, filas, lambda f: f[1].id)
    if solo != "rifadores" and hallado.rifas:
        en_venta = _en_orden(hallado.rifas, db.scalars(select(Rifa).where(Rifa.id.in_(hallado.rifas))), lambda r: r.id)
    salida["rifadores"] = _pagina(_rifadores(db, suyos, quien), hallado.total_rifadores, pag)
    salida["rifas"] = _pagina(_rifas(db, en_venta, persona), hallado.total_rifas, pag)
    if not hallado.total_rifas and solo is None and not es_codigo:
        salida["parecidas"] = _parecidas(db, buscadas, quien, con_rifadores=not hallado.total_rifadores)
    return salida
