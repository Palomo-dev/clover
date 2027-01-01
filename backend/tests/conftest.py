"""Arnés de pruebas: base real (PostgreSQL), vaciada antes de cada prueba.

La base es CLOVER_DATABASE_URL_PRUEBAS (por defecto `clover_test`, de la integradora). Cada sesión de un módulo
usa la suya (`clover_test_<modulo>`) con `python -m scripts.modulo <modulo> pruebas`; con un módulo en
construcción activo, el arnés se niega a usar `clover_test`. Las pruebas de `tests/<modulo>/` solo se recogen si
ese módulo está activo (integrado o en CLOVER_MODULOS).

Las pruebas corren en entorno «ensayo», con los trabajos en segundo plano y el límite de consultas
apagados. Requiere la base levantada con `docker compose up -d db`.
"""

import os

os.environ["CLOVER_ENTORNO"] = "ensayo"
os.environ["CLOVER_TRABAJOS_INTERVALO_SEGUNDOS"] = "0"
os.environ["CLOVER_LIMITE_CONSULTAS_MINUTO"] = "0"
os.environ["CLOVER_LOG_NIVEL"] = "WARNING"
os.environ["CLOVER_OTP_REENVIO_SEGUNDOS"] = "0"
# Las pruebas de negocio usan documentos inventados; el lector y el rostro de verdad se prueban en tests/identidad.
os.environ["CLOVER_LECTOR_DOCUMENTO"] = "simulado"
os.environ["CLOVER_WEB_PUSH_LLAVE"] = ""  # nunca se le escribe al navegador de nadie
os.environ["CLOVER_IDENTIDAD"] = "simulado"
os.environ["CLOVER_ANALISIS"] = "simulado"
# Ninguna prueba lee la página de una lotería: las de `test_lectura_resultados.py` traen las suyas guardadas.
os.environ["CLOVER_LECTOR_RESULTADOS"] = "apagado"
os.environ["CLOVER_SOCIAL_VIDEO"] = "simulado"
# Aunque haya una llave en `.env`, las pruebas nunca llaman a Claude.
os.environ["CLOVER_ASISTENTE_PROVEEDOR"] = "simulado"
os.environ["ANTHROPIC_API_KEY"] = ""
# Cada prueba ve al instante lo que acaba de cambiar; la memoria de la lista tiene la suya.
os.environ["CLOVER_CATALOGO_SEGUNDOS"] = "0"
# Ni a Mux.
os.environ["CLOVER_TRN_TRANSMISION"] = "simulada"
os.environ["CLOVER_MUX_TOKEN_ID"] = os.environ["CLOVER_MUX_TOKEN_SECRETO"] = ""

from collections.abc import Iterator
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import limites, migraciones, modulos, reloj
from app.core.analisis import SIMULADO
from app.core.config import obtener_settings
from app.core.db import configurar_motor, nueva_sesion
from app.core.semilla_catalogo import sembrar_todo
from app.modulos.catalogo.parametros_base import PARAMETROS_BASE, TAMANOS_RIFA_BASE

CARPETA_BACKEND = __import__("pathlib").Path(__file__).resolve().parents[1]

TABLAS_CATALOGO = {
    "parametros",
    "loterias",
    "fuentes_loteria",
    "reloj_ensayo",
    "tamanos_rifa",
    "alembic_version",
    "permisos_rol",
    "motivos",
    "categorias_premio",
    "festivos",
    "municipios",
    "municipios_limites",
    "paises",
    "textos_legales",
}


def pytest_ignore_collect(collection_path, config):  # type: ignore[no-untyped-def]
    """`tests/<modulo>/` de un módulo de extensión que no está activo no se recoge."""
    carpeta = collection_path if collection_path.is_dir() else collection_path.parent
    if carpeta.parent.name != "tests" or carpeta.parent.parent != CARPETA_BACKEND:
        return None
    nombre = carpeta.name
    if (modulos.CARPETA_MODULOS / nombre / "registro.py").exists() and nombre not in modulos.nombres_activos():
        return True
    return None


@pytest.fixture(scope="session", autouse=True)
def _base_de_pruebas() -> Iterator[None]:
    url = obtener_settings().database_url_pruebas
    modulos.verificar_base(url)
    migraciones.subir(url)
    configurar_motor(url)
    TABLAS_CATALOGO.update(modulos.tablas_catalogo())
    with nueva_sesion() as db:
        # Una base de pruebas vieja pudo quedar con el catálogo vacío; sin la matriz de permisos todo daría 403.
        sembrar_todo(db)
    yield


def _nivel_de_la_plataforma(nivel: str) -> None:
    with nueva_sesion() as db:
        db.execute(
            text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = 'nivel_garantias_defecto'"),
            {"v": f'"{nivel}"'},
        )
        db.commit()


def _identidad_encendida() -> None:
    with nueva_sesion() as db:
        for clave, valor in (("rev_identidad_modo", '"encendida"'), ("rev_identidad_empresas_persona", "false")):
            db.execute(
                text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = :c"), {"c": clave, "v": valor}
            )
        db.commit()


def _vaciar() -> None:
    with nueva_sesion() as db:
        tablas = [
            fila[0]
            for fila in db.execute(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))
            if fila[0] not in TABLAS_CATALOGO
        ]
        # DELETE es mucho más rápido que TRUNCATE en tablas pequeñas (TRUNCATE reescribe archivos y
        # sincroniza disco: 20 a 60 s por prueba en Docker sobre Windows). El rol «replica» apaga, solo en
        # esta transacción de la base de PRUEBAS, los disparadores (incluido el que protege la bitácora) y
        # las llaves foráneas, para poder borrar en cualquier orden.
        db.execute(text("SET LOCAL session_replication_role = replica"))
        for tabla in tablas:
            db.execute(text(f'DELETE FROM "{tabla}"'))  # noqa: S608 (nombres salen del catálogo de la base)
        db.execute(text("UPDATE reloj_ensayo SET desplazamiento_segundos = 0"))
        # Como sale de la migración: solo las páginas oficiales que se dejan leer.
        db.execute(
            text(
                "UPDATE fuentes_loteria SET habilitada = true, "
                "ultimo_intento_en = NULL, ultima_lectura_en = NULL, ultima_falla = NULL, proximo_sorteo = NULL"
            )
        )
        for p in PARAMETROS_BASE + [prm for m in modulos.activos() for prm in m.parametros]:
            db.execute(
                text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = :c"),
                {"v": __import__("json").dumps(p["valor"]), "c": p["clave"]},
            )
        for t in TAMANOS_RIFA_BASE:
            db.execute(
                text(
                    "INSERT INTO tamanos_rifa (cantidad, cifras, regla, estado, fuente, referencia, descripcion) "
                    "VALUES (:cantidad, :cifras, CAST(:regla AS jsonb), :estado, :fuente, :referencia, :descripcion) "
                    "ON CONFLICT (cantidad) DO UPDATE SET cifras = EXCLUDED.cifras, regla = EXCLUDED.regla, "
                    "estado = EXCLUDED.estado"
                ),
                {**t, "regla": __import__("json").dumps(t["regla"])},
            )
        db.commit()


@pytest.fixture(autouse=True)
def _limpio(request: pytest.FixtureRequest) -> Iterator[None]:
    _vaciar()
    # La plataforma arranca en «verificada» (nivel_garantias_defecto). Las pruebas escritas para el camino con operador
    # corren con «cinco_garantias»; las del primer nivel piden el de fábrica con `@pytest.mark.nivel("verificada")`.
    marca = request.node.get_closest_marker("nivel")
    _nivel_de_la_plataforma(marca.args[0] if marca else "cinco_garantias")
    # De fábrica, una empresa que rifa por primera vez siempre la ve una persona. Casi todas las pruebas arman rifadores
    # ya aprobados por el proveedor simulado; las de la revisión piden lo de fábrica con la marca `revision_de_fabrica`.
    if not request.node.get_closest_marker("revision_de_fabrica"):
        _identidad_encendida()
    SIMULADO.reiniciar()
    reloj.fijar_desplazamiento(timedelta(0))
    limites.reiniciar()
    yield
    reloj.fijar_desplazamiento(timedelta(0))


@pytest.fixture
def db() -> Iterator[Session]:
    with nueva_sesion() as sesion:
        yield sesion


@pytest.fixture(scope="session")
def app():  # type: ignore[no-untyped-def]
    from app.main import crear_app

    return crear_app()


@pytest.fixture
def cliente(app) -> Iterator[TestClient]:  # type: ignore[no-untyped-def]
    with TestClient(app) as c:
        yield c
