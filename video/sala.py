"""Levanta y apaga la sala, la mezcla y el empaque propios en este computador: `python video/sala.py subir | bajar`.

Crea en `video/.env` las llaves que falten, al azar. Ese archivo no va a git y sus valores nunca se muestran.
"""

import secrets
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
LLAVES = AQUI / ".env"


def crear_llaves(ip: str = "127.0.0.1") -> None:
    hay = LLAVES.read_text(encoding="utf-8") if LLAVES.exists() else ""
    todas = {
        "CLOVER_SALA_IP": ip,
        "CLOVER_SALA_URL": f"ws://{ip}:7880",
        "CLOVER_SALA_URL_INTERNA": f"http://{ip}:7880",
        "CLOVER_SALA_LLAVE": f"local{secrets.token_hex(6)}",
        "CLOVER_SALA_SECRETO": secrets.token_hex(32),
        "CLOVER_VIDEO_URL": "http://127.0.0.1:8090",
        "CLOVER_VIDEO_LLAVE": secrets.token_hex(32),
    }
    faltan = "".join(f"{k}={v}\n" for k, v in todas.items() if f"{k}=" not in hay)
    if faltan:
        LLAVES.write_text(f"{hay.rstrip()}\n{faltan}".lstrip(), encoding="utf-8")


def main() -> int:
    orden = sys.argv[1] if len(sys.argv) > 1 else ""
    if orden not in ("subir", "bajar"):
        print(__doc__)
        return 2
    crear_llaves(*sys.argv[2:3])
    pasos = ["up", "-d", "--build", "--wait"] if orden == "subir" else ["down"]
    return subprocess.run(["docker", "compose", "-f", str(AQUI / "compose.yaml"), *pasos], check=False).returncode  # noqa: S603, S607


if __name__ == "__main__":
    sys.exit(main())
