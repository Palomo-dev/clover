"""Rutas de boletos: números y reservas (C4–C6, C8), disponibilidad en vivo (C2, C4), pago de la compra
(C6), resultado (C7, C8), mis boletos (C9, C10) y verificador público (C15)."""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from fastapi.responses import Response, StreamingResponse
from sqlalchemy.orm import Session

from app.core import eventos, limites
from app.core.db import obtener_db, soltar
from app.core.errores import ErrorClover, JSONResponse
from app.core.limites import limitar
from app.core.paginacion import Paginacion, paginacion
from app.modulos.acceso.dependencias import usuario_actual, usuario_opcional
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import apartados, en_vivo, servicio
from app.modulos.boletos.esquemas import (
    BusquedaNumero,
    CodigoPago,
    ConteosEnVivo,
    DetalleBoleto,
    DetalleReserva,
    FormularioPago,
    MisBoletos,
    NumerosAlAzar,
    NumerosEnRango,
    NumerosRifa,
    PagoIniciado,
    ReservaCreada,
    ResultadoCompra,
    SolicitudPago,
    SolicitudReserva,
    Verificacion,
)
from app.modulos.jugadores import servicio as jugadores
from app.modulos.pagos import servicio as pagos_servicio
from app.modulos.rifas import ciclo

router = APIRouter(tags=["Boletos"])

_TOKEN = Header(
    default=None,
    alias="X-Token-Reserva",
    description="Token que entregó la reserva hecha sin sesión (C4 → C5).",
)


@router.get(
    "/rifas/{codigo}/numeros",
    response_model=NumerosRifa,
    summary="Disponibilidad de la rifa: conteos, bloques (en varios niveles) y mis números reservados (C4)",
)
def numeros_de_rifa(
    codigo: str,
    desde: int | None = Query(None, ge=0, description="Inicio del rango para bajar de nivel (con `hasta`)"),
    hasta: int | None = Query(None, ge=0, description="Fin del rango para bajar de nivel (con `desde`)"),
    tamano_bloque: int | None = Query(
        None, ge=1, description="Números por bloque. Sin él: 100 bloques del rango (mínimo 100 en la rifa entera)"
    ),
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> NumerosRifa:
    return NumerosRifa(**servicio.numeros_de_rifa(db, codigo, usuario, x_token_reserva, desde, hasta, tamano_bloque))


def _excluir(excluir: str | None) -> list[int]:
    if not excluir:
        return []
    salida = []
    for parte in excluir.split(","):
        parte = parte.strip()
        if parte.isdigit():
            salida.append(int(parte))
        elif parte:
            raise ErrorClover("DATOS_INVALIDOS", "Escribe los números a excluir separados por comas: 427,428.", 422)
    return salida


@router.get(
    "/rifas/{codigo}/numeros/azar",
    response_model=NumerosAlAzar,
    summary="Elegir números libres al azar, sin reservarlos (C4 «Elegir al azar»)",
)
def numeros_al_azar(
    codigo: str,
    cantidad: int = Query(1, ge=1, description="Cuántos números (hasta el máximo por compra)"),
    excluir: str | None = Query(None, max_length=2000, description="Números que no se deben elegir: 427,428"),
    db: Session = Depends(obtener_db),
) -> NumerosAlAzar:
    return NumerosAlAzar(**servicio.numeros_al_azar(db, codigo, cantidad, _excluir(excluir)))


def _etag(version: int) -> str:
    return f'"v{version}"'


@router.get(
    "/rifas/{codigo}/conteos",
    response_model=ConteosEnVivo,
    summary="Conteos en vivo, livianos, con ETag: responde 304 si no cambió nada (C2, C4)",
    responses={304: {"description": "Sin cambios desde la versión de `If-None-Match`"}},
)
def conteos_en_vivo(
    codigo: str,
    if_none_match: str | None = Header(default=None, alias="If-None-Match"),
    db: Session = Depends(obtener_db),
) -> Any:
    datos = servicio.conteos_en_vivo(db, codigo)
    etag = _etag(datos["version"])
    cabeceras = {"ETag": etag, "Cache-Control": "no-cache"}
    if if_none_match and etag in [v.strip().removeprefix("W/") for v in if_none_match.split(",")]:
        return Response(status_code=304, headers=cabeceras)
    return JSONResponse(content=ConteosEnVivo(**datos).model_dump(mode="json"), headers=cabeceras)


@router.get(
    "/rifas/{codigo}/numeros/eventos",
    summary="Disponibilidad en vivo por Server-Sent Events: «conteos» al conectar y al cambiar (C2, C4)",
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "Eventos `conteos` (datos = ConteosEnVivo, id = version), comentario `: ping` cada "
            "15 s y `fin` a los 5 minutos (el cliente reconecta).",
        }
    },
)
def eventos_numeros(codigo: str, request: Request, db: Session = Depends(obtener_db)) -> StreamingResponse:
    if not en_vivo.hay_cupo():
        raise ErrorClover(
            "MUCHAS_PERSONAS_MIRANDO", "Hay muchas personas mirando. Los números se actualizan cada 15 segundos.", 503
        )
    servicio.conteos_en_vivo(db, codigo)  # 404 normal (JSON) si la rifa no es pública, antes de abrir el flujo
    soltar(db)
    return StreamingResponse(
        en_vivo.flujo_conteos(codigo, request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get(
    "/rifas/{codigo}/numeros/rango",
    response_model=NumerosEnRango,
    summary="Estado de cada número de un rango, hasta 1.000 por consulta (C4, cuadrícula)",
)
def numeros_en_rango(
    codigo: str,
    desde: int = Query(ge=0),
    hasta: int = Query(ge=0),
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> NumerosEnRango:
    return NumerosEnRango(**servicio.numeros_en_rango(db, codigo, desde, hasta, usuario, x_token_reserva))


@router.get(
    "/rifas/{codigo}/numeros/{numero}",
    response_model=BusquedaNumero,
    summary="Buscar un número: su estado y hasta 3 cercanos disponibles (C4, buscador)",
)
def buscar_numero(
    codigo: str,
    numero: int,
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> BusquedaNumero:
    return BusquedaNumero(**servicio.buscar_numero(db, codigo, numero, usuario, x_token_reserva))


@router.post(
    "/rifas/{codigo}/reservas",
    response_model=ReservaCreada,
    status_code=201,
    summary="Reservar números, con o sin sesión (C4 «Reservar»)",
)
def reservar(
    codigo: str,
    cuerpo: SolicitudReserva,
    request: Request,
    usuario: Usuario | None = Depends(usuario_opcional),
    db: Session = Depends(obtener_db),
) -> ReservaCreada:
    apartados.limitar_ritmo(db, request, usuario, "reservas")
    ubicacion = cuerpo.ubicacion.model_dump() if cuerpo.ubicacion else None
    jugadores.validar_ubicacion(db, ubicacion)
    creada = servicio.reservar(
        db, codigo, cuerpo.numeros, cuerpo.al_azar, usuario, ubicacion, limites.direccion(request)
    )
    jugadores.registrar_ubicacion(
        db, "reserva", uuid.UUID(str(creada["id"])), None, usuario.id if usuario else None, ubicacion
    )
    if usuario is not None:
        rifa_id = str(ciclo.obtener(db, codigo).id)
        eventos.publicar(db, "reserva.creada", {"usuario_id": str(usuario.id), "rifa_id": rifa_id})
    db.commit()
    return ReservaCreada(**creada)


@router.get(
    "/reservas/{reserva_id}",
    response_model=DetalleReserva,
    summary="Reserva: tiempo restante, números con su estado actual y resumen de compra (C5, C6, C8)",
)
def detalle_reserva(
    reserva_id: uuid.UUID,
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> DetalleReserva:
    return DetalleReserva(**servicio.detalle_reserva(db, reserva_id, usuario, x_token_reserva))


@router.post(
    "/reservas/{reserva_id}/asociacion",
    response_model=DetalleReserva,
    summary="Asociar a mi cuenta la reserva hecha sin sesión (C5 → C6)",
)
def asociar_reserva(
    reserva_id: uuid.UUID,
    usuario: Usuario = Depends(usuario_actual),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> DetalleReserva:
    return DetalleReserva(**servicio.asociar_reserva(db, reserva_id, usuario, x_token_reserva))


@router.delete(
    "/reservas/{reserva_id}",
    response_model=DetalleReserva,
    summary="Cancelar la reserva y liberar sus números (C6)",
)
def cancelar_reserva(
    reserva_id: uuid.UUID,
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> DetalleReserva:
    return DetalleReserva(**servicio.cancelar_reserva(db, reserva_id, usuario, x_token_reserva))


@router.get(
    "/reservas/{reserva_id}/pagos/formulario",
    response_model=FormularioPago,
    summary="Lo que necesita la app para cobrar con ese medio sin sacar a la persona (C6)",
)
def formulario_de_pago(
    reserva_id: uuid.UUID,
    medio: str = Query(max_length=16, examples=["tarjeta"]),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> FormularioPago:
    return FormularioPago(**servicio.formulario_de_pago(db, reserva_id, usuario, medio))


@router.post(
    "/reservas/{reserva_id}/pagos",
    response_model=PagoIniciado,
    status_code=201,
    summary="Pagar la reserva: crea el cobro en la pasarela (C6 «Pagar»)",
)
def pagar(
    reserva_id: uuid.UUID,
    cuerpo: SolicitudPago,
    request: Request,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> PagoIniciado:
    apartados.limitar_ritmo(db, request, usuario, "pagos")
    ubicacion = cuerpo.ubicacion.model_dump() if cuerpo.ubicacion else None
    jugadores.validar_ubicacion(db, ubicacion)
    cobro = {**cuerpo.cobro.model_dump(), "ip": request.client and request.client.host} if cuerpo.cobro else None
    iniciado = servicio.pagar_reserva(db, reserva_id, usuario, cuerpo.medio, ubicacion, cobro)
    pago = pagos_servicio.obtener_pago(db, iniciado["referencia"])
    jugadores.registrar_ubicacion(db, "pago", reserva_id, pago.id, usuario.id, ubicacion)
    db.commit()
    return PagoIniciado(**iniciado)


@router.post(
    "/reservas/{reserva_id}/pagos/codigo",
    response_model=ResultadoCompra,
    summary="Daviplata: entregar el código que llegó por mensaje de texto (C6)",
)
def entregar_codigo(
    reserva_id: uuid.UUID,
    cuerpo: CodigoPago,
    request: Request,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> ResultadoCompra:
    apartados.limitar_ritmo(db, request, usuario, "codigo_pago")
    return ResultadoCompra(**servicio.entregar_codigo(db, reserva_id, usuario, cuerpo.codigo))


@router.post(
    "/reservas/{reserva_id}/pagos/codigo/otro",
    status_code=204,
    summary="Daviplata: pedir otro código (C6)",
)
def pedir_otro_codigo(
    reserva_id: uuid.UUID,
    request: Request,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> None:
    apartados.limitar_ritmo(db, request, usuario, "codigo_pago")
    servicio.pedir_otro_codigo(db, reserva_id, usuario)


@router.get(
    "/reservas/{reserva_id}/resultado",
    response_model=ResultadoCompra,
    summary="Resultado de la compra: boletos emitidos (C7), pago fallido o reserva vencida (C8)",
)
def resultado(
    reserva_id: uuid.UUID,
    usuario: Usuario | None = Depends(usuario_opcional),
    x_token_reserva: str | None = _TOKEN,
    db: Session = Depends(obtener_db),
) -> ResultadoCompra:
    return ResultadoCompra(**servicio.resultado_reserva(db, reserva_id, usuario, x_token_reserva))


@router.get("/boletos", response_model=MisBoletos, summary="Mis boletos agrupados por rifa, paginados (C9)")
def mis_boletos(
    estado: Literal["todos", "por_sortear", "sorteados"] = Query(default="todos"),
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> MisBoletos:
    return MisBoletos(**servicio.mis_boletos(db, usuario, estado, pag))


@router.get("/boletos/{boleto_id}", response_model=DetalleBoleto, summary="Detalle de mi boleto (C10)")
def detalle_boleto(
    boleto_id: uuid.UUID,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(obtener_db),
) -> DetalleBoleto:
    return DetalleBoleto(**servicio.detalle_boleto(db, boleto_id, usuario))


@router.get(
    "/verificador/{codigo}",
    response_model=Verificacion,
    tags=["Verificador"],
    summary="Verificador público de boletos, sin cuenta (C15)",
    dependencies=[Depends(limitar("verificador"))],
)
def verificar(codigo: str, db: Session = Depends(obtener_db)) -> Verificacion:
    return Verificacion(**servicio.verificar(db, codigo))
