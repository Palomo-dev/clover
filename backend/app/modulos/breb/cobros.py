"""Lo que se espera de quien eligió pagar con la llave Bre-B.

Cada compra pide el precio menos 1 a 99 pesos: con ese valor exacto se reconoce la transferencia. Esos pesos los pone
Clover (`pagos.aporte`), así que al rifador le llega el precio completo. En una llave no hay dos compras esperando el
mismo valor: lo cuida la base, y con los 99 ocupados ese medio no se ofrece hasta que se desocupe uno.

    espera            vence_en (15 min)
    «Ya transferí»    hasta (20 min más): la reserva de los números dura lo mismo
    después           el pago sigue abierto 24 horas: si la plata llega y los números están libres, se entregan; si no,
                      se devuelve
"""

import random
import re
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.externos import OrdenRechazada
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import EstadoReserva, Reserva
from app.modulos.breb import bancos, comun
from app.modulos.breb.modelos import (
    BrebCobro,
    BrebCorreo,
    BrebLlave,
    BrebTransferencia,
    EstadoCobro,
    EstadoCorreo,
    EstadoLlave,
    EstadoTransferencia,
)
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, MedioPago, Pago, TipoPago
from app.modulos.pagos.pasarela import (
    Cobro,
    CobroAbierto,
    DatosDeCobro,
    Formulario,
    LineaReporte,
    OrdenDevolucion,
    Pagador,
    RespuestaContracargo,
)
from app.modulos.pagos.pasarela import (
    EstadoCobro as EstadoEnPasarela,
)
from app.modulos.rifas.modelos import Rifa

MEDIO = MedioPago.BRE_B.value
_MINIMO = 1_000  # por debajo, los pesos que se descuentan ya se notarían
E_ = EstadoCobro
T_ = EstadoTransferencia


# ---- quién responde por estos pagos ante el resto de Clover -------------------------------------------------------


class Directa:
    """No es una pasarela: la plata llega derecho a la cuenta de Clover. Cumple su interfaz para que el pago, el corte
    diario y las devoluciones sean los de siempre. No recibe avisos ni devuelve: eso lo hace una persona en el banco."""

    nombre = MEDIO
    real = True
    medios = frozenset({MEDIO})

    def exigir_listo(self) -> None:
        return None

    def crear_cobro(self, cobro: Cobro) -> CobroAbierto:
        raise OrdenRechazada("La llave Bre-B no tiene página de pago.")

    def formulario(self, medio: str, pagador: Pagador) -> Formulario | None:
        return None

    def cobrar(self, cobro: Cobro, datos: DatosDeCobro, pagador: Pagador) -> EstadoEnPasarela:
        raise OrdenRechazada("La llave Bre-B no cobra: la persona transfiere.")

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> EstadoEnPasarela:
        return EstadoEnPasarela("pendiente")

    def devolver(self, orden: OrdenDevolucion) -> str:
        raise OrdenRechazada("Lo que entra por la llave Bre-B se devuelve desde el banco.")

    def leer_reporte(self, db: Session, desde: datetime | None, hasta: datetime) -> list[LineaReporte]:
        """Lo que confirmaron los correos del banco. Que de verdad haya entrado lo dice el extracto."""
        q = (
            select(BrebTransferencia, Pago.referencia)
            .join(Pago, Pago.id == BrebTransferencia.pago_id)
            .where(
                BrebTransferencia.estado == T_.CONFIRMADA,
                Pago.estado != EstadoPago.PENDIENTE,
                Pago.resuelto_en < hasta,
                *([Pago.resuelto_en >= desde] if desde else []),
            )
        )
        return [
            LineaReporte("cobro", referencia, f"BREB-{t.id.hex}", int(t.valor or 0), t.hora, costo=0)
            for t, referencia in db.execute(q)
        ]

    def responder_contracargo(self, respuesta: RespuestaContracargo) -> str:
        raise OrdenRechazada("Una transferencia no tiene contracargos.")


# ---- ¿se puede ofrecer? -------------------------------------------------------------------------------------------


def llave_activa(db: Session) -> BrebLlave | None:
    return db.scalar(select(BrebLlave).where(BrebLlave.estado == EstadoLlave.ACTIVA))


def normal(llave: str) -> str:
    return "".join(llave.split()).casefold()


def es_de(llave: BrebLlave, tipo: str, destino: str) -> bool:
    if tipo == "cuenta":
        return bool(llave.cuenta_final) and llave.cuenta_final == destino
    return normal(llave.llave) == normal(destino)


def con_correo(db: Session, llave: BrebLlave) -> bool:
    """Hay un correo aprobado que avisa de esa llave, y Clover sabe leer ese banco."""
    activos = db.scalars(select(BrebCorreo).where(BrebCorreo.estado == EstadoCorreo.ACTIVO))
    return any(c.banco in bancos.FORMATOS and es_de(llave, c.destino_tipo, c.destino) for c in activos)


def que_falta(db: Session) -> list[str]:
    """Para prenderla. Vacío: está lista."""
    from app.modulos.breb.buzon import buzon

    falta = []
    llave = llave_activa(db)
    if llave is None:
        falta.append("Poner la llave de Clover y que la apruebe otra persona.")
    elif not con_correo(db, llave):
        falta.append("Conectar y aprobar un correo del banco que avise de esa llave.")
    if buzon() is None:
        falta.append("Configurar de dónde se leen los correos (CLOVER_BREB_BUZON).")
    return falta


def _ocupados(db: Session, llave: BrebLlave, precio: int) -> set[int]:
    return set(
        db.scalars(
            select(BrebCobro.valor).where(
                BrebCobro.llave_id == llave.id,
                BrebCobro.estado == E_.ESPERANDO,
                BrebCobro.valor.between(precio - 99, precio - 1),
            )
        )
    )


def _lista(db: Session) -> BrebLlave | None:
    if not comun.parametro(db, "breb_activo"):
        return None
    llave = llave_activa(db)
    return llave if llave is not None and not que_falta(db) else None


def se_ofrece(db: Session, monto: int) -> bool:
    if monto < _MINIMO:
        return False
    llave = _lista(db)
    return llave is not None and len(_ocupados(db, llave, monto)) < 99


# ---- empezar -----------------------------------------------------------------------------------------------------


def _escoger_valor(db: Session, llave: BrebLlave, precio: int) -> int:
    """Uno libre, y de esos el que lleve más tiempo sin usarse: así una transferencia que llega tarde casi nunca se
    puede confundir con la de otra persona."""
    ocupados = _ocupados(db, llave, precio)
    libres = [precio - d for d in range(1, 100) if precio - d not in ocupados]
    if not libres:
        raise Conflicto(
            "BREB_OCUPADA",
            "Ahora hay muchas personas pagando este valor con llave. Espera unos minutos o elige otra forma de pagar.",
        )
    ultimo = (
        select(BrebCobro.valor, func.max(BrebCobro.creado_en))
        .where(
            BrebCobro.llave_id == llave.id,
            BrebCobro.valor.in_(libres),
            BrebCobro.creado_en > reloj.ahora() - timedelta(days=7),
        )
        .group_by(BrebCobro.valor)
    )
    usados = {valor: cuando for valor, cuando in db.execute(ultimo)}
    nuevos = [v for v in libres if v not in usados]
    return random.SystemRandom().choice(nuevos) if nuevos else min(libres, key=lambda v: usados[v])


def abrir(db: Session, reserva: Reserva, usuario: Any, tope: datetime | None, detalle: dict[str, Any]) -> Pago:
    llave = _lista(db) if reserva.monto_total >= _MINIMO else None
    if llave is None:
        raise Conflicto("BREB_NO_DISPONIBLE", "Ahora no se puede pagar con llave Bre-B. Elige otra forma de pagar.")
    suyos = (
        select(func.count())
        .select_from(BrebCobro)
        .join(Pago, Pago.id == BrebCobro.pago_id)
        .where(Pago.pagador_id == usuario.id, BrebCobro.estado == E_.ESPERANDO)
    )
    if (db.scalar(suyos) or 0) >= int(comun.parametro(db, "breb_cobros_por_persona")):
        raise Conflicto(
            "BREB_MUCHAS_ESPERANDO",
            "Ya tienes varias transferencias esperando. Termina una o elige otra forma de pagar.",
        )
    ahora = reloj.ahora()
    vence = ahora + timedelta(minutes=int(comun.parametro(db, "breb_espera_minutos")))
    # Dejarla y pedirla de nuevo no guarda los números sin fin: cuenta desde la primera vez en esta reserva.
    primera = db.scalar(
        select(func.min(BrebCobro.creado_en))
        .join(Pago, Pago.id == BrebCobro.pago_id)
        .where(Pago.reserva_id == reserva.id)
    )
    if primera is not None:
        vence = min(vence, primera + _todo_el_tiempo(db))
    if tope is not None:
        vence = min(vence, tope)
    if vence < ahora + timedelta(minutes=1):
        raise Conflicto("BREB_SIN_TIEMPO", "Ya no alcanza el tiempo para transferir. Elige otra forma de pagar.")
    # De a uno por llave, antes de la bitácora: dos compras a la vez no escogen el mismo valor.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:c, 0))"), {"c": f"breb:{llave.id}"})
    precio = reserva.monto_total
    valor = _escoger_valor(db, llave, precio)
    pago = pagos.crear_pago(
        db,
        tipo=TipoPago.COMPRA_BOLETOS,
        monto=valor,
        medio=MEDIO,
        pagador=usuario,
        rifa_id=reserva.rifa_id,
        reserva_id=reserva.id,
        detalle=detalle,
        con_pasarela=MEDIO,
        aporte=precio - valor,
    )
    db.add(
        BrebCobro(
            id=uuid.uuid4(),
            pago_id=pago.id,
            llave_id=llave.id,
            precio=precio,
            descuento=precio - valor,
            valor=valor,
            estado=E_.ESPERANDO,
            creado_en=ahora,
            vence_en=vence,
            hasta=vence,
        )
    )
    reserva.expira_en = vence
    db.flush()
    return pago


def _todo_el_tiempo(db: Session) -> timedelta:
    minutos = int(comun.parametro(db, "breb_espera_minutos")) + int(comun.parametro(db, "breb_gracia_minutos"))
    return timedelta(minutes=minutos)


# ---- mientras se espera --------------------------------------------------------------------------------------------


def de_pago(db: Session, pago_id: uuid.UUID, bloquear: bool = False) -> BrebCobro | None:
    q = select(BrebCobro).where(BrebCobro.pago_id == pago_id)
    return db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)


def en_curso(db: Session, pago: Pago) -> bool:
    c = de_pago(db, pago.id) if pago.medio == MEDIO and pago.estado == EstadoPago.PENDIENTE else None
    if c is None:
        return False
    return c.estado == E_.REVISION or (c.estado == E_.ESPERANDO and reloj.ahora() < c.hasta)


def _bloquear_suyo(db: Session, referencia: str, usuario: Any) -> tuple[Pago, BrebCobro]:
    pago = pagos.bloquear(db, referencia)
    cobro = de_pago(db, pago.id, bloquear=True) if pago is not None and pago.pagador_id == usuario.id else None
    if pago is None or cobro is None:
        db.rollback()
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    return pago, cobro


def ya_transferi(db: Session, usuario: Any, referencia: str) -> None:
    """La persona dice que ya transfirió: se le guardan los números un rato más mientras llega el aviso del banco."""
    pago, cobro = _bloquear_suyo(db, referencia, usuario)
    if cobro.avisado_en is not None or pago.estado != EstadoPago.PENDIENTE or cobro.estado == E_.REVISION:
        db.commit()  # otra vez el mismo botón, o ya se resolvió: la pantalla muestra cómo va
        return
    if cobro.estado == E_.CERRADO:
        db.rollback()
        raise Conflicto("BREB_CERRADA", "Ese pago ya se cerró. Si transferiste, te devolvemos tu plata.")
    ahora = reloj.ahora()
    cobro.avisado_en = ahora
    reserva = db.scalar(select(Reserva).where(Reserva.id == pago.reserva_id).with_for_update())
    if cobro.estado == E_.ESPERANDO and ahora < cobro.vence_en:
        cobro.hasta = cobro.vence_en + timedelta(minutes=int(comun.parametro(db, "breb_gracia_minutos")))
        cierre = db.scalar(select(Rifa.cierre_ventas_en).where(Rifa.id == pago.rifa_id))
        if cierre is not None:
            cobro.hasta = max(cobro.vence_en, min(cobro.hasta, cierre))
        if reserva is not None and reserva.estado == EstadoReserva.ACTIVA:
            reserva.expira_en = cobro.hasta
    auditoria.registrar(db, "breb.ya_transferi", "pago", referencia, usuario, {"valor": cobro.valor})
    db.commit()


def dejar(db: Session, pago: Pago, aunque_aviso: bool = False) -> None:
    """La persona va a pagar de otra forma, o canceló. Si la plata llega igual, se le devuelve."""
    if pago.medio != MEDIO or pago.estado != EstadoPago.PENDIENTE:
        return
    fila = pagos.bloquear(db, pago.referencia)
    cobro = de_pago(db, pago.id, bloquear=True)
    if fila is None or cobro is None or fila.estado != EstadoPago.PENDIENTE:
        db.commit()
        return
    if cobro.estado == E_.REVISION or (cobro.avisado_en is not None and not aunque_aviso):
        en_revision = cobro.estado == E_.REVISION
        db.rollback()
        if en_revision:
            raise Conflicto("BREB_EN_REVISION", "Tu transferencia llegó y la estamos revisando. Espera la respuesta.")
        raise Conflicto(
            "BREB_YA_TRANSFERISTE",
            "Nos dijiste que ya transferiste y estamos buscando tu plata. Espera un momento antes de pagar otra vez.",
            detalles={"referencia": pago.referencia},
        )
    _cerrar(db, fila, cobro, "La persona eligió otra forma de pagar.", f"DEJADO-{fila.referencia}", True)


def _cerrar(db: Session, pago: Pago, cobro: BrebCobro, motivo: str, evento: str, callado: bool) -> None:
    """El pago termina sin plata. Desde aquí, si llega, se devuelve. Hace commit."""
    cobro.estado = E_.CERRADO
    if callado:
        pago.detalle = {**(pago.detalle or {}), "dejado": True}
    db.flush()
    pagos.aplicar_resultado(
        db,
        {
            "evento_id": evento,
            "referencia": pago.referencia,
            "resultado": "rechazado",
            "motivo": motivo,
            "origen": "breb",
        },
    )


def vencer(db: Session) -> int:
    """Trabajo: suelta los valores que ya nadie va a transferir y, al día siguiente, cierra lo que nunca llegó."""
    ahora = reloj.ahora()
    vencidos = db.scalars(
        select(BrebCobro)
        .where(BrebCobro.estado == E_.ESPERANDO, BrebCobro.hasta <= ahora)
        .order_by(BrebCobro.hasta)
        .limit(200)
        .with_for_update(skip_locked=True)
    ).all()
    for c in vencidos:
        c.estado = E_.VENCIDO
    db.commit()
    limite = ahora - timedelta(hours=int(comun.parametro(db, "breb_tarde_horas")))
    viejos = db.scalars(
        select(Pago.referencia)
        .join(BrebCobro, BrebCobro.pago_id == Pago.id)
        .where(Pago.estado == EstadoPago.PENDIENTE, BrebCobro.estado == E_.VENCIDO, BrebCobro.creado_en <= limite)
        .order_by(BrebCobro.creado_en)
        .limit(100)
    ).all()
    db.commit()
    for referencia in viejos:
        pago = pagos.bloquear(db, referencia)
        cobro = de_pago(db, pago.id, bloquear=True) if pago is not None else None
        if pago is None or cobro is None or pago.estado != EstadoPago.PENDIENTE or cobro.estado != E_.VENCIDO:
            db.commit()
            continue
        # A quien nunca dijo que transfirió no se le avisa un rechazo: simplemente no pagó.
        callado = cobro.avisado_en is None
        _cerrar(db, pago, cobro, "No nos llegó la transferencia.", f"BREB-SIN-LLEGAR-{referencia}", callado)
    return len(vencidos) + len(viejos)


# ---- a dónde se le devuelve ---------------------------------------------------------------------------------------

_LLAVES = (
    re.compile(r"@[A-Za-z0-9._\-]{3,30}"),  # alfanumérica
    re.compile(r"3\d{9}"),  # celular
    re.compile(r"\d{5,11}"),  # documento
    re.compile(r"[^@\s]{1,64}@[^@\s]+\.[A-Za-z]{2,}"),
)


def _llave_valida(texto: str) -> str:
    limpia = texto.strip().removeprefix("+57").strip()
    if "@" not in limpia:
        limpia = re.sub(r"[\s.\-]", "", limpia)
    if len(limpia) > 92 or not any(p.fullmatch(limpia) for p in _LLAVES):
        raise ErrorClover(
            "LLAVE_INVALIDA",
            "Esa llave no parece completa. Escribe tu celular, tu correo, tu documento o tu llave con @.",
            422,
            detalles={"campo": "llave"},
        )
    return limpia


def tapar(llave: str) -> str:
    if "@" in llave[1:]:
        antes, _, dominio = llave.partition("@")
        return f"{antes[:2]}•••@{dominio}"
    return f"{llave[:3]}•••{llave[-3:]}" if len(llave) > 6 else f"{llave[:2]}•••"


def pedir_devolucion(db: Session, usuario: Any, referencia: str, llave: str | None) -> None:
    """La persona dice a qué llave suya se le devuelve; si su transferencia llegó con otro valor, con esto la pide."""
    pago, cobro = _bloquear_suyo(db, referencia, usuario)
    llego = _llegada(db, pago)
    por_devolver = pago.estado == EstadoPago.POR_DEVOLVER or (llego is not None and llego.estado == T_.POR_DEVOLVER)
    if not por_devolver and cobro.estado != E_.REVISION:
        db.rollback()
        raise Conflicto("SIN_DEVOLUCION", "Este pago no tiene nada por devolver.")
    if llave:
        limpia = _llave_valida(llave)
        cobro.llave_devolucion = comun.guardar(limpia, referencia)
        cobro.llave_tapada = tapar(limpia)
    elif por_devolver or cobro.llave_devolucion is None:
        db.rollback()
        raise ErrorClover(
            "LLAVE_REQUERIDA", "Escribe a qué llave tuya te devolvemos la plata.", 422, detalles={"campo": "llave"}
        )
    if cobro.pidio_devolucion_en is None:
        cobro.pidio_devolucion_en = reloj.ahora()
    auditoria.registrar(db, "breb.devolucion_pedida", "pago", referencia, usuario, {"llave": cobro.llave_tapada})
    db.commit()


# ---- lo que ve quien paga -----------------------------------------------------------------------------------------


def _hora(cuando: datetime | None) -> str:
    local = reloj.en_zona(cuando)
    return f"{local:%H:%M}" if local else ""


def _textos(estado: str, c: BrebCobro, p: dict[str, str]) -> tuple[str, list[str]]:
    avisaste = f"Nos avisaste a las {_hora(c.avisado_en)}." if c.avisado_en else ""
    return {
        "esperando": (
            "Transfiere el valor exacto",
            [f"Son {p['aporte']} menos que tu total, y los pone Clover.", f"Tienes hasta las {_hora(c.vence_en)}."],
        ),
        "buscando": (
            "Estamos buscando tu transferencia",
            [avisaste, f"Te guardamos los números hasta las {_hora(c.hasta)}."],
        ),
        "valor_distinto": (
            "Llegó otro valor",
            [
                f"Nos llegaron {p['recibido']} y te pedimos {p['valor']}.",
                "Una persona de Clover lo está revisando. Tus números siguen apartados.",
            ],
        ),
        "vencida": (
            "Se acabó el tiempo",
            [
                *([avisaste] if avisaste else ["Ya no transfieras."]),
                "Si tu plata llega después y los números siguen libres, te damos los boletos. Si no, te la devolvemos.",
            ],
        ),
        "dejada": ("Este pago se cerró", ["Si alcanzaste a transferir, te devolvemos tu plata."]),
        "por_devolver": (
            "Te devolvemos tu plata",
            [
                f"Nos llegaron {p['recibido']}, pero ya no te pudimos dar los números.",
                f"Te los devolvemos a tu llave {c.llave_tapada}."
                if c.llave_tapada
                else "Dinos a qué llave tuya te la devolvemos.",
            ],
        ),
        "devuelta": ("Ya te devolvimos tu plata", [f"Te devolvimos {p['recibido']}."]),
        "pagada": ("Tu pago llegó", [f"Pagaste {p['recibido']} con llave Bre-B."]),
    }[estado]


def _llegada(db: Session, pago: Pago) -> BrebTransferencia | None:
    return db.scalar(
        select(BrebTransferencia)
        .where(BrebTransferencia.pago_id == pago.id, BrebTransferencia.confiable.is_(True))
        .order_by(BrebTransferencia.leida_en)
        .limit(1)
    )


def _estado(pago: Pago, c: BrebCobro, llego: BrebTransferencia | None) -> str:
    if llego is not None and llego.estado in (T_.POR_DEVOLVER, T_.DEVUELTA):  # llegó otro valor y se devuelve
        return str(llego.estado)
    de_pago_ = {
        EstadoPago.APROBADO: "pagada",
        EstadoPago.POR_DEVOLVER: "por_devolver",
        EstadoPago.DEVUELTO: "devuelta",
        EstadoPago.RECHAZADO: "dejada",
    }.get(EstadoPago(pago.estado))
    if de_pago_:
        return de_pago_
    if c.estado == E_.REVISION:
        return "valor_distinto"
    if c.estado == E_.CERRADO:
        return "dejada"
    if c.estado == E_.VENCIDO or reloj.ahora() >= c.hasta:
        return "vencida"
    return "buscando" if c.avisado_en else "esperando"


def bloque(db: Session, pago: Pago) -> dict[str, Any] | None:
    c = de_pago(db, pago.id)
    llave = db.get(BrebLlave, c.llave_id) if c else None
    if c is None or llave is None:
        return None
    llego = _llegada(db, pago)
    estado = _estado(pago, c, llego)
    recibido = (
        llego.valor
        if llego is not None and estado in ("valor_distinto", "por_devolver", "devuelta", "pagada")
        else None
    )
    p = {
        "aporte": comun.pesos(c.descuento),
        "valor": comun.pesos(c.valor),
        "recibido": comun.pesos(recibido or c.valor),
    }
    titulo, textos = _textos(estado, c, p)
    falta = (recibido or 0) - c.valor
    esperando = estado == "esperando"
    tarde = c.creado_en + timedelta(hours=int(comun.parametro(db, "breb_tarde_horas")))
    devolucion = None
    if estado in ("por_devolver", "devuelta") or (estado == "valor_distinto" and c.pidio_devolucion_en):
        devolucion = {
            "estado": "devuelta" if estado == "devuelta" else ("en_tramite" if c.llave_tapada else "falta_llave"),
            "valor": recibido or c.valor,
            "valor_texto": p["recibido"],
            "llave": c.llave_tapada,
        }
    return {
        "estado": estado,
        "titulo": titulo,
        "textos": [t for t in textos if t],
        "llave": llave.llave,
        "titular": llave.titular,
        "valor": c.valor,
        "valor_texto": p["valor"],
        "precio": c.precio,
        "aporte": c.descuento,
        "aporte_texto": p["aporte"],
        "moneda": "COP",
        "qr": llave.qr_texto if esperando else None,
        "vence_en": c.vence_en,
        "segundos_restantes": max(0, int((c.hasta - reloj.ahora()).total_seconds())) if estado != "vencida" else 0,
        "avisaste_en": c.avisado_en,
        "se_busca_hasta": c.hasta if estado in ("esperando", "buscando") else tarde,
        "recibido": {
            "valor": recibido,
            "valor_texto": p["recibido"],
            "diferencia": falta,
            "diferencia_texto": f"Faltaron {comun.pesos(-falta)}"
            if falta < 0
            else (f"Sobraron {comun.pesos(falta)}" if falta else "Es el valor exacto"),
        }
        if recibido
        else None,
        "devolucion": devolucion,
        "puede_avisar": c.avisado_en is None and estado in ("esperando", "vencida"),
        "puede_pedir_devolucion": estado == "valor_distinto" and c.pidio_devolucion_en is None,
        "puede_dar_llave": estado == "por_devolver",
    }
