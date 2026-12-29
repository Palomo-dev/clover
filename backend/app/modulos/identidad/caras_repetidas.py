"""¿Esta cara ya está en otro perfil de rifador?

    anotar(db, verificacion, documento, patron) -> str | None   guarda el patrón y dice lo que hay que mirar
    buscar(db, usuario_id, documento, patron) -> str | None     el nombre del perfil que más se parece
    parecidos(db, usuario_id, patron) -> ids, sin abrir         todas las cuentas con una cara muy parecida
    borrar_de(db, verificaciones)                               con las fotos, a los 90 días
    rotar(db) -> int                                            vuelve a cifrar con la clave nueva

- El patrón son 128 números que resumen la cara. Es un dato sensible: solo existe con autorización, va cifrado con las
  claves de la bóveda y ligado a su dueño, y nunca sale en una respuesta, un registro ni la bitácora.
- Solo se guarda el de una persona que estuvo ahí: con la foto de una pantalla se podría registrar la cara de otro.
- Parecerse no rechaza a nadie (hay gemelos y parecidos): lo mira una persona.
"""

import base64
import uuid
from collections.abc import Collection

import numpy as np
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.cifrado import Cifrado, NoAbre, cifrar, descifrar, leer_llavero
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad.modelos import ParejaRevisada, PatronRostro
from app.modulos.identidad.rostro import MODELO_PATRON
from app.modulos.rifadores.modelos import PerfilRifador, VerificacionIdentidad

# Más exigente que comparar con la cédula (0,40): aquí las dos fotos son buenas y se compara contra todos los perfiles.
MISMA_CARA = 0.50
SIN_COMPARAR = "No se pudo comparar con todos los perfiles."
_TURNO = 7_310_056  # dos altas a la vez con la misma cara: la segunda espera y ve a la primera
_POR_VUELTA = 200


def _llavero() -> dict[str, bytes]:
    return leer_llavero(obtener_settings().boveda_claves.get_secret_value())


def _ligado_a(fila: PatronRostro) -> str:
    return f"rostro:{fila.verificacion_id}:{fila.usuario_id}"


def _cerrar(fila: PatronRostro, llavero: dict[str, bytes], patron: np.ndarray) -> None:
    c = cifrar(llavero, base64.b64encode(patron.astype("<f4").tobytes()).decode(), _ligado_a(fila))
    fila.clave_id, fila.nonce, fila.cifrado = c.clave_id, c.nonce, c.datos


def abrir(fila: PatronRostro, llavero: dict[str, bytes] | None = None) -> np.ndarray:
    guardado = Cifrado(fila.clave_id, fila.nonce, fila.cifrado)
    texto = descifrar(llavero or _llavero(), guardado, _ligado_a(fila))
    return np.frombuffer(base64.b64decode(texto), "<f4")


def distintas(db: Session, usuario_id: uuid.UUID) -> set[uuid.UUID]:
    """Con quién ya dijo una persona del equipo que se parece y no es la misma."""
    filas = db.execute(
        select(ParejaRevisada.uno_id, ParejaRevisada.otro_id).where(
            or_(ParejaRevisada.uno_id == usuario_id, ParejaRevisada.otro_id == usuario_id)
        )
    ).tuples()
    return {otro if uno == usuario_id else uno for uno, otro in filas}


def parecidos(db: Session, usuario_id: uuid.UUID, patron: np.ndarray) -> tuple[list[uuid.UUID], int]:
    """Las cuentas con una cara muy parecida, de más a menos, y cuántos patrones no se pudieron abrir."""
    llavero = _llavero()
    notas: dict[uuid.UUID, float] = {}
    cerradas = 0
    for fila in db.scalars(
        select(PatronRostro).where(PatronRostro.usuario_id != usuario_id, PatronRostro.modelo == MODELO_PATRON)
    ):
        try:
            parecido = float(np.dot(abrir(fila, llavero), patron))
        except NoAbre:
            cerradas += 1
            continue
        if parecido >= MISMA_CARA:
            notas[fila.usuario_id] = max(parecido, notas.get(fila.usuario_id, 0.0))
    return sorted(notas, key=lambda i: -notas[i]), cerradas


def buscar(db: Session, usuario_id: uuid.UUID, documento: str | None, patron: np.ndarray) -> str | None:
    """Quien tiene el mismo documento no cuenta (eso ya lo dice «un solo perfil por persona»), ni aquellos de los que
    una persona ya dijo que se parecen y no son la misma."""
    ids, cerradas = parecidos(db, usuario_id, patron)
    ya = distintas(db, usuario_id)
    for ident in ids:
        perfil = db.get(PerfilRifador, ident)
        if ident not in ya and perfil is not None and perfil.documento_numero != documento:
            return f"Se parece a la cara de otro perfil: {perfil.nombre_titular}."
    return SIN_COMPARAR if cerradas else None


def anotar(db: Session, v: VerificacionIdentidad, documento: str | None, patron: np.ndarray | None) -> str | None:
    """Sin commit. None si no hay nada que mirar o si la persona no autorizó comparar su cara."""
    if patron is None or not v.biometria_autorizada:
        return None
    db.execute(select(func.pg_advisory_xact_lock(_TURNO)))
    aviso = buscar(db, v.rifador_id, documento, patron)
    fila = PatronRostro(verificacion_id=v.id, usuario_id=v.rifador_id, modelo=MODELO_PATRON, creada_en=reloj.ahora())
    _cerrar(fila, _llavero(), patron)
    db.add(fila)
    db.flush()
    return aviso


def borrar_de(db: Session, verificaciones: Collection[uuid.UUID]) -> None:
    if verificaciones:
        db.execute(delete(PatronRostro).where(PatronRostro.verificacion_id.in_(verificaciones)))


def al_eliminar_cuenta(db: Session, datos: dict[str, str]) -> None:
    db.execute(delete(PatronRostro).where(PatronRostro.usuario_id == uuid.UUID(datos["usuario_id"])))


def pendientes_de_rotar(db: Session) -> int:
    actual = next(iter(_llavero()))
    return db.scalar(select(func.count()).select_from(PatronRostro).where(PatronRostro.clave_id != actual)) or 0


def rotar(db: Session) -> int:
    """Por partes, cada una con su commit: si se corta, se repite."""
    llavero = _llavero()
    actual = next(iter(llavero))
    hechos = 0
    while True:
        filas = db.scalars(
            select(PatronRostro)
            .where(PatronRostro.clave_id != actual)
            .order_by(PatronRostro.verificacion_id)
            .limit(_POR_VUELTA)
            .with_for_update()
        ).all()
        if not filas:
            db.commit()
            return hechos
        for fila in filas:
            try:
                _cerrar(fila, llavero, abrir(fila, llavero))
            except NoAbre:
                db.rollback()
                raise ErrorClover(
                    "BOVEDA_NO_ABRE", "Falta en CLOVER_BOVEDA_CLAVES una clave que todavía se usa.", 503
                ) from None
        auditoria.registrar(db, "boveda.clave_cambiada", "patrones_de_rostro", actual, None, {"patrones": len(filas)})
        db.commit()
        hechos += len(filas)
