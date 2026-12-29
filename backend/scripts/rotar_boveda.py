r"""Vuelve a cifrar los números de cuenta y los patrones de la cara con la clave nueva de la bóveda. No los muestra.

1. Pon la clave nueva ADELANTE de la vieja en CLOVER_BOVEDA_CLAVES («nueva,vieja») y reinicia la API.
2. Corre esto (desde backend/, con las variables del entorno donde corre la API):
       .venv\Scripts\python -m scripts.rotar_boveda
3. Cuando diga que no queda ninguna con la clave vieja, quítala de la variable y reinicia otra vez.

Dentro del contenedor: python -m app.modulos.piloto.arranque cli rotar-boveda
"""

import sys

from app import modelos  # noqa: F401
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.identidad import caras_repetidas
from app.modulos.rifadores import boveda


def main() -> int:
    with nueva_sesion() as db:
        try:
            print(f"Cuentas pasadas a la clave nueva: {boveda.rotar(db)}")
            print(f"Patrones de la cara pasados: {caras_repetidas.rotar(db)}")
            quedan = boveda.pendientes_de_rotar(db) + caras_repetidas.pendientes_de_rotar(db)
            print(f"Quedan con otra clave: {quedan}")
        except ErrorClover as e:
            print(f"ERROR: {e.mensaje}")
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
