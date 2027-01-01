"""Levanta y apaga la sala y la mezcla propias en este computador: `python video/sala.py subir | bajar`.

La primera vez crea `video/.env` con llaves al azar. Ese archivo no va a git y sus valores nunca se muestran.
"""

import secrets
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
LLAVES = AQUI / ".env"


def crear_llaves(ip: str = "127.0.0.1") -> None:
    if LLAVES.exists():
        return
    LLAVES.write_text(
        f"CLOVER_SALA_IP={ip}\n"
        f"CLOVER_SALA_URL=ws://{ip}:7880\n"
        f"CLOVER_SALA_URL_INTERNA=http://{ip}:7880\n"
        f"CLOVER_SALA_LLAVE=local{secrets.token_hex(6)}\n"
        f"CLOVER_SALA_SECRETO={secrets.token_hex(32)}\n",
        encoding="utf-8",
    )


def main() -> int:
    orden = sys.argv[1] if len(sys.argv) > 1 else ""
    if orden not in ("subir", "bajar"):
        print(__doc__)
        return 2
    crear_llaves(*sys.argv[2:3])
    pasos = ["up", "-d", "--wait"] if orden == "subir" else ["down", "--volumes"]
    return subprocess.run(["docker", "compose", "-f", str(AQUI / "compose.yaml"), *pasos], check=False).returncode  # noqa: S603, S607


if __name__ == "__main__":
    sys.exit(main())
