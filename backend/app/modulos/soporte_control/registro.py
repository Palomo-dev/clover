"""Declaración del módulo «soporte_control» (Soporte y control).

Alcance: A9 (reclamos, fraude y bloqueos), C16 (reclamos), R18 (soporte), A11 (escritura de configuración y
permisos) y A12 (fiscalización).

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md. Plan: PLAN.md. Entrega: ENTREGA.md.
"""

from app.core.modulos import Modulo
from app.modulos.soporte_control import declaraciones, rutas_app, rutas_fiscalizacion, rutas_panel


def _al_iniciar() -> None:
    """Acciones de doble aprobación, eventos, propósito de archivo y proveedor. Idempotente."""
    from app.core import eventos, proveedores
    from app.documentos import reportes
    from app.modulos.archivos import tipos
    from app.modulos.auditoria import consultas as bitacora
    from app.modulos.soporte_control import casos, configuracion, contrato, fiscalizacion, reglas, ventas

    configuracion.registrar_acciones()
    ventas.registrar_acciones()
    eventos.suscribir("pago.estado_cambiado", reglas.al_cambiar_pago)
    eventos.suscribir("mensaje.contacto_bloqueado", reglas.al_contacto_bloqueado)
    # social_mensajes publica «mensaje.filtrado» (no «mensaje.contacto_bloqueado»): adaptador de la integradora.
    eventos.suscribir("mensaje.filtrado", reglas.al_mensaje_filtrado)
    eventos.suscribir("acceso.bloqueado", reglas.al_acceso_bloqueado)  # A-07 (Coljuegos RQ-215)
    eventos.suscribir("identidad.decidida", reglas.al_decidir_identidad)
    tipos.registrar_proposito(casos.PROPOSITO_ADJUNTO, tipos.DOCUMENTOS)
    # Interfaz del núcleo (app/core/proveedores.py): acceso la consulta al ingresar y en cada sesión.
    proveedores.registrar("bloqueos_cuenta", contrato.BloqueosCuenta())
    proveedores.registrar("asuntos_abiertos", contrato.AsuntosAbiertos())  # pagos que salen solos (dinero_entrega)
    # `archivos` la consulta cuando la autoridad abre la factura o la póliza de un premio.
    proveedores.registrar("fiscalizacion", fiscalizacion.Documentos())
    # A10: POST /admin/bitacora/exportaciones con formato «pdf» o «xlsx» (pedido 4 de INTEGRAR.md).
    for formato in ("pdf", "xlsx"):
        bitacora.registrar_formato(
            formato, bitacora.FormatoExtra(contrato.exportar_bitacora(formato), reportes.TIPO[formato], formato)
        )


def _trabajo_fraude(db):  # type: ignore[no-untyped-def]
    from app.modulos.soporte_control import reglas

    return reglas.trabajo_evaluar(db)


def _trabajo_programados(db):  # type: ignore[no-untyped-def]
    from app.modulos.soporte_control import configuracion

    return configuracion.trabajo_aplicar_programados(db)


def _sembrar_ensayo(db):  # type: ignore[no-untyped-def]
    from app.modulos.soporte_control import semilla

    return semilla.ensayo(db)


MODULO = Modulo(
    nombre="soporte_control",
    descripcion="Soporte y control: reclamos, fraude, configuración con doble aprobación y fiscalización",
    routers=[rutas_app.router, rutas_panel.router, rutas_fiscalizacion.router],
    permisos=declaraciones.PERMISOS,
    motivos=declaraciones.MOTIVOS,
    parametros=declaraciones.PARAMETROS,
    trabajos={"evaluar_fraude": _trabajo_fraude, "aplicar_cambios_programados": _trabajo_programados},
    sembrar_ensayo=_sembrar_ensayo,
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("C16", "GET", "/cuenta/reclamos/tipos", "Tipos de reclamo y plazo"),
        ("C16", "POST", "/cuenta/reclamos", "Abrir un reclamo"),
        ("C16", "GET", "/cuenta/reclamos", "Mis reclamos"),
        ("C16", "GET", "/cuenta/reclamos/{numero}", "Detalle con respuestas"),
        ("C16", "POST", "/cuenta/reclamos/{numero}/mensajes", "Agregar información"),
        ("C16", "POST", "/cuenta/reclamos/{numero}/cierre", "Cerrar mi reclamo"),
        ("R18", "GET", "/rifador/soporte/tipos", "Tipos de caso y plazo"),
        ("R18", "POST", "/rifador/soporte", "Escribir a soporte"),
        ("R18", "GET", "/rifador/soporte", "Mis casos de soporte"),
        ("R18", "GET", "/rifador/soporte/{numero}", "Detalle con respuestas"),
        ("R18", "POST", "/rifador/soporte/{numero}/mensajes", "Agregar información"),
        ("R18", "POST", "/rifador/soporte/{numero}/cierre", "Cerrar mi caso"),
        ("A9", "GET", "/admin/casos/resumen", "Conteos de la pantalla"),
        ("A9", "GET", "/admin/casos", "Cola por pestaña"),
        ("A9", "GET", "/admin/casos/{codigo}", "Detalle de un caso o una alerta"),
        ("A9", "POST", "/admin/casos", "Abrir un caso desde el panel"),
        ("A9", "POST", "/admin/casos/{codigo}/asignacion", "Tomar o reasignar"),
        ("A9", "POST", "/admin/casos/{codigo}/mensajes", "Responder o nota interna"),
        ("A9", "POST", "/admin/casos/{codigo}/escalamiento", "Escalar con motivo"),
        ("A9", "POST", "/admin/casos/{codigo}/resolucion", "Resolver o cerrar sin acción"),
        ("A9", "POST", "/admin/casos/{codigo}/decision", "Decidir una alerta"),
        ("A9", "POST", "/admin/fraude/evaluaciones", "Correr las reglas de fraude"),
        ("A9", "GET", "/admin/bloqueos", "Cuentas bloqueadas"),
        ("A9", "POST", "/admin/usuarios/{codigo}/bloqueo", "Bloquear una cuenta"),
        ("A9", "POST", "/admin/usuarios/{codigo}/bloqueo/levantamiento", "Levantar un bloqueo"),
        ("A11", "GET", "/admin/configuracion", "Toda la configuración"),
        ("A11", "POST", "/admin/configuracion/cambios", "Pedir un cambio (doble aprobación)"),
        ("A11", "GET", "/admin/configuracion/historial", "Historial de cambios"),
        ("A11", "GET", "/admin/ventas/suspension", "Si las ventas están suspendidas, quién y por qué"),
        ("A11", "POST", "/admin/ventas/suspension", "Suspender todas las ventas"),
        ("A11", "DELETE", "/admin/ventas/suspension", "Pedir que se reanuden (doble aprobación)"),
        ("A12", "GET", "/fiscalizacion/resumen", "Encabezado"),
        ("A12", "GET", "/fiscalizacion/rifas", "Pestaña Rifas"),
        ("A12", "GET", "/fiscalizacion/ventas", "Pestaña Ventas"),
        ("A12", "GET", "/fiscalizacion/resultados", "Pestaña Resultados"),
        ("A12", "GET", "/fiscalizacion/derechos", "Pestaña Derechos"),
        ("A12", "GET", "/fiscalizacion/rifas/{codigo}", "Ficha de una rifa"),
        ("A12", "GET", "/fiscalizacion/rifas/{codigo}/acta.pdf", "Acta del resultado"),
        ("A12", "POST", "/fiscalizacion/exportaciones", "Exportar un reporte (PDF o CSV)"),
        ("A12", "GET", "/fiscalizacion/exportaciones", "Exportaciones hechas"),
    ],
)
