"""R18 · Historial y cuenta: rifas terminadas y documentos del rifador (solo lectura).

Contrato:
    historial(db, usuario, pag) -> Pagina[dict]   # rifas sorteadas, con premio entregado o liquidadas
    documentos(db, usuario) -> dict               # certificado de Cámara, identidad, certificación, pólizas

Los casos de soporte (segmento «Soporte») son de otra ronda. Nada sensible sale de aquí: de la cuenta
bancaria solo los últimos 4 dígitos; del documento de identidad, nada.
"""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.modelos import Archivo
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo.modelos import Loteria
from app.modulos.rifadores import certificados
from app.modulos.rifadores.modelos import (
    EstadoRenovacion,
    EstadoVerificacion,
    PerfilRifador,
    TipoPersona,
    VerificacionIdentidad,
)
from app.modulos.rifadores.servicio import cuenta_activa, perfil_de
from app.modulos.rifas import catalogo_publico, garantias
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, ModoPoliza, Rifa
from app.modulos.sorteos.modelos import Sorteo

ESTADOS_HISTORIAL = (EstadoRifa.SORTEADA, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)

ESTADO_DOCUMENTO_VISIBLE = {
    "verificado": "Verificado",
    "en_revision": "En revisión",
    "rechazado": "Rechazado",
    "pendiente": "Pendiente",
    "vigente": "Vigente",
    "vencida": "Vencida",
}


def _bog(instante: datetime | None) -> datetime | None:
    return instante.astimezone(reloj.ZONA_NEGOCIO) if instante else None


def _fecha(valor: date | datetime) -> str:
    if isinstance(valor, datetime):
        valor = valor.astimezone(reloj.ZONA_NEGOCIO).date()
    return f"{valor:%d/%m/%Y}"


def _miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


# ---- Rifas anteriores ---------------------------------------------------------------------------------


def historial(db: Session, usuario: Usuario, pag: Paginacion) -> Pagina[dict[str, Any]]:
    perfil = perfil_de(db, usuario.id)
    filtro = (Rifa.rifador_id == perfil.usuario_id, Rifa.estado.in_(ESTADOS_HISTORIAL))
    total = db.scalar(select(func.count()).select_from(Rifa).where(*filtro)) or 0
    rifas = list(
        db.scalars(
            select(Rifa)
            .where(*filtro)
            .order_by(Rifa.fecha_sorteo.desc().nulls_last(), Rifa.codigo.desc())
            .offset(pag.desde)
            .limit(pag.por_pagina)
        )
    )
    ids = [r.id for r in rifas]
    vendidos = numeros.ventas(db, ids)
    portadas = catalogo_publico.portadas(db, ids)
    loterias = {lot.codigo: lot.nombre for lot in db.scalars(select(Loteria))}
    # Sorteo que dio ganador (puede ser el segundo intento si el primer número no se vendió).
    ganadores: dict[uuid.UUID, tuple[int, datetime]] = {}
    if ids:
        for rifa_id, numero, fecha in db.execute(
            select(Sorteo.rifa_id, Boleto.numero, Sorteo.fecha_sorteo)
            .join(Boleto, Boleto.id == Sorteo.boleto_ganador_id)
            .where(Sorteo.rifa_id.in_(ids))
        ):
            ganadores[rifa_id] = (numero, fecha)
    entregas: dict[uuid.UUID, datetime] = {}
    if ids:
        for rifa_id, cuando in db.execute(
            select(HistorialEstadoRifa.rifa_id, func.min(HistorialEstadoRifa.ocurrido_en))
            .where(HistorialEstadoRifa.rifa_id.in_(ids), HistorialEstadoRifa.hacia == EstadoRifa.PREMIO_ENTREGADO)
            .group_by(HistorialEstadoRifa.rifa_id)
        ):
            entregas[rifa_id] = cuando

    items = []
    for r in rifas:
        vendidos_r = vendidos.get(r.id, (0, 0))[0]
        ganador = ganadores.get(r.id)
        fecha_sorteo = ganador[1] if ganador else r.fecha_sorteo
        loteria = loterias.get(r.loteria_codigo or "")
        numero = numeros.formato_numero(ganador[0], r.cantidad_boletos) if ganador else None
        entrega = entregas.get(r.id)
        ganador_texto = None
        if numero:
            ganador_texto = f"Ganó el N.º {numero}" + (f" · Premio entregado {_fecha(entrega)}" if entrega else "")
        items.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "portada": portadas.get(r.id),
                "estado": r.estado,
                "estado_visible": garantias.estado_visible(r),
                "nivel_garantias": r.nivel_garantias,
                "fecha_sorteo": _bog(fecha_sorteo),
                "loteria": loteria,
                "cantidad_boletos": r.cantidad_boletos,
                "precio_boleto": r.precio_boleto,
                "vendidos": vendidos_r,
                "ganador_numero": numero,
                "entrega_fecha": _bog(entrega),
                "boletos_texto": (
                    f"{_miles(r.cantidad_boletos or 0)} boletos a {formato_pesos(r.precio_boleto or 0, r.moneda)} · "
                    f"{_miles(vendidos_r)} vendidos"
                ),
                "sorteo_texto": (
                    f"Sorteo {_fecha(fecha_sorteo)}" + (f" · {loteria}" if loteria else "") if fecha_sorteo else None
                ),
                "ganador_texto": ganador_texto,
            }
        )
    return pag.armar(items, total)


# ---- Documentos ---------------------------------------------------------------------------------------


def _documento(
    tipo: str,
    nombre: str,
    grupo: str,
    estado: str,
    fecha: datetime | None,
    detalle: str | None,
    vence: date | None = None,
    rifa: Rifa | None = None,
    archivo_ref: str | None = None,
) -> dict[str, Any]:
    return {
        "tipo": tipo,
        "nombre": nombre,
        "grupo": grupo,
        "estado": estado,
        "estado_visible": ESTADO_DOCUMENTO_VISIBLE[estado],
        "fecha": _bog(fecha),
        "vence": vence,
        "detalle": detalle,
        "rifa_codigo": rifa.codigo if rifa else None,
        "rifa_nombre": rifa.nombre_premio if rifa else None,
        "archivo_ref": archivo_ref,
    }


def _suyo(db: Session, referencia: str | None, usuario_id: uuid.UUID) -> str | None:
    """La referencia solo si es un archivo guardado de este rifador: la que él mismo puede bajar."""
    if not referencia or not referencia.startswith("ARC-"):
        return None
    return db.scalar(
        select(Archivo.referencia).where(
            Archivo.referencia == referencia, Archivo.propietario_id == usuario_id, Archivo.eliminado_en.is_(None)
        )
    )


def _fecha_archivo(db: Session, referencia: str | None, por_defecto: datetime | None) -> datetime | None:
    """Si la referencia es un archivo subido (ARC-…), su fecha de carga; si no (texto de ensayo), la otra."""
    if referencia and referencia.startswith("ARC-"):
        subido = db.scalar(select(Archivo.creado_en).where(Archivo.referencia == referencia))
        if subido is not None:
            return subido
    return por_defecto


_ESTADO_IDENTIDAD = {
    EstadoVerificacion.APROBADA: "verificado",
    EstadoVerificacion.EN_REVISION_MANUAL: "en_revision",
    EstadoVerificacion.RECHAZADA: "rechazado",
    EstadoVerificacion.SIN_ENVIAR: "pendiente",
}


def documentos(db: Session, usuario: Usuario) -> dict[str, Any]:
    perfil: PerfilRifador = perfil_de(db, usuario.id)
    juridica = perfil.tipo_persona == TipoPersona.JURIDICA
    salida: list[dict[str, Any]] = []

    if perfil.certificado_camara_ref:
        fecha = _fecha_archivo(db, perfil.certificado_camara_ref, perfil.creado_en)
        nueva = certificados.ultima(db, perfil.usuario_id)
        salida.append(
            _documento(
                "certificado_camara",
                "Certificado de cámara de comercio",
                "empresa",
                "verificado" if perfil.verificado else "en_revision",
                fecha,
                f"Subido {_fecha(fecha)}" if fecha else None,
                archivo_ref=_suyo(db, perfil.certificado_camara_ref, perfil.usuario_id),
            )
            | {
                "renovacion": {
                    "estado": nueva.estado,
                    "enviada_en": _bog(nueva.enviada_en),
                    "motivo": certificados.motivo_de(nueva),
                }
                if nueva is not None and nueva.estado != EstadoRenovacion.APROBADA
                else None
            }
        )

    ultima = db.scalar(
        select(VerificacionIdentidad)
        .where(VerificacionIdentidad.rifador_id == perfil.usuario_id)
        .order_by(VerificacionIdentidad.enviada_en.desc())
        .limit(1)
    )
    estado_id = _ESTADO_IDENTIDAD[EstadoVerificacion(perfil.estado_verificacion)]
    fecha_id = perfil.verificado_en or (ultima.resuelta_en or ultima.enviada_en if ultima else None)
    quien = perfil.representante_nombre if juridica else perfil.nombre_titular
    detalle_id = quien
    if fecha_id is not None:
        verbo = {"verificado": "Verificada", "en_revision": "Enviada", "rechazado": "Rechazada"}.get(estado_id)
        detalle_id = f"{quien} · {verbo} {_fecha(fecha_id)}" if verbo else quien
    salida.append(
        _documento(
            "verificacion_identidad",
            "Cédula del representante legal" if juridica else "Tu cédula",
            "empresa",
            estado_id,
            fecha_id,
            detalle_id,
        )
    )

    cuenta = cuenta_activa(db, perfil.usuario_id)
    if cuenta is not None:
        fecha = _fecha_archivo(db, cuenta.certificacion_ref, cuenta.creada_en)
        salida.append(
            _documento(
                "certificacion_bancaria",
                "Certificación bancaria",
                "empresa",
                {"confirmada": "verificado", "devuelta": "rechazado"}.get(cuenta.estado, "en_revision"),
                fecha,
                f"Cuenta terminada en {cuenta.ultimos4}" + (f" · {_fecha(fecha)}" if fecha else ""),
                archivo_ref=_suyo(db, cuenta.certificacion_ref, perfil.usuario_id),
            )
        )

    hoy = reloj.hoy_bogota()
    polizas = db.scalars(
        select(Rifa)
        .where(
            Rifa.rifador_id == perfil.usuario_id,
            Rifa.poliza_modo.in_((ModoPoliza.ALIADA, ModoPoliza.PROPIA)),
            Rifa.estado.not_in((EstadoRifa.BORRADOR, EstadoRifa.CANCELADA)),
        )
        .order_by(Rifa.enviada_en.desc().nulls_last(), Rifa.codigo.desc())
    )
    for r in polizas:
        numero = f"Póliza N.º {r.poliza_numero}" if r.poliza_numero else "Póliza"
        quien_emite = r.poliza_aseguradora or ("Póliza propia" if r.poliza_modo == ModoPoliza.PROPIA else None)
        vigente = r.poliza_vigente_hasta is not None and r.poliza_vigente_hasta >= hoy
        salida.append(
            _documento(
                "poliza",
                numero,
                "rifas",
                "vigente" if vigente else "vencida",
                r.enviada_en,
                " · ".join(x for x in (r.nombre_premio, quien_emite) if x) or None,
                r.poliza_vigente_hasta,
                r,
                _suyo(db, r.poliza_documento_ref, perfil.usuario_id),
            )
        )
    return {"items": salida, "total": len(salida)}
