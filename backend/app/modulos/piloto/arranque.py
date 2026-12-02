"""Arranque del contenedor: espera la base, migra con candado y sirve la API.

    python -m app.modulos.piloto.arranque migrar   # paso previo al despliegue (Railway: preDeployCommand)
    python -m app.modulos.piloto.arranque servir   # migra (si CLOVER_MIGRAR_AL_ARRANCAR=true) y arranca uvicorn

Varias réplicas a la vez: la migración toma un candado de PostgreSQL (`pg_advisory_lock`); la segunda espera y
encuentra la base al día (Alembic no repite revisiones). Si la migración falla, el proceso sale con error y la
réplica vieja sigue sirviendo.

IP real detrás del proxy: uvicorn solo confía en `X-Forwarded-For` de `CLOVER_PROXIES_CONFIABLES` (por defecto
127.0.0.1, es decir, en nadie de afuera). En Railway el contenedor solo es alcanzable por su proxy, así que ahí se
pone «*» — ver infra/railway/LEEME.md.
"""

import os
import sys
import time

from sqlalchemy import create_engine, text

CANDADO_MIGRACION = 720_261_201


def _url() -> str:
    from app.core.config import obtener_settings

    return obtener_settings().database_url


def esperar_base(url: str, segundos: int = 60) -> None:
    motor = create_engine(url, pool_pre_ping=True)
    limite = time.monotonic() + segundos
    while True:
        try:
            with motor.connect() as c:
                c.execute(text("SELECT 1"))
            motor.dispose()
            return
        except Exception as exc:
            if time.monotonic() > limite:
                motor.dispose()
                print(f"La base no respondió en {segundos} s ({type(exc).__name__}).", file=sys.stderr)
                sys.exit(3)
            time.sleep(2)


def migrar() -> None:
    from app import modelos  # noqa: F401
    from app.core import migraciones, modulos
    from app.core.db import configurar_motor, nueva_sesion
    from app.core.semilla_catalogo import sembrar_todo

    url = _url()
    modulos.verificar_base(url)
    esperar_base(url)
    motor = create_engine(url)
    with motor.connect() as candado:
        print("Esperando el candado de migración…", flush=True)
        candado.execute(text("SELECT pg_advisory_lock(:k)"), {"k": CANDADO_MIGRACION})
        try:
            migraciones.subir(url)
            modulos.importar_modelos()
            configurar_motor(url)
            with nueva_sesion() as db:
                sembrar_todo(db)  # solo catálogo (parámetros, permisos, motivos, loterías): nunca datos de ejemplo
            print("Base al día.", flush=True)
        finally:
            candado.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": CANDADO_MIGRACION})
            candado.commit()
    motor.dispose()


def servir() -> None:
    if os.environ.get("CLOVER_MIGRAR_AL_ARRANCAR", "true").lower() in ("1", "true", "si", "sí"):
        migrar()
    puerto = os.environ.get("PORT", "8000")
    proxies = os.environ.get("CLOVER_PROXIES_CONFIABLES", "127.0.0.1")
    orden = [
        "uvicorn",
        "app.main:app",
        "--host",
        "0.0.0.0",  # noqa: S104 (dentro del contenedor; lo expone el proveedor)
        "--port",
        puerto,
        "--proxy-headers",
        "--forwarded-allow-ips",
        proxies,
        "--no-server-header",
        "--timeout-keep-alive",
        "5",
        "--limit-concurrency",
        os.environ.get("CLOVER_LIMITE_CONCURRENCIA", "200"),
        "--http",
        "h11",
        "--h11-max-incomplete-event-size",
        "16384",  # cabeceras de máximo 16 KB
        "--no-access-log",  # ya hay un registro por petición, sin IP ni consulta (app/core/registros.py)
    ]
    sys.stdout.flush()
    os.execvp(orden[0], orden)  # noqa: S606 (orden fija)


if __name__ == "__main__":
    {"migrar": migrar, "servir": servir}.get(sys.argv[1] if len(sys.argv) > 1 else "servir", servir)()
