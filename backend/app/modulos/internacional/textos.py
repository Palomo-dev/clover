"""Textos legales con versión, por país e idioma, y el registro de quién aceptó cuál.

    vigente(db, clave, idioma, pais="CO") -> TextoLegal        # si no está en ese idioma, el del país (español)
    aceptar(db, usuario, claves, idioma)                       # la versión vigente; repetir no duplica. Sin commit
    aceptaciones(db, usuario_id) -> list[AceptacionLegal]
    pendientes(db, usuario) -> list[TextoLegal]                # versiones nuevas de lo que ya había aceptado
    aceptar_version(db, usuario, clave, version, idioma) -> AceptacionLegal
    sembrar(db)

En Colombia vale el texto en español. Los traducidos son para leer y llevan su aviso. Los contenidos salen de
`app/documentos/legales.py` (los mismos de los PDF): ninguno lo ha revisado una persona abogada y así lo dicen.
"""

import json
import uuid
from collections.abc import Iterable
from hashlib import sha256
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, NoEncontrado
from app.documentos import legales, legales_traducidos
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.internacional.modelos import AceptacionLegal, Pais, TextoLegal

PAIS = "CO"
CLAVES = tuple(legales.TEXTOS)
DE_COMPRADORES = ("terminos", "politica-datos")
DE_RIFADORES = ("terminos-rifadores", "politica-datos")


def vigente(db: Session, clave: str, idioma: str, pais: str = PAIS, version: str | None = None) -> TextoLegal:
    fila = db.get(Pais, pais.upper())
    if fila is None or clave not in CLAVES:
        raise _no_esta()
    base = select(TextoLegal).where(
        TextoLegal.clave == clave, TextoLegal.pais == fila.codigo, TextoLegal.publicado.is_(True)
    )
    q = (
        base.where(TextoLegal.version == version)
        if version
        else base.where(TextoLegal.vigente_desde <= reloj.hoy_bogota())
    )
    # La versión la manda el idioma que vale: una traducción atrasada no se muestra como si fuera la de hoy.
    q = q.order_by(TextoLegal.vigente_desde.desc(), TextoLegal.creado_en.desc()).limit(1)
    valido = db.scalar(q.where(TextoLegal.idioma == fila.idioma_legal))
    if valido is None and version is None:
        # Antes de la primera fecha (el reloj de ensayo puede estar atrás) vale la primera publicada: nadie se queda sin
        # poder registrarse por esto.
        q = base.order_by(TextoLegal.vigente_desde, TextoLegal.creado_en).limit(1)
        valido = db.scalar(q.where(TextoLegal.idioma == fila.idioma_legal))
    if valido is None:
        raise _no_esta()
    if idioma == fila.idioma_legal:
        return valido
    return db.scalar(q.where(TextoLegal.idioma == idioma, TextoLegal.version == valido.version)) or valido


def _no_esta() -> NoEncontrado:
    return NoEncontrado("No encontramos ese texto.", "TEXTO_NO_ENCONTRADO")


def aceptar(db: Session, usuario: Usuario, claves: Iterable[str], idioma: str | None = None) -> None:
    for clave in claves:
        _guardar(db, usuario, vigente(db, clave, idioma or usuario.idioma or "es", usuario.pais))


def _guardar(db: Session, usuario: Usuario, t: TextoLegal) -> AceptacionLegal:
    nueva = db.scalar(
        insert(AceptacionLegal)
        .values(
            id=uuid.uuid4(),
            usuario_id=usuario.id,
            texto_id=t.id,
            clave=t.clave,
            pais=t.pais,
            idioma=t.idioma,
            version=t.version,
            huella=t.huella,
            aceptado_en=reloj.ahora(),
        )
        .on_conflict_do_nothing()
        .returning(AceptacionLegal)
    )
    if nueva is not None:
        datos = {"clave": t.clave, "version": t.version, "idioma": t.idioma, "pais": t.pais, "huella": t.huella}
        auditoria.registrar(db, "usuario.texto_legal_aceptado", "usuario", usuario.id, usuario, datos)
        return nueva
    previa = db.scalar(
        select(AceptacionLegal).where(AceptacionLegal.usuario_id == usuario.id, AceptacionLegal.texto_id == t.id)
    )
    assert previa is not None
    return previa


def aceptar_version(db: Session, usuario: Usuario, clave: str, version: str, idioma: str) -> AceptacionLegal:
    t = vigente(db, clave, idioma, usuario.pais)
    if t.version != version:
        raise Conflicto(
            "TEXTO_CON_OTRA_VERSION",
            "Hay una versión más nueva de este texto. Léela antes de aceptar.",
            detalles={"version": t.version},
        )
    hecha = _guardar(db, usuario, t)
    db.commit()
    return hecha


def aceptaciones(db: Session, usuario_id: uuid.UUID) -> list[AceptacionLegal]:
    return list(
        db.scalars(
            select(AceptacionLegal)
            .where(AceptacionLegal.usuario_id == usuario_id)
            .order_by(AceptacionLegal.aceptado_en, AceptacionLegal.clave)
        )
    )


def pendientes(db: Session, usuario: Usuario, idioma: str) -> list[TextoLegal]:
    """Lo que le toca a esta persona y no ha aceptado en su versión vigente (en el idioma que sea)."""
    tiene = {(a.clave, a.version) for a in aceptaciones(db, usuario.id)}
    rifa = usuario.tiene_rol(Rol.RIFADOR)
    compra = not rifa or usuario.tiene_rol(Rol.COMPRADOR)  # quien solo rifa no acepta los términos de compradores
    claves = [c for c in DE_COMPRADORES if compra or c != "terminos"] + (["terminos-rifadores"] if rifa else [])
    vigentes = [vigente(db, c, idioma, usuario.pais) for c in claves]
    return [t for t in vigentes if (t.clave, t.version) not in tiene]


# ---- Semilla ---------------------------------------------------------------------------------------------------


def huella(titulo: str, contenido: dict[str, Any]) -> str:
    canonico = json.dumps([titulo, contenido], ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return sha256(canonico.encode()).hexdigest()


def filas_base() -> list[dict[str, Any]]:
    por_idioma = {"es": legales.TEXTOS, **legales_traducidos.TRADUCIDOS}
    salida = []
    for idioma, textos in por_idioma.items():
        for clave, (titulo, corto, puntos) in textos.items():
            contenido = {"corto": [list(p) for p in corto], "puntos": [list(p) for p in puntos]}
            salida.append(
                {
                    "clave": clave,
                    "pais": PAIS,
                    "idioma": idioma,
                    "version": legales.VERSION.isoformat(),
                    "titulo": titulo,
                    "contenido": contenido,
                    "huella": huella(titulo, contenido),
                    # Una traducción nunca nace revisada, aunque el original ya lo esté.
                    "revision": "revisado" if idioma == "es" and not legales.EN_REVISION else "por_revisar",
                    "vigente_desde": legales.VERSION,
                }
            )
    return salida


def sembrar(db: Session) -> None:
    for f in filas_base():
        db.execute(insert(TextoLegal).values(id=uuid.uuid4(), **f).on_conflict_do_nothing())
