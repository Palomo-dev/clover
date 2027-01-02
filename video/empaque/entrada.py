"""MediaMTX: por donde entra la señal de la mezcla. Aquí se prende, se le pregunta quién transmite y se saca a uno."""

import json
import subprocess
import urllib.request
from pathlib import Path
from typing import Any

API = "http://127.0.0.1:9997/v3"
CONFIG = Path(__file__).resolve().parent / "mediamtx.yml"
ADENTRO = 9996  # donde MediaMTX pregunta si deja entrar a alguien


def prender() -> subprocess.Popen[bytes]:
    return subprocess.Popen(["/mediamtx", str(CONFIG)])  # noqa: S603


def _pedir(ruta: str, metodo: str = "GET") -> Any:
    with urllib.request.urlopen(urllib.request.Request(API + ruta, method=metodo), timeout=2) as r:  # noqa: S310
        return json.loads(r.read() or b"{}")


def transmitiendo() -> dict[str, str]:
    """id de la señal → quién la está mandando. Solo las que ya tienen video."""
    caminos = _pedir("/paths/list?itemsPerPage=1000")["items"]
    return {
        c["name"].removeprefix("vivo/"): str((c.get("source") or {}).get("id", "")) for c in caminos if c.get("ready")
    }


def sacar(id_senal: str) -> None:
    """Desconecta al que esté transmitiendo en esa señal."""
    for c in _pedir("/rtmpconns/list?itemsPerPage=1000")["items"]:
        if c.get("path") == f"vivo/{id_senal}" and c.get("state") == "publish":
            _pedir(f"/rtmpconns/kick/{c['id']}", "POST")
