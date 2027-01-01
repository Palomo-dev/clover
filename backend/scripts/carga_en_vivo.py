"""Cuánto aguanta la API con mucha gente mirando un en vivo (o varios), mientras otros compran.

Simula a cada persona: cuándo entra, con qué código avisa, cada cuánto y con el N que acaba de leer en el pulso. Lo que
la red de entrega responde sola (pulso y página) pasa por una copia local con caché (nginx) y se cuenta
cuánto se le escapa.

    python -m scripts.carga_en_vivo preparar
    python -m scripts.carga_en_vivo medir --gente 100000 [--transmisiones 4] [--compras 20] [--de-golpe]

La base es propia (`clover_gente`, en el contenedor `clover-carga-db18`), nunca la de nadie. La API, su copia si la hay
y la copia de la red se encienden aparte: ver `COMO_ENCENDER`.
"""

import argparse
import asyncio
import hashlib
import heapq
import hmac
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

BASE = os.environ.get("CARGA_BASE", "postgresql+psycopg://clover:clover_local@127.0.0.1:55440/clover_gente")
API = os.environ.get("CARGA_API", "http://127.0.0.1:8097").split(",")  # con dos copias, separadas por coma
# Las copias que atienden solo lo del en vivo (en Amazon, una regla por ruta). Vacío: todas atienden de todo.
API_VIVO = [x for x in os.environ.get("CARGA_API_VIVO", "").split(",") if x]
RED = os.environ.get("CARGA_RED", "http://127.0.0.1:8098")
SECRETO = os.environ.get("CARGA_SECRETO", "")  # el de la pasarela simulada, para que confirme los pagos
# «nombre=contenedor» separados por coma: de cada uno se lee el procesador que gastó, en /cg (ver COMO_ENCENDER).
CONTENEDORES = dict(x.split("=") for x in os.environ.get("CARGA_CONTENEDORES", "").split(",") if x)
CUENTAS, RIFADORES, RIFAS = 3_000, 4, 30
COMO_ENCENDER = """
Todo en contenedores de la misma red (por `localhost`, Windows demora las conexiones más que la API):
- base: la misma de Amazon en tamaño (`clover-carga-db18`: 2 núcleos, 1 GB, 80 conexiones). No se usa `clover-db`.
- API: 1 núcleo y 2 GB por copia, como en Amazon, y fija en dos hilos (`--cpuset-cpus 10,11`): repartida entre los
  doce del equipo, con muchos pedidos a la vez gasta hasta el doble en lo mismo.
  CLOVER_ENTORNO=ensayo, CLOVER_LIMITE_CONSULTAS_MINUTO=30, sin llaves
  ajenas; python -m uvicorn app.main:app --port 8097 --proxy-headers --forwarded-allow-ips "*" --no-access-log
- red: nginx con proxy_cache, proxy_cache_lock on, proxy_cache_use_stale updating; la llave es solo la ruta; puerto 8098
- este guion, con 1 núcleo y `-v /sys/fs/cgroup:/cg:ro`, para leer el procesador de cada contenedor
"""

# Cuánto hace la gente, por persona y por segundo.
COMENTA = 0.0003  # cien mil: 30 por segundo
ME_GUSTA = 0.2 / 600  # a 1 de cada 5 le gusta en diez minutos
CON_CUENTA = 0.7
COMPRAS = 5.0  # por segundo entre todas las transmisiones, con cualquier cantidad de gente: así se comparan
CONFIRMA = 2.0  # segundos que demora la pasarela en avisar que pagó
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
        rifadores = []
        for _ in range(RIFADORES):
            rifador, ficha = f.crear_rifador(db)
            rifas = [f.crear_rifa(db, rifador, cantidad=10_000, precio=20_000).codigo for _ in range(RIFAS)]
            rifadores.append({"ficha": ficha, "rifas": rifas})
        fichas = [f.crear_usuario(db)[1] for _ in range(CUENTAS)]
    _CUENTAS.write_text(json.dumps({"rifadores": rifadores, "fichas": fichas}))
    print("Listo:", [len(r["rifas"]) for r in rifadores], "rifas y", len(fichas), "cuentas")


_CUENTAS = Path(os.environ.get("CARGA_CARPETA", tempfile.gettempdir())) / "clover_carga_en_vivo.json"


class Medidas:
    def __init__(self) -> None:
        self.desde = 0.0
        self.tiempos: dict[str, list[float]] = defaultdict(list)
        self.estados: dict[str, Counter[int]] = defaultdict(Counter)
        self.copia: Counter[str] = Counter()
        self.fallas: Counter[str] = Counter()
        self.rechazos: defaultdict[str, list[float]] = defaultdict(list)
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


def _procesador() -> dict[str, tuple[float, float]]:
    """De cada contenedor, los segundos de procesador que lleva gastados y los que lo han tenido frenado por llegar a
    su tope. Se lee del sistema: lo que dice PostgreSQL (`active_time`) cuenta también las esperas."""
    salida = {}
    for nombre, c in CONTENEDORES.items():
        gasto = int(Path(f"/cg/cpuacct/docker/{c}/cpuacct.usage").read_text()) / 1e9
        freno = dict(x.split() for x in Path(f"/cg/cpu/docker/{c}/cpu.stat").read_text().splitlines())
        salida[nombre] = (gasto, int(freno.get("throttled_time", 0)) / 1e9)
    return salida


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


class Transmision:
    """Un en vivo con su gente."""

    def __init__(self, rifador: dict[str, Any], van: int, a: argparse.Namespace, azar: random.Random) -> None:
        self.dueno = {"Authorization": f"Bearer {rifador['ficha']}"}
        self.ficha, self.codigo = rifador["ficha"], rifador["rifas"][van % len(rifador["rifas"])]
        self.mio, self.pub = f"/rifador/rifas/{self.codigo}/en-vivo", f"/rifas/{self.codigo}/en-vivo"
        self.n = 1
        # Cada persona avisa al entrar y cada 30 s: se guardan por el décimo de segundo en que les toca.
        self.turnos: list[list[tuple[float, uuid.UUID]]] = [[] for _ in range(300)]
        self.llegan: list[tuple[float, float, uuid.UUID]] = []
        for _ in range(a.gente):
            s = uuid.UUID(int=azar.getrandbits(128), version=4)
            self.llegan.append((azar.random() * a.entrada, s.int / 2**128, s))
        self.llegan.sort()
        self.entraron = 0
        self.luego: list[tuple[float, int]] = []
        self.ritmos: dict[str, tuple[float, Any]] = {}
        self.deben: dict[str, float] = {}


async def medir(a: argparse.Namespace) -> None:
    cuentas = json.loads(_CUENTAS.read_text())
    viejo = a.cliente == "viejo"
    azar = random.Random(7)
    m = Medidas()
    apis, red = itertools.cycle([Cliente(x) for x in API]), Cliente(RED)
    del_vivo = itertools.cycle([Cliente(x) for x in API_VIVO]) if API_VIVO else apis
    # Si la corrida anterior se cortó, su en vivo quedó abierto.
    _base(
        "WITH v AS (UPDATE viv_en_vivos SET estado = 'terminado', fin_en = now() "
        "WHERE estado IN ('en_prueba', 'en_vivo') RETURNING id) SELECT count(*) FROM v"
    )
    usados = Path(str(_CUENTAS) + ".usadas")
    van = int(usados.read_text()) if usados.exists() else 0
    usados.write_text(str(van + 1))
    vivos = [Transmision(r, van, a, azar) for r in cuentas["rifadores"][: a.transmisiones]]
    if len(vivos) < a.transmisiones:
        raise SystemExit(f"Solo hay {len(vivos)} rifadores preparados.")
    for v in vivos:
        for paso in ("sala", "salir"):
            cuerpo = {"avisar": False} if paso == "salir" else None
            sale = await next(del_vivo).pedir("POST", f"{v.mio}/{paso}", v.dueno, cuerpo)
            if sale[0] != 200:
                raise SystemExit(f"No salió al aire ({paso}): {sale}")
    if not viejo and not a.de_golpe and a.gente > 3_000:
        # Como cuando tantos lo esperaban: al salir ya se sabe que son muchos (`multitud.empezar`).
        n = -(-a.gente // 2_400)
        _base(
            f"WITH v AS (UPDATE viv_medidas SET uno_de = {n}, antes = {n}, desde = now() WHERE en_vivo_id IN "  # noqa: S608
            f"(SELECT id FROM viv_en_vivos WHERE estado = 'en_vivo') RETURNING 1) SELECT count(*) FROM v"
        )

    tareas: set[asyncio.Task[None]] = set()
    fichas = itertools.cycle(cuentas["fichas"])
    vendidos: list[tuple[str, int]] = []

    async def pedir(
        que: str,
        metodo: str,
        ruta: str,
        cuenta: str | None = None,
        cuerpo: Any = None,
        por: Cliente | None = None,
        ademas: dict[str, str] | None = None,
    ) -> Any:
        h = {"X-Forwarded-For": f"181.{azar.randrange(256)}.{azar.randrange(256)}.{azar.randrange(1, 255)}"}
        if cuenta:
            h["Authorization"] = f"Bearer {cuenta}"
        inicio = time.perf_counter()
        try:
            va = por or next(del_vivo if "/en-vivo" in ruta else apis)
            codigo_http, llegan, datos = await va.pedir(metodo, ruta, h | (ademas or {}), cuerpo)
        except (OSError, TimeoutError, asyncio.IncompleteReadError) as e:
            m.anotar(que, inicio, 0)
            m.fallas[f"{que}: {type(e).__name__}"] += 1
            return None
        m.anotar(que, inicio, codigo_http)
        if codigo_http >= 400 and m.desde and inicio >= m.desde:
            # Con su causa y lo que esperó: un tope por dirección responde de una; un lugar lleno, a los 500 ms.
            razon = f"{que}: {codigo_http} {json.loads(datos)['error']['codigo']}" if datos else f"{que}: {codigo_http}"
            m.rechazos[razon].append((time.perf_counter() - inicio) * 1000)
        if "x-copia" in llegan and m.desde and inicio >= m.desde:
            m.copia[f"{que} {llegan['x-copia']}"] += 1
        return json.loads(datos) if codigo_http in (200, 201) else None

    def lanzar(corrutina: Any) -> None:
        t = asyncio.create_task(corrutina)
        tareas.add(t)
        t.add_done_callback(tareas.discard)

    async def pulso(v: Transmision) -> None:
        p = await pedir("pulso por la red", "GET", v.pub + "/pulso", por=red)
        if p and p["en_vivo"]:
            v.n = p.get("presencia", {}).get("uno_de", 1)

    async def comprar(v: Transmision, cuenta: str) -> None:
        inicio = time.perf_counter()
        r = await pedir("reservar", "POST", f"/rifas/{v.codigo}/reservas", cuenta, {"al_azar": 1})
        p = await pedir("pagar", "POST", f"/reservas/{r['id']}/pagos", cuenta, {"medio": "pse"}) if r else None
        m.anotar("comprar (las dos)", inicio, 201 if p else 0)
        if not p or not SECRETO:
            return
        # Lo que hace la pasarela cuando el banco responde: también le cuesta a la API, y ahí nace el boleto.
        await asyncio.sleep(CONFIRMA)
        aviso = {
            "evento_id": f"EV-{uuid.uuid4().hex[:16]}",
            "referencia": p["referencia"],
            "resultado": "aprobado",
            "referencia_pasarela": f"SIM-{p['referencia']}",
            "monto": p["monto"],
            "moneda": "COP",
            "motivo": None,
        }
        firma = hmac.new(SECRETO.encode(), json.dumps(aviso).encode(), hashlib.sha256).hexdigest()
        if await pedir(
            "confirmar el pago", "POST", "/pasarela/notificaciones", cuerpo=aviso, ademas={"X-Firma-Pasarela": firma}
        ):
            vendidos.append((v.codigo, r["id"]))

    def avisar(v: Transmision, u: float, s: uuid.UUID) -> None:
        if viejo or u < 1 / v.n:
            lanzar(pedir("presencia", "POST", f"{v.pub}/presencia", cuerpo={"sesion": str(s)}))

    def suyo(v: Transmision) -> None:
        ruta = v.pub if viejo else f"{v.pub}/mio"
        lanzar(pedir("la página" if viejo else "lo de quien mira", "GET", ruta, next(fichas)))

    def ritmos(v: Transmision) -> dict[str, tuple[float, Any]]:  # por segundo
        pub = v.pub
        compras = {"compra": (a.compras / len(vivos), lambda: lanzar(comprar(v, next(fichas))))}
        if not a.gente:
            return compras  # la compra sola, para saber cuánto cuesta ella
        return compras | {
            "pulso": (MUESTRA_RED, lambda: lanzar(pulso(v))),
            "publico": (
                0 if viejo else 10,
                lambda: lanzar(pedir("página por la red", "GET", f"{pub}/publico", por=red)),
            ),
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
            "latido": (0.1, lambda: lanzar(pedir("latido", "POST", f"{v.mio}/latido", v.ficha))),
        }

    for v in vivos:
        v.ritmos = ritmos(v)
        v.deben = dict.fromkeys(v.ritmos, 0.0)
        await pulso(v)
    inicio = time.perf_counter()
    total = a.entrada + a.calienta + a.segundos
    antes_db, antes_cpu, antes_guion, tic = None, {}, 0.0, 0
    orden = itertools.count()
    while (t := time.perf_counter() - inicio) < total:
        tic += 1
        if antes_db is None and t >= (0 if a.de_golpe or a.entrando else a.entrada + a.calienta):
            antes_cpu = await asyncio.to_thread(_procesador)
            antes_db = await asyncio.to_thread(_base, _ACTIVIDAD)
            m.desde, antes_guion = time.perf_counter(), time.process_time()
        for v in vivos:
            turno = v.turnos[tic % 300]
            for u, s in turno:
                avisar(v, u, s)
            while v.entraron < len(v.llegan) and v.llegan[v.entraron][0] <= t:
                _, u, s = v.llegan[v.entraron]
                v.entraron += 1
                turno.append((u, s))
                avisar(v, u, s)
                if not a.adentro and azar.random() < CON_CUENTA:
                    # «Tu control» lo pide cada cuenta al abrir, sin repartirse; lo suyo de esta rifa, repartido.
                    lanzar(pedir("tu control", "GET", "/cuenta/control", next(fichas)))
                    espera = 0.0 if viejo or v.n == 1 else azar.random() * v.n * 10
                    heapq.heappush(v.luego, (t + espera, next(orden)))
            while v.luego and v.luego[0][0] <= t:
                heapq.heappop(v.luego)
                suyo(v)
            for k, (ritmo, hacer) in v.ritmos.items():
                v.deben[k] += ritmo / 10
                while v.deben[k] >= 1:
                    v.deben[k] -= 1
                    hacer()
        falta = inicio + tic * 0.1 - time.perf_counter()
        m.atraso = max(m.atraso, -falta)
        await asyncio.sleep(max(0, falta))
    duro = time.perf_counter() - m.desde
    fin_db, fin_cpu = await asyncio.to_thread(_base, _ACTIVIDAD), await asyncio.to_thread(_procesador)
    if tareas:
        _, quedan = await asyncio.wait(tareas, timeout=30)
        for x in quedan:
            x.cancel()
        await asyncio.gather(*quedan, return_exceptions=True)

    if m.atraso > 2:
        print("NO SIRVE: este guion no alcanzó a mandar a tiempo; el equipo está ocupado.")
    copias = f"{len(API)} copia(s)" + (f" y {len(API_VIVO)} solo del en vivo" if API_VIVO else "")
    como = ", de golpe" if a.de_golpe else ", ya estaban adentro" if a.adentro else ""
    print(
        f"\n{a.gente:,} personas en {len(vivos)} transmisión(es), {copias}, app {a.cliente}, "
        f"{a.compras:g} compras/s{como}, entran en {a.entrada:g} s, {duro:.0f} s medidos"
    )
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
    for razon, ms in sorted(m.rechazos.items()):
        print(f"Rechazos, {razon}: {len(ms)}; el más rápido a los {min(ms):.0f} ms")
    print(f"A la API: {a_la_api + escapan / duro:.0f} por segundo")
    print(f"Base: {(fin_db[0] - antes_db[0]) / duro:.0f} tandas/s, {fin_db[1]} conexiones al final")
    for nombre, (gasto, freno) in fin_cpu.items():
        print(
            f"Procesador de {nombre}: {(gasto - antes_cpu[nombre][0]) / duro * 100:.0f} % de un núcleo; "
            f"frenado por llegar a su tope: {(freno - antes_cpu[nombre][1]) / duro * 100:.0f} % del tiempo"
        )
    todo = {k: (g - antes_cpu[k][0]) / duro for k, (g, _) in fin_cpu.items()}
    todo["guion"] = (time.process_time() - antes_guion) / duro
    banco, hilos = todo["guion"] + todo.get("red", 0), os.cpu_count() or 1
    print(
        f"De los {hilos} hilos del equipo: el banco (guion y red) ocupó {banco / hilos * 100:.1f} %; "
        f"la API y la base, {(sum(todo.values()) - banco) / hilos * 100:.1f} %"
    )
    for v in vivos:
        final = json.loads((await next(del_vivo).pedir("GET", f"{v.pub}/pulso", {}))[2])
        await next(del_vivo).pedir("POST", f"{v.mio}/terminar", v.dueno)
        print(
            f"Conteo de {v.codigo}: {final.get('conectados')} de {v.entraron}, N = {final.get('presencia')}, "
            f"me gusta {final.get('me_gusta')}"
        )
    print(f"Atraso de este guion: {m.atraso:.1f} s; gastó {time.process_time():.0f} s de procesador")
    _cuadrar(len(vendidos))


def _cuadrar(confirmadas: int) -> None:
    """Ningún número vendido dos veces y ningún pago aprobado sin su boleto."""
    dobles, sin_boleto, boletos = _base(
        "SELECT (SELECT count(*) FROM (SELECT 1 FROM boletos WHERE estado <> 'anulado' GROUP BY rifa_id, numero "
        "HAVING count(*) > 1) x), (SELECT count(*) FROM pagos p WHERE p.estado = 'aprobado' "
        "AND p.tipo = 'compra_boletos' AND NOT EXISTS (SELECT 1 FROM boletos b WHERE b.pago_id = p.id)), "
        "(SELECT count(*) FROM boletos)"
    )
    print(
        f"Cuentas: {confirmadas} pagos confirmados en esta corrida; en toda la base, {boletos} boletos, "
        f"{dobles} números vendidos dos veces y {sin_boleto} pagos aprobados sin boleto"
    )


_ACTIVIDAD = "SELECT xact_commit, numbackends FROM pg_stat_database WHERE datname = 'clover_gente'"

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("que", choices=["preparar", "medir"])
    p.add_argument("--gente", type=int, default=1_000, help="en cada transmisión; 0: solo las compras")
    p.add_argument("--transmisiones", type=int, default=1)
    p.add_argument("--compras", type=float, default=COMPRAS, help="por segundo, entre todas")
    p.add_argument("--cliente", choices=["nuevo", "viejo"], default="nuevo")
    p.add_argument("--de-golpe", action="store_true", help="nadie los esperaba: se mide desde que entra el primero")
    p.add_argument("--entrando", action="store_true", help="mide desde que entra el primero; sin esto, ya adentro")
    p.add_argument("--adentro", action="store_true", help="abrieron la app hace rato: no piden lo de entrar")
    p.add_argument("--entrada", type=float, default=30, help="segundos en que entran todos")
    p.add_argument("--calienta", type=float, default=15)
    p.add_argument("--segundos", type=float, default=60)
    p.add_argument("--fuerza", type=float, default=1, help="veces que comentan y dan me gusta lo normal")
    a = p.parse_args()
    if a.que == "preparar":
        preparar()
    else:
        asyncio.run(medir(a))
