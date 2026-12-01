"""Devoluciones (A7 «Devoluciones»): a compradores (rifa cancelada, ganador no vendido, boleto puntual), de un
cobro duplicado, de un pago aprobado sin boleto y del pago previo de una rifa no autorizada.

Toda devolución pide DOS aprobaciones de personas distintas, ninguna de ellas quien la pidió (las que abre el sistema
no tienen quien pida): aprobación 1 en este módulo, aprobación 2 por la doble aprobación genérica
«devolucion.aprobar». Al aprobarse, el dinero pasa a «devoluciones por pagar» y sale la orden a la pasarela; el pago
se confirma por aviso firmado (idempotente).

    crear(db, tipo, ..., clave) -> Devolucion       idempotente por `clave`; no hace commit
"""

import uuid
from collections.abc import Iterable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, libro
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    MAQUINA_DEVOLUCION,
    DestinatarioDevolucion,
    Devolucion,
    EstadoDestinatario,
    EstadoDevolucion,
    Partida,
    TipoDevolucion,
)
from app.modulos.dinero_entrega.proveedores import OrdenDevolucion, pasarela
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import Liquidacion

V = EstadoDevolucion
T = TipoDevolucion
ACCION = "devolucion.aprobar"


# ---- Crear ------------------------------------------------------------------------------------------


def crear(
    db: Session,
    tipo: TipoDevolucion,
    destinatarios: Iterable[tuple[uuid.UUID, uuid.UUID | None, uuid.UUID | None, int]],
    motivo_codigo: str,
    motivo_detalle: str,
    clave: str,
    rifa: Rifa | None = None,
    pedida_por: uuid.UUID | None = None,
    contexto: str | None = None,
    partida: Partida | None = None,
    caso: str | None = None,
) -> Devolucion:
    """`destinatarios`: (usuario_id, pago_id, boleto_id, valor). No hace commit."""
    previa = db.scalar(select(Devolucion).where(Devolucion.clave == clave))
    if previa is not None:
        return previa
    lista = [x for x in destinatarios if x[3] > 0]
    if not lista:
        raise ErrorClover("SIN_DESTINATARIOS", "No hay a quién devolverle dinero.", 422)
    ahora = reloj.ahora()
    dev = Devolucion(
        id=uuid.uuid4(),
        tipo=tipo,
        rifa_id=rifa.id if rifa else None,
        estado=V.POR_APROBAR,
        valor=sum(x[3] for x in lista),
        comision=0,
        motivo_codigo=motivo_codigo,
        motivo_detalle=motivo_detalle,
        contexto=contexto,
        partida_id=partida.id if partida else None,
        caso=caso,
        clave=clave,
        pedida_por=pedida_por,
        pedida_en=ahora,
        vence=catalogo.sumar_dias_habiles(db, ahora, int(comun.parametro(db, "devolucion_plazo_dias_habiles"))),
    )
    db.add(dev)
    db.flush()
    for usuario_id, pago_id, boleto_id, valor in lista:
        db.add(
            DestinatarioDevolucion(
                devolucion_id=dev.id, usuario_id=usuario_id, pago_id=pago_id, boleto_id=boleto_id, valor=valor
            )
        )
    db.flush()
    db.refresh(dev)
    auditoria.registrar(
        db,
        "devolucion.pedida",
        "devolucion",
        dev.codigo,
        db.get(Usuario, pedida_por) if pedida_por else None,
        {
            "tipo": tipo,
            "rifa": rifa.codigo if rifa else None,
            "valor": dev.valor,
            "destinatarios": len(lista),
            "motivo": motivo_codigo,
        },
    )
    return dev


def para_rifa_cancelada(
    db: Session,
    rifa: Rifa,
    pedida_por: uuid.UUID | None,
    motivo_codigo: str = "rifa_suspendida",
    detalle: str | None = None,
) -> Devolucion | None:
    """A todos los compradores de la rifa, el valor completo que pagaron (sin comisión de Clover)."""
    boletos = db.scalars(select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO)).all()
    if not boletos:
        return None
    texto = detalle or f"La rifa {rifa.codigo} no sigue: se devuelve a cada comprador el valor completo que pagó."
    return crear(
        db,
        T.COMPRADORES_RIFA,
        [(b.titular_id, b.pago_id, b.id, b.precio_pagado) for b in boletos],
        motivo_codigo,
        texto,
        f"rifa:{rifa.codigo}",
        rifa=rifa,
        pedida_por=pedida_por,
        contexto=texto,
    )


def para_pago_por_devolver(
    db: Session, pago: Pago, pedida_por: uuid.UUID | None = None, partida: Partida | None = None
) -> Devolucion | None:
    """Pago aprobado que no se pudo aplicar (pagos lo dejó «por devolver»).

    Compra tardía o pago previo de una rifa no autorizada."""
    if pago.estado != EstadoPago.POR_DEVOLVER:
        return None
    valor = int((pago.detalle or {}).get("monto_por_devolver") or pago.monto)
    rifa = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
    if pago.tipo == TipoPago.PAGO_PREVIO_RIFA:
        tipo, motivo, texto = (
            T.PAGO_PREVIO_RIFADOR,
            "rifa_suspendida",
            (
                f"La rifa {rifa.codigo if rifa else ''} no se autorizó: "
                "se devuelven al rifador los derechos y la comisión."
            ),
        )
    else:
        tipo, motivo, texto = (
            T.PAGO_SIN_BOLETO,
            "pago_sin_boleto",
            (f"Pago {pago.referencia} aprobado sin boleto: {pago.motivo or 'no se pudo aplicar'}"),
        )
    return crear(
        db,
        tipo,
        [(pago.pagador_id, pago.id, None, valor)],
        motivo,
        texto[:500],
        f"pago:{pago.referencia}",
        rifa=rifa,
        pedida_por=pedida_por,
        contexto=texto,
        partida=partida,
    )


# ---- Eventos que escucha --------------------------------------------------------------------------


def al_cambiar_estado_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Rifa cancelada con boletos vendidos → devolución a compradores (la abre el sistema, por aprobar)."""
    if datos.get("hacia") != EstadoRifa.CANCELADA:
        return
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    if rifa is not None:
        para_rifa_cancelada(db, rifa, None)


def al_cambiar_estado_pago(db: Session, datos: dict[str, Any]) -> None:
    """Pago que quedó «por devolver» → devolución por aprobar (la abre el sistema). Si vuelve a «aprobado» (la rifa
    se reabrió) y la devolución aún no se aprobó, se anula."""
    pago = db.scalar(select(Pago).where(Pago.referencia == datos.get("referencia")))
    if pago is None:
        return
    if datos.get("hacia") == EstadoPago.POR_DEVOLVER:
        para_pago_por_devolver(db, pago)
    elif datos.get("desde") == EstadoPago.POR_DEVOLVER and datos.get("hacia") == EstadoPago.APROBADO:
        dev = db.scalar(select(Devolucion).where(Devolucion.clave == f"pago:{pago.referencia}").with_for_update())
        if dev is not None and dev.estado in (V.POR_APROBAR, V.APROBACION_1):
            # Si había una segunda aprobación pendiente, queda en /admin/aprobaciones y fallará al aprobarse
            # (la devolución ya no la espera); quien la pidió la puede retirar.
            _cambiar(db, dev, V.ANULADA, None, {"motivo": "el pago volvió a aprobado"})


# ---- Pedido desde el panel ------------------------------------------------------------------------


def pedir(db: Session, actor: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    tipo = datos.get("tipo")
    codigo_m, detalle_m = comun.validar_motivo(
        db, "devolucion", datos.get("motivo_codigo"), datos.get("motivo_detalle")
    )
    caso = (datos.get("caso") or "").strip()[:24] or None
    if tipo == T.BOLETO:
        ids = datos.get("boletos") or []
        boletos = []
        for b_id in ids:
            try:
                b = db.get(Boleto, uuid.UUID(str(b_id)))
            except ValueError:
                b = None
            if b is None or b.estado == EstadoBoleto.ANULADO:
                raise NoEncontrado("No encontramos uno de esos boletos.", "BOLETO_NO_ENCONTRADO")
            boletos.append(b)
        if not boletos or len({b.rifa_id for b in boletos}) != 1:
            raise ErrorClover("BOLETOS_INVALIDOS", "Elige boletos de una sola rifa.", 422)
        rifa = db.get(Rifa, boletos[0].rifa_id)
        clave = "boletos:" + ",".join(sorted(str(b.id) for b in boletos))
        dev = crear(
            db,
            T.BOLETO,
            [(b.titular_id, b.pago_id, b.id, b.precio_pagado) for b in boletos],
            codigo_m,
            detalle_m,
            clave,
            rifa=rifa,
            pedida_por=actor.id,
            caso=caso,
        )
    elif tipo == T.COMPRADORES_RIFA:
        from app.modulos.rifas import ciclo

        rifa = ciclo.obtener(db, str(datos.get("rifa_codigo") or ""))
        dev = para_rifa_cancelada(db, rifa, actor.id, codigo_m, detalle_m)
        if dev is None:
            raise ErrorClover("SIN_DESTINATARIOS", "La rifa no tiene boletos vendidos.", 422)
    elif tipo in (T.PAGO_SIN_BOLETO, T.PAGO_PREVIO_RIFADOR):
        pago = pagos.obtener_pago(db, str(datos.get("pago_referencia") or ""))
        dev = para_pago_por_devolver(db, pago, actor.id)
        if dev is None:
            raise Conflicto("PAGO_NO_POR_DEVOLVER", "Ese pago no está pendiente de devolución.")
    else:
        raise ErrorClover(
            "TIPO_INVALIDO",
            "Ese tipo de devolución no se pide a mano.",
            422,
            detalles={"tipos": [T.BOLETO, T.COMPRADORES_RIFA, T.PAGO_SIN_BOLETO, T.PAGO_PREVIO_RIFADOR]},
        )
    db.commit()
    salida = detalle(db, dev.codigo, actor)
    salida["mensaje"] = "Devolución pedida. La aprueban dos personas distintas de quien la pidió. Queda en la bitácora."
    return salida


def _exigir_escritura(db: Session, actor: Usuario) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, "finanzas.devolver")


def _obtener(db: Session, codigo: str, bloquear: bool = False) -> Devolucion:
    q = select(Devolucion).where(Devolucion.codigo == codigo.upper())
    if bloquear:
        q = q.with_for_update()
    dev = db.scalar(q)
    if dev is None:
        raise NoEncontrado("No encontramos esa devolución.", "DEVOLUCION_NO_ENCONTRADA")
    _sincronizar(db, dev)
    return dev


def _cambiar(
    db: Session, dev: Devolucion, hacia: EstadoDevolucion, actor: Any, datos: dict[str, Any] | None = None
) -> None:
    desde = dev.estado
    MAQUINA_DEVOLUCION.validar(desde, hacia)
    dev.estado = hacia
    auditoria.registrar(
        db,
        f"devolucion.{hacia}",
        "devolucion",
        dev.codigo,
        actor,
        {"desde": desde, "hacia": str(hacia), "valor": dev.valor, **(datos or {})},
    )
    db.flush()


def _sincronizar(db: Session, dev: Devolucion) -> None:
    if dev.estado == V.APROBACION_1 and dev.aprobacion_id is not None:
        ap = db.get(Aprobacion, dev.aprobacion_id)
        if ap is not None and ap.estado in (EstadoAprobacion.RECHAZADA, EstadoAprobacion.CANCELADA):
            dev.aprobacion1_por = dev.aprobacion1_en = dev.aprobacion_id = None
            _cambiar(db, dev, V.POR_APROBAR, None, {"segunda_aprobacion": ap.estado})


# ---- Aprobar, retener, ejecutar --------------------------------------------------------------------


def aprobar(db: Session, actor: Usuario, codigo: str, nota: str | None = None) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    dev = _obtener(db, codigo, bloquear=True)
    if dev.retenida_en is not None:
        raise Conflicto("DEVOLUCION_RETENIDA", "La devolución está retenida.")
    if dev.estado == V.APROBACION_1:
        assert dev.aprobacion_id is not None
        aprobaciones.aprobar(db, actor, str(dev.aprobacion_id), nota)  # ejecuta al_aprobar y hace commit
        salida = detalle(db, codigo, actor)
        salida["mensaje"] = "Devolución aprobada (2 de 2). La orden salió a la pasarela. Queda en la bitácora."
        return salida
    if dev.estado != V.POR_APROBAR:
        raise Conflicto(
            "DEVOLUCION_NO_POR_APROBAR", "Esta devolución no espera aprobación.", detalles={"estado": dev.estado}
        )
    if dev.pedida_por == actor.id:
        raise comun.misma_persona(
            "Pediste esta devolución: la aprueban otras dos personas.", {"razon": "pidio_la_devolucion"}
        )
    dev.aprobacion1_por, dev.aprobacion1_en = actor.id, reloj.ahora()
    _cambiar(db, dev, V.APROBACION_1, actor)
    rifa = db.get(Rifa, dev.rifa_id) if dev.rifa_id else None
    detalle_m = (
        dev.motivo_detalle
        if len(dev.motivo_detalle) >= 10
        else f"Devolución {dev.codigo} por {formato_pesos(dev.valor)}"
    )
    ap = aprobaciones.pedir(
        db,
        actor,
        ACCION,
        dev.codigo,
        dev.motivo_codigo,
        detalle_m[:500],
        {"rifa_codigo": rifa.codigo if rifa else None, "valor": dev.valor},
    )  # hace commit
    dev = db.get(Devolucion, dev.id)  # type: ignore[assignment]
    assert dev is not None
    dev.aprobacion_id = ap.id
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = f"Diste la aprobación 1 de 2 ({ap.codigo}). Falta la segunda, de otra persona."
    return salida


def validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == objeto_id.upper()))
    if dev is None:
        raise NoEncontrado("No encontramos esa devolución.", "DEVOLUCION_NO_ENCONTRADA")
    if dev.estado != V.APROBACION_1 or dev.aprobacion1_por != actor.id:
        raise Conflicto(
            "PEDIDO_NO_PERMITIDO", "La segunda aprobación de una devolución se abre al dar la primera en Finanzas."
        )
    return datos


def separacion(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    if paso != "aprobar":
        return None
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == ap.objeto_id))
    if dev is not None and dev.pedida_por == actor.id:
        return "Pediste esta devolución: la segunda aprobación la da otra persona."
    return None


def al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    dev = db.scalar(select(Devolucion).where(Devolucion.codigo == ap.objeto_id).with_for_update())
    if dev is None or dev.estado != V.APROBACION_1:
        raise Conflicto("DEVOLUCION_NO_POR_APROBAR", "Esta devolución ya no espera la segunda aprobación.")
    if dev.retenida_en is not None:
        raise Conflicto("DEVOLUCION_RETENIDA", "La devolución está retenida.")
    if actor.id in (dev.pedida_por, dev.aprobacion1_por):
        raise comun.misma_persona(
            "La segunda aprobación la da una persona distinta de quien pidió y de quien dio la primera."
        )
    dev.aprobado_por, dev.aprobado_en = actor.id, reloj.ahora()
    _asentar_aprobacion(db, dev)
    _ordenar(db, dev, actor)
    return {"devolucion": dev.codigo, "estado": dev.estado}


def _cuenta_origen(db: Session, dev: Devolucion) -> str | None:
    """De qué cuenta sale el dinero al aprobar (None si `pagos` ya lo dejó en «devoluciones por pagar»)."""
    if dev.tipo in (T.PAGO_SIN_BOLETO, T.PAGO_PREVIO_RIFADOR):
        return None
    if dev.tipo == T.COBRO_DUPLICADO:
        return libro.POR_IDENTIFICAR
    liquidada = (
        dev.rifa_id is not None
        and db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == dev.rifa_id)) is not None
    )
    return libro.RIFADOR_POR_PAGAR if liquidada else libro.CUSTODIA


def _asentar_aprobacion(db: Session, dev: Devolucion) -> None:
    origen = _cuenta_origen(db, dev)
    if origen is None:
        return
    libro.asentar_una_vez(
        db,
        f"devolucion:{dev.codigo}:aprobada",
        f"Devolución {dev.codigo} aprobada ({dev.tipo})",
        [(origen, dev.valor, 0), (libro.DEVOLUCIONES_POR_PAGAR, 0, dev.valor)],
        rifa_id=dev.rifa_id,
    )
    if origen == libro.RIFADOR_POR_PAGAR and dev.rifa_id:
        from app.modulos.dinero_entrega import desembolsos

        rifa = db.get(Rifa, dev.rifa_id)
        if rifa is not None:
            desembolsos.descontar(
                db, rifa, f"devolucion:{dev.codigo}", dev.valor, f"Devolución {dev.codigo} a compradores"
            )


def _ordenar(db: Session, dev: Devolucion, actor: Any) -> None:
    for dest in db.scalars(
        select(DestinatarioDevolucion).where(
            DestinatarioDevolucion.devolucion_id == dev.id,
            DestinatarioDevolucion.estado.in_([EstadoDestinatario.PENDIENTE, EstadoDestinatario.FALLIDA]),
        )
    ):
        pago = db.get(Pago, dest.pago_id) if dest.pago_id else None
        dest.referencia_pasarela = f"DV-{uuid.uuid4().hex[:12].upper()}"
        pasarela().devolver(OrdenDevolucion(dest.referencia_pasarela, pago.referencia if pago else None, dest.valor))
        dest.estado = EstadoDestinatario.EN_PAGO
        dest.motivo_fallo = None
    _cambiar(db, dev, V.EN_PAGO, actor)


def reintentar(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    dev = _obtener(db, codigo, bloquear=True)
    if dev.estado != V.FALLIDA:
        raise Conflicto("DEVOLUCION_NO_FALLIDA", "Solo se reintenta una devolución que falló en la pasarela.")
    _ordenar(db, dev, actor)
    db.commit()
    return detalle(db, codigo, actor)


def retener(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle_m: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    dev = _obtener(db, codigo, bloquear=True)
    if dev.estado not in (V.POR_APROBAR, V.APROBACION_1) or dev.retenida_en is not None:
        raise Conflicto("DEVOLUCION_NO_RETENIBLE", "Solo se retiene una devolución que espera aprobación.")
    codigo_m, texto = comun.validar_motivo(db, "retener_devolucion", motivo_codigo, detalle_m)
    dev.retenida_en, dev.retenida_por, dev.retencion_motivo_codigo, dev.retencion_detalle = (
        reloj.ahora(),
        actor.id,
        codigo_m,
        texto,
    )
    auditoria.registrar(db, "devolucion.retenida", "devolucion", dev.codigo, actor, {"motivo": codigo_m})
    db.commit()
    return detalle(db, codigo, actor)


def liberar(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    dev = _obtener(db, codigo, bloquear=True)
    if dev.retenida_en is None:
        raise Conflicto("DEVOLUCION_NO_RETENIDA", "La devolución no está retenida.")
    dev.retenida_en = dev.retenida_por = dev.retencion_motivo_codigo = dev.retencion_detalle = None
    auditoria.registrar(db, "devolucion.liberada", "devolucion", dev.codigo, actor, {})
    db.commit()
    return detalle(db, codigo, actor)


# ---- Aviso de la pasarela -------------------------------------------------------------------------


def aplicar_aviso(db: Session, aviso: dict[str, Any]) -> str:
    referencia = str(aviso.get("referencia") or "")
    dest = db.scalar(
        select(DestinatarioDevolucion).where(DestinatarioDevolucion.referencia_pasarela == referencia).with_for_update()
    )
    if dest is None:
        raise NoEncontrado("No encontramos esa devolución en la pasarela.", "DEVOLUCION_NO_ENCONTRADA")
    if dest.estado != EstadoDestinatario.EN_PAGO:
        return "sin_cambios"
    dev = db.scalar(select(Devolucion).where(Devolucion.id == dest.devolucion_id).with_for_update())
    assert dev is not None
    resultado = aviso.get("resultado")
    if resultado == "hecha":
        dest.estado, dest.devuelta_en = EstadoDestinatario.DEVUELTA, reloj.ahora()
        libro.asentar_una_vez(
            db,
            f"devolucion:{dest.id}:pagada",
            f"Devolución {dev.codigo} pagada ({dest.referencia_pasarela})",
            [(libro.DEVOLUCIONES_POR_PAGAR, dest.valor, 0), (libro.BANCO, 0, dest.valor)],
            rifa_id=dev.rifa_id,
            pago_id=dest.pago_id,
        )
        _cerrar_pago(db, dest)
        _anular_boleto(db, dest, dev)
        efecto = "devolucion_pagada"
    elif resultado == "fallida":
        dest.estado, dest.motivo_fallo = (
            EstadoDestinatario.FALLIDA,
            str(aviso.get("motivo") or "La pasarela no pudo devolver.")[:300],
        )
        efecto = "devolucion_fallida"
    else:
        raise ErrorClover("AVISO_INVALIDO", "Resultado de devolución desconocido.", 400)
    db.flush()
    estados = set(
        db.scalars(select(DestinatarioDevolucion.estado).where(DestinatarioDevolucion.devolucion_id == dev.id))
    )
    if estados == {EstadoDestinatario.DEVUELTA}:
        dev.pagada_en = reloj.ahora()
        _cambiar(db, dev, V.DEVUELTA, None)
        eventos.publicar(db, "dinero.devolucion_pagada", {"devolucion": dev.codigo, "valor": dev.valor})
    elif EstadoDestinatario.FALLIDA in estados and EstadoDestinatario.EN_PAGO not in estados:
        _cambiar(db, dev, V.FALLIDA, None)
    return efecto


def _cerrar_pago(db: Session, dest: DestinatarioDevolucion) -> None:
    """POR_DEVOLVER → DEVUELTO en `pagos` (pedido a la integradora: `pagos.marcar_devuelto`)."""
    pago = db.get(Pago, dest.pago_id) if dest.pago_id else None
    marcar = getattr(pagos, "marcar_devuelto", None)
    if pago is not None and pago.estado == EstadoPago.POR_DEVOLVER and marcar is not None:
        marcar(db, pago, None)


def _anular_boleto(db: Session, dest: DestinatarioDevolucion, dev: Devolucion) -> None:
    """Boleto devuelto → anulado (pedido a la integradora: `boletos.servicio.anular_boleto`)."""
    if dest.boleto_id is None:
        return
    from app.modulos.boletos import servicio as boletos

    anular = getattr(boletos, "anular_boleto", None)
    if anular is not None:
        anular(db, dest.boleto_id, f"Devolución {dev.codigo}", None)


# ---- Vistas ----------------------------------------------------------------------------------------


def estado_panel(dev: Devolucion) -> str:
    if dev.retenida_en is not None:
        return "retenida"
    return str(dev.estado)


def fila(db: Session, dev: Devolucion) -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import _rifa_breve

    rifa = db.get(Rifa, dev.rifa_id) if dev.rifa_id else None
    dests = db.scalars(select(DestinatarioDevolucion).where(DestinatarioDevolucion.devolucion_id == dev.id)).all()
    return {
        "id": dev.codigo,
        "tipo": dev.tipo,
        "rifa": _rifa_breve(db, rifa) if rifa else None,
        "estado": estado_panel(dev),
        "estado_interno": dev.estado,
        "valor": dev.valor,
        "valor_texto": formato_pesos(dev.valor),
        "destinatarios": len(dests),
        "primer_destinatario": comun.usuario_breve(db, dests[0].usuario_id) if dests else None,
        "vence": iso(dev.vence),
        "pagada": iso(dev.pagada_en),
    }


def detalle(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    dev = _obtener(db, codigo)
    dests = db.scalars(select(DestinatarioDevolucion).where(DestinatarioDevolucion.devolucion_id == dev.id)).all()
    solo = permisos.es_solo_lectura(lector)
    tiene = permisos.puede(db, lector, "finanzas.devolver")

    def accion(ok: bool, razon: dict[str, Any]) -> Any:
        if solo:
            return comun.bloqueo("solo_lectura")
        if not tiene:
            return comun.bloqueo("sin_permiso")
        return True if ok else razon

    if dev.estado not in (V.POR_APROBAR, V.APROBACION_1) or dev.retenida_en:
        aprobar_ok: tuple[bool, dict[str, Any]] = (False, comun.bloqueo("estado"))
    elif lector.id == dev.pedida_por:
        aprobar_ok = (False, comun.bloqueo("pidio_la_devolucion"))
    elif dev.estado == V.APROBACION_1 and lector.id == dev.aprobacion1_por:
        aprobar_ok = (False, comun.bloqueo("ya_aprobaste", cuando=iso(dev.aprobacion1_en)))
    else:
        aprobar_ok = (True, {})
    ap = db.get(Aprobacion, dev.aprobacion_id) if dev.aprobacion_id else None
    rifa = db.get(Rifa, dev.rifa_id) if dev.rifa_id else None
    salida = {
        **fila(db, dev),
        "lista": [
            {
                "usuario": comun.usuario_breve(db, d.usuario_id),
                "boleto": _numero_boleto(db, d.boleto_id),
                "valor": d.valor,
                "estado": d.estado,
                "devuelta_en": iso(d.devuelta_en),
                "motivo_fallo": d.motivo_fallo,
            }
            for d in dests
        ],
        "boletos": sum(1 for d in dests if d.boleto_id),
        "precio": rifa.precio_boleto if rifa else None,
        "comision": dev.comision,
        "texto": "Se devuelve a cada comprador el valor completo que pagó, al mismo medio de pago."
        + (" Clover no cobra comisión en una rifa suspendida." if dev.tipo == T.COMPRADORES_RIFA else ""),
        "motivo": {
            "codigo": dev.motivo_codigo,
            "texto": comun.texto_motivo(db, "devolucion", dev.motivo_codigo),
            "detalle": dev.motivo_detalle,
        },
        "contexto": dev.contexto,
        "pidio": {"actor": comun.persona(db, dev.pedida_por) or {"tipo": "sistema"}, "cuando": iso(dev.pedida_en)},
        "doble": {
            "accion": "devolver_dinero",
            "aprobacion": ap.codigo if ap else None,
            "primera": {"quien": comun.persona(db, dev.aprobacion1_por), "cuando": iso(dev.aprobacion1_en)},
            "segunda": {"quien": comun.persona(db, dev.aprobado_por), "cuando": iso(dev.aprobado_en)}
            if dev.aprobado_por
            else None,
        }
        if dev.aprobacion1_por
        else None,
        "retencion": {
            "motivo": {"codigo": dev.retencion_motivo_codigo, "detalle": dev.retencion_detalle},
            "quien": comun.persona(db, dev.retenida_por),
            "cuando": iso(dev.retenida_en),
        }
        if dev.retenida_en
        else None,
        "caso": dev.caso,
        "partida": _codigo_partida(db, dev.partida_id),
        "acciones": {
            "aprobar": accion(*aprobar_ok),
            "retener": accion(
                dev.estado in (V.POR_APROBAR, V.APROBACION_1) and dev.retenida_en is None, comun.bloqueo("estado")
            ),
            "reintentar": accion(dev.estado == V.FALLIDA, comun.bloqueo("estado")),
        },
    }
    db.commit()
    return salida


def _numero_boleto(db: Session, boleto_id: uuid.UUID | None) -> int | None:
    b = db.get(Boleto, boleto_id) if boleto_id else None
    return b.numero if b else None


def _codigo_partida(db: Session, partida_id: uuid.UUID | None) -> str | None:
    p = db.get(Partida, partida_id) if partida_id else None
    return p.codigo if p else None


def listar(db: Session, pag: Paginacion, estado: str | None = None, q: str | None = None) -> dict[str, Any]:
    filas = db.scalars(select(Devolucion).order_by(Devolucion.pedida_en.desc())).all()
    salida = []
    for dev in filas:
        _sincronizar(db, dev)
        if estado == "abiertas" and dev.estado in (V.DEVUELTA,):
            continue
        if estado and estado not in ("abiertas", "todas") and estado_panel(dev) != estado:
            continue
        if q and q.upper() not in dev.codigo:
            rifa = db.get(Rifa, dev.rifa_id) if dev.rifa_id else None
            if not rifa or q.upper() not in rifa.codigo:
                continue
        salida.append(dev)
    total = len(salida)
    pagina = [fila(db, d) for d in salida[pag.desde : pag.desde + pag.por_pagina]]
    db.commit()
    return {"filas": pagina, "total": total}
