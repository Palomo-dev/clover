"""La revisión automática en el panel: cómo va cada área, sus casos, la muestra diaria y el interruptor.

- Apagar un área es inmediato y lo hace una persona. Encenderla lo piden y aprueban dos.
- De lo que pasó solo se elige cada mañana una parte al azar para que una persona lo vuelva a mirar. Tres errores
  confirmados en un día apagan el área.
"""

import math
import random
import uuid
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import and_, exists, func, or_, select, update
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Pagina, Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.catalogo.modelos import Parametro
from app.modulos.revision_automatica import motivos, motor, parametros
from app.modulos.revision_automatica.modelos import (
    Accion,
    Area,
    CambioArea,
    Color,
    DecisionPersona,
    EstadoMuestra,
    Modo,
    Muestra,
    Revision,
)
from app.modulos.revision_automatica.proveedor import COLOR_TEXTO
from app.modulos.social_contenido import videos

ACCION_ENCENDER = "revision.encender"
MINIMO_EXPLICACION = 20
NOMBRE_AREA = {
    Area.IDENTIDAD: "Identidad",
    Area.PAPELES: "Papeles de los premios",
    Area.VIDEOS: "Videos",
    Area.RIFAS: "Rifas",
    Area.FOTOS: "Fotos de grupos y novedades",
}
ACCION_TEXTO = {
    Accion.PENDIENTE: "Por revisar",
    Accion.SOLO_ANOTADA: "Solo se anotó",
    Accion.APROBADA_SOLA: "Pasó sola",
    Accion.LISTA_PARA_APROBAR: "Lista para aprobar",
    Accion.A_UNA_PERSONA: "La ve una persona",
    Accion.FRENADA: "Se frenó",
    Accion.DESCARTADA: "Ya no aplica",
}
SIEMPRE_PERSONA = {
    Area.IDENTIDAD: [
        "Empresas que rifan por primera vez",
        "Nombres parecidos a una marca conocida",
        "Quien no autorizó comparar su cara",
    ],
    Area.PAPELES: ["Papeles que no se pueden leer"],
    Area.VIDEOS: ["El primer video de cada rifador", "Rifadores con una sanción vigente", "Videos con varios reportes"],
    Area.RIFAS: ["Todas: publicar una rifa siempre lo aprueba una persona"],
    Area.FOTOS: ["Fotos de quien tiene una sanción vigente"],
}
_UNIDADES_MINIMO = ("pb", "años", "COP", "reportes")


def _utc(dia: date) -> datetime:
    return datetime(dia.year, dia.month, dia.day, tzinfo=reloj.ZONA_NEGOCIO)


def _bogota(d: datetime | None) -> datetime | None:
    return d.astimezone(reloj.ZONA_NEGOCIO) if d else None


# ---- Cómo va ---------------------------------------------------------------------------------------------------


def _estado(db: Session, area: Area) -> dict[str, Any]:
    modo = parametros.modo(db, area)
    esperan = (
        db.scalar(
            select(func.count())
            .select_from(Revision)
            .where(Revision.area == area, Revision.reintentar_en.is_not(None), Revision.sin_analisis.is_(True))
        )
        or 0
    )
    cambio = db.scalar(select(CambioArea).where(CambioArea.area == area).order_by(CambioArea.en.desc()).limit(1))
    pedido = db.scalar(
        select(Aprobacion.codigo).where(
            Aprobacion.accion == ACCION_ENCENDER,
            Aprobacion.objeto_id == area,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    estado = "apagada" if modo == Modo.APAGADA else "sin_respuesta" if esperan else str(modo)
    textos = {
        "apagada": "Apagada: todo lo ve una persona.",
        "sin_respuesta": "El análisis no responde. Nada se aprobó de más: lo que llegó pasó a la cola y volvemos a "
        "intentar solos.",
        "observacion": "Revisa en silencio: anota lo que habría hecho y se compara con lo que decide el equipo.",
        "encendida": "Funcionando.",
    }
    return {
        "estado": estado,
        "modo": str(modo),
        "texto": textos[estado],
        "en_espera": esperan,
        "ultimo_cambio": _cambio(db, cambio) if cambio else None,
        "pedido_encender": pedido,
    }


def _cambio(db: Session, c: CambioArea) -> dict[str, Any]:
    """Un cambio de modo, con quién lo pidió y quién lo aprobó. Apagar es de una sola persona: `aprobado_por` vacío."""
    return {
        "desde": c.desde,
        "hacia": c.hacia,
        "motivo_codigo": c.motivo_codigo,
        "explicacion": c.explicacion,
        "por": motor.nombre_de(db.get(Usuario, c.por)) if c.por else "Se apagó sola",
        "aprobado_por": motor.nombre_de(db.get(Usuario, c.aprobado_por)) if c.aprobado_por else None,
        "en": _bogota(c.en),
    }


def _coincidencias(db: Session, area: Area, desde: datetime) -> dict[str, Any]:
    """Qué tanto coincide lo que habría hecho sola con lo que decidió el equipo. Lo amarillo no cuenta: ahí no opina."""
    acierta = or_(
        and_(Revision.color == Color.VERDE, Revision.decision_persona == DecisionPersona.APROBO),
        and_(Revision.color == Color.ROJO, Revision.decision_persona == DecisionPersona.NO_APROBO),
    )
    de_mas = and_(Revision.color == Color.VERDE, Revision.decision_persona == DecisionPersona.NO_APROBO)
    total, bien, mal = db.execute(
        select(func.count(), func.count().filter(acierta), func.count().filter(de_mas)).where(
            Revision.area == area,
            Revision.creada_en >= desde,
            Revision.decision_persona.is_not(None),
            Revision.color.in_((Color.VERDE, Color.ROJO)),
        )
    ).one()
    return {
        "comparadas": total,
        "coinciden": bien,
        "coinciden_pb": bien * 10_000 // total if total else None,
        "habria_aprobado_de_mas": mal,
    }


def resumen(db: Session, dia: date | None = None) -> dict[str, Any]:
    dia = dia or reloj.hoy_bogota()
    desde, hasta = _utc(dia), _utc(dia + timedelta(days=1))
    en_dia = and_(Revision.creada_en >= desde, Revision.creada_en < hasta, Revision.accion != Accion.DESCARTADA)
    cuentas: dict[str, dict[str, int]] = {}
    for area, accion, n in db.execute(
        select(Revision.area, Revision.accion, func.count()).where(en_dia).group_by(Revision.area, Revision.accion)
    ):
        cuentas.setdefault(area, {})[accion] = n
    areas = []
    for a in Area:
        c = cuentas.get(a, {})
        areas.append(
            {
                "area": str(a),
                "nombre": NOMBRE_AREA[a],
                **_estado(db, a),
                "llegaron": sum(c.values()),
                "sistema": c.get(Accion.APROBADA_SOLA, 0),
                "listas_para_aprobar": c.get(Accion.LISTA_PARA_APROBAR, 0),  # rifas en verde: falta la persona
                "persona": c.get(Accion.A_UNA_PERSONA, 0),
                "frenadas": c.get(Accion.FRENADA, 0),
                "solo_anotadas": c.get(Accion.SOLO_ANOTADA, 0),
                "por_revisar": c.get(Accion.PENDIENTE, 0),
            }
        )
    solas, total = sum(a["sistema"] for a in areas), sum(a["llegaron"] for a in areas)
    ultimas = db.scalars(
        select(Revision)
        .where(en_dia, Revision.accion.in_((Accion.A_UNA_PERSONA, Accion.FRENADA)))
        .order_by(Revision.revisada_en.desc())
        .limit(10)
    )
    return {
        "dia": dia,
        "resueltas_por_el_sistema": solas,
        "total": total,
        "porcentaje_pb": solas * 10_000 // total if total else None,
        "areas": areas,
        "pasaron_a_una_persona": [caso_breve(db, r) for r in ultimas],
        "muestra_pendiente": db.scalar(
            select(func.count()).select_from(Muestra).where(Muestra.estado == EstadoMuestra.PENDIENTE)
        ),
    }


def area(db: Session, a: Area) -> dict[str, Any]:
    desde = reloj.ahora() - timedelta(days=30)
    bien, errores, faltan = db.execute(
        select(
            func.count().filter(Muestra.estado == EstadoMuestra.BIEN),
            func.count().filter(Muestra.estado == EstadoMuestra.ERROR),
            func.count().filter(Muestra.estado == EstadoMuestra.PENDIENTE),
        ).where(Muestra.area == a, Muestra.elegida_en >= desde)
    ).one()
    valores = parametros.minimos(db, a)
    filas = {p.clave: p for p in db.scalars(select(Parametro).where(Parametro.clave.in_(valores)))}
    cambios = db.scalars(select(CambioArea).where(CambioArea.area == a).order_by(CambioArea.en.desc()).limit(20))
    return {
        "area": str(a),
        "nombre": NOMBRE_AREA[a],
        **_estado(db, a),
        "version_reglas": parametros.version(valores),
        "minimos": [
            {"clave": c, "valor": v, "unidad": filas[c].unidad, "descripcion": filas[c].descripcion}
            for c, v in valores.items()
            if c in filas
        ],
        "siempre_una_persona": SIEMPRE_PERSONA[a],
        "ultimos_30_dias": {
            **_coincidencias(db, a, desde),
            "muestra_bien": bien,
            "muestra_errores": errores,
            "muestra_pendiente": faltan,
            "aciertos_pb": bien * 10_000 // (bien + errores) if bien + errores else None,
        },
        "cambios": [_cambio(db, c) for c in cambios],
    }


def simular(db: Session, a: Area, clave: str, valor: int) -> dict[str, Any]:
    """«Con 90 %, en los últimos 7 días habrían pasado 11 más a una persona». Usa lo que ya se midió; no cambia nada."""
    vigente = parametros.minimos(db, a).get(clave)
    if not clave.endswith("_pb") or vigente is None:
        raise ErrorClover("PARAMETRO_NO_SIMULABLE", "Solo se prueban los mínimos en porcentaje de esta área.", 422)
    condicion = clave.removeprefix(f"rev_{a}_").removesuffix("_pb")
    alias = {"promesas": "promesas_dichas"}.get(condicion, condicion)
    desde = reloj.ahora() - timedelta(days=7)
    revisadas = pasan = dejan = 0
    for condiciones in db.scalars(
        select(Revision.condiciones).where(Revision.area == a, Revision.creada_en >= desde, Revision.color.is_not(None))
    ):
        medida = next((c for c in condiciones if c["clave"] == alias and c["valor_pb"] is not None), None)
        if medida is None:
            continue
        revisadas += 1
        otras = all(c["color"] == Color.VERDE for c in condiciones if c is not medida)
        antes, despues = medida["valor_pb"] >= vigente, medida["valor_pb"] >= valor
        pasan += otras and antes and not despues
        dejan += otras and despues and not antes
    return {
        "clave": clave,
        "vigente": vigente,
        "valor": valor,
        "dias": 7,
        "revisadas": revisadas,
        "mas_a_una_persona": pasan,
        "menos_a_una_persona": dejan,
    }


# ---- Casos -----------------------------------------------------------------------------------------------------


def caso_breve(db: Session, r: Revision) -> dict[str, Any]:
    razon = next((c for color in (Color.ROJO, Color.AMARILLO) for c in r.condiciones if c["color"] == color), None)
    return {
        "codigo": r.codigo,
        "area": r.area,
        "area_nombre": NOMBRE_AREA[Area(r.area)],
        "objeto": r.objeto_codigo,
        "objeto_id": r.objeto_id,
        "nombre": r.objeto_nombre,
        "color": r.color,
        "color_texto": COLOR_TEXTO[Color(r.color)] if r.color else None,
        "accion": r.accion,
        "accion_texto": ACCION_TEXTO[Accion(r.accion)],
        "modo": r.modo,
        "razon": razon["detalle"] if razon else None,
        "creada_en": _bogota(r.creada_en),
        "revisada_en": _bogota(r.revisada_en),
        "decision_persona": r.decision_persona,
        "decidida_por": motor.nombre_de(db.get(Usuario, r.decidida_por)) if r.decidida_por else None,
    }


def casos(
    db: Session, a: Area | None, color: Color | None, accion: Accion | None, objeto: str | None, pagina: Paginacion
) -> Pagina[dict[str, Any]]:
    condiciones: list[Any] = [Revision.accion != Accion.DESCARTADA]
    if a:
        condiciones.append(Revision.area == a)
    if color:
        condiciones.append(Revision.color == color)
    if accion:
        condiciones.append(Revision.accion == accion)
    if objeto:
        condiciones.append(Revision.objeto_codigo == objeto.strip().upper())
    total = db.scalar(select(func.count()).select_from(Revision).where(*condiciones)) or 0
    filas = db.scalars(
        select(Revision)
        .where(*condiciones)
        .order_by(Revision.creada_en.desc(), Revision.codigo.desc())
        .offset(pagina.desde)
        .limit(pagina.por_pagina)
    )
    return pagina.armar([caso_breve(db, r) for r in filas], total)


def _por_codigo(db: Session, codigo: str, bloquear: bool = False) -> Revision:
    q = select(Revision).where(Revision.codigo == codigo.strip().upper())
    r = db.scalar(q.with_for_update() if bloquear else q)
    if r is None:
        raise NoEncontrado("No encontramos esa revisión.", "REVISION_NO_ENCONTRADA")
    return r


def caso(db: Session, codigo: str) -> dict[str, Any]:
    r = _por_codigo(db, codigo)
    muestra = db.get(Muestra, r.id)
    anteriores = db.scalars(
        select(Revision)
        .where(Revision.area == r.area, Revision.objeto_id == r.objeto_id, Revision.id != r.id)
        .order_by(Revision.creada_en.desc())
        .limit(10)
    )
    return {
        **caso_breve(db, r),
        "condiciones": r.condiciones,
        "version_reglas": r.version_reglas,
        "sin_analisis": r.sin_analisis,
        "intentos": r.intentos,
        "proximo_intento_en": _bogota(r.reintentar_en),
        "muestra": _muestra(db, muestra, r) if muestra else None,
        "anteriores": [caso_breve(db, x) for x in anteriores],
    }


# ---- La muestra ------------------------------------------------------------------------------------------------


def _muestra(db: Session, m: Muestra, r: Revision) -> dict[str, Any]:
    return {
        "revision": r.codigo,
        "area": m.area,
        "objeto": r.objeto_codigo,
        "nombre": r.objeto_nombre,
        "origen": m.origen,
        "estado": m.estado,
        "elegida_en": _bogota(m.elegida_en),
        "condicion": m.condicion,
        "explicacion": m.explicacion,
        "mirada_por": motor.nombre_de(db.get(Usuario, m.mirada_por)) if m.mirada_por else None,
        "mirada_en": _bogota(m.mirada_en),
        "condiciones": [{"clave": c["clave"], "titulo": c["titulo"]} for c in r.condiciones],
    }


def muestra(db: Session, a: Area | None, estado: EstadoMuestra | None, pagina: Paginacion) -> Pagina[dict[str, Any]]:
    condiciones: list[Any] = [Muestra.area == a] if a else []
    if estado:
        condiciones.append(Muestra.estado == estado)
    total = db.scalar(select(func.count()).select_from(Muestra).where(*condiciones)) or 0
    filas = db.execute(
        select(Muestra, Revision)
        .join(Revision, Revision.id == Muestra.revision_id)
        .where(*condiciones)
        .order_by(Muestra.elegida_en.desc(), Revision.codigo)
        .offset(pagina.desde)
        .limit(pagina.por_pagina)
    ).all()
    return pagina.armar([_muestra(db, m, r) for m, r in filas], total)


def elegir_muestra(db: Session) -> int:
    """Trabajo: a las 06:00 elige al azar una parte de lo que pasó solo el día anterior, área por área (al menos una).
    Lo que recibe reportes después de pasar también entra, sin sorteo."""
    ahora = reloj.ahora()
    local = ahora.astimezone(reloj.ZONA_NEGOCIO)
    n = _por_reportes(db, ahora)
    if f"{local:%H:%M}" < str(parametros.leer(db, "rev_muestra_hora")):
        db.commit()
        return n
    hoy = local.date()
    desde, hasta = _utc(hoy - timedelta(days=1)), _utc(hoy)
    parte = int(parametros.leer(db, "rev_muestra_pb"))
    azar = random.SystemRandom()
    for a in Area:
        ya = db.scalar(
            select(exists().where(Muestra.area == a, Muestra.origen == "azar", Muestra.elegida_en >= _utc(hoy)))
        )
        if ya or not parte:
            continue
        ids = list(
            db.scalars(
                select(Revision.id).where(
                    Revision.area == a,
                    Revision.accion == Accion.APROBADA_SOLA,
                    Revision.revisada_en >= desde,
                    Revision.revisada_en < hasta,
                    ~exists().where(Muestra.revision_id == Revision.id),
                )
            )
        )
        if not ids:
            continue
        elegidas = azar.sample(ids, min(len(ids), max(1, math.ceil(len(ids) * parte / 10_000))))
        db.add_all(Muestra(revision_id=i, area=a, origen="azar", elegida_en=ahora) for i in elegidas)
        db.flush()
        n += len(elegidas)
        auditoria.registrar(
            db, "revision.muestra_elegida", "revision_automatica", a, None, {"de": len(ids), "elegidas": len(elegidas)}
        )
        eventos.publicar(db, "revision.muestra_elegida", {"area": str(a), "de": len(ids), "elegidas": len(elegidas)})
    db.commit()
    return n


def _por_reportes(db: Session, ahora: datetime) -> int:
    from app.modulos.social_mensajes.modelos import Reporte

    minimo = int(parametros.leer(db, "rev_videos_reportes"))
    reportados = (
        select(Reporte.objeto_id)
        .where(Reporte.objeto_tipo == "video")
        .group_by(Reporte.objeto_id)
        .having(func.count(func.distinct(Reporte.reportante_id)) >= minimo)
    )
    ids = list(
        db.scalars(
            select(Revision.id).where(
                Revision.area == Area.VIDEOS,
                Revision.accion == Accion.APROBADA_SOLA,
                Revision.objeto_codigo.in_(reportados),
                ~exists().where(Muestra.revision_id == Revision.id),
            )
        )
    )
    db.add_all(Muestra(revision_id=i, area=Area.VIDEOS, origen="reportes", elegida_en=ahora) for i in ids)
    db.flush()
    return len(ids)


def responder_muestra(
    db: Session, actor: Usuario, codigo: str, de_acuerdo: bool, condicion: str | None, explicacion: str | None
) -> dict[str, Any]:
    """«¿Tú también lo habrías aprobado?»"""
    r = _por_codigo(db, codigo, bloquear=True)
    m = db.get(Muestra, r.id, with_for_update=True)
    if m is None:
        raise NoEncontrado("Este caso no está en la muestra.", "MUESTRA_NO_ENCONTRADA")
    if m.estado != EstadoMuestra.PENDIENTE:
        raise Conflicto("MUESTRA_YA_RESPONDIDA", "Otra persona ya miró este caso.", detalles={"estado": m.estado})
    explicacion = (explicacion or "").strip()
    if not de_acuerdo:
        if condicion not in {c["clave"] for c in r.condiciones} | {"otra"}:
            raise ErrorClover("CONDICION_REQUERIDA", "Elige en qué se equivocó.", 422, detalles={"campo": "condicion"})
        if len(explicacion) < MINIMO_EXPLICACION:
            raise ErrorClover(
                "MOTIVO_REQUERIDO",
                f"Explica qué viste con al menos {MINIMO_EXPLICACION} caracteres.",
                422,
                detalles={"campo": "explicacion", "minimo": MINIMO_EXPLICACION},
            )
        m.condicion, m.explicacion = condicion, explicacion
    m.estado = EstadoMuestra.BIEN if de_acuerdo else EstadoMuestra.ERROR
    m.mirada_por, m.mirada_en = actor.id, reloj.ahora()
    db.flush()
    datos = {"area": r.area, "objeto": r.objeto_codigo, "version_reglas": r.version_reglas}
    if de_acuerdo:
        auditoria.registrar(db, "revision.muestra_bien", "revision_automatica", r.codigo, actor, datos)
        db.commit()
        return {**_muestra(db, m, r), "mensaje": "Listo. Queda como acierto.", "area_apagada": False}
    datos["condicion"] = condicion
    auditoria.registrar(
        db, "revision.muestra_error", "revision_automatica", r.codigo, actor, {**datos, "explicacion": explicacion}
    )
    oculto = False
    if r.area == Area.VIDEOS:
        oculto = videos.devolver_a_revision(
            db, uuid.UUID(r.objeto_id), actor, "La muestra encontró un error: volvió a la cola"
        )
    elif r.area == Area.FOTOS:
        from app.modulos.social_mensajes import fotos

        oculto = fotos.devolver_a_revision(db, uuid.UUID(r.objeto_id), actor)
    eventos.publicar(
        db,
        "revision.error_confirmado",
        {**datos, "revision_codigo": r.codigo, "objeto_id": r.objeto_id, "oculto": oculto},
    )
    apagada = _apagar_por_errores(db, Area(r.area))
    db.commit()
    mensaje = "Gracias. Queda como error."
    if oculto:
        que = "El video" if r.area == Area.VIDEOS else "La foto"
        mensaje += f" {que} dejó de verse mientras otra persona lo confirma."
    if apagada:
        mensaje += " Con este error, el área se apagó sola: desde ahora todo lo ve una persona."
    return {**_muestra(db, m, r), "mensaje": mensaje, "area_apagada": apagada}


def _apagar_por_errores(db: Session, a: Area) -> bool:
    param = _bloquear_modo(db, a)
    if param.valor != Modo.ENCENDIDA:
        return False
    tope = int(parametros.leer(db, "rev_muestra_errores"))
    ultimo = db.scalar(select(func.max(CambioArea.en)).where(CambioArea.area == a, CambioArea.hacia == Modo.ENCENDIDA))
    hoy = _utc(reloj.hoy_bogota())
    # Los errores de antes de volver a encenderla ya la apagaron una vez.
    desde = max(hoy, ultimo) if ultimo else hoy
    errores = db.scalar(
        select(func.count())
        .select_from(Muestra)
        .where(Muestra.area == a, Muestra.estado == EstadoMuestra.ERROR, Muestra.mirada_en >= desde)
    )
    if tope <= 0 or (errores or 0) < tope:
        return False
    _cambiar_modo(db, param, a, Modo.APAGADA, "errores_en_muestra", f"{errores} errores confirmados en un día.", None)
    return True


# ---- El interruptor --------------------------------------------------------------------------------------------


def _bloquear_modo(db: Session, a: Area) -> Parametro:
    param = db.get(Parametro, parametros.clave_modo(a), with_for_update=True, populate_existing=True)
    assert param is not None
    return param


def _cambiar_modo(
    db: Session,
    param: Parametro,
    a: Area,
    hacia: Modo,
    motivo: str,
    explicacion: str,
    por: uuid.UUID | None,
    aprobado_por: Usuario | None = None,
) -> None:
    desde, param.valor = param.valor, str(hacia)
    param.actualizado_en = reloj.ahora()
    db.add(
        CambioArea(
            area=a,
            desde=desde,
            hacia=hacia,
            motivo_codigo=motivo,
            explicacion=explicacion,
            por=por,
            aprobado_por=aprobado_por.id if aprobado_por else None,
            en=reloj.ahora(),
        )
    )
    if hacia == Modo.APAGADA:
        # Lo que estaba en la fila lo ve una persona: con el área apagada no se revisa nada más.
        db.execute(
            update(Revision)
            .where(Revision.area == a, Revision.reintentar_en.is_not(None))
            .values(reintentar_en=None, modo=Modo.APAGADA)
        )
        db.execute(
            update(Revision)
            .where(Revision.area == a, Revision.accion == Accion.PENDIENTE)
            .values(accion=Accion.DESCARTADA)
        )
    actor = aprobado_por or (db.get(Usuario, por) if por else None)
    datos = {"area": str(a), "desde": desde, "hacia": str(hacia), "motivo_codigo": motivo}
    auditoria.registrar(
        db, "revision.area_cambiada", "revision_automatica", a, actor, {**datos, "explicacion": explicacion}
    )
    nombre = "revision.area_apagada" if hacia == Modo.APAGADA else "revision.area_encendida"
    eventos.publicar(db, nombre, {**datos, "sola": actor is None})
    db.flush()


def apagar(db: Session, actor: Usuario, a: Area, motivo_codigo: str, explicacion: str | None) -> dict[str, Any]:
    m = catalogo_motivos.validar(db, motivos.APAGAR, motivo_codigo, explicacion)
    param = _bloquear_modo(db, a)
    if param.valor == Modo.APAGADA:
        raise Conflicto("AREA_YA_APAGADA", f"{NOMBRE_AREA[a]} ya está apagada.")
    _cambiar_modo(db, param, a, Modo.APAGADA, m.codigo, (explicacion or "").strip(), actor.id)
    db.commit()
    return {**area(db, a), "mensaje": "Apagada. Desde ya, todo lo ve una persona."}


def pedir_encender(
    db: Session, actor: Usuario, a: Area, modo: Modo, motivo_codigo: str, explicacion: str | None
) -> dict[str, Any]:
    ap = aprobaciones.pedir(db, actor, ACCION_ENCENDER, str(a), motivo_codigo, explicacion, {"modo": str(modo)})
    return {
        "aprobacion": ap.codigo,
        "estado": ap.estado,
        "mensaje": f"Pedido enviado. Otra persona del equipo aprueba encender {NOMBRE_AREA[a]}.",
    }


def validar_encender(db: Session, objeto_id: str, datos: dict[str, Any], _actor: Usuario) -> dict[str, Any]:
    try:
        a = Area(objeto_id)
    except ValueError as exc:
        raise NoEncontrado("Esa área no existe.", "AREA_NO_ENCONTRADA") from exc
    modo, vigente = datos.get("modo", Modo.ENCENDIDA), parametros.modo(db, a)
    if modo not in (Modo.ENCENDIDA, Modo.OBSERVACION):
        raise ErrorClover("MODO_INVALIDO", "Elige encendida u observacion.", 422)
    if modo == vigente:
        raise ErrorClover("SIN_CAMBIOS", f"{NOMBRE_AREA[a]} ya está así.", 422)
    desde = reloj.ahora() - timedelta(days=30)
    return {
        "modo": str(modo),
        "modo_anterior": str(vigente),
        "version_reglas": parametros.version(parametros.minimos(db, a)),
        "coincidencias": _coincidencias(db, a, desde),  # lo que mira quien aprueba
    }


def al_aprobar_encender(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    a, datos = Area(ap.objeto_id), ap.datos or {}
    param = _bloquear_modo(db, a)
    if param.valor != datos.get("modo_anterior"):
        raise Conflicto(
            "PARAMETRO_CAMBIO_ENTRE_TANTO", "El área cambió después de este pedido. Recházalo y haz uno nuevo."
        )
    _cambiar_modo(
        db, param, a, Modo(datos["modo"]), ap.motivo_codigo, ap.motivo_detalle or "", ap.pedida_por, aprobado_por=actor
    )
    return {"area": str(a), "modo": datos["modo"]}


def registrar() -> None:
    aprobaciones.registrar_accion(
        ACCION_ENCENDER,
        "revision_automatica",
        "revision.encender",
        "revision.encender",
        al_aprobar_encender,
        validar_encender,
        lista_motivos=motivos.ENCENDER,
        titulo="Encender la revisión automática de un área",
    )
