"""Avisos: un solo lugar que decide qué avisar, por dónde y a qué hora.

    avisar(db, usuario_id, tipo, titulo, detalle, clave=…, enlace=…)   # lo deja en la app y prepara correo y celular
    listar / no_leidos / leer / leer_todos                              # el centro de avisos (solo los propios)

Todo el que avisa a una persona pasa por `avisar` (otros módulos, con `proveedores.obtener("avisos")`). Los códigos de
ingreso no son avisos: los manda `acceso`. Reglas:
- `clave` es única por persona: repetir el mismo hecho no avisa dos veces.
- Nunca rompe la operación que lo causó: corre en un SAVEPOINT y, si falla, queda en el registro. No hace commit.
- El título y el detalle se ven en la pantalla bloqueada: `limpiar` tapa códigos, correos, celulares y documentos.
"""

import re
import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import NoEncontrado
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import enlaces, envios
from app.modulos.avisos.envios import Correo
from app.modulos.avisos.modelos import AppAviso, Aviso
from app.modulos.avisos.tipos import TIPOS
from app.modulos.catalogo import servicio as catalogo

log = structlog.get_logger("clover.avisos")

_SENSIBLE = re.compile(
    r"[^\s@]+@[^\s@]+\.[^\s@.,;]+"  # correos
    r"|(?<![\w-])[A-Z0-9]{4}-[A-Z0-9]{4}(?![\w-])"  # código de entrega
    r"|(?<![\w$.,-])\+?\d(?:[ .]?\d){6,}\b"  # celulares y documentos (7 cifras o más)
    r"|(?<=c[oó]digo )\d{6}\b|(?<=c[oó]digo es )\d{6}\b"
)


def limpiar(texto: str) -> str:
    def tapar(m: re.Match[str]) -> str:
        antes = texto[max(0, m.start() - 2) : m.start()]
        return m.group(0) if antes.endswith(("$ ", "$")) else "•••"  # el dinero no es un documento

    return re.sub(r"[ \t]+", " ", _SENSIBLE.sub(tapar, texto or "")).strip()


def avisar(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: str,
    titulo: str,
    detalle: str = "",
    *,
    clave: str | None = None,
    enlace: dict[str, Any] | None = None,
    grupo: str | None = None,
    app: str | None = None,
    correo: Correo | None = None,
    de_grupo: bool = False,
) -> Aviso | None:
    """El aviso nuevo, o None si ya se había avisado, si la cuenta no existe o si algo falló."""
    punto = db.begin_nested()
    try:
        aviso = _avisar(db, usuario_id, tipo, titulo, detalle, clave, enlace, grupo, app, correo, de_grupo)
        db.flush()
        punto.commit()
        return aviso
    except Exception:
        punto.rollback()
        log.exception("aviso_no_creado", tipo=tipo)
        return None


def _avisar(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: str,
    titulo: str,
    detalle: str,
    clave: str | None,
    enlace: dict[str, Any] | None,
    grupo: str | None,
    app: str | None,
    correo: Correo | None,
    de_grupo: bool = False,
) -> Aviso | None:
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        return None
    if proveedores.obtener("juego_responsable").silencia(db, usuario, tipo, de_grupo):
        return None
    if grupo and tipo == "mensaje" and _juntar(db, usuario_id, grupo, limpiar(titulo)[:160]):
        return None
    aviso_id = db.scalar(
        insert(Aviso)
        .values(
            id=uuid.uuid4(),
            usuario_id=usuario_id,
            app=app or TIPOS[tipo].app,
            tipo=tipo,
            clave=(clave or f"{tipo}:{uuid.uuid4()}")[:160],
            grupo=grupo,
            titulo=limpiar(titulo)[:160],
            detalle=limpiar(detalle)[:600],
            enlace=enlace,
            creado_en=reloj.ahora(),
        )
        .on_conflict_do_nothing(constraint="uq_avisos_usuario_clave")
        .returning(Aviso.id)
    )
    if aviso_id is None:
        return None
    aviso = db.get(Aviso, aviso_id)
    assert aviso is not None
    if not _repite_muy_pronto(db, aviso):
        envios.preparar(db, aviso, usuario, correo)
    return aviso


def avisar_junto(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: str,
    grupo: str,
    clave: str,
    texto: Callable[[list[str]], tuple[str, str, dict[str, Any]]],
    *,
    app: str | None = None,
) -> Aviso | None:
    """Varios seguidos del mismo grupo son un solo aviso: «ana.p quiere escribirte» pasa a «3 personas quieren
    escribirte». `texto` recibe las claves juntas y devuelve título, detalle y enlace. Nunca falla, como `avisar`."""
    punto = db.begin_nested()
    try:
        aviso = _avisar_junto(db, usuario_id, tipo, grupo, clave, texto, app)
        db.flush()
        punto.commit()
        return aviso
    except Exception:
        punto.rollback()
        log.exception("aviso_no_creado", tipo=tipo)
        return None


def _avisar_junto(
    db: Session,
    usuario_id: uuid.UUID,
    tipo: str,
    grupo: str,
    clave: str,
    texto: Callable[[list[str]], tuple[str, str, dict[str, Any]]],
    app: str | None,
) -> Aviso | None:
    del_grupo = (Aviso.usuario_id == usuario_id) & (Aviso.grupo == grupo)
    if db.scalar(select(Aviso.id).where(del_grupo, Aviso.enlace["juntos"].contains([clave])).limit(1)):
        return None
    previo = db.scalar(
        select(Aviso)
        .where(del_grupo, Aviso.leido_en.is_(None))
        .order_by(Aviso.creado_en.desc())
        .limit(1)
        .with_for_update()
    )
    juntos = [*((previo.enlace or {}).get("juntos", []) if previo else []), clave]
    titulo, detalle, destino = texto(juntos)
    destino = {**destino, "juntos": juntos}
    if previo is not None and reloj.ahora() - previo.creado_en < _espera(db):
        previo.titulo, previo.detalle, previo.enlace = limpiar(titulo)[:160], limpiar(detalle)[:600], destino
        return None  # si el celular espera la mañana, sale ya con el texto junto
    if previo is not None:  # sigue sin leer y ya pasó un rato: vuelve arriba y vuelve a sonar
        db.delete(previo)
        db.flush()
    return _avisar(db, usuario_id, tipo, titulo, detalle, clave, destino, grupo, app, None)


def _espera(db: Session) -> timedelta:
    return timedelta(minutes=int(catalogo.parametro(db, "avisos_espera_grupo_minutos", 30)))


def _juntar(db: Session, usuario_id: uuid.UUID, grupo: str, titulo: str) -> bool:
    """Los mensajes seguidos de una conversación son un solo aviso. Si el que hay sigue sin leer y es viejo, se
    reemplaza por uno nuevo (vuelve arriba y vuelve a sonar)."""
    previo = db.scalar(
        select(Aviso)
        .where(Aviso.usuario_id == usuario_id, Aviso.grupo == grupo, Aviso.leido_en.is_(None))
        .order_by(Aviso.creado_en.desc())
        .limit(1)
        .with_for_update()
    )
    if previo is None:
        return False
    if reloj.ahora() - previo.creado_en < _espera(db):
        previo.titulo = titulo
        return True
    db.delete(previo)
    db.flush()
    return False


def _repite_muy_pronto(db: Session, aviso: Aviso) -> bool:
    """Cincuenta ventas seguidas son cincuenta avisos en la app, pero el teléfono suena una vez."""
    if aviso.grupo is None:
        return False
    return (
        db.scalar(
            select(Aviso.id)
            .where(
                Aviso.usuario_id == aviso.usuario_id,
                Aviso.grupo == aviso.grupo,
                Aviso.id != aviso.id,
                Aviso.leido_en.is_(None),
                Aviso.creado_en > reloj.ahora() - _espera(db),
            )
            .limit(1)
        )
        is not None
    )


# ---- centro de avisos ----------------------------------------------------------------------------------------------


def _de(usuario: Usuario, app: str) -> Any:
    return (Aviso.usuario_id == usuario.id) & Aviso.app.in_([app, AppAviso.AMBAS])


def _salida(a: Aviso, app: str) -> dict[str, Any]:
    return {
        "id": a.id,
        "tipo": a.tipo,
        "icono": TIPOS[a.tipo].icono if a.tipo in TIPOS else "campana",
        "titulo": a.titulo,
        "detalle": a.detalle,
        "enlace": enlaces.para_app(a.enlace, app),
        "leido": a.leido_en is not None,
        "creado_en": a.creado_en,
    }


def listar(db: Session, usuario: Usuario, app: str, solo_no_leidos: bool, pag: Paginacion) -> Pagina[dict[str, Any]]:
    condicion = _de(usuario, app)
    if solo_no_leidos:
        condicion &= Aviso.leido_en.is_(None)
    total = db.scalar(select(func.count()).select_from(Aviso).where(condicion)) or 0
    filas = db.scalars(
        select(Aviso)
        .where(condicion)
        .order_by(Aviso.creado_en.desc(), Aviso.id.desc())
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    return pag.armar([_salida(a, app) for a in filas], total)


def no_leidos(db: Session, usuario: Usuario, app: str) -> int:
    return db.scalar(select(func.count()).select_from(Aviso).where(_de(usuario, app), Aviso.leido_en.is_(None))) or 0


def leer(db: Session, usuario: Usuario, aviso_id: uuid.UUID) -> None:
    aviso = db.scalar(select(Aviso).where(Aviso.id == aviso_id, Aviso.usuario_id == usuario.id))
    if aviso is None:
        raise NoEncontrado("No encontramos ese aviso.", "AVISO_NO_ENCONTRADO")
    if aviso.leido_en is None:
        aviso.leido_en = reloj.ahora()
    db.commit()


def leer_todos(db: Session, usuario: Usuario, app: str) -> int:
    r = db.execute(update(Aviso).where(_de(usuario, app), Aviso.leido_en.is_(None)).values(leido_en=reloj.ahora()))
    db.commit()
    return r.rowcount or 0


class AvisosClover:
    """Implementación del proveedor `avisos` (app/core/proveedores.py)."""

    def avisar(
        self,
        db: Session,
        usuario_id: uuid.UUID,
        tipo: str,
        titulo: str,
        detalle: str = "",
        *,
        asunto: str = "",
        cuerpo: str = "",
        destacado: str | None = None,
        correo_a: str | None = None,
        enlace: dict[str, Any] | tuple[str, dict[str, Any]] | None = None,
        **k: Any,
    ) -> bool:
        if isinstance(enlace, tuple):
            enlace = enlaces.enlace(enlace[0], **enlace[1])
        correo = Correo(asunto, cuerpo, destacado, correo_a)
        return avisar(db, usuario_id, tipo, titulo, detalle, enlace=enlace, correo=correo, **k) is not None

    def leer_grupo(self, db: Session, usuario_id: uuid.UUID, grupo: str) -> None:
        """Lo vio donde pasó (abrió el chat): el aviso ya no cuenta. Sin commit."""
        db.execute(
            update(Aviso)
            .where(Aviso.usuario_id == usuario_id, Aviso.grupo == grupo, Aviso.leido_en.is_(None))
            .values(leido_en=reloj.ahora())
        )
