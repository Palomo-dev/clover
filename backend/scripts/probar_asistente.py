"""Comprueba que el asistente llega a Claude con la llave de `backend/.env`. Hace UNA pregunta corta.

    .venv\\Scripts\\python -m scripts.probar_asistente

No usa la base de datos ni datos de personas, y no muestra la llave.
"""

import sys

import anthropic

from app.modulos.asistente.config import ajustes


def main() -> int:
    a = ajustes()
    if a.llave is None:
        print("Falta la llave: escríbela en backend/.env, en la línea ANTHROPIC_API_KEY=")
        return 1
    cliente = anthropic.Anthropic(api_key=a.llave.get_secret_value().strip(), timeout=60)
    try:
        r = cliente.messages.create(
            model=a.modelo,
            max_tokens=1000,
            thinking={"type": "adaptive"},
            output_config={"effort": a.esfuerzo},
            messages=[{"role": "user", "content": "Responde solo: Clover conectado."}],
        )
    except anthropic.AuthenticationError:
        print("La llave no es válida. Revisa que esté completa y sin comillas.")
        return 1
    except anthropic.PermissionDeniedError:
        print(f"La llave no tiene permiso para usar {a.modelo}.")
        return 1
    except anthropic.RateLimitError:
        print("La llave sirve, pero llegó al límite de uso. Intenta en un minuto.")
        return 1
    except anthropic.APIStatusError as e:
        # Aquí cae la falta de saldo («credit balance is too low»).
        print(f"Anthropic respondió {e.status_code}: {e.message}")
        return 1
    except anthropic.APIConnectionError:
        print("No hay conexión con Anthropic. Revisa el internet.")
        return 1
    texto = " ".join(b.text for b in r.content if b.type == "text").strip()
    print(f"Conectado con {r.model}: {texto}")
    print(f"Usó {r.usage.input_tokens} tokens de entrada y {r.usage.output_tokens} de salida.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
