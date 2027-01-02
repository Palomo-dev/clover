"""Declaración del módulo «social_contenido» (Social: contenido).

Alcance: C17, C18, R20, R21, A13, C19, C21–C23, C20 y R26.

Todo lo que el módulo aporta se declara aquí; nadie edita main.py, app/modelos.py ni el arnés de pruebas.
Reglas: docs/backend-modulos.md. Pedidos a la integradora: INTEGRAR.md. Plan: PLAN.md. Entrega: ENTREGA.md.
"""

from app.core.modulos import Modulo
from app.modulos.social_contenido import rutas_gustos, rutas_panel, rutas_publicas, rutas_rifador
from app.modulos.social_contenido.comun import PARAMETROS
from app.modulos.social_contenido.motivos import MOTIVOS


def _al_iniciar() -> None:
    """Suscripciones, proveedores (`relaciones`, `preguntas`), objetivos de reporte y propósitos. Idempotente."""
    from app.core import eventos, proveedores
    from app.modulos.archivos import tipos
    from app.modulos.social_contenido import (
        adaptador_video,
        gustos,
        objetivos,
        orden_panel,
        preguntas,
        relaciones,
        videos,
    )

    tipos.registrar_proposito(adaptador_video.PROPOSITO_VIDEO, adaptador_video.LIMITE_VIDEO)
    tipos.registrar_proposito(adaptador_video.PROPOSITO_PORTADA, adaptador_video.LIMITE_PORTADA)
    proveedores.registrar("relaciones", relaciones.RelacionesClover())
    proveedores.registrar("preguntas", preguntas.PreguntasClover())  # interfaz agregada al integrar (pedidos 2 y 4)
    proveedores.registrar_objetivo_reporte("video", objetivos.ObjetivoVideo())
    proveedores.registrar_objetivo_reporte("pregunta", objetivos.ObjetivoPregunta())
    proveedores.registrar_objetivo_reporte("perfil", objetivos.ObjetivoPerfil())
    eventos.suscribir("rifa.estado_cambiado", videos.al_cambiar_estado_rifa)
    eventos.suscribir("usuario.cuenta_actualizada", relaciones.al_actualizar_cuenta)
    eventos.suscribir("pregunta.creada", gustos.al_preguntar)
    eventos.suscribir("pago.estado_cambiado", gustos.al_pagar)
    eventos.suscribir("reserva.creada", gustos.al_reservar)
    eventos.suscribir("rifa.abierta", gustos.al_abrir_rifa)
    eventos.suscribir("usuario.cuenta_eliminada", gustos.al_eliminar_cuenta)
    orden_panel.registrar()


def _trabajo_retirar(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import videos

    return videos.retirar_videos_sin_venta(db)


def _trabajo_gustos(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import gustos

    return gustos.aprender(db)


def _trabajo_red(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import red_gustos

    return red_gustos.entrenar_de_noche(db)


def _trabajo_correcciones(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import correcciones

    return correcciones.aprender_de_noche(db)


def _trabajo_prueba(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import prueba_orden

    return prueba_orden.cerrar(db)


def _trabajo_pulso(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import gustos

    return gustos.tomar_pulso(db)


def _trabajo_reconocer(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import reconocimiento

    return reconocimiento.reconocer_pendientes(db)


def _trabajo_declarar(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import contenido

    return contenido.declarar_pendientes(db)


def _trabajo_convertir(db):  # type: ignore[no-untyped-def]
    from app.modulos.rifas import video_premio
    from app.modulos.social_contenido import videos

    return videos.convertir_pendientes(db) + video_premio.convertir_pendientes(db)


def _trabajo_contenido(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import contenido

    return contenido.reconocer_videos(db)


_PERMISOS_DESCUBRIR = ["descubrir.ver", "descubrir.proponer", "descubrir.aprobar"]


def _semilla_ensayo(db):  # type: ignore[no-untyped-def]
    from app.modulos.social_contenido import semilla

    return semilla.ensayo(db)


MODULO = Modulo(
    nombre="social_contenido",
    descripcion="Social: contenido (videos, Descubrir, perfiles, seguidores, privacidad, bloqueos y preguntas)",
    routers=[rutas_publicas.router, rutas_gustos.router, rutas_rifador.router, rutas_panel.router, rutas_gustos.panel],
    permisos={
        "superadministrador": _PERMISOS_DESCUBRIR,
        "administrador": _PERMISOS_DESCUBRIR,
        "operaciones": _PERMISOS_DESCUBRIR,
        "moderacion": ["descubrir.ver"],
        "cumplimiento": ["descubrir.ver"],
    },
    motivos=MOTIVOS,
    parametros=PARAMETROS,
    sembrar_ensayo=_semilla_ensayo,
    trabajos={
        "retirar_videos_sin_venta": _trabajo_retirar,
        "aprender_gustos": _trabajo_gustos,
        "entrenar_red_de_gustos": _trabajo_red,
        "aprender_de_correcciones": _trabajo_correcciones,
        "pulso_de_rifas": _trabajo_pulso,
        "cerrar_prueba_de_orden": _trabajo_prueba,
        "reconocer_premios": _trabajo_reconocer,
        "leer_productos": _trabajo_declarar,
        "convertir_videos": _trabajo_convertir,
        "reconocer_contenido": _trabajo_contenido,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("C17", "GET", "/descubrir", "Feed de videos «Para ti» o «Siguiendo», por cursor"),
        ("C17", "GET", "/videos/{codigo}", "Un video público"),
        ("C17", "GET", "/videos/{codigo}/contenido", "Archivo del video (Range)"),
        ("C17", "GET", "/videos/{codigo}/portada", "Portada del video"),
        ("C17", "POST", "/videos/{codigo}/vistas", "Vista idempotente"),
        ("C17", "POST", "/videos/vistas", "Varias vistas en una petición"),
        ("C17", "PUT", "/videos/{codigo}/guardado", "Guardar"),
        ("C17", "DELETE", "/videos/{codigo}/guardado", "Quitar de guardados"),
        ("C17", "POST", "/videos/{codigo}/compartidos", "Compartir"),
        ("C17", "PUT", "/videos/{codigo}/no-me-interesa", "No me interesa"),
        ("C17", "GET", "/cuenta/guardados", "Mis guardados"),
        ("C18", "GET", "/descubrir/intereses", "Opciones de intereses (se guardan con PATCH /usuarios/yo)"),
        ("C17", "GET", "/videos/{codigo}/por-que", "Por qué veo esto"),
        ("C18", "GET", "/cuenta/gustos", "Lo que te gusta"),
        ("C18", "PATCH", "/cuenta/gustos", "Aprender de lo que hago y qué más me muestran"),
        ("C18", "DELETE", "/cuenta/gustos", "Borrar lo aprendido"),
        ("C18", "PUT", "/cuenta/gustos/categorias/{categoria}", "Mostrarme más, menos o nunca"),
        ("C18", "DELETE", "/cuenta/gustos/detalles/{tipo}/{codigo}", "Quitar un producto o una marca aprendidos"),
        ("C17", "POST", "/cuenta/gustos/propuestas/{categoria}", "Contestar si quiere ver más de un tema"),
        ("C19", "GET", "/rifadores/{codigo}/perfil", "Perfil del rifador"),
        ("C19", "GET", "/rifadores/{codigo}/rifas", "Rifas activas o pasadas"),
        ("C19", "GET", "/rifadores/{codigo}/videos", "Videos del rifador"),
        ("C19", "GET", "/rifadores/{codigo}/entregas", "Premios entregados"),
        ("C19", "PUT", "/seguimientos/{codigo}", "Seguir"),
        ("C19", "DELETE", "/seguimientos/{codigo}", "Dejar de seguir"),
        ("C20", "GET", "/rifas/{codigo}/preguntas", "Preguntas públicas"),
        ("C20", "POST", "/rifas/{codigo}/preguntas", "Preguntar"),
        ("C21", "GET", "/cuenta/perfil-social", "Mi perfil"),
        ("C21", "PATCH", "/cuenta/perfil-social", "Editar alias y foto"),
        ("C21", "GET", "/cuenta/perfil-social/vista-publica", "Ver cómo te ven"),
        ("C21", "GET", "/usuarios/{codigo}/seguidores", "Seguidores (solo el dueño)"),
        ("C21", "GET", "/usuarios/{codigo}/seguidos", "Seguidos (si lo muestra)"),
        ("C21", "GET", "/perfiles/{codigo}/foto", "Foto de perfil"),
        ("C22", "GET", "/compradores/{alias}", "Perfil de otro comprador"),
        ("C19", "GET", "/rifas/{codigo}/portada", "Primera foto del premio, sin sesión"),
        ("C3", "GET", "/rifas/{codigo}/fotos/{n}", "Cada foto de la rifa, sin sesión"),
        ("C2", "GET", "/rifas/{codigo}/video", "El video del premio, sin sesión (Range)"),
        ("C2", "GET", "/rifas/{codigo}/video/portada", "Portada del video del premio, sin sesión"),
        ("C3", "GET", "/rifas/{codigo}/premios/{orden}/fotos/{n}", "Cada foto de un premio del combo, sin sesión"),
        ("C21", "GET", "/cuenta/amigos", "Mis amigos"),
        ("C22", "GET", "/comunidad", "Tu gente en Clover"),
        ("C22", "GET", "/comunidad/busqueda", "Buscar un alias o un grupo"),
        ("C23", "GET", "/cuenta/privacidad", "Mi privacidad"),
        ("C23", "PUT", "/cuenta/privacidad", "Guardar privacidad"),
        ("C23", "GET", "/cuenta/bloqueos", "Bloqueados"),
        ("C23", "PUT", "/bloqueos/{codigo}", "Bloquear"),
        ("C23", "DELETE", "/bloqueos/{codigo}", "Desbloquear"),
        ("R20", "GET", "/rifador/videos/reglas", "Reglas, límites y rifas en venta"),
        ("R20", "POST", "/rifador/videos/revision-previa", "Revisión previa automática"),
        ("R20", "POST", "/rifador/videos", "Enviar a revisión"),
        ("R21", "GET", "/rifador/videos", "Mis videos"),
        ("R21", "GET", "/rifador/videos/{codigo}", "Detalle de mi video"),
        ("R21", "POST", "/rifador/videos/{codigo}/retiro", "Retirar o cancelar envío"),
        ("R26", "GET", "/rifador/preguntas", "Preguntas de mis rifas"),
        ("R26", "PUT", "/rifador/preguntas/{codigo}/respuesta", "Responder o editar"),
        ("R26", "POST", "/rifador/preguntas/{codigo}/ocultamiento", "Ocultar una pregunta"),
        ("R26", "DELETE", "/rifador/preguntas/{codigo}/ocultamiento", "Deshacer: volver a mostrarla"),
        ("A13", "GET", "/admin/personas/{codigo}/foto", "Foto de perfil de una persona"),
        ("A4", "GET", "/admin/rifas/{codigo}/portada", "Portada de una rifa, para el equipo"),
        ("A13", "GET", "/admin/videos", "Cola de moderación"),
        ("A13", "GET", "/admin/videos/{codigo}", "Detalle"),
        ("A13", "POST", "/admin/videos/{codigo}/toma", "Tomar"),
        ("A13", "DELETE", "/admin/videos/{codigo}/toma", "Soltar"),
        ("A13", "POST", "/admin/videos/{codigo}/aprobacion", "Aprobar y publicar"),
        ("A13", "POST", "/admin/videos/{codigo}/aprobacion/deshacer", "Deshacer la aprobación"),
        ("A13", "POST", "/admin/videos/{codigo}/rechazo", "Rechazar con motivo"),
        ("A13", "POST", "/admin/videos/{codigo}/retiro", "Retirar por moderación"),
        ("A13", "GET", "/admin/descubrir", "Cómo ordena Descubrir"),
        ("A13", "POST", "/admin/descubrir/pesos", "Pedir el cambio de los pesos"),
        ("A13", "POST", "/admin/descubrir/prueba", "Pedir que se prueben otros pesos con una parte"),
        ("A13", "POST", "/admin/descubrir/aprendido", "Pedir que se pruebe lo aprendido de todos con una parte"),
        ("A13", "POST", "/admin/descubrir/prueba/fin", "Terminar la prueba en curso"),
        ("A13", "POST", "/admin/descubrir/ejemplo", "Lo que vería una persona de ejemplo"),
        ("A13", "GET", "/admin/videos/{codigo}/premios", "Premios que salen en el video"),
        ("A13", "PUT", "/admin/videos/{codigo}/premios", "Confirmar o corregir los premios"),
        ("A13", "GET", "/admin/rifas/{codigo}/territorio", "Territorio autorizado"),
        ("A13", "PUT", "/admin/rifas/{codigo}/territorio", "Registrar territorio"),
        ("A14", "POST", "/admin/preguntas/{codigo}/ocultamiento", "Ocultar pregunta"),
        ("A14", "DELETE", "/admin/preguntas/{codigo}/ocultamiento", "Mostrar pregunta"),
    ],
)
