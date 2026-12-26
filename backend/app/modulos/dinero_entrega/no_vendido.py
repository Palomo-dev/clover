"""Regla configurable «el número ganador no se vendió» (parámetro del núcleo `regla_ganador_no_vendido`).

Valores:
    sortear_de_nuevo        (hoy) lo resuelve `sorteos` solo: crea el intento siguiente con la misma lotería.
    devolver_a_compradores  este módulo abre la devolución a todos los compradores (por aprobar, dos personas) y,
                            si la máquina de la rifa lo permite, la pasa a «cancelada».
    decide_panel            (o cualquier otro) la rifa queda en `ganador_no_vendido` hasta que el panel elija una
                            de las dos opciones con `POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion`.
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import devoluciones
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import OpcionNoVendido, ResolucionNoVendido
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import MAQUINA_RIFA, EstadoRifa, Rifa, TipoSorteo
from app.modulos.sorteos.modelos import EstadoSorteo, ResultadoSorteo, Sorteo

REGLA_AUTOMATICA = "sortear_de_nuevo"


def regla_de(db: Session, rifa: Rifa) -> str:
    """La regla con que se juega la rifa: la congelada al pagar los derechos (igual que `sorteos`)."""
    if rifa.parametros_congelados:
        return catalogo.parametros_desde_dict(rifa.parametros_congelados).regla_ganador_no_vendido
    return catalogo.parametros(db).regla_ganador_no_vendido


def _sorteo_no_vendido(db: Session, rifa: Rifa) -> Sorteo | None:
    ultimo = db.scalar(select(Sorteo).where(Sorteo.rifa_id == rifa.id).order_by(Sorteo.intento.desc()).limit(1))
    if (
        ultimo is None
        or ultimo.estado != EstadoSorteo.CONFIRMADO
        or ultimo.resultado != ResultadoSorteo.GANADOR_NO_VENDIDO
    ):
        return None
    return ultimo


def _devolver(
    db: Session, rifa: Rifa, sorteo: Sorteo, origen: str, actor: Usuario | None, nota: str | None
) -> dict[str, Any]:
    texto = (
        f"El número ganador de la rifa {rifa.codigo} no se vendió y la regla vigente es devolver a los compradores: "
        "se devuelve el valor completo de cada boleto."
    )
    dev = devoluciones.para_rifa_cancelada(db, rifa, actor.id if actor else None, "rifa_suspendida", texto)
    cancelada = False
    if MAQUINA_RIFA.puede(rifa.estado, EstadoRifa.CANCELADA):
        ciclo.cambiar_estado(db, rifa, EstadoRifa.CANCELADA, actor, motivo="ganador_no_vendido_devolucion")
        cancelada = True
    res = ResolucionNoVendido(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        sorteo_id=sorteo.id,
        opcion=OpcionNoVendido.DEVOLVER_A_COMPRADORES,
        origen=origen,
        decidida_por=actor.id if actor else None,
        decidida_en=reloj.ahora(),
        nota=nota,
        efecto={"devolucion": dev.codigo if dev else None, "rifa_cancelada": cancelada},
    )
    db.add(res)
    auditoria.registrar(
        db,
        "rifa.ganador_no_vendido_resuelto",
        "rifa",
        rifa.codigo,
        actor,
        {"opcion": res.opcion, "origen": origen, **(res.efecto or {})},
    )
    db.flush()
    return res.efecto or {}


def al_confirmar_sorteo(db: Session, datos: dict[str, Any]) -> None:
    """Evento `sorteo.confirmado`: crea la entrega si hay ganador; aplica la regla si el número no se vendió."""
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    if rifa is None:
        return
    if datos.get("resultado") == ResultadoSorteo.GANADOR_VENDIDO:
        from app.modulos.dinero_entrega import entregas

        entregas.asegurar_entrega(db, rifa)
        return
    regla = regla_de(db, rifa)
    sorteo = _sorteo_no_vendido(db, rifa)
    ya = sorteo is not None and db.scalar(
        select(ResolucionNoVendido.id).where(ResolucionNoVendido.sorteo_id == sorteo.id)
    )
    if regla == OpcionNoVendido.DEVOLVER_A_COMPRADORES and sorteo is not None and not ya:
        _devolver(db, rifa, sorteo, "regla", None, None)


def al_corregir_sorteo(db: Session, datos: dict[str, Any]) -> None:
    """Evento `sorteo.corregido`: la entrega sigue al ganador nuevo (o se anula si quedó sin ganador vendido)."""
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    if rifa is not None:
        from app.modulos.dinero_entrega import entregas

        entregas.asegurar_entrega(db, rifa)


def estado(db: Session, codigo: str) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo)
    sorteo = _sorteo_no_vendido(db, rifa)
    regla = regla_de(db, rifa)
    res = db.scalar(
        select(ResolucionNoVendido)
        .where(ResolucionNoVendido.rifa_id == rifa.id)
        .order_by(ResolucionNoVendido.decidida_en.desc())
        .limit(1)
    )
    siguiente = db.scalar(
        select(Sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO).limit(1)
    )
    return {
        "rifa_codigo": rifa.codigo,
        "estado_rifa": rifa.estado,
        "regla": regla,
        "sin_resolver": rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO
        and sorteo is not None
        and siguiente is None
        and res is None,
        "nuevo_intento": {"intento": siguiente.intento, "fecha": iso(siguiente.fecha_sorteo)} if siguiente else None,
        "resolucion": {"opcion": res.opcion, "origen": res.origen, "cuando": iso(res.decidida_en), "efecto": res.efecto}
        if res
        else None,
        "opciones": [o.value for o in OpcionNoVendido],
    }


def resolver(db: Session, actor: Usuario, codigo: str, opcion: str, nota: str | None) -> dict[str, Any]:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, "sorteos.confirmar")
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    if rifa.estado != EstadoRifa.GANADOR_NO_VENDIDO:
        # Con la integración la rifa sí pasa a «cancelada» al devolver: una segunda decisión es «ya resuelto».
        if db.scalar(select(ResolucionNoVendido.id).where(ResolucionNoVendido.rifa_id == rifa.id)) is not None:
            raise Conflicto("YA_RESUELTO", "Esta rifa ya tiene una decisión.")
        raise Conflicto("RIFA_SIN_NO_VENDIDO", "La rifa no está esperando decisión por un número ganador no vendido.")
    sorteo = _sorteo_no_vendido(db, rifa)
    if (
        sorteo is None
        or db.scalar(select(Sorteo.id).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO))
        is not None
    ):
        raise Conflicto("YA_RESUELTO", "Esta rifa ya tiene un nuevo sorteo programado.")
    if db.scalar(select(ResolucionNoVendido.id).where(ResolucionNoVendido.sorteo_id == sorteo.id)) is not None:
        raise Conflicto("YA_RESUELTO", "Esta rifa ya tiene una decisión.")
    nota = (nota or "").strip() or None
    if opcion == OpcionNoVendido.DEVOLVER_A_COMPRADORES:
        efecto = _devolver(db, rifa, sorteo, "panel", actor, nota)
    elif opcion == OpcionNoVendido.SORTEAR_DE_NUEVO and rifa.tipo_sorteo == TipoSorteo.GNA:
        raise Conflicto(
            "SE_REPROGRAMA_EN_TRANSPARENCIA",
            "Esta rifa se sortea con número aleatorio: la nueva fecha se registra en el sorteo, con dos personas.",
        )
    elif opcion == OpcionNoVendido.SORTEAR_DE_NUEVO:
        from app.modulos.sorteos import servicio as sorteos

        programar = getattr(sorteos, "programar_nuevo_intento", None)
        if programar is None:
            raise ErrorClover(
                "MODULO_NO_DISPONIBLE",
                "Programar un nuevo sorteo desde aquí todavía no está disponible: falta el contrato en Sorteos.",
                503,
            )
        nuevo = programar(db, rifa, actor)
        db.add(
            ResolucionNoVendido(
                id=uuid.uuid4(),
                rifa_id=rifa.id,
                sorteo_id=sorteo.id,
                opcion=opcion,
                origen="panel",
                decidida_por=actor.id,
                decidida_en=reloj.ahora(),
                nota=nota,
                efecto={"nuevo_intento": getattr(nuevo, "intento", None)},
            )
        )
        auditoria.registrar(
            db, "rifa.ganador_no_vendido_resuelto", "rifa", rifa.codigo, actor, {"opcion": opcion, "origen": "panel"}
        )
        efecto = {"nuevo_intento": getattr(nuevo, "intento", None)}
    else:
        raise ErrorClover("OPCION_INVALIDA", "Elige sortear de nuevo o devolver a los compradores.", 422)
    db.commit()
    salida = estado(db, codigo)
    salida["efecto"] = efecto
    return salida
