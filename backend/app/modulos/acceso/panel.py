"""A1 · Ingreso al panel: usuario + contraseña (Argon2id) + segundo factor obligatorio, bloqueo e inactividad.

Contrato público:
    ingresar_con_contrasena(db, usuario, contrasena) -> dict      # paso 1: crea el intento y envía el código
    confirmar_segundo_factor(db, intento_id, codigo) -> (token, Usuario, expira_inactividad)
    fijar_contrasena(db, usuario, contrasena)                     # para semillas y A11 (largo mínimo)
    verificar_contrasena(huella, contrasena) -> bool
    enmascarar_destino(canal, destino) -> str                     # «a•••@clover.example»

Nunca se registran contraseñas ni códigos (ni en la bitácora ni en los registros).

Ajustes técnicos (constantes de este módulo; el integrador puede pasarlos a Settings):
PANEL_INACTIVIDAD_MINUTOS, PANEL_RENOVAR_ACTIVIDAD_SEGUNDOS, PANEL_SESION_MAXIMA_HORAS,
PANEL_MAX_INTENTOS_CONTRASENA, PANEL_BLOQUEO_MINUTOS, PANEL_CONTRASENA_MINIMO.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.core.seguridad import codigo_numerico, comparar, huella, huella_con_secreto, token_opaco
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Canal, IntentoIngresoPanel, Sesion, TipoSesion, Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.auditoria import servicio as auditoria

PANEL_INACTIVIDAD_MINUTOS = 15  # cierre de sesión por inactividad (A1: 15–30 min)
PANEL_RENOVAR_ACTIVIDAD_SEGUNDOS = 60  # no se escribe `ultima_actividad` más de una vez por minuto
PANEL_SESION_MAXIMA_HORAS = 12  # duración máxima de una sesión del panel aunque haya actividad
PANEL_MAX_INTENTOS_CONTRASENA = 5  # fallos seguidos antes del bloqueo
PANEL_BLOQUEO_MINUTOS = 30
PANEL_CONTRASENA_MINIMO = 10

_hasher = PasswordHasher()  # Argon2id con los parámetros por omisión (los mismos de scripts/semilla_equipo.py)
# Huella de relleno para gastar el mismo tiempo cuando el usuario no existe (no revela si existe).
_HUELLA_RELLENO = _hasher.hash("contrasena-de-relleno-que-nunca-coincide")

MENSAJE_CREDENCIALES = "Usuario o contraseña incorrectos."


def verificar_contrasena(huella_guardada: str | None, contrasena: str) -> bool:
    try:
        return _hasher.verify(huella_guardada or _HUELLA_RELLENO, contrasena or "") and bool(huella_guardada)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def fijar_contrasena(db: Session, usuario: Usuario, contrasena: str) -> None:
    """Guarda la huella Argon2id y desbloquea la cuenta. Hace commit."""
    if len(contrasena or "") < PANEL_CONTRASENA_MINIMO:
        raise ErrorClover(
            "CONTRASENA_CORTA",
            f"La contraseña debe tener al menos {PANEL_CONTRASENA_MINIMO} caracteres.",
            422,
            detalles={"minimo": PANEL_CONTRASENA_MINIMO},
        )
    usuario.contrasena_huella = _hasher.hash(contrasena)
    usuario.intentos_fallidos = 0
    usuario.bloqueado_hasta = None
    auditoria.registrar(db, "panel.contrasena_fijada", "usuario", usuario.id, None, {})
    db.commit()


def enmascarar_destino(canal: str, destino: str) -> str:
    if canal == Canal.CORREO and "@" in destino:
        nombre, dominio = destino.split("@", 1)
        return f"{nombre[:1]}•••@{dominio}"
    cifras = "".join(c for c in destino if c.isdigit())
    return f"••• ••• {cifras[-4:]}" if cifras else "•••"


def _buscar(db: Session, usuario: str) -> Usuario | None:
    valor = (usuario or "").strip().lower()
    if not valor:
        return None
    return db.scalar(
        select(Usuario).where(or_(func.lower(Usuario.usuario_panel) == valor, func.lower(Usuario.correo) == valor))
    )


def _error_bloqueo(hasta: datetime) -> ErrorClover:
    hora = hasta.astimezone(reloj.ZONA_NEGOCIO).strftime("%I:%M %p").lstrip("0").lower()
    return ErrorClover(
        "CUENTA_BLOQUEADA",
        f"Bloqueamos el ingreso por {PANEL_BLOQUEO_MINUTOS} minutos después de "
        f"{PANEL_MAX_INTENTOS_CONTRASENA} intentos fallidos. Vuelve a intentarlo después de las {hora}.",
        423,
        detalles={"bloqueado_hasta": hasta.isoformat(), "intentos_restantes": 0},
    )


def _error_credenciales(restantes: int) -> ErrorClover:
    return ErrorClover("CREDENCIALES_INVALIDAS", MENSAJE_CREDENCIALES, 401, detalles={"intentos_restantes": restantes})


def ingresar_con_contrasena(db: Session, usuario: str, contrasena: str) -> dict[str, Any]:
    """Paso 1 de A1. Error genérico si el usuario no existe o la contraseña no coincide."""
    s = obtener_settings()
    ahora = reloj.ahora()
    u = _buscar(db, usuario)
    if u is not None:
        db.refresh(u, with_for_update=True)
    if u is not None and u.bloqueado_hasta is not None:
        if u.bloqueado_hasta > ahora:
            db.rollback()
            raise _error_bloqueo(u.bloqueado_hasta)
        u.bloqueado_hasta = None  # el bloqueo ya pasó: cuenta de nuevo desde cero
        u.intentos_fallidos = 0
    valida = verificar_contrasena(u.contrasena_huella if u else None, contrasena)
    if u is None or not valida or not u.activo or not permisos.tiene_acceso_panel(u):
        if u is None:
            db.rollback()
            # No se lleva la cuenta de usuarios que no existen: se responde igual que al primer fallo.
            raise _error_credenciales(PANEL_MAX_INTENTOS_CONTRASENA - 1)
        u.intentos_fallidos = (u.intentos_fallidos or 0) + 1
        restantes = PANEL_MAX_INTENTOS_CONTRASENA - u.intentos_fallidos
        if restantes <= 0:
            u.bloqueado_hasta = ahora + timedelta(minutes=PANEL_BLOQUEO_MINUTOS)
            u.intentos_fallidos = 0
            auditoria.registrar(
                db,
                "panel.cuenta_bloqueada",
                "usuario",
                u.id,
                None,
                {"minutos": PANEL_BLOQUEO_MINUTOS, "intentos": PANEL_MAX_INTENTOS_CONTRASENA},
            )
            hasta = u.bloqueado_hasta
            db.commit()
            raise _error_bloqueo(hasta)
        auditoria.registrar(db, "panel.ingreso_fallido", "usuario", u.id, None, {"intentos_restantes": restantes})
        db.commit()
        raise _error_credenciales(restantes)

    u.intentos_fallidos = 0
    canal, destino = (Canal.CORREO, u.correo) if u.correo else (Canal.CELULAR, u.celular_confirmado)
    if not destino:
        db.rollback()
        raise ErrorClover(
            "SIN_DESTINO_SEGUNDO_FACTOR",
            "Tu cuenta no tiene correo ni celular para el código. Pídele a quien administra el equipo que lo agregue.",
            409,
        )
    codigo = codigo_numerico(6)
    intento = IntentoIngresoPanel(
        id=uuid.uuid4(),
        usuario_id=u.id,
        canal=canal,
        destino=destino,
        codigo_huella="",
        intentos=0,
        expira_en=ahora + timedelta(minutes=s.otp_minutos),
        creado_en=ahora,
    )
    intento.codigo_huella = _huella_codigo(intento.id, codigo)
    db.add(intento)
    notificador().enviar(
        db,
        canal,
        destino,
        "Tu código para entrar al panel de Clover",
        f"Tu código para entrar al panel de Clover es {codigo}. Vence en {s.otp_minutos} minutos. "
        "Si no fuiste tú, avísale de inmediato a quien administra el equipo.",
    )
    db.commit()
    return {
        "intento": str(intento.id),
        "canal": str(canal),
        "destino": enmascarar_destino(canal, destino),
        "expira_en": intento.expira_en,
        "intentos_restantes": s.otp_max_intentos,
    }


def _huella_codigo(intento_id: uuid.UUID, codigo: str) -> str:
    return huella_con_secreto(f"panel:{intento_id}:{codigo}", obtener_settings().secreto_app)


def confirmar_segundo_factor(db: Session, intento_id: str, codigo: str) -> tuple[str, Usuario, datetime]:
    """Paso 2 de A1: valida el código y abre la sesión `panel`."""
    s = obtener_settings()
    ahora = reloj.ahora()
    try:
        ident = uuid.UUID(str(intento_id))
    except ValueError:
        ident = None
    intento = (
        db.scalar(select(IntentoIngresoPanel).where(IntentoIngresoPanel.id == ident).with_for_update())
        if ident
        else None
    )
    if intento is None or intento.usado_en is not None:
        raise ErrorClover("INTENTO_INEXISTENTE", "Vuelve a escribir tu usuario y tu contraseña.", 400)
    if intento.intentos >= s.otp_max_intentos:
        raise ErrorClover(
            "DEMASIADOS_INTENTOS", "Hiciste demasiados intentos. Vuelve a escribir tu usuario y tu contraseña.", 429
        )
    if ahora > intento.expira_en:
        raise ErrorClover("CODIGO_VENCIDO", "Este código venció. Vuelve a escribir tu usuario y tu contraseña.", 400)
    if not comparar(intento.codigo_huella, _huella_codigo(intento.id, (codigo or "").strip())):
        intento.intentos += 1
        restantes = s.otp_max_intentos - intento.intentos
        db.commit()
        if restantes <= 0:
            raise ErrorClover(
                "DEMASIADOS_INTENTOS",
                "Hiciste demasiados intentos. Vuelve a escribir tu usuario y tu contraseña.",
                429,
            )
        raise ErrorClover(
            "CODIGO_INCORRECTO",
            f"El código no es correcto. Te quedan {restantes} intentos."
            if restantes > 1
            else "El código no es correcto. Te queda 1 intento.",
            400,
            detalles={"intentos_restantes": restantes},
        )
    usuario = db.get(Usuario, intento.usuario_id)
    if usuario is None or not usuario.activo or not permisos.tiene_acceso_panel(usuario):
        intento.usado_en = ahora
        db.commit()
        raise ErrorClover("SIN_PERMISO", permisos.MENSAJE_SIN_PANEL, 403)
    intento.usado_en = ahora
    token = token_opaco()
    db.add(
        Sesion(
            usuario_id=usuario.id,
            token_huella=huella(token),
            creada_en=ahora,
            expira_en=ahora + timedelta(hours=PANEL_SESION_MAXIMA_HORAS),
            tipo=TipoSesion.PANEL,
            ultima_actividad=ahora,
        )
    )
    usuario.ultimo_ingreso = ahora
    auditoria.registrar(
        db, "panel.ingreso", "usuario", usuario.id, usuario, {"metodo": "contrasena_y_codigo", "canal": intento.canal}
    )
    db.commit()
    db.refresh(usuario)
    return token, usuario, ahora + timedelta(minutes=PANEL_INACTIVIDAD_MINUTOS)


def expira_inactividad(sesion: Sesion) -> datetime | None:
    if sesion.tipo not in (TipoSesion.PANEL, TipoSesion.PANEL_CODIGO):
        return None
    return (sesion.ultima_actividad or sesion.creada_en) + timedelta(minutes=PANEL_INACTIVIDAD_MINUTOS)
