"""Las descargas del panel: lo que se radica ante la autoridad y las decisiones de dos personas.

Traen datos personales: cada descarga queda en la bitácora (`documento.descargado`), sin copiar esos datos.
"""

import hashlib
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pb
from app.core.errores import Conflicto, NoEncontrado
from app.documentos import autoridad
from app.documentos.archivos import nombre
from app.documentos.datos import fecha_hora
from app.documentos.piezas import plano
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.dinero_entrega import giros
from app.modulos.documentos import armar, de_finanzas, de_garantias
from app.modulos.documentos.de_rifador import reporte_previo
from app.modulos.documentos.servicio import (
    Listo,
    acta_de,
    consecutivo,
    declaracion_de,
    en_lista,
    entrega_de_rifa,
    filas_de_entrega,
    reglamento,
)
from app.modulos.operador.modelos import TipoTramite, TramiteOperador
from app.modulos.pagos.modelos import Pago
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import ciclo, garantias, premios
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa
from app.modulos.sorteos.modelos import Liquidacion

E = EstadoRifa
# Ya la aprobó Clover: desde ahí se arma el expediente.
CON_EXPEDIENTE = (E.APROBADA, E.RADICADA, E.AUTORIZADA, E.EN_VENTA, E.VENTAS_CERRADAS, E.GANADOR_NO_VENDIDO)
CON_EXPEDIENTE += (E.SORTEADA, E.PREMIO_ENTREGADO, E.LIQUIDADA)


def rifa(db: Session, codigo: str, lector: Usuario) -> Rifa:
    """Quien solo fiscaliza ve las rifas radicadas, igual que en el resto de su panel."""
    r = ciclo.obtener(db, codigo)
    if permisos.es_solo_lectura(lector) and r.radicado is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return r


def anotar(db: Session, actor: Usuario, entidad: str, entidad_id: str, documento: str, formato: str = "pdf") -> None:
    auditoria.registrar(
        db, "documento.descargado", entidad, entidad_id, actor, {"documento": documento, "formato": formato}
    )
    db.commit()


def _con_autorizacion(r: Rifa) -> None:
    if garantias.es_verificada(r):
        raise NoEncontrado(
            "Esta rifa es «Verificada por Clover»: no tiene trámite ante un operador ni derechos pagados.",
            "RIFA_SIN_TRAMITE",
        )


def _expediente(db: Session, r: Rifa) -> list[tuple[str, str, int | None, str]]:
    """Cada archivo con su huella. El que no está guardado de verdad sale con «—»."""
    refs: list[tuple[str, str]] = []
    perfil = db.get(PerfilRifador, r.rifador_id)
    if perfil is not None and perfil.certificado_camara_ref:
        refs.append(("Certificado de Cámara de Comercio", perfil.certificado_camara_ref))
    lista = premios.de_rifa(db, r.id)
    orden = {p.id: p.orden for p in lista}
    for ev in db.scalars(
        select(EvidenciaRifa)
        .where(EvidenciaRifa.rifa_id == r.id, EvidenciaRifa.tipo.in_(premios.DOCUMENTOS))
        .order_by(EvidenciaRifa.orden, EvidenciaRifa.creada_en)
    ):
        cual = f" · premio {orden[ev.premio_id]}" if len(lista) > 1 and ev.premio_id in orden else ""
        refs.append((f"{premios.NOMBRE_PAPEL[ev.tipo]}{cual}", ev.archivo_ref))
    if r.poliza_documento_ref:
        refs.append(("Garantía de cumplimiento", r.poliza_documento_ref))
    guardados = {
        a.referencia: a
        for a in db.scalars(
            select(Archivo).where(Archivo.referencia.in_([ref for _, ref in refs]), Archivo.eliminado_en.is_(None))
        )
    }
    salida: list[tuple[str, str, int | None, str]] = [
        (titulo, a.nombre_original if (a := guardados.get(ref)) else ref, None, a.sha256 if a else "—")
        for titulo, ref in refs
    ]
    regla = reglamento(db, r)
    salida.append(("Reglamento", regla.nombre, None, hashlib.sha256(regla.hacer()).hexdigest()))
    return salida


def solicitud(db: Session, r: Rifa) -> Listo:
    _con_autorizacion(r)
    if r.estado not in CON_EXPEDIENTE:
        raise NoEncontrado("El expediente se arma cuando Clover aprueba la rifa.", "EXPEDIENTE_SIN_ARMAR")
    codigo = f"SA-{consecutivo(r)}"

    def hacer() -> bytes:
        params = armar.reglas(db, r)
        d = armar.rifa(db, r, completo=True)
        d.representante = d.representante or d.rifador  # una persona se representa a sí misma
        radicado = db.scalar(
            select(TramiteOperador.creado_en)
            .where(TramiteOperador.rifa_id == r.id, TramiteOperador.tipo == TipoTramite.RADICAR_RIFA)
            .order_by(TramiteOperador.creado_en.desc())
            .limit(1)
        )
        persona = db.get(Usuario, r.rifador_id)
        return autoridad.solicitud(
            d,
            codigo=codigo,
            ante="Operador autorizado",
            cuando=armar.dia(radicado) or reloj.hoy_bogota(),
            documentos=_expediente(db, r),
            contacto=plano(persona.correo) if persona and persona.correo else armar.SIN_DATO,
            derechos=r.derechos_pagados,
            tarifa=formato_pb(params.derechos_explotacion_pb),
            premio_minimo=formato_pb(params.premio_minimo_pb),
        )

    return Listo(nombre("solicitud-autorizacion", r.codigo, ext="pdf"), hacer)


def derechos(db: Session, r: Rifa) -> Listo:
    _con_autorizacion(r)
    if not r.derechos_pagados:
        raise NoEncontrado("Esta rifa todavía no tiene derechos de explotación pagados.", "DERECHOS_SIN_PAGAR")
    pagados = r.derechos_pagados

    def hacer() -> bytes:
        params = armar.reglas(db, r)
        pago = (
            db.scalar(select(Pago).where(Pago.referencia == r.pago_previo_referencia))
            if r.pago_previo_referencia
            else None
        )
        liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == r.id))
        giro = giros.de_rifas(db, [r.id]).get(r.id)
        return autoridad.comprobante_derechos(
            armar.rifa(db, r, completo=True),
            codigo=r.comprobante_derechos or f"DE-{consecutivo(r)}",
            vendido=liq.ventas if liq else None,
            pagado=pago.resuelto_en if pago else None,
            girado=giro.girado_en if giro else None,
            movimiento=pago.referencia if pago else armar.SIN_DATO,
            medio=armar.MEDIO.get(pago.medio or "", pago.medio or armar.SIN_DATO) if pago else armar.SIN_DATO,
            derechos=pagados,
            causados=liq.derechos_causados if liq else None,
            tarifa=formato_pb(params.derechos_explotacion_pb),
        )

    return Listo(nombre("derechos", r.codigo, ext="pdf"), hacer)


def acta_entrega(db: Session, r: Rifa, premio: uuid.UUID | None = None) -> Listo:
    return acta_de(db, entrega_de_rifa(db, r, premio), para="autoridad")


def declaracion(db: Session, r: Rifa, premio: uuid.UUID | None = None) -> Listo:
    return declaracion_de(db, entrega_de_rifa(db, r, premio), para="autoridad")


def quien_exporta(actor: Usuario) -> str:
    return f"Clover · {actor.usuario_panel or actor.codigo}"


def acta_control(db: Session, ident: str, lector: Usuario) -> Listo:
    from app.modulos.aprobaciones import servicio as aprobaciones

    ap = aprobaciones.salida(db, aprobaciones.obtener(db, ident), lector)
    segunda = ap["segunda"]
    if ap["estado"] != "aprobada" or segunda is None:
        raise Conflicto("DECISION_SIN_APROBAR", "El acta sale cuando la segunda persona aprueba el pedido.")

    def quien(p: dict[str, Any] | None) -> str:
        return (p or {}).get("nombre") or (p or {}).get("clave") or armar.SIN_DATO

    def clave(p: dict[str, Any] | None) -> str:
        return (p or {}).get("clave") or (p or {}).get("codigo") or armar.SIN_DATO

    primera = ap["primera"]
    cuando: datetime = segunda["cuando"]
    motivo = [t for t in (ap["motivo"]["texto"], ap["motivo"]["detalle"], segunda["nota"]) if t]
    asunto = " · ".join(t for t in (ap["titulo"], ap["rifa_codigo"] or ap["objeto_id"]) if t)
    return Listo(
        nombre("acta-control", ap["codigo"], ext="pdf"),
        lambda: autoridad.acta_control(
            titulo="Acta de control",
            codigo=ap["codigo"],
            asunto=asunto,
            cuando=cuando,
            datos=[
                ("Qué se decidió", plano(ap["titulo"])),
                ("Sobre", plano(ap["rifa_codigo"] or ap["objeto_id"] or armar.SIN_DATO)),
                ("Pidió", f"{plano(clave(primera['quien']))} · {fecha_hora(primera['cuando'])}"),
                ("Aprobó", f"{plano(clave(segunda['quien']))} · {fecha_hora(cuando)}"),
            ],
            decision=". ".join(t.strip().rstrip(".") for t in motivo) + "." if motivo else armar.SIN_DATO,
            personas=[
                (quien(primera["quien"]), "Pidió la decisión", fecha_hora(primera["cuando"])),
                (quien(segunda["quien"]), "Aprobó la decisión", fecha_hora(cuando)),
            ],
        ),
    )


def _de_entrega(db: Session, r: Rifa, base: str) -> list[dict[str, Any]]:
    return filas_de_entrega(
        db,
        r,
        base,
        [
            (
                "acta_entrega",
                "Acta de entrega",
                "Qué se entregó, cuándo, dónde y las firmas.",
                "acta-entrega",
                lambda premio: acta_entrega(db, r, premio),
            ),
            (
                "declaracion",
                "Declaración jurada, texto para firmar",
                "Lo que declara quien ganó. No es la copia firmada.",
                "declaracion",
                lambda premio: declaracion(db, r, premio),
            ),
        ],
    )


def lista(db: Session, r: Rifa, lector: Usuario) -> list[dict[str, Any]]:
    base = f"/admin/rifas/{r.codigo}"
    ve = permisos.permisos_de(db, lector)
    salida = []
    if not garantias.es_verificada(r):
        if {"autorizaciones.ver", "fiscalizacion.ver"} & ve:
            salida.append(
                en_lista(
                    "solicitud_autorizacion",
                    "Solicitud de autorización",
                    "La carátula del expediente, con la huella de cada archivo.",
                    f"{base}/solicitud-autorizacion",
                    lambda: solicitud(db, r),
                )
            )
        if {"finanzas.ver", "fiscalizacion.ver"} & ve:
            salida.append(
                en_lista(
                    "derechos",
                    "Comprobante de derechos",
                    "Los derechos de explotación pagados y su ajuste.",
                    f"{base}/derechos",
                    lambda: derechos(db, r),
                )
            )
    if {"sorteos.ver", "fiscalizacion.ver"} & ve:
        salida.append(
            en_lista(
                "reporte_previo_autoridad",
                "Reporte antes del sorteo, para la autoridad",
                "Con nombre y documento terminado en… Es confidencial: la descarga queda en la bitácora.",
                f"{base}/reporte-previo-autoridad",
                lambda: reporte_previo(db, r, "xlsx", para_autoridad=True),
                ("pdf", "xlsx"),
            )
        )
    if {"entregas.ver", "fiscalizacion.ver"} & ve:
        salida += _de_entrega(db, r, base)
    if {"finanzas.ver", "fiscalizacion.ver"} & ve:
        salida.append(
            en_lista(
                "partidas",
                "Partidas de la conciliación",
                "Lo que no cuadra entre Clover y la pasarela, con alias.",
                f"{base.replace('/rifas/', '/finanzas/conciliacion/')}/partidas",
                lambda: de_finanzas.exigir_conciliable(r),
                ("pdf", "xlsx", "csv"),
            )
        )
    if {"respaldos.ver", "fiscalizacion.ver"} & ve:
        salida += de_garantias.lista(db, r)
    if {"regalos.ver", "fiscalizacion.ver"} & ve:
        salida += de_garantias.lista_regalos(db, r)
    return salida
