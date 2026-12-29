"""Rutas del panel: A14 Reportes y A15 Sanciones. Permisos de la matriz de A11 en cada ruta; el fiscalizador lee
(con `fiscalizacion.ver`) y recibe 403 SOLO_LECTURA al decidir."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import requiere_permiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.social_mensajes import decisiones, esquemas, fotos, panel_sanciones, reportes

router = APIRouter(prefix="/admin", tags=["Panel · reportes y sanciones"])

_ver_reportes = requiere_permiso("reportes.ver", lectura=True)
_sancionar = requiere_permiso("reportes.sancionar")
_ver_sanciones = requiere_permiso("sanciones.ver", lectura=True)
_decidir = requiere_permiso("sanciones.decidir")
_expulsar = requiere_permiso("sanciones.expulsar")


# ---- A14 --------------------------------------------------------------------------------------------------------


@router.get("/reportes", summary="A14 · Cola de reportes agrupados por objetivo")
def cola_reportes(
    estado: str = Query("por_revisar", description="por_revisar · sancionado · descartado · todos"),
    tipo: str | None = Query(None, description="mensaje · conversacion · grupo · canal · perfil · video…"),
    riesgo: str | None = Query(None, description="alto · medio · bajo"),
    pag: Paginacion = Depends(paginacion),
    actor: Usuario = Depends(_ver_reportes),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return reportes.cola(db, pag, estado, tipo, riesgo)


@router.get("/reportes/{codigo}", summary="A14 · Detalle con su contexto (queda en la bitácora)")
def detalle_reporte(
    codigo: str, actor: Usuario = Depends(_ver_reportes), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return reportes.detalle(db, actor, codigo)


@router.get(
    "/reportes/{codigo}/conversacion", summary="A14 · La conversación completa del objetivo (enmascarada, con bitácora)"
)
def conversacion_reporte(
    codigo: str,
    antes: int | None = Query(None, ge=0),
    limite: int = Query(50, ge=1, le=100),
    actor: Usuario = Depends(_ver_reportes),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return reportes.conversacion_completa(db, actor, codigo, antes, limite)


@router.post("/reportes/{codigo}/toma", summary="A14 · Tomar el caso")
def tomar(codigo: str, actor: Usuario = Depends(_sancionar), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return reportes.tomar(db, actor, codigo)


@router.delete("/reportes/{codigo}/toma", summary="A14 · Soltar el caso")
def soltar(codigo: str, actor: Usuario = Depends(_sancionar), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return reportes.tomar(db, actor, codigo, soltar=True)


@router.post("/reportes/{codigo}/sancion", summary="A14 · Sancionar (la expulsión pide doble aprobación)")
def sancionar(
    codigo: str, cuerpo: esquemas.Sancionar, actor: Usuario = Depends(_sancionar), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return reportes.sancionar(db, actor, codigo, cuerpo.model_dump())


@router.post("/reportes/{codigo}/descarte", summary="A14 · Descartar con motivo")
def descartar(
    codigo: str, cuerpo: esquemas.Motivo, actor: Usuario = Depends(_sancionar), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return reportes.descartar(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.post("/reportes/{codigo}/reclamo", summary="A14 · Pasar a Reclamos y fraude")
def pasar_a_reclamos(
    codigo: str, actor: Usuario = Depends(_sancionar), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return reportes.pasar_a_reclamos(db, actor, codigo)


# ---- A15 --------------------------------------------------------------------------------------------------------


@router.get("/sanciones", summary="A15 · Cola por pestaña")
def cola_sanciones(
    pestana: str = Query("pendientes", description="pendientes · advertidos · suspendidos · expulsados · levantadas"),
    tipo: str | None = Query(None),
    motivo: str | None = Query(None),
    q: str | None = Query(None, max_length=60),
    pag: Paginacion = Depends(paginacion),
    actor: Usuario = Depends(_ver_sanciones),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return panel_sanciones.cola(db, pag, pestana, tipo, motivo, q)


@router.get(
    "/sanciones/{codigo}", summary="A15 · Detalle de una sanción (SN-…) o apelación (AP-…) (queda en la bitácora)"
)
def detalle_sancion(
    codigo: str, actor: Usuario = Depends(_ver_sanciones), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return panel_sanciones.detalle(db, actor, codigo)


@router.post("/sanciones/{codigo}/levantamiento", summary="A15 · Levantar (la expulsión pide doble aprobación)")
def levantar(
    codigo: str, cuerpo: esquemas.Respuesta, actor: Usuario = Depends(_decidir), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return decisiones.levantar(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.respuesta)


@router.post("/sanciones/{codigo}/segunda-aprobacion", summary="A15 · Confirmar la expulsión o su levantamiento")
def segunda_aprobacion(
    codigo: str, cuerpo: esquemas.Nota, actor: Usuario = Depends(_expulsar), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    s = decisiones.segunda_aprobacion(db, actor, codigo, cuerpo.nota)
    return {"codigo": s.codigo, "tipo": s.tipo, "estado": s.estado}


@router.post("/sanciones/{codigo}/rechazo", summary="A15 · Rechazar la expulsión pedida (o su levantamiento)")
def rechazo(
    codigo: str, cuerpo: esquemas.Motivo, actor: Usuario = Depends(_expulsar), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    s = decisiones.rechazar_aprobacion(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    return {"codigo": s.codigo, "tipo": s.tipo, "estado": s.estado}


@router.post("/apelaciones/{codigo}/confirmacion", summary="A15 · Confirmar la sanción apelada")
def confirmar_apelacion(
    codigo: str, cuerpo: esquemas.Respuesta, actor: Usuario = Depends(_decidir), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    a = decisiones.confirmar_apelacion(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.respuesta)
    return {"apelacion": a.codigo, "estado": a.estado}


@router.post("/apelaciones/{codigo}/levantamiento", summary="A15 · Levantar la sanción apelada")
def levantar_apelacion(
    codigo: str, cuerpo: esquemas.Respuesta, actor: Usuario = Depends(_decidir), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return decisiones.levantar_por_apelacion(db, actor, codigo, cuerpo.motivo_codigo, cuerpo.respuesta)


@router.post("/apelaciones/{codigo}/cambio", summary="A15 · Cambiar la sanción apelada por una menor")
def cambiar_apelacion(
    codigo: str, cuerpo: esquemas.Cambio, actor: Usuario = Depends(_decidir), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    return decisiones.cambiar_por_apelacion(
        db, actor, codigo, cuerpo.nueva_sancion, cuerpo.dias, cuerpo.motivo_codigo, cuerpo.respuesta
    )


# ---- Fotos en revisión ------------------------------------------------------------------------------------------


@router.get("/fotos", summary="Fotos de grupos, novedades y grupos públicos por revisar, la más antigua primero")
def cola_fotos(
    estado: Literal["en_revision", "publicada", "rechazada", "retirada", "todas"] = Query("en_revision"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(requiere_permiso("fotos.decidir", "reportes.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    filas, total = fotos.cola(db, pag, estado)
    return pag.armar(filas, total).model_dump()


@router.post("/fotos/{codigo}/decision", summary="Publicar una foto o rechazarla con motivo")
def decidir_foto(
    codigo: str,
    cuerpo: esquemas.DecisionFoto,
    actor: Usuario = Depends(requiere_permiso("fotos.decidir")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return fotos.decidir(db, actor, codigo, cuerpo.decision, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
