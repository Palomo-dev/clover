"""Contrato público de pagos.

    crear_pago(db, tipo, monto, medio, pagador, rifa_id=None, reserva_id=None, detalle=None) -> Pago
        Crea el cobro PENDIENTE en la pasarela. No hace commit (lo hace quien llama, junto con lo suyo).
    registrar_manejador(tipo, al_aprobar, al_rechazar)
        Cada módulo dueño de un tipo de pago decide qué pasa al aprobarse o rechazarse:
          al_aprobar(db, pago) -> str      efecto aplicado (p. ej. «boletos_emitidos»)
                                           o lanza PagoNoAplicable → el pago queda POR_DEVOLVER
          al_rechazar(db, pago) -> str
    procesar_notificacion(db, cuerpo: bytes, firma: str) -> dict
        Aviso firmado de la pasarela. IDEMPOTENTE: el mismo evento_id solo produce efectos una vez,
        y un pago que ya no está PENDIENTE no se vuelve a aplicar. Si la pasarela cobró otro valor, o cobró después de
        rechazar, no se emite nada: queda POR_DEVOLVER por lo que de verdad cobró.
    aplicar_resultado(db, aviso) -> dict
        Lo mismo, para un resultado que ya se sabe que viene de la pasarela (p. ej. porque se le preguntó).
    asentar(db, descripcion, lineas, rifa_id=None, pago_id=None)
        Libro de doble partida: lanza error si débitos ≠ créditos.

La confirmación de un pago SOLO llega por la notificación firmada (servidor a servidor), nunca por lo
que diga el navegador del comprador.
"""

import json
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, object_session

from app.core import eventos, reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.externos import IGNORADO, AvisoIlegible, FirmaInvalida, OrdenRechazada
from app.core.memoria import Memoria
from app.core.seguridad import codigo_alfanumerico, firmar
from app.modulos.auditoria import servicio as auditoria
from app.modulos.pagos import pasarela
from app.modulos.pagos.modelos import (
    MAQUINA_PAGO,
    EstadoPago,
    MovimientoContable,
    NotificacionPasarela,
    Pago,
    TipoPago,
)
from app.modulos.pagos.pasarela import (
    MONEDA,
    Cobro,
    CobroDesconocido,
    DatosDeCobro,
    EstadoCobro,
    Formulario,
    NoSeCobro,
    Pagador,
    PasarelaSimulada,
    de,
)

PASARELA_SIMULADA = PasarelaSimulada.nombre
_DESCRIPCION = {TipoPago.COMPRA_BOLETOS: "Boletos de Clover", TipoPago.PAGO_PREVIO_RIFA: "Pago previo de tu rifa"}


class PagoNoAplicable(Exception):
    """El pago se aprobó en la pasarela pero no se puede aplicar (p. ej. reserva vencida): se devuelve."""

    def __init__(self, motivo: str) -> None:
        super().__init__(motivo)
        self.motivo = motivo


@dataclass
class _Manejador:
    al_aprobar: Callable[[Session, Pago], str]
    al_rechazar: Callable[[Session, Pago], str]


_MANEJADORES: dict[str, _Manejador] = {}


def registrar_manejador(
    tipo: str, al_aprobar: Callable[[Session, Pago], str], al_rechazar: Callable[[Session, Pago], str]
) -> None:
    _MANEJADORES[tipo] = _Manejador(al_aprobar, al_rechazar)


# ---- Libro contable -----------------------------------------------------------------------------


def asentar(
    db: Session,
    descripcion: str,
    lineas: list[tuple[str, int, int]],
    rifa_id: uuid.UUID | None = None,
    pago_id: uuid.UUID | None = None,
) -> uuid.UUID:
    """`lineas`: (cuenta, débito, crédito). Las líneas en cero se omiten."""
    lineas = [ln for ln in lineas if ln[1] or ln[2]]
    debitos = sum(d for _, d, _ in lineas)
    creditos = sum(c for _, _, c in lineas)
    if debitos != creditos or debitos == 0:
        raise ErrorClover(
            "ASIENTO_DESCUADRADO",
            "El asiento contable no cuadra.",
            500,
            detalles={"debitos": debitos, "creditos": creditos},
        )
    transaccion = uuid.uuid4()
    for cuenta, debito, credito in lineas:
        db.add(
            MovimientoContable(
                transaccion_id=transaccion,
                cuenta=cuenta,
                debito=debito,
                credito=credito,
                rifa_id=rifa_id,
                pago_id=pago_id,
                descripcion=descripcion[:160],
            )
        )
    db.flush()
    return transaccion


def saldos(db: Session, rifa_id: uuid.UUID | None = None) -> dict[str, int]:
    """Saldo (débitos − créditos) por cuenta."""
    q = select(MovimientoContable.cuenta, func.sum(MovimientoContable.debito - MovimientoContable.credito)).group_by(
        MovimientoContable.cuenta
    )
    if rifa_id is not None:
        q = q.where(MovimientoContable.rifa_id == rifa_id)
    return {cuenta: int(saldo) for cuenta, saldo in db.execute(q)}


# ---- Pagos --------------------------------------------------------------------------------------


def crear_pago(
    db: Session,
    tipo: str,
    monto: int,
    medio: str,
    pagador: Any,
    rifa_id: uuid.UUID | None = None,
    reserva_id: uuid.UUID | None = None,
    detalle: dict[str, Any] | None = None,
    con_pasarela: str | None = None,
    aporte: int = 0,
) -> Pago:
    """`monto`: lo que paga la persona. `aporte`: lo que pone Clover para completar el precio (solo llave Bre-B)."""
    if not isinstance(monto, int) or monto <= 0:
        raise ErrorClover("MONTO_INVALIDO", "El monto a pagar no es válido.", 422)
    if con_pasarela in pasarela.DIRECTAS:
        proveedor = pasarela.de(str(con_pasarela))
    elif con_pasarela:
        proveedor = pasarela.la_elegida(con_pasarela, medio)
    else:
        fallaron = _las_que_fallaron(db, tipo, rifa_id, reserva_id)
        proveedor = pasarela.para_cobrar(medio, fallaron, reparto_de(db, medio))
    pago = Pago(
        referencia=f"PG-{codigo_alfanumerico(10)}",
        tipo=tipo,
        estado=EstadoPago.PENDIENTE,
        monto=monto,
        aporte=aporte,
        medio=medio,
        pagador_id=pagador.id,
        rifa_id=rifa_id,
        reserva_id=reserva_id,
        pasarela=proveedor.nombre,
        detalle=detalle or {},
    )
    db.add(pago)
    db.flush()
    auditoria.registrar(
        db, "pago.creado", "pago", pago.referencia, pagador, {"tipo": tipo, "monto": monto, "medio": medio}
    )
    return pago


def reparto_de(db: Session, medio: str) -> dict[str, int] | None:
    """Cómo se reparte ese medio entre las pasarelas, si Finanzas lo cambió en el panel. None: la configuración."""
    from app.modulos.catalogo import servicio as catalogo

    suyo = (catalogo.parametro(db, "pagos_reparto", {}) or {}).get(medio)
    return {str(n): int(p) for n, p in suyo.items()} if suyo else None


def _las_que_fallaron(db: Session, tipo: str, rifa_id: uuid.UUID | None, reserva_id: uuid.UUID | None) -> set[str]:
    """Las que hace un momento no pudieron abrir este mismo cobro: al intentar de nuevo se prueba con otra."""
    lo_mismo = Pago.reserva_id == reserva_id if reserva_id else Pago.rifa_id == rifa_id
    hace_poco = Pago.creado_en > func.now() - timedelta(minutes=30)
    sin_abrir = Pago.detalle["sin_abrir"].astext == "true"
    return set(db.scalars(select(Pago.pasarela).where(Pago.tipo == tipo, lo_mismo, sin_abrir, hace_poco)))


def url_pasarela(pago: Pago) -> str | None:
    """Donde la persona paga, si ya se abrió el cobro."""
    return (pago.detalle or {}).get("url_pago")


def abrir(db: Session, pago: Pago) -> str:
    """Le pide a la pasarela la página de pago. Va DESPUÉS del commit que creó el pago: no se le habla a nadie por red
    con una transacción abierta. Si no se puede abrir, el pago queda rechazado (nadie alcanzó a pagarlo) y la persona
    puede intentar de nuevo."""
    ya = url_pasarela(pago)
    if ya or es_adentro(pago) or pago.pasarela in pasarela.DIRECTAS:
        return ya or ""
    referencia, proveedor = pago.referencia, de(pago.pasarela)
    cobro = _cobro_de(db, pago)
    db.commit()
    falla: Exception | None = None
    motivo = "No pudimos abrir la pasarela."
    try:
        abierto = proveedor.crear_cobro(cobro)
    except OrdenRechazada as e:
        falla, motivo = e, e.motivo
    except Exception as e:
        falla = e
    if falla is not None:
        _no_abrio(db, pago, falla, motivo)
        raise _por_que_no_abrio(falla) from falla
    fila = db.scalar(
        select(Pago).where(Pago.referencia == referencia).with_for_update().execution_options(populate_existing=True)
    )
    assert fila is not None
    fila.detalle = {**(fila.detalle or {}), "url_pago": abierto.url}
    if abierto.referencia_pasarela and not fila.referencia_pasarela:
        fila.referencia_pasarela = abierto.referencia_pasarela[:64]
    db.commit()
    return abierto.url


def _cobro_de(db: Session, pago: Pago) -> Cobro:
    base = obtener_settings().url_api.rstrip("/")
    return Cobro(
        pago.referencia,
        pago.monto,
        pago.medio,
        _DESCRIPCION.get(pago.tipo, "Clover"),
        vence=_vence(db, pago),
        volver_a=f"{base}/pagos/{pago.referencia}/vuelta" if base else None,
    )


def _no_abrio(db: Session, pago: Pago, falla: Exception, motivo: str) -> None:
    """El cobro no existe en la pasarela: el pago queda rechazado y la persona puede intentar de nuevo."""
    # Solo el tipo de error: el texto del proveedor podría traer datos de la persona.
    structlog.get_logger("clover.pagos").warning(
        "pago_no_abierto", referencia=pago.referencia, error=type(falla).__name__
    )
    pago.detalle = {**(pago.detalle or {}), "sin_abrir": True}
    db.flush()
    aplicar_resultado(
        db,
        {
            "evento_id": f"SIN-ABRIR-{pago.referencia}",
            "referencia": pago.referencia,
            "resultado": "rechazado",
            "motivo": motivo,
            "origen": "apertura",
        },
    )


def _por_que_no_abrio(falla: Exception) -> ErrorClover:
    if isinstance(falla, OrdenRechazada):
        return Conflicto(
            "PAGO_NO_ABIERTO", "La pasarela no aceptó este pago. No te cobramos nada. Prueba con otro medio."
        )
    return ErrorClover(
        "PASARELA_NO_RESPONDE",
        "No pudimos abrir el pago. No te cobramos nada. Intenta de nuevo en un momento.",
        503,
    )


# ---- Pagar en las pantallas de Clover ---------------------------------------------------------------------------

_SE_DA_POR_PERDIDO = timedelta(seconds=60)  # sin rastro en la pasarela después de esto, el cobro no le llegó
_RECIEN: Memoria[bool] = Memoria(20_000, segundos=2)
_HACE_RATO: Memoria[bool] = Memoria(20_000, segundos=8)


def es_adentro(pago: Pago) -> bool:
    return bool((pago.detalle or {}).get("adentro"))


def _pagador(db: Session, usuario: Any) -> Pagador:
    """Lo de la cuenta y, si falta, lo del registro del comprador: quien entra con el celular puso ahí su correo."""
    from app.modulos.jugadores.modelos import DatosJugador

    registro = db.get(DatosJugador, usuario.id)
    nombres, apellidos = usuario.nombres or "", usuario.apellidos or ""
    if registro is None:
        tipo, documento = usuario.tipo_documento, usuario.numero_documento
    else:
        tipo, documento = registro.tipo_documento, registro.numero_documento
        if not (nombres or apellidos):
            nombres, apellidos = registro.primer_nombre, registro.primer_apellido
    # Sin `direccion`: el registro la guarda en una sola línea, y no pregunta el barrio ni el código postal.
    return Pagador(
        nombre=f"{nombres} {apellidos}".strip(),
        nombres=nombres,
        apellidos=apellidos,
        correo=usuario.correo or (registro.correo if registro else None),
        celular=usuario.celular or (registro.celular if registro else None),
        tipo_documento=tipo,
        documento=documento,
    )


def formulario(db: Session, medio: str, usuario: Any, reserva_id: uuid.UUID) -> tuple[str, Formulario] | None:
    """Con qué pasarela se le cobra y lo que necesita la pantalla. Si a la que le tocó le falta algo para cobrarle
    aquí, se prueba con las demás. None: ninguna puede, y se paga en la página de la pasarela."""
    fallaron = _las_que_fallaron(db, TipoPago.COMPRA_BOLETOS, None, reserva_id)
    pagador, reparto = _pagador(db, usuario), reparto_de(db, medio)
    db.commit()  # no se le habla a nadie por red con una transacción abierta
    for quien in pasarela.en_turno(medio, fallaron, reparto):
        try:
            hoja = quien.formulario(medio, pagador)
        except Exception as e:  # su página puede estar bien aunque esto falle
            structlog.get_logger("clover.pagos").warning(
                "sin_formulario", pasarela=quien.nombre, error=type(e).__name__
            )
            continue
        if hoja:
            return quien.nombre, hoja
    return None


def exigir_datos(medio: str, datos: DatosDeCobro) -> None:
    """Antes de crear el pago: que esté lo que pide cada medio."""
    falta = {
        "tarjeta": None if datos.token and not datos.token.isdigit() else "Revisa los datos de tu tarjeta.",
        "nequi": None if datos.celular else "Escribe el celular de tu Nequi.",
        "pse": None if datos.banco else "Elige tu banco.",
        "daviplata": None,  # la cédula es la del registro
        "bancolombia": None,  # la persona entra a su cuenta en la página del banco
    }.get(medio, "Ese medio se paga en la página de la pasarela.")
    if falta:
        raise ErrorClover("DATOS_DEL_PAGO", falta, 422)


def cobrar(db: Session, pago: Pago, datos: DatosDeCobro, usuario: Any) -> None:
    """Cobra con lo que la persona puso en la pantalla de Clover. Va DESPUÉS del commit que creó el pago. Si no se
    sabe si la pasarela alcanzó a cobrar, el pago sigue pendiente y se le pregunta (`preguntar_ya`)."""
    referencia, quien, cobro, pagador = pago.referencia, de(pago.pasarela), _cobro_de(db, pago), _pagador(db, usuario)
    db.commit()
    try:
        dice = quien.cobrar(cobro, datos, pagador)
    except (OrdenRechazada, NoSeCobro) as e:
        _no_abrio(db, pago, e, getattr(e, "motivo", "No pudimos abrir la pasarela."))
        raise _por_que_no_abrio(e) from e
    except Exception as e:
        structlog.get_logger("clover.pagos").warning("cobro_en_duda", referencia=referencia, error=type(e).__name__)
        return
    _anotar_respuesta(db, referencia, dice, "cobro")


def olvidar_consulta(referencia: str) -> None:
    """Acaba de pasar algo con ese pago: la próxima pregunta no espera."""
    _RECIEN.quitar(referencia)
    _HACE_RATO.quitar(referencia)


def preguntar_ya(db: Session, pago: Pago) -> bool:
    """La persona está esperando en la pantalla: se le pregunta a la pasarela sin esperar su aviso, cada dos segundos
    en el primer minuto y después cada ocho. Devuelve si algo pudo cambiar."""
    if pago.estado != EstadoPago.PENDIENTE or not es_adentro(pago):
        return False
    lleva = db.scalar(select(func.now())) - pago.creado_en
    frecuencia = _RECIEN if lleva < _SE_DA_POR_PERDIDO else _HACE_RATO
    me_toca: list[bool] = []
    frecuencia.dar(pago.referencia, lambda: me_toca.append(True) or True)
    if not me_toca:
        return False
    referencia, suya, quien = pago.referencia, pago.referencia_pasarela, de(pago.pasarela)
    db.commit()
    try:
        dice = quien.consultar_pago(referencia, suya)
    except CobroDesconocido as e:
        if lleva < _SE_DA_POR_PERDIDO:
            return False
        _no_abrio(db, pago, e, "La pasarela no recibió el pago.")
        return True
    except Exception as e:  # el aviso o la próxima consulta lo resuelven
        structlog.get_logger("clover.pagos").warning(
            "consulta_sin_respuesta", referencia=referencia, error=type(e).__name__
        )
        return False
    _anotar_respuesta(db, referencia, dice, "consulta")
    return True


def _anotar_respuesta(db: Session, referencia: str, dice: EstadoCobro, origen: str) -> None:
    """Lo que dijo la pasarela cuando se le preguntó: entra por el mismo camino de su aviso."""
    if dice.resultado in ("aprobado", "rechazado"):
        aplicar_resultado(
            db,
            {
                "evento_id": f"{origen.upper()}-{referencia}-{dice.resultado}",
                "referencia": referencia,
                "resultado": dice.resultado,
                "monto": dice.monto,
                "moneda": dice.moneda,
                "referencia_pasarela": dice.referencia_pasarela,
                "motivo": dice.motivo,
                "origen": origen,
            },
        )
        return
    fila = bloquear(db, referencia)
    if fila is not None and fila.estado == EstadoPago.PENDIENTE:
        if dice.referencia_pasarela and not fila.referencia_pasarela:
            fila.referencia_pasarela = dice.referencia_pasarela[:64]  # con él ya se puede seguir preguntando
        if dice.url and not url_pasarela(fila):
            fila.detalle = {**(fila.detalle or {}), "url_pago": dice.url}
    db.commit()


def _vence(db: Session, pago: Pago) -> datetime | None:
    """La hora real en que se sueltan los números (la del reloj de ensayo no le sirve a la pasarela)."""
    if pago.reserva_id is None:
        return None
    from app.modulos.boletos.modelos import Reserva

    vence = db.scalar(select(Reserva.expira_en).where(Reserva.id == pago.reserva_id))
    return vence - reloj.desplazamiento() if vence else None


def volver(db: Session, referencia: str, id_en_la_pasarela: str) -> Pago:
    """La persona vuelve de la página de la pasarela con el identificador que ella le dio. Eso no prueba nada: se le
    pregunta a la pasarela, y su respuesta entra por el mismo camino del aviso."""
    pago = obtener_pago(db, referencia)
    if pago.estado != EstadoPago.PENDIENTE:
        return pago
    quien = de(pago.pasarela)
    db.commit()  # no se le habla a nadie por red con una transacción abierta
    try:
        dice = quien.consultar_pago(referencia, id_en_la_pasarela)
    except Exception as e:  # el aviso o la próxima consulta lo resuelven
        structlog.get_logger("clover.pagos").warning(
            "vuelta_sin_respuesta", referencia=referencia, error=type(e).__name__
        )
        return pago
    _anotar_respuesta(db, referencia, dice, "vuelta")
    return pago


def obtener_pago(db: Session, referencia: str) -> Pago:
    pago = db.scalar(select(Pago).where(Pago.referencia == referencia))
    if pago is None:
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    return pago


def _cambiar_estado(pago: Pago, nuevo: EstadoPago, motivo: str | None = None) -> None:
    desde = pago.estado
    MAQUINA_PAGO.validar(pago.estado, nuevo)
    pago.estado = nuevo
    pago.resuelto_en = reloj.ahora()
    if motivo:
        pago.motivo = motivo
    db = object_session(pago)
    if db is not None:
        db.flush()
        eventos.publicar(
            db,
            "pago.estado_cambiado",
            {
                "referencia": pago.referencia,
                "tipo": pago.tipo,
                "desde": str(desde),
                "hacia": str(nuevo),
                "monto": pago.monto,
                "rifa_id": str(pago.rifa_id) if pago.rifa_id else None,
                "pagador_id": str(pago.pagador_id),
                "motivo": motivo,
            },
        )


def bloquear(db: Session, referencia: str) -> Pago | None:
    """El pago bloqueado, con su rifa bloqueada ANTES. Todo el que mueve un pago toma los candados en este orden:
    rifa → pago → reserva → bitácora. Cerrar o cancelar una rifa empieza por ella y espera a los pagos en curso.

    Las compras la comparten (no se esperan unas a otras); el pago previo del rifador la cambia y la toma para él."""
    fila = db.execute(select(Pago.rifa_id, Pago.tipo).where(Pago.referencia == referencia)).one_or_none()
    if fila is None:
        return None
    from app.modulos.rifas.modelos import Rifa

    if fila.rifa_id is not None:
        comparte = fila.tipo == TipoPago.COMPRA_BOLETOS
        db.execute(select(Rifa.id).where(Rifa.id == fila.rifa_id).with_for_update(read=comparte))
    return db.scalar(
        select(Pago).where(Pago.referencia == referencia).with_for_update().execution_options(populate_existing=True)
    )


def valor_entero(valor: Any) -> int | None:
    """Pesos enteros que dice la pasarela o el banco, o None si no los dice o no se entienden. Nunca se supone."""
    if isinstance(valor, str) and valor.strip().isdigit():
        valor = int(valor.strip())
    if isinstance(valor, bool) or not isinstance(valor, int) or valor <= 0:
        return None
    return valor


def procesar_notificacion(db: Session, cuerpo: bytes, firma: str | Mapping[str, str]) -> dict[str, Any]:
    """Cualquier aviso de la pasarela: todas mandan los suyos a una sola dirección. `firma`: la de la simulada, o las
    cabeceras del aviso (en minúsculas), porque cada proveedor firma a su manera."""
    cabeceras = {"x-firma": firma} if isinstance(firma, str) else firma
    try:
        quien, aviso = pasarela.leer_aviso(cuerpo, cabeceras)
    except FirmaInvalida as e:
        raise ErrorClover("FIRMA_INVALIDA", "La notificación no viene firmada por la pasarela.", 401) from e
    except AvisoIlegible as e:
        raise ErrorClover("NOTIFICACION_INVALIDA", "La notificación de la pasarela está incompleta.", 400) from e
    if aviso.tipo == IGNORADO:
        return {"evento_id": aviso.evento_id, "duplicada": False, "efecto": IGNORADO}
    if aviso.tipo != "pago":
        from app.modulos.dinero_entrega import avisos  # devoluciones y contracargos

        salida = avisos.aplicar(db, "pasarela", aviso, quien.nombre)
        return {"evento_id": aviso.evento_id, "duplicada": salida["duplicado"], "efecto": salida["efecto"]}
    if not aviso.datos.get("referencia") or not aviso.datos.get("resultado"):
        raise ErrorClover("NOTIFICACION_INVALIDA", "La notificación de la pasarela está incompleta.", 400)
    return aplicar_resultado(db, {**aviso.datos, "evento_id": aviso.evento_id, "pasarela": quien.nombre})


def aplicar_resultado(db: Session, aviso: dict[str, Any]) -> dict[str, Any]:
    """El ÚNICO camino por el que se resuelve un pago, llegue por el aviso firmado o porque se le preguntó a la
    pasarela. Quien llama ya comprobó que lo dice la pasarela. Idempotente por `evento_id` y por el estado del pago.

    `aviso`: evento_id, referencia, resultado (aprobado | rechazado), monto (obligatorio al aprobar), moneda, motivo,
    referencia_pasarela, pasarela (quién lo dice: solo vale si es la que abrió ese pago)."""
    evento_id, referencia, resultado = str(aviso["evento_id"]), str(aviso["referencia"]), str(aviso["resultado"])
    if resultado not in ("aprobado", "rechazado"):
        raise ErrorClover("NOTIFICACION_INVALIDA", "Resultado de pago desconocido.", 400)

    previa = db.scalar(select(NotificacionPasarela).where(NotificacionPasarela.evento_id == evento_id))
    if previa is not None:
        return {"evento_id": evento_id, "duplicada": True, "efecto": previa.efecto}

    pago = bloquear(db, referencia)
    if pago is None:
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    exigir_su_pasarela(db, pago, aviso.get("pasarela"), evento_id)

    cobrado = valor_entero(aviso.get("monto"))
    if resultado == "aprobado" and cobrado is None:
        auditoria.registrar(db, "pago.aviso_sin_valor", "pago", referencia, None, {"evento_id": evento_id})
        db.commit()
        raise ErrorClover("NOTIFICACION_INVALIDA", "El aviso de la pasarela no dice cuánto se cobró.", 400)

    notif = NotificacionPasarela(evento_id=evento_id, pago_referencia=referencia, resultado=resultado, cuerpo=aviso)
    db.add(notif)
    try:
        db.flush()
    except IntegrityError:
        # Otra copia del mismo aviso entró al tiempo y ganó: esta no hace nada.
        db.rollback()
        previa = db.scalar(select(NotificacionPasarela).where(NotificacionPasarela.evento_id == evento_id))
        return {"evento_id": evento_id, "duplicada": True, "efecto": previa.efecto if previa else None}

    # Un rechazo no es el final si después la pasarela sí cobró: ese dinero hay que devolverlo.
    cobro_tardio = pago.estado == EstadoPago.RECHAZADO and resultado == "aprobado"
    if pago.estado != EstadoPago.PENDIENTE and not cobro_tardio:
        if resultado == "rechazado" and pago.estado != EstadoPago.RECHAZADO:
            _alertar(db, pago, "pago.aviso_contradictorio", evento_id, {"estado": pago.estado, "resultado": resultado})
        notif.efecto = "sin_cambios"
        db.commit()
        return {
            "evento_id": evento_id,
            "duplicada": True,
            "efecto": "sin_cambios",
            "estado_pago": pago.estado,
        }

    moneda = str(aviso.get("moneda") or MONEDA).strip().upper()
    if resultado == "aprobado" and moneda != MONEDA:
        # Se cobró en otra moneda: no se sabe cuántos pesos son, así que no se emite ni se inventa la devolución.
        pago.detalle = {**(pago.detalle or {}), "por_revisar": "moneda_distinta"}
        _alertar(db, pago, "pago.por_revisar", evento_id, {"motivo": "moneda_distinta", "moneda": moneda[:8]})
        notif.efecto = "por_revisar"
        db.commit()
        return {"evento_id": evento_id, "duplicada": False, "efecto": "por_revisar", "estado_pago": pago.estado}

    if aviso.get("referencia_pasarela"):
        pago.referencia_pasarela = str(aviso["referencia_pasarela"])
    if (pago.detalle or {}).get("por_revisar"):
        pago.detalle = {k: v for k, v in pago.detalle.items() if k != "por_revisar"}
    manejador = _MANEJADORES.get(pago.tipo)
    if manejador is None:
        raise ErrorClover("PAGO_SIN_MANEJADOR", f"No hay quien aplique pagos de tipo {pago.tipo}.", 500)

    if resultado == "rechazado":
        _cambiar_estado(pago, EstadoPago.RECHAZADO, aviso.get("motivo") or "La pasarela rechazó el pago.")
        efecto = manejador.al_rechazar(db, pago)
    else:
        assert cobrado is not None
        efecto = _aplicar_aprobado(db, pago, manejador, cobrado)
    notif.efecto = efecto
    auditoria.registrar(
        db,
        f"pago.{pago.estado}",
        "pago",
        pago.referencia,
        None,
        {"evento_id": evento_id, "efecto": efecto, "monto": pago.monto, "cobrado": cobrado},
    )
    db.commit()
    return {"evento_id": evento_id, "duplicada": False, "efecto": efecto, "estado_pago": pago.estado}


def exigir_su_pasarela(db: Session, pago: Pago, quien: str | None, evento_id: str) -> None:
    """Una pasarela no decide sobre lo que cobró otra. `quien` en None: no llegó por un aviso. Hace commit si falla."""
    if quien is None or quien == pago.pasarela:
        return
    datos = {"evento_id": evento_id, "avisa": quien, "cobro": pago.pasarela}
    auditoria.registrar(db, "pago.aviso_de_otra_pasarela", "pago", pago.referencia, None, datos)
    db.commit()
    structlog.get_logger("clover.pagos").warning("aviso_de_otra_pasarela", referencia=pago.referencia, **datos)
    raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")


def _aplicar_aprobado(db: Session, pago: Pago, manejador: _Manejador, cobrado: int) -> str:
    if pago.estado == EstadoPago.RECHAZADO:
        return _dejar_por_devolver(db, pago, cobrado, "La pasarela cobró este pago después de haberlo rechazado.")
    if cobrado != pago.monto:
        manejador.al_rechazar(db, pago)  # suelta los números (o la rifa): esta compra no va a seguir
        return _dejar_por_devolver(db, pago, cobrado, "La pasarela cobró un valor distinto al de la compra.")
    punto = db.begin_nested()
    try:
        if pago.tipo == TipoPago.COMPRA_BOLETOS:
            # Se anota después de los avisos: desde ahí hasta el commit esperan las demás compras de la plataforma.
            # Solo las compras: su `al_aprobar` no publica eventos, y lo que anote uno que falla no debe quedar.
            with auditoria.apartar(db) as bitacora:
                efecto = manejador.al_aprobar(db, pago)
            _cambiar_estado(pago, EstadoPago.APROBADO)
            bitacora.anotar()
        else:
            efecto = manejador.al_aprobar(db, pago)
            _cambiar_estado(pago, EstadoPago.APROBADO)
        punto.commit()
        return efecto
    except PagoNoAplicable as e:
        punto.rollback()
        return _dejar_por_devolver(db, pago, cobrado, e.motivo)


def _dejar_por_devolver(db: Session, pago: Pago, cobrado: int, motivo: str) -> str:
    """Se cobró pero no se aplica: se debe devolver lo que de verdad se cobró."""
    pago.detalle = {**(pago.detalle or {}), "monto_por_devolver": cobrado}  # antes del cambio: lo lee la devolución
    _cambiar_estado(pago, EstadoPago.POR_DEVOLVER, motivo)
    asentar(
        db,
        f"Pago {pago.referencia} aprobado sin aplicar: se devuelve",
        [("pasarela_por_cobrar", cobrado, 0), ("devoluciones_por_pagar", 0, cobrado)],
        rifa_id=pago.rifa_id,
        pago_id=pago.id,
    )
    return "por_devolver"


def _alertar(db: Session, pago: Pago, accion: str, evento_id: str, datos: dict[str, Any]) -> None:
    auditoria.registrar(db, accion, "pago", pago.referencia, None, {"evento_id": evento_id, **datos})
    structlog.get_logger("clover.pagos").warning(accion, referencia=pago.referencia, evento_id=evento_id)


# ---- Pasarela simulada (solo local y ensayo) ------------------------------------------------------


def aviso_simulado(pago: Pago, resultado: str, evento_id: str | None = None) -> tuple[bytes, str]:
    """Arma el aviso firmado que mandaría la pasarela. Lo usan el endpoint de ensayo y las pruebas."""
    cuerpo = json.dumps(
        {
            "evento_id": evento_id or f"EV-{uuid.uuid4().hex[:16]}",
            "referencia": pago.referencia,
            "resultado": resultado,
            "referencia_pasarela": f"SIM-{pago.referencia}",
            "monto": pago.monto,
            "moneda": MONEDA,
            "motivo": None if resultado == "aprobado" else "Fondos insuficientes (simulado).",
        },
        separators=(",", ":"),
    ).encode("utf-8")
    return cuerpo, firmar(cuerpo, obtener_settings().pasarela_secreto)


# ---- Aprobación automática (piloto, decisión D1-a) ----------------------------------------------------------


def aprueba_sola() -> bool:
    """Con la API en internet (y fuera de producción), la pasarela simulada aprueba sola: nadie fuera del panel decide
    el resultado de un pago. En local y en ensayo de este equipo se conserva la pasarela manual (los tres finales)."""
    s = obtener_settings()
    return s.permite_herramientas_de_ensayo and s.ensayo_en_internet


def _config_automatica(db: Session) -> tuple[int, set[str]]:
    from app.modulos.catalogo import servicio as catalogo

    segundos = int(catalogo.parametro(db, "pasarela_simulada_aprobacion_segundos", 5))
    tipos = set(catalogo.parametro(db, "pasarela_simulada_aprobacion_tipos", [t.value for t in TipoPago]))
    return segundos, tipos


def aprobar_si_toca(db: Session, pago: Pago) -> bool:
    """Aprueba un pago simulado pendiente si ya pasó el tiempo. Idempotente: el aviso lleva un id fijo por pago."""
    if not aprueba_sola() or pago.estado != EstadoPago.PENDIENTE or pago.pasarela != PASARELA_SIMULADA:
        return False
    segundos, tipos = _config_automatica(db)
    # Segundos reales con la hora de la base (la misma que puso `creado_en`), no la del reloj de ensayo.
    if pago.tipo not in tipos or db.scalar(select(func.now())) < pago.creado_en + timedelta(seconds=segundos):
        return False
    cuerpo, firma = aviso_simulado(pago, "aprobado", f"AUTO-{pago.referencia}")
    procesar_notificacion(db, cuerpo, firma)
    return True


def trabajo_aprobar_simulados(db: Session) -> int:
    """Trabajo en segundo plano: aprueba los pagos simulados pendientes (solo con la API en internet)."""
    if not aprueba_sola():
        return 0
    segundos, tipos = _config_automatica(db)
    limite = db.scalar(select(func.now())) - timedelta(seconds=segundos)
    referencias = db.scalars(
        select(Pago.referencia)
        .where(
            Pago.estado == EstadoPago.PENDIENTE,
            Pago.pasarela == PASARELA_SIMULADA,
            Pago.tipo.in_(tipos),
            Pago.creado_en <= limite,
        )
        .order_by(Pago.creado_en)
        .limit(50)
    ).all()
    hechos = 0
    for referencia in referencias:
        try:
            if aprobar_si_toca(db, obtener_pago(db, referencia)):
                hechos += 1
        except Exception:
            db.rollback()
            structlog.get_logger("clover.pagos").exception("aprobacion_automatica_fallida", referencia=referencia)
    return hechos


def simular_resultado(db: Session, referencia: str, resultado: str) -> dict[str, Any]:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise ErrorClover("SOLO_EN_ENSAYO", "La pasarela simulada solo existe en local y ensayo.", 403)
    pago = obtener_pago(db, referencia)
    if pago.pasarela != PASARELA_SIMULADA:
        raise Conflicto("PAGO_DE_OTRA_PASARELA", "Este pago se hace en la página de la pasarela.")
    cuerpo, firma = aviso_simulado(pago, resultado)
    return procesar_notificacion(db, cuerpo, firma)


def marcar_por_devolver(db: Session, pago: Pago, monto: int, motivo: str, actor: Any | None = None) -> None:
    """Un pago APROBADO queda POR_DEVOLVER (total o parcial). No hace commit.

    El dinero sale de la cuenta donde quedó al aprobarse (`cuenta_origen` en las líneas que se pasan por
    el detalle del pago, o «pasarela_por_cobrar» si no se indica) hacia «devoluciones_por_pagar».
    """
    if monto <= 0 or monto > pago.monto:
        raise ErrorClover("MONTO_INVALIDO", "El monto a devolver no es válido.", 422)
    pago.detalle = {**(pago.detalle or {}), "monto_por_devolver": monto}  # antes del cambio: lo lee la devolución
    _cambiar_estado(pago, EstadoPago.POR_DEVOLVER, motivo)
    auditoria.registrar(db, "pago.por_devolver", "pago", pago.referencia, actor, {"monto": monto, "motivo": motivo})


def marcar_devuelto(db: Session, pago: Pago, actor: Any | None = None, motivo: str | None = None) -> None:
    """Un pago POR_DEVOLVER queda DEVUELTO cuando la devolución ya se pagó. No hace commit ni asienta.

    El asiento del pago de la devolución lo hace quien la pagó (módulo `dinero_entrega`).
    """
    monto = int((pago.detalle or {}).get("monto_por_devolver") or pago.monto)
    _cambiar_estado(pago, EstadoPago.DEVUELTO, motivo)
    pago.detalle = {**(pago.detalle or {}), "monto_devuelto": monto}
    auditoria.registrar(db, "pago.devuelto", "pago", pago.referencia, actor, {"monto": monto, "motivo": motivo})


def anular_devolucion(db: Session, pago: Pago, motivo: str, actor: Any | None = None) -> int:
    """Un pago POR_DEVOLVER (devolución aún no hecha) vuelve a APROBADO. No hace commit.

    Devuelve el monto que estaba por devolver. El asiento contrario lo hace quien había asentado la devolución.
    """
    monto = int((pago.detalle or {}).get("monto_por_devolver") or 0)
    _cambiar_estado(pago, EstadoPago.APROBADO, motivo)
    pago.detalle = {**(pago.detalle or {}), "monto_por_devolver": 0, "devolucion_anulada": True}
    auditoria.registrar(
        db, "pago.devolucion_anulada", "pago", pago.referencia, actor, {"monto": monto, "motivo": motivo}
    )
    return monto
