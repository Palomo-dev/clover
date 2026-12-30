"""Declaración del módulo «transparencia» (Coljuegos: boletos sellados, sorteo con número aleatorio, transmisión).

Alcance: fases 0 y 1 de docs/coljuegos/PLAN-transparencia.md (mesas TC1–TC5, TR1–TR3, TA1–TA4 de diseno/sorteo/).
Reglas: docs/backend-modulos.md. Plan: PLAN.md. Entrega: ENTREGA.md. Pedidos a la integradora: INTEGRAR.md.
"""

from typing import Any

from app.core.modulos import Modulo
from app.modulos.transparencia import rutas
from app.modulos.transparencia.comun import PARAMETROS

PERMISOS_SORTEO = ["transparencia.ver", "transparencia.sorteo"]
PERMISOS = {
    "superadministrador": [
        "transparencia.ver",
        "transparencia.sorteo",
        "transparencia.transmision",
        "transparencia.sellos",
    ],
    "administrador": ["transparencia.ver", "transparencia.sorteo", "transparencia.transmision", "transparencia.sellos"],
    "operaciones": ["transparencia.ver", "transparencia.sorteo", "transparencia.transmision", "transparencia.sellos"],
    "cumplimiento": PERMISOS_SORTEO,
}


def _al_iniciar() -> None:
    """Suscripciones (emisión, cierre de ventas y cancelación) y reportes de fiscalización. Idempotente."""
    from app.core import eventos, proveedores
    from app.modulos.auditoria import reportes
    from app.modulos.transparencia import adaptadores, autoridad, informes, sellado

    adaptadores.comprobar_produccion()
    if sellado.al_cambiar_pago not in eventos.suscriptores("pago.estado_cambiado"):
        eventos.suscribir("pago.estado_cambiado", sellado.al_cambiar_pago)
    if sellado.al_cambiar_rifa not in eventos.suscriptores("rifa.estado_cambiado"):
        eventos.suscribir("rifa.estado_cambiado", sellado.al_cambiar_rifa)
    eventos.suscribir("configuracion.cambio_aplicado", autoridad.al_cambiar_configuracion)
    eventos.suscribir("sorteo.reprogramado", autoridad.al_cambiar_la_fecha)
    proveedores.registrar("autoridad", autoridad.Autoridad())
    for reporte in informes.REPORTES:
        reportes.registrar(reporte)


def _sellos(db: Any) -> int:
    from app.modulos.transparencia import sellado

    return sellado.trabajo_sellos(db)


def _sorteos(db: Any) -> int:
    from app.modulos.transparencia import sorteo

    return sorteo.ejecutar(db)


def _transmisiones(db: Any) -> int:
    from app.modulos.transparencia import transmision

    return transmision.vigilar(db)


def _semilla_ensayo(db: Any) -> list[str]:
    from app.modulos.transparencia import semilla

    return semilla.ensayo(db)


def _avisos_autoridad(db: Any) -> int:
    from app.modulos.transparencia import autoridad

    return autoridad.enviar_pendientes(db)


MODULO = Modulo(
    nombre="transparencia",
    descripcion="Transparencia: boletos sellados (OpenTimestamps), sorteo con número aleatorio y transmisión en vivo",
    routers=[rutas.publicas, rutas.comprador, rutas.rifador, rutas.panel],
    permisos=PERMISOS,
    parametros=PARAMETROS,
    sembrar_ensayo=_semilla_ensayo,
    trabajos={
        "transparencia_sellos": _sellos,
        "transparencia_sorteos": _sorteos,
        "transparencia_transmisiones": _transmisiones,
        "transparencia_avisos_autoridad": _avisos_autoridad,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("TC1", "GET", "/boletos/{boleto_id}/sello", "Sello público de mi boleto"),
        ("TC1", "GET", "/boletos/{boleto_id}/comprobante.pdf", "PDF de mi boleto con datos de verificación"),
        ("TC1", "GET", "/boletos/{boleto_id}/sello/prueba.ots", "Prueba .ots de mi boleto"),
        ("TC2", "GET", "/verificador/{codigo}/sello", "Verificar por código o QR"),
        ("TC2", "POST", "/verificador/pdf", "Verificar subiendo el PDF"),
        ("TC2", "POST", "/verificador/reportes", "Reportar un archivo que no coincide"),
        ("TC2", "GET", "/verificador/{codigo}/datos.json", "Datos de la huella"),
        ("TC2", "GET", "/verificador/{codigo}/prueba.ots", "Prueba .ots pública"),
        ("TC3", "GET", "/rifas/{codigo}/prueba-sorteo", "Prueba del sorteo y detalles técnicos"),
        ("TC3", "GET", "/rifas/{codigo}/lista-vendidos", "Lista de vendidos sellada"),
        ("TC3", "GET", "/rifas/{codigo}/lista-vendidos.json", "Datos de la lista sellada"),
        ("TC4", "GET", "/rifas/{codigo}/sorteo-en-vivo", "Página pública del sorteo"),
        ("TC4", "POST", "/rifas/{codigo}/sorteo-en-vivo/presencia", "El reproductor sigue abierto"),
        ("TA2", "POST", "/transmisiones/avisos/mux", "Avisos firmados de las señales de video"),
        ("TR1", "GET", "/rifador/rifas/{codigo}/tipo-sorteo", "Opciones de tipo de sorteo"),
        ("TR1", "PUT", "/rifador/rifas/{codigo}/tipo-sorteo", "Elegir tipo de sorteo"),
        ("TR2", "GET", "/rifador/rifas/{codigo}/dia-sorteo", "Día del sorteo"),
        ("TR2", "POST", "/rifador/rifas/{codigo}/reprogramaciones", "Pedir reprogramación"),
        ("TR3", "GET", "/rifador/rifas/{codigo}/sellos", "Sello de mis boletos"),
        ("TR3", "GET", "/rifador/rifas/{codigo}/sellos.csv", "Reporte de sellos"),
        ("TA1", "GET", "/admin/transparencia/sorteos", "Sorteos con número aleatorio"),
        ("TA1", "GET", "/admin/transparencia/avisos-autoridad", "Avisos a la autoridad, enviados y pendientes"),
        ("TA1", "GET", "/admin/transparencia/sorteos/{codigo}", "Conducir el sorteo"),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/armado", "Persona 1 arma"),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/confirmacion", "Persona 2 confirma"),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/decisiones", "Proponer decisión"),
        (
            "TA1",
            "POST",
            "/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/aprobacion",
            "Aprobar decisión",
        ),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/decisiones/{decision_id}/rechazo", "Rechazar decisión"),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/acta/firmas", "Firmar el acta"),
        ("TA1", "POST", "/admin/transparencia/sorteos/{codigo}/reprogramaciones", "Registrar reprogramación"),
        (
            "TA1",
            "POST",
            "/admin/transparencia/sorteos/{codigo}/reprogramaciones/{reprogramacion_id}/aprobacion",
            "Confirmarla",
        ),
        ("TA2", "GET", "/admin/transparencia/transmisiones/{codigo}", "Transmisión"),
        ("TA2", "PUT", "/admin/transparencia/transmisiones/{codigo}/prueba", "Prueba en el canal alterno"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/senales", "Crear las señales de video"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/claves", "Servidor y clave de cada señal"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/inicio", "Salir al aire"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/senal", "Cambiar de señal"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/aviso", "Aviso en pantalla"),
        ("TA2", "POST", "/admin/transparencia/transmisiones/{codigo}/fin", "Terminar y guardar la grabación"),
        ("TA3", "GET", "/admin/transparencia/lotes", "Cola de sellado"),
        ("TA3", "GET", "/admin/transparencia/lotes/{codigo}", "Detalle del lote"),
        ("TA3", "POST", "/admin/transparencia/lotes/{codigo}/reintento", "Reintentar"),
        ("TA3", "POST", "/admin/transparencia/lotes/{codigo}/revision", "Marcar para revisión"),
        ("TA4", "GET", "/admin/transparencia/autoridad/sorteos/{codigo}/comprobacion", "Comprobar un sorteo"),
        ("TA4", "GET", "/admin/transparencia/autoridad/boletos", "Boletos sellados"),
        ("TA4", "GET", "/admin/transparencia/autoridad/boletos/{codigo}", "Registro §15.2.11 y comprobación"),
        ("TA4", "GET", "/admin/transparencia/autoridad/boletos-blockchain.csv", "Exportar §15.2.11"),
        ("TA4", "GET", "/admin/transparencia/autoridad/transmisiones", "Transmisiones"),
        ("TA4", "GET", "/admin/transparencia/autoridad/transmisiones/{codigo}", "Reporte de transmisión"),
        ("TA", "POST", "/admin/transparencia/ensayo/simular", "Solo ensayo: provocar fallas"),
    ],
)
