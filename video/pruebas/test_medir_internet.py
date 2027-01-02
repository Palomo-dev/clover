"""`medir_internet.py` con una API y una red de mentira: sin internet, sin Chrome y sin sesiones de verdad.

Desde `backend/`:

    .venv/Scripts/python -m pytest ../video/pruebas/test_medir_internet.py
"""

import http.server
import json
import os
import re
import subprocess
import sys
import threading
import time
from collections.abc import Iterator
from email.utils import formatdate
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import medir
import medir_internet as mi

RAIZ = Path(__file__).resolve().parents[2]
CLAVE = "sesion-de-mentira-123"
PULSO = {"video": "https://m/x.m3u8", "video_camino": "mux", "video_llega": True}
PROPIO = {
    "video_respaldo": "https://p/v/a/lista.m3u8",
    "video_respaldo_camino": "propio",
    "video_respaldo_llega": False,
}


class DeMentira(http.server.ThreadingHTTPServer):
    """`rutas`: (método, ruta) → (estado, cuerpo, cabeceras) o una función que lo da. `pedidos`: lo que llegó."""

    def __init__(self) -> None:
        self.rutas: dict[tuple[str, str], Any] = {}
        self.pedidos: list[tuple[str, str, Any, Any]] = []
        super().__init__(("127.0.0.1", 0), _Puerta)
        self.url = f"http://127.0.0.1:{self.server_address[1]}"
        threading.Thread(target=self.serve_forever, daemon=True).start()

    def hechos(self) -> list[str]:
        return [f"{m} {r}" for m, r, _, _ in self.pedidos]


class _Puerta(http.server.BaseHTTPRequestHandler):
    server: DeMentira

    def _todo(self) -> None:
        dicho = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.server.pedidos.append((self.command, self.path, self.headers, json.loads(dicho) if dicho else None))
        da = self.server.rutas.get(
            (self.command, self.path), (404, {"error": {"codigo": "NO", "mensaje": "No está"}}, {})
        )
        estado, cuerpo, cabeceras = da() if callable(da) else da
        datos = cuerpo if isinstance(cuerpo, bytes) else b"" if cuerpo is None else json.dumps(cuerpo).encode()
        self.send_response_only(estado)
        for k, v in {"Date": formatdate(usegmt=True), "Content-Length": str(len(datos)), **cabeceras}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(datos)

    do_GET = do_POST = do_PUT = do_DELETE = _todo

    def log_message(self, *_: Any) -> None:
        return None


@pytest.fixture
def red() -> Iterator[DeMentira]:
    s = DeMentira()
    yield s
    s.shutdown()
    s.server_close()


@pytest.fixture(autouse=True)
def limpio(monkeypatch):
    monkeypatch.setattr(medir, "RESULTADO", {})
    for v in ("RIFA", "SESION_RIFADOR", "SESION_PANEL", "SESION_REVISOR", "HORA_CAIDA"):
        monkeypatch.delenv(f"CLOVER_{v}", raising=False)


MIO = "/rifador/rifas/RF-1/en-vivo"
LIBRE = {"estado": "nada", "puede": True, "por_que_no": None}


def api(red: DeMentira, **mas: Any) -> mi.PorLaApi:
    return mi.PorLaApi(red.url, "rf-1", mi.Cuenta(red.url, CLAVE), **mas)


# ---- que no se desvíe de lo que hace la web


def test_los_tiempos_y_el_reproductor_son_los_de_las_webs():
    def numero(ruta: str, patron: str) -> float:
        return float(re.search(patron, (RAIZ / ruta).read_text("utf-8"))[1].replace("_", ""))  # type: ignore[index]

    vivo = "apps/rifadores-web/src/locales/vivo/transmision.ts"
    video = "apps/compradores-web/src/locales/sorteo/video-en-vivo.tsx"
    vigia = "packages/datos-compradores/src/logica/vigia-video.ts"
    assert numero(vivo, r"LATIDO = ([\d_]+)") == medir.LATIDO * 1000
    assert numero(vivo, r"INTENTO = ([\d_]+)") == medir.INTENTO * 1000
    for camino in mi.WEB.values():
        assert numero(video, r"maxLiveSyncPlaybackRate: ([\d.]+)") == camino["maxLiveSyncPlaybackRate"]
    assert numero(video, r"PROPIO = \{ liveSyncDurationCount: ([\d.]+)") == mi.WEB["propio"]["liveSyncDurationCount"]
    assert numero(video, r"PROPIO = .*liveSyncOnStallIncrease: (\d+)") == mi.WEB["propio"]["liveSyncOnStallIncrease"]
    assert numero(video, r"ATRASO_PROPIO_S = (\d+)") == mi.WEB["propio"]["atraso"]
    assert numero("backend/app/modulos/en_vivo/estudio.py", r"ARRANQUE = (\d+)") == mi.ARRANQUE
    tiempos = {
        "ARRANQUE_MS": 10_000,
        "QUIETO_MS": 5_000,
        "SIN_NUEVO_MS": 9_000,
        "SIN_NUEVO_MINIMO_MS": 5_000,
        "SANO_MS": 15_000,
    }
    assert {k: numero(vigia, rf"const {k} = ([\d_]+)") for k in tiempos} == tiempos  # los que usa `Gente`


# ---- la sesión


def test_la_sesion_sale_de_un_archivo_de_afuera_y_no_se_dice(red, tmp_path, monkeypatch, capsys):
    with pytest.raises(SystemExit, match="CLOVER_SESION_RIFADOR"):
        mi.cuenta("rifador", red.url)
    monkeypatch.setenv("CLOVER_SESION_RIFADOR", str(RAIZ / "video/rifador.sesion"))
    with pytest.raises(SystemExit, match="fuera del repositorio"):
        mi.cuenta("rifador", red.url)
    archivo = tmp_path / "rifador.sesion"
    monkeypatch.setenv("CLOVER_SESION_RIFADOR", str(archivo))
    with pytest.raises(SystemExit, match="No hay una sesión"):
        mi.cuenta("rifador", red.url)
    archivo.write_text(CLAVE + "\n")
    with pytest.raises(mi.FallaApi, match="404 NO: No está") as e:
        mi.cuenta("rifador", red.url)("GET", "/x")
    assert red.pedidos[-1][2]["Authorization"] == f"Bearer {CLAVE}"
    assert CLAVE not in f"{e.value!r} {capsys.readouterr()}"


def test_la_sesion_no_sigue_un_desvio(red):
    red.rutas["GET", "/x"] = (302, None, {"Location": f"{red.url}/otra"})
    with pytest.raises(mi.FallaApi):
        mi.Cuenta(red.url, CLAVE)("GET", "/x")
    assert red.hechos() == ["GET /x"]


# ---- abrir y cerrar


def test_abre_sin_avisar_y_al_final_cierra_y_esconde_la_grabacion(red):
    e, estado = api(red), ["en_vivo"]
    red.rutas["GET", MIO] = lambda: (200, {**LIBRE, "estado": estado[0]}, {})
    red.rutas["POST", f"{MIO}/sala"] = (200, {"url": f"wss://sala.{mi.DOMINIO}", "permiso": "p"}, {})
    red.rutas["POST", f"{MIO}/salir"] = (200, LIBRE, {})
    red.rutas["POST", f"{MIO}/terminar"] = lambda: (estado.__setitem__(0, "nada"), (200, LIBRE, {}))[1]
    red.rutas["PUT", f"{MIO}/grabacion"] = (200, LIBRE, {})
    red.rutas["GET", "/rifas/RF-1/en-vivo/pulso"] = (200, {**PULSO, **PROPIO}, {})
    datos = e.abrir()
    assert datos == {"donde": "propia"} and e.permiso(datos, "")["permiso"] == "p"
    e.salir(datos, 0)
    assert red.pedidos[-1][3] == {"avisar": False}
    assert e.caminos() == {
        "mux": {"video": "https://m/x.m3u8", "llega": True},
        "propio": {"video": "https://p/v/a/lista.m3u8", "llega": False},
    }
    assert red.pedidos[-1][2]["Authorization"] is None  # lo de la gente se pide sin sesión
    assert e.cerrar(espera=0)
    assert red.hechos()[-4:] == [f"GET {MIO}", f"POST {MIO}/terminar", f"GET {MIO}", f"PUT {MIO}/grabacion"]
    assert red.pedidos[-1][3] == {"visible": False}


def test_no_toca_un_en_vivo_que_no_abrio(red):
    e = api(red)
    red.rutas["GET", MIO] = (200, {**LIBRE, "estado": "en_vivo"}, {})
    with pytest.raises(SystemExit, match="ya tiene un en vivo"):
        e.exigir_libre()
    assert e.cerrar(espera=0) and red.hechos() == [f"GET {MIO}"]


def test_si_no_se_cierra_lo_dice(red):
    e = api(red)
    e.abierto = True
    red.rutas["GET", MIO] = (200, {**LIBRE, "estado": "en_prueba"}, {})
    assert not e.cerrar(espera=0) and f"DELETE {MIO}" in red.hechos()


def test_el_corte_lo_levanta_otra_persona(red):
    panel, revisor = mi.Cuenta(red.url, "a"), mi.Cuenta(red.url, "b")
    e = api(red, panel=panel, revisor=revisor)
    red.rutas["GET", MIO] = (200, LIBRE, {})
    red.rutas["GET", "/admin/en-vivos?filtro=ahora"] = (200, {"items": []}, {})
    red.rutas["GET", "/usuarios/yo"] = (200, {"id": "1"}, {})
    with pytest.raises(SystemExit, match="otra persona"):
        e.exigir_libre()
    filas = [{"id": "x", "rifa": {"codigo": "RF-9"}}, {"id": "y", "rifa": {"codigo": "RF-1"}}]
    red.rutas["GET", "/admin/en-vivos?filtro=ahora&por_pagina=100"] = (200, {"items": filas}, {})
    red.rutas["POST", "/admin/en-vivos/y/corte"] = red.rutas["POST", "/admin/en-vivos/y/levantar"] = (200, {}, {})
    e.abierto = True
    e.cortar(e.en_el_panel())
    assert len(red.pedidos[-1][3]["motivo_detalle"]) >= 10  # «otro» lo exige
    assert e.cerrar(espera=0)
    assert red.pedidos[-1][1].endswith("/y/levantar") and red.pedidos[-1][2]["Authorization"] == "Bearer b"
    assert not any("grabacion" in h for h in red.hechos())


# ---- el equipo del rifador


class Camara:
    def __init__(self) -> None:
        self.estado, self.hizo = "connected", []

    def js(self, codigo: str, *_: Any) -> Any:
        if codigo.startswith("window.sala"):
            return self.estado
        self.hizo.append(codigo.split("(")[0])


def equipo() -> tuple[mi.Equipo, Camara, list[str], list[str]]:
    camara, pidio, estado = Camara(), [], ["en_vivo"]
    e = SimpleNamespace(
        latido=lambda: pidio.append("latido") or estado[0],
        mio=lambda: pidio.append("mio") or {"estado": estado[0]},
        sala=lambda: pidio.append("sala") or {"url": "wss://x", "permiso": "p"},
        donde=lambda _: "propia",
    )
    return mi.Equipo(e, camara), camara, pidio, estado  # type: ignore[arg-type]


def test_el_equipo_avisa_cada_ocho_segundos_y_vuelve_solo():
    q, camara, pidio, estado = equipo()
    for t in range(1, 18):
        q.vuelta(t)
    assert pidio == ["latido"] * 3  # 1, 9 y 17
    pidio.clear()
    camara.estado = "signalReconnecting"
    q.vuelta(18)
    q.vuelta(20)
    assert not q._caida  # un tropiezo
    camara.estado = "reconnecting"
    for t in range(21, 30):
        q.vuelta(t)
    assert pidio == ["mio", "mio", "sala"] and camara.hizo == [
        "irse",
        "entrar",
    ]  # a los 4 s espera; a los 8, otro permiso
    camara.estado = "connected"
    q.vuelta(30)
    assert pidio[-1] == "latido"
    estado[0] = "cortado"
    q.vuelta(38)
    assert q.cierre == "cortado" and camara.hizo[-1] == "irse"


def test_sin_internet_el_equipo_no_llama_a_nadie():
    q, camara, pidio, _ = equipo()
    q.sin_red, camara.estado = True, "reconnecting"
    for t in range(1, 21):
        q.vuelta(t)
    assert not pidio
    q.sin_red = False
    q.vuelta(21)  # apenas vuelve: le da una oportunidad a la sala
    camara.estado = "connected"
    q.vuelta(22)
    assert pidio == ["mio", "latido"]


# ---- la gente


def test_la_pantalla_que_se_congela_se_abre_otra_vez_y_la_que_va_bien_no():
    van = {"propio": [0.0, 1, 2], "mux": [0.0, 1, 2]}
    abrio: list[tuple[str, int]] = []
    reloj = [0]

    def pantalla(cual: str) -> Any:
        return SimpleNamespace(js=lambda c: abrio.append((cual, reloj[0])) if c.startswith("ver(") else list(van[cual]))

    e = SimpleNamespace(caminos=lambda: {k: {"video": f"https://{k}"} for k in van})
    g = mi.Gente(e, {k: pantalla(k) for k in van})  # type: ignore[arg-type]
    for t in range(1, 60):
        reloj[0] = t
        for cual in van if t < 20 else ("mux",):
            van[cual][:2] = [t, t]
        g.vuelta(t)
    assert {c for c, _ in abrio} == {"propio"} and 28 <= abrio[0][1] <= 30  # quieta a los 5 s, y 4 más de espera
    assert abrio[1][1] - abrio[0][1] > 12  # la segunda vez espera más


# ---- la red


def lista(ultimo: float, n: int = 3, desde: int = 0) -> bytes:
    hora = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(ultimo - 2 * n))
    trozos = "".join(f"#EXTINF:2.000,\nt{desde + i}.m4s\n" for i in range(n))
    return f'#EXTM3U\n#EXT-X-MAP:URI="i0.mp4"\n#EXT-X-PROGRAM-DATE-TIME:{hora}\n{trozos}'.encode()


def test_mide_la_edad_los_aciertos_y_el_reloj(red, capsys):
    adelante, permiso = 100, {"Access-Control-Allow-Origin": mi.ORIGEN}
    ya = time.time() - adelante  # el reloj de este computador va 100 s adelante del de internet
    veces: dict[str, int] = {}

    def da(nombre: str, cuerpo: bytes) -> Any:
        def dar() -> Any:
            veces[nombre] = veces.get(nombre, 0) + 1
            como = "HIT" if veces[nombre] > 1 else "MISS"
            fechas = {
                "Date": formatdate(time.time() - adelante, usegmt=True),
                "Last-Modified": formatdate(ya - 2, usegmt=True),
            }
            return 200, cuerpo, {**permiso, **fechas, "cf-cache-status": como}

        return dar

    base = "/v/a/baja/"
    red.rutas["GET", f"{base}lista.m3u8"] = da("lista", lista(int(ya), 3))
    r = mi.Red(f"{red.url}/v/a/lista.m3u8")
    r.vuelta(0)
    assert red.hechos() == [f"GET {base}lista.m3u8"]  # lo que ya estaba no se baja
    red.rutas["GET", f"{base}lista.m3u8"] = da("lista", lista(int(ya), 4))
    red.rutas["GET", f"{base}t3.m4s"] = da("t3", b"x")
    r.vuelta(0)
    assert all(p[2]["Origin"] == mi.ORIGEN for p in red.pedidos)
    assert abs(r.corrido - adelante) <= 1
    assert (dict(r.trozos[0]), dict(r.trozos[1])) == ({"MISS": 1}, {"HIT": 1}) and r.sin_permiso == 0
    r.decir()
    assert 2 <= medir.RESULTADO["red: edad de la lista"][0] <= 4
    assert medir.RESULTADO["red: trozos que la segunda vez van al almacén (%)"] == (0, 1)
    assert medir.RESULTADO["red: pedidos que no se guardan (%)"] == (0, 0)


def test_hasta_cuando_llega_la_lista_y_el_atraso():
    assert mi.hasta_cuando("#EXTM3U\n") is None
    dos = "#EXT-X-PROGRAM-DATE-TIME:1970-01-01T00:00:10.000Z\n#EXTINF:2.0,\nt0.m4s\n"
    otro = "#EXT-X-PROGRAM-DATE-TIME:1970-01-01T00:01:00.500Z\n#EXTINF:2.0,\nt1.m4s\n#EXTINF:1.5,\nt2.m4s\n"
    assert mi.hasta_cuando(dos + otro) == 64.0  # manda la última hora: la señal se fue y volvió


# ---- cortar


def test_que_falle_la_red_de_aqui_no_es_que_dejo_de_abrir(red):
    red.rutas["GET", "/a"] = (200, b"", {})
    red.rutas["GET", "/lleno"] = (429, None, {})
    assert mi.abre(f"{red.url}/a") and mi.abre(f"{red.url}/lleno") and not mi.abre(f"{red.url}/b")
    assert mi.abre("http://127.0.0.1:9/")


def test_prueba_las_listas_y_el_ultimo_trozo_hasta_que_ninguno_abre(red):
    principal = b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nmedia/lista.m3u8\n"
    red.rutas |= {
        ("GET", r): (200, c, {}) for r, c in (("/v/lista.m3u8", principal), ("/v/media/lista.m3u8", lista(99)))
    }
    red.rutas["GET", "/v/media/t2.m4s"] = (200, b"x", {})
    ver = mi.directos({"propio": f"{red.url}/v/lista.m3u8"})
    assert [u.rsplit("/", 1)[1] for u in ver["propio"]] == ["lista.m3u8", "lista.m3u8", "t2.m4s"]
    desde = time.time()
    threading.Timer(0.5, red.rutas.clear).start()
    threading.Timer(
        1, lambda: red.rutas.update({("GET", "/v/media/t2.m4s"): (200, b"x", {})})
    ).start()  # una copia vieja
    threading.Timer(1.4, red.rutas.clear).start()
    assert 1 <= mi.hasta_que_no_abran(ver, desde, tope=10, quietos=1)["propio"] <= 1.9
    with pytest.raises(RuntimeError, match="ya respondía 404"):
        mi.directos({"propio": f"{red.url}/v/lista.m3u8"})


def test_lo_que_nunca_deja_de_abrir_no_cumple(red):
    red.rutas["GET", "/a"] = (200, b"", {})
    assert mi.hasta_que_no_abran({"mux": [f"{red.url}/a"]}, time.time(), tope=0.5, quietos=1) == {"mux": 999.0}


# ---- las caídas


def test_la_hora_de_amazon_necesita_zona():
    assert mi.leer_hora("1970-01-01T00:01:40.5-05:00\n") == 5 * 3600 + 100.5 and mi.leer_hora("100.5") == 100.5
    assert mi.leer_hora("2027-01-01T21:30:12") is None and mi.leer_hora("") is None


def test_espera_la_hora_y_no_usa_la_de_antes(tmp_path, monkeypatch, capsys):
    archivo = tmp_path / "hora.txt"
    monkeypatch.setenv("CLOVER_HORA_CAIDA", str(archivo))
    archivo.write_text("100")
    time.sleep(0.05)
    with pytest.raises(RuntimeError, match="No llegó"):
        mi.esperar_hora("mezcla", lambda: 0, tope=0.2, cada=0.05)
    visto = []

    def parar() -> None:
        visto.append((tmp_path / "hora.txt.aviso").read_text("utf-8"))
        archivo.write_text(str(time.time() - 50))

    threading.Timer(0.3, parar).start()
    assert abs(mi.esperar_hora("empaque", lambda: 50, tope=5, cada=0.05) - time.time()) < 1  # con el reloj corregido
    assert visto == ["empaque"] and not (tmp_path / "hora.txt.aviso").exists()
    threading.Timer(0.3, lambda: archivo.write_text("100")).start()
    with pytest.raises(RuntimeError, match="no es la de esta"):
        mi.esperar_hora("sala", lambda: 0, tope=5, cada=0.05)
    assert capsys.readouterr().out.count(mi.AVISO) == 3


def test_dice_a_cual_camino_le_pego_la_mezcla():
    ya = time.time() * 1000
    bien = [[ya - 8000 + i * 100, ya - 100 + i] for i in range(5)]
    hueco = [[ya - 60_000, ya - 50_000], [ya - 20_000, ya]]  # se congeló y ya volvió
    pantallas = {k: SimpleNamespace(js=lambda _, c=c: c) for k, c in (("propio", bien), ("mux", hueco))}
    assert mi.EnInternet.los_que_cayeron(SimpleNamespace(pantallas=pantallas), ya / 1000 - 30) == ["mux"]  # type: ignore[arg-type]
    assert medir.salto(hueco, ya / 1000 - 30) == (ya / 1000 - 50, ya / 1000, 40)


# ---- repetir


def test_al_repetir_se_ve_el_aviso_y_se_detiene_si_algo_quedo_abierto(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(medir, "carga", lambda: "10 %")
    monkeypatch.setattr(medir.time, "sleep", lambda _: None)
    programa = tmp_path / "p.py"
    programa.write_text(
        "import sys\nprint('AVISO: para', sys.argv[2])\nprint('RESULTADO {\"a\": [5, 10]}')\nprint('todo apagado')\n"
    )
    assert medir.repetir("caida", 2, "sala", programa=str(programa)) == 0
    dicho = capsys.readouterr().out
    assert dicho.count("AVISO: para sala") == 2 and "a: mediana 5, de 5 a 5; cumple 2 de 2 (meta 10)" in dicho
    programa.write_text("print('OJO')\n")
    medir.repetir("caida", 2, "sala", programa=str(programa))
    assert "caida sala, 1 corridas" in capsys.readouterr().out


def test_lo_que_no_se_entiende_muestra_la_ayuda(capsys):
    for args in ([], ["caida"], ["caida", "api"], ["normal", "x"], ["sesion"], ["sesion", "otro"]):
        assert mi.main(args) == 2
    with pytest.raises(SystemExit, match="CLOVER_SESION_REVISOR"):
        mi.main(["cortar", "3"])
    with pytest.raises(SystemExit, match="CLOVER_RIFA"):
        mi.main(["normal"])


# ---- cada modo de principio a fin, con el tiempo de mentira


class Mundo:
    """Un en vivo que se ve 8 s tarde. `faltan`: lo que la cámara dio y ese camino perdió, (desde, hasta)."""

    def __init__(self) -> None:
        self.t = self.t0 = 1_800_000_000.0
        self.rondas: list[mi.Ronda] = []
        self.faltan: dict[str, tuple[float, float]] = {}
        self.estado, self.cortado, self.hechos = "nada", 0.0, []
        self.sin_red = (0.0, 0.0)

    def time(self) -> float:
        return self.t

    def sleep(self, cuanto: float) -> None:
        fin = self.t + cuanto
        while self.t < fin:
            self.t = min(fin, self.t + 0.5)
            for r in self.rondas:
                if not r._fin.is_set():
                    r.una()

    def pedir(self, url: str, metodo: str = "GET", token: str = "", cuerpo: Any = None, espera: float = 0) -> mi.Visto:
        self.t += 0.1
        ruta = "/" + url.split("://", 1)[1].split("/", 1)[1]
        fecha = {"Date": formatdate(self.t, usegmt=True), "Last-Modified": formatdate(self.t - 2, usegmt=True)}
        cabeceras = {**fecha, "cf-cache-status": "HIT", "Access-Control-Allow-Origin": "*"}
        if "api." not in url:
            if self.cortado and self.t > self.cortado + 3:
                return mi.Visto(404, cabeceras, b"", self.t, self.t)
            principal = b"#EXTM3U\nalta/lista.m3u8\n"
            dice = (
                b"x"
                if url.endswith(".m4s")
                else principal
                if url.endswith("v/lista.m3u8")
                else lista(self.t - 1, desde=int(self.t // 2))
            )
            return mi.Visto(200, cabeceras, dice, self.t, self.t)
        self.hechos.append(f"{metodo} {ruta}")
        sala = {"url": f"wss://sala.{mi.DOMINIO}", "permiso": "p"}
        if ruta.endswith("/sala"):
            self.estado = self.estado if self.estado != "nada" else "en_prueba"
        if ruta.endswith("/salir"):
            self.estado = "en_vivo"
        if ruta.endswith(("/terminar", "/corte")):
            self.estado, self.cortado = "nada", self.t if ruta.endswith("/corte") else 0.0
        estado = "cortado" if self.cortado else self.estado
        dicho: Any = {**LIBRE, "estado": self.estado}
        for fin, da in (
            ("/sala", sala),
            ("/latido", {"estado": estado}),
            (
                "/pulso",
                {**PULSO, **PROPIO, "video_respaldo": "https://video/v/lista.m3u8", "video_respaldo_llega": True},
            ),
            ("por_pagina=100", {"items": [{"id": "y", "rifa": {"codigo": "RF-1"}}]}),
            ("/usuarios/yo", {"id": token}),
        ):
            dicho = da if ruta.endswith(fin) else dicho
        return mi.Visto(200, cabeceras, json.dumps(dicho).encode(), self.t, self.t)


class Hoja:
    def __init__(self, m: Mundo, cual: str) -> None:
        self.m, self.cual, self.pedido = m, cual, m.t

    def internet(self, hay: bool) -> None:
        if not hay:
            self.m.sin_red = (self.m.t, self.m.t + 20)
            self.m.faltan = dict.fromkeys(("propio", "mux"), self.m.sin_red)

    def cdp(self, *_: Any, **__: Any) -> dict[str, Any]:
        return {}

    def cuadros(self) -> list[list[float]]:
        a, b = self.m.faltan.get(self.cual, (0, 0))
        horas = [self.m.t0 + i / 2 for i in range(int((self.m.t - self.m.t0 - 8) * 2))]
        return [[1000 * h, 1000 * (h + 8)] for h in horas if not a <= h < b and h + 8 >= self.pedido]

    def js(self, codigo: str, *_: Any) -> Any:
        if codigo.startswith("ver("):
            self.cual = "propio" if "/v/lista" in codigo else "mux"
        if codigo.startswith("window.sala"):
            a, b = self.m.sin_red
            return "reconnecting" if a <= self.m.t < b + 3 else "connected"
        vistos = self.cuadros()
        for empieza, da in (
            ("cuadros.length", lambda: 1000 * (self.pedido + 1)),
            ("cuadros.at", lambda: vistos[-1][1]),
            ("cuadros", lambda: vistos),
            ("pedido", lambda: 1000 * self.pedido),
            ("hls.playingDate", lambda: [6000, 4000]),
            ("hls.latency", lambda: 4.0),
            ("estado.quieta", lambda: 0),
            ("estado.calidades", lambda: []),
            ("(() =>", lambda: [vistos[-1][0] if vistos else 0, self.m.t // 2, 2]),
        ):
            if codigo.startswith(empieza):
                return da()
        return None


@pytest.fixture
def mundo(tmp_path, monkeypatch) -> Mundo:
    import navegador

    m = Mundo()

    class Falso:
        def __init__(self, origen: str) -> None:
            assert origen == mi.ORIGEN

        def __enter__(self) -> "Falso":
            return self

        def __exit__(self, *_: Any) -> None:
            return None

        def abrir(self, ruta: str) -> Hoja:
            return Hoja(m, "mux")

    monkeypatch.setattr(navegador, "Navegador", Falso)
    for modulo in (medir, mi):
        monkeypatch.setattr(modulo, "time", m)
        monkeypatch.setattr(modulo, "dos_hilos", lambda: None)
    monkeypatch.setattr(mi, "RESULTADO", medir.RESULTADO)
    monkeypatch.setattr(mi, "pedir", m.pedir)
    monkeypatch.setattr(mi.Ronda, "start", lambda r: m.rondas.append(r))
    monkeypatch.setenv("CLOVER_RIFA", "RF-1")
    for quien in ("RIFADOR", "PANEL", "REVISOR"):
        (tmp_path / quien).write_text(quien)
        monkeypatch.setenv(f"CLOVER_SESION_{quien}", str(tmp_path / quien))
    return m


def cifras() -> dict[str, float]:
    return {k: v for k, (v, _) in medir.RESULTADO.items()}


def test_normal_y_mala_red(mundo, capsys):
    assert mi.main(["normal"]) == 0
    dicho, dio = capsys.readouterr().out, cifras()
    assert dio["propio: cámara a pantalla"] == dio["mux: cámara a pantalla"] == 8 and dio["red: edad de la lista"] == 2
    assert "hasta entrar al empaque 2." in dicho and "reproductor 4.00 s" in dicho and "todo apagado" in dicho
    assert mundo.hechos[-1] == f"PUT {MIO}/grabacion" and sum("latido" in h for h in mundo.hechos) > 15
    assert mi.main(["red"]) == 0 and cifras()["propio: quieta 30 s a 300 kbps"] == 0


def test_sin_internet_se_cuenta_desde_el_corte(mundo):
    assert mi.main(["internet"]) == 0
    dio = cifras()
    assert 28 <= dio["propio: vuelve a ver"] <= 29 and 20 <= dio["mux: imagen quieta"] <= 21


def test_cortar_cuenta_hasta_la_ultima_vez_que_abrio(mundo, capsys):
    assert mi.main(["cortar"]) == 0
    dio = cifras()
    assert 2 <= dio["propio: deja de abrir"] <= 4 and 2 <= dio["mux: deja de abrir"] <= 4
    assert mundo.hechos[-1] == "POST /admin/en-vivos/y/levantar" and not any("grabacion" in h for h in mundo.hechos)
    assert "supo que se cerró: cortado" in capsys.readouterr().out


@pytest.mark.parametrize(("pieza", "caen"), [("empaque", ["propio"]), ("mezcla", ["mux"]), ("sala", ["propio", "mux"])])
def test_caida(mundo, monkeypatch, pieza, caen):
    def parar(*_: Any) -> float:
        mundo.faltan = dict.fromkeys(caen, (mundo.t, mundo.t + 40))
        return mundo.t

    monkeypatch.setattr(mi, "esperar_hora", parar)
    assert mi.main(["caida", pieza]) == 0
    dio = cifras()
    for cual in ("propio", "mux"):
        assert (f"{cual}: vuelve a ver" in dio) == (cual in caen)
        assert (f"{cual}: quieta mientras falla el otro" in dio) == (cual not in caen)
    assert 47 <= dio[f"{caen[0]}: vuelve a ver"] <= 49 and 40 <= dio[f"{caen[0]}: imagen quieta"] <= 41


def test_si_algo_falla_igual_se_cierra(mundo, monkeypatch, capsys):
    monkeypatch.setattr(mi.EnInternet, "mirar", lambda *_: 1 / 0)
    with pytest.raises(ZeroDivisionError):
        mi.main(["normal"])
    assert mundo.estado == "nada" and "todo apagado" in capsys.readouterr().out


def test_volver_es_quedarse_andando():
    def cuadros(*tramos):
        return [[t * 100, t * 100] for a, b in tramos for t in range(a * 10, b * 10)]

    assert medir.firme(cuadros((0, 40)), 5) == 5
    assert (
        medir.firme(cuadros((0, 12), (85, 110)), 5) == 85
    )  # anduvo 7 segundos y se volvió a congelar: no había vuelto
    assert medir.firme(cuadros((0, 12), (85, 90)), 5) is None  # todavía no se sabe
    assert medir.firme(cuadros((0, 40), (70, 90)), 5) == 5  # lo de después ya es otra cosa


def test_la_copia_de_ensayo_usa_la_sala_de_produccion() -> None:
    """`CLOVER_DOMINIO` es `ensayo.…` y la sala es una sola: la que dice `CLOVER_SALA`."""
    codigo = (
        "import medir_internet as m; e = m.PorLaApi.__new__(m.PorLaApi); "
        "print(m.API, *(e.donde({'url': u}) for u in ('wss://sala.goclover.app', 'wss://x.livekit.cloud')))"
    )
    ambiente = {**os.environ, "CLOVER_DOMINIO": "ensayo.goclover.app", "CLOVER_SALA": "sala.goclover.app"}
    r = subprocess.run(
        [sys.executable, "-c", codigo], cwd=Path(mi.__file__).parent, env=ambiente, capture_output=True, text=True
    )
    assert r.stdout.split() == ["https://api.ensayo.goclover.app", "propia", "repuesto"], r.stderr
