"""Dependencias de FastAPI para autenticación, roles y permisos.

usuario_actual                    -> Usuario (401 si no hay sesión válida; `detalles.motivo = "inactividad"`
                                     si la sesión del panel se cerró por inactividad; 403
                                     CUENTA_BLOQUEADA_POR_REVISION si la cuenta tiene un bloqueo vigente de A9,
                                     y 403 CUENTA_EXPULSADA si tiene una expulsión aprobada en A15)
usuario_opcional                  -> Usuario | None (una cuenta bloqueada o expulsada cuenta como visitante)
usuario_para_apelar               -> como usuario_actual, pero la sesión de una cuenta expulsada SÍ sirve: solo para
                                     ver la sanción propia y apelarla (`/cuenta/sanciones…`, A15)
requiere_permiso(*p, lectura=F)   -> dependencia que devuelve el Usuario si tiene UNO de los permisos (matriz
                                     de A11 en `permisos_rol`). Rutas que cambian algo: el fiscalizador recibe
                                     403 SOLO_LECTURA. Rutas de lectura (`lectura=True`): `fiscalizacion.ver`
                                     también da acceso. Sin el permiso: 403 SIN_PERMISO con `detalles.permiso`.
requiere_exportar(*p)             -> como requiere_permiso(lectura=True) pero sin el acceso extra de
                                     `fiscalizacion.ver` (exportar pide su propio permiso).
requiere_rol(*roles)              -> dependencia que devuelve el Usuario o 403 (primera ronda)
solo_admin                        -> cualquier rol del panel que no sea de solo lectura (fiscalizador: SOLO_LECTURA)
lectura_panel                     -> cualquier rol del panel
solo_rifador                      -> rol rifador
idioma_pedido                     -> "es" | "en" | "pt": el guardado, luego Accept-Language, luego español

`solo_admin` y `lectura_panel` se conservan para los módulos de la primera ronda; se reemplazan por
`requiere_permiso(...)` ruta por ruta.
"""

from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Depends, Header, Request, Response
from sqlalchemy.orm import Session

from app.core import idiomas
from app.core.db import obtener_db
from app.core.errores import ErrorClover, NoAutenticado, SinPermiso
from app.modulos.acceso import permisos, servicio
from app.modulos.acceso.modelos import Rol, Usuario


def _token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    partes = authorization.split(" ", 1)
    if len(partes) != 2 or partes[0].lower() != "bearer":
        return None
    return partes[1].strip()


def token_actual(authorization: str | None = Header(default=None)) -> str | None:
    return _token(authorization)


@dataclass(frozen=True)
class ContextoSesion:
    usuario: Usuario | None
    motivo: str | None  # por qué no hay sesión válida: «inactividad», «vencida», «reemplazada», «bloqueada»,
    # «expulsada» o None


def contexto_sesion(
    request: Request, authorization: str | None = Header(default=None), db: Session = Depends(obtener_db)
) -> ContextoSesion:
    token = _token(authorization)
    if not token:
        return ContextoSesion(None, None)
    usuario, motivo = servicio.sesion_por_token(db, token)
    if usuario is not None:
        idiomas.preferir(request, usuario.idioma)  # también para el error que pueda venir después
    return ContextoSesion(usuario, motivo)


def idioma_pedido(request: Request, response: Response, _: ContextoSesion = Depends(contexto_sesion)) -> str:
    """El idioma de la respuesta. Sirve con o sin sesión."""
    idioma = idiomas.de_peticion(request)
    response.headers.update(idiomas.cabeceras(idioma))
    return idioma


def usuario_opcional(ctx: ContextoSesion = Depends(contexto_sesion)) -> Usuario | None:
    return ctx.usuario


def usuario_actual(ctx: ContextoSesion = Depends(contexto_sesion)) -> Usuario:
    if ctx.usuario is None:
        if ctx.motivo == "inactividad":
            raise ErrorClover(
                "NO_AUTENTICADO",
                "Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir.",
                401,
                detalles={"motivo": "inactividad"},
            )
        if ctx.motivo == "reemplazada":
            raise ErrorClover(
                "SESION_REEMPLAZADA",
                "Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.",
                401,
                detalles={"motivo": "reemplazada"},
            )
        if ctx.motivo == "bloqueada":
            # Bloqueo de A9 (soporte_control): la sesión sigue abierta pero no sirve mientras dure.
            raise servicio.error_cuenta_bloqueada()
        if ctx.motivo == "expulsada":
            # Expulsión aprobada en A15 (social_mensajes): la cuenta está cerrada. Ver y apelar la sanción va por
            # `usuario_para_apelar`.
            raise servicio.error_cuenta_expulsada()
        if ctx.motivo:
            raise ErrorClover("NO_AUTENTICADO", "Ingresa de nuevo para seguir.", 401, detalles={"motivo": ctx.motivo})
        raise NoAutenticado()
    return ctx.usuario


def usuario_para_apelar(
    request: Request, authorization: str | None = Header(default=None), db: Session = Depends(obtener_db)
) -> Usuario:
    """Única excepción a «la sesión de una cuenta expulsada no sirve»: ver la sanción propia y apelarla (A15)."""
    token = _token(authorization)
    if not token:
        raise NoAutenticado()
    usuario, motivo = servicio.sesion_por_token(db, token, permitir_expulsada=True)
    if usuario is not None:
        idiomas.preferir(request, usuario.idioma)
    return usuario_actual(ContextoSesion(usuario, motivo))


def requiere_permiso(*permisos_pedidos: str, lectura: bool = False) -> Callable[..., Usuario]:
    def _dep(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Usuario:
        permisos.exigir(db, usuario, *permisos_pedidos, lectura=lectura)
        return usuario

    return _dep


def requiere_exportar(*permisos_pedidos: str) -> Callable[..., Usuario]:
    def _dep(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Usuario:
        permisos.exigir(db, usuario, *permisos_pedidos, lectura=True, fiscalizacion_ve=False)
        return usuario

    return _dep


def requiere_rol(*roles: str) -> Callable[..., Usuario]:
    def _dep(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
        if not usuario.tiene_rol(*roles):
            raise SinPermiso()
        return usuario

    return _dep


def solo_admin(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    """Acciones del panel (primera ronda): cualquier rol del panel que no sea de solo lectura."""
    if not permisos.tiene_acceso_panel(usuario):
        raise SinPermiso()
    if permisos.es_solo_lectura(usuario):
        raise permisos.error_solo_lectura()
    return usuario


def lectura_panel(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    """Consultas del panel (primera ronda): cualquier rol del panel."""
    if not permisos.tiene_acceso_panel(usuario):
        raise SinPermiso()
    return usuario


solo_rifador = requiere_rol(Rol.RIFADOR)
