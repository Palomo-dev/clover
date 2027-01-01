"""Declaración del módulo «en_vivo»: el rifador muestra su premio en vivo, responde y le compran sin salir del video."""

from app.core.modulos import Modulo
from app.modulos.en_vivo import comun, rutas, trabajos


def _al_iniciar() -> None:
    from app.modulos.en_vivo import anuncios

    anuncios.registrar()


def _plan() -> list[tuple[str, str, str, str]]:
    plan = []
    for pantalla, router in (
        ("En vivo", rutas.publicas),
        ("En vivo", rutas.comprador),
        ("En vivo (rifador)", rutas.rifador),
        ("En vivo (panel)", rutas.panel),
    ):
        for r in router.routes:
            for metodo in sorted(getattr(r, "methods", None) or []):
                plan.append((pantalla, metodo, r.path, getattr(r, "summary", "") or ""))  # type: ignore[attr-defined]
    return plan


MODULO = Modulo(
    nombre="en_vivo",
    descripcion="El rifador en vivo con su premio: cámara, comentarios, compra y control desde el panel",
    routers=[rutas.publicas, rutas.comprador, rutas.rifador, rutas.panel],
    de_primeras=[rutas.publicas, rutas.comprador],
    permisos=comun.PERMISOS,
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    trabajos={
        "vigilar_en_vivos": trabajos.vigilar,
        "guardar_en_vivos": trabajos.guardar_grabaciones,
        "pulsos_en_vivo": trabajos.pulsos,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=_plan(),
)
