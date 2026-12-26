"""Declaración del módulo «regalos»: el rifador le regala algo a quienes ya le compraron, al azar y con prueba."""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.regalos import comun, entrega, panel, rutas, servicio


def _al_iniciar() -> None:
    from app.core import eventos, proveedores
    from app.modulos.aprobaciones import servicio as aprobaciones
    from app.modulos.archivos import tipos

    proveedores.registrar("regalos", entrega.ImplementacionRegalos())
    proveedores.registrar_freno("regalos", entrega.freno)
    eventos.suscribir("rifa.estado_cambiado", servicio.al_cambiar_rifa)
    prueba = tipos.LimiteArchivo(
        tipos.FOTOS.tipos | tipos.VIDEO.tipos | tipos.DOCUMENTOS.tipos, tipos.VIDEO.tamano_maximo
    )
    tipos.registrar_proposito(entrega.PROPOSITO_PRUEBA, prueba)
    tipos.registrar_proposito(entrega.PROPOSITO_RECLAMO, tipos.FOTOS)
    tipos.registrar_proposito(servicio.PROPOSITO_FOTO, tipos.FOTOS)
    aprobaciones.registrar_accion(
        panel.ACCION_SANCIONAR,
        "regalo_ganador",
        comun.GESTIONAR,
        "sanciones.decidir",
        panel.al_aprobar_sancion,
        panel.validar_sancion,
        lista_motivos="sancionar_regalo",
        titulo="Sancionar a un rifador que no entregó un regalo",
    )


def _semilla(db: Any) -> list[str]:
    import app.main  # noqa: F401  (la semilla usa los servicios reales: necesita eventos y acciones conectados)
    from app.modulos.regalos import semilla

    return semilla.ensayo(db)


def _plan() -> list[tuple[str, str, str, str]]:
    plan = []
    for pantalla, router in (
        ("Prueba del regalo", rutas.publicas),
        ("Regalos (comprador)", rutas.comprador),
        ("Regalos (rifador)", rutas.rifador),
        ("Regalos (panel)", rutas.administracion),
    ):
        for r in router.routes:
            for metodo in sorted(getattr(r, "methods", None) or []):
                plan.append((pantalla, metodo, r.path, getattr(r, "summary", "") or ""))  # type: ignore[attr-defined]
    return plan


MODULO = Modulo(
    nombre="regalos",
    descripcion="Regalos entre quienes ya compraron: lista sellada, número al azar, prueba de entrega y freno",
    routers=[rutas.publicas, rutas.comprador, rutas.rifador, rutas.administracion],
    permisos=comun.PERMISOS,
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    sembrar_ensayo=_semilla,
    trabajos={"elegir_regalos": servicio.trabajo_elegir, "vigilar_regalos": entrega.vigilar},
    al_iniciar=_al_iniciar,
    plan_contrato=_plan(),
)
