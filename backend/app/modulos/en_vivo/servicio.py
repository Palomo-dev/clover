"""El en vivo de un rifador, de principio a fin.

- Sale solo quien tiene la identidad verificada, en una rifa suya que esté en venta. Un corte de Clover lo impide hasta
  que otra persona lo revise.
- Lo de afuera (sala, señal, transmisión) se llama sin tener la base bloqueada, y se vuelve a mirar el estado al anotar.
- «Reconectando»: el navegador del rifador avisa cada pocos segundos; si deja de avisar, se le espera un rato y se
  cierra. El video nunca decide nada: ni el sorteo ni la compra dependen de él.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import delete, exists, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.avisos import difusiones
from app.modulos.boletos.modelos import Boleto
from app.modulos.en_vivo import comun, estudio, multitud
from app.modulos.en_vivo.modelos import (
    ABIERTOS,
    MAQUINA_VIVO,
    SALIO,
    Callado,
    Comentario,
    EnVivo,
    EstadoVivo,
    Fin,
    MeGusta,
    Presencia,
    Recordatorio,
)
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.catalogo_publico import ESTADOS_PUBLICOS
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido.modelos import Seguimiento
from app.modulos.social_mensajes import filtro, sanciones
from app.modulos.transparencia.adaptadores import ErrorAdaptador

log = structlog.get_logger("clover.en_vivo")

SIN_AVISAR = timedelta(seconds=20)  # sin noticias del rifador en este rato: «Reconectando»
PRUEBA_MAXIMA = timedelta(minutes=10)
GRACIA_PROGRAMADO = timedelta(minutes=30)
SALIENDO = timedelta(seconds=40)  # lo que vale la marca; `estudio.TOPE_CUIDAR` es menos
LARGO = 200


# ---- buscar ------------------------------------------------------------------------------------------------------


def rifa_de(db: Session, rifador: Usuario, codigo: str) -> Rifa:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo.strip().upper(), Rifa.rifador_id == rifador.id))
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def abierto(db: Session, rifa_id: uuid.UUID, bloquear: bool = False) -> EnVivo | None:
    q = select(EnVivo).where(EnVivo.rifa_id == rifa_id, EnVivo.estado.in_(ABIERTOS))
    if bloquear:
        q = q.with_for_update().execution_options(populate_existing=True)
    return db.scalar(q)


def _exigir(db: Session, rifa: Rifa, *estados: EstadoVivo) -> EnVivo:
    ev = abierto(db, rifa.id, bloquear=True)
    if ev is None or ev.estado not in estados:
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya no está abierto.")
    return ev


def al_aire(db: Session, rifa_id: uuid.UUID) -> EnVivo:
    ev = db.scalar(select(EnVivo).where(EnVivo.rifa_id == rifa_id, EnVivo.estado == EstadoVivo.EN_VIVO))
    if ev is None:
        raise Conflicto("EN_VIVO_CERRADO", "El en vivo ya terminó.")
    return ev


def al_aire_con(db: Session, codigo: str) -> EnVivo | None:
    """El que está al aire con una rifa que se ve en público, en una sola consulta."""
    return db.scalar(
        select(EnVivo)
        .join(Rifa, Rifa.id == EnVivo.rifa_id)
        .where(
            Rifa.codigo == codigo.strip().upper(),
            Rifa.estado.in_(ESTADOS_PUBLICOS),
            EnVivo.estado == EstadoVivo.EN_VIVO,
        )
    )


def reconectando(ev: EnVivo) -> bool:
    return ev.estado == EstadoVivo.EN_VIVO and (ev.senal_en or ev.inicio_en or reloj.ahora()) < (
        reloj.ahora() - SIN_AVISAR
    )


def por_que_no(db: Session, rifador: Usuario, rifa: Rifa) -> tuple[str, str] | None:
    """Por qué no puede salir en vivo con esta rifa: (código, texto). `None`: sí puede."""
    perfil = db.get(PerfilRifador, rifador.id)
    if perfil is None or not perfil.verificado:
        return "IDENTIDAD_SIN_VERIFICAR", "Para salir en vivo primero verifica tu identidad."
    if rifa.estado != EstadoRifa.EN_VENTA:
        return "RIFA_NO_EN_VENTA", "Puedes salir en vivo mientras tu rifa está en venta."
    efecto = sanciones.efecto(db, rifador.id)
    if efecto is not None and efecto.impide_escribir:
        return "CUENTA_SUSPENDIDA", "Tu cuenta está suspendida. Por ahora no puedes salir en vivo."
    cortado = db.scalar(
        select(EnVivo.id)
        .where(EnVivo.rifador_id == rifador.id, EnVivo.estado == EstadoVivo.CORTADO, EnVivo.levantado_en.is_(None))
        .limit(1)
    )
    if cortado:
        return (
            "EN_VIVO_CORTADO",
            "Clover cerró tu último en vivo. Escríbenos por soporte para que otra persona lo revise.",
        )
    otro = db.scalar(
        select(Rifa.nombre_premio)
        .join(EnVivo, EnVivo.rifa_id == Rifa.id)
        .where(EnVivo.rifador_id == rifador.id, EnVivo.estado == EstadoVivo.EN_VIVO, EnVivo.rifa_id != rifa.id)
        .limit(1)
    )
    if otro:
        return "YA_ESTAS_EN_VIVO", "Ya estás en vivo con otra rifa. Termina ese primero."
    return None


def _exigir_que_pueda(db: Session, rifador: Usuario, rifa: Rifa) -> None:
    if causa := por_que_no(db, rifador, rifa):
        raise ErrorClover(causa[0], causa[1], 409)


def _no_disponible(e: Exception, donde: str) -> ErrorClover:
    log.warning("en_vivo_fallo", donde=donde, motivo=str(e))
    return ErrorClover("VIDEO_NO_DISPONIBLE", "El servicio de video no respondió. Inténtalo de nuevo.", 503)


def _anotar(db: Session, accion: str, rifa: Rifa, actor: Usuario | None, datos: dict[str, Any] | None = None) -> None:
    auditoria.registrar(db, f"en_vivo.{accion}", "rifa", rifa.codigo, actor, datos or {})


# ---- programar ---------------------------------------------------------------------------------------------------


def programar(db: Session, rifador: Usuario, codigo: str, para: datetime) -> Rifa:
    rifa = rifa_de(db, rifador, codigo)
    _exigir_que_pueda(db, rifador, rifa)
    ahora = reloj.ahora()
    if para < ahora + timedelta(minutes=comun.parametro(db, "vivo_minutos_aviso") + 5):
        raise ErrorClover("HORA_MUY_PRONTO", "Elige una hora con al menos 15 minutos de anticipación.", 422)
    if para > ahora + timedelta(days=comun.parametro(db, "vivo_dias_programar")):
        raise ErrorClover("FECHA_MUY_LEJOS", "Elige un día de los próximos 30 días.", 422)
    if rifa.cierre_ventas_en and para >= rifa.cierre_ventas_en:
        raise ErrorClover("DESPUES_DEL_CIERRE", "A esa hora ya habrán cerrado las ventas de tu rifa.", 422)
    ev = abierto(db, rifa.id, bloquear=True)
    if ev is not None and ev.estado != EstadoVivo.PROGRAMADO:
        raise Conflicto("EN_VIVO_ABIERTO", "Ya estás saliendo en vivo con esta rifa.")
    if ev is None:
        ev = EnVivo(rifa_id=rifa.id, rifador_id=rifador.id, estado=EstadoVivo.PROGRAMADO)
        db.add(ev)
    if ev.programado_para == para:
        return rifa
    ev.programado_para = para
    db.flush()
    _difundir(db, "en_vivo_programado", ev, f"{ev.id}:{int(para.timestamp())}")
    _anotar(db, "programado", rifa, rifador, {"para": para.isoformat()})
    db.commit()
    return rifa


def cancelar(db: Session, rifador: Usuario, codigo: str) -> Rifa:
    """Quita el programado, o sale de la prueba sin haber salido al aire."""
    rifa = rifa_de(db, rifador, codigo)
    ev = _exigir(db, rifa, EstadoVivo.PROGRAMADO, EstadoVivo.EN_PRUEBA)
    vuelve = ev.estado == EstadoVivo.EN_PRUEBA and ev.programado_para and ev.programado_para > reloj.ahora()
    datos = dict(ev.estudio)
    _cambiar(ev, EstadoVivo.PROGRAMADO if vuelve else EstadoVivo.CANCELADO)
    ev.estudio, ev.prueba_en = {}, None
    _anotar(db, "cancelado", rifa, rifador)
    db.commit()
    _cerrar_afuera(datos)
    return rifa


def _difundir(db: Session, tipo: str, ev: EnVivo, clave: str) -> None:
    difusiones.abrir(
        db,
        f"{tipo}:{clave}",
        tipo,
        {
            "rifador_id": str(ev.rifador_id),
            "rifa_id": str(ev.rifa_id),
            "en_vivo_id": str(ev.id),
            "para": ev.programado_para.isoformat() if ev.programado_para else None,
        },
    )


def _cambiar(ev: EnVivo, hacia: EstadoVivo) -> None:
    MAQUINA_VIVO.validar(EstadoVivo(ev.estado), hacia)
    ev.estado = hacia


def _cerrar_afuera(datos: dict[str, Any], cortar: bool = False) -> bool:
    """`cortar`: además, los enlaces que ya tenía la gente dejan de abrir."""
    try:
        if datos:
            (estudio.actual().cortar if cortar else estudio.actual().cerrar)(datos)
        return True
    except ErrorAdaptador as e:
        log.warning("en_vivo_fallo", donde="cerrar", motivo=str(e))
        return False


# ---- salir -------------------------------------------------------------------------------------------------------


def preparar(db: Session, rifador: Usuario, codigo: str) -> dict[str, str]:
    """La prueba: abre la sala y da el permiso para entrar con la cámara. Todavía nadie más lo ve. Volver a pedirlo
    (recargó la página, o se le cayó internet) da otro permiso para la misma sala."""
    rifa = rifa_de(db, rifador, codigo)
    ev = abierto(db, rifa.id)
    if ev is None or ev.estado != EstadoVivo.EN_VIVO:
        _exigir_que_pueda(db, rifador, rifa)
    datos = dict(ev.estudio) if ev is not None else {}
    db.commit()
    if ev is not None and datos.get("sala"):
        datos = _volver_a_la_sala(db, ev.id, datos)
    else:
        try:
            datos = estudio.actual().abrir()
        except ErrorAdaptador as e:
            raise _no_disponible(e, "abrir") from e
        datos = _empezar_prueba(db, rifador, rifa.id, datos)
    return estudio.actual().permiso(datos, f"r-{uuid.uuid4().hex[:12]}")


def _empezar_prueba(db: Session, rifador: Usuario, rifa_id: uuid.UUID, datos: dict[str, Any]) -> dict[str, Any]:
    ahora = reloj.ahora()
    db.execute(select(Rifa.id).where(Rifa.id == rifa_id).with_for_update())  # dos pestañas a la vez: gana la primera
    ev = abierto(db, rifa_id, bloquear=True)
    if ev is not None and ev.estudio.get("sala"):
        otros = dict(ev.estudio)
        db.commit()
        _cerrar_afuera(datos)
        return otros
    if ev is None:
        ev = EnVivo(rifa_id=rifa_id, rifador_id=rifador.id, estado=EstadoVivo.EN_PRUEBA)
        db.add(ev)
    else:
        _cambiar(ev, EstadoVivo.EN_PRUEBA)
    ev.prueba_en, ev.senal_en, ev.estudio = ahora, ahora, datos
    db.commit()
    return datos


def _volver_a_la_sala(db: Session, ev_id: uuid.UUID, datos: dict[str, Any]) -> dict[str, Any]:
    """La misma sala, o la de repuesto si esa ya no sirve. Si estaba al aire, la mezcla empieza allá de una vez."""
    if saliendo(datos):
        return datos
    try:
        cambio = estudio.actual().volver(datos)
    except ErrorAdaptador as e:
        raise _no_disponible(e, "volver") from e
    if not cambio:
        return datos
    otra = "sala" in cambio
    marca = _marca()
    if otra and datos.get("senal"):
        cambio |= {"saliendo": marca, "llega": False}  # nadie más empieza otra mezcla mientras tanto
    nuevos = adoptar(db, ev_id, datos, cambio)
    if otra and datos.get("senal") and nuevos["sala"] == cambio["sala"]:
        try:
            otros = estudio.actual().cuidar(nuevos)
        except ErrorAdaptador as e:
            log.warning("en_vivo_fallo", donde="cuidar", motivo=str(e))
            otros = {}  # la empieza el próximo latido
        nuevos = adoptar(db, ev_id, nuevos, otros, marca)
    return nuevos


def _marca() -> str:
    """Quién está hablando afuera por ese en vivo, y desde cuándo: la hora y un nombre al azar."""
    return f"{reloj.ahora().isoformat()} {uuid.uuid4().hex}"


def saliendo(datos: dict[str, Any]) -> bool:
    desde = str(datos.get("saliendo") or "").split(" ")[0]
    return bool(desde) and datetime.fromisoformat(desde) > reloj.ahora() - SALIENDO


def _sobrante(vistos: dict[str, Any], cambio: dict[str, Any], actuales: dict[str, Any]) -> dict[str, Any]:
    """Lo que se prendió afuera y el en vivo no está usando."""

    def nuevo(k: str, de: Any = lambda d: d) -> Any:
        v = de(cambio).get(k)
        return v if v and v not in (de(vistos).get(k), de(actuales).get(k)) else None

    conocidas = {*vistos.get("propias", []), *actuales.get("propias", [])}
    mezcla = nuevo("mezcla", lambda d: d.get("propio") or {})
    sobra = {k: nuevo(k) for k in ("sala", "transmision", "senal")}
    sobra["propias"] = [p for p in cambio.get("propias", []) if p not in conocidas]
    sobra["propio"] = {"mezcla": mezcla} if mezcla else None
    sobra = {k: v for k, v in sobra.items() if v}
    if sobra:
        sobra |= {k: v for k, v in (("donde", cambio.get("donde") or vistos.get("donde")),) if v}
    if "senal" in sobra:
        sobra["ver"] = cambio["ver"]
    return sobra


def adoptar(
    db: Session, ev_id: uuid.UUID, vistos: dict[str, Any], cambio: dict[str, Any], marca: str = ""
) -> dict[str, Any]:
    """Anota lo que cambió afuera, si el en vivo sigue abierto, en la sala que se miró y con la marca de quien fue. Si
    no, apaga lo que sobró; si ya lo habían cortado, eso también queda cortado. Con `marca`, la suelta."""
    ev = db.get_one(EnVivo, ev_id, with_for_update={"key_share": True}, populate_existing=True)
    estado, actuales = ev.estado, dict(ev.estudio)
    abierto_ = estado in (EstadoVivo.EN_PRUEBA, EstadoVivo.EN_VIVO)
    if abierto_ and actuales.get("sala") == vistos.get("sala") and marca in ("", actuales.get("saliendo")):
        nuevos = {**actuales, **cambio} | ({"saliendo": None} if marca else {})
        ev.estudio = {k: v for k, v in nuevos.items() if v is not None}
        db.commit()
        return dict(ev.estudio)
    sobra = _sobrante(vistos, cambio, actuales)
    if sobra and actuales.get("senal"):
        # Queda anotado antes de intentarlo: si no responde, lo apaga el trabajo, o el cierre si sigue abierto.
        juntos = {**actuales, "propias": [*actuales.get("propias", []), *sobra.get("propias", [])]}
        ev.estudio = {k: v for k, v in juntos.items() if k != "cerrado" and (v or k != "propias")}
    anotado = dict(ev.estudio)
    db.commit()
    if _cerrar_afuera(sobra, cortar=estado == EstadoVivo.CORTADO) and actuales.get("cerrado"):
        _anotar_cerrado(db, ev_id, anotado)
    if not abierto_:
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya no está abierto.")
    return actuales


def salir(db: Session, rifador: Usuario, codigo: str, avisar: bool) -> Rifa:
    rifa = rifa_de(db, rifador, codigo)
    _exigir_que_pueda(db, rifador, rifa)
    ev = _exigir(db, rifa, EstadoVivo.EN_PRUEBA)
    datos = dict(ev.estudio)
    if saliendo(datos):
        raise Conflicto("EN_VIVO_SALIENDO", "Ya estás saliendo en vivo. Espera unos segundos.")
    marca = _marca()
    ev.estudio = {**datos, "saliendo": marca}
    ev_id, minutos = ev.id, comun.parametro(db, "vivo_minutos_maximo")
    db.commit()
    try:
        nuevos = estudio.actual().salir(datos, minutos)
    except ErrorAdaptador as e:
        ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
        if ev.estudio.get("saliendo") == marca:
            ev.estudio = {k: v for k, v in ev.estudio.items() if k != "saliendo"}
        db.commit()
        raise _no_disponible(e, "salir") from e
    ev = db.get_one(EnVivo, ev_id, with_for_update=True, populate_existing=True)
    if ev.estado != EstadoVivo.EN_PRUEBA or ev.estudio.get("saliendo") != marca:  # lo canceló, o ya salió por otro lado
        actuales = dict(ev.estudio)
        db.commit()
        _cerrar_afuera(_sobrante(datos, nuevos, actuales) if actuales.get("sala") else nuevos)
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya no está abierto.")
    _cambiar(ev, EstadoVivo.EN_VIVO)
    ev.estudio, ev.inicio_en, ev.senal_en, ev.avisar = nuevos, reloj.ahora(), reloj.ahora(), avisar
    if avisar:
        dia = reloj.en_zona(ev.inicio_en).date().isoformat()  # type: ignore[union-attr]
        _difundir(db, "en_vivo_ahora", ev, f"{rifador.id}:{dia}")  # si sale varias veces, avisa una al día
    multitud.empezar(db, ev)
    _anotar(db, "al_aire", rifa, rifador, {"avisar": avisar})
    db.commit()
    return rifa


def latido(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """El navegador del rifador sigue ahí. Le dice cuánto le queda, o que ya se cerró y por qué."""
    rifa = rifa_de(db, rifador, codigo)
    ev = db.scalar(
        select(EnVivo).where(EnVivo.rifa_id == rifa.id).order_by(EnVivo.creado_en.desc()).limit(1).with_for_update()
    )
    if ev is None:
        raise NoEncontrado("Esta rifa no tiene en vivo.", "EN_VIVO_NO_ENCONTRADO")
    if ev.estado in (EstadoVivo.EN_VIVO, EstadoVivo.EN_PRUEBA):
        ev.senal_en = reloj.ahora()
        if ev.estudio.get("entradas"):  # sí logró entrar a la sala
            ev.estudio = {**ev.estudio, "entradas": 0}
    queda = None
    if ev.estado == EstadoVivo.EN_VIVO and ev.inicio_en:
        fin = ev.inicio_en + timedelta(minutes=comun.parametro(db, "vivo_minutos_maximo"))
        queda = max(0, int((fin - reloj.ahora()).total_seconds()))
    dicho = {"estado": ev.estado, "fin_motivo": ev.fin_motivo, "segundos_restantes": queda}
    falta_video = ev.estado == EstadoVivo.EN_VIVO and estudio.falta_video(ev.estudio)
    db.commit()
    if falta_video:
        mirar_video(db, ev.id)
    return dicho


def mirar_video(db: Session, ev_id: uuid.UUID) -> None:
    """¿Está saliendo el video? Si no, lo vuelve a empezar. De a uno, y sin nada bloqueado mientras responden."""
    ev = db.get_one(EnVivo, ev_id, with_for_update={"key_share": True}, populate_existing=True)
    datos = dict(ev.estudio)
    mirar = datos.get("transmision") or datos.get("senal")
    if not mirar or ev.estado != EstadoVivo.EN_VIVO or reconectando(ev) or saliendo(datos):
        db.commit()
        return
    marca = _marca()
    ev.estudio = {**datos, "saliendo": marca}
    db.commit()
    cambio: dict[str, Any] = {}
    try:
        cambio = estudio.actual().cuidar(datos)
    except ErrorAdaptador as e:
        log.warning("en_vivo_fallo", donde="cuidar", motivo=str(e))
    try:
        adoptar(db, ev_id, datos, cambio, marca)
    except Conflicto:
        return  # se cerró mientras se miraba


# ---- terminar ----------------------------------------------------------------------------------------------------


def terminar(db: Session, rifador: Usuario, codigo: str) -> EnVivo:
    rifa = rifa_de(db, rifador, codigo)
    ev = _exigir(db, rifa, EstadoVivo.EN_VIVO)
    return cerrar(db, ev, rifa, Fin.RIFADOR, rifador)


def cerrar(db: Session, ev: EnVivo, rifa: Rifa, motivo: Fin, actor: Usuario | None) -> EnVivo:
    """`ev` viene bloqueado. Guarda cómo le fue y, ya con eso anotado, apaga el video."""
    _cambiar(ev, EstadoVivo.CORTADO if motivo == Fin.CLOVER else EstadoVivo.TERMINADO)
    ev.fin_en, ev.fin_motivo = reloj.ahora(), motivo
    ev.resumen = resumir(db, ev)
    ev.grabacion = {"estado": "procesando"}
    ev.grabacion_hasta = (ev.fin_en + timedelta(days=comun.parametro(db, "vivo_dias_grabacion"))).date()
    db.execute(delete(Presencia).where(Presencia.en_vivo_id == ev.id))
    _anotar(db, "cortado" if motivo == Fin.CLOVER else "terminado", rifa, actor, {"motivo": ev.corte_motivo or motivo})
    db.commit()
    vistos = dict(ev.estudio)
    if _cerrar_afuera(vistos, cortar=motivo == Fin.CLOVER):
        _anotar_cerrado(db, ev.id, vistos)
    return ev


def _anotar_cerrado(db: Session, ev_id: uuid.UUID, vistos: dict[str, Any]) -> None:
    """Solo si no apareció otra señal mientras se apagaba: si apareció, el trabajo vuelve a pasar."""
    ev = db.get_one(EnVivo, ev_id, with_for_update={"key_share": True}, populate_existing=True)
    if ev.estudio == vistos:
        ev.estudio = {**vistos, "cerrado": True}
    db.commit()


def resumir(db: Session, ev: EnVivo) -> dict[str, Any]:
    desde, hasta = ev.inicio_en, ev.fin_en or reloj.ahora()
    vendidos = db.scalar(
        select(func.count()).where(
            Boleto.rifa_id == ev.rifa_id, Boleto.estado != "anulado", Boleto.emitido_en.between(desde, hasta)
        )
    )
    nuevos = db.scalar(
        select(func.count()).where(Seguimiento.seguido_id == ev.rifador_id, Seguimiento.creado_en.between(desde, hasta))
    )
    respondidas = select(Comentario.responde_a).where(
        Comentario.en_vivo_id == ev.id, Comentario.responde_a.is_not(None), Comentario.del_rifador.is_(True)
    )
    sin_responder = db.scalar(
        select(func.count()).where(
            Comentario.en_vivo_id == ev.id,
            Comentario.del_rifador.is_(False),
            Comentario.de_clover.is_(False),
            Comentario.quitado_en.is_(None),
            Comentario.texto.contains("?"),
            Comentario.id.not_in(respondidas),
        )
    )
    return {
        "boletos": vendidos or 0,
        "seguidores_nuevos": nuevos or 0,
        "personas": multitud.personas(db, ev),
        "pico": max(ev.pico, multitud.conectados(db, ev)),
        "me_gusta": me_gusta(db, ev),
        "preguntas_sin_responder": sin_responder or 0,
        "segundos": int((hasta - desde).total_seconds()) if desde else 0,
    }


def me_gusta(db: Session, ev: EnVivo) -> int:
    return int(db.scalar(select(func.count()).where(MeGusta.en_vivo_id == ev.id)) or 0)


# ---- comentarios -------------------------------------------------------------------------------------------------


def _limpiar(texto: str) -> str:
    limpio = " ".join("".join(c for c in texto if c.isprintable() or c.isspace()).split())
    if not limpio:
        raise ErrorClover("COMENTARIO_VACIO", "Escribe un comentario.", 422)
    if len(limpio) > LARGO:
        raise ErrorClover("COMENTARIO_LARGO", "Escribe máximo 200 caracteres.", 422)
    if filtro.detectar(limpio) or filtro.lleva_a_otro_sitio(limpio):
        raise ErrorClover(
            "COMENTARIO_CON_CONTACTO",
            "Quita el teléfono, la cuenta o el enlace. En el en vivo no se comparten datos de contacto ni de pago.",
            422,
        )
    return limpio


def comentar(db: Session, ev: EnVivo, autor: Usuario, texto: str, responde_a: int | None = None) -> Comentario:
    limpio, del_rifador = _limpiar(texto), autor.id == ev.rifador_id
    if not del_rifador:
        sanciones.exigir_puede_escribir(db, autor)
        if _bloqueado(db, ev.rifador_id, autor.id):  # si la callaron se mira al guardar, abajo
            raise _no_puede_comentar()
        responde_a = None
    elif responde_a is not None:
        _comentario(db, ev, responde_a)
    c = Comentario(
        en_vivo_id=ev.id,
        autor_id=autor.id,
        del_rifador=del_rifador,
        texto=limpio,
        responde_a=responde_a,
        en=reloj.ahora(),
    )
    db.add(c)
    if del_rifador:
        multitud.cambio(db, ev.id)
    else:
        # Guardarlo espera a `callar`, que tiene tomado el en vivo: si la callaron en el camino, aquí ya se sabe.
        db.flush()
        if db.scalar(select(exists().where(Callado.en_vivo_id == ev.id, Callado.usuario_id == autor.id))):
            db.rollback()
            raise _no_puede_comentar()
    db.commit()
    return c


def _no_puede_comentar() -> ErrorClover:
    return ErrorClover("NO_PUEDES_COMENTAR", "No puedes comentar en este en vivo. Puedes seguir viéndolo.", 403)


def comentar_como_clover(db: Session, ev: EnVivo, actor: Usuario, texto: str) -> Comentario:
    """Sale con el nombre de Clover; quién lo escribió queda en la bitácora."""
    c = Comentario(en_vivo_id=ev.id, autor_id=actor.id, de_clover=True, texto=_limpiar(texto), en=reloj.ahora())
    db.add(c)
    _anotar(db, "clover_comento", db.get_one(Rifa, ev.rifa_id), actor, {"texto": c.texto})
    multitud.cambio(db, ev.id)
    db.commit()
    return c


def _bloqueado(db: Session, rifador_id: uuid.UUID, persona_id: uuid.UUID) -> bool:
    from app.core import proveedores

    return bool(proveedores.obtener("relaciones").esta_bloqueado(db, rifador_id, persona_id))


def _comentario(db: Session, ev: EnVivo, comentario_id: int) -> Comentario:
    c = db.get(Comentario, comentario_id)
    if c is None or c.en_vivo_id != ev.id or c.quitado_en is not None:
        raise NoEncontrado("Ese comentario ya no está.", "COMENTARIO_NO_ENCONTRADO")
    return c


def fijar(db: Session, rifador: Usuario, codigo: str, comentario_id: int | None) -> EnVivo:
    ev = _exigir(db, rifa_de(db, rifador, codigo), EstadoVivo.EN_VIVO)
    ev.fijado_id = _comentario(db, ev, comentario_id).id if comentario_id is not None else None
    multitud.cambio(db, ev.id)
    db.commit()
    return ev


def quitar(db: Session, ev: EnVivo, quien: Usuario, comentario_id: int) -> None:
    """Lo quita el rifador, o quien lo escribió."""
    c = _comentario(db, ev, comentario_id)
    if c.de_clover or quien.id not in (ev.rifador_id, c.autor_id):
        raise NoEncontrado("Ese comentario ya no está.", "COMENTARIO_NO_ENCONTRADO")
    c.quitado_en, c.quitado_por = reloj.ahora(), quien.id
    if ev.fijado_id == c.id:
        ev.fijado_id = None
    multitud.cambio(db, ev.id)
    db.commit()


def callar(db: Session, rifador: Usuario, codigo: str, comentario_id: int) -> EnVivo:
    """Quien escribió ese comentario no puede escribir más en este en vivo, y lo suyo se quita."""
    rifa = rifa_de(db, rifador, codigo)
    ev = _exigir(db, rifa, EstadoVivo.EN_VIVO)
    c = _comentario(db, ev, comentario_id)
    autor = c.autor_id
    if autor == rifador.id or c.de_clover:
        raise ErrorClover("ES_TU_COMENTARIO", "Ese comentario es tuyo o de Clover.", 422)
    ahora = reloj.ahora()
    db.execute(insert(Callado).values(en_vivo_id=ev.id, usuario_id=autor, en=ahora).on_conflict_do_nothing())
    suyos = select(Comentario).where(
        Comentario.en_vivo_id == ev.id, Comentario.autor_id == autor, Comentario.quitado_en.is_(None)
    )
    for c in db.scalars(suyos):
        c.quitado_en, c.quitado_por = ahora, rifador.id
        if ev.fijado_id == c.id:
            ev.fijado_id = None
    multitud.cambio(db, ev.id)
    db.commit()
    return ev


def mostrar_grabacion(db: Session, rifador: Usuario, codigo: str, si: bool) -> None:
    """El rifador decide si la grabación de su último en vivo queda en la página de la rifa."""
    ev = ultimo_que_salio(db, rifa_de(db, rifador, codigo).id, EstadoVivo.TERMINADO)
    if ev is None:
        raise NoEncontrado("Esta rifa no tiene grabación.", "EN_VIVO_NO_ENCONTRADO")
    ev = db.get_one(EnVivo, ev.id, with_for_update=True, populate_existing=True)
    ev.grabacion = {**(ev.grabacion or {}), "oculta": not si}
    db.commit()


# ---- recordatorio ------------------------------------------------------------------------------------------------


def recordar(db: Session, rifa_id: uuid.UUID, usuario: Usuario, si: bool) -> None:
    ev = db.scalar(select(EnVivo).where(EnVivo.rifa_id == rifa_id, EnVivo.estado == EstadoVivo.PROGRAMADO))
    if ev is None:
        raise Conflicto("EN_VIVO_CERRADO", "Ese en vivo ya no está programado.")
    if si:
        fila = insert(Recordatorio).values(en_vivo_id=ev.id, usuario_id=usuario.id, en=reloj.ahora())
        db.execute(fila.on_conflict_do_nothing())
    else:
        db.execute(delete(Recordatorio).where(Recordatorio.en_vivo_id == ev.id, Recordatorio.usuario_id == usuario.id))
    db.commit()


def ultimo_que_salio(db: Session, rifa_id: uuid.UUID, *estados: EstadoVivo) -> EnVivo | None:
    return db.scalar(
        select(EnVivo)
        .where(EnVivo.rifa_id == rifa_id, EnVivo.estado.in_(estados or SALIO))
        .order_by(EnVivo.inicio_en.desc())
        .limit(1)
    )
