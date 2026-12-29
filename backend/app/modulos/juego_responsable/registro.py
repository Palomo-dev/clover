"""Declaración del módulo «juego_responsable»: límites de gasto, pausas y autoexclusión («Tu control»)."""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.juego_responsable import comun, rutas, servicio, trabajos


def _al_iniciar() -> None:
    from app.core import eventos, proveedores

    proveedores.registrar("juego_responsable", servicio.Implementacion())
    eventos.suscribir("pago.estado_cambiado", servicio.al_cambiar_pago)


def _semilla(db: Any) -> list[str]:
    import app.main  # noqa: F401  (la semilla usa los servicios reales: necesita eventos y acciones conectados)
    from app.modulos.juego_responsable import semilla

    return semilla.ensayo(db)


def _plan() -> list[tuple[str, str, str, str]]:
    plan = []
    for pantalla, router in (("Tu control", rutas.comprador), ("Juego responsable (panel)", rutas.administracion)):
        for r in router.routes:
            for metodo in sorted(getattr(r, "methods", None) or []):
                plan.append((pantalla, metodo, r.path, getattr(r, "summary", "") or ""))  # type: ignore[attr-defined]
    return plan


MODULO = Modulo(
    nombre="juego_responsable",
    descripcion="Límites de gasto, pausas y autoexclusión que nadie puede acortar",
    routers=[rutas.comprador, rutas.administracion],
    permisos=comun.PERMISOS,
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    sembrar_ensayo=_semilla,
    trabajos={
        "terminar_pausas": trabajos.terminar_pausas,
        "preguntar_cambios": trabajos.preguntar_cambios,
        "cumplir_plazos": trabajos.cumplir_plazos,
        "buscar_cobros_tarde": trabajos.buscar_cobros_tarde,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=_plan(),
)
