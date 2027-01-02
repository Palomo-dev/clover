"""Descubrir (C17, C18): feed de videos, detalle público, vistas, guardados, compartidos y «No me interesa».

Visibilidad pública de un video (la misma en el feed, el detalle, el contenido, los guardados y el perfil del
rifador): está **publicado**, su rifa está **en venta** y no hay bloqueo entre quien mira y el rifador.
Las listas (feed, guardados y videos del rifador) muestran además solo las rifas que se venden donde está quien mira
(`rifas/lugares.py`); con `todas`, también las demás, marcadas con `puede_comprar_aqui`. Un video abierto por su
código se ve desde cualquier lugar, igual que la ficha: el lugar frena la compra, no la vista.

El orden de «Para ti» está en `orden.py` y lo que se sabe de cada persona en `gustos.py`. La lista se arma al abrir y
queda guardada unas horas: al bajar no repite. Con cada parte que pide se usa lo que acaba de aprender para ordenar lo
que todavía no le ha salido. Lo que la persona ya vio se sigue mostrando, después de lo que
no ha visto; lo que marcó «No me interesa» no vuelve a salir.
«Siguiendo»: solo rifadores que sigue, del más reciente al más antiguo, con los mismos filtros.
"""

import uuid
from typing import Any

from sqlalchemy import and_, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import proveedores
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifas import lugares, premios
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import comun, gustos, orden, tarjetas
from app.modulos.social_contenido.escucha import temas
from app.modulos.social_contenido.modelos import (
    Compartido,
    Descarte,
    EstadoVideo,
    Guardado,
    ListaDescubrir,
    RifaGuardada,
    Seguimiento,
    TipoSenal,
    Video,
    Vista,
)
from app.modulos.social_contenido.videos import NO_ENCONTRADO, enlaces, video_por_codigo
from app.modulos.social_contenido.vision import catalogo as vision


def _del_detalle(detalle: str | None) -> str:
    tipo, _, codigo = (detalle or "").partition(":")
    if tipo == "producto" and codigo in vision.PRODUCTO:
        return f"Porque te gustan {vision.PRODUCTO[codigo].plural}"
    return f"Porque ves videos de {vision.MARCA[codigo].nombre}" if tipo == "marca" and codigo in vision.MARCA else ""


def _del_tema(codigo: str | None) -> str:
    return f"Porque te gustan los premios {temas.TEMAS[codigo].lower()}" if codigo in temas.TEMAS else ""


def _por_que(
    marca: dict[str, Any], rifa: dict[str, Any], rifador: dict[str, Any], nombres: dict[str, str]
) -> list[str]:
    """Las razones, de la que más pesó a la que menos. Solo dice lo que de verdad contó."""
    puntos = orden.partes_de(marca["p"])
    codigo = marca.get("c")
    textos = {
        "gusto": _del_detalle(marca.get("e")) or (gustos.frase(codigo, nombres.get(codigo, codigo)) if codigo else ""),
        "cierra_pronto": f"Las ventas cierran el {comun.fecha(rifa['cierre_ventas_en'])}",
        "interesa": "Le interesa a mucha gente",
        "nueva": "Es nueva",
        "siguiendo": f"Sigues a {rifador['nombre']}" if rifador.get("nombre") else "",
    }
    razones = [textos[k] for k in sorted(textos, key=lambda k: -puntos[k]) if puntos[k] >= 1 and textos[k]]
    if (del_tema := _del_tema(marca.get("t"))) and puntos["gusto"] >= 1:
        razones.insert(razones.index(textos["gusto"]) if textos["gusto"] else 0, del_tema)
    if marca.get("d"):
        razones.insert(0, "Es algo distinto a lo que ves siempre")
    return razones or ["Se vende donde estás"]


def _salidas(
    db: Session,
    videos: list[Video],
    visor: Usuario | None,
    persona: LugarPersona,
    extra: dict[uuid.UUID, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    if not videos:
        return []
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({v.rifa_id for v in videos})))}
    resumenes = tarjetas.rifas(db, list(rifas.values()))
    rifadores = tarjetas.rifadores(db, {v.rifador_id for v in videos})
    sigo: set[uuid.UUID] = set()
    guardadas: set[uuid.UUID] = set()
    if visor is not None:
        sigo = set(
            db.scalars(
                select(Seguimiento.seguido_id).where(
                    Seguimiento.seguidor_id == visor.id, Seguimiento.seguido_id.in_({v.rifador_id for v in videos})
                )
            )
        )
        guardadas = set(
            db.scalars(
                select(RifaGuardada.rifa_id).where(
                    RifaGuardada.usuario_id == visor.id, RifaGuardada.rifa_id.in_({v.rifa_id for v in videos})
                )
            )
        )
    partes = gustos.partes(db, [v.id for v in videos])
    salida = []
    for v in videos:
        rifa = resumenes[v.rifa_id]
        rifa["puede_comprar_aqui"] = lugares.puede_comprar(rifa["lugar"], persona)
        rifador = {**rifadores.get(v.rifador_id, {}), "lo_sigo": v.rifador_id in sigo}
        item = {
            "codigo": v.codigo,
            "titulo_video": v.titulo,
            "texto": v.texto,
            "duracion_segundos": v.duracion_segundos,
            "publicado_en": comun.en_bogota(v.publicado_en),
            **enlaces(v),
            "premios_en_video": [
                {"premio_id": str(premio), "desde": desde, "hasta": hasta}
                for premio, (desde, hasta) in sorted(partes.get(v.id, {}).items(), key=lambda p: p[1])
            ],
            "autorizacion": rifa["autorizacion"],
            "sobreimpresion": {
                "autorizacion": f"Autorizada · {rifa['autorizacion']}" if rifa["autorizacion"] else rifa["sello"],
                "linea_responsable": tarjetas.LINEA_RESPONSABLE,
            },
            "rifa": rifa,
            "rifador": rifador,
            "guardado": v.rifa_id in guardadas,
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
    db: Session,
    visor: Usuario | None,
    pestana: str,
    persona: LugarPersona,
    corte: comun.Corte,
    todas: bool = False,
    intereses: list[str] | None = None,
) -> dict[str, Any]:
    """`intereses`: lo que eligió alguien sin cuenta. No se guarda; con cuenta se usan los suyos."""
    if pestana not in ("para_ti", "siguiendo"):
        raise ErrorClover("FILTRO_INVALIDO", "Elige «para_ti» o «siguiendo».", 422)
    cur = comun.cursor_de(corte, f"feed_{pestana}")
    oculto = proveedores.obtener("juego_responsable").bloqueo(db, visor) if visor else None
    if oculto:
        return comun.pagina(
            [],
            False,
            None,
            vacio={"titulo": "Aquí no hay rifas por ahora", "texto": oculto["texto"], "accion": "ver_control"},
            regla="Mientras tanto no te mostramos nada en venta.",
            oculto=oculto,
        )
    if pestana == "siguiendo":
        if visor is None:
            raise ErrorClover("NO_AUTENTICADO", "Ingresa para ver a quién sigues.", 401)
        condiciones = orden.condiciones_de(visor, persona, todas)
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
        items = _salidas(db, filas, visor, persona)
        ultimo = filas[-1] if filas else None
        sigue_a_alguien = bool(db.scalar(select(exists().where(Seguimiento.seguidor_id == visor.id))))
        vacio = None
        if not filas and not cur:
            vacio = (
                {
                    "titulo": "Por ahora no hay videos para mostrarte",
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
            {"tipo": "feed_siguiendo", "p": ultimo.publicado_en, "c": ultimo.codigo} if ultimo else None,
            vacio=vacio,
            regla="Videos de los rifadores que sigues, del más reciente al más antiguo.",
        )

    return _para_ti(db, visor, persona, corte, todas, cur, intereses)


def _para_ti(
    db: Session,
    visor: Usuario | None,
    persona: LugarPersona,
    corte: comun.Corte,
    todas: bool,
    cur: dict[str, Any] | None,
    intereses: list[str] | None = None,
) -> dict[str, Any]:
    gusto = gustos.de(db, visor)
    # Si la lista empezó sin los intereses, sigue sin ellos: con otros puntos repetiría o se saltaría videos.
    con_intereses = visor is None and bool(intereses) and (cur is None or bool(cur.get("g")))
    if con_intereses:
        gusto.pesos = gustos.armar({}, gustos.elegidas(db, intereses or []), {})
    lista = db.get(ListaDescubrir, uuid.UUID(cur["l"])) if cur else None
    if lista is not None and lista.usuario_id != (visor.id if visor else None):
        lista = None
    i = int(cur["i"]) if cur and lista is not None else 0
    if lista is None:  # al abrir, o si la lista ya venció: se arma otra, y lo que ya vio va al final
        lista = orden.lista(db, visor, gusto, persona, todas)
    if i >= len(lista.videos) and lista.corte:
        lista, i = orden.lista(db, visor, gusto, persona, todas, lista), 0
    elif i and gusto.aprendido_en and gusto.aprendido_en > lista.creada_en:
        lista, i = orden.lista(db, visor, gusto, persona, todas, lista, salieron=i), 0
    creada, ident, total, sigue = lista.creada_en, str(lista.id), len(lista.videos), bool(lista.corte)
    pesos = lista.pesos or orden.pesos(db)
    marcas = lista.videos[i : i + corte.limite]
    db.commit()
    # Entre una página y otra pudo cerrar la rifa, retirarse el video o pedir la persona no verlo.
    ids = [uuid.UUID(m["id"]) for m in marcas]
    q = select(Video).join(Rifa, Rifa.id == Video.rifa_id)
    q = q.where(Video.id.in_(ids), *orden.filtros_publicos(visor.id if visor else None))
    if visor is not None:
        q = q.where(~exists().where(Descarte.usuario_id == visor.id, Descarte.video_id == Video.id))
    vivos = {v.id: v for v in db.scalars(q)}
    marcas = [m for m in marcas if uuid.UUID(m["id"]) in vivos]
    items = _salidas(db, [vivos[uuid.UUID(m["id"])] for m in marcas], visor, persona)
    nombres = gustos.nombres(db, {m["c"] for m in marcas if m["c"]})
    for m, item in zip(marcas, items, strict=True):
        item["puntaje"] = round(sum(m["p"]), 2)
        item["puntaje_partes"] = orden.partes_de(m["p"])
        item["por_que"] = _por_que(m, item["rifa"], item["rifador"], nombres)
    hasta = i + corte.limite
    hay_mas = hasta < total or sigue
    vacio = None
    if not items and not cur:
        vacio = {
            "titulo": "Por ahora no hay videos para mostrarte",
            "texto": "Hay más rifas en el catálogo. También puedes ajustar tus intereses.",
            "acciones": ["ver_rifas", "editar_intereses"],
        }
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": "feed_para_ti", "l": ident, "i": min(hasta, total), "g": con_intereses},
        vacio=vacio,
        regla=_regla(pesos),
        calculado_en=comun.en_bogota(creada),
    )


def _regla(pesos: dict[str, float]) -> str:
    p = {k: round(v) for k, v in pesos.items()}
    return (
        f"Ordenamos por lo que te gusta ({p['gusto']}), las que cierran pronto ({p['cierra_pronto']}), las que le "
        f"interesan a mucha gente ({p['interesa']}), las nuevas ({p['nueva']}), las de rifadores que sigues "
        f"({p['siguiendo']}) y la variedad ({p['variedad']}). Nadie paga por salir primero."
    )


def _detalles(db: Session, visor: Usuario, f: orden.Fila, nombres: dict[str, str]) -> dict[str, str]:
    n = gustos.cuantos_hasta_el_final(db, visor.id, f.categoria, f.tema)
    salida = {}
    if f.tema and n["tema"]:
        vio = "1 video así" if n["tema"] == 1 else f"{n['tema']} videos así"
        salida[_del_tema(f.tema)] = f"Viste {vio} hasta el final"
    if f.categoria and not f.detalle and n["categoria"]:
        vio = "1 video parecido" if n["categoria"] == 1 else f"{n['categoria']} videos parecidos"
        salida[gustos.frase(f.categoria, nombres.get(f.categoria, f.categoria))] = f"Viste {vio} hasta el final"
    return salida


def por_que(db: Session, codigo: str, visor: Usuario | None, persona: LugarPersona) -> dict[str, Any]:
    """«Por qué veo esto»: las razones de un video, con el gusto de hoy."""
    video = video_visible(db, codigo, visor)
    gusto = gustos.de(db, visor)
    # Sin el veto de categorías: aunque la persona pidió no verlas, abrió este video y preguntó por él.
    gusto.nunca = set()
    pesos = orden.pesos_para(db, visor)
    filas, _, _ = orden.ordenar(
        db,
        gusto,
        [*orden.filtros_publicos(None), Video.id == video.id],
        comun.ahora(),
        visor_id=visor.id if visor else None,
        pesos_=pesos,
    )
    db.commit()
    salida = _salidas(db, [video], visor, persona)[0]
    f = filas[0]
    marca = {"p": [f.partes.get(k, 0.0) for k in orden.PARTES], "c": f.categoria, "e": f.detalle, "t": f.tema}
    razones = _por_que(
        marca,
        salida["rifa"],
        salida["rifador"],
        nombres := gustos.nombres(db, [f.categoria] if f.categoria else []),
    )
    return {
        "codigo": video.codigo,
        "titulo": "Por qué ves este video",
        "razones": razones,
        # De algunas razones, qué hizo la persona: {la razón: «Viste 6 videos así hasta el final»}.
        "detalles": _detalles(db, visor, f, nombres)
        if visor is not None and gusto.aprende and comun.temas_y_estrenos(db)
        else {},
        "regla": _regla(pesos),
        "usamos": gustos.usamos(db),
        "no_usamos": gustos.NO_USAMOS,
        "puede_ajustar": visor is not None,
    }


# ---- Visibilidad de un video -------------------------------------------------------------------------------


def _es_panel_que_ve(db: Session, visor: Usuario | None) -> bool:
    if visor is None:
        return False
    from app.modulos.acceso import permisos

    return permisos.puede(db, visor, "videos.ver", lectura=True)


def video_visible(db: Session, codigo: str, visor: Usuario | None) -> Video:
    """El video si quien mira lo puede ver públicamente; si no, 404 (no se revela por qué)."""
    video = db.scalar(
        select(Video)
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(Video.codigo == codigo.strip().upper(), *orden.filtros_publicos(visor.id if visor else None))
    )
    if video is None:
        raise NoEncontrado(NO_ENCONTRADO, "VIDEO_NO_ENCONTRADO")
    return video


def video_para_contenido(db: Session, codigo: str, visor: Usuario | None) -> Video:
    """El dueño y el panel (videos.ver) ven el archivo en cualquier estado; los demás, solo si es visible."""
    if visor is not None:
        video = video_por_codigo(db, codigo)
        if video.rifador_id == visor.id or _es_panel_que_ve(db, visor):
            return video
    return video_visible(db, codigo, visor)


def detalle(db: Session, codigo: str, visor: Usuario | None, persona: LugarPersona) -> dict[str, Any]:
    video = video_visible(db, codigo, visor)
    if visor is not None and (oculto := proveedores.obtener("juego_responsable").bloqueo(db, visor)):
        raise ErrorClover("RIFAS_OCULTAS", oculto["texto"], 403, detalles=oculto)
    return _salidas(db, [video], visor, persona)[0]


# ---- Acciones ----------------------------------------------------------------------------------------------


def registrar_vista(
    db: Session,
    usuario: Usuario,
    codigo: str,
    segundos: int,
    salida: str | None = None,
    persona: LugarPersona | None = None,
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """`salida`: «deslizo» si pasó al siguiente. Si fue enseguida no cuenta como vista, hasta que lo vea bien.
    Devuelve también la propuesta de ver más de ese tema, si toca."""
    video, nueva, rapida = _anotar_vista(db, usuario, codigo, segundos, salida, premio_id)
    propuesta = _proponer(db, usuario, [] if rapida else [video.rifa_id], persona)
    db.commit()
    vistas = db.scalar(select(func.count()).where(Vista.video_id == video.id, Vista.rapida.is_(False))) or 0
    return {"codigo": video.codigo, "registrada": nueva, "vistas": vistas, "propuesta": propuesta}


def registrar_vistas(
    db: Session,
    usuario: Usuario,
    vistas: list[tuple[str, int, str | None, uuid.UUID | None]],
    persona: LugarPersona | None = None,
) -> dict[str, Any]:
    """Varias de una vez, en el orden en que las vio. Un video que ya no está no daña las demás."""
    registradas, vistas_bien = 0, []
    for codigo, segundos, salida, premio_id in vistas:
        try:
            video, nueva, rapida = _anotar_vista(db, usuario, codigo, segundos, salida, premio_id)
        except NoEncontrado:
            continue
        registradas += nueva
        if not rapida:
            vistas_bien.append(video.rifa_id)
    propuesta = _proponer(db, usuario, vistas_bien, persona)
    db.commit()
    return {"registradas": registradas, "propuesta": propuesta}


def _proponer(
    db: Session, usuario: Usuario, rifas: list[uuid.UUID], persona: LugarPersona | None
) -> dict[str, str] | None:
    """Una sola vez por petición, con todo lo que vio. Sin commit."""
    if persona is None or not rifas or proveedores.obtener("juego_responsable").bloqueo(db, usuario):
        return None
    db.flush()
    return gustos.proponer(db, usuario, rifas, orden.condiciones_de(usuario, persona, False))


def _anotar_vista(
    db: Session,
    usuario: Usuario,
    codigo: str,
    segundos: int,
    salida: str | None,
    premio_id: uuid.UUID | None,
) -> tuple[Video, bool, bool]:
    """El video, si es la primera vez que lo ve y si lo pasó enseguida. Sin commit."""
    video = video_visible(db, codigo, usuario)
    rapida = gustos.es_rapida(video, segundos, salida)
    nueva = (
        db.execute(
            insert(Vista)
            .values(
                usuario_id=usuario.id,
                video_id=video.id,
                vista_en=comun.ahora(),
                segundos=max(0, min(segundos, 3600)),
                rapida=rapida,
            )
            .on_conflict_do_nothing()
            .returning(Vista.video_id)
        ).first()
        is not None
    )
    if not nueva:
        # Idempotente: la vista no se cuenta dos veces; solo se guarda el mayor tiempo visto.
        vista = db.get(Vista, (usuario.id, video.id), with_for_update=True, populate_existing=True)
        if vista is not None:
            vista.segundos = max(vista.segundos, min(segundos, 3600))
            if vista.rapida and not rapida:
                vista.rapida, vista.vista_en = False, comun.ahora()
    gustos.al_ver(db, usuario.id, video, segundos, rapida, premio_id)
    return video, bool(nueva), rapida


def _guardar(db: Session, usuario: Usuario, rifa_id: uuid.UUID, video_id: uuid.UUID | None) -> None:
    """La rifa y, si tiene, su video: de ahí salen los guardados que ve el rifador en sus métricas."""
    ahora = comun.ahora()
    fila = {"usuario_id": usuario.id, "rifa_id": rifa_id, "guardada_en": ahora}
    db.execute(insert(RifaGuardada).values(**fila).on_conflict_do_nothing())
    if video_id is not None:
        db.execute(
            insert(Guardado)
            .values(usuario_id=usuario.id, video_id=video_id, guardado_en=ahora)
            .on_conflict_do_nothing()
        )
    # La señal va por rifa: guardar su video y guardarla a ella es lo mismo.
    gustos.al_hacer(db, usuario.id, TipoSenal.GUARDADO, rifa_id, rifa_id)
    db.commit()


def _quitar(db: Session, usuario: Usuario, rifa_id: uuid.UUID) -> None:
    de_la_rifa = list(db.scalars(select(Video.id).where(Video.rifa_id == rifa_id)))
    db.execute(delete(RifaGuardada).where(RifaGuardada.usuario_id == usuario.id, RifaGuardada.rifa_id == rifa_id))
    db.execute(delete(Guardado).where(Guardado.usuario_id == usuario.id, Guardado.video_id.in_(de_la_rifa)))
    # Las señales de antes iban con el video.
    for objeto in (rifa_id, *de_la_rifa):
        gustos.quitar(db, usuario.id, TipoSenal.GUARDADO, objeto)
    db.commit()


def guardar_rifa(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    rifa = tarjetas.rifa_publica(db, codigo)
    video_id = db.scalar(
        select(Video.id)
        .where(Video.rifa_id == rifa.id, Video.estado == EstadoVideo.PUBLICADO)
        .order_by(Video.publicado_en.desc())
        .limit(1)
    )
    _guardar(db, usuario, rifa.id, video_id)
    return {"codigo": rifa.codigo, "guardada": True}


def quitar_rifa(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    rifa = tarjetas.rifa_publica(db, codigo)
    _quitar(db, usuario, rifa.id)
    return {"codigo": rifa.codigo, "guardada": False}


def rifas_guardadas(db: Session, usuario: Usuario) -> dict[str, Any]:
    """Los códigos, de la más reciente a la más antigua: con eso la app marca las que ya guardó."""
    codigos = db.scalars(
        select(Rifa.codigo)
        .join(RifaGuardada, RifaGuardada.rifa_id == Rifa.id)
        .where(RifaGuardada.usuario_id == usuario.id)
        .order_by(RifaGuardada.guardada_en.desc(), Rifa.codigo)
        .limit(500)
    )
    return {"items": list(codigos)}


def guardar(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    video = video_visible(db, codigo, usuario)
    _guardar(db, usuario, video.rifa_id, video.id)
    return {"codigo": video.codigo, "guardado": True, "texto": "Guardada"}


def quitar_guardado(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo)
    _quitar(db, usuario, video.rifa_id)
    return {"codigo": video.codigo, "guardado": False, "texto": "Guardar"}


def compartir(db: Session, visor: Usuario | None, codigo: str) -> dict[str, Any]:
    video = video_visible(db, codigo, visor)
    db.add(Compartido(video_id=video.id, usuario_id=visor.id if visor else None, compartido_en=comun.ahora()))
    if visor is not None:
        gustos.al_hacer(db, visor.id, TipoSenal.COMPARTIDO, video.id, video.rifa_id)
    db.commit()
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    return {"codigo": video.codigo, **texto_compartir(tarjetas.rifas(db, [rifa])[rifa.id])}


_MENOS = {
    None: "Listo. Te mostraremos menos videos como este.",
    "precio": "Listo. Te mostraremos menos rifas con boletos de este precio o más caros.",
    "combo": "Listo. Te mostraremos menos rifas con varios premios.",
}


def no_me_interesa(
    db: Session, usuario: Usuario, codigo: str, premio_id: uuid.UUID | None = None, motivo: str | None = None
) -> dict[str, Any]:
    """El video no vuelve a salir. En un combo, `premio_id` dice cuál premio no le interesa: solo baja ese.
    Con `motivo` (precio o combo) baja eso y no la categoría. Repetirlo con otro motivo lo cambia."""
    video = video_por_codigo(db, codigo)
    de_rifa = {p.id for p in premios.de_rifa(db, video.rifa_id)}
    if premio_id is not None and premio_id not in de_rifa:
        raise NoEncontrado("Ese premio no es de esta rifa.", "PREMIO_NO_ENCONTRADO")
    if motivo == "combo" and len(de_rifa) < 2:
        raise ErrorClover("MOTIVO_NO_APLICA", "Esta rifa tiene un solo premio.", 422, detalles={"campo": "motivo"})
    aprende = gustos.fila_de(db, usuario.id).aprender
    guarda = motivo if aprende else None
    q = insert(Descarte).values(usuario_id=usuario.id, video_id=video.id, motivo=guarda)
    db.execute(q.on_conflict_do_update(index_elements=["usuario_id", "video_id"], set_={"motivo": guarda}))
    if motivo is None:
        gustos.al_hacer(db, usuario.id, TipoSenal.DESCARTE, video.id, video.rifa_id, premio_id)
    else:
        gustos.quitar(db, usuario.id, TipoSenal.DESCARTE, video.id)
    db.commit()
    mensaje = _MENOS[motivo] if aprende else "Listo. Ya no te mostramos este video."
    return {"codigo": video.codigo, "descartado": True, "motivo": guarda, "mensaje": mensaje}


def deshacer_no_me_interesa(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    """El video puede volver a salir y lo que dijo deja de contar."""
    video = video_por_codigo(db, codigo)
    db.execute(delete(Descarte).where(Descarte.usuario_id == usuario.id, Descarte.video_id == video.id))
    gustos.quitar(db, usuario.id, TipoSenal.DESCARTE, video.id)
    db.commit()
    return {"codigo": video.codigo, "descartado": False, "motivo": None, "mensaje": "Listo. Lo dejamos como estaba."}


def mis_guardados(
    db: Session, usuario: Usuario, persona: LugarPersona, corte: comun.Corte, todas: bool = False
) -> dict[str, Any]:
    cur = comun.cursor_de(corte, "guardados")
    q = (
        select(Video, Guardado.guardado_en)
        .join(Guardado, and_(Guardado.video_id == Video.id, Guardado.usuario_id == usuario.id))
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(*orden.filtros_publicos(usuario.id, None if todas else persona))
    )
    if cur:
        q = q.where(
            or_(Guardado.guardado_en < cur["g"], and_(Guardado.guardado_en == cur["g"], Video.codigo < cur["c"]))
        )
    filas = db.execute(q.order_by(Guardado.guardado_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)).all()
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    items = _salidas(db, [f.Video for f in filas], usuario, persona)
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
