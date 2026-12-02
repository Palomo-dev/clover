"""Prueba real ÚNICA del sellador con OpenTimestamps (fase 1).

Envía a los calendarios públicos una sola huella de prueba, sin ningún dato de personas: el SHA-256 de un texto fijo.
Usa el mismo adaptador del módulo (`SelladorOpenTimestamps.enviar`), que le agrega un nonce y envía la punta (32 bytes).
Guarda el texto, la huella, la respuesta de cada calendario y el `.ots` pendiente en esta carpeta.

    python -m app.modulos.transparencia.prueba_real.enviar_prueba enviar     # una sola vez
    python -m app.modulos.transparencia.prueba_real.enviar_prueba revisar    # consulta si ya hay bloque (lectura)

No toca ninguna base de datos.
"""

import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from app.modulos.transparencia.adaptadores.sello_ots import SelladorOpenTimestamps
from app.modulos.transparencia.comun import PARAMETROS

CARPETA = Path(__file__).resolve().parent
TEXTO = "Clover transparencia - prueba de envio a OpenTimestamps - sin datos de personas - 2026-12-01"


def _ajustes() -> dict:
    return {p["clave"]: p["valor"] for p in PARAMETROS}


def enviar() -> None:
    ots = CARPETA / "prueba.ots"
    if ots.exists():
        print("Ya se envió una vez (prueba.ots existe). No se envía de nuevo.")
        sys.exit(1)
    huella = hashlib.sha256(TEXTO.encode()).digest()
    envio = SelladorOpenTimestamps().enviar(huella, _ajustes())
    ots.write_bytes(envio.ots or b"")
    (CARPETA / "prueba.txt").write_text(TEXTO, encoding="utf-8")
    registro = {
        "enviado_en_utc": datetime.now(UTC).isoformat(),
        "texto": TEXTO,
        "huella_sha256": huella.hex(),
        "punta_enviada": envio.id_anchor,
        "nota": "La punta es SHA-256(huella || nonce de 16 bytes), como el cliente oficial. Es lo único que salió.",
        "calendarios": envio.calendarios,
        "ots_bytes": len(envio.ots or b""),
        "ots_sha256": hashlib.sha256(envio.ots or b"").hexdigest(),
    }
    (CARPETA / "resultado-envio.json").write_text(json.dumps(registro, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(registro, indent=2, ensure_ascii=False))


def revisar() -> None:
    ots = (CARPETA / "prueba.ots").read_bytes()
    resultado = SelladorOpenTimestamps().completar("prueba", ots, None, _ajustes())
    if resultado.ots:
        (CARPETA / "prueba.ots").write_bytes(resultado.ots)
    salida = {
        "revisado_en_utc": datetime.now(UTC).isoformat(),
        "altura_bloque_bitcoin": resultado.altura,
        "estado": "confirmado" if resultado.altura else "pendiente",
    }
    (CARPETA / "resultado-revision.json").write_text(json.dumps(salida, indent=2), encoding="utf-8")
    print(json.dumps(salida, indent=2))


if __name__ == "__main__":
    {"enviar": enviar, "revisar": revisar}[sys.argv[1] if len(sys.argv) > 1 else "enviar"]()
