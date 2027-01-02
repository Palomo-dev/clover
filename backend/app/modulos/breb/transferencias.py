"""Lo que llegó: de un correo del banco a un pago confirmado.

Seis revisiones, y con una que falle no se confirma nada:
    firma, remitente     las hace `lector`                      → sospechosa
    nuevo                ni el correo ni el comprobante se han contado        → repetida
    destino              a un correo conectado y a una llave de Clover       → sospechosa
    valor                el exacto de un solo pago que se espera              → valor distinto, o por identificar
    hora                 después de empezar la compra y a tiempo               → tarde, se entrega solo si los
                                                                               números siguen libres (`boletos`)

Aplicar el pago es el único camino de siempre (`pagos.aplicar_resultado`), en la misma transacción en que se guarda la
transferencia: o quedan las dos cosas o ninguna. Dos correos a la vez se ordenan por el candado del pago.

La plata que no es de ningún pago se asienta en «cobros por identificar» y solo sale de ahí con dos personas: una
propone (unir o devolver) y otra aprueba.
"""

import random
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import EstadoReserva, Reserva
from app.modulos.breb import bancos, cobros, comun
from app.modulos.breb.buzon import Buzon, buzon
from app.modulos.breb.lector import Aviso, Lectura, SinRespuesta, leer, revision
from app.modulos.breb.modelos import (
    MAQUINA_CORREO,
    MAQUINA_TRANSFERENCIA,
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
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.pagos.pasarela import MONEDA
from app.modulos.rifas.modelos import Rifa

T = EstadoTransferencia
ACCION_UNIR, ACCION_DEVOLVER = "breb.unir", "breb.devolver"
POR_VUELTA = 50
_RELOJES = timedelta(minutes=2)  # lo que pueden diferir el reloj del banco y el de Clover
_ADELANTADO = timedelta(minutes=15)
_SOSPECHOSAS_POR_HORA = 30


# ---- leer el buzón ------------------------------------------------------------------------------------------------


def leer_correos(db: Session, de: Buzon | None = None) -> int:
    """Trabajo. Cada correo en su transacción: uno que falla no frena a los demás ni se pierde."""
    from app.trabajos import sigue

    caja = de or buzon()
    if caja is None:
        return 0
    hechos = 0
    hay = caja.pendientes(POR_VUELTA * 4)
    # Si se juntan muchos, al azar: los que no se puedan leer ahora no le tapan la entrada a los demás.
    for id_ in hay if len(hay) <= POR_VUELTA else random.sample(hay, POR_VUELTA):
        try:
            if db.scalar(select(BrebTransferencia.id).where(BrebTransferencia.buzon_id == id_)) is None:
                db.commit()  # no se le habla a nadie por red con una transacción abierta
                recibir(db, leer(caja.leer(id_)), id_)
            caja.archivar(id_)
            hechos += 1
            if not sigue():
                break
        except SinRespuesta:
            db.rollback()
            comun.log.warning("firma_sin_respuesta", correo=id_[:80])
        except Exception as e:
            db.rollback()
            comun.log.exception("correo_sin_leer", correo=id_[:80], error=type(e).__name__)
    return hechos


def recibir(db: Session, lectura: Lectura, buzon_id: str | None = None) -> BrebTransferencia | None:
    """Hace commit. None si no es de un banco."""
    if lectura.clase == "codigo":
        _guardar_codigo(db, lectura)
        return None
    if lectura.clase == "ajeno":
        db.commit()
        comun.log.info("correo_ajeno", motivo=lectura.motivo)
        return None
    if lectura.clase == "sospechoso" or lectura.aviso is None:
        return _sospechosa(db, lectura, buzon_id)
    return _del_banco(db, lectura, lectura.aviso, buzon_id)


def _guardar_codigo(db: Session, lectura: Lectura) -> None:
    """Solo para un Gmail que se está conectando y que ese correo nombra. De cualquier otro no se guarda nada."""
    from app.core.config import obtener_settings

    para, *nombrados = lectura.correos
    esperando = db.scalars(
        select(BrebCorreo)
        .where(
            BrebCorreo.estado == EstadoCorreo.POR_PROBAR,
            BrebCorreo.proveedor == "gmail",
            BrebCorreo.correo.in_(nombrados),
        )
        .with_for_update()
    ).all()
    nuestra = obtener_settings().breb_direccion.strip().lower()
    if not nuestra or para != nuestra or len({c.correo for c in esperando}) != 1:
        db.commit()
        comun.log.info("codigo_de_nadie")
        return
    for c in esperando:
        c.codigo_gmail, c.codigo_en = lectura.codigo, reloj.ahora()
    db.commit()


def _sospechosa(db: Session, lectura: Lectura, buzon_id: str | None) -> BrebTransferencia | None:
    ahora = reloj.ahora()
    hace_poco = select(func.count()).where(
        BrebTransferencia.estado == T.SOSPECHOSA, BrebTransferencia.leida_en > ahora - timedelta(hours=1)
    )
    if (db.scalar(hace_poco) or 0) >= _SOSPECHOSAS_POR_HORA:
        db.commit()
        comun.log.warning("demasiados_sospechosos")  # nadie llena el panel a punta de correos
        return None
    aviso = lectura.aviso
    t = BrebTransferencia(
        id=uuid.uuid4(),
        estado=T.SOSPECHOSA,
        confiable=False,
        banco=lectura.banco,
        valor=lectura.valor,
        hora=aviso.hora if aviso else ahora,
        leida_en=ahora,
        comprobante=aviso.comprobante if aviso else None,
        nombre=aviso.nombre if aviso else None,
        revisiones=lectura.revisiones,
        motivo=comun.una_linea(lectura.motivo or "Algo no cuadra.", 300),
        texto=lectura.texto,
        remitente=lectura.remitente,
        buzon_id=buzon_id,
        mensaje=lectura.mensaje,
        huella=lectura.huella,
    )
    if t.valor:  # a qué pago le estaba apuntando: solo para que una persona lo vea
        t.pago_id = db.scalar(
            select(BrebCobro.pago_id).where(BrebCobro.valor == t.valor).order_by(BrebCobro.creado_en.desc()).limit(1)
        )
    db.add(t)
    db.flush()
    auditoria.registrar(db, "breb.sospechosa", "breb_transferencia", t.id, None, {"motivo": t.motivo, "valor": t.valor})
    db.commit()
    return t


# ---- el aviso firmado ---------------------------------------------------------------------------------------------


def _repetida(db: Session, lectura: Lectura, aviso: Aviso) -> bool:
    return (
        db.scalar(
            select(BrebTransferencia.id)
            .where(
                BrebTransferencia.confiable.is_(True),
                or_(
                    BrebTransferencia.mensaje == lectura.mensaje,
                    BrebTransferencia.huella == lectura.huella,
                    (BrebTransferencia.banco == aviso.banco) & (BrebTransferencia.comprobante == aviso.comprobante),
                ),
            )
            .limit(1)
        )
        is not None
    )


def _correo_de(db: Session, aviso: Aviso) -> BrebCorreo | None:
    """El correo conectado que recibió ese aviso, de ese banco y ese destino."""
    suyos = db.scalars(
        select(BrebCorreo)
        .where(
            BrebCorreo.correo == aviso.para,
            BrebCorreo.banco == aviso.banco,
            BrebCorreo.estado != EstadoCorreo.DESCONECTADO,
        )
        .with_for_update()
    )
    return next((c for c in suyos if cobros.normal(c.destino) == cobros.normal(aviso.destino)), None)


def _llaves_de(db: Session, correo: BrebCorreo | None) -> list[uuid.UUID]:
    """Las de Clover que avisan ahí, primero la activa: lo que se esperaba en una anterior se sigue esperando."""
    if correo is None:
        return []
    llaves = db.scalars(
        select(BrebLlave).order_by(BrebLlave.estado != EstadoLlave.ACTIVA, BrebLlave.aprobada_en.desc())
    )
    return [x.id for x in llaves if cobros.es_de(x, correo.destino_tipo, correo.destino)]


def _del_banco(db: Session, lectura: Lectura, aviso: Aviso, buzon_id: str | None) -> BrebTransferencia | None:
    ahora = reloj.ahora()
    correo = _correo_de(db, aviso)
    llaves = _llaves_de(db, correo)
    revisiones = list(lectura.revisiones)
    t = BrebTransferencia(
        id=uuid.uuid4(),
        estado=T.POR_IDENTIFICAR,
        confiable=True,
        banco=aviso.banco,
        correo_id=correo.id if correo else None,
        llave_id=llaves[0] if llaves else None,
        valor=aviso.valor,
        hora=aviso.hora,
        leida_en=ahora,
        comprobante=aviso.comprobante,
        nombre=aviso.nombre,
        banco_origen=aviso.banco_origen,
        remitente=lectura.remitente,
        buzon_id=buzon_id,
        mensaje=lectura.mensaje,
        huella=lectura.huella,
    )
    if _repetida(db, lectura, aviso):
        return _no_cuenta(db, t, T.REPETIDA, [*revisiones, revision("nuevo", False, "Ya se había recibido")])
    revisiones.append(revision("nuevo", True, "Primera vez que llega"))
    if correo is None:
        detalle = "No llegó a una llave ni a una cuenta de Clover, o a un correo sin conectar"
        t.motivo = "El aviso es del banco, pero no de una llave de Clover."
        return _no_cuenta(db, t, T.SOSPECHOSA, [*revisiones, revision("destino", False, detalle)])
    revisiones.append(revision("destino", True, f"Llegó a {correo.destino}"))
    if aviso.hora > ahora + _ADELANTADO:
        t.motivo = "El correo dice una hora que todavía no llega."
        return _no_cuenta(db, t, T.SOSPECHOSA, [*revisiones, revision("hora", False, t.motivo)])
    t.revisiones = revisiones
    punto = db.begin_nested()
    try:
        db.add(t)
        db.flush()
        punto.commit()
    except IntegrityError:  # el mismo correo, leído a la vez por otro proceso
        punto.rollback()
        db.rollback()
        return None
    correo.ultimo_aviso_en, correo.ultimo_valor = aviso.hora, aviso.valor
    if correo.estado != EstadoCorreo.ACTIVO:
        return _sin_aprobar(db, t, correo)
    if not llaves:
        return _por_identificar(db, t, "Llegó a una cuenta que ya no es la de la llave.")
    return _buscar_pago(db, t, llaves)


def _no_cuenta(
    db: Session, t: BrebTransferencia, estado: EstadoTransferencia, revisiones: list[dict[str, Any]]
) -> BrebTransferencia:
    t.estado, t.confiable, t.revisiones = estado, False, revisiones
    db.add(t)
    db.flush()
    auditoria.registrar(db, f"breb.{estado}", "breb_transferencia", t.id, None, {"valor": t.valor})
    db.commit()
    return t


def _sin_aprobar(db: Session, t: BrebTransferencia, correo: BrebCorreo) -> BrebTransferencia:
    """Un correo que nadie más ha aprobado no confirma pagos: solo se ve si la conexión quedó bien."""
    prueba = (
        correo.estado == EstadoCorreo.POR_PROBAR
        and t.valor == int(comun.parametro(db, "breb_prueba_valor"))
        and t.hora >= correo.conectado_en - _RELOJES
    )
    if not prueba:
        return _por_identificar(db, t, "Lo trajo un correo que todavía no está aprobado.")
    MAQUINA_CORREO.validar(correo.estado, EstadoCorreo.PROBADO)
    correo.estado, correo.probado_en, correo.prueba_hora = EstadoCorreo.PROBADO, reloj.ahora(), t.hora
    t.motivo = "Es la transferencia de prueba."
    _asentar_llegada(db, t)
    _cambiar(db, t, T.PRUEBA)
    db.commit()
    return t


def _candidatos(db: Session, t: BrebTransferencia, llaves: list[uuid.UUID]) -> list[BrebCobro]:
    """Los pagos que pedían ese valor exacto cuando entró la plata. También los que la persona ya había dejado: esos
    no dan boletos, se devuelven."""
    horas = timedelta(hours=int(comun.parametro(db, "breb_tarde_horas")))
    return list(
        db.scalars(
            select(BrebCobro)
            .join(Pago, Pago.id == BrebCobro.pago_id)
            .where(
                BrebCobro.llave_id.in_(llaves),
                BrebCobro.valor == t.valor,
                or_(
                    BrebCobro.estado.in_([EstadoCobro.ESPERANDO, EstadoCobro.VENCIDO])
                    & (Pago.estado == EstadoPago.PENDIENTE),
                    (BrebCobro.estado == EstadoCobro.CERRADO) & (Pago.estado == EstadoPago.RECHAZADO),
                ),
                BrebCobro.creado_en <= t.hora + _RELOJES,
                BrebCobro.creado_en >= t.hora - horas,
            )
        )
    )


def _buscar_pago(db: Session, t: BrebTransferencia, llaves: list[uuid.UUID]) -> BrebTransferencia:
    iguales = _candidatos(db, t, llaves)
    if len(iguales) > 1:
        return _por_identificar(db, t, "Hay más de un pago que esperaba este mismo valor.")
    if iguales:
        pago = db.get(Pago, iguales[0].pago_id)
        assert pago is not None
        if _aplicar(db, t, pago.referencia):
            return t
        return _por_identificar(db, t, "El pago que esperaba este valor ya se había resuelto.")
    if db.scalar(
        select(BrebCobro.id).where(
            BrebCobro.llave_id.in_(llaves),
            BrebCobro.valor == t.valor,
            BrebCobro.estado == EstadoCobro.ESPERANDO,
            BrebCobro.creado_en > t.hora + _RELOJES,
        )
    ):
        return _por_identificar(db, t, "El valor coincide con un pago, pero la plata entró antes de que empezara.")
    return _valor_distinto(db, t, llaves) or _por_identificar(db, t, "Ningún pago esperaba este valor.")


def _aplicar(db: Session, t: BrebTransferencia, referencia: str, a_mano: bool = False) -> bool:
    """Hace commit si aplica. False: el pago ya no estaba por resolver (otro correo llegó primero)."""
    pago = pagos.bloquear(db, referencia)
    cobro = cobros.de_pago(db, pago.id, bloquear=True) if pago is not None else None
    dejado = pago is not None and pago.estado == EstadoPago.RECHAZADO and not a_mano
    if pago is None or cobro is None or not (pago.estado == EstadoPago.PENDIENTE or dejado):
        return False
    cierre = cobro.hasta if cobro.estado != EstadoCobro.REVISION else max(cobro.hasta, t.hora)
    t.tarde = t.hora > cierre
    t.pago_id, cobro.estado = pago.id, EstadoCobro.PAGADO
    revisiones = [r for r in t.revisiones if r["clave"] not in ("valor", "hora")]
    exacto = "La unieron dos personas" if a_mano else f"El exacto: {comun.pesos(t.valor or 0)}"
    t.revisiones = [
        *revisiones,
        revision("valor", True, exacto),
        revision("hora", not t.tarde, "Después del tiempo del pago" if t.tarde else "Dentro del tiempo del pago"),
    ]
    t.motivo = None
    _cambiar(db, t, T.CONFIRMADA)
    # Sin el nombre ni el comprobante: esto queda en los avisos de la pasarela.
    pagos.aplicar_resultado(
        db,
        {
            "evento_id": f"BREB-{t.id.hex}",
            "referencia": referencia,
            "resultado": "aprobado",
            "monto": t.valor,
            "moneda": MONEDA,
            "referencia_pasarela": f"BREB-{t.id.hex}",
            "origen": "correo" if t.origen == "correo" else "extracto",
        },
    )
    return True


def _cambiar(db: Session, t: BrebTransferencia, hacia: EstadoTransferencia, actor: Any = None) -> None:
    if t.estado != hacia:
        MAQUINA_TRANSFERENCIA.validar(t.estado, hacia)
        t.estado = hacia
    datos = {"valor": t.valor, "tarde": t.tarde, "motivo": t.motivo}
    auditoria.registrar(db, f"breb.{hacia}", "breb_transferencia", t.id, actor, datos)
    db.flush()


# ---- plata que no es de ningún pago -------------------------------------------------------------------------------


def _asentar(db: Session, t: BrebTransferencia, cual: str, texto: str, debe: str, haber: str) -> None:
    from app.modulos.dinero_entrega import libro

    valor = int(t.valor or 0)
    libro.asentar_una_vez(db, f"breb:{t.id}:{cual}", texto, [(debe, valor, 0), (haber, 0, valor)])


def _asentar_llegada(db: Session, t: BrebTransferencia) -> None:
    _asentar(
        db,
        t,
        "llego",
        "Llegó a la llave Bre-B plata sin un pago que la espere",
        "banco_clover",
        "cobros_por_identificar",
    )


def _por_identificar(db: Session, t: BrebTransferencia, motivo: str) -> BrebTransferencia:
    t.revisiones = [*t.revisiones, revision("valor", False, motivo), revision("hora", None, "No se alcanzó a mirar")]
    sin_dueno(db, t, motivo)
    db.commit()
    return t


def sin_dueno(db: Session, t: BrebTransferencia, motivo: str) -> None:
    """Entró y no se sabe de qué pago es. Sin commit."""
    t.motivo = motivo
    _asentar_llegada(db, t)
    _cambiar(db, t, T.POR_IDENTIFICAR)


def _valor_distinto(db: Session, t: BrebTransferencia, llaves: list[uuid.UUID]) -> BrebTransferencia | None:
    """Alguien escribió mal el valor: se sabe por el nombre, y solo si es de UN pago. Mientras una persona decide, se le
    siguen guardando los números; no si mandó una parte pequeña, que así cualquiera los apartaría casi gratis."""
    esperando = db.execute(
        select(BrebCobro, Usuario, Pago.referencia)
        .join(Pago, Pago.id == BrebCobro.pago_id)
        .join(Usuario, Usuario.id == Pago.pagador_id)
        .where(
            BrebCobro.llave_id.in_(llaves),
            BrebCobro.estado == EstadoCobro.ESPERANDO,
            Pago.estado == EstadoPago.PENDIENTE,
            BrebCobro.creado_en <= t.hora + _RELOJES,
            BrebCobro.hasta >= t.hora,
        )
    ).all()
    suyos = [
        (c, ref)
        for c, u, ref in esperando
        if comun.mismo_nombre(t.nombre, f"{u.nombres or ''} {u.apellidos or ''}") and (t.valor or 0) * 2 >= c.precio
    ]
    if len(suyos) != 1:
        return None
    cobro, referencia = suyos[0]
    pago = pagos.bloquear(db, referencia)
    bloqueado = cobros.de_pago(db, cobro.pago_id, bloquear=True)
    if pago is None or bloqueado is None or pago.estado != EstadoPago.PENDIENTE:
        return None
    if bloqueado.estado != EstadoCobro.ESPERANDO:
        return None
    bloqueado.estado = EstadoCobro.REVISION
    reserva = db.scalar(select(Reserva).where(Reserva.id == pago.reserva_id).with_for_update())
    if reserva is not None and reserva.estado == EstadoReserva.ACTIVA:
        hasta = reloj.ahora() + timedelta(hours=int(comun.parametro(db, "breb_revision_horas")))
        cierre = db.scalar(select(Rifa.cierre_ventas_en).where(Rifa.id == pago.rifa_id))
        reserva.expira_en = max(reserva.expira_en, min(hasta, cierre) if cierre else hasta)
        bloqueado.hasta = reserva.expira_en
    t.pago_id = pago.id
    diferencia = (t.valor or 0) - bloqueado.valor
    t.motivo = f"{'Sobraron' if diferencia > 0 else 'Faltaron'} {comun.pesos(abs(diferencia))}."
    t.revisiones = [*t.revisiones, revision("valor", False, t.motivo), revision("hora", True, "Dentro del tiempo")]
    _asentar_llegada(db, t)
    _cambiar(db, t, T.VALOR_DISTINTO)
    _avisar_valor_distinto(db, pago, t, bloqueado)
    db.commit()
    return t


def _avisar_valor_distinto(db: Session, pago: Pago, t: BrebTransferencia, cobro: BrebCobro) -> None:
    from app.modulos.avisos import servicio as avisos

    avisos.avisar(
        db,
        pago.pagador_id,
        "devolucion",
        "Llegó otro valor",
        f"Nos llegaron {comun.pesos(t.valor or 0)} y te pedimos {comun.pesos(cobro.valor)}. Lo estamos revisando.",
        clave=f"breb:{t.id}",
    )


# ---- lo que hace Finanzas -----------------------------------------------------------------------------------------


def obtener(db: Session, ident: str, bloquear: bool = False) -> BrebTransferencia:
    try:
        q = select(BrebTransferencia).where(BrebTransferencia.id == uuid.UUID(ident))
    except ValueError:
        raise NoEncontrado("No encontramos esa transferencia.", "TRANSFERENCIA_NO_ENCONTRADA") from None
    t = db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)
    if t is None:
        raise NoEncontrado("No encontramos esa transferencia.", "TRANSFERENCIA_NO_ENCONTRADA")
    return t


def pedidos_abiertos(db: Session, t: BrebTransferencia) -> list[Aprobacion]:
    return list(
        db.scalars(
            select(Aprobacion).where(
                Aprobacion.objeto_tipo == "breb_transferencia",
                Aprobacion.objeto_id == str(t.id),
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
            )
        )
    )


def _exigir_sin_otro_pedido(db: Session, t: BrebTransferencia, este: uuid.UUID | None = None) -> None:
    otros = [a for a in pedidos_abiertos(db, t) if a.id != este]
    if otros:
        raise Conflicto(
            "APROBACION_PENDIENTE",
            f"Ya hay un pedido pendiente sobre esto ({otros[0].codigo}). Resuélvelo o retíralo antes de pedir otro.",
            detalles={"id": str(otros[0].id), "codigo": otros[0].codigo},
        )


def _pago_para_unir(db: Session, t: BrebTransferencia, referencia: str, bloquear: bool = False) -> tuple[Pago, int]:
    """Solo si con esa plata alcanza el precio, o faltan los pesos que Clover igual iba a poner."""
    pago = (
        pagos.bloquear(db, referencia)
        if bloquear
        else db.scalar(select(Pago).where(Pago.referencia == referencia.upper()))
    )
    cobro = cobros.de_pago(db, pago.id, bloquear=bloquear) if pago is not None else None
    if pago is None or cobro is None:
        raise NoEncontrado("No encontramos ese pago con llave.", "PAGO_NO_ENCONTRADO")
    if pago.estado != EstadoPago.PENDIENTE or cobro.estado in (EstadoCobro.PAGADO, EstadoCobro.CERRADO):
        raise Conflicto("PAGO_YA_RESUELTO", "Ese pago ya se resolvió: no espera ninguna transferencia.")
    if cobro.pidio_devolucion_en is not None:
        raise Conflicto("PIDIO_DEVOLUCION", "Esta persona pidió que le devuelvan la plata. Pide la devolución.")
    aporte = cobro.precio - int(t.valor or 0)
    if not 0 <= aporte <= 99:
        raise Conflicto(
            "VALOR_NO_ALCANZA",
            f"Llegaron {comun.pesos(t.valor or 0)} y la compra vale {comun.pesos(cobro.precio)}: no se puede unir. "
            "Pide la devolución.",
            detalles={"valor": t.valor, "precio": cobro.precio},
        )
    return pago, aporte


def validar_unir(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    t = obtener(db, objeto_id, bloquear=True)
    if t.estado not in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO):
        raise Conflicto("TRANSFERENCIA_YA_RESUELTA", "Esta transferencia ya se resolvió.")
    _exigir_sin_otro_pedido(db, t)
    pago, _ = _pago_para_unir(db, t, str(datos.get("referencia") or ""))
    rifa = db.get(Rifa, pago.rifa_id)
    return {"referencia": pago.referencia, "valor": t.valor, "rifa_codigo": rifa.codigo if rifa else None}


def al_aprobar_unir(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    t = obtener(db, ap.objeto_id)
    referencia = str(ap.datos["referencia"])
    pago, aporte = _pago_para_unir(db, t, referencia, bloquear=True)
    t = obtener(db, ap.objeto_id, bloquear=True)
    if t.estado not in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO):
        raise Conflicto("TRANSFERENCIA_YA_RESUELTA", "Esta transferencia ya se resolvió.")
    _soltar_otro(db, t, pago.id)
    # Se ajusta a lo que de verdad llegó: lo que falte para el precio lo pone Clover.
    antes = pago.monto
    pago.monto, pago.aporte = int(t.valor or 0), aporte
    t.atendida_por, t.atendida_en = ap.pedida_por, reloj.ahora()
    _asentar(db, t, "unida", f"Se identificó: es del pago {referencia}", "cobros_por_identificar", "banco_clover")
    auditoria.registrar(
        db, "breb.unida", "pago", referencia, actor, {"antes": antes, "monto": pago.monto, "aporte": aporte}
    )
    # Con el commit de `aplicar_resultado` queda también lo anterior. Quien aprueba lo registra `aprobaciones` después.
    ap.estado, ap.resuelta_por, ap.resuelta_en = EstadoAprobacion.APROBADA, actor.id, reloj.ahora()
    if not _aplicar(db, t, referencia, a_mano=True):
        raise Conflicto("PAGO_YA_RESUELTO", "Ese pago ya se resolvió: no espera ninguna transferencia.")
    db.refresh(pago)
    return {"transferencia": str(t.id), "pago": referencia, "estado_pago": pago.estado}


def _soltar_otro(db: Session, t: BrebTransferencia, pago_id: uuid.UUID) -> None:
    """Se creía de otro pago: ese vuelve a esperar lo suyo."""
    if t.pago_id is None or t.pago_id == pago_id:
        return
    otro = cobros.de_pago(db, t.pago_id, bloquear=True)
    if otro is not None and otro.estado == EstadoCobro.REVISION:
        otro.estado = EstadoCobro.VENCIDO
    t.pago_id = None


def validar_devolver(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    t = obtener(db, objeto_id, bloquear=True)
    if t.estado not in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO, T.PRUEBA):
        raise Conflicto("TRANSFERENCIA_YA_RESUELTA", "Esta transferencia ya se resolvió.")
    _exigir_sin_otro_pedido(db, t)
    return {"valor": t.valor}


def al_aprobar_devolver(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    from app.modulos.dinero_entrega import ordenes

    t = obtener(db, ap.objeto_id)
    pago = db.get(Pago, t.pago_id) if t.pago_id else None
    if pago is not None:
        pagos.bloquear(db, pago.referencia)
    t = obtener(db, ap.objeto_id, bloquear=True)
    if t.estado not in (T.POR_IDENTIFICAR, T.VALOR_DISTINTO, T.PRUEBA):
        raise Conflicto("TRANSFERENCIA_YA_RESUELTA", "Esta transferencia ya se resolvió.")
    t.atendida_por, t.atendida_en = ap.pedida_por, reloj.ahora()
    referencia = ordenes.devolver_transferencia(db, t.id, int(t.valor or 0))
    _asentar(
        db, t, "por_devolver", "Se devuelve a quien transfirió", "cobros_por_identificar", "devoluciones_por_pagar"
    )
    _cambiar(db, t, T.POR_DEVOLVER, actor)
    if pago is not None and pago.estado == EstadoPago.PENDIENTE:
        # Sus números se sueltan y el pago se cierra; la plata sale con la orden de arriba, no con otra devolución.
        ap.estado, ap.resuelta_por, ap.resuelta_en = EstadoAprobacion.APROBADA, actor.id, reloj.ahora()
        cobro = cobros.de_pago(db, pago.id, bloquear=True)
        reserva = db.scalar(select(Reserva).where(Reserva.id == pago.reserva_id).with_for_update())
        if reserva is not None and reserva.estado == EstadoReserva.ACTIVA:
            reserva.expira_en = min(reserva.expira_en, reloj.ahora())
        if cobro is not None:
            cobros._cerrar(db, pago, cobro, "Llegó otro valor: te lo devolvemos.", f"BREB-DEVUELTA-{t.id.hex}", True)
    return {"transferencia": str(t.id), "orden": referencia}


def devuelta(db: Session, transferencia_id: uuid.UUID, bien: bool) -> None:
    """La persona que la transfirió de vuelta dijo cómo terminó. Si no se pudo, sigue por devolver, con otra orden."""
    from app.modulos.dinero_entrega import ordenes

    t = obtener(db, str(transferencia_id), bloquear=True)
    if t.estado != T.POR_DEVOLVER:
        raise Conflicto("TRANSFERENCIA_YA_RESUELTA", "Esta transferencia ya se resolvió.")
    if not bien:
        ordenes.devolver_transferencia(db, t.id, int(t.valor or 0))
        return
    _asentar(db, t, "devuelta", "Se devolvió a quien transfirió", "devoluciones_por_pagar", "banco_clover")
    _cambiar(db, t, T.DEVUELTA)


def descartar(db: Session, actor: Usuario, ident: str, motivo_codigo: str | None, detalle: str | None) -> None:
    from app.modulos.catalogo import motivos

    motivo = motivos.validar(db, "breb_descartar", motivo_codigo, detalle)
    t = obtener(db, ident, bloquear=True)
    if t.estado != T.SOSPECHOSA:
        raise Conflicto("TRANSFERENCIA_NO_SOSPECHOSA", "Solo se descartan las sospechosas: las demás traen plata.")
    t.atendida_por, t.atendida_en = actor.id, reloj.ahora()
    t.motivo = comun.una_linea(f"{t.motivo or ''} {motivo.texto} {detalle or ''}", 300)
    _cambiar(db, t, T.DESCARTADA, actor)
    db.commit()


def abrir_caso(db: Session, actor: Usuario, ident: str, nota: str | None) -> str:
    from app.modulos.soporte_control import casos

    t = obtener(db, ident, bloquear=True)
    if t.caso:
        raise Conflicto("CASO_YA_ABIERTO", f"Ya hay un caso abierto: {t.caso}.", detalles={"caso": t.caso})
    pago = db.get(Pago, t.pago_id) if t.pago_id else None
    banco = bancos.nombre(t.banco) or "banco"
    asunto = f"Pago con llave por revisar: {comun.pesos(t.valor)}" if t.valor else "Correo del banco por revisar"
    caso = casos.abrir_caso_sistema(
        db,
        pago.pagador_id if pago else None,
        "pago",
        asunto,
        " ".join(x for x in (f"{banco}.", t.motivo, nota) if x),
        rifa_id=pago.rifa_id if pago else None,
        referencia=pago.referencia if pago else None,
        area="finanzas",
        actor=actor,
    )
    db.flush()
    db.refresh(caso)
    t.caso = caso.codigo
    auditoria.registrar(db, "breb.con_caso", "breb_transferencia", t.id, actor, {"caso": t.caso})
    db.commit()
    return caso.codigo


# ---- limpiar ------------------------------------------------------------------------------------------------------


def purgar(db: Session) -> int:
    """Trabajo: a los 30 días no queda el correo ni su texto; solo valor, hora, banco, comprobante y nombre."""
    limite = reloj.ahora() - timedelta(days=comun.DIAS_DEL_CORREO)
    viejas = db.scalars(
        select(BrebTransferencia)
        .where(BrebTransferencia.leida_en < limite, BrebTransferencia.texto.is_not(None))
        .limit(500)
    ).all()
    for t in viejas:
        t.texto = None
    db.commit()
    caja = buzon()
    return len(viejas) + (caja.purgar(comun.DIAS_DEL_CORREO) if caja else 0)
