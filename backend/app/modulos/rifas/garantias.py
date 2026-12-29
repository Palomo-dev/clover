"""Garantías de una rifa: su nivel, el estado real de las cinco y lo que el equipo comprobó para aprobarla.

Regla que manda (docs-ui/DIRECCION-2026.md §8 bis): el sistema NUNCA afirma una garantía que esa rifa no tiene. Todo
texto o dato que hable de garantías sale de aquí:

    nivel_de(db, rifa) -> NivelGarantias            # el de la rifa; en borrador, el que rige hoy
    fijar_nivel(db, rifa, nivel) -> None            # al enviarla a revisión (o al iniciar su pago previo)
    es_verificada(rifa) -> bool                     # True si su nivel fijado es «Verificada por Clover»
    sello(db, rifa) -> dict                         # C2, C3, C7, C10, C15: las cinco con su estado y evidencia
    estado_visible(rifa) -> str                     # la palabra que ve el rifador
    comprobaciones_para(rifa) / registrar_revision  # A4 en «verificada»: qué se comprobó, quién y con qué evidencia
    afirma_de_mas(texto) -> str | None              # palabra que una rifa «verificada» no puede usar

La base también defiende la regla: una rifa «verificada» no puede tener autorización, póliza ni derechos
(`ck_rifas_verificada_sin_operador`, migración 0017).
"""

import re
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.config import ModoOperador
from app.core.errores import Conflicto, ErrorClover
from app.modulos.catalogo import niveles
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.operador import servicio as operador
from app.modulos.rifas import lugares, premios
from app.modulos.rifas.modelos import (
    ESTADO_VISIBLE_RIFADOR,
    EstadoPremio,
    EstadoRifa,
    EvidenciaRifa,
    ModoPoliza,
    PremioRifa,
    RevisionRifa,
    Rifa,
    TipoEvidencia,
)

E = EstadoRifa

SELLO_VERIFICADA = "Verificada por Clover"
SELLO_VERIFICADA_EN_REVISION = "En revisión por Clover"
SELLO_CINCO_EN_TRAMITE = "Garantías en trámite"
AVISO_VERIFICADA = "Esta rifa no tiene todavía autorización de operador, póliza ni derechos pagados."

# ---- Nivel ---------------------------------------------------------------------------------------------------


def es_verificada(rifa: Rifa) -> bool:
    return rifa.nivel_garantias == NivelGarantias.VERIFICADA


def nivel_de(db: Session, rifa: Rifa) -> NivelGarantias:
    if rifa.nivel_garantias:
        return NivelGarantias(rifa.nivel_garantias)
    return niveles.nivel_defecto(db)


def fijar_nivel(db: Session, rifa: Rifa, nivel: NivelGarantias) -> None:
    """Deja escrito el nivel con que la rifa se envía. No hace commit. Después de enviada, el nivel no cambia."""
    if rifa.enviada_en is not None and rifa.nivel_garantias not in (None, nivel):
        raise Conflicto("NIVEL_YA_FIJADO", "El nivel de garantías se fija al enviar la rifa y no cambia después.")
    if nivel == NivelGarantias.CINCO_GARANTIAS and not niveles.hay_operador():
        raise Conflicto("SIN_OPERADOR", "Todavía no hay operador: la rifa no puede tener las cinco garantías.")
    rifa.nivel_garantias = nivel
    if nivel == NivelGarantias.VERIFICADA:
        rifa.modo_operador = ModoOperador.SIN_OPERADOR
        rifa.poliza_modo = rifa.poliza_aseguradora = rifa.poliza_numero = rifa.poliza_documento_ref = None
        rifa.poliza_valor_asegurado = None
        rifa.poliza_vigente_hasta = None
    else:
        rifa.modo_operador = operador.modo_actual()
    lugares.anotar_autoridad(db, rifa)


def estado_visible(rifa: Rifa) -> str:
    if es_verificada(rifa) and rifa.estado == E.APROBADA:
        return "Aprobada"  # en este nivel la aprobación del equipo es el último paso antes de publicar
    return ESTADO_VISIBLE_RIFADOR.get(rifa.estado, rifa.estado)


# ---- Palabras que una rifa «verificada» no puede usar --------------------------------------------------------

# Se busca en lo que ESCRIBE el rifador (nombre y descripción del premio). «Oficial» y «legal» solos no se
# bloquean («camiseta oficial», «papeles legales»): se bloquea la afirmación sobre la rifa.
_AFIRMACIONES = (
    (re.compile(r"\bcoljuegos\b", re.I), "Coljuegos"),
    (re.compile(r"\b(rifa|sorteo|juego)s?\s+(100\s*%\s+)?(legal|oficial)(es)?\b", re.I), "rifa legal u oficial"),
    (re.compile(r"\bautorizad[ao]s?\s+(por|para|ante|con)\b", re.I), "autorizada"),
    (re.compile(r"\b(rifa|sorteo|juego)s?\s+autorizad[ao]s?\b", re.I), "autorizada"),
    (re.compile(r"\bresoluci[oó]n\s+(n[.º°o]*\s*)?\d", re.I), "número de resolución"),
)


def afirma_de_mas(texto: str | None) -> str | None:
    for patron, nombre in _AFIRMACIONES:
        if texto and patron.search(texto):
            return nombre
    return None


# ---- Revisión del equipo (A4) --------------------------------------------------------------------------------


@dataclass(frozen=True)
class Comprobacion:
    clave: str
    grupo: str  # rifador | premio
    texto: str  # lo que se le pide confirmar a quien revisa
    publico: str  # lo que ve el comprador en C3
    evidencia: tuple[str, ...] = ()  # tipos de evidencia de la rifa que la respaldan
    exige_nota: bool = False


COMPROBACIONES: tuple[Comprobacion, ...] = (
    Comprobacion(
        "rifador_identidad",
        "rifador",
        "La identidad del rifador coincide con sus documentos.",
        "Identidad del rifador",
    ),
    Comprobacion(
        "rifador_cuenta",
        "rifador",
        "La cuenta bancaria para el desembolso está a nombre del rifador.",
        "Cuenta bancaria a su nombre",
    ),
    Comprobacion(
        "premio_factura",
        "premio",
        "La factura corresponde al premio y está a nombre del rifador.",
        "Factura del premio",
        (TipoEvidencia.FACTURA,),
    ),
    Comprobacion(
        "premio_serial",
        "premio",
        "El serial de la foto es el mismo de la factura.",
        "Serial del premio",
        (TipoEvidencia.SERIAL,),
    ),
    Comprobacion(
        "premio_propiedad",
        "premio",
        "La prueba de propiedad es del rifador.",
        "Prueba de propiedad",
        (TipoEvidencia.PROPIEDAD,),
    ),
    Comprobacion(
        "premio_fotos",
        "premio",
        "Las fotos son del premio real.",
        "Fotos del premio real",
        (TipoEvidencia.FOTO,),
    ),
    Comprobacion(
        "premio_valor",
        "premio",
        "El valor declarado corresponde a su precio en el mercado. Escribe dónde lo comparaste.",
        "Valor comparado con el mercado",
        exige_nota=True,
    ),
)
NOTA_MINIMA = 10

# Una vivienda no tiene factura ni serial: se comprueba con sus papeles, y su valor sale del avalúo.
COMPROBACIONES_VIVIENDA: tuple[Comprobacion, ...] = (
    Comprobacion(
        "premio_tradicion",
        "premio",
        "El certificado de tradición está a nombre del rifador y no tiene hipoteca, embargo ni otra limitación.",
        "Certificado de tradición",
        (TipoEvidencia.TRADICION,),
    ),
    Comprobacion(
        "premio_avaluo",
        "premio",
        "El avalúo lo firmó un avaluador inscrito y dice el valor declarado.",
        "Avalúo comercial",
        (TipoEvidencia.AVALUO,),
    ),
    Comprobacion(
        "premio_paz_y_salvo",
        "premio",
        "Está a paz y salvo por administración y predial.",
        "Paz y salvo",
        (TipoEvidencia.PAZ_Y_SALVO,),
    ),
    next(c for c in COMPROBACIONES if c.clave == "premio_fotos"),
)


@dataclass(frozen=True)
class Punto:
    """Una comprobación que toca hacer en esta rifa. En un combo, las del premio se repiten por cada uno."""

    clave: str  # «premio_factura», o «premio_factura:2» en el segundo premio de un combo
    base: Comprobacion
    premio: PremioRifa | None


def _de_premio(tipo: str, combo: bool, subidos: list[str]) -> list[Comprobacion]:
    pide = premios.papeles(tipo, combo, subidos)
    if TipoEvidencia.TRADICION in pide:
        return list(COMPROBACIONES_VIVIENDA)
    return [
        c
        for c in COMPROBACIONES
        if c.grupo == "premio" and (TipoEvidencia.PROPIEDAD not in c.evidencia or TipoEvidencia.PROPIEDAD in pide)
    ]


def puntos(db: Session, rifa: Rifa) -> list[Punto]:
    codigos = premios.codigos_categoria(db)
    refs = _referencias(db, rifa.id)
    salida = [Punto(c.clave, c, None) for c in COMPROBACIONES if c.grupo == "rifador"]
    for p in premios.de_rifa(db, rifa.id):
        tipo = premios.tipo_de(codigos.get((p.categoria or "").lower()))
        for c in _de_premio(tipo, rifa.es_combo, [t for i, t in refs if i == p.id]):
            salida.append(Punto(f"{c.clave}:{p.orden}" if rifa.es_combo else c.clave, c, p))
    return salida


def _hecha_antes(punto: Punto) -> dict[str, Any] | None:
    """La que ya quedó guardada al aprobar ese premio: no se vuelve a pedir."""
    if punto.premio is None or punto.premio.estado != EstadoPremio.APROBADO:
        return None
    return next((h for h in punto.premio.comprobaciones or [] if h["clave"] == punto.clave), None)


def comprobaciones_para(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    """A4 · Lista de lo que se debe comprobar, con las evidencias de la rifa que respaldan cada punto."""
    refs = _referencias(db, rifa.id)
    return [
        {
            "clave": x.clave,
            "grupo": x.base.grupo,
            "texto": x.base.texto,
            "evidencias": _evidencias(x, refs),
            "exige_nota": x.base.exige_nota,
            "nota_minima": NOTA_MINIMA if x.base.exige_nota else 0,
            "premio_id": str(x.premio.id) if x.premio is not None and rifa.es_combo else None,
            "premio": x.premio.nombre if x.premio is not None and rifa.es_combo else None,
            "hecha": _hecha_antes(x) is not None,
        }
        for x in puntos(db, rifa)
    ]


def _referencias(db: Session, rifa_id: uuid.UUID) -> dict[tuple[uuid.UUID | None, str], list[str]]:
    salida: dict[tuple[uuid.UUID | None, str], list[str]] = {}
    for e in db.scalars(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa_id).order_by(EvidenciaRifa.tipo, EvidenciaRifa.orden)
    ):
        salida.setdefault((e.premio_id, str(e.tipo)), []).append(e.archivo_ref)
    return salida


def _evidencias(punto: Punto, refs: dict[tuple[uuid.UUID | None, str], list[str]]) -> list[str]:
    if punto.premio is None:
        return []
    return [r for t in punto.base.evidencia for r in refs.get((punto.premio.id, str(t)), [])]


def _validar_hechas(pedidas: list[Punto], hechas: list[dict[str, Any]] | None, conocidas: set[str]) -> dict[str, Any]:
    dadas = {str(h.get("clave")): h for h in (hechas or [])}
    desconocidas = sorted(set(dadas) - conocidas)
    faltan = [x.clave for x in pedidas if not (dadas.get(x.clave) or {}).get("confirmado")]
    sin_nota = [
        x.clave
        for x in pedidas
        if x.base.exige_nota
        and x.clave not in faltan
        and len(str(dadas[x.clave].get("nota") or "").strip()) < NOTA_MINIMA
    ]
    if faltan or sin_nota or desconocidas:
        raise ErrorClover(
            "COMPROBACIONES_INCOMPLETAS",
            "Confirma cada comprobación del rifador y del premio antes de aprobar.",
            422,
            detalles={"faltan": faltan, "sin_nota": sin_nota, "desconocidas": desconocidas, "nota_minima": NOTA_MINIMA},
        )
    return dadas


def _hecha(punto: Punto, dada: dict[str, Any], refs: Any, combo: bool) -> dict[str, Any]:
    fila = {
        "clave": punto.clave,
        "grupo": punto.base.grupo,
        "texto": punto.base.texto,
        "evidencias": _evidencias(punto, refs),
        "nota": str(dada.get("nota") or "").strip() or None,
    }
    if combo and punto.premio is not None:
        fila |= {"premio_id": str(punto.premio.id), "premio": punto.premio.nombre}
    return fila


def comprobar_premio(
    db: Session, rifa: Rifa, premio: PremioRifa, hechas: list[dict[str, Any]] | None
) -> list[dict[str, Any]]:
    """Las comprobaciones de UN premio de un combo «verificada», al aprobarlo por aparte. No hace commit."""
    suyos = [x for x in puntos(db, rifa) if x.premio is not None and x.premio.id == premio.id]
    dadas = _validar_hechas(suyos, hechas, {x.clave for x in suyos})
    refs = _referencias(db, rifa.id)
    return [_hecha(x, dadas[x.clave], refs, rifa.es_combo) for x in suyos]


def registrar_revision(db: Session, rifa: Rifa, actor: Any, hechas: list[dict[str, Any]] | None) -> RevisionRifa:
    """Guarda qué comprobó quien aprueba. Todas las comprobaciones son obligatorias, salvo las de los premios que ya se
    aprobaron por aparte. No hace commit.

    La evidencia la pone el servidor (las referencias de la rifa en ese momento), no quien llama."""
    todos = puntos(db, rifa)
    antes = {x.clave: h for x in todos if (h := _hecha_antes(x)) is not None}
    dadas = _validar_hechas([x for x in todos if x.clave not in antes], hechas, {x.clave for x in todos})
    refs = _referencias(db, rifa.id)
    revision = RevisionRifa(
        rifa_id=rifa.id,
        nivel=rifa.nivel_garantias,
        revisada_por=actor.id,
        revisada_en=reloj.ahora(),
        comprobaciones=[antes.get(x.clave) or _hecha(x, dadas[x.clave], refs, rifa.es_combo) for x in todos],
    )
    db.add(revision)
    db.flush()
    return revision


def ultima_revision(db: Session, rifa_id: uuid.UUID) -> RevisionRifa | None:
    return db.scalar(
        select(RevisionRifa).where(RevisionRifa.rifa_id == rifa_id).order_by(RevisionRifa.revisada_en.desc()).limit(1)
    )


# ---- Sello ---------------------------------------------------------------------------------------------------

_SIN_PREMIO_VERIFICADO = (E.BORRADOR, E.EN_REVISION, E.DEVUELTA, E.RECHAZADA)


def _premio_verificado(rifa: Rifa) -> bool:
    if rifa.estado == E.CANCELADA:
        return rifa.publicada_en is not None  # un borrador descartado nunca se revisó
    return rifa.estado not in _SIN_PREMIO_VERIFICADO


_YA_SORTEADA = {E.SORTEADA, E.PREMIO_ENTREGADO, E.LIQUIDADA}


def _rifador_verificado(rifa: Rifa, p: Any) -> bool:
    """Después del sorteo el sello es historia: vale la verificación que tenía el rifador cuando se vendió."""
    if p is None:
        return False
    if p.verificado:
        return True
    antes = p.verificado_en is not None and rifa.publicada_en is not None and p.verificado_en <= rifa.publicada_en
    return antes and rifa.estado in _YA_SORTEADA


def _fila(clave: str, titulo: str, estado: str, dato: str | None, explicacion: str, evidencia: Any) -> dict[str, Any]:
    return {
        "clave": clave,
        "titulo": titulo,
        "cumple": estado == "cumplida",
        "dato": dato,
        "estado": estado,
        "explicacion": explicacion,
        "evidencia": evidencia if estado == "cumplida" else None,
    }


def _fila_respaldo(respaldo: dict[str, Any] | None) -> dict[str, Any] | None:
    """El respaldo ocupa el puesto de «Entrega respaldada» (misma clave que la póliza): nunca es una garantía más.
    None si no está vigente: entonces no se afirma nada."""
    if respaldo is None or not respaldo["vigente"]:
        return None
    if respaldo["tipo"] == "poliza":
        texto = f"Póliza N.º {respaldo['poliza']['numero']}"
        return _fila(
            "poliza_vigente",
            "Póliza vigente",
            "cumplida",
            texto,
            f"La entrega está asegurada por {respaldo['poliza']['aseguradora']}.",
            {"texto": texto, "fecha": respaldo["emitido"]},
        )
    texto = f"Respaldo {respaldo['codigo']}"
    return _fila(
        "poliza_vigente",
        "Entrega respaldada",
        "cumplida",
        texto,
        f"Clover S.A.S. responde ante quien gane si el rifador no entrega el premio en {respaldo['dias_entrega']} "
        "días. No es un seguro ni una póliza.",
        {"texto": texto, "fecha": respaldo["emitido"]},
    )


def _fila_respaldo_pendiente() -> dict[str, Any]:
    return _fila(
        "poliza_vigente", "Entrega respaldada", "pendiente", None, "El respaldo de Clover se activa al publicar.", None
    )


def aviso_verificada(respaldo: dict[str, Any] | None) -> str:
    """Lo que la rifa «verificada» no tiene. Con póliza aceptada no se dice que le falta la póliza."""
    if respaldo is not None and respaldo["vigente"] and respaldo["tipo"] == "poliza":
        return "Esta rifa no tiene todavía autorización de operador ni derechos pagados."
    return AVISO_VERIFICADA


def _textos_premio(db: Session, rifa: Rifa) -> tuple[str, str, str]:
    """(título, explicación, evidencia) de «Premio verificado». Dice solo los papeles que ese premio tiene."""
    n = len(premios.de_rifa(db, rifa.id)) if rifa.es_combo else 1
    if n > 1:
        return (
            f"Los {n} premios verificados",
            "Revisamos cada premio, uno por uno, con sus papeles.",
            f"{n} de {n} premios revisados",
        )
    if any(t == TipoEvidencia.TRADICION for _, t in _referencias(db, rifa.id)):
        return (
            "Premio verificado",
            "Revisamos el certificado de tradición, el avalúo y los paz y salvos del premio.",
            "Certificado de tradición, avalúo y paz y salvo revisados",
        )
    return (
        "Premio verificado",
        "Revisamos la factura, el serial y la propiedad del premio.",
        "Factura, serial y propiedad revisados",
    )


def resumenes(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, str]:
    """El `resumen` de `sello` para muchas rifas a la vez (Descubrir, listas), sin consultas por cada una."""
    from app.modulos.rifadores.modelos import PerfilRifador

    if not rifas:
        return {}
    perfiles = db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_({r.rifador_id for r in rifas})))
    perfil_de = {p.usuario_id: p for p in perfiles}
    revisadas = set(db.scalars(select(RevisionRifa.rifa_id).where(RevisionRifa.rifa_id.in_([r.id for r in rifas]))))
    respaldadas = [r for r in rifas if r.poliza_modo == ModoPoliza.RESPALDO]
    con_respaldo = proveedores.obtener("respaldos").vigentes(db, respaldadas) if respaldadas else set()
    salida = {}
    for r in rifas:
        listo = _rifador_verificado(r, perfil_de.get(r.rifador_id)) and _premio_verificado(r)
        if nivel_de(db, r) == NivelGarantias.VERIFICADA:
            salida[r.id] = SELLO_VERIFICADA if listo and r.id in revisadas else SELLO_VERIFICADA_EN_REVISION
        elif not listo or r.numero_autorizacion is None or r.derechos_pagados is None:
            salida[r.id] = SELLO_CINCO_EN_TRAMITE
        else:
            entrega = r.id in con_respaldo if r.poliza_modo == ModoPoliza.RESPALDO else bool(r.poliza_numero)
            salida[r.id] = f"5 garantías · {r.numero_autorizacion}" if entrega else SELLO_CINCO_EN_TRAMITE
    return salida


def sello(db: Session, rifa: Rifa) -> dict[str, Any]:
    """Las cinco garantías en el orden de las pantallas, cada una con su estado real:

    `cumplida` (con evidencia), `pendiente` (la rifa la tendrá cuando avance) o `no_aplica` (su nivel no la tiene)."""
    from app.modulos.rifadores.requisitos import perfil as perfil_rifador

    nivel = nivel_de(db, rifa)
    p = perfil_rifador(db, rifa.rifador_id)
    rifador_ok = _rifador_verificado(rifa, p)
    premio_ok = _premio_verificado(rifa)
    revision = ultima_revision(db, rifa.id) if premio_ok else None
    if nivel == NivelGarantias.VERIFICADA:
        premio_ok = premio_ok and revision is not None  # sin revisión registrada no hay nada que afirmar
    titulo_premio, explicacion_premio, texto_premio = _textos_premio(db, rifa)
    filas = [
        _fila(
            "rifador_verificado",
            "Rifador verificado",
            "cumplida" if rifador_ok else "pendiente",
            f"NIT {p.nit}" if p and p.nit else None,
            "Revisamos la identidad del rifador y sus documentos.",
            {"texto": "Identidad y documentos revisados", "fecha": reloj.en_zona(p.verificado_en) if p else None},
        ),
        _fila(
            "premio_verificado",
            titulo_premio,
            "cumplida" if premio_ok else "pendiente",
            None,
            explicacion_premio,
            {
                "texto": texto_premio,
                "fecha": reloj.en_zona(revision.revisada_en) if revision else None,
            },
        ),
    ]
    respaldo = proveedores.obtener("respaldos").bloque(db, rifa)
    if nivel == NivelGarantias.VERIFICADA:
        filas += [
            _fila(
                "autorizada",
                "Autorización de operador",
                "no_aplica",
                None,
                "Esta rifa no tiene todavía autorización de operador.",
                None,
            ),
            _fila_respaldo(respaldo)
            or _fila("poliza_vigente", "Póliza", "no_aplica", None, "Esta rifa no tiene todavía póliza.", None),
            _fila(
                "derechos_pagados",
                "Derechos de explotación",
                "no_aplica",
                None,
                "Esta rifa no tiene todavía derechos pagados.",
                None,
            ),
        ]
        verificada = rifador_ok and premio_ok
        return {
            "nivel": nivel,
            "nivel_nombre": niveles.NOMBRES[nivel],
            "completo": False,  # «completo» siempre significó las cinco
            "resumen": SELLO_VERIFICADA if verificada else SELLO_VERIFICADA_EN_REVISION,
            "aviso": aviso_verificada(respaldo),
            "filas": filas,
        }
    autorizada = rifa.numero_autorizacion is not None
    poliza = bool(rifa.poliza_numero) and autorizada
    derechos = rifa.derechos_pagados is not None
    comprobante = f"Comprobante N.º {rifa.comprobante_derechos}" if rifa.comprobante_derechos else None
    dato_poliza = f"Póliza N.º {rifa.poliza_numero}" if rifa.poliza_numero else None
    filas += [
        _fila(
            "autorizada",
            f"Autorizada · {rifa.numero_autorizacion}" if autorizada else "Autorizada",
            "cumplida" if autorizada else "pendiente",
            rifa.numero_autorizacion,
            "Autorización para operar esta rifa, con su número.",
            {"texto": rifa.numero_autorizacion, "fecha": reloj.en_zona(rifa.autorizada_en)},
        ),
        (_fila_respaldo(respaldo) or _fila_respaldo_pendiente())
        if rifa.poliza_modo == ModoPoliza.RESPALDO
        else _fila(
            "poliza_vigente",
            "Póliza vigente",
            "cumplida" if poliza else "pendiente",
            dato_poliza,
            "Los premios están asegurados por la suma de su valor."
            if rifa.es_combo
            else "El premio está asegurado por su valor.",
            {"texto": dato_poliza, "fecha": None},
        ),
        _fila(
            "derechos_pagados",
            "Derechos pagados",
            "cumplida" if derechos else "pendiente",
            comprobante,
            "El rifador pagó los derechos por adelantado.",
            {"texto": comprobante, "fecha": None},
        ),
    ]
    completo = all(f["cumple"] for f in filas)
    return {
        "nivel": nivel,
        "nivel_nombre": niveles.NOMBRES[nivel],
        "completo": completo,
        # Nunca una cuenta parcial («2 garantías»): parecería una nota.
        "resumen": f"5 garantías · {rifa.numero_autorizacion}" if completo else SELLO_CINCO_EN_TRAMITE,
        "aviso": None,
        "filas": filas,
    }
