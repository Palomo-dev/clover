"""Dónde se vende una rifa: municipios, departamentos o todo el país (códigos DANE). Única fuente de esa verdad.

`rifas.tipo_lugar` dice el alcance y `rifas_lugares` los códigos (2 cifras el departamento, 5 el municipio). Se puede
cambiar hasta publicar; después queda fijo. El lugar frena la COMPRA; ver la rifa se puede desde cualquier parte, y el
premio se reclama desde cualquier parte.

Cada rifa es de un país y va en la moneda de ese país (`rifas.pais`, `rifas.moneda`): el precio, el pago y el premio.
Desde otro país se puede ver, en su moneda, pero no comprar. Los montos van en unidades enteras, sin centavos.

Contrato público:
    fijar(db, rifa, tipo, codigos, fuente=None)       valida y guarda (no hace commit)
    bloque(db, rifa) / bloques(db, rifas)             el lugar con nombres y texto, para las pantallas
    puede_comprar(bloque, lugar) -> bool | None       None: no se sabe dónde está la persona
    exigir(db, rifa, lugar)                           lanza FUERA_DEL_LUGAR_DE_VENTA o LUGAR_DESCONOCIDO
    filtro(lugar)                                     condición SQL: rifas que esa persona puede comprar
    cercania(lugar)                                   expresión SQL para ordenar: 0 su municipio … 4 otro lugar
    anotar_autoridad(db, rifa)                        deja escrito quién la autoriza (no hace commit)
    autoridad(db, rifa) / autoridades_de(db, rifas)   quién la autoriza, o None en una «verificada»
"""

import uuid
from collections.abc import Iterable
from typing import Any

from sqlalchemy import and_, case, delete, exists, literal, or_, select
from sqlalchemy.orm import Session

from app.core.errores import Conflicto, ErrorClover
from app.modulos.catalogo import niveles
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.internacional.modelos import Pais
from app.modulos.jugadores import municipios
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.jugadores.modelos import Municipio
from app.modulos.rifas import autoridades
from app.modulos.rifas.modelos import EstadoRifa, Rifa, RifaLugar, TipoLugar

PAIS = "CO"
TODO_EL_PAIS = "Todo el país"
# Queda en `rifas.lugar_fuente` cuando quien rifa elige el lugar: así se distingue del «todo el país» con el que nace.
LO_ELIGIO = "Lo que eligió el rifador al crear la rifa."
NOMBRES_EN_TEXTO = 3  # «Medellín, Envigado, Itagüí y 4 más»


def _invalido(mensaje: str, campo: str = "codigos", **detalles: Any) -> ErrorClover:
    return ErrorClover("LUGAR_INVALIDO", mensaje, 422, detalles={"campo": campo, **detalles})


def normalizar(db: Session, tipo: str | None, codigos: Iterable[str] | None, pais: str | None = None) -> list[str]:
    """Los códigos limpios, sin repetir y en orden, o 422 LUGAR_INVALIDO."""
    if (pais or PAIS).strip().upper() != PAIS:
        raise _invalido("Por ahora Clover solo vende en Colombia.", "pais")
    if tipo not in set(TipoLugar):
        raise _invalido("Elige dónde se vende: municipios, departamentos o todo el país.", "tipo")
    limpios = sorted({str(c).strip() for c in (codigos or []) if str(c).strip()})
    if tipo == TipoLugar.PAIS:
        return []
    if tipo == TipoLugar.MUNICIPIO:
        if not limpios:
            raise _invalido("Elige al menos un municipio.")
        columna, que = Municipio.codigo, "municipio"
    else:
        if not limpios:
            raise _invalido("Elige al menos un departamento.")
        columna, que = Municipio.departamento_codigo, "departamento"
    existen = set(db.scalars(select(columna).where(columna.in_(limpios)).distinct()))
    malos = [c for c in limpios if c not in existen]
    if malos:
        cifras = 5 if tipo == TipoLugar.MUNICIPIO else 2
        raise _invalido(f"Revisa el {que} «{malos[0]}»: va con su código DANE de {cifras} cifras.", no_existen=malos)
    return limpios


def codigos_de(db: Session, rifa_id: uuid.UUID) -> list[str]:
    return list(db.scalars(select(RifaLugar.codigo).where(RifaLugar.rifa_id == rifa_id).order_by(RifaLugar.codigo)))


def fijar(
    db: Session,
    rifa: Rifa,
    tipo: str,
    codigos: Iterable[str] | None,
    pais: str | None = None,
    fuente: str | None = None,
) -> bool:
    """Guarda el lugar de venta. Devuelve si cambió. No hace commit."""
    limpios = normalizar(db, tipo, codigos, pais)
    cambia = tipo != rifa.tipo_lugar or limpios != codigos_de(db, rifa.id)
    if rifa.publicada_en is not None and cambia:
        raise Conflicto("LUGAR_CONGELADO", "Esta rifa ya se publicó: el lugar donde se vende no cambia.")
    if fuente is not None:
        rifa.lugar_fuente = fuente
    if not cambia:
        return False
    rifa.tipo_lugar = tipo
    rifa.pais = PAIS
    rifa.moneda = db.scalar(select(Pais.moneda).where(Pais.codigo == PAIS)) or rifa.moneda
    db.execute(delete(RifaLugar).where(RifaLugar.rifa_id == rifa.id))
    db.add_all([RifaLugar(rifa_id=rifa.id, codigo=c) for c in limpios])
    db.flush()
    if rifa.autoridad is not None:
        anotar_autoridad(db, rifa)
    return True


def elegir(db: Session, rifa: Rifa, lugar: dict[str, Any]) -> None:
    """El que manda quien rifa. No tapa la fuente que haya anotado el equipo. No hace commit."""
    fijar(db, rifa, lugar["tipo"], lugar.get("codigos"), lugar.get("pais"), None if rifa.lugar_fuente else LO_ELIGIO)


def elegido(rifa: Rifa) -> bool:
    """Falso solo en un borrador que sigue con «todo el país» sin que nadie lo haya confirmado."""
    return (
        rifa.lugar_fuente is not None
        or rifa.tipo_lugar != TipoLugar.PAIS
        or rifa.fecha_sorteo is not None
        or rifa.estado != EstadoRifa.BORRADOR
    )


# ---- Salida ------------------------------------------------------------------------------------------


def _enumerar(nombres: list[str]) -> str:
    if len(nombres) > NOMBRES_EN_TEXTO:
        return f"{', '.join(nombres[:NOMBRES_EN_TEXTO])} y {len(nombres) - NOMBRES_EN_TEXTO} más"
    return nombres[0] if len(nombres) == 1 else f"{', '.join(nombres[:-1])} y {nombres[-1]}"


def _texto(tipo: str, lugares: list[dict[str, str]]) -> str:
    if tipo == TipoLugar.PAIS or not lugares:
        return TODO_EL_PAIS
    if tipo == TipoLugar.DEPARTAMENTO:
        return _enumerar([x["nombre"] for x in lugares])
    departamentos = {x["departamento"] for x in lugares}
    nombres = _enumerar([x["nombre"] for x in lugares])
    if len(departamentos) == 1:
        unico = departamentos.pop()
        return nombres if unico == nombres else f"{nombres} ({unico})"
    return nombres


def bloques(db: Session, rifas: Iterable[Rifa]) -> dict[uuid.UUID, dict[str, Any]]:
    """El lugar de venta de cada rifa, con dos consultas para toda la lista."""
    lista = list(rifas)
    por_rifa: dict[uuid.UUID, list[str]] = {r.id: [] for r in lista}
    acotadas = [r.id for r in lista if r.tipo_lugar != TipoLugar.PAIS]
    nombres: dict[str, tuple[str, str]] = {}
    if acotadas:
        filas = db.execute(
            select(RifaLugar.rifa_id, RifaLugar.codigo)
            .where(RifaLugar.rifa_id.in_(acotadas))
            .order_by(RifaLugar.codigo)
        ).all()
        for rifa_id, codigo in filas:
            por_rifa[rifa_id].append(codigo)
        codigos = {c for _, c in filas}
        for m in db.scalars(
            select(Municipio).where(or_(Municipio.codigo.in_(codigos), Municipio.departamento_codigo.in_(codigos)))
        ):
            departamento = municipios.nombre_propio(m.departamento)
            nombres[m.codigo] = (municipios.nombre_propio(m.nombre), departamento)
            nombres[m.departamento_codigo] = (departamento, departamento)
    salida = {}
    for r in lista:
        lugares = [
            {"codigo": c, "nombre": nombres.get(c, (c, ""))[0], "departamento": nombres.get(c, (c, ""))[1]}
            for c in por_rifa[r.id]
        ]
        salida[r.id] = {
            "tipo": r.tipo_lugar,
            "pais": r.pais,
            "codigos": por_rifa[r.id],
            "lugares": lugares,
            "texto": _texto(r.tipo_lugar, lugares),
        }
    return salida


def bloque(db: Session, rifa: Rifa) -> dict[str, Any]:
    return bloques(db, [rifa])[rifa.id]


# ---- Quién la autoriza ----------------------------------------------------------------------------------


def anotar_autoridad(db: Session, rifa: Rifa) -> None:
    """Solo con las cinco garantías: una «Verificada por Clover» no nombra autoridades."""
    if rifa.nivel_garantias != NivelGarantias.CINCO_GARANTIAS:
        rifa.autoridad = rifa.autoridad_nombre = None
        return
    lugar = bloque(db, rifa)
    rifa.autoridad, rifa.autoridad_nombre = autoridades.de_lugar(lugar["tipo"], lugar["lugares"])


def autoridades_de(db: Session, rifas: Iterable[Rifa]) -> dict[uuid.UUID, dict[str, Any] | None]:
    """La que quedó escrita. En un borrador, la que le tocaría hoy según el lugar y el nivel de la plataforma."""
    lista = list(rifas)
    defecto = niveles.nivel_defecto(db)
    faltan = bloques(
        db,
        [r for r in lista if r.autoridad is None and (r.nivel_garantias or defecto) != NivelGarantias.VERIFICADA],
    )
    salida: dict[uuid.UUID, dict[str, Any] | None] = {}
    for r in lista:
        if r.autoridad is not None:
            salida[r.id] = autoridades.salida(r.autoridad, r.autoridad_nombre or "")
        elif r.id in faltan:
            salida[r.id] = autoridades.salida(*autoridades.de_lugar(faltan[r.id]["tipo"], faltan[r.id]["lugares"]))
        else:
            salida[r.id] = None
    return salida


def autoridad(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    return autoridades_de(db, [rifa])[rifa.id]


# ---- Quién puede comprar --------------------------------------------------------------------------------


def puede_comprar(lugar_venta: dict[str, Any], persona: LugarPersona) -> bool | None:
    if persona.fuera_del_pais or lugar_venta.get("pais", PAIS) != PAIS:
        return False
    tipo, codigos = lugar_venta["tipo"], lugar_venta["codigos"]
    if tipo == TipoLugar.PAIS:
        return True
    if persona.departamento is None:
        return None
    if tipo == TipoLugar.DEPARTAMENTO:
        return persona.departamento in codigos
    if persona.municipio is not None:
        return persona.municipio.codigo in codigos
    # Solo se sabe el departamento: basta para descartar, no para asegurar.
    return None if any(c.startswith(persona.departamento) for c in codigos) else False


def en_frase(texto: str) -> str:
    """El lugar justo antes de un punto: «Bogotá, D. C.» ya trae el suyo."""
    return texto.removesuffix(".")


def exigir(db: Session, rifa: Rifa, persona: LugarPersona) -> None:
    """Frena la compra desde un lugar donde la rifa no se vende."""
    if rifa.pais == PAIS and rifa.tipo_lugar == TipoLugar.PAIS and not persona.fuera_del_pais:
        return
    venta = bloque(db, rifa)
    puede = puede_comprar(venta, persona)
    if puede:
        return
    pais = db.scalar(select(Pais.nombre).where(Pais.codigo == rifa.pais)) or "otro país"
    donde = f"en {pais}" if rifa.tipo_lugar == TipoLugar.PAIS else f"en {en_frase(venta['texto'])}"
    detalles = {"lugar": venta, "tu_lugar": persona.salida()}
    if puede is None:
        raise ErrorClover(
            "LUGAR_DESCONOCIDO",
            f"Esta rifa solo se vende {donde}. Para comprar, activa tu ubicación o completa el municipio en tu "
            "registro.",
            422,
            detalles=detalles,
        )
    m = persona.municipio
    if rifa.pais != PAIS:
        tu_lugar = ""
    elif m is not None:
        nombre, departamento = municipios.nombre_propio(m.nombre), municipios.nombre_propio(m.departamento)
        estas = nombre if nombre == departamento else f"{nombre} ({departamento})"
        segun = "Según tu registro, vives" if persona.origen == "registro" else "Según tu ubicación, estás"
        tu_lugar = f" {segun} en {en_frase(estas)}."
    else:
        tu_lugar = " Según tu ubicación, estás fuera de ese lugar."
    raise ErrorClover(
        "FUERA_DEL_LUGAR_DE_VENTA",
        f"Esta rifa solo se vende {donde}.{tu_lugar} Puedes verla, pero no comprarla.",
        403,
        detalles=detalles,
    )


def filtro(persona: LugarPersona) -> Any:
    """Condición SQL sobre `Rifa`: las de todo el país y las que cubren el lugar de la persona."""
    en_todo_el_pais = and_(Rifa.pais == PAIS, Rifa.tipo_lugar == TipoLugar.PAIS)
    codigos = persona.codigos
    if not codigos:
        return en_todo_el_pais
    return or_(en_todo_el_pais, exists().where(RifaLugar.rifa_id == Rifa.id, RifaLugar.codigo.in_(codigos)))


def cercania(persona: LugarPersona) -> Any:
    """Qué tan cerca se vende: 0 en su municipio, 1 en su departamento, 2 en todo el país, 3 en otro municipio de su
    departamento, 4 en otra parte. Sin saber dónde está, todas quedan iguales."""
    codigos = [
        (c, orden)
        for c, orden in ((persona.municipio.codigo if persona.municipio else None, 0), (persona.departamento, 1))
        if c
    ]
    if not codigos:
        return literal(0)

    def en(condicion: Any) -> Any:
        return exists().where(RifaLugar.rifa_id == Rifa.id, condicion)

    casos = [(en(RifaLugar.codigo == c), orden) for c, orden in codigos]
    casos.append((Rifa.tipo_lugar == TipoLugar.PAIS, 2))
    casos.append((en(RifaLugar.codigo.startswith(persona.departamento)), 3))
    return case(*casos, else_=4)
