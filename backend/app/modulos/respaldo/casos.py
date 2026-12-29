"""Los casos: quien ganó pide que Clover responda, el equipo llama al rifador, cotiza, dos personas aprueban la compra y
Clover entrega el premio.

    POR_LLAMAR → POR_COTIZAR → (ESPERA_GANADOR, si es un equivalente) → POR_APROBAR → COMPRA_APROBADA → ENTREGADO
    CANCELADO en cualquier punto antes de la compra: el rifador entregó, o el resultado se corrigió.

La plata sale primero de lo vendido en la rifa (se descuenta del pago al rifador) y, si no alcanza, del fondo; lo que
puso el fondo se le cobra al rifador. Todo queda en el libro, una sola vez por caso.
"""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega import comun as comun_dinero
from app.modulos.dinero_entrega import desembolsos, entregas, libro, por_premio
from app.modulos.dinero_entrega.modelos import (
    IDENTIDAD_RESUELTA,
    Desembolso,
    Entrega,
    EstadoDeclaracion,
    EstadoEntrega,
)
from app.modulos.respaldo import comun, fondo, servicio
from app.modulos.respaldo.comun import parametro
from app.modulos.respaldo.modelos import (
    ANTES_DE_COMPRAR,
    CASO_ABIERTO,
    FINALES,
    MAQUINA_CASO,
    VIGENTES,
    CasoRespaldo,
    CobroRespaldo,
    EstadoCaso,
    EstadoPolizaPropia,
    EstadoRespaldo,
    LlamadaRespaldo,
    MotivoPedido,
    Respaldo,
    ResultadoLlamada,
)
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import Liquidacion

C = EstadoCaso
ACCION_COMPRAR = servicio.ACCION_COMPRAR
ACCION_TOPE = "respaldo.tope_mayor"
ACCION_ANULAR = "respaldo.anular"
PROPOSITO_COTIZACION = "cotizacion_respaldo"
FRANJAS = ("08:00-12:00", "12:00-16:00", "16:00-20:00")


def _cambiar(
    db: Session, c: CasoRespaldo, hacia: EstadoCaso, actor: Any, evento: str, datos: dict[str, Any] | None = None
) -> None:
    MAQUINA_CASO.validar(c.estado, hacia)
    c.estado = hacia
    _anotar(db, c, actor, evento, datos)


def _anotar(db: Session, c: CasoRespaldo, actor: Any, evento: str, datos: dict[str, Any] | None = None) -> None:
    rifa, r = db.get(Rifa, c.rifa_id), db.get(Respaldo, c.respaldo_id)
    assert rifa is not None and r is not None
    base = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "caso": c.codigo, "estado": c.estado, **(datos or {})}
    auditoria.registrar(db, f"respaldo.{evento}", "respaldo", r.codigo, actor, base)
    db.flush()
    eventos.publicar(
        db, f"respaldo.{evento}", {**base, "ganador_id": str(c.ganador_id), "rifador_id": str(r.rifador_id)}
    )


def _abrir(db: Session, codigo: str) -> tuple[CasoRespaldo, Respaldo, Rifa]:
    """El caso, bloqueado. Orden fijo: entregas de la rifa, respaldo, caso."""
    c = db.scalar(select(CasoRespaldo).where(CasoRespaldo.codigo == codigo.upper()))
    if c is None:
        raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
    por_premio.activas(db, c.rifa_id, bloquear=True)
    r = servicio.de_rifa(db, c.rifa_id, bloquear=True)
    assert r is not None
    c = db.scalar(
        select(CasoRespaldo).where(CasoRespaldo.id == c.id).with_for_update().execution_options(populate_existing=True)
    )
    rifa = db.get(Rifa, r.rifa_id)
    assert c is not None and rifa is not None
    sincronizar(db, r)
    return c, r, rifa


def sincronizar(db: Session, r: Respaldo) -> None:
    """Si la segunda persona rechazó la compra en `/admin/aprobaciones`, el caso vuelve a cotización."""
    for c in db.scalars(
        select(CasoRespaldo).where(CasoRespaldo.respaldo_id == r.id, CasoRespaldo.estado == C.POR_APROBAR)
    ):
        ap = db.get(Aprobacion, c.aprobacion_id) if c.aprobacion_id else None
        if ap is None or ap.estado not in (EstadoAprobacion.RECHAZADA, EstadoAprobacion.CANCELADA):
            continue
        c.aprobacion_id = c.primera_por = None
        _cambiar(db, c, C.POR_COTIZAR, None, "compra_rechazada", {"motivo": ap.rechazo_motivo_detalle})


def _exigir(c: CasoRespaldo, estados: set[EstadoCaso] | set[Any], mensaje: str) -> None:
    if c.estado not in estados:
        raise Conflicto("CASO_EN_OTRO_PASO", mensaje, detalles={"estado": c.estado})


# ---- Quien ganó ------------------------------------------------------------------------------------------------


def _por_que_no(db: Session, rifa: Rifa, e: Entrega, r: Respaldo | None) -> tuple[str, str] | None:
    """Por qué quien ganó todavía no puede pedir que Clover responda. None = puede."""
    # Primero lo que ya terminó: al cerrarse la entrega el respaldo deja de estar vigente, pero sí lo hubo.
    if e.estado == EstadoEntrega.CERRADA:
        return "ENTREGA_CERRADA", "Esta entrega ya se cerró. Si algo salió mal, abre un reclamo."
    if r is None or r.activado_en is None or r.estado not in VIGENTES:
        return "SIN_RESPALDO", "Esta rifa no tiene el respaldo de Clover. Abre un reclamo y te ayudamos."
    if e.estado not in IDENTIDAD_RESUELTA:
        return "FALTA_VERIFICAR", "Primero verifica tu identidad: desde ahí corre el plazo del rifador."
    if e.pausada_en is not None:
        return "ENTREGA_PAUSADA", "La entrega está en pausa mientras Clover revisa un caso."
    if reloj.ahora() <= e.vence_en:
        return (
            "PLAZO_VIGENTE",
            f"El rifador tiene hasta el {comun_dinero.fecha_txt(e.vence_en)} para entregarte el premio. Si no cumple, "
            "Clover responde.",
        )
    return None


def _caso_vivo(db: Session, entrega_id: uuid.UUID) -> CasoRespaldo | None:
    return db.scalar(
        select(CasoRespaldo).where(CasoRespaldo.entrega_id == entrega_id, CasoRespaldo.estado != C.CANCELADO)
    )


def pedir(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None, datos: dict[str, Any]
) -> dict[str, Any]:
    e = entregas._de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    rifa = entregas.rifa_de(db, e)
    r = servicio.de_rifa(db, rifa.id, bloquear=True)
    if _caso_vivo(db, e.id) is not None:
        raise Conflicto("RESPALDO_YA_PEDIDO", "Ya nos pediste que respondamos por este premio. Vamos en eso.")
    problema = _por_que_no(db, rifa, e, r)
    if problema:
        raise Conflicto(*problema, detalles={"vence": reloj.en_zona(e.vence_en).isoformat()})
    assert r is not None
    c = CasoRespaldo(
        id=uuid.uuid4(),
        respaldo_id=r.id,
        rifa_id=rifa.id,
        entrega_id=e.id,
        ganador_id=usuario.id,
        estado=C.POR_LLAMAR,
        motivo=MotivoPedido(datos["motivo"]),
        detalle=(datos.get("detalle") or "").strip() or None,
        direccion=datos["direccion"].strip(),
        pedido_en=reloj.ahora(),
        de_ventas=0,
        de_fondo=0,
        cobrado=0,
    )
    db.add(c)
    db.flush()
    db.refresh(c)
    _anotar(db, c, usuario, "pedido", {"motivo": c.motivo, "premio": por_premio.nombre(db, rifa, e)})
    servicio.recalcular(db, r, usuario)
    db.commit()
    return vista_ganador(db, usuario, boleto_id, e.premio_id)


PASOS = [
    ("pediste", "Pediste que Clover responda"),
    ("rifador", "Hablamos con el rifador"),
    ("premio", "Conseguimos tu premio"),
    ("entrega", "Te lo entregamos"),
]
_PASO_DE = {
    C.POR_LLAMAR: 1,
    C.POR_COTIZAR: 2,
    C.ESPERA_GANADOR: 2,
    C.POR_APROBAR: 2,
    C.COMPRA_APROBADA: 3,
    C.ENTREGADO: 4,
}


def _pasos_en(db: Session, c: CasoRespaldo) -> dict[str, datetime | None]:
    """Cuándo pasó cada paso. El del rifador es el de la última vez que hablamos con él."""
    llamadas = [x.hecha_en for x in _llamadas(db, c)]
    en = {
        "pediste": c.pedido_en,
        "rifador": llamadas[-1] if llamadas else None,
        "premio": c.aprobada_en,
        "entrega": c.entregado_en,
    }
    return {k: reloj.en_zona(v) if v else None for k, v in en.items()}


def vista_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    e = entregas._de_ganador(db, usuario, boleto_id, premio_id)
    rifa = entregas.rifa_de(db, e)
    r = servicio.de_rifa(db, rifa.id)
    c = _caso_vivo(db, e.id)
    problema = None if c is not None else _por_que_no(db, rifa, e, r)
    hechos = _PASO_DE.get(C(c.estado), 0) if c is not None else 0
    propuesta = aceptado = None
    if c is not None and c.cotizacion and (c.estado == C.ESPERA_GANADOR or c.respuesta_ganador == "acepta"):
        # Quien ganó ve lo que vale el premio, no lo que le cuesta a Clover.
        equivalente = {k: c.cotizacion.get(k) for k in ("descripcion", "por_que")}
        equivalente["valor"] = c.cotizacion.get("valor_comercial") or c.cotizacion.get("valor")
        equivalente["foto_ref"] = c.cotizacion.get("foto_ref")
        if c.estado == C.ESPERA_GANADOR:
            propuesta = equivalente
        else:
            aceptado = equivalente
    pasos_en = _pasos_en(db, c) if c is not None else {}
    salida = {
        "rifa_codigo": rifa.codigo,
        "premio": por_premio.nombre(db, rifa, e),
        "respaldo": r.codigo if r is not None and r.activado_en else None,
        "enlace": servicio.enlace(r.codigo) if r is not None and r.activado_en else None,
        "aviso": comun.NO_ES_SEGURO,
        "puede_pedir": c is None and problema is None,
        "por_que_no": {"codigo": problema[0], "texto": problema[1]} if problema else None,
        "vence_rifador": reloj.en_zona(e.vence_en) if e.estado in IDENTIDAD_RESUELTA else None,
        "caso": None
        if c is None
        else {
            "codigo": c.codigo,
            "estado": c.estado,
            "motivo": c.motivo,
            "pedido_en": reloj.en_zona(c.pedido_en),
            "direccion": c.direccion,
            "pasos": [
                {"clave": k, "texto": t, "hecho": i < hechos, "en": pasos_en.get(k) if i < hechos else None}
                for i, (k, t) in enumerate(PASOS)
            ],
            "propuesta": propuesta,
            "equivalente_aceptado": aceptado,
            "cita": {"fecha": c.cita_fecha, "franja": c.cita_franja} if c.cita_fecha else None,
            "recibido_en": reloj.en_zona(c.recibido_en) if c.recibido_en else None,
            "entregado_en": reloj.en_zona(c.entregado_en) if c.entregado_en else None,
            "falta_declaracion": c.estado == C.COMPRA_APROBADA and e.declaracion_estado != EstadoDeclaracion.RECIBIDA,
        },
        "acciones": {
            "responder_propuesta": c is not None and c.estado == C.ESPERA_GANADOR,
            "confirmar_recibido": c is not None and c.estado == C.COMPRA_APROBADA and c.recibido_en is None,
        },
    }
    db.commit()
    return salida


def _del_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None
) -> tuple[CasoRespaldo, Respaldo, Rifa, Entrega]:
    e = entregas._de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    vivo = _caso_vivo(db, e.id)
    if vivo is None:
        raise NoEncontrado("Todavía no has pedido que Clover responda por este premio.", "CASO_NO_ENCONTRADO")
    return (*_abrir(db, vivo.codigo), e)


def responder_propuesta(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None, acepta: bool
) -> dict[str, Any]:
    c, _, _, e = _del_ganador(db, usuario, boleto_id, premio_id)
    _exigir(c, {C.ESPERA_GANADOR}, "No hay una propuesta esperando tu respuesta.")
    c.respuesta_ganador, c.respuesta_en = ("acepta" if acepta else "espera"), reloj.ahora()
    _cambiar(db, c, C.POR_APROBAR if acepta else C.POR_COTIZAR, usuario, "respuesta_ganador", {"acepta": acepta})
    db.commit()
    return vista_ganador(db, usuario, boleto_id, e.premio_id)


def confirmar_recibido(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None
) -> dict[str, Any]:
    c, _, _, e = _del_ganador(db, usuario, boleto_id, premio_id)
    if c.recibido_en is None:
        _exigir(c, {C.COMPRA_APROBADA}, "Todavía no te hemos entregado el premio.")
        c.recibido_en = reloj.ahora()
        _anotar(db, c, usuario, "recibido")
        db.commit()
    return vista_ganador(db, usuario, boleto_id, e.premio_id)


# ---- Panel: llamadas y cotización ------------------------------------------------------------------------------


def _escribir(db: Session, actor: Usuario, permiso: str) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, permiso)


def _llamadas(db: Session, c: CasoRespaldo) -> list[LlamadaRespaldo]:
    return list(
        db.scalars(select(LlamadaRespaldo).where(LlamadaRespaldo.caso_id == c.id).order_by(LlamadaRespaldo.hecha_en))
    )


def _ya_se_hablo(db: Session, c: CasoRespaldo) -> bool:
    hechas = _llamadas(db, c)
    return any(x.resultado == ResultadoLlamada.NO_VA_A_ENTREGAR for x in hechas) or len(hechas) >= int(
        parametro(db, "respaldo_llamadas_minimas")
    )


def llamar(db: Session, actor: Usuario, codigo: str, resultado: str, nota: str | None) -> dict[str, Any]:
    _escribir(db, actor, comun.GESTIONAR)
    c, _, _ = _abrir(db, codigo)
    _exigir(c, ANTES_DE_COMPRAR, "Ya no hace falta llamar al rifador: la compra se aprobó o el caso terminó.")
    nota = (nota or "").strip() or None
    if resultado != ResultadoLlamada.NO_CONTESTO and nota is None:
        raise ErrorClover("NOTA_REQUERIDA", "Escribe qué dijo el rifador.", 422)
    db.add(
        LlamadaRespaldo(
            id=uuid.uuid4(),
            caso_id=c.id,
            resultado=ResultadoLlamada(resultado),
            nota=nota,
            hecha_por=actor.id,
            hecha_en=reloj.ahora(),
        )
    )
    db.flush()
    if c.estado == C.POR_LLAMAR and _ya_se_hablo(db, c):
        _cambiar(db, c, C.POR_COTIZAR, actor, "rifador_llamado", {"resultado": resultado})
    else:
        _anotar(db, c, actor, "rifador_llamado", {"resultado": resultado})
    db.commit()
    return detalle_caso(db, c.codigo, actor)


def _asegurar_liquidacion(db: Session, actor: Usuario, codigo: str) -> None:
    """La compra sale de lo que se le iba a pagar al rifador: si la rifa no se ha liquidado, se liquida ahora."""
    from app.modulos.sorteos import servicio as sorteos

    c = db.scalar(select(CasoRespaldo).where(CasoRespaldo.codigo == codigo.upper()))
    rifa = db.get(Rifa, c.rifa_id) if c is not None else None
    if rifa is None or db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == rifa.id)) is not None:
        return
    try:
        sorteos.liquidar(db, rifa.codigo, actor)
    except Conflicto as e:
        if e.codigo != "LIQUIDACION_EXISTENTE":  # otra persona la acaba de hacer
            raise


def cotizar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    _escribir(db, actor, comun.GESTIONAR)
    _asegurar_liquidacion(db, actor, codigo)
    c, _r, rifa = _abrir(db, codigo)
    _exigir(c, {C.POR_COTIZAR}, "Primero registra las llamadas al rifador, o el caso ya pasó de la cotización.")
    e = db.get(Entrega, c.entrega_id)
    assert e is not None
    valor, declarado = datos["valor"], por_premio.valor(db, rifa, e) or 0
    if valor <= 0:
        raise ErrorClover("VALOR_INVALIDO", "Escribe el valor de la cotización.", 422)
    if valor > declarado:
        raise ErrorClover(
            "COTIZACION_SUPERA_RESPALDO",
            f"El respaldo cubre {formato_pesos(declarado, rifa.moneda)} por este premio. Cotiza el mismo en otra "
            "parte o uno equivalente.",
            422,
            detalles={"maximo": declarado},
        )
    if not datos["mismo_premio"] and len((datos.get("por_que") or "").strip()) < 10:
        raise ErrorClover("EXPLICA_EL_EQUIVALENTE", "Explica por qué propones otro premio.", 422)
    comercial = None if datos["mismo_premio"] else datos.get("valor_comercial")
    if not datos["mismo_premio"] and (comercial or 0) < declarado:
        # A quien ganó se le prometió ese valor: puede costarle menos a Clover, pero no valer menos.
        raise ErrorClover(
            "EQUIVALENTE_VALE_MENOS",
            f"El premio equivalente debe valer {formato_pesos(declarado, rifa.moneda)} o más. Escribe su valor "
            "comercial o busca otro.",
            422,
            detalles={"minimo": declarado},
        )
    archivos.validar_referencia(db, datos["archivo_ref"], actor.id, {PROPOSITO_COTIZACION})
    desembolsos.asegurar(db, rifa)  # para mostrar de dónde sale la plata antes de aprobar
    c.cotizacion = {
        "proveedor": datos["proveedor"].strip(),
        "descripcion": datos["descripcion"].strip(),
        "valor": valor,
        "mismo_premio": datos["mismo_premio"],
        "por_que": (datos.get("por_que") or "").strip() or None,
        "valor_comercial": comercial,
        "archivo_ref": datos["archivo_ref"],
        "declarado": declarado,
        "cuando": reloj.ahora().isoformat(),
    }
    c.valor_compra, c.cotizado_por = valor, actor.id
    c.respuesta_ganador = c.respuesta_en = None
    # El mismo premio no se le consulta a quien ganó; uno distinto, siempre.
    hacia = C.POR_APROBAR if datos["mismo_premio"] else C.ESPERA_GANADOR
    evento = "cotizado" if datos["mismo_premio"] else "equivalente_propuesto"
    _cambiar(db, c, hacia, actor, evento, {"valor": valor, "mismo_premio": datos["mismo_premio"]})
    db.commit()
    return detalle_caso(db, c.codigo, actor)


# ---- Panel: la compra, entre dos personas ---------------------------------------------------------------------


def aprobar_compra(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Aprobación 1 de 2. La segunda la da Finanzas o Cumplimiento aquí mismo o en `/admin/aprobaciones`."""
    _escribir(db, actor, comun.APROBAR)
    c, r, rifa = _abrir(db, codigo)
    _exigir(c, {C.POR_APROBAR}, "Esta compra no está esperando aprobación.")
    if not (datos.get("mismo_o_equivalente") and datos.get("rifador_no_entrego")):
        raise ErrorClover(
            "REVISION_REQUERIDA", "Marca las dos casillas: revisaste el premio y que el rifador no entregó.", 422
        )
    pendiente = servicio.aprobacion_de_compra(db, c)
    if pendiente is not None:
        ident = str(pendiente.id)
        db.commit()  # suelta el caso: la aprobación genérica bloquea primero su fila y después el caso
        aprobaciones.aprobar(db, actor, ident, datos.get("nota"))  # hace commit
        return detalle_caso(db, codigo, actor)
    c.primera_por = actor.id
    ap = aprobaciones.pedir(
        db,
        actor,
        ACCION_COMPRAR,
        c.codigo,
        datos.get("motivo_codigo") or "rifador_no_entrego",
        datos.get("motivo_detalle") or f"Aprobación 1 de 2 de la compra del caso {c.codigo} de {rifa.codigo}",
        {"rifa_codigo": rifa.codigo, "valor": c.valor_compra, "respaldo": r.codigo},
    )  # hace commit
    c.aprobacion_id = ap.id
    _anotar(db, c, actor, "compra_primera_aprobacion", {"valor": c.valor_compra, "aprobacion": ap.codigo})
    db.commit()
    return detalle_caso(db, codigo, actor)


def validar_compra(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    c = db.scalar(select(CasoRespaldo).where(CasoRespaldo.codigo == objeto_id.upper()))
    if c is None:
        raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
    if c.estado != C.POR_APROBAR or c.primera_por != actor.id:
        raise Conflicto("PEDIDO_NO_PERMITIDO", "La compra se aprueba primero en el caso del respaldo.")
    return datos


def al_aprobar_compra(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    """Aprobación 2 de 2, en la misma transacción: aparta la plata y ya no hay vuelta atrás."""
    c, r, rifa = _abrir(db, ap.objeto_id)
    if c.estado != C.POR_APROBAR or c.primera_por is None or c.aprobacion_id not in (None, ap.id):
        raise Conflicto("COMPRA_NO_POR_APROBAR", "Esta compra ya no espera la segunda aprobación.")
    if c.valor_compra != ap.datos.get("valor"):
        raise Conflicto(
            "COTIZACION_CAMBIO", "La cotización cambió después de la primera aprobación. Revísala otra vez."
        )
    if actor.id == c.primera_por:
        raise comun_dinero.misma_persona("Diste la primera aprobación. La segunda la da otra persona.")
    assert c.valor_compra is not None
    if desembolsos.asegurar(db, rifa) is None:
        raise Conflicto("FALTA_LIQUIDACION", "Primero liquida la rifa: la compra sale de lo vendido.")
    d = db.scalar(
        select(Desembolso)
        .where(Desembolso.rifa_id == rifa.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    assert d is not None
    disponible = d.valor if d.estado in desembolsos.ANTES_DE_TRANSFERIR else 0
    c.de_ventas = min(c.valor_compra, disponible)
    c.de_fondo = c.valor_compra - c.de_ventas
    if c.de_fondo:
        fondo.bloquear(db)
        hay = fondo.saldo(db)
        if hay < c.de_fondo:
            raise Conflicto(
                "FONDO_INSUFICIENTE",
                f"El fondo tiene {formato_pesos(hay, rifa.moneda)} y esta compra necesita "
                f"{formato_pesos(c.de_fondo, rifa.moneda)}. Haz un aporte al fondo y vuelve a aprobar.",
                detalles={"saldo": hay, "necesita": c.de_fondo},
            )
    libro.asentar_una_vez(
        db,
        f"respaldo:{c.codigo}:compra",
        f"Compra del premio con el respaldo {r.codigo}, caso {c.codigo}",
        [
            (libro.RIFADOR_POR_PAGAR, c.de_ventas, 0),
            (fondo.FONDO, c.de_fondo, 0),
            (fondo.PREMIOS_POR_COMPRAR, 0, c.valor_compra),
        ],
        rifa_id=rifa.id,
    )
    if c.de_ventas:
        desembolsos.descontar(
            db, rifa, f"respaldo:{c.codigo}", c.de_ventas, f"Premio que compró Clover, respaldo {r.codigo}"
        )
    c.segunda_por, c.aprobada_en, c.aprobacion_id = actor.id, reloj.ahora(), ap.id
    cuentas = {"valor": c.valor_compra, "de_ventas": c.de_ventas, "de_fondo": c.de_fondo}
    _cambiar(db, c, C.COMPRA_APROBADA, actor, "compra_aprobada", cuentas)
    servicio.recalcular(db, r, actor)
    return {"caso": c.codigo, **cuentas}


def rechazar_compra(db: Session, actor: Usuario, codigo: str, motivo: str) -> dict[str, Any]:
    """Cualquiera de las dos personas la devuelve a cotización."""
    _escribir(db, actor, comun.APROBAR)
    c, _, _ = _abrir(db, codigo)
    _exigir(c, {C.POR_APROBAR}, "Esta compra no está esperando aprobación.")
    if len(motivo.strip()) < 10:
        raise ErrorClover("MOTIVO_REQUERIDO", "Escribe el motivo con al menos 10 caracteres.", 422)
    ap = servicio.aprobacion_de_compra(db, c)
    if ap is None:
        c.primera_por = None
        _cambiar(db, c, C.POR_COTIZAR, actor, "compra_rechazada", {"motivo": motivo.strip()})
    else:
        ident, propia = str(ap.id), ap.pedida_por == actor.id
        db.commit()
        if propia:
            aprobaciones.cancelar(db, actor, ident)
        else:
            aprobaciones.rechazar(db, actor, ident, None, motivo)
        _abrir(db, codigo)  # al sincronizar, el caso vuelve a cotización
    db.commit()
    return detalle_caso(db, codigo, actor)


def rifador_entrego(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    """«El rifador ya entregó»: antes de comprar, y solo si hay un acta que lo diga."""
    _escribir(db, actor, comun.GESTIONAR)
    c, r, _ = _abrir(db, codigo)
    _exigir(c, ANTES_DE_COMPRAR, "La compra ya se aprobó: el premio lo entrega Clover.")
    e = db.get(Entrega, c.entrega_id)
    if e is None or e.acta_registrada_en is None:
        raise Conflicto("FALTA_ACTA", "El rifador todavía no registra el acta de entrega. Pídesela antes de cancelar.")
    if e.estado != EstadoEntrega.CERRADA and c.motivo != MotivoPedido.NO_ENTREGADO:
        raise Conflicto(
            "ENTREGA_EN_DUDA", "Quien ganó dice que el premio llegó mal. Valida primero el acta en Entregas."
        )
    servicio.cancelar_caso(db, c, r, "El rifador entregó el premio.", actor)
    servicio.recalcular(db, r, actor)
    db.commit()
    return detalle_caso(db, codigo, actor)


# ---- Panel: entrega y cobro ------------------------------------------------------------------------------------


def agendar(db: Session, actor: Usuario, codigo: str, fecha: date, franja: str) -> dict[str, Any]:
    _escribir(db, actor, comun.GESTIONAR)
    c, _, _ = _abrir(db, codigo)
    _exigir(c, {C.COMPRA_APROBADA}, "La entrega se agenda cuando la compra está aprobada.")
    if fecha < reloj.hoy_bogota():
        raise ErrorClover("FECHA_INVALIDA", "Elige una fecha de hoy en adelante.", 422)
    if franja not in FRANJAS:
        raise ErrorClover("FRANJA_INVALIDA", "Elige una franja de la lista.", 422, detalles={"opciones": list(FRANJAS)})
    c.cita_fecha, c.cita_franja = fecha, franja
    _anotar(db, c, actor, "entrega_agendada", {"fecha": fecha.isoformat(), "franja": franja})
    db.commit()
    return detalle_caso(db, codigo, actor)


def entregar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Acta firmada, foto y serial: Clover entregó. Cierra la entrega y el caso, y saca del banco lo que costó."""
    _escribir(db, actor, comun.GESTIONAR)
    c, r, rifa = _abrir(db, codigo)
    _exigir(c, {C.COMPRA_APROBADA}, "Solo se cierra un caso con la compra aprobada.")
    e = db.get(Entrega, c.entrega_id)
    assert e is not None and c.valor_compra is not None
    archivos.validar_referencia(db, datos.get("factura_ref"), actor.id, {PROPOSITO_COTIZACION})
    c.factura_ref = datos.get("factura_ref")
    c.entregado_en, c.entregado_por = reloj.ahora(), actor.id
    _cambiar(db, c, C.ENTREGADO, actor, "entregado", {"valor": c.valor_compra, "de_fondo": c.de_fondo})
    libro.asentar_una_vez(
        db,
        f"respaldo:{c.codigo}:pagado",
        f"Pago del premio que Clover compró, caso {c.codigo}",
        [(fondo.PREMIOS_POR_COMPRAR, c.valor_compra, 0), (libro.BANCO, 0, c.valor_compra)],
        rifa_id=rifa.id,
    )
    entregas.cerrar_por_clover(
        db, e, actor, {**datos, "lugar": datos.get("lugar") or c.direccion, "respaldo": r.codigo}
    )
    servicio.recalcular(db, r, actor)
    db.commit()
    return detalle_caso(db, codigo, actor)


def cobrar(db: Session, actor: Usuario, codigo: str, valor: int, referencia: str) -> dict[str, Any]:
    """Registra lo que el rifador le devolvió al fondo. Repetir la misma referencia no cobra dos veces."""
    _escribir(db, actor, comun.PAGAR)
    c, _r, rifa = _abrir(db, codigo)
    referencia = referencia.strip()
    ya = db.scalar(select(CobroRespaldo).where(CobroRespaldo.referencia == referencia))
    if ya is not None:
        if ya.caso_id == c.id and ya.valor == valor:
            return detalle_caso(db, codigo, actor)
        raise Conflicto("REFERENCIA_REPETIDA", "Esa referencia ya se usó en otro cobro.")
    _exigir(c, {C.COMPRA_APROBADA, C.ENTREGADO}, "Solo se cobra lo que puso el fondo en una compra aprobada.")
    debe = c.de_fondo - c.cobrado
    if valor <= 0 or valor > debe:
        raise ErrorClover(
            "COBRO_INVALIDO", f"El rifador debe {formato_pesos(debe, rifa.moneda)}.", 422, detalles={"debe": debe}
        )
    db.add(
        CobroRespaldo(
            id=uuid.uuid4(),
            caso_id=c.id,
            valor=valor,
            referencia=referencia,
            registrado_por=actor.id,
            registrado_en=reloj.ahora(),
        )
    )
    libro.asentar_una_vez(
        db,
        f"respaldo:cobro:{referencia}",
        f"El rifador devolvió al fondo, caso {c.codigo}",
        [(libro.BANCO, valor, 0), (fondo.FONDO, 0, valor)],
        rifa_id=rifa.id,
    )
    c.cobrado += valor
    _anotar(db, c, actor, "cobro_registrado", {"valor": valor, "referencia": referencia, "debe": debe - valor})
    db.commit()
    return detalle_caso(db, codigo, actor)


# ---- Panel: tope mayor, póliza y anulación --------------------------------------------------------------------


def _respaldo(db: Session, codigo: str, bloquear: bool = False) -> tuple[Respaldo, Rifa]:
    normal = servicio.normalizar_codigo(codigo) or codigo.upper()
    q = select(Respaldo).where(Respaldo.codigo == normal)
    if bloquear:
        q = q.with_for_update().execution_options(populate_existing=True)
    r = db.scalar(q)
    if r is None:
        raise NoEncontrado("No encontramos ese respaldo.", "RESPALDO_NO_ENCONTRADO")
    rifa = db.get(Rifa, r.rifa_id)
    assert rifa is not None
    return r, rifa


def validar_tope(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    _r, rifa = _respaldo(db, objeto_id)
    pedido = datos.get("tope")
    if not isinstance(pedido, int) or pedido < (rifa.valor_premio or 0) or pedido <= servicio.tope(db):
        raise ErrorClover("TOPE_INVALIDO", "El tope mayor debe cubrir los premios y pasar del tope general.", 422)
    if rifa.estado not in servicio.ANTES_DE_PUBLICAR:
        raise Conflicto("RIFA_YA_PUBLICADA", "El tope se decide antes de publicar la rifa.")
    return {"tope": pedido, "rifa_codigo": rifa.codigo}


def al_aprobar_tope(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    r, rifa = _respaldo(db, ap.objeto_id, bloquear=True)
    if rifa.estado not in servicio.ANTES_DE_PUBLICAR:
        raise Conflicto("RIFA_YA_PUBLICADA", "El tope se decide antes de publicar la rifa.")
    r.tope_aprobado, r.tope_pedido_en = int(ap.datos["tope"]), None
    datos = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "tope": r.tope_aprobado}
    auditoria.registrar(db, "respaldo.tope_aprobado", "respaldo", r.codigo, actor, datos)
    eventos.publicar(db, "respaldo.tope_aprobado", {**datos, "rifador_id": str(r.rifador_id)})
    return {"tope": r.tope_aprobado}


def negar_tope(db: Session, actor: Usuario, codigo: str, motivo: str) -> dict[str, Any]:
    """«No publicar así»: el rifador necesita una póliza o un premio de menor valor."""
    _escribir(db, actor, comun.GESTIONAR)
    r, rifa = _respaldo(db, codigo, bloquear=True)
    if r.tope_pedido_en is None:
        raise Conflicto("TOPE_NO_PEDIDO", "Nadie ha pedido un tope mayor para esta rifa.")
    if len(motivo.strip()) < 10:
        raise ErrorClover("MOTIVO_REQUERIDO", "Escribe el motivo con al menos 10 caracteres.", 422)
    r.tope_pedido_en = None
    datos = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "motivo": motivo.strip()}
    auditoria.registrar(db, "respaldo.tope_negado", "respaldo", r.codigo, actor, datos)
    eventos.publicar(db, "respaldo.tope_negado", {**datos, "rifador_id": str(r.rifador_id)})
    db.commit()
    return detalle(db, r.codigo, actor)


def revisar_poliza(db: Session, actor: Usuario, codigo: str, acepta: bool, motivo: str | None) -> dict[str, Any]:
    _escribir(db, actor, comun.APROBAR)
    r, rifa = _respaldo(db, codigo, bloquear=True)
    if r.poliza_estado != EstadoPolizaPropia.EN_REVISION:
        raise Conflicto("POLIZA_NO_POR_REVISAR", "Esta rifa no tiene una póliza por revisar.")
    if not acepta and len((motivo or "").strip()) < 10:
        raise ErrorClover("MOTIVO_REQUERIDO", "Escribe por qué no sirve, con al menos 10 caracteres.", 422)
    r.poliza_estado = EstadoPolizaPropia.ACEPTADA if acepta else EstadoPolizaPropia.RECHAZADA
    r.poliza_revisada_por = actor.id
    if acepta:
        r.tope_pedido_en = None
    evento = "poliza_aceptada" if acepta else "poliza_rechazada"
    datos = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "motivo": (motivo or "").strip() or None}
    auditoria.registrar(db, f"respaldo.{evento}", "respaldo", r.codigo, actor, datos)
    eventos.publicar(db, f"respaldo.{evento}", {**datos, "rifador_id": str(r.rifador_id)})
    db.commit()
    return detalle(db, r.codigo, actor)


_ANULABLES = {EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS}


def validar_anulacion(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    r, rifa = _respaldo(db, objeto_id)
    if r.estado not in VIGENTES or rifa.estado not in _ANULABLES:
        raise Conflicto("RESPALDO_NO_ANULABLE", "Solo se anula el respaldo de una rifa que no se ha sorteado.")
    return {"rifa_codigo": rifa.codigo}


def al_aprobar_anulacion(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    """Sin respaldo la rifa no se puede vender: se cancela y se abre la devolución a cada comprador."""
    _, rifa = _respaldo(db, ap.objeto_id)
    rifa = ciclo.obtener(db, rifa.codigo, bloquear=True)
    if rifa.estado not in _ANULABLES:
        raise Conflicto("RESPALDO_NO_ANULABLE", "La rifa ya se sorteó: el respaldo no se puede anular.")
    ciclo.cambiar_estado(db, rifa, EstadoRifa.CANCELADA, actor, motivo="respaldo_anulado")
    r = servicio.de_rifa(db, rifa.id, bloquear=True)
    assert r is not None
    r.motivo_final = ap.motivo_detalle
    servicio.recalcular(db, r, actor)  # el evento ya lo hizo; si falló, aquí no se pierde
    return {"rifa": rifa.codigo, "estado_rifa": rifa.estado, "respaldo": r.codigo}


# ---- Panel: listas y detalle -----------------------------------------------------------------------------------

SEGMENTOS = ("por_atender", "activos", "cerrados")


def _filtro(segmento: str) -> Any:
    con_caso = select(CasoRespaldo.respaldo_id).where(CasoRespaldo.estado.in_([str(e) for e in CASO_ABIERTO]))
    if segmento == "por_atender":
        return or_(
            Respaldo.id.in_(con_caso),
            Respaldo.tope_pedido_en.is_not(None),
            Respaldo.poliza_estado == EstadoPolizaPropia.EN_REVISION,
        )
    if segmento == "cerrados":
        return Respaldo.estado.in_([str(e) for e in FINALES])
    return Respaldo.estado.in_([str(e) for e in VIGENTES])


def _fila(db: Session, r: Respaldo, rifa: Rifa) -> dict[str, Any]:
    abiertos = db.scalars(
        select(CasoRespaldo)
        .where(CasoRespaldo.respaldo_id == r.id, CasoRespaldo.estado.in_([str(e) for e in CASO_ABIERTO]))
        .order_by(CasoRespaldo.pedido_en)
    ).all()
    vence = min((e.vence_en for e in por_premio.activas(db, rifa.id)), default=None)
    pendiente = (
        "caso"
        if abiertos
        else "poliza"
        if r.poliza_estado == EstadoPolizaPropia.EN_REVISION
        else "tope"
        if r.tope_pedido_en
        else None
    )
    return {
        "codigo": r.codigo,
        "rifa": {"codigo": rifa.codigo, "nombre": rifa.nombre_premio, "estado": rifa.estado, "combo": rifa.es_combo},
        "rifador": comun_dinero.persona(db, r.rifador_id),
        "estado": r.estado,
        "estado_texto": servicio.TEXTO_ESTADO[EstadoRespaldo(r.estado)],
        "cubre_hasta": r.cubre_hasta,
        "activado_en": reloj.en_zona(r.activado_en) if r.activado_en else None,
        "vence_entrega": reloj.en_zona(vence) if vence else None,
        "usos": r.usos,
        "pendiente": pendiente,
        "casos": [{"codigo": c.codigo, "estado": c.estado, "pedido_en": reloj.en_zona(c.pedido_en)} for c in abiertos],
    }


def listar(db: Session, pag: Paginacion, segmento: str, q: str | None = None) -> dict[str, Any]:
    if segmento not in SEGMENTOS:
        segmento = SEGMENTOS[0]
    base = select(Respaldo, Rifa).join(Rifa, Rifa.id == Respaldo.rifa_id).where(_filtro(segmento))
    if q and q.strip():
        t = f"%{q.strip()}%"
        base = base.where(or_(Respaldo.codigo.ilike(t), Rifa.codigo.ilike(t), Rifa.nombre_premio.ilike(t)))
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    filas = db.execute(
        base.order_by(Respaldo.activado_en.desc().nulls_first(), Respaldo.codigo)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    ).all()
    conteos = {
        s: db.scalar(select(func.count()).select_from(select(Respaldo.id).where(_filtro(s)).subquery()))
        for s in SEGMENTOS
    }
    return {"segmento": segmento, "segmentos": conteos, "filas": [_fila(db, r, x) for r, x in filas], "total": total}


def _pendientes(db: Session, r: Respaldo) -> list[dict[str, Any]]:
    filas = db.scalars(
        select(Aprobacion).where(
            Aprobacion.accion.in_([ACCION_TOPE, ACCION_ANULAR]),
            Aprobacion.objeto_id == r.codigo,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    return [
        {
            "codigo": a.codigo,
            "accion": a.accion,
            "datos": a.datos,
            "pidio": comun_dinero.persona(db, a.pedida_por),
            "pedida_en": reloj.en_zona(a.pedida_en),
        }
        for a in filas
    ]


def detalle(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    r, rifa = _respaldo(db, codigo)
    vendido = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[1]
    puede = {p: permisos.puede(db, lector, p) and not permisos.es_solo_lectura(lector) for p in comun.TODOS}
    todos = db.scalars(select(CasoRespaldo).where(CasoRespaldo.respaldo_id == r.id).order_by(CasoRespaldo.pedido_en))
    cuentas = fondo.cuentas_de(db, rifa, vendido)
    return {
        **_fila(db, r, rifa),
        "compromiso": {
            "texto": r.compromiso_texto,
            "huella": r.compromiso_huella,
            "version": r.compromiso_version,
            "firmante": r.firmante_nombre,
            "firmado_en": reloj.en_zona(r.firmado_en) if r.firmado_en else None,
        },
        "tope": {
            "general": servicio.tope(db),
            "aprobado": r.tope_aprobado,
            "pedido_en": reloj.en_zona(r.tope_pedido_en) if r.tope_pedido_en else None,
            "superado": servicio.supera_tope(db, rifa, r),
        },
        "poliza": {**r.poliza, "estado": r.poliza_estado} if r.poliza else None,
        "cuentas": {**cuentas, "pondria_el_fondo": max(0, r.cubre_hasta - cuentas["guardado"])},
        "todos_los_casos": [_caso(db, c, rifa, lector) for c in todos],
        "aprobaciones_pendientes": _pendientes(db, r),
        "motivo_final": r.motivo_final,
        "acciones": {
            "pedir_tope": puede[comun.GESTIONAR]
            and rifa.estado in servicio.ANTES_DE_PUBLICAR
            and servicio.supera_tope(db, rifa, r),
            "revisar_poliza": puede[comun.APROBAR] and r.poliza_estado == EstadoPolizaPropia.EN_REVISION,
            "anular": puede[comun.APROBAR] and r.estado in VIGENTES and rifa.estado in _ANULABLES,
        },
        "enlace": servicio.enlace(r.codigo) if r.activado_en else None,
    }


def _caso(db: Session, c: CasoRespaldo, rifa: Rifa, lector: Usuario) -> dict[str, Any]:
    e = db.get(Entrega, c.entrega_id)
    assert e is not None
    boleto = db.get(Boleto, e.boleto_id)
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == rifa.id))
    ap = db.get(Aprobacion, c.aprobacion_id) if c.aprobacion_id else None
    escribe = not permisos.es_solo_lectura(lector)
    gestiona = escribe and permisos.puede(db, lector, comun.GESTIONAR)
    disponible = d.valor if d is not None else None
    if c.aprobada_en is not None or c.valor_compra is None or disponible is None:
        de_ventas, de_fondo, queda = c.de_ventas, c.de_fondo, disponible
    else:
        de_ventas = min(c.valor_compra, disponible)
        de_fondo, queda = c.valor_compra - de_ventas, disponible - de_ventas
    cotizacion = dict(c.cotizacion) if c.cotizacion else None
    if cotizacion:
        cotizacion["precio_cercano"] = cotizacion["valor"] * 100 >= cotizacion["declarado"] * 85
    segunda = ap is not None and ap.estado == EstadoAprobacion.PENDIENTE
    permiso_compra = comun.PAGAR if segunda else comun.APROBAR
    return {
        "codigo": c.codigo,
        "estado": c.estado,
        "premio": {"nombre": por_premio.nombre(db, rifa, e), "valor": por_premio.valor(db, rifa, e), "orden": e.orden},
        "ganador": comun_dinero.persona(db, c.ganador_id),
        "boleto": boleto.numero if boleto else None,
        "motivo": c.motivo,
        "detalle": c.detalle,
        "direccion": c.direccion if gestiona and c.estado in CASO_ABIERTO else None,
        "pedido_en": reloj.en_zona(c.pedido_en),
        "vencio_en": reloj.en_zona(e.vence_en),
        "llamadas": [
            {
                "resultado": x.resultado,
                "nota": x.nota,
                "quien": comun_dinero.persona(db, x.hecha_por),
                "cuando": reloj.en_zona(x.hecha_en),
            }
            for x in _llamadas(db, c)
        ],
        "llamadas_minimas": int(parametro(db, "respaldo_llamadas_minimas")),
        "cotizacion": cotizacion,
        "respuesta_ganador": c.respuesta_ganador,
        "compra": {
            "valor": c.valor_compra,
            "de_ventas": de_ventas,
            "de_fondo": de_fondo,
            "queda_para_el_rifador": queda,
            "primera": comun_dinero.persona(db, c.primera_por),
            "segunda": comun_dinero.persona(db, c.segunda_por),
            "aprobacion": ap.codigo if ap else None,
            "aprobada_en": reloj.en_zona(c.aprobada_en) if c.aprobada_en else None,
        },
        "cita": {"fecha": c.cita_fecha, "franja": c.cita_franja} if c.cita_fecha else None,
        "recibido_en": reloj.en_zona(c.recibido_en) if c.recibido_en else None,
        "declaracion_recibida": e.declaracion_estado == EstadoDeclaracion.RECIBIDA,
        "entregado_en": reloj.en_zona(c.entregado_en) if c.entregado_en else None,
        "cobro": {"debia": c.de_fondo, "pago": c.cobrado, "debe": c.de_fondo - c.cobrado},
        "cancelado": {"cuando": reloj.en_zona(c.cancelado_en), "motivo": c.cancelado_motivo}
        if c.cancelado_en
        else None,
        "acciones": {
            "llamar": gestiona and c.estado in ANTES_DE_COMPRAR,
            "cotizar": gestiona and c.estado == C.POR_COTIZAR,
            "aprobar_compra": escribe
            and c.estado == C.POR_APROBAR
            and permisos.puede(db, lector, permiso_compra)
            and c.primera_por != lector.id,
            "rechazar_compra": escribe and c.estado == C.POR_APROBAR and permisos.puede(db, lector, comun.APROBAR),
            "rifador_entrego": gestiona and c.estado in ANTES_DE_COMPRAR,
            "entregar": gestiona and c.estado == C.COMPRA_APROBADA,
            "cobrar": escribe and c.de_fondo > c.cobrado and permisos.puede(db, lector, comun.PAGAR),
        },
    }


def detalle_caso(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    c = db.scalar(select(CasoRespaldo).where(CasoRespaldo.codigo == codigo.upper()))
    if c is None:
        raise NoEncontrado("No encontramos ese caso.", "CASO_NO_ENCONTRADO")
    r, rifa = db.get(Respaldo, c.respaldo_id), db.get(Rifa, c.rifa_id)
    assert r is not None and rifa is not None
    return {"respaldo": _fila(db, r, rifa), "caso": _caso(db, c, rifa, lector)}


def filas_reporte(db: Session) -> list[dict[str, Any]]:
    """Todos los respaldos emitidos, para el reporte en PDF, Excel y CSV. Sin datos de quien ganó."""
    salida = []
    q = (
        select(Respaldo, Rifa)
        .join(Rifa, Rifa.id == Respaldo.rifa_id)
        .where(Respaldo.activado_en.is_not(None))
        .order_by(Respaldo.codigo)
    )
    for r, rifa in db.execute(q):
        casos = db.scalars(
            select(CasoRespaldo).where(CasoRespaldo.respaldo_id == r.id, CasoRespaldo.aprobada_en.is_not(None))
        ).all()
        salida.append(
            {
                "codigo": r.codigo,
                "rifa": rifa.codigo,
                "premio": rifa.nombre_premio or "",
                "estado": servicio.TEXTO_ESTADO[EstadoRespaldo(r.estado)],
                "activado": reloj.en_zona(r.activado_en),
                "cubre": r.cubre_hasta,
                "usos": r.usos,
                "comprado": sum(c.valor_compra or 0 for c in casos),
                "de_ventas": sum(c.de_ventas for c in casos),
                "de_fondo": sum(c.de_fondo for c in casos),
                "cobrado": sum(c.cobrado for c in casos),
            }
        )
    return salida
