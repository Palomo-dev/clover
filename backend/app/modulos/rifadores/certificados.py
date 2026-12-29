"""El certificado de Cámara de Comercio nuevo de una empresa ya verificada, y la persona que lo revisa.

    enviar(db, usuario, archivo_ref) -> None                       # hace commit
    ultima(db, rifador_id) -> RenovacionCertificado | None
    listar(db, pag, estado) -> (list[dict], total)                 # el más antiguo por revisar primero
    decidir(db, actor, id, decision, motivo_codigo, motivo_detalle) -> dict      # hace commit

- Mientras se revisa sigue vigente el anterior: la insignia y las rifas en venta no cambian.
- Al aprobarlo reemplaza al del perfil. Devuelto, el rifador lee el motivo y puede mandar otro.
- La cédula se renueva con la verificación y la certificación bancaria con la cuenta: no pasan por aquí.
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.core.proveedores import obtener as obtener_interfaz
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.rifadores import lecturas
from app.modulos.rifadores.modelos import EstadoRenovacion, PerfilRifador, RenovacionCertificado, TipoPersona
from app.modulos.rifadores.servicio import perfil_de

LISTA_DEVOLVER = "devolver_certificado"
ESTADO_VISIBLE = {
    EstadoRenovacion.EN_REVISION: "Por revisar",
    EstadoRenovacion.APROBADA: "Aprobado",
    EstadoRenovacion.DEVUELTA: "Devuelto",
}


def ultima(db: Session, rifador_id: uuid.UUID) -> RenovacionCertificado | None:
    return db.scalar(
        select(RenovacionCertificado)
        .where(RenovacionCertificado.rifador_id == rifador_id)
        .order_by(RenovacionCertificado.enviada_en.desc())
        .limit(1)
    )


def motivo_de(r: RenovacionCertificado) -> str | None:
    if r.motivo is None:
        return None
    partes = [r.motivo if r.motivo.endswith(".") else f"{r.motivo}.", r.motivo_detalle or ""]
    return " ".join(p for p in partes if p)


def enviar(db: Session, usuario: Usuario, archivo_ref: str) -> None:
    perfil = perfil_de(db, usuario.id, bloquear=True)
    if perfil.tipo_persona != TipoPersona.JURIDICA:
        raise Conflicto("CERTIFICADO_SOLO_EMPRESAS", "Este certificado solo lo mandan las empresas.")
    if not perfil.verificado:
        raise Conflicto("PERFIL_SIN_VERIFICAR", "Primero termina la verificación de tu cuenta.")
    previa = ultima(db, usuario.id)
    if previa is not None and previa.estado == EstadoRenovacion.EN_REVISION:
        raise Conflicto("CERTIFICADO_EN_REVISION", "Ya estamos revisando el certificado que mandaste.")
    referencia = archivo_ref.strip()
    if not referencia.startswith(archivos.PREFIJO_REFERENCIA):
        raise ErrorClover("ARCHIVO_INVALIDO", "Sube el certificado antes de enviarlo.", 422, {"campo": "archivo_ref"})
    archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.CERTIFICADO_CAMARA})
    usada = db.scalar(select(RenovacionCertificado.id).where(RenovacionCertificado.archivo_ref == referencia).limit(1))
    if usada or perfil.certificado_camara_ref == referencia:
        raise Conflicto("CERTIFICADO_REPETIDO", "Ese archivo ya lo habías mandado. Sube el nuevo.")
    lectura = lecturas.revisar_camara(
        db,
        usuario,
        referencia,
        perfil.nombre_titular,
        perfil.nit or "",
        perfil.representante_nombre,
        perfil.documento_numero,
        "archivo_ref",
    )
    r = RenovacionCertificado(
        rifador_id=usuario.id,
        archivo_ref=referencia,
        lectura=lectura,
        estado=EstadoRenovacion.EN_REVISION,
        enviada_en=reloj.ahora(),
    )
    db.add(r)
    db.flush()
    auditoria.registrar(db, "rifador.certificado_enviado", "certificado", r.id, usuario, {"archivo": referencia})
    db.commit()


def _fila(db: Session, r: RenovacionCertificado) -> dict[str, Any]:
    perfil, persona = db.get(PerfilRifador, r.rifador_id), db.get(Usuario, r.rifador_id)
    assert perfil is not None
    quien = db.get(Usuario, r.resuelta_por) if r.resuelta_por else None
    anterior = perfil.certificado_camara_ref
    if anterior == r.archivo_ref or not (anterior or "").startswith(archivos.PREFIJO_REFERENCIA):
        anterior = None
    en_archivo = r.archivo_ref.startswith(archivos.PREFIJO_REFERENCIA)
    return {
        "id": r.id,
        "estado": r.estado,
        "estado_visible": ESTADO_VISIBLE[EstadoRenovacion(r.estado)],
        "usuario_codigo": persona.codigo if persona else None,
        "nombre_titular": perfil.nombre_titular,
        "nit": perfil.nit,
        "representante_nombre": perfil.representante_nombre,
        "certificado_url": f"/archivos/{r.archivo_ref}/contenido" if en_archivo else None,
        "certificado_actual_url": f"/archivos/{anterior}/contenido" if anterior else None,
        "lectura": r.lectura,
        "enviada_en": reloj.en_zona(r.enviada_en),
        "resuelta_en": reloj.en_zona(r.resuelta_en),
        "motivo": r.motivo,
        "motivo_detalle": r.motivo_detalle,
        "revisada_por": f"{quien.nombres or ''} {quien.apellidos or ''}".strip() or quien.codigo if quien else None,
    }


def listar(db: Session, pag: Paginacion, estado: str) -> tuple[list[dict[str, Any]], int]:
    filtro = [] if estado == "todas" else [RenovacionCertificado.estado == estado]
    total = db.scalar(select(func.count()).select_from(RenovacionCertificado).where(*filtro)) or 0
    q = (
        select(RenovacionCertificado)
        .where(*filtro)
        .order_by(RenovacionCertificado.enviada_en, RenovacionCertificado.id)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    return [_fila(db, r) for r in db.scalars(q)], total


def decidir(
    db: Session,
    actor: Usuario,
    renovacion_id: uuid.UUID,
    decision: str,
    motivo_codigo: str | None = None,
    motivo_detalle: str | None = None,
) -> dict[str, Any]:
    vista = db.get(RenovacionCertificado, renovacion_id)
    if vista is None:
        raise NoEncontrado("No encontramos ese certificado.", "CERTIFICADO_NO_ENCONTRADO")
    if vista.rifador_id == actor.id:
        raise SinPermiso("No puedes revisar tu propio certificado. Pásalo a otra persona del equipo.")
    perfil = perfil_de(db, vista.rifador_id, bloquear=True)
    r = db.get(RenovacionCertificado, renovacion_id, with_for_update=True, populate_existing=True)
    assert r is not None
    if r.estado != EstadoRenovacion.EN_REVISION:
        raise Conflicto("CASO_YA_RESUELTO", "Este certificado ya se revisó.")
    datos: dict[str, Any] = {"rifador_id": str(r.rifador_id), "archivo": r.archivo_ref}
    if decision == "aprobar":
        datos["reemplaza"] = perfil.certificado_camara_ref
        r.estado = EstadoRenovacion.APROBADA
        perfil.certificado_camara_ref, perfil.certificado_lectura = r.archivo_ref, r.lectura
        accion, titulo = "rifador.certificado_aprobado", "Aprobamos tu certificado nuevo"
        texto = "Ya reemplaza al anterior en tus documentos."
    else:
        motivo = motivos.validar(db, LISTA_DEVOLVER, motivo_codigo, motivo_detalle)
        r.estado = EstadoRenovacion.DEVUELTA
        r.motivo_codigo, r.motivo = motivo.codigo, motivo.texto
        r.motivo_detalle = (motivo_detalle or "").strip() or None
        datos |= {"motivo_codigo": motivo.codigo, "motivo_detalle": r.motivo_detalle}
        accion, titulo = "rifador.certificado_devuelto", "Manda otra vez tu certificado"
        texto = f"{motivo_de(r)} Mientras tanto sigue vigente el anterior."
    r.resuelta_en, r.resuelta_por = reloj.ahora(), actor.id
    auditoria.registrar(db, accion, "certificado", r.id, actor, datos)
    obtener_interfaz("avisos").avisar(
        db, r.rifador_id, "identidad", titulo, texto, app="rifadores", enlace=("mis_documentos", {})
    )
    db.commit()
    db.refresh(r)
    aprobado = r.estado == EstadoRenovacion.APROBADA
    mensaje = "Certificado aprobado." if aprobado else "Certificado devuelto. Le avisamos al rifador qué debe corregir."
    return {"mensaje": mensaje, "certificado": _fila(db, r)}
