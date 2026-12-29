"""Señal de riesgo explicable para ordenar las colas del panel (A4 rifas, A13 videos). NUNCA decide.

Cada señal tiene un texto y un peso; el puntaje es la suma (tope 100). Nivel: alto ≥ 50, medio ≥ 20, bajo < 20.
Se calcula con reglas deterministas sobre datos que ya existen; el proveedor real no entra aquí (no hace falta un
modelo para leer una regla que falla). Se expone como el proveedor `riesgo_rifas` (docs/backend-modulos.md §7).
"""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores import requisitos
from app.modulos.rifadores.modelos import EstadoVerificacion
from app.modulos.rifas import ciclo
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import ModoPoliza, Rifa, TipoEvidencia

from . import filtros, nivel
from .modelos import Caso, EstadoCaso

MODELO = "Señal de riesgo (reglas) v1"


def _a_nombre_de_otro(datos: dict[str, Any], titular: str) -> bool:
    a_nombre = str(datos.get("a_nombre_de") or "").strip()
    return bool(a_nombre) and filtros.normalizar(a_nombre).strip() != filtros.normalizar(titular).strip()


def _nivel(puntaje: int) -> str:
    return "alto" if puntaje >= 50 else "medio" if puntaje >= 20 else "bajo"


def senales_rifa(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    s: list[dict[str, Any]] = []
    for r in rifas.chequeo_reglas(db, rifa):
        if not r.get("cumple"):
            s.append({"codigo": f"regla_{r['clave']}", "texto": f"No cumple: {r['regla']}.", "peso": 30})
    evs = rifas.evidencias(db, rifa.id)
    factura = next((e for e in evs if e.tipo == TipoEvidencia.FACTURA), None)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    ya_por_regla = {x["codigo"] for x in s}
    if "regla_factura" in ya_por_regla:
        pass  # el chequeo del núcleo ya dice qué pasa con la factura: no se cuenta dos veces
    elif factura is None:
        s.append({"codigo": "sin_factura", "texto": "No tiene factura del premio.", "peso": 25})
    elif perfil and _a_nombre_de_otro(factura.datos or {}, perfil.nombre_titular):
        s.append({"codigo": "factura_de_otro", "texto": "La factura está a nombre de otra persona.", "peso": 30})
    if not any(e.tipo == TipoEvidencia.SERIAL for e in evs):
        s.append({"codigo": "sin_serial", "texto": "No tiene serial del premio.", "peso": 10})
    if perfil is not None and perfil.estado_verificacion != EstadoVerificacion.APROBADA:
        s.append(
            {"codigo": "rifador_sin_verificar", "texto": "El rifador no tiene la verificación aprobada.", "peso": 30}
        )
    previas = db.scalar(
        select(func.count()).where(
            Rifa.rifador_id == rifa.rifador_id,
            Rifa.id != rifa.id,
            Rifa.estado.not_in(("borrador", "cancelada")),
        )
    )
    if not previas:
        s.append({"codigo": "primera_rifa", "texto": "Es la primera rifa de este rifador.", "peso": 10})
    if rifa.poliza_modo == ModoPoliza.PROPIA:
        s.append({"codigo": "poliza_propia", "texto": "Póliza propia: revisa vigencia y cobertura.", "peso": 10})
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    if rifa.valor_premio and rifa.valor_premio >= umbral:
        s.append({"codigo": "premio_alto", "texto": "Premio de alto valor.", "peso": 10})
    for o in filtros.revisar_contenido(rifa.descripcion or "", nivel.es_verificada(db, rifa)):
        s.append({"codigo": f"descripcion_{o['regla']}", "texto": f"Descripción: {o['texto']}", "peso": 20})
    abiertos = db.scalar(select(func.count()).where(Caso.rifa_id == rifa.id, Caso.estado == EstadoCaso.POR_REVISAR))
    if abiertos:
        s.append(
            {
                "codigo": "respuestas_reportadas",
                "texto": f"{abiertos} respuesta(s) automática(s) reportada(s).",
                "peso": 10,
            }
        )
    return s


def evaluar_rifa(db: Session, rifa: Rifa) -> dict[str, Any]:
    senales = senales_rifa(db, rifa)
    puntaje = min(100, sum(x["peso"] for x in senales))
    nivel = _nivel(puntaje)
    if nivel == "alto":
        accion, motivo = "revisar_primero", "Varias señales juntas: conviene revisarla antes que las demás."
    elif nivel == "medio":
        accion, motivo = "revisar_con_cuidado", "Hay señales para mirar con cuidado."
    else:
        accion, motivo = "sin_alertas", "No encontré señales de riesgo en los datos de la rifa."
    return {
        "codigo": rifa.codigo,
        "nivel": nivel,
        "puntaje": puntaje,
        "senales": senales,
        "sugerencia": {
            "accion": accion,
            "motivo": motivo,
            "confianza": 70 if senales else 60,
            "senales": [x["texto"] for x in senales],
            "modelo": MODELO,
            "cuando": reloj.ahora(),
            "pie": "Decide una persona. Esta sugerencia no cambia el estado.",
        },
    }


def lote(db: Session, codigos: list[str]) -> list[dict[str, Any]]:
    codigos = [c.strip().upper() for c in codigos if c.strip()][:100]
    if not codigos:
        raise ErrorClover("CODIGOS_REQUERIDOS", "Envía al menos un código de rifa.", 422)
    filas = list(db.scalars(select(Rifa).where(Rifa.codigo.in_(codigos))))
    salida = [evaluar_rifa(db, r) for r in filas]
    salida.sort(key=lambda x: -x["puntaje"])
    return salida


def contenido(db: Session, texto: str, subtitulos: list[str] | None, rifa_codigo: str | None = None) -> dict[str, Any]:
    """A13 · Revisión previa de un video (texto y subtítulos) contra las reglas de contenido. Con el código de su rifa,
    también que no afirme garantías que esa rifa no tiene."""
    verificada = bool(rifa_codigo) and nivel.es_verificada(db, ciclo.obtener(db, rifa_codigo or ""))
    obs = filtros.revisar_contenido(" ".join([texto or "", *(subtitulos or [])]), verificada)
    puntaje = min(100, 35 * len(obs))
    return {
        "nivel": _nivel(puntaje),
        "puntaje": puntaje,
        "senales": [{"codigo": o["regla"], "texto": o["texto"], "peso": 35} for o in obs],
        "sugerencia": {
            "accion": "revisar_primero" if obs else "sin_alertas",
            "motivo": "Rompe reglas de contenido." if obs else "No encontré reglas de contenido rotas.",
            "confianza": 75 if obs else 60,
            "senales": [o["texto"] for o in obs],
            "modelo": MODELO,
            "cuando": reloj.ahora(),
            "pie": "Decide una persona. Esta sugerencia no cambia el estado.",
        },
    }


class RiesgoRifas:
    """Implementación del proveedor `riesgo_rifas` (A4 la muestra como «Sugerencia del asistente»)."""

    def sugerencia(self, db: Session, rifa_codigo: str) -> dict[str, Any] | None:
        try:
            rifa = ciclo.obtener(db, rifa_codigo)
        except ErrorClover:
            return None
        return evaluar_rifa(db, rifa)["sugerencia"]
