"""Probar otros pesos de Descubrir con una parte de las personas (`soc_prueba_orden_parte_pb`, 5 %) antes de cambiarlos
para todas.

- La propone alguien del equipo y la aprueba otra persona. Hay una sola a la vez, y a los `soc_prueba_orden_dias` días
  termina sola. También termina si los pesos de todos cambian: ya no habría contra qué comparar.
- A quién le toca sale de su cuenta y de la prueba: no cambia de un día para otro y en la siguiente les toca a otras
  personas. Entra al abrir «Para ti». No entra quien mira sin cuenta ni quien apagó «Aprender de lo que hago».
- También se prueba así lo aprendido de todos (`red_gustos.py`): los mismos pesos de hoy y, aparte, `red`. Lo aprendido
  queda quieto mientras dura la prueba, y solo entra, en los dos lados, quien ya vio lo suficiente para que le cambie el
  orden. Quien borra lo aprendido o lo apaga sale de la prueba: desde ahí le sale el orden de siempre.
- Cada persona cuenta una vez en cada medida, y solo por lo que hizo después de entrar. Solo se dice «mejor» o «peor»
  con `MINIMO` personas en cada lado y 99 % de seguridad; con menos, faltan datos.
- Al terminar se guardan las cifras y se borra quién estuvo.
"""

import hashlib
import math
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import Float, Numeric, and_, case, cast, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_contenido import comun, red_gustos
from app.modulos.social_contenido.modelos import (
    Compartido,
    Descarte,
    Guardado,
    PersonaPruebaOrden,
    PruebaOrden,
    RedGustos,
    SenalGusto,
    TipoSenal,
    Video,
    Vista,
)

MINIMO = 100
SEGURIDAD = 2.58  # 99 %: son cinco medidas, y con 95 % una de cada cuatro pruebas diría algo por azar
# clave: (nombre, si más es mejor)
MEDIDAS = {
    "hasta_el_final": ("Videos vistos hasta el final", True),
    "pasados_rapido": ("Videos pasados rápido", False),
    "guardaron": ("Personas que guardaron o compartieron", True),
    "compraron": ("Personas que compraron un boleto", True),
    "no_les_interesa": ("Personas que dijeron «No me interesa»", False),
}


def le_toca(prueba_id: uuid.UUID, usuario_id: uuid.UUID, parte_pb: int) -> bool:
    return int.from_bytes(hashlib.sha256(prueba_id.bytes + usuario_id.bytes).digest()[:8]) % 10_000 < parte_pb


def activa(db: Session, bloquear: bool = False) -> PruebaOrden | None:
    q = select(PruebaOrden).where(PruebaOrden.termino_en.is_(None))
    return db.scalar(q.with_for_update() if bloquear else q)


def pesos_de(db: Session, usuario: Usuario | None, entrar: bool = False) -> dict[str, int] | None:
    """Los pesos que se prueban con esta persona, o None si le salen los de todos. `entrar`: abrió «Para ti», así que
    desde ahora cuenta en la prueba. Sin commit."""
    if usuario is None:
        return None
    prueba = activa(db)
    if prueba is None or prueba.termina_en <= reloj.ahora():
        return None
    suya = PersonaPruebaOrden.prueba_id == prueba.id, PersonaPruebaOrden.usuario_id == usuario.id
    con_otros = db.scalar(select(PersonaPruebaOrden.con_otros).where(*suya))
    if con_otros is None and entrar and _le_cambia(db, prueba, usuario.id):
        db.execute(
            insert(PersonaPruebaOrden)
            .values(
                prueba_id=prueba.id,
                usuario_id=usuario.id,
                con_otros=le_toca(prueba.id, usuario.id, prueba.parte_pb),
                entro_en=reloj.ahora(),
            )
            .on_conflict_do_nothing()
        )
        con_otros = db.scalar(select(PersonaPruebaOrden.con_otros).where(*suya))
    return prueba.pesos if con_otros else None


def _le_cambia(db: Session, prueba: PruebaOrden, usuario_id: uuid.UUID) -> bool:
    if not prueba.pesos.get("red"):
        return True
    return prueba.red_id is not None and prueba.pesos["gusto"] > 0 and red_gustos.conoce(db, usuario_id)


def red_probada(db: Session) -> red_gustos.Red | None:
    prueba = activa(db)
    return red_gustos.abrir(db.get(RedGustos, prueba.red_id)) if prueba and prueba.red_id else None


def condiciones(db: Session) -> dict[str, int]:
    """A qué parte de las personas les toca y cuántos días dura."""
    p = comun.parametros(db, ("soc_prueba_orden_parte_pb", "soc_prueba_orden_dias"))
    return {"parte_pb": int(p["soc_prueba_orden_parte_pb"]), "dias": int(p["soc_prueba_orden_dias"])}


def empezar(db: Session, pesos: dict[str, int], pesos_de_hoy: dict[str, int]) -> PruebaOrden:
    """Sin commit."""
    exigir_ninguna(db)
    p = condiciones(db)
    ahora = reloj.ahora()
    aprendida = red_gustos.ultima(db) if pesos.get("red") else None
    prueba = PruebaOrden(
        pesos=pesos,
        pesos_de_hoy=pesos_de_hoy,
        parte_pb=p["parte_pb"],
        empezo_en=ahora,
        termina_en=ahora + timedelta(days=p["dias"]),
        red_id=aprendida.id if aprendida else None,
    )
    db.add(prueba)
    db.flush()
    return prueba


def exigir_ninguna(db: Session) -> None:
    if activa(db) is not None:
        raise Conflicto("PRUEBA_EN_CURSO", "Ya hay una prueba en curso. Termínala antes de empezar otra.")


def terminar(db: Session, prueba: PruebaOrden, motivo: str, actor: Usuario | None = None) -> None:
    """Guarda las cifras, borra quién estuvo y vuelven los pesos de todos. Sin commit."""
    prueba.resultado = _cifras(db, prueba)
    prueba.termino_en, prueba.motivo_fin = reloj.ahora(), motivo
    db.execute(delete(PersonaPruebaOrden).where(PersonaPruebaOrden.prueba_id == prueba.id))
    auditoria.registrar(
        db, "descubrir.prueba_terminada", "parametro", "descubrir", actor, {"motivo": motivo, "pesos": prueba.pesos}
    )
    db.flush()


def terminar_a_mano(db: Session, actor: Usuario) -> dict[str, Any]:
    """Basta una persona: solo devuelve a todos los pesos que ya estaban aprobados."""
    prueba = activa(db, bloquear=True)
    if prueba is None:
        raise Conflicto("SIN_PRUEBA_EN_CURSO", "No hay una prueba en curso.")
    terminar(db, prueba, "equipo", actor)
    db.commit()
    return _salida(db, prueba)


def cerrar(db: Session) -> int:
    """Trabajo: termina la que ya cumplió sus días."""
    prueba = activa(db, bloquear=True)
    toca = prueba is not None and prueba.termina_en <= reloj.ahora()
    if prueba is not None and toca:
        terminar(db, prueba, "tiempo")
    db.commit()
    return int(toca)


# ---- Cifras ----------------------------------------------------------------------------------------------------


def _por_persona(prueba: PruebaOrden) -> Any:
    """Una fila por persona con cada medida entre 0 y 1; None si no vio nada."""
    p = PersonaPruebaOrden
    vistas = (
        select(
            p.usuario_id,
            func.avg(case((Vista.rapida, 1.0), else_=0.0)).label("pasados_rapido"),
            func.avg(case((Vista.segundos >= Video.duracion_segundos * 0.9, 1.0), else_=0.0))
            .filter(Vista.rapida.is_(False))
            .label("hasta_el_final"),
        )
        .join(Vista, and_(Vista.usuario_id == p.usuario_id, Vista.vista_en >= p.entro_en))
        .join(Video, Video.id == Vista.video_id)
        .where(p.prueba_id == prueba.id)
        .group_by(p.usuario_id)
        .subquery()
    )

    def hizo(*formas: Any) -> Any:
        return case((or_(*(exists().where(*f) for f in formas)), 1.0), else_=0.0)

    return (
        select(
            p.con_otros,
            vistas.c.hasta_el_final,
            vistas.c.pasados_rapido,
            hizo(
                (Guardado.usuario_id == p.usuario_id, Guardado.guardado_en >= p.entro_en),
                (Compartido.usuario_id == p.usuario_id, Compartido.compartido_en >= p.entro_en),
            ).label("guardaron"),
            # La señal dice que compró, no cuánto.
            hizo(
                (
                    SenalGusto.usuario_id == p.usuario_id,
                    SenalGusto.tipo == str(TipoSenal.COMPRA),
                    SenalGusto.en >= p.entro_en,
                )
            ).label("compraron"),
            hizo((Descarte.usuario_id == p.usuario_id, Descarte.creado_en >= p.entro_en)).label("no_les_interesa"),
        )
        .outerjoin(vistas, vistas.c.usuario_id == p.usuario_id)
        .where(p.prueba_id == prueba.id)
        .subquery()
    )


def _cifras(db: Session, prueba: PruebaOrden) -> dict[str, Any]:
    t = _por_persona(prueba)
    columnas = [
        f
        for k in MEDIDAS
        for f in (
            func.count(t.c[k]).label(f"{k}_n"),
            cast(func.avg(t.c[k]), Float).label(f"{k}_m"),
            cast(func.var_samp(cast(t.c[k], Numeric)), Float).label(f"{k}_v"),
        )
    ]
    lados = {
        f.con_otros: f
        for f in db.execute(select(t.c.con_otros, func.count().label("n"), *columnas).group_by(t.c.con_otros))
    }
    hoy, otros = lados.get(False), lados.get(True)

    def dato(fila: Any, k: str) -> tuple[int, float, float]:
        if fila is None or not getattr(fila, f"{k}_n"):
            return 0, 0.0, 0.0
        return getattr(fila, f"{k}_n"), getattr(fila, f"{k}_m"), getattr(fila, f"{k}_v") or 0.0

    medidas = []
    for k, (_, mas_es_mejor) in MEDIDAS.items():
        (n1, m1, v1), (n2, m2, v2) = dato(hoy, k), dato(otros, k)
        medidas.append(
            {
                "clave": k,
                "hoy_pb": round(m1 * 10_000) if n1 else None,
                "prueba_pb": round(m2 * 10_000) if n2 else None,
                "lectura": _lectura(n1, m1, v1, n2, m2, v2, mas_es_mejor),
            }
        )
    return {"personas": {"hoy": hoy.n if hoy else 0, "prueba": otros.n if otros else 0}, "medidas": medidas}


def _lectura(n1: int, m1: float, v1: float, n2: int, m2: float, v2: float, mas_es_mejor: bool) -> str:
    if min(n1, n2) < MINIMO:
        return "faltan_datos"
    if abs(m2 - m1) <= SEGURIDAD * math.sqrt(v1 / n1 + v2 / n2):
        return "igual"
    return "mejor" if (m2 > m1) == mas_es_mejor else "peor"


def _salida(db: Session, prueba: PruebaOrden) -> dict[str, Any]:
    cifras = prueba.resultado or _cifras(db, prueba)
    return {
        "estado": "terminada" if prueba.termino_en else "activa",
        "pesos": {k: v for k, v in prueba.pesos.items() if k != "red"},
        "con_lo_aprendido": bool(prueba.pesos.get("red")),
        "pesos_de_hoy": prueba.pesos_de_hoy,
        "parte_pb": prueba.parte_pb,
        "empezo_en": reloj.en_zona(prueba.empezo_en),
        "termina_en": reloj.en_zona(prueba.termina_en),
        "termino_en": reloj.en_zona(prueba.termino_en),
        "motivo_fin": prueba.motivo_fin,
        "personas": cifras["personas"],
        "minimo_personas": MINIMO,
        "medidas": [{**m, "nombre": MEDIDAS[m["clave"]][0]} for m in cifras["medidas"]],
    }


def panel(db: Session) -> dict[str, Any] | None:
    """La que está en curso o, si no hay, la última."""
    prueba = db.scalar(
        select(PruebaOrden).order_by(PruebaOrden.termino_en.is_(None).desc(), PruebaOrden.empezo_en.desc()).limit(1)
    )
    return _salida(db, prueba) if prueba else None
