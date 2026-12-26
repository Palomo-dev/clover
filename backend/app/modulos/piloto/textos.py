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

PIE = "Recibes este correo porque te invitaron al piloto de Clover: por ahora ninguna compra es real."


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
