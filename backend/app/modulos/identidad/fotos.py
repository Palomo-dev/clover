"""Las fotos de una verificación: quién las ve en el panel y cuándo se borran.

- Las ven solo los roles que deciden perfiles, y nadie ve aquí las suyas. Cada foto que se abre queda en la bitácora.
- Las del alta de rifadores se borran a los `DIAS_FOTOS` de enviadas, que es lo que dicen las apps, si ya se decidió.
  Las de quien gana, `identidad_ganador_retencion_meses` después de cerrar la entrega.
  El patrón cifrado de la cara se borra con ellas.
- Las que nadie envió también se borran a los `DIAS_FOTOS`.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import or_, select, union_all
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad import caras_repetidas

DIAS_FOTOS = 90
CODIGOS = ("cedula_frente", "cedula_reverso", "selfie")
TANDA = 100


def _columnas() -> list[Any]:
    from app.modulos.dinero_entrega.modelos import VerificacionGanador
    from app.modulos.rifadores.modelos import VerificacionIdentidad

    return [getattr(m, f"{c}_ref") for m in (VerificacionIdentidad, VerificacionGanador) for c in CODIGOS]


def en_uso(db: Session, referencia: str) -> bool:
    """¿Va en una verificación enviada? Entonces quien la subió ya no la puede borrar."""
    return any(db.scalar(select(c).where(c == referencia).limit(1)) is not None for c in _columnas())


def para_guardar(db: Session, usuario: Usuario, referencia: str | None) -> str | None:
    """La referencia, si es un archivo suyo. Los textos de prueba de otros proveedores no se guardan."""
    archivo = archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.IDENTIDAD})
    return archivo.referencia if archivo is not None else None


def para_revisar(
    db: Session, lector: Usuario, duenos: set[uuid.UUID], verificacion: Any, borradas_en: datetime | None
) -> list[dict[str, Any]]:
    """Las tres fotos de una verificación. `estado`: disponible, borrada, sin_foto o reservada (no te toca verlas)."""
    permitido = archivos.ve_identidad(lector) and lector.id not in duenos
    refs = {c: getattr(verificacion, f"{c}_ref") for c in CODIGOS}
    subidas = {
        ref: creado
        for ref, creado in db.execute(
            select(Archivo.referencia, Archivo.creado_en).where(
                Archivo.referencia.in_([r for r in refs.values() if r]), Archivo.eliminado_en.is_(None)
            )
        ).tuples()
    }

    def estado(ref: str | None) -> str:
        if ref in subidas:
            return "disponible" if permitido else "reservada"
        return "borrada" if borradas_en or (ref or "").startswith(archivos.PREFIJO_REFERENCIA) else "sin_foto"

    return [
        {
            "codigo": c,
            "estado": estado(ref),
            "referencia": ref if permitido and ref in subidas else None,
            "tomada": subidas[ref].astimezone(reloj.ZONA_NEGOCIO) if ref in subidas else None,
        }
        for c, ref in refs.items()
    ]


def faltantes(db: Session, verificacion: Any) -> list[str]:
    """Las fotos que no se pueden mirar: nunca se enviaron o ya se borraron. En el orden en que se toman."""
    refs = {c: getattr(verificacion, f"{c}_ref") for c in CODIGOS}
    vivas = set(
        db.scalars(
            select(Archivo.referencia).where(
                Archivo.referencia.in_([r for r in refs.values() if r]), Archivo.eliminado_en.is_(None)
            )
        )
    )
    return [c for c, ref in refs.items() if ref not in vivas]


def _soltar_las_de_rifadores(db: Session, limite: datetime) -> int:
    from app.modulos.rifadores.modelos import EstadoVerificacion, VerificacionIdentidad

    filas = db.scalars(
        select(VerificacionIdentidad)
        .where(
            VerificacionIdentidad.enviada_en <= limite,
            VerificacionIdentidad.estado != EstadoVerificacion.EN_REVISION_MANUAL,
            VerificacionIdentidad.fotos_borradas_en.is_(None),
            or_(*(getattr(VerificacionIdentidad, f"{c}_ref").is_not(None) for c in CODIGOS)),
        )
        .with_for_update(skip_locked=True)
        .limit(TANDA)
    ).all()
    for v in filas:
        v.cedula_frente_ref = v.cedula_reverso_ref = v.selfie_ref = None
        v.fotos_borradas_en = reloj.ahora()
    caras_repetidas.borrar_de(db, [v.id for v in filas])
    if filas:
        auditoria.registrar(
            db, "verificacion.fotos_borradas", "verificacion_identidad", None, None, {"cantidad": len(filas)}
        )
    return len(filas)


def trabajo_borrar(db: Session) -> int:
    """Suelta las verificaciones vencidas y borra del almacén las fotos viejas que ya no están en ninguna."""
    limite = reloj.ahora() - timedelta(days=DIAS_FOTOS)
    sueltas = _soltar_las_de_rifadores(db, limite)
    db.flush()
    usadas = union_all(*(select(c).where(c.is_not(None)) for c in _columnas()))
    viejas = db.scalars(
        select(Archivo.referencia)
        .where(
            Archivo.proposito == PropositoArchivo.IDENTIDAD,
            Archivo.eliminado_en.is_(None),
            Archivo.creado_en <= limite,
            Archivo.referencia.not_in(usadas),
        )
        .limit(TANDA)
    ).all()
    archivos.borrar_del_todo(db, list(viejas))
    db.commit()
    return sueltas + len(viejas)
