"""Textos del piloto: autorización de tratamiento de datos (BORRADOR) y plantillas de correo.

⚠ El texto de la autorización es un MARCADOR «pendiente de abogado». No es un texto legal definitivo ni lo
reemplaza. Antes de invitar a personas reales, un abogado debe revisarlo (Ley 1581 de 2012 y Decreto 1377 de
2013) y se publica como una versión nueva (`VERSION_CONSENTIMIENTO`); las aceptaciones viejas siguen guardadas
con su versión.
"""

from typing import Any

from app.modulos.acceso.notificador_correo import Mensaje, envolver_html

VERSION_CONSENTIMIENTO = "piloto-borrador-2026-12"
PENDIENTE_DE_ABOGADO = True

TITULO_CONSENTIMIENTO = "Autorización de tratamiento de datos personales (borrador pendiente de abogado)"

TEXTO_CONSENTIMIENTO = """\
[PENDIENTE DE ABOGADO — TEXTO PROVISIONAL, NO DEFINITIVO]

Estás entrando al piloto cerrado de Clover. En este piloto no se mueve dinero real: los pagos, la validación de
identidad y el operador de juegos son simulados.

Para que puedas usar el piloto, Clover guarda tu correo, y si los escribes, tu nombre, tu documento y tu ciudad.
Los usamos solo para dejarte entrar, mostrarte tus boletos y avisarte por correo lo que pase con tus rifas.
No los vendemos ni los compartimos con terceros para publicidad.

Puedes consultar qué aceptaste y retirar esta autorización cuando quieras desde tu cuenta. Si la retiras, dejamos
de enviarte correos y cerramos tus sesiones.

[Falta: responsable del tratamiento con NIT y domicilio, finalidades exactas, encargados (proveedor de correo,
nube y almacenamiento) y país donde se guardan los datos, derechos del titular y canal para ejercerlos, tiempo de
conservación, y tratamiento de datos de menores (no se admiten).]
"""


def consentimiento() -> dict[str, Any]:
    return {
        "version": VERSION_CONSENTIMIENTO,
        "titulo": TITULO_CONSENTIMIENTO,
        "texto": TEXTO_CONSENTIMIENTO,
        "pendiente_de_abogado": PENDIENTE_DE_ABOGADO,
    }


# ---- plantillas de correo --------------------------------------------------------------------------------------

PIE = (
    "Clover · Piloto cerrado. Entorno de ensayo: ninguna compra es real. "
    "Recibes este correo porque te invitaron al piloto."
)


def _con_html(m: Mensaje, asunto: str, texto: str) -> Mensaje:
    m.asunto = asunto
    m.cuerpo = texto
    m.html = envolver_html(asunto, texto, PIE)
    return m


def codigo_ingreso(m: Mensaje) -> Mensaje:
    """El núcleo arma el texto con el código; aquí solo se le da la forma. El código nunca se guarda."""
    texto = f"{m.cuerpo}\n\nSi no pediste este código, ignora este correo: nadie puede entrar sin él."
    return _con_html(m, m.asunto or "Tu código de Clover", texto)


def generico(m: Mensaje) -> Mensaje:
    return _con_html(m, m.asunto, m.cuerpo)


def boleto_emitido(m: Mensaje, rifa: str, premio: str, numeros: list[str], codigos: list[str], url: str) -> Mensaje:
    lista = ", ".join(numeros)
    plural = "Tus boletos" if len(numeros) > 1 else "Tu boleto"
    texto = (
        f"{plural} de la rifa {rifa} ({premio}) ya están emitidos: {lista}.\n\n"
        f"Código de verificación: {', '.join(codigos)}. Cualquiera puede comprobarlo en {url}.\n\n"
        "Recuerda: es el piloto de ensayo, el pago fue simulado y no se cobró dinero real."
    )
    return _con_html(m, f"{plural} de la rifa {rifa}", texto)


def resultado_sorteo(m: Mensaje, rifa: str, premio: str, numero_ganador: str, url: str) -> Mensaje:
    texto = (
        f"La rifa {rifa} ({premio}) ya tiene resultado. El número ganador es el {numero_ganador}.\n\n"
        f"Puedes ver el detalle y tus boletos en {url}.\n\n"
        "Gracias por participar en el piloto. Ninguna compra fue real."
    )
    return _con_html(m, f"Resultado de la rifa {rifa}", texto)


def aviso_ganador(m: Mensaje, rifa: str, premio: str, numero_ganador: str, url: str) -> Mensaje:
    texto = (
        f"¡Tu boleto {numero_ganador} ganó la rifa {rifa} ({premio})!\n\n"
        f"Entra a {url} para ver los pasos de la entrega.\n\n"
        "Recuerda: es el piloto de ensayo y ninguna compra fue real. "
        "Clover nunca te pide contraseñas, códigos ni pagos para entregarte un premio."
    )
    return _con_html(m, f"Ganaste la rifa {rifa}", texto)
