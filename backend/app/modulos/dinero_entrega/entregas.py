"""Entrega del premio: ganador (C12–C14), rifador (R16) y panel (A8).

Contrato del módulo (lo usan otros archivos del módulo y, por `core/proveedores`, A6 y A9):

    asegurar_entrega(db, rifa) -> Entrega | None     crea la entrega cuando hay ganador confirmado; si una corrección
                                                     del resultado cambió el ganador, anula la vieja. No hace commit.
    entrega_de_rifa(db, codigo) -> Entrega | None
    ImplementacionEntregas                            interfaz `entregas` (pausar, reanudar, estado)
    trabajo_crear_entregas(db) / trabajo_vencer_entregas(db) / trabajo_purgar_identidad(db)

Toda escritura valida la máquina MAQUINA_ENTREGA, deja bitácora y hace commit al final.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, premio
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    IDENTIDAD_RESUELTA,
    MAQUINA_ENTREGA,
    MAQUINA_VERIFICACION,
    Acta,
    Entrega,
    EstadoDeclaracion,
    EstadoEntrega,
    ResultadoVerificacion,
    VerificacionGanador,
)
from app.modulos.dinero_entrega.proveedores import FOTO_POR_MOTIVO, SolicitudIdentidad, identidad_ganador
from app.modulos.operador import servicio as operador
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import EstadoSorteo, Sorteo

E = EstadoEntrega
V = ResultadoVerificacion

# Propósitos de archivo que acepta cada documento (los «_entrega» y «declaracion_jurada» los registra este módulo).
PROPOSITOS_IDENTIDAD = {"identidad"}
# A-13 (RQ-146): los documentos van solo en PDF. Fotos y firmas son imágenes (`foto_entrega`); la tarjeta de
# propiedad es un documento (`acta_entrega`, solo PDF); la declaración jurada, `declaracion_jurada` (solo PDF).
PROPOSITOS_FOTO_ACTA = {"foto_entrega"}
PROPOSITOS_DOCUMENTO_ACTA = {"acta_entrega"}
PROPOSITOS_DECLARACION = {"declaracion_jurada"}

ESTADOS_CON_GANADOR = {EstadoRifa.SORTEADA, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA}
ESTADOS_FINALES = {E.CERRADA, E.ANULADA, E.PRESCRITA}
ENVIO = "Por cuenta del rifador, sin costo para ti"
AVISO_ANTIFRAUDE = (
    "Reclamar tu premio no tiene costo. Nadie de Clover ni el rifador te va a pedir dinero para entregártelo."
)
TEXTO_DECLARACION_RIFADOR = (
    "Declaro bajo la gravedad de juramento que entregué el premio {premio}, nuevo y en su empaque, al titular del "
    "boleto N.º {numero} de la rifa {rifa}, autorizada por {autorizacion}, y que no le cobré ningún valor."
)


# ---- Creación y lectura -------------------------------------------------------------------------------


def _sorteo_con_ganador(db: Session, rifa_id: uuid.UUID) -> Sorteo | None:
    return db.scalar(
        select(Sorteo)
        .where(
            Sorteo.rifa_id == rifa_id,
            Sorteo.estado == EstadoSorteo.CONFIRMADO,
            Sorteo.boleto_ganador_id.is_not(None),
        )
        .order_by(Sorteo.intento.desc())
        .limit(1)
    )


def _activa(db: Session, rifa_id: uuid.UUID, bloquear: bool = False) -> Entrega | None:
    q = select(Entrega).where(Entrega.rifa_id == rifa_id, Entrega.estado != E.ANULADA)
    if bloquear:
        q = q.with_for_update()
    return db.scalar(q)


def _cambiar(
    db: Session, entrega: Entrega, hacia: EstadoEntrega, actor: Any, datos: dict[str, Any] | None = None
) -> None:
    desde = entrega.estado
    MAQUINA_ENTREGA.validar(desde, hacia)
    entrega.estado = hacia
    entrega.actualizada_en = reloj.ahora()
    auditoria.registrar(
        db,
        f"entrega.{hacia}",
        "entrega",
        entrega.codigo,
        actor,
        {"rifa": _rifa(db, entrega).codigo, "desde": desde, "hacia": str(hacia), **(datos or {})},
    )
    db.flush()


def _rifa(db: Session, entrega: Entrega) -> Rifa:
    rifa = db.get(Rifa, entrega.rifa_id)
    assert rifa is not None
    return rifa


def anular(db: Session, entrega: Entrega, motivo: str, actor: Any = None) -> None:
    if entrega.estado in ESTADOS_FINALES:
        return
    entrega.anulada_motivo = motivo
    _cambiar(db, entrega, E.ANULADA, actor, {"motivo": motivo})


def asegurar_entrega(db: Session, rifa: Rifa) -> Entrega | None:
    """Idempotente. No hace commit."""
    activa = _activa(db, rifa.id)
    if rifa.estado not in ESTADOS_CON_GANADOR:
        if activa is not None and activa.estado != E.CERRADA and rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
            anular(db, activa, "Una corrección del resultado dejó la rifa sin ganador vendido.")
        return None if activa is None or activa.estado == E.ANULADA else activa
    sorteo = _sorteo_con_ganador(db, rifa.id)
    if sorteo is None or sorteo.boleto_ganador_id is None or sorteo.confirmado_en is None:
        return activa
    if activa is not None:
        if activa.boleto_id == sorteo.boleto_ganador_id or activa.estado == E.CERRADA:
            return activa
        anular(db, activa, "Una corrección del resultado cambió el boleto ganador.")
    boleto = db.get(Boleto, sorteo.boleto_ganador_id)
    if boleto is None:
        return None
    confirmado = sorteo.confirmado_en
    plazo = premio.plazo_reclamo(db, sorteo.fecha_sorteo)  # A-02: desde la fecha del sorteo
    entrega = Entrega(
        id=uuid.uuid4(),
        rifa_id=rifa.id,
        sorteo_id=sorteo.id,
        boleto_id=boleto.id,
        ganador_id=boleto.titular_id,
        rifador_id=rifa.rifador_id,
        estado=E.IDENTIDAD_PENDIENTE,
        confirmado_en=confirmado,
        plazo_reclamo=plazo,
        # Mientras el ganador no reclame, la fecha límite es la del reclamo; al reclamar corre la del rifador.
        vence_en=plazo,
        declaracion_estado=EstadoDeclaracion.PENDIENTE,
        propuestas=0,
    )
    db.add(entrega)
    db.flush()
    db.refresh(entrega)
    codigo = premio.nuevo_codigo(entrega)  # A-18
    auditoria.registrar(
        db,
        "entrega.creada",
        "entrega",
        entrega.codigo,
        None,
        {"rifa": rifa.codigo, "intento": sorteo.intento, "vence": iso(entrega.vence_en)},
    )
    eventos.publicar(
        db,
        "entrega.creada",
        {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "ganador_id": str(entrega.ganador_id)},
    )
    _avisar(
        db,
        entrega.ganador_id,
        f"¡Ganaste la rifa {rifa.codigo}!",
        f"Tu boleto ganó {rifa.nombre_premio}. Tienes hasta el {comun.fecha_txt(entrega.plazo_reclamo.date())} para "
        "reclamarlo en tres pasos: 1. Verifica tu identidad. 2. Coordina la entrega. 3. Firma la declaración jurada. "
        f"Tu código de verificación es {codigo}: dáselo a quien te entregue el premio y a nadie más. "
        + AVISO_ANTIFRAUDE,
    )
    _avisar(
        db,
        entrega.rifador_id,
        f"Tu rifa {rifa.codigo} tiene ganador",
        f"El boleto N.º {_numero(db, rifa, boleto.numero)} ganó {rifa.nombre_premio}. El ganador tiene hasta el "
        f"{comun.fecha_txt(entrega.plazo_reclamo.date())} para reclamarlo. Al entregar el premio, pídele su código de "
        "verificación: sin él no se registra la entrega.",
    )
    return entrega


def _avisar(db: Session, usuario_id: uuid.UUID, asunto: str, cuerpo: str) -> None:
    """Notificación al usuario por su correo o celular (en ensayo va al buzón simulado). Nunca rompe la operación."""
    import contextlib

    from app.modulos.acceso.notificador import notificador

    u = db.get(Usuario, usuario_id)
    destino = (u.correo or u.celular) if u else None
    if destino:
        with contextlib.suppress(ErrorClover):
            notificador().enviar(db, "correo" if u and u.correo else "sms", destino, asunto, cuerpo)


def entrega_de_rifa(db: Session, codigo: str, bloquear: bool = False) -> Entrega | None:
    rifa = ciclo.obtener(db, codigo)
    entrega = asegurar_entrega(db, rifa)
    if entrega is not None and bloquear:
        db.flush()
        entrega = _activa(db, rifa.id, bloquear=True)
    return entrega


def _exigir(entrega: Entrega | None, mensaje: str = "Esta rifa todavía no tiene una entrega de premio.") -> Entrega:
    if entrega is None:
        raise NoEncontrado(mensaje, "ENTREGA_NO_ENCONTRADA")
    return entrega


def _de_ganador(db: Session, usuario: Usuario, boleto_id: uuid.UUID, bloquear: bool = False) -> Entrega:
    boleto = db.get(Boleto, boleto_id)
    if boleto is None or boleto.titular_id != usuario.id:
        raise NoEncontrado("No encontramos ese premio entre tus boletos.", "PREMIO_NO_ENCONTRADO")
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    asegurar_entrega(db, rifa)
    q = select(Entrega).where(Entrega.boleto_id == boleto_id, Entrega.estado != E.ANULADA)
    if bloquear:
        q = q.with_for_update()
    entrega = db.scalar(q)
    if entrega is None or entrega.ganador_id != usuario.id:
        raise NoEncontrado("Ese boleto no tiene un premio por reclamar.", "PREMIO_NO_ENCONTRADO")
    return entrega


def _de_rifador(db: Session, rifador: Usuario, codigo: str, bloquear: bool = False) -> Entrega:
    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    return _exigir(entrega_de_rifa(db, codigo, bloquear=bloquear))


def _no_pausada(entrega: Entrega) -> None:
    if entrega.pausada_en is not None:
        raise Conflicto(
            "ENTREGA_PAUSADA",
            "La entrega está en pausa mientras Clover revisa un caso. Te avisamos cuando siga.",
        )


# ---- C13 · Verificación del ganador -----------------------------------------------------------------


def enviar_verificacion(db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any]) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    _no_pausada(entrega)
    ahora = reloj.ahora()
    if entrega.estado == E.PRESCRITA or premio.sin_reclamar_a_tiempo(entrega, ahora):
        raise Conflicto(
            "PLAZO_VENCIDO",
            f"El plazo para reclamar venció el {comun.fecha_txt(entrega.plazo_reclamo.date())}. "
            "Si crees que es un error, abre un reclamo.",
        )
    if entrega.estado not in (E.IDENTIDAD_PENDIENTE, E.IDENTIDAD_RECHAZADA):
        raise Conflicto(
            "VERIFICACION_NO_DISPONIBLE",
            "Tu identidad ya está en revisión o verificada. No hace falta enviarla de nuevo.",
            detalles={"estado": entrega.estado},
        )
    autoriza = bool(datos.get("biometria_autorizada"))
    refs = {k: datos.get(k) for k in ("cedula_frente_ref", "cedula_reverso_ref", "selfie_ref")}
    intento = (
        db.scalar(
            select(func.count()).select_from(VerificacionGanador).where(VerificacionGanador.entrega_id == entrega.id)
        )
        or 0
    ) + 1
    if not autoriza:
        # Sin autorización biométrica: verificación en persona el día de la entrega (C13, decisión 11).
        ver = VerificacionGanador(
            entrega_id=entrega.id,
            intento=intento,
            resultado=V.EN_PERSONA,
            proveedor="en_persona",
            biometria_autorizada=False,
            enviada_en=ahora,
            resuelta_en=ahora,
        )
        db.add(ver)
        entrega.identidad_modalidad = "en_persona"
        entrega.vence_en = premio.plazo_entrega(db, ahora)
        _cambiar(db, entrega, E.POR_COORDINAR, usuario, {"verificacion": "en_persona"})
        db.commit()
        return reclamo(db, usuario, boleto_id)

    faltan = [
        n
        for n, k in (
            ("frente de la cédula", "cedula_frente_ref"),
            ("respaldo de la cédula", "cedula_reverso_ref"),
            ("selfie", "selfie_ref"),
        )
        if not refs[k]
    ]
    if faltan:
        raise ErrorClover(
            "VERIFICACION_INCOMPLETA",
            f"Faltan: {', '.join(faltan)}.",
            422,
            detalles={"faltan": faltan},
        )
    for ref in refs.values():
        archivos.validar_referencia(db, ref, usuario.id, PROPOSITOS_IDENTIDAD)
    boleto = db.get(Boleto, entrega.boleto_id)
    titular = db.get(Usuario, boleto.titular_id) if boleto else None
    respuesta = identidad_ganador().verificar(
        SolicitudIdentidad(
            cedula_frente_ref=str(refs["cedula_frente_ref"]),
            cedula_reverso_ref=str(refs["cedula_reverso_ref"]),
            selfie_ref=str(refs["selfie_ref"]),
            documento_titular=titular.numero_documento if titular else None,
            escenario=datos.get("escenario"),
            motivo_codigo=datos.get("motivo_codigo"),
        )
    )
    resultado = V(respuesta.resultado)
    if resultado == V.APROBADA and (respuesta.documento_coincide is False or respuesta.mayor_de_edad is False):
        resultado = V.EN_REVISION  # el proveedor aprobó pero algo no cuadra: lo mira una persona
    ver = VerificacionGanador(
        entrega_id=entrega.id,
        intento=intento,
        resultado=resultado,
        proveedor=identidad_ganador().nombre,
        referencia_proveedor=respuesta.referencia,
        cedula_frente_ref=refs["cedula_frente_ref"],
        cedula_reverso_ref=refs["cedula_reverso_ref"],
        selfie_ref=refs["selfie_ref"],
        biometria_autorizada=True,
        documento_coincide=respuesta.documento_coincide,
        documento_ultimos4=respuesta.documento_ultimos4,
        mayor_de_edad=respuesta.mayor_de_edad,
        motivo_codigo=respuesta.motivo_codigo if resultado == V.RECHAZADA else None,
        foto_a_repetir=FOTO_POR_MOTIVO.get(respuesta.motivo_codigo or "") if resultado == V.RECHAZADA else None,
        enviada_en=ahora,
        resuelta_en=ahora if resultado != V.EN_REVISION else None,
    )
    db.add(ver)
    if resultado == V.APROBADA:
        _aprobar_identidad(db, entrega, usuario, "proveedor")
    elif resultado == V.EN_REVISION:
        _cambiar(db, entrega, E.IDENTIDAD_EN_REVISION, usuario, {"intento": intento})
    else:
        _cambiar(db, entrega, E.IDENTIDAD_RECHAZADA, usuario, {"intento": intento, "motivo": respuesta.motivo_codigo})
    db.commit()
    return reclamo(db, usuario, boleto_id)


def _aprobar_identidad(db: Session, entrega: Entrega, actor: Any, modalidad: str) -> None:
    entrega.identidad_verificada_en = reloj.ahora()
    entrega.identidad_modalidad = modalidad
    entrega.vence_en = premio.plazo_entrega(db, entrega.identidad_verificada_en)
    _cambiar(db, entrega, E.POR_COORDINAR, actor, {"verificacion": modalidad})
    eventos.publicar(
        db, "entrega.ganador_verificado", {"rifa_codigo": _rifa(db, entrega).codigo, "entrega": entrega.codigo}
    )


def decidir_verificacion(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Revisión manual del ganador (panel). `decision`: aprobar | rechazar (con motivo de `rechazo_ganador`)."""
    entrega = _exigir(entrega_de_rifa(db, codigo, bloquear=True))
    if entrega.estado != E.IDENTIDAD_EN_REVISION:
        raise Conflicto("VERIFICACION_NO_PENDIENTE", "La verificación de este ganador no está en revisión manual.")
    ver = db.scalar(
        select(VerificacionGanador)
        .where(VerificacionGanador.entrega_id == entrega.id)
        .order_by(VerificacionGanador.intento.desc())
        .limit(1)
        .with_for_update()
    )
    assert ver is not None
    decision = datos.get("decision")
    nota = (datos.get("nota") or "").strip() or None
    ahora = reloj.ahora()
    if decision == "aprobar":
        MAQUINA_VERIFICACION.validar(ver.resultado, V.APROBADA)
        ver.resultado, ver.resuelta_en, ver.resuelta_por, ver.nota = V.APROBADA, ahora, actor.id, nota
        _aprobar_identidad(db, entrega, actor, "manual")
    elif decision == "rechazar":
        codigo_m, detalle = comun.validar_motivo(
            db, "rechazo_ganador", datos.get("motivo_codigo"), datos.get("motivo_detalle")
        )
        MAQUINA_VERIFICACION.validar(ver.resultado, V.RECHAZADA)
        ver.resultado, ver.resuelta_en, ver.resuelta_por = V.RECHAZADA, ahora, actor.id
        ver.motivo_codigo, ver.foto_a_repetir, ver.nota = codigo_m, FOTO_POR_MOTIVO.get(codigo_m), detalle or nota
        _cambiar(db, entrega, E.IDENTIDAD_RECHAZADA, actor, {"motivo": codigo_m})
    else:
        raise ErrorClover("DECISION_INVALIDA", "Elige aprobar o rechazar.", 422)
    db.commit()
    return detalle_panel(db, codigo, actor)


# ---- C14 / R16 · Coordinación ----------------------------------------------------------------------


def _franjas(db: Session) -> list[str]:
    return list(comun.parametro(db, "entrega_franjas"))


def _validar_fecha(db: Session, entrega: Entrega, fecha_txt: Any, desde: date, mensaje_desde: str) -> date:
    try:
        fecha = date.fromisoformat(str(fecha_txt))
    except ValueError as e:
        raise ErrorClover("FECHA_INVALIDA", "Escribe la fecha como AAAA-MM-DD.", 422) from e
    limite = entrega.vence_en.astimezone(reloj.ZONA_NEGOCIO).date()
    if fecha < desde:
        raise ErrorClover("FECHA_INVALIDA", mensaje_desde, 422, detalles={"desde": desde.isoformat()})
    if fecha > limite:
        raise ErrorClover(
            "FECHA_FUERA_DE_PLAZO",
            f"La fecha debe ser antes del {comun.fecha_txt(limite + timedelta(days=1))}.",
            422,
            detalles={"hasta": limite.isoformat()},
        )
    return fecha


def proponer_rifador(db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    entrega = _de_rifador(db, rifador, codigo, bloquear=True)
    _no_pausada(entrega)
    if entrega.estado not in (E.POR_COORDINAR, E.PROPUESTA_RIFADOR, E.PROPUESTA_GANADOR, E.AGENDADA):
        mensaje = (
            "Podrás coordinar la entrega cuando Clover verifique al ganador."
            if entrega.estado not in IDENTIDAD_RESUELTA
            else "La entrega ya no se puede reprogramar en este paso."
        )
        raise Conflicto("COORDINACION_NO_DISPONIBLE", mensaje, detalles={"estado": entrega.estado})
    errores: list[dict[str, str]] = []
    hoy = reloj.hoy_bogota()
    try:
        fecha = _validar_fecha(db, entrega, datos.get("fecha"), hoy, "Elige una fecha a partir de hoy.")
    except ErrorClover as e:
        errores.append({"campo": "fecha", "mensaje": e.mensaje})
        fecha = None
    franja = (datos.get("franja") or datos.get("hora") or "").strip()
    if not franja:
        errores.append({"campo": "franja", "mensaje": "Elige la hora de la entrega."})
    lugar = (datos.get("lugar") or "").strip()
    if len(lugar) < 10 or "," not in lugar:
        errores.append({"campo": "lugar", "mensaje": "Escribe la dirección completa, con ciudad."})
    quien = (datos.get("quien_entrega") or "").strip()
    if len(quien) < 3:
        errores.append({"campo": "quien_entrega", "mensaje": "Escribe quién va a entregar el premio."})
    telefono = "".join(c for c in str(datos.get("telefono") or "") if c.isdigit())
    if len(telefono) != 10:
        errores.append({"campo": "telefono", "mensaje": "Escribe un teléfono de 10 cifras."})
    if errores:
        raise ErrorClover(
            "PROPUESTA_INVALIDA",
            f"Te falta{'n' if len(errores) > 1 else ''} {len(errores)} dato{'s' if len(errores) > 1 else ''} para "
            "enviar la propuesta.",
            422,
            detalles={"campos": errores},
        )
    entrega.propuesta_por = "rifador"
    entrega.propuesta_fecha = fecha
    entrega.propuesta_franja = franja[:16]
    entrega.propuesta_lugar = lugar[:200]
    entrega.quien_entrega = quien[:120]
    entrega.telefono_entrega = telefono
    entrega.propuesta_comentario = (datos.get("comentario") or "").strip()[:200] or None
    entrega.propuesta_en = reloj.ahora()
    entrega.propuestas += 1
    entrega.agendada_en = None
    _cambiar(
        db, entrega, E.PROPUESTA_RIFADOR, rifador, {"fecha": fecha.isoformat() if fecha else None, "franja": franja}
    )
    db.commit()
    return vista_rifador(db, rifador, codigo)


def aceptar_ganador(db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any]) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    _no_pausada(entrega)
    if entrega.estado != E.PROPUESTA_RIFADOR:
        raise Conflicto("SIN_PROPUESTA", "No hay una propuesta del rifador por aceptar.")
    direccion = (datos.get("direccion") or "").strip()
    if direccion and len(direccion) < 10:
        raise ErrorClover("DIRECCION_INVALIDA", "Escribe la dirección completa, con ciudad.", 422)
    if direccion:
        entrega.direccion_ganador = direccion[:200]
    entrega.agendada_en = reloj.ahora()
    _cambiar(db, entrega, E.AGENDADA, usuario, {"acepto": "ganador"})
    eventos.publicar(db, "entrega.agendada", {"rifa_codigo": _rifa(db, entrega).codigo, "entrega": entrega.codigo})
    db.commit()
    return reclamo(db, usuario, boleto_id)


def contraproponer_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any]
) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    _no_pausada(entrega)
    if entrega.estado != E.PROPUESTA_RIFADOR:
        raise Conflicto("SIN_PROPUESTA", "Puedes proponer otra fecha cuando el rifador te mande una propuesta.")
    manana = reloj.hoy_bogota() + timedelta(days=1)
    fecha = _validar_fecha(db, entrega, datos.get("fecha"), manana, "Elige una fecha desde mañana.")
    franja = (datos.get("franja") or "").strip()
    if franja not in _franjas(db):
        raise ErrorClover(
            "FRANJA_INVALIDA", "Elige una de las franjas disponibles.", 422, detalles={"franjas": _franjas(db)}
        )
    comentario = (datos.get("comentario") or "").strip()
    if len(comentario) > 200:
        raise ErrorClover("COMENTARIO_LARGO", "El comentario puede tener hasta 200 caracteres.", 422)
    entrega.propuesta_por = "ganador"
    entrega.propuesta_fecha = fecha
    entrega.propuesta_franja = franja
    entrega.propuesta_comentario = comentario or None
    entrega.propuesta_en = reloj.ahora()
    entrega.propuestas += 1
    _cambiar(db, entrega, E.PROPUESTA_GANADOR, usuario, {"fecha": fecha.isoformat(), "franja": franja})
    db.commit()
    salida = reclamo(db, usuario, boleto_id)
    salida["mensaje"] = f"Enviamos tu propuesta. Te avisamos cuando {_nombre_rifador(db, entrega.rifador_id)} responda."
    return salida


def aceptar_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    entrega = _de_rifador(db, rifador, codigo, bloquear=True)
    _no_pausada(entrega)
    if entrega.estado != E.PROPUESTA_GANADOR:
        raise Conflicto("SIN_PROPUESTA", "No hay una propuesta del ganador por aceptar.")
    entrega.agendada_en = reloj.ahora()
    _cambiar(db, entrega, E.AGENDADA, rifador, {"acepto": "rifador"})
    eventos.publicar(db, "entrega.agendada", {"rifa_codigo": codigo.upper(), "entrega": entrega.codigo})
    db.commit()
    return vista_rifador(db, rifador, codigo)


# ---- R16 · Acta y declaraciones ---------------------------------------------------------------------


def _exige_tarjeta(db: Session, rifa: Rifa) -> bool:
    grupos = {g.lower() for g in comun.parametro(db, "entrega_tarjeta_propiedad_grupos")}
    categoria = (rifa.categoria or "").lower()
    if categoria in grupos:
        return True
    for c in catalogo.categorias(db, solo_usables=False):
        if categoria in (c.codigo.lower(), c.nombre.lower()) and c.grupo.lower() in grupos:
            return True
    return False


def _instante(valor: Any, campo: str) -> datetime:
    try:
        instante = datetime.fromisoformat(str(valor))
    except ValueError as e:
        raise ErrorClover("FECHA_INVALIDA", f"La hora de {campo} no es válida.", 422) from e
    return instante if instante.tzinfo else instante.replace(tzinfo=reloj.ZONA_NEGOCIO)


def registrar_acta(db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    entrega = _de_rifador(db, rifador, codigo, bloquear=True)
    _no_pausada(entrega)
    if entrega.estado not in (E.AGENDADA, E.CORRECCION_PEDIDA):
        raise Conflicto(
            "ACTA_NO_DISPONIBLE",
            "Podrás llenar el acta cuando la entrega esté confirmada con el ganador.",
            detalles={"estado": entrega.estado},
        )
    hoy = reloj.hoy_bogota()
    if entrega.estado == E.AGENDADA and entrega.propuesta_fecha and hoy < entrega.propuesta_fecha:
        raise Conflicto("ACTA_ANTES_DE_TIEMPO", "Podrás llenar el acta el día de la entrega.")
    rifa = _rifa(db, entrega)
    faltan: list[str] = []
    if not datos.get("foto_premio_ref"):
        faltan.append("Agrega la foto del premio entregado.")
    if _exige_tarjeta(db, rifa) and not datos.get("tarjeta_propiedad_ref"):
        faltan.append("Agrega la tarjeta de propiedad o el trámite de matrícula.")
    if not datos.get("firma_entrega_ref"):
        faltan.append("Falta la firma de quien entrega.")
    if not datos.get("firma_recibe_ref"):
        faltan.append("Falta la firma de quien recibe.")
    if not datos.get("declaracion_rifador_aceptada"):
        faltan.append("Marca la casilla de la declaración jurada.")
    if datos.get("foto_con_ganador_ref") and not datos.get("autoriza_fotos"):
        faltan.append("La foto con el ganador necesita su autorización.")
    if entrega.identidad_modalidad == "en_persona" and not datos.get("cedula_vista_en_persona"):
        faltan.append("Confirma que viste la cédula original del ganador.")
    pide_codigo = entrega.codigo_validado_en is None  # A-18: una vez validado, una corrección no lo vuelve a pedir
    if pide_codigo and not (datos.get("codigo_verificacion") or "").strip():
        faltan.append("Escribe el código de verificación que te da el ganador.")
    if faltan:
        raise ErrorClover(
            "ACTA_INCOMPLETA",
            f"Te falta{'n' if len(faltan) > 1 else ''} {len(faltan)} dato{'s' if len(faltan) > 1 else ''} para "
            "registrar la entrega.",
            422,
            detalles={"faltan": faltan},
        )
    for clave in ("foto_premio_ref", "foto_con_ganador_ref", "firma_entrega_ref", "firma_recibe_ref"):
        archivos.validar_referencia(db, datos.get(clave), rifador.id, PROPOSITOS_FOTO_ACTA)
    archivos.validar_referencia(db, datos.get("tarjeta_propiedad_ref"), rifador.id, PROPOSITOS_DOCUMENTO_ACTA)
    if pide_codigo:
        try:
            premio.exigir_codigo(db, entrega, datos.get("codigo_verificacion"))
        except ErrorClover:
            db.commit()  # el intento fallido queda contado
            raise
    ahora = reloj.ahora()
    for anterior in db.scalars(select(Acta).where(Acta.entrega_id == entrega.id, Acta.vigente.is_(True))):
        anterior.vigente = False
    db.flush()
    boleto = db.get(Boleto, entrega.boleto_id)
    texto = TEXTO_DECLARACION_RIFADOR.format(
        premio=rifa.nombre_premio or "",
        numero=_numero(db, rifa, boleto.numero if boleto else 0),
        rifa=rifa.codigo,
        autorizacion=rifa.numero_autorizacion or "la autorización del operador",
    )
    acta = Acta(
        entrega_id=entrega.id,
        entregado_en=_instante(datos.get("entregado_en") or ahora.isoformat(), "la entrega"),
        lugar=(datos.get("lugar") or entrega.propuesta_lugar or "")[:200],
        serial=(datos.get("serial") or "").strip()[:80] or None,
        foto_premio_ref=datos["foto_premio_ref"],
        foto_con_ganador_ref=datos.get("foto_con_ganador_ref"),
        tarjeta_propiedad_ref=datos.get("tarjeta_propiedad_ref"),
        autoriza_fotos=bool(datos.get("autoriza_fotos")),
        autoriza_publicar=bool(datos.get("autoriza_publicar")) and bool(datos.get("autoriza_fotos")),
        firma_entrega_ref=datos["firma_entrega_ref"],
        firma_entrega_en=_instante(datos.get("firma_entrega_en") or ahora.isoformat(), "la firma de quien entrega"),
        firma_recibe_ref=datos["firma_recibe_ref"],
        firma_recibe_en=_instante(datos.get("firma_recibe_en") or ahora.isoformat(), "la firma de quien recibe"),
        declaracion_rifador_texto=texto,
        cedula_vista_en_persona=bool(datos.get("cedula_vista_en_persona")),
        registrada_por=rifador.id,
        registrada_en=ahora,
        vigente=True,
    )
    db.add(acta)
    entrega.acta_registrada_en = ahora
    nuevo_plazo = entrega.declaracion_vence_en is None
    if nuevo_plazo:  # A-19: el plazo corre desde la (primera) entrega del premio; una corrección no lo mueve
        entrega.declaracion_vence_en = premio.plazo_declaracion(db, acta.entregado_en)
    db.flush()
    db.refresh(acta)
    _cambiar(db, entrega, E.ACTA_POR_REVISAR, rifador, {"acta": acta.numero})
    eventos.publicar(db, "entrega.acta_registrada", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo})
    if nuevo_plazo and entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        _avisar(
            db,
            entrega.rifador_id,
            f"Declaración jurada de la rifa {rifa.codigo}",
            "Registraste la entrega del premio. Tienes hasta el "
            f"{comun.fecha_txt(entrega.declaracion_vence_en)} para subir en PDF la declaración jurada del ganador. "
            "Si no la presentas a tiempo, no podrás tramitar nuevas rifas.",
        )
    db.commit()
    return vista_rifador(db, rifador, codigo)


def _subir_declaracion(db: Session, entrega: Entrega, actor: Usuario, ref: str | None) -> None:
    _no_pausada(entrega)
    if entrega.estado not in (E.AGENDADA, E.ACTA_POR_REVISAR, E.CORRECCION_PEDIDA):
        raise Conflicto("DECLARACION_NO_DISPONIBLE", "Disponible cuando acuerden la entrega.")
    if entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA and entrega.estado == E.ACTA_POR_REVISAR:
        raise Conflicto("DECLARACION_YA_RECIBIDA", "Ya recibimos la declaración. Clover la está revisando.")
    if not ref:
        raise ErrorClover("ARCHIVO_REQUERIDO", "Sube la declaración firmada.", 422)
    archivos.validar_referencia(db, ref, actor.id, PROPOSITOS_DECLARACION)
    entrega.declaracion_ref = ref
    entrega.declaracion_estado = EstadoDeclaracion.RECIBIDA
    entrega.declaracion_subida_en = reloj.ahora()
    entrega.declaracion_subida_por = actor.id
    entrega.declaracion_nota = None
    auditoria.registrar(
        db, "entrega.declaracion_recibida", "entrega", entrega.codigo, actor, {"rifa": _rifa(db, entrega).codigo}
    )


def subir_declaracion_ganador(db: Session, usuario: Usuario, boleto_id: uuid.UUID, ref: str | None) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    _subir_declaracion(db, entrega, usuario, ref)
    db.commit()
    return reclamo(db, usuario, boleto_id)


def subir_declaracion_rifador(db: Session, rifador: Usuario, codigo: str, ref: str | None) -> dict[str, Any]:
    entrega = _de_rifador(db, rifador, codigo, bloquear=True)
    _subir_declaracion(db, entrega, rifador, ref)
    db.commit()
    return vista_rifador(db, rifador, codigo)


def generar_codigo(db: Session, usuario: Usuario, boleto_id: uuid.UUID) -> dict[str, Any]:
    """A-18 · C12: el ganador pide un código nuevo. Se muestra UNA vez (y va al correo); el anterior deja de servir."""
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    if entrega.estado in ESTADOS_FINALES or premio.sin_reclamar_a_tiempo(entrega, reloj.ahora()):
        raise Conflicto("CODIGO_NO_DISPONIBLE", "Este premio ya no necesita código: está entregado o prescrito.")
    if entrega.codigo_validado_en is not None:
        raise Conflicto("CODIGO_YA_USADO", "Ya entregaste tu código al recibir el premio.")
    codigo = premio.nuevo_codigo(entrega)
    rifa = _rifa(db, entrega)
    auditoria.registrar(db, "entrega.codigo_generado", "entrega", entrega.codigo, usuario, {"rifa": rifa.codigo})
    _avisar(
        db,
        usuario.id,
        f"Tu nuevo código para reclamar el premio de {rifa.codigo}",
        f"Tu código de verificación es {codigo}. El anterior ya no sirve. Dáselo solo a quien te entregue el premio.",
    )
    db.commit()
    salida = reclamo(db, usuario, boleto_id)
    salida["codigo"] = codigo
    salida["mensaje"] = "Este es tu código nuevo. También te lo enviamos al correo; el anterior ya no sirve."
    return salida


def confirmar_recibido(db: Session, usuario: Usuario, boleto_id: uuid.UUID, confirmo: bool) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, bloquear=True)
    if not confirmo:
        raise ErrorClover(
            "CONFIRMACION_REQUERIDA", "Marca la casilla: «Recibí el premio nuevo, en su empaque y en buen estado.»", 422
        )
    if entrega.recibido_confirmado_en is not None:
        raise Conflicto("YA_CONFIRMADO", "Ya confirmaste que recibiste el premio.")
    if entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        raise Conflicto("FALTA_DECLARACION", "Sube primero tu declaración jurada firmada.")
    if (
        entrega.propuesta_fecha is None
        or reloj.hoy_bogota() < entrega.propuesta_fecha
        or entrega.estado
        not in (
            E.AGENDADA,
            E.ACTA_POR_REVISAR,
            E.CORRECCION_PEDIDA,
            E.CERRADA,
        )
    ):
        raise Conflicto("ANTES_DE_LA_ENTREGA", "Podrás confirmarlo el día acordado para la entrega.")
    entrega.recibido_confirmado_en = reloj.ahora()
    auditoria.registrar(
        db, "entrega.recibido_confirmado", "entrega", entrega.codigo, usuario, {"rifa": _rifa(db, entrega).codigo}
    )
    db.commit()
    return reclamo(db, usuario, boleto_id)


# ---- A8 · Panel ------------------------------------------------------------------------------------


REVISION = [
    ("acta_nombre_boleto", "El acta tiene el nombre del ganador y el número del boleto"),
    ("acta_firmas", "El acta tiene las firmas del rifador y del ganador"),
    ("declaracion_firmada", "La declaración juramentada está completa y firmada"),
    ("fecha_entrega", "La fecha de entrega es la acordada"),
    ("serial_factura", "El serial del premio coincide con la factura"),
]


def cerrar(db: Session, actor: Usuario, codigo: str, revisado: bool, revision: dict[str, bool]) -> dict[str, Any]:
    entrega = _exigir(entrega_de_rifa(db, codigo, bloquear=True))
    _no_pausada(entrega)
    if not revisado:
        raise ErrorClover(
            "REVISION_REQUERIDA", "Marca la casilla «Revisé el acta, la declaración juramentada y la foto.»", 422
        )
    if entrega.estado != E.ACTA_POR_REVISAR:
        raise Conflicto(
            "ENTREGA_NO_CERRABLE",
            "Solo se cierra una entrega con el acta registrada y por revisar.",
            detalles={"estado": entrega.estado},
        )
    if entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        raise Conflicto("FALTA_DECLARACION", "Falta la declaración juramentada del ganador.")
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    marcadas = {k: bool(revision.get(k)) for k, _ in REVISION}
    sin_marcar = [t for k, t in REVISION if not marcadas[k]]
    ahora = reloj.ahora()
    entrega.cerrada_en, entrega.cerrada_por, entrega.revision = ahora, actor.id, marcadas
    _cambiar(db, entrega, E.CERRADA, actor, {"sin_marcar": len(sin_marcar)})
    if rifa.estado == EstadoRifa.SORTEADA:
        ciclo.cambiar_estado(
            db, rifa, EstadoRifa.PREMIO_ENTREGADO, actor, motivo="entrega_cerrada", datos={"entrega": entrega.codigo}
        )
    acta = _acta_vigente(db, entrega)
    operador.tramitar(
        db,
        rifa.modo_operador,
        "registrar_entrega",
        {
            "rifa": rifa.codigo,
            "entrega": entrega.codigo,
            "acta": acta.numero if acta else None,
            "cerrada_en": ahora.isoformat(),
        },
        rifa.id,
        rifa.rifador_id,
        actor,
    )
    from app.modulos.dinero_entrega import desembolsos  # import tardío: desembolsos usa este módulo

    desembolsos.al_cerrar_entrega(db, rifa, actor)
    eventos.publicar(db, "entrega.cerrada", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo})
    _avisar(
        db,
        entrega.ganador_id,
        "Constancia de entrega de tu premio",
        f"Clover validó la entrega de {rifa.nombre_premio} (rifa {rifa.codigo}) el {comun.fecha_txt(ahora)}. "
        "Guardamos el acta y tu declaración.",
    )
    db.commit()
    salida = detalle_panel(db, codigo, actor)
    salida["sin_marcar"] = sin_marcar
    salida["mensaje"] = "Entrega cerrada. La rifa pasa a «Premio entregado» y Finanzas ya puede pedir el desembolso."
    return salida


def pedir_correccion(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    entrega = _exigir(entrega_de_rifa(db, codigo, bloquear=True))
    if entrega.estado != E.ACTA_POR_REVISAR:
        raise Conflicto("ENTREGA_SIN_ACTA", "Solo se pide corrección de un acta registrada y por revisar.")
    codigo_m, texto = comun.validar_motivo(db, "pedir_correccion", motivo_codigo, detalle)
    entrega.correccion_motivo_codigo, entrega.correccion_detalle = codigo_m, texto
    entrega.correccion_por, entrega.correccion_en = actor.id, reloj.ahora()
    if codigo_m == "declaracion_incompleta":
        entrega.declaracion_estado = EstadoDeclaracion.DEVUELTA
        entrega.declaracion_nota = texto or comun.texto_motivo(db, "pedir_correccion", codigo_m)
    _cambiar(db, entrega, E.CORRECCION_PEDIDA, actor, {"motivo": codigo_m})
    db.commit()
    salida = detalle_panel(db, codigo, actor)
    salida["mensaje"] = "Le pedimos la corrección al rifador. La fecha límite no cambia. Queda en la bitácora."
    return salida


def caso_incumplimiento(
    db: Session, actor: Usuario, codigo: str, motivo_codigo: str | None, detalle: str | None
) -> dict[str, Any]:
    entrega = _exigir(entrega_de_rifa(db, codigo, bloquear=True))
    if entrega.estado in ESTADOS_FINALES:
        raise Conflicto("ENTREGA_CERRADA", "La entrega ya está cerrada.")
    codigo_m, texto = comun.validar_motivo(db, "caso_incumplimiento", motivo_codigo, detalle)
    entrega.incumplimiento = {
        "motivo_codigo": codigo_m,
        "detalle": texto,
        "abierto_por": str(actor.id),
        "abierto_en": iso(reloj.ahora()),
    }
    auditoria.registrar(
        db, "entrega.incumplimiento", "entrega", entrega.codigo, actor, {"rifa": codigo.upper(), "motivo": codigo_m}
    )
    escuchas = eventos.publicar(
        db,
        "entrega.incumplimiento",
        {
            "rifa_codigo": codigo.upper(),
            "entrega": entrega.codigo,
            "motivo_codigo": codigo_m,
            "rifador_id": str(entrega.rifador_id),
        },
    )
    db.commit()
    salida = detalle_panel(db, codigo, actor)
    salida["mensaje"] = (
        "Abrimos el caso de incumplimiento. Queda en la bitácora."
        if escuchas
        else "Registramos el incumplimiento. El caso se abre en Reclamos cuando ese módulo esté integrado."
    )
    return salida


def pausar(db: Session, codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
    rifa = ciclo.obtener(db, codigo)
    entrega = _activa(db, rifa.id, bloquear=True)
    if entrega is None or entrega.estado in ESTADOS_FINALES or entrega.pausada_en is not None:
        return False
    entrega.pausada_en, entrega.pausa_motivo, entrega.pausada_por = reloj.ahora(), motivo[:500], actor_id
    auditoria.registrar(
        db,
        "entrega.pausada",
        "entrega",
        entrega.codigo,
        db.get(Usuario, actor_id) if actor_id else None,
        {"rifa": rifa.codigo, "motivo": motivo},
    )
    db.flush()
    return True


def reanudar(db: Session, codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
    rifa = ciclo.obtener(db, codigo)
    entrega = _activa(db, rifa.id, bloquear=True)
    if entrega is None or entrega.pausada_en is None:
        return False
    entrega.pausada_en = entrega.pausa_motivo = entrega.pausada_por = None
    auditoria.registrar(
        db,
        "entrega.reanudada",
        "entrega",
        entrega.codigo,
        db.get(Usuario, actor_id) if actor_id else None,
        {"rifa": rifa.codigo, "motivo": motivo},
    )
    db.flush()
    return True


class ImplementacionEntregas:
    """Interfaz `entregas` de core/proveedores (A6 la pausa durante una corrección; A9 por fraude). No hace commit."""

    def pausar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return pausar(db, rifa_codigo, motivo, actor_id)

    def reanudar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return reanudar(db, rifa_codigo, motivo, actor_id)

    def estado(self, db: Session, rifa_codigo: str) -> str | None:
        rifa = db.scalar(select(Rifa).where(Rifa.codigo == rifa_codigo.upper()))
        if rifa is None:
            return None
        entrega = _activa(db, rifa.id)
        return entrega.estado if entrega else None

    def declaraciones_vencidas(self, db: Session, rifador_id: uuid.UUID) -> list[str]:
        """A-19 (RQ-144): rifas del rifador con la declaración jurada vencida y sin presentar. Si la lista no está
        vacía, el núcleo no le deja tramitar rifas nuevas (pedido en INTEGRAR.md)."""
        return declaraciones_vencidas(db, rifador_id)


def declaraciones_vencidas(db: Session, rifador_id: uuid.UUID) -> list[str]:
    filas = db.scalars(
        select(Rifa.codigo)
        .join(Entrega, Entrega.rifa_id == Rifa.id)
        .where(
            Entrega.rifador_id == rifador_id,
            Entrega.declaracion_vencida_en.is_not(None),
            Entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA,
            Entrega.estado != E.ANULADA,
        )
        .order_by(Rifa.codigo)
    )
    return list(filas)


# ---- Trabajos en segundo plano --------------------------------------------------------------------


def trabajo_crear_entregas(db: Session) -> int:
    """Crea la entrega de las rifas con ganador confirmado que aún no la tienen (respaldo del evento)."""
    con_entrega = select(Entrega.rifa_id).where(Entrega.estado != E.ANULADA)
    rifas = db.scalars(
        select(Rifa).where(
            Rifa.estado.in_([EstadoRifa.SORTEADA, EstadoRifa.GANADOR_NO_VENDIDO]), Rifa.id.not_in(con_entrega)
        )
    ).all()
    hechas = 0
    for rifa in rifas:
        if asegurar_entrega(db, rifa) is not None:
            hechas += 1
    # Entregas de rifas que una corrección dejó sin ganador.
    for entrega in db.scalars(select(Entrega).where(Entrega.estado.not_in([E.ANULADA, E.CERRADA]))).all():
        rifa = _rifa(db, entrega)
        if rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
            asegurar_entrega(db, rifa)
    db.commit()
    return hechas


def _recalcular_plazo(db: Session, entrega: Entrega) -> None:
    """Aplica el plazo vigente de reclamo (A-02) a una entrega aún sin reclamar: si el parámetro cambió (de 30 días a
    un año), las entregas abiertas toman el nuevo plazo, igual que el código de verificación."""
    sorteo = db.get(Sorteo, entrega.sorteo_id)
    if sorteo is None:
        return
    plazo = premio.plazo_reclamo(db, sorteo.fecha_sorteo)
    if plazo != entrega.plazo_reclamo:
        auditoria.registrar(
            db,
            "entrega.plazo_reclamo_actualizado",
            "entrega",
            entrega.codigo,
            None,
            {"antes": iso(entrega.plazo_reclamo), "despues": iso(plazo)},
        )
        entrega.plazo_reclamo = plazo
        if entrega.codigo_validado_en is None:
            entrega.codigo_vence_en = plazo
        if entrega.estado in premio.SIN_RECLAMO | {E.IDENTIDAD_EN_REVISION}:
            entrega.vence_en = plazo


def prescribir(db: Session, entrega: Entrega) -> None:
    """A-17 (RQ-140): venció el plazo sin reclamo. El premio queda «prescrito»; no hace commit."""
    rifa = _rifa(db, entrega)
    entrega.prescrita_en = reloj.ahora()
    _cambiar(db, entrega, E.PRESCRITA, None, {"plazo_reclamo": iso(entrega.plazo_reclamo)})
    eventos.publicar(
        db,
        "entrega.prescrita",
        {
            "rifa_codigo": rifa.codigo,
            "entrega": entrega.codigo,
            "ganador_id": str(entrega.ganador_id),
            "rifador_id": str(entrega.rifador_id),
        },
    )
    fecha = comun.fecha_txt(entrega.plazo_reclamo.date())
    _avisar(
        db,
        entrega.ganador_id,
        f"Tu premio de la rifa {rifa.codigo} prescribió",
        f"El plazo para reclamar {rifa.nombre_premio} venció el {fecha} y el premio quedó prescrito.",
    )
    _avisar(
        db,
        entrega.rifador_id,
        f"El premio de la rifa {rifa.codigo} prescribió",
        f"El ganador no lo reclamó antes del {fecha}. El premio quedó prescrito: Clover te indicará cómo seguir "
        "según la ley.",
    )


def trabajo_vencer_entregas(db: Session) -> int:
    """Plazos de la entrega. Idempotente; cuenta lo que cambió:
    - sin reclamar y vencido el plazo de reclamo → prescrita (A-17);
    - reclamada y vencido el plazo del rifador → marca «vencida» (A8);
    - acta registrada sin declaración y vencido su plazo → marca «declaración vencida» (A-19)."""
    ahora = reloj.ahora()
    cambios = 0
    abiertas = db.scalars(
        select(Entrega)
        .where(Entrega.estado.not_in([E.CERRADA, E.ANULADA, E.PRESCRITA]), Entrega.pausada_en.is_(None))
        .with_for_update(skip_locked=True)
    ).all()
    for entrega in abiertas:
        if entrega.estado in premio.SIN_RECLAMO | {E.IDENTIDAD_EN_REVISION}:
            _recalcular_plazo(db, entrega)
        rifa = _rifa(db, entrega)
        if premio.sin_reclamar_a_tiempo(entrega, ahora):
            prescribir(db, entrega)
            cambios += 1
            continue
        if entrega.estado in IDENTIDAD_RESUELTA and entrega.vencida_en is None and entrega.vence_en <= ahora:
            entrega.vencida_en = ahora
            auditoria.registrar(
                db, "entrega.vencida", "entrega", entrega.codigo, None, {"rifa": rifa.codigo, "plazo": "entrega"}
            )
            eventos.publicar(
                db, "entrega.vencida", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "plazo": "entrega"}
            )
            cambios += 1
    con_plazo = db.scalars(
        select(Entrega).where(
            Entrega.declaracion_vence_en.is_not(None),
            Entrega.declaracion_vence_en <= ahora,
            Entrega.declaracion_vencida_en.is_(None),
            Entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA,
            Entrega.estado != E.ANULADA,
        )
    ).all()
    for entrega in con_plazo:
        rifa = _rifa(db, entrega)
        entrega.declaracion_vencida_en = ahora
        auditoria.registrar(db, "entrega.declaracion_vencida", "entrega", entrega.codigo, None, {"rifa": rifa.codigo})
        eventos.publicar(
            db,
            "entrega.declaracion_vencida",
            {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "rifador_id": str(entrega.rifador_id)},
        )
        _avisar(
            db,
            entrega.rifador_id,
            f"Venció el plazo de la declaración jurada de {rifa.codigo}",
            "No recibimos la declaración jurada del ganador a tiempo. Mientras no la presentes, no puedes tramitar "
            "nuevas rifas.",
        )
        cambios += 1
    db.commit()
    return cambios


def trabajo_purgar_identidad(db: Session) -> int:
    """Borra las referencias de identidad del ganador N meses después de cerrar la entrega (C13)."""
    meses = int(comun.parametro(db, "identidad_ganador_retencion_meses"))
    limite = reloj.ahora() - timedelta(days=30 * meses)
    filas = db.scalars(
        select(VerificacionGanador)
        .join(Entrega, Entrega.id == VerificacionGanador.entrega_id)
        .where(
            or_(Entrega.cerrada_en <= limite, Entrega.prescrita_en <= limite),
            VerificacionGanador.datos_purgados_en.is_(None),
        )
    ).all()
    for v in filas:
        v.cedula_frente_ref = v.cedula_reverso_ref = v.selfie_ref = v.referencia_proveedor = None
        v.datos_purgados_en = reloj.ahora()
    if filas:
        auditoria.registrar(
            db, "entrega.identidad_purgada", "verificacion_ganador", None, None, {"cantidad": len(filas)}
        )
    db.commit()
    return len(filas)


# ---- Vistas ----------------------------------------------------------------------------------------


def _numero(db: Session, rifa: Rifa, numero: int) -> str:
    params = catalogo.parametros(db)
    cifras = catalogo.cifras_para(params, rifa.cantidad_boletos or 1000)
    return str(numero).zfill(max(cifras, params.ancho_minimo_numero))


def _acta_vigente(db: Session, entrega: Entrega) -> Acta | None:
    return db.scalar(select(Acta).where(Acta.entrega_id == entrega.id, Acta.vigente.is_(True)))


def _ultima_verificacion(db: Session, entrega: Entrega) -> VerificacionGanador | None:
    return db.scalar(
        select(VerificacionGanador)
        .where(VerificacionGanador.entrega_id == entrega.id)
        .order_by(VerificacionGanador.intento.desc())
        .limit(1)
    )


def _paso_identidad(entrega: Entrega) -> str:
    if entrega.estado in IDENTIDAD_RESUELTA:
        return "hecho"
    return {E.IDENTIDAD_EN_REVISION: "en_revision", E.IDENTIDAD_RECHAZADA: "rechazado"}.get(entrega.estado, "pendiente")  # type: ignore[call-overload]


def _paso_entrega(entrega: Entrega) -> str:
    if entrega.estado in (E.AGENDADA, E.ACTA_POR_REVISAR, E.CORRECCION_PEDIDA, E.CERRADA):
        return "hecho"
    if entrega.estado == E.PROPUESTA_GANADOR:
        return "en_revision"
    return "pendiente"


def _paso_declaracion(entrega: Entrega) -> str:
    if entrega.estado == E.CERRADA or (
        entrega.recibido_confirmado_en and entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
    ):
        return "hecho"
    if entrega.declaracion_estado == EstadoDeclaracion.DEVUELTA:
        return "rechazado"
    if entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA:
        return "en_revision"
    return "pendiente"


def _coordinacion(entrega: Entrega, acta: Acta | None, para: str) -> dict[str, Any] | None:
    if entrega.propuesta_fecha is None:
        return None
    datos = {
        "propuesta_por": entrega.propuesta_por,
        "fecha": entrega.propuesta_fecha.isoformat(),
        "franja": entrega.propuesta_franja,
        "lugar": entrega.propuesta_lugar,
        "quien_entrega": entrega.quien_entrega,
        "envio": ENVIO,
        "comentario": entrega.propuesta_comentario,
        "propuesta_en": iso(entrega.propuesta_en),
        "acordada": entrega.estado in (E.AGENDADA, E.ACTA_POR_REVISAR, E.CORRECCION_PEDIDA, E.CERRADA),
        "confirmada_en": iso(entrega.agendada_en),
        "acta": acta.numero if acta else None,
        "acta_firmada": acta is not None,
        "acta_firmada_en": iso(acta.firma_recibe_en) if acta else None,
        "declaracion_subida": entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA,
        "recibido": entrega.recibido_confirmado_en is not None or entrega.estado == E.CERRADA,
    }
    if para == "ganador":
        datos["direccion"] = entrega.direccion_ganador
    else:
        datos["telefono_entrega"] = entrega.telefono_entrega
        datos["direccion_ganador"] = entrega.direccion_ganador
    return datos


def _variante(entrega: Entrega, ahora: datetime) -> str:
    if entrega.estado == E.CERRADA or (
        entrega.recibido_confirmado_en and entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
    ):
        return "completo"
    # «vencido» es el del ganador: no reclamó a tiempo (prescrito). Si el atrasado es el rifador, el ganador no
    # lo ve así.
    if entrega.estado == E.PRESCRITA or premio.sin_reclamar_a_tiempo(entrega, ahora):
        return "vencido"
    return {
        E.IDENTIDAD_PENDIENTE: "inicial",
        E.IDENTIDAD_EN_REVISION: "revision",
        E.IDENTIDAD_RECHAZADA: "rechazado",
        E.POR_COORDINAR: "coordinar",
        E.PROPUESTA_RIFADOR: "propuesta",
        E.PROPUESTA_GANADOR: "coordinar",
    }.get(entrega.estado, "declaracion")  # type: ignore[call-overload]


def reclamo(db: Session, usuario: Usuario, boleto_id: uuid.UUID) -> dict[str, Any]:
    """C12–C14 · El premio del ganador con sus tres pasos (forma de `Reclamo` de compradores)."""
    entrega = _de_ganador(db, usuario, boleto_id)
    rifa = _rifa(db, entrega)
    boleto = db.get(Boleto, entrega.boleto_id)
    assert boleto is not None
    ahora = reloj.ahora()
    ver = _ultima_verificacion(db, entrega)
    acta = _acta_vigente(db, entrega)
    dias = (entrega.plazo_reclamo.date() - ahora.astimezone(reloj.ZONA_NEGOCIO).date()).days
    rechazo = None
    if ver is not None and ver.resultado == V.RECHAZADA:
        rechazo = {
            "motivo_codigo": ver.motivo_codigo,
            "motivo": comun.TEXTO_RECHAZO.get(ver.motivo_codigo or "", ver.motivo_codigo),
            "foto_a_repetir": ver.foto_a_repetir,
            "intento": ver.intento,
            "contacto_persona": ver.intento >= 2,
        }
    db.commit()  # asegurar_entrega pudo crear la entrega en esta lectura
    return {
        "boleto_id": str(boleto.id),
        "rifa_id": str(rifa.id),
        "rifa_codigo": rifa.codigo,
        "premio": {"nombre": rifa.nombre_premio, "valor": rifa.valor_premio},
        "numero": _numero(db, rifa, boleto.numero),
        "rifador": {
            "id": str(rifa.rifador_id),
            "nombre": _nombre_rifador(db, rifa.rifador_id),
            "verificado": True,
        },
        "titular": {"nombre": boleto.titular_nombre, "documento_ultimos4": _ultimos4_titular(db, boleto)},
        "estado": entrega.estado,
        "estado_premio": premio.estado_premio(entrega, acta),
        "variante": _variante(entrega, ahora),
        "plazo": iso(entrega.plazo_reclamo),
        "dias_restantes": max(dias, 0),
        "plazo_por_vencer": 0 <= dias <= 7 and entrega.estado not in IDENTIDAD_RESUELTA,
        "vence_entrega": iso(entrega.vence_en),
        "pausada": entrega.pausada_en is not None,
        "pasos": {
            "identidad": _paso_identidad(entrega),
            "entrega": _paso_entrega(entrega),
            "declaracion": _paso_declaracion(entrega),
        },
        "fechas": {
            "identidad": iso(entrega.identidad_verificada_en),
            "identidad_enviada": iso(ver.enviada_en) if ver else None,
            "entrega": iso(entrega.agendada_en),
            "declaracion": iso(entrega.declaracion_subida_en),
            "recibido": iso(entrega.recibido_confirmado_en),
            "cerrada": iso(entrega.cerrada_en),
        },
        "verificacion": {
            "modalidad": entrega.identidad_modalidad,
            "intentos": ver.intento if ver else 0,
            "rechazo": rechazo,
        },
        "entrega": _coordinacion(entrega, acta, "ganador"),
        "declaracion": {
            "estado": entrega.declaracion_estado,
            "subida_en": iso(entrega.declaracion_subida_en),
            "nota": entrega.declaracion_nota,
        },
        "codigo_verificacion": {
            **premio.codigo_publico(db, entrega),
            "ayuda": "Dáselo solo a quien te entregue el premio. Si no lo encuentras en tu correo, pide uno nuevo.",
        },
        "franjas": _franjas(db),
        "aviso": AVISO_ANTIFRAUDE,
    }


def _nombre_rifador(db: Session, rifador_id: uuid.UUID) -> str:
    """Nombre con que el rifador se muestra: el titular del perfil (persona o empresa)."""
    from app.modulos.rifadores.modelos import PerfilRifador

    perfil = db.get(PerfilRifador, rifador_id)
    if perfil is not None:
        return perfil.nombre_titular
    u = db.get(Usuario, rifador_id)
    return u.nombre_publico if u else "el rifador"


def _ultimos4_titular(db: Session, boleto: Boleto) -> str | None:
    titular = db.get(Usuario, boleto.titular_id)
    doc = titular.numero_documento if titular else None
    return doc[-4:] if doc else None


def mis_premios(db: Session, usuario: Usuario) -> list[dict[str, Any]]:
    ganados = db.scalars(select(Boleto).where(Boleto.titular_id == usuario.id, Boleto.estado == "ganador")).all()
    salida = []
    for b in ganados:
        rifa = db.get(Rifa, b.rifa_id)
        if rifa is None or asegurar_entrega(db, rifa) is None:
            continue
        salida.append(reclamo(db, usuario, b.id))
    db.commit()
    return salida


def _paso_rifador(entrega: Entrega) -> tuple[str, str, str]:
    """(paso, subestado, estado visible de R16)."""
    if entrega.estado == E.PRESCRITA:
        return "coordinar", "prescrito", "Prescrito"
    if entrega.estado == E.CERRADA:
        return "validacion", "validada", "Validada"
    if entrega.estado == E.ACTA_POR_REVISAR:
        return "validacion", "esperando_validacion", "Pendiente de validación"
    if entrega.estado == E.CORRECCION_PEDIDA:
        return "registrar", "con_observaciones", "Por coordinar"
    if entrega.estado == E.AGENDADA:
        return "entregar", "confirmada", "Por coordinar"
    if entrega.estado == E.PROPUESTA_RIFADOR:
        return "coordinar", "propuesta_enviada", "Por coordinar"
    if entrega.estado == E.PROPUESTA_GANADOR:
        return "coordinar", "contrapropuesta", "Por coordinar"
    if entrega.estado == E.POR_COORDINAR:
        return "coordinar", "pendiente", "Por coordinar"
    return "coordinar", "esperando_verificacion", "Por coordinar"


def vista_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """R16 · La entrega vista por el rifador."""
    entrega = _de_rifador(db, rifador, codigo)
    rifa = _rifa(db, entrega)
    boleto = db.get(Boleto, entrega.boleto_id)
    assert boleto is not None
    ganador = db.get(Usuario, entrega.ganador_id)
    acta = _acta_vigente(db, entrega)
    paso, subestado, visible = _paso_rifador(entrega)
    hoy = reloj.hoy_bogota()
    verificado = entrega.estado in IDENTIDAD_RESUELTA
    puede_acta = entrega.estado == E.CORRECCION_PEDIDA or (
        entrega.estado == E.AGENDADA and entrega.propuesta_fecha is not None and hoy >= entrega.propuesta_fecha
    )
    db.commit()
    return {
        "rifa_codigo": rifa.codigo,
        "entrega": entrega.codigo,
        "estado": visible,
        "estado_interno": entrega.estado,
        "paso": paso,
        "subestado": subestado,
        "pausada": entrega.pausada_en is not None,
        "vence": iso(entrega.vence_en),
        "vencida": entrega.vencida_en is not None,
        "estado_premio": premio.estado_premio(entrega, acta),
        "plazo_reclamo": iso(entrega.plazo_reclamo),
        "pide_codigo_verificacion": entrega.codigo_validado_en is None,
        "codigo_validado_en": iso(entrega.codigo_validado_en),
        "ganador": {
            "nombre_completo": boleto.titular_nombre if verificado else None,
            "nombre_publico": boleto.titular_nombre_publico,
            "documento_ultimos4": _ultimos4_titular(db, boleto) if verificado else None,
            "numero": _numero(db, rifa, boleto.numero),
            "ciudad": ganador.ciudad if ganador else None,
            "identidad_verificada_en": iso(entrega.identidad_verificada_en),
            "verificacion_en_persona": entrega.identidad_modalidad == "en_persona",
            "ayuda": "Usa estos datos solo para la entrega del premio.",
        },
        "coordinacion": _coordinacion(entrega, acta, "rifador"),
        "puede_proponer": entrega.estado in (E.POR_COORDINAR, E.PROPUESTA_RIFADOR, E.PROPUESTA_GANADOR, E.AGENDADA)
        and entrega.pausada_en is None,
        "puede_registrar_acta": puede_acta and entrega.pausada_en is None,
        "ayuda": None if verificado else "Podrás coordinar la entrega cuando Clover verifique al ganador.",
        "acta": _acta_dict(acta),
        "exige_tarjeta_propiedad": _exige_tarjeta(db, rifa),
        "declaracion_ganador": {
            "estado": entrega.declaracion_estado,
            "texto": "Recibida"
            if entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
            else "Pendiente: la firma desde su app",
            "subida_en": iso(entrega.declaracion_subida_en),
            "vence": iso(entrega.declaracion_vence_en),
            "vencida": entrega.declaracion_vencida_en is not None,
            "aviso": "Si la declaración jurada no se presenta a tiempo, no podrás tramitar nuevas rifas."
            if entrega.declaracion_vence_en is not None and entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA
            else None,
        },
        "correccion": {
            "motivo_codigo": entrega.correccion_motivo_codigo,
            "motivo": comun.texto_motivo(db, "pedir_correccion", entrega.correccion_motivo_codigo),
            "detalle": entrega.correccion_detalle,
            "cuando": iso(entrega.correccion_en),
        }
        if entrega.estado == E.CORRECCION_PEDIDA
        else None,
        "validada_en": iso(entrega.cerrada_en),
        "revision_dias_habiles": int(comun.parametro(db, "entrega_revision_dias_habiles")),
        "franjas": _franjas(db),
    }


def _acta_dict(acta: Acta | None) -> dict[str, Any] | None:
    if acta is None:
        return None
    return {
        "numero": acta.numero,
        "entregado_en": iso(acta.entregado_en),
        "lugar": acta.lugar,
        "serial": acta.serial,
        "fotos": {
            "premio": acta.foto_premio_ref,
            "con_ganador": acta.foto_con_ganador_ref,
            "tarjeta_propiedad": acta.tarjeta_propiedad_ref,
        },
        "autoriza_fotos": acta.autoriza_fotos,
        "autoriza_publicar": acta.autoriza_publicar,
        "firmas": {"entrega": iso(acta.firma_entrega_en), "recibe": iso(acta.firma_recibe_en)},
        "declaracion_rifador": acta.declaracion_rifador_texto,
        "cedula_vista_en_persona": acta.cedula_vista_en_persona,
        "registrada_en": iso(acta.registrada_en),
    }


def estado_panel(entrega: Entrega | None) -> str:
    if entrega is None:
        return "esperando_resultado"
    if entrega.estado == E.PRESCRITA:
        return "prescrito"
    if entrega.estado == E.CERRADA:
        return "cerrada"
    if entrega.vencida_en is not None:
        return "vencida"
    if entrega.estado == E.CORRECCION_PEDIDA:
        return "correccion_pedida"
    if entrega.estado == E.ACTA_POR_REVISAR:
        return "acta_por_revisar" if entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA else "falta_declaracion"
    if entrega.estado == E.AGENDADA:
        return "agendada"
    return "por_agendar"


TEXTO_ESTADO_PANEL = {
    "esperando_resultado": "Esperando resultado",
    "por_agendar": "Por agendar",
    "agendada": "Entrega agendada",
    "falta_declaracion": "Falta la declaración",
    "acta_por_revisar": "Acta por revisar",
    "correccion_pedida": "Corrección pedida",
    "vencida": "Vencida",
    "cerrada": "Premio entregado",
    "prescrito": "Prescrito",
}
FINALES_PANEL = {"cerrada", "prescrito"}


def _rifa_breve(db: Session, rifa: Rifa) -> dict[str, Any]:
    from app.modulos.rifadores.modelos import PerfilRifador

    perfil = db.get(PerfilRifador, rifa.rifador_id)
    return {
        "codigo": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "rifador_id": str(rifa.rifador_id),
        "rifador": perfil.nombre_titular if perfil else None,
        "loteria": rifa.loteria_codigo,
        "sorteo": iso(rifa.fecha_sorteo),
        "boletos": rifa.cantidad_boletos,
        "estado": rifa.estado,
    }


def _fila(db: Session, rifa: Rifa, entrega: Entrega | None) -> dict[str, Any]:
    estado = estado_panel(entrega)
    boleto = db.get(Boleto, entrega.boleto_id) if entrega else None
    from app.modulos.dinero_entrega import desembolsos

    return {
        "rifa": _rifa_breve(db, rifa),
        "entrega": entrega.codigo if entrega else None,
        "estado": estado,
        "estado_texto": TEXTO_ESTADO_PANEL[estado],
        "ganador": comun.usuario_breve(db, entrega.ganador_id) if entrega else None,
        "boleto": _numero(db, rifa, boleto.numero) if boleto else None,
        "vence": iso(entrega.vence_en) if entrega else None,
        "agendada": f"{entrega.propuesta_fecha.isoformat()} {entrega.propuesta_franja}"
        if entrega and entrega.estado == E.AGENDADA and entrega.propuesta_fecha
        else None,
        "alerta": (entrega.incumplimiento or {}).get("caso") if entrega else None,
        "pausada": bool(entrega and entrega.pausada_en),
        "cerrada": iso(entrega.cerrada_en) if entrega else None,
        "desembolso": desembolsos.resumen_para_entrega(db, rifa) if entrega else None,
        "estado_premio": premio.estado_premio(entrega, _acta_vigente(db, entrega)) if entrega else None,
        "plazo_reclamo": iso(entrega.plazo_reclamo) if entrega else None,
        "declaracion": {
            "estado": entrega.declaracion_estado,
            "vence": iso(entrega.declaracion_vence_en),
            "vencida": entrega.declaracion_vencida_en is not None,
        }
        if entrega
        else None,
    }


def listar_panel(
    db: Session,
    pag: Paginacion,
    pestana: str = "pendientes",
    vencidas: bool = False,
    q: str | None = None,
    loteria: str | None = None,
    rifador: str | None = None,
    estado_premio: str | None = None,
) -> dict[str, Any]:
    trabajo_crear_entregas(db)
    entregas = {e.rifa_id: e for e in db.scalars(select(Entrega).where(Entrega.estado != E.ANULADA))}
    rifas_q = select(Rifa).where(
        or_(Rifa.id.in_(list(entregas)), Rifa.estado.in_([EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO]))
    )
    if loteria:
        rifas_q = rifas_q.where(Rifa.loteria_codigo == loteria)
    if rifador:
        try:
            rifas_q = rifas_q.where(Rifa.rifador_id == uuid.UUID(rifador))
        except ValueError:
            rifas_q = rifas_q.where(Rifa.id.is_(None))
    if q:
        patron = f"%{q.strip()}%"
        rifas_q = rifas_q.where(or_(Rifa.codigo.ilike(patron), Rifa.nombre_premio.ilike(patron)))
    filas = []
    for rifa in db.scalars(rifas_q):
        entrega = entregas.get(rifa.id)
        estado = estado_panel(entrega)
        if pestana == "pendientes" and estado in FINALES_PANEL:
            continue
        if pestana == "cerradas" and estado not in FINALES_PANEL:
            continue
        if vencidas and estado != "vencida":
            continue
        if estado_premio and (
            entrega is None or premio.estado_premio(entrega, _acta_vigente(db, entrega))["codigo"] != estado_premio
        ):
            continue
        filas.append((rifa, entrega, estado))
    lejos = datetime.max.replace(tzinfo=reloj.ZONA_NEGOCIO)
    filas.sort(key=lambda f: (f[2] != "vencida", f[1].vence_en if f[1] else lejos, f[0].codigo))
    total = len(filas)
    pagina = [_fila(db, r, e) for r, e, _ in filas[pag.desde : pag.desde + pag.por_pagina]]
    todas = [estado_panel(e) for e in entregas.values()]
    dias = catalogo.parametros(db).plazo_entrega_dias
    resumen = {
        "pendientes": sum(1 for s in todas if s not in FINALES_PANEL),
        "vencidas": sum(1 for s in todas if s == "vencida"),
        "prescritas": sum(1 for s in todas if s == "prescrito"),
        "declaraciones_vencidas": sum(
            1
            for e in entregas.values()
            if e.declaracion_vencida_en is not None and e.declaracion_estado != EstadoDeclaracion.RECIBIDA
        ),
        "plazo_dias": dias,
        "plazo_texto": f"Plazo: {dias} días desde que el ganador reclama; el ganador reclama hasta el plazo legal "
        "contado desde el sorteo",
    }
    return {"resumen": resumen, "filas": pagina, "total": total}


def _seguimiento(db: Session, entrega: Entrega, acta: Acta | None) -> list[dict[str, Any]]:
    sorteo = db.get(Sorteo, entrega.sorteo_id)
    pasos = [
        ("Sorteo confirmado", sorteo.confirmado_en if sorteo else None),
        ("Ganador verificado", entrega.identidad_verificada_en),
        ("Entrega agendada", entrega.agendada_en),
        ("Entregado según el rifador", acta.entregado_en if acta else None),
        (
            "Acta y declaración subidas",
            entrega.declaracion_subida_en
            if acta and entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
            else None,
        ),
        ("Entrega cerrada", entrega.cerrada_en),
    ]
    return [{"texto": t, "cuando": iso(c), "hecho": c is not None} for t, c in pasos]


def _historial(db: Session, entrega: Entrega) -> list[dict[str, Any]]:
    from app.modulos.auditoria.modelos import EventoAuditoria

    eventos_q = db.scalars(
        select(EventoAuditoria)
        .where(EventoAuditoria.entidad == "entrega", EventoAuditoria.entidad_id == entrega.codigo)
        .order_by(EventoAuditoria.id)
    )
    return [
        {
            "cuando": iso(ev.ocurrido_en),
            "actor": comun.persona(db, ev.actor_id) or {"tipo": "sistema"},
            "accion": ev.accion,
            "datos": ev.datos,
        }
        for ev in eventos_q
    ]


def detalle_panel(db: Session, codigo: str, lector: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo)
    entrega = asegurar_entrega(db, rifa)
    base = _fila(db, rifa, entrega)
    if entrega is None:
        db.commit()
        return {**base, "documentos": [], "revision": [], "seguimiento": [], "historial": [], "acciones": {}}
    ver = _ultima_verificacion(db, entrega)
    acta = _acta_vigente(db, entrega)
    sorteo = db.get(Sorteo, entrega.sorteo_id)
    puede_cerrar = permisos.puede(db, lector, "entregas.cerrar")
    solo_lectura = permisos.es_solo_lectura(lector)

    def accion(condicion: bool, razon: str) -> Any:
        if solo_lectura:
            return comun.bloqueo("solo_lectura")
        if not puede_cerrar:
            return comun.bloqueo("sin_permiso")
        return True if condicion else comun.bloqueo(razon)

    documentos = [
        {
            "tipo": "acta",
            "referencia": None,
            "numero": acta.numero if acta else None,
            "subido": iso(acta.registrada_en) if acta else None,
        },
        {
            "tipo": "declaracion",
            "referencia": entrega.declaracion_ref,
            "subido": iso(entrega.declaracion_subida_en),
            "estado": entrega.declaracion_estado,
        },
        {
            "tipo": "foto",
            "referencia": acta.foto_premio_ref if acta else None,
            "subido": iso(acta.registrada_en) if acta else None,
        },
    ]
    if acta and acta.tarjeta_propiedad_ref:
        documentos.append(
            {"tipo": "tarjeta_propiedad", "referencia": acta.tarjeta_propiedad_ref, "subido": iso(acta.registrada_en)}
        )
    salida = {
        **base,
        "estado_interno": entrega.estado,
        "ganador_datos": {
            "usuario": comun.usuario_breve(db, entrega.ganador_id),
            "verificado": {
                "cuando": iso(entrega.identidad_verificada_en),
                "modalidad": entrega.identidad_modalidad,
                "quien": comun.persona(db, ver.resuelta_por) if ver and ver.resuelta_por else None,
            },
            "documento_coincide": ver.documento_coincide if ver else None,
            "mayor_de_edad": ver.mayor_de_edad if ver else None,
            "verificacion": {
                "resultado": ver.resultado if ver else None,
                "intento": ver.intento if ver else 0,
                "motivo_codigo": ver.motivo_codigo if ver else None,
                "enviada_en": iso(ver.enviada_en) if ver else None,
            },
        },
        "resultado": {
            "premio_mayor": sorteo.numero_premio_mayor if sorteo else None,
            "serie": sorteo.serie if sorteo else None,
            "cifras": sorteo.cifras if sorteo else None,
            "numero": base["boleto"],
            "confirmado": iso(sorteo.confirmado_en) if sorteo else None,
            "confirmado_por": comun.persona(db, sorteo.confirmado_por) if sorteo else None,
            "fuentes": 2,
        },
        "premio": {
            "valor": rifa.valor_premio,
            "serial": acta.serial if acta else None,
            "poliza_hasta": rifa.poliza_vigente_hasta.isoformat() if rifa.poliza_vigente_hasta else None,
            "lugar": entrega.propuesta_lugar,
        },
        "documentos": documentos,
        "acta": _acta_dict(acta),
        "revision": [{"codigo": k, "texto": t, "marcado": bool((entrega.revision or {}).get(k))} for k, t in REVISION],
        "declaracion": acta.declaracion_rifador_texto if acta else None,
        "seguimiento": _seguimiento(db, entrega, acta),
        "correccion": {
            "quien": comun.persona(db, entrega.correccion_por),
            "cuando": iso(entrega.correccion_en),
            "motivo": {"codigo": entrega.correccion_motivo_codigo, "detalle": entrega.correccion_detalle},
        }
        if entrega.correccion_en
        else None,
        "incumplimiento": entrega.incumplimiento,
        "pausa": {"desde": iso(entrega.pausada_en), "motivo": entrega.pausa_motivo} if entrega.pausada_en else None,
        "historial": _historial(db, entrega),
        "acciones": {
            "cerrar": accion(
                entrega.estado == E.ACTA_POR_REVISAR
                and entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
                and not entrega.pausada_en,
                "estado",
            ),
            "pedir_correccion": accion(entrega.estado == E.ACTA_POR_REVISAR, "estado"),
            "abrir_caso_incumplimiento": accion(entrega.estado not in ESTADOS_FINALES, "estado"),
            "decidir_verificacion": True
            if entrega.estado == E.IDENTIDAD_EN_REVISION
            and permisos.puede(db, lector, "perfiles.decidir")
            and not solo_lectura
            else comun.bloqueo("estado" if entrega.estado != E.IDENTIDAD_EN_REVISION else "sin_permiso"),
        },
    }
    db.commit()
    return salida


def exigir_panel_escritura(db: Session, actor: Usuario, permiso: str) -> None:
    if permisos.es_solo_lectura(actor):
        raise permisos.error_solo_lectura()
    if not permisos.puede(db, actor, permiso):
        raise SinPermiso()


# ---- A-17 · Reporte «Premios por tiquete» (RQ-269) -------------------------------------------------------------


def reporte_premios(db: Session, desde: date | None = None, hasta: date | None = None) -> list[dict[str, Any]]:
    """Una fila por premio con ganador vendido, con su estado «Pagado / Por pagar / Prescrito» y fecha de pago.
    Filtra por la fecha del sorteo (zona de Bogotá)."""
    from app.modulos.sorteos.modelos import CapturaResultado

    trabajo_crear_entregas(db)
    filas = []
    for entrega in db.scalars(select(Entrega).where(Entrega.estado != E.ANULADA)):
        sorteo = db.get(Sorteo, entrega.sorteo_id)
        if sorteo is None:
            continue
        dia = sorteo.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date()
        if (desde and dia < desde) or (hasta and dia > hasta):
            continue
        rifa = _rifa(db, entrega)
        boleto = db.get(Boleto, entrega.boleto_id)
        captura = db.scalar(
            select(CapturaResultado).where(CapturaResultado.sorteo_id == sorteo.id, CapturaResultado.fuente == 1)
        )
        estado = premio.estado_premio(entrega, _acta_vigente(db, entrega))
        filas.append(
            {
                "rifa_codigo": rifa.codigo,
                "intento": sorteo.intento,
                "numero_sorteo": getattr(captura, "numero_sorteo_loteria", None),
                "fecha_sorteo": iso(sorteo.fecha_sorteo),
                "loteria": sorteo.loteria_codigo,
                "codigo_hash_venta": getattr(boleto, "huella", None),
                "fecha_venta": iso(boleto.emitido_en) if boleto else None,
                "combinacion_ganadora": _numero(db, rifa, boleto.numero) if boleto else None,
                "valor_premio": rifa.valor_premio,
                "estado_premio": estado["reporte"],
                "estado_premio_codigo": estado["codigo"],
                "fecha_pago": estado["fecha_pago"],
                "plazo_reclamo": iso(entrega.plazo_reclamo),
            }
        )
    db.commit()
    filas.sort(key=lambda f: (f["fecha_sorteo"] or "", f["rifa_codigo"]))
    return filas
