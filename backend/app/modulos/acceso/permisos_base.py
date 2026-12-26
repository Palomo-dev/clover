"""Matriz de permisos por rol del panel (A11), igual a `apps/panel/src/reglas/permisos.ts`.

La migración 0003 la siembra en la tabla `permisos_rol`; el servidor decide con esa tabla, no con este
archivo, para que la matriz se pueda editar desde A11 más adelante (con doble aprobación).

Roles de la primera ronda: «administrador» tiene los permisos de superadministrador (y el reloj de
ensayo); «fiscalizador» es el mismo rol que «fiscalizacion».
"""

VER_COLAS = [
    "tablero.ver",
    "perfiles.ver",
    "rifas.ver",
    "autorizaciones.ver",
    "sorteos.ver",
    "finanzas.ver",
    "entregas.ver",
    "reclamos.ver",
    "videos.ver",
    "reportes.ver",
    "sanciones.ver",
    "asistente.ver",
    "bitacora.ver",
    "configuracion.ver",
]
OPERAR_RIFAS = [
    "perfiles.decidir",
    "perfiles.ver_documento",
    "rifas.decidir",
    "rifas.reabrir",
    "autorizaciones.tramitar",
]
RESOLVER_CASOS = ["reclamos.resolver", "reclamos.bloquear"]
MODERAR = ["videos.decidir", "reportes.sancionar", "asistente.corregir"]
SANCIONAR = ["reportes.sancionar", "sanciones.decidir", "sanciones.expulsar"]


def _unicos(*listas: list[str]) -> list[str]:
    vistos: list[str] = []
    for lista in listas:
        for p in lista:
            if p not in vistos:
                vistos.append(p)
    return vistos


PERMISOS_POR_ROL: dict[str, list[str]] = {
    "operaciones": _unicos(
        VER_COLAS,
        OPERAR_RIFAS,
        RESOLVER_CASOS,
        ["sorteos.capturar", "sorteos.confirmar", "sorteos.corregir", "entregas.cerrar", "finanzas.pedir"],
        MODERAR,
        SANCIONAR,
        ["ensayo.reloj"],
    ),
    "finanzas": [
        "tablero.ver",
        "finanzas.ver",
        "finanzas.pedir",
        "finanzas.aprobar",
        "finanzas.devolver",
        "cuentas.confirmar",
        "entregas.ver",
        "reclamos.ver",
        "bitacora.ver",
        "bitacora.exportar",
        "configuracion.ver",
        "configuracion.proponer",
    ],
    "moderacion": _unicos(
        [
            "tablero.ver",
            "videos.ver",
            "reportes.ver",
            "sanciones.ver",
            "asistente.ver",
            "reclamos.ver",
            "bitacora.ver",
            "configuracion.ver",
        ],
        MODERAR,
        SANCIONAR,
    ),
    "cumplimiento": _unicos(
        VER_COLAS,
        OPERAR_RIFAS,
        RESOLVER_CASOS,
        [
            "sorteos.capturar",
            "sorteos.corregir",
            "finanzas.devolver",
            "bitacora.exportar",
            "configuracion.proponer",
            "fiscalizacion.ver",
        ],
        SANCIONAR,
    ),
    "superadministrador": _unicos(
        VER_COLAS,
        OPERAR_RIFAS,
        RESOLVER_CASOS,
        ["sorteos.capturar", "sorteos.confirmar", "sorteos.corregir", "entregas.cerrar"],
        ["finanzas.pedir", "finanzas.aprobar", "finanzas.devolver", "cuentas.confirmar"],
        MODERAR,
        SANCIONAR,
        [
            "bitacora.exportar",
            "configuracion.proponer",
            "configuracion.editar",
            "configuracion.aprobar",
            "fiscalizacion.ver",
            "ensayo.reloj",
            # Herramientas de ensayo cuando la API está en internet (pedido N1 del piloto).
            "ensayo.herramientas",
        ],
    ),
    "fiscalizacion": ["fiscalizacion.ver", "fiscalizacion.exportar"],
}
PERMISOS_POR_ROL["administrador"] = list(PERMISOS_POR_ROL["superadministrador"])
PERMISOS_POR_ROL["fiscalizador"] = list(PERMISOS_POR_ROL["fiscalizacion"])

FILAS_PERMISOS = [{"rol": rol, "permiso": p} for rol, permisos in PERMISOS_POR_ROL.items() for p in permisos]
