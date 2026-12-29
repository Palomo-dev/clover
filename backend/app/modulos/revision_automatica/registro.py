"""Declaración del módulo «revision_automatica»: el semáforo que revisa identidad, papeles, videos, fotos y rifas.

Lo claro pasa solo donde está permitido, lo dudoso lo ve una persona y lo peligroso se detiene. Nunca rechaza, y una
rifa siempre la aprueba una persona. Eventos y proveedor: docs/backend-modulos.md, §6 y §7.
"""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.revision_automatica import rutas
from app.modulos.revision_automatica.motivos import MOTIVOS
from app.modulos.revision_automatica.parametros import PARAMETROS

_TODO = ["revision.ver", "revision.muestrear", "revision.apagar", "revision.encender"]
PERMISOS = {
    "superadministrador": _TODO,
    "administrador": _TODO,
    "cumplimiento": _TODO,
    "operaciones": ["revision.ver", "revision.muestrear", "revision.apagar"],
    "moderacion": ["revision.ver", "revision.muestrear", "revision.apagar"],
}


def _al_iniciar() -> None:
    from app.core import eventos, proveedores
    from app.modulos.revision_automatica import motor, proveedor, servicio

    proveedores.registrar("revision_automatica", proveedor.RevisionClover())
    eventos.suscribir("video.enviado", motor.al_enviar_video)
    eventos.suscribir("video.reconocido", motor.al_reconocer_video)
    eventos.suscribir("video.publicado", motor.al_decidir_video)
    eventos.suscribir("video.rechazado", motor.al_decidir_video)
    eventos.suscribir("foto.recibida", motor.al_recibir_foto)
    eventos.suscribir("foto.decidida", motor.al_decidir_foto)
    eventos.suscribir("rifa.estado_cambiado", motor.al_cambiar_rifa)
    eventos.suscribir("identidad.decidida", motor.al_decidir_identidad)
    servicio.registrar()


def _revisar(db: Any) -> int:
    from app.modulos.revision_automatica import motor

    motor.poner_al_dia(db)
    return motor.procesar(db)


def _muestra(db: Any) -> int:
    from app.modulos.revision_automatica import servicio

    return servicio.elegir_muestra(db)


def _semilla(db: Any) -> list[str]:
    from app.modulos.revision_automatica import semilla

    return semilla.ensayo(db)


_R = "/admin/revision-automatica"
MODULO = Modulo(
    nombre="revision_automatica",
    descripcion="Revisión automática en semáforo: identidad, papeles, videos, fotos y rifas",
    routers=[rutas.router],
    permisos=PERMISOS,
    motivos=MOTIVOS,
    parametros=PARAMETROS,
    sembrar_ensayo=_semilla,
    trabajos={"revision_automatica": _revisar, "revision_muestra": _muestra},
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("A2", "GET", _R, "Cómo va hoy la revisión automática"),
        ("A2", "GET", f"{_R}/areas/{{area}}", "Un área"),
        ("A2", "GET", f"{_R}/areas/{{area}}/simulacion", "Probar otro mínimo"),
        ("A2", "POST", f"{_R}/areas/{{area}}/apagado", "Apagar un área"),
        ("A2", "POST", f"{_R}/areas/{{area}}/encendido", "Pedir encender un área"),
        ("A2", "POST", f"{_R}/areas/{{area}}/reintento", "Intentar ahora"),
        ("A2", "GET", f"{_R}/casos", "Lo que revisó"),
        ("A2", "GET", f"{_R}/casos/{{codigo}}", "Un caso con sus razones"),
        ("A2", "GET", f"{_R}/muestra", "La muestra"),
        ("A2", "POST", f"{_R}/muestra/{{codigo}}/respuesta", "Responder la muestra"),
    ],
)
