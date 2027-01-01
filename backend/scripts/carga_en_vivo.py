"""Cuánto aguanta la API con mucha gente mirando un en vivo, mientras otros compran.

Simula a cada persona: cuándo entra, con qué código avisa, cada cuánto y con el N que acaba de leer en el pulso. Lo que
la red de entrega responde sola (pulso y página) pasa por una copia local con caché (nginx) y se cuenta
cuánto se le escapa.

    python -m scripts.carga_en_vivo preparar
    python -m scripts.carga_en_vivo medir --gente 100000 [--cliente viejo] [--de-golpe] [--fuerza 2]

La base es propia (`clover_gente`), nunca la de nadie. La API (8097) y la copia de la red (8098) se encienden aparte:
ver `COMO_ENCENDER`.
"""

import argparse
import asyncio
import heapq
import itertools
import json
import os
import random
import statistics
import tempfile
import time
import uuid
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

BASE = os.environ.get("CARGA_BASE", "postgresql+psycopg://clover:clover_local@127.0.0.1:55432/clover_gente")
API = os.environ.get("CARGA_API", "http://127.0.0.1:8097")
RED = os.environ.get("CARGA_RED", "http://127.0.0.1:8098")
CUENTAS = 3_000
COMO_ENCENDER = """
Todo en contenedores de la misma red (por `localhost`, Windows demora las conexiones más que la API):
- API: 1 núcleo y 2 GB, como en Amazon. CLOVER_ENTORNO=ensayo, CLOVER_LIMITE_CONSULTAS_MINUTO=30, sin llaves ajenas;
  python -m uvicorn app.main:app --port 8097 --proxy-headers --forwarded-allow-ips "*" --no-access-log
- red: nginx con proxy_cache, proxy_cache_lock on, proxy_cache_use_stale updating; la llave es solo la ruta; puerto 8098
- este guion, con --pid container:<el de la API>, para leer cuánto procesador gasta (proceso 1)
"""

# Cuánto hace la gente, por persona y por segundo.
COMENTA = 0.0003  # cien mil: 30 por segundo
ME_GUSTA = 0.2 / 600  # a 1 de cada 5 le gusta en diez minutos
CON_CUENTA = 0.7
COMPRAS = 5.0  # por segundo, con cualquier cantidad de gente: así se comparan entre sí
MUESTRA_RED = 40.0  # pedidos por segundo que se le hacen a la copia de la red; los demás los respondería igual
PUNTOS = 10.0  # pulsos por segundo directos a la API: veinte puntos de la red que lo renuevan cada dos segundos


def preparar() -> None:
    from sqlalchemy import create_engine, text

    with create_engine(BASE.rsplit("/", 1)[0] + "/postgres", isolation_level="AUTOCOMMIT").connect() as c:
        if not c.scalar(text("SELECT 1 FROM pg_database WHERE datname = 'clover_gente'")):
            c.execute(text("CREATE DATABASE clover_gente"))
    from app.core import migraciones
    from app.core.db import configurar_motor, nueva_sesion
    from app.core.semilla_catalogo import sembrar_todo

    migraciones.subir(BASE)
    configurar_motor(BASE)
    from tests import fabricas as f

    with nueva_sesion() as db:
        sembrar_todo(db)
        rifador, suyo = f.crear_rifador(db)
        rifas = [f.crear_rifa(db, rifador, cantidad=10_000, precio=20_000).codigo for _ in range(12)]
        fichas = [f.crear_usuario(db)[1] for _ in range(CUENTAS)]
    _CUENTAS.write_text(json.dumps({"rifador": suyo, "rifas": rifas, "fichas": fichas}))
    print("Listo:", rifas)


_CUENTAS = Path(os.environ.get("CARGA_CARPETA", tempfile.gettempdir())) / "clover_carga_en_vivo.json"


class Medidas:
    def __init__(self) -> None:
        self.desde = 0.0
        self.tiempos: dict[str, list[float]] = defaultdict(list)
        self.estados: dict[str, Counter[int]] = defaultdict(Counter)
        self.copia: Counter[str] = Counter()
        self.fallas: Counter[str] = Counter()
        self.atraso = 0.0

    def anotar(self, que: str, inicio: float, estado: int) -> None:
        if self.desde and inicio >= self.desde:
            self.tiempos[que].append((time.perf_counter() - inicio) * 1000)
            self.estados[que][estado] += 1


def _base(consulta: str) -> Any:
    from sqlalchemy import create_engine, text

    motor = create_engine(BASE, isolation_level="AUTOCOMMIT")
    with motor.connect() as c:
        salida = c.execute(text(consulta)).one()
    motor.dispose()
    return salida


def _procesador() -> float:
    """Segundos de procesador que lleva gastados la API."""
    campos = Path("/proc/1/stat").read_text().rsplit(")", 1)[1].split()
    return (int(campos[11]) + int(campos[12])) / os.sysconf("SC_CLK_TCK")


class Cliente:
    """Lo mínimo de HTTP, con las conexiones abiertas: el guion tiene que gastar mucho menos que la API que mide."""

    def __init__(self, direccion: str) -> None:
        u = urlsplit(direccion)
        self._a, self._puerto = str(u.hostname), int(u.port or 80)
        self._libres: list[tuple[asyncio.StreamReader, asyncio.StreamWriter]] = []

    async def pedir(
        self, metodo: str, ruta: str, cabeceras: dict[str, str], cuerpo: Any = None
    ) -> tuple[int, dict[str, str], bytes]:
        datos = b"" if cuerpo is None else json.dumps(cuerpo).encode()
        h = {"Host": "carga", "Content-Length": str(len(datos)), "Content-Type": "application/json", **cabeceras}
        pedido = f"{metodo} {ruta} HTTP/1.1\r\n" + "".join(f"{k}: {v}\r\n" for k, v in h.items()) + "\r\n"
        async with asyncio.timeout(30):
            while self._libres:
                lee, escribe = self._libres.pop()
                if not lee.at_eof() and not escribe.is_closing():
                    break
            else:
                lee, escribe = await asyncio.open_connection(self._a, self._puerto)
            try:
                escribe.write(pedido.encode() + datos)
                primera, *demas = (await lee.readuntil(b"\r\n\r\n")).decode("latin-1").split("\r\n")
                llegan = {k.strip().lower(): v.strip() for k, _, v in (x.partition(":") for x in demas if x)}
                if llegan.get("transfer-encoding") == "chunked":
                    trozos = []
                    while n := int(await lee.readline(), 16):
                        trozos.append((await lee.readexactly(n + 2))[:-2])
                    await lee.readline()
                    salida = b"".join(trozos)
                else:
                    salida = await lee.readexactly(int(llegan.get("content-length", 0)))
            except BaseException:
                escribe.close()
                raise
        if llegan.get("connection") == "close":
            escribe.close()
        else:
            self._libres.append((lee, escribe))
        return int(primera.split(" ", 2)[1]), llegan, salida


async def medir(a: argparse.Namespace) -> None:
    cuentas = json.loads(_CUENTAS.read_text())
    viejo = a.cliente == "viejo"
    azar = random.Random(7)
    m = Medidas()
    dueno = {"Authorization": f"Bearer {cuentas['rifador']}"}
    api, red = Cliente(API), Cliente(RED)
    # Si la corrida anterior se cortó, su en vivo quedó abierto.
    _base(
        "WITH v AS (UPDATE viv_en_vivos SET estado = 'terminado', fin_en = now() "
        "WHERE estado IN ('en_prueba', 'en_vivo') RETURNING id) SELECT count(*) FROM v"
    )
    usados = Path(str(_CUENTAS) + ".usadas")
    van = int(usados.read_text()) if usados.exists() else 0
    usados.write_text(str(van + 1))
    codigo = cuentas["rifas"][van % len(cuentas["rifas"])]
    mio, pub = f"/rifador/rifas/{codigo}/en-vivo", f"/rifas/{codigo}/en-vivo"
    for paso in ("sala", "salir"):
        sale = await api.pedir("POST", f"{mio}/{paso}", dueno, {"avisar": False} if paso == "salir" else None)
        if sale[0] != 200:
            raise SystemExit(f"No salió al aire ({paso}): {sale}")
    if not viejo and not a.de_golpe and a.gente > 3_000:
        # Como cuando tantos lo esperaban: al salir ya se sabe que son muchos (`multitud.empezar`).
        n = -(-a.gente // 2_400)
        _base(
            f"UPDATE viv_medidas SET uno_de = {n}, antes = {n}, desde = now() WHERE en_vivo_id = "  # noqa: S608
            f"(SELECT id FROM viv_en_vivos WHERE estado = 'en_vivo' ORDER BY creado_en DESC LIMIT 1) RETURNING 1"
        )

    estado = {"n": 1, "conectados": 0}
    tareas: set[asyncio.Task[None]] = set()
    fichas = itertools.cycle(cuentas["fichas"])

    async def pedir(
        que: str, metodo: str, ruta: str, cuenta: str | None = None, cuerpo: Any = None, por: Cliente = api
    ) -> Any:
        h = {"X-Forwarded-For": f"181.{azar.randrange(256)}.{azar.randrange(256)}.{azar.randrange(1, 255)}"}
        if cuenta:
            h["Authorization"] = f"Bearer {cuenta}"
        inicio = time.perf_counter()
        try:
            codigo_http, llegan, datos = await por.pedir(metodo, ruta, h, cuerpo)
        except (OSError, TimeoutError, asyncio.IncompleteReadError) as e:
            m.anotar(que, inicio, 0)
            m.fallas[f"{que}: {type(e).__name__}"] += 1
            return None
        m.anotar(que, inicio, codigo_http)
        if "x-copia" in llegan and m.desde and inicio >= m.desde:
            m.copia[f"{que} {llegan['x-copia']}"] += 1
        return json.loads(datos) if codigo_http in (200, 201) else None

    def lanzar(corrutina: Any) -> None:
        t = asyncio.create_task(corrutina)
        tareas.add(t)
        t.add_done_callback(tareas.discard)

    async def pulso() -> None:
        p = await pedir("pulso por la red", "GET", pub + "/pulso", por=red)
        if p and p["en_vivo"]:
            estado.update(n=p.get("presencia", {}).get("uno_de", 1), conectados=p["conectados"])

    async def comprar(cuenta: str) -> None:
        inicio = time.perf_counter()
        r = await pedir("reservar", "POST", f"/rifas/{codigo}/reservas", cuenta, {"al_azar": 1})
        if r:
            p = await pedir("pagar", "POST", f"/reservas/{r['id']}/pagos", cuenta, {"medio": "pse"})
            m.anotar("comprar (las dos)", inicio, 201 if p else 0)

    # Cada persona avisa al entrar y cada 30 s: se guardan por el décimo de segundo en que les toca.
    entrada = a.entrada
    turnos: list[list[tuple[float, uuid.UUID]]] = [[] for _ in range(300)]
    llegan: list[tuple[float, float, uuid.UUID]] = []
    for _ in range(a.gente):
        s = uuid.UUID(int=azar.getrandbits(128), version=4)
        llegan.append((azar.random() * entrada, s.int / 2**128, s))
    llegan.sort()
    luego: list[tuple[float, int, Any]] = []
    cuenta_llegada = itertools.count()

    def avisar(u: float, s: uuid.UUID) -> None:
        if viejo or u < 1 / estado["n"]:
            lanzar(pedir("presencia", "POST", f"{pub}/presencia", cuerpo={"sesion": str(s)}))

    def suyo() -> None:
        ruta = pub if viejo else f"{pub}/mio"
        lanzar(pedir("la página" if viejo else "lo de quien mira", "GET", ruta, next(fichas)))

    ritmos = {  # por segundo
        "pulso": (MUESTRA_RED, lambda: lanzar(pulso())),
        "publico": (0 if viejo else 10, lambda: lanzar(pedir("página por la red", "GET", f"{pub}/publico", por=red))),
        "puntos": (PUNTOS, lambda: lanzar(pedir("pulso a la API", "GET", f"{pub}/pulso"))),
        "comenta": (
            a.gente * COMENTA * a.fuerza,
            lambda: lanzar(
                pedir("comentar", "POST", f"{pub}/comentarios", next(fichas), cuerpo={"texto": "¡Qué belleza!"})
            ),
        ),
        "gusta": (
            a.gente * ME_GUSTA * a.fuerza,
            lambda: lanzar(pedir("me gusta", "PUT", f"{pub}/me-gusta", next(fichas))),
        ),
        "compra": (COMPRAS, lambda: lanzar(comprar(next(fichas)))),
        "latido": (0.1, lambda: lanzar(pedir("latido", "POST", f"{mio}/latido", cuentas["rifador"]))),
    }
    deben = dict.fromkeys(ritmos, 0.0)
    await pulso()
    inicio = time.perf_counter()
    total = entrada + a.calienta + a.segundos
    i, antes_db, antes_cpu, tic = 0, None, 0.0, 0
    while (t := time.perf_counter() - inicio) < total:
        tic += 1
        if antes_db is None and t >= (0 if a.de_golpe else entrada + a.calienta):
            antes_cpu = await asyncio.to_thread(_procesador)
            antes_db = await asyncio.to_thread(_base, _ACTIVIDAD)
            m.desde = time.perf_counter()
        for u, s in turnos[tic % 300]:
            avisar(u, s)
        while i < len(llegan) and llegan[i][0] <= t:
            _, u, s = llegan[i]
            i += 1
            turnos[tic % 300].append((u, s))
            avisar(u, s)
            if azar.random() < CON_CUENTA:
                espera = 0.0 if viejo or estado["n"] == 1 else azar.random() * estado["n"] * 10
                heapq.heappush(luego, (t + espera, next(cuenta_llegada), None))
        while luego and luego[0][0] <= t:
            heapq.heappop(luego)
            suyo()
        for k, (ritmo, hacer) in ritmos.items():
            deben[k] += ritmo / 10
            while deben[k] >= 1:
                deben[k] -= 1
                hacer()
        proximo = inicio + tic * 0.1
        falta = proximo - time.perf_counter()
        m.atraso = max(m.atraso, -falta)
        await asyncio.sleep(max(0, falta))
    duro = time.perf_counter() - m.desde
    fin_db, fin_cpu = await asyncio.to_thread(_base, _ACTIVIDAD), await asyncio.to_thread(_procesador)
    if tareas:
        _, quedan = await asyncio.wait(tareas, timeout=30)
        for t in quedan:
            t.cancel()
        await asyncio.gather(*quedan, return_exceptions=True)
    final = json.loads((await api.pedir("GET", f"{pub}/pulso", {}))[2])
    await api.pedir("POST", f"{mio}/terminar", dueno)

    if m.atraso > 2:
        print("NO SIRVE: este guion no alcanzó a mandar a tiempo; el equipo está ocupado.")
    print(f"\n{a.gente:,} personas, app {a.cliente}{', de golpe' if a.de_golpe else ''}, {duro:.0f} s medidos")
    print(f"{'':22}{'por s':>7}{'p50':>8}{'p95':>8}{'máx':>8}  respuestas")
    a_la_api = 0.0
    for que, ts in sorted(m.tiempos.items()):
        ts.sort()
        if que not in ("comprar (las dos)", "pulso por la red", "página por la red"):
            a_la_api += len(ts) / duro
        p95 = ts[min(len(ts) - 1, int(len(ts) * 0.95))]
        print(
            f"{que:22}{len(ts) / duro:7.1f}{statistics.median(ts):8.0f}{p95:8.0f}{ts[-1]:8.0f}  {dict(m.estados[que])}"
        )
    escapan = sum(v for k, v in m.copia.items() if not k.endswith((" HIT", " STALE", " UPDATING")))
    print(f"La red: {dict(m.copia)}; a la API pasaron {escapan / duro:.2f} por segundo")
    if m.fallas:
        print(f"Sin respuesta: {dict(m.fallas)}")
    print(f"A la API: {a_la_api + escapan / duro:.0f} por segundo")
    print(
        f"Base: {(fin_db[0] - antes_db[0]) / duro / 1000:.2f} consultas activas a la vez (cuenta las esperas), "
        f"{(fin_db[1] - antes_db[1]) / duro:.0f} tandas/s"
    )
    print(f"Procesador de la API: {(fin_cpu - antes_cpu) / duro * 100:.0f} % de un núcleo")
    print(
        f"Conteo: {final.get('conectados')} de {len(llegan)}, N = {final.get('presencia')}, "
        f"me gusta {final.get('me_gusta')}; atraso de este guion: {m.atraso:.1f} s"
    )


_ACTIVIDAD = "SELECT active_time, xact_commit FROM pg_stat_database WHERE datname = 'clover_gente'"

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("que", choices=["preparar", "medir"])
    p.add_argument("--gente", type=int, default=1_000)
    p.add_argument("--cliente", choices=["nuevo", "viejo"], default="nuevo")
    p.add_argument("--de-golpe", action="store_true", help="nadie los esperaba: se mide desde que entra el primero")
    p.add_argument("--entrada", type=float, default=30, help="segundos en que entran todos")
    p.add_argument("--calienta", type=float, default=15)
    p.add_argument("--segundos", type=float, default=60)
    p.add_argument("--fuerza", type=float, default=1, help="veces que comentan y dan me gusta lo normal")
    a = p.parse_args()
    if a.que == "preparar":
        preparar()
    else:
        asyncio.run(medir(a))
