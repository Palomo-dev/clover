"""Rutas de identidad: revisar un lado de la cédula apenas se toma la foto, y la prueba de vida paso a paso."""

import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.limites import limitar
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.identidad import lados, vida

router = APIRouter(prefix="/identidad", tags=["Identidad"])

PasoVida = Literal["frente", "izquierda", "derecha", "cerca"]


class LadoEntrada(BaseModel):
    archivo: str = Field(max_length=40, description="Referencia ARC-… (documento_registro o identidad)")
    lado: Literal["frente", "respaldo"]


class LadoSalida(BaseModel):
    archivo: str
    lado: Literal["frente", "respaldo"]
    sirve: bool = Field(description="Siempre true: si no sirve, responde 422 DOCUMENTO_NO_SIRVE y borra la foto")


class AvanceSalida(BaseModel):
    """Referencias de lo que ya sirvió y falta enviar; null en lo que hay que tomar."""

    frente: str | None
    respaldo: str | None
    selfie: str | None = Field(description="Solo mientras se pueda usar: una hora desde que se terminó la prueba")


class PruebaEntrada(BaseModel):
    biometria_autorizada: bool = Field(description="La persona autorizó comparar su rostro con la cédula")


class PasoEntrada(BaseModel):
    paso: PasoVida
    archivo: str = Field(max_length=40, description="Referencia ARC-… con proposito=identidad, sin espejo")


class PruebaSalida(BaseModel):
    id: uuid.UUID
    estado: Literal["abierta", "completa", "fallida", "vencida"]
    pasos: list[PasoVida] = Field(description="En el orden en que hay que hacerlos; cambia cada vez")
    hechos: int
    siguiente: PasoVida | None
    selfie_ref: str | None = Field(description="Al completar: la que se manda como selfie en la verificación")
    vence_en: datetime


@router.post(
    "/documento/lado",
    response_model=LadoSalida,
    summary="¿Sirve esta foto de la cédula? Se revisa apenas se toma; si no sirve, dice por qué",
    dependencies=[Depends(limitar("documento", 20))],
)
def revisar_lado(
    cuerpo: LadoEntrada, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return lados.revisar(db, usuario, cuerpo.archivo, cuerpo.lado)


@router.get(
    "/avance",
    response_model=AvanceSalida,
    summary="Lo que ya sirvió de tu verificación y falta enviar, para seguir donde ibas",
)
def avance(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, str | None]:
    return lados.avance(db, usuario)


@router.post(
    "/rostro",
    status_code=201,
    response_model=PruebaSalida,
    summary="Empezar la prueba de vida: devuelve los pasos en un orden al azar",
    dependencies=[Depends(limitar("rostro", 10))],
)
def empezar(
    cuerpo: PruebaEntrada, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return vida.empezar(db, usuario, cuerpo.biometria_autorizada)


@router.post(
    "/rostro/{prueba_id}/pasos",
    response_model=PruebaSalida,
    summary="Mandar la foto de un paso; si no se ve lo que se pidió, 422 ROSTRO_NO_SIRVE con el motivo",
    dependencies=[Depends(limitar("rostro_pasos", 60))],
)
def dar_paso(
    prueba_id: uuid.UUID,
    cuerpo: PasoEntrada,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return vida.dar_paso(db, usuario, prueba_id, cuerpo.paso, cuerpo.archivo)
