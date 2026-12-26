"""Resultado de un sorteo con número aleatorio: lo entrega el módulo `transparencia`, no una persona.

    programar(db, rifa, intento, fecha) -> Sorteo | None     # deja el sorteo pendiente con ese intento y esa fecha
    confirmar(db, rifa, …) -> Sorteo                         # el número ya llegó y su prueba se verificó

`confirmar` hace lo mismo que `servicio.confirmar_resultado` con una lotería (boletos, estado de la rifa, operador,
bitácora y evento `sorteo.confirmado`), sin capturas ni confirmación manual. Corre en la transacción de quien llama y no
hace commit: el número y su efecto se guardan juntos o no se guardan.
"""

import uuid
from datetime import datetime

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.operador import servicio as operador
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa, TipoSorteo
from app.modulos.sorteos import servicio
from app.modulos.sorteos.modelos import MAQUINA_SORTEO, EstadoSorteo, ResultadoSorteo, Sorteo

log = structlog.get_logger("clover.sorteos")

# Con las ventas cerradas y sin ganador todavía.
ESTADOS_POR_SORTEAR = {EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO}


def programar(db: Session, rifa: Rifa, intento: int, fecha: datetime) -> Sorteo | None:
    """El sorteo pendiente de la rifa, con este intento y esta fecha. Si el anterior no tuvo resultado (no se armó, se
    detuvo), se mueve el que estaba pendiente; si salió un número sin vender, nace uno nuevo. Idempotente."""
    if rifa.tipo_sorteo != TipoSorteo.GNA or rifa.estado not in ESTADOS_POR_SORTEAR:
        return None
    pendiente = db.scalar(
        select(Sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO).with_for_update()
    )
    if pendiente is None:
        ultimo = db.scalar(select(func.max(Sorteo.intento)).where(Sorteo.rifa_id == rifa.id)) or 0
        if intento <= ultimo:
            return None  # ese intento ya tiene resultado
        pendiente = Sorteo(
            rifa_id=rifa.id,
            tipo=TipoSorteo.GNA,
            intento=intento,
            fecha_sorteo=fecha,
            cifras=catalogo.cifras_para(servicio._params_rifa(db, rifa), rifa.cantidad_boletos or 0),
            estado=EstadoSorteo.PROGRAMADO,
        )
        db.add(pendiente)
        db.flush()
    elif (pendiente.intento, pendiente.fecha_sorteo) != (intento, fecha):
        pendiente.intento, pendiente.fecha_sorteo = intento, fecha
        db.flush()
    return pendiente


def boleto_vigente(db: Session, rifa_id: uuid.UUID, numero: int | None) -> Boleto | None:
    if numero is None:
        return None
    return db.scalar(
        select(Boleto).where(Boleto.rifa_id == rifa_id, Boleto.numero == numero, Boleto.estado == EstadoBoleto.VIGENTE)
    )


def confirmar(
    db: Session, rifa: Rifa, intento: int, fecha: datetime, numero_ganador: int | None, transaccion: str
) -> Sorteo:
    """Aplica el número que llegó: gana el boleto vigente con ese número o, si no hay, queda sin vender."""
    rifa = ciclo.obtener(db, rifa.codigo, bloquear=True)
    sorteo = programar(db, rifa, intento, fecha)
    if sorteo is None:
        raise Conflicto(
            "RIFA_SIN_SORTEO_PENDIENTE",
            "Esta rifa no está esperando un resultado: el número no se aplica.",
            detalles={"estado": rifa.estado, "intento": intento},
        )
    boleto = boleto_vigente(db, rifa.id, numero_ganador)
    MAQUINA_SORTEO.validar(sorteo.estado, EstadoSorteo.CONFIRMADO)
    sorteo.estado = EstadoSorteo.CONFIRMADO
    sorteo.confirmado_en = reloj.ahora()
    sorteo.numero_ganador = numero_ganador
    sorteo.transaccion = transaccion
    texto = numeros.formato_numero(numero_ganador, rifa.cantidad_boletos) if numero_ganador is not None else None
    datos_estado = {"numero_ganador": texto, "intento": intento, "transaccion": transaccion}
    if boleto is not None:
        sorteo.resultado = ResultadoSorteo.GANADOR_VENDIDO
        sorteo.boleto_ganador_id = boleto.id
        servicio.resolver_boletos(db, rifa.id, boleto.id)
        ciclo.cambiar_estado(db, rifa, EstadoRifa.SORTEADA, None, motivo="resultado_confirmado", datos=datos_estado)
    else:
        sorteo.resultado = ResultadoSorteo.GANADOR_NO_VENDIDO
        ciclo.cambiar_estado(
            db, rifa, EstadoRifa.GANADOR_NO_VENDIDO, None, motivo="ganador_no_vendido", datos=datos_estado
        )
    db.flush()
    _registrar_en_operador(db, rifa, sorteo, texto)
    auditoria.registrar(
        db,
        "sorteo.confirmado",
        "sorteo",
        sorteo.id,
        None,
        {"rifa": rifa.codigo, "tipo": TipoSorteo.GNA, "resultado": sorteo.resultado, **datos_estado},
    )
    eventos.publicar(
        db,
        "sorteo.confirmado",
        {
            "sorteo_id": str(sorteo.id),
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "intento": sorteo.intento,
            "resultado": sorteo.resultado,
            "numero_ganador": texto,
        },
    )
    return sorteo


def _registrar_en_operador(db: Session, rifa: Rifa, sorteo: Sorteo, numero: str | None) -> None:
    """El número ya salió y es público: si el operador no responde, el resultado queda y el envío se anota fallido."""
    try:
        operador.tramitar_si_hay(
            db,
            rifa.modo_operador,
            "registrar_resultado",
            {
                "rifa": rifa.codigo,
                "intento": sorteo.intento,
                "tipo_sorteo": sorteo.tipo,
                "loteria": None,
                "fecha_sorteo": sorteo.fecha_sorteo.isoformat(),
                "numero_ganador": numero,
                "resultado": sorteo.resultado,
                "transaccion": sorteo.transaccion,
                "fuentes": [],
            },
            rifa.id,
            rifa.rifador_id,
            None,
        )
    except ErrorClover as e:
        log.warning("resultado_sin_registrar_en_operador", rifa=rifa.codigo, codigo=e.codigo)
        auditoria.registrar(db, "sorteo.registro_fallido", "sorteo", sorteo.id, None, {"codigo": e.codigo})
