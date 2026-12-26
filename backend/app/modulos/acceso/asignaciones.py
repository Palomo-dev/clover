"""Pasarle un perfil, una rifa o una autorización a otra persona del equipo (A3, A4, A5).

pasar(db, actor, tipo, objeto, responsable, motivo_codigo, motivo_detalle, *, interesado) -> dict  # hace commit
responsables(db, tipo, objetos) -> {objeto: Persona}  # para las colas
personas(db, tipo) -> [Persona + roles]  # a quién se le puede

Solo se le pasa a quien pueda atenderlo y no tenga interés en el caso. Es para repartirse el trabajo: no le quita el
permiso a nadie. Quien es dueño del objeto (rifadores, rifas) comprueba antes que el caso siga abierto.
"""

import uuid
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import AsignacionPanel, TipoAsignacion, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos

LISTA = "pasar_caso"
PERMISO = {
    TipoAsignacion.PERFIL: "perfiles.decidir",
    TipoAsignacion.RIFA: "rifas.decidir",
    TipoAsignacion.AUTORIZACION: "autorizaciones.tramitar",
}
ENTIDAD = {
    TipoAsignacion.PERFIL: "verificacion_identidad",
    TipoAsignacion.RIFA: "rifa",
    TipoAsignacion.AUTORIZACION: "rifa",
}


def persona(u: Usuario | None) -> dict[str, Any] | None:
    if u is None:
        return None
    nombre = " ".join(x for x in (u.nombres, u.apellidos) if x) or u.alias or u.usuario_panel or u.codigo
    return {"id": str(u.id), "codigo": u.codigo, "nombre": nombre, "clave": u.usuario_panel}


def buscar(db: Session, ident: str) -> Usuario:
    ident = ident.strip()
    try:
        filtro = Usuario.id == uuid.UUID(ident)
    except ValueError:
        filtro = or_(Usuario.codigo == ident.upper(), Usuario.usuario_panel == ident.lower())
    u = db.scalar(select(Usuario).where(filtro))
    if u is None or not permisos.tiene_acceso_panel(u):
        raise NoEncontrado("No encontramos a esa persona en el equipo.", "PERSONA_NO_ENCONTRADA")
    return u


def _vigentes(db: Session, tipo: str, objetos: list[str]) -> dict[str, uuid.UUID]:
    if not objetos:
        return {}
    filas = db.execute(
        select(AsignacionPanel.objeto, AsignacionPanel.responsable_id)
        .distinct(AsignacionPanel.objeto)
        .where(AsignacionPanel.tipo == tipo, AsignacionPanel.objeto.in_(objetos))
        .order_by(AsignacionPanel.objeto, AsignacionPanel.asignada_en.desc())
    )
    return {objeto: responsable for objeto, responsable in filas}


def responsables(db: Session, tipo: str, objetos: list[str]) -> dict[str, dict[str, Any]]:
    vigentes = _vigentes(db, tipo, objetos)
    if not vigentes:
        return {}
    gente = {u.id: persona(u) for u in db.scalars(select(Usuario).where(Usuario.id.in_(set(vigentes.values()))))}
    return {objeto: gente[id_] for objeto, id_ in vigentes.items()}


def personas(db: Session, tipo: str) -> list[dict[str, Any]]:
    return [
        {**persona(u), "roles": permisos.roles_panel(u)}
        for u in permisos.personas_con(db, PERMISO[TipoAsignacion(tipo)])
    ]


def pasar(
    db: Session,
    actor: Usuario,
    tipo: str,
    objeto: str,
    responsable: str | None,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
    *,
    interesado: uuid.UUID,
) -> dict[str, Any]:
    """`interesado`: de quién es el perfil o la rifa. Sin `responsable`, queda a nombre de quien lo pide."""
    tipo = TipoAsignacion(tipo)
    permisos.exigir(db, actor, PERMISO[tipo])
    motivo = motivos.validar(db, LISTA, motivo_codigo, motivo_detalle)
    nuevo = buscar(db, responsable) if responsable and responsable.strip() else actor
    if nuevo.id == interesado:
        raise Conflicto("RESPONSABLE_CON_INTERES", "Este caso es de esa persona: lo atiende alguien más del equipo.")
    if nuevo.id not in {u.id for u in permisos.personas_con(db, PERMISO[tipo])}:
        raise ErrorClover(
            "RESPONSABLE_SIN_PERMISO",
            f"El rol de {persona(nuevo)['nombre']} no puede atender este caso. Elige a otra persona.",
            422,
            detalles={"campo": "responsable", "permiso": PERMISO[tipo]},
        )
    antes = _vigentes(db, tipo, [objeto]).get(objeto)
    if antes == nuevo.id:
        raise Conflicto("YA_ES_RESPONSABLE", f"El caso ya está a nombre de {persona(nuevo)['nombre']}.")
    fila = AsignacionPanel(
        tipo=tipo,
        objeto=objeto,
        responsable_id=nuevo.id,
        por_id=actor.id,
        motivo_codigo=motivo.codigo,
        motivo_detalle=(motivo_detalle or "").strip(),
        asignada_en=reloj.ahora(),
    )
    db.add(fila)
    auditoria.registrar(
        db,
        "panel.caso_asignado",
        ENTIDAD[tipo],
        objeto,
        actor,
        {
            "tipo": str(tipo),
            "responsable": nuevo.codigo,
            "antes": str(antes) if antes else None,
            "motivo_codigo": motivo.codigo,
            "motivo": fila.motivo_detalle,
        },
    )
    db.commit()
    return {
        "tipo": str(tipo),
        "objeto": objeto,
        "responsable": persona(nuevo),
        "por": persona(actor),
        "motivo": {"codigo": motivo.codigo, "texto": motivo.texto, "detalle": fila.motivo_detalle},
        "cuando": reloj.en_zona(fila.asignada_en),
        "mensaje": "El caso quedó a tu nombre."
        if nuevo.id == actor.id
        else f"Le pasaste el caso a {persona(nuevo)['nombre']}.",
    }
