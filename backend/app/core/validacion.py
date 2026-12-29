"""Los errores de validación (422 DATOS_INVALIDOS) en palabras de la gente, en un solo lugar para toda la API.

    campos(errores, idioma) -> [{campo, problema, tipo}]     lo que va en `detalles.campos`
    explicar(error, idioma) -> str                           «Contraseña»: escribe mínimo 8 caracteres.

Pydantic habla en inglés y para quien programa. Aquí cada tipo de error tiene su frase en español, inglés y portugués;
uno que no esté en la lista sale con el texto general, nunca con el de Pydantic. En español la frase nombra el campo.
Un validador propio (`raise ValueError("Elige al menos un número.")`) sale tal cual si es una frase con punto final.
"""

import re
from collections.abc import Iterable, Mapping
from typing import Any

from app.core import idiomas

_COLUMNA = {"es": 0, "en": 1, "pt": 2}
Textos = tuple[str, str, str]

GENERAL: Textos = ("revisa este dato: no es válido.", "Check this value: it isn't valid.", "Confira este dado.")
_FALTA: Textos = ("falta este dato.", "This is required.", "Falta este dado.")
_SOBRA: Textos = ("este dato no se usa aquí.", "This field isn't used here.", "Este dado não é usado aqui.")
_NO_SE_CAMBIA: Textos = ("este dato no se puede cambiar.", "This can't be changed.", "Este dado não pode ser alterado.")
_TEXTO: Textos = ("escribe un texto.", "Enter text.", "Escreva um texto.")
_NUMERO: Textos = ("escribe un número.", "Enter a number.", "Escreva um número.")
_ENTERO: Textos = (
    "escribe un número entero, sin decimales.",
    "Enter a whole number.",
    "Escreva um número inteiro, sem decimais.",
)
_SI_NO: Textos = ("responde sí o no (true o false).", "Use true or false.", "Responda sim ou não (true ou false).")
_LISTA: Textos = ("envía una lista.", "Send a list.", "Envie uma lista.")
_OBJETO: Textos = (
    "envía los datos como un objeto, con sus campos.",
    "Send an object with its fields.",
    "Envie um objeto com seus campos.",
)
_FECHA: Textos = (
    "escribe una fecha válida, como 2026-12-31.",
    "Enter a valid date, like 2026-12-31.",
    "Escreva uma data válida, como 2026-12-31.",
)
_HORA: Textos = (
    "escribe una hora válida, como 18:30.",
    "Enter a valid time, like 18:30.",
    "Escreva uma hora válida, como 18:30.",
)
_FECHA_HORA: Textos = (
    "escribe una fecha con hora, como 2026-12-31T18:30:00-05:00.",
    "Enter a date and time, like 2026-12-31T18:30:00-05:00.",
    "Escreva data e hora, como 2026-12-31T18:30:00-05:00.",
)
_ZONA: Textos = (
    "revisa la zona horaria: la hora de Colombia termina en -05:00.",
    "Check the time zone: Colombia time ends in -05:00.",
    "Confira o fuso horário: a hora da Colômbia termina em -05:00.",
)
_PASADA: Textos = ("la fecha debe ser pasada.", "The date must be in the past.", "A data deve ser passada.")
_FUTURA: Textos = ("la fecha debe ser futura.", "The date must be in the future.", "A data deve ser futura.")
_DURACION: Textos = ("escribe una duración válida.", "Enter a valid duration.", "Escreva uma duração válida.")
_ENLACE: Textos = (
    "escribe un enlace completo, que empiece por https://.",
    "Enter a full link that starts with https://.",
    "Escreva um link completo, que comece com https://.",
)
_CODIGO: Textos = (
    "este código no es válido. Cópialo completo.",
    "This code isn't valid. Copy all of it.",
    "Este código não é válido. Copie por completo.",
)
_CORREO: Textos = (
    "escribe un correo válido, como nombre@correo.com.",
    "Enter a valid email, like name@mail.com.",
    "Escreva um e-mail válido, como nome@email.com.",
)
_JSON: Textos = (
    "No pudimos leer los datos: el JSON no está bien escrito.",
    "We couldn't read the data: the JSON isn't valid.",
    "Não conseguimos ler os dados: o JSON não está bem escrito.",
)
_FORMATO: Textos = (
    "no tiene el formato que se espera.",
    "This isn't in the expected format.",
    "Não está no formato esperado.",
)
_CIFRAS: Textos = (
    "escribe {n} cifras, sin espacios.",
    "Enter {n} digits, with no spaces.",
    "Escreva {n} dígitos, sem espaços.",
)
_OPCIONES: Textos = ("elige una de estas opciones: {0}.", "Choose one of: {0}.", "Escolha uma destas opções: {0}.")

# Tipo de error → frase. Entre llaves, lo que trae el error (`ctx`).
_FRASES: dict[str, Textos] = {
    **dict.fromkeys(("missing", "missing_argument", "missing_keyword_only_argument", "none_required"), _FALTA),
    "missing_positional_only_argument": _FALTA,
    **dict.fromkeys(("extra_forbidden", "unexpected_keyword_argument", "unexpected_positional_argument"), _SOBRA),
    **dict.fromkeys(("frozen_field", "frozen_instance"), _NO_SE_CAMBIA),
    **dict.fromkeys(("json_invalid", "json_type"), _JSON),
    **dict.fromkeys(("string_type", "string_unicode", "bytes_type", "bytes_invalid_encoding"), _TEXTO),
    "string_not_ascii": (
        "escríbelo sin tildes ni símbolos especiales.",
        "Use only plain letters, with no accents.",
        "Escreva sem acentos nem símbolos especiais.",
    ),
    **dict.fromkeys(("float_type", "float_parsing", "finite_number", "decimal_type", "decimal_parsing"), _NUMERO),
    **dict.fromkeys(("fraction_type", "fraction_parsing", "complex_type", "complex_str_parsing"), _NUMERO),
    **dict.fromkeys(("int_type", "int_parsing", "int_from_float"), _ENTERO),
    "int_parsing_size": (
        "ese número es demasiado grande.",
        "That number is too large.",
        "Esse número é grande demais.",
    ),
    **dict.fromkeys(("bool_type", "bool_parsing"), _SI_NO),
    **dict.fromkeys(("list_type", "tuple_type", "set_type", "frozen_set_type", "deque_type", "iterable_type"), _LISTA),
    "iteration_error": _LISTA,
    **dict.fromkeys(("dict_type", "mapping_type", "model_type", "model_attributes_type", "dataclass_type"), _OBJETO),
    **dict.fromkeys(("dataclass_exact_type", "arguments_type", "named_tuple_type"), _OBJETO),
    **dict.fromkeys(("frozen_dict_type", "ordered_dict_type", "counter_type"), _OBJETO),
    **dict.fromkeys(("date_type", "date_parsing", "date_from_datetime_parsing", "date_from_datetime_inexact"), _FECHA),
    **dict.fromkeys(("time_type", "time_parsing"), _HORA),
    **dict.fromkeys(("datetime_type", "datetime_parsing", "datetime_object_invalid"), _FECHA_HORA),
    "datetime_from_date_parsing": _FECHA_HORA,
    **dict.fromkeys(("timezone_naive", "timezone_aware", "timezone_offset"), _ZONA),
    **dict.fromkeys(("date_past", "datetime_past"), _PASADA),
    **dict.fromkeys(("date_future", "datetime_future"), _FUTURA),
    **dict.fromkeys(("time_delta_type", "time_delta_parsing"), _DURACION),
    **dict.fromkeys(("url_type", "url_parsing", "url_syntax_violation", "url_scheme"), _ENLACE),
    **dict.fromkeys(("uuid_type", "uuid_parsing", "uuid_version"), _CODIGO),
    "greater_than": ("debe ser mayor que {gt}.", "It must be greater than {gt}.", "Deve ser maior que {gt}."),
    "greater_than_equal": ("debe ser {ge} o más.", "It must be {ge} or more.", "Deve ser {ge} ou mais."),
    "less_than": ("debe ser menor que {lt}.", "It must be less than {lt}.", "Deve ser menor que {lt}."),
    "less_than_equal": ("debe ser {le} o menos.", "It must be {le} or less.", "Deve ser {le} ou menos."),
    "multiple_of": (
        "debe ser múltiplo de {multiple_of}.",
        "It must be a multiple of {multiple_of}.",
        "Deve ser múltiplo de {multiple_of}.",
    ),
    "decimal_max_digits": (
        "escribe máximo {max_digits} cifras.",
        "Enter {max_digits} digits at most.",
        "Escreva no máximo {max_digits} dígitos.",
    ),
    "decimal_max_places": (
        "escribe máximo {decimal_places} decimales.",
        "Enter {decimal_places} decimals at most.",
        "Escreva no máximo {decimal_places} decimais.",
    ),
    "decimal_whole_digits": (
        "escribe máximo {whole_digits} cifras antes de la coma.",
        "Enter {whole_digits} digits at most before the decimal point.",
        "Escreva no máximo {whole_digits} dígitos antes da vírgula.",
    ),
}
# Con cantidad: la frase para uno y la frase para varios.
_LARGOS: dict[str, tuple[str, Textos, Textos]] = {}
_CORTO = (
    ("escribe mínimo {n} carácter.", "Enter at least {n} character.", "Escreva no mínimo {n} caractere."),
    ("escribe mínimo {n} caracteres.", "Enter at least {n} characters.", "Escreva no mínimo {n} caracteres."),
)
_LARGO = (
    ("escribe máximo {n} carácter.", "Enter {n} character at most.", "Escreva no máximo {n} caractere."),
    ("escribe máximo {n} caracteres.", "Enter {n} characters at most.", "Escreva no máximo {n} caracteres."),
)
for _t in ("string_too_short", "bytes_too_short"):
    _LARGOS[_t] = ("min_length", *_CORTO)
for _t in ("string_too_long", "bytes_too_long", "url_too_long"):
    _LARGOS[_t] = ("max_length", *_LARGO)
_LARGOS["too_short"] = (
    "min_length",
    ("agrega mínimo {n}.", "Add at least {n}.", "Adicione no mínimo {n}."),
    ("agrega mínimo {n}.", "Add at least {n}.", "Adicione no mínimo {n}."),
)
_LARGOS["too_long"] = (
    "max_length",
    ("agrega máximo {n}.", "Add {n} at most.", "Adicione no máximo {n}."),
    ("agrega máximo {n}.", "Add {n} at most.", "Adicione no máximo {n}."),
)

_CIFRAS_EXACTAS = re.compile(r"\^(?:\\d|\[0-9\])\{(\d+)\}\$")
_TILDES = {
    "accion": "acción", "area": "área", "clausula": "cláusula", "codigo": "código", "codigos": "códigos",
    "contrasena": "contraseña", "loteria": "lotería", "matricula": "matrícula", "minima": "mínima", "minimo": "mínimo",
    "maximo": "máximo", "numero": "número", "numeros": "números", "poliza": "póliza", "razon": "razón",
    "tamano": "tamaño",
    "telefono": "teléfono", "titulo": "título", "dia": "día", "dias": "días", "anio": "año", "categoria": "categoría",
    "categorias": "categorías", "cedula": "cédula", "biometria": "biometría", "genero": "género", "min": "mínimo",
    "publico": "público", "boton": "botón", "ultimos": "últimos", "pais": "país", "max": "máximo",
}  # fmt: skip


def nombre_campo(ubicacion: Iterable[Any]) -> str:
    """El último nombre de la ruta, como se lee: `foto_premio_ref` → «foto premio»; `direccion` → «dirección»."""
    partes = [p for p in ubicacion if isinstance(p, str) and p not in ("body", "query", "path", "header", "cookie")]
    if not partes:
        return ""
    palabras = [p for p in partes[-1].split("_") if p not in ("ref", "id")] or partes[-1].split("_")
    bien = [_TILDES.get(p, re.sub(r"([cs])ion$", r"\1ión", p)) for p in palabras]
    texto = " ".join(bien)
    return texto[:1].upper() + texto[1:]


def _numero(valor: Any) -> str:
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    if isinstance(valor, int) and not isinstance(valor, bool):
        return f"{valor:,}".replace(",", ".") if abs(valor) >= 10_000 else str(valor)
    return str(valor)


def _opciones(esperado: str) -> str:
    entre_comillas = re.findall(r"'([^']*)'", esperado)
    return ", ".join(entre_comillas or [p for p in re.split(r",\s*|\s+or\s+", esperado) if p])


def _propio(ctx: Mapping[str, Any]) -> str | None:
    """La frase de un validador nuestro. Las de las librerías no terminan en punto o traen `reason` (el correo)."""
    texto = str(ctx.get("error") or "").strip()
    return texto if texto.endswith(".") and "reason" not in ctx else None


def explicar(error: Mapping[str, Any], idioma: str = "es") -> str:
    tipo, ctx = str(error.get("type", "")), dict(error.get("ctx") or {})
    columna = _COLUMNA.get(idioma, 0)
    datos = {k: _numero(v) for k, v in ctx.items()}
    frase: str | None = None
    if tipo in ("value_error", "assertion_error"):
        if "reason" in ctx:
            frase = _CORREO[columna]
        elif propio := _propio(ctx):
            return idiomas.mensaje(propio, idioma)[0]
    elif tipo in _LARGOS and _LARGOS[tipo][0] in ctx:
        clave, uno, varios = _LARGOS[tipo]
        frase = (uno if ctx[clave] == 1 else varios)[columna].format(n=datos[clave])
    elif tipo == "string_pattern_mismatch":
        cifras = _CIFRAS_EXACTAS.fullmatch(str(ctx.get("pattern", "")))
        frase = _CIFRAS[columna].format(n=cifras.group(1)) if cifras else _FORMATO[columna]
    elif tipo in ("literal_error", "enum") and ctx.get("expected"):
        frase = _OPCIONES[columna].format(_opciones(str(ctx["expected"])))
    elif tipo in _FRASES:
        try:
            frase = _FRASES[tipo][columna].format(**datos)
        except KeyError:  # el error llegó sin el dato: mejor el texto general que uno a medias
            frase = None
    frase = frase or GENERAL[columna]
    if columna:
        return frase
    campo = nombre_campo(error.get("loc", ())) if tipo != "json_invalid" else ""
    return f"«{campo}»: {frase}" if campo else frase[:1].upper() + frase[1:]


def campos(errores: Iterable[Mapping[str, Any]], idioma: str = "es") -> list[dict[str, str]]:
    salida = []
    for e in errores:
        ubicacion = [str(p) for p in e.get("loc", ()) if p not in ("body", "query", "path")]
        if e.get("type") == "json_invalid":
            ubicacion = []  # trae la posición de la letra, no un campo
        salida.append({"campo": ".".join(ubicacion), "problema": explicar(e, idioma), "tipo": str(e.get("type", ""))})
    return salida
