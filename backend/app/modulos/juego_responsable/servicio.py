"""Límites de gasto, pausas y autoexclusión. Aquí viven las reglas; las rutas, la compra y los trabajos las llaman.

- **Una sola puerta.** App, web, Asistente y enlaces compartidos pasan por `exigir_puede_comprar` y `exigir_limite`, que
  llama `boletos.servicio` al reservar, al asociar una reserva y al pagar. Cuando la pasarela confirma se mira otra vez
  la autoexclusión (`cobro_tarde`): si cruzó, el pago queda por devolver.
- **Un turno por persona.** `tomar_turno` es un candado de la transacción: dos celulares no compran a la vez y pasan
  el límite, y una compra no cruza con la autoexclusión. Se toma ANTES de bloquear reservas o rifas.
- **Qué suma:** boletos pagados y reservas vivas, en la moneda de la rifa. Los regalos no; un boleto devuelto deja de
  sumar en el periodo en que se compró.
- **Nadie la quita.** No existe función para acortar una pausa ni una autoexclusión, y la base también lo rechaza.
- **En reserva.** La bitácora y Finanzas no dicen de quién es: solo el código `CLV-AE-…`, que se abre con permiso.
"""

import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import ColumnElement, Select, and_, func, or_, select, text, update
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.db import nueva_sesion
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import confirmaciones
from app.modulos.acceso.modelos import Proposito, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoReserva, Reserva
from app.modulos.internacional.modelos import Pais
from app.modulos.juego_responsable import comun
from app.modulos.juego_responsable.modelos import (
    ABIERTOS,
    VIGENTES,
    Autoexclusion,
    CambioLimite,
    CompraFrenada,
    EstadoCambio,
    EstadoExclusion,
    EstadoIntento,
    IntentoCuenta,
    LimiteGasto,
    Pausa,
    Periodo,
    Plazo,
    PreguntaLimite,
)
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifas.modelos import Rifa

log = structlog.get_logger("clover.juego_responsable")
VALOR_MAXIMO = 1_000_000_000  # el campo no tiene tope para la persona; esto solo frena un número imposible


def tomar_turno(db: Session, usuario_id: uuid.UUID) -> None:
    """Candado de la persona hasta el final de la transacción."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:c, 0))"), {"c": f"juego:{usuario_id}"})


# ---- cuánto lleva ------------------------------------------------------------------------------------------------


def pagado(db: Session, usuario_id: uuid.UUID, moneda: str, desde: datetime, hasta: datetime | None = None) -> int:
    q = (
        select(func.coalesce(func.sum(Boleto.precio_pagado), 0))
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(
            Boleto.titular_id == usuario_id,
            Boleto.estado != EstadoBoleto.ANULADO,
            Rifa.moneda == moneda,
            Boleto.emitido_en >= desde,
        )
    )
    return int(db.scalar(q if hasta is None else q.where(Boleto.emitido_en < hasta)) or 0)


def _suma_reservado(usuario_id: uuid.UUID, moneda: str) -> Select[tuple[int]]:
    pagando = select(Pago.id).where(Pago.reserva_id == Reserva.id, Pago.estado == EstadoPago.PENDIENTE).exists()
    return (
        select(func.coalesce(func.sum(Reserva.monto_total), 0))
        .join(Rifa, Rifa.id == Reserva.rifa_id)
        .where(
            Reserva.usuario_id == usuario_id,
            Reserva.estado == EstadoReserva.ACTIVA,
            Rifa.moneda == moneda,
            or_(Reserva.expira_en > reloj.ahora(), pagando),
        )
    )


def reservado(db: Session, usuario_id: uuid.UUID, moneda: str, sin: uuid.UUID | None = None) -> int:
    """Reservas vivas: las que no han vencido y las que esperan la respuesta de la pasarela."""
    q = _suma_reservado(usuario_id, moneda)
    return int(db.scalar(q if sin is None else q.where(Reserva.id != sin)) or 0)


@dataclass(frozen=True)
class Medida:
    limite: LimiteGasto
    pagado: int
    reservado: int
    renueva: datetime

    @property
    def lleva(self) -> int:
        return self.pagado + self.reservado

    @property
    def queda(self) -> int:
        return max(0, self.limite.valor - self.lleva)


def moneda_de(db: Session, usuario: Usuario) -> str:
    """La del país de su cuenta: en ella pone sus límites y ve su gasto."""
    pais = db.get(Pais, usuario.pais)
    assert pais is not None  # llave foránea
    return pais.moneda


def limites(db: Session, usuario_id: uuid.UUID, moneda: str | None = None) -> list[LimiteGasto]:
    """Del día al mes."""
    q = select(LimiteGasto).where(LimiteGasto.usuario_id == usuario_id, LimiteGasto.quitado_en.is_(None))
    return _en_orden(db.scalars(q if moneda is None else q.where(LimiteGasto.moneda == moneda)))


def _en_orden(filas: Iterable[LimiteGasto]) -> list[LimiteGasto]:
    return sorted(filas, key=lambda x: (x.moneda, comun.ORDEN.index(Periodo(x.periodo))))


def medir(db: Session, usuario_id: uuid.UUID, moneda: str | None = None, sin: uuid.UUID | None = None) -> list[Medida]:
    salida, en_reserva = [], {}
    for limite in limites(db, usuario_id, moneda):
        if limite.moneda not in en_reserva:
            en_reserva[limite.moneda] = reservado(db, usuario_id, limite.moneda, sin)
        inicio = comun.inicio_de(limite.periodo)
        renueva = comun.medianoche(comun.siguiente(limite.periodo, inicio))
        gastado = pagado(db, usuario_id, limite.moneda, comun.medianoche(inicio))
        salida.append(Medida(limite, gastado, en_reserva[limite.moneda], renueva))
    return salida


# ---- ¿puede comprar? ---------------------------------------------------------------------------------------------


def _su_autoexclusion(usuario: Usuario) -> Select[tuple[Autoexclusion]]:
    de_quien = [Autoexclusion.usuario_id == usuario.id]
    documento = comun.huella_documento(usuario.pais, usuario.tipo_documento, usuario.numero_documento)
    if documento:
        de_quien.append(Autoexclusion.documento_huella == documento)
    # Cumplimiento comprobó que esta cuenta es de la misma persona: la cubre igual.
    suya = select(IntentoCuenta.autoexclusion_id).where(
        IntentoCuenta.cuenta_id == usuario.id, IntentoCuenta.estado == EstadoIntento.MISMA_PERSONA
    )
    de_quien.append(Autoexclusion.id.in_(suya))
    return (
        select(Autoexclusion)
        .where(or_(*de_quien), Autoexclusion.estado.in_(VIGENTES))
        .order_by(Autoexclusion.minimo_hasta.desc())
        .limit(1)
    )


def autoexclusion_de(db: Session, usuario: Usuario, bloquear: bool = False) -> Autoexclusion | None:
    """La vigente de esa cuenta o de esa cédula, en cualquier cuenta."""
    q = _su_autoexclusion(usuario)
    return db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)


def _su_pausa(usuario_id: uuid.UUID) -> Select[tuple[Pausa]]:
    return (
        select(Pausa)
        .where(Pausa.usuario_id == usuario_id, Pausa.fin > reloj.ahora())
        .order_by(Pausa.fin.desc())
        .limit(1)
    )


def pausa_de(db: Session, usuario_id: uuid.UUID, bloquear: bool = False) -> Pausa | None:
    q = _su_pausa(usuario_id)
    return db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)


def _verificacion_pedida(db: Session, usuario_id: uuid.UUID) -> bool:
    q = select(IntentoCuenta.id).where(
        IntentoCuenta.cuenta_id == usuario_id, IntentoCuenta.estado == EstadoIntento.VERIFICACION_PEDIDA
    )
    return db.scalar(q.limit(1)) is not None


def bloqueo(db: Session, usuario: Usuario) -> dict[str, Any] | None:
    """Por qué no puede comprar ni ver rifas en venta: {motivo, hasta, titulo, texto}. None: puede."""
    ex = autoexclusion_de(db, usuario)
    if ex is not None:
        cuando = f"hasta el {comun.dia_largo(ex.fin)}" if ex.fin and ex.fin > reloj.ahora() else "sin fecha"
        if ex.fin and ex.fin <= reloj.ahora():
            cuando = "hasta que tú decidas"
        return {
            "motivo": "autoexclusion",
            "hasta": comun.iso(ex.fin),
            "titulo": "Autoexclusión activa",
            "texto": f"Tienes la autoexclusión activa {cuando}. Tú lo decidiste y aquí la cumplimos.",
        }
    pausa = pausa_de(db, usuario.id)
    if pausa is not None:
        return {
            "motivo": "pausa",
            "hasta": comun.iso(pausa.fin),
            "titulo": "Estás en pausa",
            "texto": f"Puedes comprar desde el {comun.dia_y_hora(pausa.fin)}.",
        }
    return None


_CODIGOS = {"autoexclusion": "CUENTA_AUTOEXCLUIDA", "pausa": "CUENTA_EN_PAUSA"}


def _anotar_frenada(usuario_id: uuid.UUID, motivo: str, monto: int, moneda: str) -> None:
    """Aparte: la compra que se frena deshace su transacción. Si no se puede contar, la compra igual se frena."""
    try:
        with nueva_sesion() as aparte:
            aparte.execute(text("SET LOCAL lock_timeout = '500ms'"))
            aparte.add(
                CompraFrenada(usuario_id=usuario_id, motivo=motivo, monto=monto, moneda=moneda, creada_en=reloj.ahora())
            )
            aparte.commit()
    except Exception:
        log.warning("frenada_sin_contar", motivo=motivo, exc_info=True)


def exigir_puede_comprar(db: Session, usuario: Usuario, monto: int = 0) -> None:
    """403 si está en pausa, con autoexclusión o con una verificación pedida. Con `monto`, cuenta el intento."""
    puesto = bloqueo(db, usuario)
    if puesto is not None:
        if monto:
            _anotar_frenada(usuario.id, puesto["motivo"], monto, moneda_de(db, usuario))
        raise ErrorClover(_CODIGOS[puesto["motivo"]], puesto["texto"], 403, detalles=puesto)
    if _verificacion_pedida(db, usuario.id):
        if monto:
            _anotar_frenada(usuario.id, "verificacion", monto, moneda_de(db, usuario))
        raise ErrorClover(
            "VERIFICACION_PEDIDA",
            "Necesitamos confirmar tu identidad antes de tu próxima compra. Toma la foto de tu documento en tu cuenta.",
            403,
            detalles={"pantalla": "documento"},
        )


def exigir_limite(
    db: Session,
    usuario: Usuario,
    precio: int,
    cantidad: int,
    moneda: str,
    minimo: int = 1,
    reserva_id: uuid.UUID | None = None,
) -> None:
    """409 LIMITE_DE_GASTO si esta compra pasa alguno de sus límites. Quien llama ya tomó el turno de la persona.
    `reserva_id`: la reserva que se está pagando, para no sumarla dos veces."""
    total = precio * cantidad
    medidas = medir(db, usuario.id, moneda, reserva_id)
    if not medidas and limites(db, usuario.id):
        # Cambió de país: el límite que tenía está en otra moneda. Sin uno en esta, cambiar de país lo saltaría.
        _anotar_frenada(usuario.id, "limite", total, moneda)
        raise Conflicto(
            "FALTA_LIMITE_EN_MONEDA",
            f"Tu límite está en otra moneda. Antes de comprar aquí, ponte uno en {moneda}.",
            detalles={"moneda": moneda, "pantalla": "limite"},
        )
    pasados = [m for m in medidas if m.lleva + total > m.limite.valor]
    if not pasados:
        return
    m = min(pasados, key=lambda x: x.queda)
    _anotar_frenada(usuario.id, "limite", total, moneda)
    alcanzan = m.queda // precio if precio else 0
    if alcanzan < minimo:
        alcanzan = 0
    periodo = Periodo(m.limite.periodo)
    este, plata = comun.ESTE_PERIODO[periodo], lambda v: formato_pesos(v, moneda)
    if m.queda == 0:
        titulo = "Llegaste a tu límite"
        mensaje = (
            f"{este.capitalize()} ya gastaste los {plata(m.limite.valor)} que decidiste. "
            f"Puedes volver a comprar {comun.cuando_se_renueva(periodo, m.renueva)}."
        )
    else:
        titulo = f"Te alcanza para {alcanzan}" if alcanzan else "Esta compra pasa tu límite"
        boletos = "1 boleto" if cantidad == 1 else f"{cantidad} boletos"
        mensaje = f"Elegiste {boletos}: {plata(total)}. {este.capitalize()} te quedan {plata(m.queda)} de tu límite."
    raise Conflicto(
        "LIMITE_DE_GASTO",
        mensaje,
        detalles={
            "titulo": titulo,
            "periodo": m.limite.periodo,
            "limite": m.limite.valor,
            "lleva": m.lleva,
            "queda": m.queda,
            "compra": total,
            "alcanzan": alcanzan,
            "precio": precio,
            "moneda": moneda,
            "renueva_en": comun.iso(m.renueva),
            "renueva_texto": f"Se renueva {comun.cuando_se_renueva(periodo, m.renueva)}",
        },
    )


def cobro_tarde(db: Session, usuario: Usuario) -> bool:
    """La pasarela confirmó un cobro: ¿la persona se autoexcluyó entre tanto? Un pago hecho antes de una pausa sí vale,
    y bajar el límite tampoco deshace una compra que ya se estaba pagando."""
    return autoexclusion_de(db, usuario) is not None


# ---- límites -----------------------------------------------------------------------------------------------------


def _plata(valor: int, moneda: str) -> str:
    return formato_pesos(valor, moneda)


def _abierto(db: Session, limite: LimiteGasto) -> CambioLimite | None:
    return db.scalar(
        select(CambioLimite)
        .where(CambioLimite.limite_id == limite.id, CambioLimite.estado.in_(ABIERTOS))
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def cambio_vigente(db: Session, limite: LimiteGasto) -> CambioLimite | None:
    """El cambio en espera, si todavía se puede responder."""
    c = db.scalar(select(CambioLimite).where(CambioLimite.limite_id == limite.id, CambioLimite.estado.in_(ABIERTOS)))
    return _se_puede_responder(c)


def _se_puede_responder(c: CambioLimite | None) -> CambioLimite | None:
    return c if c is not None and c.confirmar_hasta is not None and c.confirmar_hasta > reloj.ahora() else None


def _cerrar(cambio: CambioLimite, estado: EstadoCambio) -> None:
    cambio.estado, cambio.resuelto_en = estado, reloj.ahora()


def _apuntar(db: Session, limite: LimiteGasto, antes: int | None, ahora_vale: int | None) -> None:
    db.add(
        CambioLimite(
            limite_id=limite.id,
            usuario_id=limite.usuario_id,
            valor_anterior=antes,
            valor_nuevo=ahora_vale,
            estado=EstadoCambio.APLICADO,
            pedido_en=reloj.ahora(),
            resuelto_en=reloj.ahora(),
        )
    )


def _activo(db: Session, usuario_id: uuid.UUID, periodo: str, moneda: str) -> LimiteGasto | None:
    return next((x for x in limites(db, usuario_id, moneda) if x.periodo == periodo), None)


def _exigir_activo(db: Session, usuario_id: uuid.UUID, periodo: str, moneda: str) -> LimiteGasto:
    limite = _activo(db, usuario_id, periodo, moneda)
    if limite is None:
        raise NoEncontrado(f"No tienes un límite por {comun.NOMBRE_PERIODO[Periodo(periodo)]}.", "LIMITE_NO_ENCONTRADO")
    return limite


def _exigir_que_cuadre(puestos: list[LimiteGasto], periodo: str, valor: int, moneda: str) -> None:
    """El del día no pasa el de la semana, y el de la semana no pasa el del mes."""
    lugar = comun.ORDEN.index(Periodo(periodo))
    for otro in puestos:
        if comun.ORDEN.index(Periodo(otro.periodo)) > lugar and valor > otro.valor:
            nombre = comun.NOMBRE_PERIODO[Periodo(otro.periodo)]
            del_ = "de la" if otro.periodo == Periodo.SEMANA else "del"
            raise ErrorClover(
                "LIMITES_NO_CUADRAN",
                f"Es más que tu límite {del_} {nombre}: {_plata(otro.valor, moneda)}.",
                422,
                detalles={"campo": "valor", "periodo": otro.periodo, "tope": otro.valor},
            )


def poner_limite(db: Session, usuario: Usuario, periodo: str, valor: int) -> dict[str, Any]:
    """Ponerlo o bajarlo rige de una vez; subirlo queda en espera. Devuelve {resultado, tambien_bajaron}. Con commit."""
    if not 0 < valor <= VALOR_MAXIMO:
        raise ErrorClover("VALOR_INVALIDO", "Escribe cuánto quieres gastar como máximo.", 422, {"campo": "valor"})
    tomar_turno(db, usuario.id)
    moneda = moneda_de(db, usuario)
    puestos = limites(db, usuario.id, moneda)
    limite = next((x for x in puestos if x.periodo == periodo), None)
    if limite is not None and valor == limite.valor:
        raise ErrorClover("SIN_CAMBIOS", "Ese ya es tu límite.", 422, detalles={"campo": "valor"})
    _exigir_que_cuadre(puestos, periodo, valor, moneda)
    if limite is not None and valor > limite.valor:
        _pedir_cambio(db, limite, valor)
        db.commit()
        return {"resultado": "en_espera", "tambien_bajaron": []}
    if limite is None:
        limite = LimiteGasto(usuario_id=usuario.id, periodo=periodo, moneda=moneda, valor=valor, desde=reloj.ahora())
        if not puestos:  # viene de otro país con un límite obligatorio: el nuevo también lo es
            limite.obligatorio_hasta = max(
                (x.obligatorio_hasta for x in limites(db, usuario.id) if x.obligatorio_hasta), default=None
            )
        db.add(limite)
        db.flush()
        _apuntar(db, limite, None, valor)
        resultado = "puesto"
    else:
        _bajar(db, limite, valor)
        resultado = "bajado"
    # Bajar el del mes por debajo del de la semana baja los dos: nunca queda uno que el otro no deja usar.
    lugar, bajaron = comun.ORDEN.index(Periodo(periodo)), []
    for otro in puestos:
        if comun.ORDEN.index(Periodo(otro.periodo)) < lugar and otro.valor > valor:
            _bajar(db, otro, valor)
            bajaron.append(otro.periodo)
    db.commit()
    return {"resultado": resultado, "tambien_bajaron": bajaron}


def _bajar(db: Session, limite: LimiteGasto, valor: int) -> None:
    abierto = _abierto(db, limite)
    if abierto is not None:
        _cerrar(abierto, EstadoCambio.CANCELADO)
        db.flush()
    _apuntar(db, limite, limite.valor, valor)
    limite.valor = valor
    limite.avisado_periodo = None


def _pedir_cambio(db: Session, limite: LimiteGasto, valor: int | None) -> None:
    ahora = reloj.ahora()
    if limite.obligatorio_hasta is not None and limite.obligatorio_hasta > ahora:
        raise Conflicto(
            "LIMITE_OBLIGATORIO",
            f"Este límite es obligatorio hasta el {comun.fecha(limite.obligatorio_hasta)}. Bajarlo sí se puede.",
            detalles={"hasta": comun.iso(limite.obligatorio_hasta)},
        )
    abierto = _abierto(db, limite)
    if abierto is not None:  # pedir otro valor vuelve a contar los días
        _cerrar(abierto, EstadoCambio.CANCELADO)
        db.flush()
    desde = ahora + timedelta(days=int(comun.parametro(db, "juego_espera_subir_dias")))
    db.add(
        CambioLimite(
            limite_id=limite.id,
            usuario_id=limite.usuario_id,
            valor_anterior=limite.valor,
            valor_nuevo=valor,
            estado=EstadoCambio.EN_ESPERA,
            pedido_en=ahora,
            confirmar_desde=desde,
            confirmar_hasta=desde + timedelta(days=int(comun.parametro(db, "juego_confirmar_dias"))),
        )
    )


def pedir_quitar(db: Session, usuario: Usuario, periodo: str) -> None:
    tomar_turno(db, usuario.id)
    _pedir_cambio(db, _exigir_activo(db, usuario.id, periodo, moneda_de(db, usuario)), None)
    db.commit()


def _cambio_por_responder(db: Session, usuario: Usuario, periodo: str, moneda: str) -> tuple[LimiteGasto, CambioLimite]:
    tomar_turno(db, usuario.id)
    limite = _exigir_activo(db, usuario.id, periodo, moneda)
    cambio = _abierto(db, limite)
    assert cambio is None or cambio.confirmar_hasta is not None
    if cambio is None or cambio.confirmar_hasta <= reloj.ahora():  # type: ignore[operator]
        raise Conflicto("SIN_CAMBIO_EN_ESPERA", "Ya no hay un cambio en espera. Tu límite queda como estaba.")
    return limite, cambio


def cancelar_cambio(db: Session, usuario: Usuario, periodo: str) -> None:
    _, cambio = _cambio_por_responder(db, usuario, periodo, moneda_de(db, usuario))
    _cerrar(cambio, EstadoCambio.CANCELADO)
    db.commit()


def confirmar_cambio(db: Session, usuario: Usuario, periodo: str) -> None:
    moneda = moneda_de(db, usuario)
    limite, cambio = _cambio_por_responder(db, usuario, periodo, moneda)
    ahora = reloj.ahora()
    assert cambio.confirmar_desde is not None
    if ahora < cambio.confirmar_desde:
        raise Conflicto(
            "TODAVIA_EN_ESPERA",
            f"Puedes confirmarlo desde el {comun.fecha(cambio.confirmar_desde)}.",
            detalles={"desde": comun.iso(cambio.confirmar_desde)},
        )
    if cambio.valor_nuevo is None:
        limite.quitado_en = ahora
    else:
        _exigir_que_cuadre(limites(db, usuario.id, moneda), periodo, cambio.valor_nuevo, moneda)
        limite.valor = cambio.valor_nuevo
        limite.avisado_periodo = None
    _cerrar(cambio, EstadoCambio.APLICADO)
    db.commit()


# ---- reservas ----------------------------------------------------------------------------------------------------


def soltar_reservas(db: Session, usuario_id: uuid.UUID, tambien_pagando: bool) -> int:
    """Deja libres sus números apartados. Devuelve cuántos. Sin commit."""
    from app.modulos.boletos import servicio as boletos

    return boletos.soltar_reservas_de(db, usuario_id, tambien_pagando=tambien_pagando)


# ---- pausa -------------------------------------------------------------------------------------------------------


def _horas_validas(db: Session, horas: int) -> None:
    opciones = [int(h) for h in comun.parametro(db, "juego_pausas_horas")]
    if horas not in opciones:
        raise ErrorClover("PAUSA_INVALIDA", "Elige una de las pausas.", 422, {"campo": "horas", "opciones": opciones})


def tomar_pausa(db: Session, usuario: Usuario, horas: int, origen: str) -> Pausa:
    """La empieza, o alarga la que tenga. Nunca la acorta. Con commit."""
    _horas_validas(db, horas)
    pausa = _pausar(db, usuario, timedelta(hours=horas), origen)
    db.commit()
    return pausa


def _pausar(db: Session, usuario: Usuario, cuanto: timedelta, origen: str) -> Pausa:
    tomar_turno(db, usuario.id)
    if autoexclusion_de(db, usuario) is not None:
        raise Conflicto("CUENTA_AUTOEXCLUIDA", "Tienes la autoexclusión activa: ya no puedes comprar.")
    ahora = reloj.ahora()
    pausa = pausa_de(db, usuario.id, bloquear=True)
    fin = (pausa.fin if pausa else ahora) + cuanto
    maximo = int(comun.parametro(db, "juego_pausa_maxima_dias"))
    if fin > ahora + timedelta(days=maximo):
        raise Conflicto(
            "PAUSA_MAXIMA",
            f"Una pausa llega hasta {maximo} días. Si necesitas más tiempo, mira la autoexclusión.",
            detalles={"maximo_dias": maximo},
        )
    alargada = pausa is not None
    if pausa is None:
        pausa = Pausa(usuario_id=usuario.id, inicio=ahora, fin=fin, origen=origen)
        db.add(pausa)
        soltar_reservas(db, usuario.id, tambien_pagando=False)
    else:
        pausa.fin = fin
    db.flush()
    eventos.publicar(
        db, "juego.pausa", {"usuario_id": str(usuario.id), "pausa_id": str(pausa.id), "alargada": alargada}
    )
    return pausa


def pausa_mientras_se_comprueba(db: Session, usuario: Usuario, origen: str, cuanto: timedelta) -> None:
    """Por un pedido hecho a soporte, o si la autoexclusión no quedó activa por un problema nuestro. No alarga más allá
    de lo que ya tenía. Sin commit."""
    tomar_turno(db, usuario.id)
    if autoexclusion_de(db, usuario) is not None:
        return
    vigente = pausa_de(db, usuario.id, bloquear=True)
    hasta = reloj.ahora() + cuanto
    if vigente is None:
        _pausar(db, usuario, cuanto, origen)
    elif vigente.fin < hasta:
        vigente.fin = hasta


# ---- autoexclusión -----------------------------------------------------------------------------------------------


def fechas_del_plazo(db: Session, plazo: str, desde: datetime | None = None) -> tuple[datetime | None, datetime]:
    """(fin, mínimo hasta). Sin fecha: no tiene fin, pero dura al menos un año."""
    desde = desde or reloj.ahora()
    if plazo == Plazo.SIN_FECHA:
        return None, comun.sumar_meses(desde, int(comun.parametro(db, "juego_sin_fecha_minimo_meses")))
    meses = {Plazo.SEIS_MESES: int(comun.parametro(db, "juego_exclusion_minimo_meses")), Plazo.UN_ANO: 12}[Plazo(plazo)]
    fin = comun.sumar_meses(desde, meses)
    return fin, fin


def ligado(plazo: str) -> str:
    return f"activar:{plazo}"


def enviar_codigo(db: Session, usuario: Usuario, para: str, por_soporte: bool = False) -> dict[str, Any]:
    """`para`: el plazo, o «volver». `por_soporte`: la persona se lo dicta a quien la atiende. Con commit."""
    volver = para == "volver"

    def cuerpo(codigo: str, minutos: int) -> str:
        que = "pedir volver a comprar en Clover" if volver else "activar tu autoexclusión"
        cuidado = (
            "Dáselo a quien te atiende en Clover solo si tú la pediste."
            if por_soporte
            else "Si no fuiste tú, no lo compartas."
        )
        return f"Tu código para {que} es {codigo}. Vence en {minutos} minutos. {cuidado}"

    salida = confirmaciones.enviar(
        db,
        usuario,
        Proposito.AUTOEXCLUSION,
        "volver" if volver else ligado(para),
        "Tu código para volver" if volver else "Tu código para la autoexclusión",
        cuerpo,
        contacto_nuevo_sirve=True,
    )
    db.commit()
    return salida


def activar(db: Session, usuario: Usuario, plazo: str, codigo: str, origen: str) -> Autoexclusion:
    """La persona la activa o la alarga con el código que le llegó. Con commit."""
    confirmaciones.verificar(db, usuario, Proposito.AUTOEXCLUSION, ligado(plazo), codigo)
    ex = aplicar(db, usuario, plazo, origen)
    db.commit()
    return ex


def aplicar(db: Session, usuario: Usuario, plazo: str, origen: str, actor: Usuario | None = None) -> Autoexclusion:
    """Empieza la autoexclusión, o la alarga si ya tenía una. Sin commit."""
    tomar_turno(db, usuario.id)
    fin, minimo = fechas_del_plazo(db, plazo)
    ex = autoexclusion_de(db, usuario, bloquear=True)
    alargada = ex is not None
    if ex is not None:
        if (ex.fin is None and fin is not None) or minimo <= ex.minimo_hasta:
            hasta = f"hasta el {comun.dia_largo(ex.fin)}" if ex.fin else "sin fecha"
            raise Conflicto(
                "AUTOEXCLUSION_NO_SE_ACORTA",
                f"La que tienes va {hasta}. Solo se puede alargar.",
                detalles={"hasta": comun.iso(ex.fin)},
            )
        ex.plazo, ex.fin, ex.minimo_hasta = plazo, fin, minimo
        ex.estado, ex.cumplida_avisada_en = EstadoExclusion.ACTIVA, None
        olvidar_regreso(ex)
    else:
        ex = Autoexclusion(
            usuario_id=usuario.id,
            pais=usuario.pais,
            documento_huella=comun.huella_documento(usuario.pais, usuario.tipo_documento, usuario.numero_documento),
            documento_final=(usuario.numero_documento or "")[-4:] or None,
            plazo=plazo,
            inicio=reloj.ahora(),
            fin=fin,
            minimo_hasta=minimo,
            estado=EstadoExclusion.ACTIVA,
            origen=origen,
            aplicada_por=actor.id if actor else None,
        )
        db.add(ex)
        ex.reservas_liberadas = soltar_reservas(db, usuario.id, tambien_pagando=True)
        db.execute(
            update(CambioLimite)
            .where(CambioLimite.usuario_id == usuario.id, CambioLimite.estado.in_(ABIERTOS))
            .values(estado=EstadoCambio.CANCELADO, resuelto_en=reloj.ahora())
        )
    db.flush()
    db.refresh(ex)
    auditoria.registrar(
        db,
        "autoexclusion.alargada" if alargada else "autoexclusion.activada",
        "autoexclusion",
        ex.codigo,
        actor,
        {"plazo": plazo, "origen": origen},
    )
    eventos.publicar(
        db,
        "juego.autoexclusion",
        {"usuario_id": str(ex.usuario_id), "codigo": ex.codigo, "alargada": alargada},
    )
    return ex


def olvidar_regreso(ex: Autoexclusion) -> None:
    ex.regreso_pedido_en = ex.regreso_desde = ex.regreso_hasta = ex.regreso_preguntado_en = None
    ex.regreso_periodo = ex.regreso_limite = ex.regreso_moneda = None


def _exigir_autoexclusion(db: Session, usuario: Usuario) -> Autoexclusion:
    tomar_turno(db, usuario.id)
    ex = autoexclusion_de(db, usuario, bloquear=True)
    if ex is None:
        raise NoEncontrado("No tienes una autoexclusión activa.", "AUTOEXCLUSION_NO_ENCONTRADA")
    _exigir_su_cuenta(ex, usuario)
    return ex


def _exigir_su_cuenta(ex: Autoexclusion, usuario: Usuario) -> None:
    if ex.usuario_id != usuario.id:
        raise Conflicto("AUTOEXCLUSION_DE_OTRA_CUENTA", "La activaste en tu otra cuenta. Entra con ella para volver.")


def _exigir_cumplida(ex: Autoexclusion) -> None:
    if reloj.ahora() < ex.minimo_hasta:
        raise Conflicto(
            "AUTOEXCLUSION_VIGENTE",
            f"Puedes pedir volver desde el {comun.dia_largo(ex.minimo_hasta)}. Nadie la puede acortar.",
            detalles={"desde": comun.iso(ex.minimo_hasta)},
        )


def codigo_para_volver(db: Session, usuario: Usuario) -> dict[str, Any]:
    ex = autoexclusion_de(db, usuario)
    if ex is None:
        raise NoEncontrado("No tienes una autoexclusión activa.", "AUTOEXCLUSION_NO_ENCONTRADA")
    _exigir_su_cuenta(ex, usuario)
    _exigir_cumplida(ex)
    return enviar_codigo(db, usuario, "volver")


def pedir_volver(db: Session, usuario: Usuario, periodo: str, valor: int, codigo: str) -> Autoexclusion:
    """Cumplido el plazo. Empieza la espera; mientras tanto sigue sin poder comprar. Con commit."""
    if not 0 < valor <= VALOR_MAXIMO:
        raise ErrorClover("VALOR_INVALIDO", "Escribe con qué límite vuelves.", 422, {"campo": "valor"})
    ex = _exigir_autoexclusion(db, usuario)
    _exigir_cumplida(ex)
    if ex.estado == EstadoExclusion.VOLVIENDO and ex.regreso_hasta and ex.regreso_hasta > reloj.ahora():
        raise Conflicto("REGRESO_YA_PEDIDO", "Ya pediste volver.", detalles={"desde": comun.iso(ex.regreso_desde)})
    confirmaciones.verificar(db, usuario, Proposito.AUTOEXCLUSION, "volver", codigo)
    ahora = reloj.ahora()
    ex.estado = EstadoExclusion.VOLVIENDO
    ex.regreso_pedido_en = ahora
    ex.regreso_desde = ahora + timedelta(days=int(comun.parametro(db, "juego_espera_volver_dias")))
    ex.regreso_hasta = ex.regreso_desde + timedelta(days=int(comun.parametro(db, "juego_confirmar_dias")))
    ex.regreso_preguntado_en = None
    ex.regreso_periodo, ex.regreso_limite, ex.regreso_moneda = periodo, valor, moneda_de(db, usuario)
    auditoria.registrar(db, "autoexclusion.regreso_pedido", "autoexclusion", ex.codigo, None, {})
    db.commit()
    return ex


def seguir_sin_comprar(db: Session, usuario: Usuario) -> Autoexclusion:
    ex = _exigir_autoexclusion(db, usuario)
    if ex.estado == EstadoExclusion.VOLVIENDO:
        ex.estado = EstadoExclusion.ACTIVA
        olvidar_regreso(ex)
        auditoria.registrar(db, "autoexclusion.regreso_cancelado", "autoexclusion", ex.codigo, None, {})
    db.commit()
    return ex


def confirmar_regreso(db: Session, usuario: Usuario) -> None:
    ex = _exigir_autoexclusion(db, usuario)
    ahora = reloj.ahora()
    if ex.estado != EstadoExclusion.VOLVIENDO or ex.regreso_hasta is None or ahora > ex.regreso_hasta:
        raise Conflicto("REGRESO_NO_PEDIDO", "Primero pide volver y espera los días. La autoexclusión sigue activa.")
    assert ex.regreso_desde is not None and ex.regreso_limite is not None and ex.regreso_periodo is not None
    if ahora < ex.regreso_desde:
        raise Conflicto(
            "TODAVIA_EN_ESPERA",
            f"Puedes confirmarlo desde el {comun.dia_largo(ex.regreso_desde)}.",
            detalles={"desde": comun.iso(ex.regreso_desde)},
        )
    ex.estado, ex.terminada_en = EstadoExclusion.TERMINADA, ahora
    meses = int(comun.parametro(db, "juego_limite_volver_meses"))
    assert ex.regreso_moneda is not None
    limite = _activo(db, usuario.id, ex.regreso_periodo, ex.regreso_moneda)
    if limite is None:
        limite = LimiteGasto(
            usuario_id=usuario.id,
            periodo=ex.regreso_periodo,
            moneda=ex.regreso_moneda,
            valor=ex.regreso_limite,
            desde=ahora,
        )
        db.add(limite)
        db.flush()
        _apuntar(db, limite, None, limite.valor)
    elif limite.valor > ex.regreso_limite:
        _bajar(db, limite, ex.regreso_limite)
    limite.obligatorio_hasta = comun.sumar_meses(ahora, meses)
    lugar = comun.ORDEN.index(Periodo(ex.regreso_periodo))
    for otro in limites(db, usuario.id, ex.regreso_moneda):
        if comun.ORDEN.index(Periodo(otro.periodo)) < lugar and otro.valor > limite.valor:
            _bajar(db, otro, limite.valor)
    auditoria.registrar(db, "autoexclusion.terminada", "autoexclusion", ex.codigo, None, {})
    db.commit()


# ---- otra cuenta -------------------------------------------------------------------------------------------------


def documento_en_otra_cuenta(db: Session, usuario: Usuario, tipo: str, numero: str) -> None:
    """Alguien quiso registrar una cédula que ya tiene cuenta. Si esa cédula tiene autoexclusión, queda anotado y se le
    avisa solo a su dueño. A quien lo intentó no se le dice nada distinto. En otra transacción: el registro se frena."""
    documento = comun.huella_documento(usuario.pais, tipo, numero)
    with nueva_sesion() as aparte:
        ex = aparte.scalar(
            select(Autoexclusion).where(Autoexclusion.documento_huella == documento, Autoexclusion.estado.in_(VIGENTES))
        )
        if ex is None or ex.usuario_id == usuario.id:
            return
        _anotar_intento(aparte, ex, usuario.id, "documento", EstadoIntento.FRENADO)
        aparte.commit()


def _anotar_intento(
    db: Session, ex: Autoexclusion, cuenta_id: uuid.UUID, coincide: str, estado: EstadoIntento
) -> IntentoCuenta:
    tomar_turno(db, ex.usuario_id)
    previo = db.scalar(
        select(IntentoCuenta).where(
            IntentoCuenta.autoexclusion_id == ex.id,
            IntentoCuenta.cuenta_id == cuenta_id,
            IntentoCuenta.coincide == coincide,
        )
    )
    if previo is not None:
        previo.veces = min(previo.veces + 1, 9_999)
        return previo
    ahora = reloj.ahora()
    dias = int(comun.parametro(db, "juego_revisar_dias"))
    intento = IntentoCuenta(
        autoexclusion_id=ex.id,
        cuenta_id=cuenta_id,
        coincide=coincide,
        estado=estado,
        creado_en=ahora,
        vence_en=ahora + timedelta(days=dias) if estado == EstadoIntento.POR_REVISAR else None,
    )
    db.add(intento)
    db.flush()
    if coincide == "documento":
        eventos.publicar(db, "juego.cedula_repetida", {"usuario_id": str(ex.usuario_id), "intento_id": str(intento.id)})
    return intento


def al_guardar_documento(db: Session, usuario: Usuario) -> None:
    """La persona se autoexcluyó antes de escribir su cédula: ahora también la cubre por cédula. Sin commit."""
    documento = comun.huella_documento(usuario.pais, usuario.tipo_documento, usuario.numero_documento)
    ex = db.scalar(
        select(Autoexclusion).where(
            Autoexclusion.usuario_id == usuario.id,
            Autoexclusion.estado.in_(VIGENTES),
            Autoexclusion.documento_huella.is_(None),
        )
    )
    if ex is not None and documento:
        ex.documento_huella = documento
        ex.documento_final = (usuario.numero_documento or "")[-4:] or None


def celular_compartido(db: Session, antes: uuid.UUID, ahora: uuid.UUID) -> None:
    """El celular de una persona con autoexclusión pasó a otra cuenta. No bloquea: la revisa una persona. Sin commit."""
    if antes == ahora:
        return
    dueno = db.get(Usuario, antes)
    ex = autoexclusion_de(db, dueno) if dueno else None
    if ex is not None:
        _anotar_intento(db, ex, ahora, "celular", EstadoIntento.POR_REVISAR)


# ---- lo que no se muestra ni se avisa ----------------------------------------------------------------------------

PROMOCIONES = {
    "rifa_de_quien_sigo",
    "rifa_de_interes",
    "novedad_canal",
    "pais_abierto",
    "en_vivo",
    "en_vivo_recordado",
}


def silencia(db: Session, usuario: Usuario, tipo: str, de_grupo: bool = False) -> bool:
    """¿Este aviso se calla? Nunca se callan resultados, premios, dinero, seguridad ni soporte."""
    if tipo in PROMOCIONES:
        return bloqueo(db, usuario) is not None
    if tipo in ("grupo", "sorteo_cercano") or (tipo == "mensaje" and de_grupo):
        return autoexclusion_de(db, usuario) is not None
    return False


# ---- al pagar ----------------------------------------------------------------------------------------------------


def al_cambiar_pago(db: Session, d: dict[str, Any]) -> None:
    """Con cada compra aprobada: ¿va cerca de su límite? ¿pasó de la cifra sin tener ninguno?"""
    if d.get("tipo") != "compra_boletos" or d.get("hacia") != EstadoPago.APROBADO or not d.get("pagador_id"):
        return
    usuario_id = uuid.UUID(d["pagador_id"])
    cerca = int(comun.parametro(db, "juego_aviso_pb"))
    medidas = medir(db, usuario_id)
    for m in medidas:
        inicio = comun.inicio_de(m.limite.periodo)
        if m.limite.avisado_periodo == inicio or m.pagado * 10_000 < m.limite.valor * cerca:
            continue
        m.limite.avisado_periodo = inicio
        eventos.publicar(
            db,
            "juego.cerca_del_limite",
            {
                "usuario_id": str(usuario_id),
                "periodo": m.limite.periodo,
                "moneda": m.limite.moneda,
                "limite": m.limite.valor,
                "lleva": m.pagado,
                "inicio": inicio.isoformat(),
                "renueva": m.renueva.isoformat(),
            },
        )
    if medidas:
        return
    mes = comun.inicio_de(Periodo.MES)
    usuario = db.get(Usuario, usuario_id)
    assert usuario is not None
    umbral = int(comun.parametro(db, "juego_aviso_sin_limite", usuario.pais))
    if pagado(db, usuario_id, moneda_de(db, usuario), comun.medianoche(mes)) < umbral:
        return
    ya = select(PreguntaLimite.id).where(PreguntaLimite.usuario_id == usuario_id, PreguntaLimite.mes == mes)
    if db.scalar(ya) is None:
        db.add(PreguntaLimite(usuario_id=usuario_id, mes=mes, creada_en=reloj.ahora()))


def _sin_ver(usuario_id: uuid.UUID) -> ColumnElement[bool]:
    return and_(
        PreguntaLimite.usuario_id == usuario_id,
        PreguntaLimite.mes == comun.inicio_de(Periodo.MES),
        PreguntaLimite.vista_en.is_(None),
    )


def pregunta_pendiente(db: Session, usuario_id: uuid.UUID) -> PreguntaLimite | None:
    return db.scalar(select(PreguntaLimite).where(_sin_ver(usuario_id)))


# ---- «Tu control», leído junto --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Situacion:
    moneda: str
    autoexclusion: Autoexclusion | None
    pausa: Pausa | None
    medidas: list[Medida]  # en su moneda
    cambios: dict[uuid.UUID, CambioLimite]  # por límite, los que todavía se pueden responder
    limite_en_otra_moneda: bool
    pregunta: PreguntaLimite | None
    gastado: dict[Periodo, int]
    ultimo_mes: int
    reservado: int
    boletos_mes: int
    rifas_mes: int
    por_sortear: int


def situacion(db: Session, usuario: Usuario) -> Situacion:
    """Todo lo que muestra «Tu control», en dos consultas: cada persona lo pide al abrir la app. Las condiciones son
    las mismas de arriba; `tests/juego_responsable/test_control_en_pocas_consultas.py` las compara con las que usa la
    compra."""
    ahora = reloj.ahora()
    exclusion = _su_autoexclusion(usuario).with_only_columns(Autoexclusion.id).correlate(None).scalar_subquery()
    pausa = _su_pausa(usuario.id).with_only_columns(Pausa.id).correlate(None).scalar_subquery()
    filas = db.execute(
        select(Pais.moneda, Autoexclusion, Pausa, PreguntaLimite, LimiteGasto, CambioLimite)
        .select_from(Pais)
        .outerjoin(Autoexclusion, Autoexclusion.id == exclusion)
        .outerjoin(Pausa, Pausa.id == pausa)
        .outerjoin(PreguntaLimite, _sin_ver(usuario.id))
        .outerjoin(LimiteGasto, and_(LimiteGasto.usuario_id == usuario.id, LimiteGasto.quitado_en.is_(None)))
        .outerjoin(CambioLimite, and_(CambioLimite.limite_id == LimiteGasto.id, CambioLimite.estado.in_(ABIERTOS)))
        .where(Pais.codigo == usuario.pais)
    ).all()
    moneda, suya, en_pausa, pregunta, *_ = filas[0]  # el país es llave foránea; lo demás, a lo sumo una fila

    inicios = {p: comun.inicio_de(p, ahora) for p in Periodo}
    desde = {p: comun.medianoche(d) for p, d in inicios.items()}
    valen = and_(Boleto.estado != EstadoBoleto.ANULADO, Rifa.moneda == moneda)

    def suma(inicio: datetime) -> Any:
        return func.coalesce(func.sum(Boleto.precio_pagado).filter(valen, Boleto.emitido_en >= inicio), 0)

    del_mes = and_(valen, Boleto.emitido_en >= desde[Periodo.MES])
    *sumas, ultimo_mes, boletos, rifas, por_sortear, en_reserva = db.execute(
        select(
            *(suma(desde[p]) for p in Periodo),
            suma(ahora - timedelta(days=30)),
            func.count().filter(del_mes),
            func.count(Boleto.rifa_id.distinct()).filter(del_mes),
            func.count().filter(Boleto.estado == EstadoBoleto.VIGENTE),
            _suma_reservado(usuario.id, moneda).correlate(None).scalar_subquery(),
        )
        .select_from(Boleto)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(Boleto.titular_id == usuario.id)
    ).one()
    gastado = {p: int(s) for p, s in zip(Periodo, sumas, strict=True)}
    puestos = [x.LimiteGasto for x in filas if x.LimiteGasto is not None]
    return Situacion(
        moneda=moneda,
        autoexclusion=suya,
        pausa=en_pausa,
        medidas=[
            Medida(
                x,
                gastado[Periodo(x.periodo)],
                int(en_reserva),
                comun.medianoche(comun.siguiente(x.periodo, inicios[Periodo(x.periodo)])),
            )
            for x in _en_orden(x for x in puestos if x.moneda == moneda)
        ],
        cambios={x.CambioLimite.limite_id: x.CambioLimite for x in filas if _se_puede_responder(x.CambioLimite)},
        limite_en_otra_moneda=any(x.moneda != moneda for x in puestos),
        pregunta=pregunta,
        gastado=gastado,
        ultimo_mes=int(ultimo_mes),
        reservado=int(en_reserva),
        boletos_mes=boletos,
        rifas_mes=rifas,
        por_sortear=por_sortear,
    )


def pregunta_vista(db: Session, usuario: Usuario) -> None:
    p = pregunta_pendiente(db, usuario.id)
    if p is not None:
        p.vista_en = reloj.ahora()
    db.commit()


# ---- la implementación que ven los demás módulos -----------------------------------------------------------------


class Implementacion:
    tomar_turno = staticmethod(tomar_turno)
    exigir_puede_comprar = staticmethod(exigir_puede_comprar)
    exigir_limite = staticmethod(exigir_limite)
    cobro_tarde = staticmethod(cobro_tarde)
    bloqueo = staticmethod(bloqueo)
    silencia = staticmethod(silencia)
    documento_en_otra_cuenta = staticmethod(documento_en_otra_cuenta)
    al_guardar_documento = staticmethod(al_guardar_documento)
    celular_compartido = staticmethod(celular_compartido)
