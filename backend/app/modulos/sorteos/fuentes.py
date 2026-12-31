"""De dónde lee Clover el resultado de cada lotería y cómo se entiende cada página.

La fuente 1 es la página oficial de la lotería; la 2, un medio que publica los resultados. Cada lotería tiene su lector:
si la página cambia de forma, el lector no adivina: dice que no la entiende (`NoSeEntiende`) y el resultado lo resuelve
una persona. Si una fuente se puede leer o no lo dice `fuentes_loteria.habilitada` (catálogo): aquí solo está el cómo.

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
    direccion: str | None = None  # si el dato viene de otra dirección del mismo sitio


def fecha_escrita(texto: str) -> date:
    """«26 de diciembre de 2026»."""
    try:
        dia, mes, anio = texto.strip().lower().split(" de ")
        return date(int(anio), _MESES.index(mes) + 1, int(dia))
    except ValueError as e:
        raise NoSeEntiende(f"No se entiende la fecha «{texto[:40]}».") from e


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
    mes = next((x for x in _MESES if x.startswith(m[4].lower())), m[4])
    fecha = fecha_escrita(f"{m[3]} de {mes} de {m[5]}")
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


def _medio(con_sorteo: bool) -> Callable[[str], Leido]:
    """Su «próximo sorteo» no se usa: lo calcula sin mirar los festivos."""

    def leer(pagina: str) -> Leido:
        texto = texto_de(pagina)
        m = _buscar(
            rf"\|[a-záéíóú]+ {_FECHA}\|N[úu]mero Ganador\|(\d+)\|Serie:?\|(\d+)\|"
            r"(?:N[úu]mero de sorteo\|(\d+)\|)?",
            texto,
        )
        # A veces le quita el cero de adelante a la serie: «04» es la 004.
        numero, serie = _limpio(m[2], m[3].zfill(3))
        return Leido(fecha_escrita(m[1]), numero, serie, m[4] if con_sorteo else None, m[0])

    return leer


def _colombia(codigo: str, con_sorteo: bool = True, articulo: str = "de") -> Fuente:
    pagina = f"https://www.colombia.com/loterias/loteria-{articulo}-{codigo}"
    return Fuente("Colombia.com", pagina, _medio(con_sorteo))


FUENTES: dict[str, dict[int, Fuente]] = {
    "medellin": {
        1: Fuente(
            "Página oficial de la Lotería de Medellín",
            "https://loteriademedellin.com.co/",
            _medellin,
            # La misma consulta que hace su portada para mostrar el último resultado.
            "https://loteriademedellin.com.co/wp-json/lra/v1/public-summary/16",
        ),
        2: _colombia("medellin"),
    },
    "manizales": {
        1: Fuente("Página oficial de la Lotería de Manizales", "https://loteriademanizales.com/", _manizales),
        2: _colombia("manizales"),
    },
    # La página oficial de Bogotá no deja entrar a los programas: sin lector mientras no dé el permiso.
    "bogota": {2: _colombia("bogota")},
    "boyaca": {
        1: Fuente("Página oficial de la Lotería de Boyacá", "https://loteriadeboyaca.gov.co/", _boyaca),
        # Lleva su propia cuenta de los sorteos (el 4656 de la lotería allá es el 123): no se compara.
        2: _colombia("boyaca", con_sorteo=False),
    },
    "tolima": {
        1: Fuente("Página oficial de la Lotería del Tolima", "https://loteriadeltolima.com/", _tolima),
        2: _colombia("tolima", articulo="del"),
    },
    "huila": {
        1: Fuente("Página oficial de la Lotería del Huila", "https://loteriadelhuila.com/", _huila),
        2: _colombia("huila", articulo="del"),
    },
}


def de(loteria: str | None, fuente: int) -> Fuente | None:
    return FUENTES.get(loteria or "", {}).get(fuente)


def bajar(fuente: Fuente, transporte: Transporte = transporte_urllib) -> bytes:
    try:
        r = transporte("GET", fuente.direccion or fuente.pagina, CABECERAS, b"", SEGUNDOS)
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
