"""Rutas del registro del jugador (C5 extendido) y del catálogo de municipios DIVIPOLA."""

from datetime import date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.limites import limitar
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.jugadores import municipios, servicio

router = APIRouter()
PUBLICO = ["Municipios"]
CUENTA = ["Comprador · registro del jugador"]


class MunicipioSalida(BaseModel):
    codigo: str = Field(description="Código DIVIPOLA del DANE (5 dígitos)", examples=["05001"])
    nombre: str
    departamento_codigo: str
    departamento: str
    tipo: str = Field(description="Municipio, Área no municipalizada o Isla")
    latitud: float = Field(description="Cabecera municipal")
    longitud: float


class DepartamentoSalida(BaseModel):
    codigo: str
    nombre: str
    municipios: int


class UbicacionSalida(BaseModel):
    municipio: MunicipioSalida | None
    metodo: str = Field(description="limite_oficial | cabecera_mas_cercana | fuera_de_cobertura | sin_datos")
    en_colombia: bool | None = Field(description="null = no se puede asegurar con el método aproximado")
    distancia_km: float | None = Field(description="Distancia a la cabecera (método aproximado)")
    aproximado: bool


@router.get("/municipios", response_model=Pagina[MunicipioSalida], tags=PUBLICO, summary="Buscar municipios (DANE)")
def buscar_municipios(
    q: str | None = Query(None, max_length=80, description="Nombre o parte (sin importar tildes) o código"),
    departamento: str | None = Query(None, pattern=r"^\d{2}$", description="Código DANE del departamento"),
    pag: Paginacion = Depends(paginacion),
    db: Session = Depends(obtener_db),
) -> Pagina[MunicipioSalida]:
    filas, total = municipios.buscar(db, q, departamento, pag.desde, pag.por_pagina)
    return pag.armar([MunicipioSalida(**municipios.a_salida(m)) for m in filas], total)


@router.get(
    "/municipios/departamentos", response_model=list[DepartamentoSalida], tags=PUBLICO, summary="Departamentos (DANE)"
)
def listar_departamentos(db: Session = Depends(obtener_db)) -> list[DepartamentoSalida]:
    return [DepartamentoSalida(**d) for d in municipios.departamentos(db)]


@router.get(
    "/municipios/ubicacion",
    response_model=UbicacionSalida,
    tags=PUBLICO,
    summary="Municipio y departamento de una latitud y longitud (sin servicios externos)",
)
def ubicar(
    latitud: float = Query(..., ge=-90, le=90),
    longitud: float = Query(..., ge=-180, le=180),
    db: Session = Depends(obtener_db),
) -> UbicacionSalida:
    return UbicacionSalida(**servicio.ubicar_publico(db, latitud, longitud))


@router.get(
    "/municipios/cercano",
    response_model=UbicacionSalida,
    tags=PUBLICO,
    summary="Municipio aproximado de la conexión, para ordenar las rifas sin preguntar",
)
def cercano(
    latitud: str = Header("", alias="CloudFront-Viewer-Latitude", include_in_schema=False),
    longitud: str = Header("", alias="CloudFront-Viewer-Longitude", include_in_schema=False),
    db: Session = Depends(obtener_db),
) -> UbicacionSalida:
    """Lo anota CloudFront a partir de la dirección de internet: sirve para mirar, nunca para dejar comprar. No se
    guarda. Sin ese dato, `municipio` es null."""
    return UbicacionSalida(**servicio.cercano_por_conexion(db, latitud, longitud))


@router.get("/municipios/{codigo}", response_model=MunicipioSalida, tags=PUBLICO, summary="Un municipio por código")
def municipio(codigo: str, db: Session = Depends(obtener_db)) -> MunicipioSalida:
    return MunicipioSalida(**municipios.a_salida(municipios.obtener(db, codigo)))


# ---- Registro del jugador ------------------------------------------------------------------------------------


class OrigenCampo(BaseModel):
    origen: Literal["documento", "confirmado", "manual"]
    fuente: str | None = Field(description="codigo_barras | zona_lectura_mecanica | texto_impreso | cuenta | propuesta")


class DatosJugadorSalida(BaseModel):
    tipo_documento: str | None = None
    numero_documento: str | None = Field(default=None, description="Solo los últimos 4 dígitos")
    primer_nombre: str | None = None
    segundo_nombre: str | None = None
    primer_apellido: str | None = None
    segundo_apellido: str | None = None
    genero: str | None = None
    fecha_nacimiento: date | None = None
    nacimiento_municipio: str | None = None
    nacimiento_municipio_nombre: str | None = None
    nacimiento_pais: str | None = None
    expedicion_fecha: date | None = None
    expedicion_municipio: str | None = None
    expedicion_municipio_nombre: str | None = None
    expedicion_pais: str | None = None
    vencimiento_documento: date | None = None
    correo: str | None = None
    celular: str | None = None
    municipio: str | None = None
    municipio_nombre: str | None = None
    direccion: str | None = Field(default=None, description="Dirección de residencia. Solo la ve la persona")
    expuesta_politicamente: bool | None = Field(default=None, description="null: no lo ha declarado")


class RegistroJugador(BaseModel):
    registrado: bool = Field(description="Todos los datos obligatorios están")
    datos: DatosJugadorSalida | None
    origenes: dict[str, OrigenCampo] = Field(description="Por campo: de dónde salió el valor")
    faltan: list[str]
    confirmado_en: datetime | None = Field(description="Última confirmación de la persona")
    vence_actualizacion: datetime | None = Field(description="Hasta cuándo vale (jugador_actualizacion_meses)")
    requiere_actualizacion: bool
    dias_para_actualizar: int | None
    correo_cuenta: str | None
    puede_comprar: bool


class FotosDocumento(BaseModel):
    archivos: list[str] = Field(
        min_length=1,
        max_length=2,
        description="Referencias ARC-… de POST /archivos con proposito=documento_registro (frente y, si hay, reverso)",
    )


class CampoLeidoSalida(BaseModel):
    campo: str
    valor: str | None
    confianza: int = Field(ge=0, le=100)
    fuente: Literal["codigo_barras", "zona_lectura_mecanica", "texto_impreso", "no_leido"]


class LecturaSalida(BaseModel):
    id: str = Field(description="Mándalo como lectura_id al guardar: así quedan marcados los datos leídos")
    lector: str
    campos: list[CampoLeidoSalida]
    se_borra_en: datetime = Field(description="Las fotos y lo leído se borran a esta hora o al confirmar")
    nota: str


class DatosJugadorEntrada(BaseModel):
    """Lo que la persona confirma. Todo lo que no venga se conserva como estaba."""

    tipo_documento: Literal["cc", "ce", "ppt", "pasaporte"] | None = None
    numero_documento: str | None = Field(default=None, max_length=20)
    primer_nombre: str | None = Field(default=None, max_length=60)
    segundo_nombre: str | None = Field(default=None, max_length=60)
    primer_apellido: str | None = Field(default=None, max_length=60)
    segundo_apellido: str | None = Field(default=None, max_length=60)
    genero: Literal["femenino", "masculino", "otro"] | None = None
    fecha_nacimiento: date | None = None
    nacimiento_municipio: str | None = Field(default=None, pattern=r"^\d{5}$", description="Código DANE")
    nacimiento_pais: str | None = Field(default=None, max_length=60, description="Solo si nació fuera de Colombia")
    expedicion_fecha: date | None = None
    expedicion_municipio: str | None = Field(default=None, pattern=r"^\d{5}$")
    expedicion_pais: str | None = Field(default=None, max_length=60)
    vencimiento_documento: date | None = Field(default=None, description="Cédula de extranjería y PPT")
    correo: str | None = Field(default=None, max_length=254, description="Por omisión, el de la cuenta")
    celular: str | None = Field(default=None, max_length=20)
    municipio: str | None = Field(default=None, pattern=r"^\d{5}$", description="Donde vive (código DANE)")
    direccion: str | None = Field(default=None, max_length=160, description="Dirección de residencia")
    expuesta_politicamente: bool | None = Field(
        default=None, description="La persona declara si es (o fue hace poco) expuesta políticamente"
    )
    lectura_id: str | None = Field(default=None, description="La de POST /cuenta/jugador/lecturas, si escaneó")
    confirmados: list[str] = Field(
        default_factory=list, description="Campos que Clover propuso y la persona aceptó (p. ej. «municipio»)"
    )


@router.get("/cuenta/jugador", response_model=RegistroJugador, tags=CUENTA, summary="Mi registro de jugador")
def ver(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> RegistroJugador:
    return RegistroJugador(**servicio.salida(db, usuario))


@router.post(
    "/cuenta/jugador/lecturas",
    response_model=LecturaSalida,
    status_code=201,
    tags=CUENTA,
    summary="Leer el documento: devuelve los campos con su confianza y fuente (no guarda nada como dato)",
    dependencies=[Depends(limitar("documento", 20))],
)
def leer(
    cuerpo: FotosDocumento, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> LecturaSalida:
    return LecturaSalida(**servicio.leer_documento(db, usuario, cuerpo.archivos))


@router.put("/cuenta/jugador", response_model=RegistroJugador, tags=CUENTA, summary="Guardar y confirmar mis datos")
def guardar(
    cuerpo: DatosJugadorEntrada, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> RegistroJugador:
    datos: dict[str, Any] = cuerpo.model_dump(exclude_unset=True)
    return RegistroJugador(**servicio.guardar(db, usuario, datos))


@router.post(
    "/cuenta/jugador/confirmacion",
    response_model=RegistroJugador,
    tags=CUENTA,
    summary="«Mis datos siguen iguales»: renueva la confirmación de los 12 meses",
)
def confirmar(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> RegistroJugador:
    return RegistroJugador(**servicio.confirmar_vigentes(db, usuario))
