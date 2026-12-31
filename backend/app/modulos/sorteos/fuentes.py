"""De dónde lee Clover el resultado de cada lotería y cómo se entiende cada página.

La fuente 1 es la página oficial de la lotería (menos en Bogotá, que no deja leerla); la 2, una red de apuestas. Hay una
tercera de reserva para cuando una de las dos falla. Cada página tiene su lector: si cambia de forma, no adivina: dice
que no la entiende (`NoSeEntiende`) y, si no quedan dos, el resultado lo resuelve una persona. Si una fuente se puede
leer o no lo dice `fuentes_loteria.habilitada` (catálogo): aquí solo está el cómo.

Solo se lee lo que la página muestra a cualquiera, pocas veces y sin saltarse ningún bloqueo. La dirección es fija: no
se lee ninguna que llegue de afuera.
"""

import html
import json
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime

from app.core import reloj
from app.modulos.acceso.notificador_correo import Transporte, transporte_urllib

SEGUNDOS = 15.0
MAXIMO_BYTES = 3_000_000
# Genérico: quien publica la página no necesita saber quién pregunta, solo que es un programa.
CABECERAS = {
    "User-Agent": "Mozilla/5.0 (compatible; lector-de-resultados/1.0)",
    "Accept": "text/html,application/json;q=0.9",
    "Accept-Language": "es-CO,es;q=0.9",
}
_MESES = (
    *("enero", "febrero", "marzo", "abril", "mayo", "junio"),
    *("julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"),
)
_DIAS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
_FECHA = r"(\d{1,2} de [A-Za-z]+ de \d{4})"


class NoSeEntiende(ValueError):
    """La página no trae el resultado donde siempre. El mensaje lo ve el equipo."""


class NoResponde(OSError):
    """La página no abrió. El mensaje lo ve el equipo."""


@dataclass(frozen=True)
class Leido:
    fecha: date  # el día que jugó, según la página
    numero: str
    serie: str
    sorteo: str | None
    texto: str
    proximo: date | None = None  # el día del próximo sorteo, si la página lo dice


@dataclass(frozen=True)
class Fuente:
    nombre: str
    pagina: str  # la que abre una persona
    leer: Callable[[str], Leido]
    direccion: str | None = None  # si el dato viene de otra dirección del mismo sitio; puede llevar `{dia}`


def fecha_escrita(texto: str) -> date:
    """«26 de diciembre de 2026»."""
    try:
        dia, mes, anio = texto.strip().lower().split(" de ")
        return date(int(anio), _MESES.index(mes) + 1, int(dia))
    except ValueError as e:
        raise NoSeEntiende(f"No se entiende la fecha «{texto[:40]}».") from e


def _fecha_corta(dia: str, mes: str, anio: str) -> date:
    """«24 Dic 2026»: el mes son sus tres primeras letras."""
    entero = next((x for x in _MESES if x.startswith(mes.lower())), mes)
    return fecha_escrita(f"{dia} de {entero} de {anio}")


def texto_de(pagina: str) -> str:
    """Lo que se ve, con «|» donde había una etiqueta."""
    sin = re.sub(r"(?is)<!--.*?-->|<(script|style|noscript)\b.*?</\1\s*>", " ", pagina)
    visto = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", "|", sin)))
    return re.sub(r"(?: ?\| ?)+", "|", visto)


def _buscar(patron: str, texto: str) -> re.Match[str]:
    hallado = re.search(patron, texto)
    if hallado is None:
        raise NoSeEntiende("La página cambió: el resultado no está donde siempre.")
    return hallado


def _limpio(numero: str, serie: str) -> tuple[str, str]:
    if not re.fullmatch(r"\d{4}", numero) or not re.fullmatch(r"\d{3}", serie):
        raise NoSeEntiende("La página no trae las 4 cifras del premio mayor y las 3 de la serie.")
    return numero, serie


def _boyaca(pagina: str) -> Leido:
    m = _buscar(rf"Sorteo # ?(\d+) del {_FECHA}\|N[úu]mero\|((?:\d\|)+)Serie\|((?:\d\|)+)", texto_de(pagina))
    numero, serie = _limpio(m[3].replace("|", ""), m[4].replace("|", ""))
    return Leido(fecha_escrita(m[2]), numero, serie, m[1], m[0])


def _manizales(pagina: str) -> Leido:
    """Cada cifra está dos veces: en la cara y en el revés de la ficha que gira."""
    m = _buscar(rf"\|(\d+)\|Resultados\|{_FECHA}\|- Premio Mayor\|[^|]*\|((?:\d\|)+)", texto_de(pagina))
    fichas = m[3].replace("|", "")
    if len(fichas) != 14 or fichas[::2] != fichas[1::2]:
        raise NoSeEntiende("La página cambió: las cifras del premio mayor no están como siempre.")
    numero, serie = _limpio(fichas[::2][:4], fichas[::2][4:])
    return Leido(fecha_escrita(m[2]), numero, serie, m[1], m[0])


def _tolima(pagina: str) -> Leido:
    """Escriben la fecha a mano («LUNES 28 de DIC. de 2026») y en otra parte ya se les fue el año: si el día de la
    semana no es el de esa fecha, no se cree."""
    m = _buscar(
        r"\|Sorteo\|(\d+)\|([A-Za-zÁÉÍÓÚáéíóú]+) (\d{1,2}) de ([A-Za-z]{3})[a-zA-Z]*\.? de (\d{4})\|"
        r"(?:Ver Resultados\|)?Premio Mayor\|((?:\d\|)+)serie\|(\d+)\|",
        texto_de(pagina),
    )
    fecha = _fecha_corta(m[3], m[4], m[5])
    if m[2].lower() != _DIAS[fecha.weekday()]:
        raise NoSeEntiende("La página cambió: el día de la semana no es el de la fecha.")
    numero, serie = _limpio(m[6].replace("|", ""), m[7])
    return Leido(fecha, numero, serie, m[1], m[0])


def _huila(pagina: str) -> Leido:
    m = _buscar(
        rf"\|SORTEO\|(\d+)\|{_FECHA}\|PREMIO MAYOR\|(\d+)\|N[úu]mero\|(\d+)\|Serie\|",
        texto_de(pagina),
    )
    numero, serie = _limpio(m[3], m[4])
    return Leido(fecha_escrita(m[2]), numero, serie, m[1], m[0])


def _medellin(respuesta: str) -> Leido:
    try:
        datos = json.loads(respuesta)
        ultimo = datos["last_result"]
        numero, serie = _limpio(str(ultimo["jackpot_number"]), str(ultimo["jackpot_serie"]))
        fecha, sorteo = fecha_escrita(str(ultimo["text_date"])), str(ultimo["draw_id"])
    except NoSeEntiende:
        raise
    except (ValueError, KeyError, TypeError) as e:
        raise NoSeEntiende("La página cambió: el resultado no está donde siempre.") from e
    try:
        proximo = datetime.fromisoformat(datos["active_draw"]["closing_time"]).date()
    except (ValueError, KeyError, TypeError):
        proximo = None  # no siempre está abierto el siguiente
    if proximo is not None and proximo <= fecha:
        proximo = None
    return Leido(fecha, numero, serie, sorteo, json.dumps(ultimo, ensure_ascii=False), proximo)


def _ganagana(nombre: str) -> Callable[[str], Leido]:
    """Una tabla con todas. «5142-8»: el 8 es la quinta cifra, que no es del número. No dice cuál sorteo fue."""

    def leer(pagina: str) -> Leido:
        filas = re.findall(rf'(?s)<tr [^>]*\bdata-nombre="{nombre}"[^>]*>(.*?)</tr>', pagina)
        if not filas and "No podemos obtener los resultados" in pagina:
            raise NoSeEntiende("La página abre, pero dice que ahora no puede mostrar los resultados.")
        if len(filas) != 1:
            raise NoSeEntiende("La página cambió: la lotería no está en la tabla.")
        m = _buscar(r"\|(\d+)-\d\|(\d+)\|(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})\|", texto_de(filas[0]))
        numero, serie = _limpio(m[1], m[2].zfill(3))
        return Leido(_fecha_corta(m[3], m[4], m[5]), numero, serie, None, m[0])

    return leer


def _jer(nombre: str) -> Callable[[str], Leido]:
    """Una tabla con todas: número en cuatro fichas, quinta cifra, serie (a veces sin los ceros) y fecha."""

    def leer(pagina: str) -> Leido:
        filas = re.findall(rf"\|{nombre}\|((?:\d\|){{4}})\d\|(\d+)\|(\d{{4}}-\d{{2}}-\d{{2}})\|", texto_de(pagina))
        if len(filas) != 1:
            raise NoSeEntiende("La página cambió: la lotería no está en la tabla.")
        fichas, serie, dia = filas[0]
        numero, serie = _limpio(fichas.replace("|", ""), serie.zfill(3))
        try:
            fecha = date.fromisoformat(dia)
        except ValueError as e:
            raise NoSeEntiende(f"No se entiende la fecha «{dia}».") from e
        return Leido(fecha, numero, serie, None, f"{nombre} | {numero} | {serie} | {dia}")

    return leer


def _susuerte(nombre: str) -> Callable[[str], Leido]:
    """La consulta de un solo día: la página repite cuál día está mostrando."""

    def leer(pagina: str) -> Leido:
        texto = texto_de(pagina)
        dia = _buscar(rf"\|Resultados del\|[a-záéíóú]+ {_FECHA}\|", texto)[1]
        filas = re.findall(rf"\|{nombre}\|(\d+)\|SERIE (\d+)\|", texto)
        if len(filas) != 1:
            raise NoSeEntiende("La página no trae el resultado de ese día.")
        numero, serie = _limpio(filas[0][0], filas[0][1].zfill(3))
        return Leido(fecha_escrita(dia), numero, serie, None, f"{nombre} | {numero} | {serie} | {dia}")

    return leer


def _segunda(nombre: str) -> Fuente:
    return Fuente("GanaGana", "https://www.ganagana.com.co/resultados-loterias/", _ganagana(f"loteria {nombre}"))


def _tercera(nombre: str) -> Fuente:
    return Fuente("JER", "https://jer.com.co/resultados/", _jer(nombre))


FUENTES: dict[str, dict[int, Fuente]] = {
    "medellin": {
        1: Fuente(
            "Página oficial de la Lotería de Medellín",
            "https://loteriademedellin.com.co/",
            _medellin,
            # La misma consulta que hace su portada para mostrar el último resultado.
            "https://loteriademedellin.com.co/wp-json/lra/v1/public-summary/16",
        ),
        2: _segunda("de medellin"),
    },
    "manizales": {
        1: Fuente("Página oficial de la Lotería de Manizales", "https://loteriademanizales.com/", _manizales),
        2: _segunda("de manizales"),
    },
    # La página oficial de Bogotá no deja entrar a los programas y eso se respeta: se leen las otras dos.
    "bogota": {1: _tercera("Bogotá"), 2: _segunda("de bogota")},
    "boyaca": {
        1: Fuente("Página oficial de la Lotería de Boyacá", "https://loteriadeboyaca.gov.co/", _boyaca),
        2: _segunda("de boyaca"),
    },
    "tolima": {
        1: Fuente("Página oficial de la Lotería del Tolima", "https://loteriadeltolima.com/", _tolima),
        2: _segunda("del tolima"),
    },
    "huila": {
        1: Fuente("Página oficial de la Lotería del Huila", "https://loteriadelhuila.com/", _huila),
        2: _segunda("del huila"),
    },
}
# La que entra cuando una de las dos no abre o se atrasa. Nunca ocupa los dos puestos a la vez (`lectura.leer`).
RESERVA: dict[str, Fuente] = {
    "medellin": _tercera("Medellín"),
    "manizales": _tercera("Manizales"),
    "boyaca": _tercera("Boyacá"),
    "tolima": _tercera("Tolima"),
    "huila": _tercera("Huila"),
    # En Bogotá JER ya es la primera.
    "bogota": Fuente(
        "Susuerte",
        "https://servicios.susuerte.com/resultados",
        _susuerte("Loteria De Bogota"),
        "https://servicios.susuerte.com/resultados?loteria=25&fecha={dia}",
    ),
}


def de(loteria: str | None, fuente: int) -> Fuente | None:
    return FUENTES.get(loteria or "", {}).get(fuente)


def bajar(fuente: Fuente, dia: date | None = None, transporte: Transporte = transporte_urllib) -> bytes:
    """`dia`: el del sorteo que se busca, para las páginas que lo piden."""
    direccion = (fuente.direccion or fuente.pagina).replace("{dia}", dia.isoformat() if dia else "")
    try:
        r = transporte("GET", direccion, CABECERAS, b"", SEGUNDOS)
    except Exception as e:  # sin red, sin respuesta a tiempo, certificado vencido…
        raise NoResponde("La página no abrió.") from e
    if r.estado in (401, 403, 429):
        raise NoResponde("La página no deja entrar a los programas.")
    if r.estado != 200:
        raise NoResponde(f"La página respondió con un error ({r.estado}).")
    if len(r.cuerpo) > MAXIMO_BYTES:
        raise NoSeEntiende("La página pesa más de lo normal: no se leyó.")
    return r.cuerpo


def entender(fuente: Fuente, copia: bytes) -> Leido:
    leido = fuente.leer(copia.decode("utf-8", errors="replace"))
    if leido.fecha > reloj.ahora().astimezone(reloj.ZONA_NEGOCIO).date():
        raise NoSeEntiende("La página dice que jugó un día que todavía no llega.")
    return leido
