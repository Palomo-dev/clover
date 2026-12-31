"""Avisos para mucha gente, por tandas: el resultado a quienes participaron, una rifa nueva a quienes siguen al rifador…

    abrir(db, clave, tipo, datos)   # en la transacción del hecho: una fila, y listo
    repartir(db)                    # el trabajo: 200 personas por transacción, desde donde quedó

La `clave` es única: el mismo hecho no se difunde dos veces. Cada persona recibe con su propia clave, así que repetir
una tanda no daña. Los textos se arman al repartir, con los datos de ese momento.
"""

import uuid
from collections.abc import Callable
from typing import Any

import structlog
from sqlalchemy import Select, String, cast, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AvisoDifusion
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas import lugares
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import ResultadoSorteo, Sorteo

log = structlog.get_logger("clover.avisos")
TANDA = 200


def abrir(db: Session, clave: str, tipo: str, datos: dict[str, Any]) -> None:
    assert tipo in _TIPOS, tipo
    db.execute(
        insert(AvisoDifusion)
        .values(id=uuid.uuid4(), clave=clave[:160], tipo=tipo, datos=datos, creada_en=reloj.ahora())
        .on_conflict_do_nothing(index_elements=["clave"])
    )


def fecha(d: Any) -> str:
    return d.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y") if d else ""


def fecha_hora(d: Any) -> str:
    return d.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y a las %H:%M") if d else ""


def premio(rifa: Rifa) -> str:
    return rifa.nombre_premio or f"la rifa {rifa.codigo}"


def numero(db: Session, rifa: Rifa, n: int) -> str:
    return catalogo.formato_numero(catalogo.parametros(db), rifa.cantidad_boletos or 0, n)


def _rifa(db: Session, datos: dict[str, Any]) -> Rifa:
    rifa = db.get(Rifa, uuid.UUID(datos["rifa_id"]))
    assert rifa is not None
    return rifa


def _titulares(rifa_id: uuid.UUID) -> Select[Any]:
    return select(Boleto.titular_id.label("persona")).where(Boleto.rifa_id == rifa_id, Boleto.estado != "anulado")


def _un_boleto(db: Session, rifa_id: uuid.UUID, persona: uuid.UUID) -> uuid.UUID | None:
    return db.scalar(
        select(Boleto.id)
        .where(Boleto.rifa_id == rifa_id, Boleto.titular_id == persona, Boleto.estado != "anulado")
        .order_by(Boleto.numero)
        .limit(1)
    )


# ---- resultado, fecha nueva y sorteo cercano: a quienes tienen boleto ------------------------------------------------


def _resultado_a(db: Session, d: dict[str, Any]) -> Select[Any]:
    return _titulares(uuid.UUID(d["rifa_id"]))


def _resultado(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    rifa, sorteo = _rifa(db, dif.datos), db.get(Sorteo, uuid.UUID(dif.datos["sorteo_id"]))
    if sorteo is None or sorteo.numero_ganador is None:
        return
    ganador = db.get(Boleto, sorteo.boleto_ganador_id) if sorteo.boleto_ganador_id else None
    if ganador is not None and ganador.titular_id == persona:
        return  # quien ganó recibe su propio aviso («¡Ganaste!») apenas se confirma
    salio = numero(db, rifa, sorteo.numero_ganador)
    corregido = bool(dif.datos.get("corregido"))
    if sorteo.resultado == ResultadoSorteo.GANADOR_NO_VENDIDO:
        titulo = f"{premio(rifa)}: salió el {salio} y nadie lo tenía"
        detalle = "Te contamos qué sigue en la página de la rifa."
    elif corregido:
        titulo = f"{premio(rifa)}: corregimos el resultado"
        detalle = f"El número ganador es el {salio}. Esta vez no fue tu boleto."
    else:
        titulo = f"{premio(rifa)}: salió el {salio}"
        detalle = "Esta vez no fue tu boleto. Puedes ver cómo se eligió el número."
    boleto = _un_boleto(db, rifa.id, persona)
    servicio.avisar(
        db,
        persona,
        "resultado",
        titulo,
        detalle,
        clave=dif.clave,
        enlace=enlace("resultado", boleto=boleto, rifa=rifa.codigo),
    )


def _cambio_de_dia(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    """Con lotería: el día nuevo, por qué cambió y qué pasa con lo que la persona compró."""
    rifa, d = _rifa(db, dif.datos), dif.datos
    propios = list(
        db.scalars(
            select(Boleto.numero)
            .where(Boleto.rifa_id == rifa.id, Boleto.titular_id == persona, Boleto.estado != "anulado")
            .order_by(Boleto.numero)
            .limit(2)
        )
    )
    uno = len(propios) == 1
    valen = f"Tu boleto {numero(db, rifa, propios[0])} sigue valiendo." if uno else "Tus boletos siguen valiendo."
    servicio.avisar(
        db,
        persona,
        "sorteo_nueva_fecha",
        f"Tu sorteo {'se jugó el' if d.get('ya_jugo') else 'pasa al'} {d['dia']}",
        f"{premio(rifa)}. {d['motivo']}. {valen}",
        clave=dif.clave,
        enlace=enlace("rifa_sorteo", rifa=rifa.codigo),
    )


def _nueva_fecha(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    rifa = _rifa(db, dif.datos)
    servicio.avisar(
        db,
        persona,
        "sorteo_nueva_fecha",
        f"{premio(rifa)}: el sorteo tiene nueva fecha",
        f"Será el {dif.datos['fecha_texto']}. Tus boletos siguen siendo válidos.",
        clave=dif.clave,
        enlace=enlace("rifa_sorteo", rifa=rifa.codigo),
    )


def _cercano(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    rifa = _rifa(db, dif.datos)
    if rifa.estado not in (EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS):
        return
    mios = db.scalar(
        select(func.count())
        .select_from(Boleto)
        .where(Boleto.rifa_id == rifa.id, Boleto.titular_id == persona, Boleto.estado != "anulado")
    )
    servicio.avisar(
        db,
        persona,
        "sorteo_cercano",
        f"{cuando_es(int(dif.datos['dias']))} el sorteo: {premio(rifa)}",
        f"Vas con {mios} boleto{'s' if mios != 1 else ''}. Te avisamos el resultado apenas se confirme.",
        clave=dif.clave,
        enlace=enlace("boleto", boleto=_un_boleto(db, rifa.id, persona), rifa=rifa.codigo),
    )


def cuando_es(dias: int) -> str:
    return "Hoy es" if dias == 0 else "Mañana es" if dias == 1 else f"En {dias} días es"


# ---- rifa nueva: a quienes siguen al rifador y a quienes les interesa la categoría ----------------------------------


def _seguidores(db: Session, d: dict[str, Any]) -> Select[Any]:
    from app.modulos.social_contenido.modelos import Seguimiento

    return select(Seguimiento.seguidor_id.label("persona")).where(Seguimiento.seguido_id == uuid.UUID(d["rifador_id"]))


def _se_la_venden(db: Session, rifa: Rifa, persona: uuid.UUID) -> bool:
    """No se ofrece una rifa a quien, según su registro, no la puede comprar por el lugar."""
    from app.modulos.jugadores import lugar

    u = db.get(Usuario, persona)
    return lugares.puede_comprar(lugares.bloque(db, rifa), lugar.de_consulta(db, u, None, None)) is not False


def _de_quien_sigo(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    rifa = _rifa(db, dif.datos)
    if rifa.estado == EstadoRifa.EN_VENTA and _se_la_venden(db, rifa, persona):
        servicio.avisar(
            db,
            persona,
            "rifa_de_quien_sigo",
            f"{dif.datos['rifador']} publicó una rifa: {premio(rifa)}",
            f"El sorteo es el {fecha(rifa.fecha_sorteo)}.",
            clave=f"rifa_nueva:{rifa.codigo}",
            enlace=enlace("rifa", rifa=rifa.codigo),
        )


def _interesados(db: Session, d: dict[str, Any]) -> Select[Any]:
    condiciones = [Usuario.intereses.contains([c]) for c in d["intereses"]]
    return select(Usuario.id.label("persona")).where(
        Usuario.activo.is_(True),
        Usuario.id != uuid.UUID(d["rifador_id"]),
        # Quien no ha tocado sus avisos los tiene encendidos: solo se salta a quien los apagó.
        func.coalesce(cast(Usuario.preferencias_notificacion["novedades_rifas"], String), "true") != "false",
        or_(*condiciones),
    )


def _de_interes(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    rifa = _rifa(db, dif.datos)
    if rifa.estado == EstadoRifa.EN_VENTA and _se_la_venden(db, rifa, persona):
        servicio.avisar(
            db,
            persona,
            "rifa_de_interes",
            f"Rifa nueva: {premio(rifa)}",
            f"Va con tus intereses. El sorteo es el {fecha(rifa.fecha_sorteo)}.",
            clave=f"rifa_nueva:{rifa.codigo}",  # si también sigue al rifador, le llega una sola vez
            enlace=enlace("rifa", rifa=rifa.codigo),
        )


# ---- novedad del canal y sello público ----------------------------------------------------


def _del_canal(db: Session, d: dict[str, Any]) -> Select[Any]:
    from app.modulos.social_mensajes.modelos import Participante

    callados = select(Participante.usuario_id).where(
        Participante.conversacion_id == uuid.UUID(d["conversacion_id"]), Participante.silenciada.is_(True)
    )
    return _titulares(uuid.UUID(d["rifa_id"])).where(Boleto.titular_id.not_in(callados))


def _novedad(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    servicio.avisar(
        db,
        persona,
        "novedad_canal",
        f"Novedad en el canal de {premio(_rifa(db, dif.datos))}",
        "Quien organiza la rifa publicó algo para quienes tienen boleto.",
        clave=dif.clave,
        grupo=f"mensaje:{dif.datos['conversacion_id']}",
        enlace=enlace("conversacion", conversacion=dif.datos["conversacion_id"]),
    )


def _sellados(db: Session, d: dict[str, Any]) -> Select[Any]:
    from app.modulos.transparencia.modelos import Huella, Lote

    return (
        select(Boleto.titular_id.label("persona"))
        .join(Huella, Huella.boleto_id == Boleto.id)
        .join(Lote, Lote.id == Huella.lote_id)
        .where(Lote.codigo == d["lote"], Boleto.estado != "anulado")
    )


def _sellado(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    from app.modulos.transparencia.modelos import Huella, Lote

    mios = list(
        db.scalars(
            select(Boleto)
            .join(Huella, Huella.boleto_id == Boleto.id)
            .join(Lote, Lote.id == Huella.lote_id)
            .where(Lote.codigo == dif.datos["lote"], Boleto.titular_id == persona, Boleto.estado != "anulado")
            .order_by(Boleto.numero)
        )
    )
    if not mios:
        return
    rifa = db.get(Rifa, mios[0].rifa_id)
    assert rifa is not None
    uno = len(mios) == 1
    servicio.avisar(
        db,
        persona,
        "boleto_sellado",
        f"Tu boleto {numero(db, rifa, mios[0].numero)} ya tiene sello público"
        if uno
        else f"Tus {len(mios)} boletos ya tienen sello público",
        "Cualquiera puede comprobar que existía antes del sorteo."
        if uno
        else "Cualquiera puede comprobar que existían antes del sorteo.",
        clave=dif.clave,
        enlace=enlace("boleto", boleto=mios[0].id, rifa=rifa.codigo) if uno else enlace("boletos"),
    )


# ---- reparto --------------------------------------------------------------------------------------------------------

_TIPOS: dict[
    str, tuple[Callable[[Session, dict[str, Any]], Select[Any]], Callable[[Session, AvisoDifusion, uuid.UUID], None]]
] = {
    "resultado": (_resultado_a, _resultado),
    "nueva_fecha": (_resultado_a, _nueva_fecha),
    "cambio_de_dia": (_resultado_a, _cambio_de_dia),
    "sorteo_cercano": (_resultado_a, _cercano),
    "de_quien_sigo": (_seguidores, _de_quien_sigo),
    "de_interes": (_interesados, _de_interes),
    "novedad_canal": (_del_canal, _novedad),
    "sellado": (_sellados, _sellado),
}


def registrar(
    tipo: str,
    a_quien: Callable[[Session, dict[str, Any]], Select[Any]],
    avisar_a: Callable[[Session, AvisoDifusion, uuid.UUID], None],
) -> None:
    _TIPOS[tipo] = (a_quien, avisar_a)


def repartir(db: Session, tandas: int = 10) -> int:
    """Trabajo periódico, seguro con varias réplicas. Hace commit por tanda. Devuelve a cuántas personas llegó."""
    total = 0
    for _ in range(tandas):
        dif = db.scalar(
            select(AvisoDifusion)
            .where(AvisoDifusion.terminada_en.is_(None))
            .order_by(AvisoDifusion.creada_en, AvisoDifusion.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if dif is None:
            break
        a_quien, avisar_a = _TIPOS[dif.tipo]
        gente = a_quien(db, dif.datos).distinct().subquery()
        q = select(gente.c.persona).order_by(gente.c.persona).limit(TANDA)
        if dif.cursor is not None:
            q = q.where(gente.c.persona > dif.cursor)
        personas = list(db.scalars(q))
        for persona in personas:
            avisar_a(db, dif, persona)
        if personas:
            dif.cursor = personas[-1]
            dif.avisados += len(personas)
            total += len(personas)
        if len(personas) < TANDA:
            dif.terminada_en = reloj.ahora()
        db.commit()
    db.commit()
    return total
