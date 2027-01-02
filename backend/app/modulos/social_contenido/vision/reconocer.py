"""Mira las fotos de un video y dice qué producto y qué marca se ven, en qué segundos sale cada premio y de qué tipo es.

Lo que declaró el rifador manda: dentro de la categoría del premio, el modelo solo escoge entre los productos de esa
categoría. Cada respuesta trae su seguridad en puntos básicos; quien la usa decide desde cuánto la cree.

De las personas solo se mira si hay una cara en la foto, para saber si alguien explica. No se reconoce a nadie, no se
guarda su cara y no se dice nada de cómo es.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

import cv2
import numpy as np

from app.modulos.identidad import rostro
from app.modulos.identidad import texto as lector
from app.modulos.identidad.imagen import Foto
from app.modulos.social_contenido.vision import catalogo, modelo, texto
from app.modulos.social_contenido.vision.cuadros import Cuadro

CARA_MINIMA = 0.10  # alto de la cara frente al de la foto: más pequeña es alguien que pasa
LETRAS_MINIMAS = 0.12  # parte de la foto que ocupan los letreros
CAMBIO = 0.25  # desde aquí, dos fotos seguidas muestran partes distintas
LECTURAS = 6  # en cuántas fotos se buscan marcas escritas
CADA = 2  # segundos entre una foto y otra al buscar letreros
IGUALES = 10  # si ningún pedazo cambió más que esto (de 255), la foto dice lo mismo que la anterior
SEGURIDAD_LETRA = 80
LETRAS_GUARDADAS = 2000
# Un premio pequeño en la foto se pierde al mirarla entera: donde no se ve ninguno, se mira por pedazos.
DE_CERCA = 6  # cuántas fotos, como mucho: cada una son cinco miradas más
PEDAZO = 0.6
ESQUINAS = ((0.0, 0.0), (0.4, 0.0), (0.0, 0.4), (0.4, 0.4), (0.2, 0.2))
SEGURO_DE_CERCA = 0.9
SE_VE_CLARO = 0.95  # de cada momento. Con 0,5, una foto cualquiera hacía de segundo momento 15 de cada 100 veces
SEGUIDO = 2.0  # segundos que tiene que verse: un cartel de un instante no llega
ALREDEDOR = 3.5  # si no se sabe cuánto duró, se miran más fotos a estos segundos de donde salió
DE_MAS = 6  # cuántas, como mucho, en todo el video
UN_MOMENTO_PB = 5000  # tope si el premio sale en un solo momento: un cartel o una foto que pasó
CONTRADICE_PB = 5000  # desde aquí, ver otro producto de la categoría manda el video a una persona


@dataclass(frozen=True)
class Premio:
    id: str
    categoria: str | None
    producto: str | None = None  # lo que ya se sabe por lo que declaró


@dataclass(frozen=True)
class Hallazgo:
    codigo: str
    seguridad_pb: int
    segundos: tuple[int, ...] = ()


@dataclass
class Visto:
    cuadros: int
    productos: dict[str, Hallazgo] = field(default_factory=dict)  # por id de premio
    marcas: dict[str, Hallazgo] = field(default_factory=dict)  # por id de premio
    partes: dict[str, tuple[int, int, int]] = field(default_factory=dict)  # id de premio: desde, hasta, seguridad
    # Con cuánto se puede dar por seguro sin que lo mire nadie: solo con la foto entera, y cero si ve otro producto.
    seguras: dict[str, int] = field(default_factory=dict)
    de_cerca: set[str] = field(default_factory=set)  # premios cuyo producto solo se vio por pedazos: se sugiere
    un_momento: set[str] = field(default_factory=set)  # premios que salen en un solo momento: los mira una persona
    contrario: dict[str, Hallazgo] = field(default_factory=dict)  # el producto que sí se ve, si es otro
    # Lo que dice el parecido con sus fotos aprobadas: desde, hasta y seguridad, que es cero si se ve otro producto.
    fotos: dict[str, tuple[int, int, int]] = field(default_factory=dict)
    formato: Hallazgo = Hallazgo("otro", 0)
    otros: list[Hallazgo] = field(default_factory=list)  # productos que se ven y no son de la rifa
    letreros: str = ""  # lo escrito en el video, tal como se lee
    pantalla: list[tuple[int, str]] = field(default_factory=list)  # segundo y lo que dice esa foto


def _pb(x: float) -> int:
    return max(0, min(10000, round(float(x) * 10000)))


def mirar(
    cuadros: list[Cuadro],
    duracion: int,
    premios: list[Premio],
    e: np.ndarray | None = None,
    todos: list[Cuadro] | None = None,
    dice: str = "",
    e_todos: np.ndarray | None = None,
    mas: Callable[[list[float]], list[Cuadro]] | None = None,
) -> Visto:
    """`e`: las mismas fotos ya convertidas por `modelo.convertir`, si se tienen. `todos`: más fotos del mismo video,
    para no perderse un letrero corto. `dice`: lo que se oye, que cuenta como un lugar más donde está la marca.
    `e_todos`: las de `todos`, convertidas. `mas`: abre el video en otros segundos, para saber cuánto duró lo que salió
    un momento."""
    visto = Visto(len(cuadros))
    e = modelo.convertir([c.foto for c in cuadros]) if e is None else e
    segundos = np.array([c.segundo for c in cuadros])
    enteros = modelo.productos(e)
    parecidos = _de_cerca(cuadros, enteros, {p.categoria for p in premios})
    for p in premios:
        if p.producto is None or catalogo.PRODUCTO[p.producto].frases:
            entera, cerca = (_producto(x, segundos, p.categoria) for x in (enteros, parecidos))
            h = entera or cerca
            if h is not None:
                visto.productos[p.id] = h
            if entera is None and cerca is not None:
                visto.de_cerca.add(p.id)
            # En un combo, el otro celular que se ve puede ser el otro premio.
            suyos = {x.producto for x in premios if x.categoria == p.categoria}
            otros = [x for x in (entera, cerca) if None not in suyos and x is not None and x.codigo not in suyos]
            if otros and max(x.seguridad_pb for x in otros) >= CONTRADICE_PB:
                visto.contrario[p.id] = max(otros, key=lambda x: x.seguridad_pb)
    visto.partes = _partes(parecidos, segundos, duracion, premios)
    solas = _partes(enteros, segundos, duracion, premios)
    visto.seguras = {
        i: 0 if i in visto.contrario else min(x[2], solas.get(i, (0, 0, 0))[2]) for i, x in visto.partes.items()
    }
    # Con dos fotos claras, una puede ser otra cosa: si se puede medir cuánto duró, se mide.
    se_mide = bool(todos) and e_todos is not None
    visto.un_momento = _en_un_momento(enteros, premios, 3 if se_mide else 2) & set(visto.partes)
    if visto.un_momento and todos and e_todos is not None:
        dudosos = {i for i in visto.un_momento if visto.seguras[i] > UN_MOMENTO_PB}
        son = [c.segundo for c in todos]
        visto.un_momento -= _duran(son, modelo.productos(e_todos), premios, dudosos, mas)
    letras, visto.letreros, visto.pantalla = _letreros(cuadros, todos or cuadros, duracion)
    visto.marcas = _marcas([*letras, (texto.llano(dice), 0.0)], premios)
    visto.otros = _otros(enteros, segundos, {p.categoria for p in premios})
    visto.formato = _formato(cuadros, e, enteros, letras)
    return visto


def _columnas(categorias: set[str | None]) -> list[int]:
    return [i for i, p in enumerate(catalogo.visibles()) if p.categoria in categorias]


def _pedazos(foto: Foto) -> list[Foto]:
    alto, ancho = foto.shape[:2]
    return [
        foto[int(y * alto) : int((y + PEDAZO) * alto), int(x * ancho) : int((x + PEDAZO) * ancho)] for y, x in ESQUINAS
    ]


def _de_cerca(cuadros: list[Cuadro], parecidos: np.ndarray, categorias: set[str | None]) -> np.ndarray:
    """Los mismos parecidos, pero las fotos donde no se veía ningún premio dicen lo de su mejor pedazo. Un pedazo solo
    puede engañar: cuenta si en otra foto, entera o de cerca, se ve ese mismo producto."""
    columnas = _columnas(categorias)
    if not columnas:
        return parecidos
    suyas = [*columnas, -1]
    p = modelo.proporciones(parecidos[:, suyas])
    sin = np.flatnonzero(p[:, -1] >= 0.5)
    if not len(sin):
        return parecidos
    if len(sin) > DE_CERCA:
        sin = sin[np.linspace(0, len(sin) - 1, DE_CERCA).round().astype(int)]
    filas = modelo.productos(modelo.convertir([x for i in sin for x in _pedazos(cuadros[i].foto)]))
    de_cerca = modelo.proporciones(filas[:, suyas])[:, :-1].reshape(len(sin), len(ESQUINAS), -1)
    halladas = {}
    for n, i in enumerate(sin):
        pedazo, producto = np.unravel_index(int(de_cerca[n].argmax()), de_cerca[n].shape)
        if de_cerca[n, pedazo, producto] >= SEGURO_DE_CERCA:
            halladas[int(i)] = (int(producto), filas[n * len(ESQUINAS) + int(pedazo)])
    veces = [int(c) for c in p[p[:, -1] < 0.5][:, :-1].argmax(axis=1)] + [c for c, _ in halladas.values()]
    salida = parecidos.copy()
    for i, (producto, fila) in halladas.items():
        if veces.count(producto) >= 2:
            salida[i] = fila
    return salida


def _producto(parecidos: np.ndarray, segundos: np.ndarray, categoria: str | None) -> Hallazgo | None:
    """El producto de esa categoría que más se ve. Las fotos donde no se ve ninguno no cuentan."""
    columnas = _columnas({categoria})
    return _el_que_mas(parecidos, segundos, [*columnas, -1]) if columnas else None


def _el_que_mas(parecidos: np.ndarray, segundos: np.ndarray, columnas: list[int]) -> Hallazgo | None:
    """`columnas`: las que compiten; la última es «no se ve ninguno»."""
    suyos = parecidos[:, columnas]
    p = modelo.proporciones(suyos)
    con = p[:, -1] < 0.5
    if not con.any():
        return None
    # Varias fotos que coinciden pesan como su promedio: una sola muy segura no le gana a las demás.
    juntas = modelo.proporciones(suyos[con].mean(axis=0, keepdims=True))[0]
    i = int(juntas[:-1].argmax())
    # Si se ve en menos de la cuarta parte del video, pudo ser algo que pasó por detrás.
    seguridad = float(juntas[i]) * min(1.0, 0.6 + 1.6 * float(con.mean()))
    donde = tuple(int(s) for s in segundos[con & (p[:, :-1].argmax(axis=1) == i)])
    return Hallazgo(catalogo.visibles()[columnas[i]].codigo, _pb(seguridad), donde)


def columnas(categoria: str | None) -> list[int]:
    """Las del reconocedor para esa categoría. Vacía si el catálogo no la trae."""
    return _columnas({categoria})


def que_es(parecidos: np.ndarray, categoria: str | None) -> tuple[Hallazgo | None, np.ndarray]:
    """Qué producto se ve y en qué fotos se ve alguno. Si la categoría no está en el catálogo, entre todos."""
    suyas = [*(columnas(categoria) or range(len(catalogo.visibles()))), -1]
    con = modelo.proporciones(parecidos[:, suyas])[:, -1] < 0.5
    return _el_que_mas(parecidos, np.zeros(len(parecidos)), suyas), con


def _partes(
    parecidos: np.ndarray, segundos: np.ndarray, duracion: int, premios: list[Premio]
) -> dict[str, tuple[int, int, int]]:
    """En qué segundos sale cada premio."""
    repartidos = _repartir(parecidos, premios)
    if repartidos is None:
        return {}
    ids, p = repartidos
    cual = p.argmax(axis=1)
    medio = duracion / len(segundos) / 2
    salida = {}
    for n, ident in enumerate(ids):
        suyas = np.flatnonzero(cual == n)
        if not len(suyas):
            continue
        tramos = np.split(suyas, np.flatnonzero(np.diff(suyas) > 2) + 1)  # una foto dudosa en medio no lo corta
        t = max(tramos, key=len)
        desde = max(0, round(float(segundos[t[0]]) - medio))
        hasta = min(duracion, max(desde + 1, round(float(segundos[t[-1]]) + medio)))
        salida[ident] = (desde, hasta, _pb(float(p[t, n].mean())))
    return salida


def _en_un_momento(parecidos: np.ndarray, premios: list[Premio], fotos: int) -> set[str]:
    """Los premios que no se ven claro en `fotos` fotos, dos de ellas separadas, con otra en medio. Dos seguidas son el
    mismo momento."""
    repartidos = _repartir(parecidos, premios)
    if repartidos is None:
        return set()
    ids, p = repartidos
    veces = [np.flatnonzero(p[:, n] >= SE_VE_CLARO) for n in range(len(ids))]
    return {i for i, v in zip(ids, veces, strict=True) if len(v) < fotos or v[-1] - v[0] < 2}


def _duran(
    segundos: Sequence[float],
    parecidos: np.ndarray,
    premios: list[Premio],
    dudosos: set[str],
    mas: Callable[[list[float]], list[Cuadro]] | None,
) -> set[str]:
    """De los `dudosos`, los que se ven claro al menos `SEGUIDO` segundos. Primero con las fotos que ya se convirtieron;
    si no alcanza, con otras alrededor de donde sale."""
    repartidos = _repartir(parecidos, premios)
    if repartidos is None:
        return set()
    ids, p = repartidos
    t = np.array(segundos)
    duran = {i for i in dudosos if _seguido(t, p[:, ids.index(i)])}
    faltan = sorted(dudosos - duran)
    if mas is None:
        return duran
    for i in faltan:
        n = ids.index(i)
        otras = mas(_alrededor(t, p[:, n], DE_MAS // len(faltan)))
        nuevas = _repartir(modelo.productos(modelo.convertir([c.foto for c in otras])), premios) if otras else None
        if nuevas is None:
            continue
        juntos = np.concatenate([t, [c.segundo for c in otras]])
        orden = np.argsort(juntos)
        if _seguido(juntos[orden], np.concatenate([p[:, n], nuevas[1][:, n]])[orden]):
            duran.add(i)
    return duran


def _seguido(segundos: np.ndarray, p: np.ndarray) -> bool:
    """¿Se ve claro en tres fotos o más que abarcan `SEGUIDO` segundos, y en la mayoría de las que hay en medio?"""
    claras = p >= SE_VE_CLARO
    donde = np.flatnonzero(claras)
    return any(
        segundos[b] - segundos[a] >= SEGUIDO and claras[a : b + 1].sum() >= 3 and claras[a : b + 1].mean() > 0.5
        for a in donde
        for b in donde[donde > a]
    )


def _alrededor(segundos: np.ndarray, p: np.ndarray, cuantas: int) -> list[float]:
    """A mitad de los huecos más grandes que quedan cerca de donde mejor se ve."""
    centro = segundos[int(p.argmax())]
    cerca = [float(s) for s in segundos[np.abs(segundos - centro) <= ALREDEDOR]]
    salida: list[float] = []
    while len(salida) < cuantas and len(cerca) > 1:
        i = int(np.diff(cerca).argmax())
        salida.append((cerca[i] + cerca[i + 1]) / 2)
        cerca.insert(i + 1, salida[-1])
    return salida


def _repartir(parecidos: np.ndarray, premios: list[Premio]) -> tuple[list[str], np.ndarray] | None:
    """Por foto, cuánto es de cada premio; la última columna, de ninguno. Dos premios que se ven igual (dos celulares)
    no se separan: lo dice alguien."""
    grupos: dict[str, tuple[int, ...]] = {}
    for p in premios:
        cols = _columnas({p.categoria})
        if p.producto and catalogo.PRODUCTO[p.producto].frases:
            cols = [i for i in cols if catalogo.visibles()[i].codigo == p.producto]
        grupos[p.id] = tuple(cols)
    usadas = [c for cols in grupos.values() for c in cols]
    if any(not cols for cols in grupos.values()) or len(usadas) != len(set(usadas)):
        return None
    ids = list(grupos)
    por_premio = np.stack([parecidos[:, list(grupos[i])].max(axis=1) for i in ids] + [parecidos[:, -1]], axis=1)
    return ids, modelo.proporciones(por_premio)


def _cambio(antes: np.ndarray, ahora: np.ndarray) -> bool:
    """¿Cambió algún pedazo de la foto? Un letrero pequeño cambia poco la foto entera, pero mucho su pedazo."""
    if antes.shape != ahora.shape:
        return True
    resta = cv2.absdiff(antes, ahora).astype(np.float32)
    return float(cv2.boxFilter(resta, -1, (8, 8)).max()) > IGUALES


def _letreros(
    cuadros: list[Cuadro], todos: list[Cuadro], duracion: int
) -> tuple[list[tuple[str, float]], str, list[tuple[int, str]]]:
    """Por cada una de las `LECTURAS` fotos de siempre: lo que dice, en `llano`, y qué parte de la foto ocupa. Todo lo
    escrito, sin repetir, y en qué segundo se leyó cada cosa: eso se busca cada `CADA` segundos."""
    fijas = cuadros[:: max(1, len(cuadros) // LECTURAS)][:LECTURAS]
    otras = todos[:: max(1, CADA * len(todos) // max(duracion, 1))]
    medidas: dict[float, tuple[str, float]] = {}
    pantalla = []
    dicho: dict[str, None] = {}
    leida: np.ndarray | None = None
    son = {c.segundo for c in fijas}
    for c in sorted({c.segundo: c for c in [*otras, *fijas]}.values(), key=lambda c: c.segundo):
        chica = cv2.cvtColor(
            cv2.resize(c.foto, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY
        )
        if c.segundo not in son and leida is not None and not _cambio(leida, chica):
            continue
        leida = chica
        renglones = [r for r in lector.letreros(c.foto) if r.seguridad >= SEGURIDAD_LETRA]
        alto, ancho = c.foto.shape[:2]
        area = sum((r.x2 - r.x1) * r.alto for r in renglones) / (alto * ancho)  # la foto ya viene de 960 o menos
        if c.segundo in son:
            medidas[c.segundo] = (texto.llano(" ".join(r.texto for r in renglones)), float(area))
        dicho.update(dict.fromkeys(r.texto for r in renglones))
        if renglones:
            pantalla.append((int(c.segundo), " ".join(r.texto for r in renglones)[:LETRAS_GUARDADAS]))
    return [medidas[c.segundo] for c in fijas], " ".join(dicho)[:LETRAS_GUARDADAS], pantalla


def _marcas(letras: list[tuple[str, float]], premios: list[Premio]) -> dict[str, Hallazgo]:
    """La marca escrita en el producto o en un letrero. Leerla en una sola foto no basta para creerla."""
    salida = {}
    for p in premios:
        if p.categoria is None or sum(1 for x in premios if x.categoria == p.categoria) > 1:
            continue
        veces: dict[str, int] = {}
        for dice, _ in letras:
            for m in texto.marcas(dice, p.categoria, con_modelos=False):
                veces[m] = veces.get(m, 0) + 1
        if not veces:
            continue
        mejor = max(veces, key=lambda m: veces[m])
        resto = sum(veces.values()) - veces[mejor]
        seguridad = {1: 0.6, 2: 0.9}.get(veces[mejor], 0.96) * veces[mejor] / (veces[mejor] + resto)
        salida[p.id] = Hallazgo(mejor, _pb(seguridad))
    return salida


def _otros(parecidos: np.ndarray, segundos: np.ndarray, suyas: set[str | None]) -> list[Hallazgo]:
    """Lo que se ve y no es de la rifa. Solo lo mira el equipo."""
    p = modelo.proporciones(parecidos)
    salida = []
    for i, x in enumerate(catalogo.visibles()):
        donde = p[:, i] >= 0.85
        if x.categoria not in suyas and donde.sum() >= 2:
            salida.append(Hallazgo(x.codigo, _pb(p[donde, i].mean()), tuple(int(s) for s in segundos[donde])))
    return sorted(salida, key=lambda h: -len(h.segundos))[:3]


def _formato(cuadros: list[Cuadro], e: np.ndarray, parecidos: np.ndarray, letras: list[tuple[str, float]]) -> Hallazgo:
    """De qué tipo es el video, por lo que se cuenta en las fotos: caras, letreros, uso y cuánto cambia."""
    conletras = float(np.mean([area >= LETRAS_MINIMAS for _, area in letras])) if letras else 0.0
    caras = float(
        np.mean([any(r.alto >= CARA_MINIMA * c.foto.shape[0] for r in rostro.caras(c.foto)) for c in cuadros])
    )
    tres = [catalogo.FORMATO[f].frases for f in ("producto_de_cerca", "persona_explica", "prueba_en_uso")]
    uso = float(modelo.proporciones(np.stack([modelo.parecido(e, f) for f in tres], axis=1))[:, 2].mean())
    con_producto = float((modelo.proporciones(parecidos)[:, -1] < 0.5).mean())
    cambia = float(np.mean(1 - (e[1:] * e[:-1]).sum(axis=1) >= CAMBIO)) if len(e) > 1 else 0.0
    notas = {
        "texto_y_musica": conletras * (1 - caras),
        "persona_explica": caras,
        "prueba_en_uso": uso * (1 - 0.5 * caras),
        "recorrido_detalles": con_producto * (1 - caras) * (1 - uso) * min(1.0, 2 * cambia),
        "producto_de_cerca": con_producto * (1 - caras) * (1 - uso) * (1 - min(1.0, 2 * cambia)),
    }
    mejor = max(notas, key=lambda k: notas[k])
    return Hallazgo(mejor, _pb(notas[mejor])) if notas[mejor] >= 0.4 else Hallazgo("otro", 0)
