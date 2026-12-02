"""Declaración del módulo «piloto» (piloto cerrado con correos reales y sin dinero real).

Alcance: lista de invitados, autorización de datos, política de envío de correos (invitados, consentimiento,
tope diario, registro sin códigos), avisos por correo (boleto emitido, resultado, ganador) y comprobación de
arranque para internet. Reglas: docs/backend-modulos.md. Pedidos: infra/PEDIDOS.md (y INTEGRAR.md).
"""

from app.core.modulos import Modulo
from app.modulos.piloto import rutas


def _al_iniciar() -> None:
    from app.core import eventos
    from app.modulos.acceso import notificador_correo
    from app.modulos.piloto import configuracion, servicio

    configuracion.verificar_arranque()  # en internet, no arranca con secretos de ejemplo ni CORS abierto
    notificador_correo.registrar_politica(servicio.PoliticaPiloto())
    eventos.suscribir("pago.estado_cambiado", servicio.al_cambiar_pago)
    eventos.suscribir("sorteo.confirmado", servicio.al_confirmar_sorteo)


def _enviar_correos(db):  # type: ignore[no-untyped-def]
    from app.modulos.piloto import servicio

    return servicio.enviar_pendientes(db)


MODULO = Modulo(
    nombre="piloto",
    descripcion="Piloto cerrado: invitados, autorización de datos, correo real con tope diario y avisos.",
    routers=[rutas.router],
    permisos={
        "superadministrador": ["piloto.ver", "piloto.invitar"],
        "administrador": ["piloto.ver", "piloto.invitar"],
        "operaciones": ["piloto.ver", "piloto.invitar"],
        "cumplimiento": ["piloto.ver"],
        "fiscalizacion": ["piloto.ver"],
        "fiscalizador": ["piloto.ver"],
    },
    parametros=[
        {
            "clave": "piloto_tope_correos_dia",
            "valor": 90,
            "unidad": "correos",
            "fuente": "supuesto",
            "referencia": "Plan gratis de Resend: 100 correos al día y 3.000 al mes (verificar el plan contratado)",
            "descripcion": "Máximo de correos que el piloto envía en un día de Bogotá; al llegar, no salen códigos.",
        },
        {
            "clave": "piloto_reserva_codigos",
            "valor": 15,
            "unidad": "correos",
            "fuente": "supuesto",
            "referencia": "Decisión del piloto",
            "descripcion": "Parte del tope que se guarda para códigos de ingreso: los avisos se frenan antes.",
        },
        {
            "clave": "piloto_intentos_aviso",
            "valor": 5,
            "unidad": "intentos",
            "fuente": "supuesto",
            "referencia": "Decisión del piloto",
            "descripcion": "Intentos de un aviso por correo antes de darlo por fallido (espera 2, 4, 8, 16 min).",
        },
    ],
    trabajos={"enviar_correos": _enviar_correos},
    al_iniciar=_al_iniciar,
    plan_contrato=[
        ("Piloto", "GET", "/piloto/consentimiento", "Texto vigente de la autorización (borrador)"),
        ("Piloto", "POST", "/piloto/consentimientos", "Aceptar la autorización antes de pedir el código"),
        ("Piloto", "GET", "/cuenta/consentimientos", "Mis autorizaciones"),
        ("Piloto", "POST", "/cuenta/consentimientos/retiro", "Retirar mi autorización"),
        ("A11", "GET", "/admin/piloto/invitados", "Invitados del piloto"),
        ("A11", "POST", "/admin/piloto/invitados", "Invitar"),
        ("A11", "POST", "/admin/piloto/invitados/retiro", "Retirar del piloto"),
        ("A11", "GET", "/admin/piloto/envios", "Correos de hoy frente al tope"),
        ("A11", "POST", "/admin/piloto/consentimientos/consulta", "Autorizaciones de un correo"),
    ],
)
