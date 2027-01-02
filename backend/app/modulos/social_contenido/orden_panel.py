"""Descubrir en el panel: cómo ordena, qué tal va, qué vería una persona de ejemplo y el cambio de los pesos (dos
personas). Ninguna cifra es de una persona en particular."""

from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from app.modulos.jugadores import lugar
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import comun, gustos, orden, prueba_orden, red_gustos
from app.modulos.social_contenido.modelos import (
    Compartido,
    Descarte,
    EstadoReconocimiento,
    EstadoVideo,
    Guardado,
    GustoPersona,
    Video,
    VideoPremio,
    Vista,
)

ACCION_PESOS = "descubrir.cambiar_pesos"
ACCION_PROBAR = "descubrir.probar_pesos"
ACCION_APRENDIDO = "descubrir.probar_aprendido"
NOMBRES = {
    "gusto": "Le gusta",
    "cierra_pronto": "Cierra pronto",
    "interesa": "Le interesa a mucha gente",
    "nueva": "Es nueva",
    "siguiendo": "Sigue al rifador",
    "variedad": "Variedad",
}


def vigentes(db: Session) -> dict[str, int]:
    return {k: int(comun.parametro(db, c)) for k, c in orden.CLAVES_PESO.items()}


def resumen(db: Session) -> dict[str, Any]:
    desde = reloj.ahora() - timedelta(days=7)

    def contar(columna: Any, *condiciones: Any) -> int:
        return db.scalar(select(func.count()).select_from(columna.class_).where(columna >= desde, *condiciones)) or 0

    vistas, completas = db.execute(
        select(func.count(), func.count().filter(Vista.segundos >= Video.duracion_segundos * 0.9))
        .join(Video, Video.id == Vista.video_id)
        .where(Vista.vista_en >= desde, Vista.rapida.is_(False))
    ).one()
    return {
        "pesos": [{"clave": k, "nombre": NOMBRES[k], "valor": v} for k, v in vigentes(db).items()],
        "ultimos_7_dias": {
            "vistas": vistas,
            "hasta_el_final_pb": completas * 10_000 // vistas if vistas else None,
            "pasados_rapido": contar(Vista.vista_en, Vista.rapida.is_(True)),
            "guardados": contar(Guardado.guardado_en),
            "compartidos": contar(Compartido.compartido_en),
            "no_me_interesa": contar(Descarte.creado_en),
        },
        "no_quieren_que_aprenda": db.scalar(
            select(func.count()).select_from(GustoPersona).where(GustoPersona.aprender.is_(False))
        ),
        "premios_por_confirmar": db.scalar(
            select(func.count(func.distinct(VideoPremio.video_id)))
            .join(Video, Video.id == VideoPremio.video_id)
            .where(
                VideoPremio.estado == EstadoReconocimiento.POR_CONFIRMAR,
                Video.estado.in_((EstadoVideo.PUBLICADO, EstadoVideo.EN_REVISION)),
            )
        ),
        "reglas": [
            "Primero se quita lo que la persona no puede comprar donde está.",
            f"No salen más de {orden.SEGUIDOS} videos seguidos del mismo rifador.",
            f"Uno de cada {orden.CADA_DISTINTO} es de algo distinto a lo de siempre.",
            "Nadie paga por salir primero.",
        ],
        "para_probar": prueba_orden.condiciones(db),
        "prueba": prueba_orden.panel(db),
        "aprendido": red_gustos.panel(db),
        "usamos": gustos.usamos(db),
        "no_usamos": gustos.NO_USAMOS,
    }


def ejemplo(db: Session, categorias: list[str], municipio: str | None, departamento: str | None) -> dict[str, Any]:
    codigos = {catalogo.categoria(db, c, para_crear=False).codigo for c in categorias}
    persona = lugar.de_consulta(db, None, municipio, departamento)
    gusto = gustos.Gusto(pesos=gustos.armar({}, codigos, {}))
    filas, _, _ = orden.ordenar(db, gusto, orden.condiciones_de(None, persona, False), reloj.ahora(), maximo=40)
    filas = filas[:10]
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({f.rifa_id for f in filas})))}
    return {
        "gustos": sorted(codigos),
        "lugar": persona.salida(),
        "videos": [
            {
                "codigo": f.codigo,
                "rifa_codigo": rifas[f.rifa_id].codigo,
                "nombre_premio": rifas[f.rifa_id].nombre_premio,
                "categoria": f.categoria,
                "puntaje": round(sum(f.partes.values()), 2),
                "partes": {k: round(f.partes.get(k, 0.0), 2) for k in orden.PARTES},
                "algo_distinto": f.distinto,
            }
            for f in filas
        ],
    }


# ---- Cambiar los pesos (dos personas) --------------------------------------------------------------------------


def validar_pesos(db: Session, _objeto_id: str, datos: dict[str, Any], _actor: Usuario) -> dict[str, Any]:
    nuevos = datos.get("pesos") or {}
    enteros = all(isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 100 for v in nuevos.values())
    if set(nuevos) != set(orden.CLAVES_PESO) or not enteros or sum(nuevos.values()) != 100:
        raise ErrorClover("PESOS_NO_SUMAN_100", "Los seis pesos son números enteros y suman 100.", 422)
    antes = vigentes(db)
    if nuevos == antes:
        raise ErrorClover("SIN_CAMBIOS", "Los pesos son iguales a los vigentes.", 422)
    return {"pesos": nuevos, "pesos_anteriores": antes}


def _exigir_los_mismos(db: Session, datos: dict[str, Any]) -> dict[str, int]:
    antes = vigentes(db)
    if antes != datos.get("pesos_anteriores"):
        raise Conflicto(
            "PARAMETRO_CAMBIO_ENTRE_TANTO", "Los pesos cambiaron después de este pedido. Recházalo y haz uno nuevo."
        )
    return antes


def al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    datos = ap.datos or {}
    antes = _exigir_los_mismos(db, datos)
    if (prueba := prueba_orden.activa(db, bloquear=True)) is not None:
        prueba_orden.terminar(db, prueba, "cambio_de_pesos", actor)
    for k, valor in datos["pesos"].items():
        p = db.get(Parametro, orden.CLAVES_PESO[k], with_for_update=True)
        assert p is not None
        p.valor, p.actualizado_en = valor, reloj.ahora()
    auditoria.registrar(
        db, "descubrir.pesos_cambiados", "parametro", "descubrir", actor, {"antes": antes, "despues": datos["pesos"]}
    )
    db.flush()
    return {"antes": antes, "despues": datos["pesos"]}


def validar_prueba(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    prueba_orden.exigir_ninguna(db)
    return validar_pesos(db, objeto_id, datos, actor)


def al_aprobar_prueba(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    datos = ap.datos or {}
    hoy = _exigir_los_mismos(db, datos)
    prueba = prueba_orden.empezar(db, datos["pesos"], hoy)
    detalle = {"pesos": prueba.pesos, "parte_pb": prueba.parte_pb, "termina_en": prueba.termina_en.isoformat()}
    auditoria.registrar(db, "descubrir.prueba_empezada", "parametro", "descubrir", actor, detalle)
    return detalle


def validar_aprendido(db: Session, _objeto_id: str, _datos: dict[str, Any], _actor: Usuario) -> dict[str, Any]:
    prueba_orden.exigir_ninguna(db)
    if red_gustos.lista(db) is None:
        raise Conflicto("APRENDIDO_NO_LISTO", "Lo aprendido todavía no le gana al orden de hoy. Espera a otra noche.")
    return {}


def al_aprobar_aprendido(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    validar_aprendido(db, "", {}, actor)  # pudo perder el examen mientras lo aprobaban
    hoy = vigentes(db)
    prueba = prueba_orden.empezar(db, {**hoy, "red": 1}, hoy)
    detalle = {"lo_aprendido": True, "parte_pb": prueba.parte_pb, "termina_en": prueba.termina_en.isoformat()}
    auditoria.registrar(db, "descubrir.prueba_empezada", "parametro", "descubrir", actor, detalle)
    return detalle


def pedir_aprendido(db: Session, actor: Usuario, motivo: str, detalle: str | None) -> dict[str, Any]:
    ap = aprobaciones.pedir(db, actor, ACCION_APRENDIDO, "descubrir", motivo, detalle, {})
    return {
        "aprobacion": ap.codigo,
        "estado": ap.estado,
        "mensaje": "Pedido enviado. Empieza cuando otra persona del equipo lo apruebe.",
    }


def pedir_pesos(db: Session, actor: Usuario, cuerpo: dict[str, Any], accion: str = ACCION_PESOS) -> dict[str, Any]:
    ap = aprobaciones.pedir(
        db,
        actor,
        accion,
        "descubrir",
        cuerpo["motivo_codigo"],
        cuerpo.get("motivo_detalle"),
        # Un panel sin actualizar no manda el sexto: se queda el de hoy.
        {"pesos": {**vigentes(db), **{k: cuerpo[k] for k in orden.CLAVES_PESO if cuerpo.get(k) is not None}}},
    )
    return {
        "aprobacion": ap.codigo,
        "estado": ap.estado,
        "mensaje": "Pedido enviado. Lo aprueba otra persona del equipo; mientras tanto siguen los pesos de hoy.",
    }


def registrar() -> None:
    aprobaciones.registrar_accion(
        ACCION_PESOS,
        "parametro",
        "descubrir.proponer",
        "descubrir.aprobar",
        al_aprobar,
        validar_pesos,
        lista_motivos="configuracion",
        titulo="Cambiar cómo ordena Descubrir",
    )
    aprobaciones.registrar_accion(
        ACCION_PROBAR,
        "parametro",
        "descubrir.proponer",
        "descubrir.aprobar",
        al_aprobar_prueba,
        validar_prueba,
        lista_motivos="configuracion",
        titulo="Probar otro orden de Descubrir",
    )
    aprobaciones.registrar_accion(
        ACCION_APRENDIDO,
        "parametro",
        "descubrir.proponer",
        "descubrir.aprobar",
        al_aprobar_aprendido,
        validar_aprendido,
        lista_motivos="configuracion",
        titulo="Probar lo aprendido de todos en Descubrir",
    )
