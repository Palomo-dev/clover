"""Panel · A5 Autorizaciones: radicar ante el operador, registrar su respuesta, desistir y la cola de trámites.

Contrato (lo usan las rutas del panel y del ensayo):

    radicar(db, codigo, actor, radicacion=None) -> dict
        Sin cuerpo: radica con el adaptador del modo grabado en la rifa (simulado: responde al instante).
        Con `radicado`: radicación propia escrita a mano; el trámite queda «enviado» esperando respuesta.
        Con `esperar_respuesta` (solo fuera de producción, modo simulado): el operador simulado radica y no
        responde; la rifa queda «radicada».
    respuesta_operador(db, codigo, actor, datos) -> dict      # autorizada | con_observaciones | negada
    desistir(db, codigo, actor, motivo_codigo, motivo_detalle) -> dict    # radicada o aprobada → devuelta
    simular_respuesta(db, codigo, actor, tipo, demora_dias, registrar=False) -> dict   # ensayo
    cola(db, pag, paso, modo, loteria, q) -> Pagina[dict]     # GET /admin/tramites

Pasos de la cola (supuesto de pantalla, panel/g1.md A5):
- por_radicar: rifa aprobada. Vence a los PLAZO_RADICAR_DIAS_HABILES días hábiles de la aprobación, 18:00.
- esperando: radicada y sin respuesta del operador. Vence a los PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES días
  hábiles del radicado.
- por_registrar: radicada y el operador ya respondió (en ensayo, `POST /ensayo/operador/{codigo}/respuesta`).
  Se registra el mismo día hábil, hasta las 18:00.
- autorizada: con número de autorización. negada: rechazada después de radicar.
Sin `paso`: los pendientes (por_radicar, esperando y por_registrar).
"""

from datetime import date, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import ModoOperador, obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso import asignaciones
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Loteria
from app.modulos.operador import servicio as operador
from app.modulos.operador.modelos import EstadoTramite, TramiteOperador
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import azar, ciclo, lugares, premios
from app.modulos.rifas import servicio as srv
from app.modulos.rifas.modelos import EstadoRifa, Rifa

E = EstadoRifa

LISTA_OBSERVACIONES = "observaciones"
LISTA_NEGACION = "negacion"
LISTA_DESISTIR = "desistir"
MODO_SIMULADO = "simulado"
DETALLE_SIMULADO = "Respuesta simulada del operador."

PASOS = ("por_radicar", "esperando", "por_registrar", "autorizada", "negada")
ESTADOS_AUTORIZADOS = (
    E.AUTORIZADA,
    E.EN_VENTA,
    E.VENTAS_CERRADAS,
    E.GANADOR_NO_VENDIDO,
    E.SORTEADA,
    E.PREMIO_ENTREGADO,
    E.LIQUIDADA,
)


def _rifa_bloqueada(db: Session, codigo: str) -> Rifa:
    # FOR NO KEY UPDATE: si el adaptador falla, el trámite «fallido» se guarda en otra transacción que
    # referencia esta fila; un FOR UPDATE completo la bloquearía.
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo.upper()).with_for_update(key_share=True))
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def _datos_radicacion(db: Session, rifa: Rifa) -> dict[str, Any]:
    lot = srv._loteria(db, rifa.loteria_codigo)
    return {
        "rifa": rifa.codigo,
        "premio": rifa.nombre_premio,
        "valor_premio": rifa.valor_premio,
        "premios": [
            {"orden": p.orden, "nombre": p.nombre, "categoria": p.categoria, "valor": p.valor}
            for p in premios.de_rifa(db, rifa.id)
        ],
        "cantidad_boletos": rifa.cantidad_boletos,
        "precio_boleto": rifa.precio_boleto,
        "total_emitido": rifa.total_emitido,
        "tipo_sorteo": rifa.tipo_sorteo,
        "loteria": lot.nombre if lot else rifa.loteria_codigo,
        "fecha_sorteo": srv.bogota(rifa.fecha_sorteo).isoformat() if rifa.fecha_sorteo else None,
        "poliza": rifa.poliza_numero,
        "comprobante_derechos": rifa.comprobante_derechos,
        "autoridad": lugares.autoridad(db, rifa),
        "anio": reloj.hoy_bogota().year,
    }


def _liquidar_derechos(db: Session, rifa: Rifa, actor: Usuario) -> None:
    datos = {
        "rifa": rifa.codigo,
        "radicado": rifa.radicado,
        "derechos": rifa.derechos_pagados,
        "comprobante": rifa.comprobante_derechos,
    }
    if rifa.modo_operador == MODO_SIMULADO:
        operador.tramitar(
            db, rifa.modo_operador, "liquidar_derechos", datos, rifa_id=rifa.id, rifador_id=rifa.rifador_id, actor=actor
        )
    else:  # aliado o propio sin integración: queda enviado para hacerlo a mano
        operador.registrar_envio(
            db,
            rifa.modo_operador,
            "liquidar_derechos",
            datos,
            None,
            rifa_id=rifa.id,
            rifador_id=rifa.rifador_id,
            actor=actor,
            mensaje="Liquidación de derechos por enviar a mano.",
        )


def _autorizar(db: Session, rifa: Rifa, numero: str, actor: Usuario, motivo: str) -> None:
    rifa.numero_autorizacion = numero
    rifa.autorizada_en = reloj.ahora()
    ciclo.cambiar_estado(db, rifa, E.AUTORIZADA, actor, motivo, {"numero_autorizacion": numero})
    _liquidar_derechos(db, rifa, actor)


def radicar(db: Session, codigo: str, actor: Usuario, radicacion: dict[str, Any] | None = None) -> dict[str, Any]:
    rifa = _rifa_bloqueada(db, codigo)
    ciclo.validar_transicion(rifa, E.RADICADA)
    radicacion = {k: v for k, v in (radicacion or {}).items() if v is not None}
    lugares.anotar_autoridad(db, rifa)
    datos = _datos_radicacion(db, rifa)
    radicado_manual = str(radicacion.get("radicado") or "").strip()
    esperar = bool(radicacion.get("esperar_respuesta"))
    devolucion = None
    if radicado_manual:
        fecha: datetime = radicacion.get("fecha") or reloj.ahora()
        if fecha.tzinfo is None:
            fecha = fecha.replace(tzinfo=reloj.ZONA_NEGOCIO)
        if fecha > reloj.ahora():
            raise ErrorClover(
                "FECHA_FUTURA", "La fecha de radicación no puede ser posterior a hoy.", 422, {"campo": "fecha"}
            )
        datos.update(
            {
                "manual": True,
                "radicado": radicado_manual,
                "fecha": srv.bogota(fecha).isoformat(),
                "comprobante_ref": radicacion.get("comprobante_ref"),
            }
        )
        operador.registrar_envio(
            db,
            rifa.modo_operador,
            "radicar_rifa",
            datos,
            radicado_manual,
            rifa_id=rifa.id,
            rifador_id=rifa.rifador_id,
            actor=actor,
            mensaje="Radicado escrito por quien radicó.",
        )
        rifa.radicado = radicado_manual
        ciclo.cambiar_estado(
            db,
            rifa,
            E.RADICADA,
            actor,
            "Radicada ante el operador (radicado escrito a mano)",
            {"radicado": radicado_manual, "modo": rifa.modo_operador, "manual": True},
        )
        mensaje = f"Radicado registrado: {radicado_manual}. Queda en la bitácora."
    else:
        if esperar:
            if not obtener_settings().permite_herramientas_de_ensayo:
                raise ErrorClover(
                    "ESCENARIO_SOLO_EN_ENSAYO",
                    "Esperar la respuesta simulada solo existe en el entorno de ensayo.",
                    422,
                )
            if rifa.modo_operador != MODO_SIMULADO:
                raise Conflicto(
                    "MODO_NO_SIMULADO",
                    "Solo el operador simulado puede radicar sin responder.",
                    detalles={"modo": rifa.modo_operador},
                )
            datos["esperar_respuesta"] = True
        _, resp = operador.tramitar(
            db, rifa.modo_operador, "radicar_rifa", datos, rifa_id=rifa.id, rifador_id=rifa.rifador_id, actor=actor
        )
        rifa.radicado = resp.radicado
        ciclo.cambiar_estado(
            db,
            rifa,
            E.RADICADA,
            actor,
            "Radicada ante el operador",
            {"radicado": resp.radicado, "modo": rifa.modo_operador},
        )
        if resp.pendiente:
            mensaje = f"Trámite radicado: {resp.radicado}. Queda en la bitácora."
        elif resp.aprobado:
            _autorizar(
                db,
                rifa,
                resp.numero_autorizacion or "",
                actor,
                f"Autorizada por el operador · {resp.numero_autorizacion}",
            )
            mensaje = f"Autorización registrada: {resp.numero_autorizacion}. Queda en la bitácora."
        else:
            motivo = resp.mensaje or "El operador no autorizó la rifa."
            devolucion = srv._rechazar(db, rifa, motivo, None, actor)
            mensaje = "El operador no autorizó la rifa. Queda en la bitácora."
    db.commit()
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "mensaje": mensaje,
        "radicado": rifa.radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "devolucion": devolucion,
    }


def _tramite_pendiente(db: Session, rifa: Rifa) -> TramiteOperador | None:
    t = operador.tramites_de_radicacion(db, [rifa.id]).get(rifa.id)
    return t if t is not None and t.estado == EstadoTramite.ENVIADO else None


def _texto(valor: Any) -> str:
    return str(valor or "").strip()


def respuesta_operador(db: Session, codigo: str, actor: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    """A5 · Registrar la respuesta del operador a una rifa radicada."""
    rifa = _rifa_bloqueada(db, codigo)
    if rifa.estado != E.RADICADA:
        raise Conflicto(
            "RIFA_NO_RADICADA",
            "Solo se registra la respuesta de una rifa radicada.",
            detalles={"estado": rifa.estado, "codigo": rifa.codigo},
        )
    tipo = datos.get("tipo")
    tramite = _tramite_pendiente(db, rifa)
    observacion = _texto(datos.get("observacion"))
    base = {
        "tipo": tipo,
        "fecha_resolucion": datos["fecha_resolucion"].isoformat() if datos.get("fecha_resolucion") else None,
        "vigente_hasta": datos["vigente_hasta"].isoformat() if datos.get("vigente_hasta") else None,
        "documento_ref": datos.get("documento_ref"),
        "observacion": observacion or None,
        "registrada_por": str(actor.id),
    }
    devolucion = None
    if tipo == "autorizada":
        numero = _texto(datos.get("numero"))
        if not numero:
            raise ErrorClover(
                "NUMERO_REQUERIDO",
                "Escribe el número de autorización tal como aparece en la resolución.",
                422,
                {"campo": "numero"},
            )
        if tramite is not None:
            operador.registrar_respuesta(db, tramite, EstadoTramite.APROBADO, base, numero, "Autorizada", actor)
        _autorizar(db, rifa, numero, actor, f"Autorizada por el operador · {numero}")
        mensaje = "Autorización registrada. Queda en la bitácora."
    elif tipo == "con_observaciones":
        if not observacion:
            raise ErrorClover(
                "OBSERVACION_REQUERIDA",
                "Copia la observación del operador tal como llegó.",
                422,
                {"campo": "observacion"},
            )
        motivo = catalogo_motivos.validar(
            db, LISTA_OBSERVACIONES, datos.get("motivo_codigo"), datos.get("motivo_detalle") or observacion
        )
        base.update({"motivo_codigo": motivo.codigo, "motivo_detalle": _texto(datos.get("motivo_detalle")) or None})
        if tramite is not None:
            operador.registrar_respuesta(db, tramite, EstadoTramite.RECHAZADO, base, None, "Con observaciones", actor)
        rifa.observaciones = observacion
        ciclo.cambiar_estado(
            db,
            rifa,
            E.DEVUELTA,
            actor,
            f"Observaciones del operador: {motivo.texto}",
            {"observaciones": observacion, "motivo_codigos": [motivo.codigo], "radicado": rifa.radicado},
        )
        mensaje = "Rifa devuelta con las observaciones del operador. Queda en la bitácora."
    elif tipo == "negada":
        detalle = _texto(datos.get("motivo_detalle")) or observacion
        motivo = catalogo_motivos.validar(db, LISTA_NEGACION, datos.get("motivo_codigo"), detalle)
        base.update({"motivo_codigo": motivo.codigo, "motivo_detalle": detalle})
        if tramite is not None:
            operador.registrar_respuesta(db, tramite, EstadoTramite.RECHAZADO, base, None, "Negada", actor)
        devolucion = srv._rechazar(
            db,
            rifa,
            f"Negada por el operador: {motivo.texto}",
            observacion or detalle,
            actor,
            {"motivo_codigos": [motivo.codigo], "motivo_detalle": detalle, "radicado": rifa.radicado},
        )
        mensaje = "Negación registrada. Queda en la bitácora."
    else:
        raise ErrorClover(
            "TIPO_RESPUESTA_INVALIDO",
            "Elige la respuesta: autorizada, con observaciones o negada.",
            422,
            {"campo": "tipo"},
        )
    db.commit()
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "mensaje": mensaje,
        "radicado": rifa.radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "devolucion": devolucion,
        "tramite": fila(db, rifa),
    }


def desistir(
    db: Session, codigo: str, actor: Usuario, motivo_codigo: str | None, motivo_detalle: str | None
) -> dict[str, Any]:
    """A5 · Desistir del trámite: la rifa aprobada o radicada vuelve a «devuelta» (Con observaciones)."""
    rifa = _rifa_bloqueada(db, codigo)
    if rifa.estado not in (E.APROBADA, E.RADICADA):
        raise Conflicto(
            "DESISTIMIENTO_NO_PERMITIDO",
            "Solo se desiste del trámite de una rifa aprobada o radicada.",
            detalles={"estado": rifa.estado, "codigo": rifa.codigo},
        )
    motivo = catalogo_motivos.validar(db, LISTA_DESISTIR, motivo_codigo, motivo_detalle)
    detalle = _texto(motivo_detalle)
    tramite = _tramite_pendiente(db, rifa) if rifa.estado == E.RADICADA else None
    if tramite is not None:
        operador.registrar_respuesta(
            db,
            tramite,
            EstadoTramite.RECHAZADO,
            {"tipo": "desistido", "motivo_codigo": motivo.codigo, "motivo_detalle": detalle},
            None,
            "Desistido",
            actor,
        )
    radicado = rifa.radicado
    rifa.radicado = None
    rifa.observaciones = detalle
    ciclo.cambiar_estado(
        db,
        rifa,
        E.DEVUELTA,
        actor,
        f"Se desistió del trámite: {motivo.texto}",
        {"motivo_codigos": [motivo.codigo], "motivo_detalle": detalle, "radicado": radicado},
    )
    db.commit()
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "mensaje": "Se desistió del trámite. La rifa vuelve al rifador. Queda en la bitácora.",
        "radicado": radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "devolucion": None,
    }


def simular_respuesta(
    db: Session, codigo: str, actor: Usuario, tipo: str, demora_dias: int, registrar: bool = False
) -> dict[str, Any]:
    """Ensayo · El operador simulado responde a una rifa radicada que espera respuesta. La respuesta queda
    «por registrar» (o se registra de una vez con `registrar`). `sin_respuesta` solo deja la demora."""
    rifa = _rifa_bloqueada(db, codigo)
    if rifa.modo_operador != MODO_SIMULADO:
        raise Conflicto(
            "MODO_NO_SIMULADO",
            "Solo se simula la respuesta del operador simulado.",
            detalles={"modo": rifa.modo_operador},
        )
    tramite = _tramite_pendiente(db, rifa) if rifa.estado == E.RADICADA else None
    if tramite is None:
        raise Conflicto(
            "SIN_TRAMITE_PENDIENTE",
            "Esta rifa no tiene un trámite radicado esperando respuesta.",
            detalles={"estado": rifa.estado, "codigo": rifa.codigo},
        )
    radicado_en = _radicado_en(db, rifa, tramite) or reloj.ahora()
    cuando = catalogo.sumar_dias_habiles(db, radicado_en, demora_dias) if demora_dias > 0 else radicado_en
    recibida: dict[str, Any] = {
        "tipo": tipo,
        "cuando": srv.bogota(cuando).isoformat(),
        "demora_dias": demora_dias,
        "fuera_de_plazo": demora_dias > srv.PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES,
        "simulada": True,
    }
    if tipo == "autorizada":
        recibida["numero"] = f"Res. 0000 de {srv.bogota(cuando).year}"
    elif tipo in ("con_observaciones", "negada"):
        recibida["observacion"] = DETALLE_SIMULADO
    if tipo == "sin_respuesta":
        tramite.respuesta = {**(tramite.respuesta or {}), "simulacion": recibida}
        db.flush()
    else:
        operador.recibir_respuesta(db, tramite, recibida, actor)
    db.commit()
    if registrar and tipo != "sin_respuesta":
        cuerpo: dict[str, Any] = {"tipo": tipo, "observacion": recibida.get("observacion")}
        if tipo == "autorizada":
            cuerpo["numero"] = recibida["numero"]
        else:
            cuerpo.update({"motivo_codigo": "otro", "motivo_detalle": DETALLE_SIMULADO})
        return respuesta_operador(db, codigo, actor, cuerpo)
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "mensaje": "Respuesta simulada recibida. Regístrala para seguir."
        if tipo != "sin_respuesta"
        else "El operador simulado sigue sin responder.",
        "radicado": rifa.radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "devolucion": None,
        "tramite": fila(db, rifa),
    }


# ---- Cola de trámites ---------------------------------------------------------------------------------


def _radicado_en(db: Session, rifa: Rifa, tramite: TramiteOperador | None) -> datetime | None:
    if tramite is not None and (tramite.solicitud or {}).get("fecha"):
        return datetime.fromisoformat(tramite.solicitud["fecha"])
    return srv.llegadas(db, [rifa.id], (E.RADICADA,)).get((rifa.id, E.RADICADA))


def _paso(rifa: Rifa, tramite: TramiteOperador | None) -> str:
    if rifa.estado == E.APROBADA:
        return "por_radicar"
    if rifa.estado == E.RADICADA:
        recibida = (tramite.respuesta or {}).get("recibida") if tramite is not None else None
        return "por_registrar" if recibida else "esperando"
    if rifa.estado == E.RECHAZADA:
        return "negada"
    return "autorizada"


def _vence_registro(cuando: datetime, libres: set[date]) -> datetime:
    """Registrar la respuesta el mismo día hábil hasta la hora límite (si llega después, el siguiente)."""
    local = cuando.astimezone(reloj.ZONA_NEGOCIO)
    limite = local.replace(
        hour=int(srv.HORA_LIMITE_TRAMITE[:2]), minute=int(srv.HORA_LIMITE_TRAMITE[3:]), second=0, microsecond=0
    )
    if local.weekday() < 5 and local.date() not in libres and local <= limite:
        return limite
    return srv.sumar_habiles(local, 1, srv.HORA_LIMITE_TRAMITE, libres)


def _filas(db: Session, rifas: list[Rifa]) -> list[dict[str, Any]]:
    ids = [r.id for r in rifas]
    tramites = operador.tramites_de_radicacion(db, ids)
    llegada = srv.llegadas(db, ids, (E.APROBADA, E.RADICADA, E.RECHAZADA))
    titulares = {
        p.usuario_id: p.nombre_titular
        for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_({r.rifador_id for r in rifas})))
    }
    codigos = {u.id: u.codigo for u in db.scalars(select(Usuario).where(Usuario.id.in_({r.rifador_id for r in rifas})))}
    lots = {lot.codigo: lot.nombre for lot in db.scalars(select(Loteria))}
    inicios = [v for v in llegada.values()]
    libres = srv.festivos_para(db, min(inicios) if inicios else None, srv.PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES)
    ahora = reloj.ahora()
    a_cargo = asignaciones.responsables(db, "autorizacion", [r.codigo for r in rifas])
    autorizan = lugares.autoridades_de(db, rifas)
    salida = []
    for r in rifas:
        t = tramites.get(r.id)
        paso = _paso(r, t)
        radicado_en = None
        if t is not None and (t.solicitud or {}).get("fecha"):
            radicado_en = datetime.fromisoformat(t.solicitud["fecha"])
        elif r.estado != E.APROBADA:
            radicado_en = llegada.get((r.id, E.RADICADA))
        recibida = (t.respuesta or {}).get("recibida") if t is not None else None
        recibido: datetime | None = None
        vence: datetime | None = None
        dias: dict[str, int] | None = None
        if paso == "por_radicar":
            recibido = llegada.get((r.id, E.APROBADA))
            if recibido is not None:
                vence = srv.sumar_habiles(recibido, srv.PLAZO_RADICAR_DIAS_HABILES, srv.HORA_LIMITE_TRAMITE, libres)
                dias = {
                    "transcurridos": srv.habiles_entre(recibido, ahora, libres),
                    "total": srv.PLAZO_RADICAR_DIAS_HABILES,
                }
        elif paso in ("esperando", "por_registrar"):
            recibido = radicado_en
            if radicado_en is not None:
                hasta = datetime.fromisoformat(recibida["cuando"]) if recibida else ahora
                vence = srv.sumar_habiles(
                    radicado_en, srv.PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES, srv.HORA_LIMITE_TRAMITE, libres
                )
                dias = {
                    "transcurridos": srv.habiles_entre(radicado_en, hasta, libres),
                    "total": srv.PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES,
                }
            if recibida:
                recibido = datetime.fromisoformat(recibida["cuando"])
                vence = _vence_registro(recibido, libres)
        elif paso == "autorizada":
            recibido = r.autorizada_en
        else:
            recibido = llegada.get((r.id, E.RECHAZADA))
        salida.append(
            {
                "rifa_codigo": r.codigo,
                "nombre": r.nombre_premio,
                "rifador": titulares.get(r.rifador_id, ""),
                "rifador_codigo": codigos.get(r.rifador_id),
                "estado": r.estado,
                "paso": paso,
                "modo": r.modo_operador,
                "tipo_sorteo": r.tipo_sorteo,
                "loteria": azar.nombre_sorteo(r, lots.get(r.loteria_codigo or "")),
                "loteria_codigo": r.loteria_codigo,
                "fecha_sorteo": srv.bogota(r.fecha_sorteo),
                "radicado": r.radicado or (t.radicado if t is not None and paso != "por_radicar" else None),
                "radicado_en": srv.bogota(radicado_en),
                "recibido": srv.bogota(recibido),
                "vence": srv.bogota(vence),
                "vencido": bool(vence is not None and ahora > vence),
                "dias_habiles": dias,
                "respuesta": recibida,
                "numero_autorizacion": r.numero_autorizacion,
                "autoriza": autorizan[r.id],
                "responsable": a_cargo.get(r.codigo) if paso not in ("autorizada", "negada") else None,
            }
        )
    return salida


def fila(db: Session, rifa: Rifa) -> dict[str, Any]:
    return _filas(db, [rifa])[0]


def cola(
    db: Session,
    pag: Paginacion,
    paso: str | None = None,
    modo: str | None = None,
    loteria: str | None = None,
    q: str | None = None,
) -> Pagina[dict[str, Any]]:
    # Las «Verificadas por Clover» no pasan por el operador: nunca entran en esta cola.
    consulta = (
        select(Rifa)
        .outerjoin(PerfilRifador, PerfilRifador.usuario_id == Rifa.rifador_id)
        .where(Rifa.modo_operador != ModoOperador.SIN_OPERADOR)
    )
    if paso == "por_radicar":
        consulta = consulta.where(Rifa.estado == E.APROBADA)
    elif paso in ("esperando", "por_registrar"):
        consulta = consulta.where(Rifa.estado == E.RADICADA)
    elif paso == "autorizada":
        consulta = consulta.where(Rifa.estado.in_(ESTADOS_AUTORIZADOS), Rifa.numero_autorizacion.is_not(None))
    elif paso == "negada":
        consulta = consulta.where(Rifa.estado == E.RECHAZADA, Rifa.radicado.is_not(None))
    else:
        consulta = consulta.where(Rifa.estado.in_((E.APROBADA, E.RADICADA)))
    if modo:
        consulta = consulta.where(Rifa.modo_operador == modo)
    for f in (srv._filtro_texto(q), srv._filtro_loteria(db, loteria)):
        if f is not None:
            consulta = consulta.where(f)
    if paso in ("autorizada", "negada"):
        total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
        rifas = list(
            db.scalars(
                consulta.order_by(Rifa.actualizada_en.desc(), Rifa.codigo).offset(pag.desde).limit(pag.por_pagina)
            )
        )
        return pag.armar(_filas(db, rifas), total)
    # Pendientes: colas cortas; se ordenan por vencimiento (el plazo se calcula con los días hábiles).
    filas = _filas(db, list(db.scalars(consulta.order_by(Rifa.codigo))))
    if paso in ("esperando", "por_registrar"):
        filas = [f for f in filas if f["paso"] == paso]
    lejano = datetime.max.replace(tzinfo=reloj.ZONA_NEGOCIO)
    filas.sort(key=lambda f: (f["vence"] or lejano, f["rifa_codigo"]))
    return pag.cortar(filas)
