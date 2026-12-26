"""Panel: A9 (reclamos, fraude y bloqueos) y A11 (configuración con escritura).

Lecturas: el permiso propio de la pantalla, SIN el acceso extra de `fiscalizacion.ver` (la autoridad ve A12, no A9
ni A11: datos mínimos). Escrituras: `requiere_permiso` normal (el fiscalizador recibe 403 SOLO_LECTURA).
"""

from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import requiere_permiso, usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.soporte_control import alertas, casos, cola, comun, configuracion, reglas, ventas
from app.modulos.soporte_control.esquemas import (
    Asignacion,
    BloqueoCuenta,
    CambioConfiguracion,
    CasoPanelNuevo,
    Decision,
    Escalamiento,
    MensajePanel,
    MotivoVentas,
    Resolucion,
)
from app.modulos.soporte_control.modelos import AreaCaso, EstadoBloqueo, SopBloqueo

router = APIRouter(prefix="/admin", tags=["Panel · Reclamos, fraude y configuración"])


def lectura_propia(*permisos_pedidos: str) -> Callable[..., Usuario]:
    def _dep(usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)) -> Usuario:
        permisos.exigir(db, usuario, *permisos_pedidos, lectura=True, fiscalizacion_ve=False)
        return usuario

    return _dep


_ver_casos = lectura_propia("reclamos.ver")
_resolver = requiere_permiso("reclamos.resolver")
_bloquear = requiere_permiso("reclamos.bloquear")
_ver_config = lectura_propia("configuracion.ver")
_cambiar_config = requiere_permiso("configuracion.proponer", "configuracion.editar")


# ---- A9 · cola y detalle -------------------------------------------------------------------------------


@router.get("/casos/resumen", summary="Conteos de A9: casos, alertas, bloqueos en chats y asignados a mí")
def resumen(lector: Usuario = Depends(_ver_casos), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return cola.resumen(db, lector)


@router.get("/casos", response_model=Pagina[dict[str, Any]], summary="Cola de A9 por pestaña (soporte, alertas, chats)")
def listar(
    pestana: str = Query("soporte", pattern="^(soporte|alertas|chats)$"),
    segmento: str = Query("abiertos", pattern="^(abiertos|cerrados)$"),
    mios: bool = False,
    rifa: str | None = Query(None, max_length=12),
    responsable: str | None = Query(None, max_length=40),
    q: str | None = Query(None, max_length=120, description="Caso, usuario o rifa"),
    pag: Paginacion = Depends(paginacion),
    lector: Usuario = Depends(_ver_casos),
    db: Session = Depends(obtener_db),
) -> Pagina[dict[str, Any]]:
    items, total = cola.cola(db, lector, pestana, segmento, mios, rifa, responsable, q, pag)
    return pag.armar(items, total)


@router.get("/casos/{codigo}", summary="Detalle de un caso o una alerta (A9)")
def detalle(codigo: str, lector: Usuario = Depends(_ver_casos), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return cola.detalle(db, lector, codigo)


# ---- A9 · acciones -------------------------------------------------------------------------------------


@router.post("/casos", status_code=201, summary="Abrir un caso desde el panel (motivo de la lista abrir_caso)")
def abrir(cuerpo: CasoPanelNuevo, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)) -> dict:
    caso = casos.abrir_desde_panel(db, actor, cuerpo.model_dump())
    return cola.detalle(db, actor, caso.codigo)


def _responsable(db: Session, actor: Usuario, ident: str | None) -> Usuario:
    if not ident:
        return actor
    u = db.scalar(
        select(Usuario).where(
            (Usuario.codigo == ident.strip().upper()) | (Usuario.usuario_panel == ident.strip().lower())
        )
    )
    if u is None:
        raise NoEncontrado("No encontramos a esa persona del equipo.", "PERSONA_NO_ENCONTRADA")
    if not permisos.puede(db, u, "reclamos.resolver"):
        raise ErrorClover(
            "RESPONSABLE_SIN_PERMISO", "Esa persona no puede resolver casos: elige a alguien con ese permiso.", 422
        )
    return u


@router.post("/casos/{codigo}/asignacion", summary="Tomar o reasignar un caso o una alerta (A9)")
def asignar(
    codigo: str, cuerpo: Asignacion, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    try:
        responsable = _responsable(db, actor, cuerpo.responsable)
        caso = casos.por_codigo(db, codigo, bloquear=True)
        if caso is not None:
            casos.tomar(db, actor, caso, responsable)
        else:
            alerta = alertas.por_codigo(db, codigo, bloquear=True)
            if alerta is None:
                raise NoEncontrado("No encontramos ese caso ni esa alerta.", "CASO_NO_ENCONTRADO")
            alertas.tomar(db, actor, alerta, responsable)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return cola.detalle(db, actor, codigo)


@router.post("/casos/{codigo}/mensajes", status_code=201, summary="Responder al usuario o dejar una nota interna (A9)")
def responder(
    codigo: str, cuerpo: MensajePanel, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    casos.responder(db, actor, codigo, cuerpo.texto, cuerpo.interno, cuerpo.esperar_usuario)
    return cola.detalle(db, actor, codigo)


@router.post("/casos/{codigo}/escalamiento", summary="Escalar un caso o una alerta a otra área, con motivo (A9)")
def escalar(
    codigo: str, cuerpo: Escalamiento, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    from app.modulos.catalogo import motivos

    try:
        if cuerpo.area not in set(AreaCaso):
            raise ErrorClover("AREA_INVALIDA", "Elige a qué área escalas.", 422, detalles={"campo": "area"})
        motivo = motivos.validar(db, "sop_escalar_caso", cuerpo.motivo_codigo, cuerpo.motivo_detalle)
        caso = casos.por_codigo(db, codigo, bloquear=True)
        if caso is not None:
            casos.escalar(db, actor, caso, cuerpo.area, motivo.codigo, cuerpo.motivo_detalle.strip())
        else:
            alerta = alertas.por_codigo(db, codigo, bloquear=True)
            if alerta is None:
                raise NoEncontrado("No encontramos ese caso ni esa alerta.", "CASO_NO_ENCONTRADO")
            alertas.escalar(db, actor, alerta, cuerpo.area, motivo.codigo, cuerpo.motivo_detalle.strip())
        db.commit()
    except Exception:
        db.rollback()
        raise
    return cola.detalle(db, actor, codigo)


@router.post("/casos/{codigo}/resolucion", summary="Resolver un caso de soporte o cerrarlo sin acción (A9)")
def resolver(
    codigo: str, cuerpo: Resolucion, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    casos.resolver(
        db,
        actor,
        codigo,
        cuerpo.resultado,
        cuerpo.respuesta,
        cuerpo.accion,
        cuerpo.motivo_codigo,
        cuerpo.motivo_detalle,
    )
    return cola.detalle(db, actor, codigo)


@router.post(
    "/casos/{codigo}/decision",
    summary="Decidir una alerta: descartar, bloquear cuentas o escalar; en chats, mantener o levantar el bloqueo (A9)",
)
def decidir(
    codigo: str, cuerpo: Decision, actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    alertas.decidir(db, actor, codigo, cuerpo.model_dump())
    return cola.detalle(db, actor, codigo)


@router.post("/fraude/evaluaciones", summary="Correr las reglas de fraude ahora (solo abren alertas; no bloquean)")
def evaluar(actor: Usuario = Depends(_resolver), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    try:
        nuevas = reglas.evaluar(db)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"alertas_nuevas": sum(nuevas.values()), "por_regla": nuevas, "bloqueos": 0}


# ---- A9 · bloqueos de cuenta ----------------------------------------------------------------------------


def _salida_bloqueo(db: Session, b: SopBloqueo) -> dict[str, Any]:
    u = db.get(Usuario, b.usuario_id)
    return {
        "id": str(b.id),
        "usuario": comun.persona_app(u),
        "estado": b.estado,
        "motivo_codigo": b.motivo_codigo,
        "motivo_detalle": b.motivo_detalle,
        "bloqueado_por": comun.persona_equipo(db.get(Usuario, b.bloqueado_por)),
        "bloqueado_en": b.bloqueado_en,
        "levantado_por": comun.persona_equipo(db.get(Usuario, b.levantado_por) if b.levantado_por else None),
        "levantado_en": b.levantado_en,
        "levantamiento_motivo_codigo": b.levantamiento_motivo_codigo,
        "levantamiento_motivo_detalle": b.levantamiento_motivo_detalle,
    }


@router.get("/bloqueos", response_model=Pagina[dict[str, Any]], summary="Cuentas bloqueadas (A9)")
def bloqueos(
    estado: str = Query("vigente", pattern="^(vigente|levantado|todos)$"),
    pag: Paginacion = Depends(paginacion),
    lector: Usuario = Depends(_ver_casos),
    db: Session = Depends(obtener_db),
) -> Pagina[dict[str, Any]]:
    q = select(SopBloqueo).order_by(SopBloqueo.bloqueado_en.desc())
    if estado != "todos":
        q = q.where(SopBloqueo.estado == (EstadoBloqueo.VIGENTE if estado == "vigente" else EstadoBloqueo.LEVANTADO))
    filas = list(db.scalars(q))
    return pag.cortar([_salida_bloqueo(db, b) for b in filas])


@router.post("/usuarios/{codigo}/bloqueo", status_code=201, summary="Bloquear una cuenta, con motivo (A9)")
def bloquear(
    codigo: str, cuerpo: BloqueoCuenta, actor: Usuario = Depends(_bloquear), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    try:
        u = comun.usuario_por_codigo(db, codigo)
        alerta = alertas.por_codigo(db, cuerpo.alerta) if cuerpo.alerta else None
        caso = casos.por_codigo(db, cuerpo.caso) if cuerpo.caso else None
        b = alertas.bloquear(
            db, actor, u, cuerpo.motivo_codigo, cuerpo.motivo_detalle, alerta, caso.id if caso else None
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _salida_bloqueo(db, b)


@router.post("/usuarios/{codigo}/bloqueo/levantamiento", summary="Levantar el bloqueo de una cuenta, con motivo (A9)")
def levantar(
    codigo: str, cuerpo: BloqueoCuenta, actor: Usuario = Depends(_bloquear), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    try:
        u = comun.usuario_por_codigo(db, codigo)
        b = alertas.levantar(db, actor, u, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _salida_bloqueo(db, b)


# ---- A11 · configuración ---------------------------------------------------------------------------------


@router.get("/configuracion", summary="Todo A11: loterías, porcentajes y límites, tamaños, categorías, matriz y equipo")
def ver_configuracion(lector: Usuario = Depends(_ver_config), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return configuracion.vista(db, lector)


@router.post(
    "/configuracion/cambios",
    status_code=201,
    summary="Pedir un cambio de configuración: queda pendiente de la segunda aprobación de otra persona (A11)",
)
def pedir_cambio(
    cuerpo: CambioConfiguracion, actor: Usuario = Depends(_cambiar_config), db: Session = Depends(obtener_db)
) -> dict[str, Any]:
    ap = configuracion.pedir_cambio(db, actor, cuerpo.model_dump(mode="json"))
    return {**aprobaciones.salida(db, ap, actor), "aviso": configuracion.aviso_sin_segunda(db, ap)}


@router.get("/ventas/suspension", summary="Si las ventas están suspendidas: desde cuándo, quién y por qué (A11)")
def ver_ventas(lector: Usuario = Depends(_ver_config), db: Session = Depends(obtener_db)) -> dict[str, Any]:
    return ventas.estado(db, lector)


@router.post("/ventas/suspension", summary="Suspender todas las ventas, ya mismo y con motivo (A11)")
def suspender_ventas(
    cuerpo: MotivoVentas,
    actor: Usuario = Depends(requiere_permiso("ventas.suspender")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return ventas.suspender(db, actor, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.delete(
    "/ventas/suspension",
    status_code=202,
    summary="Pedir que se reanuden las ventas: siguen suspendidas hasta que apruebe otra persona (A11)",
)
def reanudar_ventas(
    cuerpo: MotivoVentas,
    actor: Usuario = Depends(requiere_permiso("ventas.suspender")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return ventas.pedir_reanudar(db, actor, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@router.get("/configuracion/historial", response_model=Pagina[dict[str, Any]], summary="Quién cambió qué en A11")
def historial(
    seccion: str | None = Query(None, pattern="^(parametro|loteria|tamano|categoria|permiso|rol_persona|pais)$"),
    pag: Paginacion = Depends(paginacion),
    lector: Usuario = Depends(_ver_config),
    db: Session = Depends(obtener_db),
) -> Pagina[dict[str, Any]]:
    filas, total = configuracion.historial(db, seccion, pag)
    return pag.armar(filas, total)
