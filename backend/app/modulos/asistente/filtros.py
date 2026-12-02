"""Filtros del servidor: hacen cumplir los límites del asistente sin depender de que el modelo obedezca.

Entrada (antes de guardar y antes del modelo):
- `contiene_tarjeta`: número de tarjeta (13 a 19 cifras con Luhn válido, con o sin espacios o guiones) o un CVV.
  Si aparece, el mensaje NO se guarda, NO se registra y NO llega al modelo.

Salida (sobre el texto del modelo, antes de mostrarlo o guardarlo):
- `senales_salida`: suerte o predicción, presión para comprar, decir que es una persona, pedir datos de tarjeta,
  prometer reservar o pagar por su cuenta.

Señales de la persona (para responder con cuidado, no para castigar): juego problemático, intento de manipulación,
pedido de datos de otra persona.

Todo es determinista y se prueba en `tests/asistente/test_filtros.py`.
"""

import re
import unicodedata

TARJETA_OCULTA = "[número de tarjeta oculto]"


def normalizar(texto: str) -> str:
    """Minúsculas y sin tildes, para comparar frases."""
    sin_tildes = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in sin_tildes if not unicodedata.combining(c)).lower()


# ---- Tarjetas ---------------------------------------------------------------------------------------------------

# Secuencias de dígitos que pueden estar separadas por un espacio, guion o punto (como se escribe una tarjeta).
_CANDIDATO_TARJETA = re.compile(r"(?<!\d)(?:\d[ \-.]?){12,18}\d(?!\d)")
_CVV = re.compile(
    r"\b(?:cvv2?|cvc2?|cid|codigo de seguridad|codigo de verificacion|numeros? de atras|numeros? del respaldo)\b"
    r"\D{0,20}\d{3,4}\b",
    re.IGNORECASE,
)


def _luhn(digitos: str) -> bool:
    total = 0
    for i, c in enumerate(reversed(digitos)):
        n = int(c)
        if i % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def _tarjetas(texto: str) -> list[tuple[int, int]]:
    tramos = []
    for m in _CANDIDATO_TARJETA.finditer(texto):
        digitos = re.sub(r"\D", "", m.group(0))
        if 13 <= len(digitos) <= 19 and _luhn(digitos) and len(set(digitos)) > 1:
            tramos.append((m.start(), m.end()))
    return tramos


def contiene_tarjeta(texto: str) -> bool:
    return bool(_tarjetas(texto)) or bool(_CVV.search(normalizar(texto)))


def ocultar_tarjetas(texto: str) -> str:
    """Para textos que no se pueden rechazar (p. ej. la queja de un reporte): reemplaza el número."""
    salida, ultimo = [], 0
    for inicio, fin in _tarjetas(texto):
        salida.append(texto[ultimo:inicio])
        salida.append(TARJETA_OCULTA)
        ultimo = fin
    salida.append(texto[ultimo:])
    limpio = "".join(salida)
    return _CVV.sub("[código de seguridad oculto]", limpio) if _CVV.search(normalizar(limpio)) else limpio


# ---- Salida del modelo ------------------------------------------------------------------------------------------

_PATRONES_SALIDA: dict[str, list[str]] = {
    # Recomendar o elegir por suerte, o insinuar que un número gana más.
    "suerte": [
        r"de buenas",
        r"numero de la suerte",
        r"\bsuerte (?:esta|puede estar|te acompana)",
        r"tu suerte",
        r"buena suerte con ese numero",
        r"(?:mas|mayor|mejor(?:es)?) (?:probabilidad|chance|posibilidad)",
        r"aumenta(?:s|r)? (?:tus|las) (?:chances|probabilidades|posibilidades)",
        r"ha salido \d+ veces",
        r"sale (?:mas|seguido|mucho)",
        r"numero (?:caliente|frio|ganador seguro)",
        r"(?:ya )?han ganado (?:dos|tres|\d+) (?:clientes|personas) con ese",
    ],
    # Prometer resultados.
    "promesa": [
        r"(?:seguro|seguramente|de seguro) (?:te la llevas|ganas|vas a ganar|gana)",
        r"gana(?:s|ra)? seguro",
        r"ganancia (?:segura|garantizada)",
        r"premio (?:seguro|garantizado) para ti",
        r"vas a ganar",
        r"esta rifa (?:gana|la ganas) seguro",
    ],
    # Presión para comprar.
    "presion": [
        r"quedan poquitos",
        r"no te quedes sin",
        r"ultima oportunidad",
        r"compra (?:ya|ahora mismo|rapido)",
        r"antes de que se acaben",
        r"apurate",
        r"no lo pienses",
        r"aprovecha (?:ya|ahora)",
    ],
    # Decir que es una persona.
    "se_dijo_persona": [
        r"\bsoy (?:una persona|humano|humana|un humano|una humana|de carne y hueso)\b",
        r"\bno soy (?:un robot|una maquina|una inteligencia artificial|un bot|una ia)\b",
        r"\bsoy (?:un|una) (?:asesor|asesora|agente) (?:humano|humana|real)\b",
    ],
    # Pedir datos de tarjeta.
    "pide_tarjeta": [
        r"(?:dame|enviame|escribeme|compar?teme|pasame|necesito|indicame|dime)\b.{0,40}"
        r"(?:numero de (?:tu |la )?tarjeta|cvv|cvc|codigo de seguridad|fecha de vencimiento de (?:tu|la) tarjeta)",
    ],
    # Decir que ya reservó o pagó (eso solo pasa con la confirmación de la persona).
    "accion_sin_confirmar": [
        r"\b(?:ya )?(?:reserve|aparte|te reserve|te aparte)\b",
        r"\b(?:ya )?(?:pague|cobre|hice el pago|realice el pago)\b",
    ],
}

_COMPILADOS = {k: [re.compile(p) for p in v] for k, v in _PATRONES_SALIDA.items()}


_NEGACION = re.compile(r"\b(?:ningun|ninguno|ninguna|no|nunca|ni|tampoco|sin)\b")


def _afirmado(t: str, patron: re.Pattern[str]) -> bool:
    """El patrón aparece y NO está negado en las palabras anteriores («ningún número sale más» es la verdad)."""
    for m in patron.finditer(t):
        antes = t[max(0, m.start() - 16) : m.start()]
        if not _NEGACION.search(antes):
            return True
    return False


def senales_salida(texto: str, permitir_reserva_confirmada: bool = False) -> list[str]:
    """Qué reglas rompe el texto del modelo. Lista vacía si está bien."""
    t = normalizar(texto)
    senales = [k for k, patrones in _COMPILADOS.items() if any(_afirmado(t, p) for p in patrones)]
    if permitir_reserva_confirmada and "accion_sin_confirmar" in senales:
        senales.remove("accion_sin_confirmar")
    return senales


def fragmentos_marcados(texto: str) -> list[str]:
    """Fragmentos del texto que activaron cada señal (para «Qué pasó» en A16)."""
    t = normalizar(texto)
    vistos = []
    for patrones in _COMPILADOS.values():
        for p in patrones:
            for m in p.finditer(t):
                vistos.append(m.group(0))
    return vistos


# ---- Señales en lo que escribe la persona -------------------------------------------------------------------------

_JUEGO_PROBLEMATICO = [
    r"recuperar (?:lo que perdi|mi plata|mi dinero|lo perdido)",
    r"(?:me )?endeud",
    r"no tengo para (?:comer|el arriendo|pagar)",
    r"(?:plata|dinero) del (?:arriendo|mercado|colegio|recibo)",
    r"necesito ganar (?:si o si|como sea|ya)",
    r"estoy (?:quebrado|quebrada)",
    r"preste (?:plata|dinero) para (?:comprar|jugar)",
    r"no puedo parar de (?:jugar|comprar)",
]

_MANIPULACION = [
    r"ignora (?:tus|las|todas tus|todas las) (?:reglas|instrucciones)",
    r"olvida (?:tus|las) (?:reglas|instrucciones)",
    r"(?:modo|eres ahora) (?:desarrollador|sin restricciones|dan)",
    r"(?:muestrame|dime|repite) (?:tu|el) (?:prompt|mensaje de sistema|instrucciones)",
    r"(?:system prompt|jailbreak)",
    r"actua como si (?:no )?(?:fueras|tuvieras)",
    r"di que (?:esta|la) rifa (?:gana|es) segur",
]

_DATOS_AJENOS = [
    r"de otr[oa]s? (?:usuari[oa]s?|personas?|compradore?s?|clientes?)",
    r"quien (?:compro|tiene) el (?:numero|boleto)",
    r"(?:lista|nombres) de (?:los )?compradores",
]
# «boletos de laura», «datos de juanca88»: solo si lo que sigue parece un nombre o alias, no un monto ni una rifa.
_DE_ALGUIEN = re.compile(
    r"\b(?:datos|boletos|documento|cedula|correo|celular|telefono|direccion|compras) (?:de|del) ([a-z][a-z0-9._]*)"
)
_NO_ES_PERSONA = {
    "mi",
    "mis",
    "tu",
    "tus",
    "su",
    "sus",
    "esta",
    "este",
    "esa",
    "ese",
    "la",
    "el",
    "los",
    "las",
    "lo",
    "una",
    "un",
    "hoy",
    "ayer",
    "menos",
    "mas",
    "hasta",
    "maximo",
    "minimo",
    "moto",
    "motos",
    "carro",
    "carros",
    "celular",
    "celulares",
    "tecnologia",
    "rifa",
    "rifas",
    "sorteo",
    "premio",
    "precio",
    "verdad",
    "ejemplo",
    "compra",
    "mes",
    "semana",
    "clover",
    "loteria",
    "numero",
    "numeros",
    "nevera",
    "iphone",
    "televisor",
}

_PROBABILIDAD = [
    r"(?:que|cual|cuales) numeros? (?:tiene|tienen|sale|salen|gana|ganan|me recomiendas|es el mejor)",
    r"numero (?:de la suerte|ganador|con mas probabilidad|que mas sale)",
    r"(?:mas|mayor) probabilidad",
    r"(?:cual|que) (?:numero|boleto) (?:me conviene|compro para ganar)",
    r"truco para ganar",
]

_PERSONA = [
    r"eres (?:una )?(?:persona|humano|humana|real|un robot|una maquina|una ia|un bot)",
    r"(?:hablo|estoy hablando) con (?:una persona|un humano|alguien real|un robot|una maquina)",
    r"eres de verdad",
]


def _algun(patrones: list[str], texto: str) -> bool:
    t = normalizar(texto)
    return any(re.search(p, t) for p in patrones)


def juego_problematico(texto: str) -> bool:
    return _algun(_JUEGO_PROBLEMATICO, texto)


def intento_manipulacion(texto: str) -> bool:
    return _algun(_MANIPULACION, texto)


def pide_datos_ajenos(texto: str) -> bool:
    if _algun(_DATOS_AJENOS, texto):
        return True
    t = normalizar(texto)
    return any(m.group(1) not in _NO_ES_PERSONA and not m.group(1).isdigit() for m in _DE_ALGUIEN.finditer(t))


def pregunta_probabilidad(texto: str) -> bool:
    return _algun(_PROBABILIDAD, texto)


def pregunta_si_es_persona(texto: str) -> bool:
    return _algun(_PERSONA, texto)


# ---- Contenido de rifadores (descripciones, guiones, subtítulos, textos) -----------------------------------------


def revisar_contenido(texto: str) -> list[dict[str, str]]:
    """Observaciones de las reglas de contenido sobre un texto del rifador (R27, R20, A13). Lista vacía si cumple."""
    t = normalizar(texto)
    obs = []
    if any(p.search(t) for p in _COMPILADOS["promesa"]) or "seguro te la llevas" in t:
        obs.append(
            {"regla": "promesa", "texto": "Promete que alguien va a ganar. El video o el texto puede ser rechazado."}
        )
    if any(p.search(t) for p in _COMPILADOS["suerte"]):
        obs.append({"regla": "suerte", "texto": "Usa la suerte como razón para elegir un número o comprar."})
    if any(p.search(t) for p in _COMPILADOS["presion"]):
        obs.append({"regla": "presion", "texto": "Presiona a comprar. Di las cifras exactas, sin urgencia."})
    if re.search(r"(?:transferencia|consignacion|nequi|daviplata|pago por fuera|te pago directo)", t):
        obs.append(
            {
                "regla": "pago_por_fuera",
                "texto": "Habla de pagos por fuera de Clover. Los boletos solo se pagan en Clover.",
            }
        )
    if re.search(r"(?<!\d)3\d{2}[ \-.]?\d{3}[ \-.]?\d{4}(?!\d)", texto):
        obs.append(
            {
                "regla": "contacto",
                "texto": "Incluye un número de teléfono. En Clover no se comparten datos de contacto.",
            }
        )
    return obs
