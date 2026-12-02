"""Declaración del módulo «dinero_entrega» (Dinero y entrega).

Alcance: A7 (desembolsos, conciliación, devoluciones, contracargos), C12–C14, R16 y A8.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo
from app.modulos.dinero_entrega import comun, rutas, semilla


def _trabajo(nombre: str):  # type: ignore[no-untyped-def]
    def correr(db):  # type: ignore[no-untyped-def]
        from app.modulos.dinero_entrega import desembolsos, entregas

        return {
            "crear_entregas": entregas.trabajo_crear_entregas,
            "vencer_entregas": entregas.trabajo_vencer_entregas,
            "purgar_identidad_ganador": entregas.trabajo_purgar_identidad,
            "sincronizar_desembolsos": desembolsos.sincronizar_todos,
        }[nombre](db)

    return correr


def _plan_contrato() -> list[tuple[str, str, str, str]]:
    """(pantalla, método, ruta, qué hace) para docs/api/ESTADO.md, sacado de las rutas del módulo."""
    import re

    plan = []
    for r in rutas.router.routes:
        resumen = getattr(r, "summary", "") or ""
        m = re.search(r"\(([ACR]\d+)", resumen)
        pantalla = (
            m.group(1)
            if m
            else ("Ensayo" if r.path.startswith("/ensayo") else "Avisos" if r.path.startswith("/dinero") else "A6")
        )
        for metodo in sorted(getattr(r, "methods", []) or []):
            plan.append((pantalla, metodo, r.path, resumen))
    return plan


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""
    from app.core import eventos, proveedores
    from app.modulos.aprobaciones import servicio as aprobaciones
    from app.modulos.archivos import tipos
    from app.modulos.dinero_entrega import desembolsos, devoluciones, entregas, no_vendido

    eventos.suscribir("sorteo.confirmado", no_vendido.al_confirmar_sorteo)
    eventos.suscribir("sorteo.corregido", no_vendido.al_corregir_sorteo)
    eventos.suscribir("rifa.estado_cambiado", devoluciones.al_cambiar_estado_rifa)
    eventos.suscribir("pago.estado_cambiado", devoluciones.al_cambiar_estado_pago)
    proveedores.registrar("entregas", entregas.ImplementacionEntregas())

    # A-13 (RQ-146): los documentos de la entrega van SOLO en PDF; fotos y firmas son imágenes.
    solo_pdf = frozenset({tipos.PDF})
    fotos = frozenset({tipos.JPG, tipos.PNG, tipos.WEBP})
    tipos.registrar_proposito("acta_entrega", tipos.LimiteArchivo(solo_pdf, 10 * tipos.MB))
    tipos.registrar_proposito("declaracion_jurada", tipos.LimiteArchivo(solo_pdf, 10 * tipos.MB, sensible=True))
    tipos.registrar_proposito("foto_entrega", tipos.LimiteArchivo(fotos, 10 * tipos.MB))

    aprobaciones.registrar_accion(
        desembolsos.ACCION_MAYOR,
        "desembolso",
        "finanzas.aprobar",
        "finanzas.aprobar",
        desembolsos.al_aprobar_mayor,
        desembolsos.validar_pedido_mayor,
        desembolsos.separacion_mayor,
        lista_motivos="aprobar_desembolso",
        titulo="Desembolso mayor que el umbral (segunda aprobación)",
    )
    aprobaciones.registrar_accion(
        devoluciones.ACCION,
        "devolucion",
        "finanzas.devolver",
        "finanzas.devolver",
        devoluciones.al_aprobar,
        devoluciones.validar_pedido,
        devoluciones.separacion,
        lista_motivos="devolucion",
        titulo="Devolución de dinero (segunda aprobación)",
    )


MODULO = Modulo(
    nombre="dinero_entrega",
    descripcion="Dinero y entrega",
    routers=[rutas.router],
    # Sin permisos nuevos: conciliar y responder contracargos usan `finanzas.aprobar` (mismos roles; ver INTEGRAR.md).
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    sembrar_ensayo=semilla.ensayo,
    trabajos={
        "dinero_entrega.crear_entregas": _trabajo("crear_entregas"),
        "dinero_entrega.vencer_entregas": _trabajo("vencer_entregas"),
        "dinero_entrega.purgar_identidad_ganador": _trabajo("purgar_identidad_ganador"),
        "dinero_entrega.sincronizar_desembolsos": _trabajo("sincronizar_desembolsos"),
    },
    al_iniciar=_al_iniciar,
    plan_contrato=_plan_contrato(),
)
