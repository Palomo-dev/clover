"""Declaración del módulo «social_mensajes» (Social: mensajes).

Alcance: C24–C28, R22–R25, C29, A14 y A15.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md.
"""

from app.core.modulos import Modulo
from app.modulos.social_mensajes import reglas, rutas, rutas_panel

# Fotos de chat, del grupo y capturas de un reporte: JPG, PNG o WEBP de hasta 10 MB (como las del núcleo).
PROPOSITOS = ("adjunto_mensaje", "foto_grupo", "evidencia_reporte")


def _al_iniciar() -> None:
    """Suscripciones a eventos, proveedores, propósitos de archivo, acciones de doble aprobación. Idempotente."""
    from app.core import eventos, proveedores
    from app.modulos.archivos import tipos
    from app.modulos.social_mensajes import (
        canal,
        decisiones,
        entrada_grupos,
        reportes,
        sanciones,
        servicio,
        solicitudes,
    )

    fotos = tipos.LimiteArchivo(frozenset({tipos.JPG, tipos.PNG, tipos.WEBP}), 10 * tipos.MB)
    for proposito in PROPOSITOS:
        tipos.registrar_proposito(proposito, fotos)
    proveedores.registrar("sanciones", sanciones.ProveedorSanciones())
    proveedores.registrar("mensajeria", servicio.ProveedorMensajeria())
    proveedores.registrar("grupos", entrada_grupos.ProveedorGrupos())
    for tipo in ("mensaje", "conversacion", "grupo", "canal"):
        proveedores.registrar_objetivo_reporte(tipo, reportes.ObjetivoConversacion(tipo))
    decisiones.registrar_acciones()
    eventos.suscribir("rifa.estado_cambiado", canal.al_cambiar_estado_rifa)
    eventos.suscribir("sorteo.confirmado", canal.al_confirmar_sorteo)
    eventos.suscribir("sorteo.reprogramado", canal.al_cambiar_la_fecha)
    eventos.suscribir("regalo.entrega_para_mostrar", canal.al_recibirse_un_regalo)
    eventos.suscribir("seguimiento.creado", solicitudes.al_seguir)
    eventos.suscribir("usuario.bloqueado", solicitudes.al_bloquear)


def _sembrar_ensayo(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_mensajes import semilla

    return semilla.ensayo(db)


MODULO = Modulo(
    nombre="social_mensajes",
    descripcion="Social: mensajes, grupos, canal de la rifa, reportes y sanciones",
    routers=[rutas.router, rutas.router_grupos, rutas.router_reportes, rutas_panel.router],
    permisos={r: ["fotos.decidir"] for r in ("superadministrador", "administrador", "operaciones", "moderacion")},
    motivos=reglas.MOTIVOS,
    parametros=reglas.PARAMETROS,
    sembrar_ensayo=_sembrar_ensayo,
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("C24", "GET", "/mensajes/bandeja", "Bandeja con filtros, búsqueda y no leídos"),
        ("C24", "GET", "/mensajes/contador", "No leídos para la barra de pestañas"),
        ("C25", "POST", "/conversaciones", "Abrir un chat uno a uno (con la rifa a la vista)"),
        ("C25", "GET", "/conversaciones/{ident}", "Encabezado, tarjeta de la rifa y si puedes escribir"),
        ("R23", "GET", "/conversaciones/{ident}/comprador", "Quien me escribe, visto por el rifador"),
        ("C25", "GET", "/conversaciones/{ident}/mensajes", "Mensajes con cursor"),
        ("C25", "POST", "/conversaciones/{ident}/mensajes", "Enviar (filtro de contacto y pago)"),
        ("C25", "POST", "/mensajes/revision", "Aviso antes de enviar"),
        ("C25", "POST", "/conversaciones/{ident}/lectura", "Leído"),
        ("C24", "PATCH", "/conversaciones/{ident}/ajustes", "Silenciar, archivar, no leída"),
        ("C25", "GET", "/mensajes/novedades", "Respaldo por consulta del tiempo real"),
        ("C25", "GET", "/mensajes/eventos", "Tiempo real por SSE"),
        ("C25", "WS", "/mensajes/tiempo-real", "Tiempo real por WebSocket"),
        ("C25", "GET", "/mensajes/adjuntos/{referencia}", "Foto de un mensaje"),
        ("C24", "GET", "/mensajes/solicitudes", "Solicitudes de mensaje"),
        ("C24", "POST", "/mensajes/solicitudes/{ident}/aceptacion", "Aceptar la solicitud"),
        ("C24", "POST", "/mensajes/solicitudes/{ident}/rechazo", "Rechazar la solicitud"),
        ("C24", "POST", "/mensajes/solicitudes/{ident}/bloqueo", "Rechazar y bloquear"),
        ("R25", "GET", "/grupos", "Mis grupos"),
        ("C26", "GET", "/grupos/publicos", "Buscar grupos públicos"),
        ("C22", "GET", "/grupos/para-invitar", "Mis grupos para invitar a alguien"),
        ("C26", "GET", "/grupos/{ident}/solicitudes", "Quién pide entrar"),
        ("C26", "POST", "/grupos/{ident}/solicitudes/{persona}/aceptacion", "Aceptar a quien pide entrar"),
        ("C26", "POST", "/grupos/{ident}/solicitudes/{persona}/rechazo", "No aceptar a quien pide entrar"),
        ("C26", "DELETE", "/grupos/{ident}/solicitud", "Retirar mi solicitud"),
        ("C26", "GET", "/grupos/{ident}/invitables", "A quién puedo invitar"),
        ("C26", "GET", "/grupos/{ident}/foto", "Foto del grupo"),
        ("R25", "POST", "/grupos/{ident}/cierre", "Cerrar el grupo"),
        ("C27", "POST", "/grupos", "Crear un grupo"),
        ("C26", "GET", "/grupos/{ident}", "Detalle del grupo"),
        ("C26", "PATCH", "/grupos/{ident}", "Editar el grupo"),
        ("C26", "GET", "/grupos/{ident}/miembros", "Miembros"),
        ("C26", "GET", "/grupos/{ident}/rifas", "Rifas compartidas"),
        ("C26", "POST", "/grupos/{ident}/rifas", "Compartir una rifa"),
        ("C26", "POST", "/grupos/{ident}/invitaciones", "Invitar"),
        ("C26", "GET", "/grupos/invitaciones", "Mis invitaciones"),
        ("C26", "GET", "/grupos/enlace/{codigo}", "Vista previa del enlace"),
        ("C26", "POST", "/grupos/{ident}/union", "Entrar al grupo"),
        ("C26", "POST", "/grupos/{ident}/invitacion/rechazo", "Rechazar la invitación"),
        ("C27", "POST", "/grupos/{ident}/enlace", "Otro enlace"),
        ("R25", "DELETE", "/grupos/{ident}/enlace", "Revocar el enlace"),
        ("C26", "DELETE", "/grupos/{ident}/miembros/{miembro}", "Quitar del grupo"),
        ("C26", "PATCH", "/grupos/{ident}/miembros/{miembro}", "Nombrar administrador"),
        ("C26", "POST", "/grupos/{ident}/salida", "Salir del grupo"),
        ("C28", "GET", "/rifas/{codigo}/canal", "Canal de la rifa"),
        ("R24", "POST", "/rifador/rifas/{codigo}/canal/novedades", "Publicar una novedad"),
        ("R24", "DELETE", "/rifador/rifas/{codigo}/canal/novedades/{mensaje_id}", "Borrar una novedad"),
        ("C29", "GET", "/reportes/motivos", "Motivos para reportar"),
        ("C29", "GET", "/reportes/estado", "Ya reportado"),
        ("C29", "POST", "/reportes", "Reportar"),
        ("C16", "GET", "/cuenta/sanciones", "Mis sanciones"),
        ("C16", "POST", "/cuenta/sanciones/{codigo}/apelacion", "Apelar"),
        ("A14", "GET", "/admin/reportes", "Cola de reportes"),
        ("A14", "GET", "/admin/reportes/{codigo}", "Detalle del reporte"),
        ("A14", "GET", "/admin/reportes/{codigo}/conversacion", "Conversación completa"),
        ("A14", "POST", "/admin/reportes/{codigo}/toma", "Tomar"),
        ("A14", "DELETE", "/admin/reportes/{codigo}/toma", "Soltar"),
        ("A14", "POST", "/admin/reportes/{codigo}/sancion", "Sancionar"),
        ("A14", "POST", "/admin/reportes/{codigo}/descarte", "Descartar"),
        ("A14", "POST", "/admin/reportes/{codigo}/reclamo", "Pasar a Reclamos y fraude"),
        ("A14", "GET", "/admin/fotos", "Fotos por revisar"),
        ("A14", "POST", "/admin/fotos/{codigo}/decision", "Publicar o rechazar una foto"),
        ("A15", "GET", "/admin/sanciones", "Cola de sanciones"),
        ("A15", "GET", "/admin/sanciones/{codigo}", "Detalle de sanción o apelación"),
        ("A15", "POST", "/admin/sanciones/{codigo}/levantamiento", "Levantar"),
        ("A15", "POST", "/admin/sanciones/{codigo}/segunda-aprobacion", "Segunda aprobación"),
        ("A15", "POST", "/admin/sanciones/{codigo}/rechazo", "Rechazar la expulsión pedida"),
        ("A15", "POST", "/admin/apelaciones/{codigo}/confirmacion", "Confirmar la sanción apelada"),
        ("A15", "POST", "/admin/apelaciones/{codigo}/levantamiento", "Levantar la sanción apelada"),
        ("A15", "POST", "/admin/apelaciones/{codigo}/cambio", "Cambiar la sanción apelada"),
    ],
)
