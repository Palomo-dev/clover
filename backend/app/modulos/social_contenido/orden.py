"""El orden de «Para ti»: primero se quita lo que la persona no puede comprar y lo que pidió no ver, y luego se ordena.

    100 = le gusta 35 + cierra pronto 15 + le interesa a mucha gente 15 + es nueva 15 + lo sigue 10 + variedad 10

- **Le gusta**: el gusto de la persona por la categoría del premio, afinado por el producto, la marca, el tipo de video
  que más ve (`vision/`) y, con el interruptor de abajo, para qué sirve el premio según lo que se dice
  (`escucha/temas.py`). Dentro de cada parte de la lista, también por cuánto se parece a los que le gustaron. Un combo
  entra por el premio que más le interese; tener más premios no suma.
- **Cierra pronto**: completo en los últimos 3 días de venta y baja hasta cero a los 30. Si ya sabemos qué le gusta,
  solo cuenta en eso.
- **Le interesa a mucha gente**: personas distintas que compraron o preguntaron (ver `gustos.tomar_pulso`).
- **Es nueva**: publicada hace 48 horas o menos.
- **Sigue al rifador**: lo eligió la persona; cuenta aunque no quiera que aprendamos de lo que hace.
- **Variedad**: al armar la lista, sube lo que no se parece a lo último que salió.
- Si dijo «No me interesa» por el precio, las rifas con el boleto igual o más caro quedan con `QUEDA` de sus puntos;
  si lo dijo por ser combo, los combos. Bajan, no desaparecen.

Lo que la persona ya vio sale después de todo lo que no ha visto, con sus mismos puntos: no desaparece.

Con `soc_feed_temas_y_estrenos` encendido (de fábrica está apagado) cuenta lo que se dice en los videos, y uno de cada
diez puestos es para un estreno: un video nuevo que casi nadie ha visto, aunque no sea de lo que más le gusta. Le sale a
todos, también a quien no tiene cuenta o todavía no conocemos: así más videos nuevos los ve alguien el primer día. No
sale lo que la persona pidió ver menos, ni nada a quien apagó «nuevas».

Si a la persona le tocó una prueba con la red (`red_gustos.py`), la mitad de «le gusta» la pone la red.

Nunca salen más de dos videos seguidos del mismo rifador si hay otros, y uno de cada diez es de algo distinto a lo de
siempre. Nadie paga por salir primero. Entre los que le gustan igual y quedan casi iguales (`CASI` puntos o menos), cuál
va antes cambia con cada persona y cada vez que abre: si no, a todos les saldrían los mismos y los demás no los vería
nadie. Lo que sabemos que le gusta más nunca se decide a la suerte.

La base ordena por partes (`MAXIMO` videos) y esa parte se guarda: lo que ya le salió no se repite mientras baja. Si
en ese rato aprendimos algo de lo que le gusta, lo que falta se vuelve a ordenar (`salieron`).
"""

import hashlib
import random
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

import numpy as np
from sqlalchemy import Numeric, and_, case, cast, exists, func, literal, or_, select
from sqlalchemy.orm import Session

from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifas import lugares, premios
from app.modulos.rifas.modelos import EstadoRifa, PremioRifa, Rifa
from app.modulos.social_contenido import comun, prueba_orden, red_gustos, relaciones
from app.modulos.social_contenido.gustos import Gusto
from app.modulos.social_contenido.modelos import (
    Descarte,
    EstadoVideo,
    ListaDescubrir,
    PremioDetalle,
    PulsoRifa,
    Seguimiento,
    Video,
    VideoContenido,
    Vista,
)
from app.modulos.social_contenido.vision import copias, modelo

MAXIMO = 200
VENTANA = 30  # cuántos se comparan para elegir el siguiente
CASI = 4.0  # puntos: con esta diferencia o menos son casi iguales; menos que cambiar de rifador o de categoría (5)
SEGUIDOS = 2
CADA_DISTINTO = 10
ESTRENO_VISTAS = 30  # con más, ya no es de estreno
PUESTO_ESTRENO = 4  # el quinto de cada diez
MINUTOS_COMPARTIDA = 5
QUEDA = Decimal("0.3")
# Cuánto pesa cada cosa en el detalle, y cuánto puede mover el detalle al gusto por la categoría.
DETALLE = {"producto": Decimal("0.60"), "marca": Decimal("0.25"), "formato": Decimal("0.15"), "tema": Decimal("0.25")}
AFINA = Decimal("0.5")
PARA_COMPARAR = 4  # videos de la misma categoría para poder decir cuál se parece más
YA_VISTO = Decimal(1000)  # más que todos los puntos juntos: lo visto va detrás de lo que no ha visto
PARTES = ("gusto", "cierra_pronto", "interesa", "nueva", "siguiendo", "variedad")
_PARTES_DE_CINCO = ("gusto", "cierra_pronto", "interesa", "nueva", "variedad")  # las listas de antes del sexto peso
CLAVES_PESO = {
    "gusto": "soc_feed_peso_gusto",
    "cierra_pronto": "soc_feed_peso_cierra_pronto",
    "interesa": "soc_feed_peso_interesa",
    "nueva": "soc_feed_peso_nueva",
    "siguiendo": "soc_feed_peso_siguiendo",
    "variedad": "soc_feed_peso_variedad",
}


def partes_de(numeros: list[float]) -> dict[str, float]:
    """Los puntos guardados en una lista, por su nombre."""
    nombres = PARTES if len(numeros) == len(PARTES) else _PARTES_DE_CINCO
    puntos = dict(zip(nombres, numeros, strict=True))
    return {k: puntos.get(k, 0.0) for k in PARTES}


def pesos(db: Session) -> dict[str, float]:
    """Los seis pesos, llevados a 100 por si alguno se cambió suelto."""
    valores = comun.parametros(db, CLAVES_PESO.values())
    crudos = {k: float(valores[c]) for k, c in CLAVES_PESO.items()}
    total = sum(crudos.values()) or 1.0
    return {k: v * 100 / total for k, v in crudos.items()}


def pesos_para(db: Session, visor: Usuario | None, entrar: bool = False) -> dict[str, float]:
    """Los de todos o, si a esta persona le tocó la prueba en curso, los que se prueban."""
    probados = prueba_orden.pesos_de(db, visor, entrar)
    if probados is None:
        return pesos(db)
    return {k: float(probados[k]) for k in PARTES} | ({"red": 1.0} if probados.get("red") else {})


def filtros_publicos(visor_id: uuid.UUID | None, donde: LugarPersona | None = None) -> list[Any]:
    """`donde`: solo las rifas que se venden en ese lugar. Sin él, las de cualquier lugar."""
    condiciones = [Video.estado == EstadoVideo.PUBLICADO, Rifa.estado == EstadoRifa.EN_VENTA]
    if donde is not None:
        condiciones.append(lugares.filtro(donde))
    if visor_id is not None:
        condiciones.append(~Video.rifador_id.in_(relaciones.ids_bloqueados_con_sub(visor_id)))
    return condiciones


def _alias(db: Session) -> dict[str, list[str]]:
    """Código de categoría → cómo puede estar escrita en el premio (nombre o código, en minúsculas)."""
    return {c.codigo: [c.codigo, c.nombre.lower()] for c in catalogo.categorias(db, solo_usables=False)}


def _de_lista(columna: Any, pesos_: dict[str, float]) -> Any:
    if not pesos_:
        return literal(Decimal(0))
    return case(*((columna == c, Decimal(str(p))) for c, p in sorted(pesos_.items())), else_=Decimal(0))


def _afinar(peso: Any, detalle: Any) -> Any:
    """El producto, la marca y el tipo de video suben o bajan lo que ya dice la categoría, como mucho a la mitad del
    camino. Si la categoría no le gusta, no hay nada que afinar."""
    return case(
        (peso <= 0, peso),
        (detalle >= 0, peso + (1 - peso) * AFINA * detalle),
        else_=peso * (1 + AFINA * detalle),
    )


def _gusto_por_rifa(db: Session, gusto: Gusto) -> Any | None:
    """Cuánto le gusta cada rifa: lo del premio que más le gusta. Se saca una vez por rifa y no por cada video."""
    alias = _alias(db)
    categoria = func.lower(PremioRifa.categoria)
    # Solo las columnas que se necesitan: quien no tiene detalle aprendido no paga por mirarlo.
    productos, marcas = gusto.detalle.get("producto", {}), gusto.detalle.get("marca", {})
    casos = [(categoria.in_(alias[c]), Decimal(str(w))) for c, w in gusto.pesos.items() if c in alias]
    if not casos:
        return None
    suyas = [n for c in gusto.pesos if c in alias for n in alias[c]]
    peso: Any = case(*casos, else_=Decimal(0))
    q = select(PremioRifa.rifa_id)
    if productos or marcas:
        q = q.outerjoin(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        peso = _afinar(
            peso,
            _de_lista(PremioDetalle.producto, productos) * DETALLE["producto"]
            + _de_lista(PremioDetalle.marca, marcas) * DETALLE["marca"],
        )
    return (
        q.add_columns(func.max(peso).label("peso")).where(categoria.in_(suyas)).group_by(PremioRifa.rifa_id).subquery()
    )


def _sql_puntos(
    db: Session, gusto: Gusto, t0: datetime, por_rifa: Any | None, visor_id: uuid.UUID | None, p: dict[str, float]
) -> dict[str, Any]:
    t = literal(t0)
    interes: Any = literal(Decimal(0)) if por_rifa is None else func.coalesce(por_rifa.c.peso, Decimal(0))
    formatos, de_que = gusto.detalle.get("formato", {}), gusto.detalle.get("tema", {})
    if por_rifa is not None and (formatos or de_que):
        # Un video habla de dos temas como mucho: cuenta el que más le guste.
        suyos = sorted(de_que.items(), key=lambda x: -x[1])
        casos = [(VideoContenido.temas.has_key(c), Decimal(str(p))) for c, p in suyos]
        tema: Any = case(*casos, else_=Decimal(0)) if casos else literal(Decimal(0))
        del_video = (
            select(_de_lista(VideoContenido.formato, formatos) * DETALLE["formato"] + tema * DETALLE["tema"])
            .where(VideoContenido.video_id == Video.id)
            .correlate(Video)
            .scalar_subquery()
        )
        interes = _afinar(interes, func.coalesce(del_video, Decimal(0)))
    dias = func.extract("epoch", Rifa.cierre_ventas_en - t) / 86400
    v = comun.parametros(db, ("soc_feed_cierre_dias_pleno", "soc_feed_cierre_dias_cero", "soc_feed_nueva_horas"))
    pleno = Decimal(str(v["soc_feed_cierre_dias_pleno"]))
    cero = max(Decimal(str(v["soc_feed_cierre_dias_cero"])), pleno + 1)
    cierre: Any = func.coalesce(func.greatest(0, func.least(1, (cero - dias) / (cero - pleno))), 0)
    if gusto.conocido:
        cierre = case((interes > 0, cierre), else_=0)
    if not gusto.cierran_pronto:
        cierre = literal(0)
    horas = int(v["soc_feed_nueva_horas"])
    nueva: Any = case((Video.publicado_en >= t0 - timedelta(hours=horas), 1), else_=0) if gusto.nuevas else literal(0)
    # Con «Aprender de lo que hago» apagado solo cuentan lo elegido, el lugar y las fechas.
    gente: Any = func.coalesce(PulsoRifa.interes, 0) if gusto.aprende else literal(0)
    seguido: Any = literal(0)
    if visor_id is not None:
        sigue = select(Seguimiento.seguido_id).where(Seguimiento.seguidor_id == visor_id)
        seguido = case((Video.rifador_id.in_(sigue), 1), else_=0)
    crudos = {"gusto": interes, "cierra_pronto": cierre, "interesa": gente, "nueva": nueva, "siguiendo": seguido}
    queda = _cuanto_queda(gusto)
    return {k: func.round(cast(v, Numeric(12, 6)) * Decimal(str(p[k])) * queda, 4) for k, v in crudos.items()}


def _cuanto_queda(gusto: Gusto) -> Any:
    """1, o `QUEDA` si la rifa es de lo que la persona dijo que no le interesa."""
    no_quiere = []
    if gusto.precio_desde is not None:
        no_quiere.append(Rifa.precio_boleto >= gusto.precio_desde)
    if gusto.sin_combos:
        combos = select(PremioRifa.rifa_id).group_by(PremioRifa.rifa_id).having(func.count() > 1)
        no_quiere.append(Rifa.id.in_(combos))
    return case((or_(*no_quiere), QUEDA), else_=Decimal(1)) if no_quiere else Decimal(1)


@dataclass
class Fila:
    video_id: uuid.UUID
    codigo: str
    rifa_id: uuid.UUID
    rifador_id: uuid.UUID
    publicado_en: datetime
    base: Decimal
    partes: dict[str, float]
    detalle: str | None = None  # «producto:moto-deportiva»: lo que explica por qué le gusta este premio y no otro
    tema: str | None = None  # para qué sirve el premio, si eso también contó: «trabajar»
    categoria: str | None = None  # la que más le gusta de la rifa; si ninguna, la del primer premio
    distinto: bool = False


def _consultar(
    db: Session,
    gusto: Gusto,
    condiciones: list[Any],
    t0: datetime,
    limite: int,
    corte: dict[str, Any] | None,
    visor_id: uuid.UUID | None,
    p: dict[str, float],
    primero: Any | None = None,
) -> list[Fila]:
    """De más a menos puntos. `primero`: lo que va antes que los puntos, de menos a más."""
    por_rifa = _gusto_por_rifa(db, gusto)
    partes = _sql_puntos(db, gusto, t0, por_rifa, visor_id, p)
    total = sum(partes.values(), start=literal(Decimal(0)))
    if visor_id is not None:
        # Con IN y no con EXISTS: la base arma una sola vez lo que la persona ya vio.
        # Con t0: lo que ve mientras baja no cambia de lugar.
        vistos = select(Vista.video_id).where(Vista.usuario_id == visor_id, Vista.vista_en < t0)
        total = total - case((Video.id.in_(vistos), YA_VISTO), else_=Decimal(0))
    # Se ordena por fuera para que el corte use los mismos puntos ya redondeados.
    q = (
        select(
            Video.id,
            Video.codigo,
            Video.rifa_id,
            Video.rifador_id,
            Video.publicado_en,
            total.label("base"),
            *(v.label(k) for k, v in partes.items()),
            *([] if primero is None else [primero.label("primero")]),
        )
        .join(Rifa, Rifa.id == Video.rifa_id)
        .outerjoin(PulsoRifa, PulsoRifa.rifa_id == Rifa.id)
        .where(*condiciones)
    )
    if por_rifa is not None:
        q = q.outerjoin(por_rifa, por_rifa.c.rifa_id == Rifa.id)
    if gusto.nunca:
        alias = _alias(db)
        vetadas = [n for c in gusto.nunca for n in alias.get(c, [])]
        # Un combo sigue saliendo si tiene algún premio que la persona no haya vetado.
        q = q.where(
            exists().where(
                PremioRifa.rifa_id == Rifa.id,
                func.coalesce(func.lower(PremioRifa.categoria), "").not_in(vetadas),
            )
        )
    s = q.subquery()
    q2 = select(s)
    if corte is not None:
        base, publicado = Decimal(corte["s"]), datetime.fromisoformat(corte["p"])
        q2 = q2.where(
            or_(
                s.c.base < base,
                and_(s.c.base == base, s.c.publicado_en < publicado),
                and_(s.c.base == base, s.c.publicado_en == publicado, s.c.codigo < corte["c"]),
            )
        )
    antes = [] if primero is None else [s.c.primero]
    filas = db.execute(
        q2.order_by(*antes, s.c.base.desc(), s.c.publicado_en.desc(), s.c.codigo.desc()).limit(limite)
    ).all()
    return [
        Fila(
            f.id,
            f.codigo,
            f.rifa_id,
            f.rifador_id,
            f.publicado_en,
            f.base,
            {k: float(getattr(f, k)) for k in partes},
        )
        for f in filas
    ]


def _poner_categorias(db: Session, filas: list[Fila], gusto: Gusto) -> None:
    codigos = premios.codigos_categoria(db)
    por_rifa: dict[uuid.UUID, list[str]] = {}
    detalles: dict[tuple[uuid.UUID, str], str] = {}
    for rifa_id, categoria, producto, marca in db.execute(
        select(PremioRifa.rifa_id, PremioRifa.categoria, PremioDetalle.producto, PremioDetalle.marca)
        .outerjoin(PremioDetalle, PremioDetalle.premio_id == PremioRifa.id)
        .where(PremioRifa.rifa_id.in_({f.rifa_id for f in filas}))
        .order_by(PremioRifa.orden)
    ):
        codigo = codigos.get((categoria or "").lower())
        if codigo and codigo not in gusto.nunca:
            por_rifa.setdefault(rifa_id, []).append(codigo)
            for tipo, valor in (("producto", producto), ("marca", marca)):
                if gusto.detalle.get(tipo, {}).get(valor, 0) >= 0.25:
                    detalles.setdefault((rifa_id, codigo), f"{tipo}:{valor}")
    for f in filas:
        suyas = por_rifa.get(f.rifa_id, [])
        f.categoria = max(suyas, key=lambda c: gusto.pesos.get(c, 0.0), default=None)
        f.detalle = detalles.get((f.rifa_id, f.categoria)) if f.categoria else None
    de_que = {c: p for c, p in gusto.detalle.get("tema", {}).items() if p >= 0.25}
    con_gusto = {f.video_id: f for f in filas if f.partes["gusto"] > 0} if de_que else {}
    if con_gusto:
        for video_id, suyos in db.execute(
            select(VideoContenido.video_id, VideoContenido.temas).where(
                VideoContenido.video_id.in_(con_gusto), VideoContenido.temas != {}
            )
        ):
            con_gusto[video_id].tema = max((c for c in suyos if c in de_que), key=lambda c: de_que[c], default=None)


def _por_parecido(db: Session, filas: list[Fila], gusto: Gusto, tope: float) -> None:
    """Entre los de una misma categoría, sube el que se ve como los que le gustaron y baja el que menos. Se comparan
    entre ellos: el número suelto no dice nada, porque todas las motos se parecen."""
    grupos: dict[str, list[Fila]] = {}
    for f in filas:
        if f.categoria in gusto.parecido and f.partes["gusto"] > 0:
            grupos.setdefault(f.categoria, []).append(f)
    grupos = {c: g for c, g in grupos.items() if len(g) >= PARA_COMPARAR}
    if not grupos:
        return
    ids = [f.video_id for g in grupos.values() for f in g]
    vectores: dict[uuid.UUID, bytes] = dict(
        db.execute(
            select(VideoContenido.video_id, VideoContenido.vector).where(
                VideoContenido.video_id.in_(ids), VideoContenido.vector.is_not(None)
            )
        ).all()
    )
    for categoria, todas in grupos.items():
        suyas = [f for f in todas if f.video_id in vectores]
        if len(suyas) < PARA_COMPARAR:
            continue
        s = copias.abrir(b"".join(vectores[f.video_id] for f in suyas), modelo.LARGO) @ gusto.parecido[categoria]
        for f, z in zip(suyas, np.clip((s - s.mean()) / (2 * s.std() + 1e-6), -1, 1), strict=True):
            antes = f.partes["gusto"]
            cabe = max(0.0, min(tope - antes, antes)) if z >= 0 else antes
            f.partes["gusto"] = round(antes + cabe * float(AFINA) * float(z), 4)
            f.base += Decimal(str(round(f.partes["gusto"] - antes, 4)))
    filas.sort(key=lambda f: f.base, reverse=True)


def _con_la_red(db: Session, filas: list[Fila], gusto: Gusto, visor_id: uuid.UUID, tope: float) -> bool:
    """La mitad de «le gusta» la pone la red. Lo que la persona pidió ver menos no sube."""
    red = prueba_orden.red_probada(db) if tope > 0 else None
    notas = red_gustos.para(db, visor_id, [f.video_id for f in filas], red)
    if notas is None:
        return False
    hoy = np.array([f.partes["gusto"] / tope for f in filas])
    menos = np.array([f.categoria in gusto.menos for f in filas])
    for f, n in zip(filas, red_gustos.mezclar(hoy, notas, menos), strict=True):
        antes = f.partes["gusto"]
        f.partes["gusto"] = round(tope * float(n), 4)
        f.base += Decimal(str(round(f.partes["gusto"] - antes, 4)))
    filas.sort(key=lambda f: f.base, reverse=True)
    return True


def cuanto_le_gusta(db: Session, gusto: Gusto, ids: Sequence[uuid.UUID]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """De cada video, de 0 a 1: «le gusta» sin y con lo que se parece a los que le gustaron, y si es de lo que pidió ver
    menos o no ver. Son las mismas cuentas de `ordenar`: con ellas se examina lo aprendido de todos."""
    gusto = replace(gusto, nunca=set(), menos=gusto.menos | gusto.nunca)
    p = dict.fromkeys(PARTES, 0.0) | {"gusto": 100.0}
    filas = _consultar(db, gusto, [Video.id.in_(ids)], comun.ahora(), len(ids), None, None, p)
    _poner_categorias(db, filas, gusto)
    donde = {v: i for i, v in enumerate(ids)}
    sin, con, menos = np.zeros(len(ids)), np.zeros(len(ids)), np.zeros(len(ids), bool)
    for f in filas:
        sin[donde[f.video_id]], menos[donde[f.video_id]] = f.partes["gusto"] / 100, f.categoria in gusto.menos
    _por_parecido(db, filas, gusto, 100.0)
    for f in filas:
        con[donde[f.video_id]] = f.partes["gusto"] / 100
    return sin, con, menos


def _de_lo_suyo(db: Session, gusto: Gusto) -> Any:
    """Las rifas de las categorías que la persona suele ver."""
    conocidas = [n for c, a in _alias(db).items() if gusto.pesos.get(c) for n in a]
    return select(PremioRifa.rifa_id).where(func.lower(PremioRifa.categoria).in_(conocidas))


def _de_estreno(
    db: Session,
    gusto: Gusto,
    condiciones: list[Any],
    t0: datetime,
    cuantos: int,
    corte: dict[str, Any] | None,
    visor_id: uuid.UUID | None,
    p: dict[str, float],
) -> list[Fila]:
    """Los nuevos que menos gente ha visto y esta persona tampoco; entre iguales, el que tenga más puntos para ella."""
    if not gusto.nuevas or cuantos <= 0:
        return []
    vistas = select(func.count()).where(Vista.video_id == Video.id).correlate(Video).scalar_subquery()
    condiciones = [
        *condiciones,
        Video.publicado_en >= t0 - timedelta(hours=int(comun.parametro(db, "soc_feed_nueva_horas"))),
        vistas < ESTRENO_VISTAS,
        _cuanto_queda(gusto) == 1,
    ]
    if visor_id is not None:
        condiciones.append(Video.id.not_in(select(Vista.video_id).where(Vista.usuario_id == visor_id)))
    if gusto.conocido and not gusto.distinto:
        condiciones.append(Rifa.id.in_(_de_lo_suyo(db, gusto)))  # apagó «algo distinto»
    gusto = replace(gusto, nunca=gusto.nunca | gusto.menos)
    return _consultar(db, gusto, condiciones, t0, cuantos, corte, visor_id, p, vistas)


def _acomodar(
    filas: list[Fila],
    distintos: list[Fila],
    peso_variedad: float,
    semilla: str = "",
    estrenos: list[Fila] | None = None,
) -> list[Fila]:
    """Suma la variedad y evita más de dos seguidos del mismo rifador, sin sacar a nadie de la lista. `semilla`: con
    qué se decide entre los casi iguales."""
    suerte = random.Random(semilla)
    quedan, aparte = [(f, float(f.base), suerte.random()) for f in filas], list(distintos)
    por_estrenar = list(estrenos or [])
    salida: list[Fila] = []
    while quedan or aparte:
        ultimos = [x.rifador_id for x in salida[-SEGUIDOS:]]
        # Quien ya salió dos veces seguidas espera, si hay otros.
        cansa = ultimos[0] if len(ultimos) == SEGUIDOS and len(set(ultimos)) == 1 else None
        if aparte and (not quedan or len(salida) % CADA_DISTINTO == CADA_DISTINTO - 1):
            i = next((n for n, f in enumerate(aparte) if f.rifador_id != cansa), 0)
            elegido = aparte.pop(i)
            elegido.distinto = True
            elegido.partes["variedad"] = peso_variedad
            salida.append(elegido)
            continue
        if por_estrenar and len(salida) % 10 == PUESTO_ESTRENO:
            ya = {f.video_id for f in salida}
            por_estrenar = [f for f in por_estrenar if f.video_id not in ya]
            estreno = next((f for f in por_estrenar if f.rifador_id != cansa), None)
            if estreno is not None:
                quedan = [q for q in quedan if q[0] is not estreno]
                salida.append(estreno)
                continue
        rifadores = {x.rifador_id for x in salida[-3:]}
        categorias = {x.categoria for x in salida[-3:]}
        pueden: list[tuple[float, float, int, float, float]] = []  # puntos, suerte, dónde está, variedad, gusto
        for n, (f, base, azar) in enumerate(quedan):
            if n >= VENTANA and pueden:
                break
            if f.rifador_id == cansa:
                continue
            v = peso_variedad * ((f.rifador_id not in rifadores) + (f.categoria not in categorias)) / 2
            pueden.append((base + v, azar, n, v, f.partes["gusto"]))
        n, variedad = 0, 0.0
        if pueden:
            tope, _, _, _, gusto = max(pueden)
            casi = [p for p in pueden if p[0] >= tope - CASI and p[4] >= gusto]
            _, _, n, variedad, _ = max(casi, key=lambda p: p[1])
        elegido = quedan.pop(n)[0]
        elegido.partes["variedad"] = variedad
        salida.append(elegido)
    return salida


def ordenar(
    db: Session,
    gusto: Gusto,
    condiciones: list[Any],
    t0: datetime,
    corte: dict[str, Any] | None = None,
    apartados: list[str] | None = None,
    maximo: int = MAXIMO,
    visor_id: uuid.UUID | None = None,
    pesos_: dict[str, float] | None = None,
) -> tuple[list[Fila], dict[str, Any] | None, list[str]]:
    """La siguiente parte de la lista, desde dónde sigue la que viene y los que ya salieron por «algo distinto».
    Sin `pesos_`, con los de todos."""
    p = pesos_ or pesos(db)
    apartados = list(apartados or [])
    if apartados:
        condiciones = [*condiciones, Video.id.not_in([uuid.UUID(i) for i in apartados])]
    filas = _consultar(db, gusto, condiciones, t0, maximo + 1, corte, visor_id, p)
    sigue = None
    if len(filas) > maximo:
        filas = filas[:maximo]
        u = filas[-1]
        sigue = {"s": str(u.base), "p": u.publicado_en.isoformat(), "c": u.codigo}
    distintos: list[Fila] = []
    if gusto.distinto and gusto.conocido and sigue is not None:
        # Todo lo de esta parte puede ser de lo mismo: se trae aparte lo mejor de lo que la persona no suele ver.
        ajeno = Rifa.id.not_in(_de_lo_suyo(db, gusto))
        ya = {f.video_id for f in filas}
        distintos = [
            f
            # Desde el mismo corte: lo que está antes ya salió en las partes anteriores.
            for f in _consultar(db, gusto, [*condiciones, ajeno], t0, maximo // CADA_DISTINTO, corte, visor_id, p)
            if f.video_id not in ya
        ]
        apartados += [str(f.video_id) for f in distintos]
    elif gusto.distinto and gusto.conocido:
        distintos = [f for f in filas if not f.partes["gusto"]][: len(filas) // CADA_DISTINTO]
        fuera = {f.video_id for f in distintos}
        filas = [f for f in filas if f.video_id not in fuera]
    de_aqui = {f.video_id: f for f in [*filas, *distintos]}
    estrenos: list[Fila] = []
    if comun.temas_y_estrenos(db):
        puestos = (len(de_aqui) + 9 - PUESTO_ESTRENO) // 10
        estrenos = [
            de_aqui.get(f.video_id, f) for f in _de_estreno(db, gusto, condiciones, t0, puestos, corte, visor_id, p)
        ]
        suyos = {f.video_id for f in estrenos}
        # Con los demás: si al estreno no le llega el puesto, sale en el suyo de siempre.
        filas = sorted([*filas, *(f for f in distintos if f.video_id in suyos)], key=lambda f: f.base, reverse=True)
        distintos = [f for f in distintos if f.video_id not in suyos]
    _poner_categorias(db, list({f.video_id: f for f in [*filas, *distintos, *estrenos]}.values()), gusto)
    con_red = bool(p.get("red")) and visor_id is not None and gusto.aprende
    if not (con_red and visor_id is not None and _con_la_red(db, filas, gusto, visor_id, p["gusto"])):
        _por_parecido(db, filas, gusto, p["gusto"])  # la parte que sigue empieza donde dijo la base: no se repite nada
    salida = _acomodar(filas, distintos, p["variedad"], f"{visor_id}|{t0.isoformat()}", estrenos)
    # Un estreno pudo venir de más abajo: en las partes que siguen no se repite.
    apartados += [str(f.video_id) for f in salida if f.video_id not in de_aqui]
    return salida, sigue, apartados


# ---- La lista guardada -----------------------------------------------------------------------------------------


def _clave(persona: LugarPersona, todas: bool, gusto: Gusto) -> str:
    """Quienes no tienen cuenta, miran desde el mismo lugar y eligieron lo mismo comparten la lista."""
    municipio = persona.municipio.codigo if persona.municipio else "-"
    clave = f"{persona.departamento or '-'}|{municipio}|{int(persona.fuera_del_pais)}|{int(todas)}"
    if not gusto.pesos:
        return clave
    return f"{clave}|{hashlib.sha256(','.join(sorted(gusto.pesos)).encode()).hexdigest()[:16]}"


def condiciones_de(visor: Usuario | None, persona: LugarPersona, todas: bool) -> list[Any]:
    condiciones = filtros_publicos(visor.id if visor else None, None if todas else persona)
    if visor is not None:
        condiciones.append(Video.id.not_in(select(Descarte.video_id).where(Descarte.usuario_id == visor.id)))
    return condiciones


def lista(
    db: Session,
    visor: Usuario | None,
    gusto: Gusto,
    persona: LugarPersona,
    todas: bool,
    anterior: ListaDescubrir | None = None,
    salieron: int | None = None,
) -> ListaDescubrir:
    """Arma y guarda una lista (o la parte que sigue de `anterior`). Con `salieron`, vuelve a ordenar lo que falta de
    `anterior`, sin los que ya salieron (los primeros `salieron`). Sin sesión, todos los del mismo lugar comparten la
    misma por unos minutos. Sin commit."""
    clave = None if visor else _clave(persona, todas, gusto)
    ahora = comun.ahora()
    if clave and anterior is None:
        ya = db.scalar(
            select(ListaDescubrir)
            .where(
                ListaDescubrir.clave == clave,
                ListaDescubrir.creada_en >= ahora - timedelta(minutes=MINUTOS_COMPARTIDA),
            )
            .order_by(ListaDescubrir.creada_en.desc())
            .limit(1)
        )
        if ya is not None:
            return ya
    apartados: list[str] = []
    if anterior is not None:
        suyos = [m["id"] for m in anterior.videos]
        hasta = len(suyos) if salieron is None else salieron
        faltan = set(suyos[hasta:])
        apartados = list(dict.fromkeys([*(a for a in anterior.apartados if a not in faltan), *suyos[:hasta]]))
    t0 = anterior.creada_en if anterior and salieron is None else ahora
    # Lo que sigue de una lista usa los pesos con los que empezó: con otros repetiría o se saltaría videos.
    p = (anterior.pesos if anterior else None) or pesos_para(db, visor, entrar=anterior is None and gusto.aprende)
    filas, sigue, apartados = ordenar(
        db,
        gusto,
        condiciones_de(visor, persona, todas),
        t0,
        anterior.corte if anterior and salieron is None else None,
        apartados,
        visor_id=visor.id if visor else None,
        pesos_=p,
    )
    nueva = ListaDescubrir(
        usuario_id=visor.id if visor else None,
        # Las partes que siguen no se ofrecen como comienzo a otra persona.
        clave=clave if anterior is None else None,
        creada_en=t0,
        videos=[
            {
                "id": str(f.video_id),
                "p": [round(f.partes.get(k, 0.0), 2) for k in PARTES],
                "c": f.categoria,
                **({"e": f.detalle} if f.detalle else {}),
                **({"t": f.tema} if f.tema else {}),
                **({"d": True} if f.distinto else {}),
            }
            for f in filas
        ],
        corte=sigue,
        apartados=apartados,
        pesos=p,
    )
    db.add(nueva)
    db.flush()
    return nueva
