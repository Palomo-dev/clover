"""Desembolso al rifador (A7 «Desembolsos», R17).

Parte de la liquidación que ya calcula `sorteos` (no la recalcula): el valor es `liquidaciones.desembolso` menos los
contracargos que se le cargan al rifador. Sale solo con la entrega cerrada (A8).

Aprobación:
    ≤ umbral (`umbral_doble_aprobacion`): pide P, aprueba A ≠ P → orden al banco.
    > umbral: pide P, aprobación 1 de A ≠ P (se abre la doble aprobación genérica «desembolso.aprobar_mayor»),
              aprobación 2 de B por `/admin/aprobaciones` o por este módulo; B ≠ A (lo exige el servicio) y B ≠ P
              (lo exige la separación de este módulo). La orden al banco sale en la misma transacción.
El banco responde después con un aviso firmado; repetir el aviso no repite el asiento.
"""

import uuid
from datetime import datetime
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, deudas, libro, ordenes, por_premio
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    CONTRACARGOS_ABIERTOS,
    MAQUINA_DESEMBOLSO,
    Conciliacion,
    Contracargo,
    Desembolso,
    EstadoConciliacion,
    EstadoDesembolso,
    EstadoEntrega,
    EstadoPartida,
    Partida,
)
from app.modulos.dinero_entrega.proveedores import banco
from app.modulos.pagos.servicio import valor_entero
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador
from app.modulos.rifas import ciclo, garantias
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import EstadoDesembolso as EstadoEnLiquidacion
from app.modulos.sorteos.modelos import Liquidacion

D = EstadoDesembolso
ACCION_MAYOR = "desembolso.aprobar_mayor"
FORMULA = (
    "vendido − pasarela + diferencia de derechos + diferencia de comisión "
    "− contracargos cargados al rifador − premio que compró Clover − saldos de otras rifas"
)
# Sin derechos y con la comisión cobrada al liquidar.
FORMULA_VERIFICADA = (
    "vendido − pasarela − comisión − contracargos cargados al rifador − premio que compró Clover "
    "− saldos de otras rifas"
)
ANTES_DE_TRANSFERIR = {D.RETENIDO_ENTREGA, D.POR_PEDIR, D.POR_APROBAR, D.APROBACION_1, D.DEVUELTO_BANCO}


# ---- Creación y sincronía -----------------------------------------------------------------------------


def _entrega_cerrada(db: Session, rifa: Rifa) -> bool:
    if rifa.estado in (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA):
        return True
    entregas = por_premio.activas(db, rifa.id)  # en un combo, todas: no se paga por partes
    return bool(entregas) and all(e.estado == EstadoEntrega.CERRADA for e in entregas)


def _pedir_solo(db: Session, rifa: Rifa, d: Desembolso) -> None:
    """En un combo el desembolso se pide solo al validar la última acta. Figura como pedido por quien la validó: esa
    persona no lo puede aprobar, igual que quien lo pide a mano."""
    if not rifa.es_combo or d.estado != D.POR_PEDIR or d.retenido_en is not None:
        return
    entregas = [e for e in por_premio.activas(db, rifa.id) if e.cerrada_en is not None]
    if not entregas:
        return
    ultima = max(entregas, key=lambda e: e.cerrada_en)  # type: ignore[arg-type,return-value]
    ahora = reloj.ahora()
    d.pedido_por, d.pedido_en, d.pedido_automatico = ultima.cerrada_por, ahora, True
    d.vence = catalogo.sumar_dias_habiles(db, ahora, int(comun.parametro(db, "desembolso_plazo_dias_habiles")))
    _cambiar(db, d, D.POR_APROBAR, None, {"vence": iso(d.vence), "motivo": "ultima_acta_validada"})


def asegurar(db: Session, rifa: Rifa) -> Desembolso | None:
    """Crea el desembolso cuando la rifa ya tiene liquidación. Idempotente. No hace commit."""
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == rifa.id))
    if d is not None:
        _sincronizar(db, d)
        return d
    liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == rifa.id))
    if liq is None:
        return None
    # Dos personas pueden llegar aquí a la vez (validan los dos últimos premios, o alguien abre A7 en ese momento). La
    # rifa se bloquea antes de insertar: quien llega de segundo espera sin tener nada tomado y encuentra el ya creado.
    db.flush()
    db.execute(select(Rifa.id).where(Rifa.id == rifa.id).with_for_update())
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == rifa.id))
    if d is not None:
        _sincronizar(db, d)
        return d
    d = Desembolso(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        liquidacion_id=liq.id,
        estado=D.POR_PEDIR if _entrega_cerrada(db, rifa) else D.RETENIDO_ENTREGA,
        valor_liquidado=liq.desembolso,
        valor=liq.desembolso,
        ajustes=[],
        intentos_transferencia=0,
    )
    db.add(d)
    db.flush()
    db.refresh(d)
    _reflejar(db, d)
    auditoria.registrar(
        db,
        "desembolso.creado",
        "desembolso",
        d.codigo,
        None,
        {"rifa": rifa.codigo, "valor": d.valor, "estado": d.estado},
    )
    # Contracargos que llegaron antes de la liquidación y ya se cargaron al rifador.
    from app.modulos.dinero_entrega import contracargos

    contracargos.aplicar_pendientes_a_desembolso(db, rifa, d)
    deudas.aplicar(db, d)
    _pedir_solo(db, rifa, d)
    return d


def _reflejar(db: Session, d: Desembolso) -> None:
    """La liquidación guarda el estado resumido: lo leen el rifador (R17), las hojas de cálculo y la autoridad."""
    liq = db.get(Liquidacion, d.liquidacion_id)
    if liq is None:
        return
    if d.estado == D.TRANSFERIDO:
        liq.estado_desembolso = EstadoEnLiquidacion.TRANSFERIDO
    elif d.estado == D.RETENIDO_ENTREGA:
        liq.estado_desembolso = EstadoEnLiquidacion.ESPERA_ENTREGA
    else:
        liq.estado_desembolso = EstadoEnLiquidacion.PENDIENTE_APROBACION


def _cambiar(
    db: Session, d: Desembolso, hacia: EstadoDesembolso, actor: Any, datos: dict[str, Any] | None = None
) -> None:
    desde = d.estado
    MAQUINA_DESEMBOLSO.validar(desde, hacia)
    d.estado = hacia
    _reflejar(db, d)
    rifa = db.get(Rifa, d.rifa_id)
    auditoria.registrar(
        db,
        f"desembolso.{hacia}",
        "desembolso",
        d.codigo,
        actor,
        {"rifa": rifa.codigo if rifa else None, "desde": desde, "hacia": str(hacia), "valor": d.valor, **(datos or {})},
    )
    db.flush()
    if hacia in (D.POR_PEDIR, D.POR_APROBAR):  # ya se entregó el premio, o el banco lo devolvió y se vuelve a pedir
        deudas.aplicar(db, d)


def _sincronizar(db: Session, d: Desembolso) -> None:
    """Si la segunda aprobación se rechazó o se retiró en `/admin/aprobaciones`, vuelve a «por aprobar»."""
    if d.estado == D.APROBACION_1 and d.aprobacion_id is not None:
        ap = db.get(Aprobacion, d.aprobacion_id)
        if ap is not None and ap.estado in (EstadoAprobacion.RECHAZADA, EstadoAprobacion.CANCELADA):
            d.aprobacion1_por = d.aprobacion1_en = d.aprobacion_id = None
            d.aprobacion1_motivo_codigo = d.aprobacion1_detalle = None
            _cambiar(db, d, D.POR_APROBAR, None, {"segunda_aprobacion": ap.estado, "aprobacion": ap.codigo})
    if d.estado == D.RETENIDO_ENTREGA:
        rifa = db.get(Rifa, d.rifa_id)
        if rifa is not None and _entrega_cerrada(db, rifa):
            _cambiar(db, d, D.POR_PEDIR, None, {"motivo": "entrega_cerrada"})
            _pedir_solo(db, rifa, d)


def al_cerrar_entrega(db: Session, rifa: Rifa, actor: Any) -> None:
    d = asegurar(db, rifa)
    if d is not None and d.estado == D.RETENIDO_ENTREGA and _entrega_cerrada(db, rifa):
        _cambiar(db, d, D.POR_PEDIR, actor, {"motivo": "entrega_cerrada"})
        _pedir_solo(db, rifa, d)


@en_su_moneda
def descontar(db: Session, rifa: Rifa, clave: str, valor: int, concepto: str) -> bool:
    """Descuenta del desembolso un valor cargado al rifador. Lo que no alcance, o todo si ya se le pagó, queda como
    saldo a su cargo para el próximo pago (`deudas`). Idempotente por `clave`."""
    if asegurar(db, rifa) is None:
        return False
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == rifa.id).with_for_update())
    if d is None:
        return False
    if any(a.get("clave") == clave for a in d.ajustes or []) or deudas.existe(db, clave):
        return True
    alcanza = min(valor, d.valor) if d.estado in ANTES_DE_TRANSFERIR else 0
    if alcanza:
        d.ajustes = [
            *(d.ajustes or []),
            {"clave": clave, "valor": alcanza, "concepto": concepto, "cuando": iso(reloj.ahora())},
        ]
        d.valor -= alcanza
        auditoria.registrar(
            db,
            "desembolso.ajustado",
            "desembolso",
            d.codigo,
            None,
            {"rifa": rifa.codigo, "descuento": alcanza, "concepto": concepto, "valor": d.valor},
        )
        db.flush()
    if valor > alcanza:
        deudas.anotar(db, rifa, clave, valor - alcanza, concepto)
        _avisar_rifador(
            db,
            rifa,
            "Tienes un saldo por descontar",
            f"{concepto}: {formato_pesos(valor - alcanza)} se descuentan de tu próximo pago.",
        )
    return True


def _obtener(db: Session, codigo_rifa: str, bloquear: bool = False) -> tuple[Rifa, Desembolso]:
    rifa = ciclo.obtener(db, codigo_rifa)
    d = asegurar(db, rifa)
    if d is None:
        raise NoEncontrado(
            "Esta rifa todavía no tiene liquidación: el desembolso se arma al liquidarla.", "DESEMBOLSO_NO_ENCONTRADO"
        )
    if bloquear:
        db.flush()
        # Ya estaba leído: sin volver a leerlo, quien esperó el candado seguiría viendo lo que había al llegar.
        con_candado = select(Desembolso).where(Desembolso.id == d.id).with_for_update()
        d = db.scalar(con_candado.execution_options(populate_existing=True))
        assert d is not None
    return rifa, d


# ---- Reglas «antes de aprobar» ---------------------------------------------------------------------


def _contracargos_abiertos(db: Session, rifa_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Contracargo)
            .where(Contracargo.rifa_id == rifa_id, Contracargo.estado.in_(CONTRACARGOS_ABIERTOS))
        )
        or 0
    )


def _partidas_abiertas(db: Session, rifa_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Partida)
            .where(Partida.rifa_id == rifa_id, Partida.estado == EstadoPartida.ABIERTA)
        )
        or 0
    )


def _cuenta(db: Session, rifador_id: uuid.UUID) -> CuentaBancaria | None:
    return db.scalar(
        select(CuentaBancaria)
        .where(CuentaBancaria.rifador_id == rifador_id, CuentaBancaria.activa.is_(True))
        .order_by(CuentaBancaria.creada_en.desc())
        .limit(1)
    )


def _cuenta_dict(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    cuenta = _cuenta(db, rifa.rifador_id)
    perfil = db.get(PerfilRifador, rifa.rifador_id)
    if cuenta is None:
        return None
    return {
        "banco": cuenta.banco,
        "titular": cuenta.titular,
        "nit": perfil.nit if perfil else None,
        "tipo": cuenta.tipo,
        "terminacion": cuenta.ultimos4,
        "verificada": cuenta.confirmada,
        "verificada_en": iso(cuenta.verificada_en or cuenta.creada_en) if cuenta.confirmada else None,
    }


def chequeos(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    from app.modulos.sorteos.modelos import EstadoSorteo, Sorteo

    sorteo = db.scalar(
        select(Sorteo)
        .where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.CONFIRMADO)
        .order_by(Sorteo.intento.desc())
        .limit(1)
    )
    entregas = por_premio.activas(db, rifa.id)
    entrega = entregas[0] if entregas else None
    cerradas = [e for e in entregas if e.estado == EstadoEntrega.CERRADA]
    todas = bool(entregas) and len(cerradas) == len(entregas)
    actas = {
        "codigo": "acta_firmada",
        "cumplido": todas,
        "fecha": iso(max(e.cerrada_en for e in cerradas if e.cerrada_en)) if todas else None,
    }
    if rifa.es_combo:
        actas["texto"] = (
            f"Los {len(entregas)} premios entregados" if todas else f"{len(cerradas)} de {len(entregas)} entregados"
        )
        actas["premios"] = por_premio.lista(db, rifa, entregas, "panel")
    conc = db.scalar(select(Conciliacion).where(Conciliacion.rifa_id == rifa.id))
    cuenta = _cuenta(db, rifa.rifador_id)
    return [
        {
            "codigo": "sorteo_confirmado",
            "cumplido": sorteo is not None,
            "fecha": iso(sorteo.confirmado_en) if sorteo else None,
        },
        {
            "codigo": "ganador_verificado",
            "cumplido": bool(
                entrega is not None
                and (entrega.identidad_verificada_en is not None or entrega.identidad_modalidad == "en_persona")
            ),
            "fecha": iso(entrega.identidad_verificada_en) if entrega else None,
        },
        actas,
        {
            "codigo": "conciliacion",
            "cumplido": bool(conc and conc.estado == EstadoConciliacion.CONCILIADO),
            "fecha": iso(conc.conciliada_en) if conc else None,
        },
        {"codigo": "sin_reclamos", "cumplido": _contracargos_abiertos(db, rifa.id) == 0},
        {
            "codigo": "cuenta_verificada",
            "cumplido": bool(cuenta and cuenta.confirmada),
            "fecha": iso(cuenta.creada_en) if cuenta else None,
        },
    ]


def _exigir_sin_bloqueos(db: Session, rifa: Rifa, d: Desembolso) -> None:
    if d.retenido_en is not None:
        raise Conflicto("DESEMBOLSO_RETENIDO", "El desembolso está retenido. Libéralo antes de seguir.")
    partidas = _partidas_abiertas(db, rifa.id)
    if partidas:
        raise Conflicto(
            "PARTIDAS_ABIERTAS",
            f"Falta{'n' if partidas > 1 else ''} {partidas} partida{'s' if partidas > 1 else ''} "
            "por resolver en la conciliación.",
            detalles={"partidas": partidas},
        )
    if _contracargos_abiertos(db, rifa.id):
        raise Conflicto("CONTRACARGO_ABIERTO", "La rifa tiene un contracargo abierto. Resuélvelo antes de pagar.")


# ---- Acciones del panel ---------------------------------------------------------------------------


def _exigir_escritura(db: Session, actor: Usuario, permiso: str) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, permiso)


def pedir(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    _exigir_escritura(db, actor, "finanzas.pedir")
    _, d = _obtener(db, codigo, bloquear=True)
    if d.estado == D.RETENIDO_ENTREGA:
        faltan = [e for e in por_premio.activas(db, d.rifa_id) if e.estado != EstadoEntrega.CERRADA]
        raise Conflicto(
            "ENTREGA_ABIERTA",
            f"Faltan {len(faltan)} premios por entregar. No se paga por partes."
            if len(faltan) > 1
            else "Los pagos al rifador solo salen con la entrega cerrada.",
        )
    if d.estado not in (D.POR_PEDIR, D.DEVUELTO_BANCO):
        raise Conflicto("DESEMBOLSO_YA_PEDIDO", "Este desembolso ya está pedido.", detalles={"estado": d.estado})
    if d.retenido_en is not None:
        raise Conflicto("DESEMBOLSO_RETENIDO", "El desembolso está retenido. Libéralo antes de pedirlo.")
    ahora = reloj.ahora()
    d.pedido_por, d.pedido_en, d.pedido_automatico = actor.id, ahora, False
    d.vence = catalogo.sumar_dias_habiles(db, ahora, int(comun.parametro(db, "desembolso_plazo_dias_habiles")))
    d.aprobacion1_por = d.aprobacion1_en = d.aprobacion_id = d.aprobado_por = d.aprobado_en = None
    d.aprobado_por_sistema = False
    _cambiar(db, d, D.POR_APROBAR, actor, {"vence": iso(d.vence)})
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = "Desembolso pedido. Lo aprueba otra persona de Finanzas. Queda en la bitácora."
    return salida


def aprobar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    _exigir_escritura(db, actor, "finanzas.aprobar")
    if datos.get("revisado") is not True:
        raise ErrorClover("REVISION_REQUERIDA", "Marca la casilla «Revisé el desglose y la cuenta de destino.»", 422)
    al_llegar = _obtener(db, codigo)[1].estado
    rifa, d = _obtener(db, codigo, bloquear=True)
    if d.estado == D.APROBACION_1:
        if al_llegar == D.POR_APROBAR and d.aprobacion1_por != actor.id:
            raise comun.ya_firmada("este desembolso")
        assert d.aprobacion_id is not None
        aprobaciones.aprobar(
            db, actor, str(d.aprobacion_id), datos.get("nota")
        )  # ejecuta al_aprobar_mayor y hace commit
        salida = detalle(db, codigo, actor)
        salida["mensaje"] = (
            "Desembolso aprobado (2 de 2). La orden sale al banco y no se puede deshacer desde el panel."
        )
        return salida
    if d.estado != D.POR_APROBAR:
        raise Conflicto(
            "DESEMBOLSO_NO_POR_APROBAR", "Este desembolso no está esperando aprobación.", detalles={"estado": d.estado}
        )
    if d.pedido_por == actor.id:
        raise comun.misma_persona(
            "Validaste la última acta de este combo. El pago lo aprueba otra persona con permiso."
            if d.pedido_automatico
            else f"Pediste este desembolso el {comun.fecha_txt(d.pedido_en)}. Lo aprueba otra persona con permiso.",
            {"razon": "pidio_el_desembolso"},
        )
    _exigir_sin_bloqueos(db, rifa, d)
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    requeridas = 2 if d.valor > umbral else 1
    d.aprobaciones_requeridas, d.programado_para = requeridas, None  # lo decidió una persona: ya no sale solo
    if requeridas == 1:
        motivo = datos.get("motivo_codigo")
        if motivo:
            comun.validar_motivo(db, "aprobar_desembolso", motivo, datos.get("motivo_detalle"))
        d.aprobado_por, d.aprobado_en = actor.id, reloj.ahora()
        _transferir(db, rifa, d, actor)
        db.commit()
        salida = detalle(db, codigo, actor)
        salida["mensaje"] = "Desembolso aprobado. La orden sale al banco y no se puede deshacer desde el panel."
        return salida
    codigo_m, detalle_m = comun.validar_motivo(
        db, "aprobar_desembolso", datos.get("motivo_codigo"), datos.get("motivo_detalle")
    )
    d.aprobacion1_por, d.aprobacion1_en = actor.id, reloj.ahora()
    d.aprobacion1_motivo_codigo, d.aprobacion1_detalle = codigo_m, detalle_m
    _cambiar(db, d, D.APROBACION_1, actor, {"motivo": codigo_m, "umbral": umbral})
    texto = (
        detalle_m
        if len(detalle_m) >= 10
        else f"Aprobación 1 de 2 del desembolso {d.codigo} de {rifa.codigo} por {formato_pesos(d.valor, rifa.moneda)}"
    )
    ap = aprobaciones.pedir(
        db,
        actor,
        ACCION_MAYOR,
        d.codigo,
        codigo_m,
        texto,
        {"rifa_codigo": rifa.codigo, "valor": d.valor},
        commit=False,  # con la firma, o nada: a medias, otra persona lo vería firmado y sin pedido
    )
    d.aprobacion_id = ap.id
    auditoria.registrar(
        db, "desembolso.segunda_aprobacion_pedida", "desembolso", d.codigo, actor, {"aprobacion": ap.codigo}
    )
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = (
        "Diste la aprobación 1 de 2. Falta la segunda: la da otra persona de Finanzas o el superadministrador "
        f"({ap.codigo})."
    )
    return salida


def validar_pedido_mayor(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    d = db.scalar(select(Desembolso).where(Desembolso.codigo == objeto_id.upper()))
    if d is None:
        raise NoEncontrado("No encontramos ese desembolso.", "DESEMBOLSO_NO_ENCONTRADO")
    if d.estado != D.APROBACION_1 or d.aprobacion1_por != actor.id:
        raise Conflicto(
            "PEDIDO_NO_PERMITIDO",
            "La segunda aprobación de un desembolso se abre al dar la primera en Finanzas.",
        )
    rifa = db.get(Rifa, d.rifa_id)
    return {**datos, "rifa_codigo": rifa.codigo if rifa else None, "valor": d.valor}


def separacion_mayor(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    if paso != "aprobar":
        return None
    d = db.scalar(select(Desembolso).where(Desembolso.codigo == ap.objeto_id))
    if d is not None and d.pedido_por == actor.id:
        return f"Pediste este desembolso el {comun.fecha_txt(d.pedido_en)}. La segunda aprobación la da otra persona."
    return None


def al_aprobar_mayor(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    """Aprobación 2 de 2 (misma transacción de la aprobación genérica). Si lanza, no cambia nada."""
    d = db.scalar(select(Desembolso).where(Desembolso.codigo == ap.objeto_id).with_for_update())
    if d is None or d.estado != D.APROBACION_1:
        raise Conflicto("DESEMBOLSO_NO_POR_APROBAR", "Este desembolso ya no espera la segunda aprobación.")
    rifa = db.get(Rifa, d.rifa_id)
    assert rifa is not None
    if actor.id in (d.pedido_por, d.aprobacion1_por):
        raise comun.misma_persona(
            "La segunda aprobación la da una persona distinta de quien pidió y de quien dio la primera."
        )
    _exigir_sin_bloqueos(db, rifa, d)
    d.aprobado_por, d.aprobado_en = actor.id, reloj.ahora()
    _transferir(db, rifa, d, actor)
    return {"desembolso": d.codigo, "estado": d.estado, "referencia_banco": d.referencia_banco}


def _transferir(db: Session, rifa: Rifa, d: Desembolso, actor: Any) -> None:
    cuenta = _cuenta(db, rifa.rifador_id)
    if cuenta is None or not cuenta.confirmada:
        raise Conflicto("CUENTA_NO_VERIFICADA", "La cuenta bancaria del rifador no está verificada. No se puede pagar.")
    if d.valor == 0:
        # Todo lo vendido se fue en contracargos o en el premio que compró Clover: no hay orden que mandar al banco.
        d.transferido_en = reloj.ahora()
        _cambiar(db, d, D.EN_TRANSFERENCIA, actor, {"motivo": "sin_saldo"})
        _cambiar(db, d, D.TRANSFERIDO, actor, {"motivo": "sin_saldo"})
        _liquidada(db, rifa, d)
        return
    # Aquí solo se guarda; la manda al banco el trabajo de `ordenes`, después del commit.
    quien = banco()
    quien.exigir_listo()
    if quien.real:
        boveda.exigir_numero(cuenta)
    referencia = ordenes.ordenar_transferencia(db, d, cuenta)
    d.referencia_banco = referencia
    d.cuenta_destino = {
        "banco": cuenta.banco,
        "tipo": cuenta.tipo,
        "terminacion": cuenta.ultimos4,
        "titular": cuenta.titular,
    }
    _cambiar(db, d, D.EN_TRANSFERENCIA, actor, {"referencia": referencia})


def retener(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle_m: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor, "finanzas.pedir")
    rifa, d = _obtener(db, codigo, bloquear=True)
    if d.estado not in ANTES_DE_TRANSFERIR:
        raise Conflicto("DESEMBOLSO_YA_ENVIADO", "La orden ya va para el banco: no se puede retener desde el panel.")
    if d.retenido_en is not None:
        raise Conflicto("DESEMBOLSO_RETENIDO", "El desembolso ya está retenido.")
    codigo_m, texto = comun.validar_motivo(db, "retener_desembolso", motivo_codigo, detalle_m)
    d.retenido_en, d.retenido_por = reloj.ahora(), actor.id
    d.retencion_motivo_codigo, d.retencion_detalle = codigo_m, texto
    d.programado_para = None
    auditoria.registrar(
        db, "desembolso.retenido", "desembolso", d.codigo, actor, {"rifa": rifa.codigo, "motivo": codigo_m}
    )
    _avisar_rifador(
        db, rifa, "Tu desembolso está en revisión", "Clover está revisando tu desembolso. Te avisamos cuando siga."
    )
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = (
        "Desembolso retenido. Al rifador le avisamos que hay una revisión, sin el detalle. Queda en la bitácora."
    )
    return salida


def liberar(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle_m: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor, "finanzas.pedir")
    rifa, d = _obtener(db, codigo, bloquear=True)
    if d.retenido_en is None:
        raise Conflicto("DESEMBOLSO_NO_RETENIDO", "El desembolso no está retenido.")
    codigo_m, _ = comun.validar_motivo(db, "liberar_desembolso", motivo_codigo, detalle_m)
    d.retenido_en = d.retenido_por = d.retencion_motivo_codigo = d.retencion_detalle = None
    auditoria.registrar(
        db, "desembolso.liberado", "desembolso", d.codigo, actor, {"rifa": rifa.codigo, "motivo": codigo_m}
    )
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = "Desembolso liberado. Queda en la bitácora."
    return salida


# ---- Aviso del banco -------------------------------------------------------------------------------


def _alertar_banco(db: Session, d: Desembolso, accion: str, datos: dict[str, Any]) -> None:
    auditoria.registrar(db, accion, "desembolso", d.codigo, None, datos)
    structlog.get_logger("clover.dinero").warning(accion, desembolso=d.codigo)
    db.flush()


def por_revisar(db: Session) -> list[Desembolso]:
    """Transferencias en las que el banco dijo haber pagado otro valor y todavía no lo ha corregido."""
    q = select(Desembolso).where(Desembolso.banco_dijo_valor.is_not(None), Desembolso.estado == D.EN_TRANSFERENCIA)
    return list(db.scalars(q.order_by(Desembolso.aprobado_en)))


def aplicar_aviso_banco(db: Session, aviso: dict[str, Any]) -> str:
    """Resultado de la transferencia. Idempotente: un desembolso ya transferido no se vuelve a asentar."""
    referencia = str(aviso.get("referencia") or "")
    resultado = str(aviso.get("resultado") or "")
    d = db.scalar(select(Desembolso).where(Desembolso.referencia_banco == referencia).with_for_update())
    if d is None:
        raise NoEncontrado("No encontramos esa transferencia.", "TRANSFERENCIA_NO_ENCONTRADA")
    if d.estado != D.EN_TRANSFERENCIA:
        if resultado == "pagada" and d.estado != D.TRANSFERIDO:  # había dicho que no: pudo salir dinero dos veces
            _alertar_banco(db, d, "desembolso.aviso_contradictorio", {"estado": d.estado, "referencia": referencia})
        return "sin_cambios"
    rifa = db.get(Rifa, d.rifa_id)
    assert rifa is not None
    if resultado == "pagada":
        pagado = valor_entero(aviso.get("valor"))
        if pagado is None:
            raise ErrorClover("AVISO_INVALIDO", "El aviso del banco no dice cuánto pagó.", 400)
        if pagado != d.valor:
            # No se sabe qué pasó: ni se da por pagado ni se manda otra orden. Lo mira una persona con el banco.
            d.banco_dijo_valor = pagado
            _alertar_banco(db, d, "desembolso.valor_distinto", {"pedido": d.valor, "pagado": pagado})
            return "por_revisar"
        d.banco_dijo_valor = None
    if resultado in ("pagada", "devuelta"):
        ordenes.resultado(db, referencia, resultado == "pagada")
    if resultado == "pagada":
        ahora = reloj.ahora()
        d.transferido_en = ahora
        d.comprobante = f"LQ-{d.codigo.removeprefix('MV-')}-{ahora.year}"
        _cambiar(db, d, D.TRANSFERIDO, None, {"referencia": referencia})
        libro.asentar_una_vez(
            db,
            f"desembolso:{d.codigo}:transferido",
            f"Desembolso {d.codigo} al rifador de {rifa.codigo}",
            [(libro.RIFADOR_POR_PAGAR, d.valor, 0), (libro.BANCO, 0, d.valor)],
            rifa_id=rifa.id,
        )
        _liquidada(db, rifa, d)
        _avisar_rifador(
            db,
            rifa,
            "Transferimos tu desembolso",
            f"Transferimos {formato_pesos(d.valor, rifa.moneda)} a tu cuenta. Comprobante {d.comprobante}.",
        )
        return "desembolso_transferido"
    if resultado == "devuelta":
        d.devuelto_motivo = str(aviso.get("motivo") or "El banco devolvió la transferencia.")[:300]
        d.cuenta_destino = {**(d.cuenta_destino or {}), "devuelta_en": reloj.ahora().isoformat()}
        _cambiar(db, d, D.DEVUELTO_BANCO, None, {"referencia": referencia, "motivo": d.devuelto_motivo})
        _avisar_rifador(
            db,
            rifa,
            "El banco devolvió tu desembolso",
            "El banco devolvió la transferencia. Revisa tus datos bancarios.",
        )
        return "desembolso_devuelto"
    raise ErrorClover("AVISO_INVALIDO", "Resultado de transferencia desconocido.", 400)


def pago_devuelto_de(db: Session, cuenta: CuentaBancaria) -> tuple[str, datetime] | None:
    """(motivo, cuándo) si el banco devolvió un pago hecho a esta cuenta y todavía no se ha vuelto a enviar."""
    destino = Desembolso.cuenta_destino
    d = db.scalar(
        select(Desembolso)
        .join(Rifa, Rifa.id == Desembolso.rifa_id)
        .where(
            Rifa.rifador_id == cuenta.rifador_id,
            Desembolso.estado == D.DEVUELTO_BANCO,
            Desembolso.pedido_en >= cuenta.creada_en,  # si no, fue a la cuenta anterior
            destino["banco"].astext == cuenta.banco,
            destino["tipo"].astext == cuenta.tipo,
            destino["terminacion"].astext == cuenta.ultimos4,
        )
        .order_by(Desembolso.pedido_en.desc())
        .limit(1)
    )
    if d is None or d.pedido_en is None:
        return None
    cuando = (d.cuenta_destino or {}).get("devuelta_en")
    motivo = d.devuelto_motivo or "El banco devolvió la transferencia."
    return motivo, datetime.fromisoformat(cuando) if cuando else d.pedido_en


def _liquidada(db: Session, rifa: Rifa, d: Desembolso) -> None:
    rifa = ciclo.obtener(db, rifa.codigo, bloquear=True)
    if rifa.estado == EstadoRifa.PREMIO_ENTREGADO:
        ciclo.cambiar_estado(
            db, rifa, EstadoRifa.LIQUIDADA, None, motivo="desembolso_transferido", datos={"desembolso": d.codigo}
        )
    eventos.publicar(
        db, "dinero.desembolso_transferido", {"rifa_codigo": rifa.codigo, "desembolso": d.codigo, "valor": d.valor}
    )


def _avisar_rifador(db: Session, rifa: Rifa, asunto: str, cuerpo: str) -> None:
    proveedores.obtener("avisos").avisar(
        db,
        rifa.rifador_id,
        "dinero_rifador",
        asunto,
        rifa.nombre_premio or rifa.codigo,
        cuerpo=cuerpo,
        enlace=("mi_rifa_liquidacion", {"rifa": rifa.codigo}),
    )


# ---- Vistas -----------------------------------------------------------------------------------------


def estado_panel(d: Desembolso) -> str:
    if d.retenido_en is not None or d.estado == D.RETENIDO_ENTREGA:
        return "retenido"
    return {
        D.POR_PEDIR: "por_pedir",
        D.POR_APROBAR: "por_aprobar",
        D.APROBACION_1: "aprobacion_1",
        D.EN_TRANSFERENCIA: "en_transferencia",
        D.TRANSFERIDO: "pagado",
        D.DEVUELTO_BANCO: "devuelto_banco",
    }[D(d.estado)]


def _retencion(db: Session, rifa: Rifa, d: Desembolso) -> dict[str, Any] | None:
    if d.retenido_en is not None:
        return {
            "causa": "manual",
            "motivo": {
                "codigo": d.retencion_motivo_codigo,
                "texto": comun.texto_motivo(db, "retener_desembolso", d.retencion_motivo_codigo),
                "detalle": d.retencion_detalle,
            },
            "quien": comun.persona(db, d.retenido_por),
            "cuando": iso(d.retenido_en),
        }
    if d.estado == D.RETENIDO_ENTREGA:
        entregas = por_premio.activas(db, rifa.id)
        if not entregas:
            return {"causa": "sorteo"}
        entrega = por_premio.principal(entregas, "panel")
        if entrega.estado == EstadoEntrega.PRESCRITA:  # A-17: el premio prescribió; qué pasa con el dinero es legal
            return {"causa": "prescrito", "prescrito_en": iso(entrega.prescrita_en)}
        retencion = {
            "causa": "entrega",
            "vence_entrega": iso(entrega.vence_en),
            "vencida": entrega.vencida_en is not None,
        }
        if rifa.es_combo:
            faltan = [e for e in entregas if e.estado != EstadoEntrega.CERRADA]
            retencion["faltan"] = len(faltan)
            retencion["texto"] = f"Falta{'n' if len(faltan) > 1 else ''} entregar {len(faltan)}"
            retencion["ayuda"] = f"No se paga por partes. Se libera solo cuando estén las {len(entregas)} actas."
        return retencion
    return None


@en_su_moneda
def fila(db: Session, rifa: Rifa, d: Desembolso) -> dict[str, Any]:
    from app.modulos.dinero_entrega import desembolsos_automaticos as automaticos
    from app.modulos.dinero_entrega.entregas import _rifa_breve

    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    return {
        "rifa": _rifa_breve(db, rifa),
        "movimiento": d.codigo,
        "estado": estado_panel(d),
        "estado_interno": d.estado,
        "valor": d.valor,
        "valor_texto": formato_pesos(d.valor),
        "vence": iso(d.vence),
        "retencion": _retencion(db, rifa, d),
        "pagado": iso(d.transferido_en),
        "mas_del_umbral": d.valor > umbral,
        "solo": automaticos.bloque(db, d) if automaticos.es_solo(d) else None,
    }


def resumen_para_entrega(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    d = asegurar(db, rifa)
    return {"estado": estado_panel(d), "valor": d.valor} if d else None


def _bloqueo_o(db: Session, lector: Usuario, permiso: str, condicion: tuple[bool, dict[str, Any] | None]) -> Any:
    if permisos.es_solo_lectura(lector):
        return comun.bloqueo("solo_lectura")
    if not permisos.puede(db, lector, permiso):
        return comun.bloqueo("sin_permiso")
    ok, razon = condicion
    return True if ok else razon


def _recaudado(db: Session, rifa: Rifa) -> int | None:
    """Lo que la pasarela reportó de esta rifa, sin los contracargos. None si todavía no llega ningún corte."""
    conc = db.scalar(select(Conciliacion).where(Conciliacion.rifa_id == rifa.id))
    if conc is None or conc.corte_id is None:
        return None
    return conc.pasarela_valor - conc.contracargos_valor


def detalle(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    from app.modulos.dinero_entrega import desembolsos_automaticos as automaticos

    rifa, d = _obtener(db, codigo)
    liq = db.get(Liquidacion, d.liquidacion_id)
    assert liq is not None
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    requeridas = 2 if d.valor > umbral else 1
    partidas = _partidas_abiertas(db, rifa.id)

    def puede_aprobar() -> tuple[bool, dict[str, Any] | None]:
        if d.estado not in (D.POR_APROBAR, D.APROBACION_1):
            return False, comun.bloqueo("estado")
        if d.retenido_en:
            return False, comun.bloqueo("estado")
        if lector.id == d.pedido_por:
            return False, comun.bloqueo(
                "pidio_el_desembolso", quien=comun.persona(db, d.pedido_por), cuando=iso(d.pedido_en)
            )
        if d.estado == D.APROBACION_1 and lector.id == d.aprobacion1_por:
            return False, comun.bloqueo("ya_aprobaste", cuando=iso(d.aprobacion1_en))
        if partidas:
            return False, comun.bloqueo("partidas_abiertas", cantidad=partidas)
        return True, None

    pedir_ok = (
        d.estado in (D.POR_PEDIR, D.DEVUELTO_BANCO) and d.retenido_en is None,
        comun.bloqueo("entrega_abierta") if d.estado == D.RETENIDO_ENTREGA else comun.bloqueo("estado"),
    )
    # Lo que Clover pagó por el premio que el rifador no entregó va aparte de los contracargos.
    premio_comprado = sum(int(a["valor"]) for a in d.ajustes or [] if str(a.get("clave")).startswith("respaldo:"))
    otras_rifas = sum(int(a["valor"]) for a in d.ajustes or [] if str(a.get("clave")).startswith("deuda:"))
    contracargos_valor = sum(int(a["valor"]) for a in d.ajustes or []) - premio_comprado - otras_rifas
    params_pct = (
        {p["clave"]: p for p in (liq.parametros or {}).get("porcentajes", {}).values()}
        if isinstance((liq.parametros or {}).get("porcentajes"), dict)
        else {}
    )
    doble = None
    if d.aprobacion1_por is not None:
        ap = db.get(Aprobacion, d.aprobacion_id) if d.aprobacion_id else None
        doble = {
            "accion": "desembolso_mayor",
            "aprobacion": ap.codigo if ap else None,
            "motivo": {
                "codigo": d.aprobacion1_motivo_codigo,
                "texto": comun.texto_motivo(db, "aprobar_desembolso", d.aprobacion1_motivo_codigo),
                "detalle": d.aprobacion1_detalle,
            },
            "primera": {"quien": comun.persona(db, d.aprobacion1_por), "cuando": iso(d.aprobacion1_en)},
            "segunda": {"quien": comun.persona(db, d.aprobado_por), "cuando": iso(d.aprobado_en)}
            if d.aprobado_por
            else None,
            "pie": (
                f"Lo pidió {(comun.persona(db, d.pedido_por) or {}).get('nombre')} el {comun.fecha_txt(d.pedido_en)}. "
                f"Ni {(comun.persona(db, d.pedido_por) or {}).get('nombre')} "
                f"ni {(comun.persona(db, d.aprobacion1_por) or {}).get('nombre')} "
                "pueden dar la segunda aprobación."
            ),
        }
    salida = {
        **fila(db, rifa, d),
        "liquidacion": {
            "boletos": rifa.cantidad_boletos,
            "precio": rifa.precio_boleto,
            "total_emitido": rifa.total_emitido if hasattr(rifa, "total_emitido") else None,
            "vendidos": liq.boletos_vendidos,
            "vendido": liq.ventas,
            "recaudado_pasarela": _recaudado(db, rifa),
            "pasarela": liq.costo_pasarela,
            "pasarela_porcentaje": params_pct.get("pasarela_pb", {}).get("texto"),
            "aplica_derechos": not garantias.es_verificada(rifa),
            "derechos_pagados": liq.derechos_pagados,
            "derechos_causados": liq.derechos_causados,
            "devolucion_derechos": liq.devolucion_derechos,
            "comision_pagada": liq.comision_pagada,
            "comision_causada": liq.comision_causada,
            "devolucion_comision": liq.devolucion_comision,
            "contracargos_y_devoluciones": contracargos_valor,
            "premio_que_compro_clover": premio_comprado,
            "saldos_de_otras_rifas": otras_rifas,
            "desembolso_liquidado": d.valor_liquidado,
            "neto": d.valor,
            "conciliado": any(c["codigo"] == "conciliacion" and c["cumplido"] for c in chequeos(db, rifa)),
            "formula": FORMULA_VERIFICADA if garantias.es_verificada(rifa) else FORMULA,
        },
        "ajustes": d.ajustes or [],
        "cuenta": _cuenta_dict(db, rifa),
        "chequeos": chequeos(db, rifa),
        "pidio": {"quien": comun.persona(db, d.pedido_por), "cuando": iso(d.pedido_en)} if d.pedido_por else None,
        "pedido_automatico": d.pedido_automatico,
        "pedido_texto": "Se pidió solo al validar la última acta." if d.pedido_automatico else None,
        "por_que_salio_solo": automaticos.bloque(db, d),
        "doble": doble,
        "aprobaciones_requeridas": requeridas,
        "umbral": umbral,
        "referencia_banco": d.referencia_banco,
        "orden": ordenes.bloque(db, d.referencia_banco),
        "comprobante": d.comprobante,
        "devuelto_motivo": d.devuelto_motivo,
        "historial": _historial(db, d),
        "acciones": {
            "pedir": _bloqueo_o(db, lector, "finanzas.pedir", pedir_ok),
            "aprobar": _bloqueo_o(db, lector, "finanzas.aprobar", puede_aprobar()),
            "retener": _bloqueo_o(
                db,
                lector,
                "finanzas.pedir",
                (d.estado in ANTES_DE_TRANSFERIR and d.retenido_en is None, comun.bloqueo("estado")),
            ),
            "frenar": _bloqueo_o(
                db,
                lector,
                "finanzas.pedir",
                (d.estado == D.POR_APROBAR and d.programado_para is not None, comun.bloqueo("estado")),
            ),
            "liberar": _bloqueo_o(db, lector, "finanzas.pedir", (d.retenido_en is not None, comun.bloqueo("estado"))),
        },
    }
    db.commit()
    return salida


def _historial(db: Session, d: Desembolso) -> list[dict[str, Any]]:
    from app.modulos.auditoria.modelos import EventoAuditoria

    filas = db.scalars(
        select(EventoAuditoria)
        .where(EventoAuditoria.entidad == "desembolso", EventoAuditoria.entidad_id == d.codigo)
        .order_by(EventoAuditoria.id)
    )
    return [
        {
            "cuando": iso(e.ocurrido_en),
            "actor": comun.persona(db, e.actor_id) or {"tipo": "sistema"},
            "accion": e.accion,
        }
        for e in filas
    ]


SEGMENTOS = {
    "abiertos": lambda d: d.retenido_en is None and d.estado in (D.POR_PEDIR, D.EN_TRANSFERENCIA, D.DEVUELTO_BANCO),
    "por_aprobar": lambda d: (
        d.retenido_en is None and d.programado_para is None and d.estado in (D.POR_APROBAR, D.APROBACION_1)
    ),
    # Los que salen solos: con fecha de salida, o que ya aprobó el sistema.
    "solos": lambda d: d.aprobado_por_sistema or (d.programado_para is not None and d.estado == D.POR_APROBAR),
    "retenidos": lambda d: d.retenido_en is not None or d.estado == D.RETENIDO_ENTREGA,
    "pagados": lambda d: d.estado == D.TRANSFERIDO,
}


def sincronizar_todos(db: Session) -> int:
    con = select(Desembolso.rifa_id)
    rifas = db.scalars(select(Rifa).join(Liquidacion, Liquidacion.rifa_id == Rifa.id).where(Rifa.id.not_in(con))).all()
    for rifa in rifas:
        asegurar(db, rifa)
    for d in db.scalars(select(Desembolso).where(Desembolso.estado.in_([D.APROBACION_1, D.RETENIDO_ENTREGA]))).all():
        _sincronizar(db, d)
    db.commit()
    return len(rifas)


def conteos(db: Session) -> tuple[dict[str, int], int]:
    """Cuántos hay por segmento y cuántos tienen fecha para salir solos."""
    sincronizar_todos(db)
    todos = db.scalars(select(Desembolso)).all()
    por_salir = sum(1 for d in todos if d.programado_para is not None and d.estado == D.POR_APROBAR)
    return {nombre: sum(1 for d in todos if regla(d)) for nombre, regla in SEGMENTOS.items()}, por_salir


def listar(
    db: Session,
    pag: Paginacion,
    segmento: str = "abiertos",
    mas_del_umbral: bool = False,
    loteria: str | None = None,
    rifador: str | None = None,
    q: str | None = None,
) -> dict[str, Any]:
    sincronizar_todos(db)
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    de_quien = comun.id_rifador(db, rifador) if rifador else None
    filas = []
    conteos, por_salir = dict.fromkeys(SEGMENTOS, 0), 0
    for d, rifa in db.execute(select(Desembolso, Rifa).join(Rifa, Rifa.id == Desembolso.rifa_id)).all():
        por_salir += d.programado_para is not None and d.estado == D.POR_APROBAR
        for nombre, regla in SEGMENTOS.items():
            if regla(d):
                conteos[nombre] += 1
        if not SEGMENTOS.get(segmento, SEGMENTOS["abiertos"])(d):
            continue
        if mas_del_umbral and d.valor <= umbral:
            continue
        if loteria and rifa.loteria_codigo != loteria:
            continue
        if rifador and rifa.rifador_id != de_quien:
            continue
        if q and q.strip().upper() not in f"{rifa.codigo} {d.codigo} {(rifa.nombre_premio or '').upper()}".upper():
            continue
        filas.append((rifa, d))
    filas.sort(key=lambda f: (f[1].vence or datetime.max.replace(tzinfo=reloj.ZONA_NEGOCIO), f[0].codigo))
    pagina = [fila(db, r, d) for r, d in filas[pag.desde : pag.desde + pag.por_pagina]]
    return {
        "segmento": segmento,
        "segmentos": conteos,
        "por_salir_solos": por_salir,
        "filas": pagina,
        "total": len(filas),
    }


# ---- R17 · Vista del rifador ----------------------------------------------------------------------


def vista_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    from app.modulos.dinero_entrega import desembolsos_automaticos as automaticos

    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    d = asegurar(db, rifa)
    if d is None:
        raise NoEncontrado(
            "Tu rifa todavía no tiene liquidación. Se calcula después del sorteo.", "DESEMBOLSO_NO_ENCONTRADO"
        )
    entregas = por_premio.activas(db, rifa.id)
    actas = [e.acta_registrada_en for e in entregas if e.acta_registrada_en is not None]
    cierres = [e.cerrada_en for e in entregas if e.cerrada_en is not None]
    registrada = max(actas) if entregas and len(actas) == len(entregas) else None
    cerrada = max(cierres) if entregas and len(cierres) == len(entregas) else None
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    desde = formato_pesos(umbral, rifa.moneda)
    pasos = [
        (
            "entrega_registrada",
            "Entregas registradas" if rifa.es_combo else "Entrega registrada",
            registrada,
            f"{len(cierres)} de {len(entregas)} premios entregados" if rifa.es_combo else None,
        ),
        ("en_revision", "En revisión", d.pedido_en or cerrada, None),
        (
            "aprobado",
            "Aprobado",
            d.aprobado_en,
            "Con doble aprobación, por ser más de " + desde + "." if d.valor > umbral else None,
        ),
        ("transferido", "Transferido", d.transferido_en, None),
    ]
    hechos = sum(1 for _, _, f, _ in pasos if f is not None)
    linea = []
    for i, (paso, titulo, fecha, nota) in enumerate(pasos):
        estado = "hecho" if fecha is not None else ("actual" if i == hechos else "pendiente")
        linea.append({"paso": paso, "titulo": titulo, "estado": estado, "fecha": iso(fecha), "nota": nota})
    if d.estado == D.TRANSFERIDO:
        texto = "Transferido"
    elif d.estado == D.DEVUELTO_BANCO:
        texto = "Pago devuelto"
    elif d.estado == D.EN_TRANSFERENCIA:
        texto = "Aprobado"
    elif d.retenido_en is not None or d.estado in (D.POR_PEDIR, D.POR_APROBAR, D.APROBACION_1):
        texto = "En revisión"
    else:
        texto = "Espera la entrega de los premios" if rifa.es_combo else "Espera la entrega del premio"
    cuenta = _cuenta_dict(db, rifa)
    comprobante = None
    if d.estado == D.TRANSFERIDO and d.cuenta_destino:
        comprobante = {
            "referencia": d.comprobante,
            "fecha": iso(d.transferido_en),
            "valor": d.valor,
            "titular": d.cuenta_destino.get("titular"),
            "nit": (cuenta or {}).get("nit"),
            "tipo_cuenta": d.cuenta_destino.get("tipo"),
            "terminacion": d.cuenta_destino.get("terminacion"),
        }
    liq = db.get(Liquidacion, d.liquidacion_id)
    db.commit()
    return {
        "rifa_codigo": rifa.codigo,
        "desembolso": d.valor,
        "desembolso_texto": formato_pesos(d.valor, rifa.moneda),
        "desembolso_liquidado": d.valor_liquidado,
        "descuentos": [{"concepto": a["concepto"], "valor": a["valor"]} for a in d.ajustes or []],
        "devolucion_derechos": liq.devolucion_derechos if liq else None,
        "devolucion_comision": liq.devolucion_comision if liq else None,
        "estado": texto,
        "linea": linea,
        "doble_aprobacion": {
            "requerida": d.valor > umbral,
            "umbral": umbral,
            "texto": f"Por ser mayor que {desde}, tu desembolso lo aprueban dos personas de Clover."
            if d.valor > umbral
            else f"Los desembolsos mayores que {desde} los aprueban dos personas de Clover.",
        },
        "sale_solo": d.programado_para is not None and d.estado == D.POR_APROBAR,
        "pagos_solos_texto": f"Hasta {formato_pesos(automaticos.tope(db), rifa.moneda)} sale solo si todo está en "
        "orden. Por encima, lo aprueban dos personas."
        if automaticos.encendido(db)
        else None,
        "programado_para": iso(d.programado_para)
        if d.programado_para is not None and d.estado == D.POR_APROBAR
        else iso(d.vence)
        if d.estado in (D.POR_APROBAR, D.APROBACION_1, D.EN_TRANSFERENCIA)
        else None,
        "combo": por_premio.bloque(db, rifa, entregas, "rifador"),
        "en_revision_texto": (
            f"Liberamos tu desembolso cuando Clover valide las {len(entregas)} actas. No se paga por partes."
            if rifa.es_combo
            else "Liberamos tu desembolso cuando Clover valide la entrega del premio."
        )
        if d.estado == D.RETENIDO_ENTREGA
        else ("Clover está revisando tu desembolso." if d.retenido_en else None),
        "pago_devuelto": {"motivo": d.devuelto_motivo, "accion": "Revisar datos bancarios"}
        if d.estado == D.DEVUELTO_BANCO
        else None,
        "cuenta_destino": cuenta,
        "comprobante": comprobante,
    }
