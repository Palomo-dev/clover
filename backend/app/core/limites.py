"""Límite de consultas por dirección IP, en memoria (ventana de 60 s).

Suficiente para un proceso en ensayo. En producción con varias réplicas se cambia por uno
compartido (Redis o el balanceador): la interfaz `limitar` no cambia.
"""

import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from app.core.config import obtener_settings
from app.core.errores import ErrorClover

_ventanas: dict[str, deque[float]] = defaultdict(deque)
_candado = threading.Lock()


def reiniciar() -> None:
    with _candado:
        _ventanas.clear()


def direccion(request: Request) -> str:
    """La de quien llama. Detrás de un proxy la pone uvicorn, que solo le cree a los de `CLOVER_PROXIES_CONFIABLES`."""
    return request.client.host if request.client else "desconocida"


def contar(clave: str, maximo: int) -> None:
    """Suma una petición a `clave` y lanza 429 si ya iba en `maximo` en el último minuto."""
    if obtener_settings().limite_consultas_minuto <= 0:
        return
    ahora = time.monotonic()
    with _candado:
        ventana = _ventanas[clave]
        while ventana and ahora - ventana[0] > 60:
            ventana.popleft()
        if len(ventana) >= maximo:
            raise ErrorClover(
                "DEMASIADAS_CONSULTAS",
                "Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.",
                estado_http=429,
            )
        ventana.append(ahora)


def limitar(grupo: str, tope: int | None = None):  # type: ignore[no-untyped-def]
    """Dependencia de FastAPI: `Depends(limitar("verificador"))`. `tope`: más estricto que el general."""

    def _dependencia(request: Request) -> None:
        maximo = obtener_settings().limite_consultas_minuto
        contar(f"{grupo}:{direccion(request)}", min(maximo, tope or maximo))

    return _dependencia
