"""Rutas de acceso: códigos de un solo uso, sesiones y datos del usuario (C5, R2, A1)."""

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core import cookie_sesion
from app.core.db import obtener_db
from app.core.limites import direccion, limitar
from app.modulos.acceso import panel, rutas_panel, servicio
from app.modulos.acceso.dependencias import idioma_pedido, token_actual, usuario_actual
from app.modulos.acceso.esquemas import (
    CodigoEnviado,
    DatosComprador,
    IngresoPanel,
    SegundoFactor,
    SegundoFactorEnviado,
    SesionAbierta,
    SesionPanel,
    SolicitudCodigo,
    SolicitudIngreso,
    UsuarioPublico,
)
from app.modulos.acceso.modelos import Usuario

router = APIRouter(tags=["Acceso"])
router.include_router(rutas_panel.router)


@router.post(
    "/acceso/codigos",
    response_model=CodigoEnviado,
    status_code=201,
    summary="Enviar un código de un solo uso al correo o al celular (C5, R2, A1)",
    dependencies=[Depends(limitar("codigos"))],
)
def enviar_codigo(cuerpo: SolicitudCodigo, request: Request, db: Session = Depends(obtener_db)) -> CodigoEnviado:
    return CodigoEnviado(**servicio.solicitar_codigo(db, cuerpo.canal, cuerpo.destino, direccion(request)))


@router.post(
    "/acceso/sesiones",
    response_model=SesionAbierta,
    status_code=201,
    summary="Ingresar o crear la cuenta con el código recibido",
)
def ingresar(
    cuerpo: SolicitudIngreso, request: Request, response: Response, db: Session = Depends(obtener_db)
) -> SesionAbierta:
    token, usuario, es_nuevo = servicio.ingresar(
        db, cuerpo.canal, cuerpo.destino, cuerpo.codigo, cuerpo.app, direccion(request)
    )
    if web := cookie_sesion.app_de(request):
        cookie_sesion.poner(response, request, web, token)
        token = ""  # a la página no le llega: la guarda el navegador
    return SesionAbierta(token=token, es_nuevo=es_nuevo, usuario=UsuarioPublico.de(usuario))


@router.delete("/acceso/sesiones/actual", status_code=204, summary="Cerrar la sesión")
def cerrar(
    request: Request,
    token: str | None = Depends(token_actual),
    _: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Response:
    if token:
        servicio.cerrar_sesion(db, token)
    respuesta = Response(status_code=204)
    if web := cookie_sesion.app_de(request):
        cookie_sesion.quitar(respuesta, web)
    return respuesta


@router.get("/usuarios/yo", response_model=UsuarioPublico, summary="Mis datos")
def yo(usuario: Usuario = Depends(usuario_actual)) -> UsuarioPublico:
    return UsuarioPublico.de(usuario)


@router.put(
    "/usuarios/yo/datos",
    response_model=UsuarioPublico,
    summary="Completar nombre, documento y mayoría de edad (C5 paso 3)",
)
def completar_datos(
    cuerpo: DatosComprador,
    usuario: Usuario = Depends(usuario_actual),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> UsuarioPublico:
    return UsuarioPublico.de(servicio.completar_datos(db, usuario, cuerpo.model_dump(), idioma))


@router.post(
    "/acceso/panel/ingreso",
    response_model=SegundoFactorEnviado,
    status_code=201,
    summary="Ingreso al panel, paso 1: usuario y contraseña; envía el código del segundo factor (A1)",
    dependencies=[Depends(limitar("panel_ingreso"))],
)
def ingreso_panel(cuerpo: IngresoPanel, request: Request, db: Session = Depends(obtener_db)) -> SegundoFactorEnviado:
    return SegundoFactorEnviado(
        **panel.ingresar_con_contrasena(db, cuerpo.usuario, cuerpo.contrasena, direccion(request))
    )


@router.post(
    "/acceso/panel/segundo-factor",
    response_model=SesionPanel,
    status_code=201,
    summary="Ingreso al panel, paso 2: código del segundo factor; abre la sesión del panel (A1)",
    dependencies=[Depends(limitar("panel_ingreso"))],
)
def segundo_factor(cuerpo: SegundoFactor, db: Session = Depends(obtener_db)) -> SesionPanel:
    token, usuario, expira = panel.confirmar_segundo_factor(db, cuerpo.intento, cuerpo.codigo)
    return SesionPanel(token=token, expira_inactividad=expira, usuario=UsuarioPublico.de(usuario))
