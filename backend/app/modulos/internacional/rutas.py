"""Rutas de idiomas, países y textos legales."""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.db import obtener_db
from app.core.idiomas import IDIOMAS, nombre
from app.core.limites import limitar
from app.modulos.acceso.dependencias import idioma_pedido, requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.internacional import carga, servicio, textos
from app.modulos.internacional.modelos import AceptacionLegal, Pais, TextoLegal

router = APIRouter()

Clave = Literal["terminos", "terminos-rifadores", "politica-datos"]
Idioma = Literal["es", "en", "pt"]
REVISION = {"por_revisar": "Por revisar por abogado", "revisado": "Revisado por abogado"}


class IdiomaSalida(BaseModel):
    codigo: str = Field(examples=["pt"])
    nombre: str = Field(description="En su propio idioma: «Português»")


class PaisSalida(BaseModel):
    codigo: str = Field(description="ISO de 2 letras", examples=["CO"])
    nombre: str
    activo: bool = Field(description="false: todavía no se puede elegir")
    moneda: str = Field(description="ISO de 3 letras", examples=["COP"])
    moneda_simbolo: str
    moneda_decimales: int
    zona_horaria: str
    indicativo: str = Field(examples=["+57"])
    idioma_legal: str = Field(description="El idioma en que valen los textos legales y el reglamento")
    linea_ayuda: str = Field(description="Línea pública de salud mental de ese país", examples=["106"])


class PaisPanel(PaisSalida):
    """Solo para el panel: en público, nombrar a la autoridad sugiere que respalda las rifas «Verificada por Clover»."""

    autoridad: str | None = Field(description="Quien vigila las rifas en ese país. null: sin definir")
    interesados: int = Field(description="Cuántas personas pidieron «Avísame cuando abran»")


class AvisosDePaises(BaseModel):
    paises: list[str] = Field(description="Los países que pidió, por código ISO", examples=[["BR", "MX"]])


class Punto(BaseModel):
    titulo: str
    texto: str


class TextoLegalSalida(BaseModel):
    clave: str
    pais: str
    idioma: str = Field(description="En el que viene. Si no hay traducción, es el del país")
    version: str = Field(examples=["2026-12-01"])
    vigente_desde: date
    titulo: str
    corto: list[Punto] = Field(description="«Lo importante, en corto»")
    puntos: list[Punto]
    vale: bool = Field(description="false: es una traducción para leer; vale la del `idioma_legal` del país")
    aviso: str | None = Field(description="Para mostrar arriba de una traducción")
    revision: Literal["por_revisar", "revisado"]
    revision_texto: str = Field(description="«Por revisar por abogado»")
    huella: str = Field(description="SHA-256 del texto exacto")


class PuntoCarga(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    texto: str = Field(min_length=1, max_length=8000)


class CargarTexto(BaseModel):
    clave: Clave
    idioma: Idioma
    titulo: str = Field(min_length=3, max_length=120)
    corto: list[PuntoCarga] = Field(min_length=1, max_length=12, description="«Lo importante, en corto»")
    puntos: list[PuntoCarga] = Field(min_length=1, max_length=80)
    vigente_desde: date | None = Field(
        default=None, description="Sin ella, hoy. Una traducción lleva la del texto que vale"
    )


class RevisarTexto(BaseModel):
    """Quién lo revisó. No se muestra a la gente."""

    revisado_por_abogado: str = Field(min_length=3, max_length=120)
    tarjeta_profesional: str = Field(min_length=3, max_length=40, description="O su equivalente en ese país")


class TextoPanel(BaseModel):
    id: uuid.UUID
    clave: Clave
    nombre: str = Field(examples=["Términos y condiciones"])
    idioma: Idioma
    vale: bool = Field(description="false: es una traducción para leer")
    version: str
    vigente_desde: date
    titulo: str
    corto: list[Punto]
    puntos: list[Punto]
    revision: Literal["por_revisar", "revisado"]
    publicado: bool = Field(description="false: espera que otra persona anote la revisión")
    abogado: str | None
    puedo_revisar: bool = Field(description="false si lo cargaste tú, ya está publicado o es un texto de base")
    huella: str


class AceptacionSalida(BaseModel):
    clave: str
    version: str
    idioma: str
    pais: str
    huella: str
    aceptado_en: datetime


class PendienteSalida(BaseModel):
    clave: str
    titulo: str
    version: str


class MisTextosLegales(BaseModel):
    aceptados: list[AceptacionSalida]
    pendientes: list[PendienteSalida] = Field(description="Versiones vigentes que esta persona no ha aceptado")


class AceptarTexto(BaseModel):
    clave: Clave
    version: str = Field(max_length=20, description="La que leyó: si ya hay otra, responde 409")
    idioma: Idioma | None = Field(default=None, description="En el que la leyó. Sin él, el de la petición")


def _texto(db: Session, t: TextoLegal, idioma: str) -> TextoLegalSalida:
    from app.documentos.legales_traducidos import AVISO

    pais = db.get(Pais, t.pais)
    assert pais is not None
    vale = t.idioma == pais.idioma_legal
    return TextoLegalSalida(
        clave=t.clave,
        pais=t.pais,
        idioma=t.idioma,
        version=t.version,
        vigente_desde=t.vigente_desde,
        titulo=t.titulo,
        corto=[Punto(titulo=a, texto=b) for a, b in t.contenido["corto"]],
        puntos=[Punto(titulo=a, texto=b) for a, b in t.contenido["puntos"]],
        vale=vale,
        aviso=None if vale else AVISO.get(t.idioma),
        revision=t.revision,  # type: ignore[arg-type]
        revision_texto=nombre(REVISION[t.revision], idioma),
        huella=t.huella,
    )


def _aceptacion(a: AceptacionLegal) -> AceptacionSalida:
    return AceptacionSalida(
        clave=a.clave,
        version=a.version,
        idioma=a.idioma,
        pais=a.pais,
        huella=a.huella,
        aceptado_en=a.aceptado_en.astimezone(reloj.ZONA_NEGOCIO),
    )


def _pais(db: Session, p: Pais, idioma: str) -> dict[str, Any]:
    from app.modulos.juego_responsable.comun import parametro

    campos = [c for c in PaisSalida.model_fields if c not in ("nombre", "linea_ayuda")]
    return {
        "nombre": nombre(p.nombre, idioma),
        "linea_ayuda": str(parametro(db, "juego_linea_ayuda", p.codigo)),
        **{c: getattr(p, c) for c in campos},
    }


@router.get("/idiomas", response_model=list[IdiomaSalida], tags=["Plataforma"], summary="Idiomas de Clover")
def idiomas() -> list[IdiomaSalida]:
    return [IdiomaSalida(codigo=c, nombre=n) for c, n in IDIOMAS.items()]


@router.get(
    "/paises",
    response_model=list[PaisSalida],
    tags=["Plataforma"],
    summary="Países con su moneda y su hora, y si están activos",
)
def paises(idioma: str = Depends(idioma_pedido), db: Session = Depends(obtener_db)) -> list[PaisSalida]:
    return [PaisSalida(**_pais(db, p, idioma)) for p in servicio.paises(db)]


@router.get(
    "/admin/configuracion/paises",
    response_model=list[PaisPanel],
    tags=["Panel · Configuración"],
    summary="Países, con la autoridad que vigila las rifas en cada uno (A11)",
)
def paises_panel(
    _: Usuario = Depends(requiere_permiso("configuracion.ver", lectura=True)),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> list[PaisPanel]:
    cuantos = servicio.interesados(db)
    return [
        PaisPanel(**_pais(db, p, idioma), autoridad=p.autoridad, interesados=cuantos.get(p.codigo, 0))
        for p in servicio.paises(db)
    ]


def _texto_panel(db: Session, t: TextoLegal, lector: Usuario) -> TextoPanel:
    campos = (
        "id",
        "clave",
        "idioma",
        "version",
        "vigente_desde",
        "titulo",
        "revision",
        "publicado",
        "abogado",
        "huella",
    )
    return TextoPanel(
        **{c: getattr(t, c) for c in campos},
        nombre=carga.NOMBRES[t.clave],
        vale=t.idioma == servicio.pais(db, t.pais).idioma_legal,
        corto=[Punto(titulo=a, texto=b) for a, b in t.contenido["corto"]],
        puntos=[Punto(titulo=a, texto=b) for a, b in t.contenido["puntos"]],
        puedo_revisar=not t.publicado and t.cargado_por is not None and t.cargado_por != lector.id,
    )


_cambiar = requiere_permiso("configuracion.proponer", "configuracion.editar")


@router.get(
    "/admin/configuracion/paises/{codigo}/textos",
    response_model=list[TextoPanel],
    tags=["Panel · Configuración"],
    summary="Los textos legales de un país, con los que esperan revisión (A11)",
)
def textos_de_pais(
    codigo: str,
    lector: Usuario = Depends(requiere_permiso("configuracion.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> list[TextoPanel]:
    return [_texto_panel(db, t, lector) for t in carga.listar(db, codigo)]


@router.post(
    "/admin/configuracion/paises/{codigo}/textos",
    response_model=TextoPanel,
    status_code=201,
    tags=["Panel · Configuración"],
    summary="Cargar un texto legal. Nadie lo ve hasta que otra persona anota la revisión",
)
def cargar_texto(
    codigo: str, cuerpo: CargarTexto, actor: Usuario = Depends(_cambiar), db: Session = Depends(obtener_db)
) -> TextoPanel:
    return _texto_panel(db, carga.cargar(db, actor, codigo, cuerpo.model_dump()), actor)


@router.post(
    "/admin/configuracion/paises/{codigo}/textos/{texto_id}/revision",
    response_model=TextoPanel,
    tags=["Panel · Configuración"],
    summary="Anotar quién revisó el texto y publicarlo. Lo hace otra persona (idempotente)",
)
def revisar_texto(
    codigo: str,
    texto_id: uuid.UUID,
    cuerpo: RevisarTexto,
    actor: Usuario = Depends(_cambiar),
    db: Session = Depends(obtener_db),
) -> TextoPanel:
    t = carga.revisar(db, actor, codigo, texto_id, cuerpo.revisado_por_abogado, cuerpo.tarjeta_profesional)
    return _texto_panel(db, t, actor)


@router.get(
    "/usuarios/yo/avisos-de-paises",
    response_model=AvisosDePaises,
    tags=["Cuenta"],
    summary="En qué países pedí «Avísame cuando abran»",
)
def mis_avisos_de_paises(
    usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> AvisosDePaises:
    return AvisosDePaises(paises=servicio.avisos_de(db, usuario.id))


@router.put(
    "/usuarios/yo/avisos-de-paises/{codigo}",
    response_model=AvisosDePaises,
    tags=["Cuenta"],
    summary="«Avísame cuando abran» en un país (idempotente)",
)
def pedir_aviso_de_pais(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> AvisosDePaises:
    servicio.pedir_aviso(db, usuario.id, codigo)
    return AvisosDePaises(paises=servicio.avisos_de(db, usuario.id))


@router.delete(
    "/usuarios/yo/avisos-de-paises/{codigo}",
    response_model=AvisosDePaises,
    tags=["Cuenta"],
    summary="Ya no quiero ese aviso (idempotente)",
)
def quitar_aviso_de_pais(
    codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> AvisosDePaises:
    servicio.quitar_aviso(db, usuario.id, codigo)
    return AvisosDePaises(paises=servicio.avisos_de(db, usuario.id))


@router.get(
    "/textos-legales/{clave}",
    response_model=TextoLegalSalida,
    tags=["Plataforma"],
    summary="Términos, términos de rifadores o política de datos, en el idioma pedido (C16)",
    dependencies=[Depends(limitar("textos_legales"))],
)
def texto_legal(
    clave: Clave,
    pais: str = Query("CO", min_length=2, max_length=2),
    idioma: Idioma | None = Query(None, description="Sin él, el de la petición"),
    version: str | None = Query(None, max_length=20, description="Una versión anterior. Sin ella, la vigente"),
    pedido: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> TextoLegalSalida:
    quiere = idioma or pedido
    return _texto(db, textos.vigente(db, clave, quiere, pais, version), quiere)


@router.get(
    "/usuarios/yo/textos-legales",
    response_model=MisTextosLegales,
    tags=["Cuenta"],
    summary="Qué versión de cada texto legal acepté, cuándo y cuál me falta (C16)",
)
def mis_textos(
    usuario: Usuario = Depends(usuario_actual),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> MisTextosLegales:
    return MisTextosLegales(
        aceptados=[_aceptacion(a) for a in textos.aceptaciones(db, usuario.id)],
        pendientes=[
            PendienteSalida(clave=t.clave, titulo=t.titulo, version=t.version)
            for t in textos.pendientes(db, usuario, idioma)
        ],
    )


@router.post(
    "/usuarios/yo/textos-legales",
    response_model=AceptacionSalida,
    status_code=201,
    tags=["Cuenta"],
    summary="Aceptar la versión vigente de un texto legal",
)
def aceptar_texto(
    cuerpo: AceptarTexto,
    usuario: Usuario = Depends(usuario_actual),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> AceptacionSalida:
    return _aceptacion(textos.aceptar_version(db, usuario, cuerpo.clave, cuerpo.version, cuerpo.idioma or idioma))
