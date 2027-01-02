"""El empaque con dobles: sin ffmpeg, sin MediaMTX y sin nube. Desde `backend/`:

    .venv/Scripts/python -m pytest ../video/pruebas/test_empaque.py

Con la señal de verdad se ensaya en `medir.py`.
"""

import base64
import hashlib
import http.server
import io
import itertools
import json
import logging
import os
import re
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from typing import Any, ClassVar

import pytest

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[2] / "backend")]

from empaque import almacen, archivos, codificador, listas, mp4, senal, servidor  # noqa: E402
from empaque.config import Config  # noqa: E402
from empaque.listas import CALIDADES, Trozo  # noqa: E402

# ---- MP4


def caja(tipo: bytes, *dentro: bytes) -> bytes:
    cuerpo = b"".join(dentro)
    return struct.pack(">I", 8 + len(cuerpo)) + tipo + cuerpo


def pista(numero: int, tipo: bytes, escala: int) -> bytes:
    avcc = caja(b"avcC", bytes([1, 0x4D, 0x40, 0x1F]))
    muestra = caja(b"avc1", bytes(24), struct.pack(">HH", 480, 854), bytes(50), avcc) if tipo == b"vide" else b""
    return caja(
        b"trak",
        caja(b"tkhd", bytes(12), struct.pack(">I", numero)),
        caja(
            b"mdia",
            caja(b"mdhd", bytes(12), struct.pack(">I", escala)),
            caja(b"hdlr", bytes(8), tipo),
            caja(b"minf", caja(b"stbl", caja(b"stsd", bytes(8), muestra))),
        ),
    )


def inicio(*pistas: bytes) -> bytes:
    trex = [caja(b"trex", struct.pack(">5I", 0, n, 1, 1024, 0)) for n in (1, 2)]
    return caja(b"ftyp", b"iso5") + caja(b"moov", *pistas, caja(b"mvex", *trex))


def pedazo(*partes: tuple[int, int, list[int]], relleno: bytes = b"x") -> bytes:
    """(pista, empieza, duraciones)."""
    trafs = [
        caja(
            b"traf",
            caja(b"tfhd", struct.pack(">II", 0x020000, n)),
            caja(b"tfdt", struct.pack(">IQ", 0x01000000, t)),
            caja(b"trun", struct.pack(">III", 0x000301, len(ds), 8), *(struct.pack(">II", d, 9) for d in ds)),
        )
        for n, t, ds in partes
    ]
    return caja(b"moof", *trafs) + caja(b"mdat", relleno)


INICIO = inicio(pista(1, b"vide", 1000), pista(2, b"soun", 48000))


def lector(datos: bytes) -> Any:
    resto = [datos]

    def pedir(n: int) -> bytes:
        sale, resto[0] = resto[0][:n], resto[0][n:]
        return sale

    return pedir


def test_lee_lo_que_escribe_ffmpeg_y_descarta_lo_cortado():
    datos = INICIO + pedazo((1, 2000, [33, 33, 34]), (2, 96000, [1024] * 3)) + pedazo((1, 2100, [50]))[:-3]
    i, p = list(mp4.leer(lector(datos)))
    assert i.de("vide").codec == "avc1.4d401f" and (i.de("vide").ancho, i.de("vide").alto) == (480, 854)
    assert p.tiempos == {"vide": (2.0, 0.1), "soun": (2.0, 0.064)}


# ---- juntar las calidades


def de_video(t: float, dura: float = 2.0, marca: bytes = b"v") -> mp4.Pedazo:
    return mp4.Pedazo(marca, {"vide": (t, dura), "soun": (t, dura)})


def armar(minimo: float = codificador.MINIMO, **filas: list[mp4.Pedazo]) -> list[codificador.Fila]:
    audio = filas.pop("audio", [mp4.Pedazo(b"a", {"soun": (x / 4, 0.25)}) for x in range(80)])
    colas = {c: iter(filas.get(c, filas["alta"])) for c in CALIDADES} | {"audio": iter(audio)}
    return list(codificador.armar(lambda c: next(colas[c], None), minimo))


def test_el_mismo_trozo_es_el_mismo_momento_en_todas():
    filas = armar(alta=[de_video(t) for t in (0, 2, 4, 6)], baja=[de_video(t, marca=b"b") for t in (0, 4, 6)])
    assert [f.empieza for f in filas] == [0, 4, 6]  # a la baja le faltó uno: ese no sale en ninguna
    assert all(f.datos["baja"] == b"b" and len(f.datos["audio"]) == 8 for f in filas)


def test_los_pedazos_cortos_se_pegan_y_el_primero_estirado_no_sale():
    filas = armar(1.5, alta=[de_video(0, 3.9), de_video(3.9, 1), de_video(4.9, 1), de_video(5.9)])
    assert [(f.empieza, round(f.dura, 1)) for f in filas] == [(3.9, 2.0), (5.9, 2.0)]


def test_con_un_cuadro_clave_por_segundo_cada_trozo_es_de_un_segundo():
    filas = armar(
        alta=[de_video(0, 1.7), *(de_video(1.7 + n, 0.999) for n in range(3)), de_video(4.7, 0.4), de_video(5.1, 0.6)]
    )
    # El primero venía estirado: con él, la lista diría 2 segundos y la gente se vería más lejos.
    assert [(f.empieza, round(f.dura, 1)) for f in filas] == [(1.7, 1.0), (2.7, 1.0), (3.7, 1.0), (4.7, 1.0)]


def test_una_senal_con_cuadro_clave_cada_dos_segundos_sigue_sirviendo():
    """La API de antes la pide así: no se pierde ni el primer trozo, y la lista lo dice."""
    filas = armar(alta=[de_video(t) for t in (0, 2, 4)])
    assert [(f.empieza, f.dura) for f in filas] == [(0, 2), (2, 2), (4, 2)]
    lista = listas.de_calidad("alta", [Trozo(n, 0, 2.0, 2.0, 0, (1,) * 4) for n in range(3)])
    assert "TARGETDURATION:2\n" in lista and "HOLD-BACK=6.0\n" in lista


def test_el_video_no_espera_un_audio_que_no_llega():
    filas = armar(alta=[de_video(0), de_video(2)], audio=[])
    assert [f.audio for f in filas] == [0, 0]
    t = Trozo(0, 0, 2.0, 0, 0.0, (1, 1, 1, 0))
    assert "#EXT-X-GAP\nt0.m4s" in listas.de_calidad("audio", [t]) and "GAP" not in listas.de_calidad("alta", [t])


# ---- las listas


def test_la_lista_viva_trae_lo_ultimo_y_marca_el_salto():
    trozos = [Trozo(n, int(n >= 12), 2.0, 2.0, 1000.0 + 2 * n, (1, 1, 1, 1)) for n in range(25)]
    lista = listas.de_calidad("alta", trozos)
    assert "#EXT-X-MEDIA-SEQUENCE:5\n#EXT-X-DISCONTINUITY-SEQUENCE:0" in lista and "ENDLIST" not in lista
    assert '#EXT-X-DISCONTINUITY\n#EXT-X-MAP:URI="i1.mp4"\n#EXT-X-PROGRAM-DATE-TIME:1970-01-01T00:17:04.000Z' in lista
    toda = listas.de_calidad("alta", trozos, todo=True)
    assert toda.count(".m4s") == 25 and toda.endswith("#EXT-X-ENDLIST\n") and "PLAYLIST-TYPE:VOD" in toda
    despues = listas.de_calidad("alta", [*trozos, *(Trozo(n, 1, 2.0, 2.0, 0, (1,) * 4) for n in range(25, 33))])
    assert "#EXT-X-DISCONTINUITY-SEQUENCE:1" in despues and "#EXT-X-DISCONTINUITY\n" not in despues


def test_con_trozos_de_un_segundo_la_lista_guarda_los_mismos_veinte_y_dice_que_tan_cerca_verlo():
    trozos = [Trozo(n, 0, 1.0, 1.02, 1000.0 + n, (1, 1, 1, 1)) for n in range(50)]
    lista = listas.de_calidad("alta", trozos)
    assert lista.count(".m4s") == 20 and "TARGETDURATION:1\n" in lista
    assert "#EXT-X-SERVER-CONTROL:HOLD-BACK=3.5\n" in lista  # lo que usan las apps; la web dice el suyo
    assert "HOLD-BACK" not in listas.de_calidad("alta", trozos, todo=True)


# ---- el almacén


def de_s3(cabeza: Any, metodo: str, ruta: str, cuerpo: bytes) -> bool:
    """¿La firma es buena? La rehace el firmador de la API, que es otro código."""
    from app.modulos.archivos.almacen_s3 import FirmadorV4

    nombres = cabeza["Authorization"].split("SignedHeaders=")[1].split(",")[0].split(";")
    suyas = {n: cabeza[n] for n in nombres if n not in ("host", "x-amz-date", "x-amz-content-sha256")}
    hora = datetime.strptime(cabeza["x-amz-date"], "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC)
    huella = hashlib.sha256(cuerpo).hexdigest()
    url = f"http://{cabeza['Host']}{ruta}"
    buena = FirmadorV4("LL", "SS", "auto").firmar_cabeceras(metodo, url, suyas, huella, hora)
    return huella == cabeza["x-amz-content-sha256"] and buena["Authorization"] == cabeza["Authorization"]


class S3DeMentira:
    def __init__(self) -> None:
        self.cosas: dict[str, tuple[bytes, dict[str, str]]] = {}
        self.fallas, self.pagina = 0, 3
        self.demora_copia, self.pedidos = 0.0, 0
        doble = self

        class Puerta(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def _todo(self) -> None:
                cuerpo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                if not de_s3(self.headers, self.command, self.path, cuerpo):
                    return self._di(403)
                if doble.fallas:
                    doble.fallas -= 1
                    return self._di(503)
                doble.pedidos += 1
                u = urllib.parse.urlsplit(self.path)
                llave, q = urllib.parse.unquote(u.path[1:]), dict(urllib.parse.parse_qsl(u.query))
                if "list-type" in q:
                    todas = sorted(k for k in doble.cosas if k.startswith(f"{llave}/{q['prefix']}"))
                    desde = int(q.get("continuation-token", 0))
                    van = todas[desde : desde + doble.pagina]
                    sigue = desde + doble.pagina
                    xml = "".join(f"<Contents><Key>{k.split('/', 1)[1]}</Key></Contents>" for k in van)
                    xml += f"<NextContinuationToken>{sigue}</NextContinuationToken>" if sigue < len(todas) else ""
                    return self._di(200, f'<L xmlns="http://s3.amazonaws.com/doc/2006-03-01/">{xml}</L>'.encode())
                if self.command == "PUT":
                    copia = self.headers.get("x-amz-copy-source")
                    if copia:
                        time.sleep(doble.demora_copia)
                        cuerpo = doble.cosas[copia[1:]][0]
                    doble.cosas[llave] = (cuerpo, {k.lower(): v for k, v in self.headers.items()})
                    return self._di(200)
                if self.command == "POST" and "delete=" in u.query:
                    assert self.headers["Content-MD5"] == base64.b64encode(hashlib.md5(cuerpo).digest()).decode()  # noqa: S324
                    for k in ET.fromstring(cuerpo).iterfind("{*}Object/{*}Key"):  # noqa: S314
                        doble.cosas.pop(f"{llave}/{k.text}", None)
                    return self._di(200, b"<DeleteResult/>")
                if self.command == "DELETE":
                    doble.cosas.pop(llave, None)
                    return self._di(204)
                return self._di(200, doble.cosas[llave][0]) if llave in doble.cosas else self._di(404)

            do_GET = do_PUT = do_DELETE = do_POST = _todo

            def _di(self, estado: int, cuerpo: bytes = b"") -> None:
                self.send_response(estado)
                self.send_header("Content-Length", str(len(cuerpo)))
                self.end_headers()
                self.wfile.write(cuerpo)

            def log_message(self, *_: Any) -> None:
                return None

        self.s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Puerta)
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.s.server_address[1]}"


@pytest.fixture
def s3() -> Iterator[S3DeMentira]:
    doble = S3DeMentira()
    yield doble
    doble.s.shutdown()
    doble.s.server_close()


def config(**mas: Any) -> Config:
    de_s3_ = {"s3_balde": "pub", "s3_balde_estado": "priv", "s3_llave": "LL", "s3_secreto": "SS"}
    return Config(**{"llave": "L", "publica": "https://v.test", **de_s3_, **mas})


CODIGO = "c" * 32


@pytest.fixture(params=["disco", "s3"])
def donde(request, tmp_path, s3) -> Any:
    if request.param == "disco":
        return almacen.Disco(str(tmp_path))
    s3.purgados = []
    return almacen.S3(config(s3_url=s3.url), purgar=s3.purgados.append)


def test_los_dos_almacenes_se_portan_igual(donde):
    donde.anotar("x/senal", {"a": 1})
    for n in range(8):
        donde.anotar(f"x/b{n}", [n])
    assert donde.leer("x/senal") == {"a": 1} and donde.leer("x/nada") is None and donde.anotadas("nada") == []
    assert donde.anotadas("x") == [*(f"x/b{n}" for n in range(8)), "x/senal"]
    donde.olvidar("x/b0")
    donde.olvidar("x/b0")
    assert len(donde.anotadas("x")) == 8
    donde.olvidar("x")
    assert donde.anotadas("x") == []


def test_en_s3_cada_archivo_dice_cuanto_dura_y_cortar_purga_la_red(s3):
    purgados: list[str] = []
    a = almacen.S3(config(s3_url=s3.url), purgar=purgados.append)
    base = f"v/{CODIGO}"
    for ruta in ("lista.m3u8", "pulso.json", "alta/lista.m3u8", "alta/i0.mp4", "alta/t0.m4s", "alta/t1.m4s"):
        a.poner(f"{base}/{ruta}", b"hola")
    dura = lambda r: s3.cosas[f"pub/{base}/{r}"][1]["cache-control"]  # noqa: E731
    assert (dura("alta/lista.m3u8"), dura("pulso.json")) == ("public, max-age=1", "public, max-age=2")
    assert dura("alta/t0.m4s") == "public, max-age=300, immutable"
    assert s3.cosas[f"pub/{base}/alta/t0.m4s"][1]["content-type"] == "video/iso.segment"
    a.terminar([f"{base}/alta/t0.m4s"])
    assert dura("alta/t0.m4s") == "public, max-age=31536000, immutable"
    assert s3.cosas[f"pub/{base}/alta/t0.m4s"][0] == b"hola"
    a.borrar_todo(CODIGO)
    assert not s3.cosas and purgados == [CODIGO]


def test_al_cortar_una_larga_lo_primero_que_se_va_son_las_listas(s3):
    """Con miles de trozos, averiguar cuáles son se demora: eso no puede tener a la gente viendo."""
    a = almacen.S3(config(s3_url=s3.url), purgar=lambda _c: None)
    base = f"v/{CODIGO}"
    for ruta in ("lista.m3u8", "alta/lista.m3u8", "audio/lista.m3u8", "alta/t0.m4s"):
        a.poner(f"{base}/{ruta}", b"x")
    quedaban: list[list[str]] = []
    listar = a._listar
    a._listar = lambda *q: (quedaban.append(list(s3.cosas)), listar(*q))[1]  # type: ignore[method-assign]
    a.borrar_todo(CODIGO)
    assert quedaban[0] == [f"pub/{base}/alta/t0.m4s"] and not s3.cosas


def test_s3_insiste_si_falla_y_se_queja_si_le_dicen_que_no(s3, monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda _: None)
    a = almacen.S3(config(s3_url=s3.url))
    s3.fallas = 2
    a.poner(f"v/{CODIGO}/lista.m3u8", b"x")
    assert len(s3.cosas) == 1
    s3.fallas = 9
    with pytest.raises(almacen.ErrorAlmacen):
        a.poner(f"v/{CODIGO}/lista.m3u8", b"x")
    s3.fallas = 0
    with pytest.raises(almacen.ErrorAlmacen) as falla:
        almacen.S3(config(s3_url=s3.url, s3_secreto="otro")).poner(f"v/{CODIGO}/lista.m3u8", b"x")
    assert "otro" not in str(falla.value)
    with pytest.raises(almacen.ErrorAlmacen):
        almacen.S3(config(s3_url="http://otro.sitio"))


def test_la_purga_de_cloudflare_pide_solo_esa_transmision():
    class Red:
        status = 200

        def request(self, *a: Any) -> None:
            self.pedido = a

        def getresponse(self) -> Any:
            return self

    red = Red()
    almacen.purgar_cloudflare(config(cf_zona="Z", cf_llave="K"), CODIGO, red)
    assert red.pedido[1] == "/client/v4/zones/Z/purge_cache"
    assert json.loads(red.pedido[2]) == {"prefixes": [f"v.test/v/{CODIGO}"]}
    red.status = 403
    with pytest.raises(almacen.ErrorAlmacen):
        almacen.purgar_cloudflare(config(cf_zona="Z", cf_llave="K"), CODIGO, red)


def test_solo_se_sirve_lo_publico(tmp_path):
    a = almacen.Disco(str(tmp_path))
    a.poner(f"v/{CODIGO}/alta/t0.m4s", b"trozo")
    a.anotar("x/senal", {"secreto": 1})
    s = archivos.servidor(str(tmp_path), ("127.0.0.1", 0))
    threading.Thread(target=s.serve_forever, daemon=True).start()

    def abrir(ruta: str) -> tuple[int, str]:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{s.server_address[1]}/{ruta}") as r:
                return r.status, r.headers["Cache-Control"]
        except urllib.error.HTTPError as e:
            return e.code, e.headers["Cache-Control"]

    try:
        assert abrir(f"v/{CODIGO}/alta/t0.m4s") == (200, "public, max-age=300, immutable")
        for ruta in ("estado/x/senal", f"v/{CODIGO}/../../estado/x/senal", f"v/{CODIGO}/alta/", "v/", ""):
            assert abrir(ruta) == (404, "no-store")
        a.terminar([f"v/{CODIGO}/alta/t0.m4s"])
        assert abrir(f"v/{CODIGO}/alta/t0.m4s")[1] == "public, max-age=31536000, immutable"
        a.borrar_todo(CODIGO)
        assert abrir(f"v/{CODIGO}/alta/t0.m4s")[0] == 404
    finally:
        s.shutdown()
        s.server_close()


# ---- una transmisión completa, con una señal de mentira


class Codificador:
    """Entrega los trozos que la prueba le diga."""

    vivos: ClassVar[list["Codificador"]] = []

    def __init__(self, _entrada: str, empezar: Any, salir: Any) -> None:
        self.vivo, self.avisos, self._salir, self.t = True, [], salir, 0.0
        self.matado, self.dura = False, 2.0
        leido = mp4.leer_inicio(INICIO)
        empezar(dict.fromkeys(CALIDADES, leido))
        self.vivos.append(self)

    def dar(self, n: int = 1) -> None:
        for _ in range(n):
            self._salir(codificador.Fila(self.t, self.dura, self.dura, {c: c.encode() for c in CALIDADES}))
            self.t += self.dura

    def soltar(self, espera: float = 5) -> None:
        self.vivo = False

    def matar(self) -> None:
        self.vivo, self.matado = False, True


class Entrada:
    def __init__(self) -> None:
        self.llegan: dict[str, str] = {}
        self.sacadas: list[str] = []

    def transmitiendo(self) -> dict[str, str]:
        return dict(self.llegan)

    def sacar(self, id_: str) -> None:
        self.sacadas.append(id_)


@pytest.fixture
def puerta(monkeypatch) -> Entrada:
    Codificador.vivos = []
    monkeypatch.setattr(senal, "Codificador", Codificador)
    return Entrada()


def nuevo(donde: Any, puerta: Entrada, **mas: Any) -> servidor.Empaque:
    e = servidor.Empaque(config(**mas), donde, puerta)
    e.recuperar()
    return e


def espera(que: Any) -> Any:
    for _ in range(200):
        if (r := que()) is not None and r is not False:
            return r
        time.sleep(0.02)
    raise AssertionError("no pasó")


def cuantos(donde: Any) -> int:
    """Archivos públicos que hay."""
    if isinstance(donde, almacen.Disco):
        return sum(p.is_file() for p in (donde._base / "v").rglob("*"))
    return len(donde._listar("pub", "v/"))


def test_se_va_vuelve_se_apaga_el_empaque_y_la_grabacion_queda_completa(donde, puerta):
    e = nuevo(donde, puerta)
    s = e.crear({"minutos": 60, "grabar": True})
    assert e.atender("GET", f"/senales/{s['id']}", {})[1]["estado"] == "esperando"
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(3)
    estado = e.atender("GET", f"/senales/{s['id']}", {})[1]
    assert estado["estado"] == "activa" and estado["calidades"] == ["alta", "media", "baja", "audio"]
    puerta.llegan = {}
    e.mirar()
    assert e.atender("GET", f"/senales/{s['id']}", {})[1]["estado"] == "cortada"
    puerta.llegan = {s["id"]: "dos"}
    e.mirar()
    Codificador.vivos[-1].dar(2)

    e = nuevo(donde, puerta)  # se apagó de golpe y volvió
    assert e.activas == 1
    e.mirar()
    Codificador.vivos[-1].dar(1)
    assert e.cerrar(s["id"])["estado"] == "cerrada" and e.cerrar(s["id"])["estado"] == "cerrada"
    g = espera(lambda: e.grabacion(s["id"]))
    assert g["duracion_segundos"] == 12 and g["ver"].endswith(f"/v/{s['codigo']}/grabacion.m3u8")
    una = e._una(s["id"])
    assert [(t.n, t.tramo) for t in una.trozos] == [(0, 0), (1, 0), (2, 0), (3, 1), (4, 1), (5, 2)]
    espera(lambda: e.mirar() or s["id"] not in e._senales)
    assert e.grabacion(s["id"]) == g  # ya no está en memoria: se lee del almacén
    assert e.activas == 0 and donde.anotadas("abiertas") == []


def test_ningun_archivo_se_escribe_dos_veces_en_menos_de_un_segundo(tmp_path, puerta):
    """R2 deja una escritura por segundo en cada archivo: con más responde 429, y si es la anotación se pierde el trozo.
    Cuenta desde que terminó la anterior: al almacén no llegan al ritmo en que salieron."""
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    veces: dict[str, list[tuple[float, float]]] = {}

    def lento(que: Any) -> Any:
        def hacer(ruta: str, *a: Any, **k: Any) -> None:
            desde = time.monotonic()
            time.sleep(0.15)
            que(ruta, *a, **k)
            veces.setdefault(ruta, []).append((desde, time.monotonic()))

        return hacer

    d.poner, d.anotar = lento(d.poner), lento(d.anotar)  # type: ignore[method-assign]
    c, empezo = Codificador.vivos[-1], time.monotonic()
    c.dura = 1.0
    for n in range(5):
        while time.monotonic() < empezo + n + (n % 2) * 0.1:  # no llegan parejos
            e.mirar()
            time.sleep(0.05)
        c.dar(1)
    espera(lambda: e.mirar() or not e._una(s["id"])._falta_lista)
    for ruta, v in veces.items():
        assert all(b[0] - a[1] >= 0.99 for a, b in itertools.pairwise(v)), ruta
    assert len(veces[f"v/{s['codigo']}/alta/lista.m3u8"]) >= 3
    assert "t4.m4s" in (tmp_path / "v" / s["codigo"] / "alta/lista.m3u8").read_text()
    assert [t.n for t in senal.Senal.recuperar(d, s["id"]).trozos] == [0, 1, 2, 3, 4]  # type: ignore[union-attr]


def test_la_que_empezo_con_trozos_de_dos_segundos_sigue_y_su_grabacion_abre(donde, puerta):
    """Como la dejó anotada el empaque de antes: 41 trozos, de a 30 por anotación."""
    e = nuevo(donde, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(1)
    una = e._una(s["id"])
    for b in [x for x in donde.anotadas(s["id"]) if not x.endswith("/senal")]:
        donde.olvidar(b)
    viejos = [Trozo(n, 0, 2.0, 2.0, 1000.0 + 2 * n, (4, 5, 4, 5)) for n in range(41)]
    for t in viejos:
        for c in CALIDADES:
            donde.poner(f"v/{s['codigo']}/{c}/t{t.n}.m4s", c.encode())
    for b in range(2):
        donde.anotar(f"{una.id}/b{b:05}", [t.fila() for t in viejos[b * 30 : b * 30 + 30]])

    e = nuevo(donde, puerta)
    e.mirar()
    Codificador.vivos[-1].dura = 1.0
    Codificador.vivos[-1].dar(1)
    e = nuevo(donde, puerta)  # otro apagón, con anotaciones de las dos formas
    assert [(t.n, t.dura) for t in e._una(s["id"]).trozos] == [*((n, 2.0) for n in range(41)), (41, 1.0)]
    e.mirar()
    Codificador.vivos[-1].dura = 1.0
    Codificador.vivos[-1].dar(25)
    assert "TARGETDURATION:1\n" in listas.de_calidad("alta", e._una(s["id"]).trozos)
    e.cerrar(s["id"])
    assert espera(lambda: e.grabacion(s["id"]))["duracion_segundos"] == 82 + 26
    lista = listas.de_calidad("alta", e._una(s["id"]).trozos, todo=True)
    assert "TARGETDURATION:2\n" in lista and lista.count(".m4s") == 67


def test_cortar_borra_todo_y_lo_que_venia_en_camino_no_vuelve(donde, puerta):
    e = nuevo(donde, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    c = Codificador.vivos[-1]
    c.dar(2)
    assert cuantos(donde) > 8
    e.borrar(s["id"])
    c.dar(1)
    assert cuantos(donde) == 0 and not c.vivo and puerta.sacadas == [s["id"]] and donde.anotadas("abiertas") == []
    e.borrar(s["id"])
    with pytest.raises(servidor.Falla):
        e.grabacion(s["id"])


def test_si_el_almacen_falla_se_pierde_ese_trozo_y_se_marca_el_salto(tmp_path, puerta):
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    c, bueno = Codificador.vivos[-1], d.poner
    c.dar(1)

    def malo(*_: Any, **__: Any) -> None:
        raise almacen.ErrorAlmacen("no")

    d.poner = malo  # type: ignore[method-assign]
    c.dar(1)
    d.poner = bueno  # type: ignore[method-assign]
    c.dar(1)
    assert [(t.n, t.tramo) for t in e._una(s["id"]).trozos] == [(0, 0), (1, 1)]


def test_el_cupo_y_lo_que_se_vence(tmp_path, puerta, monkeypatch):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    with pytest.raises(servidor.Falla) as falla:
        e.crear({"minutos": 60})
    assert falla.value.estado == 503 and falla.value.cuerpo == {"error": "SIN_CUPO", "activas": 1, "cupo": 1}
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(1)
    puerta.llegan, ahora = {}, time.time()
    e.mirar()
    monkeypatch.setattr(time, "time", lambda: ahora + 119)
    e.mirar()
    assert e.activas == 1
    monkeypatch.setattr(time, "time", lambda: ahora + 125)
    e.mirar()
    assert e.activas == 0 and espera(lambda: e.grabacion(s["id"]))["duracion_segundos"] == 2
    otra = e.crear({"minutos": 60})  # hubo cupo otra vez; esta nunca llega
    monkeypatch.setattr(time, "time", lambda: ahora + 125 + senal.SIN_LLEGAR + 5)
    e.mirar()
    assert e.activas == 0 and espera(lambda: e.grabacion(otra["id"]) == {})


def test_nota_que_la_senal_viene_atrasada(tmp_path, puerta, monkeypatch):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan, ahora = {s["id"]: "uno"}, [time.time()]
    monkeypatch.setattr(time, "time", lambda: ahora[0])
    e.mirar()
    atraso = lambda: e.atender("GET", f"/senales/{s['id']}", {})[1]["atraso_ms"]  # noqa: E731
    c = Codificador.vivos[-1]
    for _ in range(3):
        c.dar(1)
        ahora[0] += 2
    assert atraso() < 100
    c.dar(1)
    ahora[0] += 7  # el siguiente llega cinco segundos tarde
    c.dar(1)
    assert 4900 < atraso() < 5100
    c.vivo = False  # llega dañada: hay que volver a empezar a leerla, y eso no borra lo que faltó
    for _ in range(3):
        e.mirar()
        ahora[0] += 2
    assert Codificador.vivos[-1] is not c and atraso() > 5000
    ahora[0] += 30  # y después, nada
    assert atraso() > 30_000


# ---- quién entra


def test_solo_entra_la_mezcla_con_la_ultima_clave(tmp_path, puerta):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})

    def entra(direccion: str, **mas: Any) -> bool:
        u = urllib.parse.urlsplit(direccion)
        return e.permiso({"action": "publish", "path": u.path[1:], "query": u.query, "ip": "10.0.0.9", **mas})

    assert entra(s["entrada"]) and not entra(s["entrada"] + "x") and not entra(s["entrada"].split("?")[0])
    assert not entra(s["entrada"], action="read") and entra(s["entrada"], action="read", ip="127.0.0.1")
    clave = s["entrada"].split("pass=")[1]
    assert all(clave not in p.read_text("utf-8") for p in tmp_path.rglob("*") if p.is_file())
    otra = e.entrada(s["id"])["entrada"]
    assert not entra(s["entrada"]) and entra(otra) and puerta.sacadas == [s["id"]]
    e.cerrar(s["id"])
    assert not entra(otra)
    with pytest.raises(servidor.Falla):
        e.entrada(s["id"])


def test_la_api_entra_con_su_llave_y_mediamtx_por_otra_puerta(tmp_path, puerta):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    afuera, adentro = (servidor.servir(e, ("127.0.0.1", 0), adentro=x) for x in (False, True))

    def pedir(s: Any, metodo: str, ruta: str, cuerpo: Any = None, llave: str = "L") -> tuple[int, Any]:
        datos = None if cuerpo is None else json.dumps(cuerpo).encode()
        url = f"http://127.0.0.1:{s.server_address[1]}{ruta}"
        r = urllib.request.Request(url, datos, {"Authorization": f"Bearer {llave}"}, method=metodo)
        try:
            with urllib.request.urlopen(r) as x:  # noqa: S310
                return x.status, json.loads(x.read() or b"null")
        except urllib.error.HTTPError as falla:
            return falla.code, json.loads(falla.read() or b"null")

    try:
        for m, r in (("GET", "/salud"), ("POST", "/senales"), ("DELETE", f"/senales/{'a' * 32}")):
            assert pedir(afuera, m, r, llave="mala")[0] == 401
        assert pedir(afuera, "POST", "/permiso", {})[0] == 404
        assert pedir(afuera, "POST", "/senales", {"minutos": 0}) == (422, {"error": "MINUTOS"})
        assert pedir(afuera, "POST", "/senales", [1]) == (400, {"error": "NO_SE_ENTIENDE"})
        estado, s = pedir(afuera, "POST", "/senales", {"minutos": 5, "grabar": True})
        assert estado == 201 and set(s) == {"id", "codigo", "entrada", "ver"} and s["id"] != s["codigo"]
        estado, salud = pedir(afuera, "GET", "/salud")
        assert (estado, salud.pop("libre_mb") > 0, salud) == (200, True, {"ok": False, "activas": 1, "cupo": 1})
        assert pedir(afuera, "PUT", f"/senales/{s['id']}/pulso", {"en_vivo": True, "n": "ñ"})[0] == 204
        assert json.loads((tmp_path / "v" / s["codigo"] / "pulso.json").read_bytes()) == {"en_vivo": True, "n": "ñ"}
        escrito = (tmp_path / "v" / s["codigo"] / "pulso.json").read_bytes
        for n in (
            2,
            3,
            1,
        ):  # antes de un segundo no se escribe otra vez; después sale el más nuevo, no el que llegó tarde
            assert pedir(afuera, "PUT", f"/senales/{s['id']}/pulso", {"n": n, "armado_ms": n})[0] == 204
        assert json.loads(escrito())["n"] == "ñ"
        time.sleep(1.1)
        e.mirar()
        assert json.loads(escrito())["n"] == 3
        u = urllib.parse.urlsplit(s["entrada"])
        quien = {"action": "publish", "path": u.path[1:], "query": u.query}
        assert pedir(adentro, "POST", "/permiso", quien)[0] == 200
        assert pedir(adentro, "POST", "/permiso", {**quien, "query": ""})[0] == 401
        assert pedir(afuera, "DELETE", f"/senales/{s['id']}")[0] == 204
        assert pedir(afuera, "GET", f"/senales/{s['id']}")[0] == 404
    finally:
        for s in (afuera, adentro):
            s.shutdown()
            s.server_close()


# ---- cuando algo falla a la mitad


class FFmpeg:
    """Hace de ffmpeg: escribe por los mismos tubos hasta que lo maten."""

    def __init__(self, orden: list[str], **_: Any) -> None:
        self.muerto, self.stderr, self.escritos = threading.Event(), io.BytesIO(), 0
        for n, c in enumerate(re.findall(r"pipe:(\d+)", " ".join(orden))):
            threading.Thread(target=self._escribir, args=(os.dup(int(c)), n == 3), daemon=True).start()

    def _escribir(self, tubo: int, audio: bool) -> None:
        with os.fdopen(tubo, "wb", 0) as f:
            f.write(INICIO)
            for n in range(3000):
                if self.muerto.is_set():
                    return
                f.write(pedazo((2, n * 96_000, [96_000])) if audio else pedazo((1, n * 2000, [2000])))
                self.escritos += 1

    def kill(self) -> None:
        self.muerto.set()

    send_signal = lambda self, _s: self.muerto.set()  # noqa: E731

    def wait(self, _t: float = 0) -> int:
        return 0

    def poll(self) -> int | None:
        return 0 if self.muerto.is_set() else None


@pytest.fixture
def ffmpeg(monkeypatch) -> list[FFmpeg]:
    hechos: list[FFmpeg] = []

    def prender(*a: Any, **k: Any) -> FFmpeg:
        hechos.append(FFmpeg(*a, **k))
        return hechos[-1]

    monkeypatch.setattr(
        codificador, "subprocess", SimpleNamespace(Popen=prender, DEVNULL=None, PIPE=None, TimeoutExpired=TimeoutError)
    )
    return hechos


def test_si_no_se_puede_guardar_el_ffmpeg_no_queda_suelto(ffmpeg):
    def no(_f: Any) -> None:
        raise OSError("disco lleno")

    c = codificador.Codificador("rtmp://x", lambda _i: None, no)
    espera(lambda: not c.vivo)
    assert ffmpeg[0].muerto.is_set()


def test_con_el_almacen_pegado_las_colas_no_crecen_sin_fin(ffmpeg, monkeypatch):
    monkeypatch.setattr(codificador, "LLENA", 0.5, raising=False)
    soltar = threading.Event()
    c = codificador.Codificador("rtmp://x", lambda _i: None, lambda _f: soltar.wait(20))
    time.sleep(2.5)
    largas, matado = [q.qsize() for q in c._colas.values()], ffmpeg[0].muerto.is_set()
    soltar.set()
    c.matar()
    assert max(largas) <= 400 and matado
    espera(lambda: not c.vivo)


def test_al_prender_otro_codificador_el_que_murio_queda_matado(tmp_path, puerta):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    c = Codificador.vivos[-1]
    c.vivo = False
    e.mirar()
    assert c.matado


def test_cerrar_mientras_el_reloj_suelta_el_codificador_no_se_rompe(tmp_path, puerta, monkeypatch):
    """El reloj y quien cierra van en hilos distintos: entre mirar si hay codificador y usarlo, el otro ya lo quitó."""
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(1)
    c, faltan = Codificador.vivos[-1], [1]

    def justo_ahi(_c: Any) -> bool:
        """Apenas miran si hay codificador, la mezcla se va y el reloj lo suelta."""
        if faltan:
            faltan.clear()
            puerta.llegan = {}
            e.mirar()
        return True

    monkeypatch.setattr(Codificador, "__bool__", justo_ahi, raising=False)
    assert e.cerrar(s["id"])["estado"] == "cerrada" and not c.vivo


def test_mientras_se_cierra_el_reloj_no_prende_otro_codificador(tmp_path, puerta, monkeypatch):
    """Cerrar espera hasta 5 segundos a que ffmpeg termine: el que se prendiera en ese rato no lo apagaba nadie."""
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    c = Codificador.vivos[-1]
    c.dar(1)

    def soltar(espera: float = 5) -> None:
        c.dar(1)  # lo último que alcanzó a llegar también se guarda
        c.vivo = False
        e.mirar()
        una._reintento = 0
        e.mirar()

    una = e._una(s["id"])
    monkeypatch.setattr(c, "soltar", soltar)
    e.cerrar(s["id"])
    assert len(Codificador.vivos) == 1 and len(una.trozos) == 2


def test_dice_si_le_esta_llegando_y_todavia_arma_el_primer_trozo(tmp_path, puerta, monkeypatch):
    """Con eso la API no para una mezcla que se volvió a conectar sola después de un apagón del empaque."""
    hora = [time.time()]
    monkeypatch.setattr(senal.time, "time", lambda: hora[0])
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    estado = lambda: e.atender("GET", f"/senales/{s['id']}", {})[1]  # noqa: E731
    assert not estado()["espera"]  # nadie se ha conectado: no hay a quién esperar
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(2)
    assert estado()["estado"] == "activa" and not estado()["espera"]

    puerta.llegan = {}
    e = nuevo(d, puerta)  # se apagó de golpe y volvió
    e.mirar()
    hora[0] += 10
    assert estado()["espera"]  # la mezcla vuelve sola en unos segundos
    puerta.llegan = {s["id"]: "dos"}
    e.mirar()
    hora[0] += 10
    assert estado()["espera"]  # ya le llega
    hora[0] += 25
    assert not estado()["espera"]  # le llega, pero no sale nada: esa mezcla no sirve
    e = nuevo(d, puerta)
    puerta.llegan = {}
    hora[0] += 20
    assert not estado()["espera"]  # no volvió sola


@pytest.mark.parametrize("falla", [almacen.ErrorAlmacen("no"), OSError(28, "No space left on device")])
def test_si_falla_al_abrir_el_tramo_sigue_con_el_siguiente(tmp_path, puerta, falla):
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    bueno = d.poner

    def malo(*_: Any, **__: Any) -> None:
        raise falla

    d.poner = malo  # type: ignore[method-assign]
    Codificador.vivos[-1].dar(1)
    d.poner = bueno  # type: ignore[method-assign]
    Codificador.vivos[-1].dar(2)
    assert [t.n for t in e._una(s["id"]).trozos] == [0, 1] and len(Codificador.vivos) == 1


def test_con_el_disco_casi_lleno_no_empieza_otra_y_lo_que_esta_al_aire_deja_sitio(tmp_path, puerta, monkeypatch):
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta, cupo=5, espacio_mb=3000)
    libre = [4_000_000_000]
    monkeypatch.setattr(almacen.shutil, "disk_usage", lambda _: SimpleNamespace(free=libre[0]))
    e.crear({"minutos": 60})
    libre[0] = 2_000_000_000
    with pytest.raises(servidor.Falla) as falla:
        e.crear({"minutos": 60})
    assert falla.value.cuerpo["error"] == "SIN_ESPACIO" and falla.value.estado == 503
    libre[0] = 50_000_000
    with pytest.raises(almacen.ErrorAlmacen):
        d.poner(f"v/{CODIGO}/alta/t0.m4s", b"x")
    d.poner(f"v/{CODIGO}/alta/lista.m3u8", b"x")  # las listas y las anotaciones sí caben


def test_terminar_una_larga_no_frena_a_la_que_esta_al_aire(s3):
    a = almacen.S3(config(s3_url=s3.url), purgar=lambda _c: None)
    rutas = [f"v/{CODIGO}/alta/t{n}.m4s" for n in range(300)]
    for x in rutas:
        s3.cosas[f"pub/{x}"] = (b"x", {})
    s3.demora_copia = 0.05
    largo = threading.Thread(target=a.terminar, args=(rutas,))
    largo.start()
    time.sleep(0.2)
    t = time.monotonic()
    almacen.varias(lambda c: a.poner(f"v/{'d' * 32}/{c}/t0.m4s", b"x"), CALIDADES)
    tardo, sigue = time.monotonic() - t, largo.is_alive()
    largo.join()
    assert sigue and tardo < 0.5


def test_borrar_una_larga_son_pocos_pedidos(s3):
    a = almacen.S3(config(s3_url=s3.url), purgar=lambda _c: None)
    for n in range(1500):
        s3.cosas[f"pub/v/{CODIGO}/alta/t{n}.m4s"] = (b"x", {})
    s3.pagina, s3.pedidos = 1000, 0
    a.borrar_todo(CODIGO)
    assert not s3.cosas and s3.pedidos < 10


def test_un_tropiezo_de_la_entrada_no_suelta_a_nadie(tmp_path, puerta, monkeypatch):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan, ahora = {s["id"]: "uno"}, [time.time()]
    monkeypatch.setattr(time, "time", lambda: ahora[0])
    e.mirar()
    c = Codificador.vivos[-1]
    c.dar(1)

    def nadie() -> dict[str, str]:
        raise TimeoutError("se demoró")

    buena, puerta.transmitiendo = puerta.transmitiendo, nadie  # type: ignore[method-assign]
    for _ in range(3):
        ahora[0] += 2
        e.mirar()
    assert c.vivo and e.atender("GET", f"/senales/{s['id']}", {})[1]["estado"] == "activa" and not e.recibe
    puerta.transmitiendo = buena  # type: ignore[method-assign]
    e.mirar()
    assert Codificador.vivos == [c]
    puerta.transmitiendo = nadie  # type: ignore[method-assign]
    ahora[0] += 30
    e.mirar()
    ahora[0] += 30
    e.mirar()
    assert not c.vivo


def test_una_senal_pegada_no_frena_a_las_demas(tmp_path, puerta):
    e = nuevo(almacen.Disco(str(tmp_path)), puerta, cupo=2)
    a, b = e.crear({"minutos": 60}), e.crear({"minutos": 60})
    soltar = threading.Event()
    e._senales[a["id"]].mirar = lambda *_: soltar.wait(20)  # type: ignore[assignment]
    puerta.llegan = {b["id"]: "uno"}
    threading.Thread(target=lambda: (e.mirar(), e.mirar()), daemon=True).start()
    time.sleep(2.5)
    hay = len(Codificador.vivos)
    soltar.set()
    assert hay == 1


def test_si_se_pierde_la_respuesta_pedirla_otra_vez_da_la_misma(donde, puerta):
    e = nuevo(donde, puerta)
    pedido = {"minutos": 60, "llave": "k" * 32}
    una = e.crear(pedido)
    assert e.crear(pedido)["id"] == una["id"] and e.activas == 1
    e = nuevo(donde, puerta)
    assert e.crear(pedido)["id"] == una["id"] and e.activas == 1
    with pytest.raises(servidor.Falla):
        e.crear({"minutos": 60, "llave": "z" * 32})
    e.borrar(una["id"])
    assert e.crear(pedido)["id"] != una["id"]


def test_si_se_apaga_a_mitad_de_un_corte_al_volver_lo_termina(donde, puerta, monkeypatch):
    e = nuevo(donde, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(2)

    def se_apaga(_c: str) -> None:
        raise almacen.ErrorAlmacen("se apagó")

    with monkeypatch.context() as m:
        m.setattr(donde, "borrar_todo", se_apaga)
        with pytest.raises(almacen.ErrorAlmacen):
            e.borrar(s["id"])
    e = nuevo(donde, puerta)
    e.mirar()
    espera(lambda: not e._senales)
    assert cuantos(donde) == 0 and donde.anotadas("abiertas") == []
    assert e.activas == 0 and len(Codificador.vivos) == 1 and donde.leer(f"{s['id']}/senal") is None


def test_no_se_suelta_de_la_memoria_antes_de_guardar_la_grabacion(tmp_path, puerta):
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].dar(1)
    bueno, guardando, soltar = d.anotar, threading.Event(), threading.Event()

    def lento(ruta: str, datos: Any) -> None:
        if ruta.endswith("/senal") and datos.get("grabacion"):
            guardando.set()
            soltar.wait(5)
        bueno(ruta, datos)

    d.anotar = lento  # type: ignore[method-assign]
    e.cerrar(s["id"])
    assert guardando.wait(5)
    e.mirar()
    assert s["id"] in e._senales and e.grabacion(s["id"]) is None
    soltar.set()
    assert espera(lambda: e.grabacion(s["id"]))["duracion_segundos"] == 2


def test_la_clave_de_entrada_no_queda_en_los_registros(tmp_path, puerta, caplog, monkeypatch):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(senal.log, "disabled", False)  # las pruebas de la API lo apagan si corren antes
    d = almacen.Disco(str(tmp_path))
    e = nuevo(d, puerta)
    s = e.crear({"minutos": 60})
    claves = [s["entrada"].split("pass=")[1], e.entrada(s["id"])["entrada"].split("pass=")[1]]
    puerta.llegan = {s["id"]: "uno"}
    e.mirar()
    Codificador.vivos[-1].vivo = False  # deja el aviso con lo que dijo ffmpeg
    e.mirar()
    e.borrar(s["id"])
    dicho = " ".join(f"{x.getMessage()} {getattr(x, 'd', '')}" for x in caplog.records)
    assert "codificador_se_detuvo" in dicho and not any(c in dicho for c in claves)
    assert "pass=" not in " ".join(
        codificador.orden(f"rtmp://127.0.0.1:1935/vivo/{s['id']}", dict.fromkeys(CALIDADES, 9))
    )


# ---- Amazon


def test_en_amazon_corre_lo_mismo_que_aqui() -> None:
    """`infra/aws/plantillas/60-video.yaml` y `compose.yaml`: mismas versiones, ajustes y variables."""
    raiz = Path(__file__).resolve().parents[2]
    alla = (raiz / "infra/aws/plantillas/60-video.yaml").read_text("utf-8")
    aqui = (raiz / "video/compose.yaml").read_text("utf-8")
    for imagen in re.findall(r"^\s+image: ((?:livekit|redis)\S+)", aqui, re.M):
        assert re.search(rf"Image: \S*{re.escape(imagen)}$", alla, re.M), imagen
    for ajuste in ("jitter_buffer_latency", "audio_mixer_latency", "pipeline_latency"):
        [valor] = re.findall(rf"{ajuste}: \$\{{\w+:-(\w+)\}}", aqui)
        assert f"{ajuste}: {valor}" in alla
    for linea in ("video_encoder_threads: 4", "room: { auto_create: false }", "advertise_internal_ip: true"):
        assert linea in aqui and linea in alla
    assert "room_composite_cpu_cost: 2.5" in aqui and 'Costo: "2.5"' in alla

    lee = set(re.findall(r'_e\("([A-Z0-9_]+)"', (raiz / "video/empaque/config.py").read_text("utf-8")))
    variables = (raiz / "infra/env/VARIABLES.md").read_text("utf-8")
    assert all(f"`CLOVER_VIDEO_{n}`" in variables for n in lee), lee
    # El puerto, la espera y la carpeta se quedan con su valor de siempre.
    assert lee - set(re.findall(r"CLOVER_VIDEO_([A-Z0-9_]+)", alla)) == {"PUERTO", "ESPERA", "ESPACIO_MB", "CARPETA"}
