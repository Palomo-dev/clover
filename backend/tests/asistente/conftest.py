"""Arnés de las pruebas del asistente: proveedor simulado limpio, almacén temporal y ayudas comunes."""

import shutil
import tempfile
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

from app.core import proveedores as interfaces
from app.modulos.archivos import almacen as almacen_mod
from app.modulos.asistente import proveedores
from tests.fabricas import cabeceras


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "mensajeria_real: usa el proveedor `mensajeria` real (social_mensajes)")


@pytest.fixture(autouse=True)
def _proveedor_limpio(request: pytest.FixtureRequest) -> Iterator[None]:
    """Integradora (01/12/2026): el módulo se construyó con el sustituto de `mensajeria` y sus pruebas registran una
    mensajería falsa. Con `social_mensajes` integrado, aquí se aparta la real mientras corre cada prueba propia y se
    DEVUELVE al terminar (antes se borraba y el resto de la suite se quedaba sin la real). Las pruebas marcadas
    `mensajeria_real` (`test_integracion.py`) usan la real."""
    proveedores.limpiar_forzadas()
    proveedores.usar_en_pruebas(None)
    real = request.node.get_closest_marker("mensajeria_real") is not None
    anterior = None if real else interfaces._registrados.pop("mensajeria", None)
    try:
        yield
    finally:
        proveedores.limpiar_forzadas()
        proveedores.usar_en_pruebas(None)
        if not real:
            interfaces._registrados.pop("mensajeria", None)  # la falsa que haya registrado la prueba
            if anterior is not None:
                interfaces.registrar("mensajeria", anterior)


@pytest.fixture(autouse=True)
def _almacen(monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    carpeta = Path(tempfile.mkdtemp(prefix="clover-asistente-"))
    monkeypatch.setattr(almacen_mod, "CARPETA_ALMACEN", carpeta / "almacen")
    yield carpeta
    shutil.rmtree(carpeta, ignore_errors=True)


def conversar(cliente: Any, token: str, app: str = "compradores", contexto: dict[str, Any] | None = None) -> str:
    cuerpo: dict[str, Any] = {"app": app}
    if contexto:
        cuerpo["contexto"] = contexto
    r = cliente.post("/asistente/conversaciones", json=cuerpo, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def preguntar(cliente: Any, token: str, conv: str, texto: str, adjuntos: list[str] | None = None) -> Any:
    return cliente.post(
        f"/asistente/conversaciones/{conv}/mensajes",
        json={"texto": texto, "adjuntos": adjuntos or []},
        headers=cabeceras(token),
    )


def bloques(m: dict[str, Any], tipo: str) -> list[dict[str, Any]]:
    return [b for b in m["bloques"] if b["tipo"] == tipo]


def confirmar(cliente: Any, token: str, accion_id: str, confirmo: bool = True) -> Any:
    return cliente.post(
        f"/asistente/acciones/{accion_id}/confirmacion", json={"confirmo": confirmo}, headers=cabeceras(token)
    )


PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
MP4 = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2" + b"\x00\x00\x00\x08free"


@pytest.fixture
def se_oye(monkeypatch: Any) -> Any:
    """`se_oye("Hola. Esta es la moto.")`: lo que el reconocedor oye en cualquier video, a dos palabras y media por
    segundo."""
    import numpy as np

    from app.modulos.social_contenido.escucha import voz

    def poner(texto: str, seguridad: float = 0.99, dura: float = 60) -> None:
        palabras = tuple(voz.Palabra(w, i * 0.4, seguridad) for i, w in enumerate(texto.split()))
        monkeypatch.setattr(voz, "sonido", lambda ruta, maximo: np.ones(int(min(dura, maximo) * voz.FRECUENCIA)))
        monkeypatch.setattr(voz, "oir", lambda onda: voz.Oido(palabras, bool(palabras)))

    return poner


def subir(
    cliente: Any, token: str, contenido: bytes = PDF, proposito: str = "evidencia", nombre: str = "factura.pdf"
) -> str:
    r = cliente.post(
        "/archivos",
        headers=cabeceras(token),
        data={"proposito": proposito},
        files={"archivo": (nombre, contenido, "application/octet-stream")},
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def uid() -> str:
    return str(uuid.uuid4())
