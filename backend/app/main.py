"""Aplicación FastAPI de Clover: monolito modular.

Cada módulo de `app/modulos/` expone `rutas.router`. Aquí solo se ensamblan. Los módulos de extensión
(docs/backend-modulos.md) se declaran en su `registro.py` y se cargan solos si están activos.
"""

import asyncio
import contextlib
import gc
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import configure_mappers

from app import modelos  # noqa: F401  (registra todas las tablas)
from app.core import eventos, limites
from app.core import modulos as modulos_extension
from app.core.compresion import Comprimir
from app.core.config import Entorno, obtener_settings
from app.core.cookie_sesion import CABECERA as CABECERA_WEB
from app.core.cookie_sesion import SesionEnCookie
from app.core.db import nueva_sesion
from app.core.errores import RESPUESTAS_ERROR, JSONResponse, instalar_manejadores
from app.core.registros import MiddlewarePeticion, configurar_registros
from app.core.seguridad_http import (
    RUTA_BUZON,
    CabecerasSeguridad,
    GuardaEnsayo,
    LimiteCuerpo,
    es_ensayo,
    quitar_del_openapi,
)
from app.core.tope_textos import tope_de_textos
from app.modulos.acceso import rutas as acceso
from app.modulos.acceso import rutas_cuenta as acceso_cuenta
from app.modulos.aprobaciones import rutas as aprobaciones
from app.modulos.archivos import rutas as archivos
from app.modulos.auditoria import rutas as auditoria
from app.modulos.boletos import numeros as boletos_numeros
from app.modulos.boletos import rutas as boletos
from app.modulos.catalogo import rutas as catalogo
from app.modulos.catalogo import servicio as catalogo_servicio
from app.modulos.internacional import rutas as internacional
from app.modulos.jugadores import rutas as jugadores
from app.modulos.jugadores import servicio as jugadores_servicio
from app.modulos.operador import rutas as operador
from app.modulos.operador import servicio as operador_servicio
from app.modulos.pagos import pendientes as pagos_pendientes
from app.modulos.pagos import rutas as pagos
from app.modulos.pagos import servicio as pagos_servicio
from app.modulos.rifadores import recordatorio_banco
from app.modulos.rifadores import rutas as rifadores
from app.modulos.rifas import rutas as rifas
from app.modulos.sorteos import lectura as sorteos_lectura
from app.modulos.sorteos import rutas as sorteos
from app.modulos.sorteos import servicio as sorteos_servicio
from app.trabajos import ciclo, registrar_trabajo

DESCRIPCION = """
API de **Clover**, plataforma de rifas de Colombia.

- Errores con formato único: `{"error": {"codigo", "mensaje", "detalles"}}`. El `codigo` es estable;
  el `mensaje` está en español y se puede mostrar tal cual.
- Dinero en pesos enteros. Fechas con zona horaria; el negocio corre en America/Bogota.
- `GET /entorno` dice si es ensayo: en ensayo ninguna compra es real y los clientes muestran la banda.
- `GET /parametros` entrega porcentajes y límites con su fuente («ley» o «supuesto»).
- Autenticación: `Authorization: Bearer <token>` (se obtiene con `POST /acceso/sesiones`). Las dos webs mandan
  `X-Clover-App: compradores | rifadores` y reciben la sesión en una cookie: `token` les llega vacío.
"""


def _preparar(app: FastAPI) -> None:
    """Lo que FastAPI y SQLAlchemy dejan para la primera petición. FastAPI arma los esquemas de cada módulo la primera
    vez que busca una ruta en él: le tocaba a la primera persona que usara uno de los últimos (regalos) y tardaba varios
    segundos. Buscar una ruta que no existe los arma todos.

    Lo que ya se cargó no se va a borrar: sin `freeze`, Python lo revisaba todo cada tanto y nadie era atendido en ese
    momento (0,3 s)."""
    configure_mappers()
    for ruta in app.router.routes:
        ruta.matches({"type": "http", "method": "GET", "path": "/-", "root_path": "", "headers": [], "app": app})
    gc.collect()
    gc.freeze()


@asynccontextmanager
async def _vida(app: FastAPI) -> AsyncIterator[None]:
    with nueva_sesion() as db:
        catalogo_servicio.cargar_reloj(db)
    await asyncio.to_thread(_preparar, app)
    tarea = None
    s = obtener_settings()
    intervalo = s.trabajos_intervalo_segundos
    if intervalo > 0:
        tarea = asyncio.create_task(ciclo(intervalo, s.trabajos_intervalo_rapido_segundos))
    yield
    if tarea is not None:
        tarea.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await tarea


# La API busca la ruta de cada pedido una por una: comprar va de primeras. `tests/test_orden_de_rutas.py` cuida que el
# orden no cambie quién atiende cada dirección.
MODULOS = (
    boletos,
    pagos,
    catalogo,
    internacional,
    acceso,
    acceso_cuenta,
    rifadores,
    rifas,
    operador,
    sorteos,
    auditoria,
    aprobaciones,
    archivos,
    jugadores,
)


def crear_app() -> FastAPI:
    configurar_registros()
    s = obtener_settings()
    app = FastAPI(
        title="Clover API",
        version=catalogo.VERSION,
        description=DESCRIPCION,
        lifespan=_vida,
        dependencies=[Depends(tope_de_textos)],
        default_response_class=JSONResponse,
        # Con la API en internet (piloto) el contrato completo no queda público.
        docs_url=None if s.ensayo_en_internet else "/docs",
        openapi_url=None if s.ensayo_en_internet else "/openapi.json",
    )
    instalar_manejadores(app)
    registrar_trabajo("liberar_reservas_vencidas", boletos_numeros.trabajo_liberar_reservas)
    registrar_trabajo("cerrar_ventas_vencidas", sorteos_servicio.cerrar_ventas_vencidas)
    registrar_trabajo("leer_resultados", sorteos_lectura.leer_resultados)
    registrar_trabajo("aprobar_pagos_simulados", pagos_servicio.trabajo_aprobar_simulados)
    registrar_trabajo("preguntar_pagos_pendientes", pagos_pendientes.preguntar)
    registrar_trabajo("purgar_lecturas_documento", jugadores_servicio.trabajo_purgar_lecturas)
    registrar_trabajo("reintentar_eventos", eventos.reintentar)
    registrar_trabajo("insistir_al_operador", operador_servicio.insistir)
    eventos.suscribir("operador.recibido", sorteos_servicio.al_recibir_operador)
    registrar_trabajo("limpiar_limites", limites.limpiar)
    registrar_trabajo("recordar_cuenta_bancaria", recordatorio_banco.trabajo_recordar)
    # Orden: el último que se agrega es el de afuera. Afuera CORS y registro; adentro las barreras.
    if not s.permite_herramientas_de_ensayo:
        app.add_middleware(GuardaEnsayo, modo="cerrado")
        quitar_del_openapi(app, es_ensayo)
    elif s.ensayo_en_internet:
        app.add_middleware(GuardaEnsayo, modo="panel")
        quitar_del_openapi(app, lambda r: r == RUTA_BUZON)
    app.add_middleware(SesionEnCookie)
    app.add_middleware(LimiteCuerpo)
    app.add_middleware(CabecerasSeguridad, hsts=s.entorno != Entorno.LOCAL)
    app.add_middleware(MiddlewarePeticion)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.lista_cors,
        # Las webs guardan la sesión en una cookie. Con esto los orígenes tienen que ir uno por uno, nunca «*».
        allow_credentials="*" not in s.lista_cors,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        max_age=7200,  # el navegador pregunta el permiso una vez cada dos horas, no antes de cada petición
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Token-Reserva",
            "X-Request-Id",
            "If-None-Match",
            "Accept-Language",
            CABECERA_WEB,
        ],
        expose_headers=[
            "ETag",
            "X-Request-Id",
            "Content-Disposition",
            "X-Huella",
            "X-Filas",
            "X-Exportacion",
            "Content-Language",
        ],
    )
    app.add_middleware(Comprimir)
    for m in modulos_extension.activos():
        for router in m.de_primeras:
            app.include_router(router, responses=RESPUESTAS_ERROR)
    for modulo in MODULOS:
        app.include_router(modulo.router, responses=RESPUESTAS_ERROR)
    _cargar_extensiones(app)
    return app


def _cargar_extensiones(app: FastAPI) -> None:
    """Rutas, trabajos y suscripciones de los módulos de extensión activos (integrados + CLOVER_MODULOS)."""
    modulos_extension.verificar_base(obtener_settings().database_url)
    for m in modulos_extension.activos():
        for router in m.routers:
            if router not in m.de_primeras:
                app.include_router(router, responses=RESPUESTAS_ERROR)
        for nombre, funcion in m.trabajos.items():
            registrar_trabajo(nombre if nombre.startswith(f"{m.nombre}.") else f"{m.nombre}.{nombre}", funcion)
        if m.al_iniciar is not None:
            m.al_iniciar()


app = crear_app()
