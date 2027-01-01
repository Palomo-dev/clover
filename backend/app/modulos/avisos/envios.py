"""Llevar un aviso fuera de la app: correo, notificación al teléfono y SMS.

- `preparar` decide por dónde sale (tipo, preferencias, direcciones que rebotan) y deja una fila por destino.
- `enviar_pendientes` es el trabajo: una fila por transacción, con turno (`SKIP LOCKED`), reintentos con espera y tope.
- De noche al celular solo llega lo urgente; el correo sale a cualquier hora (no despierta a nadie).
- Con el notificador simulado el correo queda de una vez en `buzon_simulado`: no hay a quién esperar.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.acceso import cuenta
from app.modulos.acceso.modelos import DispositivoPush, MensajeSimulado, Usuario
from app.modulos.acceso.notificador_correo import (
    AVISO,
    ClienteCorreo,
    ErrorEnvio,
    Mensaje,
    config_correo,
    crear_cliente,
    politica_actual,
)
from app.modulos.acceso.plantilla_correo import componer, en_texto, pie_actual
from app.modulos.avisos import canales, navegador, rebotes
from app.modulos.avisos.configuracion import config_avisos
from app.modulos.avisos.enlaces import para_app
from app.modulos.avisos.modelos import AppAviso, Aviso, AvisoEnvio, CanalEnvio, EstadoEnvioAviso
from app.modulos.avisos.proveedores import PushExpo
from app.modulos.avisos.tipos import TIPOS, Tipo
from app.modulos.catalogo import servicio as catalogo

log = structlog.get_logger("clover.avisos")
E = EstadoEnvioAviso
PIE_OPCIONAL = (
    "Te llega porque tienes encendidos los avisos de rifas nuevas por correo. "
    "Apágalos cuando quieras en Clover: Perfil, Cuenta y soporte, Avisos."
)


@dataclass(frozen=True)
class Correo:
    """Lo que el correo dice distinto al aviso de la app. `destacado`: el código de entrega (solo va aquí)."""

    asunto: str = ""
    texto: str = ""
    destacado: str | None = None
    a: str | None = None  # otro destino (el correo anterior, al cambiarlo)


# ---- horario de silencio ----------------------------------------------------------------------------------------


def _hora(texto: str) -> time:
    return time.fromisoformat(texto)


def salida_al_celular(db: Session, ahora: datetime, urgente: bool) -> datetime:
    """Cuándo puede sonar el teléfono: ya, o al terminar el silencio de la noche."""
    if urgente:
        return ahora
    desde = _hora(str(catalogo.parametro(db, "avisos_silencio_desde", "21:00")))
    hasta = _hora(str(catalogo.parametro(db, "avisos_silencio_hasta", "07:00")))
    local = ahora.astimezone(reloj.ZONA_NEGOCIO)
    h = local.time()
    de_noche = desde <= h or h < hasta if desde > hasta else desde <= h < hasta
    if not de_noche:
        return ahora
    dia = local.date() + timedelta(days=1) if desde > hasta and h >= desde else local.date()
    return datetime.combine(dia, hasta, tzinfo=reloj.ZONA_NEGOCIO)


# ---- por dónde sale ----------------------------------------------------------------------------------------------


def _boton(aviso: Aviso, tipo: Tipo, usuario: Usuario) -> tuple[str, str] | None:
    if not aviso.enlace:
        return None
    app = aviso.app
    if app == AppAviso.AMBAS:
        app = AppAviso.RIFADORES if usuario.lista_roles == ["rifador"] else AppAviso.COMPRADORES
    destino = para_app(aviso.enlace, app)
    assert destino is not None
    base = config_avisos().url_rifadores if app == AppAviso.RIFADORES else obtener_settings().url_publica
    return tipo.boton, base.rstrip("/") + destino["ruta"]


def _pie(tipo: Tipo) -> str | None:
    """Los correos que se pueden apagar dicen dónde. Los demás llevan el pie de siempre."""
    if tipo.correo != "opcional":
        return None
    return f"{PIE_OPCIONAL} {pie_actual()}"


def _agregar(
    db: Session, aviso: Aviso, canal: str, destino: str, contenido: dict[str, Any], cuando: datetime, motivo: str = ""
) -> AvisoEnvio | None:
    """Una fila por destino. Con `motivo`, queda omitida desde ya (y sin contenido)."""
    fila_id = db.scalar(
        insert(AvisoEnvio)
        .values(
            id=uuid.uuid4(),
            aviso_id=aviso.id,
            canal=canal,
            destino_huella=rebotes.huella_destino(destino),
            contenido=None if motivo else {"destino": destino, **contenido},
            estado=E.OMITIDO if motivo else E.PENDIENTE,
            motivo=motivo or None,
            proximo_intento_en=cuando,
            creado_en=reloj.ahora(),
        )
        .on_conflict_do_nothing(constraint="uq_avisos_envios_destino")
        .returning(AvisoEnvio.id)
    )
    return db.get(AvisoEnvio, fila_id) if fila_id else None


def _puede_recibir(db: Session, destino: str) -> str:
    """Motivo para no escribirle, o «». Con correo real manda también la política del piloto."""
    motivo = rebotes.bloqueo(db, destino)
    if motivo:
        return f"bloqueado_{motivo}"
    politica = politica_actual()
    if config_correo().usa_correo_real and politica is not None:
        ok, motivo_piloto = politica.puede_recibir(db, destino)
        return "" if ok else motivo_piloto
    return ""


def preparar(db: Session, aviso: Aviso, usuario: Usuario, correo: Correo | None = None) -> None:
    tipo = TIPOS[aviso.tipo]
    prefs = cuenta.preferencias(usuario)
    if tipo.preferencia is not None and not prefs[tipo.preferencia]:
        return
    ahora = reloj.ahora()
    correo = correo or Correo()
    texto = correo.texto or aviso.detalle or aviso.titulo
    if tipo.correo == "si" or (tipo.correo == "opcional" and prefs["correo"]):
        destino = (correo.a or usuario.correo or usuario.celular_confirmado or "").strip().lower()
        if "@" in destino:
            contenido = {
                "asunto": (correo.asunto or aviso.titulo)[:160],
                "texto": texto,
                "destacado": correo.destacado,
                "boton": _boton(aviso, tipo, usuario),
            }
            fila = _agregar(db, aviso, CanalEnvio.CORREO, destino, contenido, ahora, _puede_recibir(db, destino))
            if fila is not None and fila.estado == E.PENDIENTE and not config_correo().usa_correo_real:
                _correo_simulado(db, fila)
        elif destino:
            titulo = (correo.asunto or aviso.titulo).rstrip(".!")
            cuerpo = f"Clover: {titulo}. {texto if texto != aviso.titulo else ''}".strip()
            cuando = salida_al_celular(db, ahora, tipo.urgente)
            _agregar(db, aviso, CanalEnvio.SMS, destino, {"texto": cuerpo}, cuando, _puede_recibir(db, destino))
    if tipo.celular:
        cuando = salida_al_celular(db, ahora, tipo.urgente)
        if tipo.pasajero and cuando > ahora:
            return
        for d in db.scalars(select(DispositivoPush).where(DispositivoPush.usuario_id == usuario.id)):
            if d.plataforma == "web" and aviso.app != AppAviso.AMBAS:
                navegador_suyo = navegador.leer(d.token)
                if navegador_suyo and navegador_suyo.app != aviso.app:
                    continue  # quien compra y también rifa: cada web recibe lo suyo
            _agregar(db, aviso, CanalEnvio.PUSH, d.token, {}, cuando)


# ---- el trabajo ---------------------------------------------------------------------------------------------------


def _cerrar(fila: AvisoEnvio, estado: str, motivo: str | None = None, proveedor_id: str | None = None) -> None:
    fila.estado, fila.motivo, fila.contenido = estado, motivo and motivo[:200], None
    if estado == E.ENVIADO:
        fila.enviado_en, fila.proveedor_id = reloj.ahora(), (proveedor_id or None) and proveedor_id[:120]


def _correo_simulado(db: Session, fila: AvisoEnvio) -> None:
    if not obtener_settings().permite_herramientas_de_ensayo:
        _cerrar(fila, E.OMITIDO, "sin_proveedor")
        return
    c = fila.contenido or {}
    aviso = db.get_one(Aviso, fila.aviso_id)
    cuerpo = en_texto(c["texto"], tuple(c["boton"]) if c.get("boton") else None, _pie(TIPOS[aviso.tipo]))
    db.add(MensajeSimulado(canal="correo", destino=c["destino"], asunto=c["asunto"], cuerpo=cuerpo))
    _cerrar(fila, E.ENVIADO)


def _reintentar(db: Session, fila: AvisoEnvio, motivo: str, reintentable: bool) -> None:
    fila.intentos += 1
    if not reintentable or fila.intentos >= int(catalogo.parametro(db, "avisos_intentos", 5)):
        _cerrar(fila, E.FALLIDO, motivo)
        log.warning("aviso_fallido", canal=fila.canal, motivo=motivo, intentos=fila.intentos)
        return
    fila.motivo = motivo[:200]
    fila.proximo_intento_en = reloj.ahora() + timedelta(minutes=2**fila.intentos)


def _enviar_correo(db: Session, fila: AvisoEnvio, aviso: Aviso, cliente: ClienteCorreo | None) -> bool:
    c = fila.contenido or {}
    motivo = _puede_recibir(db, c["destino"])
    if motivo:
        _cerrar(fila, E.OMITIDO, motivo)
        return False
    cfg = config_correo()
    if not cfg.usa_correo_real:
        _correo_simulado(db, fila)
        return fila.estado == E.ENVIADO
    politica = politica_actual()
    if politica is not None and politica.cupo_avisos(db) <= 0:
        manana = reloj.hoy_bogota() + timedelta(days=1)
        fila.motivo = "tope_diario"
        fila.proximo_intento_en = datetime.combine(manana, time(0, 5), tzinfo=reloj.ZONA_NEGOCIO)
        return False
    assert cliente is not None
    boton = tuple(c["boton"]) if c.get("boton") else None
    try:
        proveedor_id, _ = cliente.enviar(
            cfg.correo_remitente,
            c["destino"],
            c["asunto"],
            en_texto(c["texto"], boton, _pie(TIPOS[aviso.tipo])),
            componer(c["asunto"], c["texto"], boton, c.get("destacado"), _pie(TIPOS[aviso.tipo])),
            idempotencia=f"clover-{fila.id}",
            responder_a=cfg.correo_responder_a or None,
            etiquetas={"tipo": aviso.tipo},
        )
    except ErrorEnvio as e:
        _reintentar(db, fila, e.motivo, e.reintentable)
        return False
    fila.intentos += 1
    if politica is not None:  # el tope del día cuenta todos los correos, también estos
        mensaje = Mensaje("correo", c["destino"], c["asunto"], "", tipo=AVISO, plantilla=aviso.tipo)
        politica.registrar(db, mensaje, "enviado", proveedor_id=proveedor_id[:80], intentos=fila.intentos)
    _cerrar(fila, E.ENVIADO, proveedor_id=proveedor_id)
    return True


def _enviar_al_celular(db: Session, fila: AvisoEnvio, aviso: Aviso) -> bool:
    c = fila.contenido or {}
    urgente = TIPOS[aviso.tipo].urgente
    cuando = salida_al_celular(db, reloj.ahora(), urgente)
    if cuando > reloj.ahora():  # un reintento que cayó en la noche
        if TIPOS[aviso.tipo].pasajero:
            _cerrar(fila, E.OMITIDO, "ya_paso")
            return False
        fila.proximo_intento_en = cuando
        return False
    try:
        if fila.canal == CanalEnvio.SMS:
            sms = canales.sms()
            if sms is None:
                _cerrar(fila, E.OMITIDO, "sin_proveedor")
                return False
            proveedor_id = sms.enviar(db, c["destino"], c["texto"], str(fila.id))
        else:
            if aviso.leido_en is not None:
                _cerrar(fila, E.OMITIDO, "ya_leido")
                return False
            # El teléfono puede haber pasado a otra cuenta: solo suena si sigue siendo de esta persona.
            d = db.scalar(
                select(DispositivoPush).where(
                    DispositivoPush.token == c["destino"], DispositivoPush.usuario_id == aviso.usuario_id
                )
            )
            push = canales.push(d.plataforma if d else "")
            if d is None or push is None:
                _cerrar(fila, E.OMITIDO, "sin_dispositivo" if d is None else "sin_proveedor")
                return False
            # Las webs abren `ruta` tal como viene; las apps, la suya.
            enlace = (aviso.enlace or {}).get("ruta") if d.plataforma == "web" else para_app(aviso.enlace, aviso.app)
            datos = {"aviso": str(aviso.id), "app": aviso.app, "enlace": enlace}
            proveedor_id = push.enviar(db, d.token, d.plataforma, aviso.titulo, aviso.detalle, datos, str(fila.id))
    except canales.ErrorCanal as e:
        if e.destino_invalido and fila.canal == CanalEnvio.PUSH and d is not None:
            db.delete(d)
        _reintentar(db, fila, e.motivo, e.reintentable)
        return False
    except Exception as e:  # no contestó o contestó raro: sin esto, este aviso no dejaría salir a los demás
        _reintentar(db, fila, type(e).__name__, True)
        return False
    fila.intentos += 1
    _cerrar(fila, E.ENVIADO, proveedor_id=proveedor_id)
    return True


def _vencido(db: Session, fila: AvisoEnvio) -> bool:
    clave = "avisos_vigencia_correo_horas" if fila.canal == CanalEnvio.CORREO else "avisos_vigencia_celular_horas"
    horas = int(catalogo.parametro(db, clave, 72 if fila.canal == CanalEnvio.CORREO else 12))
    return reloj.ahora() - fila.creado_en > timedelta(hours=horas)


RECIBO_DESDE, RECIBO_HASTA = timedelta(minutes=15), timedelta(hours=2)


def revisar_recibos(db: Session, lote: int = 300) -> int:
    """Que Expo reciba una notificación no quiere decir que llegó: unos 15 minutos después dice qué pasó. A un teléfono
    que ya no tiene la app no se le vuelve a escribir. Devuelve cuántas no llegaron."""
    push = canales.push()
    if not isinstance(push, PushExpo):
        return 0
    ahora = reloj.ahora()
    filas = db.scalars(
        select(AvisoEnvio)
        .where(
            AvisoEnvio.canal == CanalEnvio.PUSH,
            AvisoEnvio.estado == E.ENVIADO,
            AvisoEnvio.motivo.is_(None),
            AvisoEnvio.proveedor_id.is_not(None),
            AvisoEnvio.enviado_en <= ahora - RECIBO_DESDE,
            AvisoEnvio.enviado_en > ahora - RECIBO_HASTA,
        )
        .order_by(AvisoEnvio.enviado_en)
        .limit(lote)
        .with_for_update(skip_locked=True)
    ).all()
    if not filas:
        return 0
    try:
        recibos = push.recibos([str(f.proveedor_id) for f in filas])
    except canales.ErrorCanal as e:
        db.rollback()
        log.warning("recibos_sin_leer", motivo=e.motivo)
        return 0
    malas = 0
    for f in filas:
        if f.proveedor_id not in recibos:
            continue
        error = recibos[f.proveedor_id]
        f.motivo = "recibido" if error is None else error[:200]
        if error is None:
            continue
        malas += 1
        f.estado = E.FALLIDO
        if error == "DeviceNotRegistered":
            aviso = db.get_one(Aviso, f.aviso_id)
            for d in db.scalars(select(DispositivoPush).where(DispositivoPush.usuario_id == aviso.usuario_id)):
                if rebotes.huella_destino(d.token) == f.destino_huella:
                    db.delete(d)
        else:
            log.warning("notificacion_no_llego", motivo=error)
    db.commit()
    return malas


CELULAR, TODOS = (CanalEnvio.PUSH, CanalEnvio.SMS), tuple(CanalEnvio)


def enviar_pendientes(
    db: Session, cliente: ClienteCorreo | None = None, lote: int = 100, canales_: tuple[CanalEnvio, ...] = TODOS
) -> int:
    """Trabajo periódico, seguro con varias réplicas. Cada fila en su transacción. Devuelve cuántos salieron.

    El celular y el correo van en trabajos distintos: un correo lento no demora un aviso urgente."""
    cfg = config_correo()
    canales_listos = [c for c in canales_ if c != CanalEnvio.CORREO]
    puede = not cfg.usa_correo_real or cliente is not None or not cfg.faltantes()
    if CanalEnvio.CORREO in canales_ and puede:
        canales_listos.append(CanalEnvio.CORREO)
        if cfg.usa_correo_real and cliente is None:
            cliente = crear_cliente(cfg, intentos=1)
    enviados = 0
    for _ in range(lote):
        fila = db.scalar(
            select(AvisoEnvio)
            .where(
                AvisoEnvio.estado == E.PENDIENTE,
                AvisoEnvio.proximo_intento_en <= reloj.ahora(),
                AvisoEnvio.canal.in_(canales_listos),
            )
            .order_by(AvisoEnvio.proximo_intento_en, AvisoEnvio.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if fila is None:
            break
        aviso = db.get(Aviso, fila.aviso_id)
        assert aviso is not None
        usuario = db.get(Usuario, aviso.usuario_id)
        if usuario is None or not usuario.activo:
            _cerrar(fila, E.OMITIDO, "cuenta_eliminada")
        elif _vencido(db, fila):
            _cerrar(fila, E.OMITIDO, "vencido")
        elif fila.canal == CanalEnvio.CORREO:
            enviados += _enviar_correo(db, fila, aviso, cliente)
        else:
            enviados += _enviar_al_celular(db, fila, aviso)
        db.commit()
    db.commit()
    return enviados
