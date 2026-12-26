"""Declaración del módulo «documentos»: los PDF y archivos con la marca, con datos de la base (docs/documentos.md).

No tiene tablas, parámetros ni permisos propios: usa los de cada módulo de donde salen los datos.
"""

import re

from app.core import modulos
from app.core.modulos import Modulo
from app.modulos.documentos import rutas

ROUTERS = [rutas.router]
if "transparencia" in modulos.nombres_activos():
    ROUTERS.append(rutas.pruebas_router)
if "respaldo" in modulos.nombres_activos():
    ROUTERS.append(rutas.respaldo_router)
if "regalos" in modulos.nombres_activos():
    ROUTERS.append(rutas.regalos_router)
if "juego_responsable" in modulos.nombres_activos():
    ROUTERS.append(rutas.control_router)


def _plan_contrato() -> list[tuple[str, str, str, str]]:
    """(pantalla, método, ruta, qué hace) para docs/api/ESTADO.md, sacado de las rutas."""
    plan = []
    for enrutador in ROUTERS:
        for r in enrutador.routes:
            resumen = getattr(r, "summary", "") or ""
            pantalla = re.search(r"\(([ACR]\d+)", resumen)
            plan += [
                (pantalla.group(1) if pantalla else "C2", metodo, r.path, resumen)  # type: ignore[attr-defined]
                for metodo in sorted(getattr(r, "methods", []) or [])
            ]
    return plan


MODULO = Modulo(
    nombre="documentos",
    descripcion="Documentos y descargas con la marca",
    routers=ROUTERS,
    plan_contrato=_plan_contrato(),
)
