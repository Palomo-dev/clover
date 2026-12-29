"""Arranque del contenedor: espera la base, migra con candado y sirve la API.

    python -m app.modulos.piloto.arranque migrar   # paso previo al despliegue (tarea aparte en ECS)
    python -m app.modulos.piloto.arranque servir   # migra (si CLOVER_MIGRAR_AL_ARRANCAR=true) y arranca uvicorn
    python -m app.modulos.piloto.arranque trabajos # solo los trabajos automáticos, sin API (uno, aparte)
    python -m app.modulos.piloto.arranque cli …    # comandos del piloto (crear-admin, verificar, probar-correo…)

Base por partes: si no viene `CLOVER_DATABASE_URL`, se arma con `CLOVER_BD_SERVIDOR`, `CLOVER_BD_PUERTO`,
`CLOVER_BD_NOMBRE`, `CLOVER_BD_USUARIO`, `CLOVER_BD_CLAVE` y `CLOVER_BD_SSL`. Así ECS inyecta la clave directo del
gestor de secretos, sin una URL con la clave escrita en ninguna parte.

Varias réplicas a la vez: la migración toma un candado de PostgreSQL (`pg_advisory_lock`); la segunda espera y
encuentra la base al día (Alembic no repite revisiones). Si la migración falla, el proceso sale con error y la
réplica vieja sigue sirviendo.

IP real detrás del proxy: uvicorn solo confía en `X-Forwarded-For` de `CLOVER_PROXIES_CONFIABLES` (por defecto
127.0.0.1, es decir, en nadie de afuera). En AWS se pone el rango de la red privada — ver infra/aws/LEEME.md.
"""

import os
import sys
import time
from collections.abc import MutableMapping

from sqlalchemy import URL, create_engine, text

CANDADO_MIGRACION = 720_261_201


def armar_url_base(entorno: MutableMapping[str, str]) -> None:
    """Pone `CLOVER_DATABASE_URL` a partir de sus partes si hace falta. No imprime nada: lleva la clave."""
    servidor = entorno.get("CLOVER_BD_SERVIDOR", "")
    if entorno.get("CLOVER_DATABASE_URL") or not servidor:
        return
    faltan = [v for v in ("CLOVER_BD_USUARIO", "CLOVER_BD_CLAVE") if not entorno.get(v)]
    if faltan:
        print("Faltan variables de la base: " + ", ".join(faltan), file=sys.stderr)
        sys.exit(2)
    url = URL.create(
        "postgresql+psycopg",
        username=entorno["CLOVER_BD_USUARIO"],
        password=entorno["CLOVER_BD_CLAVE"],
        host=servidor,
        port=int(entorno.get("CLOVER_BD_PUERTO") or "5432"),
        database=entorno.get("CLOVER_BD_NOMBRE") or "clover",
        query={"sslmode": entorno.get("CLOVER_BD_SSL") or "require"},
    )
    entorno["CLOVER_DATABASE_URL"] = url.render_as_string(hide_password=False)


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


def orden_uvicorn(entorno: MutableMapping[str, str]) -> list[str]:
    return [
        "uvicorn",
        "app.main:app",
        "--host",
        "0.0.0.0",  # noqa: S104 (dentro del contenedor; lo expone el proveedor)
        "--port",
        entorno.get("PORT", "8000"),
        "--proxy-headers",
        "--forwarded-allow-ips",
        entorno.get("CLOVER_PROXIES_CONFIABLES", "127.0.0.1"),
        "--no-server-header",
        # Detrás de un balanceador debe ser MAYOR que su tiempo de inactividad (ALB: 60 s); si no, el balanceador
        # reutiliza una conexión que uvicorn acaba de cerrar y la persona ve un 502 suelto.
        "--timeout-keep-alive",
        entorno.get("CLOVER_KEEPALIVE_SEGUNDOS", "5"),
        # Al desplegar: los chats y conteos en vivo abiertos no pueden frenar el apagado hasta el corte forzado.
        "--timeout-graceful-shutdown",
        entorno.get("CLOVER_APAGADO_SEGUNDOS", "20"),
        # Cada chat o conteo en vivo ocupa un cupo mientras esté abierto. Si se llena, también falla /salud.
        "--limit-concurrency",
        entorno.get("CLOVER_LIMITE_CONCURRENCIA", "200"),
        "--http",
        "h11",
        "--h11-max-incomplete-event-size",
        "16384",  # cabeceras de máximo 16 KB
        "--no-access-log",  # ya hay un registro por petición, sin IP ni consulta (app/core/registros.py)
    ]


def servir() -> None:
    if os.environ.get("CLOVER_MIGRAR_AL_ARRANCAR", "true").lower() in ("1", "true", "si", "sí"):
        migrar()
    orden = orden_uvicorn(os.environ)
    sys.stdout.flush()
    os.execvp(orden[0], orden)  # noqa: S606 (orden fija)


def trabajos() -> None:
    """El proceso de los trabajos automáticos. No migra: de eso se encarga el paso previo."""
    esperar_base(_url())
    import app.main  # noqa: F401  (registra los trabajos y revisa la configuración, igual que la API)
    from app.trabajos import correr_siempre

    correr_siempre()


def cli() -> None:
    from app.modulos.piloto import cli as comandos

    sys.argv = ["cli", *sys.argv[2:]]
    comandos.main()


if __name__ == "__main__":
    armar_url_base(os.environ)
    ordenes = {"migrar": migrar, "servir": servir, "trabajos": trabajos, "cli": cli}
    ordenes.get(sys.argv[1] if len(sys.argv) > 1 else "servir", servir)()
