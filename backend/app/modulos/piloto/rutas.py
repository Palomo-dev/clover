"""Rutas del piloto: autorización de datos (pública y de la cuenta) e invitados y envíos (panel)."""

from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.limites import limitar
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.piloto import servicio, textos

router = APIRouter()

CanalConsentimiento = Literal["web_compradores", "web_rifadores", "movil_compradores", "movil_rifadores", "panel"]


class Consentimiento(BaseModel):
    version: str
    titulo: str
    texto: str
    pendiente_de_abogado: bool = Field(description="true mientras el texto sea el borrador provisional")


class AceptarConsentimiento(BaseModel):
    correo: str = Field(max_length=254)
    version: str = Field(max_length=40)
    canal: CanalConsentimiento


class ConsentimientoRegistrado(BaseModel):
    registrado: bool
    version: str


class ConsentimientoDeCuenta(BaseModel):
    version: str
    canal: str
    aceptado_en: datetime
    retirado_en: datetime | None
    vigente: bool


class Retiro(BaseModel):
    retirados: int
    mensaje: str


class NuevoInvitado(BaseModel):
    contacto: str = Field(max_length=254, description="Correo, o celular de 10 cifras")
    nota: str | None = Field(default=None, max_length=160)


class Invitado(BaseModel):
    contacto: str = Field(description="Correo o celular con indicativo: +573000000000")
    nota: str | None
    invitado_en: datetime
    retirado_en: datetime | None
    tiene_cuenta: bool
    consentimiento_vigente: bool


class ResumenEnvios(BaseModel):
    dia: date
    tope_diario: int
    enviados_hoy: int
    omitidos_hoy: int
    fallidos_hoy: int
    pendientes: int
    notificador: str


# ---- público y cuenta ----------------------------------------------------------------------------------------------


@router.get(
    "/piloto/consentimiento",
    response_model=Consentimiento,
    tags=["Piloto"],
    summary="Texto vigente de la autorización de datos (borrador pendiente de abogado)",
)
def ver_consentimiento() -> Consentimiento:
    return Consentimiento(**textos.consentimiento())


@router.post(
    "/piloto/consentimientos",
    response_model=ConsentimientoRegistrado,
    status_code=202,
    tags=["Piloto"],
    dependencies=[Depends(limitar("piloto_consentimiento"))],
    summary="Aceptar la autorización antes de pedir el código (misma respuesta para cualquier correo)",
)
def aceptar_consentimiento(
    cuerpo: AceptarConsentimiento, db: Session = Depends(obtener_db)
) -> ConsentimientoRegistrado:
    servicio.consentir(db, cuerpo.correo, cuerpo.version, cuerpo.canal)
    db.commit()
    return ConsentimientoRegistrado(registrado=True, version=textos.VERSION_CONSENTIMIENTO)


@router.get(
    "/cuenta/consentimientos",
    response_model=list[ConsentimientoDeCuenta],
    tags=["Piloto"],
    summary="Qué autorizaciones de datos diste, cuándo y por qué canal",
)
def mis_consentimientos(
    usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> list[ConsentimientoDeCuenta]:
    if not usuario.correo:
        return []
    return [
        ConsentimientoDeCuenta(**servicio.a_salida_consentimiento(c))
        for c in servicio.consentimientos_de(db, usuario.correo)
    ]


@router.post(
    "/cuenta/consentimientos/retiro",
    response_model=Retiro,
    tags=["Piloto"],
    summary="Retirar la autorización: no recibes más correos y se cierran tus sesiones",
)
def retirar_mi_consentimiento(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Retiro:
    n = servicio.retirar_consentimiento(db, usuario)
    db.commit()
    return Retiro(
        retirados=n,
        mensaje=(
            "Retiraste tu autorización. No te enviaremos más correos y cerramos tus sesiones."
            if n
            else "No tenías autorizaciones vigentes."
        ),
    )


# ---- panel -----------------------------------------------------------------------------------------------------


@router.get(
    "/admin/piloto/invitados",
    response_model=list[Invitado],
    tags=["Piloto"],
    summary="Lista de invitados del piloto cerrado",
)
def listar_invitados(
    retirados: bool = Query(False, description="true: incluye a quienes se retiró"),
    _: Usuario = Depends(requiere_permiso("piloto.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> list[Invitado]:
    return [Invitado(**servicio.a_salida_invitado(db, i)) for i in servicio.listar_invitados(db, retirados)]


@router.post(
    "/admin/piloto/invitados",
    response_model=Invitado,
    status_code=201,
    tags=["Piloto"],
    summary="Invitar un correo o un celular al piloto (queda en la bitácora)",
)
def invitar(
    cuerpo: NuevoInvitado,
    actor: Usuario = Depends(requiere_permiso("piloto.invitar")),
    db: Session = Depends(obtener_db),
) -> Invitado:
    inv, _ = servicio.invitar(db, cuerpo.contacto, actor, cuerpo.nota)
    db.commit()
    return Invitado(**servicio.a_salida_invitado(db, inv))


class CorreoPedido(BaseModel):
    correo: str = Field(max_length=254)


class ContactoPedido(BaseModel):
    contacto: str = Field(max_length=254, description="Correo o celular")


# El contacto va en el cuerpo, nunca en la ruta: las rutas quedan en los registros del proxy y de la API.
@router.post(
    "/admin/piloto/invitados/retiro",
    response_model=Invitado,
    tags=["Piloto"],
    summary="Retirar a alguien del piloto: sin códigos ni avisos, y se cierran sus sesiones",
)
def retirar(
    cuerpo: ContactoPedido,
    actor: Usuario = Depends(requiere_permiso("piloto.invitar")),
    db: Session = Depends(obtener_db),
) -> Invitado:
    inv = servicio.retirar(db, cuerpo.contacto, actor)
    db.commit()
    return Invitado(**servicio.a_salida_invitado(db, inv))


@router.get(
    "/admin/piloto/envios",
    response_model=ResumenEnvios,
    tags=["Piloto"],
    summary="Correos de hoy frente al tope diario (sin destinos ni contenidos)",
)
def resumen_envios(
    _: Usuario = Depends(requiere_permiso("piloto.ver", lectura=True)), db: Session = Depends(obtener_db)
) -> ResumenEnvios:
    return ResumenEnvios(**servicio.resumen_envios(db))


@router.post(
    "/admin/piloto/consentimientos/consulta",
    response_model=list[ConsentimientoDeCuenta],
    tags=["Piloto"],
    summary="Autorizaciones de datos de un correo (para atender una consulta del titular)",
)
def consentimientos_de(
    cuerpo: CorreoPedido,
    _: Usuario = Depends(requiere_permiso("piloto.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> list[ConsentimientoDeCuenta]:
    c = servicio.normalizar_correo(cuerpo.correo)
    return [ConsentimientoDeCuenta(**servicio.a_salida_consentimiento(x)) for x in servicio.consentimientos_de(db, c)]
