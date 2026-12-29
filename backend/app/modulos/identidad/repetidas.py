"""Con qué otras cuentas coincide una verificación, para que una persona compare y cierre el caso.

    de(db, lector, verificacion, perfil) -> list[dict]      las cuentas que coinciden, con qué y sus fotos
    cuentas(db, rifador_id) -> list[Coincidencia]           lo mismo, sin fotos ni nombres
    misma_cara(db, rifador_id) -> list[UUID]                las de cara parecida que nadie ha mirado
    son_distintas(db, actor, verificacion_id, a, b)         gemelos o parecidos: no se vuelve a avisar

Se mira al abrir el caso, no se guarda: si la otra cuenta cambia, el panel lo ve. Nada de esto sale hacia el rifador.
"""

import uuid
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, aliased

from app.core import proveedores, reloj
from app.core.cifrado import NoAbre
from app.modulos.acceso import asignaciones
from app.modulos.acceso.modelos import Usuario
from app.modulos.identidad import caras_repetidas, fotos
from app.modulos.identidad.modelos import ParejaRevisada, PatronRostro
from app.modulos.identidad.rostro import MODELO_PATRON
from app.modulos.rifadores.modelos import (
    CuentaBancaria,
    EstadoVerificacion,
    PerfilRifador,
    TipoPersona,
    VerificacionIdentidad,
)
from app.modulos.rifas.modelos import Rifa

MAXIMO = 10
ESTADO = {
    EstadoVerificacion.SIN_ENVIAR: "Sin verificar",
    EstadoVerificacion.EN_REVISION_MANUAL: "En revisión",
    EstadoVerificacion.APROBADA: "Verificada",
    EstadoVerificacion.RECHAZADA: "Rechazada",
}


@dataclass
class Coincidencia:
    usuario_id: uuid.UUID
    coincide: list[str] = field(default_factory=list)  # documento, cara, cuenta_bancaria
    cara: str = "sin_comparar"  # misma, otra o sin_comparar


def _patrones(db: Session, usuarios: list[uuid.UUID]) -> dict[uuid.UUID, Any]:
    """El último patrón de cada persona. El que no abre, no se compara."""
    salida = {}
    for fila in db.scalars(
        select(PatronRostro)
        .where(PatronRostro.usuario_id.in_(usuarios), PatronRostro.modelo == MODELO_PATRON)
        .order_by(PatronRostro.creada_en)
    ):
        try:
            salida[fila.usuario_id] = caras_repetidas.abrir(fila)
        except NoAbre:
            continue
    return salida


def cuentas(db: Session, rifador_id: uuid.UUID) -> list[Coincidencia]:
    perfil = db.get(PerfilRifador, rifador_id)
    if perfil is None:
        return []
    halladas: dict[uuid.UUID, Coincidencia] = {}

    def anotar(ident: uuid.UUID, que: str) -> None:
        halladas.setdefault(ident, Coincidencia(ident)).coincide.append(que)

    if perfil.documento_numero:
        for ident in db.scalars(
            select(Usuario.id)
            .outerjoin(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
            .where(
                Usuario.id != rifador_id,
                or_(
                    PerfilRifador.documento_numero == perfil.documento_numero,
                    Usuario.numero_documento == perfil.documento_numero,
                ),
            )
            .limit(MAXIMO)
        ):
            anotar(ident, "documento")
    mio = _patrones(db, [rifador_id]).get(rifador_id)
    if mio is not None:
        for ident in caras_repetidas.parecidos(db, rifador_id, mio)[0][:MAXIMO]:
            anotar(ident, "cara")
    suya, otra = aliased(CuentaBancaria), aliased(CuentaBancaria)
    for ident in db.scalars(
        select(otra.rifador_id)
        .join(suya, suya.huella_numero == otra.huella_numero)
        .where(
            suya.rifador_id == rifador_id, suya.activa.is_(True), otra.activa.is_(True), otra.rifador_id != rifador_id
        )
        .distinct()
        .limit(MAXIMO)
    ):
        anotar(ident, "cuenta_bancaria")
    con_patron = _patrones(db, list(halladas)) if mio is not None and halladas else {}
    for c in halladas.values():
        if "cara" in c.coincide:
            c.cara = "misma"
        elif c.usuario_id in con_patron:
            c.cara = "otra"
    return sorted(halladas.values(), key=lambda c: -len(c.coincide))


def _pareja(a: uuid.UUID, b: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    return (a, b) if a < b else (b, a)


def misma_cara(db: Session, rifador_id: uuid.UUID) -> list[uuid.UUID]:
    """Con quién hay que comparar antes de aprobar. Quien tiene el mismo documento no cuenta: es la misma persona y
    lo dice «un solo perfil por persona»."""
    ya = caras_repetidas.distintas(db, rifador_id)
    return [
        c.usuario_id
        for c in cuentas(db, rifador_id)
        if "cara" in c.coincide and "documento" not in c.coincide and c.usuario_id not in ya
    ]


def son_distintas(db: Session, actor: Usuario, verificacion_id: uuid.UUID, a: uuid.UUID, b: uuid.UUID) -> None:
    """Sin commit."""
    uno, otro = _pareja(a, b)
    db.execute(
        insert(ParejaRevisada)
        .values(
            uno_id=uno,
            otro_id=otro,
            verificacion_id=verificacion_id,
            revisada_por=actor.id,
            revisada_en=reloj.ahora(),
        )
        .on_conflict_do_nothing(index_elements=["uno_id", "otro_id"])
    )


def al_eliminar_cuenta(db: Session, datos: dict[str, str]) -> None:
    ident = uuid.UUID(datos["usuario_id"])
    db.execute(delete(ParejaRevisada).where(or_(ParejaRevisada.uno_id == ident, ParejaRevisada.otro_id == ident)))


def de(db: Session, lector: Usuario, v: VerificacionIdentidad) -> list[dict[str, Any]]:
    salida = []
    for c in cuentas(db, v.rifador_id):
        u, p = db.get(Usuario, c.usuario_id), db.get(PerfilRifador, c.usuario_id)
        assert u is not None
        suya = db.scalar(
            select(VerificacionIdentidad)
            .where(VerificacionIdentidad.rifador_id == u.id)
            .order_by(VerificacionIdentidad.enviada_en.desc())
            .limit(1)
        )
        pareja = db.get(ParejaRevisada, _pareja(v.rifador_id, u.id))
        documento = p.documento_numero if p else u.numero_documento
        estado = EstadoVerificacion(p.estado_verificacion) if p else None
        quien = db.get(Usuario, pareja.revisada_por) if pareja else None
        salida.append(
            {
                "rifador_id": u.id,
                "usuario_codigo": u.codigo,
                "nombre_titular": p.nombre_titular if p else u.nombre_publico,
                "tipo": "comprador"
                if p is None
                else "empresa"
                if p.tipo_persona == TipoPersona.JURIDICA
                else "rifador",
                "documento": f"terminada en {documento[-4:]}" if documento else None,
                "ciudad": p.ciudad if p else None,
                "creada_en": u.creado_en.astimezone(reloj.ZONA_NEGOCIO),
                "verificacion_id": suya.id if suya else None,
                "estado": str(estado) if estado else None,
                "estado_visible": ESTADO[estado] if estado else "No es rifador",
                "rifas": db.scalar(select(func.count()).select_from(Rifa).where(Rifa.rifador_id == u.id)) or 0,
                "bloqueada": bool(proveedores.obtener("bloqueos_cuenta").cuenta_bloqueada(db, u.id)),
                "sancionada": bool(proveedores.obtener("sanciones").vigente(db, u.id)),
                "coincide": c.coincide,
                "cara": c.cara,
                "distintas": {
                    "por": asignaciones.persona(quien) if quien else None,
                    "en": pareja.revisada_en.astimezone(reloj.ZONA_NEGOCIO),
                }
                if pareja
                else None,
                "imagenes": fotos.para_revisar(db, lector, {v.rifador_id, u.id}, suya, suya.fotos_borradas_en)
                if suya
                else [],
            }
        )
    return salida
