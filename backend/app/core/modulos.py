"""Módulos de extensión (prioridad 3 en adelante): cómo se declaran, cuáles se cargan y cómo se descubren.

Un módulo vive en `app/modulos/<nombre>/` y se declara en `app/modulos/<nombre>/registro.py` con una variable
`MODULO = Modulo(...)`. Nadie edita `main.py`, `app/modelos.py`, `alembic/` ni el arnés de pruebas para
agregarlo: esta pieza lo descubre.

¿Qué módulos se cargan?
- Los **integrados**: la lista `INTEGRADOS` de `app/modulos_integrados.py` (solo la edita la integradora).
- Más los que nombre la variable de entorno `CLOVER_MODULOS` (separados por coma). Así cada sesión carga el
  suyo mientras lo construye, y un módulo a medio hacer no se carga en la API ni en las pruebas de los demás.
"""

import importlib
import os
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import APIRouter
from sqlalchemy.orm import Session

CARPETA_MODULOS = Path(__file__).resolve().parents[1] / "modulos"

# Paquetes de la primera y segunda ronda: no son extensiones (se cargan siempre, a mano, en main.py).
MODULOS_NUCLEO = {
    "acceso",
    "aprobaciones",
    "archivos",
    "auditoria",
    "boletos",
    "catalogo",
    "jugadores",
    "operador",
    "pagos",
    "rifadores",
    "rifas",
    "sorteos",
}


@dataclass(frozen=True)
class Plaza:
    """Lo que la integradora le reserva a cada módulo: prefijo de tablas, puerto y bases propias."""

    prefijo_tablas: str
    puerto: int

    def base_pruebas(self, nombre: str) -> str:
        return f"clover_test_{nombre}"

    def base_vivo(self, nombre: str) -> str:
        return f"clover_{nombre}"


# Módulos de la prioridad 3, en el orden de la lista (puertos 8011 a 8015). Solo la integradora edita esto.
PLAZAS: dict[str, Plaza] = {
    "dinero_entrega": Plaza("de_", 8011),
    "soporte_control": Plaza("sop_", 8012),
    "social_contenido": Plaza("soc_", 8013),
    "social_mensajes": Plaza("msj_", 8014),
    "asistente": Plaza("asi_", 8015),
    "piloto": Plaza("pil_", 8016),
    "transparencia": Plaza("trn_", 8017),
    "documentos": Plaza("doc_", 8018),  # sin tablas propias
    "avisos": Plaza("avisos", 8019),  # nombres del diagrama aprobado: `avisos` y `avisos_*`
    "respaldo": Plaza("res_", 8022),
    "breb": Plaza("breb_", 8026),
    "regalos": Plaza("reg_", 8020),
    "revision_automatica": Plaza("rev_", 8021),
    "juego_responsable": Plaza("jue_", 8023),
    "identidad": Plaza("ide_", 8024),
    "en_vivo": Plaza("viv_", 8025),
}


@dataclass
class Modulo:
    """Declaración de un módulo de extensión. Todo es opcional salvo `nombre`."""

    nombre: str
    descripcion: str = ""
    # Rutas: se incluyen con el formato de error común. Prefijos sugeridos en docs/backend-modulos.md.
    routers: list[APIRouter] = field(default_factory=list)
    # De esas, las que pide mucha gente a la vez: se incluyen antes que las de todos, porque la API busca la ruta de
    # cada pedido una por una. Ninguna puede encajar con la dirección de otra (`tests/test_orden_de_rutas.py`).
    de_primeras: list[APIRouter] = field(default_factory=list)
    # Permisos NUEVOS por rol (se SUMAN a la matriz de A11; no se quitan permisos de nadie).
    permisos: dict[str, list[str]] = field(default_factory=dict)
    # Listas de motivos nuevas: [{lista, codigo, texto, minimo_detalle, detalle_opcional, orden}]
    motivos: list[dict[str, Any]] = field(default_factory=list)
    # Parámetros nuevos con su fuente: [{clave, valor, unidad, fuente («ley»|«supuesto»), referencia, descripcion}]
    parametros: list[dict[str, Any]] = field(default_factory=list)
    # Tablas propias que son catálogo (no se vacían entre pruebas). Se siembran con `sembrar_catalogo`.
    tablas_catalogo: set[str] = field(default_factory=set)
    # Siembra idempotente del catálogo propio (después de migrar y al empezar las pruebas). NO hace commit.
    sembrar_catalogo: Callable[[Session], None] | None = None
    # Datos de ejemplo para ensayo (los llama `scripts.sembrar`). Idempotente y aditivo. Devuelve líneas de informe.
    sembrar_ensayo: Callable[[Session], list[str]] | None = None
    # Trabajos en segundo plano: nombre → función(db) -> cuántos procesó (hace su commit).
    trabajos: dict[str, Callable[[Session], int]] = field(default_factory=dict)
    # Se llama una vez al armar la app: aquí se suscriben eventos, se registran proveedores, manejadores de pago y
    # acciones de doble aprobación. Debe ser idempotente (las pruebas arman la app más de una vez).
    al_iniciar: Callable[[], None] | None = None
    # Entradas del plan del contrato (para docs/api/ESTADO.md): (pantalla, método, ruta, qué hace)
    plan_contrato: list[tuple[str, str, str, str]] = field(default_factory=list)


def integrados() -> list[str]:
    from app.modulos_integrados import INTEGRADOS

    return list(INTEGRADOS)


def nombres_activos() -> list[str]:
    """Integrados + los de `CLOVER_MODULOS`, sin repetir y en ese orden."""
    nombres = integrados()
    for extra in os.environ.get("CLOVER_MODULOS", "").replace(";", ",").split(","):
        extra = extra.strip()
        if extra and extra not in nombres:
            nombres.append(extra)
    for n in nombres:
        if n in MODULOS_NUCLEO or not (CARPETA_MODULOS / n / "registro.py").exists():
            raise RuntimeError(f"CLOVER_MODULOS: «{n}» no es un módulo de extensión con registro.py")
    return nombres


_cache: dict[str, Modulo] = {}


def activos() -> list[Modulo]:
    """Importa `registro.py` de cada módulo activo (una sola vez por proceso)."""
    salida = []
    for n in nombres_activos():
        if n not in _cache:
            registro = importlib.import_module(f"app.modulos.{n}.registro")
            modulo = getattr(registro, "MODULO", None)
            if not isinstance(modulo, Modulo) or modulo.nombre != n:
                raise RuntimeError(f"app/modulos/{n}/registro.py debe definir MODULO = Modulo(nombre='{n}', …)")
            _cache[n] = modulo
        salida.append(_cache[n])
    return salida


def importar_modelos() -> None:
    """Importa `modelos.py` de cada módulo activo para que Alembic y las pruebas vean sus tablas."""
    for n in nombres_activos():
        if (CARPETA_MODULOS / n / "modelos.py").exists():
            importlib.import_module(f"app.modulos.{n}.modelos")


def carpetas_migraciones(incluir: list[str] | None = None) -> list[Path]:
    """Carpetas de migraciones: la cadena del núcleo y la rama de cada módulo activo (si ya tiene)."""
    raiz = CARPETA_MODULOS.parents[1] / "alembic" / "versions"
    carpetas = [raiz]
    for n in incluir if incluir is not None else nombres_activos():
        c = CARPETA_MODULOS / n / "migraciones"
        if c.is_dir() and any(c.glob("*.py")):
            carpetas.append(c)
    return carpetas


def no_integrados() -> list[str]:
    """Módulos activos solo por `CLOVER_MODULOS` (en construcción)."""
    base = set(integrados())
    return [n for n in nombres_activos() if n not in base]


# Bases de la integradora: con un módulo en construcción activo nadie las migra, ni las prueba, ni levanta la API.
BASES_RESERVADAS = {"clover", "clover_test", "clover_recorrido"}


def nombre_base(url: str) -> str:
    from sqlalchemy.engine import make_url

    return make_url(url).database or ""


def verificar_base(url: str) -> None:
    """Falla si hay módulos en construcción activos y la base es de la integradora."""
    pendientes = no_integrados()
    if pendientes and nombre_base(url) in BASES_RESERVADAS:
        raise RuntimeError(
            f"Con CLOVER_MODULOS={','.join(pendientes)} no se puede usar la base «{nombre_base(url)}»: es de la "
            "integradora. Usa la de tu módulo (python -m scripts.modulo <nombre> …, ver docs/backend-modulos.md)."
        )


def tablas_catalogo() -> set[str]:
    tablas: set[str] = set()
    for m in activos():
        tablas |= set(m.tablas_catalogo)
    return tablas
