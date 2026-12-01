"""Aplicación FastAPI de Clover: monolito modular.

Cada módulo de `app/modulos/` expone `rutas.router`. Aquí solo se ensamblan. Los módulos de extensión
(docs/backend-modulos.md) se declaran en su `registro.py` y se cargan solos si están activos.
"""

import asyncio
import contextlib
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import modelos  # noqa: F401  (registra todas las tablas)
from app.core import modulos as modulos_extension
from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import RESPUESTAS_ERROR, JSONResponse, cuerpo_error, instalar_manejadores
from app.core.registros import MiddlewarePeticion, configurar_registros
from app.modulos.acceso import rutas as acceso
from app.modulos.acceso import rutas_cuenta as acceso_cuenta
from app.modulos.aprobaciones import rutas as aprobaciones
from app.modulos.archivos import rutas as archivos
from app.modulos.auditoria import rutas as auditoria
from app.modulos.boletos import numeros as boletos_numeros
from app.modulos.boletos import rutas as boletos
from app.modulos.catalogo import rutas as catalogo
from app.modulos.catalogo import servicio as catalogo_servicio
from app.modulos.operador import rutas as operador
from app.modulos.pagos import rutas as pagos
from app.modulos.rifadores import rutas as rifadores
from app.modulos.rifas import rutas as rifas
from app.modulos.sorteos import rutas as sorteos
from app.modulos.sorteos import servicio as sorteos_servicio
from app.trabajos import ciclo, registrar_trabajo

DESCRIPCION = """
API de **Clover**, plataforma de rifas legales en Colombia.

- Errores con formato único: `{"error": {"codigo", "mensaje", "detalles"}}`. El `codigo` es estable;
  el `mensaje` está en español y se puede mostrar tal cual.
- Dinero en pesos enteros. Fechas con zona horaria; el negocio corre en America/Bogota.
- `GET /entorno` dice si es ensayo: en ensayo ninguna compra es real y los clientes muestran la banda.
- `GET /parametros` entrega porcentajes y límites con su fuente («ley» o «supuesto»).
- Autenticación: `Authorization: Bearer <token>` (se obtiene con `POST /acceso/sesiones`).
"""


@asynccontextmanager
async def _vida(app: FastAPI) -> AsyncIterator[None]:
    with nueva_sesion() as db:
        catalogo_servicio.cargar_reloj(db)
    tarea = None
    intervalo = obtener_settings().trabajos_intervalo_segundos
    if intervalo > 0:
        tarea = asyncio.create_task(ciclo(intervalo))
    yield
    if tarea is not None:
        tarea.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await tarea


def crear_app() -> FastAPI:
    configurar_registros()
    s = obtener_settings()
    app = FastAPI(
        title="Clover API",
        version=catalogo.VERSION,
        description=DESCRIPCION,
        lifespan=_vida,
        default_response_class=JSONResponse,
        docs_url="/docs",
        openapi_url="/openapi.json",
    )
    instalar_manejadores(app)
    registrar_trabajo("liberar_reservas_vencidas", boletos_numeros.trabajo_liberar_reservas)
    registrar_trabajo("cerrar_ventas_vencidas", sorteos_servicio.cerrar_ventas_vencidas)
    app.add_middleware(MiddlewarePeticion)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.lista_cors,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Token-Reserva", "X-Request-Id", "If-None-Match"],
        expose_headers=["ETag", "X-Request-Id"],
    )
    for modulo in (
        catalogo,
        acceso,
        acceso_cuenta,
        rifadores,
        rifas,
        operador,
        boletos,
        pagos,
        sorteos,
        auditoria,
        aprobaciones,
        archivos,
    ):
        app.include_router(modulo.router, responses=RESPUESTAS_ERROR)
    _cargar_extensiones(app)
    if not s.permite_herramientas_de_ensayo:
        _cerrar_herramientas_de_ensayo(app)
    return app


PREFIJO_ENSAYO = "/ensayo"


def _cerrar_herramientas_de_ensayo(app: FastAPI) -> None:
    """En producción `/ensayo/*` no existe: 404 antes de autenticar y fuera del OpenAPI.

    Cada ruta de ensayo ya se niega sola; esto es la segunda barrera, para cuando la API escucha en la red.
    """

    @app.middleware("http")
    async def _sin_ensayo(request, call_next):  # type: ignore[no-untyped-def]
        ruta = request.url.path
        if ruta == PREFIJO_ENSAYO or ruta.startswith(PREFIJO_ENSAYO + "/"):
            return JSONResponse(status_code=404, content=cuerpo_error("NO_ENCONTRADO", "No encontramos lo que buscas."))
        return await call_next(request)

    original = app.openapi

    def _openapi():  # type: ignore[no-untyped-def]
        esquema = original()
        for ruta in [r for r in esquema.get("paths", {}) if r.startswith(PREFIJO_ENSAYO)]:
            esquema["paths"].pop(ruta)
        return esquema

    app.openapi = _openapi  # type: ignore[method-assign]


def _cargar_extensiones(app: FastAPI) -> None:
    """Rutas, trabajos y suscripciones de los módulos de extensión activos (integrados + CLOVER_MODULOS)."""
    modulos_extension.verificar_base(obtener_settings().database_url)
    for m in modulos_extension.activos():
        for router in m.routers:
            app.include_router(router, responses=RESPUESTAS_ERROR)
        for nombre, funcion in m.trabajos.items():
            registrar_trabajo(f"{m.nombre}.{nombre}", funcion)
        if m.al_iniciar is not None:
            m.al_iniciar()


app = crear_app()
