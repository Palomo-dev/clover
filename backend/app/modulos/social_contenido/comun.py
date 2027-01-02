"""Piezas comunes del módulo: limpieza de textos de usuarios, cursor firmado, usuarios por código y parámetros."""

import base64
import hashlib
import hmac
import json
import re
import unicodedata
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from fastapi import Query
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores.modelos import PerfilRifador

# ---- Textos de usuarios ------------------------------------------------------------------------------------

# Igual que el perfil público del rifador (R19): 7 o más cifras seguidas (con espacios o guiones entre ellas; los
# puntos no, para no confundir un precio como 32.000.000), enlaces y correos.
_RE_TELEFONO = re.compile(r"(?:\+?\d[\s\-]?){7,}")
_RE_ENLACE = re.compile(
    r"(https?://|www\.|\S+@\S+\.\w+|\b[\w-]+\.(?:com|co|net|org|io|me|ly|info|store|shop|link|app)\b|wa\.me|nequi|daviplata)",
    re.IGNORECASE,
)
_RE_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f​-‏‪-‮⁦-⁩]")

# Frases que prometen ganar o presionan (encargo: «nada de “gana seguro” ni “últimos boletos” si no es verdad»).
# Se comparan sin tildes y en minúsculas.
PROMESAS = (
    "gana seguro",
    "ganas seguro",
    "ganar seguro",
    "seguro ganas",
    "seguro te la llevas",
    "seguro te lo llevas",
    "aqui si ganas",
    "aqui gana seguro",
    "ganar es facil",
    "premio asegurado",
    "ganador asegurado",
    "tu suerte va a cambiar",
    "100% seguro",
    "no pierdes",
)
ESCASEZ = ("ultimos boletos", "se acaban", "quedan pocos", "corran que se acaban", "ultima oportunidad")


def sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if unicodedata.category(c) != "Mn")


def tipo_contacto(texto: str) -> str | None:
    """«telefono», «enlace» o None."""
    if _RE_TELEFONO.search(texto):
        return "telefono"
    if _RE_ENLACE.search(texto):
        return "enlace"
    return None


def frases(texto: str, lista: tuple[str, ...]) -> list[str]:
    base = sin_tildes(texto)
    return [f for f in lista if f in base]


def limpiar_texto(
    valor: Any,
    campo: str,
    minimo: int,
    maximo: int,
    mensajes_contacto: dict[str, str] | None = None,
    codigo: str = "TEXTO_INVALIDO",
) -> str:
    """Normaliza espacios, quita caracteres de control, valida el largo y rechaza teléfonos, correos y enlaces."""
    texto = _RE_CONTROL.sub("", str(valor or ""))
    texto = re.sub(r"[ \t]+", " ", texto)
    texto = re.sub(r"\n{3,}", "\n\n", texto).strip()
    if len(texto) < minimo:
        mensaje = "Escribe el texto." if minimo <= 1 else f"Escribe al menos {minimo} caracteres."
        raise ErrorClover(codigo, mensaje, 422, detalles={"campo": campo, "minimo": minimo})
    if len(texto) > maximo:
        raise ErrorClover(
            codigo,
            f"Máximo {maximo} caracteres. Llevas {len(texto)}.",
            422,
            detalles={"campo": campo, "maximo": maximo},
        )
    contacto = tipo_contacto(texto)
    if contacto:
        mensajes = mensajes_contacto or {}
        mensaje = mensajes.get(
            contacto,
            "Quita el teléfono, correo o enlace. Aquí no se comparten datos de contacto ni de pago.",
        )
        raise ErrorClover(f"{codigo}_CON_CONTACTO", mensaje, 422, detalles={"campo": campo, "tipo": contacto})
    return texto


# ---- Usuarios ------------------------------------------------------------------------------------------------

PERFIL_NO_DISPONIBLE = "Este perfil ya no está disponible."
ALIAS_AUTOMATICO = "comprador."  # más las 4 últimas cifras del código: nadie lo eligió, así que no sale al buscar


def usuario_por_codigo(db: Session, codigo: str) -> Usuario:
    u = db.scalar(select(Usuario).where(Usuario.codigo == codigo.strip().upper()))
    if u is None or not u.activo or u.eliminado_en is not None:
        raise NoEncontrado(PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")
    return u


def es_comprador_sql() -> Any:
    """Condición sobre `Usuario`: no tiene perfil de rifador."""
    return ~exists().where(PerfilRifador.usuario_id == Usuario.id)


def escapar_like(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def inicio_del_dia() -> datetime:
    return reloj.en_bogota(reloj.hoy_bogota(), datetime.min.time())


def activo(u: Usuario | None) -> bool:
    return u is not None and u.activo and u.eliminado_en is None


# ---- Cursor firmado -----------------------------------------------------------------------------------------

LIMITE_DEFECTO = 20
LIMITE_MAXIMO = 50


@dataclass(frozen=True)
class Corte:
    texto: str | None
    limite: int


def _firma(cuerpo: bytes) -> str:
    clave = obtener_settings().secreto_app.encode()
    return hmac.new(clave, b"soc-cursor:" + cuerpo, hashlib.sha256).hexdigest()[:20]


def _a_json(v: Any) -> Any:
    if isinstance(v, datetime):
        return {"t": v.isoformat()}
    if isinstance(v, uuid.UUID):
        return str(v)
    return v


def _de_json(v: Any) -> Any:
    if isinstance(v, dict) and set(v) == {"t"}:
        return datetime.fromisoformat(v["t"])
    return v


def codificar_cursor(datos: dict[str, Any]) -> str:
    cuerpo = json.dumps({k: _a_json(v) for k, v in datos.items()}, separators=(",", ":"), sort_keys=True).encode()
    return base64.urlsafe_b64encode(cuerpo).decode().rstrip("=") + "." + _firma(cuerpo)


def decodificar_cursor(texto: str | None, tipo: str) -> dict[str, Any] | None:
    if not texto:
        return None
    try:
        b64, firma = texto.rsplit(".", 1)
        cuerpo = base64.urlsafe_b64decode(b64 + "=" * (-len(b64) % 4))
        if not hmac.compare_digest(firma, _firma(cuerpo)):
            raise ValueError("firma")
        datos = {k: _de_json(v) for k, v in json.loads(cuerpo).items()}
        if datos.get("tipo") != tipo:
            raise ValueError("tipo")
        return datos
    except (ValueError, TypeError, json.JSONDecodeError) as exc:
        raise ErrorClover("CURSOR_INVALIDO", "La lista cambió. Vuelve a cargarla desde el principio.", 422) from exc


def corte(
    cursor: str | None = Query(None, description="Cursor opaco que devolvió la página anterior"),
    limite: int = Query(LIMITE_DEFECTO, ge=1, le=LIMITE_MAXIMO, description="Elementos por página (máximo 50)"),
) -> Corte:
    """Dependencia de paginación por cursor. El tipo se valida al decodificar en cada servicio."""
    return Corte(cursor or None, limite)


def cursor_de(c: Corte, tipo: str) -> dict[str, Any] | None:
    return decodificar_cursor(c.texto, tipo)


def pagina(items: list[Any], hay_mas: bool, siguiente: dict[str, Any] | None, **extra: Any) -> dict[str, Any]:
    return {
        "items": items,
        "hay_mas": hay_mas,
        "siguiente_cursor": codificar_cursor(siguiente) if hay_mas and siguiente else None,
        **extra,
    }


# ---- Parámetros del módulo (con fuente) -----------------------------------------------------------------------

_REF = "Supuesto de producto del módulo social_contenido (01/12/2026); ajustable en A11."

PARAMETROS: list[dict[str, Any]] = [
    {
        "clave": "soc_feed_peso_gusto",
        "valor": 35,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos por lo que le gusta a la persona. Los seis pesos suman 100.",
    },
    {
        "clave": "soc_feed_peso_cierra_pronto",
        "valor": 15,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos si las ventas cierran pronto.",
    },
    {
        "clave": "soc_feed_peso_interesa",
        "valor": 15,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos si le interesa a mucha gente.",
    },
    {
        "clave": "soc_feed_peso_nueva",
        "valor": 15,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos si es nueva.",
    },
    {
        "clave": "soc_feed_peso_siguiendo",
        "valor": 10,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos si la persona sigue al rifador.",
    },
    {
        "clave": "soc_feed_peso_variedad",
        "valor": 10,
        "unidad": "puntos",
        "descripcion": "Descubrir: puntos por no parecerse a lo último que salió.",
    },
    {
        "clave": "soc_prueba_orden_parte_pb",
        "valor": 500,
        "unidad": "pb",
        "descripcion": "Descubrir: a qué parte de las personas les salen los pesos que se prueban.",
    },
    {
        "clave": "soc_prueba_orden_dias",
        "valor": 14,
        "unidad": "días",
        "descripcion": "Descubrir: cuánto dura una prueba de pesos.",
    },
    {
        "clave": "soc_feed_temas_y_estrenos",
        "valor": False,
        "unidad": "sí/no",
        "descripcion": (
            "Descubrir: si cuenta para qué sirve el premio, según lo que se dice en el video, y si uno de cada diez "
            "puestos es para un video nuevo que casi nadie ha visto."
        ),
    },
    {
        "clave": "soc_feed_cierre_dias_pleno",
        "valor": 3,
        "unidad": "días",
        "descripcion": "Descubrir: en los últimos días de venta, puntaje completo de cierre.",
    },
    {
        "clave": "soc_feed_cierre_dias_cero",
        "valor": 30,
        "unidad": "días",
        "descripcion": "Descubrir: si faltan estos días o más para el cierre, cero puntos.",
    },
    {
        "clave": "soc_feed_nueva_horas",
        "valor": 48,
        "unidad": "horas",
        "descripcion": "Descubrir: cuántas horas es nuevo un video.",
    },
    {
        "clave": "soc_feed_interes_dias",
        "valor": 7,
        "unidad": "días",
        "descripcion": "Descubrir: de cuántos días atrás se cuenta la gente interesada.",
    },
    {
        "clave": "soc_reconocer_minimo_pb",
        "valor": 8500,
        "unidad": "pb",
        "descripcion": "Con menos seguridad, una persona confirma qué premio sale en el video.",
    },
    {
        "clave": "soc_revisor_usa_fotos_aprobadas",
        "valor": False,
        "unidad": "sí/no",
        "descripcion": "Revisor de videos: dar por seguro el premio si se parece a sus fotos aprobadas. Apagado, el "
        "parecido solo se le cuenta a quien revisa.",
    },
    {
        "clave": "soc_revisor_usa_correcciones",
        "valor": False,
        "unidad": "sí/no",
        "descripcion": "Revisor de videos: mirar con lo que aprendió de las correcciones del panel. Apagado, aprende y "
        "se califica cada noche, pero no se usa.",
    },
    {
        "clave": "soc_revisor_foto_nitida",
        "valor": False,
        "unidad": "sí/no",
        "descripcion": "Revisor de videos: de cada momento, mirar la foto más nítida de tres. Apagado, mira siempre la "
        "del medio.",
    },
    {"clave": "soc_video_duracion_minima", "valor": 15, "unidad": "segundos", "descripcion": "R20: duración mínima."},
    {"clave": "soc_video_duracion_maxima", "valor": 60, "unidad": "segundos", "descripcion": "R20: duración máxima."},
    {
        "clave": "soc_video_revision_horas",
        "valor": 24,
        "unidad": "horas",
        "descripcion": "A13: plazo para revisar un video desde que llega.",
    },
    {
        "clave": "soc_video_deshacer_segundos",
        "valor": 10,
        "unidad": "segundos",
        "descripcion": "A13: tiempo para deshacer una aprobación.",
    },
    {
        "clave": "soc_video_toma_minutos",
        "valor": 30,
        "unidad": "minutos",
        "descripcion": "A13: tiempo que un video queda tomado por quien lo revisa.",
    },
    {
        "clave": "soc_atribucion_horas",
        "valor": 24,
        "unidad": "horas",
        "descripcion": "R21: una compra cuenta para un video si la misma persona lo vio en estas horas antes.",
    },
    {
        "clave": "soc_preguntas_por_hora",
        "valor": 10,
        "unidad": "preguntas",
        "descripcion": "C20: preguntas que una persona puede publicar por hora.",
    },
    {
        "clave": "soc_seguimientos_por_dia",
        "valor": 200,
        "unidad": "personas",
        "descripcion": "Personas y rifadores que alguien puede empezar a seguir en un día.",
    },
    {
        "clave": "soc_comunidad_personas",
        "valor": 20,
        "unidad": "personas",
        "descripcion": "Comunidad: personas que se sugieren o que devuelve una búsqueda.",
    },
    {
        "clave": "soc_comunidad_busqueda_minimo",
        "valor": 3,
        "unidad": "letras",
        "descripcion": "Comunidad: letras que hay que escribir para buscar un alias o un grupo.",
    },
    {
        "clave": "soc_escasez_umbral_pb",
        "valor": 1000,
        "unidad": "puntos básicos",
        "descripcion": (
            "«Últimos boletos» solo es verdad si quedan menos de este porcentaje disponible (1000 pb = 10 %)."
        ),
    },
]
for _p in PARAMETROS:
    _p.setdefault("fuente", "supuesto")
    _p.setdefault("referencia", _REF)


def parametro(db: Session, clave: str) -> Any:
    defecto = next(p["valor"] for p in PARAMETROS if p["clave"] == clave)
    return catalogo.parametro(db, clave, defecto)


def parametros(db: Session, claves: Iterable[str]) -> dict[str, Any]:
    return {clave: parametro(db, clave) for clave in set(claves)}


def temas_y_estrenos(db: Session) -> bool:
    """El interruptor de lo nuevo de Descubrir. Apagado: ordena y explica igual que antes."""
    return parametro(db, "soc_feed_temas_y_estrenos") is True


def ahora() -> datetime:
    return reloj.ahora()


def fecha(d: datetime | None) -> str | None:
    return f"{d.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}" if d else None


def fecha_hora(d: datetime | None) -> str | None:
    return f"{d.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y %H:%M}" if d else None


def en_bogota(d: datetime | None) -> datetime | None:
    return d.astimezone(reloj.ZONA_NEGOCIO) if d else None
