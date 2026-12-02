"""Descubrir (C17, C18): feed de videos, detalle público, vistas, guardados, compartidos y «No me interesa».

Visibilidad pública de un video (la misma en el feed, el detalle, el contenido, los guardados y el perfil del
rifador): está **publicado**, su rifa está **en venta**, la rifa está autorizada en el departamento de quien mira
(sin fila de territorio = nacional) y no hay bloqueo entre quien mira y el rifador.

Regla del feed «Para ti» (puntaje de 0 a 100; pesos y plazos son parámetros con fuente «supuesto»):
- 40 si la categoría del premio está en los intereses de la persona;
- 30 si sigue al rifador;
- hasta 20 por cercanía del sorteo: completo a 7 días o menos, baja en línea recta hasta 0 a los 60 días;
- hasta 10 por novedad: completo si se publicó hace 24 horas o menos, baja en línea recta hasta 0 a los 14 días.
Orden: puntaje, luego publicado más reciente, luego código. Se excluye lo que la persona ya vio o marcó «No me
interesa». El instante de cálculo queda en el cursor, así el orden no cambia entre páginas.
«Siguiendo»: solo rifadores que sigue, del más reciente al más antiguo, con los mismos filtros.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import Numeric, and_, case, cast, exists, func, literal, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import comun, relaciones, tarjetas
from app.modulos.social_contenido.modelos import (
    AlcanceTerritorio,
    Compartido,
    Descarte,
    EstadoVideo,
    Guardado,
    Seguimiento,
    TerritorioRifa,
    Video,
    Vista,
)
from app.modulos.social_contenido.videos import NO_ENCONTRADO, enlaces, video_por_codigo


def validar_departamento(departamento: str | None) -> str | None:
    if departamento is None or departamento == "":
        return None
    d = departamento.strip()
    if len(d) != 2 or not d.isdigit():
        raise ErrorClover("DEPARTAMENTO_INVALIDO", "El departamento va con su código DANE de 2 cifras (05, 11…).", 422)
    return d


def filtro_territorio(departamento: str | None) -> Any:
    """Condición SQL: la rifa está autorizada donde está quien mira."""
    sin_fila = ~exists().where(TerritorioRifa.rifa_id == Rifa.id)
    nacional = exists().where(TerritorioRifa.rifa_id == Rifa.id, TerritorioRifa.alcance == AlcanceTerritorio.NACIONAL)
    if departamento is None:
        return or_(sin_fila, nacional)
    local = exists().where(
        TerritorioRifa.rifa_id == Rifa.id,
        TerritorioRifa.departamentos.any(departamento),  # type: ignore[arg-type]
    )
    return or_(sin_fila, nacional, local)


def filtros_publicos(visor_id: uuid.UUID | None, departamento: str | None) -> list[Any]:
    condiciones = [
        Video.estado == EstadoVideo.PUBLICADO,
        Rifa.estado == EstadoRifa.EN_VENTA,
        filtro_territorio(departamento),
    ]
    if visor_id is not None:
        condiciones.append(~Video.rifador_id.in_(relaciones.ids_bloqueados_con_sub(visor_id)))
    return condiciones


def _intereses_en_nombres(db: Session, intereses: list[str] | None) -> set[str]:
    if not intereses:
        return set()
    nombres: set[str] = set()
    todas = catalogo.categorias(db, solo_usables=False)
    for i in intereses:
        clave = str(i).strip().lower()
        for c in todas:
            if clave in (c.codigo, c.grupo, c.nombre.lower(), c.grupo_nombre.lower()):
                nombres.add(c.nombre.lower())
    return nombres


def _puntaje(db: Session, visor: Usuario | None, t0: datetime) -> tuple[Any, dict[str, Any]]:
    p = {
        k: Decimal(str(comun.parametro(db, k)))
        for k in (
            "soc_feed_peso_intereses",
            "soc_feed_peso_seguido",
            "soc_feed_peso_sorteo",
            "soc_feed_peso_novedad",
            "soc_feed_sorteo_dias_pleno",
            "soc_feed_sorteo_dias_cero",
            "soc_feed_novedad_horas_pleno",
            "soc_feed_novedad_dias_cero",
        )
    }
    nombres = _intereses_en_nombres(db, visor.intereses if visor else None)
    t = literal(t0)
    interes = (
        case((func.lower(Rifa.categoria).in_(nombres), p["soc_feed_peso_intereses"]), else_=0)
        if nombres
        else literal(Decimal(0))
    )
    seguido = (
        case(
            (
                exists().where(Seguimiento.seguidor_id == visor.id, Seguimiento.seguido_id == Rifa.rifador_id),
                p["soc_feed_peso_seguido"],
            ),
            else_=0,
        )
        if visor is not None
        else literal(Decimal(0))
    )
    dias = func.extract("epoch", Rifa.fecha_sorteo - t) / 86400
    pleno_s, cero_s = p["soc_feed_sorteo_dias_pleno"], p["soc_feed_sorteo_dias_cero"]
    sorteo = p["soc_feed_peso_sorteo"] * func.greatest(0, func.least(1, (cero_s - dias) / (cero_s - pleno_s)))
    horas = func.extract("epoch", t - Video.publicado_en) / 3600
    pleno_n, cero_n = p["soc_feed_novedad_horas_pleno"], p["soc_feed_novedad_dias_cero"] * 24
    novedad = p["soc_feed_peso_novedad"] * func.greatest(0, func.least(1, (cero_n - horas) / (cero_n - pleno_n)))
    partes = {
        "interes": cast(interes, Numeric(8, 4)),
        "seguido": cast(seguido, Numeric(8, 4)),
        "sorteo": func.round(cast(sorteo, Numeric(12, 6)), 4),
        "novedad": func.round(cast(novedad, Numeric(12, 6)), 4),
    }
    total = partes["interes"] + partes["seguido"] + partes["sorteo"] + partes["novedad"]
    return total, partes


def _por_que(fila: Any, rifa: dict[str, Any], rifador: dict[str, Any]) -> list[str]:
    razones = []
    if fila.interes and fila.interes > 0:
        razones.append(f"Te interesa {rifa.get('categoria') or 'esta categoría'}")
    if fila.seguido and fila.seguido > 0:
        razones.append(f"Sigues a {rifador.get('nombre', 'este rifador')}")
    if fila.sorteo and fila.sorteo > 0:
        razones.append(f"El sorteo es el {rifa.get('fecha_sorteo_texto')}")
    if fila.novedad and fila.novedad > 0:
        razones.append("Es nuevo")
    return razones


def _salidas(
    db: Session, videos: list[Video], visor: Usuario | None, extra: dict[uuid.UUID, dict[str, Any]] | None = None
) -> list[dict[str, Any]]:
    if not videos:
        return []
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({v.rifa_id for v in videos})))}
    resumenes = tarjetas.rifas(db, list(rifas.values()))
    rifadores = tarjetas.rifadores(db, {v.rifador_id for v in videos})
    sigo: set[uuid.UUID] = set()
    guardados: set[uuid.UUID] = set()
    if visor is not None:
        sigo = set(
            db.scalars(
                select(Seguimiento.seguido_id).where(
                    Seguimiento.seguidor_id == visor.id, Seguimiento.seguido_id.in_({v.rifador_id for v in videos})
                )
            )
        )
        guardados = set(
            db.scalars(
                select(Guardado.video_id).where(
                    Guardado.usuario_id == visor.id, Guardado.video_id.in_([v.id for v in videos])
                )
            )
        )
    salida = []
    for v in videos:
        rifa = resumenes[v.rifa_id]
        rifador = {**rifadores.get(v.rifador_id, {}), "lo_sigo": v.rifador_id in sigo}
        item = {
            "codigo": v.codigo,
            "texto": v.texto,
            "duracion_segundos": v.duracion_segundos,
            "publicado_en": comun.en_bogota(v.publicado_en),
            **enlaces(v),
            "autorizacion": rifa["autorizacion"],
            "sobreimpresion": {
                "autorizacion": f"Autorizada · {rifa['autorizacion']}",
                "linea_responsable": tarjetas.LINEA_RESPONSABLE,
            },
            "rifa": rifa,
            "rifador": rifador,
            "guardado": v.id in guardados,
            "compartir": texto_compartir(rifa),
            "accesible": f"Video de la rifa {rifa['nombre_premio']}, de {rifador.get('nombre', '')}",
        }
        if extra and v.id in extra:
            item.update(extra[v.id])
        salida.append(item)
    return salida


def texto_compartir(rifa: dict[str, Any]) -> dict[str, str]:
    return {
        "texto": f"Mira esta rifa en Clover: {rifa['nombre_premio']}. Boleto: {rifa['precio_boleto_texto']}. "
        f"Sorteo: {rifa['fecha_sorteo_texto']}, {rifa['loteria']}.",
        "enlace": f"/rifas/{rifa['codigo']}",
    }


# ---- C17 · Feed ---------------------------------------------------------------------------------------------


def feed(
    db: Session, visor: Usuario | None, pestana: str, departamento: str | None, corte: comun.Corte
) -> dict[str, Any]:
    departamento = validar_departamento(departamento)
    if pestana not in ("para_ti", "siguiendo"):
        raise ErrorClover("FILTRO_INVALIDO", "Elige «para_ti» o «siguiendo».", 422)
    cur = comun.cursor_de(corte, f"feed_{pestana}")
    t0: datetime = cur["t0"] if cur else comun.ahora()
    condiciones = filtros_publicos(visor.id if visor else None, departamento)
    if visor is not None:
        condiciones.append(~exists().where(Vista.usuario_id == visor.id, Vista.video_id == Video.id))
        condiciones.append(~exists().where(Descarte.usuario_id == visor.id, Descarte.video_id == Video.id))
    if pestana == "siguiendo":
        if visor is None:
            raise ErrorClover("NO_AUTENTICADO", "Ingresa para ver a quién sigues.", 401)
        condiciones.append(
            Video.rifador_id.in_(select(Seguimiento.seguido_id).where(Seguimiento.seguidor_id == visor.id))
        )
        q = select(Video).join(Rifa, Rifa.id == Video.rifa_id).where(*condiciones)
        if cur:
            q = q.where(
                or_(Video.publicado_en < cur["p"], and_(Video.publicado_en == cur["p"], Video.codigo < cur["c"]))
            )
        filas = list(db.scalars(q.order_by(Video.publicado_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)))
        hay_mas = len(filas) > corte.limite
        filas = filas[: corte.limite]
        items = _salidas(db, filas, visor)
        ultimo = filas[-1] if filas else None
        sigue_a_alguien = bool(db.scalar(select(exists().where(Seguimiento.seguidor_id == visor.id))))
        vacio = None
        if not filas and not cur:
            vacio = (
                {
                    "titulo": "Viste todos los videos por ahora",
                    "texto": "Hay más rifas en el catálogo. También puedes ajustar tus intereses.",
                }
                if sigue_a_alguien
                else {
                    "titulo": "Aún no sigues a ningún rifador",
                    "texto": "Cuando sigas a uno, sus videos aparecen aquí.",
                    "accion": "ver_para_ti",
                }
            )
        return comun.pagina(
            items,
            hay_mas,
            {"tipo": "feed_siguiendo", "t0": t0, "p": ultimo.publicado_en, "c": ultimo.codigo} if ultimo else None,
            vacio=vacio,
            regla="Videos de los rifadores que sigues, del más reciente al más antiguo.",
        )

    puntaje, partes = _puntaje(db, visor, t0)
    q = (
        select(Video, puntaje.label("puntaje"), *(v.label(k) for k, v in partes.items()))
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(*condiciones)
    )
    if cur:
        s = Decimal(cur["s"])
        q = q.where(
            or_(
                puntaje < s,
                and_(puntaje == s, Video.publicado_en < cur["p"]),
                and_(puntaje == s, Video.publicado_en == cur["p"], Video.codigo < cur["c"]),
            )
        )
    filas = db.execute(
        q.order_by(puntaje.desc(), Video.publicado_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)
    ).all()
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    videos = [f.Video for f in filas]
    base = {x["codigo"]: x for x in _salidas(db, videos, visor)}
    items = []
    for f in filas:
        item = base[f.Video.codigo]
        item["puntaje"] = float(f.puntaje)
        item["puntaje_partes"] = {k: float(getattr(f, k)) for k in partes}
        item["por_que"] = _por_que(f, item["rifa"], item["rifador"])
        items.append(item)
    ultimo = filas[-1] if filas else None
    vacio = None
    if not filas and not cur:
        vacio = {
            "titulo": "Viste todos los videos por ahora",
            "texto": "Hay más rifas en el catálogo. También puedes ajustar tus intereses.",
            "acciones": ["ver_rifas", "editar_intereses"],
        }
    return comun.pagina(
        items,
        hay_mas,
        {
            "tipo": "feed_para_ti",
            "t0": t0,
            "s": str(ultimo.puntaje),
            "p": ultimo.Video.publicado_en,
            "c": ultimo.Video.codigo,
        }
        if ultimo
        else None,
        vacio=vacio,
        regla="Ordenamos por tus intereses (40), los rifadores que sigues (30), la cercanía del sorteo (hasta 20) y "
        "lo nuevo (hasta 10). Nunca por suerte ni por ventas.",
        calculado_en=comun.en_bogota(t0),
    )


# ---- Visibilidad de un video -------------------------------------------------------------------------------


def _es_panel_que_ve(db: Session, visor: Usuario | None) -> bool:
    if visor is None:
        return False
    from app.modulos.acceso import permisos

    return permisos.puede(db, visor, "videos.ver", lectura=True)


def video_visible(db: Session, codigo: str, visor: Usuario | None, departamento: str | None) -> Video:
    """El video si quien mira lo puede ver públicamente; si no, 404 (no se revela por qué)."""
    departamento = validar_departamento(departamento)
    video = video_por_codigo(db, codigo)
    q = (
        select(Video.id)
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(Video.id == video.id, *filtros_publicos(visor.id if visor else None, departamento))
    )
    if db.scalar(q) is None:
        raise NoEncontrado(NO_ENCONTRADO, "VIDEO_NO_ENCONTRADO")
    return video


def video_para_contenido(db: Session, codigo: str, visor: Usuario | None, departamento: str | None) -> Video:
    """El dueño y el panel (videos.ver) ven el archivo en cualquier estado; los demás, solo si es visible."""
    video = video_por_codigo(db, codigo)
    if visor is not None and (video.rifador_id == visor.id or _es_panel_que_ve(db, visor)):
        return video
    return video_visible(db, codigo, visor, departamento)


def detalle(db: Session, codigo: str, visor: Usuario | None, departamento: str | None) -> dict[str, Any]:
    video = video_visible(db, codigo, visor, departamento)
    return _salidas(db, [video], visor)[0]


# ---- Acciones ----------------------------------------------------------------------------------------------


def registrar_vista(
    db: Session, usuario: Usuario, codigo: str, departamento: str | None, segundos: int
) -> dict[str, Any]:
    video = video_visible(db, codigo, usuario, departamento)
    nueva = (
        db.execute(
            insert(Vista)
            .values(
                usuario_id=usuario.id, video_id=video.id, vista_en=comun.ahora(), segundos=max(0, min(segundos, 3600))
            )
            .on_conflict_do_nothing()
            .returning(Vista.video_id)
        ).first()
        is not None
    )
    if not nueva and segundos:
        # Idempotente: la vista no se cuenta dos veces; solo se guarda el mayor tiempo visto.
        vista = db.get(Vista, (usuario.id, video.id))
        if vista is not None and segundos > vista.segundos:
            vista.segundos = min(segundos, 3600)
    db.commit()
    return {"codigo": video.codigo, "registrada": bool(nueva), "vistas": _contar(db, Vista, video.id)}


def _contar(db: Session, modelo: Any, video_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(modelo).where(modelo.video_id == video_id)) or 0


def guardar(db: Session, usuario: Usuario, codigo: str, departamento: str | None) -> dict[str, Any]:
    video = video_visible(db, codigo, usuario, departamento)
    db.execute(
        insert(Guardado)
        .values(usuario_id=usuario.id, video_id=video.id, guardado_en=comun.ahora())
        .on_conflict_do_nothing()
    )
    db.commit()
    return {"codigo": video.codigo, "guardado": True, "texto": "Guardada"}


def quitar_guardado(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo)
    db.query(Guardado).filter(Guardado.usuario_id == usuario.id, Guardado.video_id == video.id).delete()
    db.commit()
    return {"codigo": video.codigo, "guardado": False, "texto": "Guardar"}


def compartir(db: Session, visor: Usuario | None, codigo: str, departamento: str | None) -> dict[str, Any]:
    video = video_visible(db, codigo, visor, departamento)
    db.add(Compartido(video_id=video.id, usuario_id=visor.id if visor else None, compartido_en=comun.ahora()))
    db.commit()
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    return {"codigo": video.codigo, **texto_compartir(tarjetas.rifas(db, [rifa])[rifa.id])}


def no_me_interesa(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo)
    db.execute(insert(Descarte).values(usuario_id=usuario.id, video_id=video.id).on_conflict_do_nothing())
    db.commit()
    return {"codigo": video.codigo, "descartado": True, "mensaje": "Listo. Te mostraremos menos videos como este."}


def mis_guardados(db: Session, usuario: Usuario, departamento: str | None, corte: comun.Corte) -> dict[str, Any]:
    departamento = validar_departamento(departamento)
    cur = comun.cursor_de(corte, "guardados")
    q = (
        select(Video, Guardado.guardado_en)
        .join(Guardado, and_(Guardado.video_id == Video.id, Guardado.usuario_id == usuario.id))
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(*filtros_publicos(usuario.id, departamento))
    )
    if cur:
        q = q.where(
            or_(Guardado.guardado_en < cur["g"], and_(Guardado.guardado_en == cur["g"], Video.codigo < cur["c"]))
        )
    filas = db.execute(q.order_by(Guardado.guardado_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)).all()
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    items = _salidas(db, [f.Video for f in filas], usuario)
    ultimo = filas[-1] if filas else None
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": "guardados", "g": ultimo.guardado_en, "c": ultimo.Video.codigo} if ultimo else None,
        vacio=None
        if filas or cur
        else {"titulo": "No tienes videos guardados", "texto": "Guarda un video en Descubrir para verlo después."},
    )


# ---- C18 · Intereses (solo lectura; se guardan con PATCH /usuarios/yo) -------------------------------------


def opciones_intereses(db: Session, usuario: Usuario | None) -> dict[str, Any]:
    elegidos = {str(i).lower() for i in ((usuario.intereses if usuario else None) or [])}
    grupos: dict[str, dict[str, Any]] = {}
    for c in catalogo.categorias(db, solo_usables=True):
        g = grupos.setdefault(
            c.grupo, {"codigo": c.grupo, "nombre": c.grupo_nombre, "categorias": [], "elegida": False, "orden": c.orden}
        )
        g["categorias"].append(c.codigo)
        if c.grupo in elegidos or c.codigo in elegidos:
            g["elegida"] = True
    opciones = sorted(grupos.values(), key=lambda g: g["orden"])
    for g in opciones:
        g.pop("orden")
    n = sum(1 for g in opciones if g["elegida"])
    return {
        "titulo": "¿Qué premios te interesan?",
        "texto": "Elige al menos una categoría. Con eso ordenamos las rifas que ves. Puedes cambiarlo cuando quieras "
        "en Perfil.",
        "pie": "Solo usamos tus intereses para ordenar lo que ves.",
        "opciones": opciones,
        "elegidas": n,
        "elegidas_texto": f"{n} elegida" if n == 1 else f"{n} elegidas",
        "como_guardar": {
            "metodo": "PATCH",
            "ruta": "/usuarios/yo",
            "campo": "intereses",
            "valores": "códigos de grupo de esta lista",
        },
    }
