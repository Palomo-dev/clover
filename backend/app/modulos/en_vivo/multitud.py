"""Lo que hace posible que cien mil personas miren el mismo en vivo sin que la compra se quede sin servidor.

- **Cuántos miran, por muestra.** El pulso dice «avise 1 de cada N» y el total es avisos por N. Con poca gente N es 1 y
  la cuenta es exacta. Quién avisa no se sortea cada vez: el código al azar de cada reproductor es un número, y avisa si
  cae en la primera parte de N. Así, cuando N cambia, los que siguen avisando son siempre una parte conocida de los que
  ya avisaban, y la cuenta no salta ni se infla. Si la app no conoce N y avisa de más, lo que sobra no se cuenta.
- **Todo lo que llega junto se guarda junto.** Mientras una tanda se escribe, lo que va llegando espera y sale en la
  siguiente, en una sola sentencia y con una sola conexión.
- **Comprar va primero.** Comentar, dar me gusta y avisar que se está mirando comparten unos pocos lugares. Si se
  llenan, se les dice que esperen. Lo que es igual para todos (el pulso y la página) no pide turno con los que compran:
  sale de la memoria o, de a pocos, por las conexiones del en vivo (`db.motor_en_vivo`).
"""

import asyncio
import math
import threading
import time
import uuid
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from weakref import WeakKeyDictionary

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core import reloj
from app.core.config import obtener_settings
from app.core.db import motor_en_vivo, nueva_sesion
from app.core.errores import Conflicto, ErrorClover
from app.core.limites import muchas_seguidas
from app.core.memoria import Memoria
from app.modulos.en_vivo.modelos import EnVivo, EstadoVivo, Medida, MeGusta, Presencia, Recordatorio
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import tarjetas
from app.modulos.social_contenido.modelos import Seguimiento

CADA = 30  # segundos entre un aviso y otro del mismo reproductor
VENTANA = timedelta(seconds=75)
AVISOS = 100  # por segundo: lo más que debe llegar, mire quien mire
CABEN = AVISOS * CADA
HOLGADO = CABEN * 8 // 10  # al subir N se deja campo, para no volver a subirlo enseguida
FIRME = timedelta(seconds=60)  # lo que se demora en notarse un cambio de N en todos los reproductores
POR_DIRECCION = 600  # avisos por minuto: muchos celulares salen a internet por la misma dirección de su operador
COMENTARIOS_SEGUNDO = 30  # los que se reciben por en vivo; más no los alcanza a leer nadie
COMENTARIOS_PERSONA = 20  # por minuto
A_LA_VEZ = 6  # de los lugares con base que tiene cada copia de la API (`db.TURNOS`)
ESPERA = 0.5
SABIDO = 10  # segundos que una copia le cree a lo que recuerda de un en vivo antes de volverlo a mirar
# Los que leen a la vez lo que es igual para todos. Con una tanda de avisos y una de me gusta son las cuatro conexiones
# del en vivo: nadie espera por ellas.
MIRAR_A_LA_VEZ = 2
ESPERA_MIRAR = 5.0


# ---- la muestra --------------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Muestra:
    uno_de: int = 1  # lo que dice el pulso
    antes: int = 1  # con lo que todavía se cuenta, si N acaba de bajar
    desde: datetime | None = None

    def cuenta_con(self, ahora: datetime) -> int:
        """Al subir N se cuenta de una vez con el nuevo; al bajar, con el de antes hasta que todos se enteren."""
        reciente = self.desde is not None and ahora < self.desde + FIRME
        return max(self.antes, self.uno_de) if reciente else self.uno_de

    def siguiente(self, gente: int, por_segundo: float, ahora: datetime) -> "Muestra":
        """`por_segundo`: los avisos que llegan, quepan o no. Sirve al empezar, cuando entran todos antes de contarlos,
        y si la API se ahoga: que no se alcancen a guardar no quiere decir que haya menos gente."""
        necesita = max(gente / CABEN, self.uno_de * por_segundo / AVISOS)
        nuevo = max(1, math.ceil(max(gente / HOLGADO, self.uno_de * por_segundo / AVISOS * CABEN / HOLGADO)))
        if necesita > self.uno_de:
            return Muestra(nuevo, max(self.cuenta_con(ahora), nuevo), ahora)
        quieta = self.desde is None or ahora >= self.desde + FIRME
        if quieta and necesita < self.uno_de / 2 and nuevo < self.uno_de:
            return Muestra(nuevo, self.uno_de, ahora)
        return self


def cae(sesion: uuid.UUID, uno_de: int) -> bool:
    return sesion.int < _tope(uno_de)


def _tope(uno_de: int) -> int:
    return (1 << 128) // max(1, uno_de)


def _muestra(m: Medida | None) -> Muestra:
    return Muestra(m.uno_de, m.antes, m.desde) if m else Muestra()


def _contar(db: Session, ev_id: uuid.UUID, uno_de: int) -> int:
    dentro = [Presencia.en_vivo_id == ev_id, Presencia.ultima_en > reloj.ahora() - VENTANA]
    if uno_de > 1:
        dentro.append(Presencia.sesion < uuid.UUID(int=_tope(uno_de)))
    return int(db.scalar(select(func.count()).where(*dentro)) or 0) * uno_de


def conectados(db: Session, ev: EnVivo) -> int:
    muestra = _muestra(db.get(Medida, ev.id, populate_existing=True))
    return _contar(db, ev.id, muestra.cuenta_con(reloj.ahora()))


def uno_de(db: Session, ev_id: uuid.UUID) -> int:
    return _muestra(db.get(Medida, ev_id)).uno_de


def personas(db: Session, ev: EnVivo) -> int:
    """Cuántas lo abrieron. Cada aviso guardado vale por el N más pequeño con el que se recibió."""
    return int(db.scalar(select(func.coalesce(func.sum(Presencia.peso), 0)).where(Presencia.en_vivo_id == ev.id)) or 0)


def empezar(db: Session, ev: EnVivo) -> None:
    """Al salir en vivo entran todos a la vez, antes de poder contarlos: se parte de los que se esperan."""
    recordatorios = db.scalar(select(func.count()).where(Recordatorio.en_vivo_id == ev.id)) or 0
    seguidores = db.scalar(select(func.count()).where(Seguimiento.seguido_id == ev.rifador_id)) or 0
    esperados = recordatorios + seguidores // 20
    n = math.ceil(esperados / HOLGADO) if esperados > CABEN else 1
    db.merge(Medida(en_vivo_id=ev.id, uno_de=n, antes=n, desde=reloj.ahora() if n > 1 else None, me_gusta=0))


def medir(db: Session, ev: EnVivo, bajar: bool = True) -> tuple[int, int, int]:
    """(cuántos miran, 1 de cada cuántos debe avisar, me gusta). Lo llama quien arma el pulso, y ajusta N. `bajar`: solo
    la API, que ve los avisos que llegan y los que no cupieron; al proceso de los trabajos no le llega ninguno."""
    ahora, m = reloj.ahora(), db.get(Medida, ev.id, populate_existing=True)
    muestra = _muestra(m)
    gente = _contar(db, ev.id, muestra.cuenta_con(ahora))
    nueva = muestra.siguiente(gente, _llegada.por_segundo(ev.id), ahora)
    if nueva.uno_de < muestra.uno_de and (not bajar or _llegada.apretada(ev.id)):
        nueva = muestra  # con varias copias de la API, cada una ve solo parte de los avisos
    if nueva != muestra:
        with motor_en_vivo().connect() as conexion:
            conexion.execute(_ANOTAR_MUESTRA, {"ev": ev.id, "n": nueva.uno_de, "antes": nueva.antes, "ahora": ahora})
        _abiertos.olvidar()
    return gente, nueva.uno_de, m.me_gusta if m else 0


_ANOTAR_MUESTRA = text(
    "INSERT INTO viv_medidas (en_vivo_id, uno_de, antes, desde) VALUES (:ev, :n, :antes, :ahora) "
    "ON CONFLICT (en_vivo_id) DO UPDATE SET uno_de = excluded.uno_de, antes = excluded.antes, desde = excluded.desde"
)


# ---- lo que debe verse ya ----------------------------------------------------------------------------------------

_CAMBIO = text(
    "INSERT INTO viv_medidas AS m (en_vivo_id, version) VALUES (:ev, 1) "
    "ON CONFLICT (en_vivo_id) DO UPDATE SET version = m.version + 1"
)


def cambio(db: Session, ev_id: uuid.UUID) -> None:
    """Quitaron, callaron o fijaron algo. Va en la misma transacción: desde que se guarda, ninguna copia de la API
    entrega el pulso que tenía en memoria."""
    db.flush()
    db.execute(_CAMBIO, {"ev": ev_id})


def version(db: Session, ev_id: uuid.UUID) -> int:
    return db.scalar(select(Medida.version).where(Medida.en_vivo_id == ev_id)) or 0


def version_al_aire(db: Session, codigo: str) -> tuple[uuid.UUID, int] | None:
    """El en vivo de esa rifa y su versión. Es lo único que se le pregunta a la base cuando el pulso está en memoria."""
    fila = db.execute(
        select(EnVivo.id, func.coalesce(Medida.version, 0))
        .join(Rifa, Rifa.id == EnVivo.rifa_id)
        .outerjoin(Medida, Medida.en_vivo_id == EnVivo.id)
        .where(Rifa.codigo == codigo.strip().upper(), EnVivo.estado == EstadoVivo.EN_VIVO)
    ).first()
    return (fila[0], int(fila[1])) if fila else None


def cada_ms(gente: int) -> int:
    """Cada cuánto pedir el pulso. Con cien mil personas, cada segundo de más son miles de entregas de la red."""
    return 2_000 if gente <= CABEN else 3_000 if gente <= 20_000 else 5_000


# ---- ritmo -------------------------------------------------------------------------------------------------------


class Ritmo:
    """Cuántas van en esta ventana, en la memoria de este proceso. Para lo que llega tan seguido que contarlo en la base
    (`limites.contar`) costaría más que atenderlo; con varias copias de la API, el tope es por copia."""

    def __init__(self, segundos: float) -> None:
        self._segundos = segundos
        self._candado = threading.Lock()
        self._van: dict[Any, tuple[float, int]] = {}

    def cabe(self, clave: Any, maximo: int) -> bool:
        ahora = time.monotonic()
        with self._candado:
            if len(self._van) > 50_000:
                self._van = {k: v for k, v in self._van.items() if v[0] > ahora - self._segundos}
            desde, n = self._van.get(clave, (ahora, 0))
            if desde <= ahora - self._segundos:
                desde, n = ahora, 0
            if n >= maximo:
                return False
            self._van[clave] = (desde, n + 1)
            return True


class Llegada:
    """Los avisos por segundo de cada en vivo desde la última vez que se preguntó."""

    def __init__(self) -> None:
        self._candado = threading.Lock()
        self._van: dict[uuid.UUID, tuple[float, int]] = {}
        self._no_cupo: dict[uuid.UUID, float] = {}

    def no_cupo(self, ev_id: uuid.UUID) -> None:
        with self._candado:
            self._no_cupo[ev_id] = time.monotonic()

    def apretada(self, ev_id: uuid.UUID) -> bool:
        """Hace menos de un minuto hubo avisos que no cupieron: la cuenta se quedó corta y no dice que se hayan ido."""
        with self._candado:
            desde = time.monotonic() - FIRME.total_seconds()
            self._no_cupo = {k: v for k, v in self._no_cupo.items() if v > desde}
            return ev_id in self._no_cupo

    def sumar(self, ev_id: uuid.UUID) -> None:
        with self._candado:
            desde, n = self._van.get(ev_id, (time.monotonic(), 0))
            self._van[ev_id] = (desde, n + 1)

    def por_segundo(self, ev_id: uuid.UUID) -> float:
        ahora = time.monotonic()
        with self._candado:
            desde, n = self._van.get(ev_id, (ahora, 0))
            if ahora - desde < 1:
                return 0.0  # en un instante no se puede saber el ritmo
            self._van[ev_id] = (ahora, 0)
            for viejo in [k for k, v in self._van.items() if v[0] < ahora - 600]:
                del self._van[viejo]
        return n / (ahora - desde)


_llegada = Llegada()
_direcciones = Ritmo(60)
_comentarios = Ritmo(1)
_de_cada_quien = Ritmo(60)


def exigir_que_quepa(ev_id: uuid.UUID, quien: uuid.UUID) -> None:
    """Tope de comentarios del en vivo, para los de quien mira. El rifador y Clover no lo tienen. Primero el de la
    persona: así una sola cuenta no gasta el de todos. Se lleva en memoria; lo que no cabe no le cuesta a la base."""
    if obtener_settings().limite_consultas_minuto > 0 and not _de_cada_quien.cabe(quien, COMENTARIOS_PERSONA):
        raise muchas_seguidas()
    if not _comentarios.cabe(ev_id, COMENTARIOS_SEGUNDO):
        raise _muchos_comentarios()


def _muchos_comentarios() -> ErrorClover:
    return ErrorClover("MUCHOS_COMENTARIOS", "Hay mucha gente comentando. Inténtalo en unos segundos.", 429)


def _mucha_gente() -> ErrorClover:
    return ErrorClover("MUCHA_GENTE", "Hay mucha gente al mismo tiempo. Espera un momento e inténtalo de nuevo.", 429)


# ---- los lugares -------------------------------------------------------------------------------------------------


class Lugares:
    """Cuántos entran a la vez. Los demás hacen fila sin ocupar ni conexión ni hilo."""

    def __init__(self, cuantos: int) -> None:
        self._cuantos = cuantos
        self._filas: WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = WeakKeyDictionary()

    @asynccontextmanager
    async def ocupar(self, espera: float, error: Callable[[], ErrorClover]) -> AsyncIterator[None]:
        bucle = asyncio.get_running_loop()
        fila = self._filas.get(bucle)
        if fila is None:
            fila = self._filas[bucle] = asyncio.Semaphore(self._cuantos)
        try:
            async with asyncio.timeout(espera):
                await fila.acquire()
        except TimeoutError:
            raise error() from None
        try:
            yield
        finally:
            fila.release()


_con_cuenta, _mirando = Lugares(A_LA_VEZ), Lugares(MIRAR_A_LA_VEZ)


# Dependencias de FastAPI. Van en `dependencies` de la ruta: así se piden antes que la base.
async def lugar() -> AsyncIterator[None]:
    async with _con_cuenta.ocupar(ESPERA, _mucha_gente):
        yield


async def lugar_para_comentar() -> AsyncIterator[None]:
    async with _con_cuenta.ocupar(ESPERA, _muchos_comentarios):
        yield


async def para_todos[T](leer: Callable[[Session], T]) -> T:
    """Lee lo que es igual para todos, por las conexiones del en vivo y sin turno de los que compran."""

    def con_base() -> T:
        with nueva_sesion(motor_en_vivo()) as db:
            return leer(db)

    async with _mirando.ocupar(ESPERA_MIRAR, _mucha_gente):
        return await run_in_threadpool(con_base)


# ---- en tandas ---------------------------------------------------------------------------------------------------


class _Pedido[D, R]:
    def __init__(self, dato: D) -> None:
        self.dato = dato
        self.hecho = False
        self.salida: R | None = None
        self.error: Exception | None = None


class Tanda[D, R]:
    """Quien llega primero guarda lo suyo; lo que llega mientras tanto lo guarda todo junto el que sigue."""

    def __init__(self, guardar: Callable[[list[D]], Sequence[R | None]]) -> None:
        self._guardar = guardar
        self._turno, self._candado = threading.Lock(), threading.Lock()
        self._cola: list[_Pedido[D, R]] = []

    def sumar(self, dato: D) -> R | None:
        pedido: _Pedido[D, R] = _Pedido(dato)
        with self._candado:
            self._cola.append(pedido)
        with self._turno:
            if not pedido.hecho:
                with self._candado:
                    van, self._cola = self._cola, []
                self._hacer(van)
        if pedido.error is not None:
            raise pedido.error
        return pedido.salida

    def _hacer(self, van: list[_Pedido[D, R]]) -> None:
        try:
            for p, salida in zip(van, self._guardar([p.dato for p in van]), strict=True):
                p.salida = salida
        except Exception as e:
            for p in van:
                p.error = e
        for p in van:
            p.hecho = True


_GUARDAR_PRESENCIAS = text(
    """
    INSERT INTO viv_presencias AS v (en_vivo_id, sesion, ultima_en, peso)
    SELECT p.ev, p.sesion, :ahora, min(p.peso)
    FROM unnest(CAST(:evs AS uuid[]), CAST(:sesiones AS uuid[]), CAST(:pesos AS integer[])) AS p(ev, sesion, peso)
    JOIN viv_en_vivos e ON e.id = p.ev AND e.estado = 'en_vivo'
    GROUP BY p.ev, p.sesion ORDER BY p.ev, p.sesion
    ON CONFLICT (en_vivo_id, sesion) DO UPDATE
        SET ultima_en = excluded.ultima_en, peso = LEAST(v.peso, excluded.peso)
    RETURNING v.en_vivo_id
    """
)
# El conteo va en la misma sentencia que las filas: o quedan los dos o ninguno.
_GUARDAR_ME_GUSTA = text(
    """
    WITH pedidos AS (
        SELECT DISTINCT p.ev, p.quien
        FROM unnest(CAST(:evs AS uuid[]), CAST(:quienes AS uuid[])) AS p(ev, quien)
        JOIN viv_en_vivos e ON e.id = p.ev AND e.estado = 'en_vivo'
    ), nuevos AS (
        INSERT INTO viv_me_gusta (en_vivo_id, usuario_id, en)
        SELECT ev, quien, :ahora FROM pedidos ORDER BY ev, quien
        ON CONFLICT DO NOTHING RETURNING en_vivo_id
    )
    INSERT INTO viv_medidas AS m (en_vivo_id, me_gusta)
    SELECT d.ev, (SELECT count(*) FROM nuevos n WHERE n.en_vivo_id = d.ev)
    FROM (SELECT DISTINCT ev FROM pedidos) d ORDER BY d.ev
    ON CONFLICT (en_vivo_id) DO UPDATE SET me_gusta = m.me_gusta + excluded.me_gusta
    RETURNING m.en_vivo_id, m.me_gusta
    """
)


def _guardar_presencias(van: list[tuple[uuid.UUID, uuid.UUID, int]]) -> list[bool]:
    evs, sesiones, pesos = (list(x) for x in zip(*van, strict=True))
    datos = {"evs": evs, "sesiones": sesiones, "pesos": pesos, "ahora": reloj.ahora()}
    with motor_en_vivo().connect() as conexion:
        quedaron = set(conexion.scalars(_GUARDAR_PRESENCIAS, datos))
    return [ev in quedaron for ev in evs]


def _guardar_me_gusta(van: list[tuple[uuid.UUID, uuid.UUID]]) -> list[int | None]:
    evs, quienes = (list(x) for x in zip(*van, strict=True))
    with motor_en_vivo().connect() as conexion:
        filas = conexion.execute(_GUARDAR_ME_GUSTA, {"evs": evs, "quienes": quienes, "ahora": reloj.ahora()})
        cuantos = {ev: int(n) for ev, n in filas}
    return [cuantos.get(ev) for ev in evs]


_presencias: Tanda[tuple[uuid.UUID, uuid.UUID, int], bool] = Tanda(_guardar_presencias)
_me_gusta: Tanda[tuple[uuid.UUID, uuid.UUID], int] = Tanda(_guardar_me_gusta)


def dar_me_gusta(ev_id: uuid.UUID, usuario_id: uuid.UUID) -> int:
    """Uno por persona, aunque lo toque muchas veces. Devuelve cuántos van."""
    cuantos = _me_gusta.sumar((ev_id, usuario_id))
    if cuantos is None:
        raise Conflicto("EN_VIVO_CERRADO", "El en vivo ya terminó.")
    return cuantos


def me_gusta_en(codigo: str, usuario_id: uuid.UUID) -> int:
    """Como los avisos: cuál está al aire sale de la memoria, y quien guarda confirma que no haya terminado."""
    try:
        return dar_me_gusta(_abierto(codigo)[0], usuario_id)
    except Conflicto:
        _abiertos.olvidar()  # ese terminó; quizá ya salió otro con la misma rifa
        return dar_me_gusta(_abierto(codigo)[0], usuario_id)


def cuadrar_me_gusta(db: Session, ev: EnVivo) -> None:
    """Trabajo: el conteo se lleva aparte para no contar las filas a cada rato; de vez en cuando se confirma."""
    m = db.get(Medida, ev.id, with_for_update=True, populate_existing=True)
    if m is None:
        db.add(m := Medida(en_vivo_id=ev.id, uno_de=1, antes=1))
        db.flush()
    m.me_gusta = db.scalar(select(func.count()).where(MeGusta.en_vivo_id == ev.id)) or 0


# ---- quién está --------------------------------------------------------------------------------------------------

# Qué en vivo está al aire con esa rifa y su N, por dos segundos: los avisos no preguntan en la base cada vez.
_abiertos: Memoria[tuple[uuid.UUID, int]] = Memoria(maximo=500, segundos=2)


def _abierto(codigo: str) -> tuple[uuid.UUID, int]:
    def buscar() -> tuple[uuid.UUID, int]:
        from app.modulos.en_vivo import servicio

        with nueva_sesion(motor_en_vivo()) as db:
            ev = servicio.al_aire(db, tarjetas.rifa_publica(db, codigo).id)
            return ev.id, _muestra(db.get(Medida, ev.id)).uno_de

    return _abiertos.dar(codigo.strip().upper(), buscar)


_mirando_de_nuevo: set[str] = set()


async def _lo_que_se_sabe(codigo: str) -> tuple[uuid.UUID, int] | None:
    """Si es viejo, UN aviso lo vuelve a mirar y los demás siguen con lo sabido. No puede esperar a que alguien caiga en
    la muestra: si la gente se fue y N bajó en otra copia, aquí no caería nadie y la cuenta quedaría corta."""
    clave = codigo.strip().upper()
    hay = _abiertos.lo_ultimo(clave)
    if hay is None:
        return None
    sabido, hace = hay
    if hace < SABIDO or clave in _mirando_de_nuevo:
        return sabido
    _mirando_de_nuevo.add(clave)
    try:
        async with _con_cuenta.ocupar(ESPERA, _mucha_gente):
            return await run_in_threadpool(_abierto, codigo)
    except ErrorClover as e:
        if e.codigo == "MUCHA_GENTE":
            return sabido  # sin lugar: lo intenta el aviso que sigue
        _abiertos.quitar(clave)  # ya terminó
        raise
    finally:
        _mirando_de_nuevo.discard(clave)


async def presente(codigo: str, sesion: uuid.UUID, direccion: str) -> None:
    """Un reproductor avisa que sigue abierto. Con lo que ya se sabe del en vivo se cuenta al llegar, antes de pedir
    lugar; a quien no cae en la muestra se le responde ahí mismo, sin ocupar ni lugar ni hilo."""
    sabido = await _lo_que_se_sabe(codigo)
    if sabido is not None:
        if not cae(sesion, sabido[1]):
            return
        _llegada.sumar(sabido[0])

    def no_cupo() -> ErrorClover:
        if sabido is not None:
            _llegada.no_cupo(sabido[0])
        return _mucha_gente()

    async with _con_cuenta.ocupar(ESPERA, no_cupo):
        await run_in_threadpool(_guardar_aviso, codigo, sesion, direccion, sabido is not None)


def _guardar_aviso(codigo: str, sesion: uuid.UUID, direccion: str, contado: bool) -> None:
    for _ in range(2):
        ev_id, uno_de = _abierto(codigo)
        if not cae(sesion, uno_de):
            return
        if not contado:
            _llegada.sumar(ev_id)
            contado = True
        # El tope baja con la muestra: cada aviso vale por N, y desde una sola conexión no se puede inflar la cuenta.
        if obtener_settings().limite_consultas_minuto > 0 and not _direcciones.cabe(
            (direccion, ev_id), max(15, POR_DIRECCION // uno_de)
        ):
            raise _mucha_gente()
        if _presencias.sumar((ev_id, sesion, uno_de)):
            return
        _abiertos.olvidar()  # ese terminó; quizá ya salió otro con la misma rifa
    raise Conflicto("EN_VIVO_CERRADO", "El en vivo ya terminó.")


def borrar_presencias_viejas(db: Session) -> int:
    """Un aviso que llegó justo cuando se cerraba no se queda guardado."""
    viejas = select(EnVivo.id).where(
        EnVivo.estado != EstadoVivo.EN_VIVO, EnVivo.fin_en > reloj.ahora() - timedelta(days=1)
    )
    borradas = db.query(Presencia).filter(Presencia.en_vivo_id.in_(viejas)).delete(synchronize_session=False)
    db.commit()
    return borradas
