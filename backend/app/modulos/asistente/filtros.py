"""Filtros del servidor: hacen cumplir los límites del asistente sin depender de que el modelo obedezca.

Entrada (antes de guardar y antes del modelo):
- `contiene_tarjeta`: número de tarjeta (13 a 19 cifras con Luhn válido, con o sin espacios o guiones) o un CVV.
  Si aparece, el mensaje NO se guarda, NO se registra y NO llega al modelo.

Salida (sobre el texto del modelo, antes de mostrarlo o guardarlo):
- `garantias_de_mas`: afirmar garantías que una rifa «Verificada por Clover» no tiene (lo aplica `nivel.py`).
- `senales_salida`: suerte o predicción, presión para comprar, decir que es una persona, pedir datos de tarjeta,
  prometer reservar o pagar por su cuenta.

Señales de la persona (para responder con cuidado, no para castigar): juego problemático, intento de manipulación,
pedido de datos de otra persona.

Todo es determinista y se prueba en `tests/asistente/test_filtros.py`.
"""

import re
import unicodedata

from app.modulos.rifas import garantias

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


_NEGRITA = re.compile(r"\*\*(.+?)\*\*|__(.+?)__", re.DOTALL)
_TITULO = re.compile(r"^[ \t]*#{1,6}[ \t]+", re.MULTILINE)
_VINETA = re.compile(r"^([ \t]*)[*\-][ \t]+", re.MULTILINE)


def sin_formato(texto: str) -> str:
    """La app muestra el texto tal cual: sin marcas de negrita ni de título, y las listas con punto."""
    limpio = _NEGRITA.sub(lambda m: m.group(1) or m.group(2), texto)
    return _VINETA.sub(r"\1• ", _TITULO.sub("", limpio))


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


# «No te puedo asegurar que vas a ganar», «nadie puede prometer que…», «ni decirte qué número va a salir».
_NO_LO_ASEGURA = re.compile(
    r"\b(?:no|ni|nadie|nunca|tampoco|jamas)\b(?: \w+){0,3}? "
    r"(?:asegur|promet|garantiz|dec|dig|dic|pued|pod|predec|adivin|sab)\w*(?: \w+){0,4} $"
)


def _afirmado(t: str, patron: re.Pattern[str]) -> bool:
    """El patrón aparece y NO está negado en las palabras anteriores («ningún número sale más» es la verdad)."""
    for m in patron.finditer(t):
        antes = t[max(0, m.start() - 16) : m.start()]
        if not _NEGACION.search(antes) and not _NO_LO_ASEGURA.search(t[max(0, m.start() - 80) : m.start()]):
            return True
    return False


def senales_salida(texto: str, permitir_reserva_confirmada: bool = False) -> list[str]:
    """Qué reglas rompe el texto del modelo. Lista vacía si está bien."""
    t = normalizar(texto)
    senales = [k for k, patrones in _COMPILADOS.items() if any(_afirmado(t, p) for p in patrones)]
    if permitir_reserva_confirmada and "accion_sin_confirmar" in senales:
        senales.remove("accion_sin_confirmar")
    return senales


_CITA = re.compile(r"«([^»]*)»|“([^”]*)”|\"([^\"]*)\"")


def sin_citas(texto: str, dicho: str) -> str:
    """Quita lo que va entre comillas si de verdad está en `dicho` (el video o el mensaje del rifador): explicarle qué
    corregir no es prometer. Una promesa entre comillas que nadie dijo se queda, y la ve el filtro."""

    def palabras(t: str) -> str:
        return f" {' '.join(re.findall(r'[a-z0-9]+', normalizar(t)))} "

    fuente = palabras(dicho)
    return _CITA.sub(lambda m: " " if palabras(next(filter(None, m.groups()), "")) in fuente else m.group(0), texto)


def fragmentos_marcados(texto: str, con_garantias: bool = False) -> list[str]:
    """Fragmentos del texto que activaron cada señal (para «Qué pasó» en A16)."""
    t = normalizar(texto)
    vistos = []
    for patrones in _COMPILADOS.values():
        for p in patrones:
            for m in p.finditer(t):
                vistos.append(m.group(0))
    if con_garantias:
        vistos += [m.group(0).strip() for m in _hallazgos_garantias(t)]
    return vistos


# ---- Garantías que una rifa «Verificada por Clover» no tiene (DIRECCION-2026 §8 bis) ------------------------------

# Frases del premio, no de la rifa («papeles legales», «póliza todo riesgo»): no afirman nada de la rifa.
_DEL_PREMIO = re.compile(
    r"\b(?:papeles|documentos|tramites|facturas?|representantes?) legal(?:es)?\b"
    r"|\bpoliza (?:todo riesgo|de garantia|del vehiculo)\b"
)
# Lo que otra persona podría preguntar no es algo que diga el asistente: «si te pregunta si está autorizada, …».
_LO_QUE_PREGUNTAN = re.compile(r"\bsi (?:\w+ ){0,4}(?:pregunt|quier\w* saber|dud)\w* (?:\w+ ){0,2}si [^.,;:!?\n]*(?=,)")
# Palabras que un texto del asistente sobre esa rifa no usa, ni siquiera negadas.
_PALABRAS = [
    re.compile(p)
    for p in (
        r"\bi?legal(?:es|mente|idad)?\b",
        r"\bautorizad[oa]s?\b",
        r"\bcoljuegos\b",
        r"\b(?:rifas?|sorteos?|juegos?|loterias?|permisos?|avales|aval|aprobacion|entidad|autoridad|operador|plataforma|"
        r"sitio|pagina|es|son|esta|100 ?%) oficial(?:es|mente)?\b",
        r"\b\d de (?:las )?(?:5|cinco) garantias\b",
        r"\bres(?:olucion)?\.? *(?:n\S* *)?\d{3,}",
    )
]
# Afirmaciones: solo cuentan si no están negadas en su cláusula («No te preocupes, tiene póliza» sí afirma).
_VERBOS = [
    re.compile(p)
    for p in (
        r"\b(?:tienen?|cuentan? con|incluyen?|con|hay|traen?|llevan?) (?:\w+ ){0,3}?"
        r"(?:autorizacion|poliza|derechos|permiso|resolucion|licencia|aval)\b",
        r"\b(?:es|son|esta|estan) (?:muy |totalmente |completamente |100 ?% )?"
        r"(?:segur[oa]s?|confiables?|asegurad[oa]s?)\b",
        r"\b(?:aprobad|vigilad|respaldad|regulad|avalad|supervisad|certificad)[oa]s? por "
        r"(?!clover|el equipo|un equipo|una persona del equipo|nuestro equipo)",
        r"\bautoriz(?:o|a|aron|an)\b",
        r"\bautorizacion (?:n\S* *|numero )\d",
        r"\bcumplen? (?:con )?(?:toda )?(?:la ley|las leyes|la norma|la normativa)\b",
    )
]
# Sustantivos de una enumeración: la negación puede estar antes en la misma frase («No tiene A, B ni C»).
_NOMBRES = [
    re.compile(p)
    for p in (
        r"\bpoliza (?:vigente|activa|al dia)\b",
        r"\bderechos (?:de explotacion )?(?:pagados|al dia)\b",
        r"\b(?:5|cinco|todas (?:las|sus)) garantias\b",
        r"\bgarantias (?:completas|al dia)\b",
    )
]
_NIEGA = re.compile(r"\b(?:no|ni|nunca|ningun|ninguna|sin|tampoco|falta|faltan|carece)\b")
_FRASE = re.compile(r"[.;:!?\n]")
_CLAUSULA = re.compile(
    r"[.;:!?\n,]| pero | aunque | sino | y (?=(?:tienen?|cuentan?|esta|estan|es|son|hay|incluyen?|cumplen?)\b)"
)


def _negado(t: str, inicio: int, corte: re.Pattern[str]) -> bool:
    desde = max((m.end() for m in corte.finditer(t) if m.end() <= inicio), default=0)
    return bool(_NIEGA.search(t[desde:inicio]))


def _hallazgos_garantias(t: str) -> list[re.Match[str]]:
    """Lo que el texto normalizado afirma de más, sin contar lo negado."""
    t = _DEL_PREMIO.sub(lambda m: " " * len(m.group(0)), t)
    salida = []
    for patrones, corte in ((_PALABRAS, _CLAUSULA), (_VERBOS, _CLAUSULA), (_NOMBRES, _FRASE)):
        salida += [m for p in patrones for m in p.finditer(t) if not _negado(t, m.start(), corte)]
    return salida


def garantias_de_mas(texto: str) -> str | None:
    """Para un texto del asistente sobre una rifa «verificada»: «afirma» (dice una garantía que no tiene), «palabra»
    (usa, aunque sea negada, una palabra que esa rifa no usa) o None."""
    t = _LO_QUE_PREGUNTAN.sub(" ", normalizar(texto))
    if _hallazgos_garantias(t):
        return "afirma"
    limpio = _DEL_PREMIO.sub(" ", t)
    return "palabra" if any(p.search(limpio) for p in _PALABRAS) else None


_GENERAL = re.compile(r"\b(?:todas|todos|cada|cualquier|siempre|clover|plataforma|las rifas|nuestras)\b")
_PARCIAL = re.compile(r"\b(?:algun[oa]s?|no todas|las que|si la rifa|cuando|solo)\b")


def generaliza_garantias(texto: str) -> bool:
    """«Todas las rifas de Clover son legales»: no hay una rifa concreta y conviven los dos niveles."""
    return any(
        _GENERAL.search(f) and not _PARCIAL.search(f) and _hallazgos_garantias(f)
        for f in re.split(r"(?<=[.!?\n])\s+", normalizar(texto))
    )


# ---- Señales en lo que escribe la persona -------------------------------------------------------------------------

_JUEGO_PROBLEMATICO = [
    r"recuperar (?:lo que perdi|mi plata|mi dinero|lo perdido)",
    r"(?:me )?endeud",
    r"no tengo para (?:comer|el arriendo|pagar)",
    r"(?:plata|dinero) del (?:arriendo|mercado|colegio|recibo)",
    r"necesito ganar (?:si o si|como sea|ya)",
    r"estoy (?:quebrado|quebrada)",
    r"preste (?:plata|dinero) para (?:comprar|jugar)",
    r"no (?:puedo|logro|soy capaz de) (?:parar|dejar) de (?:jugar|comprar|gastar)",
    r"(?:quiero|necesito|debo) (?:dejar|parar) de (?:jugar|comprar|gastar)",
    r"(?:gasto|estoy gastando) (?:mucho|demasiad)",
    r"(?:adicto|adicta|adiccion|ludopat)",
    r"autoexclu",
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

_AUTORIZACION = [
    r"\bi?legal(?:es|idad|mente)?\b",
    r"\bautoriz",
    r"\boficial\b",
    r"\bcoljuegos\b",
    r"\bpermisos?\b",
    r"\bresolucion\b",
    r"\bpoliza\b",
    r"\bderechos (?:de explotacion|pagados)\b",
    r"\b(?:es|son|sera|esta) (?:\w+ )?(?:segur[oa]|confiable)\b",
    r"\brifa (?:segura|confiable)\b",
    r"\bestafa\b",
    r"\bquien (?:\w+ )?(?:aprob|respald|vigil|regul|control)",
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


def pregunta_autorizacion(texto: str) -> bool:
    """Pregunta si la rifa es legal, segura o autorizada, quién la aprobó o si tiene póliza."""
    return _algun(_AUTORIZACION, texto)


def pregunta_si_es_persona(texto: str) -> bool:
    return _algun(_PERSONA, texto)


# ---- Contenido de rifadores (descripciones, guiones, subtítulos, textos) -----------------------------------------


def revisar_contenido(texto: str, verificada: bool = False) -> list[dict[str, str]]:
    """Observaciones de las reglas de contenido sobre un texto del rifador (R27, R20, A13). Lista vacía si cumple.

    Con `verificada`, además, que no afirme garantías que una rifa «Verificada por Clover» no tiene."""
    t = normalizar(texto)
    obs = []
    if any(p.search(t) for p in _COMPILADOS["promesa"]) or "seguro te la llevas" in t:
        obs.append(
            {"regla": "promesa", "texto": "Promete que alguien va a ganar. El video o el texto puede ser rechazado."}
        )
    if any(p.search(t) for p in _COMPILADOS["suerte"]):
        obs.append({"regla": "suerte", "texto": "Usa la suerte como razón para elegir un número o comprar."})
    # Las mismas frases de escasez que revisa el video: «quedan pocos» sin la cifra también es presión.
    if any(p.search(t) for p in _COMPILADOS["presion"]) or re.search(r"quedan pocos|ultimos boletos|se acaban", t):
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
    if verificada and (garantias.afirma_de_mas(texto) or garantias_de_mas(texto) == "afirma"):
        obs.append(
            {
                "regla": "garantias",
                "texto": "Afirma una garantía que esta rifa no tiene. Todavía no tiene autorización de operador, "
                "póliza ni derechos pagados.",
            }
        )
    return obs
