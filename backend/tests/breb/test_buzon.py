"""El buzón en Amazon: listar, leer, pasar a revisados. Con un S3 de mentira que se comporta como el de verdad."""

import io
from urllib.parse import parse_qs, unquote, urlsplit

import pytest

from app.modulos.archivos.almacen_s3 import RespuestaS3
from app.modulos.archivos.credenciales_aws import Credencial
from app.modulos.breb import buzon


class S3:
    def __init__(self) -> None:
        self.cosas: dict[str, bytes] = {}
        self.pedidas: list[tuple[str, str, dict[str, str]]] = []
        self.copia = b"<CopyObjectResult/>"

    def __call__(self, metodo, url, cabeceras, cuerpo, segundos):
        self.pedidas.append((metodo, url, cabeceras))
        sitio = urlsplit(url)
        llave = unquote(sitio.path[1:])
        if metodo == "GET" and not llave:
            raiz = parse_qs(sitio.query)["prefix"][0]
            llaves = "".join(f"<Key>{k.replace('&', '&amp;')}</Key>" for k in self.cosas if k.startswith(raiz))
            return self._dice(200, f"<ListBucketResult>{llaves}</ListBucketResult>".encode())
        if metodo == "GET":
            return self._dice(200, self.cosas[llave]) if llave in self.cosas else self._dice(404, b"")
        if metodo == "PUT":
            if b"<Error>" not in self.copia:
                self.cosas[llave] = self.cosas[unquote(cabeceras["x-amz-copy-source"]).split("/", 2)[2]]
            return self._dice(200, self.copia)
        self.cosas.pop(llave, None)
        return self._dice(204, b"")

    @staticmethod
    def _dice(estado: int, cuerpo: bytes) -> RespuestaS3:
        return RespuestaS3(estado, io.BytesIO(cuerpo))


class _Permiso:
    def obtener(self):
        return Credencial("AKIAEJEMPLO", "secreto-de-ejemplo", "pase")


@pytest.fixture
def s3():
    return S3()


@pytest.fixture
def suyo(s3):
    return buzon.BuzonS3("avisos", "", "us-east-2", _Permiso(), s3)


def test_de_entrada_a_revisados(s3, suyo):
    s3.cosas = {"entrada/a&b": b"uno", "entrada/": b"", "revisados/viejo": b"x"}
    assert suyo.pendientes(10) == ["a&b"]
    assert suyo.leer("a&b") == b"uno"
    suyo.archivar("a&b")
    assert s3.cosas == {"entrada/": b"", "revisados/viejo": b"x", "revisados/a&b": b"uno"}
    for _, url, cabeceras in s3.pedidas:
        assert url.startswith("https://avisos.s3.us-east-2.amazonaws.com/")
        firmadas = {k.lower(): v for k, v in cabeceras.items()}
        assert firmadas["authorization"].startswith("AWS4-HMAC-SHA256") and firmadas["x-amz-security-token"] == "pase"


def test_uno_enorme_no_se_baja_completo(s3, suyo):
    s3.cosas = {"entrada/a": b"a" * (buzon.TOPE + 5_000)}
    assert len(suyo.leer("a")) == buzon.TOPE + 1


def test_si_la_copia_falla_no_se_borra(s3, suyo):
    s3.cosas = {"entrada/a": b"uno"}
    s3.copia = b"<Error><Code>InternalError</Code></Error>"
    with pytest.raises(OSError, match="no copi"):
        suyo.archivar("a")
    assert "entrada/a" in s3.cosas


def test_si_no_responde_bien_no_sigue(suyo):
    with pytest.raises(OSError, match="404"):
        suyo.leer("no-esta")


def test_un_buzon_mal_escrito_se_dice_al_empezar(monkeypatch):
    monkeypatch.setattr(buzon, "credenciales_de_tarea", _Permiso)
    assert buzon._armar("") is None
    assert isinstance(buzon._armar("s3:balde/prefijo"), buzon.BuzonS3)
    for malo in ("s3:", "carpeta:", "https://balde"):
        with pytest.raises(RuntimeError, match="CLOVER_BREB_BUZON"):
            buzon._armar(malo)
