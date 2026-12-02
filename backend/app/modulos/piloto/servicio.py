"""Piloto cerrado: lista de invitados, consentimiento de datos, política de envío de correos y cola de avisos.

Reglas que se cumplen aquí (pruebas en tests/piloto/):
- Un código de ingreso solo sale hacia: alguien del equipo del panel, o un invitado vigente con consentimiento
  vigente de la versión actual. A los demás se les responde igual (el núcleo devuelve lo mismo) y no se les envía
  nada; se espera un rato parecido a un envío real para que el tiempo no delate la lista.
- Tope diario de correos (`piloto_tope_correos_dia`): al llegar, ningún código sale (error igual para todos) y
  los avisos esperan al día siguiente. Los avisos se frenan antes (reserva para códigos).
- Los avisos (boleto emitido, resultado del sorteo, ganador y los del núcleo) van a una cola (`pil_envios`) y
  los envía un trabajo: nunca tumban la compra ni el sorteo que los causó y no se repiten (clave única).
- El registro de envíos no guarda el código ni el correo en claro (huella con el secreto de la app).
"""

from __future__ import annotations

import random
import time
import uuid
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.seguridad import huella_con_secreto
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import MensajeSimulado, Sesion, Usuario
from app.modulos.acceso.notificador_correo import (
    AVISO,
    CODIGO_INGRESO,
    ClienteResend,
    Decision,
    ErrorEnvio,
    Mensaje,
    config_correo,
)
from app.modulos.acceso.servicio import normalizar_destino
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.piloto import textos
from app.modulos.piloto.configuracion import config_piloto
from app.modulos.piloto.modelos import EstadoEnvio, PilConsentimiento, PilEnvio, PilInvitado

log = structlog.get_logger("clover.piloto")

PARAM_TOPE = "piloto_tope_correos_dia"
PARAM_RESERVA = "piloto_reserva_codigos"
PARAM_INTENTOS = "piloto_intentos_aviso"


# ---- utilidades --------------------------------------------------------------------------------------------------


def normalizar_correo(correo: str) -> str:
    return normalizar_destino("correo", correo)


def huella_destino(correo: str) -> str:
    return huella_con_secreto(f"piloto:{(correo or '').strip().lower()}", obtener_settings().secreto_app)


def enmascarar(correo: str | None) -> str:
    if not correo or "@" not in correo:
        return "***"
    usuario, dominio = correo.split("@", 1)
    nombre, _, tld = dominio.rpartition(".")
    return f"{usuario[:1]}***@{(nombre or dominio)[:1]}***.{tld or '***'}"


def usuario_por_correo(db: Session, correo: str) -> Usuario | None:
    return db.scalar(select(Usuario).where(Usuario.correo == correo))


def es_equipo(db: Session, correo: str) -> bool:
    u = usuario_por_correo(db, correo)
    return bool(u and u.activo and permisos.tiene_acceso_panel(u))


def _revocar_sesiones(db: Session, usuario_id: uuid.UUID) -> int:
    r = db.execute(
        update(Sesion)
        .where(Sesion.usuario_id == usuario_id, Sesion.revocada_en.is_(None))
        .values(revocada_en=reloj.ahora())
    )
    return r.rowcount or 0


def _descartar_pendientes(db: Session, correo: str, motivo: str) -> None:
    db.execute(
        update(PilEnvio)
        .where(PilEnvio.destino_huella == huella_destino(correo), PilEnvio.estado == EstadoEnvio.PENDIENTE)
        .values(estado=EstadoEnvio.OMITIDO, motivo=motivo, destino=None, asunto=None, cuerpo=None)
    )


# ---- invitados -----------------------------------------------------------------------------------------------


def es_invitado(db: Session, correo: str) -> bool:
    return (
        db.scalar(select(PilInvitado.id).where(PilInvitado.correo == correo, PilInvitado.retirado_en.is_(None)))
        is not None
    )


def invitar(db: Session, correo: str, actor: Usuario | None, nota: str | None = None) -> tuple[PilInvitado, bool]:
    """Agrega (o reactiva) un invitado. Idempotente. Devuelve (invitado, nuevo). Sin commit."""
    correo = normalizar_correo(correo)
    inv = db.scalar(select(PilInvitado).where(PilInvitado.correo == correo).with_for_update())
    nuevo = False
    if inv is None:
        inv = PilInvitado(correo=correo, nota=nota, invitado_por=getattr(actor, "id", None))
        db.add(inv)
        nuevo = True
    elif inv.retirado_en is not None:
        inv.retirado_en = None
        inv.retirado_por = None
        inv.invitado_por = getattr(actor, "id", None)
        inv.invitado_en = reloj.ahora()
        nuevo = True
    if nota is not None:
        inv.nota = nota
    db.flush()
    if nuevo:
        auditoria.registrar(db, "piloto.invitado", "invitado_piloto", inv.id, actor, {"correo": enmascarar(correo)})
    return inv, nuevo


def retirar(db: Session, correo: str, actor: Usuario | None) -> PilInvitado:
    """Saca a alguien del piloto: no vuelve a recibir códigos ni avisos y se cierran sus sesiones. Sin commit."""
    correo = normalizar_correo(correo)
    inv = db.scalar(
        select(PilInvitado).where(PilInvitado.correo == correo, PilInvitado.retirado_en.is_(None)).with_for_update()
    )
    if inv is None:
        raise NoEncontrado("Ese correo no está en la lista de invitados.", "INVITADO_NO_ENCONTRADO")
    inv.retirado_en = reloj.ahora()
    inv.retirado_por = getattr(actor, "id", None)
    cerradas = 0
    u = usuario_por_correo(db, correo)
    if u is not None and not permisos.tiene_acceso_panel(u):
        cerradas = _revocar_sesiones(db, u.id)
    _descartar_pendientes(db, correo, "retirado_del_piloto")
    db.flush()
    auditoria.registrar(
        db, "piloto.retirado", "invitado_piloto", inv.id, actor, {"correo": enmascarar(correo), "sesiones": cerradas}
    )
    return inv


def listar_invitados(db: Session, incluir_retirados: bool = False) -> list[PilInvitado]:
    q = select(PilInvitado).order_by(PilInvitado.invitado_en.desc())
    if not incluir_retirados:
        q = q.where(PilInvitado.retirado_en.is_(None))
    return list(db.scalars(q))


def a_salida_invitado(db: Session, inv: PilInvitado) -> dict[str, Any]:
    u = usuario_por_correo(db, inv.correo)
    return {
        "correo": inv.correo,
        "nota": inv.nota,
        "invitado_en": inv.invitado_en,
        "retirado_en": inv.retirado_en,
        "tiene_cuenta": u is not None,
        "consentimiento_vigente": consentimiento_vigente(db, inv.correo) is not None,
    }


# ---- consentimiento --------------------------------------------------------------------------------------------


def consentimiento_vigente(db: Session, correo: str) -> PilConsentimiento | None:
    return db.scalar(
        select(PilConsentimiento)
        .where(
            PilConsentimiento.correo == correo,
            PilConsentimiento.version == textos.VERSION_CONSENTIMIENTO,
            PilConsentimiento.retirado_en.is_(None),
        )
        .order_by(PilConsentimiento.aceptado_en.desc())
        .limit(1)
    )


def consentir(db: Session, correo: str, version: str, canal: str) -> PilConsentimiento:
    """Registra la aceptación ANTES de pedir el código (el código prueba que el correo es de quien aceptó).

    Responde lo mismo para cualquier correo: no dice si está invitado ni si tiene cuenta. Sin commit.
    """
    if version != textos.VERSION_CONSENTIMIENTO:
        raise Conflicto(
            "VERSION_DESACTUALIZADA",
            "El texto de la autorización cambió. Vuelve a leerlo y acéptalo para seguir.",
            detalles={"version_vigente": textos.VERSION_CONSENTIMIENTO},
        )
    correo = normalizar_correo(correo)
    actual = consentimiento_vigente(db, correo)
    if actual is not None:
        return actual
    u = usuario_por_correo(db, correo)
    c = PilConsentimiento(
        correo=correo,
        usuario_id=u.id if u else None,
        version=version,
        canal=canal,
        aceptado_en=reloj.ahora(),
    )
    db.add(c)
    db.flush()
    return c


def consentimientos_de(db: Session, correo: str) -> list[PilConsentimiento]:
    return list(
        db.scalars(
            select(PilConsentimiento)
            .where(PilConsentimiento.correo == correo)
            .order_by(PilConsentimiento.aceptado_en.desc())
        )
    )


def retirar_consentimiento(db: Session, usuario: Usuario) -> int:
    """El titular retira su autorización: se marca, se cierran sus sesiones y se descartan sus avisos. Sin commit."""
    if not usuario.correo:
        return 0
    ahora = reloj.ahora()
    r = db.execute(
        update(PilConsentimiento)
        .where(PilConsentimiento.correo == usuario.correo, PilConsentimiento.retirado_en.is_(None))
        .values(retirado_en=ahora, retirado_por="titular")
    )
    retirados = r.rowcount or 0
    if retirados:
        _descartar_pendientes(db, usuario.correo, "consentimiento_retirado")
        auditoria.registrar(
            db, "piloto.consentimiento_retirado", "usuario", usuario.id, usuario, {"cantidad": retirados}
        )
        if not permisos.tiene_acceso_panel(usuario):
            _revocar_sesiones(db, usuario.id)
    return retirados


def a_salida_consentimiento(c: PilConsentimiento) -> dict[str, Any]:
    return {
        "version": c.version,
        "canal": c.canal,
        "aceptado_en": c.aceptado_en,
        "retirado_en": c.retirado_en,
        "vigente": c.retirado_en is None and c.version == textos.VERSION_CONSENTIMIENTO,
    }


# ---- tope diario ---------------------------------------------------------------------------------------------------


def tope_diario(db: Session) -> int:
    return int(catalogo.parametro(db, PARAM_TOPE))


def enviados_hoy(db: Session) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(PilEnvio)
            .where(PilEnvio.dia == reloj.hoy_bogota(), PilEnvio.estado == EstadoEnvio.ENVIADO)
        )
        or 0
    )


def _manana_bogota() -> datetime:
    hoy = reloj.hoy_bogota()
    return datetime.combine(hoy + timedelta(days=1), datetime.min.time(), tzinfo=reloj.ZONA_NEGOCIO) + timedelta(
        minutes=5
    )


# ---- política de envío (la usa NotificadorCorreo) -------------------------------------------------------------


def puede_recibir(db: Session, correo: str) -> tuple[bool, str]:
    if es_equipo(db, correo):
        return True, ""
    if not es_invitado(db, correo):
        return False, "no_invitado"
    if consentimiento_vigente(db, correo) is None:
        return False, "sin_consentimiento"
    return True, ""


class PoliticaPiloto:
    def decidir(self, db: Session, mensaje: Mensaje) -> Decision:
        if mensaje.tipo != CODIGO_INGRESO:
            return Decision("encolar")
        # Primero el tope: es global, así que el error es igual para invitados y no invitados.
        if enviados_hoy(db) >= tope_diario(db):
            log.warning("piloto_tope_diario_alcanzado", tope=tope_diario(db))
            raise ErrorClover(
                "TOPE_DIARIO_CORREOS",
                "Hoy ya no podemos enviar más códigos. Inténtalo mañana o escríbenos.",
                503,
            )
        ok, motivo = puede_recibir(db, mensaje.destino)
        return Decision("enviar") if ok else Decision("omitir", motivo)

    def preparar(self, db: Session, mensaje: Mensaje) -> Mensaje:
        return textos.codigo_ingreso(mensaje) if mensaje.tipo == CODIGO_INGRESO else textos.generico(mensaje)

    def encolar(self, db: Session, mensaje: Mensaje) -> None:
        encolar_aviso(db, mensaje)

    def registrar(
        self, db: Session, mensaje: Mensaje, estado: str, motivo: str = "", proveedor_id: str = "", intentos: int = 0
    ) -> None:
        fila = dict(
            tipo=mensaje.tipo,
            plantilla="codigo_ingreso" if mensaje.tipo == CODIGO_INGRESO else mensaje.plantilla,
            destino_huella=huella_destino(mensaje.destino),
            estado=estado,
            motivo=(motivo or None),
            intentos=intentos,
            proveedor_id=proveedor_id or None,
            dia=reloj.hoy_bogota(),
            enviado_en=reloj.ahora() if estado == EstadoEnvio.ENVIADO else None,
            datos={},
        )
        if estado == EstadoEnvio.FALLIDO and mensaje.tipo == CODIGO_INGRESO:
            # La petición se va a deshacer (el código no salió): el registro se guarda aparte.
            with nueva_sesion() as otra:
                otra.add(PilEnvio(**fila))
                otra.commit()
            return
        db.add(PilEnvio(**fila))
        db.flush()

    def relleno(self) -> None:
        minimo, maximo = config_piloto().rango_relleno()
        if maximo > 0:
            time.sleep(random.uniform(minimo, maximo))


def encolar_aviso(db: Session, mensaje: Mensaje) -> bool:
    """Pone un aviso en la cola. Si el destino no puede recibir, queda omitido sin guardar el correo."""
    destino = (mensaje.destino or "").strip().lower()
    ok, motivo = puede_recibir(db, destino) if destino else (False, "sin_correo")
    generico = mensaje.plantilla == "generico"
    valores = dict(
        id=uuid.uuid4(),
        clave=mensaje.datos.get("clave"),
        tipo=AVISO,
        plantilla=mensaje.plantilla,
        destino_huella=huella_destino(destino),
        destino=destino if ok else None,
        asunto=mensaje.asunto[:160] if (ok and generico) else None,
        cuerpo=mensaje.cuerpo if (ok and generico) else None,
        datos={k: v for k, v in mensaje.datos.items() if k != "clave"},
        estado=EstadoEnvio.PENDIENTE if ok else EstadoEnvio.OMITIDO,
        motivo=None if ok else motivo,
        intentos=0,
        proximo_intento_en=reloj.ahora(),
        dia=reloj.hoy_bogota(),
    )
    q = insert(PilEnvio).values(**valores)
    if valores["clave"]:
        q = q.on_conflict_do_nothing(index_elements=["clave"])
    r = db.execute(q)
    return bool(r.rowcount)


# ---- avisos por eventos del núcleo -------------------------------------------------------------------------------


def al_cambiar_pago(db: Session, datos: dict[str, Any]) -> None:
    """`pago.estado_cambiado` → «boleto emitido» al comprador cuando su compra queda aprobada."""
    if datos.get("tipo") != "compra_boletos" or datos.get("hacia") != "aprobado":
        return
    u = db.get(Usuario, uuid.UUID(str(datos["pagador_id"])))
    if u is None or not u.correo:
        return
    encolar_aviso(
        db,
        Mensaje(
            canal="correo",
            destino=u.correo,
            asunto="",
            cuerpo="",
            plantilla="boleto_emitido",
            datos={"clave": f"boleto:{datos['referencia']}", "pago": datos["referencia"]},
        ),
    )


def al_confirmar_sorteo(db: Session, datos: dict[str, Any]) -> None:
    """`sorteo.confirmado` → resultado a cada titular y aviso aparte al ganador."""
    from app.modulos.boletos.modelos import Boleto
    from app.modulos.sorteos.modelos import Sorteo

    sorteo = db.get(Sorteo, uuid.UUID(str(datos["sorteo_id"])))
    if sorteo is None:
        return
    ganador_id = None
    if sorteo.boleto_ganador_id:
        b = db.get(Boleto, sorteo.boleto_ganador_id)
        ganador_id = b.titular_id if b else None
    titulares = db.scalars(
        select(Boleto.titular_id).where(Boleto.rifa_id == sorteo.rifa_id, Boleto.estado != "anulado").distinct()
    ).all()
    base = {"rifa_id": str(sorteo.rifa_id), "numero_ganador": str(datos.get("numero_ganador") or "")}
    for titular in titulares:
        u = db.get(Usuario, titular)
        if u is None or not u.correo:
            continue
        es_ganador = titular == ganador_id
        encolar_aviso(
            db,
            Mensaje(
                canal="correo",
                destino=u.correo,
                asunto="",
                cuerpo="",
                plantilla="aviso_ganador" if es_ganador else "resultado_sorteo",
                datos={
                    **base,
                    "clave": f"{'ganador' if es_ganador else 'sorteo'}:{sorteo.id}:{titular}",
                },
            ),
        )


# ---- trabajo: enviar la cola --------------------------------------------------------------------------------------


def _construir(db: Session, f: PilEnvio) -> Mensaje | None:
    """Arma el correo con los datos de HOY (nada de cuerpos viejos guardados). None si ya no aplica."""
    from app.modulos.boletos.modelos import Boleto
    from app.modulos.pagos.modelos import Pago
    from app.modulos.rifas.modelos import Rifa

    s = obtener_settings()
    m = Mensaje(canal="correo", destino=f.destino or "", asunto=f.asunto or "", cuerpo=f.cuerpo or "", tipo=AVISO)
    m.plantilla = f.plantilla
    if f.plantilla == "generico":
        return textos.generico(m)
    if f.plantilla == "boleto_emitido":
        pago = db.scalar(select(Pago).where(Pago.referencia == f.datos.get("pago")))
        if pago is None or pago.rifa_id is None:
            return None
        boletos = list(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id).order_by(Boleto.numero)))
        if not boletos:
            return None
        rifa = db.get(Rifa, pago.rifa_id)
        params = catalogo.parametros(db)
        numeros = [catalogo.formato_numero(params, rifa.cantidad_boletos or 0, b.numero) for b in boletos]
        return textos.boleto_emitido(
            m,
            rifa.codigo,
            rifa.nombre_premio or "premio",
            numeros,
            [b.codigo_verificacion for b in boletos],
            s.url_verificador,
        )
    rifa = db.get(Rifa, uuid.UUID(str(f.datos.get("rifa_id"))))
    if rifa is None:
        return None
    url = f"{s.url_publica.rstrip('/')}/r/{rifa.codigo}"
    numero = str(f.datos.get("numero_ganador") or "")
    if f.plantilla == "resultado_sorteo":
        return textos.resultado_sorteo(m, rifa.codigo, rifa.nombre_premio or "premio", numero, url)
    if f.plantilla == "aviso_ganador":
        return textos.aviso_ganador(m, rifa.codigo, rifa.nombre_premio or "premio", numero, url)
    return None


def _cerrar_fila(f: PilEnvio, estado: str, motivo: str | None = None) -> None:
    f.estado = estado
    f.motivo = motivo
    f.destino = None
    f.asunto = None
    f.cuerpo = None


def enviar_pendientes(db: Session, cliente: ClienteResend | None = None, lote: int = 20) -> int:
    """Trabajo periódico. Seguro con varias réplicas (FOR UPDATE SKIP LOCKED). Hace su commit. Devuelve enviados."""
    cfg = config_correo()
    real = cfg.usa_correo_real
    if real and cliente is None:
        if cfg.faltantes():
            return 0
        cliente = ClienteResend(
            cfg.resend_api_key.get_secret_value(), cfg.resend_url, timeout=cfg.correo_timeout_segundos, intentos=1
        )
    ahora = reloj.ahora()
    filas = list(
        db.scalars(
            select(PilEnvio)
            .where(PilEnvio.estado == EstadoEnvio.PENDIENTE, PilEnvio.proximo_intento_en <= ahora)
            .order_by(PilEnvio.creado_en)
            .limit(lote)
            .with_for_update(skip_locked=True)
        )
    )
    if not filas:
        return 0
    tope = tope_diario(db)
    reserva = int(catalogo.parametro(db, PARAM_RESERVA, 5))
    max_intentos = int(catalogo.parametro(db, PARAM_INTENTOS, 5))
    ya_hoy = enviados_hoy(db) if real else 0  # se cuenta en memoria: la sesión no se vacía a la base en el lote
    enviados = 0
    for f in filas:
        destino = f.destino or ""
        ok, motivo = puede_recibir(db, destino) if destino else (False, "sin_correo")
        if not ok:
            _cerrar_fila(f, EstadoEnvio.OMITIDO, motivo)
            continue
        if real and ya_hoy + enviados >= max(tope - reserva, 0):
            f.proximo_intento_en = _manana_bogota()
            f.motivo = "tope_diario"
            continue
        m = _construir(db, f)
        if m is None:
            _cerrar_fila(f, EstadoEnvio.OMITIDO, "sin_datos")
            continue
        f.dia = reloj.hoy_bogota()
        if not real:
            db.add(MensajeSimulado(canal="correo", destino=destino, asunto=m.asunto[:160], cuerpo=m.cuerpo))
            _cerrar_fila(f, EstadoEnvio.ENVIADO)
            f.enviado_en = reloj.ahora()
            enviados += 1
            continue
        assert cliente is not None
        try:
            proveedor_id, _ = cliente.enviar(
                cfg.correo_remitente,
                destino,
                m.asunto,
                m.cuerpo,
                m.html or "",
                idempotencia=f"clover-{f.id}",
                responder_a=cfg.correo_responder_a or None,
                etiquetas={"tipo": f.plantilla},
            )
        except ErrorEnvio as e:
            f.intentos += 1
            if not e.reintentable or f.intentos >= max_intentos:
                _cerrar_fila(f, EstadoEnvio.FALLIDO, e.motivo)
                log.warning("aviso_fallido", plantilla=f.plantilla, motivo=e.motivo)
            else:
                f.motivo = e.motivo
                f.proximo_intento_en = reloj.ahora() + timedelta(minutes=2**f.intentos)
            continue
        _cerrar_fila(f, EstadoEnvio.ENVIADO)
        f.proveedor_id = proveedor_id or None
        f.enviado_en = reloj.ahora()
        f.intentos += 1
        enviados += 1
    db.commit()
    if enviados:
        log.info("avisos_enviados", cantidad=enviados)
    return enviados


def resumen_envios(db: Session) -> dict[str, Any]:
    hoy = reloj.hoy_bogota()
    por_estado = dict(
        db.execute(select(PilEnvio.estado, func.count()).where(PilEnvio.dia == hoy).group_by(PilEnvio.estado)).all()
    )
    pendientes = db.scalar(select(func.count()).select_from(PilEnvio).where(PilEnvio.estado == EstadoEnvio.PENDIENTE))
    return {
        "dia": hoy,
        "tope_diario": tope_diario(db),
        "enviados_hoy": int(por_estado.get(EstadoEnvio.ENVIADO, 0)),
        "omitidos_hoy": int(por_estado.get(EstadoEnvio.OMITIDO, 0)),
        "fallidos_hoy": int(por_estado.get(EstadoEnvio.FALLIDO, 0)),
        "pendientes": int(pendientes or 0),
        "notificador": config_correo().notificador,
    }
