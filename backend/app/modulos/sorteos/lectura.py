"""El resultado de la lotería, leído solo (aprobado el 30/12/2026).

    leer_resultados(db) -> int          # trabajo: lee las páginas, confirma lo claro y separa las dudas
    leer_ya(db, sorteo_id, actor)       # panel: «Volver a leer las fuentes»
    decidir(db, sorteo_id, datos, actor)  # panel: una persona resuelve la duda
    vista(db, rifa, sorteo, …)          # lo que el panel muestra de la lectura

Reglas:
- Clover confirma solo únicamente si leyó LAS DOS fuentes y dicen lo mismo: número, serie, sorteo y fecha, y la fecha es
  la de la rifa. En cualquier otro caso para y le avisa al equipo; nadie más recibe avisos hasta que se confirme.
- Una duda la resuelve UNA persona que no aprobó la rifa. Si el número no sale de lo que leyó Clover sino que lo
  escribe ella, lo confirma OTRA.
- Lo que Clover leyó no se edita y queda con la copia de la página. Lo que escribió una persona nunca lo pisa una
  lectura.
- Si la lotería jugó otro día, el número no se aplica sin que una persona acepte el cambio de fecha.
"""

import gzip
import hashlib
import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import permisos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo.modelos import FuenteLoteria, Loteria
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import Rifa, TipoSorteo
from app.modulos.sorteos import cambio_fecha, fuentes, servicio
from app.modulos.sorteos.modelos import (
    CapturaResultado,
    ConfirmadoComo,
    Duda,
    EstadoSorteo,
    LecturaResultado,
    OrigenCaptura,
    Sorteo,
)
from app.trabajos import sigue

log = structlog.get_logger("clover.sorteos")

# Cuánto se espera a que respondan las fuentes antes de llamar a una persona: hasta las 7:00 del día siguiente.
HORA_LIMITE = time(7, 0)
HORA_DECIDIR = time(12, 0)
MARGEN_DECIDIR = timedelta(hours=1)
ESPERA_SIN_FUENTES = timedelta(minutes=30)  # sin nada que leer: lo que tarda en salir un resultado
# Cada cuánto se pregunta, según lo que lleve jugado el sorteo. Después de una semana ya no se pregunta.
RITMO = (
    (timedelta(hours=2), timedelta(minutes=10)),
    (timedelta(hours=24), timedelta(minutes=30)),
    (timedelta(days=7), timedelta(hours=6)),
)
# Lo que se le espera a una fuente antes de leer la de reserva: la oficial va primero.
ESPERA_RESERVA = timedelta(hours=2)
CADA_DIA = timedelta(hours=24)  # sin sorteos por jugar: para saber que la página se sigue entendiendo
# La lotería juega cada semana: un sorteo de 7 días después o más ya es el siguiente, no el mismo corrido.
DIAS_DE_CORRIDO = 6
TEXTO_DUDA = {
    Duda.NO_COINCIDEN: "Las dos fuentes no dicen lo mismo",
    Duda.UNA_FUENTE: "Solo respondió una de las dos fuentes",
    Duda.SIN_LECTURA: "Clover no pudo leer ninguna fuente",
    Duda.OTRO_DIA: "La lotería jugó un día distinto al de la rifa",
    Duda.POR_CONFIRMAR: "Falta que otra persona confirme el resultado",
}


def _dia(instante: datetime) -> date:
    return instante.astimezone(reloj.ZONA_NEGOCIO).date()


# ---- leer las páginas -------------------------------------------------------------------------------------------


def ultima(db: Session, loteria: str, fuente: int, dia: date, descartadas: list[str]) -> LecturaResultado | None:
    """La lectura que sirve para un sorteo de `dia`: la de ese día o, si no hay, la del día al que se corrió."""
    filas = db.scalars(
        select(LecturaResultado)
        .where(
            LecturaResultado.loteria_codigo == loteria,
            LecturaResultado.fuente == fuente,
            LecturaResultado.fecha_sorteo >= dia,
            LecturaResultado.fecha_sorteo <= dia + timedelta(days=DIAS_DE_CORRIDO),
        )
        .order_by(LecturaResultado.fecha_sorteo, LecturaResultado.leida_en.desc())
    )
    return next((x for x in filas if str(x.id) not in descartadas), None)


def _guardar(db: Session, f: FuenteLoteria, fuente: fuentes.Fuente, leido: fuentes.Leido, copia: bytes) -> bool:
    """Una lectura nueva solo si la página dice algo que no estaba guardado."""
    previa = db.scalar(
        select(LecturaResultado)
        .where(
            LecturaResultado.loteria_codigo == f.loteria_codigo,
            LecturaResultado.fuente == f.fuente,
            LecturaResultado.fecha_sorteo == leido.fecha,
        )
        .order_by(LecturaResultado.leida_en.desc())
        .limit(1)
    )
    dice = (leido.numero, leido.serie, leido.sorteo)
    if previa is not None and (previa.numero_premio_mayor, previa.serie, previa.numero_sorteo) == dice:
        return False
    db.add(
        LecturaResultado(
            loteria_codigo=f.loteria_codigo,
            fuente=f.fuente,
            nombre_fuente=fuente.nombre,
            url=fuente.pagina,
            fecha_sorteo=leido.fecha,
            numero_premio_mayor=leido.numero,
            serie=leido.serie,
            numero_sorteo=leido.sorteo,
            texto=leido.texto[:2000],
            copia=gzip.compress(copia, mtime=0),
            copia_sha256=hashlib.sha256(copia).hexdigest(),
            leida_en=reloj.ahora(),
        )
    )
    return True


def _bajar(
    loteria: str, numero: int, fuente: fuentes.Fuente, dia: date | None = None
) -> tuple[fuentes.Leido, bytes, None] | tuple[None, bytes, str]:
    """Lo que dice la página y su copia, o por qué no se pudo leer."""
    try:
        copia = fuentes.bajar(fuente, dia)
        return fuentes.entender(fuente, copia), copia, None
    except (fuentes.NoResponde, fuentes.NoSeEntiende) as e:
        falla = str(e)[:200]
        log.warning("resultado_sin_leer", loteria=loteria, fuente=numero, pagina=fuente.nombre, falla=falla)
        return None, b"", falla


def _reserva(db: Session, loteria: str, numero: int) -> tuple[fuentes.Fuente | None, date]:
    """La página de reserva, si un sorteo lleva rato esperando y la otra fuente no la está usando ya: la misma página
    no puede confirmar dos veces. Con el día de ese sorteo."""
    ahora = reloj.ahora()
    reserva = fuentes.RESERVA.get(loteria)
    dias = [
        _dia(s.fecha_sorteo)
        for s in _esperan(db)
        if s.loteria_codigo == loteria and ESPERA_RESERVA <= ahora - s.fecha_sorteo <= RITMO[-1][0]
    ]
    if reserva is None or not dias:
        return None, date.min
    otra = ultima(db, loteria, 3 - numero, max(dias), [])
    return (None if otra is not None and otra.nombre_fuente == reserva.nombre else reserva), max(dias)


def leer(db: Session, loteria: str, numero: int) -> bool:
    """Lee una fuente y hace commit. False si no se pudo; por qué queda en `fuentes_loteria`."""
    f = db.get(FuenteLoteria, (loteria, numero))
    fuente = fuentes.de(loteria, numero)
    if f is None or fuente is None or not f.habilitada:
        return False
    reserva, atrasado = _reserva(db, loteria, numero)
    db.rollback()  # la página puede tardar: nada queda abierto en la base mientras responde
    leido, copia, falla = _bajar(loteria, numero, fuente)
    if reserva is not None and (leido is None or leido.fecha < atrasado):
        otro, otra_copia, _ = _bajar(loteria, numero, reserva, atrasado)
        if otro is not None and otro.fecha >= atrasado:
            fuente, leido, copia = reserva, otro, otra_copia
    f = db.get(FuenteLoteria, (loteria, numero), with_for_update=True)
    assert f is not None
    f.ultimo_intento_en = reloj.ahora()
    f.ultima_falla = falla
    if leido is not None:
        f.ultima_lectura_en = f.ultimo_intento_en
        f.proximo_sorteo = leido.proximo
        if _guardar(db, f, fuente, leido, copia):
            log.info("resultado_leido", loteria=loteria, fuente=numero, fecha=leido.fecha.isoformat())
    db.commit()
    return leido is not None


def _esperan(db: Session) -> list[Sorteo]:
    """Los sorteos con lotería que ya jugaron y no tienen resultado."""
    return list(
        db.scalars(
            select(Sorteo)
            .where(
                Sorteo.estado == EstadoSorteo.PROGRAMADO,
                Sorteo.tipo == TipoSorteo.LOTERIA,
                Sorteo.fecha_sorteo <= reloj.ahora(),
            )
            .order_by(Sorteo.fecha_sorteo, Sorteo.id)
        )
    )


def _toca(db: Session, f: FuenteLoteria, esperan: list[Sorteo]) -> bool:
    ahora = reloj.ahora()
    hace = ahora - f.ultimo_intento_en if f.ultimo_intento_en else None
    # El reloj de ensayo puede ir hacia atrás: entonces se lee.
    if hace is None or hace >= CADA_DIA or hace < timedelta(0):
        return True
    for s in esperan:
        if s.loteria_codigo != f.loteria_codigo:
            continue
        lectura = ultima(db, f.loteria_codigo, f.fuente, _dia(s.fecha_sorteo), s.lecturas_descartadas)
        if lectura is not None and s.duda != Duda.NO_COINCIDEN:
            continue
        cada = next((cada for hasta, cada in RITMO if ahora - s.fecha_sorteo <= hasta), None)
        if cada is not None and hace >= cada:
            return True
    return False


def leer_resultados(db: Session) -> int:
    """Trabajo: lee lo que toque, y con eso confirma o separa cada sorteo que espera. Hace su commit."""
    hechos = 0
    if obtener_settings().lector_resultados == "propio":
        permitidas = [
            (f.loteria_codigo, f.fuente)
            for f in db.scalars(
                select(FuenteLoteria)
                .join(Loteria, Loteria.codigo == FuenteLoteria.loteria_codigo)
                .where(FuenteLoteria.habilitada, Loteria.habilitada)
                .order_by(FuenteLoteria.loteria_codigo, FuenteLoteria.fuente)
            )
        ]
        for loteria, numero in permitidas:
            f = db.get(FuenteLoteria, (loteria, numero))
            if f is not None and _toca(db, f, _esperan(db)):
                hechos += leer(db, loteria, numero)
                if not sigue():
                    return hechos
    dudas: list[uuid.UUID] = []
    for sorteo_id in [s.id for s in _esperan(db)]:
        try:
            antes = db.scalar(select(Sorteo.duda).where(Sorteo.id == sorteo_id))
            hecho = revisar(db, sorteo_id)
            db.commit()
            hechos += hecho == "confirmado"
            if hecho in tuple(Duda) and hecho != antes:
                dudas.append(sorteo_id)
        except ErrorClover as e:
            db.rollback()
            log.warning("resultado_sin_revisar", sorteo=str(sorteo_id), codigo=e.codigo)
        except Exception:  # sea lo que sea, no frena los demás: este se intenta en la otra vuelta
            db.rollback()
            log.exception("resultado_con_error", sorteo=str(sorteo_id))
        if not sigue():
            break
    if dudas:
        avisar_dudas(db, dudas)
        db.commit()
    hechos += cambio_fecha.avisar_festivos(db)
    return hechos


# ---- con lo leído: confirmar o separar la duda --------------------------------------------------------------------


def _poner_lecturas(
    db: Session, rifa: Rifa, sorteo: Sorteo, capturas: dict[int, CapturaResultado]
) -> dict[int, CapturaResultado]:
    """Copia al sorteo lo que leyó Clover. Lo que escribió una persona no se toca."""
    dia = _dia(sorteo.fecha_sorteo)
    for numero in (1, 2):
        previa = capturas.get(numero)
        if previa is not None and previa.origen == OrigenCaptura.PERSONA:
            continue
        lectura = ultima(db, sorteo.loteria_codigo or "", numero, dia, sorteo.lecturas_descartadas)
        if lectura is None or (previa is not None and previa.lectura_id == lectura.id):
            continue
        nuevos = {
            "nombre_fuente": lectura.nombre_fuente,
            "numero_premio_mayor": lectura.numero_premio_mayor,
            "serie": lectura.serie,
            "evidencia_ref": lectura.url[:200],
            "numero_sorteo_loteria": lectura.numero_sorteo,
            "fecha_sorteo_loteria": lectura.fecha_sorteo,
            "lectura_id": lectura.id,
        }
        servicio.guardar_captura(
            db, sorteo, rifa, capturas, numero, nuevos, None, None, lectura.leida_en, "nueva_lectura"
        )
    db.flush()
    return capturas


def _otro_dia(sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> date | None:
    """El día en que jugó la lotería, si no es el de la rifa."""
    dia = _dia(sorteo.fecha_sorteo)
    fechas = {c.fecha_sorteo_loteria for c in capturas.values() if c.fecha_sorteo_loteria}
    return max(fechas) if fechas and fechas != {dia} else None


def _puede_llegar(db: Session, sorteo: Sorteo, numero: int) -> bool:
    """¿Esa fuente todavía puede responder antes de la hora límite?"""
    f = db.get(FuenteLoteria, (sorteo.loteria_codigo, numero))
    if f is None or not f.habilitada or fuentes.de(sorteo.loteria_codigo, numero) is None:
        return False
    limite = reloj.en_bogota(_dia(sorteo.fecha_sorteo) + timedelta(days=1), HORA_LIMITE)
    return reloj.ahora() < limite


def _que_duda(db: Session, sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> Duda | None:
    """La duda que espera a una persona, o None si está claro o todavía hay que esperar a las fuentes."""
    if any(c.origen == OrigenCaptura.PERSONA for c in capturas.values()):
        return Duda.POR_CONFIRMAR
    if 1 in capturas and 2 in capturas:
        if servicio.diferencias(capturas):
            return Duda.NO_COINCIDEN
        return Duda.OTRO_DIA if _otro_dia(sorteo, capturas) else None
    if any(_puede_llegar(db, sorteo, n) for n in (1, 2) if n not in capturas):
        return None
    if not capturas:
        return Duda.SIN_LECTURA if reloj.ahora() >= sorteo.fecha_sorteo + ESPERA_SIN_FUENTES else None
    return Duda.OTRO_DIA if _otro_dia(sorteo, capturas) else Duda.UNA_FUENTE


def _claro(sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> bool:
    """Las dos fuentes, leídas por Clover, dicen lo mismo y es el día de la rifa. Si además una persona escribió el
    número, también tiene que ser ese."""
    return (
        servicio.diferencias(capturas) == []
        and all(capturas[n].origen == OrigenCaptura.CLOVER for n in (1, 2))
        and capturas[1].nombre_fuente != capturas[2].nombre_fuente
        and not servicio.pendientes_de_recaptura(capturas)
        and (3 not in capturas or servicio.comparar(capturas[1], capturas[3]) == [])
        and _otro_dia(sorteo, capturas) is None
    )


def revisar(db: Session, sorteo_id: uuid.UUID) -> str | None:
    """«confirmado», la duda que quedó o None si todavía hay que esperar. No hace commit."""
    sorteo = servicio.sorteo_por_id(db, sorteo_id, bloquear=True)
    if sorteo.estado != EstadoSorteo.PROGRAMADO or sorteo.tipo == TipoSorteo.GNA:
        return None
    if reloj.ahora() < sorteo.fecha_sorteo:
        return None
    rifa = ciclo.obtener(db, servicio.rifa_por_id(db, sorteo.rifa_id).codigo, bloquear=True)
    capturas = _poner_lecturas(db, rifa, sorteo, servicio.capturas_de(db, sorteo.id))
    if _claro(sorteo, capturas):
        servicio.confirmar(db, sorteo, rifa, capturas, 1, None, ConfirmadoComo.CLOVER)
        return "confirmado"
    duda = _que_duda(db, sorteo, capturas)
    if duda != sorteo.duda:
        if duda is not None:
            auditoria.registrar(
                db, "sorteo.duda", "sorteo", sorteo.id, None, {"rifa": rifa.codigo, "duda": duda, "antes": sorteo.duda}
            )
        sorteo.duda_desde = None if duda is None else (sorteo.duda_desde or reloj.ahora())
        sorteo.duda = duda
    return duda


def avisar_dudas(db: Session, sorteo_ids: list[uuid.UUID]) -> None:
    """Un solo correo por persona con todos los sorteos que la esperan. No lo recibe quien aprobó la rifa ni quien
    escribió el resultado que falta confirmar."""
    from app.modulos.acceso.notificador import notificador

    lineas: dict[uuid.UUID, list[str]] = {}
    personas = permisos.personas_con(db, "sorteos.confirmar")
    for sorteo_id in sorteo_ids:
        sorteo = servicio.sorteo_por_id(db, sorteo_id)
        rifa = servicio.rifa_por_id(db, sorteo.rifa_id)
        limite = decidir_antes(sorteo)
        linea = f"{rifa.codigo} · {rifa.nombre_premio}: {TEXTO_DUDA[Duda(sorteo.duda or Duda.SIN_LECTURA)].lower()}."
        if limite:
            linea += f" Decide antes de las {limite:%H:%M} del {limite:%d/%m/%Y}."
        escribieron = {c.capturado_por for c in servicio.capturas_de(db, sorteo.id).values()}
        fuera = {*ciclo.quien_aprobo(db, rifa.id), *escribieron}
        for u in personas:
            if u.id not in fuera:
                lineas.setdefault(u.id, []).append(linea)
    for u in personas:
        if u.correo and (suyas := lineas.get(u.id)):
            uno = len(suyas) == 1
            asunto = "Un sorteo te necesita" if uno else f"{len(suyas)} sorteos te necesitan"
            try:
                with db.begin_nested():
                    notificador().enviar(
                        db, "correo", u.correo, asunto, "\n".join([*suyas, "", "Entra al panel, en Sorteos."])
                    )
            except Exception:  # la duda queda igual en el panel, a la vista
                log.exception("duda_sin_correo", sorteos=len(suyas))


def decidir_antes(sorteo: Sorteo) -> datetime | None:
    """El siguiente mediodía desde que quedó la duda."""
    if sorteo.duda_desde is None:
        return None
    desde = sorteo.duda_desde + MARGEN_DECIDIR
    limite = reloj.en_bogota(_dia(desde), HORA_DECIDIR)
    return limite if limite >= desde else reloj.en_bogota(_dia(desde) + timedelta(days=1), HORA_DECIDIR)


# ---- lo que hace una persona en el panel ------------------------------------------------------------------------


def leer_ya(db: Session, sorteo_id: uuid.UUID, actor: Any) -> dict[str, Any]:
    """«Volver a leer las fuentes» / «Esperar otra lectura»: pregunta ahora mismo y vuelve a mirar."""
    sorteo = servicio.sorteo_por_id(db, sorteo_id)
    servicio.exigir_programado(sorteo)
    servicio.exigir_hora_del_sorteo(db, sorteo)
    loteria = sorteo.loteria_codigo or ""
    pueden = [
        f.fuente
        for f in db.scalars(select(FuenteLoteria).where(FuenteLoteria.loteria_codigo == loteria))
        if f.habilitada and fuentes.de(loteria, f.fuente)
    ]
    if not pueden or obtener_settings().lector_resultados != "propio":
        raise Conflicto(
            "SIN_FUENTES_PARA_LEER",
            "Clover todavía no tiene permiso para leer las páginas de esta lotería. Escribe tú el resultado.",
        )
    leidas = sum(leer(db, loteria, numero) for numero in pueden)
    auditoria.registrar(db, "sorteo.lectura_pedida", "sorteo", sorteo_id, actor, {"leidas": leidas, "de": len(pueden)})
    hecho = revisar(db, sorteo_id)
    db.commit()
    salida = servicio.detalle_sorteo(db, sorteo_id, actor)
    if hecho == "confirmado":
        salida["mensaje"] = "Las dos fuentes coinciden: Clover confirmó el resultado."
    elif leidas < len(pueden):
        salida["mensaje"] = "Leímos otra vez. Una página no respondió: Clover sigue intentando."
    else:
        salida["mensaje"] = "Leímos otra vez las páginas. Siguen diciendo lo mismo."
    return salida


def _exigir_actor(db: Session, rifa: Rifa, actor: Any) -> None:
    servicio.separacion_rifa(db, rifa, actor, "decidir el resultado de esta rifa")


def decidir(db: Session, sorteo_id: uuid.UUID, datos: dict[str, Any], actor: Any) -> dict[str, Any]:
    """Una persona resuelve la duda.

    `fuente` elige: el número de la 1, el de la 2 o el que escribió otra persona (3). `escrito` es lo que vio ella: en
    la fuente que no se pudo leer o, si ninguna sirve, en otra. Si lo escrito no coincide con ninguna lectura, queda
    esperando a otra persona."""
    sorteo = servicio.sorteo_por_id(db, sorteo_id, bloquear=True)
    servicio.exigir_programado(sorteo)
    servicio.exigir_hora_del_sorteo(db, sorteo)
    rifa = ciclo.obtener(db, servicio.rifa_por_id(db, sorteo.rifa_id).codigo, bloquear=True)
    _exigir_actor(db, rifa, actor)
    capturas = _poner_lecturas(db, rifa, sorteo, servicio.capturas_de(db, sorteo.id))
    escrito = datos.get("escrito")
    if not escrito and not datos.get("revise") and sorteo.duda in (Duda.NO_COINCIDEN, Duda.POR_CONFIRMAR):
        raise ErrorClover(
            "FALTA_REVISAR",
            "Marca que abriste las copias y comparaste con el video del sorteo.",
            422,
            detalles={"campo": "revise"},
        )
    if escrito:
        elegida, coincide = _escribir(db, rifa, sorteo, capturas, escrito, actor)
        if not coincide:
            sorteo.duda = Duda.POR_CONFIRMAR
            sorteo.duda_desde = sorteo.duda_desde or reloj.ahora()
            db.flush()
            avisar_dudas(db, [sorteo.id])
            db.commit()
            salida = servicio.detalle_sorteo(db, sorteo.id, actor)
            salida["mensaje"] = "Guardamos lo que escribiste. Ahora lo confirma otra persona."
            return salida
    else:
        elegida = int(datos.get("fuente") or 0)
        _exigir_elegible(capturas, elegida, actor)
    captura = capturas[elegida]
    _aceptar_dia(db, rifa, sorteo, captura, datos, actor)
    como = ConfirmadoComo.PERSONAS if captura.origen == OrigenCaptura.PERSONA else ConfirmadoComo.UNA_PERSONA
    mensaje = servicio.confirmar(db, sorteo, rifa, capturas, elegida, actor, como)
    db.commit()
    salida = servicio.detalle_sorteo(db, sorteo.id, actor)
    salida["mensaje"] = mensaje
    return salida


def _exigir_elegible(capturas: dict[int, CapturaResultado], elegida: int, actor: Any) -> None:
    captura = capturas.get(elegida)
    if captura is None:
        raise ErrorClover("ELIGE_EL_NUMERO", "Elige cuál es el número.", 422, detalles={"campo": "fuente"})
    if any(c.capturado_por == actor.id for c in capturas.values()):
        raise ErrorClover(
            "SEPARACION_DE_FUNCIONES", "Tú escribiste el resultado de este sorteo: lo confirma otra persona.", 403
        )
    if captura.origen == OrigenCaptura.CLOVER and set(capturas) == {elegida}:
        otra = 2 if elegida == 1 else 1
        raise ErrorClover(
            "FALTA_LA_OTRA_FUENTE",
            f"Con una sola fuente no se confirma: abre la fuente {otra} y escribe lo que ves.",
            422,
            detalles={"campo": "escrito", "fuente": otra},
        )


def _escribir(
    db: Session,
    rifa: Rifa,
    sorteo: Sorteo,
    capturas: dict[int, CapturaResultado],
    escrito: dict[str, Any],
    actor: Any,
) -> tuple[int, bool]:
    """Guarda lo que escribió la persona. Devuelve la fuente con la que se confirma y si coincide con una lectura o con
    lo que ya había escrito otra."""
    leidas = {n: c for n, c in capturas.items() if c.origen == OrigenCaptura.CLOVER}
    # Con las dos leídas (y distintas), o si ya hay una escrita, lo suyo es una tercera. Si no, llena la que falta.
    falta = [n for n in (1, 2) if n not in capturas]
    numero = falta[0] if falta and leidas else 3
    fecha = escrito.get("fecha_sorteo_loteria") or next(
        (c.fecha_sorteo_loteria for c in leidas.values() if c.fecha_sorteo_loteria), _dia(sorteo.fecha_sorteo)
    )
    nuevos = {
        "nombre_fuente": escrito["nombre_fuente"].strip(),
        "numero_premio_mayor": escrito["numero_premio_mayor"],
        "serie": escrito["serie"],
        "evidencia_ref": escrito["evidencia_ref"].strip(),
        "numero_sorteo_loteria": (escrito.get("numero_sorteo_loteria") or "").strip() or None,
        "fecha_sorteo_loteria": fecha,
        "lectura_id": None,
    }
    if numero in capturas and capturas[numero].capturado_por not in (None, actor.id):
        otro = capturas[numero]
        if servicio.comparar(otro, nuevos) == []:  # dos personas escribieron lo mismo
            return numero, True
    servicio.guardar_captura(
        db, sorteo, rifa, capturas, numero, nuevos, actor, actor.id, reloj.ahora(), "nueva_captura"
    )
    db.flush()
    auditoria.registrar(
        db,
        "sorteo.fuente_capturada",
        "sorteo",
        sorteo.id,
        actor,
        {
            "rifa": rifa.codigo,
            "fuente": numero,
            **nuevos,
            "fecha_sorteo_loteria": fecha.isoformat(),
            "enlace": (escrito.get("enlace") or "").strip() or None,
        },
    )
    ajenas = [n for n, c in capturas.items() if c.capturado_por != actor.id]
    iguales = [n for n in sorted(ajenas, key=lambda n: n not in leidas) if servicio.comparar(capturas[n], nuevos) == []]
    return (iguales[0], True) if iguales else (numero, False)


def _aceptar_dia(
    db: Session, rifa: Rifa, sorteo: Sorteo, captura: CapturaResultado, datos: dict[str, Any], actor: Any
) -> None:
    """Si el número es de otro día, la rifa pasa a ese día en la misma decisión."""
    dia = captura.fecha_sorteo_loteria
    if dia is None or dia == _dia(sorteo.fecha_sorteo):
        return
    if not datos.get("pasar_fecha"):
        raise ErrorClover(
            "FALTA_ACEPTAR_LA_FECHA",
            f"La lotería jugó el {dia:%d/%m/%Y} y la rifa dice {_dia(sorteo.fecha_sorteo):%d/%m/%Y}. "
            "Acepta el cambio de día para confirmar.",
            422,
            detalles={"campo": "pasar_fecha", "jugo_el": dia.isoformat()},
        )
    cambio_fecha.pasar_al_dia_que_jugo(db, rifa, sorteo, dia, datos.get("motivo"), datos.get("enlace"), actor)


def descartar(db: Session, sorteo_id: uuid.UUID, actor: Any) -> dict[str, Any]:
    """«No es este sorteo»: lo que se leyó es de otro día y no sirve para esta rifa."""
    sorteo = servicio.sorteo_por_id(db, sorteo_id, bloquear=True)
    servicio.exigir_programado(sorteo)
    rifa = ciclo.obtener(db, servicio.rifa_por_id(db, sorteo.rifa_id).codigo, bloquear=True)
    _exigir_actor(db, rifa, actor)
    capturas = servicio.capturas_de(db, sorteo.id)
    de_otro = [
        c for c in capturas.values() if c.lectura_id is not None and c.fecha_sorteo_loteria != _dia(sorteo.fecha_sorteo)
    ]
    if not de_otro:
        raise Conflicto("NADA_QUE_DESCARTAR", "Lo que leyó Clover es del mismo día de la rifa: no hay nada que quitar.")
    fuera = [str(c.lectura_id) for c in de_otro]
    sorteo.lecturas_descartadas = [*sorteo.lecturas_descartadas, *fuera]
    for c in de_otro:
        db.delete(c)
    db.flush()
    auditoria.registrar(
        db, "sorteo.lectura_descartada", "sorteo", sorteo.id, actor, {"rifa": rifa.codigo, "lecturas": fuera}
    )
    revisar(db, sorteo.id)
    db.commit()
    salida = servicio.detalle_sorteo(db, sorteo.id, actor)
    salida["mensaje"] = "Quitamos esa lectura. Clover sigue buscando el sorteo de esta rifa."
    return salida


def copia(db: Session, lectura_id: uuid.UUID) -> tuple[LecturaResultado, str]:
    """La página tal como estaba, como texto: nunca se vuelve a abrir como página."""
    lectura = db.get(LecturaResultado, lectura_id)
    if lectura is None:
        raise NoEncontrado("No encontramos esa copia.", "COPIA_NO_ENCONTRADA")
    return lectura, gzip.decompress(lectura.copia).decode("utf-8", errors="replace")


# ---- lo que ve el panel -------------------------------------------------------------------------------------------


def vista(db: Session, rifa: Rifa, sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> dict[str, Any] | None:
    if sorteo.tipo == TipoSorteo.GNA or not sorteo.loteria_codigo:
        return None
    estado = {
        f.fuente: f
        for f in db.scalars(select(FuenteLoteria).where(FuenteLoteria.loteria_codigo == sorteo.loteria_codigo))
    }
    filas = []
    for numero in (1, 2):
        f, fuente = estado.get(numero), fuentes.de(sorteo.loteria_codigo, numero)
        nombre = "Página oficial" if numero == 1 else "Segunda fuente"
        filas.append(
            {
                "fuente": numero,
                "nombre": fuente.nombre if fuente else nombre,
                "pagina": fuente.pagina if fuente else None,
                "lee_sola": bool(f and f.habilitada and fuente),
                "ultimo_intento_en": f.ultimo_intento_en.astimezone(reloj.ZONA_NEGOCIO)
                if f and f.ultimo_intento_en
                else None,
                "falla": f.ultima_falla if f else None,
            }
        )
    return {
        "duda": sorteo.duda,
        "titulo": TEXTO_DUDA[Duda(sorteo.duda)] if sorteo.duda else None,
        "decidir_antes": decidir_antes(sorteo) if sorteo.duda else None,
        "jugo_el": _otro_dia(sorteo, capturas),
        "fuentes": filas,
        "opciones": [_opcion(db, rifa, sorteo, n, c) for n, c in sorted(capturas.items())],
    }


def _opcion(db: Session, rifa: Rifa, sorteo: Sorteo, numero: int, c: CapturaResultado) -> dict[str, Any]:
    ganador, boleto = servicio.quien_ganaria(db, rifa, sorteo, c.numero_premio_mayor, c.serie)
    return {
        "fuente": numero,
        "numero_premio_mayor": c.numero_premio_mayor,
        "serie": c.serie,
        "boleto": ganador,
        "titular": boleto.titular_nombre_publico if boleto else None,
    }
