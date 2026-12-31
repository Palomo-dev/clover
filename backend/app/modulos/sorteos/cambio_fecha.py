"""Pasar el sorteo de una rifa con lotería a otro día (aprobado el 30/12/2026).

    propuesta(db, rifa)                       # el día de la rifa es festivo: a cuál se corre, según la lotería
    cambiar(db, codigo, datos, actor)         # «Verificada por Clover»: una persona, con el motivo que se lee
    pedir / «sorteo.cambiar_fecha»            # con autorización: el acto y la firma de otra persona (doble aprobación)
    descartar(db, codigo, actor)              # «La fecha está bien»
    pasar_al_dia_que_jugo(…)                  # la lotería ya jugó otro día: lo usa `lectura.decidir`
    avisar_festivos(db)                       # trabajo: una vez por rifa, antes de que llegue el día
    vista / proximas / festivos_que_mueven    # lo que muestra el panel

Clover propone; la fecha siempre la cambia una persona. Los boletos siguen valiendo con el mismo número y el cierre de
ventas no se mueve. Un sorteo con número aleatorio se reprograma en `transparencia`.
"""

import re
import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import FuenteLoteria, Loteria, ReglaFestivo
from app.modulos.rifas import azar, ciclo, garantias
from app.modulos.rifas.modelos import Rifa, TipoSorteo
from app.modulos.sorteos import fechas, fuentes, servicio
from app.modulos.sorteos.modelos import (
    CambioFechaSorteo,
    EstadoCambioFecha,
    EstadoSorteo,
    LecturaResultado,
    OrigenCaptura,
    Sorteo,
)

log = structlog.get_logger("clover.sorteos")

ACCION = "sorteo.cambiar_fecha"
PERMISO = "sorteos.confirmar"
# Con boletos vendidos o por vender: antes, la fecha la cambia quien rifa al crear su rifa.
ESTADOS = fechas.ANTES_DEL_SORTEO
MINIMO_MOTIVO, MAXIMO_MOTIVO = 10, 300
MAXIMO_DIAS = 60  # lo más lejos que se puede pasar desde la fecha que tenía
DIAS_DE_AVISO = 60  # con cuánta anticipación avisa Clover de un festivo
_DIAS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
_MESES = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)
_ENLACE = re.compile(r"^https://[^\s<>\"']{4,290}$")


def _dia(instante: datetime) -> date:
    return instante.astimezone(reloj.ZONA_NEGOCIO).date()


def dia_txt(dia: date, con_mes: bool = True) -> str:
    """«viernes 1 de enero»."""
    return f"{_DIAS[dia.weekday()]} {dia.day}" + (f" de {_MESES[dia.month - 1]}" if con_mes else "")


# ---- lo que propone Clover ----------------------------------------------------------------------------------------


def _caso_anterior(db: Session, lot: Loteria) -> dict[str, Any] | None:
    """El último festivo en que esta lotería se corrió, según lo que Clover leyó en su página."""
    lecturas = db.scalars(
        select(LecturaResultado)
        .where(LecturaResultado.loteria_codigo == lot.codigo, LecturaResultado.fuente == 1)
        .order_by(LecturaResultado.fecha_sorteo.desc())
        .limit(60)
    )
    for x in lecturas:
        normal = x.fecha_sorteo - timedelta(days=(x.fecha_sorteo.weekday() - lot.dia_semana) % 7)
        if normal != x.fecha_sorteo and (festivo := catalogo.nombre_festivo(db, normal)):
            return {
                "tocaba": normal,
                "jugo": x.fecha_sorteo,
                "festivo": festivo,
                "numero_sorteo": x.numero_sorteo,
                "lectura_id": str(x.id),
            }
    return None


def _numero_del_sorteo(db: Session, lot: Loteria, normal: date) -> str | None:
    """El número que tendrá ese sorteo, solo si el anterior ya se leyó en la página oficial."""
    previo = db.scalar(
        select(LecturaResultado)
        .where(
            LecturaResultado.loteria_codigo == lot.codigo,
            LecturaResultado.fuente == 1,
            LecturaResultado.fecha_sorteo < normal,
            LecturaResultado.fecha_sorteo >= normal - timedelta(days=7),
        )
        .order_by(LecturaResultado.fecha_sorteo.desc())
        .limit(1)
    )
    numero = previo.numero_sorteo if previo else None
    return str(int(numero) + 1) if numero and numero.isdigit() else None


def propuesta(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    """Si el día de la rifa es festivo: a cuál se corre. `despues` vacío: no sabemos qué hace esa lotería."""
    if azar.es_gna(rifa) or not rifa.loteria_codigo or rifa.estado not in ESTADOS:
        return None
    vigente = fechas.vigente(db, rifa)
    lot = db.get(Loteria, rifa.loteria_codigo)
    if vigente is None or lot is None or vigente <= reloj.ahora():
        return None
    dia = _dia(vigente)
    libres = catalogo.festivos(db, dia, dia + timedelta(days=15))
    if dia not in libres:
        return None
    juega = catalogo.dia_de_juego(lot, dia, libres)
    descartada = db.scalar(
        select(CambioFechaSorteo.id).where(
            CambioFechaSorteo.rifa_id == rifa.id,
            CambioFechaSorteo.estado == EstadoCambioFecha.DESCARTADO,
            CambioFechaSorteo.antes == vigente,
        )
    )
    if descartada is not None:
        return None
    oficial = db.get(FuenteLoteria, (lot.codigo, 1))
    corto = f"El {dia_txt(dia, False)} es festivo"
    return {
        "antes": vigente.astimezone(reloj.ZONA_NEGOCIO),
        "despues": reloj.en_bogota(juega, lot.hora_sorteo) if juega else None,
        "festivo": catalogo.nombre_festivo(db, dia),
        "loteria": lot.nombre,
        "numero_sorteo": _numero_del_sorteo(db, lot, dia),
        # La página oficial ya dice que su próximo sorteo es ese día.
        "lo_anuncia": bool(juega and oficial and oficial.proximo_sorteo == juega),
        "pagina": _pagina(lot),
        "caso_anterior": _caso_anterior(db, lot),
        "motivo": f"{corto} y la {lot.nombre} juega el {_DIAS[juega.weekday()]}" if juega else None,
    }


def _pagina(lot: Loteria) -> str | None:
    oficial = fuentes.de(lot.codigo, 1)
    return lot.resultados_url or (oficial.pagina if oficial else None)


def dias_de_juego(db: Session, rifa: Rifa, vigente: datetime | None) -> list[date]:
    """Los días en que juega la lotería y a los que se puede pasar la rifa, ya corridos por los festivos. Si se elige
    otro, el panel lo advierte: puede ser un sorteo extraordinario, y eso lo sabe la persona."""
    lot = db.get(Loteria, rifa.loteria_codigo)
    if lot is None or vigente is None:
        return []
    hoy, hasta = _dia(reloj.ahora()), _dia(vigente) + timedelta(days=MAXIMO_DIAS)
    # Una semana antes: el sorteo de un festivo que ya pasó puede jugar hoy.
    desde = hoy - timedelta(days=7)
    libres = catalogo.festivos(db, desde, hasta + timedelta(days=7))
    normales = (desde + timedelta(days=n) for n in range((hasta - desde).days + 1))
    juega = {catalogo.dia_de_juego(lot, d, libres) for d in normales if d.weekday() == lot.dia_semana}
    return sorted(d for d in juega if d is not None and hoy <= d <= hasta)


def avisar_festivos(db: Session) -> int:
    """Trabajo: el equipo se entera una vez por rifa y fecha. Hace su commit."""
    from app.modulos.acceso.notificador import notificador

    hoy = _dia(reloj.ahora())
    libres = catalogo.festivos(db, hoy, hoy + timedelta(days=DIAS_DE_AVISO))
    if not libres:
        return 0
    rifas = [
        r
        for r in db.scalars(
            select(Rifa).where(
                Rifa.estado.in_(ESTADOS), Rifa.tipo_sorteo == TipoSorteo.LOTERIA, Rifa.loteria_codigo.is_not(None)
            )
        )
        if (v := fechas.vigente(db, r)) is not None and _dia(v) in libres
    ]
    nuevas: list[str] = []
    for rifa in rifas:
        p = propuesta(db, rifa)
        if p is None:
            continue
        marca = p["antes"].date().isoformat()
        ya = db.scalar(
            select(EventoAuditoria.id)
            .where(
                EventoAuditoria.entidad == "rifa",
                EventoAuditoria.entidad_id == rifa.codigo,
                EventoAuditoria.accion == "sorteo.festivo_avisado",
                EventoAuditoria.datos["fecha"].as_string() == marca,
            )
            .limit(1)
        )
        if ya is not None:
            continue
        despues = p["despues"]
        auditoria.registrar(
            db,
            "sorteo.festivo_avisado",
            "rifa",
            rifa.codigo,
            None,
            {"fecha": marca, "propuesta": despues.date().isoformat() if despues else None, "festivo": p["festivo"]},
        )
        sigue = (
            f"la {p['loteria']} juega el {dia_txt(despues.date())}."
            if despues
            else f"no sabemos qué hace la {p['loteria']}: pregúntale."
        )
        nuevas.append(f"{rifa.codigo} · {rifa.nombre_premio}: el {dia_txt(p['antes'].date())} es festivo y {sigue}")
    if nuevas:
        asunto = "Una rifa cae en festivo" if len(nuevas) == 1 else f"{len(nuevas)} rifas caen en festivo"
        texto = "\n".join([*nuevas, "", "Entra al panel, en Sorteos, y decide si cambias la fecha."])
        for u in permisos.personas_con(db, PERMISO):
            if not u.correo:
                continue
            try:
                with db.begin_nested():
                    notificador().enviar(db, "correo", u.correo, asunto, texto)
            except Exception:  # la propuesta queda igual en el panel, a la vista
                log.exception("festivo_sin_correo", rifas=len(nuevas))
    db.commit()
    return len(nuevas)


# ---- cambiar la fecha -----------------------------------------------------------------------------------------------


def _error(codigo: str, mensaje: str, campo: str, **detalles: Any) -> ErrorClover:
    return ErrorClover(codigo, mensaje, 422, detalles={"campo": campo, **detalles})


def _motivo(texto: Any) -> str:
    motivo = re.sub(r"\s+", " ", str(texto or "")).strip().rstrip(".")
    if not MINIMO_MOTIVO <= len(motivo) <= MAXIMO_MOTIVO:
        raise _error(
            "MOTIVO_REQUERIDO",
            f"Escribe el motivo: lo leen los compradores (entre {MINIMO_MOTIVO} y {MAXIMO_MOTIVO} caracteres).",
            "motivo",
        )
    return motivo


def _enlace(texto: Any) -> str | None:
    enlace = str(texto or "").strip()
    if enlace and not _ENLACE.match(enlace):
        raise _error("ENLACE_INVALIDO", "Escribe la dirección completa del aviso: empieza por https://.", "enlace")
    return enlace or None


def _programado(db: Session, rifa: Rifa) -> Sorteo | None:
    return db.scalar(
        select(Sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO).with_for_update()
    )


def _exigir_cambiable(db: Session, rifa: Rifa) -> datetime:
    if azar.es_gna(rifa) or not rifa.loteria_codigo:
        raise Conflicto(
            "SIN_LOTERIA",
            "Esta rifa no juega con una lotería: su sorteo se reprograma en Sorteos con número aleatorio.",
        )
    vigente = fechas.vigente(db, rifa)
    if rifa.estado not in ESTADOS or vigente is None:
        raise Conflicto("FECHA_NO_CAMBIA", "Solo se cambia la fecha de una rifa que está en venta o espera su sorteo.")
    return vigente


def _jugo_ese_dia(db: Session, loteria: str | None, dia: date) -> bool:
    return (
        db.scalar(
            select(LecturaResultado.id)
            .where(LecturaResultado.loteria_codigo == loteria, LecturaResultado.fecha_sorteo == dia)
            .limit(1)
        )
        is not None
    )


def _nueva(db: Session, rifa: Rifa, vigente: datetime, dia: Any) -> datetime:
    """La fecha nueva con la hora de la lotería. Puede ser un día que ya pasó solo si la lotería jugó ese día."""
    try:
        dia = dia if isinstance(dia, date) else date.fromisoformat(str(dia or ""))
    except ValueError as e:
        raise _error("FECHA_REQUERIDA", "Elige la nueva fecha.", "fecha") from e
    if dia == _dia(vigente):
        raise _error("FECHA_IGUAL", "Esa es la fecha que ya tiene la rifa.", "fecha")
    lot = db.get(Loteria, rifa.loteria_codigo)
    assert lot is not None
    nueva = reloj.en_bogota(dia, lot.hora_sorteo)
    if rifa.cierre_ventas_en is not None and nueva <= rifa.cierre_ventas_en:
        raise _error(
            "FECHA_ANTES_DEL_CIERRE", "El sorteo tiene que ser después de cerrar las ventas. Elige otra fecha.", "fecha"
        )
    if nueva <= reloj.ahora() and not _jugo_ese_dia(db, rifa.loteria_codigo, dia):
        raise _error("FECHA_PASADA", "Esa fecha ya pasó. Elige otra.", "fecha")
    if dia > _dia(vigente) + timedelta(days=MAXIMO_DIAS):
        raise _error("FECHA_MUY_LEJOS", f"Elige una fecha a máximo {MAXIMO_DIAS} días de la que tenía.", "fecha")
    return nueva


def _sin_escribir(db: Session, sorteo: Sorteo | None, dia: date) -> None:
    """Una captura de otro día no sirve para el nuevo. Lo que leyó Clover se quita; lo que escribió una persona, no se
    borra: primero hay que resolverlo."""
    if sorteo is None:
        return
    for c in servicio.capturas_de(db, sorteo.id).values():
        if c.fecha_sorteo_loteria == dia:
            continue
        if c.origen == OrigenCaptura.PERSONA:
            raise Conflicto(
                "SORTEO_YA_CAPTURADO", "Alguien ya escribió el resultado de este sorteo: la fecha no se cambia así."
            )
        db.delete(c)
    db.flush()


def _aplicar(
    db: Session,
    rifa: Rifa,
    nueva: datetime,
    motivo: str,
    enlace: str | None,
    actor: Any,
    *,
    acto: str | None = None,
    aprobacion: Aprobacion | None = None,
) -> CambioFechaSorteo:
    vigente = _exigir_cambiable(db, rifa)
    sorteo = _programado(db, rifa)
    _sin_escribir(db, sorteo, _dia(nueva))
    if sorteo is not None:
        sorteo.fecha_sorteo = nueva
        sorteo.duda = sorteo.duda_desde = None
    if sorteo is None or sorteo.intento == 1:
        rifa.fecha_sorteo = nueva  # un «se sortea de nuevo» no cambia la fecha del primer sorteo
    cambio = CambioFechaSorteo(
        rifa_id=rifa.id,
        estado=EstadoCambioFecha.APLICADO,
        antes=vigente,
        despues=nueva,
        intento=sorteo.intento if sorteo else 1,
        motivo=motivo,
        enlace=enlace,
        acto=acto,
        aprobacion=aprobacion.codigo if aprobacion else None,
        pedido_por=aprobacion.pedida_por if aprobacion else None,
        hecho_por=getattr(actor, "id", None),
        hecho_en=reloj.ahora(),
    )
    db.add(cambio)
    db.flush()
    auditoria.registrar(
        db,
        "sorteo.fecha_cambiada",
        "rifa",
        rifa.codigo,
        actor,
        {
            "antes": vigente.isoformat(),
            "despues": nueva.isoformat(),
            "motivo": motivo,
            "enlace": enlace,
            "acto": acto,
            "aprobacion": cambio.aprobacion,
            "intento": cambio.intento,
        },
    )
    eventos.publicar(
        db,
        "sorteo.reprogramado",
        {
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "nueva_fecha": nueva.isoformat(),
            "antes": vigente.isoformat(),
            "motivo": motivo,
            "cambio_id": str(cambio.id),
            "acto": acto,
        },
    )
    return cambio


def cambiar(db: Session, codigo: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    vigente = _exigir_cambiable(db, rifa)
    if not garantias.es_verificada(rifa):
        raise Conflicto(
            "CAMBIO_CON_DOS_FIRMAS",
            "Esta rifa tiene autorización: el cambio de fecha lleva el acto y la firma de otra persona.",
        )
    nueva = _nueva(db, rifa, vigente, datos.get("fecha"))
    _aplicar(db, rifa, nueva, _motivo(datos.get("motivo")), _enlace(datos.get("enlace")), actor)
    db.commit()
    return detalle(db, codigo, actor)


def pasar_al_dia_que_jugo(
    db: Session, rifa: Rifa, sorteo: Sorteo, dia: date, motivo: Any, enlace: Any, actor: Any
) -> None:
    """La lotería ya jugó otro día y una persona lo acepta al confirmar el resultado. No hace commit."""
    if not garantias.es_verificada(rifa):
        raise Conflicto(
            "CAMBIO_CON_DOS_FIRMAS",
            "Esta rifa tiene autorización: primero pide el cambio de fecha con su acto. Cuando otra persona lo firme, "
            "confirmas el resultado.",
        )
    nueva = _nueva(db, rifa, sorteo.fecha_sorteo, dia)
    _aplicar(db, rifa, nueva, _motivo(motivo), _enlace(enlace), actor)


def descartar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    """«La fecha está bien»: Clover no vuelve a proponer este cambio."""
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    vigente = _exigir_cambiable(db, rifa)
    if propuesta(db, rifa) is None:
        raise Conflicto("SIN_PROPUESTA", "Clover no está proponiendo ningún cambio de fecha en esta rifa.")
    db.add(
        CambioFechaSorteo(
            rifa_id=rifa.id,
            estado=EstadoCambioFecha.DESCARTADO,
            antes=vigente,
            hecho_por=actor.id,
            hecho_en=reloj.ahora(),
        )
    )
    auditoria.registrar(db, "sorteo.fecha_confirmada", "rifa", rifa.codigo, actor, {"fecha": vigente.isoformat()})
    db.commit()
    return detalle(db, codigo, actor)


# ---- con autorización: el acto y dos firmas -------------------------------------------------------------------------


def _validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, objeto_id)
    vigente = _exigir_cambiable(db, rifa)
    if garantias.es_verificada(rifa):
        raise Conflicto("SIN_SEGUNDA_FIRMA", "Esta rifa no necesita otra firma: cambia la fecha directamente.")
    acto = str(datos.get("acto") or "").strip()
    if not 3 <= len(acto) <= 80:
        raise _error(
            "ACTO_REQUERIDO", "Escribe el acto que autoriza el cambio, por ejemplo «Acto 0412 de 2026».", "acto"
        )
    return {
        "rifa_codigo": rifa.codigo,
        "antes": vigente.isoformat(),
        "despues": _nueva(db, rifa, vigente, datos.get("fecha")).isoformat(),
        "motivo": _motivo(datos.get("motivo")),
        "enlace": _enlace(datos.get("enlace")),
        "acto": acto,
    }


def _al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    datos = ap.datos or {}
    rifa = ciclo.obtener(db, ap.objeto_id, bloquear=True)
    vigente = _exigir_cambiable(db, rifa)
    if vigente != datetime.fromisoformat(datos["antes"]):
        raise Conflicto(
            "FECHA_CAMBIO_ENTRE_TANTO", "La fecha de la rifa cambió después de este pedido. Recházalo y pide uno nuevo."
        )
    nueva = _nueva(db, rifa, vigente, _dia(datetime.fromisoformat(datos["despues"])))
    _aplicar(db, rifa, nueva, datos["motivo"], datos.get("enlace"), actor, acto=datos["acto"], aprobacion=ap)
    return {"rifa_codigo": rifa.codigo, "despues": nueva.isoformat()}


DEFINICION = aprobaciones.registrar_accion(
    ACCION,
    "rifa",
    PERMISO,
    PERMISO,
    _al_aprobar,
    _validar_pedido,
    lista_motivos="cambio_fecha",
    titulo="Cambiar la fecha de un sorteo",
)


def pedir(db: Session, codigo: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    """Primera firma. El motivo es el que leerán los compradores."""
    motivo = _motivo(datos.get("motivo"))
    rifa = ciclo.obtener(db, codigo)
    p = propuesta(db, rifa)
    lista = "festivo" if p is not None else "loteria_cambio"
    aprobaciones.pedir(db, actor, ACCION, rifa.codigo, lista, motivo, datos)
    return detalle(db, codigo, actor)


def _pendiente(db: Session, codigo: str) -> Aprobacion | None:
    return db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION,
            Aprobacion.objeto_id == codigo,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )


# ---- lo que ven el panel, quien rifa y quien compró --------------------------------------------------------------


def ultimo(db: Session, rifa: Rifa) -> CambioFechaSorteo | None:
    """El cambio que explica la fecha de hoy, si lo hubo."""
    cambio = fechas.cambios(db, [rifa.id]).get(rifa.id)
    return cambio if cambio is not None and cambio.despues == fechas.vigente(db, rifa) else None


def _compradores(db: Session, rifa: Rifa) -> int:
    return (
        db.scalar(
            select(func.count(func.distinct(Boleto.titular_id))).where(
                Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO
            )
        )
        or 0
    )


def _avisados(db: Session, cambio: CambioFechaSorteo) -> dict[str, Any] | None:
    from app.modulos.avisos.modelos import AvisoDifusion

    dif = db.scalar(select(AvisoDifusion).where(AvisoDifusion.clave == clave_aviso(cambio.id)))
    return {"avisados": dif.avisados, "terminado": dif.terminada_en is not None} if dif else None


def clave_aviso(cambio_id: uuid.UUID | str) -> str:
    return f"cambio_fecha:{cambio_id}"


def _persona(db: Session, usuario_id: uuid.UUID | None) -> dict[str, str] | None:
    return servicio.persona(db, usuario_id)


def vista(db: Session, rifa: Rifa, usuario: Any) -> dict[str, Any] | None:
    """La fecha de una rifa con lotería: lo que propone Clover, lo pedido, lo que ya cambió y quién puede."""
    if azar.es_gna(rifa) or not rifa.loteria_codigo or rifa.fecha_sorteo is None:
        return None
    con_autorizacion = not garantias.es_verificada(rifa)
    ap = _pendiente(db, rifa.codigo) if con_autorizacion else None
    tiene = usuario is not None and permisos.puede(db, usuario, PERMISO)
    razon = None
    if rifa.estado not in ESTADOS:
        razon = "Solo se cambia la fecha de una rifa que está en venta o espera su sorteo."
    elif not tiene:
        razon = "Tu rol no puede cambiar la fecha de un sorteo."
    elif ap is not None:
        razon = "Ya hay un cambio de fecha esperando la segunda firma."
    cambios = list(
        db.scalars(
            select(CambioFechaSorteo)
            .where(CambioFechaSorteo.rifa_id == rifa.id, CambioFechaSorteo.estado == EstadoCambioFecha.APLICADO)
            .order_by(CambioFechaSorteo.hecho_en.desc())
        )
    )
    vigente = fechas.vigente(db, rifa)
    cierre = rifa.cierre_ventas_en
    return {
        "vigente": vigente.astimezone(reloj.ZONA_NEGOCIO) if vigente else None,
        "cierre_ventas_en": cierre.astimezone(reloj.ZONA_NEGOCIO) if cierre else None,
        "con_autorizacion": con_autorizacion,
        "propuesta": propuesta(db, rifa) if ap is None else None,
        "pendiente": aprobaciones.salida(db, ap, usuario) if ap is not None and usuario is not None else None,
        "puedes_cambiar": razon is None,
        "razon": razon,
        "compradores": _compradores(db, rifa),
        # También mientras espera la segunda firma: quien firma tiene que ver si ese día no juega.
        "dias_de_juego": dias_de_juego(db, rifa, vigente) if razon is None or (tiene and ap is not None) else [],
        "cambios": [
            {
                "antes": c.antes.astimezone(reloj.ZONA_NEGOCIO),
                "despues": c.despues.astimezone(reloj.ZONA_NEGOCIO) if c.despues else None,
                "motivo": c.motivo,
                "enlace": c.enlace,
                "acto": c.acto,
                "pedido_por": _persona(db, c.pedido_por),
                "hecho_por": _persona(db, c.hecho_por),
                "hecho_en": c.hecho_en.astimezone(reloj.ZONA_NEGOCIO),
                "avisos": _avisados(db, c),
            }
            for c in cambios
        ],
    }


def _fila(db: Session, rifa: Rifa, vendidos: int) -> dict[str, Any]:
    vigente = fechas.vigente(db, rifa)
    lot = db.get(Loteria, rifa.loteria_codigo) if rifa.loteria_codigo else None
    pendiente = _pendiente(db, rifa.codigo) is not None
    return {
        "rifa_codigo": rifa.codigo,
        "rifa_nombre": rifa.nombre_premio,
        "rifa_estado": rifa.estado,
        "loteria_codigo": rifa.loteria_codigo,
        "loteria": lot.nombre if lot else (rifa.loteria_codigo or ""),
        "fecha_sorteo": vigente.astimezone(reloj.ZONA_NEGOCIO) if vigente else None,
        "vendidos": vendidos,
        "emitidos": rifa.cantidad_boletos,
        "verificada": garantias.es_verificada(rifa),
        "cambia_de_dia": not pendiente and propuesta(db, rifa) is not None,
        "espera_firma": pendiente,
        "fecha_cambiada": ultimo(db, rifa) is not None,
    }


def proximas(db: Session, desde: int = 0, limite: int = 20) -> tuple[list[dict[str, Any]], int]:
    """Las rifas con lotería que todavía no juegan, por fecha. Incluye las que siguen en venta."""
    vigente = fechas.vigente_sql()
    filtro = (
        Rifa.estado.in_(ESTADOS),
        Rifa.tipo_sorteo == TipoSorteo.LOTERIA,
        vigente > reloj.ahora(),
    )
    total = db.scalar(select(func.count()).select_from(Rifa).where(*filtro)) or 0
    rifas = list(db.scalars(select(Rifa).where(*filtro).order_by(vigente, Rifa.codigo).offset(desde).limit(limite)))
    ventas = numeros.ventas(db, [r.id for r in rifas]) if rifas else {}
    return [_fila(db, r, ventas.get(r.id, (0, 0))[0]) for r in rifas], total


def detalle(db: Session, codigo: str, usuario: Any) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo)
    vendidos = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]
    rifador = _persona(db, rifa.rifador_id)
    return {
        **_fila(db, rifa, vendidos),
        "rifador": rifador["nombre"] if rifador else None,
        "como_se_gana": servicio.como_se_gana(db, rifa),
        "fecha": vista(db, rifa, usuario),
        "historial": _historial(db, rifa),
    }


_HISTORIAL = ("sorteo.festivo_avisado", "sorteo.fecha_cambiada", "sorteo.fecha_confirmada")


def _historial(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    filas = db.scalars(
        select(EventoAuditoria)
        .where(
            EventoAuditoria.entidad == "rifa",
            EventoAuditoria.entidad_id == rifa.codigo,
            EventoAuditoria.accion.in_(_HISTORIAL),
        )
        .order_by(EventoAuditoria.id.desc())
        .limit(20)
    )
    salida = []
    for ev in filas:
        d = ev.datos or {}
        if ev.accion == "sorteo.festivo_avisado":
            que = f"avisó que el {date.fromisoformat(d['fecha']):%d/%m} es festivo"
        elif ev.accion == "sorteo.fecha_cambiada":
            antes, despues = (_dia(datetime.fromisoformat(d[k])) for k in ("antes", "despues"))
            que = f"cambió la fecha del {antes:%d/%m} al {despues:%d/%m}"
        else:
            que = f"dejó la fecha del {_dia(datetime.fromisoformat(d['fecha'])):%d/%m}"
        salida.append(
            {"cuando": ev.ocurrido_en.astimezone(reloj.ZONA_NEGOCIO), "quien": _persona(db, ev.actor_id), "que": que}
        )
    return salida


def festivos_que_mueven(db: Session, meses: int = 6) -> list[dict[str, Any]]:
    """Configuración › Loterías: los festivos que caen el día de una lotería, y qué falta para cada uno."""
    hoy = _dia(reloj.ahora())
    libres = catalogo.festivos(db, hoy, hoy + timedelta(days=31 * meses))
    lots = list(db.scalars(select(Loteria).where(Loteria.habilitada).order_by(Loteria.codigo)))
    salida = []
    for dia in sorted(libres):
        for lot in lots:
            if dia.weekday() != lot.dia_semana:
                continue
            juega = catalogo.dia_de_juego(lot, dia, libres)
            oficial = db.get(FuenteLoteria, (lot.codigo, 1))
            inicio, fin = reloj.en_bogota(dia, time(0)), reloj.en_bogota(dia + timedelta(days=1), time(0))
            vigente = fechas.vigente_sql()
            rifas = db.scalars(
                select(Rifa).where(
                    Rifa.estado.in_(ESTADOS), Rifa.loteria_codigo == lot.codigo, vigente >= inicio, vigente < fin
                )
            )
            salida.append(
                {
                    "festivo": dia,
                    "nombre": catalogo.nombre_festivo(db, dia),
                    "loteria": lot.nombre,
                    "loteria_codigo": lot.codigo,
                    "juega_el": juega if lot.regla_festivo != ReglaFestivo.SIN_REGLA else None,
                    "lo_anuncia": bool(juega and oficial and oficial.proximo_sorteo == juega),
                    "rifas_por_mover": sum(propuesta(db, r) is not None for r in rifas),
                }
            )
    return salida
