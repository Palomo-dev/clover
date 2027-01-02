"""Cada petición lleva su identificador y deja una línea en el registro. Pasa por aquí todo lo que pide la gente, así
que va sin `BaseHTTPMiddleware`: ese abre una tarea y una cola por petición y costaba más que atender un aviso."""

import asyncio
import logging
from collections.abc import Iterator

import pytest
import structlog
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient
from starlette.middleware.base import BaseHTTPMiddleware
from structlog.testing import capture_logs

from app.core.registros import MiddlewarePeticion


@pytest.fixture(autouse=True)
def _que_registre() -> Iterator[None]:
    """Las demás pruebas dejan el registro en WARNING; aquí hace falta ver la línea de cada petición."""
    antes = structlog.get_config()
    structlog.configure(wrapper_class=structlog.make_filtering_bound_logger(logging.INFO))
    yield
    structlog.configure(**antes)


@pytest.fixture
def web() -> TestClient:
    app = FastAPI()
    app.add_middleware(MiddlewarePeticion)

    @app.get("/id")
    async def leer() -> dict:
        await asyncio.sleep(0)
        return dict(structlog.contextvars.get_contextvars())

    @app.get("/id-en-hilo")
    def leer_en_hilo() -> dict:
        return dict(structlog.contextvars.get_contextvars())

    @app.get("/partes")
    async def partes() -> StreamingResponse:
        return StreamingResponse(iter(["a", "b", "c"]), media_type="text/plain")

    @app.get("/falla")
    async def falla() -> None:
        raise RuntimeError("se cayó")

    return TestClient(app, raise_server_exceptions=False)


@pytest.mark.parametrize("ruta", ["/id", "/id-en-hilo"])
def test_el_identificador_va_en_la_respuesta_y_en_lo_que_se_registre(web: TestClient, ruta: str) -> None:
    suyo = web.get(ruta, headers={"X-Request-Id": "abc123"})
    assert suyo.headers["x-request-id"] == "abc123" and suyo.json() == {"id_peticion": "abc123"}
    uno, otro = web.get(ruta), web.get(ruta)
    assert len(uno.headers["x-request-id"]) == 16 and uno.json()["id_peticion"] == uno.headers["x-request-id"]
    assert uno.headers["x-request-id"] != otro.headers["x-request-id"]


def test_queda_una_linea_por_peticion_sin_lo_que_va_en_la_direccion(web: TestClient) -> None:
    with capture_logs() as lineas:
        assert web.get("/partes?token=secreto").text == "abc"
        web.get("/no-existe")
        assert web.get("/falla").status_code == 500
    hechas = [(x["metodo"], x["ruta"], x["estado"]) for x in lineas if x["event"] == "peticion"]
    assert hechas == [("GET", "/partes", 200), ("GET", "/no-existe", 404)]  # la que falla la registra el manejador
    assert all(x["ms"] >= 0 for x in lineas) and "secreto" not in str(lineas)


def test_no_abre_una_tarea_por_peticion() -> None:
    assert not issubclass(MiddlewarePeticion, BaseHTTPMiddleware)
