"""Transmisión en vivo del sorteo con número aleatorio (pieza 3, norma §2.2). Transmite Clover (decisión del usuario).

- Estados: programada → en_vivo → finalizada. Señal activa: principal o alterna.
- Si la principal cae `transmision_segundos_conmutacion` segundos, el trabajo `vigilar` pasa SOLA a la alterna
  (evento, bitácora, «Reconectando» en la página y la app). Si caen las dos, se avisa a la autoridad: el sorteo sigue,
  porque el número no sale del video.
- Desde el panel no se puede escribir un número: los avisos en pantalla son de una lista fija.
- Prueba en el canal alterno (§2.2 d) con su lista; portada con imagen, título y descripción (§2.2 f).
- Audiencia del reproductor propio por dispositivo y ubicación (§2.2 g) más el total de cada red.
- Al finalizar, la grabación queda con su huella, que se sella como un boleto.
"""

import uuid
from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import adaptadores, autoridad, comun, presencia, sellado, senales
from app.modulos.transparencia.modelos import (
    ESTADOS_CERRADOS_GNA,
    MAQUINA_TRANSMISION,
    EstadoSenal,
    EstadoSorteoGna,
    EstadoTransmision,
    EventoTransmision,
    MuestraAudiencia,
    SorteoGna,
    TipoHuella,
    Transmision,
)

REDES_NOMBRE = {
    "youtube": "YouTube",
    "facebook": "Facebook",
    "x": "X",
    "twitch": "Twitch",
    "vimeo": "Vimeo",
    "instagram": "Instagram",
    "kick": "Kick",
}

# Evento de caída → señal que cayó.
CAIDAS = {"principal_caida": "principal", "alterna_caida": "alterna"}

LISTA_PRUEBA = {
    "portada": "Imagen nítida y portada con imagen, título y descripción",
    "audio_video": "Audio y video sincronizados",
    "principal_dedicada": "Principal por internet dedicado: velocidad medida",
    "cambio_alterna": "Cambio a la alterna probado",
    "redes_reciben": "Las redes reciben la señal (en privado)",
    "grafico_resultado": "Gráfico del resultado en pantalla, con un número de prueba",
}

AVISOS = {
    "esperando_numero": "Estamos esperando el número",
    "reconectando": "Reconectando",
    "falla_generador": "El servicio de azar no ha respondido: seguimos esperando",
    "reprogramar": "El sorteo se reprogramará: te avisamos la nueva fecha",
    "gracias": "Gracias por acompañarnos",
}


# Un sorteo suspendido, sin armar o ya hecho no sale al aire: la gente vería «En vivo» sin que vaya a salir un número.
SIN_NADA_QUE_TRANSMITIR = ESTADOS_CERRADOS_GNA | {
    EstadoSorteoGna.GANADOR,
    EstadoSorteoGna.REPROGRAMADO,
    EstadoSorteoGna.CANCELADO,
}


def _ref(s: SorteoGna, rifa: Rifa) -> str:
    return f"{rifa.codigo}-{s.intento}"


def de_sorteo(db: Session, s: SorteoGna) -> Transmision | None:
    return db.scalar(select(Transmision).where(Transmision.sorteo_id == s.id))


def asegurar(db: Session, s: SorteoGna) -> Transmision:
    transmisor = adaptadores.transmisor()
    tx = de_sorteo(db, s)
    if tx is not None:
        if tx.estado == EstadoTransmision.PROGRAMADA and tx.proveedor != transmisor.nombre:
            tx.proveedor = transmisor.nombre  # se conectó el servicio real después de programarla
            tx.prueba = None
            tx.destinos = _destinos(tx)
        return tx
    rifa = db.get(Rifa, s.rifa_id)
    assert rifa is not None
    redes = [str(r) for r in comun.parametro(db, "transmision_redes")]
    destinos = [
        {"clave": "pagina", "nombre": "Página pública del sorteo", "tipo": "propio", "estado": "lista"},
        {"clave": "app", "nombre": "App de compradores", "tipo": "propio", "estado": "lista"},
    ] + [{"clave": r, "nombre": f"{REDES_NOMBRE.get(r, r)} · Clover", "tipo": "red", "estado": "lista"} for r in redes]
    portada = {
        "titulo": f"Sorteo: {rifa.nombre_premio}",
        "descripcion": f"{comun.fecha_hora(s.programado_para)} · número aleatorio en vivo",
        "imagen": f"rifa:{rifa.codigo}:portada",
        "lista": True,
    }
    tx = Transmision(
        sorteo_id=s.id,
        rifa_id=s.rifa_id,
        estado=EstadoTransmision.PROGRAMADA,
        proveedor=transmisor.nombre,
        portada=portada,
        destinos=destinos,
    )
    tx.destinos = _destinos(tx)
    db.add(tx)
    db.flush()
    transmisor.preparar(_ref(s, rifa), portada, destinos)
    return tx


def _destinos(tx: Transmision) -> list[dict[str, Any]]:
    limpios = [{**d, "estado": "lista"} for d in tx.destinos]
    if not senales.es_real(tx):
        return limpios
    tx.destinos = limpios
    return senales.destinos(tx)


def redes_de(db: Session, tx: Transmision | None) -> list[str]:
    """Las redes donde sale de verdad: la que está sin conectar no se le promete al rifador."""
    if tx is None:
        return list(comun.parametro(db, "transmision_redes"))
    return [d["clave"] for d in tx.destinos if d.get("tipo") == "red" and d.get("estado") != "sin_conectar"]


def _evento(db: Session, tx: Transmision, tipo: str, detalle: str, actor: Usuario | None = None) -> None:
    db.add(
        EventoTransmision(
            transmision_id=tx.id, en=reloj.ahora(), tipo=tipo, detalle=detalle, actor_id=getattr(actor, "id", None)
        )
    )


def _exigir(db: Session, codigo: str) -> tuple[Rifa, SorteoGna, Transmision]:
    from app.modulos.transparencia import sorteo

    rifa = comun.rifa_por_codigo(db, codigo)
    sorteo.asegurar_sorteo(db, rifa)
    s = sorteo.sorteo_actual(db, rifa.id)
    if s is None:
        raise NoEncontrado("Esta rifa no tiene sorteo con número aleatorio.", "SORTEO_GNA_NO_ENCONTRADO")
    tx = asegurar(db, s)
    tx = db.scalar(select(Transmision).where(Transmision.id == tx.id).with_for_update())
    assert tx is not None
    return rifa, s, tx


def en_vivo(db: Session, codigo: str) -> Transmision | None:
    """La transmisión de la rifa que está al aire con video de verdad."""
    return db.scalar(
        select(Transmision)
        .join(Rifa, Rifa.id == Transmision.rifa_id)
        .where(Rifa.codigo == codigo, Transmision.estado == EstadoTransmision.EN_VIVO, Transmision.proveedor == "mux")
    )


# ============================================================== para la revisión del sorteo


def lista_para_sorteo(db: Session, s: SorteoGna) -> tuple[bool, str]:
    tx = de_sorteo(db, s)
    if tx is None:
        return False, "Falta preparar la transmisión"
    if senales.es_real(tx) and not senales.creadas(tx):
        return False, "Falta crear las señales de video"
    redes = [d for d in tx.destinos if d.get("tipo") == "red" and d.get("estado") != "sin_conectar"]
    minimo = int(comun.parametro(db, "transmision_redes_minimo"))
    if len(redes) < minimo:
        return False, f"Se necesitan al menos {minimo} redes a la vez (§2.2 e)"
    if not (tx.prueba and tx.prueba.get("hecha")):
        return False, "Falta la prueba en el canal alterno (§2.2 d)"
    if EstadoSenal.CAIDA in (tx.principal, tx.alterna):
        return False, "Una de las señales está caída"
    return True, f"principal y alterna listas · {texto_prueba(tx)}"


def texto_prueba(tx: Transmision | None) -> str | None:
    if tx is None or not tx.prueba or not tx.prueba.get("hecha_en"):
        return None
    return f"prueba {tx.prueba.get('hecha_hora')} · canal alterno · " + (
        "sin fallas" if tx.prueba.get("hecha") else "con pendientes"
    )


# ============================================================== acciones del panel


def guardar_prueba(
    db: Session, codigo: str, items: dict[str, bool], notas: str | None, actor: Usuario
) -> dict[str, Any]:
    rifa, s, tx = _exigir(db, codigo)
    if tx.estado != EstadoTransmision.PROGRAMADA:
        raise ErrorClover("TRANSMISION_YA_EMPEZO", "La prueba se hace antes de salir al aire.", 409)
    desconocidos = set(items) - set(LISTA_PRUEBA)
    if desconocidos:
        raise ErrorClover("PRUEBA_INVALIDA", f"Puntos desconocidos: {', '.join(sorted(desconocidos))}.", 422)
    ahora = reloj.ahora()
    marcados = {k: bool(items.get(k, False)) for k in LISTA_PRUEBA}
    if all(marcados.values()) and senales.es_real(tx) and (faltan := senales.sin_probar(tx)):
        raise ErrorClover(
            "SENAL_SIN_PROBAR",
            f"Todavía no ha llegado video por la señal {' ni por la '.join(faltan)}. Transmite un momento y vuelve a "
            "guardar.",
            409,
        )
    tx.prueba = {
        "items": [{"clave": k, "que": LISTA_PRUEBA[k], "ok": v} for k, v in marcados.items()],
        "hecha": all(marcados.values()),
        "notas": (notas or "").strip() or None,
        "hecha_en": comun.iso(ahora),
        "hecha_hora": comun.hora_seg(ahora)[:5],
        "hecha_por": str(actor.id),
        "canal": "alterno (de prueba, nadie lo ve; queda grabado)",
    }
    _evento(
        db,
        tx,
        "prueba_alterna",
        "Prueba en el canal alterno " + ("sin fallas" if tx.prueba["hecha"] else "con pendientes"),
        actor,
    )
    auditoria.registrar(
        db,
        "transparencia.transmision_prueba",
        "rifa",
        rifa.codigo,
        actor,
        {"hecha": tx.prueba["hecha"], "intento": s.intento},
    )
    db.commit()
    return vista_panel(db, rifa)


def _salir_al_aire(db: Session, tx: Transmision, actor: Usuario | None) -> None:
    MAQUINA_TRANSMISION.validar(tx.estado, EstadoTransmision.EN_VIVO)
    tx.estado = EstadoTransmision.EN_VIVO
    tx.inicio_en = reloj.ahora()
    tx.senal_activa = "principal"
    tx.principal = EstadoSenal.AL_AIRE
    tx.alterna = EstadoSenal.LISTA
    tx.destinos = [{**d, "estado": "al_aire"} for d in tx.destinos]
    _evento(db, tx, "al_aire", "Sale al aire por la señal principal", actor)
    if senales.es_real(tx):
        senales.al_salir(db, tx)


def iniciar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    rifa, s, tx = _exigir(db, codigo)
    if tx.estado != EstadoTransmision.PROGRAMADA:
        raise ErrorClover("TRANSMISION_YA_EMPEZO", "La transmisión ya salió al aire.", 409)
    if s.estado in SIN_NADA_QUE_TRANSMITIR:
        raise ErrorClover("SORTEO_SIN_HORA", "Este sorteo no se va a hacer a esa hora. Primero ponle otra fecha.", 409)
    if senales.es_real(tx) and not any(senales.recibe(tx, x) for x in senales.SENALES):
        raise ErrorClover("SIN_VIDEO", "No llega video por ninguna señal. Empieza a transmitir y vuelve a salir.", 409)
    _salir_al_aire(db, tx, actor)
    auditoria.registrar(db, "transparencia.transmision_al_aire", "rifa", rifa.codigo, actor, {"intento": s.intento})
    db.commit()
    return vista_panel(db, rifa)


def reportar_senal(db: Session, tx: Transmision, senal: str, estado: str, actor: Usuario | None = None) -> None:
    """Lo que el proveedor avisa (webhook) o lo que provoca el ensayo: una señal cae o vuelve. Sin commit."""
    if senal not in ("principal", "alterna") or estado not in ("caida", "ok"):
        raise ErrorClover("SENAL_INVALIDA", "Señal «principal» o «alterna»; estado «caida» u «ok».", 422)
    ahora = reloj.ahora()
    rifa = db.get(Rifa, tx.rifa_id)
    if senal == "principal":
        if estado == "caida" and tx.principal != EstadoSenal.CAIDA:
            tx.principal = EstadoSenal.CAIDA
            tx.principal_caida_desde = ahora
            _evento(db, tx, "principal_caida", "Principal sin señal", actor)
        elif estado == "ok" and tx.principal == EstadoSenal.CAIDA:
            tx.principal = EstadoSenal.AL_AIRE if tx.senal_activa == "principal" else EstadoSenal.LISTA
            tx.principal_caida_desde = None
            _evento(db, tx, "principal_ok", "La señal principal volvió", actor)
    else:
        if estado == "caida" and tx.alterna != EstadoSenal.CAIDA:
            tx.alterna = EstadoSenal.CAIDA
            _evento(db, tx, "alterna_caida", "Alterna sin señal", actor)
        elif estado == "ok" and tx.alterna == EstadoSenal.CAIDA:
            tx.alterna = EstadoSenal.AL_AIRE if tx.senal_activa == "alterna" else EstadoSenal.LISTA
            _evento(db, tx, "alterna_ok", "La señal alterna volvió", actor)
    if tx.principal == EstadoSenal.CAIDA and tx.alterna == EstadoSenal.CAIDA and tx.estado == EstadoTransmision.EN_VIVO:
        _evento(db, tx, "sin_senal", "Las dos señales cayeron: sigue el paso a paso en la página y la app", actor)
        autoridad.avisar(
            db,
            rifa,
            f"Transmisión sin señal: {rifa.codigo if rifa else ''}",
            f"Las dos señales de la transmisión cayeron. El sorteo sigue: {comun.donde_queda_el_numero()}.",
        )
    auditoria.registrar(
        db,
        "transparencia.transmision_senal",
        "rifa",
        rifa.codigo if rifa else None,
        actor,
        {"senal": senal, "estado": estado},
    )


def _conmutar(db: Session, tx: Transmision, hacia: str, motivo: str, actor: Usuario | None) -> None:
    desde = tx.senal_activa
    tx.senal_activa = hacia
    if hacia == "alterna":
        tx.alterna = EstadoSenal.AL_AIRE
        if tx.principal == EstadoSenal.AL_AIRE:
            tx.principal = EstadoSenal.LISTA
    else:
        tx.principal = EstadoSenal.AL_AIRE
        if tx.alterna == EstadoSenal.AL_AIRE:
            tx.alterna = EstadoSenal.LISTA
    _evento(db, tx, f"cambio_{hacia}", motivo, actor)
    rifa = db.get(Rifa, tx.rifa_id)
    auditoria.registrar(
        db,
        "transparencia.transmision_conmutada",
        "rifa",
        rifa.codigo if rifa else None,
        actor,
        {"desde": desde, "hacia": hacia, "motivo": motivo},
    )


def cambiar_senal(db: Session, codigo: str, hacia: str, actor: Usuario) -> dict[str, Any]:
    rifa, _s, tx = _exigir(db, codigo)
    if tx.estado != EstadoTransmision.EN_VIVO:
        raise ErrorClover("TRANSMISION_NO_EN_VIVO", "La transmisión no está al aire.", 409)
    if hacia not in ("principal", "alterna"):
        raise ErrorClover("SENAL_INVALIDA", "Señal «principal» o «alterna».", 422)
    if hacia == tx.senal_activa:
        raise ErrorClover("SENAL_YA_ACTIVA", "Esa señal ya está al aire.", 409)
    if (tx.principal if hacia == "principal" else tx.alterna) == EstadoSenal.CAIDA:
        raise ErrorClover("SENAL_CAIDA", "Esa señal está caída: no se puede pasar a ella.", 409)
    _conmutar(db, tx, hacia, "Cambio manual desde el panel", actor)
    db.commit()
    return vista_panel(db, rifa)


def mostrar_aviso(db: Session, codigo: str, aviso: str | None, actor: Usuario) -> dict[str, Any]:
    """Avisos de una lista fija: desde el panel no se puede escribir un número en pantalla."""
    rifa, _s, tx = _exigir(db, codigo)
    if aviso is not None and aviso not in AVISOS:
        raise ErrorClover("AVISO_INVALIDO", "Elige un aviso de la lista.", 422, detalles={"avisos": AVISOS})
    tx.aviso_pantalla = AVISOS[aviso] if aviso else None
    _evento(db, tx, "aviso", f"Aviso en pantalla: {tx.aviso_pantalla or '(sin aviso)'}", actor)
    db.commit()
    return vista_panel(db, rifa)


def finalizar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    rifa, s, tx = _exigir(db, codigo)
    if tx.estado != EstadoTransmision.EN_VIVO:
        raise ErrorClover("TRANSMISION_NO_EN_VIVO", "La transmisión no está al aire.", 409)
    if s.estado in (EstadoSorteoGna.ARMADO, EstadoSorteoGna.SOLICITADO):
        raise ErrorClover("SORTEO_EN_CURSO", "No se termina la transmisión mientras se espera el número.", 409)
    _finalizar(db, rifa, s, tx, actor)
    db.commit()
    return vista_panel(db, rifa)


def _guardada_hasta(db: Session, s: SorteoGna) -> date:
    """Se cuenta desde el sorteo. El plazo (24 meses) está por confirmar con el abogado."""
    dia = reloj.en_zona(s.programado_para).date()
    return comun.sumar_meses(dia, int(comun.parametro(db, "grabacion_meses_guardada")))


def guardada_hasta(db: Session, s: SorteoGna, tx: Transmision) -> date | None:
    """La fecha con que se guardó; una grabación anterior a esta regla usa el plazo de hoy."""
    if not tx.grabacion or tx.grabacion.get("estado") == "sin_grabacion":
        return None
    fija = tx.grabacion.get("guardada_hasta")
    return date.fromisoformat(fija) if fija else _guardada_hasta(db, s)


def grabacion_vista(db: Session, s: SorteoGna, tx: Transmision) -> dict[str, Any] | None:
    if not tx.grabacion:
        return None
    estado = tx.grabacion.get("estado", "lista")
    hasta = guardada_hasta(db, s, tx)
    textos = {"procesando": "Guardando la grabación", "sin_grabacion": "No quedó grabación"}
    return {
        **tx.grabacion,
        "estado": estado,
        "guardada_hasta": hasta.isoformat() if hasta else None,
        "guardada_hasta_texto": textos.get(estado) or f"Guardada hasta el {hasta:%d/%m/%Y}",
    }


def cortes(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, int]]:
    """Cuántas veces cayó cada señal, por transmisión: principal, alterna y el total."""
    salida = {i: {"principal": 0, "alterna": 0, "total": 0} for i in ids}
    for tx_id, tipo, n in db.execute(
        select(EventoTransmision.transmision_id, EventoTransmision.tipo, func.count())
        .where(EventoTransmision.transmision_id.in_(ids), EventoTransmision.tipo.in_(CAIDAS))
        .group_by(EventoTransmision.transmision_id, EventoTransmision.tipo)
    ):
        salida[tx_id][CAIDAS[tipo]] = int(n)
        salida[tx_id]["total"] += int(n)
    return salida


def sellar_grabacion(db: Session, rifa: Rifa, s: SorteoGna, tx: Transmision) -> None:
    g = tx.grabacion or {}
    # Si salió por las dos señales hay más de un archivo: van las huellas de todos.
    varios = [{k: a[k] for k in ("senal", "huella", "duracion_segundos")} for a in g.get("archivos") or []]
    sellado.registrar_documento(
        db,
        TipoHuella.GRABACION,
        f"{rifa.codigo}-{s.intento}",
        rifa.id,
        {
            "v": sellado.VERSION_SUSTITUTA,
            "tipo": "grabacion_sorteo",
            "rifa": rifa.codigo,
            "intento": s.intento,
            "huella_archivo": g["huella"],
            "duracion_segundos": g["duracion_segundos"],
            "inicio": comun.iso(tx.inicio_en),
            "fin": comun.iso(tx.fin_en),
            **({"archivos": varios} if varios else {}),
        },
    )


def _finalizar(db: Session, rifa: Rifa, s: SorteoGna, tx: Transmision, actor: Usuario | None) -> None:
    MAQUINA_TRANSMISION.validar(tx.estado, EstadoTransmision.FINALIZADA)
    ahora = reloj.ahora()
    ultimos = _muestra(db, tx, s, rifa)
    tx.estado = EstadoTransmision.FINALIZADA
    tx.fin_en = ahora
    tx.destinos = [d if d.get("estado") == "sin_conectar" else {**d, "estado": "finalizada"} for d in tx.destinos]
    real = senales.es_real(tx)
    grabacion = (
        senales.al_terminar(tx) if real else adaptadores.transmisor().finalizar(_ref(s, rifa), tx.inicio_en, ahora)
    )
    tx.grabacion = {**grabacion, "guardada_hasta": _guardada_hasta(db, s).isoformat()}
    tx.resumen = {**ultimos, "pico": tx.pico}
    if real:
        presencia.borrar(db, tx)
    else:
        sellar_grabacion(db, rifa, s, tx)
    detalle = "guardando la grabación" if real else "grabación guardada"
    _evento(db, tx, "finalizada", f"Transmisión finalizada; {detalle}", actor)
    auditoria.registrar(
        db,
        "transparencia.transmision_finalizada",
        "rifa",
        rifa.codigo,
        actor,
        {"intento": s.intento, "grabacion_huella": grabacion["huella"], "duracion": grabacion["duracion_segundos"]},
    )


# ============================================================== trabajo


def _muestra(db: Session, tx: Transmision, s: SorteoGna, rifa: Rifa) -> dict[str, Any]:
    datos = audiencia_actual(db, tx)
    if datos is None:
        return {}
    tx.pico = max(tx.pico, int(datos["propia"]["conectados"]))
    db.add(MuestraAudiencia(transmision_id=tx.id, en=reloj.ahora(), datos=datos))
    return datos


def _conmutar_si_toca(db: Session, tx: Transmision, ahora: Any, conmutacion: timedelta) -> bool:
    """Pasa a la alterna si la principal lleva `conmutacion` segundos caída. Sin commit."""
    if (
        tx.estado == EstadoTransmision.EN_VIVO
        and tx.senal_activa == "principal"
        and tx.principal == EstadoSenal.CAIDA
        and tx.principal_caida_desde is not None
        and ahora - tx.principal_caida_desde >= conmutacion
        and tx.alterna != EstadoSenal.CAIDA
    ):
        segundos = int((ahora - tx.principal_caida_desde).total_seconds())
        _conmutar(db, tx, "alterna", f"Cambio automático a la alterna ({segundos} s sin principal)", None)
        return True
    return False


def conmutar_al_consultar(db: Session, tx: Transmision | None) -> None:
    """Además del trabajo (cada `CLOVER_TRABAJOS_INTERVALO_SEGUNDOS`), la conmutación se evalúa en cada consulta de la
    página pública y del panel, que durante un sorteo en vivo se consultan cada pocos segundos. Hace su commit."""
    if tx is None or tx.estado != EstadoTransmision.EN_VIVO or tx.principal != EstadoSenal.CAIDA:
        return
    bloqueada = db.scalar(select(Transmision).where(Transmision.id == tx.id).with_for_update())
    conmutacion = timedelta(seconds=int(comun.parametro(db, "transmision_segundos_conmutacion")))
    if bloqueada is not None and _conmutar_si_toca(db, bloqueada, reloj.ahora(), conmutacion):
        db.commit()
    else:
        db.rollback()


def vigilar(db: Session) -> int:
    """Trabajo: sale al aire a su hora, pasa sola a la alterna si la principal cae, y toma la audiencia."""
    from app.modulos.transparencia import sorteo

    vistas = senales.consultar(db)  # primero lo de afuera, sin nada bloqueado
    ahora = reloj.ahora()
    hechos = 0
    antes = timedelta(minutes=int(comun.parametro(db, "transmision_minutos_antes")))
    conmutacion = timedelta(seconds=int(comun.parametro(db, "transmision_segundos_conmutacion")))
    for tx in db.scalars(select(Transmision).where(Transmision.id.in_(vistas)).with_for_update()):
        senales.aplicar(db, tx, vistas[tx.id])
    # Salir al aire solo: sorteos armados (o ya pidiendo el número) cuya hora llega.
    for s in db.scalars(
        select(SorteoGna).where(
            SorteoGna.estado.in_([EstadoSorteoGna.ARMADO, EstadoSorteoGna.SOLICITADO]),
            SorteoGna.programado_para - antes <= ahora,
        )
    ):
        tx = asegurar(db, s)
        if tx.estado == EstadoTransmision.PROGRAMADA:
            _salir_al_aire(db, tx, None)
            hechos += 1
    for tx in db.scalars(select(Transmision).where(Transmision.estado == EstadoTransmision.EN_VIVO).with_for_update()):
        s = db.get(SorteoGna, tx.sorteo_id)
        rifa = db.get(Rifa, tx.rifa_id)
        if s is None or rifa is None:
            continue
        if _conmutar_si_toca(db, tx, ahora, conmutacion):
            hechos += 1
        _muestra(db, tx, s, rifa)
    del sorteo
    db.commit()
    return hechos + senales.guardar_grabaciones(db)


# ============================================================== vistas


def audiencia_actual(db: Session, tx: Transmision | None) -> dict[str, Any] | None:
    """Quién la está viendo. Sin video de verdad no hay a quién contar: None, nunca una cifra de relleno."""
    if tx is None or tx.estado == EstadoTransmision.PROGRAMADA or not senales.es_real(tx):
        return None
    if tx.estado == EstadoTransmision.FINALIZADA and tx.resumen:
        return tx.resumen
    return presencia.contar(db, tx)


def _reconectando(db: Session, tx: Transmision) -> bool:
    """«Reconectando» mientras la señal activa está caída (antes de la conmutación)."""
    activa = tx.principal if tx.senal_activa == "principal" else tx.alterna
    return tx.estado == EstadoTransmision.EN_VIVO and activa == EstadoSenal.CAIDA


def _eventos(db: Session, tx: Transmision) -> list[dict[str, Any]]:
    return [
        {"en": comun.iso(e.en), "hora": comun.hora_seg(e.en), "tipo": e.tipo, "detalle": e.detalle}
        for e in db.scalars(
            select(EventoTransmision).where(EventoTransmision.transmision_id == tx.id).order_by(EventoTransmision.id)
        )
    ]


def resumen_corto(db: Session, s: SorteoGna) -> dict[str, Any] | None:
    tx = de_sorteo(db, s)
    if tx is None:
        return None
    aud = audiencia_actual(db, tx)
    return {
        "estado": tx.estado,
        "senal_activa": tx.senal_activa,
        "principal": tx.principal,
        "alterna": tx.alterna,
        "reconectando": _reconectando(db, tx),
        "conectados": aud["total"] if aud else 0,
        "redes_al_aire": [d["nombre"] for d in tx.destinos if d.get("tipo") == "red" and d.get("estado") == "al_aire"],
    }


def resumen_para_acta(db: Session, s: SorteoGna) -> dict[str, Any] | None:
    tx = de_sorteo(db, s)
    if tx is None:
        return None
    return {
        "estado": tx.estado,
        "inicio": comun.iso(tx.inicio_en),
        "fallas": [
            e["hora"] + " " + e["detalle"]
            for e in _eventos(db, tx)
            if e["tipo"] in ("principal_caida", "cambio_alterna", "sin_senal", "alterna_caida")
        ],
        "grabacion_huella": (tx.grabacion or {}).get("huella"),
        "nota": None
        if (tx.grabacion or {}).get("huella")
        else "La grabación se guarda al terminar la transmisión y su huella se sella aparte.",
    }


def vista_panel(db: Session, rifa: Rifa) -> dict[str, Any]:
    """TA2a, TA2b y TA2c."""
    from app.modulos.transparencia import sorteo

    s = sorteo.asegurar_sorteo(db, rifa)
    if s is None:
        raise NoEncontrado("Esta rifa no tiene sorteo con número aleatorio.", "SORTEO_GNA_NO_ENCONTRADO")
    tx = asegurar(db, s)
    db.commit()
    conmutar_al_consultar(db, tx)
    real = senales.es_real(tx)
    calidad = senales.vista(tx) if real else adaptadores.transmisor().senales(_ref(s, rifa), tx.principal, tx.alterna)
    aud = audiencia_actual(db, tx)
    ahora = reloj.ahora()
    destinos = []
    for d in tx.destinos:
        ahora_n = None
        if aud:
            if d["clave"] in ("pagina", "app"):
                ahora_n = aud["propia"]["por_destino"].get(d["clave"], 0)
            else:
                ahora_n = aud["redes"].get(d["clave"])
        destinos.append({**d, "ahora": ahora_n})
    return {
        "rifa": {"codigo": rifa.codigo, "nombre": rifa.nombre_premio, "autorizacion": rifa.numero_autorizacion},
        "sorteo": {"intento": s.intento, "estado": s.estado, "programado_para": comun.iso(s.programado_para)},
        "transmision": {
            "id": str(tx.id),
            "estado": tx.estado,
            "puede_empezar": tx.estado == EstadoTransmision.PROGRAMADA and s.estado not in SIN_NADA_QUE_TRANSMITIR,
            "proveedor": tx.proveedor,
            "ensayo": not real,
            "al_aire_desde": comun.iso(tx.inicio_en),
            "al_aire_segundos": int((ahora - tx.inicio_en).total_seconds()) if tx.inicio_en and not tx.fin_en else None,
            "fin": comun.iso(tx.fin_en),
            "senal_activa": tx.senal_activa,
            "reconectando": _reconectando(db, tx),
            "aviso_pantalla": tx.aviso_pantalla,
        },
        "senales": {
            "principal": {
                **calidad["principal"],
                "estado": tx.principal,
                "caida_desde": comun.iso(tx.principal_caida_desde),
            },
            "alterna": {**calidad["alterna"], "estado": tx.alterna},
            "desfase_audio_video_ms": calidad["desfase_audio_video_ms"],
            "retraso_publico_s": calidad["retraso_publico_s"],
            "conmutacion_segundos": int(comun.parametro(db, "transmision_segundos_conmutacion")),
        },
        "conexion": senales.conexion(tx),
        "portada": tx.portada,
        "destinos": destinos,
        "redes_minimo": int(comun.parametro(db, "transmision_redes_minimo")),
        "audiencia": {**aud, "pico": max(tx.pico, int(aud["propia"]["conectados"]))} if aud else None,
        "prueba": tx.prueba,
        "lista_prueba": LISTA_PRUEBA,
        "avisos": AVISOS,
        "eventos": _eventos(db, tx),
        "cortes": cortes(db, [tx.id])[tx.id],
        "grabacion": grabacion_vista(db, s, tx),
        "monitor": _monitor(db, s),
        "sin_numero": "El resultado aparece en pantalla solo; desde aquí no se puede escribir un número.",
        "pregunta_abierta": "§2.2 pide internet dedicado con fibra y «como mínimo 40 Mbps dedicados»; no dice si "
        "aplica a Clover, al operador o al rifador (DUDAS D-23).",
    }


def _monitor(db: Session, s: SorteoGna) -> dict[str, Any]:
    from app.modulos.transparencia.sorteo import ESTADOS_TEXTO, E

    numero = comun.numero_boleto(s.numero_ganador, s.cifras) if s.numero_aleatorio else None
    return {"estado": ESTADOS_TEXTO[E(s.estado)], "numero_recibido": numero}


def publica(db: Session, s: SorteoGna) -> dict[str, Any] | None:
    tx = de_sorteo(db, s)
    if tx is None:
        return None
    conmutar_al_consultar(db, tx)
    aud = audiencia_actual(db, tx)
    grabacion = grabacion_vista(db, s, tx)
    return {
        "estado": tx.estado,
        "en_vivo": tx.estado == EstadoTransmision.EN_VIVO,
        "reconectando": _reconectando(db, tx),
        "senal": tx.senal_activa,
        "aviso_pantalla": tx.aviso_pantalla,
        "conectados": aud["total"] if aud else 0,
        "portada": tx.portada,
        "video": senales.video(tx),
        "destinos": [
            {"clave": d["clave"], "nombre": d["nombre"], "estado": d.get("estado")}
            for d in tx.destinos
            if d.get("estado") != "sin_conectar"
        ],
        "grabacion": {
            k: grabacion.get(k)
            for k in ("duracion_segundos", "huella", "guardada_hasta", "guardada_hasta_texto", "enlace")
        }
        if grabacion and grabacion.get("huella")
        else None,
        "inicio": comun.iso(tx.inicio_en),
        "fin": comun.iso(tx.fin_en),
    }


def reporte(db: Session, s: SorteoGna) -> dict[str, Any] | None:
    """TA4c · reporte de la transmisión para la autoridad."""
    tx = de_sorteo(db, s)
    if tx is None:
        return None
    aud = audiencia_actual(db, tx) or {}
    fallas = [
        e for e in _eventos(db, tx) if e["tipo"] in ("principal_caida", "cambio_alterna", "alterna_caida", "sin_senal")
    ]
    return {
        "estado": tx.estado,
        "hora_autorizada": comun.iso(s.programado_para),
        "al_aire": {"desde": comun.iso(tx.inicio_en), "hasta": comun.iso(tx.fin_en)},
        "grabacion": grabacion_vista(db, s, tx),
        "cortes": cortes(db, [tx.id])[tx.id],
        "destinos": [d["nombre"] for d in tx.destinos if d.get("estado") != "sin_conectar"],
        "pico": tx.pico if aud else None,
        "unicos": (aud.get("propia") or {}).get("unicos"),
        "por_dispositivo": (aud.get("propia") or {}).get("por_dispositivo"),
        "por_ubicacion": (aud.get("propia") or {}).get("por_ubicacion"),
        "redes": aud.get("redes"),
        "fallas": fallas,
        "prueba_alterna": tx.prueba,
        "nota": "Las cifras de YouTube y Facebook son las que cada red entrega y no traen dispositivo ni ubicación.",
    }
