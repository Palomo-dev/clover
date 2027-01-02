"""Entrega del premio: ganador (C12–C14), rifador (R16) y panel (A8).

Contrato del módulo (lo usan otros archivos del módulo y, por `core/proveedores`, A6 y A9):

    asegurar_entregas(db, rifa) -> list[Entrega]     crea la entrega de cada premio cuando hay ganador confirmado; si
                                                     una corrección del resultado cambió el ganador, anula las viejas.
                                                     No hace commit. `asegurar_entrega` devuelve la primera.
    entrega_de_rifa(db, codigo, premio_id) -> Entrega | None
    ImplementacionEntregas                            interfaz `entregas` (pausar, reanudar, estado)
    trabajo_crear_entregas(db) / trabajo_vencer_entregas(db) / trabajo_purgar_identidad(db)

Una rifa de un solo premio tiene una entrega; un combo, una por premio (por_premio.py), con su plazo, su acta y su
declaración. La identidad y el código de quien ganó son uno solo para todos. La rifa pasa a «Premio entregado» y el
desembolso se habilita cuando se valida la última acta. Los papeles de una vivienda van en vivienda.py.

Toda escritura valida la máquina MAQUINA_ENTREGA, deja bitácora y hace commit al final.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core import eventos, proveedores, reloj, textos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, por_premio, premio
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import (
    ANTES_DEL_ACTA,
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
from app.modulos.identidad import comparar, fotos, vida
from app.modulos.jugadores import municipios
from app.modulos.operador import servicio as operador
from app.modulos.rifas import ciclo, garantias
from app.modulos.rifas import premios as premios_rifa
from app.modulos.rifas.modelos import EstadoRifa, PremioRifa, Rifa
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

PASOS_VIVIENDA_CON_ARCHIVO = ("tradicion", "escritura", "registro", "certificado")

ESTADOS_CON_GANADOR = {EstadoRifa.SORTEADA, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA}
ESTADOS_FINALES = {E.CERRADA, E.ANULADA, E.PRESCRITA}
ENVIO = "Por cuenta del rifador, sin costo para ti"
AVISO_ANTIFRAUDE = (
    "Reclamar tu premio no tiene costo. Nadie de Clover ni el rifador te va a pedir dinero para entregártelo."
)
TEXTO_DECLARACION_RIFADOR = (
    "Declaro bajo la gravedad de juramento que entregué el premio {premio}, nuevo y en su empaque, al titular del "
    "boleto N.º {numero} de la rifa {rifa}{autorizacion}, y que no le cobré ningún valor."
)
TEXTO_DECLARACION_COMBO = (
    "Declaro bajo la gravedad de juramento que entregué el premio {orden} de {total}, {premio}{estado}, al titular "
    "del boleto N.º {numero} de la rifa {rifa}{autorizacion}, y que no le cobré ningún valor."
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
        {"rifa": rifa_de(db, entrega).codigo, "desde": desde, "hacia": str(hacia), **(datos or {})},
    )
    db.flush()
    eventos.publicar(
        db,
        "entrega.paso",
        {
            "rifa_codigo": rifa_de(db, entrega).codigo,
            "entrega": entrega.codigo,
            "desde": str(desde),
            "hacia": str(hacia),
            "motivo": (datos or {}).get("motivo"),
        },
    )


def rifa_de(db: Session, entrega: Entrega) -> Rifa:
    rifa = db.get(Rifa, entrega.rifa_id)
    assert rifa is not None
    return rifa


def anular(db: Session, entrega: Entrega, motivo: str, actor: Any = None) -> None:
    if entrega.estado in ESTADOS_FINALES:
        return
    entrega.anulada_motivo = motivo
    _cambiar(db, entrega, E.ANULADA, actor, {"motivo": motivo})


def asegurar_entrega(db: Session, rifa: Rifa) -> Entrega | None:
    """La entrega de la rifa (en un combo, la del primer premio). Idempotente. No hace commit."""
    entregas = asegurar_entregas(db, rifa)
    return entregas[0] if entregas else None


def asegurar_entregas(db: Session, rifa: Rifa) -> list[Entrega]:
    """Una entrega por premio, en el orden de los premios. Idempotente. No hace commit."""
    activas = por_premio.activas(db, rifa.id)
    if rifa.estado not in ESTADOS_CON_GANADOR:
        if rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
            for activa in activas:
                anular(db, activa, "Una corrección del resultado dejó la rifa sin ganador vendido.")
        return [e for e in activas if e.estado != E.ANULADA]
    sorteo = _sorteo_con_ganador(db, rifa.id)
    if sorteo is None or sorteo.boleto_ganador_id is None or sorteo.confirmado_en is None:
        return activas
    if activas:
        if any(e.boleto_id == sorteo.boleto_ganador_id or e.estado == E.CERRADA for e in activas):
            return activas
        for activa in activas:
            anular(db, activa, "Una corrección del resultado cambió el boleto ganador.")
    boleto = db.get(Boleto, sorteo.boleto_ganador_id)
    if boleto is None:
        return []
    plazo = premio.plazo_reclamo(db, sorteo.fecha_sorteo)  # A-02: desde la fecha del sorteo
    de_la_rifa: list[PremioRifa | None] = list(premios_rifa.de_rifa(db, rifa.id)) or [None]
    entregas = [
        Entrega(
            id=uuid.uuid4(),
            rifa_id=rifa.id,
            premio_id=p.id if p else None,
            orden=p.orden if p else 1,
            sorteo_id=sorteo.id,
            boleto_id=boleto.id,
            ganador_id=boleto.titular_id,
            rifador_id=rifa.rifador_id,
            estado=E.IDENTIDAD_PENDIENTE,
            confirmado_en=sorteo.confirmado_en,
            plazo_reclamo=plazo,
            # Mientras el ganador no reclame, la fecha límite es la del reclamo; al reclamar corre la del rifador.
            vence_en=plazo,
            declaracion_estado=EstadoDeclaracion.PENDIENTE,
            propuestas=0,
            prorrogas=[],
        )
        for p in (de_la_rifa if rifa.es_combo else de_la_rifa[:1])
    ]
    db.add_all(entregas)
    db.flush()
    for entrega in entregas:
        db.refresh(entrega)
    codigo = premio.nuevo_codigo(entregas)  # A-18: uno solo para todos los premios
    for entrega in entregas:
        datos = {"rifa": rifa.codigo, "intento": sorteo.intento, "vence": iso(entrega.vence_en)}
        if rifa.es_combo:
            datos["premio"] = por_premio.nombre(db, rifa, entrega)
        auditoria.registrar(db, "entrega.creada", "entrega", entrega.codigo, None, datos)
        eventos.publicar(
            db,
            "entrega.creada",
            {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "ganador_id": str(entrega.ganador_id)},
        )
    _avisar_ganador_y_rifador(db, rifa, entregas, boleto, codigo)
    return entregas


def _avisar_ganador_y_rifador(db: Session, rifa: Rifa, entregas: list[Entrega], boleto: Boleto, codigo: str) -> None:
    entrega = entregas[0]
    if rifa.es_combo:
        total = len(entregas)
        cuales = premios_rifa.unir([por_premio.nombre(db, rifa, e) or "" for e in entregas])
        limite = comun.fecha_txt(entrega.plazo_reclamo.date())
        avisar(
            db,
            entrega,
            "ganador",
            f"¡Ganaste la rifa {rifa.codigo}!",
            f"Tu boleto ganó los {total} premios: {cuales}. Tienes hasta el {limite} para reclamarlos. Verifica tu "
            "identidad una sola vez; después coordinas cada premio por aparte, con su fecha y su acta. "
            f"Tu código de verificación es {codigo} y sirve para los {total}: dáselo a quien te entregue cada premio "
            "y a nadie más. " + AVISO_ANTIFRAUDE,
            f"¡Ganaste los {total} premios!",
            f"{cuales}. Reclama antes del {limite}.",
            tipo="ganaste",
            clave="ganaste",
            destacado=codigo,
        )
        avisar(
            db,
            entrega,
            "rifador",
            f"Ya hay resultado en tu rifa {rifa.codigo}",
            f"El boleto N.º {_numero(db, rifa, boleto.numero)} ganó los {total} premios: {cuales}. Quien ganó tiene "
            f"hasta el {limite} para reclamarlos. Cada premio se entrega con su acta y su plazo. Pídele su código de "
            f"verificación: sin él no se registra ninguna entrega. El pago sale cuando estén los {total}.",
            titulo=f"Alguien ganó los {total} premios de tu rifa",
            detalle=f"Salió el {_numero(db, rifa, boleto.numero)}: {cuales}.",
            clave="tiene_ganador",
        )
        return
    avisar(
        db,
        entrega,
        "ganador",
        f"¡Ganaste la rifa {rifa.codigo}!",
        f"Tu boleto ganó {rifa.nombre_premio}. Tienes hasta el {comun.fecha_txt(entrega.plazo_reclamo.date())} para "
        "reclamarlo en tres pasos: 1. Verifica tu identidad. 2. Coordina la entrega. 3. Firma la declaración jurada. "
        f"Tu código de verificación es {codigo}: dáselo a quien te entregue el premio y a nadie más. "
        + AVISO_ANTIFRAUDE,
        f"¡Ganaste {rifa.nombre_premio}!",
        f"Reclama antes del {comun.fecha_txt(entrega.plazo_reclamo.date())}.",
        tipo="ganaste",
        clave="ganaste",
        destacado=codigo,
    )
    avisar(
        db,
        entrega,
        "rifador",
        f"Ya hay resultado en tu rifa {rifa.codigo}",
        f"El boleto N.º {_numero(db, rifa, boleto.numero)} ganó {rifa.nombre_premio}. Quien ganó tiene hasta el "
        f"{comun.fecha_txt(entrega.plazo_reclamo.date())} para reclamarlo. Al entregar el premio, pídele su código de "
        "verificación: sin él no se registra la entrega.",
        titulo=f"Alguien ganó {rifa.nombre_premio}",
        detalle=f"Salió el {_numero(db, rifa, boleto.numero)}. Sigue coordinar la entrega.",
        clave="tiene_ganador",
    )


def avisar(
    db: Session,
    entrega: Entrega,
    a: str,
    asunto: str,
    cuerpo: str,
    titulo: str | None = None,
    detalle: str | None = None,
    *,
    tipo: str | None = None,
    clave: str | None = None,
    destacado: str | None = None,
) -> None:
    """Aviso al «ganador» o al «rifador» de la entrega. `titulo` y `detalle` son los de la app (se ven en la pantalla
    bloqueada: nunca el código de entrega); `asunto` y `cuerpo`, los del correo. Nunca rompe la operación."""
    rifa = rifa_de(db, entrega)
    es_ganador = a == "ganador"
    proveedores.obtener("avisos").avisar(
        db,
        entrega.ganador_id if es_ganador else entrega.rifador_id,
        tipo or ("entrega" if es_ganador else "entrega_rifador"),
        titulo or asunto,
        por_premio.nombre(db, rifa, entrega) or rifa.codigo if detalle is None else detalle,
        asunto=asunto,
        cuerpo=cuerpo,
        destacado=destacado,
        clave=clave and f"entrega:{entrega.codigo}:{clave}:{a}",
        enlace=("premio", {"boleto": entrega.boleto_id, "rifa": rifa.codigo})
        if es_ganador
        else ("mi_rifa_entrega", {"rifa": rifa.codigo}),
    )


def entrega_de_rifa(
    db: Session, codigo: str, premio_id: uuid.UUID | None = None, bloquear: bool = False, para: str = "panel"
) -> Entrega | None:
    """La entrega de un premio. Sin `premio_id`, en un combo: al leer, la del premio que sigue; al escribir
    (`bloquear`), 422 `PREMIO_REQUERIDO`."""
    rifa = ciclo.obtener(db, codigo)
    entregas = asegurar_entregas(db, rifa)
    if not entregas:
        return None
    if bloquear:
        entregas = por_premio.activas(db, rifa.id, bloquear=True)
        if not entregas:
            return None
    return por_premio.elegir(entregas, premio_id, exigir=bloquear, para=para)


def _exigir(entrega: Entrega | None, mensaje: str = "Esta rifa todavía no tiene una entrega de premio.") -> Entrega:
    if entrega is None:
        raise NoEncontrado(mensaje, "ENTREGA_NO_ENCONTRADA")
    return entrega


def del_panel(db: Session, codigo: str, premio_id: uuid.UUID | None, bloquear: bool = False) -> Entrega:
    return _exigir(entrega_de_rifa(db, codigo, premio_id, bloquear=bloquear))


def _de_ganador(
    db: Session,
    usuario: Usuario,
    boleto_id: uuid.UUID,
    premio_id: uuid.UUID | None = None,
    bloquear: bool = False,
    exigir: bool | None = None,
) -> Entrega:
    """`exigir`: pedir cuál premio en un combo. Por omisión, siempre que se va a escribir."""
    boleto = db.get(Boleto, boleto_id)
    if boleto is None or boleto.titular_id != usuario.id:
        raise NoEncontrado("No encontramos ese premio entre tus boletos.", "PREMIO_NO_ENCONTRADO")
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    asegurar_entregas(db, rifa)
    entregas = [e for e in por_premio.activas(db, rifa.id, bloquear) if e.boleto_id == boleto_id]
    if not entregas or entregas[0].ganador_id != usuario.id:
        raise NoEncontrado("Ese boleto no tiene un premio por reclamar.", "PREMIO_NO_ENCONTRADO")
    return por_premio.elegir(entregas, premio_id, bloquear if exigir is None else exigir, para="ganador")


def del_rifador(
    db: Session, rifador: Usuario, codigo: str, premio_id: uuid.UUID | None = None, bloquear: bool = False
) -> Entrega:
    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    return _exigir(entrega_de_rifa(db, codigo, premio_id, bloquear=bloquear, para="rifador"))


def _hermanas(db: Session, entrega: Entrega) -> list[Entrega]:
    """Las entregas de todos los premios que ganó el mismo boleto, incluida esta."""
    return [e for e in por_premio.activas(db, entrega.rifa_id) if e.boleto_id == entrega.boleto_id]


def exigir_sin_pausa(entrega: Entrega) -> None:
    if entrega.pausada_en is not None:
        raise Conflicto(
            "ENTREGA_PAUSADA",
            "La entrega está en pausa mientras Clover revisa un caso. Te avisamos cuando siga.",
        )


# ---- C13 · Verificación del ganador -----------------------------------------------------------------


def enviar_verificacion(db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any]) -> dict[str, Any]:
    # La identidad se verifica una sola vez: se guarda con el primer premio y vale para todos.
    entrega = _hermanas(db, _de_ganador(db, usuario, boleto_id, bloquear=True, exigir=False))[0]
    exigir_sin_pausa(entrega)
    ahora = reloj.ahora()
    if entrega.estado == E.PRESCRITA or premio.sin_reclamar_a_tiempo(entrega, ahora):
        raise Conflicto(
            "PLAZO_VENCIDO",
            f"El plazo para reclamar venció el {comun.fecha_txt(entrega.plazo_reclamo.date())}. "
            "Si crees que es un error, abre un reclamo.",
        )
    previa = _ultima_verificacion(db, entrega)
    en_la_app = _en_la_app(db, entrega, previa)
    if entrega.estado not in (E.IDENTIDAD_PENDIENTE, E.IDENTIDAD_RECHAZADA) and en_la_app in (None, "en_revision"):
        raise Conflicto(
            "VERIFICACION_NO_DISPONIBLE",
            "Tu identidad ya está en revisión o verificada. No hace falta enviarla de nuevo.",
            detalles={"estado": entrega.estado},
        )
    autoriza = bool(datos.get("biometria_autorizada"))
    if not autoriza and en_la_app == "disponible":  # ya había escogido mostrar la cédula en persona
        return reclamo(db, usuario, boleto_id)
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
        if en_la_app is None:
            _reclamados(db, entrega, usuario, "en_persona", ahora)
        db.commit()
        return reclamo(db, usuario, boleto_id)

    # Tras un rechazo se manda solo lo que hay que repetir; lo demás es lo del envío anterior.
    if previa is not None and previa.resultado == V.RECHAZADA:
        repetir = {f"{foto}_ref" for foto in _fotos_a_repetir(db, usuario, previa)}
        refs = {k: v or (None if k in repetir else getattr(previa, k)) for k, v in refs.items()}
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
    prov = identidad_ganador()
    trio = [str(refs[k]) for k in ("cedula_frente_ref", "cedula_reverso_ref", "selfie_ref")]
    respuesta = prov.verificar(
        SolicitudIdentidad(
            *trio,
            fotos=comparar.juntar(db, usuario, *trio) if prov.pide_fotos else None,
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
        proveedor=prov.nombre,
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
    elif en_la_app is not None:  # la entrega sigue su curso: si las fotos no sirven, muestra la cédula ese día
        _identidad_en_curso(db, entrega, usuario, resultado, {"intento": intento, "motivo": ver.motivo_codigo})
    elif resultado == V.EN_REVISION:
        for e in _hermanas(db, entrega):
            _cambiar(db, e, E.IDENTIDAD_EN_REVISION, usuario, {"intento": intento})
    else:
        for e in _hermanas(db, entrega):
            _cambiar(db, e, E.IDENTIDAD_RECHAZADA, usuario, {"intento": intento, "motivo": respuesta.motivo_codigo})
    db.commit()
    return reclamo(db, usuario, boleto_id)


def _reclamados(db: Session, entrega: Entrega, actor: Any, modalidad: str, ahora: datetime) -> None:
    """Quien ganó ya reclamó: desde aquí corre el plazo de cada premio (la vivienda tiene el suyo)."""
    rifa = rifa_de(db, entrega)
    for e in _hermanas(db, entrega):
        e.identidad_modalidad = modalidad
        e.vence_en = premio.plazo_entrega(db, ahora, por_premio.categoria(db, rifa, e))
        _cambiar(db, e, E.POR_COORDINAR, actor, {"verificacion": modalidad})


def _cedula_vista(db: Session, entrega: Entrega) -> bool:
    """Quien entregó confirmó en el acta que vio la cédula original. Vale para todos los premios del boleto."""
    ids = [e.id for e in _hermanas(db, entrega)]
    return bool(db.scalar(select(exists().where(Acta.entrega_id.in_(ids), Acta.cedula_vista_en_persona.is_(True)))))


def _identidad_vista(db: Session, entrega: Entrega) -> bool:
    """Si alguien ya comprobó quién es. Con `en_persona`, nadie lo ha hecho hasta que hay acta."""
    return entrega.identidad_verificada_en is not None or _cedula_vista(db, entrega)


def _en_la_app(db: Session, entrega: Entrega, ver: VerificacionGanador | None) -> str | None:
    """Quien escogió `en_persona` puede verificarse en la app mientras no le hayan entregado nada: `disponible`,
    `en_revision` o `rechazada`. La fecha que acordó no se mueve. `None`: no le toca."""
    if (
        entrega.identidad_modalidad != "en_persona"
        or entrega.estado not in ANTES_DEL_ACTA
        or _identidad_vista(db, entrega)
    ):
        return None
    resultado = ver.resultado if ver else None
    return {V.EN_REVISION: "en_revision", V.RECHAZADA: "rechazada"}.get(resultado, "disponible")  # type: ignore[call-overload]


def _identidad_en_curso(
    db: Session, entrega: Entrega, actor: Any, resultado: V, datos: dict[str, Any] | None = None
) -> None:
    """El resultado de verificarse en la app con la entrega ya andando: queda en la historia y se avisa."""
    rifa, ver = rifa_de(db, entrega), _ultima_verificacion(db, entrega)
    auditoria.registrar(
        db, f"entrega.identidad_{resultado}", "entrega", entrega.codigo, actor, {"rifa": rifa.codigo, **(datos or {})}
    )
    db.flush()
    eventos.publicar(
        db,
        "entrega.identidad_en_curso",
        {
            "rifa_codigo": rifa.codigo,
            "entrega": entrega.codigo,
            "resultado": str(resultado),
            "intento": ver.intento if ver else 0,
        },
    )


def _aprobar_identidad(db: Session, entrega: Entrega, actor: Any, modalidad: str) -> None:
    ahora = reloj.ahora()
    en_curso = entrega.estado in ANTES_DEL_ACTA
    for e in _hermanas(db, entrega):
        e.identidad_verificada_en = ahora
        if en_curso:
            e.identidad_modalidad = modalidad
    if en_curso:
        _identidad_en_curso(db, entrega, actor, V.APROBADA, {"verificacion": modalidad})
    else:
        _reclamados(db, entrega, actor, modalidad, ahora)
    eventos.publicar(
        db, "entrega.ganador_verificado", {"rifa_codigo": rifa_de(db, entrega).codigo, "entrega": entrega.codigo}
    )


def decidir_verificacion(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Revisión manual del ganador (panel). `decision`: aprobar | rechazar (con motivo de `rechazo_ganador`)."""
    _exigir(entrega_de_rifa(db, codigo))
    entrega = por_premio.activas(db, ciclo.obtener(db, codigo).id, bloquear=True)[0]
    if entrega.ganador_id == actor.id:
        raise SinPermiso("No puedes decidir tu propia verificación. Pásala a otra persona del equipo.")
    en_curso = _en_la_app(db, entrega, _ultima_verificacion(db, entrega)) == "en_revision"
    if entrega.estado != E.IDENTIDAD_EN_REVISION and not en_curso:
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
        if en_curso:
            _identidad_en_curso(db, entrega, actor, V.RECHAZADA, {"motivo": codigo_m})
        for e in [] if en_curso else _hermanas(db, entrega):
            _cambiar(db, e, E.IDENTIDAD_RECHAZADA, actor, {"motivo": codigo_m})
    else:
        raise ErrorClover("DECISION_INVALIDA", "Elige aprobar o rechazar.", 422)
    db.commit()
    return detalle_panel(db, codigo, actor)


# ---- C14 / R16 · Coordinación ----------------------------------------------------------------------


DIAS_PARA_ENTREGAR_TARDE = 8


def _franjas(db: Session) -> list[str]:
    return list(comun.parametro(db, "entrega_franjas"))


def _validar_fecha(db: Session, entrega: Entrega, fecha_txt: Any, desde: date, mensaje_desde: str) -> date:
    try:
        fecha = date.fromisoformat(str(fecha_txt))
    except ValueError as e:
        raise ErrorClover("FECHA_INVALIDA", "Escribe la fecha como AAAA-MM-DD.", 422) from e
    limite = entrega.vence_en.astimezone(reloj.ZONA_NEGOCIO).date()
    if limite < reloj.hoy_bogota():
        # El plazo ya pasó: el rifador todavía puede cumplir, pero pronto y mientras Clover no compre el premio.
        limite = reloj.hoy_bogota() + timedelta(days=DIAS_PARA_ENTREGAR_TARDE)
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


def _campos_de_quien_entrega(datos: dict[str, Any]) -> tuple[str, str, str, list[dict[str, str]]]:
    """(lugar, quien, telefono, errores): lo que pone el rifador, al proponer o al aceptar la fecha de quien ganó."""
    errores: list[dict[str, str]] = []
    lugar = (datos.get("lugar") or "").strip()
    if len(lugar) < 10 or "," not in lugar:
        errores.append({"campo": "lugar", "mensaje": "Escribe la dirección completa, con ciudad."})
    quien = (datos.get("quien_entrega") or "").strip()
    if len(quien) < 3:
        errores.append({"campo": "quien_entrega", "mensaje": "Escribe quién va a entregar el premio."})
    telefono = "".join(c for c in str(datos.get("telefono") or "") if c.isdigit())
    if len(telefono) != 10:
        errores.append({"campo": "telefono", "mensaje": "Escribe un teléfono de 10 cifras."})
    return lugar, quien, telefono, errores


def _error_propuesta(errores: list[dict[str, str]], para: str) -> ErrorClover:
    # Con uno solo, el mensaje dice cuál y por qué: puede ser una fecha fuera de plazo, no un dato que falta.
    mensaje = errores[0]["mensaje"] if len(errores) == 1 else f"Revisa {len(errores)} datos para {para}."
    return ErrorClover(
        "PROPUESTA_INVALIDA",
        mensaje,
        422,
        detalles={"campos": errores},
    )


def proponer_rifador(
    db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any], premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    entrega = del_rifador(db, rifador, codigo, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
    _exigir_sin_compra_de_clover(db, entrega)
    if entrega.estado not in (E.POR_COORDINAR, E.PROPUESTA_RIFADOR, E.PROPUESTA_GANADOR, E.AGENDADA):
        mensaje = (
            "Podrás coordinar la entrega cuando Clover verifique a quien ganó."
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
    lugar, quien, telefono, faltan = _campos_de_quien_entrega(datos)
    errores += faltan
    if errores:
        raise _error_propuesta(errores, "enviar la propuesta")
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
    return vista_rifador(db, rifador, codigo, entrega.premio_id)


# Desde dónde propone fecha quien ganó: primero, o en respuesta a la del rifador.
GANADOR_PROPONE = {E.POR_COORDINAR, E.PROPUESTA_RIFADOR}


def _direccion(datos: dict[str, Any]) -> str | None:
    direccion = (datos.get("direccion") or "").strip()
    if direccion and len(direccion) < 10:
        raise ErrorClover("DIRECCION_INVALIDA", "Escribe la dirección completa, con ciudad.", 422)
    return direccion[:200] or None


def aceptar_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any], premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
    if entrega.estado != E.PROPUESTA_RIFADOR:
        raise Conflicto("SIN_PROPUESTA", "No hay una propuesta del rifador por aceptar.")
    direccion = _direccion(datos)
    if direccion:
        entrega.direccion_ganador = direccion
    entrega.agendada_en = reloj.ahora()
    _cambiar(db, entrega, E.AGENDADA, usuario, {"acepto": "ganador"})
    eventos.publicar(db, "entrega.agendada", {"rifa_codigo": rifa_de(db, entrega).codigo, "entrega": entrega.codigo})
    db.commit()
    return reclamo(db, usuario, boleto_id, entrega.premio_id)


def contraproponer_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, datos: dict[str, Any], premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    """Quien ganó propone una fecha: la primera, o en respuesta a la del rifador. Él la acepta o propone otra."""
    entrega = _de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
    if entrega.estado == E.PROPUESTA_GANADOR:
        raise Conflicto("PROPUESTA_ENVIADA", "Ya enviaste tu propuesta. Te avisamos cuando el rifador responda.")
    if entrega.estado not in GANADOR_PROPONE:
        mensaje = (
            "Podrás proponer la fecha cuando verifiquemos tu identidad."
            if entrega.estado not in IDENTIDAD_RESUELTA
            else "La entrega ya no se puede reprogramar en este paso."
        )
        raise Conflicto("COORDINACION_NO_DISPONIBLE", mensaje, detalles={"estado": entrega.estado})
    if proveedores.obtener("respaldos").compra_en_curso(db, entrega.id):
        raise Conflicto("CLOVER_YA_COMPRO", "Clover ya compró tu premio y acuerda la entrega contigo.")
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
    direccion = _direccion(datos)
    if direccion:
        entrega.direccion_ganador = direccion
    entrega.propuesta_por = "ganador"
    entrega.propuesta_fecha = fecha
    entrega.propuesta_franja = franja
    entrega.propuesta_comentario = comentario or None
    entrega.propuesta_en = reloj.ahora()
    entrega.propuestas += 1
    _cambiar(db, entrega, E.PROPUESTA_GANADOR, usuario, {"fecha": fecha.isoformat(), "franja": franja})
    db.commit()
    salida = reclamo(db, usuario, boleto_id, entrega.premio_id)
    salida["mensaje"] = f"Enviamos tu propuesta. Te avisamos cuando {_nombre_rifador(db, entrega.rifador_id)} responda."
    return salida


def _faltan_para_aceptar(entrega: Entrega) -> list[str]:
    """Si quien ganó propuso primero, el rifador todavía no ha dicho quién entrega ni dónde."""
    if entrega.estado != E.PROPUESTA_GANADOR:
        return []
    datos = {
        "lugar": entrega.propuesta_lugar or entrega.direccion_ganador,
        "quien_entrega": entrega.quien_entrega,
        "telefono": entrega.telefono_entrega,
    }
    return [campo for campo, valor in datos.items() if not valor]


def aceptar_rifador(
    db: Session,
    rifador: Usuario,
    codigo: str,
    premio_id: uuid.UUID | None = None,
    datos: dict[str, Any] | None = None,
) -> dict[str, Any]:
    entrega = del_rifador(db, rifador, codigo, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
    if entrega.estado != E.PROPUESTA_GANADOR:
        raise Conflicto("SIN_PROPUESTA", "No hay una propuesta de quien ganó por aceptar.")
    if _faltan_para_aceptar(entrega):
        dados = {k: v for k, v in (datos or {}).items() if v}
        dados.setdefault("lugar", entrega.direccion_ganador)  # quien ganó ya dijo dónde
        lugar, quien, telefono, errores = _campos_de_quien_entrega(dados)
        if errores:
            raise _error_propuesta(errores, "aceptar la fecha")
        entrega.propuesta_lugar, entrega.quien_entrega = lugar[:200], quien[:120]
        entrega.telefono_entrega = telefono
    entrega.agendada_en = reloj.ahora()
    _cambiar(db, entrega, E.AGENDADA, rifador, {"acepto": "rifador"})
    eventos.publicar(db, "entrega.agendada", {"rifa_codigo": codigo.upper(), "entrega": entrega.codigo})
    db.commit()
    return vista_rifador(db, rifador, codigo, entrega.premio_id)


# ---- R16 · Acta y declaraciones ---------------------------------------------------------------------


def _exige_tarjeta(db: Session, rifa: Rifa, entrega: Entrega) -> bool:
    grupos = {g.lower() for g in comun.parametro(db, "entrega_tarjeta_propiedad_grupos")}
    categoria = (por_premio.categoria(db, rifa, entrega) or "").lower()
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


def _seriales(db: Session, rifa: Rifa) -> dict[uuid.UUID, str]:
    """El serial (o chasis) que trae la factura de cada premio del combo."""
    from app.modulos.rifas.modelos import EvidenciaRifa

    salida: dict[uuid.UUID, str] = {}
    q = select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.premio_id.is_not(None))
    for ev in db.scalars(q.order_by(EvidenciaRifa.creada_en)):
        serial = premios_rifa.serial_de(ev)
        if serial and ev.premio_id is not None:
            salida[ev.premio_id] = serial
    return salida


def _exigir_serial_del_premio(db: Session, rifa: Rifa, entrega: Entrega, serial: str | None) -> None:
    """«Es el premio 2 del combo, no otro»: el serial del acta no puede ser el de otro de los premios."""
    escrito = premios_rifa.normalizar(serial or "")
    if not rifa.es_combo or not escrito:
        return
    seriales = _seriales(db, rifa)
    if entrega.premio_id is not None and seriales.get(entrega.premio_id) == escrito:
        return
    otro = next((p for p, s in seriales.items() if s == escrito and p != entrega.premio_id), None)
    if otro is not None:
        p = db.get(PremioRifa, otro)
        raise ErrorClover(
            "ACTA_DE_OTRO_PREMIO",
            f"Ese serial es de {p.nombre if p else 'otro premio'}. Revisa cuál premio estás entregando.",
            422,
            detalles={"premio_id": str(otro)},
        )


def registrar_acta(
    db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any], premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    from app.modulos.dinero_entrega import vivienda  # import tardío: vivienda usa este módulo

    entrega = del_rifador(db, rifador, codigo, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
    _exigir_sin_compra_de_clover(db, entrega)
    if entrega.estado not in (E.AGENDADA, E.CORRECCION_PEDIDA):
        raise Conflicto(
            "ACTA_NO_DISPONIBLE",
            "Podrás llenar el acta cuando la entrega esté confirmada con el ganador.",
            detalles={"estado": entrega.estado},
        )
    hoy = reloj.hoy_bogota()
    if entrega.estado == E.AGENDADA and entrega.propuesta_fecha and hoy < entrega.propuesta_fecha:
        raise Conflicto("ACTA_ANTES_DE_TIEMPO", "Podrás llenar el acta el día de la entrega.")
    rifa = rifa_de(db, entrega)
    faltan: list[str] = []
    if not datos.get("foto_premio_ref"):
        faltan.append("Agrega la foto del premio entregado.")
    if vivienda.falta_certificado(db, rifa, entrega):
        faltan.append("Sube el certificado de tradición nuevo, a nombre de quien ganó.")
    if _exige_tarjeta(db, rifa, entrega) and not datos.get("tarjeta_propiedad_ref"):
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
        faltan.append("Confirma que viste la cédula original de quien ganó.")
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
    _exigir_serial_del_premio(db, rifa, entrega, datos.get("serial"))
    if pide_codigo:
        try:
            premio.exigir_codigo(db, entrega, datos.get("codigo_verificacion"), _hermanas(db, entrega))
        except ErrorClover:
            db.commit()  # el intento fallido queda contado
            raise
    ahora = reloj.ahora()
    for anterior in db.scalars(select(Acta).where(Acta.entrega_id == entrega.id, Acta.vigente.is_(True))):
        anterior.vigente = False
    db.flush()
    boleto = db.get(Boleto, entrega.boleto_id)
    es_vivienda = por_premio.es_vivienda(db, rifa, entrega)
    plantilla = TEXTO_DECLARACION_COMBO if rifa.es_combo else TEXTO_DECLARACION_RIFADOR
    texto = plantilla.format(
        premio=por_premio.nombre(db, rifa, entrega) or "",
        orden=entrega.orden,
        total=len(_hermanas(db, entrega)),
        estado=", con la escritura registrada a su nombre" if es_vivienda else ", nuevo",
        numero=_numero(db, rifa, boleto.numero if boleto else 0),
        rifa=rifa.codigo,
        # Una rifa «verificada» no tiene autorización: quien firma no puede decir que sí.
        autorizacion=""
        if garantias.es_verificada(rifa)
        else f", autorizada por {rifa.numero_autorizacion or 'la autorización del operador'}",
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
    nombre = por_premio.nombre(db, rifa, entrega) or "tu premio"
    db.flush()
    db.refresh(acta)
    _cambiar(db, entrega, E.ACTA_POR_REVISAR, rifador, {"acta": acta.numero})
    eventos.publicar(db, "entrega.acta_registrada", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo})
    if nuevo_plazo and entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        avisar(
            db,
            entrega,
            "rifador",
            f"Declaración jurada de la rifa {rifa.codigo}",
            f"Registraste la entrega {'de ' + nombre if rifa.es_combo else 'del premio'}. Tienes hasta el "
            f"{comun.fecha_txt(entrega.declaracion_vence_en)} para subir en PDF la declaración jurada de quien ganó. "
            "Si no la presentas a tiempo, no podrás tramitar nuevas rifas.",
        )
    db.commit()
    return vista_rifador(db, rifador, codigo, entrega.premio_id)


def _subir_declaracion(db: Session, entrega: Entrega, actor: Usuario, ref: str | None) -> None:
    exigir_sin_pausa(entrega)
    abierta = entrega.estado in (E.AGENDADA, E.ACTA_POR_REVISAR, E.CORRECCION_PEDIDA)
    # Si el rifador nunca agendó y el premio lo compró Clover, la declaración se sube igual.
    if not abierta and not proveedores.obtener("respaldos").compra_en_curso(db, entrega.id):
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
        db, "entrega.declaracion_recibida", "entrega", entrega.codigo, actor, {"rifa": rifa_de(db, entrega).codigo}
    )


def subir_declaracion_ganador(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, ref: str | None, premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    _subir_declaracion(db, entrega, usuario, ref)
    db.commit()
    return reclamo(db, usuario, boleto_id, entrega.premio_id)


def subir_declaracion_rifador(
    db: Session, rifador: Usuario, codigo: str, ref: str | None, premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    entrega = del_rifador(db, rifador, codigo, premio_id, bloquear=True)
    _subir_declaracion(db, entrega, rifador, ref)
    db.commit()
    return vista_rifador(db, rifador, codigo, entrega.premio_id)


def generar_codigo(db: Session, usuario: Usuario, boleto_id: uuid.UUID) -> dict[str, Any]:
    """A-18 · C12: el ganador pide un código nuevo. Se muestra UNA vez (y va al correo); el anterior deja de servir."""
    ahora = reloj.ahora()
    entregas = _hermanas(db, _de_ganador(db, usuario, boleto_id, bloquear=True, exigir=False))
    abiertas = [e for e in entregas if e.estado not in ESTADOS_FINALES and not premio.sin_reclamar_a_tiempo(e, ahora)]
    if not abiertas:
        raise Conflicto("CODIGO_NO_DISPONIBLE", "Este premio ya no necesita código: está entregado o prescrito.")
    por_usar = [e for e in abiertas if e.codigo_validado_en is None]
    if not por_usar:
        raise Conflicto("CODIGO_YA_USADO", "Ya entregaste tu código al recibir el premio.")
    codigo = premio.nuevo_codigo(por_usar)  # el mismo para todos los premios que faltan
    entrega = por_usar[0]
    rifa = rifa_de(db, entrega)
    auditoria.registrar(db, "entrega.codigo_generado", "entrega", entrega.codigo, usuario, {"rifa": rifa.codigo})
    avisar(
        db,
        entrega,
        "ganador",
        f"Tu nuevo código para reclamar el premio de {rifa.codigo}",
        f"Tu código de verificación es {codigo}. El anterior ya no sirve. Dáselo solo a quien te entregue el premio.",
        "Tienes un código nuevo para tu premio",
        "Está en tu correo. El anterior ya no sirve.",
        destacado=codigo,
    )
    db.commit()
    salida = reclamo(db, usuario, boleto_id)
    salida["codigo"] = codigo
    salida["mensaje"] = "Este es tu código nuevo. También te lo enviamos al correo; el anterior ya no sirve."
    return salida


def confirmar_recibido(
    db: Session, usuario: Usuario, boleto_id: uuid.UUID, confirmo: bool, premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    entrega = _de_ganador(db, usuario, boleto_id, premio_id, bloquear=True)
    if not confirmo:
        rifa = rifa_de(db, entrega)
        casilla = (
            "Recibí las llaves y la escritura quedó registrada a mi nombre."
            if rifa.es_combo and por_premio.es_vivienda(db, rifa, entrega)
            else "Recibí el premio nuevo, en su empaque y en buen estado."
        )
        raise ErrorClover("CONFIRMACION_REQUERIDA", f"Marca la casilla: «{casilla}»", 422)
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
        db, "entrega.recibido_confirmado", "entrega", entrega.codigo, usuario, {"rifa": rifa_de(db, entrega).codigo}
    )
    db.commit()
    return reclamo(db, usuario, boleto_id, entrega.premio_id)


# ---- A8 · Panel ------------------------------------------------------------------------------------


REVISION = [
    ("acta_nombre_boleto", "El acta tiene el nombre de quien ganó y el número del boleto"),
    ("acta_firmas", "El acta tiene las firmas de quien rifa y de quien ganó"),
    ("declaracion_firmada", "La declaración juramentada está completa y firmada"),
    ("fecha_entrega", "La fecha de entrega es la acordada"),
    ("serial_factura", "El serial del premio coincide con la factura"),
]


def _revision(db: Session, rifa: Rifa, entrega: Entrega) -> list[tuple[str, str]]:
    """Las casillas que se marcan al validar un acta."""
    if not rifa.es_combo:
        return REVISION
    base = REVISION
    if por_premio.es_vivienda(db, rifa, entrega):
        certificado = ("certificado_nuevo", "El certificado de tradición nuevo está a nombre de quien ganó")
        base = [certificado if k == "serial_factura" else (k, t) for k, t in REVISION]
    return [("premio_del_combo", f"Es el premio {entrega.orden} del combo, no otro"), *base]


def cerrar(
    db: Session,
    actor: Usuario,
    codigo: str,
    revisado: bool,
    revision: dict[str, bool],
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    entrega = del_panel(db, codigo, premio_id, bloquear=True)
    exigir_sin_pausa(entrega)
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
    _exigir_sin_compra_de_clover(db, entrega)
    if entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        raise Conflicto("FALTA_DECLARACION", "Falta la declaración juramentada de quien ganó.")
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    casillas = _revision(db, rifa, entrega)
    marcadas = {k: bool(revision.get(k)) for k, _ in casillas}
    sin_marcar = [t for k, t in casillas if not marcadas[k]]
    ahora = reloj.ahora()
    entrega.cerrada_en, entrega.cerrada_por, entrega.revision = ahora, actor.id, marcadas
    _cambiar(db, entrega, E.CERRADA, actor, {"sin_marcar": len(sin_marcar)})
    todas = por_premio.activas(db, rifa.id)
    faltan = [e for e in todas if e.estado != E.CERRADA]
    if not faltan:
        _todo_entregado(db, rifa, entrega, todas, actor, ahora)
    eventos.publicar(db, "entrega.cerrada", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo})
    avisar(
        db,
        entrega,
        "ganador",
        "Constancia de entrega de tu premio",
        f"Clover validó la entrega de {por_premio.nombre(db, rifa, entrega)} (rifa {rifa.codigo}) el "
        f"{comun.fecha_txt(ahora)}. Guardamos el acta y tu declaración.",
    )
    db.commit()
    salida = detalle_panel(db, codigo, actor, entrega.premio_id)
    salida["sin_marcar"] = sin_marcar
    if faltan:
        verbo = "Falta" if len(faltan) == 1 else "Faltan"
        salida["mensaje"] = (
            f"Acta validada: van {len(todas) - len(faltan)} de {len(todas)}. {verbo} "
            f"{premios_rifa.unir([por_premio.nombre(db, rifa, e) or '' for e in faltan])}. "
            "El pago al rifador espera a que estén todos."
        )
    elif rifa.es_combo:
        salida["mensaje"] = (
            f"Acta validada: están los {len(todas)} premios. La rifa pasa a «Premio entregado» y el desembolso queda "
            "pedido."
        )
    else:
        salida["mensaje"] = (
            "Entrega cerrada. La rifa pasa a «Premio entregado» y Finanzas ya puede pedir el desembolso."
        )
    return salida


def _exigir_sin_compra_de_clover(db: Session, entrega: Entrega) -> None:
    if proveedores.obtener("respaldos").compra_en_curso(db, entrega.id):
        raise Conflicto(
            "CLOVER_YA_COMPRO",
            "Clover ya compró este premio con el respaldo y se lo entrega a quien ganó. Escríbenos si ya lo "
            "entregaste.",
        )


def cerrar_por_clover(db: Session, entrega: Entrega, actor: Usuario, datos: dict[str, Any]) -> Acta:
    """El premio lo compró y lo entregó Clover con el respaldo (el rifador no cumplió). Deja un acta como las demás:
    `acta_ref` (PDF firmado por las dos partes), `foto_ref`, `serial`, `lugar` y `respaldo`. No hace commit.

    Solo la llama el módulo `respaldo`, después de la compra aprobada por dos personas."""
    exigir_sin_pausa(entrega)
    if entrega.declaracion_estado != EstadoDeclaracion.RECIBIDA:
        ref = datos.get("declaracion_ref")
        if not ref:
            raise Conflicto("FALTA_DECLARACION", "Falta la declaración juramentada de quien ganó.")
        archivos.validar_referencia(db, ref, actor.id, PROPOSITOS_DECLARACION)
        entrega.declaracion_ref, entrega.declaracion_estado = ref, EstadoDeclaracion.RECIBIDA
        entrega.declaracion_subida_en, entrega.declaracion_subida_por = reloj.ahora(), actor.id
        entrega.declaracion_nota = None
    archivos.validar_referencia(db, datos["foto_ref"], actor.id, PROPOSITOS_FOTO_ACTA)
    archivos.validar_referencia(db, datos["acta_ref"], actor.id, {"acta_entrega"})
    rifa = ciclo.obtener(db, rifa_de(db, entrega).codigo, bloquear=True)
    ahora = reloj.ahora()
    for anterior in db.scalars(select(Acta).where(Acta.entrega_id == entrega.id, Acta.vigente.is_(True))):
        anterior.vigente = False
    db.flush()
    nombre = por_premio.nombre(db, rifa, entrega) or "el premio"
    acta = Acta(
        entrega_id=entrega.id,
        entregado_en=ahora,
        lugar=str(datos.get("lugar") or "")[:200],
        serial=(datos.get("serial") or "").strip()[:80] or None,
        foto_premio_ref=datos["foto_ref"],
        autoriza_fotos=False,
        autoriza_publicar=False,
        firma_entrega_ref=datos["acta_ref"],
        firma_entrega_en=ahora,
        firma_recibe_ref=datos["acta_ref"],
        firma_recibe_en=ahora,
        declaracion_rifador_texto=(
            f"Clover S.A.S. compró y entregó {nombre} de la rifa {rifa.codigo} con el respaldo {datos['respaldo']}, "
            "porque el rifador no lo entregó en el plazo."
        ),
        cedula_vista_en_persona=False,
        registrada_por=actor.id,
        registrada_en=ahora,
        vigente=True,
    )
    db.add(acta)
    db.flush()
    db.refresh(acta)
    entrega.acta_registrada_en = ahora
    entrega.cerrada_en, entrega.cerrada_por = ahora, actor.id
    entrega.revision = {"entregado_por_clover": True}
    _cambiar(db, entrega, E.CERRADA, actor, {"acta": acta.numero, "respaldo": datos["respaldo"]})
    todas = por_premio.activas(db, rifa.id)
    if all(e.estado == E.CERRADA for e in todas):
        _todo_entregado(db, rifa, entrega, todas, actor, ahora)
    eventos.publicar(db, "entrega.cerrada", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo})
    return acta


def _todo_entregado(
    db: Session, rifa: Rifa, entrega: Entrega, todas: list[Entrega], actor: Usuario, ahora: datetime
) -> None:
    """Se validó la última acta: la rifa avanza, se le informa al operador y se habilita el desembolso."""
    if rifa.estado == EstadoRifa.SORTEADA:
        ciclo.cambiar_estado(
            db, rifa, EstadoRifa.PREMIO_ENTREGADO, actor, motivo="entrega_cerrada", datos={"entrega": entrega.codigo}
        )

    def numero(e: Entrega) -> int | None:
        acta = _acta_vigente(db, e)
        return acta.numero if acta else None

    datos: dict[str, Any] = {
        "rifa": rifa.codigo,
        "entrega": entrega.codigo,
        "acta": numero(entrega),
        "cerrada_en": ahora.isoformat(),
    }
    if rifa.es_combo:
        datos["premios"] = [
            {
                "nombre": por_premio.nombre(db, rifa, e),
                "entrega": e.codigo,
                "acta": numero(e),
                "cerrada_en": iso(e.cerrada_en),
            }
            for e in todas
        ]
    operador.tramitar_si_hay(db, rifa.modo_operador, "registrar_entrega", datos, rifa.id, rifa.rifador_id, actor)
    from app.modulos.dinero_entrega import desembolsos  # import tardío: desembolsos usa este módulo

    desembolsos.al_cerrar_entrega(db, rifa, actor)


def pedir_correccion(
    db: Session,
    actor: Usuario,
    codigo: str,
    motivo_codigo: str | None,
    detalle: str | None,
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    entrega = del_panel(db, codigo, premio_id, bloquear=True)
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
    salida = detalle_panel(db, codigo, actor, entrega.premio_id)
    salida["mensaje"] = "Le pedimos la corrección al rifador. La fecha límite no cambia. Queda en la bitácora."
    return salida


def caso_incumplimiento(
    db: Session,
    actor: Usuario,
    codigo: str,
    motivo_codigo: str | None,
    detalle: str | None,
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """En un combo se responde por el premio que falta: las otras entregas siguen."""
    entrega = del_panel(db, codigo, premio_id, bloquear=True)
    rifa = rifa_de(db, entrega)
    del_premio = {"premio": por_premio.nombre(db, rifa, entrega)} if rifa.es_combo else {}
    if entrega.estado in ESTADOS_FINALES:
        raise Conflicto("ENTREGA_CERRADA", "La entrega ya está cerrada.")
    codigo_m, texto = comun.validar_motivo(db, "caso_incumplimiento", motivo_codigo, detalle)
    ya = entrega.incumplimiento or {}
    if ya.get("caso"):
        db.rollback()
        salida = detalle_panel(db, codigo, actor, entrega.premio_id)
        salida["mensaje"] = f"El caso ya está abierto: {ya['caso']}."
        return salida
    que = comun.texto_motivo(db, "caso_incumplimiento", codigo_m)
    premio = f" · {del_premio['premio']}" if del_premio else ""
    caso = proveedores.obtener("asuntos_abiertos").abrir_por_entrega(
        db,
        actor,
        rifa_id=rifa.id,
        rifador_id=entrega.rifador_id,
        entrega=entrega.codigo,
        asunto=f"Incumplimiento en la entrega de {rifa.codigo}{premio}: {que}",
        descripcion=texto or que,
        motivo_codigo=codigo_m,
    )
    # Uno que se registró antes de que existiera el caso conserva quién lo abrió y cuándo.
    entrega.incumplimiento = {
        "motivo_codigo": codigo_m,
        "detalle": texto,
        "abierto_por": str(actor.id),
        "abierto_en": iso(reloj.ahora()),
        **ya,
        "caso": caso,
    }
    auditoria.registrar(
        db,
        "entrega.incumplimiento",
        "entrega",
        entrega.codigo,
        actor,
        {"rifa": codigo.upper(), "motivo": codigo_m, "caso": caso, **del_premio},
    )
    eventos.publicar(
        db,
        "entrega.incumplimiento",
        {
            "rifa_codigo": codigo.upper(),
            "entrega": entrega.codigo,
            "motivo_codigo": codigo_m,
            "rifador_id": str(entrega.rifador_id),
            "caso": caso,
            **del_premio,
        },
    )
    db.commit()
    salida = detalle_panel(db, codigo, actor, entrega.premio_id)
    salida["mensaje"] = (
        f"Abrimos el caso {caso} en Reclamos. Queda en la bitácora."
        if caso
        else "Registramos el incumplimiento. Queda en la bitácora."
    )
    return salida


REPETIR_MENSAJE = timedelta(minutes=10)
MENSAJE_ENVIADO = "entrega.mensaje_enviado"


def _mensajes(db: Session, entrega: Entrega) -> list[Any]:
    from app.modulos.auditoria.modelos import EventoAuditoria

    return list(
        db.scalars(
            select(EventoAuditoria)
            .where(
                EventoAuditoria.entidad == "entrega",
                EventoAuditoria.entidad_id == entrega.codigo,
                EventoAuditoria.accion == MENSAJE_ENVIADO,
            )
            .order_by(EventoAuditoria.id)
        )
    )


def escribir_al_rifador(
    db: Session, actor: Usuario, codigo: str, texto: str | None, premio_id: uuid.UUID | None = None
) -> dict[str, Any]:
    """El equipo le escribe a quien rifa sobre esta entrega: le llega como aviso y queda en el historial."""
    entrega = del_panel(db, codigo, premio_id, bloquear=True)
    if entrega.estado in ESTADOS_FINALES:
        raise Conflicto("ENTREGA_CERRADA", "La entrega ya está cerrada.")
    limpio = textos.libre(texto, 1, textos.MENSAJE_MAX, "texto", "MENSAJE_VACIO")
    desde = reloj.ahora() - REPETIR_MENSAJE
    if any(m.datos.get("texto") == limpio and m.ocurrido_en > desde for m in _mensajes(db, entrega)):
        raise Conflicto("MENSAJE_REPETIDO", "Ya enviaste ese mismo mensaje hace un momento.")
    rifa = rifa_de(db, entrega)
    auditoria.registrar(db, MENSAJE_ENVIADO, "entrega", entrega.codigo, actor, {"rifa": rifa.codigo, "texto": limpio})
    avisar(
        db,
        entrega,
        "rifador",
        f"Clover te escribió sobre la entrega de {rifa.codigo}",
        limpio,
        titulo=f"Clover te escribió sobre la entrega de {por_premio.nombre(db, rifa, entrega) or rifa.codigo}",
        detalle=limpio,
    )
    db.commit()
    salida = detalle_panel(db, codigo, actor, entrega.premio_id)
    salida["mensaje"] = "Mensaje enviado. Queda en el historial de la entrega."
    return salida


def pausar(db: Session, codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
    """Pausa la entrega de todos los premios que faltan: el caso es sobre la rifa o sobre quien ganó."""
    rifa = ciclo.obtener(db, codigo)
    por_pausar = [
        e
        for e in por_premio.activas(db, rifa.id, bloquear=True)
        if e.estado not in ESTADOS_FINALES and e.pausada_en is None
    ]
    for entrega in por_pausar:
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
    return bool(por_pausar)


def reanudar(db: Session, codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
    rifa = ciclo.obtener(db, codigo)
    pausadas = [e for e in por_premio.activas(db, rifa.id, bloquear=True) if e.pausada_en is not None]
    for entrega in pausadas:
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
    return bool(pausadas)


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
        entregas = por_premio.activas(db, rifa.id)
        return por_premio.principal(entregas, "panel").estado if entregas else None

    def premios(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        """La entrega de cada premio de un combo; vacía si la rifa tiene un solo premio o aún no hay ganador."""
        rifa = db.get(Rifa, rifa_id)
        if rifa is None or not rifa.es_combo:
            return []
        return por_premio.lista(db, rifa, por_premio.activas(db, rifa.id), "panel")

    def premios_entregados(self, db: Session, rifa_id: uuid.UUID) -> int:
        """Cuántas actas ya se validaron. Con una sola, el resultado del sorteo ya no se corrige."""
        return sum(1 for e in por_premio.activas(db, rifa_id) if e.estado == E.CERRADA)

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        en_acta = exists().where(
            or_(
                Acta.foto_premio_ref == referencia,
                Acta.foto_con_ganador_ref == referencia,
                Acta.tarjeta_propiedad_ref == referencia,
                Acta.firma_entrega_ref == referencia,
                Acta.firma_recibe_ref == referencia,
            )
        )
        en_tramite = or_(
            *(Entrega.tramite[paso]["archivo_ref"].astext == referencia for paso in PASOS_VIVIENDA_CON_ARCHIVO)
        )
        en_entrega = exists().where(or_(Entrega.declaracion_ref == referencia, en_tramite))
        from app.modulos.dinero_entrega import giros

        return bool(db.scalar(select(or_(en_acta, en_entrega)))) or giros.archivo_en_uso(db, referencia)

    def entregadas(self, db: Session, rifa_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[dict[str, Any]]]:
        """Para el perfil público del rifador (C19): fecha y ciudad de cada entrega cerrada. `Acta.lugar` es la
        dirección que escribió el rifador: de ahí solo sale el municipio."""
        filas = db.execute(
            select(Entrega, Acta, PremioRifa.nombre)
            .join(Acta, and_(Acta.entrega_id == Entrega.id, Acta.vigente.is_(True)))
            .outerjoin(PremioRifa, PremioRifa.id == Entrega.premio_id)
            .where(Entrega.rifa_id.in_(rifa_ids), Entrega.estado == E.CERRADA)
            .order_by(Entrega.rifa_id, Entrega.orden)
        ).all()
        salida: dict[uuid.UUID, list[dict[str, Any]]] = {}
        for entrega, acta, nombre_premio in filas:
            salida.setdefault(entrega.rifa_id, []).append(
                {
                    "orden": entrega.orden,
                    "premio": nombre_premio,
                    "entregada_en": acta.entregado_en,
                    "ciudad": municipios.ciudad_en(db, acta.lugar),
                }
            )
        return salida

    def identidad_ganador(self, db: Session, rifa_id: uuid.UUID) -> dict[str, Any] | None:
        """Una sola para todos los premios. Con `en_persona` nadie ha visto la cédula hasta el día de la entrega: sigue
        pendiente hasta que hay acta."""
        activas = por_premio.activas(db, rifa_id)
        if not activas:
            return None
        e = activas[0]
        enviada = db.scalar(
            select(func.max(VerificacionGanador.enviada_en)).where(
                VerificacionGanador.entrega_id.in_([x.id for x in activas])
            )
        )
        vista = db.scalar(
            select(func.min(Acta.registrada_en)).where(
                Acta.entrega_id.in_([x.id for x in activas]), Acta.cedula_vista_en_persona.is_(True)
            )
        )
        verificada = e.identidad_verificada_en or vista
        if verificada is not None:
            estado, texto = "verificada", "Identidad verificada"
        elif e.estado == E.IDENTIDAD_RECHAZADA:
            estado, texto = "rechazada", "No se pudo verificar su identidad"
        elif e.identidad_modalidad == "en_persona":
            estado, texto = "pendiente", "Muestra su cédula el día de la entrega"
        elif enviada is not None:
            estado, texto = "pendiente", "Verificando identidad"
        else:
            estado, texto = "pendiente", "Todavía no verifica su identidad"
        avisado = db.scalar(
            select(func.min(EventoAuditoria.ocurrido_en)).where(
                EventoAuditoria.accion == "entrega.creada", EventoAuditoria.entidad_id == e.codigo
            )
        )
        return {
            "estado": estado,
            "texto": texto,
            "avisado_en": avisado,
            "enviada_en": enviada,
            "verificada_en": verificada,
        }

    def actas(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        activas = por_premio.activas(db, rifa_id)
        rifa = db.get(Rifa, rifa_id)
        assert rifa is not None
        salida = []
        for e in activas:
            acta = _acta_vigente(db, e)
            salida.append(
                {
                    "premio_id": e.premio_id if len(activas) > 1 else None,
                    "orden": e.orden,
                    "premio": por_premio.nombre(db, rifa, e),
                    "numero": acta.numero if acta else None,
                    "entregado_en": acta.entregado_en if acta else None,
                }
            )
        return salida

    def a_tiempo(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int]:
        """Cuentan las entregas validadas y las que ya pasaron su plazo. Lo que entregó Clover con el respaldo cuenta en
        el total, nunca a tiempo: el rifador no cumplió."""
        por_clover = func.coalesce(Entrega.revision["entregado_por_clover"].astext, "false") == "true"
        total, a_tiempo = db.execute(
            select(
                func.count(),
                func.count().filter(Entrega.estado == E.CERRADA, Acta.entregado_en <= Entrega.vence_en, ~por_clover),
            )
            .select_from(Entrega)
            .outerjoin(Acta, and_(Acta.entrega_id == Entrega.id, Acta.vigente.is_(True)))
            .where(
                Entrega.rifador_id == rifador_id,
                Entrega.estado.not_in([E.ANULADA, E.PRESCRITA]),
                or_(Entrega.estado == E.CERRADA, Entrega.vencida_en.is_not(None)),
            )
        ).one()
        return {"a_tiempo": a_tiempo, "total": total}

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
        .distinct()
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
        rifa = rifa_de(db, entrega)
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
    """A-17 (RQ-140): venció el plazo sin reclamo. El premio queda «prescrito»; no hace commit.
    En un combo prescriben todos a la vez (se reclaman juntos) y se avisa una sola vez."""
    rifa = rifa_de(db, entrega)
    ya_avisado = any(e.estado == E.PRESCRITA for e in _hermanas(db, entrega))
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
    if ya_avisado:
        return
    fecha = comun.fecha_txt(entrega.plazo_reclamo.date())
    avisar(
        db,
        entrega,
        "ganador",
        f"Tu premio de la rifa {rifa.codigo} prescribió",
        f"El plazo para reclamar {rifa.nombre_premio} venció el {fecha} y el premio quedó prescrito.",
    )
    avisar(
        db,
        entrega,
        "rifador",
        f"El premio de la rifa {rifa.codigo} prescribió",
        f"Quien ganó no lo reclamó antes del {fecha}. El premio quedó prescrito: Clover te indicará cómo seguir "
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
        .order_by(Entrega.rifa_id, Entrega.orden)
        .with_for_update(skip_locked=True)
    ).all()
    for entrega in abiertas:
        if entrega.estado in premio.SIN_RECLAMO | {E.IDENTIDAD_EN_REVISION}:
            _recalcular_plazo(db, entrega)
        rifa = rifa_de(db, entrega)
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
        rifa = rifa_de(db, entrega)
        entrega.declaracion_vencida_en = ahora
        auditoria.registrar(db, "entrega.declaracion_vencida", "entrega", entrega.codigo, None, {"rifa": rifa.codigo})
        eventos.publicar(
            db,
            "entrega.declaracion_vencida",
            {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "rifador_id": str(entrega.rifador_id)},
        )
        avisar(
            db,
            entrega,
            "rifador",
            f"Venció el plazo de la declaración jurada de {rifa.codigo}",
            "No recibimos la declaración jurada de quien ganó a tiempo. Mientras no la presentes, no puedes tramitar "
            "nuevas rifas.",
        )
        cambios += 1
    db.commit()
    return cambios


def trabajo_purgar_identidad(db: Session) -> int:
    """Suelta las fotos de identidad del ganador N meses después de cerrar la entrega (C13).

    Sin nadie que las use, `identidad.fotos.trabajo_borrar` las borra del almacén."""
    meses = int(comun.parametro(db, "identidad_ganador_retencion_meses"))
    limite = reloj.ahora() - timedelta(days=30 * meses)
    # En un combo se cuenta desde que se cerró la última entrega: la identidad es una sola para todas.
    otra = aliased(Entrega)
    otra_reciente = exists().where(
        otra.rifa_id == Entrega.rifa_id,
        otra.boleto_id == Entrega.boleto_id,
        otra.estado != E.ANULADA,
        func.coalesce(otra.cerrada_en, otra.prescrita_en, reloj.ahora()) > limite,
    )
    filas = db.scalars(
        select(VerificacionGanador)
        .join(Entrega, Entrega.id == VerificacionGanador.entrega_id)
        .where(
            or_(
                Entrega.cerrada_en <= limite,
                Entrega.prescrita_en <= limite,
                and_(Entrega.estado == E.ANULADA, VerificacionGanador.enviada_en <= limite),
            ),
            ~otra_reciente,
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
        .where(VerificacionGanador.entrega_id.in_([e.id for e in _hermanas(db, entrega)] or [entrega.id]))
        .order_by(VerificacionGanador.intento.desc())
        .limit(1)
    )


def _fotos_a_repetir(db: Session, usuario: Usuario, ver: VerificacionGanador) -> list[str]:
    """Las que no se pueden volver a usar después de un rechazo. Sin una pista clara, todas."""
    todas = ["cedula_frente", "cedula_reverso", "selfie"]
    if ver.motivo_codigo == "cedula_no_coincide":
        repetir = todas[:2]
    elif ver.foto_a_repetir in todas:
        repetir = [ver.foto_a_repetir]
    else:
        return todas
    # La prueba de vida sirve por un rato: pasado ese tiempo hay que hacerla otra vez.
    vencida = identidad_ganador().pide_fotos and vida.nota_de(db, usuario, ver.selfie_ref or "") is None
    if vencida and "selfie" not in repetir:
        repetir.append("selfie")
    return repetir if all(getattr(ver, f"{f}_ref") for f in todas) else todas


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


def reclamo(db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio_id: uuid.UUID | None = None) -> dict[str, Any]:
    """C12–C14 · El premio del ganador con sus tres pasos (forma de `Reclamo` de compradores). En un combo, los pasos
    son los del premio pedido (o el que sigue) y `combo` trae los de todos."""
    from app.modulos.dinero_entrega import vivienda  # import tardío: vivienda usa este módulo

    entrega = _de_ganador(db, usuario, boleto_id, premio_id)
    rifa = rifa_de(db, entrega)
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
            "fotos_a_repetir": _fotos_a_repetir(db, usuario, ver),
            "intento": ver.intento,
            "contacto_persona": ver.intento >= 2,
        }
    db.commit()  # asegurar_entrega pudo crear la entrega en esta lectura
    return {
        "boleto_id": str(boleto.id),
        "rifa_id": str(rifa.id),
        "rifa_codigo": rifa.codigo,
        "premio": {
            "id": str(entrega.premio_id) if entrega.premio_id else None,
            "orden": entrega.orden,
            "nombre": por_premio.nombre(db, rifa, entrega),
            "valor": por_premio.valor(db, rifa, entrega),
        },
        "combo": por_premio.bloque(db, rifa, _hermanas(db, entrega), "ganador"),
        "vivienda": vivienda.salida(db, rifa, entrega, "ganador"),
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
        # `vence` y el antiguo `vence_entrega` cambiaban de sentido al verificar la identidad: aquí cada plazo es uno.
        "vence_reclamo": iso(entrega.plazo_reclamo),
        "vence_entrega": por_premio.vence_entrega(entrega),
        "puede_proponer": entrega.estado in GANADOR_PROPONE
        and entrega.pausada_en is None
        and not proveedores.obtener("respaldos").compra_en_curso(db, entrega.id),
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
            "verificada": _identidad_vista(db, entrega),
            "en_la_app": _en_la_app(db, entrega, ver),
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
        if rifa is None or not asegurar_entregas(db, rifa):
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


def vista_rifador(db: Session, rifador: Usuario, codigo: str, premio_id: uuid.UUID | None = None) -> dict[str, Any]:
    """R16 · La entrega vista por el rifador. En un combo, la del premio pedido (o el que sigue); `combo` trae todos."""
    from app.modulos.dinero_entrega import vivienda  # import tardío: vivienda usa este módulo

    entrega = del_rifador(db, rifador, codigo, premio_id)
    rifa = rifa_de(db, entrega)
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
        "premio": {
            "id": str(entrega.premio_id) if entrega.premio_id else None,
            "orden": entrega.orden,
            "nombre": por_premio.nombre(db, rifa, entrega),
            "valor": por_premio.valor(db, rifa, entrega),
        },
        "combo": por_premio.bloque(db, rifa, _hermanas(db, entrega), "rifador"),
        "vivienda": vivienda.salida(db, rifa, entrega, "rifador"),
        "estado": visible,
        "estado_interno": entrega.estado,
        "paso": paso,
        "subestado": subestado,
        "pausada": entrega.pausada_en is not None,
        "vence": iso(entrega.vence_en),
        "vence_reclamo": iso(entrega.plazo_reclamo),
        "vence_entrega": por_premio.vence_entrega(entrega),
        "vencida": entrega.vencida_en is not None,
        "estado_premio": premio.estado_premio(entrega, acta),
        "plazo_reclamo": iso(entrega.plazo_reclamo),
        "pide_codigo_verificacion": entrega.codigo_validado_en is None,
        "codigo_validado_en": iso(entrega.codigo_validado_en),
        "ganador": {
            "nombre_completo": boleto.titular_nombre if verificado else None,
            # El alias hasta que se verifica: antes no hace falta saber quién es.
            "nombre_publico": boleto.titular_nombre_publico
            if verificado
            else (ganador.alias if ganador else None) or "Comprador",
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
        "faltan_para_aceptar": _faltan_para_aceptar(entrega),
        "mensajes_de_clover": [
            {"texto": m.datos["texto"], "cuando": iso(m.ocurrido_en)} for m in _mensajes(db, entrega)
        ],
        "puede_registrar_acta": puede_acta
        and entrega.pausada_en is None
        and not vivienda.falta_certificado(db, rifa, entrega),
        "ayuda": None if verificado else "Podrás coordinar la entrega cuando Clover verifique a quien ganó.",
        "acta": _acta_dict(acta),
        "exige_tarjeta_propiedad": _exige_tarjeta(db, rifa, entrega),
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


def rifas_breves(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, dict[str, Any]]:
    """Lo que las colas dicen de cada rifa, en una sola consulta."""
    from app.modulos.rifadores.modelos import PerfilRifador

    duenos = {r.rifador_id for r in rifas}
    datos = {
        id_: (codigo, titular)
        for id_, codigo, titular in db.execute(
            select(Usuario.id, Usuario.codigo, PerfilRifador.nombre_titular)
            .outerjoin(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
            .where(Usuario.id.in_(duenos))
        )
    }
    salida = {}
    for rifa in rifas:
        codigo, titular = datos.get(rifa.rifador_id, (None, None))
        salida[rifa.id] = {
            "codigo": rifa.codigo,
            "nombre": rifa.nombre_premio,
            "moneda": rifa.moneda,
            "rifador_id": str(rifa.rifador_id),
            "rifador_codigo": codigo,
            "rifador": titular,
            "loteria": rifa.loteria_codigo,
            "sorteo": iso(rifa.fecha_sorteo),
            "boletos": rifa.cantidad_boletos,
            "estado": rifa.estado,
            "es_combo": rifa.es_combo,
        }
    return salida


def _rifa_breve(db: Session, rifa: Rifa) -> dict[str, Any]:
    return rifas_breves(db, [rifa])[rifa.id]


def _fila(db: Session, rifa: Rifa, entrega: Entrega | None) -> dict[str, Any]:
    """`entrega`: la del premio que se mira; en la lista, la más urgente del combo."""
    estado = estado_panel(entrega)
    boleto = db.get(Boleto, entrega.boleto_id) if entrega else None
    from app.modulos.dinero_entrega import desembolsos

    return {
        "rifa": _rifa_breve(db, rifa),
        "premio": {
            "id": str(entrega.premio_id) if entrega.premio_id else None,
            "orden": entrega.orden,
            "nombre": por_premio.nombre(db, rifa, entrega),
            "valor": por_premio.valor(db, rifa, entrega),
        }
        if entrega
        else None,
        "combo": por_premio.bloque(db, rifa, _hermanas(db, entrega), "panel") if entrega else None,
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
    por_rifa: dict[uuid.UUID, list[Entrega]] = {}
    for e in db.scalars(select(Entrega).where(Entrega.estado != E.ANULADA).order_by(Entrega.rifa_id, Entrega.orden)):
        por_rifa.setdefault(e.rifa_id, []).append(e)
    # Una fila por rifa: la de un combo muestra el premio más urgente.
    entregas = {rifa_id: por_premio.principal(lista, "panel") for rifa_id, lista in por_rifa.items()}
    rifas_q = select(Rifa).where(
        or_(Rifa.id.in_(list(entregas)), Rifa.estado.in_([EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO]))
    )
    if loteria:
        rifas_q = rifas_q.where(Rifa.loteria_codigo == loteria)
    if rifador:
        rifas_q = rifas_q.where(Rifa.rifador_id == comun.id_rifador(db, rifador))
    if q:
        patron = f"%{q.strip()}%"
        con_premio = select(PremioRifa.rifa_id).where(PremioRifa.nombre.ilike(patron))
        rifas_q = rifas_q.where(
            or_(Rifa.codigo.ilike(patron), Rifa.nombre_premio.ilike(patron), Rifa.id.in_(con_premio))
        )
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
        if estado_premio and not any(
            premio.estado_premio(e, _acta_vigente(db, e))["codigo"] == estado_premio for e in por_rifa.get(rifa.id, [])
        ):
            continue
        filas.append((rifa, entrega, estado))
    lejos = datetime.max.replace(tzinfo=reloj.ZONA_NEGOCIO)
    filas.sort(key=lambda f: (f[2] != "vencida", f[1].vence_en if f[1] else lejos, f[0].codigo))
    total = len(filas)
    pagina = [_fila(db, r, e) for r, e, _ in filas[pag.desde : pag.desde + pag.por_pagina]]
    todas = [estado_panel(e) for e in entregas.values()]
    params = catalogo.parametros(db)
    dias, dias_vivienda = params.plazo_entrega_dias, params.plazo_entrega_vivienda_dias
    resumen = {
        "pendientes": sum(1 for s in todas if s not in FINALES_PANEL),
        "vencidas": sum(1 for s in todas if s == "vencida"),
        "prescritas": sum(1 for s in todas if s == "prescrito"),
        "declaraciones_vencidas": sum(
            1
            for lista in por_rifa.values()
            for e in lista
            if e.declaracion_vencida_en is not None and e.declaracion_estado != EstadoDeclaracion.RECIBIDA
        ),
        "plazo_dias": dias,
        "plazo_vivienda_dias": dias_vivienda,
        "plazo_texto": f"Plazo: {dias} días ({dias_vivienda} si es vivienda) desde que se verifica a quien ganó; el "
        "plazo del ganador para reclamar se cuenta desde el sorteo",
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


def _comprobaciones(db: Session, rifa: Rifa, entrega: Entrega, acta: Acta | None) -> list[dict[str, Any]]:
    """Lo que el sistema lee en el acta de un premio de un combo. Es una ayuda: decide una persona."""
    if not rifa.es_combo or acta is None:
        return []
    filas = []
    seriales = _seriales(db, rifa)
    propio = seriales.get(entrega.premio_id) if entrega.premio_id else None
    escrito = premios_rifa.normalizar(acta.serial or "")
    es_otro = bool(escrito) and escrito != propio and escrito in seriales.values()
    filas.append(
        {
            "codigo": "premio_del_combo",
            "texto": f"Es el premio {entrega.orden} del combo, no otro",
            "cumple": not es_otro,
        }
    )
    if propio:
        coincide = escrito == propio
        texto = (
            f"El serial {acta.serial} coincide con la factura"
            if coincide
            else (f"El serial {acta.serial} no es el de la factura" if escrito else "El acta no trae el serial")
        )
        filas.append({"codigo": "serial_factura", "texto": texto, "cumple": coincide})
    boleto = db.get(Boleto, entrega.boleto_id)
    if entrega.codigo_validado_en is not None and boleto is not None:
        filas.append(
            {
                "codigo": "codigo_de_quien_gano",
                "texto": f"{boleto.titular_nombre} dio su código al recibir",
                "cumple": True,
            }
        )
    recibidos = [e for e in _hermanas(db, entrega) if e.acta_registrada_en is not None]
    total = len(_hermanas(db, entrega))
    if len(recibidos) < total:
        filas.append(
            {
                "codigo": "premios_que_faltan",
                "texto": f"Hay actas de {len(recibidos)} de {total} premios",
                "cumple": None,
            }
        )
    return filas


def detalle_panel(db: Session, codigo: str, lector: Usuario, premio_id: uuid.UUID | None = None) -> dict[str, Any]:
    from app.modulos.dinero_entrega import vivienda  # import tardío: vivienda usa este módulo

    rifa = ciclo.obtener(db, codigo)
    entrega = entrega_de_rifa(db, codigo, premio_id)
    base = _fila(db, rifa, entrega)
    if entrega is None:
        db.commit()
        return {
            **base,
            "documentos": [],
            "revision": [],
            "seguimiento": [],
            "historial": [],
            "mensajes": [],
            "acciones": {},
        }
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
    por_decidir = entrega.estado == E.IDENTIDAD_EN_REVISION or _en_la_app(db, entrega, ver) == "en_revision"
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
            "imagenes": fotos.para_revisar(db, lector, {entrega.ganador_id}, ver, ver.datos_purgados_en)
            if ver and ver.resultado != V.EN_PERSONA
            else [],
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
            "id": str(entrega.premio_id) if entrega.premio_id else None,
            "orden": entrega.orden,
            "nombre": por_premio.nombre(db, rifa, entrega),
            "valor": por_premio.valor(db, rifa, entrega),
            "serial": acta.serial if acta else None,
            "poliza_hasta": rifa.poliza_vigente_hasta.isoformat() if rifa.poliza_vigente_hasta else None,
            "lugar": entrega.propuesta_lugar,
        },
        "documentos": documentos,
        "acta": _acta_dict(acta),
        "vivienda": vivienda.salida(db, rifa, entrega, "panel"),
        "comprobaciones": _comprobaciones(db, rifa, entrega, acta),
        "codigo_entrega": premio.codigo_publico(db, entrega),
        "revision": [
            {"codigo": k, "texto": t, "marcado": bool((entrega.revision or {}).get(k))}
            for k, t in _revision(db, rifa, entrega)
        ],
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
        "mensajes": [
            {"texto": m.datos["texto"], "quien": comun.persona(db, m.actor_id), "cuando": iso(m.ocurrido_en)}
            for m in _mensajes(db, entrega)
        ],
        "acciones": {
            "cerrar": accion(
                entrega.estado == E.ACTA_POR_REVISAR
                and entrega.declaracion_estado == EstadoDeclaracion.RECIBIDA
                and not entrega.pausada_en,
                "estado",
            ),
            "pedir_correccion": accion(entrega.estado == E.ACTA_POR_REVISAR, "estado"),
            "abrir_caso_incumplimiento": accion(entrega.estado not in ESTADOS_FINALES, "estado"),
            "escribir_al_rifador": accion(entrega.estado not in ESTADOS_FINALES, "estado"),
            "decidir_verificacion": True
            if por_decidir
            and entrega.ganador_id != lector.id
            and permisos.puede(db, lector, "perfiles.decidir")
            and not solo_lectura
            else comun.bloqueo("sin_permiso" if por_decidir else "estado"),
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
        rifa = rifa_de(db, entrega)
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
                "premio": por_premio.nombre(db, rifa, entrega),
                "premio_orden": entrega.orden,
                "valor_premio": por_premio.valor(db, rifa, entrega),
                "estado_premio": estado["reporte"],
                "estado_premio_codigo": estado["codigo"],
                "fecha_pago": estado["fecha_pago"],
                "plazo_reclamo": iso(entrega.plazo_reclamo),
            }
        )
    db.commit()
    filas.sort(key=lambda f: (f["fecha_sorteo"] or "", f["rifa_codigo"], f["premio_orden"]))
    return filas
