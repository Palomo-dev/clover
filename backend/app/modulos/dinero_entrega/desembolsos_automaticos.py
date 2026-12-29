"""Pagos que salen solos: hasta el tope, y solo si todo está en verde. En caso de duda, a una persona.

    evaluar(db, rifa, d) -> Evaluacion     # cada comprobación con su resultado; no cambia nada
    programar_pendientes(db) -> int        # los que están en verde quedan «Sale hoy 18:00»
    sacar(db) -> int                       # a la hora: vuelve a comprobar todo y manda la orden al banco
    frenar(db, actor, codigo, motivo)      # una persona lo detiene y pasa a la cola normal
    apagar(db, actor, motivo)              # interruptor general: inmediato, una persona. Encender: dos (parámetro)

El sistema nunca rechaza un pago: o sale, o lo decide una persona con el camino de siempre (`desembolsos`). Cada orden
sale una sola vez: la fila se bloquea, se vuelve a comprobar y cambia de estado en la misma transacción que la orden.
"""

import logging
import unicodedata
import uuid
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from app.modulos.dinero_entrega import comun, desembolsos, libro, por_premio
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import Desembolso, EstadoDesembolso, EstadoEntrega
from app.modulos.dinero_entrega.proveedores import banco
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import Rifa

log = logging.getLogger(__name__)
D = EstadoDesembolso
INTERRUPTOR = "pago_solo_encendido"


@dataclass
class Evaluacion:
    chequeos: list[dict[str, Any]]

    @property
    def en_verde(self) -> bool:
        return all(c["cumplido"] for c in self.chequeos)

    @property
    def faltan(self) -> list[str]:
        return [c["codigo"] for c in self.chequeos if not c["cumplido"]]

    def como_dict(self) -> dict[str, Any]:
        return {"en_verde": self.en_verde, "cuando": iso(reloj.ahora()), "chequeos": self.chequeos}


def tope(db: Session) -> int:
    """Nunca por encima del valor que exige dos personas."""
    return min(int(comun.parametro(db, "pago_solo_tope")), catalogo.parametros(db).umbral_doble_aprobacion)


def encendido(db: Session) -> bool:
    return comun.parametro(db, INTERRUPTOR) is True


def _igual(a: str | None, b: str | None) -> bool:
    def limpio(x: str | None) -> str:
        plano = unicodedata.normalize("NFKD", x or "").encode("ascii", "ignore").decode().lower()
        return "".join(c for c in plano if c.isalnum())

    return bool(limpio(a)) and limpio(a) == limpio(b)


@en_su_moneda
def evaluar(db: Session, rifa: Rifa, d: Desembolso) -> Evaluacion:
    salida: list[dict[str, Any]] = []

    def anotar(codigo: str, texto: str, cumplido: bool, si_no: str) -> None:
        salida.append({"codigo": codigo, "texto": texto if cumplido else si_no, "cumplido": bool(cumplido)})

    base = {c["codigo"]: c["cumplido"] for c in desembolsos.chequeos(db, rifa)}
    entregas = por_premio.activas(db, rifa.id)
    maximo, dias = tope(db), int(comun.parametro(db, "pago_solo_dias_cuenta"))
    anotar("encendido", "Los pagos solos están encendidos", encendido(db), "Los pagos solos están apagados")
    anotar(
        "valor",
        f"Vale {formato_pesos(d.valor)}, hasta {formato_pesos(maximo)}",
        0 < d.valor <= maximo,
        "No queda nada por pagar" if d.valor == 0 else f"Pasa de {formato_pesos(maximo)}: lo aprueban dos personas",
    )
    validadas = bool(entregas) and all(e.estado == EstadoEntrega.CERRADA for e in entregas)
    varias = len(entregas) > 1
    anotar(
        "actas_validadas",
        f"Las {len(entregas)} actas validadas" if varias else "El acta de entrega validada",
        validadas and base["acta_firmada"],
        "Falta validar actas de entrega",
    )
    anotar("sorteo_confirmado", "Resultado confirmado", base["sorteo_confirmado"], "El resultado no está confirmado")
    anotar("ganador_verificado", "Quien ganó, verificado", base["ganador_verificado"], "Falta verificar a quien ganó")
    anotar(
        "conciliacion",
        "Conciliación sin diferencias",
        base["conciliacion"] and desembolsos._partidas_abiertas(db, rifa.id) == 0,
        "Falta conciliar o hay diferencias por resolver",
    )
    por_pagar = -libro.saldos(db, rifa.id).get(libro.RIFADOR_POR_PAGAR, 0)
    anotar(
        "libro",
        "Las cuentas cuadran al peso",
        libro.cuadra(db, rifa.id)["cuadra"] and por_pagar == d.valor,
        "El valor no coincide con el libro contable",
    )
    asuntos = proveedores.obtener("asuntos_abiertos").de_rifa(db, rifa.id, rifa.rifador_id)
    anotar(
        "sin_reclamos",
        "Sin reclamos ni contracargos",
        asuntos is not None and asuntos["reclamos"] == 0 and base["sin_reclamos"],
        "Hay reclamos o contracargos abiertos",
    )
    anotar(
        "sin_alertas",
        "Sin alertas",
        asuntos is not None and asuntos["alertas"] == 0,
        "Hay alertas sin resolver",
    )
    cuenta = desembolsos._cuenta(db, rifa.rifador_id)
    perfil = db.get(PerfilRifador, rifa.rifador_id)
    anotar(
        "cuenta_del_rifador",
        "Cuenta verificada a nombre del rifador",
        cuenta is not None
        and cuenta.confirmada
        and (boveda.tiene_numero(cuenta.boveda_ref) or not banco().real)
        and perfil is not None
        and _igual(cuenta.titular, perfil.nombre_titular),
        "La cuenta no está verificada o está a otro nombre",
    )
    anotar(
        "cuenta_estable",
        f"La cuenta lleva más de {dias} días",
        cuenta is not None and (cuenta.verificada_en or cuenta.creada_en) < reloj.ahora() - timedelta(days=dias),
        f"El rifador cambió su cuenta hace menos de {dias} días",
    )
    anotar("no_es_el_primero", "Ya le hemos pagado antes", _ya_se_le_pago(db, rifa, d), "Es su primer pago")
    anotar(
        "sin_respaldo_usado",
        "No se usó el respaldo de entrega",
        not proveedores.obtener("respaldos").usado(db, rifa.id),
        "En esta rifa se usó el respaldo de entrega",
    )
    persona = db.get(Usuario, rifa.rifador_id)
    anotar(
        "rifador_al_dia",
        "Rifador al día",
        persona is not None
        and persona.activo
        and persona.eliminado_en is None
        and proveedores.obtener("sanciones").vigente(db, rifa.rifador_id) is None
        and not proveedores.obtener("bloqueos_cuenta").cuenta_bloqueada(db, rifa.rifador_id)
        and not proveedores.frenos(db, rifa.rifador_id),
        "El rifador tiene la cuenta frenada o una sanción",
    )
    anotar(
        "sin_freno",
        "Nadie lo frenó",
        d.frenado_en is None and d.retenido_en is None and d.intentos_transferencia == 0,
        "Alguien lo frenó o el banco ya devolvió este pago",
    )
    return Evaluacion(salida)


def _ya_se_le_pago(db: Session, rifa: Rifa, d: Desembolso) -> bool:
    hechos = (
        select(func.count())
        .select_from(Desembolso)
        .join(Rifa, Rifa.id == Desembolso.rifa_id)
        .where(
            Rifa.rifador_id == rifa.rifador_id,
            Desembolso.id != d.id,
            Desembolso.estado == D.TRANSFERIDO,
            Desembolso.valor > 0,
        )
    )
    return bool(db.scalar(hechos))


# ---- Programar -----------------------------------------------------------------------------------------------


def _hora(db: Session, clave: str) -> time:
    return time.fromisoformat(str(comun.parametro(db, clave)))


def proxima_salida(db: Session, desde: datetime | None = None) -> datetime:
    """Hoy a la hora de salida si es hábil y alcanza a frenarse; si no, el siguiente día hábil."""
    ahora = reloj.en_zona(desde or reloj.ahora())
    dia = ahora.date()
    if not catalogo.es_habil(db, dia) or ahora.time() >= _hora(db, "pago_solo_hora_limite"):
        dia += timedelta(days=1)
        while not catalogo.es_habil(db, dia):
            dia += timedelta(days=1)
    return datetime.combine(dia, _hora(db, "pago_solo_hora_salida"), tzinfo=reloj.ZONA_NEGOCIO)


def se_frena_hasta(db: Session, d: Desembolso) -> datetime | None:
    if d.programado_para is None:
        return None
    dia = reloj.en_zona(d.programado_para).date()
    return datetime.combine(dia, _hora(db, "pago_solo_hora_limite"), tzinfo=reloj.ZONA_NEGOCIO)


_CANDIDATOS = (D.POR_PEDIR, D.POR_APROBAR)


def programar(db: Session, rifa: Rifa, d: Desembolso) -> bool:
    """Si todo está en verde, el pago queda con fecha de salida. La fila ya viene bloqueada. Sin commit."""
    if d.estado not in _CANDIDATOS or d.programado_para is not None or d.frenado_en is not None:
        return False
    e = evaluar(db, rifa, d)
    if not e.en_verde:
        if d.evaluacion is None or {c["codigo"] for c in d.evaluacion["chequeos"] if not c["cumplido"]} != set(
            e.faltan
        ):
            d.evaluacion = e.como_dict()
        return False
    if d.estado == D.POR_PEDIR:
        ultima = max(por_premio.activas(db, rifa.id), key=lambda x: x.cerrada_en)  # type: ignore[arg-type,return-value]
        d.pedido_por, d.pedido_en, d.pedido_automatico = ultima.cerrada_por, reloj.ahora(), True
        plazo = int(comun.parametro(db, "desembolso_plazo_dias_habiles"))
        d.vence = catalogo.sumar_dias_habiles(db, reloj.ahora(), plazo)
        desembolsos._cambiar(db, d, D.POR_APROBAR, None, {"vence": iso(d.vence), "motivo": "todo_en_orden"})
    d.programado_para, d.evaluacion = proxima_salida(db), e.como_dict()
    datos = {"rifa_codigo": rifa.codigo, "desembolso": d.codigo, "valor": d.valor, "sale": iso(d.programado_para)}
    auditoria.registrar(db, "desembolso.programado", "desembolso", d.codigo, None, {**datos, "chequeos": e.chequeos})
    eventos.publicar(db, "dinero.pago_programado", {**datos, "rifador_id": str(rifa.rifador_id)})
    return True


def programar_pendientes(db: Session) -> int:
    if not encendido(db):
        return 0
    desembolsos.sincronizar_todos(db)
    hechos = 0
    ids = db.scalars(
        select(Desembolso.id).where(
            Desembolso.estado.in_([str(e) for e in _CANDIDATOS]),
            Desembolso.programado_para.is_(None),
            Desembolso.frenado_en.is_(None),
            Desembolso.retenido_en.is_(None),
            Desembolso.intentos_transferencia == 0,
            Desembolso.valor.between(1, tope(db)),
        )
    ).all()
    for id_ in ids:
        d = _bloquear(db, id_)
        rifa = db.get(Rifa, d.rifa_id) if d is not None else None
        if d is not None and rifa is not None:
            hechos += programar(db, rifa, d)
        db.commit()
    return hechos


def _bloquear(db: Session, id_: uuid.UUID) -> Desembolso | None:
    """La fila bloqueada, o None si otro proceso ya la está trabajando."""
    return db.scalar(
        select(Desembolso)
        .where(Desembolso.id == id_)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )


# ---- Salir ----------------------------------------------------------------------------------------------------


def a_una_persona(db: Session, rifa: Rifa, d: Desembolso, motivo: str, faltan: list[str], actor: Any = None) -> None:
    """Quita la fecha: el pago sigue por aprobar y lo ve una persona. El sistema nunca lo rechaza."""
    d.programado_para = None
    datos = {"rifa_codigo": rifa.codigo, "desembolso": d.codigo, "motivo": motivo, "faltan": faltan}
    auditoria.registrar(db, "desembolso.a_una_persona", "desembolso", d.codigo, actor, datos)
    eventos.publicar(db, "dinero.pago_a_una_persona", {**datos, "valor": d.valor, "rifador_id": str(rifa.rifador_id)})


def sacar(db: Session) -> int:
    """Manda al banco los pagos cuya hora llegó. Se puede correr las veces que sea: cada orden sale una sola vez."""
    ahora, hechos = reloj.ahora(), 0
    ids = db.scalars(
        select(Desembolso.id).where(Desembolso.programado_para <= ahora, Desembolso.estado == D.POR_APROBAR)
    ).all()
    db.commit()
    for id_ in ids:
        try:
            hechos += _sacar_uno(db, id_)
            db.commit()
        except Exception as error:  # el banco no respondió o algo cambió: lo ve una persona
            db.rollback()
            log.exception("Pago solo %s", id_)
            d = _bloquear(db, id_)
            if d is not None and d.estado == D.POR_APROBAR and d.programado_para is not None:
                rifa = db.get(Rifa, d.rifa_id)
                assert rifa is not None
                codigo = error.codigo if isinstance(error, ErrorClover) else "ERROR_DEL_BANCO"
                a_una_persona(db, rifa, d, "no_salio", [codigo])
            db.commit()
    return hechos


def _sacar_uno(db: Session, id_: uuid.UUID) -> bool:
    d = _bloquear(db, id_)
    if d is None or d.estado != D.POR_APROBAR or d.programado_para is None or d.programado_para > reloj.ahora():
        return False
    rifa = db.get(Rifa, d.rifa_id)
    assert rifa is not None
    desembolsos._sincronizar(db, d)
    e = evaluar(db, rifa, d)
    d.evaluacion = e.como_dict()
    if not e.en_verde:
        a_una_persona(db, rifa, d, "cambio_antes_de_salir", e.faltan)
        return False
    d.aprobado_por_sistema, d.aprobado_en, d.aprobaciones_requeridas = True, reloj.ahora(), 0
    auditoria.registrar(
        db,
        "desembolso.aprobado_por_el_sistema",
        "desembolso",
        d.codigo,
        None,
        {"rifa": rifa.codigo, "valor": d.valor, "chequeos": e.chequeos},
    )
    desembolsos._transferir(db, rifa, d, None)
    return True


# ---- Personas: frenar uno, apagarlos todos ----------------------------------------------------------------------


def _motivo(texto: str | None) -> str:
    limpio = (texto or "").strip()
    if len(limpio) < 10:
        raise ErrorClover("MOTIVO_REQUERIDO", "Escribe el motivo con al menos 10 caracteres.", 422)
    return limpio


def frenar(db: Session, actor: Usuario, codigo: str, motivo: str | None) -> dict[str, Any]:
    desembolsos._exigir_escritura(db, actor, "finanzas.pedir")
    rifa, d = desembolsos._obtener(db, codigo, bloquear=True)
    if d.programado_para is None or d.estado != D.POR_APROBAR:
        raise Conflicto("PAGO_NO_PROGRAMADO", "Este pago no está por salir solo.", detalles={"estado": d.estado})
    hasta = se_frena_hasta(db, d)
    if hasta is not None and reloj.ahora() >= hasta:
        raise Conflicto(
            "FRENO_FUERA_DE_HORA",
            f"Este pago se podía frenar hasta las {hasta:%H:%M}. Si hay un problema, retenlo ya mismo.",
            detalles={"hasta": iso(hasta)},
        )
    d.frenado_motivo, d.frenado_en, d.frenado_por = _motivo(motivo), reloj.ahora(), actor.id
    a_una_persona(db, rifa, d, "frenado", ["sin_freno"], actor)
    db.commit()
    salida = desembolsos.detalle(db, codigo, actor)
    salida["mensaje"] = "Pago frenado. Ahora lo aprueba una persona. Queda en la bitácora."
    return salida


def apagar(db: Session, actor: Usuario, motivo: str | None) -> dict[str, Any]:
    """Una sola persona, ya mismo. Los pagos con fecha pasan a la cola de siempre."""
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    permisos.exigir(db, actor, "finanzas.pedir", "finanzas.aprobar")
    texto = _motivo(motivo)
    param = db.get(Parametro, INTERRUPTOR, with_for_update=True)
    if param is None:
        raise ErrorClover("PARAMETRO_INEXISTENTE", "Falta sembrar el interruptor de los pagos solos.", 500)
    if param.valor is not False:
        param.valor, param.actualizado_en = False, reloj.ahora()
        auditoria.registrar(
            db,
            "configuracion.parametro_cambiado",
            "parametro",
            INTERRUPTOR,
            actor,
            {"antes": True, "despues": False, "motivo": texto},
        )
        eventos.publicar(db, "dinero.pagos_solos_apagados", {"motivo": texto, "actor_id": str(actor.id)})
    db.commit()
    for id_ in db.scalars(select(Desembolso.id).where(Desembolso.programado_para.is_not(None), _VIVO)).all():
        d = _bloquear(db, id_)
        rifa = db.get(Rifa, d.rifa_id) if d is not None else None
        if d is not None and rifa is not None and d.estado == D.POR_APROBAR and d.programado_para is not None:
            a_una_persona(db, rifa, d, "apagado", ["encendido"], actor)
        db.commit()
    return estado(db)


_VIVO = Desembolso.estado == D.POR_APROBAR


def estado(db: Session) -> dict[str, Any]:
    """Cómo está el interruptor y qué sale hoy."""
    hoy = reloj.hoy_bogota()
    programados = db.scalars(select(Desembolso).where(_VIVO, Desembolso.programado_para.is_not(None))).all()
    de_hoy = [d for d in programados if d.programado_para and reloj.en_zona(d.programado_para).date() == hoy]
    return {
        "encendido": encendido(db),
        "tope": tope(db),
        "tope_texto": formato_pesos(tope(db)),
        "hora_salida": str(comun.parametro(db, "pago_solo_hora_salida")),
        "hora_limite": str(comun.parametro(db, "pago_solo_hora_limite")),
        "salen_hoy": len(de_hoy),
        "valor_hoy": sum(d.valor for d in de_hoy),
        "programados": len(programados),
        "salieron_solos": db.scalar(
            select(func.count()).select_from(Desembolso).where(Desembolso.aprobado_por_sistema.is_(True))
        ),
        "nota": "Apagarlos es inmediato. Para encenderlos, dos personas cambian el parámetro «pago_solo_encendido».",
    }


# ---- Lo que ven las pantallas ------------------------------------------------------------------------------------


def es_solo(d: Desembolso) -> bool:
    return d.aprobado_por_sistema or (d.programado_para is not None and d.estado == D.POR_APROBAR)


def bloque(db: Session, d: Desembolso) -> dict[str, Any]:
    """«Por qué salió solo» o por qué lo ve una persona."""
    programado = d.programado_para if d.estado == D.POR_APROBAR else None
    if d.aprobado_por_sistema:
        clave = {D.TRANSFERIDO: "pagado", D.DEVUELTO_BANCO: "no_llego"}.get(D(d.estado), "enviado")
    elif programado is not None:
        clave = "sale_hoy" if reloj.en_zona(programado).date() == reloj.hoy_bogota() else "programado"
    else:
        clave = "frenado" if d.frenado_en else "una_persona"
    hasta = se_frena_hasta(db, d) if programado is not None else None
    return {
        "estado": clave,
        "texto": _texto(clave, programado),
        "programado_para": iso(programado),
        "se_frena_hasta": iso(hasta),
        "chequeos": (d.evaluacion or {}).get("chequeos", []),
        "comprobado_en": (d.evaluacion or {}).get("cuando"),
        "frenado": {"quien": comun.persona(db, d.frenado_por), "cuando": iso(d.frenado_en), "motivo": d.frenado_motivo}
        if d.frenado_en
        else None,
    }


def _texto(clave: str, programado: datetime | None) -> str:
    if clave in ("sale_hoy", "programado") and programado is not None:
        cuando = reloj.en_zona(programado)
        dia = "hoy" if clave == "sale_hoy" else f"el {cuando:%d/%m/%Y}"
        return f"Aprobado por el sistema · Sale {dia} {cuando:%H:%M}"
    return {
        "enviado": "Aprobado por el sistema · En el banco",
        "pagado": "Aprobado por el sistema · Pagado",
        "no_llego": "No llegó: el banco lo devolvió. Ahora lo ve una persona",
        "frenado": "Una persona lo frenó",
    }.get(clave, "Lo aprueba una persona")


def al_cerrar_entrega(db: Session, datos: dict[str, Any]) -> None:
    """`entrega.cerrada`: si la rifa ya está liquidada y todo está en orden, el pago queda con fecha de una vez."""
    if not encendido(db):
        return
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    if rifa is None or desembolsos.asegurar(db, rifa) is None:
        return
    db.flush()
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == rifa.id).with_for_update())
    if d is not None and d.retenido_en is None:
        programar(db, rifa, d)
