"""Contrato público de acceso.

solicitar_codigo(db, canal, destino) -> dict
ingresar(db, canal, destino, codigo, app) -> (token, Usuario, es_nuevo)
usuario_por_token(db, token) -> Usuario | None
sesion_por_token(db, token) -> (Usuario | None, motivo | None)   # motivo: «inactividad» | «vencida»
cerrar_sesion(db, token)
completar_datos(db, usuario, datos) -> Usuario
agregar_rol(db, usuario, rol)
normalizar_destino(canal, destino) -> str
"""

import re
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover, SinPermiso
from app.core.seguridad import codigo_numerico, comparar, huella, huella_con_secreto, token_opaco
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Canal, CodigoAcceso, Rol, Sesion, TipoSesion, Usuario, UsuarioRol
from app.modulos.acceso.notificador import notificador
from app.modulos.acceso.panel import (
    PANEL_INACTIVIDAD_MINUTOS,
    PANEL_RENOVAR_ACTIVIDAD_SEGUNDOS,
    PANEL_SESION_MAXIMA_HORAS,
)
from app.modulos.auditoria import servicio as auditoria

_RE_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalizar_destino(canal: str, destino: str) -> str:
    destino = (destino or "").strip()
    if canal == Canal.CORREO:
        destino = destino.lower()
        if not _RE_CORREO.match(destino) or len(destino) > 254:
            raise ErrorClover("CORREO_INVALIDO", "Escribe un correo válido, por ejemplo nombre@correo.com.", 422)
        return destino
    if canal == Canal.CELULAR:
        cifras = re.sub(r"\D", "", destino)
        if cifras.startswith("57") and len(cifras) == 12:
            cifras = cifras[2:]
        if len(cifras) != 10 or not cifras.startswith("3"):
            raise ErrorClover("CELULAR_INVALIDO", "Escribe un celular de 10 cifras que empiece por 3.", 422)
        return f"+57{cifras}"
    raise ErrorClover("CANAL_INVALIDO", "Elige correo o celular.", 422)


def _huella_codigo(destino: str, codigo: str) -> str:
    return huella_con_secreto(f"{destino}:{codigo}", obtener_settings().secreto_app)


def solicitar_codigo(db: Session, canal: str, destino: str) -> dict[str, Any]:
    s = obtener_settings()
    destino = normalizar_destino(canal, destino)
    ahora = reloj.ahora()
    ultimo = db.scalar(
        select(CodigoAcceso).where(CodigoAcceso.destino == destino).order_by(CodigoAcceso.creado_en.desc()).limit(1)
    )
    if ultimo is not None:
        if ultimo.intentos >= s.otp_max_intentos and ahora < ultimo.creado_en + timedelta(
            minutes=s.otp_bloqueo_minutos
        ):
            raise ErrorClover(
                "DEMASIADOS_INTENTOS",
                f"Hiciste demasiados intentos. Espera {s.otp_bloqueo_minutos} minutos o usa tu correo.",
                429,
            )
        espera = ultimo.creado_en + timedelta(seconds=s.otp_reenvio_segundos) - ahora
        if espera.total_seconds() > 0 and ultimo.usado_en is None:
            raise ErrorClover(
                "ESPERA_PARA_REENVIAR",
                f"Puedes pedir otro código en {int(espera.total_seconds())} segundos.",
                429,
                detalles={"segundos": int(espera.total_seconds())},
            )
    codigo = codigo_numerico(6)
    registro = CodigoAcceso(
        canal=canal,
        destino=destino,
        codigo_huella=_huella_codigo(destino, codigo),
        expira_en=ahora + timedelta(minutes=s.otp_minutos),
        creado_en=ahora,
    )
    db.add(registro)
    notificador().enviar(
        db,
        canal,
        destino,
        "Tu código de Clover",
        f"Tu código de Clover es {codigo}. Vence en {s.otp_minutos} minutos. No lo compartas con nadie.",
    )
    db.commit()
    return {
        "canal": canal,
        "destino": destino,
        "expira_en": registro.expira_en,
        "reenviar_desde": ahora + timedelta(seconds=s.otp_reenvio_segundos),
    }


def _verificar_codigo(db: Session, destino: str, codigo: str) -> None:
    s = obtener_settings()
    ahora = reloj.ahora()
    registro = db.scalar(
        select(CodigoAcceso)
        .where(CodigoAcceso.destino == destino, CodigoAcceso.usado_en.is_(None))
        .order_by(CodigoAcceso.creado_en.desc())
        .limit(1)
        .with_for_update()
    )
    if registro is None:
        raise ErrorClover("CODIGO_INEXISTENTE", "Pide un código nuevo para seguir.", 400)
    if registro.intentos >= s.otp_max_intentos:
        raise ErrorClover(
            "DEMASIADOS_INTENTOS",
            f"Hiciste demasiados intentos. Espera {s.otp_bloqueo_minutos} minutos o usa tu correo.",
            429,
        )
    if ahora > registro.expira_en:
        raise ErrorClover("CODIGO_VENCIDO", "Este código venció. Pide uno nuevo.", 400)
    if not comparar(registro.codigo_huella, _huella_codigo(destino, (codigo or "").strip())):
        registro.intentos += 1
        restantes = s.otp_max_intentos - registro.intentos
        db.commit()
        if restantes <= 0:
            raise ErrorClover(
                "DEMASIADOS_INTENTOS",
                f"Hiciste demasiados intentos. Espera {s.otp_bloqueo_minutos} minutos o usa tu correo.",
                429,
            )
        plural = "intento" if restantes == 1 else "intentos"
        raise ErrorClover(
            "CODIGO_INCORRECTO",
            f"El código no es correcto. Te quedan {restantes} {plural}.",
            400,
            detalles={"intentos_restantes": restantes},
        )
    registro.usado_en = ahora


def buscar_por_destino(db: Session, canal: str, destino: str) -> Usuario | None:
    columna = Usuario.correo if canal == Canal.CORREO else Usuario.celular
    return db.scalar(select(Usuario).where(columna == destino))


def agregar_rol(db: Session, usuario: Usuario, rol: str) -> None:
    if not usuario.tiene_rol(rol):
        usuario.roles.append(UsuarioRol(rol=rol))
        db.flush()


def ingresar(db: Session, canal: str, destino: str, codigo: str, app: str) -> tuple[str, Usuario, bool]:
    """Valida el código y abre sesión. `app`: compradores | rifadores | panel.

    - compradores: si no hay cuenta, la crea con el rol comprador.
    - rifadores: si no hay cuenta, la crea sin rol; el rol rifador llega con el registro (R2).
    - panel: nunca crea cuentas; solo entran personas con rol de panel ya creadas. Es el ingreso de la
      primera ronda (sesión `panel_codigo`): solo fuera de producción. En producción se entra con
      `POST /acceso/panel/ingreso` (contraseña + segundo factor).
    """
    if app == "panel" and obtener_settings().es_produccion:
        raise ErrorClover(
            "INGRESO_CON_CONTRASENA",
            "Al panel se entra con usuario, contraseña y código. Usa la pantalla de ingreso del panel.",
            403,
        )
    destino = normalizar_destino(canal, destino)
    _verificar_codigo(db, destino, codigo)
    usuario = buscar_por_destino(db, canal, destino)
    es_nuevo = False
    if usuario is None:
        if app == "panel":
            db.commit()  # el código queda usado
            raise SinPermiso("Esta cuenta no tiene acceso al panel.")
        usuario = Usuario(
            correo=destino if canal == Canal.CORREO else None,
            celular=destino if canal == Canal.CELULAR else None,
        )
        db.add(usuario)
        db.flush()
        es_nuevo = True
        if app == "compradores":
            agregar_rol(db, usuario, Rol.COMPRADOR)
        auditoria.registrar(db, "usuario.creado", "usuario", usuario.id, usuario, {"app": app, "canal": canal})
    else:
        if not usuario.activo:
            db.commit()
            raise SinPermiso("Tu cuenta está suspendida. Escríbenos a soporte.")
        if app == "panel" and not permisos.tiene_acceso_panel(usuario):
            db.commit()
            raise SinPermiso("Esta cuenta no tiene acceso al panel.")
        if app == "compradores":
            agregar_rol(db, usuario, Rol.COMPRADOR)
    token = token_opaco()
    s = obtener_settings()
    ahora = reloj.ahora()
    if app == "panel":
        sesion = Sesion(
            usuario_id=usuario.id,
            token_huella=huella(token),
            creada_en=ahora,
            expira_en=ahora + timedelta(hours=PANEL_SESION_MAXIMA_HORAS),
            tipo=TipoSesion.PANEL_CODIGO,
            ultima_actividad=ahora,
        )
        usuario.ultimo_ingreso = ahora
    else:
        sesion = Sesion(
            usuario_id=usuario.id,
            token_huella=huella(token),
            expira_en=ahora + timedelta(hours=s.sesion_horas),
            tipo=TipoSesion.APP,
        )
    db.add(sesion)
    if app == "panel":
        auditoria.registrar(db, "panel.ingreso", "usuario", usuario.id, usuario, {"metodo": "codigo"})
    db.commit()
    db.refresh(usuario)
    return token, usuario, es_nuevo


def usuario_por_token(db: Session, token: str) -> Usuario | None:
    return sesion_por_token(db, token)[0]


_TIPOS_PANEL = (TipoSesion.PANEL, TipoSesion.PANEL_CODIGO)


def sesion_por_token(db: Session, token: str) -> tuple[Usuario | None, str | None]:
    """Usuario de la sesión y, si no vale, por qué («inactividad» o «vencida»).

    Las sesiones del panel (`panel` y `panel_codigo`) se cierran tras PANEL_INACTIVIDAD_MINUTOS sin
    peticiones; cada petición autenticada renueva `ultima_actividad` (como mucho una escritura por minuto).
    """
    if not token:
        return None, None
    sesion = db.scalar(select(Sesion).where(Sesion.token_huella == huella(token)))
    if sesion is None or sesion.revocada_en is not None:
        return None, None
    ahora = reloj.ahora()
    if sesion.expira_en <= ahora:
        return None, "vencida"
    es_panel = sesion.tipo in _TIPOS_PANEL
    if es_panel:
        ultima = sesion.ultima_actividad or sesion.creada_en
        if ahora - ultima > timedelta(minutes=PANEL_INACTIVIDAD_MINUTOS):
            return None, "inactividad"
    usuario = db.get(Usuario, sesion.usuario_id)
    if usuario is None or not usuario.activo:
        return None, None
    if es_panel and (
        sesion.ultima_actividad is None
        or ahora - sesion.ultima_actividad >= timedelta(seconds=PANEL_RENOVAR_ACTIVIDAD_SEGUNDOS)
    ):
        sesion.ultima_actividad = ahora
        db.commit()
    return usuario, None


def cerrar_sesion(db: Session, token: str) -> None:
    sesion = db.scalar(select(Sesion).where(Sesion.token_huella == huella(token)))
    if sesion is not None and sesion.revocada_en is None:
        sesion.revocada_en = reloj.ahora()
        db.commit()


def completar_datos(db: Session, usuario: Usuario, datos: dict[str, Any]) -> Usuario:
    """C5 paso 3: nombres, apellidos, documento y declaraciones. El boleto queda a este nombre."""
    if not datos.get("mayor_de_edad"):
        raise ErrorClover("MAYORIA_DE_EDAD_REQUERIDA", "Para comprar debes ser mayor de 18 años.", 422)
    if not datos.get("acepta_terminos") or not datos.get("autoriza_datos"):
        raise ErrorClover("AUTORIZACION_REQUERIDA", "Necesitamos tu autorización para crear la cuenta.", 422)
    numero = re.sub(r"\s", "", datos["numero_documento"])
    if not numero.isalnum() or (datos["tipo_documento"] in ("cc", "ce") and not numero.isdigit()):
        raise ErrorClover("DOCUMENTO_INVALIDO", "Escribe solo números, sin puntos ni espacios.", 422)
    otro = db.scalar(
        select(Usuario).where(
            Usuario.tipo_documento == datos["tipo_documento"],
            Usuario.numero_documento == numero,
            Usuario.id != usuario.id,
        )
    )
    if otro is not None:
        raise ErrorClover(
            "DOCUMENTO_YA_REGISTRADO",
            "Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta.",
            409,
        )
    if usuario.numero_documento and (
        usuario.numero_documento != numero or usuario.tipo_documento != datos["tipo_documento"]
    ):
        raise ErrorClover(
            "DOCUMENTO_NO_EDITABLE",
            "Tu documento ya está registrado y no se puede cambiar desde aquí. Escríbenos a soporte.",
            409,
        )
    ahora = reloj.ahora()
    usuario.nombres = datos["nombres"].strip()
    usuario.apellidos = datos["apellidos"].strip()
    usuario.tipo_documento = datos["tipo_documento"]
    usuario.numero_documento = numero
    if datos.get("alias"):
        usuario.alias = datos["alias"].strip()
    usuario.mayor_de_edad_declarado_en = usuario.mayor_de_edad_declarado_en or ahora
    usuario.terminos_aceptados_en = usuario.terminos_aceptados_en or ahora
    usuario.datos_autorizados_en = usuario.datos_autorizados_en or ahora
    auditoria.registrar(db, "usuario.datos_completados", "usuario", usuario.id, usuario, {})
    db.commit()
    db.refresh(usuario)
    return usuario


# Contrato público (lo usa acceso/cuenta.py para cambiar el correo o el celular).
verificar_codigo = _verificar_codigo
