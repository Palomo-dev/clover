"""Reclamos del comprador (C16, bajo /cuenta/reclamos) y soporte del rifador (R18, bajo /rifador/soporte)."""

from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import ErrorClover
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.soporte_control import casos
from app.modulos.soporte_control.esquemas import MensajeApp, ReclamoNuevo
from app.modulos.soporte_control.modelos import PerfilCaso

router = APIRouter(tags=["Apps · Reclamos y soporte"])


def _usuario_app(escribe: bool) -> Callable[..., Usuario]:
    def _dep(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
        if escribe and permisos.es_solo_lectura(usuario):
            raise permisos.error_solo_lectura()
        if not usuario.tiene_rol(Rol.COMPRADOR, Rol.RIFADOR):
            raise ErrorClover("SIN_PERMISO", "Esta sección es de las apps de compradores y rifadores.", 403)
        return usuario

    return _dep


_lee = _usuario_app(False)
_escribe = _usuario_app(True)


def _rutas(prefijo: str, perfil: str, pantalla: str, nombre: str) -> None:
    @router.get(f"{prefijo}/tipos", summary=f"Tipos de {nombre} y plazo de respuesta ({pantalla})")
    def tipos(usuario: Usuario = Depends(_lee), db: Session = Depends(obtener_db)) -> dict[str, Any]:
        from app.modulos.soporte_control import declaraciones

        return {
            "tipos": casos.tipos(perfil),
            "plazo_dias_habiles": declaraciones.valor(db, declaraciones.P_PLAZO_RECLAMO),
            "max_adjuntos": casos.MAX_ADJUNTOS,
            "descripcion_min": casos.DESCRIPCION_MIN,
            "descripcion_max": casos.DESCRIPCION_MAX,
        }

    @router.post(prefijo, status_code=201, summary=f"Abrir un {nombre} ({pantalla})")
    def abrir(
        cuerpo: ReclamoNuevo, usuario: Usuario = Depends(_escribe), db: Session = Depends(obtener_db)
    ) -> dict[str, Any]:
        caso = casos.abrir_desde_app(db, usuario, perfil, cuerpo.model_dump())
        return casos.salida_app(db, caso, con_hilo=True)

    @router.get(prefijo, response_model=Pagina[dict[str, Any]], summary=f"Mis {nombre}s ({pantalla})")
    def listar(
        pag: Paginacion = Depends(paginacion), usuario: Usuario = Depends(_lee), db: Session = Depends(obtener_db)
    ) -> Pagina[dict[str, Any]]:
        filas, total = casos.propios(db, usuario, perfil, pag)
        return pag.armar([casos.salida_app(db, c) for c in filas], total)

    @router.get(prefijo + "/{numero}", summary=f"Detalle de un {nombre} con sus respuestas ({pantalla})")
    def detalle(numero: str, usuario: Usuario = Depends(_lee), db: Session = Depends(obtener_db)) -> dict[str, Any]:
        return casos.salida_app(db, casos.propio(db, usuario, perfil, numero), con_hilo=True)

    @router.post(
        prefijo + "/{numero}/mensajes", status_code=201, summary=f"Agregar información a un {nombre} ({pantalla})"
    )
    def mensaje(
        numero: str, cuerpo: MensajeApp, usuario: Usuario = Depends(_escribe), db: Session = Depends(obtener_db)
    ) -> dict[str, Any]:
        casos.mensaje_usuario(db, usuario, perfil, numero, cuerpo.texto, cuerpo.adjuntos)
        return casos.salida_app(db, casos.propio(db, usuario, perfil, numero), con_hilo=True)

    @router.post(prefijo + "/{numero}/cierre", summary=f"Cerrar mi {nombre} ({pantalla})")
    def cierre(numero: str, usuario: Usuario = Depends(_escribe), db: Session = Depends(obtener_db)) -> dict[str, Any]:
        return casos.salida_app(db, casos.retirar(db, usuario, perfil, numero), con_hilo=True)


_rutas("/cuenta/reclamos", PerfilCaso.COMPRADOR, "C16", "reclamo")
_rutas("/rifador/soporte", PerfilCaso.RIFADOR, "R18", "caso de soporte")
