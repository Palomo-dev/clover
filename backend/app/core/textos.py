"""Lo que escribe una persona: las mismas reglas para los mensajes del equipo en Reclamos y en las entregas."""

from app.core.errores import ErrorClover

MENSAJE_MAX = 2000


def libre(texto: str | None, minimo: int, maximo: int, campo: str, codigo: str) -> str:
    """El texto sin espacios de sobra. Con menos del mínimo responde `codigo`; con más, `TEXTO_MUY_LARGO`."""
    limpio = (texto or "").strip()
    if len(limpio) < minimo:
        falta = (
            "Escribe el mensaje." if minimo == 1 else f"Cuéntanos un poco más: escribe al menos {minimo} caracteres."
        )
        raise ErrorClover(codigo, falta, 422, detalles={"campo": campo, "minimo": minimo})
    if len(limpio) > maximo:
        raise ErrorClover(
            "TEXTO_MUY_LARGO",
            f"El texto no puede pasar de {maximo} caracteres.",
            422,
            detalles={"campo": campo, "maximo": maximo},
        )
    return limpio
