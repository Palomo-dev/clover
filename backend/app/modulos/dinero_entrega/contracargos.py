"""Contracargos (A7 «Contracargos»): el banco del comprador desconoce un cobro con tarjeta.

Llegan por aviso firmado de la pasarela (idempotente). Estados: por_responder → respondido → ganado | perdido;
por_responder → aceptado (Clover acepta y anula el boleto). Libro:
    recibido:  contracargos_en_disputa ← pasarela_por_cobrar
    ganado:    pasarela_por_cobrar ← contracargos_en_disputa
    aceptado o perdido: se carga al rifador si aún no se le pagó (custodia o rifador_por_pagar, y se descuenta del
              desembolso); si ya se le pagó, es pérdida de Clover (perdidas_contracargos).

Alcance: si el banco reclama toda la compra se anulan todos sus boletos; si reclama una parte y dice el número, ese
boleto; si no lo dice no se adivina: se le descuenta al rifador y queda para que una persona lo revise.
"""

import uuid
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, YaDecidido
from app.core.externos import OrdenRechazada
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.dinero_entrega import comun, devoluciones, libro
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    CONTRACARGOS_ABIERTOS,
    MAQUINA_CONTRACARGO,
    MAQUINA_RESPUESTA,
    AlcanceContracargo,
    Contracargo,
    Desembolso,
    DestinatarioDevolucion,
    Devolucion,
    EnvioRespuesta,
    EstadoContracargo,
    EstadoDesembolso,
    EstadoDevolucion,
)
from app.modulos.pagos import pasarela
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos.modelos import Liquidacion

C = EstadoContracargo
A = AlcanceContracargo
E = EnvioRespuesta
INTENTOS_PARA_AVISAR = 5
SIN_ENVIAR = "respuesta_sin_enviar"  # motivo para que la mire una persona
_POR_VUELTA = 50
EVIDENCIAS = ("boleto_nominativo", "identidad_verificada", "segundo_paso", "boleto_visto")

log = structlog.get_logger("clover.dinero")


def _cambiar(
    db: Session, cc: Contracargo, hacia: EstadoContracargo, actor: Any, datos: dict[str, Any] | None = None
) -> None:
    desde = cc.estado
    MAQUINA_CONTRACARGO.validar(desde, hacia)
    cc.estado = hacia
    auditoria.registrar(
        db,
        f"contracargo.{hacia}",
        "contracargo",
        cc.codigo,
        actor,
        {"desde": desde, "hacia": str(hacia), "valor": cc.valor, **(datos or {})},
    )
    db.flush()


def _marcar(db: Session, cc: Contracargo, revision: str) -> None:
    """Deja el contracargo para que lo mire una persona de Finanzas."""
    cc.revision = revision
    auditoria.registrar(db, "contracargo.por_revisar", "contracargo", cc.codigo, None, {"revision": revision})
    db.flush()


def _alcance(db: Session, pago: Pago, valor: int, numero: Any) -> tuple[AlcanceContracargo, Boleto | None]:
    """Qué reclamó el banco. Solo se señala un boleto si toda la compra es ese, o si el banco lo nombró y lo que reclama
    alcanza a cubrirlo."""
    boletos = _boletos_del_pago(db, pago.id)
    if valor == devoluciones.cobrado_de(pago):
        return A.PAGO, boletos[0] if len(boletos) == 1 else None
    nombrado = next((b for b in boletos if numero is not None and str(b.numero) == str(numero).strip()), None)
    if nombrado is None and numero is not None and str(numero).strip().isdigit():
        nombrado = next((b for b in boletos if b.numero == int(str(numero).strip())), None)
    if nombrado is not None and valor == nombrado.precio_pagado:
        return A.BOLETO, nombrado
    return A.PARCIAL, None


def _boletos_del_pago(db: Session, pago_id: uuid.UUID) -> list[Boleto]:
    return list(db.scalars(select(Boleto).where(Boleto.pago_id == pago_id).order_by(Boleto.numero)))


def _reclamados(db: Session, cc: Contracargo) -> list[Boleto]:
    """Los boletos que caen con este contracargo. Ninguno si el banco reclamó una parte sin decir cuál."""
    if cc.alcance == A.BOLETO:
        boleto = db.get(Boleto, cc.boleto_id) if cc.boleto_id else None
        return [boleto] if boleto else []
    return _boletos_del_pago(db, cc.pago_id) if cc.alcance == A.PAGO else []


def _de_su_pasarela(aviso: dict[str, Any]) -> list[Any]:
    """Dos pasarelas pueden numerar igual sus contracargos: cada una habla solo de los de sus pagos."""
    return [Pago.pasarela == aviso["pasarela"]] if aviso.get("pasarela") else []


def recibir(db: Session, aviso: dict[str, Any]) -> str:
    referencia = str(aviso.get("referencia_contracargo") or aviso.get("referencia") or "").strip()
    if not referencia:
        raise ErrorClover("AVISO_INVALIDO", "El contracargo no trae su referencia.", 400)
    ya = (
        select(Contracargo.id)
        .join(Pago, Pago.id == Contracargo.pago_id)
        .where(Contracargo.referencia_contracargo == referencia[:64], *_de_su_pasarela(aviso))
    )
    if db.scalar(ya) is not None:
        return "sin_cambios"
    pago = pagos.bloquear(db, str(aviso.get("pago_referencia") or ""))
    if db.scalar(ya) is not None:  # llegó otra vez mientras esperaba el candado del pago
        return "sin_cambios"
    if pago is None or pago.tipo != TipoPago.COMPRA_BOLETOS:
        raise NoEncontrado("No encontramos el pago de ese contracargo.", "PAGO_NO_ENCONTRADO")
    valor = int(aviso.get("monto") or devoluciones.cobrado_de(pago))
    if valor <= 0 or valor > devoluciones.cobrado_de(pago):
        raise ErrorClover("MONTO_INVALIDO", "El valor del contracargo no es válido.", 400)
    alcance, boleto = _alcance(db, pago, valor, aviso.get("numero"))
    ahora = reloj.ahora()
    cc = Contracargo(
        id=uuid.uuid4(),
        referencia_contracargo=referencia[:64],
        pago_id=pago.id,
        boleto_id=boleto.id if boleto else None,
        alcance=alcance,
        rifa_id=pago.rifa_id,
        usuario_id=pago.pagador_id,
        valor=valor,
        motivo_banco=str(aviso.get("motivo") or "El titular no reconoce la compra.")[:200],
        estado=C.POR_RESPONDER,
        recibido_en=ahora,
        vence=ahora + timedelta(days=int(comun.parametro(db, "contracargo_plazo_respuesta_dias"))),
    )
    db.add(cc)
    db.flush()
    db.refresh(cc)
    if devoluciones.al_llegar_contracargo(db, cc):
        _marcar(db, cc, "ya_devuelto")
    elif alcance == A.PARCIAL:
        _marcar(db, cc, "parcial_sin_numero")
    libro.asentar_una_vez(
        db,
        f"contracargo:{cc.referencia_contracargo}:recibido",
        f"Contracargo {cc.codigo} del pago {pago.referencia}",
        [(libro.CONTRACARGOS, valor, 0), (libro.PASARELA_POR_COBRAR, 0, valor)],
        rifa_id=pago.rifa_id,
        pago_id=pago.id,
    )
    auditoria.registrar(
        db, "contracargo.recibido", "contracargo", cc.codigo, None, {"pago": pago.referencia, "valor": valor}
    )
    rifa = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
    eventos.publicar(
        db,
        "dinero.contracargo_recibido",
        {"contracargo": cc.codigo, "rifa_codigo": rifa.codigo if rifa else None, "valor": valor},
    )
    return "contracargo_registrado"


def _exigir_escritura(db: Session, actor: Usuario) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, "finanzas.aprobar")


def _obtener(db: Session, codigo: str, bloquear: bool = False) -> Contracargo:
    q = select(Contracargo).where(Contracargo.codigo == codigo.upper())
    if bloquear:
        q = q.with_for_update()
    cc = db.scalar(q)
    if cc is None:
        raise NoEncontrado("No encontramos ese contracargo.", "CONTRACARGO_NO_ENCONTRADO")
    return cc


def _exigir_sin_decidir(db: Session, cc: Contracargo, hacia: EstadoContracargo) -> None:
    if not MAQUINA_CONTRACARGO.puede(cc.estado, hacia):
        por = cc.aceptado_por or cc.respondido_por
        quien = db.get(Usuario, por) if por else None
        raise YaDecidido(MAQUINA_CONTRACARGO.entidad, cc.estado, hacia, quien.nombre_publico if quien else None)


def responder(db: Session, actor: Usuario, codigo: str, evidencias: list[str]) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    cc = _obtener(db, codigo, bloquear=True)
    _exigir_sin_decidir(db, cc, C.RESPONDIDO)
    elegidas = [e for e in evidencias if e in EVIDENCIAS]
    if not elegidas or len(elegidas) != len(evidencias):
        raise ErrorClover(
            "EVIDENCIA_INVALIDA",
            "Elige al menos una evidencia de la lista.",
            422,
            detalles={"evidencias": list(EVIDENCIAS)},
        )
    disponibles = {e["codigo"] for e in _evidencias(db, cc) if e["disponible"]}
    faltan = [e for e in elegidas if e not in disponibles]
    if faltan:
        raise ErrorClover(
            "EVIDENCIA_NO_DISPONIBLE",
            "Esa evidencia no está disponible para este pago.",
            422,
            detalles={"faltan": faltan},
        )
    cc.respuesta_evidencias, cc.respondido_por, cc.respondido_en = elegidas, actor.id, reloj.ahora()
    sale = _llega_al_banco(db, cc)
    if sale:
        cc.respuesta_envio = E.POR_ENVIAR
    _cambiar(db, cc, C.RESPONDIDO, actor, {"evidencias": elegidas, "sale_al_banco": sale})
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = "Guardamos la respuesta con la evidencia. " + (
        "Sale hacia el banco en unos minutos. Queda en la bitácora."
        if sale
        else "Todavía no le llega al banco: falta conectar la pasarela de pagos. Queda en la bitácora."
    )
    return salida


# ---- Mandar la respuesta ------------------------------------------------------------------------------------------


def _llega_al_banco(db: Session, cc: Contracargo) -> bool:
    """Solo la pasarela que cobró puede entregársela al banco, y la simulada no le avisa a nadie."""
    pago = db.get(Pago, cc.pago_id)
    return pago is not None and pasarela.de(pago.pasarela).real


def enviar_respuestas(db: Session) -> int:
    """Trabajo: manda las respuestas guardadas. Igual que las órdenes de dinero, primero anota el intento y habla por
    red sin transacción abierta; repetirla no la entrega dos veces."""
    ahora = reloj.ahora()
    ids = db.scalars(
        select(Contracargo.id)
        .where(
            Contracargo.respuesta_envio == E.POR_ENVIAR,
            Contracargo.estado == C.RESPONDIDO,
            (Contracargo.respuesta_proximo_en.is_(None)) | (Contracargo.respuesta_proximo_en <= ahora),
        )
        .order_by(Contracargo.vence)
        .limit(_POR_VUELTA)
    ).all()
    db.commit()
    hechas = 0
    for id_ in ids:
        try:
            hechas += _enviar_respuesta(db, id_)
        except Exception:
            db.rollback()
            log.exception("respuesta_contracargo_fallida", contracargo=str(id_))
    return hechas


def _por_enviar(db: Session, id_: uuid.UUID) -> Contracargo | None:
    cc = db.scalar(
        select(Contracargo)
        .where(Contracargo.id == id_)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    return cc if cc is not None and cc.respuesta_envio == E.POR_ENVIAR else None


def _enviar_respuesta(db: Session, id_: uuid.UUID) -> bool:
    cc = _por_enviar(db, id_)
    if cc is None:
        db.commit()
        return False
    pago = db.get(Pago, cc.pago_id)
    assert pago is not None
    quien = pasarela.de(pago.pasarela)
    respuesta = pasarela.RespuestaContracargo(
        cc.referencia_contracargo, pago.referencia, pago.referencia_pasarela, cc.valor, _evidencia_elegida(db, cc)
    )
    cc.respuesta_intentos += 1
    cc.respuesta_proximo_en = reloj.ahora() + timedelta(minutes=min(2**cc.respuesta_intentos, 60))
    db.commit()
    referencia, hacia, error = None, None, None
    try:
        referencia, hacia = quien.responder_contracargo(respuesta), E.ENVIADA
    except OrdenRechazada as rechazo:
        hacia, error = E.RECHAZADA, rechazo.motivo
    except Exception as falla:  # no se sabe si le llegó: se repite la misma
        error = str(getattr(falla, "codigo", None) or type(falla).__name__)
    cc = _por_enviar(db, id_)
    if cc is None:
        db.commit()
        return False
    cc.respuesta_error = error[:200] if error else None
    if hacia is not None:
        MAQUINA_RESPUESTA.validar(cc.respuesta_envio, hacia)
        cc.respuesta_envio, cc.respuesta_referencia = hacia, referencia[:64] if referencia else None
        cc.respuesta_enviada_en = reloj.ahora() if hacia == E.ENVIADA else None
        auditoria.registrar(
            db, f"contracargo.respuesta_{hacia}", "contracargo", cc.codigo, None, {"intentos": cc.respuesta_intentos}
        )
    if hacia == E.ENVIADA and cc.revision == SIN_ENVIAR and cc.revisado_en is None:
        cc.revision = None
    elif hacia == E.RECHAZADA or (hacia is None and cc.respuesta_intentos == INTENTOS_PARA_AVISAR):
        log.warning("respuesta_contracargo_sin_enviar", contracargo=cc.codigo, rechazada=hacia is not None)
        if cc.revision is None or cc.revisado_en is not None:  # si ya hay algo por revisar, no se tapa
            cc.revisado_por = cc.revisado_en = cc.revisado_nota = None
            _marcar(db, cc, SIN_ENVIAR)
    db.commit()
    return hacia == E.ENVIADA


def _evidencia_elegida(db: Session, cc: Contracargo) -> list[dict[str, Any]]:
    """Lo que marcó quien respondió, con los datos de la compra. Sin documentos ni contactos de nadie."""
    boletos = _boletos_del_pago(db, cc.pago_id)
    pago = db.get(Pago, cc.pago_id)
    numeros = ", ".join(str(b.numero) for b in boletos)
    cuando = comun.fecha_txt(pago.resuelto_en) if pago else None
    compra = f"{'Boleto' if len(boletos) == 1 else 'Boletos'} {numeros}. Compra del {cuando}."
    elegidas = cc.respuesta_evidencias or []
    return [
        {"codigo": e["codigo"], "titulo": e["texto"], "detalle": compra if e["codigo"] == "boleto_nominativo" else None}
        for e in _evidencias(db, cc)
        if e["codigo"] in elegidas
    ]


def aceptar(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle_m: str | None
) -> dict[str, Any]:
    _exigir_escritura(db, actor)
    cc = _obtener(db, codigo, bloquear=True)
    _exigir_sin_decidir(db, cc, C.ACEPTADO)
    codigo_m, texto = comun.validar_motivo(db, "aceptar_contracargo", motivo_codigo, detalle_m)
    cc.aceptado_por, cc.aceptado_en, cc.aceptado_motivo_codigo, cc.aceptado_motivo_detalle = (
        actor.id,
        reloj.ahora(),
        codigo_m,
        texto,
    )
    _cambiar(db, cc, C.ACEPTADO, actor, {"motivo": codigo_m})
    _cargar_perdida(db, cc, actor)
    db.commit()
    salida = detalle(db, codigo, actor)
    salida["mensaje"] = f"Aceptaste el contracargo. {_que_paso(db, cc)} Queda en la bitácora."
    return salida


def _que_paso(db: Session, cc: Contracargo) -> str:
    n = len(_reclamados(db, cc))
    if n == 0:
        return "El banco no dijo cuál boleto era: ninguno se anula y queda para revisar."
    return "El boleto queda anulado." if n == 1 else f"Los {n} boletos de la compra quedan anulados."


def revisar(db: Session, actor: Usuario, codigo: str, nota: str) -> dict[str, Any]:
    """Una persona de Finanzas miró lo que el sistema dejó marcado. No mueve dinero."""
    _exigir_escritura(db, actor)
    cc = _obtener(db, codigo, bloquear=True)
    if cc.revision is None or cc.revisado_en is not None:
        raise Conflicto("NADA_POR_REVISAR", "Este contracargo no tiene nada pendiente de revisar.")
    cc.revisado_por, cc.revisado_en, cc.revisado_nota = actor.id, reloj.ahora(), nota.strip()
    auditoria.registrar(
        db, "contracargo.revisado", "contracargo", cc.codigo, actor, {"revision": cc.revision, "nota": nota.strip()}
    )
    db.commit()
    return detalle(db, codigo, actor)


def resolver(db: Session, aviso: dict[str, Any]) -> str:
    referencia = str(aviso.get("referencia_contracargo") or aviso.get("referencia") or "")
    suyo = select(Contracargo).join(Pago, Pago.id == Contracargo.pago_id)
    cc = db.scalar(
        suyo.where(Contracargo.referencia_contracargo == referencia, *_de_su_pasarela(aviso)).with_for_update(
            of=Contracargo
        )
    )
    if cc is None:
        raise NoEncontrado("No encontramos ese contracargo.", "CONTRACARGO_NO_ENCONTRADO")
    if cc.estado not in CONTRACARGOS_ABIERTOS:
        return "sin_cambios"
    resultado = aviso.get("resultado")
    cc.resuelto_en = reloj.ahora()
    if resultado == "ganado":
        if cc.estado != C.RESPONDIDO:
            raise Conflicto("CONTRACARGO_SIN_RESPUESTA", "Un contracargo sin respuesta no se puede ganar.")
        _cambiar(db, cc, C.GANADO, None)
        libro.asentar_una_vez(
            db,
            f"contracargo:{cc.referencia_contracargo}:ganado",
            f"Contracargo {cc.codigo} ganado",
            [(libro.PASARELA_POR_COBRAR, cc.valor, 0), (libro.CONTRACARGOS, 0, cc.valor)],
            rifa_id=cc.rifa_id,
            pago_id=cc.pago_id,
        )
        if not devoluciones.al_ganar_contracargo(db, cc):
            _marcar(db, cc, "devolucion_incompleta")
        return "contracargo_ganado"
    if resultado == "perdido":
        _cambiar(db, cc, C.PERDIDO, None)
        _cargar_perdida(db, cc, None)
        return "contracargo_perdido"
    raise ErrorClover("AVISO_INVALIDO", "Resultado de contracargo desconocido.", 400)


def _cargar_perdida(db: Session, cc: Contracargo, actor: Any) -> None:
    pago = devoluciones.bloquear_pagos(db, [cc.pago_id])[cc.pago_id]
    rifa = db.get(Rifa, cc.rifa_id) if cc.rifa_id else None
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == cc.rifa_id)) if cc.rifa_id else None
    liquidada = (
        cc.rifa_id is not None
        and db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == cc.rifa_id)) is not None
    )
    if d is not None and d.estado in (EstadoDesembolso.EN_TRANSFERENCIA, EstadoDesembolso.TRANSFERIDO):
        cuenta = libro.PERDIDAS_CONTRACARGOS
    elif liquidada:
        cuenta = libro.RIFADOR_POR_PAGAR
    else:
        cuenta = libro.CUSTODIA
    propio = cc.valor - _pagado_dos_veces(db, cc, pago)
    if propio == 0:
        cuenta = libro.PERDIDAS_CONTRACARGOS
    elif pago.estado == EstadoPago.POR_DEVOLVER:
        cuenta = libro.DEVOLUCIONES_POR_PAGAR  # nunca tuvo boleto: se le debía a la persona y se lo devolvió el banco
    cc.cargado_a, cc.valor_cargado = cuenta, propio
    libro.asentar_una_vez(
        db,
        f"contracargo:{cc.referencia_contracargo}:perdido",
        f"Contracargo {cc.codigo} {cc.estado}: lo asume {cuenta}",
        [
            (cuenta, propio, 0),
            (libro.PERDIDAS_CONTRACARGOS, cc.valor - propio, 0),
            (libro.CONTRACARGOS, 0, cc.valor),
        ],
        rifa_id=cc.rifa_id,
        pago_id=cc.pago_id,
    )
    if cuenta == libro.RIFADOR_POR_PAGAR and rifa is not None:
        from app.modulos.dinero_entrega import desembolsos

        desembolsos.descontar(db, rifa, f"contracargo:{cc.codigo}", propio, f"Contracargo {cc.codigo}")
    _anular_boletos(db, cc, actor)


def _pagado_dos_veces(db: Session, cc: Contracargo, pago: Pago) -> int:
    """La parte de un contracargo perdido que ya se le había devuelto a la persona, por una devolución o por otro
    contracargo del mismo pago. Ese dinero ya salió de la custodia (o del rifador): esta segunda salida la asume
    Clover."""
    devuelto = devoluciones.devuelto_de(db, [pago.id], solo_aprobado=True).get(pago.id, 0)
    otros = db.scalar(
        select(func.coalesce(func.sum(Contracargo.valor), 0)).where(
            Contracargo.pago_id == pago.id, Contracargo.id != cc.id, Contracargo.estado.in_([C.ACEPTADO, C.PERDIDO])
        )
    )
    sobra = cc.valor - max(0, devoluciones.cobrado_de(pago) - devuelto - int(otros or 0))
    if cc.alcance == A.BOLETO and cc.boleto_id is not None and _boleto_devuelto(db, cc.boleto_id):
        sobra = cc.valor
    return min(cc.valor, max(0, sobra))


def _boleto_devuelto(db: Session, boleto_id: uuid.UUID) -> bool:
    return (
        db.scalar(
            select(DestinatarioDevolucion.id)
            .join(Devolucion, Devolucion.id == DestinatarioDevolucion.devolucion_id)
            .where(
                DestinatarioDevolucion.unico == f"boleto:{boleto_id}",
                Devolucion.estado.in_((EstadoDevolucion.EN_PAGO, EstadoDevolucion.DEVUELTA, EstadoDevolucion.FALLIDA)),
            )
        )
        is not None
    )


def aplicar_pendientes_a_desembolso(db: Session, rifa: Rifa, d: Desembolso) -> None:
    """Contracargos perdidos o aceptados ANTES de liquidar salieron de la custodia. La liquidación ya excluyó los
    boletos anulados; lo que ninguno cubrió se le descuenta aquí al rifador, una vez, y la custodia queda en cero."""
    from app.modulos.dinero_entrega import desembolsos

    for cc in db.scalars(
        select(Contracargo).where(
            Contracargo.rifa_id == rifa.id,
            Contracargo.estado.in_([C.ACEPTADO, C.PERDIDO]),
            Contracargo.cargado_a.in_([libro.CUSTODIA, libro.RIFADOR_POR_PAGAR]),
        )
    ).all():
        falta = cc.valor_cargado if cc.valor_cargado is not None else cc.valor
        if cc.cargado_a == libro.CUSTODIA:
            falta -= cc.valor_anulado or 0
        if falta <= 0 or any(a.get("clave") == f"contracargo:{cc.codigo}" for a in d.ajustes or []):
            continue
        if cc.cargado_a == libro.CUSTODIA:
            libro.asentar_una_vez(
                db,
                f"contracargo:{cc.referencia_contracargo}:liquidado",
                f"Contracargo {cc.codigo}: lo que no cubrió ningún boleto anulado",
                [(libro.RIFADOR_POR_PAGAR, falta, 0), (libro.CUSTODIA, 0, falta)],
                rifa_id=cc.rifa_id,
                pago_id=cc.pago_id,
            )
        desembolsos.descontar(db, rifa, f"contracargo:{cc.codigo}", falta, f"Contracargo {cc.codigo}")


def _anular_boletos(db: Session, cc: Contracargo, actor: Any) -> None:
    from app.modulos.boletos import servicio as boletos

    cc.valor_anulado = 0
    for boleto in _reclamados(db, cc):
        if boleto.estado != EstadoBoleto.ANULADO:
            cc.valor_anulado += boleto.precio_pagado
            boletos.anular_boleto(db, boleto.id, f"Contracargo {cc.codigo}", actor)
        cc.anulacion_boleto = "hecha"


# ---- Vistas -----------------------------------------------------------------------------------------


def _evidencias(db: Session, cc: Contracargo) -> list[dict[str, Any]]:
    boleto = next(iter(_boletos_del_pago(db, cc.pago_id)), None)
    return [
        {
            "codigo": "boleto_nominativo",
            "texto": f"Boleto nominativo a nombre de {boleto.titular_nombre_publico}"
            if boleto
            else "Boleto nominativo",
            "disponible": boleto is not None,
        },
        {"codigo": "identidad_verificada", "texto": "Identidad verificada (solo ganadores)", "disponible": False},
        {"codigo": "segundo_paso", "texto": "Ingreso con código de un solo uso", "disponible": True},
        {"codigo": "boleto_visto", "texto": "Boleto visto en la app", "disponible": False},
    ]


def fila(db: Session, cc: Contracargo) -> dict[str, Any]:
    from app.modulos.dinero_entrega.entregas import _rifa_breve

    rifa = db.get(Rifa, cc.rifa_id) if cc.rifa_id else None
    boleto = db.get(Boleto, cc.boleto_id) if cc.boleto_id else None
    return {
        "id": cc.codigo,
        "rifa": _rifa_breve(db, rifa) if rifa else None,
        "usuario": comun.usuario_breve(db, cc.usuario_id),
        "boleto": boleto.numero if boleto else None,
        "alcance": cc.alcance,
        # Toda la compra, o el que nombró el banco. En una parte sin número, los de la compra: uno de ellos es.
        "boletos": [b.numero for b in _reclamados(db, cc) or _boletos_del_pago(db, cc.pago_id)],
        "valor": cc.valor,
        "valor_texto": formato_pesos(cc.valor, rifa.moneda if rifa else None),
        "estado": cc.estado,
        "recibido": iso(cc.recibido_en),
        "vence": iso(cc.vence),
        "revision": cc.revision if cc.revisado_en is None else None,
    }


def detalle(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    cc = _obtener(db, codigo)
    pago = db.get(Pago, cc.pago_id)
    boleto = next(iter(_boletos_del_pago(db, cc.pago_id)), None)
    solo = permisos.es_solo_lectura(lector)
    tiene = permisos.puede(db, lector, "finanzas.aprobar")

    def accion(ok: bool) -> Any:
        if solo:
            return comun.bloqueo("solo_lectura")
        if not tiene:
            return comun.bloqueo("sin_permiso")
        return True if ok else comun.bloqueo("estado")

    salida = {
        **fila(db, cc),
        "pago": {
            "referencia": pago.referencia if pago else None,
            "cuando": iso(pago.resuelto_en) if pago else None,
            "nominativo_a": boleto.titular_nombre_publico if boleto else None,
            "medio": pago.medio if pago else None,
        },
        "motivo_banco": cc.motivo_banco,
        "evidencias": _evidencias(db, cc),
        "respuesta_llega_al_banco": _llega_al_banco(db, cc),
        "respuesta": {
            "quien": comun.persona(db, cc.respondido_por),
            "cuando": iso(cc.respondido_en),
            "evidencias": cc.respuesta_evidencias,
            # guardada: no hay pasarela real, así que no salió para ninguna parte
            "envio": cc.respuesta_envio or "guardada",
            "enviada_en": iso(cc.respuesta_enviada_en),
        }
        if cc.respondido_en
        else None,
        "aceptado": {
            "quien": comun.persona(db, cc.aceptado_por),
            "cuando": iso(cc.aceptado_en),
            "motivo": {"codigo": cc.aceptado_motivo_codigo, "detalle": cc.aceptado_motivo_detalle},
        }
        if cc.aceptado_en
        else None,
        "resuelto_en": iso(cc.resuelto_en),
        "cargado_a": cc.cargado_a,
        "anulacion_boleto": cc.anulacion_boleto,
        "revisado": {
            "que": cc.revision,
            "quien": comun.persona(db, cc.revisado_por),
            "cuando": iso(cc.revisado_en),
            "nota": cc.revisado_nota,
        }
        if cc.revisado_en
        else None,
        "acciones": {
            "revisar": accion(cc.revision is not None and cc.revisado_en is None),
            "responder": accion(cc.estado == C.POR_RESPONDER),
            "aceptar": accion(cc.estado == C.POR_RESPONDER),
        },
    }
    db.commit()
    return salida


def listar(
    db: Session,
    pag: Paginacion,
    estado: str | None = None,
    q: str | None = None,
    loteria: str | None = None,
    rifador: str | None = None,
) -> dict[str, Any]:
    consulta = select(Contracargo).order_by(Contracargo.vence, Contracargo.codigo)
    if loteria or rifador:
        rifas = select(Rifa.id).where(*comun.filtros_rifa(db, None, loteria, rifador))
        consulta = consulta.where(Contracargo.rifa_id.in_(rifas))
    if q and q.strip():
        rifas = select(Rifa.id).where(*comun.filtros_rifa(db, q, None, None))
        quien = select(Usuario.id).where(or_(Usuario.codigo == q.strip().upper(), Usuario.alias.ilike(q.strip())))
        consulta = consulta.where(
            or_(
                Contracargo.codigo == q.strip().upper(),
                Contracargo.rifa_id.in_(rifas),
                Contracargo.usuario_id.in_(quien),
            )
        )
    if estado == "abiertos":
        consulta = consulta.where(Contracargo.estado.in_(CONTRACARGOS_ABIERTOS))
    elif estado == "por_revisar":
        consulta = consulta.where(Contracargo.revision.is_not(None), Contracargo.revisado_en.is_(None))
    elif estado and estado != "todos":
        consulta = consulta.where(Contracargo.estado == estado)
    filas = db.scalars(consulta).all()
    return {"filas": [fila(db, c) for c in filas[pag.desde : pag.desde + pag.por_pagina]], "total": len(filas)}
