"""Rutas de C16 · Cuenta y soporte (datos sueltos, contacto con código, notificaciones, dispositivos y
eliminar la cuenta). Router propio: el integrador lo incluye en `main.py`.

No cambian `GET /usuarios/yo` ni `UsuarioPublico` (son de acceso); estas rutas responden `CuentaSalida`, con
los datos nuevos de la segunda ronda.
"""

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.limites import limitar
from app.modulos.acceso import cuenta
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.esquemas import CodigoEnviado
from app.modulos.acceso.modelos import Usuario

router = APIRouter(tags=["Cuenta"])


# ---- Esquemas -----------------------------------------------------------------------------------------


class Preferencias(BaseModel):
    """C16 · Notificaciones. `resultados` y `premios` van siempre activas («Siempre te avisamos si ganas o no»).
    Los avisos de pagos y de seguridad no salen aquí: siempre llegan."""

    sorteos: bool = Field(description="Recordatorio el día del sorteo")
    resultados: bool = Field(description="Resultados de mis sorteos (fija: siempre activa)")
    novedades_rifas: bool = Field(description="Rifas nuevas según tus intereses")
    mensajes: bool = Field(description="Mensajes nuevos")
    premios: bool = Field(True, description="Premios y entregas (fija: siempre activa)")
    seguidos: bool = Field(False, description="Rifas nuevas de quienes sigo")
    correo: bool = Field(False, description="Recibir también por correo las rifas nuevas")
    preguntas: bool = Field(True, description="Quien rifa: preguntas en sus rifas")
    revisiones: bool = Field(True, description="Quien rifa: respuestas de las revisiones")
    sorteo_entrega: bool = Field(True, description="Quien rifa: sorteo y entrega")
    resumen_ventas: bool = Field(False, description="Quien rifa: resumen de ventas, cada día a las 20:00")
    fijas: list[str] = Field(description="Las que no se pueden apagar")


class PreferenciasEntrada(BaseModel):
    """Lo que no llega no cambia."""

    sorteos: bool | None = None
    resultados: bool | None = None
    novedades_rifas: bool | None = None
    mensajes: bool | None = None
    premios: bool | None = None
    seguidos: bool | None = None
    correo: bool | None = None
    preguntas: bool | None = None
    revisiones: bool | None = None
    sorteo_entrega: bool | None = None
    resumen_ventas: bool | None = None


class CuentaSalida(BaseModel):
    """Lo que el comprador ve de su cuenta en C16. El documento sale enmascarado, nunca completo."""

    id: str
    codigo: str
    correo: str | None
    celular: str | None = Field(description="Confirmado con un código: el único con el que se ingresa")
    celular_por_confirmar: str | None = Field(
        default=None,
        description="El que escribió en su registro y aún no confirma. Se confirma con el cambio de contacto (C16)",
    )
    alias: str | None
    nombres: str | None
    apellidos: str | None
    nombre_publico: str
    tipo_documento: str | None
    documento: str | None = Field(description="«terminada en 4821»")
    roles: list[str]
    datos_completos: bool
    ciudad: str | None
    intereses: list[str] = Field(description="Códigos de categoría o de grupo de /categorias/catalogo")
    preferencias: Preferencias
    mayor_de_edad_declarado_en: datetime | None
    mayor_de_edad: bool
    puede_cambiar_nombre: bool = Field(description="false si ya tiene boletos emitidos (el boleto es nominativo)")
    documento_texto: str | None
    creado_en: datetime | None
    idioma: str | None = Field(description="es, en o pt. null: el del teléfono o navegador")
    pais: str = Field(description="Donde compra o rifa. No depende del idioma")


class CambiosCuenta(BaseModel):
    """PATCH: solo cambia lo que llega. `alias` o `ciudad` en null los borran."""

    alias: str | None = Field(default=None, max_length=40)
    nombres: str | None = Field(default=None, max_length=80)
    apellidos: str | None = Field(default=None, max_length=80)
    ciudad: str | None = Field(default=None, max_length=80)
    intereses: list[str] | None = Field(default=None, max_length=20)
    idioma: str | None = Field(default=None, max_length=8, description="es, en o pt; null quita la preferencia")
    pais: str | None = Field(default=None, max_length=2, description="Uno activo de `GET /paises`")


class SolicitudContacto(BaseModel):
    canal: Literal["correo", "celular"]
    destino: str = Field(min_length=3, max_length=254, examples=["laura.nuevo@ejemplo.com"])


class ConfirmacionContacto(SolicitudContacto):
    codigo: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class DispositivoEntrada(BaseModel):
    token: str = Field(min_length=8, max_length=1600, description="Con «web»: ver GET /avisos/navegador")
    plataforma: Literal["ios", "android", "web"]


class DispositivoSalida(BaseModel):
    token: str
    plataforma: str
    registrado_en: datetime | None
    ultimo_uso: datetime | None


class CuentaEliminada(BaseModel):
    eliminada: bool
    eliminado_en: datetime
    texto: str
    boletos_conservan_titular: bool = Field(description="Los boletos emitidos conservan la copia nominativa")


# ---- Rutas --------------------------------------------------------------------------------------------


@router.get("/usuarios/yo/cuenta", response_model=CuentaSalida, summary="Mi cuenta: datos, ciudad, intereses (C16)")
def ver_cuenta(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return cuenta.cuenta(db, usuario)


@router.patch(
    "/usuarios/yo",
    response_model=CuentaSalida,
    summary="Cambiar datos sueltos: alias, nombres, apellidos, ciudad, intereses, idioma y país (C16, C18)",
)
def actualizar_cuenta(
    cuerpo: CambiosCuenta, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return cuenta.actualizar(db, usuario, cuerpo.model_dump(exclude_unset=True))


@router.post(
    "/usuarios/yo/contacto",
    response_model=CodigoEnviado,
    status_code=201,
    summary="Cambiar correo o celular, paso 1: enviar un código al dato NUEVO (C16)",
    dependencies=[Depends(limitar("codigos"))],
)
def pedir_cambio_contacto(
    cuerpo: SolicitudContacto, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> CodigoEnviado:
    return CodigoEnviado(**cuenta.pedir_cambio_contacto(db, usuario, cuerpo.canal, cuerpo.destino))


@router.post(
    "/usuarios/yo/contacto/confirmacion",
    response_model=CuentaSalida,
    summary="Cambiar correo o celular, paso 2: confirmar con el código recibido (C16)",
)
def confirmar_cambio_contacto(
    cuerpo: ConfirmacionContacto, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return cuenta.confirmar_cambio_contacto(db, usuario, cuerpo.canal, cuerpo.destino, cuerpo.codigo)


@router.get("/usuarios/yo/notificaciones", response_model=Preferencias, summary="Mis notificaciones (C16)")
def ver_notificaciones(usuario: Usuario = Depends(usuario_actual)) -> dict[str, Any]:
    return cuenta.preferencias(usuario)


@router.put("/usuarios/yo/notificaciones", response_model=Preferencias, summary="Guardar mis notificaciones (C16)")
def guardar_notificaciones(
    cuerpo: PreferenciasEntrada, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return cuenta.guardar_preferencias(db, usuario, cuerpo.model_dump())


@router.post(
    "/usuarios/yo/dispositivos",
    response_model=DispositivoSalida,
    status_code=201,
    summary="Registrar el token de notificaciones push de este teléfono o navegador",
)
def registrar_dispositivo(
    cuerpo: DispositivoEntrada, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return cuenta.registrar_dispositivo(db, usuario, cuerpo.token, cuerpo.plataforma)


@router.delete(
    "/usuarios/yo/dispositivos/{token}",
    status_code=204,
    summary="Quitar el token de push (al cerrar sesión en el teléfono)",
)
def quitar_dispositivo(
    token: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> Response:
    cuenta.quitar_dispositivo(db, usuario, token)
    return Response(status_code=204)


@router.delete(
    "/usuarios/yo",
    response_model=CuentaEliminada,
    summary="Eliminar mi cuenta (C16). 409 CUENTA_CON_BOLETOS si tienes boletos por sortear o reservas activas",
)
def eliminar_cuenta(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return cuenta.eliminar(db, usuario)
