"""Rutas del en vivo: la página que se comparte, el rifador y el panel."""

import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.limites import contar, direccion, limitar
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso, solo_rifador, usuario_actual, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.en_vivo import comun, control, multitud, servicio, vistas
from app.modulos.en_vivo.modelos import EnVivo
from app.modulos.social_contenido import tarjetas

Objeto = dict[str, Any]
publicas = APIRouter(tags=["En vivo · público"])
comprador = APIRouter(tags=["En vivo · comprador"])
rifador = APIRouter(prefix="/rifador/rifas/{codigo}/en-vivo", tags=["En vivo · rifador"])
panel = APIRouter(prefix="/admin/en-vivos", tags=["En vivo · panel"])

VER = requiere_permiso(comun.VER, lectura=True)
CORTAR = requiere_permiso(comun.CORTAR)


def _al_aire(db: Session, codigo: str) -> EnVivo:
    ev = servicio.al_aire_con(db, codigo)
    return ev if ev is not None else servicio.al_aire(db, tarjetas.rifa_publica(db, codigo).id)  # dice por qué no


# ---- la página que se comparte -----------------------------------------------------------------------------------


@publicas.get("/en-vivos", summary="Quién está en vivo ahora y lo que viene", dependencies=[Depends(limitar("vivos"))])
def lista(usuario: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)) -> Objeto:
    return vistas.lista(db, usuario)


@publicas.get("/rifas/{codigo}/en-vivo", summary="El en vivo de una rifa: antes, durante y después, con un solo enlace")
def pagina(
    codigo: str, usuario: Usuario | None = Depends(usuario_opcional), db: Session = Depends(obtener_db)
) -> Objeto:
    return vistas.pagina(db, codigo, usuario)


@publicas.get(
    "/rifas/{codigo}/en-vivo/pulso",
    summary="Lo que cambia mientras está en vivo (se pide cada 2 segundos)",
    description="Igual para todos y sin datos de nadie en particular: por eso se puede guardar 2 segundos en la red.",
)
async def pulso(codigo: str, respuesta: Response) -> Objeto:
    datos = await multitud.para_todos(lambda db: vistas.pulso(db, codigo))
    respuesta.headers["Cache-Control"] = "public, max-age=2"
    return datos


@publicas.get(
    "/rifas/{codigo}/en-vivo/publico",
    summary="La página del en vivo, igual para todos",
    description="Lo mismo que la página, sin lo de quien mira y con la ficha de la rifa (`ficha`). Se pide sin sesión: "
    "la red la puede guardar unos segundos. Lo de cada persona está en `/mio`.",
)
async def publico(codigo: str, respuesta: Response) -> Objeto:
    # Si está en memoria sale de una vez, sin esperar lugar ni pedir nada a la base.
    datos = vistas.publica_en_memoria(codigo) or await multitud.para_todos(lambda db: vistas.publica(db, codigo))
    respuesta.headers["Cache-Control"] = "public, max-age=5"
    return datos


@comprador.get(
    "/rifas/{codigo}/en-vivo/mio",
    summary="Lo de quien mira: si lo sigue, si puede comentar, si ya dio me gusta",
    dependencies=[Depends(multitud.lugar)],
)
def mio(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> dict[str, bool]:
    return vistas.mio(db, codigo, usuario)


class CuerpoPresencia(BaseModel):
    sesion: uuid.UUID = Field(description="Al azar, nuevo cada vez que se abre el reproductor. No identifica a nadie.")


@publicas.post(
    "/rifas/{codigo}/en-vivo/presencia",
    status_code=204,
    summary="El reproductor avisa que sigue abierto (cada 30 segundos)",
    description="El pulso dice `presencia.uno_de`: avisa 1 de cada N. Avisa quien tenga `sesion`, leída como un número "
    "de 0 a 1, por debajo de 1/N. Si avisa de más no pasa nada: lo que sobra no se cuenta.",
)
async def presente(codigo: str, cuerpo: CuerpoPresencia, request: Request) -> None:
    await multitud.presente(codigo, cuerpo.sesion, direccion(request))  # él mismo pide lugar


# ---- con cuenta --------------------------------------------------------------------------------------------------


class CuerpoComentario(BaseModel):
    texto: str = Field(max_length=400)
    responde_a: int | None = Field(None, description="Solo lo usa el rifador")


@comprador.post(
    "/rifas/{codigo}/en-vivo/comentarios",
    status_code=201,
    summary="Comentar en el en vivo",
    description="Con demasiada gente comentando responde 429 `MUCHOS_COMENTARIOS`. Todos los que se reciben se "
    "guardan; en el pulso salen los últimos que caben.",
    dependencies=[Depends(multitud.lugar_para_comentar)],
)
def comentar(
    codigo: str,
    cuerpo: CuerpoComentario,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> Objeto:
    ev = _al_aire(db, codigo)
    if usuario.id != ev.rifador_id:
        multitud.exigir_que_quepa(ev.id, usuario.id)
    contar(f"vivo-comenta:{usuario.id}", multitud.COMENTARIOS_PERSONA)
    return {"id": servicio.comentar(db, ev, usuario, cuerpo.texto, cuerpo.responde_a).id}


@comprador.delete(
    "/rifas/{codigo}/en-vivo/comentarios/{comentario_id}", status_code=204, summary="Quitar un comentario"
)
def quitar(
    codigo: str, comentario_id: int, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> None:
    servicio.quitar(db, _al_aire(db, codigo), usuario, comentario_id)


@comprador.put(
    "/rifas/{codigo}/en-vivo/me-gusta",
    summary="Dar me gusta (una vez por persona)",
    dependencies=[Depends(multitud.lugar)],
)
def me_gusta(codigo: str, usuario: Usuario = Depends(usuario_actual)) -> Objeto:
    return {"me_gusta": multitud.me_gusta_en(codigo, usuario.id)}


@comprador.put("/rifas/{codigo}/en-vivo/recordatorio", status_code=204, summary="«Recordarme» un en vivo programado")
def recordar(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> None:
    servicio.recordar(db, tarjetas.rifa_publica(db, codigo).id, usuario, True)


@comprador.delete("/rifas/{codigo}/en-vivo/recordatorio", status_code=204, summary="Ya no recordarme")
def no_recordar(codigo: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> None:
    servicio.recordar(db, tarjetas.rifa_publica(db, codigo).id, usuario, False)


class CuerpoReporte(BaseModel):
    motivo: str = Field(max_length=40)
    detalle: str | None = Field(None, max_length=500)
    comentario_id: int | None = None


@comprador.post("/rifas/{codigo}/en-vivo/reportes", status_code=204, summary="Reportar el en vivo o un comentario")
def reportar(
    codigo: str, cuerpo: CuerpoReporte, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> None:
    contar(f"vivo-reporta:{usuario.id}", 10)
    control.reportar(db, _al_aire(db, codigo), usuario, cuerpo.motivo, cuerpo.detalle, cuerpo.comentario_id)


# ---- el rifador --------------------------------------------------------------------------------------------------


@rifador.get("", summary="Mi en vivo: si puedo salir, cómo va y cómo me fue")
def mi_en_vivo(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return vistas.del_rifador(db, usuario, codigo)


class CuerpoPrograma(BaseModel):
    para: AwareDatetime = Field(description="Con zona horaria")


@rifador.put("/programado", summary="Programarlo para otro día, o cambiarle la hora")
def programar(
    codigo: str, cuerpo: CuerpoPrograma, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    para: datetime = cuerpo.para
    servicio.programar(db, usuario, codigo, para)
    return vistas.del_rifador(db, usuario, codigo)


@rifador.delete("", summary="Quitar el programado o salir de la prueba")
def cancelar(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    servicio.cancelar(db, usuario, codigo)
    return vistas.del_rifador(db, usuario, codigo)


@rifador.post("/sala", summary="Entrar a la sala con la cámara (prueba, o volver después de un corte de internet)")
def sala(
    codigo: str, respuesta: Response, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> dict[str, str]:
    contar(f"vivo-sala:{usuario.id}", 20)
    respuesta.headers["Cache-Control"] = "no-store"
    return servicio.preparar(db, usuario, codigo)


class CuerpoSalir(BaseModel):
    avisar: bool = Field(True, description="Avisarles a los seguidores")


@rifador.post("/salir", summary="Salir en vivo")
def salir(
    codigo: str, cuerpo: CuerpoSalir, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    servicio.salir(db, usuario, codigo, cuerpo.avisar)
    return vistas.del_rifador(db, usuario, codigo)


@rifador.post("/latido", summary="Sigo aquí (cada 8 segundos mientras la cámara está prendida)")
def latido(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    return servicio.latido(db, usuario, codigo)


@rifador.post("/terminar", summary="Terminar el en vivo")
def terminar(codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> Objeto:
    servicio.terminar(db, usuario, codigo)
    return vistas.del_rifador(db, usuario, codigo)


class CuerpoFijar(BaseModel):
    comentario_id: int | None = Field(description="Vacío: ninguno")


@rifador.put("/fijado", status_code=204, summary="Fijar una pregunta en pantalla, o quitarla")
def fijar(
    codigo: str, cuerpo: CuerpoFijar, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> None:
    servicio.fijar(db, usuario, codigo, cuerpo.comentario_id)


class CuerpoGrabacion(BaseModel):
    visible: bool


@rifador.put("/grabacion", summary="Mostrar o no la grabación en la página de la rifa")
def grabacion(
    codigo: str, cuerpo: CuerpoGrabacion, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> Objeto:
    servicio.mostrar_grabacion(db, usuario, codigo, cuerpo.visible)
    return vistas.del_rifador(db, usuario, codigo)


@rifador.get("/comentarios", summary="Todos los comentarios de mi en vivo, de a 100, del más nuevo hacia atrás")
def comentarios(
    codigo: str,
    antes: int | None = Query(None, description="El id más viejo que ya se tiene"),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> list[Objeto]:
    ev = servicio.al_aire(db, servicio.rifa_de(db, usuario, codigo).id)
    return vistas.comentarios(db, ev, 100, antes=antes)


@rifador.post("/comentarios/{comentario_id}/callar", status_code=204, summary="No dejarle escribir más a esa persona")
def callar(
    codigo: str, comentario_id: int, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> None:
    servicio.callar(db, usuario, codigo, comentario_id)


# ---- el panel ----------------------------------------------------------------------------------------------------


@panel.get("", summary="En vivos: ahora, próximos y anteriores", dependencies=[Depends(VER)])
def del_panel(
    filtro: Literal["ahora", "hoy", "proximos", "anteriores"] = Query("ahora"),
    pag: Paginacion = Depends(paginacion),
    db: Session = Depends(obtener_db),
) -> Pagina[Objeto]:
    filas, total = vistas.panel(db, filtro, pag.desde, pag.por_pagina)
    return pag.armar(filas, total)


@panel.get("/{en_vivo_id}", summary="Mirar un en vivo, con sus comentarios y reportes")
def uno(en_vivo_id: uuid.UUID, usuario: Usuario = Depends(VER), db: Session = Depends(obtener_db)) -> Objeto:
    return vistas.uno_del_panel(db, en_vivo_id, usuario)


@panel.get(
    "/{en_vivo_id}/comentarios",
    summary="Todos los comentarios, de a 100, del más nuevo hacia atrás",
    dependencies=[Depends(VER)],
)
def comentarios_del_panel(
    en_vivo_id: uuid.UUID,
    antes: int | None = Query(None, description="El id más viejo que ya se tiene"),
    db: Session = Depends(obtener_db),
) -> list[Objeto]:
    return vistas.comentarios_anteriores(db, en_vivo_id, antes)


class CuerpoCorte(BaseModel):
    motivo_codigo: str | None = Field(None, max_length=40)
    motivo_detalle: str | None = Field(None, max_length=500)


@panel.post("/{en_vivo_id}/corte", summary="Cortar el en vivo, con motivo")
def cortar(
    en_vivo_id: uuid.UUID, cuerpo: CuerpoCorte, usuario: Usuario = Depends(CORTAR), db: Session = Depends(obtener_db)
) -> Objeto:
    control.cortar(db, en_vivo_id, usuario, cuerpo.motivo_codigo or "", cuerpo.motivo_detalle or "")
    return vistas.uno_del_panel(db, en_vivo_id, usuario)


class CuerpoClover(BaseModel):
    texto: str = Field(max_length=400)


@panel.post("/{en_vivo_id}/comentarios", status_code=201, summary="Escribir como Clover")
def como_clover(
    en_vivo_id: uuid.UUID, cuerpo: CuerpoClover, usuario: Usuario = Depends(CORTAR), db: Session = Depends(obtener_db)
) -> Objeto:
    control.comentar(db, en_vivo_id, usuario, cuerpo.texto)
    return vistas.uno_del_panel(db, en_vivo_id, usuario)


@panel.delete("/{en_vivo_id}/comentarios/{comentario_id}", summary="Quitar un comentario reportado")
def quitar_desde_el_panel(
    en_vivo_id: uuid.UUID,
    comentario_id: int,
    usuario: Usuario = Depends(CORTAR),
    db: Session = Depends(obtener_db),
) -> Objeto:
    control.quitar(db, en_vivo_id, usuario, comentario_id)
    return vistas.uno_del_panel(db, en_vivo_id, usuario)


@panel.post("/{en_vivo_id}/sin-falta", summary="Se miró y no hay falta: los reportes quedan atendidos")
def sin_falta(en_vivo_id: uuid.UUID, usuario: Usuario = Depends(CORTAR), db: Session = Depends(obtener_db)) -> Objeto:
    control.dejar_pasar(db, en_vivo_id, usuario)
    return vistas.uno_del_panel(db, en_vivo_id, usuario)


@panel.post("/{en_vivo_id}/levantar", summary="Otra persona revisó el corte: el rifador puede volver a salir")
def levantar(en_vivo_id: uuid.UUID, usuario: Usuario = Depends(CORTAR), db: Session = Depends(obtener_db)) -> Objeto:
    control.levantar(db, en_vivo_id, usuario)
    return vistas.uno_del_panel(db, en_vivo_id, usuario)
