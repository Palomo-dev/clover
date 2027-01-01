"""Revisa lo que llega y decide el color. Nunca rechaza: lo que no está claro lo ve una persona.

- Videos, fotos, papeles y rifas entran a una fila con el evento del envío (sin commit) y los revisa el trabajo
  `revision_automatica`, para que un análisis lento o caído no frene al rifador.
- La identidad se revisa en el momento, porque su proveedor ya respondió (ver `proveedor.py`).
- En observación solo se anota. Encendida, lo verde de identidad, papeles, videos y fotos pasa solo; una rifa en verde
  queda lista, pero la aprueba una persona.
"""

import uuid
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import String, case, cast, exists, func, or_, select, update
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.analisis import AnalisisEnCurso, AnalisisNoDisponible, SolicitudDocumento, analisis
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.revision_automatica import parametros, reglas
from app.modulos.revision_automatica.modelos import Accion, Area, Color, DecisionPersona, Modo, Revision
from app.modulos.rifadores import requisitos
from app.modulos.rifas import facturas, premios
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import EstadoPremio, EstadoRifa, PremioRifa, Rifa, TipoEvidencia
from app.modulos.social_contenido import reconocimiento, videos
from app.modulos.social_contenido.modelos import EstadoVideo, Video

log = structlog.get_logger("clover.revision")

HORAS_REINTENTO = 24  # después de un día sin análisis, el caso queda solo en manos de la persona
ESPERA_RECONOCEDOR = timedelta(minutes=15)  # si no alcanza a mirarlo, el caso pasa a una persona sin eso
_ORDEN = case((Revision.area == Area.RIFAS, 1), else_=0)  # la rifa se revisa después que sus papeles


# ---- La fila ---------------------------------------------------------------------------------------------------


def encolar(
    db: Session, area: Area, objeto_id: str, codigo: str, nombre: str | None, rifador_id: uuid.UUID
) -> Revision | None:
    """Deja el caso pendiente de revisar. Con el área apagada no se revisa nada. Sin commit."""
    modo = parametros.modo(db, area)
    if modo == Modo.APAGADA:
        return None
    if eventos.es_reintento():
        previa = ultima(db, area, objeto_id)
        if previa is not None and previa.accion == Accion.PENDIENTE:
            return previa
    db.execute(
        update(Revision)
        .where(Revision.area == area, Revision.objeto_id == objeto_id, Revision.reintentar_en.is_not(None))
        .values(reintentar_en=None, accion=case((Revision.color.is_(None), Accion.DESCARTADA), else_=Revision.accion))
    )
    ahora = reloj.ahora()
    r = Revision(
        area=area,
        objeto_id=objeto_id,
        objeto_codigo=codigo,
        objeto_nombre=nombre,
        rifador_id=rifador_id,
        modo=modo,
        accion=Accion.PENDIENTE,
        creada_en=ahora,
        reintentar_en=ahora,
    )
    db.add(r)
    db.flush()
    return r


def ultima(db: Session, area: str, objeto_id: str) -> Revision | None:
    return db.scalar(
        select(Revision)
        .where(Revision.area == area, Revision.objeto_id == objeto_id, Revision.accion != Accion.DESCARTADA)
        .order_by(Revision.creada_en.desc(), Revision.codigo.desc())
        .limit(1)
    )


def al_enviar_video(db: Session, datos: dict[str, Any]) -> None:
    video = db.get(Video, uuid.UUID(str(datos["video_id"])))
    if video is not None:
        encolar(db, Area.VIDEOS, str(video.id), video.codigo, f"Video de {datos['rifa_codigo']}", video.rifador_id)


def al_cambiar_rifa(db: Session, datos: dict[str, Any]) -> None:
    rifa_id = uuid.UUID(str(datos["rifa_id"]))
    r = db.get(Rifa, rifa_id)
    assert r is not None
    if eventos.ya_paso(r.estado, datos.get("hacia")):
        return
    if datos.get("hacia") == EstadoRifa.EN_REVISION:
        for p in premios.de_rifa(db, r.id):
            if p.estado != EstadoPremio.APROBADO:
                codigo = f"{r.codigo}-{p.orden}" if r.es_combo else r.codigo
                encolar(db, Area.PAPELES, str(p.id), codigo, p.nombre, r.rifador_id)
        encolar(db, Area.RIFAS, str(r.id), r.codigo, r.nombre_premio, r.rifador_id)
        return
    if datos.get("desde") != EstadoRifa.EN_REVISION:
        return
    actor = datos.get("actor_id")
    aprobada = datos.get("hacia") == EstadoRifa.APROBADA
    anotar_decision(db, Area.RIFAS, str(rifa_id), aprobada, actor)
    for p in premios.de_rifa(db, rifa_id):
        if p.estado != EstadoPremio.POR_REVISAR:
            anotar_decision(db, Area.PAPELES, str(p.id), p.estado == EstadoPremio.APROBADO, actor)


def al_reconocer_video(db: Session, datos: dict[str, Any]) -> None:
    """El reconocedor terminó: el caso que lo esperaba se revisa ya. Si volvió a mirar uno que sigue sin decidir
    (aprendió algo nuevo), se revisa otra vez con lo que ve ahora."""
    esperaban = db.execute(
        update(Revision)
        .where(
            Revision.area == Area.VIDEOS,
            Revision.objeto_id == str(datos["video_id"]),
            or_(Revision.accion == Accion.PENDIENTE, Revision.sin_analisis.is_(True)),
            Revision.reintentar_en.is_not(None),
        )
        .values(reintentar_en=reloj.ahora())
    ).rowcount
    video = None if esperaban else db.get(Video, uuid.UUID(str(datos["video_id"])))
    if video is None or video.estado != EstadoVideo.EN_REVISION:
        return
    previa = ultima(db, Area.VIDEOS, str(video.id))
    if previa is not None and previa.accion != Accion.PENDIENTE and previa.decision_persona is None:
        encolar(db, Area.VIDEOS, str(video.id), video.codigo, previa.objeto_nombre, video.rifador_id)


def al_decidir_video(db: Session, datos: dict[str, Any]) -> None:
    video = db.get(Video, uuid.UUID(str(datos["video_id"])))
    if video is not None and video.decidido_por is not None:
        publicado = datos.get("estado") == EstadoVideo.PUBLICADO
        anotar_decision(db, Area.VIDEOS, str(video.id), publicado, video.decidido_por)


def al_recibir_foto(db: Session, datos: dict[str, Any]) -> None:
    from app.modulos.social_mensajes import fotos
    from app.modulos.social_mensajes.modelos import Foto

    f = db.get(Foto, uuid.UUID(str(datos["foto_id"])))
    if f is not None:
        encolar(db, Area.FOTOS, str(f.id), f.codigo, fotos.nombre_de(db, f), f.usuario_id)


def al_decidir_foto(db: Session, datos: dict[str, Any]) -> None:
    if datos.get("actor_id"):
        anotar_decision(db, Area.FOTOS, str(datos["foto_id"]), datos["estado"] == "publicada", datos["actor_id"])


def al_decidir_identidad(db: Session, datos: dict[str, Any]) -> None:
    if datos.get("actor_id"):
        aprobada = datos.get("estado") == "aprobada"
        anotar_decision(db, Area.IDENTIDAD, str(datos["verificacion_id"]), aprobada, datos["actor_id"])


def anotar_decision(db: Session, area: Area, objeto_id: str, aprobo: bool, actor_id: Any) -> None:
    """Lo que decidió una persona, para comparar. Si el caso esperaba un reintento, ya no hace falta."""
    r = ultima(db, area, objeto_id)
    if r is None or r.accion == Accion.APROBADA_SOLA or (eventos.es_reintento() and r.decision_persona is not None):
        return  # si deshizo y decidió otra cosa, vale lo último
    r.decision_persona = DecisionPersona.APROBO if aprobo else DecisionPersona.NO_APROBO
    r.decidida_por = uuid.UUID(str(actor_id)) if actor_id else None
    r.decidida_en = reloj.ahora()
    if r.color is not None:
        r.reintentar_en = None


# ---- Los que llegaron antes de encender el área ----------------------------------------------------------------

SIN_GUARDAR = "No quedó guardado cuando la envió: compara las fotos."
POR_VUELTA = 20


def revisar_identidad(
    db: Session, verificacion: Any, perfil: Any, respuesta: Any, guardado: bool = True
) -> Revision | None:
    """La identidad se revisa en el momento, no en la fila. `guardado`: si se conserva lo que midió el lector. Sin
    commit."""
    modo = parametros.modo(db, Area.IDENTIDAD)
    if modo == Modo.APAGADA:
        return None
    minimos = parametros.minimos(db, Area.IDENTIDAD)
    r = Revision(
        area=Area.IDENTIDAD,
        objeto_id=str(verificacion.id),
        objeto_codigo=str(verificacion.id),
        objeto_nombre=perfil.nombre_titular,
        rifador_id=perfil.usuario_id,
        modo=modo,
        accion=Accion.PENDIENTE,
        intentos=1,
        creada_en=reloj.ahora(),
    )
    db.add(r)
    db.flush()
    condiciones = reglas.identidad(db, perfil, respuesta, verificacion.biometria_autorizada, minimos)
    if not guardado:
        for c in condiciones:
            if c["detalle"] == reglas.SIN_MEDIR:
                c["detalle"] = SIN_GUARDAR
    concluir(db, r, condiciones, minimos)
    return r


def _sin_color(area: Area, objeto_id: Any) -> Any:
    return ~exists().where(
        Revision.area == area,
        Revision.objeto_id == cast(objeto_id, String),
        or_(Revision.color.is_not(None), Revision.reintentar_en.is_not(None)),
    )


def poner_al_dia(db: Session) -> int:
    """Les da color a los casos que nadie revisó porque el área estaba apagada: lo que espera a una persona y los videos
    que ya se ven. Los publicados solo se anotan; lo que ya se decidió no cambia."""
    from app.modulos.identidad import repetidas
    from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador, VerificacionIdentidad
    from app.modulos.rifadores.proveedor import RespuestaProveedor, ResultadoProveedor
    from app.modulos.social_mensajes import fotos
    from app.modulos.social_mensajes.modelos import EstadoFoto, Foto

    n = 0
    if parametros.modo(db, Area.IDENTIDAD) != Modo.APAGADA:
        q = select(VerificacionIdentidad).where(
            VerificacionIdentidad.estado == EstadoVerificacion.EN_REVISION_MANUAL,
            _sin_color(Area.IDENTIDAD, VerificacionIdentidad.id),
        )
        for v in db.scalars(q.limit(POR_VUELTA).with_for_update(skip_locked=True)).all():
            perfil = db.get(PerfilRifador, v.rifador_id)
            assert perfil is not None
            datos = {}
            if parecidas := repetidas.misma_cara(db, v.rifador_id):
                otro = db.get(PerfilRifador, parecidas[0])
                datos["rostro_repetido"] = f"Se parece a la cara de otro perfil: {otro.nombre_titular if otro else ''}."
            respuesta = RespuestaProveedor(ResultadoProveedor(v.resultado), v.referencia_proveedor, datos=datos)
            revisar_identidad(db, v, perfil, respuesta, guardado=False)
            n += 1
        db.commit()
    if parametros.modo(db, Area.VIDEOS) != Modo.APAGADA:
        q = select(Video).where(
            Video.estado.in_((EstadoVideo.EN_REVISION, EstadoVideo.PUBLICADO)), _sin_color(Area.VIDEOS, Video.id)
        )
        for video in db.scalars(q.limit(POR_VUELTA).with_for_update(skip_locked=True)).all():
            r = encolar(db, Area.VIDEOS, str(video.id), video.codigo, video.titulo, video.rifador_id)
            if r is not None and video.estado == EstadoVideo.PUBLICADO:
                r.decision_persona, r.decidida_por = DecisionPersona.APROBO, video.decidido_por
                r.decidida_en = video.decidido_en or video.publicado_en
            n += r is not None
        db.commit()
    if parametros.modo(db, Area.FOTOS) != Modo.APAGADA:
        q = select(Foto).where(Foto.estado == EstadoFoto.EN_REVISION, _sin_color(Area.FOTOS, Foto.id))
        for f in db.scalars(q.limit(POR_VUELTA).with_for_update(skip_locked=True)).all():
            n += encolar(db, Area.FOTOS, str(f.id), f.codigo, fotos.nombre_de(db, f), f.usuario_id) is not None
        db.commit()
    return n


# ---- Revisar ---------------------------------------------------------------------------------------------------


def _papeles(db: Session, r: Revision, minimos: dict[str, Any]) -> tuple[list[reglas.Condicion], bool] | None:
    premio = db.get(PremioRifa, uuid.UUID(r.objeto_id))
    rifa = db.get(Rifa, premio.rifa_id) if premio else None
    if premio is None or rifa is None:
        return None
    if rifa.estado != EstadoRifa.EN_REVISION and r.decision_persona is None:
        return None
    evs = rifas.evidencias(db, rifa.id)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    ctx = premios.contexto(db, rifa, rifas.params_rifa(db, rifa), perfil, evs)
    factura = ctx.papel(premio, TipoEvidencia.FACTURA)
    if factura is not None:
        facturas.al_dia(db, rifa, premio, factura, premios.serial_de(ctx.papel(premio, TipoEvidencia.SERIAL)))
    leidos = {}
    fallo = False
    try:
        for e in evs:
            if e.premio_id == premio.id and e.tipo in premios.DOCUMENTOS:
                leidos[e.id] = analisis().documento(SolicitudDocumento(e.archivo_ref, e.tipo, e.datos or {}))
    except AnalisisNoDisponible:
        fallo = True
    repetidos = reglas.archivos_repetidos(db, rifa)
    return reglas.papeles(ctx, premio, repetidos, None if fallo else leidos, minimos), fallo


def _rifa(db: Session, r: Revision, minimos: dict[str, Any]) -> tuple[list[reglas.Condicion], bool] | None:
    rifa = db.get(Rifa, uuid.UUID(r.objeto_id))
    if rifa is None or (rifa.estado != EstadoRifa.EN_REVISION and r.decision_persona is None):
        return None
    colores = []
    por_ver: set[str] = set()  # lo que no quedó en verde; «sin revisar» si el premio aún no tiene revisión
    for p in premios.de_rifa(db, rifa.id):
        suya = ultima(db, Area.PAPELES, str(p.id))
        if p.estado == EstadoPremio.APROBADO:
            colores.append(Color.VERDE)
        else:
            revisado = suya is not None and suya.color
            colores.append(Color(suya.color) if revisado else Color.AMARILLO)
            por_ver |= (
                {c["clave"] for c in suya.condiciones if c["color"] != Color.VERDE} if revisado else {"sin revisar"}
            )
    papeles = reglas.color_de({"color": c} for c in colores)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    solo_mirar = bool(por_ver) and por_ver <= reglas.SOLO_MIRAR
    return reglas.rifa(db, rifa, perfil, papeles, minimos, solo_mirar), False


def _video(db: Session, r: Revision, minimos: dict[str, Any]) -> tuple[list[reglas.Condicion], bool] | None:
    video = db.get(Video, uuid.UUID(r.objeto_id))
    if video is None or (video.estado != EstadoVideo.EN_REVISION and r.decision_persona is None):
        return None
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    try:
        visto = reconocimiento.analizar(db, video)
    except AnalisisNoDisponible as e:
        if isinstance(e, AnalisisEnCurso) and reloj.ahora() - r.creada_en < ESPERA_RECONOCEDOR:
            raise
        visto = None
    texto = videos.texto_completo(video)
    chequeos = videos.calcular_chequeos(db, rifa, texto, video.ancho, video.alto, video.duracion_segundos)
    primero = not db.scalar(
        select(Video.id)
        .where(Video.rifador_id == video.rifador_id, Video.id != video.id, Video.publicado_en.is_not(None))
        .limit(1)
    )
    condiciones = reglas.video(
        db, rifa, video.rifador_id, chequeos, visto, primero, reportes_de(db, video.codigo), minimos
    )
    return condiciones, visto is None


def _foto(db: Session, r: Revision, minimos: dict[str, Any]) -> tuple[list[reglas.Condicion], bool] | None:
    from app.modulos.social_mensajes import fotos
    from app.modulos.social_mensajes.modelos import EstadoFoto, Foto

    f = db.get(Foto, uuid.UUID(r.objeto_id))
    if f is None or (f.estado != EstadoFoto.EN_REVISION and r.decision_persona is None):
        return None
    try:
        vista = fotos.analizar(db, f)
    except AnalisisNoDisponible:
        vista = None
    return reglas.foto(db, f.usuario_id, vista, minimos), vista is None


def reportes_de(db: Session, video_codigo: str) -> int:
    from app.modulos.social_mensajes.modelos import Reporte

    return (
        db.scalar(
            select(func.count(func.distinct(Reporte.reportante_id))).where(
                Reporte.objeto_tipo == "video", Reporte.objeto_id == video_codigo
            )
        )
        or 0
    )


_EVALUAR = {Area.PAPELES: _papeles, Area.RIFAS: _rifa, Area.VIDEOS: _video, Area.FOTOS: _foto}


def _aprobar(db: Session, r: Revision) -> bool:
    """Aprueba lo verde. False si alguien del equipo ya lo está mirando o si cambió entre tanto."""
    if r.area == Area.VIDEOS:
        return videos.aprobar_por_sistema(db, uuid.UUID(r.objeto_id))
    if r.area == Area.FOTOS:
        from app.modulos.social_mensajes import fotos

        return fotos.aprobar_por_sistema(db, uuid.UUID(r.objeto_id))
    premio = db.get(PremioRifa, uuid.UUID(r.objeto_id))
    assert premio is not None
    rifa = db.get(Rifa, premio.rifa_id, with_for_update=True, populate_existing=True)
    db.refresh(premio)
    if rifa is None or rifa.estado != EstadoRifa.EN_REVISION or premio.estado != EstadoPremio.POR_REVISAR:
        return False
    premios.aprobar(premio, None)
    datos = {"premio_id": str(premio.id), "premio": premio.nombre, "revision": r.codigo}
    auditoria.registrar(db, "rifa.premio_aprobado", "rifa", rifa.codigo, None, datos)
    return True


def concluir(
    db: Session, r: Revision, condiciones: list[reglas.Condicion], minimos: dict[str, Any], sin_analisis: bool = False
) -> None:
    """Deja el color, la versión de las reglas y lo que se hizo; lo anota en la bitácora y publica el evento."""
    antes = (r.color, r.accion)
    ahora = reloj.ahora()
    if sin_analisis:
        condiciones = [
            *condiciones,
            reglas.siempre_persona(
                "analisis", "El análisis respondió", "El análisis no respondió: lo ve una persona mientras vuelve."
            ),
        ]
    r.condiciones = condiciones
    r.minimos = minimos
    r.version_reglas = parametros.version(minimos)
    r.color = str(reglas.color_de(condiciones))
    r.sin_analisis = sin_analisis
    r.revisada_en = ahora
    r.modo = parametros.modo(db, r.area)
    if r.modo != Modo.ENCENDIDA or r.decision_persona is not None:
        r.accion = Accion.SOLO_ANOTADA
    elif r.color == Color.ROJO:
        r.accion = Accion.FRENADA
    elif r.color == Color.AMARILLO:
        r.accion = Accion.A_UNA_PERSONA
    elif r.area == Area.RIFAS:
        r.accion = Accion.LISTA_PARA_APROBAR
    elif r.area == Area.IDENTIDAD or _aprobar(db, r):  # la identidad la aprueba quien la pidió
        r.accion = Accion.APROBADA_SOLA
    else:
        r.accion = Accion.A_UNA_PERSONA
    db.flush()
    if antes == (r.color, r.accion):
        return
    razones = [c["clave"] for c in condiciones if c["color"] != Color.VERDE]
    datos = {
        "area": r.area,
        "objeto": r.objeto_codigo,
        "color": r.color,
        "razones": razones,
        "version_reglas": r.version_reglas,
        "modo": str(r.modo),
    }
    auditoria.registrar(db, f"revision.{r.accion}", "revision_automatica", r.codigo, None, datos)
    eventos.publicar(
        db,
        "revision.terminada",
        {
            **datos,
            "revision_codigo": r.codigo,
            "accion": str(r.accion),
            "objeto_id": r.objeto_id,
            "rifador_id": str(r.rifador_id),
        },
    )


def _revisar(db: Session, r: Revision) -> None:
    r.reintentar_en = None
    minimos = parametros.minimos(db, r.area)
    try:
        resultado = _EVALUAR[Area(r.area)](db, r, minimos)
    except AnalisisEnCurso:
        r.reintentar_en = reloj.ahora() + timedelta(minutes=int(parametros.leer(db, "rev_reintento_minutos")))
        return
    r.intentos += 1
    if resultado is None:
        if r.color is None:
            r.accion = Accion.DESCARTADA
        return
    condiciones, sin_analisis = resultado
    concluir(db, r, condiciones, minimos, sin_analisis)
    ahora = reloj.ahora()
    if sin_analisis and r.decision_persona is None and ahora - r.creada_en < timedelta(hours=HORAS_REINTENTO):
        r.reintentar_en = ahora + timedelta(minutes=int(parametros.leer(db, "rev_reintento_minutos")))


def _siguiente(db: Session, saltar: set[uuid.UUID]) -> Revision | None:
    q = select(Revision).where(Revision.reintentar_en <= reloj.ahora())
    if saltar:
        q = q.where(Revision.id.not_in(saltar))
    return db.scalar(q.order_by(_ORDEN, Revision.creada_en, Revision.codigo).limit(1).with_for_update(skip_locked=True))


def procesar(db: Session, maximo: int = 50) -> int:
    """Trabajo «Revisión automática»: un caso por transacción. Si algo falla, el caso queda para una persona."""
    vistos: set[uuid.UUID] = set()
    while len(vistos) < maximo:
        r = _siguiente(db, vistos)
        if r is None:
            break
        ident = r.id
        vistos.add(ident)
        try:
            _revisar(db, r)
            db.commit()
        except Exception:
            db.rollback()
            log.exception("revision_fallida", revision=str(ident))
            r = db.get(Revision, ident, with_for_update=True)
            assert r is not None
            r.intentos += 1
            r.reintentar_en = None
            error = reglas.siempre_persona("error", "La revisión terminó", "La revisión falló: lo ve una persona.")
            concluir(db, r, [error], parametros.minimos(db, r.area))
            db.commit()
    db.rollback()
    return len(vistos)


def reintentar(db: Session, area: Area) -> int:
    """«Intentar ahora»: adelanta los casos del área que esperan al análisis."""
    n = db.execute(
        update(Revision)
        .where(Revision.area == area, Revision.reintentar_en.is_not(None))
        .values(reintentar_en=reloj.ahora())
    ).rowcount
    db.commit()
    return n


def nombre_de(u: Usuario | None) -> str | None:
    return (f"{u.nombres or ''} {u.apellidos or ''}".strip() or u.codigo) if u else None
