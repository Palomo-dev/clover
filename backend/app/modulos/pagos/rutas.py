"""Rutas de pagos: aviso de la pasarela (servidor a servidor), estado de un pago y pasarela simulada."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.cuerpo import cuerpo_crudo
from app.core.db import obtener_db
from app.core.errores import NoEncontrado, SinPermiso
from app.core.limites import limitar
from app.modulos.acceso import permisos
from app.modulos.acceso.dependencias import usuario_actual
from app.modulos.acceso.modelos import Usuario
from app.modulos.pagos import servicio
from app.modulos.pagos.modelos import Pago, TipoPago

router = APIRouter(tags=["Pagos"])


class EstadoDePago(BaseModel):
    referencia: str
    tipo: str
    estado: str
    monto: int
    medio: str
    motivo: str | None
    creado_en: datetime
    resuelto_en: datetime | None
    url_pasarela: str | None

    @classmethod
    def de(cls, p: Pago) -> "EstadoDePago":
        return cls(
            referencia=p.referencia,
            tipo=p.tipo,
            estado=p.estado,
            monto=p.monto,
            medio=p.medio,
            motivo=p.motivo,
            creado_en=p.creado_en,
            resuelto_en=p.resuelto_en,
            url_pasarela=servicio.url_pasarela(p) if p.estado == "pendiente" else None,
        )


class ResultadoNotificacion(BaseModel):
    evento_id: str
    duplicada: bool
    efecto: str | None
    estado_pago: str | None = None


@router.post(
    "/pasarela/notificaciones",
    response_model=ResultadoNotificacion,
    summary="Aviso firmado de la pasarela (idempotente). Único camino para confirmar un pago.",
)
def notificacion(
    peticion: Request,
    cuerpo: bytes = Depends(cuerpo_crudo),
    x_firma_pasarela: str = Header(default=""),
    db: Session = Depends(obtener_db),
) -> ResultadoNotificacion:
    return ResultadoNotificacion(**servicio.procesar_notificacion(db, cuerpo, peticion.headers))


@router.get("/pagos/{referencia}", response_model=EstadoDePago, summary="Estado de un pago (C6, R12)")
def estado_pago(
    referencia: str, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(obtener_db)
) -> EstadoDePago:
    pago = servicio.obtener_pago(db, referencia)
    if pago.pagador_id != usuario.id and not (
        {"finanzas.ver", "fiscalizacion.ver"} & permisos.permisos_de(db, usuario)
    ):
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    # Piloto (D1-a): si la pasarela simulada ya debía aprobarlo, se aprueba aquí mismo (el trabajo también lo hace).
    servicio.aprobar_si_toca(db, pago)
    return EstadoDePago.de(pago)


@router.get(
    "/pagos/{referencia}/vuelta",
    status_code=303,
    response_class=RedirectResponse,
    dependencies=[Depends(limitar("vuelta_pago"))],
    summary="A donde vuelve quien pagó en la página de la pasarela: se le pregunta a ella cómo quedó",
)
def vuelta(
    referencia: str,
    id: str = Query(default="", max_length=64, description="El identificador que puso la pasarela"),
    db: Session = Depends(obtener_db),
) -> RedirectResponse:
    from app.modulos.avisos.configuracion import config_avisos
    from app.modulos.rifas.modelos import Rifa

    pago = servicio.volver(db, referencia, id) if id else servicio.obtener_pago(db, referencia)
    if pago.tipo == TipoPago.COMPRA_BOLETOS:
        # La misma compra: ahí se espera el resultado y se muestra el boleto, o por qué no pasó.
        web = obtener_settings().url_publica.rstrip("/")
        return RedirectResponse(f"{web}/compra/{pago.reserva_id}/pago?referencia={pago.referencia}", 303)
    rifadores = config_avisos().url_rifadores.rstrip("/")
    codigo = db.scalar(select(Rifa.codigo).where(Rifa.id == pago.rifa_id)) if pago.rifa_id else None
    if pago.tipo == TipoPago.PAGO_PREVIO_RIFA and codigo:
        # El resumen de esa rifa: ahí se dice si el pago se aprobó, si falta confirmarlo o por qué no pasó.
        return RedirectResponse(f"{rifadores}/crear/resumen?rifa={codigo}&pago={pago.referencia}", 303)
    return RedirectResponse(f"{rifadores}/rifas", 303)


class ResultadoSimulado(BaseModel):
    resultado: Literal["aprobado", "rechazado"]


@router.post(
    "/ensayo/pasarela/{referencia}/resultado",
    response_model=ResultadoNotificacion,
    tags=["Ensayo"],
    summary="Pasarela simulada: decide el final del pago y envía el aviso firmado (solo local y ensayo)",
)
def simular(
    referencia: str,
    cuerpo: ResultadoSimulado,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> ResultadoNotificacion:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise NoEncontrado()
    pago = servicio.obtener_pago(db, referencia)
    if pago.pagador_id != usuario.id and not ({"finanzas.pedir"} & permisos.permisos_de(db, usuario)):
        raise SinPermiso("Solo quien paga puede completar este pago.")
    return ResultadoNotificacion(**servicio.simular_resultado(db, referencia, cuerpo.resultado))
