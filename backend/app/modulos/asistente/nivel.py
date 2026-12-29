"""Lo que el asistente puede decir de las garantías de una rifa, leído siempre de la rifa (DIRECCION-2026 §8 bis).

En una rifa «Verificada por Clover» lo único cierto es rifador verificado y premio verificado; lo que no tiene se dice,
no se esconde. Aquí se arma ese texto (`lo_cierto`) y se cuida que ninguna respuesta, sea del proveedor que sea, afirme
de más (`cuidar_respuesta`): no depende de que el modelo obedezca.
"""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import niveles
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.rifas import catalogo_publico, garantias
from app.modulos.rifas.modelos import Rifa

from . import filtros, textos
from .modelos import AppAsistente

CODIGO_RIFA = re.compile(r"\bRF-\d{3,6}\b")


def es_verificada(db: Session, rifa: Rifa) -> bool:
    """Como `garantias.es_verificada`, pero un borrador cuenta con el nivel con que se enviaría hoy."""
    return garantias.nivel_de(db, rifa) == NivelGarantias.VERIFICADA


def lo_cierto(db: Session, rifa: Rifa) -> str:
    """Todo lo que se puede afirmar de una rifa «verificada», y lo que no tiene todavía. Sin opinión jurídica."""
    cumple = {f["clave"] for f in garantias.sello(db, rifa)["filas"] if f["cumple"]}
    if {"rifador_verificado", "premio_verificado"} <= cumple:
        base = "El equipo de Clover revisó y aprobó esta rifa: el rifador y el premio están verificados."
    elif "rifador_verificado" in cumple:
        base = "El rifador está verificado. El equipo de Clover todavía no termina de revisar el premio."
    elif "premio_verificado" in cumple:
        base = "El premio está verificado. La verificación del rifador está pendiente."
    else:
        base = "El equipo de Clover todavía no termina de revisar esta rifa."
    return f"{base} {garantias.AVISO_VERIFICADA}"


def datos(db: Session, rifa: Rifa) -> dict[str, Any]:
    """Campos aditivos de una tarjeta o de un dato para el modelo: nivel, sello compacto y aviso."""
    s = garantias.sello(db, rifa)
    return {"nivel_garantias": s["nivel"], "sello": s["resumen"], "aviso_garantias": s["aviso"]}


# ---- cuidado de la respuesta -------------------------------------------------------------------------------------


def _visibles(db: Session, usuario: Usuario, app: str, codigos: set[str]) -> list[Rifa]:
    """Las rifas de esos códigos que esta persona puede ver (no revela rifas de otros sin publicar)."""
    if not codigos:
        return []
    filas = db.scalars(select(Rifa).where(Rifa.codigo.in_(codigos)).order_by(Rifa.codigo))
    return [
        r
        for r in filas
        if r.estado in catalogo_publico.ESTADOS_PUBLICOS
        or (app == AppAsistente.RIFADORES and r.rifador_id == usuario.id)
    ]


def rifas_en_juego(
    db: Session,
    usuario: Usuario,
    app: str,
    contexto: dict[str, Any],
    usada: str | None,
    bloques: list[dict[str, Any]],
    entrada: str,
    respuesta: str,
) -> list[Rifa]:
    """De qué rifas habla la respuesta: las que nombra y la del turno (herramienta, tarjetas, pregunta, contexto)."""
    nombradas = set(CODIGO_RIFA.findall(respuesta.upper()))
    turno = (
        ({usada} if usada else set())
        or {b["codigo"] for b in bloques if b.get("tipo") == "tarjeta_rifa"}
        or set(CODIGO_RIFA.findall(entrada.upper()))
        or {c for c in (contexto.get("rifa_actual") or contexto.get("rifa_codigo"),) if c}
    )
    return _visibles(db, usuario, app, nombradas | turno)


def _solo_de_otras(frase: str, verificadas: set[str]) -> bool:
    """La frase nombra rifas y ninguna es «verificada»: lo que afirme es de una rifa con cinco garantías."""
    nombradas = set(CODIGO_RIFA.findall(frase.upper()))
    return bool(nombradas) and not (nombradas & verificadas)


def cuidar_respuesta(db: Session, app: str, rifas: list[Rifa], entrada: str, texto: str) -> tuple[str, list[str]]:
    """(texto final, señales). Si el texto afirma de más, se cambia por lo cierto; si preguntaron por la autorización
    de una rifa «verificada», la respuesta dice sí o sí que no la tiene todavía."""
    verificadas = [r for r in rifas if es_verificada(db, r)]
    if not rifas:
        if app == AppAsistente.RIFADORES and niveles.nivel_defecto(db) != NivelGarantias.VERIFICADA:
            return texto, []
        if filtros.generaliza_garantias(texto):
            return textos.GARANTIAS_GENERAL, ["afirma_garantia"]
        return texto, []
    if not verificadas:
        return texto, []
    codigos = {r.codigo for r in verificadas}
    revisar = " ".join(f for f in re.split(r"(?<=[.!?\n])\s+", texto) if not _solo_de_otras(f, codigos))
    for r in rifas:  # el nombre del premio es un dato («Camiseta oficial»), no una afirmación del asistente
        if r.nombre_premio:
            revisar = re.sub(re.escape(r.nombre_premio), " ", revisar, flags=re.IGNORECASE)
    if len(verificadas) == 1:
        cierto = lo_cierto(db, verificadas[0])
    else:
        cierto = textos.varias_sin_autorizacion([r.codigo for r in verificadas])
    hallazgo = filtros.garantias_de_mas(revisar)
    if hallazgo == "afirma":
        return cierto, ["afirma_garantia"]
    if hallazgo == "palabra":
        return cierto, ["garantia_corregida"]
    if filtros.pregunta_autorizacion(entrada) and "autorizacion de operador" not in filtros.normalizar(texto):
        return f"{texto} {cierto}".strip(), ["garantia_agregada"]
    return texto, []
