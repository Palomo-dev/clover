"""Migraciones con ramas por módulo.

- La cadena del núcleo vive en `alembic/versions/` (0001…). Solo la integradora agrega ahí.
- Cada módulo de extensión tiene su RAMA en `app/modulos/<nombre>/migraciones/`, con `branch_labels=(<nombre>,)`
  y su primera revisión colgada de la cabeza del núcleo. Así dos módulos nunca chocan en la misma cadena.
- Solo se cargan las ramas de los módulos activos (integrados + `CLOVER_MODULOS`): una migración a medio hacer de
  un módulo no la ve nadie más.
- Se sube con `heads` (todas las cabezas). Al integrar, la integradora une las cabezas con un `merge`.

Uso desde la línea de órdenes: `python -m scripts.migrar` (ver docs/backend-modulos.md §4).
"""

import os
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.pool import NullPool

from alembic import command
from app.core import modulos
from app.core.config import obtener_settings

RAIZ = Path(__file__).resolve().parents[2]


def configuracion(url: str | None = None, incluir: list[str] | None = None) -> Config:
    cfg = Config(str(RAIZ / "alembic.ini"))
    cfg.set_main_option("script_location", str(RAIZ / "alembic"))
    cfg.set_main_option("path_separator", "os")
    cfg.set_main_option("version_locations", os.pathsep.join(str(c) for c in modulos.carpetas_migraciones(incluir)))
    if url:
        cfg.cmd_opts = type("o", (), {"x": [f"url={url}"]})()  # type: ignore[assignment]
    return cfg


def cabeza_nucleo() -> str:
    # Incluye las ramas integradas: los merges del núcleo las nombran.
    script = ScriptDirectory.from_config(configuracion(incluir=modulos.integrados()))
    cabezas = script.get_heads()
    if len(cabezas) != 1:
        raise RuntimeError(f"La cadena del núcleo debe tener una sola cabeza y tiene {cabezas}")
    return cabezas[0]


def subir(url: str | None = None) -> None:
    command.upgrade(configuracion(url), "heads")


ANFITRIONES_LOCALES = {"localhost", "127.0.0.1", "::1", "db", "clover-db"}


def exigir_base_de_ensayo(url: str) -> None:
    """Reiniciar borra todo: solo se puede en este computador y nunca en producción ni con la API en internet."""
    s = obtener_settings()
    if s.es_produccion or s.ensayo_en_internet:
        raise RuntimeError("Esta base no se reinicia: es de producción o de un ensayo en internet.")
    anfitrion = make_url(url).host
    if anfitrion not in ANFITRIONES_LOCALES:
        raise RuntimeError(
            f"Esta base no se reinicia: está en «{anfitrion}» y solo se borran bases de este computador."
        )


def reiniciar(url: str | None = None) -> None:
    """Deja la base como nueva: recrea el esquema y migra desde cero. BORRA TODO.

    No usa los `downgrade`: con datos cargados, varios no pueden volver atrás (las rifas verificadas no caben en el
    esquema de antes de la 0017).
    """
    url = url or obtener_settings().database_url
    exigir_base_de_ensayo(url)
    vaciar(url)
    command.upgrade(configuracion(url), "heads")


def vaciar(url: str) -> None:
    """BORRA TODO sin preguntar: quien la llama ya revisó qué base es (`reiniciar` y `scripts/preparar_ensayo.py`)."""
    motor = create_engine(url, poolclass=NullPool, isolation_level="AUTOCOMMIT")
    try:
        with motor.connect() as con:
            # Si alguien tiene la base ocupada (la API corriendo), se dice pronto en vez de esperar sin fin.
            con.execute(text("SET lock_timeout = '15s'"))
            # Tabla por tabla, cada una en su transacción: borrar el esquema de un golpe bloquea más de mil objetos a
            # la vez y, con otras bases en uso, PostgreSQL se queda sin espacio («out of shared memory»).
            tablas = con.scalars(
                text("SELECT format('%I.%I', schemaname, tablename) FROM pg_tables WHERE schemaname = 'public'")
            ).all()
            for tabla in tablas:
                con.execute(text(f"DROP TABLE IF EXISTS {tabla} CASCADE"))
            con.execute(text("DROP SCHEMA public CASCADE"))
            con.execute(text("CREATE SCHEMA public"))
    finally:
        motor.dispose()


def nueva_revision(modulo: str, mensaje: str, autogenerar: bool = False) -> None:
    """Crea una revisión en la rama del módulo (la primera se cuelga de la cabeza del núcleo)."""
    if modulo not in modulos.nombres_activos():
        raise RuntimeError(f"Activa el módulo antes: CLOVER_MODULOS={modulo}")
    carpeta = modulos.CARPETA_MODULOS / modulo / "migraciones"
    carpeta.mkdir(exist_ok=True)
    primera = not any(carpeta.glob("*.py"))
    cfg = configuracion()
    if primera:
        # La carpeta vacía no está en version_locations: se agrega para esta revisión.
        cfg.set_main_option(
            "version_locations", cfg.get_main_option("version_locations", "") + os.pathsep + str(carpeta)
        )
        command.revision(
            cfg,
            message=mensaje,
            autogenerate=autogenerar,
            head=cabeza_nucleo(),
            branch_label=modulo,
            version_path=str(carpeta),
            rev_id=f"{modulo}_0001",
        )
    else:
        numero = len(list(carpeta.glob(f"{modulo}_*.py"))) + 1
        command.revision(
            cfg,
            message=mensaje,
            autogenerate=autogenerar,
            head=f"{modulo}@head",
            version_path=str(carpeta),
            rev_id=f"{modulo}_{numero:04d}",
        )
