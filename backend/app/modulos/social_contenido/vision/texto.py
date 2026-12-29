"""Qué producto y qué marca declaró el rifador, leídos del nombre y la descripción del premio.

Solo lo que está escrito y dentro de la categoría que declaró. Si el texto nombra dos productos, no se escoge: queda
sin detalle y lo dirá el video o una persona. Pesan más, en orden: que sea eléctrico, el modelo («NMAX» solo puede ser
una scooter) y la palabra corriente («camioneta»).
"""

import re
import unicodedata
from functools import lru_cache

from app.modulos.social_contenido.vision import catalogo
from app.modulos.social_contenido.vision.catalogo import Marca

ELECTRICOS = frozenset({"moto-electrica", "carro-electrico", "movilidad-electrica"})


def llano(texto: str) -> str:
    """Minúsculas, sin tildes y con espacios donde había signos."""
    sin = "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", sin.lower()))


@lru_cache(maxsize=2048)
def _regla(palabra: str) -> re.Pattern[str]:
    """«mt 03» también es «mt03». Acepta el plural."""
    partes = re.findall(r"[a-z]+|[0-9]+", palabra)
    junta = r" ?".join(partes) if any(p.isdigit() for p in partes) else palabra
    return re.compile(rf"\b{junta}(?:s|es)?\b")


def _hallazgos(texto: str, palabras: list[tuple[str, str]]) -> set[str]:
    """`palabras`: (palabra, código). Lo que queda dentro de algo más largo no cuenta: «bicicleta eléctrica»."""
    tramos = [(m.start(), m.end(), codigo) for palabra, codigo in palabras for m in _regla(palabra).finditer(texto)]
    return {c for a, b, c in tramos if not any(x <= a and b <= y and (y - x) > (b - a) for x, y, _ in tramos)}


def _nombra(marca: Marca, texto: str) -> bool:
    return any(_regla(p).search(texto) for p in (llano(marca.nombre), *marca.palabras))


def marcas(texto: str, categoria: str, con_modelos: bool = True) -> set[str]:
    """Las marcas que nombra un texto en `llano`."""
    salen = set()
    for m in catalogo.MARCAS:
        if categoria not in m.categorias:
            continue
        nombrada = _nombra(m, texto) and (not m.solo_con or any(_regla(p).search(texto) for p in m.solo_con))
        modelo = con_modelos and any(
            catalogo.PRODUCTO[p].categoria == categoria and _regla(w).search(texto) for w, p in m.propias
        )
        if nombrada or modelo:
            salen.add(m.codigo)
    return salen


def _uno(texto: str, categoria: str, en_nombre: bool) -> tuple[str | None, str | None]:
    corrientes = [(w, p.codigo) for p in catalogo.productos_de(categoria) for w in p.palabras]
    # Un modelo suelto en la descripción («río», «control») solo cuenta si también está la marca.
    con_modelo = [m for m in catalogo.MARCAS if categoria in m.categorias and (en_nombre or _nombra(m, texto))]
    modelos = [(w, p) for m in con_modelo for w, p in m.propias if catalogo.PRODUCTO[p].categoria == categoria]
    dichos, de_modelo = _hallazgos(texto, corrientes), _hallazgos(texto, modelos)
    producto = None
    for grupo in (dichos & ELECTRICOS, de_modelo, dichos):
        if grupo:
            producto = next(iter(grupo)) if len(grupo) == 1 else None
            break
    # «Portátil HP y audífonos»: el modelo o la palabra sola no bastan si hay dos productos distintos.
    if producto in de_modelo and any(
        catalogo.PRODUCTO[producto].categoria == "computadores-y-tecnologia" and d != producto for d in dichos
    ):
        producto = None
    suyas = marcas(texto, categoria, con_modelos=en_nombre)
    return producto, next(iter(suyas)) if len(suyas) == 1 else None


# Dicen que es de la categoría aunque no digan cuál producto: «celular con audífonos» no son unos audífonos.
_CORRIENTES = {
    "celulares": ("celular", "smartphone", "telefono"),
    "computadores-y-tecnologia": ("computador", "monitor", "impresora"),
}


def leer(categoria: str | None, nombre: str | None, descripcion: str | None) -> tuple[str | None, str | None]:
    """(producto, marca), cada uno con su código o None."""
    if not categoria:
        return None, None
    producto, marca = _leer(categoria, nombre, descripcion)
    en_nombre = llano(nombre or "")
    if producto or any(_regla(p).search(en_nombre) for p in _CORRIENTES.get(categoria, ())):
        return producto, marca
    vecinos = catalogo.vecinos(categoria)
    aceptados = {p.codigo for p in vecinos}
    leidos = {_leer(c, nombre, None) for c in {p.categoria for p in vecinos}}
    suyos = [(p, m) for p, m in leidos if p in aceptados]
    if len(suyos) != 1:
        return None, marca
    return suyos[0][0], suyos[0][1] or marca


def _leer(categoria: str, nombre: str | None, descripcion: str | None) -> tuple[str | None, str | None]:
    en_nombre = llano(nombre or "")
    producto, marca = _uno(en_nombre, categoria, True)
    if (producto is None or marca is None) and descripcion:
        otro, otra = _uno(llano(descripcion), categoria, False)
        dudoso = len(marcas(en_nombre, categoria)) > 1
        producto = producto or (None if dudoso else otro)
        marca = marca or (None if dudoso else otra)
    return producto, marca
