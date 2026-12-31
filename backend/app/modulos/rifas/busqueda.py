"""Encontrar rifas y rifadores por lo que la persona escribe: sin tildes, en cualquier orden y con una letra mal.

Contrato:
    palabras(q) -> list[str]                          lo que se busca de verdad («las motos de Cali» → motos, cali)
    codigo(q) -> str | None                           «rf 142» → «RF-00142»
    rifas(db, palabras) -> condición sobre `Rifa`     cada palabra sale en el premio, el rifador, la ciudad, la lotería
                                                      o la categoría
    rifadores(palabras) -> condición sobre `PerfilRifador`    por nombre, alias o ciudad
    corregir(db, palabras) -> list[str] | None        las mismas palabras con la letra mal arreglada

`clover_sencillo` (migración 0073) deja el texto en minúsculas, sin tildes ni signos y con un espacio adelante, y la
base lo guarda así en las columnas `…_buscar`, con su índice. `sencillo` hace lo mismo: si una
cambia, cambia la otra.
"""

import re
import unicodedata
from collections.abc import Iterable
from typing import Any

from sqlalchemy import and_, func, intersect, literal, or_, select, text, union_all
from sqlalchemy.orm import Session

from app.core.idiomas import IDIOMAS, nombre
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.modelos import Municipio
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa, PremioRifa, Rifa, RifaLugar
from app.modulos.social_contenido.modelos import PerfilSocial

MINIMO_LETRAS = 2
MAXIMO_PALABRAS = 6
_CON_TILDE = "áàâäãåéèêëíìîïóòôöõúùûüñçýÿÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇÝ"
_SIN_TILDE = "aaaaaaeeeeiiiiooooouuuuncyyaaaaaaeeeeiiiiooooouuuuncy"
_TILDES = str.maketrans(_CON_TILDE, _SIN_TILDE)
# No dicen qué se busca. Si no hay nada más, sí se buscan.
_RELLENO = {
    *("de", "del", "la", "el", "los", "las", "lo", "un", "una", "y", "en", "con", "para", "por", "que", "rifa"),
    *("rifas", "rifador", "rifadores", "sorteo", "sorteos", "boleto", "boletos", "premio", "premios"),
}
_CODIGO = re.compile(r"^\s*rf[\s-]*(\d{1,8})\s*$", re.IGNORECASE)
_SOLO_NUMERO = re.compile(r"^\s*(\d{3,8})\s*$")
_ALIAS_AUTOMATICO = "comprador."  # nadie lo eligió: no se busca por él ni se muestra
PARECIDO_PALABRA = 0.3  # de 0 a 1: desde aquí se mira si es la misma palabra con una letra mal; decide `_mas_cercana`
PARECIDO_NOMBRE = 0.4  # y desde aquí un nombre se ofrece como parecido


def sencillo(texto: str | None) -> str:
    limpio = unicodedata.normalize("NFC", texto or "").translate(_TILDES).lower()
    return " " + re.sub(r"[^a-z0-9]+", " ", limpio).strip()


def _raiz(palabra: str) -> str:
    """Sin el plural: «lavadoras» también encuentra «Lavadora»."""
    if len(palabra) > 5 and palabra.endswith("es") and palabra[-3] not in "aeiou":
        return palabra[:-2]
    if len(palabra) > 4 and palabra.endswith("s") and palabra[-2] in "aeiou":
        return palabra[:-1]
    return palabra


def palabras(q: str | None) -> list[str]:
    todas = list(dict.fromkeys(sencillo(q).split()))
    utiles = [p for p in todas if p not in _RELLENO and (len(p) >= MINIMO_LETRAS or p.isdigit())]
    elegidas = utiles or [p for p in todas if len(p) >= MINIMO_LETRAS]
    return elegidas[:MAXIMO_PALABRAS]


def raices(buscadas: Iterable[str]) -> list[str]:
    """Lo que las apps resaltan en cada resultado."""
    return [_raiz(p) for p in buscadas]


def alias_elegido(alias: str | None) -> str | None:
    return None if alias is None or alias.startswith(_ALIAS_AUTOMATICO) else alias


def codigo(q: str | None) -> str | None:
    hallado = _CODIGO.match(q or "") or _SOLO_NUMERO.match(q or "")
    return f"RF-{int(hallado.group(1)):05d}" if hallado else None


def empieza_codigo(q: str | None) -> str | None:
    """«rf-001» a medio escribir: el comienzo del código, tal como se guarda."""
    hallado = _CODIGO.match(q or "")
    return f"RF-{hallado.group(1)}" if hallado else None


# ---- Condiciones SQL ----------------------------------------------------------------------------------------------


def _patron(palabra: str) -> str:
    """Solo letras y números: no hay nada que escapar. Las palabras cortas solo cuentan al comienzo de otra."""
    raiz = _raiz(palabra)
    return f"%{raiz}%" if len(raiz) > 2 else f"% {raiz}%"


def _tiene(columna: Any, palabra: str) -> Any:
    return columna.like(_patron(palabra))


def _empieza(columna: Any, palabra: str) -> Any:
    return columna.like(f"% {_raiz(palabra)}%")


def _ids_rifadores(palabra: str) -> Any:
    alias = select(PerfilSocial.usuario_id).where(
        _tiene(PerfilSocial.alias_buscar, palabra), ~PerfilSocial.alias.startswith(_ALIAS_AUTOMATICO)
    )
    partes = [
        select(PerfilRifador.usuario_id).where(_tiene(PerfilRifador.titular_buscar, palabra)),
        select(PerfilRifador.usuario_id).where(_empieza(PerfilRifador.ciudad_buscar, palabra)),
        alias,
    ]
    return union_all(*partes)


def _dice(texto: str, palabra: str) -> bool:
    return f" {_raiz(palabra)}" in sencillo(texto)


def categorias(db: Session, palabra: str) -> list[Any]:
    """Las categorías que nombra esa palabra, por su nombre o el de su grupo, en cualquiera de nuestros idiomas."""
    if len(palabra) < 3:
        return []
    return [
        c
        for c in catalogo.categorias(db, solo_usables=False)
        if any(_dice(nombre(base, i), palabra) for base in (c.nombre, c.grupo_nombre) for i in IDIOMAS)
    ]


def _lugares(db: Session, palabra: str) -> list[str]:
    """Códigos DANE de los municipios y departamentos con ese nombre."""
    if len(palabra) < 3:
        return []
    codigos: set[str] = set()
    filas = db.execute(
        select(Municipio.codigo, Municipio.nombre, Municipio.departamento_codigo, Municipio.departamento).where(
            (" " + Municipio.nombre_busqueda).like(f"% {_raiz(palabra)}%")
        )
    )
    for municipio, su_nombre, departamento_codigo, departamento in filas:
        if _dice(departamento, palabra):
            codigos |= {departamento_codigo, municipio}
        elif _dice(su_nombre, palabra):
            codigos.add(municipio)
    return sorted(codigos)


def _ids_rifas(db: Session, palabra: str) -> Any:
    partes = [
        select(Rifa.id).where(_tiene(Rifa.nombre_buscar, palabra)),
        select(PremioRifa.rifa_id).where(_tiene(PremioRifa.nombre_buscar, palabra)),
        select(Rifa.id).where(_entre(Rifa.rifador_id, _ids_rifadores(palabra))),
    ]
    loterias = [c for c, x in catalogo.todas_las_loterias(db).items() if _dice(x.nombre, palabra)]
    if loterias and len(palabra) > 2:
        partes.append(select(Rifa.id).where(Rifa.loteria_codigo.in_(loterias)))
    if nombres := [c.nombre for c in categorias(db, palabra)]:
        partes.append(select(PremioRifa.rifa_id).where(PremioRifa.categoria.in_(nombres)))
    if codigos := _lugares(db, palabra):
        partes.append(select(RifaLugar.rifa_id).where(RifaLugar.codigo.in_(codigos)))
    return union_all(*partes)


def _entre(columna: Any, ids: Any) -> Any:
    """`columna IN (ids)`, pero leyendo los ids una sola vez y yendo directo a esas filas. Con el `IN` y un tope de
    filas, PostgreSQL a veces comparaba todas las rifas con todos los ids: 11 segundos con 20.000 rifas en venta."""
    return columna == func.any(func.array(ids.scalar_subquery()))


def _en_todas(listas: list[Any]) -> Any:
    """Los ids que están en todas: se cruzan antes de ir a las filas, no fila por fila."""
    return listas[0] if len(listas) == 1 else intersect(*listas)


def rifas(db: Session, buscadas: Iterable[str]) -> Any:
    return _entre(Rifa.id, _en_todas([_ids_rifas(db, p) for p in buscadas]))


def rifadores(buscadas: Iterable[str]) -> Any:
    return _entre(PerfilRifador.usuario_id, _en_todas([_ids_rifadores(p) for p in buscadas]))


def en_el_nombre(buscadas: Iterable[str]) -> Any:
    """El premio principal las dice todas: esas rifas van primero."""
    return and_(*(_tiene(Rifa.nombre_buscar, p) for p in buscadas))


def nombre_parecido(palabra: str) -> Any:
    """Con `fijar_parecido` antes. Usa los índices."""
    return or_(
        literal(palabra).bool_op("<%")(Rifa.nombre_buscar),
        _entre(Rifa.id, select(PremioRifa.rifa_id).where(literal(palabra).bool_op("<%")(PremioRifa.nombre_buscar))),
    )


def rifador_parecido(palabra: str) -> Any:
    return literal(palabra).bool_op("<%")(PerfilRifador.titular_buscar)


def nombre_empieza(buscadas: Iterable[str]) -> Any:
    primera = next(iter(buscadas))
    return PerfilRifador.titular_buscar.like(f" {_raiz(primera)}%")


# ---- Una letra mal ------------------------------------------------------------------------------------------------

# Las rifas en venta y los rifadores con una palabra parecida. `<%` usa el índice; el orden deja las más cercanas.
_PARECIDAS = text(
    """
    SELECT DISTINCT dice FROM (
        (SELECT p.nombre_buscar AS dice, word_similarity(:palabra, p.nombre_buscar) AS cerca
           FROM premios_rifa p JOIN rifas r ON r.id = p.rifa_id
          WHERE :palabra <% p.nombre_buscar AND r.estado = 'en_venta' ORDER BY 2 DESC LIMIT 40)
        UNION ALL
        (SELECT r.nombre_buscar, word_similarity(:palabra, r.nombre_buscar)
           FROM rifas r
          WHERE :palabra <% r.nombre_buscar AND r.estado = 'en_venta' ORDER BY 2 DESC LIMIT 40)
        UNION ALL
        (SELECT titular_buscar, word_similarity(:palabra, titular_buscar)
           FROM perfiles_rifador
          WHERE :palabra <% titular_buscar AND estado_verificacion = 'aprobada'
          ORDER BY 2 DESC LIMIT 40)
        UNION ALL
        (SELECT ciudad_buscar, word_similarity(:palabra, ciudad_buscar)
           FROM perfiles_rifador
          WHERE :palabra <% ciudad_buscar AND estado_verificacion = 'aprobada' ORDER BY 2 DESC LIMIT 40)
    ) AS todas
    """
)


def fijar_parecido(db: Session, minimo: float) -> None:
    """Solo para esta transacción."""
    db.execute(select(func.set_config("pg_trgm.word_similarity_threshold", str(minimo), True)))


def distancia(a: str, b: str) -> int:
    """Letras que sobran, faltan, cambian o van al revés («lavdaora»)."""
    antes: list[int] = []
    fila = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nueva = [i]
        for j, y in enumerate(b, 1):
            costo = min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (x != y))
            if i > 1 and j > 1 and x == b[j - 2] and a[i - 2] == y:
                costo = min(costo, antes[j - 2] + 1)
            nueva.append(costo)
        antes, fila = fila, nueva
    return fila[-1]


def _mas_cercana(palabra: str, candidatas: Iterable[str]) -> str | None:
    """La palabra real más cercana, completa o a medio escribir. None si ninguna se parece de verdad."""
    permitidas = 1 if len(palabra) < 8 else 2
    mejor: tuple[int, int, str] | None = None
    for c in candidatas:
        if len(c) < 3:
            continue
        completa = distancia(palabra, c)
        comienzo = distancia(palabra, c[: len(palabra)]) if len(c) > len(palabra) else completa
        cerca = min(completa, comienzo)
        if cerca <= permitidas and (mejor is None or (cerca, completa, c) < mejor):
            mejor = (cerca, completa, c)
    return mejor[2] if mejor else None


def _existe(db: Session, palabra: str) -> bool:
    en_venta = select(Rifa.id).where(Rifa.estado == EstadoRifa.EN_VENTA, _entre(Rifa.id, _ids_rifas(db, palabra)))
    return db.scalar(en_venta.limit(1)) is not None or db.scalar(_ids_rifadores(palabra).limit(1)) is not None


def corregir(db: Session, buscadas: list[str]) -> list[str] | None:
    """Arregla solo las palabras que no están en ninguna parte. None si no hay nada que arreglar o no se puede."""
    fijar_parecido(db, PARECIDO_PALABRA)
    conocidas = {
        p
        for texto in (
            *(x.nombre for x in catalogo.todas_las_loterias(db).values() if x.habilitada),
            *(n for c in catalogo.categorias(db, solo_usables=False) for n in (c.nombre, c.grupo_nombre)),
        )
        for p in sencillo(texto).split()
        if p not in _RELLENO
    }
    salida, cambio = [], False
    for palabra in buscadas:
        if len(palabra) < 4 or any(x.isdigit() for x in palabra) or _existe(db, palabra):
            salida.append(palabra)
            continue
        dichas = {p for fila in db.scalars(_PARECIDAS, {"palabra": palabra}) for p in fila.split()}
        real = _mas_cercana(palabra, dichas | conocidas)
        if real is None or real == palabra:
            return None
        salida.append(real)
        cambio = True
    return salida if cambio else None
