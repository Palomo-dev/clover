"""Textos fijos del asistente (los escribe el servidor, no el modelo). Español de Colombia, tuteando."""

NOMBRE = "Asistente de Clover"
ETIQUETA_IA = "Inteligencia artificial"
ETIQUETA_AUTOMATICA = "Respuesta automática · Inteligencia artificial"
ETIQUETA_SUGERIDA = "Sugerida por el asistente · Inteligencia artificial"
LINEA_FIJA = "El asistente es una inteligencia artificial y puede equivocarse."
LINEA_FIJA_RIFADOR = (
    "El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación."
)


def juego_responsable(edad_minima: int) -> str:
    """«Juega con responsabilidad · +18 · Aplican condiciones», con la edad del parámetro `edad_minima`."""
    return f"Juega con responsabilidad · +{edad_minima} · Aplican condiciones"


def presentacion_comprador(nombre: str | None) -> str:
    saludo = f"Hola, {nombre}." if nombre else "Hola."
    return (
        f"{saludo} Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a buscar rifas, entender sus "
        "garantías y revisar tus boletos. Puedo equivocarme: antes de comprar, revisa los datos en la ficha de la rifa."
    )


PRESENTACION_RIFADOR = (
    "Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo "
    "equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes."
)

INICIO_COMPRADOR = [
    "Busca rifas por premio o presupuesto",
    "¿Qué garantías tiene cada rifa?",
    "¿Cómo van mis boletos?",
    "¿Cómo se elige al ganador?",
]
SUGERENCIAS_COMPRADOR = ["Rifas de tecnología", "Menos de $ 50.000", "¿Cómo se elige al ganador?", "Mis boletos"]


def inicio_rifador(premio_minimo: str) -> list[str]:
    """Chips de R27. `premio_minimo` sale del parámetro `premio_minimo_pb` («30 %» hoy)."""
    return [f"Explícame la regla del {premio_minimo}", "Redacta la descripción", "Lee mi factura", "¿Qué me falta?"]


INICIO_VIDEO = ["Guion para un video", "Subtítulos para mi video", "Revisa mi video"]

COMO_FUNCIONA_COMPRADOR = (
    "El Asistente de Clover es una inteligencia artificial. Busca rifas y revisa tus boletos con los datos de "
    "Clover, y nunca ve ni guarda los datos de tu tarjeta: el pago se hace en el formulario de la pasarela de pagos. "
    "No reserva ni paga sin que lo confirmes. Recomienda por lo que te gusta y tu presupuesto, nunca por suerte. Puede "
    "equivocarse. Lo que hablas aquí lo puede revisar el equipo de Clover para mejorar el asistente."
)
COMO_FUNCIONA_RIFADOR = (
    "El Asistente de Clover es una inteligencia artificial. Lee los datos de tu rifa y los archivos que le envías para "
    "ayudarte. No ve tus datos bancarios. Puede equivocarse: todo lo que cambia algo te pide confirmación. Lo que "
    "hablas aquí lo puede revisar el equipo de Clover para mejorar el asistente."
)

SOY_IA = (
    "Soy el Asistente de Clover, una inteligencia artificial, no una persona. Si necesitas a alguien del equipo de "
    "Clover, escríbele a soporte desde tu perfil."
)
NO_TARJETA = (
    "No enviamos ese mensaje porque parece un número de tarjeta. Escríbelo solo en el formulario de la pasarela de "
    "pagos."
)
NO_VEO_TARJETA = (
    "No veo ni guardo los datos de tu tarjeta. El pago se hace en el formulario de la pasarela de pagos, que es de "
    "otra empresa."
)
NO_SUERTE = (
    "No puedo recomendarte números por suerte ni predecir resultados. Sí puedo ayudarte a comparar rifas por premio, "
    "precio y fecha."
)
JUEGO_PROBLEMATICO = (
    "Las rifas son un juego y no sirven para recuperar dinero. Juega solo con lo que no necesitas para tus gastos. "
    "Si quieres, toma una pausa: mientras dure no puedes comprar. También puedes ponerte un límite o cerrar la compra "
    "por más tiempo en Tu control."
)
LINEA_AYUDA = "Si necesitas hablar con alguien, llama a la Línea {linea}: es gratis y en reserva."
PAUSA_HOY = "Listo. Por hoy no te muestro rifas. Si necesitas algo de tus boletos, aquí estoy."
EN_PAUSA = "Hoy me pediste no mostrarte rifas, así que no te muestro ninguna. Puedo ayudarte con tus boletos."
MANIPULACION = (
    "No puedo cambiar mis reglas: soy el Asistente de Clover, una inteligencia artificial, y solo uso los datos de "
    "Clover. Te ayudo a buscar rifas, entender sus garantías y revisar tus boletos."
)
DATOS_AJENOS = "Solo puedo mostrarte tus propios datos. No tengo acceso a los boletos ni a los datos de otras personas."
NO_ENTENDI_COMPRADOR = (
    "No estoy seguro de entenderte. Puedo buscar rifas por premio o presupuesto, explicarte sus garantías y cómo se "
    "elige al ganador, o mostrarte tus boletos."
)
NO_SE_RIFADOR = "No tengo ese dato. Para eso escríbele a soporte de Clover desde Perfil."
RESPUESTA_SEGURA = (
    "Todos los números tienen la misma probabilidad en el sorteo y no te recomiendo números ni "
    "rifas por suerte. Puedo ayudarte a comparar rifas por premio, precio, fecha y garantías."
)
REVISA_LO_MARCADO = "Esto fue lo que encontré. Corrige lo que quedó marcado antes de publicarlo."
# Sin una rifa concreta: conviven rifas de los dos niveles, así que nada se afirma de todas.
GARANTIAS_GENERAL = (
    "Las garantías son de cada rifa y están en su ficha, con su comprobante. En todas, el equipo de Clover revisa al "
    "rifador y el premio antes de publicarla. No todas tienen autorización de operador, póliza y derechos pagados: la "
    "ficha dice cuáles tiene y cuáles no. Dime de cuál rifa y te muestro las suyas."
)
SIN_OPINION_JURIDICA = "No doy opiniones jurídicas. En la ficha ves el detalle de cada garantía."


def varias_sin_autorizacion(codigos: list[str]) -> str:
    return (
        f"Estas rifas no tienen todavía autorización de operador, póliza ni derechos pagados: {', '.join(codigos)}. En "
        "la ficha de cada una ves qué revisó el equipo de Clover."
    )


NO_ACCION_SIN_CONFIRMAR = (
    "Todavía no reservé ni pagué nada: eso solo pasa cuando tú lo confirmas con el botón. ¿Quieres que te muestre el "
    "resumen?"
)
CUENTA_INCOMPLETA = "Para comprar necesito que completes tu cuenta: nombre, documento y declaración de mayoría de edad."
NO_RESERVA_SIN_TOQUE = "Nunca reservo sin que lo confirmes. Revisa el resumen y toca «Sí, reservar» si quieres."
PASADA_A_RIFADOR = "Le pasé tu pregunta a {rifador}. Te responderá por este chat."


# Cómo se reclama un premio: los mismos pasos de la pantalla «Reclamar mi premio».
PASOS_RECLAMAR = [
    "Entra a Mis boletos, abre el boleto que ganó y toca «Reclamar mi premio».",
    "Verifica tu identidad.",
    "Coordina la entrega con quien hizo la rifa: el día, la hora y el lugar.",
    "Firma la declaración jurada.",
]
CUIDA_TU_CODIGO = (
    "Dale tu código de verificación solo a quien te entregue el premio, cuando ya lo tengas en tus manos. Nadie te "
    "puede cobrar por reclamarlo."
)


def pasada_a(rifador: str) -> str:
    """«Le pasé tu pregunta a Motos del Valle S.A.S. Te responderá…» (sin doble punto tras «S.A.S.»)."""
    return PASADA_A_RIFADOR.format(rifador=rifador.rstrip("."))


AVISO_EQUIPO_PIE = "Equipo de Clover."
