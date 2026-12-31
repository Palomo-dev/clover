"""Contrato público de acceso.

solicitar_codigo(db, canal, destino) -> dict
ingresar(db, canal, destino, codigo, app) -> (token, Usuario, es_nuevo)
usuario_por_token(db, token) -> Usuario | None
sesion_por_token(db, token) -> (Usuario | None, motivo | None)   # motivo: «inactividad» | «vencida» |
                                                                 #   «reemplazada» | «bloqueada» | «expulsada»
cuenta_bloqueada(db, usuario_id) -> bool                         # bloqueo de A9 (proveedor «bloqueos_cuenta»)
exigir_cuenta_no_bloqueada(db, usuario)                          # 403 CUENTA_BLOQUEADA_POR_REVISION
sancion_vigente(db, usuario_id) -> dict | None                   # sanción de A15 (proveedor «sanciones»)
cuenta_expulsada(db, usuario_id) -> bool
exigir_sin_suspension(db, usuario)                               # comprar, crear o publicar: 403 CUENTA_SUSPENDIDA,
                                                                 #   CUENTA_EXPULSADA o CUENTA_BLOQUEADA_POR_REVISION
cerrar_sesion(db, token)
completar_datos(db, usuario, datos, idioma=None) -> Usuario      # guarda qué versión de los textos aceptó
agregar_rol(db, usuario, rol)
normalizar_destino(canal, destino) -> str
"""

import math
import re
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import eventos, limites, proveedores, reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover, SinPermiso
from app.core.seguridad import codigo_numerico, comparar, huella, huella_con_secreto, token_opaco
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Canal, CodigoAcceso, Proposito, Rol, Sesion, TipoSesion, Usuario, UsuarioRol
from app.modulos.acceso.notificador import notificador
from app.modulos.acceso.panel import (
    PANEL_INACTIVIDAD_MINUTOS,
    PANEL_RENOVAR_ACTIVIDAD_SEGUNDOS,
    PANEL_SESION_MAXIMA_HORAS,
)
from app.modulos.auditoria import servicio as auditoria

_RE_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Bloqueo de una cuenta decidido por una persona en A9 (proveedor «bloqueos_cuenta», dueño soporte_control). Código
# propio, CUENTA_BLOQUEADA_POR_REVISION: `CUENTA_BLOQUEADA` (423) ya es el bloqueo temporal del panel por contraseñas.


def cuenta_bloqueada(db: Session, usuario_id: uuid.UUID) -> bool:
    """True si la cuenta tiene un bloqueo vigente de A9. Sin `soporte_control` activo, nadie está bloqueado."""
    from app.core import proveedores

    return bool(proveedores.obtener("bloqueos_cuenta").cuenta_bloqueada(db, usuario_id))


def error_cuenta_bloqueada() -> ErrorClover:
    # Código y mensaje literales: scripts.exportar_contrato los documenta en docs/api/ERRORES.md.
    return ErrorClover(
        "CUENTA_BLOQUEADA_POR_REVISION",
        "Tu cuenta está bloqueada mientras revisamos un caso. Si es un error, comunícate con soporte de Clover.",
        403,
        detalles={"motivo": "cuenta_bloqueada"},
    )


def exigir_cuenta_no_bloqueada(db: Session, usuario: Usuario) -> None:
    """403 CUENTA_BLOQUEADA_POR_REVISION si la cuenta tiene un bloqueo vigente. No hace commit."""
    if cuenta_bloqueada(db, usuario.id):
        raise error_cuenta_bloqueada()


# Sanciones de A15 (proveedor «sanciones», dueño social_mensajes). Definición de g3 A15 «Qué significa cada sanción»:
# - Suspensión (7, 30 o 90 días; o la preventiva mientras falta la segunda aprobación de una expulsión): no compra,
#   no crea ni publica rifas, no escribe ni publica. SÍ entra a la app: conserva sus boletos, ve sus sorteos y puede
#   reclamar premios. Por eso no se le cierra la sesión.
# - Expulsión aprobada: cierra la cuenta. No pide código, no abre sesión y su sesión abierta deja de servir, salvo
#   para ver su sanción y apelarla (`dependencias.usuario_para_apelar`). Sus boletos siguen valiendo para el sorteo.
# - Advertencia: no cambia nada.
# Códigos propios (403): CUENTA_SUSPENDIDA y CUENTA_EXPULSADA, los mismos que usa social_mensajes dentro del chat.


def sancion_vigente(db: Session, usuario_id: uuid.UUID) -> dict[str, Any] | None:
    """{tipo, hasta, motivo, codigo?, preventiva?} o None. Sin `social_mensajes` activo, nadie está sancionado."""
    from app.core import proveedores

    return proveedores.obtener("sanciones").vigente(db, usuario_id)


def cuenta_expulsada(db: Session, usuario_id: uuid.UUID) -> bool:
    sancion = sancion_vigente(db, usuario_id)
    return bool(sancion and sancion.get("tipo") == "expulsion")


def _fecha_fin(hasta: Any) -> str | None:
    if hasta is None:
        return None
    if isinstance(hasta, str):
        hasta = datetime.fromisoformat(hasta)
    return hasta.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y a las %H:%M")


def error_cuenta_expulsada(sancion: dict[str, Any] | None = None) -> ErrorClover:
    """`sancion` solo se pasa cuando quien pregunta ya probó que es el dueño de la cuenta (sesión o código válido)."""
    detalles: dict[str, Any] = {"motivo": "cuenta_expulsada"}
    if sancion is not None:
        detalles["sancion"] = sancion.get("codigo")
    return ErrorClover(
        "CUENTA_EXPULSADA",
        "Tu cuenta de Clover está cerrada por una expulsión. Tus boletos vigentes siguen siendo válidos para el "
        "sorteo. Si crees que es un error, escríbenos a soporte.",
        403,
        detalles=detalles,
    )


def error_cuenta_suspendida(sancion: dict[str, Any]) -> ErrorClover:
    preventiva = bool(sancion.get("preventiva"))
    fin = None if preventiva else _fecha_fin(sancion.get("hasta"))
    detalles = {
        "motivo": "cuenta_suspendida",
        "sancion": sancion.get("codigo"),
        "hasta": None if fin is None else _iso(sancion.get("hasta")),
        "preventiva": preventiva,
    }
    if fin is None:
        return ErrorClover(
            "CUENTA_SUSPENDIDA",
            "Tu cuenta está suspendida mientras revisamos un caso. Por ahora no puedes comprar boletos, crear ni "
            "publicar rifas, escribir ni publicar. Conservas tus boletos, ves tus sorteos y puedes reclamar premios.",
            403,
            detalles=detalles,
        )
    return ErrorClover(
        "CUENTA_SUSPENDIDA",
        f"Tu cuenta está suspendida hasta el {fin}. Mientras tanto no puedes comprar boletos, crear ni publicar "
        "rifas, escribir ni publicar. Conservas tus boletos, ves tus sorteos y puedes reclamar premios.",
        403,
        detalles=detalles,
    )


def _iso(valor: Any) -> str | None:
    return valor if isinstance(valor, str) or valor is None else valor.isoformat()


def exigir_sin_suspension(db: Session, usuario: Usuario) -> None:
    """403 CUENTA_SUSPENDIDA (o CUENTA_EXPULSADA) si una sanción vigente le impide comprar, crear o publicar.
    También el bloqueo de A9. No hace commit."""
    exigir_cuenta_no_bloqueada(db, usuario)
    sancion = sancion_vigente(db, usuario.id)
    if not sancion:
        return
    if sancion.get("tipo") == "expulsion":
        raise error_cuenta_expulsada(sancion)
    if sancion.get("tipo") == "suspension":
        raise error_cuenta_suspendida(sancion)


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


# Los fallos se cuentan por destino y por dirección: quien se equivoca espera; la dueña entra desde la suya.
DIRECCIONES_POR_CODIGO = 3  # un mismo código aguanta los fallos de tres direcciones; después hay que pedir otro
CODIGOS_DIA_DESTINO = 25
CODIGOS_DIA_DIRECCION = 8
QUIEN_PIDE = "contacto_lo_pide"  # en `db.info`: la cuenta con sesión que agrega o cambia un contacto
SMS_DIA_DIRECCION = 60  # a cualquier número: una red de celular la comparten varias personas
_ERROR_CODIGOS_DIA = ErrorClover(
    "MUCHOS_CODIGOS_HOY", "Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.", 429
)


SMS_SEGUIDOS, SMS_SEGUIDOS_MINUTOS = 5, 30  # a un mismo número, mientras intenta entrar
_ERROR_SMS_SEGUIDOS = ErrorClover(
    "MUCHOS_CODIGOS_SEGUIDOS", "Ya te enviamos varios códigos. Usa el último que te llegó o espera 30 minutos.", 429
)


def _clave_intentos(destino: str, desde: str) -> str:
    return f"codigo:{destino}:{desde}"


def _esperas() -> tuple[int, ...]:
    base = obtener_settings().otp_bloqueo_minutos
    return (base, base * 3, base * 6)


def _demasiados_intentos(hasta: datetime) -> ErrorClover:
    segundos = max(1, math.ceil((hasta - reloj.ahora()).total_seconds()))
    minutos = math.ceil(segundos / 60)
    return ErrorClover(
        "DEMASIADOS_INTENTOS",
        "Hiciste demasiados intentos. Espera un minuto o usa tu correo."
        if minutos == 1
        else f"Hiciste demasiados intentos. Espera {minutos} minutos o usa tu correo.",
        429,
        detalles={"segundos": segundos},
    )


def solicitar_codigo(db: Session, canal: str, destino: str, desde: str = "") -> dict[str, Any]:
    s = obtener_settings()
    if canal == "celular" and not s.ingreso_celular:
        # Antes de crear el código: no hay quien mande los SMS (GET /entorno → ingreso_celular: false).
        raise ErrorClover("INGRESO_SOLO_CORREO", "Por ahora el ingreso es solo con correo.", 422)
    destino = normalizar_destino(canal, destino)
    existente = buscar_por_destino(db, canal, destino)
    if existente is not None:
        exigir_cuenta_no_bloqueada(db, existente)  # no se manda un código que no sirve para entrar
        if cuenta_expulsada(db, existente.id):
            raise error_cuenta_expulsada()  # sin el código de la sanción: quien pide aún no probó que es el dueño
    ahora = reloj.ahora()
    hasta = limites.en_espera(_clave_intentos(destino, desde), s.otp_max_intentos, _esperas())
    if hasta is not None:
        raise _demasiados_intentos(hasta)
    ultimo = db.scalar(
        select(CodigoAcceso)
        .where(CodigoAcceso.destino == destino, CodigoAcceso.proposito == Proposito.INGRESO)
        .order_by(CodigoAcceso.creado_en.desc())
        .limit(1)
    )
    if ultimo is not None:
        espera = ultimo.creado_en + timedelta(seconds=s.otp_reenvio_segundos) - ahora
        if espera.total_seconds() > 0 and ultimo.usado_en is None:
            raise ErrorClover(
                "ESPERA_PARA_REENVIAR",
                f"Puedes pedir otro código en {int(espera.total_seconds())} segundos.",
                429,
                detalles={"segundos": int(espera.total_seconds())},
            )
    if canal == "celular":
        seguidos = f"sms_seguidos:{destino}:{desde}"
        limites.contar(seguidos, SMS_SEGUIDOS, SMS_SEGUIDOS_MINUTOS * 60, _ERROR_SMS_SEGUIDOS)
    # Primero lo de esta dirección: la que se pasó no gasta el cupo de la persona.
    topes = [(f"{destino}:{desde}", CODIGOS_DIA_DIRECCION), (destino, CODIGOS_DIA_DESTINO)]
    if canal == "celular" and desde:  # cada mensaje de texto cuesta: una dirección no los pide a muchos números
        topes.insert(0, (f"sms:{desde}", SMS_DIA_DIRECCION))
    for clave, maximo in topes:
        limites.contar(f"codigos_dia:{clave}", maximo, limites.DIA, _ERROR_CODIGOS_DIA)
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


def _verificar_codigo(db: Session, destino: str, codigo: str, desde: str = "") -> None:
    s = obtener_settings()
    ahora = reloj.ahora()
    registro = db.scalar(
        select(CodigoAcceso)
        .where(
            CodigoAcceso.destino == destino,
            CodigoAcceso.usado_en.is_(None),
            CodigoAcceso.proposito == Proposito.INGRESO,
        )
        .order_by(CodigoAcceso.creado_en.desc())
        .limit(1)
        .with_for_update()
    )
    if registro is None:
        raise ErrorClover("CODIGO_INEXISTENTE", "Pide un código nuevo para seguir.", 400)
    clave = _clave_intentos(destino, desde)
    if ahora > registro.expira_en or registro.intentos >= s.otp_max_intentos * DIRECCIONES_POR_CODIGO:
        hasta = limites.en_espera(clave, s.otp_max_intentos, _esperas())
        if hasta is not None:
            raise _demasiados_intentos(hasta)
        raise ErrorClover("CODIGO_VENCIDO", "Este código venció. Pide uno nuevo.", 400)
    restantes, hasta = limites.intentar(clave, s.otp_max_intentos, _esperas())
    if restantes < 0:
        raise _demasiados_intentos(hasta or ahora)
    if not comparar(registro.codigo_huella, _huella_codigo(destino, (codigo or "").strip())):
        registro.intentos += 1
        db.commit()
        if hasta is not None:
            raise _demasiados_intentos(hasta)
        raise ErrorClover(
            "CODIGO_INCORRECTO",
            f"El código no es correcto. Te quedan {restantes} intentos."
            if restantes > 1
            else "El código no es correcto. Te queda 1 intento.",
            400,
            detalles={"intentos_restantes": restantes},
        )
    limites.perdonar(clave)
    registro.usado_en = ahora


def buscar_por_destino(db: Session, canal: str, destino: str) -> Usuario | None:
    """La cuenta a la que se entra con ese contacto. Un celular sin confirmar no lleva a ninguna: pudo escribirlo
    cualquiera."""
    if canal == Canal.CORREO:
        return db.scalar(select(Usuario).where(Usuario.correo == destino))
    return db.scalar(select(Usuario).where(Usuario.celular == destino, Usuario.celular_confirmado_en.is_not(None)))


def liberar_celular(db: Session, celular: str, dueno_id: uuid.UUID | None) -> None:
    """Quien probó con el código que el celular es suyo se lo quita a quien lo tenía sin confirmar. Sin commit."""
    otro = db.scalar(
        select(Usuario).where(Usuario.celular == celular, Usuario.celular_confirmado_en.is_(None)).with_for_update()
    )
    if otro is None or otro.id == dueno_id:
        return
    otro.celular = None
    db.flush()  # antes de ponerlo en la otra cuenta: el celular es único
    auditoria.registrar(db, "usuario.celular_sin_confirmar_retirado", "usuario", otro.id, None, {})


def contacto_confirmado(usuario: Usuario, canal: str, cambiado: bool = False) -> None:
    """Escribió un código que le llegó a ese contacto. `cambiado`: lo acaba de poner en una cuenta que ya existía."""
    ahora = reloj.ahora()
    if canal == Canal.CORREO:
        usuario.correo_confirmado_en = ahora
        usuario.correo_cambiado_en = ahora if cambiado else usuario.correo_cambiado_en
    else:
        usuario.celular_confirmado_en = ahora
        usuario.celular_cambiado_en = ahora if cambiado else usuario.celular_cambiado_en


def _confirmar_al_ingresar(usuario: Usuario, canal: str) -> None:
    """La primera vez que entra con un contacto queda confirmado. Si ya tenía otro confirmado, este es nuevo."""
    por_correo = canal == Canal.CORREO
    if (usuario.correo_confirmado_en if por_correo else usuario.celular_confirmado_en) is None:
        otro = usuario.celular_confirmado_en if por_correo else usuario.correo_confirmado_en
        contacto_confirmado(usuario, canal, cambiado=otro is not None)


def agregar_rol(db: Session, usuario: Usuario, rol: str) -> None:
    if not usuario.tiene_rol(rol):
        usuario.roles.append(UsuarioRol(rol=rol))
        db.flush()


def ingresar(
    db: Session, canal: str, destino: str, codigo: str, app: str, desde: str = ""
) -> tuple[str, Usuario, bool]:
    """Valida el código y abre sesión. `app`: compradores | rifadores | panel.

    - compradores: si no hay cuenta, la crea con el rol comprador.
    - rifadores: si no hay cuenta, la crea sin rol; el rol rifador llega con el registro (R2).
    - panel: nunca crea cuentas; solo entran personas con rol de panel ya creadas. Es el ingreso de la
      primera ronda (sesión `panel_codigo`): solo fuera de producción. En producción se entra con
      `POST /acceso/panel/ingreso` (contraseña + segundo factor).
    """
    s_ingreso = obtener_settings()
    if app == "panel" and (s_ingreso.es_produccion or s_ingreso.ensayo_en_internet):
        raise ErrorClover(
            "INGRESO_CON_CONTRASENA",
            "Al panel se entra con usuario, contraseña y código. Usa la pantalla de ingreso del panel.",
            403,
        )
    destino = normalizar_destino(canal, destino)
    _verificar_codigo(db, destino, codigo, desde)
    usuario = buscar_por_destino(db, canal, destino)
    es_nuevo = False
    if usuario is None:
        if app == "panel":
            db.commit()  # el código queda usado
            raise SinPermiso("Esta cuenta no tiene acceso al panel.")
        if canal == Canal.CELULAR:
            liberar_celular(db, destino, None)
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
        if cuenta_bloqueada(db, usuario.id):
            db.commit()  # el código queda usado
            raise error_cuenta_bloqueada()
        sancion = sancion_vigente(db, usuario.id)
        if sancion and sancion.get("tipo") == "expulsion":
            db.commit()  # el código queda usado
            raise error_cuenta_expulsada(sancion)
        if app == "panel" and not permisos.tiene_acceso_panel(usuario):
            db.commit()
            raise SinPermiso("Esta cuenta no tiene acceso al panel.")
        if app == "compradores":
            agregar_rol(db, usuario, Rol.COMPRADOR)
    _confirmar_al_ingresar(usuario, canal)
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
        _cerrar_otras_sesiones(db, usuario)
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


def _cerrar_otras_sesiones(db: Session, usuario: Usuario) -> None:
    """Coljuegos 2025 §3.3.2.1: una sesión transaccional por usuario y en un solo dispositivo. Un ingreso nuevo de las
    apps (web o móvil, compradores o rifadores) cierra las demás sesiones de app; las del panel no se tocan."""
    from app.modulos.catalogo import servicio as catalogo

    if not catalogo.parametro(db, "sesion_unica", True):
        return
    abiertas = db.scalars(
        select(Sesion).where(
            Sesion.usuario_id == usuario.id, Sesion.revocada_en.is_(None), Sesion.tipo == TipoSesion.APP
        )
    ).all()
    for vieja in abiertas:
        vieja.revocada_en = reloj.ahora()
        vieja.revocada_motivo = "reemplazada"
    if abiertas:
        auditoria.registrar(db, "sesion.reemplazada", "usuario", usuario.id, usuario, {"cerradas": len(abiertas)})
        eventos.publicar(
            db, "sesion.reemplazada", {"usuario_id": str(usuario.id), "momento": reloj.ahora().isoformat()}
        )


def usuario_por_token(db: Session, token: str) -> Usuario | None:
    return sesion_por_token(db, token)[0]


_TIPOS_PANEL = (TipoSesion.PANEL, TipoSesion.PANEL_CODIGO)


def sesion_por_token(db: Session, token: str, permitir_expulsada: bool = False) -> tuple[Usuario | None, str | None]:
    """Usuario de la sesión y, si no vale, por qué («inactividad», «vencida», «reemplazada», «bloqueada» o
    «expulsada»). `permitir_expulsada`: solo para ver la sanción propia y apelarla (A15).

    Las sesiones del panel (`panel` y `panel_codigo`) se cierran tras PANEL_INACTIVIDAD_MINUTOS sin
    peticiones; cada petición autenticada renueva `ultima_actividad` (como mucho una escritura por minuto).
    """
    if not token:
        return None, None
    sesion = db.scalar(select(Sesion).where(Sesion.token_huella == huella(token)))
    if sesion is not None and sesion.revocada_en is not None and sesion.revocada_motivo == "reemplazada":
        return None, "reemplazada"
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
    if cuenta_bloqueada(db, usuario.id):
        # Bloqueo de A9 vigente: la sesión no sirve mientras dure; si se levanta, vuelve a servir.
        return None, "bloqueada"
    if not permitir_expulsada and cuenta_expulsada(db, usuario.id):
        # Expulsión aprobada en A15 (social_mensajes): la sesión no sirve; si se levanta, vuelve a servir.
        return None, "expulsada"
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


def exigir_nombre_sin_numeros(campo: str, valor: str) -> None:
    """El boleto sale a este nombre: tiene que ser el del documento, y ninguno lleva números."""
    if any(c.isdigit() for c in valor):
        raise ErrorClover(
            "DATO_INVALIDO",
            "Escríbelo como aparece en tu documento, sin números.",
            422,
            detalles={"campo": campo},
        )


def completar_datos(db: Session, usuario: Usuario, datos: dict[str, Any], idioma: str | None = None) -> Usuario:
    from app.modulos.internacional import textos

    """C5 paso 3: nombres, apellidos, documento y declaraciones. El boleto queda a este nombre."""
    if not datos.get("mayor_de_edad"):
        raise ErrorClover("MAYORIA_DE_EDAD_REQUERIDA", "Para comprar debes ser mayor de 18 años.", 422)
    if not datos.get("acepta_terminos") or not datos.get("autoriza_datos"):
        raise ErrorClover("AUTORIZACION_REQUERIDA", "Necesitamos tu autorización para crear la cuenta.", 422)
    exigir_nombre_sin_numeros("nombres", datos["nombres"])
    exigir_nombre_sin_numeros("apellidos", datos["apellidos"])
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
        proveedores.obtener("juego_responsable").documento_en_otra_cuenta(db, usuario, datos["tipo_documento"], numero)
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
    textos.aceptar(db, usuario, textos.DE_COMPRADORES, idioma)
    proveedores.obtener("juego_responsable").al_guardar_documento(db, usuario)
    auditoria.registrar(db, "usuario.datos_completados", "usuario", usuario.id, usuario, {})
    db.commit()
    db.refresh(usuario)
    return usuario


# Contrato público (lo usa acceso/cuenta.py para cambiar el correo o el celular).
verificar_codigo = _verificar_codigo
