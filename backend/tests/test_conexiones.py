"""Nadie que mira, descarga o espera retiene una conexión de la base."""

import asyncio
import io
import threading

import pytest
from sqlalchemy import event

from app.core import db as nucleo_db
from app.core.errores import ErrorClover
from app.modulos.archivos import almacen_s3
from app.modulos.asistente import servicio as asistente
from app.modulos.boletos import en_vivo
from tests.fabricas import crear_rifa, crear_rifador


class _Peticion:
    async def is_disconnected(self) -> bool:
        return False


def test_mil_personas_miran_con_una_sola_lectura(monkeypatch):
    monkeypatch.setattr(en_vivo, "INTERVALO_SEGUNDOS", 0.05)
    lecturas = []

    def leer(codigo: str) -> dict:
        lecturas.append(codigo)
        return {"version": 1 if len(lecturas) < 4 else 2}

    async def persona() -> list[str]:
        recibido = []
        async for texto in en_vivo.flujo_conteos("RF-1", _Peticion(), leer):
            recibido.append(texto)
            if len(recibido) == 3:  # retry, lo de ahora, el cambio
                break
        return recibido

    async def todas() -> list[list[str]]:
        return await asyncio.gather(*(persona() for _ in range(1000)))

    recibidos = asyncio.run(todas())
    assert all('"version":2' in r[2] for r in recibidos)
    assert len(lecturas) == 4
    assert en_vivo._canales == {} and en_vivo._mirando == 0


def test_si_la_lectura_falla_todas_se_reconectan(monkeypatch):
    monkeypatch.setattr(en_vivo, "INTERVALO_SEGUNDOS", 0.02)
    veces = []

    def leer(codigo: str) -> dict:
        veces.append(1)
        if len(veces) > 1:
            raise RuntimeError("sin base")
        return {"version": 1}

    async def persona() -> str:
        return "".join([t async for t in en_vivo.flujo_conteos("RF-2", _Peticion(), leer)])

    assert "event: fin" in asyncio.run(persona())
    assert en_vivo._canales == {}


def test_mirar_en_vivo_no_retiene_conexiones(cliente, db, monkeypatch):
    monkeypatch.setattr(en_vivo, "INTERVALO_SEGUNDOS", 5)
    monkeypatch.setattr(en_vivo, "DURACION_SEGUNDOS", 0.5)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    db.rollback()
    db.close()
    afuera = 0
    maximo = 0

    def sale(*_a):
        nonlocal afuera, maximo
        afuera += 1
        maximo = max(maximo, afuera)

    def vuelve(*_a):
        nonlocal afuera
        afuera -= 1

    event.listen(nucleo_db.motor(), "checkout", sale)
    event.listen(nucleo_db.motor(), "checkin", vuelve)
    try:
        durante = []
        with cliente.stream("GET", f"/rifas/{rifa.codigo}/numeros/eventos") as r:
            for linea in r.iter_lines():
                if linea.startswith("event: conteos"):
                    durante.append(afuera)
        assert durante == [0] and maximo >= 1
    finally:
        event.remove(nucleo_db.motor(), "checkout", sale)
        event.remove(nucleo_db.motor(), "checkin", vuelve)


def test_con_el_cupo_lleno_la_app_sigue_consultando(cliente, db, monkeypatch):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    monkeypatch.setattr(en_vivo, "MAXIMO_MIRANDO", 0)
    r = cliente.get(f"/rifas/{rifa.codigo}/numeros/eventos")
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "MUCHAS_PERSONAS_MIRANDO"
    assert cliente.get(f"/rifas/{rifa.codigo}/conteos").status_code == 200


def test_el_asistente_no_ocupa_todas_las_conexiones(monkeypatch):
    monkeypatch.setattr(asistente, "_cupo_respuestas", threading.BoundedSemaphore(1))
    monkeypatch.setattr(asistente, "_responder", lambda *a: asistente.responder(*a))
    with pytest.raises(ErrorClover) as e:
        asistente.responder(None, None, None, "hola")
    assert e.value.codigo == "ASISTENTE_OCUPADO"
    assert asistente._cupo_respuestas.acquire(blocking=False)  # el cupo se devolvió


class _Cuerpo(io.RawIOBase):
    """Lo que devuelve HTTP: se lee, no se adelanta."""

    def __init__(self, datos: bytes) -> None:
        self._b = io.BytesIO(datos)

    def read(self, n: int = -1) -> bytes:
        return self._b.read(n)

    def seek(self, *_a) -> int:
        raise io.UnsupportedOperation("seek")


def test_un_video_de_s3_se_puede_adelantar():
    contenido = bytes(range(256)) * 40
    pedidos = []

    def transporte(metodo, url, cabeceras, cuerpo, timeout):
        rango = {k.lower(): v for k, v in cabeceras.items()}.get("range")
        pedidos.append(rango)
        inicio = int(rango.split("=")[1].rstrip("-")) if rango else 0
        return almacen_s3.RespuestaS3(
            206 if rango else 200,
            _Cuerpo(contenido[inicio:]),
            cabeceras={"content-length": str(len(contenido) - inicio)},
        )

    from tests.piloto.test_almacen_s3 import _config

    flujo = almacen_s3.AlmacenS3(_config(), transporte=transporte).abrir("2026/12/01/" + "a" * 32 + ".mp4")
    assert flujo.read(10) == contenido[:10]
    flujo.seek(5000)
    assert flujo.read(20) == contenido[5000:5020] and flujo.read(5) == contenido[5020:5025]
    assert flujo.seek(-4, io.SEEK_END) == len(contenido) - 4
    assert flujo.read() == contenido[-4:] and flujo.read(10) == b""
    flujo.seek(0)
    assert flujo.read() == contenido
    assert pedidos == [None, "bytes=5000-", f"bytes={len(contenido) - 4}-", "bytes=0-"]
    flujo.close()
