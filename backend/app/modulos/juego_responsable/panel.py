"""Juego responsable en el panel (Cumplimiento y Superadministrador). Nadie del equipo quita ni acorta nada desde aquí.

Las listas llevan el código del usuario, nunca su nombre ni su cédula. Los datos se abren con motivo y queda quién."""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import confirmaciones
from app.modulos.acceso.modelos import Proposito, TipoDocumento, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import motivos
from app.modulos.internacional.modelos import Pais
from app.modulos.juego_responsable import comun, servicio, trabajos, vistas
from app.modulos.juego_responsable.modelos import (
    VIGENTES,
    Autoexclusion,
    CambioLimite,
    CompraFrenada,
    ConsultaDatos,
    EstadoCambio,
    EstadoExclusion,
    EstadoIntento,
    EstadoPedido,
    IntentoCuenta,
    LimiteGasto,
    Origen,
    Pausa,
    PedidoExclusion,
    Periodo,
    Plazo,
)
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifas.modelos import Rifa

Json = dict[str, Any]
iso = comun.iso
POR_DECIDIR = (EstadoIntento.POR_REVISAR, EstadoIntento.VERIFICACION_PEDIDA)
_ORIGEN = {
    Origen.APP: "La activó en la app",
    Origen.WEB: "La activó en la web",
    Origen.ASISTENTE: "La activó con el Asistente",
    Origen.SOPORTE: "La aplicó soporte, a pedido",
    Origen.SISTEMA: "La aplicó el sistema",
}


def _codigo(db: Session, usuario_id: uuid.UUID | None) -> str | None:
    return db.scalar(select(Usuario.codigo).where(Usuario.id == usuario_id)) if usuario_id else None


def _quien(db: Session, usuario_id: uuid.UUID | None) -> str | None:
    """La persona del equipo."""
    u = db.get(Usuario, usuario_id) if usuario_id else None
    return (u.usuario_panel or u.codigo) if u else None


def _contar(db: Session, modelo: Any, *condiciones: Any) -> int:
    return int(db.scalar(select(func.count()).select_from(modelo).where(*condiciones)) or 0)


def _abierto(db: Session, pago: Pago) -> Json | None:
    from app.modulos.dinero_entrega.modelos import Devolucion

    d = db.scalar(select(Devolucion).where(Devolucion.clave == f"pago:{pago.referencia}"))
    return {"codigo": d.codigo, "estado": d.estado, "pedida_en": iso(d.pedida_en)} if d else None


# ---- resumen -----------------------------------------------------------------------------------------------------


def resumen(db: Session) -> Json:
    ahora = reloj.ahora()
    mes = comun.medianoche(comun.inicio_de(Periodo.MES))
    activo = LimiteGasto.quitado_en.is_(None)
    vigente = Autoexclusion.estado.in_(VIGENTES)
    con_limite = select(LimiteGasto.usuario_id).where(activo).distinct()
    compraron = select(Boleto.titular_id).where(Boleto.emitido_en >= mes).distinct()
    total_mes = _contar(db, compraron.subquery())
    con_limite_mes = _contar(db, compraron.where(Boleto.titular_id.in_(con_limite)).subquery())
    por_plazo = dict(
        db.execute(select(Autoexclusion.plazo, func.count()).where(vigente).group_by(Autoexclusion.plazo)).all()
    )
    por_periodo = dict(
        db.execute(
            select(LimiteGasto.periodo, func.count(LimiteGasto.usuario_id.distinct()))
            .where(activo)
            .group_by(LimiteGasto.periodo)
        ).all()
    )
    frenadas = dict(
        db.execute(
            select(CompraFrenada.motivo, func.count())
            .where(CompraFrenada.creada_en >= mes)
            .group_by(CompraFrenada.motivo)
        ).all()
    )
    return {
        "mes": f"{mes.astimezone(reloj.ZONA_NEGOCIO):%Y-%m}",
        "con_limite": _contar(db, con_limite.subquery()),
        "con_limite_porcentaje": con_limite_mes * 100 // total_mes if total_mes else 0,
        "en_pausa": _contar(db, select(Pausa.usuario_id).where(Pausa.fin > ahora).distinct().subquery()),
        "pausas_mes": _contar(db, Pausa, Pausa.inicio >= mes),
        "autoexclusiones": _contar(db, Autoexclusion, vigente),
        "autoexclusiones_mes": _contar(db, Autoexclusion, vigente, Autoexclusion.inicio >= mes),
        "frenadas": frenadas.get("limite", 0),
        "frenadas_por_motivo": frenadas,
        "limites_por_periodo": [{"periodo": p.value, "personas": por_periodo.get(p.value, 0)} for p in Periodo],
        "por_plazo": [
            {"plazo": p.value, "nombre": comun.NOMBRE_PLAZO[p], "personas": por_plazo.get(p.value, 0)} for p in Plazo
        ],
        "por_soporte": _contar(db, Autoexclusion, vigente, Autoexclusion.origen == Origen.SOPORTE),
        "conteos": {
            "autoexclusiones": _contar(db, Autoexclusion, vigente),
            "devoluciones": _contar(db, _tarde().where(Pago.estado == EstadoPago.POR_DEVOLVER).subquery()),
            "intentos": _contar(db, IntentoCuenta, IntentoCuenta.estado.in_(POR_DECIDIR)),
            "regresos": _contar(db, Autoexclusion, Autoexclusion.estado == EstadoExclusion.VOLVIENDO),
            "pedidos": _contar(db, PedidoExclusion, PedidoExclusion.estado == EstadoPedido.ABIERTO),
        },
        "pendientes": _pendientes(db),
    }


def _pendientes(db: Session) -> list[Json]:
    filas: list[Json] = []
    for pago in db.scalars(_tarde().where(Pago.estado == EstadoPago.POR_DEVOLVER).limit(10)):
        filas.append(
            {
                "tipo": "devolucion",
                "id": pago.referencia,
                "titulo": "Compra que entró tarde",
                "detalle": "La pasarela cobró después de la autoexclusión",
                "usuario": _codigo(db, pago.pagador_id),
                "desde": iso(pago.resuelto_en),
                "vence": None,
            }
        )
    for p in db.scalars(
        select(PedidoExclusion).where(PedidoExclusion.estado == EstadoPedido.ABIERTO).order_by(PedidoExclusion.vence_en)
    ):
        filas.append(
            {
                "tipo": "pedido",
                "id": str(p.id),
                "titulo": "Pide autoexclusión por " + {"telefono": "teléfono"}.get(p.canal, p.canal),
                "detalle": "Falta comprobar que es la persona",
                "usuario": _codigo(db, p.usuario_id),
                "desde": iso(p.recibido_en),
                "vence": iso(p.vence_en),
            }
        )
    for i in db.scalars(
        select(IntentoCuenta).where(IntentoCuenta.estado.in_(POR_DECIDIR)).order_by(IntentoCuenta.creado_en)
    ):
        filas.append(
            {
                "tipo": "intento",
                "id": str(i.id),
                "titulo": "Mismo celular en otra cuenta",
                "detalle": "Puede ser otra persona de la casa",
                "usuario": _codigo(db, i.cuenta_id),
                "desde": iso(i.creado_en),
                "vence": iso(i.vence_en),
            }
        )
    return filas


# ---- autoexclusiones ---------------------------------------------------------------------------------------------


def _fila(db: Session, ex: Autoexclusion) -> Json:
    return {
        "codigo": ex.codigo,
        "usuario": _codigo(db, ex.usuario_id),
        "origen": ex.origen,
        "origen_texto": _ORIGEN[Origen(ex.origen)],
        "estado": ex.estado,
        "aplicada_por": _quien(db, ex.aplicada_por),
        **{
            k: v
            for k, v in (vistas.autoexclusion(ex) or {}).items()
            if k not in ("codigo", "puede_pedir_volver", "constancia")
        },
        "terminada_en": iso(ex.terminada_en),
    }


def lista(db: Session, pag: Paginacion, segmento: str, q: str | None) -> Json:
    cuales = {
        "activas": Autoexclusion.estado.in_(VIGENTES),
        "regresos": Autoexclusion.estado == EstadoExclusion.VOLVIENDO,
        "terminadas": Autoexclusion.estado == EstadoExclusion.TERMINADA,
    }[segmento]
    consulta = select(Autoexclusion).where(cuales)
    if q and (texto := q.strip().upper()):
        paises = db.scalars(select(Pais.codigo)).all()
        huellas = [comun.huella_documento(p, t.value, texto) for p in paises for t in TipoDocumento]
        consulta = consulta.where(
            or_(
                Autoexclusion.codigo == texto,
                Autoexclusion.documento_huella.in_(huellas),
                Autoexclusion.usuario_id.in_(select(Usuario.id).where(Usuario.codigo.contains(texto, autoescape=True))),
            )
        )
    orden = Autoexclusion.regreso_desde if segmento == "regresos" else Autoexclusion.inicio.desc()
    total = _contar(db, consulta.subquery())
    filas = db.scalars(consulta.order_by(orden, Autoexclusion.codigo).offset(pag.desde).limit(pag.por_pagina))
    return pag.armar([_fila(db, x) for x in filas], total).model_dump()


def _exigir(db: Session, codigo: str) -> Autoexclusion:
    ex = db.scalar(select(Autoexclusion).where(Autoexclusion.codigo == codigo.upper()))
    if ex is None:
        raise NoEncontrado("No encontramos esa autoexclusión.", "AUTOEXCLUSION_NO_ENCONTRADA")
    return ex


def _tapado(texto: str | None) -> str | None:
    return " ".join(p[0] + "•" * max(2, len(p) - 1) for p in texto.split()) if texto else None


def detalle(db: Session, codigo: str) -> Json:
    ex = _exigir(db, codigo)
    u = db.get(Usuario, ex.usuario_id)
    assert u is not None
    tarde = db.scalar(_tarde().where(Pago.pagador_id == u.id, Autoexclusion.id == ex.id).limit(1))
    return {
        **_fila(db, ex),
        "datos": {
            "nombre": _tapado(f"{u.nombres or ''} {u.apellidos or ''}".strip()),
            "documento": f"•••• {ex.documento_final}" if ex.documento_final else None,
            "correo": confirmaciones.tapar(u.correo) if u.correo else None,
            "celular": confirmaciones.tapar(u.celular) if u.celular else None,
        },
        "reservas_liberadas": ex.reservas_liberadas,
        "cobro_tarde": _cobro(db, tarde) if tarde else None,
        "en_pie": _en_pie(db, u.id),
        "historia": _historia(db, u.id),
        "consultas": [
            {
                "quien": _quien(db, c.actor_id),
                "motivo": c.explicacion,
                "cuando": iso(c.visto_en),
            }
            for c in db.scalars(
                select(ConsultaDatos)
                .where(ConsultaDatos.autoexclusion_id == ex.id)
                .order_by(ConsultaDatos.visto_en.desc())
            )
        ],
    }


def _en_pie(db: Session, usuario_id: uuid.UUID) -> Json:
    mios = Boleto.titular_id == usuario_id
    return {
        "por_sortear": _contar(db, Boleto, mios, Boleto.estado == EstadoBoleto.VIGENTE),
        "premios": _contar(db, Boleto, mios, Boleto.estado == EstadoBoleto.GANADOR),
    }


def _historia(db: Session, usuario_id: uuid.UUID) -> list[Json]:
    from app.core.dinero import formato_pesos

    filas: list[tuple[datetime, str]] = []
    for ex in db.scalars(select(Autoexclusion).where(Autoexclusion.usuario_id == usuario_id)):
        plazo = comun.NOMBRE_PLAZO[Plazo(ex.plazo)]
        filas.append((ex.inicio, f"activó la autoexclusión ({plazo})"))
        if ex.regreso_pedido_en:
            filas.append((ex.regreso_pedido_en, "pidió volver"))
        if ex.terminada_en:
            filas.append((ex.terminada_en, "confirmó que volvía"))
    for p in db.scalars(select(Pausa).where(Pausa.usuario_id == usuario_id)):
        filas.append((p.inicio, f"tomó una pausa hasta el {comun.dia_y_hora(p.fin)}"))
    cambios = db.execute(
        select(CambioLimite, LimiteGasto)
        .join(LimiteGasto, LimiteGasto.id == CambioLimite.limite_id)
        .where(CambioLimite.usuario_id == usuario_id, CambioLimite.estado == EstadoCambio.APLICADO)
    )
    for c, x in cambios:
        nombre = comun.NOMBRE_PERIODO[Periodo(x.periodo)]
        if c.valor_nuevo is None:
            que = f"quitó su límite por {nombre}"
        else:
            verbo = "puso" if c.valor_anterior is None else "dejó"
            que = f"{verbo} su límite en {formato_pesos(c.valor_nuevo, x.moneda)} por {nombre}"
        filas.append((c.resuelto_en or c.pedido_en, que))
    filas.sort(key=lambda f: f[0], reverse=True)
    return [{"cuando": iso(f), "que": que} for f, que in filas[:50]]


def ver_datos(db: Session, actor: Usuario, codigo: str, motivo: str, explicacion: str) -> Json:
    ex = _exigir(db, codigo)
    m = motivos.validar(db, "ver_datos_autoexclusion", motivo, explicacion)
    ahora = reloj.ahora()
    hasta = ahora + timedelta(minutes=int(comun.parametro(db, "juego_ver_datos_minutos")))
    db.add(
        ConsultaDatos(
            autoexclusion_id=ex.id,
            actor_id=actor.id,
            motivo_codigo=m.codigo,
            explicacion=explicacion.strip(),
            visto_en=ahora,
            hasta=hasta,
        )
    )
    auditoria.registrar(db, "autoexclusion.datos_vistos", "autoexclusion", ex.codigo, actor, {"motivo": m.codigo})
    u = db.get(Usuario, ex.usuario_id)
    assert u is not None
    db.commit()
    return {
        "nombre": f"{u.nombres or ''} {u.apellidos or ''}".strip() or None,
        "tipo_documento": u.tipo_documento,
        "documento": u.numero_documento,
        "correo": u.correo,
        "celular": u.celular,
        "hasta": iso(hasta),
    }


# ---- pedidos hechos a soporte ------------------------------------------------------------------------------------


def _pedido(db: Session, p: PedidoExclusion) -> Json:
    u = db.get(Usuario, p.usuario_id)
    assert u is not None
    ex = servicio.autoexclusion_de(db, u)
    pausa = servicio.pausa_de(db, u.id)
    return {
        "id": str(p.id),
        "usuario": u.codigo,
        "estado": p.estado,
        "canal": p.canal,
        "mensaje": p.mensaje,
        "desde_la_cuenta": p.desde_la_cuenta,
        "codigo_confirmado_en": iso(p.codigo_confirmado_en),
        "recibido_por": _quien(db, p.recibido_por),
        "recibido_en": iso(p.recibido_en),
        "vence_en": iso(p.vence_en),
        "resuelto_por": _quien(db, p.resuelto_por),
        "resuelto_en": iso(p.resuelto_en),
        "nota": p.nota,
        "pausa_hasta": iso(pausa.fin) if pausa else None,
        "autoexclusion": ex.codigo if ex else None,
        "autoexclusion_hasta": iso(ex.fin) if ex else None,
        "plazos": [
            {"plazo": x.value, "nombre": comun.NOMBRE_PLAZO[x], "hasta": iso(servicio.fechas_del_plazo(db, x)[0])}
            for x in Plazo
        ],
    }


def pedidos(db: Session, pag: Paginacion, abiertos: bool) -> Json:
    q = select(PedidoExclusion).where((PedidoExclusion.estado == EstadoPedido.ABIERTO).is_(abiertos))
    total = _contar(db, q.subquery())
    filas = db.scalars(q.order_by(PedidoExclusion.recibido_en.desc()).offset(pag.desde).limit(pag.por_pagina))
    return pag.armar([_pedido(db, p) for p in filas], total).model_dump()


def _buscar(db: Session, texto: str) -> Usuario:
    t = texto.strip()
    encontrados = list(
        db.scalars(
            select(Usuario)
            .where(
                or_(
                    Usuario.codigo == t.upper(),
                    func.lower(Usuario.correo) == t.lower(),
                    Usuario.celular.in_((t, f"+57{t}")),
                    Usuario.numero_documento == t.replace(".", ""),
                ),
                Usuario.eliminado_en.is_(None),
                Usuario.usuario_panel.is_(None),
            )
            .limit(2)
        )
    )
    if len(encontrados) != 1:
        raise NoEncontrado(
            "No encontramos una sola cuenta con ese dato. Prueba con el código.", "USUARIO_NO_ENCONTRADO"
        )
    return encontrados[0]


def anotar_pedido(db: Session, actor: Usuario, quien: str, canal: str, mensaje: str, desde_la_cuenta: bool) -> Json:
    u = _buscar(db, quien)
    servicio.tomar_turno(db, u.id)
    abierto = db.scalar(
        select(PedidoExclusion).where(
            PedidoExclusion.usuario_id == u.id, PedidoExclusion.estado == EstadoPedido.ABIERTO
        )
    )
    if abierto is not None:
        raise Conflicto(
            "PEDIDO_YA_ABIERTO", "Ya hay un pedido abierto de esa persona.", detalles={"id": str(abierto.id)}
        )
    ahora = reloj.ahora()
    cuanto = timedelta(days=int(comun.parametro(db, "juego_pausa_pedido_dias")))
    p = PedidoExclusion(
        usuario_id=u.id,
        canal=canal,
        mensaje=mensaje.strip(),
        desde_la_cuenta=desde_la_cuenta,
        recibido_por=actor.id,
        recibido_en=ahora,
        vence_en=ahora + cuanto,
    )
    db.add(p)
    if desde_la_cuenta:  # si no, cualquiera podría frenarle la compra a otra persona
        servicio.pausa_mientras_se_comprueba(db, u, Origen.SOPORTE, cuanto)
    db.flush()
    auditoria.registrar(db, "autoexclusion.pedido_anotado", "pedido_autoexclusion", p.id, actor, {"canal": canal})
    db.commit()
    return _pedido(db, p)


def _pedido_abierto(db: Session, pedido_id: uuid.UUID) -> tuple[PedidoExclusion, Usuario]:
    p = db.get(PedidoExclusion, pedido_id)
    if p is None:
        raise NoEncontrado("No encontramos ese pedido.", "PEDIDO_NO_ENCONTRADO")
    servicio.tomar_turno(db, p.usuario_id)
    db.refresh(p, with_for_update=True)
    if p.estado != EstadoPedido.ABIERTO:
        raise Conflicto("PEDIDO_CERRADO", "Ese pedido ya se cerró.")
    u = db.get(Usuario, p.usuario_id)
    assert u is not None
    return p, u


def codigo_pedido(db: Session, actor: Usuario, pedido_id: uuid.UUID, plazo: str) -> Json:
    p, u = _pedido_abierto(db, pedido_id)
    auditoria.registrar(db, "autoexclusion.codigo_pedido", "pedido_autoexclusion", p.id, actor, {"plazo": plazo})
    try:
        enviado = servicio.enviar_codigo(db, u, plazo, por_soporte=True)
    except ErrorClover as e:
        if e.codigo != "SIN_DESTINO_PARA_CODIGO":
            raise
        raise ErrorClover(e.codigo, "Esa persona no tiene un correo ni un celular confirmado.", 422) from e
    return {"destino": enviado["destino"], "canal": enviado["canal"], "vence_en": enviado["vence_en"]}


def aplicar_pedido(
    db: Session, actor: Usuario, pedido_id: uuid.UUID, plazo: str, codigo: str, explicacion: str
) -> Json:
    p, u = _pedido_abierto(db, pedido_id)
    confirmaciones.verificar(db, u, Proposito.AUTOEXCLUSION, servicio.ligado(plazo), codigo)
    ahora = reloj.ahora()
    ex = servicio.aplicar(db, u, plazo, Origen.SOPORTE, actor)
    p.codigo_confirmado_en = p.resuelto_en = ahora
    p.estado, p.resuelto_por, p.nota = EstadoPedido.APLICADO, actor.id, explicacion.strip()
    db.commit()
    return {**_pedido(db, p), "autoexclusion": ex.codigo}


def descartar_pedido(db: Session, actor: Usuario, pedido_id: uuid.UUID, nota: str) -> Json:
    p, _ = _pedido_abierto(db, pedido_id)
    p.estado, p.resuelto_por, p.resuelto_en, p.nota = EstadoPedido.DESCARTADO, actor.id, reloj.ahora(), nota.strip()
    auditoria.registrar(db, "autoexclusion.pedido_descartado", "pedido_autoexclusion", p.id, actor, {})
    db.commit()
    return _pedido(db, p)


# ---- cobros que llegaron tarde -----------------------------------------------------------------------------------


def _tarde() -> Any:
    return trabajos.cobros_tarde()


def _cobro(db: Session, pago: Pago) -> Json:
    rifa = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
    ex = db.scalar(
        select(Autoexclusion)
        .where(Autoexclusion.usuario_id == pago.pagador_id, Autoexclusion.inicio <= pago.resuelto_en)
        .order_by(Autoexclusion.inicio.desc())
        .limit(1)
    )
    return {
        "referencia": pago.referencia,
        "usuario": _codigo(db, pago.pagador_id),
        "autoexclusion": ex.codigo if ex else None,
        "rifa_codigo": rifa.codigo if rifa else None,
        "rifa": rifa.nombre_premio if rifa else None,
        "moneda": rifa.moneda if rifa else "COP",
        "fecha_sorteo": iso(rifa.fecha_sorteo) if rifa else None,
        "valor": pago.monto,
        "medio": pago.medio,
        "estado": pago.estado,
        "pagado_en": iso(pago.creado_en),
        "autoexclusion_en": iso(ex.inicio) if ex else None,
        "confirmado_en": iso(pago.resuelto_en),
        "devolucion": _abierto(db, pago),
    }


def devoluciones(db: Session, pag: Paginacion) -> Json:
    q = _tarde()
    total = _contar(db, q.subquery())
    por_devolver = (Pago.estado == EstadoPago.POR_DEVOLVER).desc()
    filas = db.scalars(q.order_by(por_devolver, Pago.resuelto_en.desc()).offset(pag.desde).limit(pag.por_pagina))
    return pag.armar([_cobro(db, p) for p in filas], total).model_dump()


# ---- otras cuentas -----------------------------------------------------------------------------------------------


def _intento_fila(db: Session, i: IntentoCuenta) -> Json:
    ex = db.get(Autoexclusion, i.autoexclusion_id)
    assert ex is not None
    return {
        "id": str(i.id),
        "coincide": i.coincide,
        "titulo": "Misma cédula, en el registro" if i.coincide == "documento" else "Mismo celular, otra cuenta",
        "estado": i.estado,
        "veces": i.veces,
        "usuario": _codigo(db, ex.usuario_id),
        "autoexclusion": ex.codigo,
        "creado_en": iso(i.creado_en),
        "vence_en": iso(i.vence_en) if i.estado in POR_DECIDIR else None,
    }


def intentos(db: Session, pag: Paginacion) -> Json:
    q = select(IntentoCuenta)
    primero = IntentoCuenta.estado.in_(POR_DECIDIR).desc()
    filas = db.scalars(q.order_by(primero, IntentoCuenta.creado_en.desc()).offset(pag.desde).limit(pag.por_pagina))
    return pag.armar([_intento_fila(db, i) for i in filas], _contar(db, IntentoCuenta)).model_dump()


def _cuenta(db: Session, usuario_id: uuid.UUID, desde: datetime) -> Json:
    u = db.get(Usuario, usuario_id)
    assert u is not None
    compras = db.execute(
        select(func.count(Boleto.pago_id.distinct()), func.coalesce(func.sum(Boleto.precio_pagado), 0)).where(
            Boleto.titular_id == u.id, Boleto.emitido_en >= desde
        )
    ).one()
    return {
        "usuario": u.codigo,
        "documento": f"•••• {u.numero_documento[-4:]}" if u.numero_documento else None,
        "correo": confirmaciones.tapar(u.correo) if u.correo else None,
        "celular": confirmaciones.tapar(u.celular) if u.celular else None,
        "creada_en": iso(u.creado_en),
        "compras": compras[0],
        "comprado": int(compras[1]),
    }


def intento(db: Session, intento_id: uuid.UUID) -> Json:
    i = db.get(IntentoCuenta, intento_id)
    if i is None:
        raise NoEncontrado("No encontramos ese caso.", "INTENTO_NO_ENCONTRADO")
    ex = db.get(Autoexclusion, i.autoexclusion_id)
    assert ex is not None
    confirmo = None
    if i.cuenta_id and i.verificacion_pedida_en:
        d = db.get(DatosJugador, i.cuenta_id)
        origen = ((d.origenes or {}).get("numero_documento") or {}).get("origen") if d else None
        if d is not None and d.confirmado_en > i.verificacion_pedida_en and origen == "documento":
            confirmo = d.confirmado_en
    return {
        **_intento_fila(db, i),
        "con_autoexclusion": _cuenta(db, ex.usuario_id, ex.inicio),
        "otra_cuenta": _cuenta(db, i.cuenta_id, ex.inicio) if i.cuenta_id else None,
        "verificacion_pedida_en": iso(i.verificacion_pedida_en),
        "documento_leido_en": iso(confirmo),
        "resuelto_por": _quien(db, i.resuelto_por),
        "resuelto_en": iso(i.resuelto_en),
        "nota": i.nota,
    }


def _intento_abierto(db: Session, intento_id: uuid.UUID, *estados: EstadoIntento) -> IntentoCuenta:
    i = db.scalar(select(IntentoCuenta).where(IntentoCuenta.id == intento_id).with_for_update())
    if i is None:
        raise NoEncontrado("No encontramos ese caso.", "INTENTO_NO_ENCONTRADO")
    if i.estado not in estados or i.cuenta_id is None:
        raise Conflicto("INTENTO_CERRADO", "Este caso ya no espera una decisión.")
    return i


def pedir_verificacion(db: Session, actor: Usuario, intento_id: uuid.UUID) -> Json:
    i = _intento_abierto(db, intento_id, EstadoIntento.POR_REVISAR)
    i.estado, i.verificacion_pedida_en = EstadoIntento.VERIFICACION_PEDIDA, reloj.ahora()
    auditoria.registrar(db, "autoexclusion.verificacion_pedida", "intento_cuenta", i.id, actor, {})
    # No dice nada de la otra cuenta ni de la autoexclusión.
    proveedores.obtener("avisos").avisar(
        db,
        i.cuenta_id,
        "confirmar_identidad",
        "Confirma tu identidad",
        "Necesitamos confirmar tu identidad antes de tu próxima compra. Toma menos de 2 minutos.",
        clave=f"identidad:{i.id}",
        enlace=("documento", {}),
    )
    db.commit()
    return intento(db, i.id)


def decidir_intento(db: Session, actor: Usuario, intento_id: uuid.UUID, decision: str, nota: str) -> Json:
    i = _intento_abierto(db, intento_id, *POR_DECIDIR)
    if decision == EstadoIntento.MISMA_PERSONA and i.estado != EstadoIntento.VERIFICACION_PEDIDA:
        raise ErrorClover("FALTA_VERIFICAR", "Primero pídele que confirme quién es.", 409)
    i.estado, i.resuelto_por, i.resuelto_en, i.nota = decision, actor.id, reloj.ahora(), nota.strip()
    if decision == EstadoIntento.MISMA_PERSONA:
        assert i.cuenta_id is not None
        servicio.tomar_turno(db, i.cuenta_id)
        servicio.soltar_reservas(db, i.cuenta_id, tambien_pagando=True)
    auditoria.registrar(db, "autoexclusion.cuenta_revisada", "intento_cuenta", i.id, actor, {"decision": decision})
    db.commit()
    return intento(db, i.id)


# ---- informe -----------------------------------------------------------------------------------------------------


def filas_informe(db: Session, pais: Pais, desde: datetime, hasta: datetime) -> list[Json]:
    """Un renglón por mes de un país, solo totales: sin nombres, códigos ni cédulas. El dinero, en su moneda."""
    suyas = select(Usuario.id).where(Usuario.pais == pais.codigo)
    filas = []
    inicio = comun.inicio_de(Periodo.MES, desde)
    while comun.medianoche(inicio) < hasta:
        a, siguiente = comun.medianoche(inicio), comun.siguiente(Periodo.MES, inicio)
        b = comun.medianoche(siguiente)

        def entre(columna: Any, a: datetime = a, b: datetime = b) -> tuple[Any, Any]:
            return columna >= a, columna < b

        frenado = db.execute(
            select(func.count(), func.coalesce(func.sum(CompraFrenada.monto), 0)).where(
                *entre(CompraFrenada.creada_en),
                CompraFrenada.usuario_id.in_(suyas),
                CompraFrenada.moneda == pais.moneda,
            )
        ).one()
        filas.append(
            {
                "mes": inicio,
                "limites": _contar(db, LimiteGasto, *entre(LimiteGasto.desde), LimiteGasto.usuario_id.in_(suyas)),
                "pausas": _contar(db, Pausa, *entre(Pausa.inicio), Pausa.usuario_id.in_(suyas)),
                "autoexclusiones": _contar(
                    db, Autoexclusion, *entre(Autoexclusion.inicio), Autoexclusion.pais == pais.codigo
                ),
                "a_pedido": _contar(
                    db,
                    Autoexclusion,
                    *entre(Autoexclusion.inicio),
                    Autoexclusion.origen == Origen.SOPORTE,
                    Autoexclusion.pais == pais.codigo,
                ),
                "regresos": _contar(
                    db, Autoexclusion, *entre(Autoexclusion.terminada_en), Autoexclusion.pais == pais.codigo
                ),
                "frenadas": int(frenado[0]),
                "frenado": int(frenado[1]),
                "cuentas": _contar(
                    db, IntentoCuenta, *entre(IntentoCuenta.creado_en), IntentoCuenta.cuenta_id.in_(suyas)
                ),
            }
        )
        inicio = siguiente
    return filas
