"""Declaración del módulo «respaldo»: el respaldo de entrega Clover, que ocupa el puesto de «Entrega respaldada»
mientras no haya póliza de una aseguradora."""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.respaldo import casos, comun, fondo, rutas, servicio


def _al_iniciar() -> None:
    from app.core import eventos, proveedores
    from app.modulos.aprobaciones import servicio as aprobaciones
    from app.modulos.archivos import tipos

    proveedores.registrar("respaldos", servicio.ImplementacionRespaldos())
    proveedores.registrar_freno("respaldo", servicio.freno)
    eventos.suscribir("dinero.rifa_liquidada", fondo.al_liquidar)
    eventos.suscribir("rifa.estado_cambiado", servicio.al_cambiar_rifa)
    for nombre in ("entrega.cerrada", "entrega.prescrita", "sorteo.corregido"):
        eventos.suscribir(nombre, servicio.al_cambiar_entrega)
    tipos.registrar_proposito(casos.PROPOSITO_COTIZACION, tipos.DOCUMENTOS)
    aprobaciones.registrar_accion(
        casos.ACCION_COMPRAR,
        "respaldo_caso",
        comun.APROBAR,
        comun.PAGAR,
        casos.al_aprobar_compra,
        casos.validar_compra,
        lista_motivos="comprar_respaldo",
        titulo="Comprar un premio con el respaldo de entrega",
    )
    aprobaciones.registrar_accion(
        casos.ACCION_TOPE,
        "respaldo",
        comun.GESTIONAR,
        comun.APROBAR,
        casos.al_aprobar_tope,
        casos.validar_tope,
        lista_motivos="tope_respaldo",
        titulo="Respaldar premios por encima del tope",
    )
    aprobaciones.registrar_accion(
        casos.ACCION_ANULAR,
        "respaldo",
        comun.APROBAR,
        comun.APROBAR,
        casos.al_aprobar_anulacion,
        casos.validar_anulacion,
        lista_motivos="anular_respaldo",
        titulo="Anular un respaldo: la rifa se cancela y se devuelve",
    )
    aprobaciones.registrar_accion(
        fondo.ACCION_APORTE,
        "respaldo_fondo",
        comun.PAGAR,
        comun.PAGAR,
        fondo.al_aprobar_aporte,
        fondo.validar_aporte,
        lista_motivos="fondo_respaldo",
        titulo="Aporte de Clover al fondo de respaldo",
    )


def _semilla(db: Any) -> list[str]:
    import app.main  # noqa: F401  (la semilla usa los servicios reales: necesita eventos y acciones conectados)
    from app.modulos.respaldo import semilla

    return semilla.ensayo(db)


def _plan() -> list[tuple[str, str, str, str]]:
    plan = []
    for pantalla, router in (
        ("RC", rutas.publicas),
        ("C12", rutas.comprador),
        ("R11", rutas.rifador),
        ("Respaldos", rutas.panel),
    ):
        for r in router.routes:
            for metodo in sorted(getattr(r, "methods", None) or []):
                plan.append((pantalla, metodo, r.path, getattr(r, "summary", "") or ""))  # type: ignore[attr-defined]
    return plan


MODULO = Modulo(
    nombre="respaldo",
    descripcion="Respaldo de entrega Clover: compromiso del rifador, casos, compra entre dos personas y fondo",
    routers=[rutas.publicas, rutas.comprador, rutas.rifador, rutas.panel],
    permisos=comun.PERMISOS,
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    sembrar_ensayo=_semilla,
    trabajos={"vigilar_respaldos": servicio.vigilar},
    al_iniciar=_al_iniciar,
    plan_contrato=_plan(),
)
