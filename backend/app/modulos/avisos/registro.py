"""Declaración del módulo «avisos»: un solo lugar que decide qué avisar, por dónde y a qué hora."""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.avisos import rutas


def _al_iniciar() -> None:
    from app.core import proveedores
    from app.modulos.acceso import notificador_correo
    from app.modulos.avisos import negocio, rebotes, servicio

    proveedores.registrar("avisos", servicio.AvisosClover())
    notificador_correo.registrar_bloqueos(rebotes.bloqueo)
    negocio.suscribir()


def _programar(db):  # type: ignore[no-untyped-def]
    from app.modulos.avisos import tareas

    return tareas.programar(db)


def _repartir(db):  # type: ignore[no-untyped-def]
    from app.modulos.avisos import difusiones

    return difusiones.repartir(db)


def _enviar_celular(db):  # type: ignore[no-untyped-def]
    from app.modulos.avisos import envios

    return envios.enviar_pendientes(db, canales_=envios.CELULAR)


def _revisar_recibos(db):  # type: ignore[no-untyped-def]
    from app.modulos.avisos import envios

    return envios.revisar_recibos(db)


def _enviar_correo(db):  # type: ignore[no-untyped-def]
    from app.modulos.avisos import envios
    from app.modulos.avisos.modelos import CanalEnvio

    return envios.enviar_pendientes(db, canales_=(CanalEnvio.CORREO,))


def _parametro(clave: str, valor: Any, unidad: str, descripcion: str) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": "Diagrama del servidor (24/12/2026): de noche, al celular solo lo urgente",
        "descripcion": descripcion,
    }


MODULO = Modulo(
    nombre="avisos",
    descripcion="Centro de avisos, correo y celular, con preferencias, horario de silencio y rebotes.",
    routers=[rutas.router],
    permisos={
        "superadministrador": ["avisos.rebotes"],
        "administrador": ["avisos.rebotes"],
        "operaciones": ["avisos.rebotes"],
    },
    parametros=[
        _parametro("avisos_silencio_desde", "21:00", "hora", "Desde esta hora el celular solo suena por lo urgente."),
        _parametro("avisos_silencio_hasta", "07:00", "hora", "A esta hora salen los avisos que esperaron la noche."),
        _parametro("avisos_reserva_minutos", 3, "minutos", "Cuánto antes se avisa que una reserva se va a liberar."),
        _parametro("avisos_sorteo_dias_antes", [0], "días", "Días antes del sorteo en que se recuerda (0: ese día)."),
        _parametro("avisos_sorteo_hora", 9, "hora", "Desde qué hora sale el recordatorio del sorteo."),
        _parametro("avisos_resumen_hora", 20, "hora", "Desde qué hora sale el resumen diario de ventas."),
        _parametro(
            "avisos_espera_grupo_minutos", 30, "minutos", "Mensajes de un chat o ventas de una rifa suenan una vez."
        ),
        _parametro("avisos_intentos", 5, "intentos", "Intentos por envío (espera 2, 4, 8 y 16 minutos)."),
        _parametro(
            "avisos_vigencia_correo_horas", 72, "horas", "Un correo que no pudo salir en este tiempo no se manda."
        ),
        _parametro("avisos_vigencia_celular_horas", 12, "horas", "Lo mismo para el celular: un aviso viejo confunde."),
        _parametro("avisos_rebotes_maximo", 5, "rebotes", "Rebotes pasajeros seguidos antes de no escribir más."),
    ],
    trabajos={
        "avisos_programados": _programar,
        "avisos_repartir": _repartir,
        "avisos_celular": _enviar_celular,
        "avisos_correo": _enviar_correo,
        "avisos_recibos": _revisar_recibos,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("C16", "GET", "/avisos", "Centro de avisos, con enlace a cada pantalla"),
        ("C16", "GET", "/avisos/no-leidos", "Cuántos avisos sin leer"),
        ("C16", "POST", "/avisos/{aviso_id}/lectura", "Marcar un aviso como leído"),
        ("C16", "POST", "/avisos/lectura", "Marcar todos como leídos"),
        ("C2", "GET", "/rifas/{codigo}/recordatorio", "Si pedí que me recuerden el sorteo"),
        ("C2", "PUT", "/rifas/{codigo}/recordatorio", "Recuérdame el sorteo: un aviso el día antes"),
        ("C2", "DELETE", "/rifas/{codigo}/recordatorio", "Quitar el recordatorio"),
        ("TR1", "PUT", "/rifador/avisos/sorteo-aleatorio", "Avisarme cuando se pueda sortear con número al azar"),
        ("A9", "POST", "/admin/avisos/correos-bloqueados/liberacion", "Volver a escribirle a un correo que rebotó"),
        ("A9", "POST", "/avisos/correo/ses", "Rebotes y quejas de Amazon SES (con firma de SNS)"),
    ],
)
