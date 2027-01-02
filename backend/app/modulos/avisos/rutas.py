"""Centro de avisos (las dos apps), rebotes de correo que manda Amazon SES y liberar una dirección (panel)."""

import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.cuerpo import cuerpo_crudo
from app.core.db import obtener_db
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import navegador, rebotes, recordatorios, servicio, sns, sorteo_aleatorio

App = Literal["compradores", "rifadores"]
EN_QUE_APP = Query("compradores", description="Los de esa app, más los de la cuenta y el soporte")


class EnlaceAviso(BaseModel):
    pantalla: str = Field(description="Nombre estable de la pantalla (para las apps del celular)")
    ruta: str = Field(description="Ruta de la web de esa app, lista para usar")
    datos: dict[str, str] = Field(description="Códigos e ids que pide la pantalla: boleto, rifa, conversacion…")


class AvisoSalida(BaseModel):
    id: uuid.UUID
    tipo: str = Field(description="compra_aprobada, ganaste, resultado, mensaje, venta, revision_rifa…")
    icono: str = Field(
        description="boleto, regalo, corona, reloj, cadena, persona, campana, chat, video, plata, escudo o alerta"
    )
    titulo: str
    detalle: str
    enlace: EnlaceAviso | None
    leido: bool
    creado_en: datetime


class AvisosNoLeidos(BaseModel):
    no_leidos: int


class Recordatorio(BaseModel):
    rifa_codigo: str
    activo: bool
    fecha_sorteo: datetime | None
    avisa_en: datetime | None = Field(description="Cuándo sale el aviso; null si no está activo o ya salió")
    texto: str | None


class LlaveNavegador(BaseModel):
    llave: str | None = Field(
        description="`applicationServerKey` para `pushManager.subscribe`. null: las webs no reciben notificaciones"
    )


class CorreoBloqueado(BaseModel):
    correo: str = Field(min_length=5, max_length=254)


router = APIRouter(tags=["Avisos"])


@router.get(
    "/avisos/navegador",
    response_model=LlaveNavegador,
    summary="Con qué llave se suscribe el navegador a las notificaciones",
    description="La suscripción se guarda con `POST /usuarios/yo/dispositivos`, plataforma «web» y este token: el JSON "
    '`{"u": endpoint, "p": p256dh, "a": auth, "app": "compradores" | "rifadores"}` en base64url sin relleno.',
)
def llave_del_navegador() -> LlaveNavegador:
    return LlaveNavegador(llave=navegador.llave_publica())


@router.get("/avisos", response_model=Pagina[AvisoSalida], summary="Mis avisos, del más nuevo al más viejo")
def listar(
    app: App = EN_QUE_APP,
    solo_no_leidos: bool = False,
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Pagina[Any]:
    return servicio.listar(db, usuario, app, solo_no_leidos, pag)


@router.get("/avisos/no-leidos", response_model=AvisosNoLeidos, summary="Cuántos avisos no he leído")
def contar(
    app: App = EN_QUE_APP, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, int]:
    return {"no_leidos": servicio.no_leidos(db, usuario, app)}


@router.post("/avisos/lectura", response_model=AvisosNoLeidos, summary="Marcar todos mis avisos como leídos")
def leer_todos(
    app: App = EN_QUE_APP, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, int]:
    servicio.leer_todos(db, usuario, app)
    return {"no_leidos": 0}


@router.post("/avisos/{aviso_id}/lectura", response_model=AvisosNoLeidos, summary="Marcar un aviso como leído")
def leer(
    aviso_id: uuid.UUID,
    app: App = EN_QUE_APP,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, int]:
    servicio.leer(db, usuario, aviso_id)
    return {"no_leidos": servicio.no_leidos(db, usuario, app)}


@router.post(
    "/avisos/correo/ses",
    summary="Rebotes y quejas de correo (lo llama Amazon SNS, con su firma)",
    openapi_extra={"requestBody": {"content": {"text/plain": {"schema": {"type": "string"}}}, "required": True}},
)
def rebote_de_correo(cuerpo: bytes = Depends(cuerpo_crudo), db: Session = Depends(obtener_db)) -> dict[str, str]:
    return {"efecto": sns.recibir(db, cuerpo)}


@router.post(
    "/admin/avisos/correos-bloqueados/liberacion",
    status_code=204,
    summary="Volver a escribirle a un correo que rebotó o se quejó (A9)",
)
def liberar_correo(
    cuerpo: CorreoBloqueado,
    actor: Usuario = Depends(requiere_permiso("avisos.rebotes")),
    db: Session = Depends(obtener_db),
) -> None:
    rebotes.liberar(db, cuerpo.correo, actor)


# ---- «Recuérdame el sorteo» ---------------------------------------------------------------------------------------


@router.get("/rifas/{codigo}/recordatorio", response_model=Recordatorio, summary="¿Pedí que me recuerden el sorteo?")
def ver_recordatorio(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return recordatorios.ver(db, usuario, codigo)


@router.put(
    "/rifas/{codigo}/recordatorio",
    response_model=Recordatorio,
    summary="Recuérdame el sorteo: un aviso el día antes (idempotente)",
)
def activar_recordatorio(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return recordatorios.activar(db, usuario, codigo)


@router.delete(
    "/rifas/{codigo}/recordatorio", response_model=Recordatorio, summary="Ya no me lo recuerdes (idempotente)"
)
def quitar_recordatorio(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return recordatorios.quitar(db, usuario, codigo)


# ---- «Avisarme cuando esté» el sorteo con número al azar -----------------------------------------------------------


@router.put(
    "/rifador/avisos/sorteo-aleatorio",
    status_code=204,
    summary="Avisarme cuando se pueda sortear con número al azar (TR1c, idempotente)",
)
def pedir_aviso_sorteo_aleatorio(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> None:
    sorteo_aleatorio.pedir(db, usuario)
