"""La imagen de producción instala `requirements.lock`: todo lo pedido en `requirements.txt` tiene que estar ahí."""

from importlib.metadata import PackageNotFoundError, distribution
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

RAIZ = Path(__file__).resolve().parents[1]
# La imagen es Linux: lo que una librería pide solo en Windows no va en el archivo.
IMAGEN = {"sys_platform": "linux", "platform_system": "Linux", "os_name": "posix"}


def _leer(archivo: str) -> dict[str, Requirement]:
    lineas = (RAIZ / archivo).read_text(encoding="utf-8").splitlines()
    pedidos = [Requirement(x.split(" #")[0].strip()) for x in lineas if x.strip() and not x.startswith("#")]
    return {canonicalize_name(p.name): p for p in pedidos}


def test_lo_pedido_y_sus_dependencias_estan_fijadas() -> None:
    pedido, fijo = _leer("requirements.txt"), _leer("requirements.lock")
    faltan: set[str] = set()
    vistos: set[tuple[str, str]] = set()
    por_ver = [(n, extra) for n, r in pedido.items() for extra in ("", *r.extras)]
    while por_ver:
        nombre, extra = por_ver.pop()
        if (nombre, extra) in vistos:
            continue
        vistos.add((nombre, extra))
        if nombre not in fijo:
            faltan.add(nombre)
        try:
            pide = distribution(nombre).requires or []
        except PackageNotFoundError:  # uvloop no se instala en Windows
            continue
        for texto in pide:
            r = Requirement(texto)
            if r.marker is None or r.marker.evaluate({**IMAGEN, "extra": extra}):
                por_ver += [(canonicalize_name(r.name), e) for e in ("", *r.extras)]
    assert not faltan, f"Falta fijar en requirements.lock: {sorted(faltan)}"


def test_lo_fijado_cumple_lo_pedido() -> None:
    fijo = _leer("requirements.lock")
    for nombre, r in _leer("requirements.txt").items():
        version = next(e.version for e in fijo[nombre].specifier if e.operator == "==")
        assert r.specifier.contains(version), f"{nombre}: {version} no cumple {r.specifier}"
