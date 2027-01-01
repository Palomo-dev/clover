"""Videos de rifas (R20, R21, A13): subida, revisión previa automática, revisión del panel, publicación y retiro.

Reglas (se cumplen aquí, no en las apps):
- Un video solo se sube para una rifa propia, autorizada y en venta.
- Nace «en revisión»; solo el panel (`videos.decidir`) lo publica, y solo si la rifa sigue en venta.
- Se retira solo cuando cierran las ventas: por el evento `rifa.estado_cambiado`, por el trabajo
  `retirar_videos_sin_venta` y, aunque ambos fallaran, ninguna lectura pública muestra un video de una rifa que no
  está en venta (ver `descubrir.py`).

Funciones de contrato para el módulo (hacen commit salvo que se diga): `subir`, `retirar_por_rifador`, `aprobar`,
`deshacer_aprobacion`, `rechazar`, `retirar_por_moderacion`, `tomar`, `soltar`, `fijar_territorio`.
`al_cambiar_estado_rifa(db, datos)` (suscriptor, no hace commit) y `retirar_videos_sin_venta(db)` (trabajo).
"""

import re
import uuid
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import Select, and_, case, func, or_, select
from sqlalchemy.orm import Session

from app import trabajos
from app.core import eventos, proveedores
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.rifas import garantias, lugares, premios
from app.modulos.rifas.modelos import EstadoRifa, Rifa, TipoLugar
from app.modulos.social_contenido import adaptador_video, comun, contenido, conversion, tarjetas
from app.modulos.social_contenido.adaptador_video import PROPOSITO_PORTADA, servicio_video
from app.modulos.social_contenido.modelos import (
    MAQUINA_VIDEO,
    Compartido,
    EstadoVideo,
    Guardado,
    OrigenRetiro,
    Riesgo,
    Video,
    Vista,
)

log = structlog.get_logger("clover.videos")

NO_ENCONTRADO = "No encontramos ese video."

ETIQUETA_ESTADO = {
    EstadoVideo.EN_REVISION: "En revisión",
    EstadoVideo.PUBLICADO: "Publicado",
    EstadoVideo.RECHAZADO: "Rechazado",
    EstadoVideo.RETIRADO: "Retirado",
}
ETIQUETA_RIESGO = {Riesgo.ALTO: "Riesgo alto", Riesgo.MEDIO: "Riesgo medio", Riesgo.BAJO: "Riesgo bajo"}

REGLAS = {
    "titulo": "Reglas para que publiquemos tu video",
    "subtitulo": "Lo revisa una persona del equipo de Clover. Si no cumple, lo rechazamos y te decimos por qué.",
    "debe_tener": [
        "Formato vertical (9:16)",
        "Ligado a una rifa en venta",
        "El premio real, el mismo de la rifa",
        "Solo personas adultas en cámara",
        "La fecha del sorteo y el precio del boleto, dichos o escritos",
    ],
    "no_puede_tener": [
        "Menores de edad",
        "Dinero en efectivo ni lujo ostentoso",
        "Promesas como “gana seguro”",
        "Teléfonos, redes, enlaces o datos de pago",
    ],
    "lo_pone_clover": (
        "Lo ponemos nosotros: el número de autorización y la línea “Juega con responsabilidad · +18 · Aplican "
        "condiciones” se sobreimprimen solos en tu video."
    ),
    "secciones": [
        {
            "titulo": "El video",
            "texto": "Vertical (9:16), de 15 a 60 segundos. Ligado a una de tus rifas en venta. "
            "Muestra el premio real, el mismo de la rifa, nuevo y sobre un fondo limpio.",
        },
        {"titulo": "Las personas", "texto": "Solo adultos. Nunca menores de edad, ni de fondo."},
        {
            "titulo": "Lo que dices",
            "texto": "Di o escribe la fecha del sorteo y el precio del boleto. Explica que el "
            "ganador sale de la lotería. Nada de “gana seguro”, “últimos boletos” si no es verdad ni “tu suerte va a "
            "cambiar”. Nada que invite a endeudarse.",
        },
        {
            "titulo": "Lo que no se muestra",
            "texto": "Dinero en efectivo, fajos de billetes, lujo ostentoso, casinos o apuestas.",
        },
        {
            "titulo": "Contacto y pagos",
            "texto": "Sin teléfonos, redes, correos, enlaces ni cuentas para pagar. Los "
            "boletos solo se pagan dentro de Clover.",
        },
        {
            "titulo": "Lo que agrega Clover",
            "texto": "El número de autorización y la línea “Juega con responsabilidad "
            "· +18 · Aplican condiciones” se sobreimprimen solos.",
        },
    ],
}

MENSAJES_CONTACTO_VIDEO = {
    "telefono": "Quita el número de teléfono del texto. Los datos de contacto no se publican en Clover.",
    "enlace": "Quita el enlace del texto. Los videos no pueden llevar enlaces.",
}
TITULO_MAXIMO = 80
MENSAJES_CONTACTO_TITULO = {k: v.replace(" del texto", " del título") for k, v in MENSAJES_CONTACTO_VIDEO.items()}

# Chequeos que, si no cumplen, ponen el riesgo en alto (A13: «Autorización no coincide», «Rifa no está en venta»,
# «Promesa de ganar»…).
_GRAVES = {"autorizacion", "sello", "rifa_en_venta", "sin_promesas", "sin_escasez_falsa"}


# ---- Chequeos automáticos (revisión previa simulada y determinista) -------------------------------------------


def _chequeo(clave: str, titulo: str, estado: str, evidencia: str, confianza: int | None) -> dict[str, Any]:
    return {"clave": clave, "titulo": titulo, "estado": estado, "evidencia": evidencia, "confianza": confianza}


def _menciona_fecha_o_precio(texto: str, rifa: Rifa) -> bool:
    t = comun.sin_tildes(texto)
    pistas = []
    if rifa.fecha_sorteo:
        f = comun.en_bogota(rifa.fecha_sorteo)
        assert f is not None
        pistas += [f"{f:%d/%m/%Y}", f"{f:%d/%m}", f"{f.day} de "]
    if rifa.precio_boleto:
        pistas += [
            f"{rifa.precio_boleto:,}".replace(",", "."),
            str(rifa.precio_boleto),
            f"{rifa.precio_boleto // 1000} mil",
        ]
    return any(p in t for p in pistas) or "sorteo" in t


def calcular_chequeos(
    db: Session, rifa: Rifa, texto: str, ancho: int, alto: int, duracion: int
) -> list[dict[str, Any]]:
    salida: list[dict[str, Any]] = []
    otra_res = re.findall(r"res(?:olucion|\.)?\s*\d{3,5}\s*de\s*\d{4}", comun.sin_tildes(texto))
    autorizacion = rifa.numero_autorizacion
    if garantias.es_verificada(rifa):
        # «Verificada por Clover» no tiene autorización de un operador: solo se revisa que el texto no diga que sí.
        salida.append(
            _chequeo(
                "sello",
                "El sello coincide",
                "no_cumple" if otra_res else "cumple",
                f"El texto dice «{otra_res[0]}» y esta rifa no tiene autorización de un operador."
                if otra_res
                else "Clover sobreimprime «Verificada por Clover».",
                95 if otra_res else 100,
            )
        )
    elif not autorizacion:
        salida.append(
            _chequeo(
                "autorizacion",
                "La autorización coincide",
                "no_cumple",
                "La rifa no tiene número de autorización.",
                100,
            )
        )
    elif otra_res and all(comun.sin_tildes(autorizacion).replace(".", "") not in r.replace(".", "") for r in otra_res):
        salida.append(
            _chequeo(
                "autorizacion",
                "La autorización coincide",
                "no_cumple",
                f"El texto dice «{otra_res[0]}» y la rifa tiene «{autorizacion}».",
                95,
            )
        )
    else:
        salida.append(
            _chequeo(
                "autorizacion",
                "La autorización coincide",
                "cumple",
                f"Clover sobreimprime «{autorizacion}».",
                100,
            )
        )
    en_venta = rifa.estado == EstadoRifa.EN_VENTA
    salida.append(
        _chequeo(
            "rifa_en_venta",
            "La rifa está en venta",
            "cumple" if en_venta else "no_cumple",
            f"{rifa.codigo} «En venta»" if en_venta else f"{rifa.codigo} está en «{rifa.estado}».",
            100,
        )
    )
    vertical = alto > ancho and abs(ancho / alto - 9 / 16) <= 0.02
    salida.append(
        _chequeo("vertical", "Vertical (9:16)", "cumple" if vertical else "no_cumple", f"{ancho} × {alto}", 100)
    )
    promesas = comun.frases(texto, comun.PROMESAS)
    salida.append(
        _chequeo(
            "sin_promesas",
            "Sin promesas de ganar",
            "no_cumple" if promesas else "cumple",
            f"En el texto: «{promesas[0]}». En Clover no se promete ganar."
            if promesas
            else "No hay promesas en el texto.",
            90 if promesas else 80,
        )
    )
    escasez = comun.frases(texto, comun.ESCASEZ)
    falsa = False
    if escasez:
        falsa, disponibles, total = tarjetas.quedan_muchos(db, rifa)
        evidencia = (
            f"Dice «{escasez[0]}» y quedan {tarjetas.miles(disponibles)} de {tarjetas.miles(total)}."
            if falsa
            else f"Dice «{escasez[0]}» y es cierto: quedan {tarjetas.miles(disponibles)}."
        )
    else:
        evidencia = "No anuncia escasez."
    salida.append(
        _chequeo(
            "sin_escasez_falsa",
            "Sin escasez ni urgencia falsa",
            "no_cumple" if falsa else "cumple",
            evidencia,
            90 if escasez else 80,
        )
    )
    menciona = _menciona_fecha_o_precio(texto, rifa)
    salida.append(
        _chequeo(
            "fecha_y_precio",
            "Fecha del sorteo y precio",
            "cumple" if menciona else "no_cumple",
            "El texto dice la fecha o el precio."
            if menciona
            else "No se lee la fecha del sorteo ni el precio. Agrégalos al texto del video.",
            70,
        )
    )
    salida.append(
        _chequeo(
            "sin_contacto",
            "Sin teléfonos, enlaces ni datos de pago",
            "cumple",
            "El texto no tiene datos de contacto.",
            100,
        )
    )
    for clave, titulo in (
        ("sin_efectivo", "Sin dinero en efectivo ni lujo ostentoso"),
        ("solo_adultos", "Solo adultos en cámara"),
    ):
        salida.append(
            _chequeo(
                clave,
                titulo,
                "no_aplica",
                "La imagen la mira la persona que revisa.",
                None,
            )
        )
    return salida


def riesgo_de(chequeos: list[dict[str, Any]], rechazos_90: int) -> str:
    fallan = {c["clave"] for c in chequeos if c["estado"] == "no_cumple"}
    if fallan & _GRAVES:
        return Riesgo.ALTO
    if fallan or rechazos_90 >= 2:
        return Riesgo.MEDIO
    return Riesgo.BAJO


def _rechazos_90(db: Session, rifador_id: uuid.UUID) -> int:
    desde = comun.ahora() - timedelta(days=90)
    return (
        db.scalar(
            select(func.count())
            .select_from(Video)
            .where(Video.rifador_id == rifador_id, Video.estado == EstadoVideo.RECHAZADO, Video.decidido_en >= desde)
        )
        or 0
    )


# ---- Utilidades -------------------------------------------------------------------------------------------


def _historial(video: Video, actor: str, texto: str) -> None:
    video.historial = [*video.historial, {"en": comun.ahora().isoformat(), "actor": actor, "texto": texto}]


def _cambiar(video: Video, hacia: EstadoVideo) -> None:
    MAQUINA_VIDEO.validar(video.estado, hacia)
    video.estado = hacia


def _datos_evento(video: Video, rifa_codigo: str | None = None, **extra: Any) -> dict[str, Any]:
    return {
        "video_codigo": video.codigo,
        "video_id": str(video.id),
        "rifa_id": str(video.rifa_id),
        "rifa_codigo": rifa_codigo,
        "rifador_id": str(video.rifador_id),
        "estado": video.estado,
        **extra,
    }


def video_por_codigo(db: Session, codigo: str, bloquear: bool = False) -> Video:
    q = select(Video).where(Video.codigo == codigo.strip().upper())
    if bloquear:
        q = q.with_for_update()
    v = db.scalar(q)
    if v is None:
        raise NoEncontrado(NO_ENCONTRADO, "VIDEO_NO_ENCONTRADO")
    return v


def _rifa_propia(db: Session, rifador: Usuario, codigo: str) -> Rifa:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == (codigo or "").strip().upper()))
    if rifa is None or rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    return rifa


def _exigir_rifa_en_venta(rifa: Rifa) -> None:
    if rifa.estado != EstadoRifa.EN_VENTA or not (rifa.numero_autorizacion or garantias.es_verificada(rifa)):
        raise ErrorClover(
            "RIFA_NO_EN_VENTA",
            "Solo puedes ligar videos a rifas en venta. El video se retira solo cuando cierran las ventas.",
            409,
            detalles={"rifa_codigo": rifa.codigo, "estado": rifa.estado},
        )


def _validar_medidas(db: Session, ancho: Any, alto: Any, duracion: Any) -> tuple[int, int, int]:
    try:
        a, h, d = int(ancho), int(alto), int(duracion)
    except (TypeError, ValueError) as exc:
        raise ErrorClover("VIDEO_INVALIDO", "No podemos leer este archivo. Usa un video MP4 o MOV.", 422) from exc
    if a <= 0 or h <= 0 or a > 8000 or h > 8000:
        raise ErrorClover("VIDEO_INVALIDO", "No podemos leer este archivo. Usa un video MP4 o MOV.", 422)
    if h <= a or abs(a / h - 9 / 16) > 0.02:
        raise ErrorClover(
            "VIDEO_HORIZONTAL",
            "Este video es horizontal. Clover solo publica videos verticales (9:16).",
            422,
            detalles={"ancho": a, "alto": h},
        )
    minimo = int(comun.parametro(db, "soc_video_duracion_minima"))
    maximo = int(comun.parametro(db, "soc_video_duracion_maxima"))
    if d > maximo:
        raise ErrorClover(
            "VIDEO_LARGO",
            f"El video dura {_mmss(d)}. El máximo es {_mmss(maximo)}.",
            422,
            detalles={"duracion_segundos": d, "maximo": maximo},
        )
    if d < minimo:
        raise ErrorClover(
            "VIDEO_CORTO",
            f"El video dura {_mmss(d)}. El mínimo es {_mmss(minimo)}.",
            422,
            detalles={"duracion_segundos": d, "minimo": minimo},
        )
    return a, h, d


def _mmss(segundos: int) -> str:
    return f"{segundos // 60:02d}:{segundos % 60:02d}"


def _titulo_video(valor: Any) -> str | None:
    """Optativo: vacío es sin título."""
    if not str(valor or "").strip():
        return None
    return comun.limpiar_texto(
        valor, "titulo_video", 1, TITULO_MAXIMO, MENSAJES_CONTACTO_TITULO, codigo="TITULO_VIDEO_INVALIDO"
    )


def texto_completo(video: Video) -> str:
    """Lo que se revisa: el título y el texto."""
    return f"{video.titulo}\n{video.texto}" if video.titulo else video.texto


def _texto_video(valor: Any) -> str:
    return comun.limpiar_texto(valor, "texto", 1, 150, MENSAJES_CONTACTO_VIDEO, codigo="TEXTO_VIDEO_INVALIDO")


# ---- Métricas (R21, A13) ----------------------------------------------------------------------------------


def metricas(db: Session, ids: list[uuid.UUID], desde: datetime | None = None) -> dict[uuid.UUID, dict[str, int]]:
    """Vistas, guardados, compartidos y boletos vendidos atribuidos.

    Atribución (R21, estimación): un boleto cuenta para un video si la misma persona vio ESE video en las 24 horas
    anteriores a la compra y no vio después otro video de la misma rifa antes de comprar (el último visto se lleva
    la venta). Boletos anulados no cuentan, ni los videos que pasó en menos de 3 segundos.
    """
    if not ids:
        return {}
    base = {i: {"vistas": 0, "guardados": 0, "compartidos": 0, "boletos_vendidos": 0} for i in ids}
    q_vistas = (
        select(Vista.video_id, func.count())
        .where(Vista.video_id.in_(ids), Vista.rapida.is_(False))
        .group_by(Vista.video_id)
    )
    q_guard = select(Guardado.video_id, func.count()).where(Guardado.video_id.in_(ids)).group_by(Guardado.video_id)
    q_comp = select(Compartido.video_id, func.count()).where(Compartido.video_id.in_(ids)).group_by(Compartido.video_id)
    if desde is not None:
        q_vistas = q_vistas.where(Vista.vista_en >= desde)
        q_guard = q_guard.where(Guardado.guardado_en >= desde)
        q_comp = q_comp.where(Compartido.compartido_en >= desde)
    for vid, n in db.execute(q_vistas):
        base[vid]["vistas"] = int(n)
    for vid, n in db.execute(q_guard):
        base[vid]["guardados"] = int(n)
    for vid, n in db.execute(q_comp):
        base[vid]["compartidos"] = int(n)
    horas = int(comun.parametro(db, "soc_atribucion_horas"))
    ventana = timedelta(hours=horas)
    v2 = Video.__table__.alias("v2")
    s2 = Vista.__table__.alias("s2")
    posterior = (
        select(s2.c.video_id)
        .join(v2, v2.c.id == s2.c.video_id)
        .where(
            v2.c.rifa_id == Video.rifa_id,
            s2.c.usuario_id == Vista.usuario_id,
            s2.c.video_id != Video.id,
            s2.c.rapida.is_(False),
            s2.c.vista_en > Vista.vista_en,
            s2.c.vista_en <= Boleto.emitido_en,
        )
        .exists()
    )
    q_ventas = (
        select(Video.id, func.count(Boleto.id))
        .join(Vista, Vista.video_id == Video.id)
        .join(
            Boleto,
            and_(
                Boleto.rifa_id == Video.rifa_id,
                Boleto.titular_id == Vista.usuario_id,
                Boleto.emitido_en >= Vista.vista_en,
                Boleto.emitido_en < Vista.vista_en + ventana,
                Boleto.estado != EstadoBoleto.ANULADO,
            ),
        )
        .where(Video.id.in_(ids), Vista.rapida.is_(False), ~posterior)
        .group_by(Video.id)
    )
    if desde is not None:
        q_ventas = q_ventas.where(Boleto.emitido_en >= desde)
    for vid, n in db.execute(q_ventas):
        base[vid]["boletos_vendidos"] = int(n)
    return base


# ---- Salidas ----------------------------------------------------------------------------------------------


def motivo_visible(video: Video, nombres_motivos: dict[str, str] | None = None) -> str | None:
    if video.estado == EstadoVideo.RECHAZADO:
        return video.nota_rifador
    if video.estado == EstadoVideo.RETIRADO:
        cuando = comun.fecha(video.retirado_en)
        if video.retiro_origen == OrigenRetiro.SISTEMA:
            return (
                "Se retiró solo cuando cerraron las ventas de la rifa. Los videos se muestran mientras su rifa está en "
                "venta."
            )
        if video.retiro_origen == OrigenRetiro.MODERACION:
            return f"Lo retiró el equipo de Clover el {cuando}. " + (
                video.retiro_motivo or "Te escribimos en Mensajes con el detalle."
            )
        if video.publicado_en is None:
            return f"Cancelaste el envío el {cuando}."
        return f"Lo retiraste el {cuando}."
    if video.estado == EstadoVideo.EN_REVISION:
        return "Lo revisa una persona del equipo de Clover. Las cifras aparecen cuando se publique."
    return None


def _fecha_estado(video: Video) -> str:
    if video.estado == EstadoVideo.PUBLICADO:
        return f"Publicado el {comun.fecha(video.publicado_en)} · {_mmss(video.duracion_segundos)}"
    if video.estado == EstadoVideo.RECHAZADO:
        return f"Rechazado el {comun.fecha(video.decidido_en)} · {_mmss(video.duracion_segundos)}"
    if video.estado == EstadoVideo.RETIRADO:
        return f"Retirado el {comun.fecha(video.retirado_en)} · {_mmss(video.duracion_segundos)}"
    return (
        f"Enviado el {comun.fecha(video.recibido_en)} a las {comun.en_bogota(video.recibido_en):%H:%M} · "
        f"{_mmss(video.duracion_segundos)}"
    )


def enlaces(video: Video) -> dict[str, str | None]:
    return {
        "url_contenido": f"/videos/{video.codigo}/contenido",
        "url_portada": f"/videos/{video.codigo}/portada" if video.portada_ref else None,
    }


def salida_rifador(
    video: Video, rifa: dict[str, Any] | None, met: dict[str, int] | None, completo: bool = False
) -> dict[str, Any]:
    publicado_alguna_vez = video.publicado_en is not None
    salida = {
        "codigo": video.codigo,
        "estado": video.estado,
        "estado_texto": ETIQUETA_ESTADO[EstadoVideo(video.estado)],
        "titulo_video": video.titulo,
        "texto": video.texto,
        "rifa": rifa,
        "duracion_segundos": video.duracion_segundos,
        "duracion_texto": _mmss(video.duracion_segundos),
        "fecha_texto": _fecha_estado(video),
        "recibido_en": comun.en_bogota(video.recibido_en),
        "publicado_en": comun.en_bogota(video.publicado_en),
        "retirado_en": comun.en_bogota(video.retirado_en),
        "decidido_en": comun.en_bogota(video.decidido_en),
        "motivo": motivo_visible(video),
        "motivos_rechazo": video.motivos_rechazo or [],
        "metricas": met if publicado_alguna_vez else None,
        "acciones": _acciones_rifador(video),
        **enlaces(video),
    }
    if completo:
        salida["chequeos"] = video.chequeos
        salida["historial"] = [h for h in video.historial if not h.get("interno")]
        salida["datos_al"] = comun.fecha_hora(comun.ahora())
        salida["portada_segundo"] = video.portada_segundo
        salida["nombre_archivo"] = video.nombre_archivo
    return salida


def _acciones_rifador(video: Video) -> list[str]:
    if video.estado == EstadoVideo.PUBLICADO:
        return ["compartir", "retirar"]
    if video.estado == EstadoVideo.EN_REVISION:
        return ["cancelar_envio"]
    if video.estado == EstadoVideo.RECHAZADO:
        return ["subir_version_corregida"]
    return []


# ---- R20 · Subir ------------------------------------------------------------------------------------------


def reglas(db: Session, rifador: Usuario) -> dict[str, Any]:
    en_venta = list(
        db.scalars(
            select(Rifa)
            .where(Rifa.rifador_id == rifador.id, Rifa.estado == EstadoRifa.EN_VENTA)
            .order_by(Rifa.fecha_sorteo)
        )
    )
    resumen = tarjetas.rifas(db, en_venta)
    return {
        "reglas": REGLAS,
        "limites": {
            "duracion_minima": int(comun.parametro(db, "soc_video_duracion_minima")),
            "duracion_maxima": int(comun.parametro(db, "soc_video_duracion_maxima")),
            "formato": "9:16",
            "tamano_maximo_mb": 200,
            "tipos": ["MP4", "MOV"],
            "titulo_maximo": TITULO_MAXIMO,
            "texto_maximo": 150,
            "proposito_video": "video_contenido",
            "proposito_portada": PROPOSITO_PORTADA,
            "pie": "De 15 a 60 segundos · hasta 200 MB · MP4 o MOV",
        },
        "rifas_en_venta": [
            {
                **resumen[r.id],
                "linea": f"En venta · Sorteo {comun.fecha(r.fecha_sorteo)} · {resumen[r.id]['precio_boleto_texto']}",
            }
            for r in en_venta
        ],
        "sin_rifas_en_venta": None
        if en_venta
        else "No tienes rifas en venta. Los videos solo se publican ligados a una rifa en venta.",
    }


def revision_previa(db: Session, rifador: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    rifa = _rifa_propia(db, rifador, datos.get("rifa_codigo", ""))
    _exigir_rifa_en_venta(rifa)
    ancho, alto, duracion = _validar_medidas(db, datos.get("ancho"), datos.get("alto"), datos.get("duracion_segundos"))
    titulo, texto = _titulo_video(datos.get("titulo_video")), _texto_video(datos.get("texto"))
    chequeos = calcular_chequeos(db, rifa, f"{titulo or ''}\n{texto}", ancho, alto, duracion)
    por_revisar = [c for c in chequeos if c["estado"] == "no_cumple"]
    n = len(por_revisar)
    return {
        "etiqueta": "Revisión previa automática",
        "titulo": "Revisión previa: todo en orden"
        if not n
        else f"Revisión previa: {n} {'cosa' if n == 1 else 'cosas'} por revisar",
        "texto": "No encontré nada que incumpla las reglas. Igual lo revisa una persona antes de publicarlo."
        if not n
        else None,
        "chequeos": chequeos,
        "por_revisar": n,
        "pie": "Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de "
        "Clover.",
        "confirmar_envio": None
        if not n
        else {
            "titulo": f"¿Enviar con {n} {'cosa' if n == 1 else 'cosas'} por revisar?",
            "texto": "Si lo envías así, es probable que lo rechacen. Puedes corregirlo ahora.",
        },
    }


def _premios_dichos(db: Session, rifa: Rifa, dichos: list[uuid.UUID] | None) -> list[uuid.UUID] | None:
    if dichos is None:
        return None
    de_la_rifa = {p.id for p in premios.de_rifa(db, rifa.id)}
    if any(x not in de_la_rifa for x in dichos):
        raise NoEncontrado("Ese premio no es de esta rifa.", "PREMIO_NO_ENCONTRADO")
    return list(dict.fromkeys(dichos))


def subir(db: Session, rifador: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    acceso.exigir_sin_suspension(db, rifador)  # A15: suspendido no publica videos (integradora)
    rifa = _rifa_propia(db, rifador, datos.get("rifa_codigo", ""))
    _exigir_rifa_en_venta(rifa)
    ancho, alto, duracion = _validar_medidas(db, datos.get("ancho"), datos.get("alto"), datos.get("duracion_segundos"))
    titulo, texto = _titulo_video(datos.get("titulo_video")), _texto_video(datos.get("texto"))
    preparado = servicio_video().preparar(db, rifador.id, datos.get("archivo_ref") or "")
    if (m := preparado.medidas) is not None:  # vale lo que trae el archivo, no lo que dijo la app
        ancho, alto, duracion = _validar_medidas(db, m.ancho, m.alto, round(m.duracion))
        if datos.get("portada_segundo") is not None:
            datos = {**datos, "portada_segundo": min(int(datos["portada_segundo"]), duracion)}
    portada_ref = (datos.get("portada_ref") or "").strip() or None
    if portada_ref is not None:
        if not portada_ref.startswith(archivos.PREFIJO_REFERENCIA):
            raise ErrorClover(
                "ARCHIVO_INVALIDO", "Sube la portada antes de enviarla.", 422, detalles={"campo": "portada_ref"}
            )
        archivos.validar_referencia(db, portada_ref, rifador.id, {PROPOSITO_PORTADA})
    portada_segundo = datos.get("portada_segundo")
    if portada_segundo is not None:
        try:
            portada_segundo = int(portada_segundo)
        except (TypeError, ValueError) as exc:
            raise ErrorClover("PORTADA_INVALIDA", "Elige un cuadro del video.", 422) from exc
        if not 0 <= portada_segundo <= duracion:
            raise ErrorClover("PORTADA_INVALIDA", "Elige un cuadro dentro del video.", 422)
    if db.scalar(
        select(Video.id).where(Video.archivo_ref == preparado.archivo_ref, Video.estado != EstadoVideo.RECHAZADO)
    ):
        raise Conflicto("VIDEO_YA_ENVIADO", "Ya enviaste este archivo. Sube otro o revisa Mis videos.")
    premios_dichos = _premios_dichos(db, rifa, datos.get("premios"))
    chequeos = calcular_chequeos(db, rifa, f"{titulo or ''}\n{texto}", ancho, alto, duracion)
    ahora = comun.ahora()
    horas = int(comun.parametro(db, "soc_video_revision_horas"))
    video = Video(
        rifa_id=rifa.id,
        rifador_id=rifador.id,
        estado=EstadoVideo.EN_REVISION,
        titulo=titulo,
        texto=texto,
        archivo_ref=preparado.archivo_ref,
        nombre_archivo=preparado.nombre,
        tamano=preparado.tamano,
        portada_ref=portada_ref,
        portada_segundo=portada_segundo,
        duracion_segundos=duracion,
        ancho=ancho,
        alto=alto,
        fuente=preparado.fuente,
        premios_dichos=premios_dichos,
        chequeos=chequeos,
        riesgo=riesgo_de(chequeos, _rechazos_90(db, rifador.id)),
        recibido_en=ahora,
        vence_en=ahora + timedelta(hours=horas),
        historial=[],
    )
    db.add(video)
    db.flush()
    db.refresh(video)
    from app.modulos.social_contenido.relaciones import nombre_visible

    _historial(video, nombre_visible(db, rifador), f"Envió el video a revisión desde la rifa {rifa.codigo}")
    _historial(video, "Revisión automática", f"Calculó chequeos y riesgo: {ETIQUETA_RIESGO[Riesgo(video.riesgo)]}")
    auditoria.registrar(
        db, "video.enviado", "video", video.codigo, rifador, {"rifa": rifa.codigo, "riesgo": video.riesgo}
    )
    eventos.publicar(db, "video.enviado", _datos_evento(video, rifa.codigo, riesgo=video.riesgo))
    db.commit()
    return {
        **salida_rifador(video, tarjetas.rifas(db, [rifa])[rifa.id], None),
        "titulo": "Enviamos tu video a revisión",
        "mensaje": "Lo revisa una persona del equipo de Clover. Suele tardar menos de 24 horas. Te avisamos en "
        "Mensajes y en Mis videos.",
        "linea": f"Video {video.codigo} · Enviado el {comun.fecha(video.recibido_en)} a las "
        f"{comun.en_bogota(video.recibido_en):%H:%M}",
    }


# ---- Preparar para publicar -------------------------------------------------------------------------------

INTENTOS_CONVERSION = 3


def preparacion(video: Video) -> str:
    """`pendiente`, `lista`, `fallida` o `ninguna` (no le hacía falta)."""
    return str((video.fuente or {}).get("conversion") or adaptador_video.NINGUNA)


def convertir_pendientes(db: Session, maximo: int = 5) -> int:
    """Trabajo: deja cada video recién llegado listo para cualquier celular. Tarda hasta un minuto por video y no tiene
    nada bloqueado mientras tanto."""
    ids = db.scalars(
        select(Video.id)
        .where(
            Video.estado == EstadoVideo.EN_REVISION,
            Video.fuente["conversion"].astext == adaptador_video.PENDIENTE,
        )
        .order_by(Video.recibido_en)
        .limit(maximo)
    ).all()
    n = 0
    for ident in ids:
        if not trabajos.sigue():
            break
        try:
            n += _convertir(db, ident)
        except conversion.Interrumpida:
            db.rollback()
            break
    return n


def _convertir(db: Session, ident: uuid.UUID) -> bool:
    video = db.get(Video, ident, populate_existing=True)
    if video is None:
        return False
    codigo, original, portada_segundo = video.codigo, video.archivo_ref, video.portada_segundo
    maximo = int(comun.parametro(db, "soc_video_duracion_maxima"))
    nuevos: list[str] = []
    try:
        with servicio_video().abrir(db, original)[1] as flujo, conversion.copiar(flujo) as ruta:
            db.commit()
            listo = conversion.convertir(ruta, conversion.medir(ruta), maximo, portada_segundo, trabajos.apagando)
            video = db.get(Video, ident, with_for_update=True, populate_existing=True)
            if video is None or video.archivo_ref != original or preparacion(video) != adaptador_video.PENDIENTE:
                db.rollback()
                return False
            nombre = video.nombre_archivo or "video.mp4"
            guardado = archivos.guardar_del_servidor(
                db, video.rifador_id, adaptador_video.PROPOSITO_VIDEO, nombre, listo.video
            )
            nuevos.append(guardado.ruta_interna)
            if video.portada_ref is None:
                portada = archivos.guardar_del_servidor(
                    db, video.rifador_id, PROPOSITO_PORTADA, "portada.jpg", listo.portada
                )
                nuevos.append(portada.ruta_interna)
                video.portada_ref = portada.referencia
    except conversion.Interrumpida:
        raise
    except Exception as e:  # un video raro no puede dejar sin convertir a los que siguen
        db.rollback()
        archivos.borrar_contenido(nuevos)
        conocido = isinstance(e, conversion.VideoNoSirve | ErrorClover)
        log.warning("video_sin_convertir", video=codigo, motivo=type(e).__name__, exc_info=not conocido)
        video = db.get(Video, ident, with_for_update=True, populate_existing=True)
        assert video is not None
        intentos = int(video.fuente.get("intentos", 0)) + 1
        estado = adaptador_video.FALLIDA if intentos >= INTENTOS_CONVERSION else adaptador_video.PENDIENTE
        video.fuente = {**video.fuente, "conversion": estado, "intentos": intentos}
        db.commit()
        return False
    video.archivo_ref, video.tamano = guardado.referencia, guardado.tamano
    video.ancho, video.alto = listo.medidas.ancho, listo.medidas.alto
    video.fuente = {**video.fuente, "conversion": adaptador_video.LISTA, "tipo_contenido": guardado.tipo_contenido}
    db.commit()
    # Solo después de confirmar: si algo falla aquí, sobra un archivo, no falta un video.
    archivos.borrar_del_todo(db, [original])
    db.commit()
    return True


# ---- R21 · Mis videos -------------------------------------------------------------------------------------


def mis_videos(
    db: Session, rifador: Usuario, estado: str | None, rifa_codigo: str | None, corte: comun.Corte
) -> dict[str, Any]:
    base = select(Video).where(Video.rifador_id == rifador.id)
    if rifa_codigo:
        rifa = _rifa_propia(db, rifador, rifa_codigo)
        base = base.where(Video.rifa_id == rifa.id)
    conteos_estado = dict(
        db.execute(
            select(Video.estado, func.count()).where(base.whereclause).group_by(Video.estado)  # type: ignore[arg-type]
        ).all()
    )
    q = base
    if estado:
        if estado not in {e.value for e in EstadoVideo}:
            raise ErrorClover("FILTRO_INVALIDO", "Ese estado no existe.", 422)
        q = q.where(Video.estado == estado)
    cur = comun.cursor_de(corte, "mis_videos")
    if cur:
        q = q.where(or_(Video.recibido_en < cur["r"], and_(Video.recibido_en == cur["r"], Video.codigo < cur["c"])))
    filas = list(db.scalars(q.order_by(Video.recibido_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({v.rifa_id for v in filas})))}
    resumenes = tarjetas.rifas(db, list(rifas.values()))
    met = metricas(db, [v.id for v in filas])
    ahora = comun.en_bogota(comun.ahora())
    assert ahora is not None
    inicio_mes = ahora.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    ids_todos = list(
        db.scalars(select(Video.id).where(Video.rifador_id == rifador.id, Video.publicado_en.is_not(None)))
    )
    mes = metricas(db, ids_todos, desde=inicio_mes)
    total = sum(conteos_estado.values())
    vacio = None
    if total == 0:
        tiene_rifa = db.scalar(
            select(Rifa.id).where(Rifa.rifador_id == rifador.id, Rifa.estado == EstadoRifa.EN_VENTA).limit(1)
        )
        vacio = {
            "titulo": "Aún no tienes videos",
            "texto": "Los videos cortos ayudan a que los compradores conozcan el premio. Cada video va ligado a una "
            "rifa en venta."
            if tiene_rifa
            else "Para subir un video necesitas una rifa en venta.",
            "accion": "subir_video" if tiene_rifa else "ir_a_mis_rifas",
        }
    elif not filas and estado:
        sustantivo = {
            "en_revision": "en revisión",
            "publicado": "publicados",
            "rechazado": "rechazados",
            "retirado": "retirados",
        }[estado]
        vacio = {"titulo": f"No tienes videos {sustantivo}.", "texto": None, "accion": None}
    meses = [
        "enero",
        "febrero",
        "marzo",
        "abril",
        "mayo",
        "junio",
        "julio",
        "agosto",
        "septiembre",
        "octubre",
        "noviembre",
        "diciembre",
    ]
    return comun.pagina(
        [salida_rifador(v, resumenes.get(v.rifa_id), met.get(v.id)) for v in filas],
        hay_mas,
        {"tipo": "mis_videos", "r": filas[-1].recibido_en, "c": filas[-1].codigo} if filas else None,
        conteos={"todos": total, **{e.value: int(conteos_estado.get(e.value, 0)) for e in EstadoVideo}},
        resumen_mes={
            "titulo": f"{meses[ahora.month - 1].capitalize()} de {ahora.year} · videos publicados",
            "vistas": sum(m["vistas"] for m in mes.values()),
            "guardados": sum(m["guardados"] for m in mes.values()),
            "boletos_vendidos": sum(m["boletos_vendidos"] for m in mes.values()),
        },
        nota_atribucion="Boletos vendidos: compras hechas en las 24 horas siguientes a ver el video, por la misma "
        "persona. Es una estimación.",
        vacio=vacio,
    )


def detalle_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo)
    if video.rifador_id != rifador.id:
        raise NoEncontrado(NO_ENCONTRADO, "VIDEO_NO_ENCONTRADO")
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    return salida_rifador(video, tarjetas.rifas(db, [rifa])[rifa.id], metricas(db, [video.id])[video.id], completo=True)


def retirar_por_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    if video.rifador_id != rifador.id:
        raise NoEncontrado(NO_ENCONTRADO, "VIDEO_NO_ENCONTRADO")
    if video.estado not in (EstadoVideo.PUBLICADO, EstadoVideo.EN_REVISION):
        raise Conflicto("VIDEO_NO_RETIRABLE", "Este video ya no se puede retirar.")
    era_publicado = video.estado == EstadoVideo.PUBLICADO
    from app.modulos.social_contenido.relaciones import nombre_visible

    _retirar(db, video, OrigenRetiro.RIFADOR, None, rifador, nombre_visible(db, rifador))
    db.commit()
    return {
        **detalle_rifador(db, rifador, video.codigo),
        "mensaje": "Retiramos el video." if era_publicado else "Cancelamos el envío.",
    }


def _texto_retiro(video: Video, origen: str) -> str:
    if origen == OrigenRetiro.RIFADOR:
        return "Retiró el video" if video.publicado_en else "Canceló el envío"
    if origen == OrigenRetiro.SISTEMA:
        return "Retiro automático: cerraron las ventas de la rifa"
    return "Retiró el video por moderación"


def _decision(db: Session, video: Video) -> dict[str, Any]:
    """Lo último que se decidió. En un video retirado es el retiro; quién lo publicó queda en `publicacion`."""
    decidio = _nombre_panel(db.get(Usuario, video.decidido_por)) if video.decidido_por else None
    decidido_en = comun.en_bogota(video.decidido_en)
    salida: dict[str, Any] = {
        "tipo": {EstadoVideo.PUBLICADO: "aprobado", EstadoVideo.RECHAZADO: "rechazado"}.get(EstadoVideo(video.estado)),
        "decidido_por": decidio,
        "decidido_en": decidido_en,
        "motivos_rechazo": video.motivos_rechazo or [],
        "nota_rifador": video.nota_rifador,
        "nota_interna": video.nota_interna,
        "motivo_aprobacion": video.motivo_aprobacion,
    }
    if video.estado != EstadoVideo.RETIRADO or not video.retiro_origen:
        return {"decision": salida, "publicacion": None, "retiro": None}
    texto = _texto_retiro(video, video.retiro_origen)
    quien = next((h["actor"] for h in reversed(video.historial) if h["texto"] == texto), None)
    retirado_en = comun.en_bogota(video.retirado_en)
    return {
        "decision": {
            **salida,
            "tipo": "retirado",
            "decidido_por": quien,
            "decidido_en": retirado_en,
            "motivo_aprobacion": None,
        },
        "publicacion": {"por": decidio, "en": comun.en_bogota(video.publicado_en)} if video.publicado_en else None,
        "retiro": {
            "origen": video.retiro_origen,
            "texto": texto,
            "motivo": video.retiro_motivo,
            "por": quien,
            "en": retirado_en,
        },
    }


def _retirar(
    db: Session, video: Video, origen: OrigenRetiro, motivo: str | None, actor: Usuario | None, actor_nombre: str
) -> None:
    _cambiar(video, EstadoVideo.RETIRADO)
    video.retirado_en = comun.ahora()
    video.retiro_origen = origen
    video.retiro_motivo = motivo
    video.responsable_id = None
    _historial(video, actor_nombre, _texto_retiro(video, origen))
    auditoria.registrar(db, "video.retirado", "video", video.codigo, actor, {"origen": origen})
    eventos.publicar(db, "video.retirado", _datos_evento(video, origen=origen))


# ---- Retiro automático ------------------------------------------------------------------------------------


def al_cambiar_estado_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `rifa.estado_cambiado`: si la rifa deja de estar en venta, retira sus videos. Sin commit."""
    if datos.get("desde") != EstadoRifa.EN_VENTA or datos.get("hacia") == EstadoRifa.EN_VENTA:
        return
    _retirar_de_rifa(db, uuid.UUID(str(datos["rifa_id"])))


def _retirar_de_rifa(db: Session, rifa_id: uuid.UUID) -> int:
    videos = list(
        db.scalars(
            select(Video)
            .where(Video.rifa_id == rifa_id, Video.estado.in_((EstadoVideo.PUBLICADO, EstadoVideo.EN_REVISION)))
            .with_for_update()
        )
    )
    for v in videos:
        _retirar(db, v, OrigenRetiro.SISTEMA, None, None, "Sistema")
    return len(videos)


def retirar_videos_sin_venta(db: Session) -> int:
    """Trabajo periódico (red de seguridad del evento): retira los videos vivos de rifas que ya no están en venta."""
    rifas = list(
        db.scalars(
            select(Video.rifa_id)
            .join(Rifa, Rifa.id == Video.rifa_id)
            .where(
                Video.estado.in_((EstadoVideo.PUBLICADO, EstadoVideo.EN_REVISION)), Rifa.estado != EstadoRifa.EN_VENTA
            )
            .distinct()
        )
    )
    total = sum(_retirar_de_rifa(db, rid) for rid in rifas)
    db.commit()
    return total


# ---- A13 · Moderación -------------------------------------------------------------------------------------

_ORDEN_RIESGO = case((Video.riesgo == Riesgo.ALTO, 0), (Video.riesgo == Riesgo.MEDIO, 1), else_=2)

CHEQUEOS_FILTRO = {
    "autorizacion": "Autorización no coincide",
    "sello": "Sello no coincide",
    "rifa_en_venta": "Rifa no está en venta",
    "sin_promesas": "Promesa de ganar",
    "sin_escasez_falsa": "Escasez o urgencia falsa",
    "fecha_y_precio": "Sin fecha ni precio",
    "sin_efectivo": "Dinero en efectivo",
    "solo_adultos": "Posible menor de edad",
}


def _filtros_cola(
    db: Session, q: Select[Any], riesgo: str | None, chequeo: str | None, rifador: str | None, texto: str | None
) -> Select[Any]:
    if riesgo:
        if riesgo not in {r.value for r in Riesgo}:
            raise ErrorClover("FILTRO_INVALIDO", "Ese riesgo no existe.", 422)
        q = q.where(Video.riesgo == riesgo)
    if chequeo:
        if chequeo not in CHEQUEOS_FILTRO:
            raise ErrorClover("FILTRO_INVALIDO", "Ese chequeo no existe.", 422)
        # «autorizacion» junta las dos: el número en las autorizadas y el sello en las «Verificada por Clover».
        claves = ("autorizacion", "sello") if chequeo == "autorizacion" else (chequeo,)
        q = q.where(or_(*(Video.chequeos.contains([{"clave": c, "estado": "no_cumple"}]) for c in claves)))
    if rifador:
        uid = db.scalar(select(Usuario.id).where(Usuario.codigo == rifador.strip().upper()))
        q = q.where(Video.rifador_id == uid)
    if texto:
        t = f"%{texto.strip().replace('%', '').replace('_', '')}%"
        from app.modulos.rifadores.modelos import PerfilRifador

        q = q.where(
            or_(
                Video.codigo.ilike(t),
                Video.rifa_id.in_(select(Rifa.id).where(or_(Rifa.codigo.ilike(t), Rifa.nombre_premio.ilike(t)))),
                Video.rifador_id.in_(select(PerfilRifador.usuario_id).where(PerfilRifador.nombre_titular.ilike(t))),
            )
        )
    return q


def cola(
    db: Session,
    pestana: str,
    riesgo: str | None,
    chequeo: str | None,
    rifador: str | None,
    texto: str | None,
    corte: comun.Corte,
) -> dict[str, Any]:
    pestanas = {
        "por_revisar": [EstadoVideo.EN_REVISION],
        "aprobados": [EstadoVideo.PUBLICADO],
        "rechazados": [EstadoVideo.RECHAZADO],
        "todos": list(EstadoVideo),
    }
    if pestana not in pestanas:
        raise ErrorClover("FILTRO_INVALIDO", "Esa pestaña no existe.", 422)
    q = _filtros_cola(db, select(Video).where(Video.estado.in_(pestanas[pestana])), riesgo, chequeo, rifador, texto)
    cur = comun.cursor_de(corte, f"cola_videos_{pestana}")
    if pestana == "por_revisar":
        # Riesgo alto primero; dentro de cada riesgo, lo que vence antes.
        if cur:
            q = q.where(
                or_(
                    cur["o"] < _ORDEN_RIESGO,
                    and_(cur["o"] == _ORDEN_RIESGO, Video.vence_en > cur["v"]),
                    and_(cur["o"] == _ORDEN_RIESGO, Video.vence_en == cur["v"], Video.codigo > cur["c"]),
                )
            )
        q = q.order_by(_ORDEN_RIESGO, Video.vence_en, Video.codigo)
    else:
        if cur:
            q = q.where(or_(Video.recibido_en < cur["v"], and_(Video.recibido_en == cur["v"], Video.codigo < cur["c"])))
        q = q.order_by(Video.recibido_en.desc(), Video.codigo.desc())
    filas = list(db.scalars(q.limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_({v.rifa_id for v in filas})))}
    rifadores = tarjetas.rifadores(db, {v.rifador_id for v in filas})
    revisiones = proveedores.obtener("revision_automatica").de_varios(db, "videos", [str(v.id) for v in filas])
    items = [
        {
            "codigo": v.codigo,
            "revision_automatica": revisiones.get(str(v.id)),
            "estado": v.estado,
            "estado_texto": ETIQUETA_ESTADO[EstadoVideo(v.estado)],
            "titulo_video": v.titulo,
            "riesgo": v.riesgo,
            "riesgo_texto": ETIQUETA_RIESGO[Riesgo(v.riesgo)],
            "rifa_codigo": rifas[v.rifa_id].codigo,
            "rifa_nombre": rifas[v.rifa_id].nombre_premio,
            "rifador": rifadores.get(v.rifador_id, {}).get("nombre"),
            "recibido_en": comun.en_bogota(v.recibido_en),
            "vence_en": comun.en_bogota(v.vence_en),
            "responsable_id": str(v.responsable_id) if v.responsable_id else None,
            **enlaces(v),
        }
        for v in filas
    ]
    ultimo = filas[-1] if filas else None
    siguiente = None
    if ultimo is not None:
        if pestana == "por_revisar":
            orden = {Riesgo.ALTO: 0, Riesgo.MEDIO: 1}.get(Riesgo(ultimo.riesgo), 2)
            siguiente = {"tipo": f"cola_videos_{pestana}", "o": orden, "v": ultimo.vence_en, "c": ultimo.codigo}
        else:
            siguiente = {"tipo": f"cola_videos_{pestana}", "v": ultimo.recibido_en, "c": ultimo.codigo}
    return comun.pagina(
        items,
        hay_mas,
        siguiente,
        resumen=resumen_cola(db),
        orden="Riesgo alto primero y, dentro de cada riesgo, lo que vence antes. Cada video vence 24 "
        "horas después de recibido."
        if pestana == "por_revisar"
        else "Más reciente primero.",
    )


def resumen_cola(db: Session) -> dict[str, Any]:
    pendientes = select(Video).where(Video.estado == EstadoVideo.EN_REVISION).subquery()
    por_riesgo = dict(db.execute(select(pendientes.c.riesgo, func.count()).group_by(pendientes.c.riesgo)).all())
    antiguo = db.execute(
        select(pendientes.c.recibido_en, pendientes.c.vence_en).order_by(pendientes.c.recibido_en).limit(1)
    ).first()
    total = sum(por_riesgo.values())
    partes = [f"{total} por revisar"] + [
        f"{int(por_riesgo.get(r, 0))} {ETIQUETA_RIESGO[r].lower()}" for r in (Riesgo.ALTO, Riesgo.MEDIO, Riesgo.BAJO)
    ]
    if antiguo:
        partes.append(f"el más antiguo: {comun.fecha_hora(antiguo[0])} · vence {comun.fecha_hora(antiguo[1])}")
    return {
        "por_revisar": total,
        "riesgo_alto": int(por_riesgo.get(Riesgo.ALTO, 0)),
        "riesgo_medio": int(por_riesgo.get(Riesgo.MEDIO, 0)),
        "riesgo_bajo": int(por_riesgo.get(Riesgo.BAJO, 0)),
        "mas_antiguo": comun.en_bogota(antiguo[0]) if antiguo else None,
        "texto": " · ".join(partes),
    }


def _toma_vigente(db: Session, video: Video) -> bool:
    if video.responsable_id is None or video.tomado_en is None:
        return False
    minutos = int(comun.parametro(db, "soc_video_toma_minutos"))
    return comun.ahora() - video.tomado_en < timedelta(minutes=minutos)


def _nombre_panel(u: Usuario | None) -> str:
    if u is None:
        return "Sistema"
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.usuario_panel or u.codigo


def detalle_admin(db: Session, visor: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo)
    rifa = db.get(Rifa, video.rifa_id)
    assert rifa is not None
    resumen_rifa = tarjetas.rifas(db, [rifa])[rifa.id]
    resumen_rifa["en_venta_desde"] = comun.en_bogota(rifa.publicada_en)
    rifador = tarjetas.rifadores(db, {video.rifador_id}).get(video.rifador_id, {})
    hace_90 = comun.ahora() - timedelta(days=90)
    rechazos = list(
        db.scalars(
            select(Video)
            .where(
                Video.rifador_id == video.rifador_id,
                Video.estado == EstadoVideo.RECHAZADO,
                Video.decidido_en >= hace_90,
            )
            .order_by(Video.decidido_en.desc())
            .limit(10)
        )
    )
    publicados = (
        db.scalar(
            select(func.count())
            .select_from(Video)
            .where(Video.rifador_id == video.rifador_id, Video.publicado_en.is_not(None))
        )
        or 0
    )
    # Chequeos recalculados en vivo: la rifa pudo cerrar ventas desde que llegó el video.
    chequeos = calcular_chequeos(db, rifa, texto_completo(video), video.ancho, video.alto, video.duracion_segundos)
    responsable = db.get(Usuario, video.responsable_id) if video.responsable_id else None
    tomado_por_otro = _toma_vigente(db, video) and video.responsable_id != visor.id
    sancion = proveedores.obtener("sanciones").vigente(db, video.rifador_id)
    aviso = None
    if rifa.estado != EstadoRifa.EN_VENTA:
        aviso = "Los videos solo se publican para rifas en venta. Este no puede salir en Descubrir."
    elif tomado_por_otro:
        aviso = (
            f"{_nombre_panel(responsable)} está revisando este video desde las "
            f"{comun.en_bogota(video.tomado_en):%H:%M}. Puedes verlo, pero no decidir."  # type: ignore[union-attr]
        )
    elif video.estado == EstadoVideo.EN_REVISION and preparacion(video) == adaptador_video.PENDIENTE:
        aviso = "Estamos preparando este video. En un minuto lo puedes aprobar."
    elif video.estado == EstadoVideo.EN_REVISION and preparacion(video) == adaptador_video.FALLIDA:
        aviso = "No pudimos preparar este video. Recházalo y pídele a la persona que suba otro."
    return {
        "codigo": video.codigo,
        "estado": video.estado,
        "estado_texto": ETIQUETA_ESTADO[EstadoVideo(video.estado)],
        "riesgo": video.riesgo,
        "riesgo_texto": ETIQUETA_RIESGO[Riesgo(video.riesgo)],
        "recibido_en": comun.en_bogota(video.recibido_en),
        "vence_en": comun.en_bogota(video.vence_en),
        "duracion_texto": _mmss(video.duracion_segundos),
        "medidas": f"{video.ancho} × {video.alto}",
        "titulo_video": video.titulo,
        "texto": video.texto,
        "responsable": {
            "id": str(responsable.id),
            "nombre": _nombre_panel(responsable),
            "soy_yo": responsable.id == visor.id,
        }
        if responsable and _toma_vigente(db, video)
        else None,
        "puede_decidir": video.estado == EstadoVideo.EN_REVISION and not tomado_por_otro,
        "puede_aprobar": video.estado == EstadoVideo.EN_REVISION
        and not tomado_por_otro
        and rifa.estado == EstadoRifa.EN_VENTA
        and preparacion(video) not in (adaptador_video.PENDIENTE, adaptador_video.FALLIDA),
        "preparacion": preparacion(video),
        "aviso": aviso,
        "rifa": resumen_rifa,
        "rifador": {
            **rifador,
            "rifas_realizadas": None,
            "videos_publicados": publicados,
            "videos_rechazados_90_dias": len(rechazos),
            "rechazos_recientes": [
                {"codigo": r.codigo, "fecha": comun.fecha(r.decidido_en), "motivos": r.motivos_rechazo or []}
                for r in rechazos
            ],
            "sancion_vigente": sancion,
        },
        "chequeos": chequeos,
        "chequeos_subtitulo": "Los calcula la revisión automática. Revísalos tú antes de decidir.",
        "sugerencia": None,
        "revision_automatica": proveedores.obtener("revision_automatica").de(db, "videos", str(video.id)),
        "transcripcion": (video.analisis or {}).get("transcripcion") or None,
        "texto_en_pantalla": (video.analisis or {}).get("texto_en_pantalla") or None,
        **contenido.lo_que_dice(db, video, rifa),
        "historial": video.historial,
        **_decision(db, video),
        **enlaces(video),
    }


def _exigir_decidible(db: Session, video: Video, actor: Usuario) -> None:
    if video.estado != EstadoVideo.EN_REVISION:
        raise Conflicto("VIDEO_YA_DECIDIDO", "Este video ya se decidió.", detalles={"estado": video.estado})
    if _toma_vigente(db, video) and video.responsable_id != actor.id:
        raise Conflicto(
            "VIDEO_EN_REVISION_POR_OTRA_PERSONA",
            f"{_nombre_panel(db.get(Usuario, video.responsable_id))} está revisando este video. Puedes verlo, pero no "
            "decidir.",
        )


def tomar(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    _exigir_decidible(db, video, actor)
    video.responsable_id = actor.id
    video.tomado_en = comun.ahora()
    _historial(video, _nombre_panel(actor), "Tomó el video para revisión")
    db.commit()
    return detalle_admin(db, actor, video.codigo)


def soltar(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    if video.responsable_id == actor.id:
        video.responsable_id = None
        video.tomado_en = None
        _historial(video, _nombre_panel(actor), "Soltó el video")
        db.commit()
    return detalle_admin(db, actor, video.codigo)


def _exigir_preparado(video: Video) -> None:
    estado = preparacion(video)
    if estado == adaptador_video.PENDIENTE:
        raise Conflicto("VIDEO_EN_PREPARACION", "Estamos preparando este video. Vuelve a intentarlo en un minuto.")
    if estado == adaptador_video.FALLIDA:
        raise Conflicto(
            "VIDEO_NO_PREPARADO", "No pudimos preparar este video. Recházalo y pídele a la persona que suba otro."
        )


def aprobar_por_sistema(db: Session, video_id: uuid.UUID) -> bool:
    """La revisión automática lo vio todo claro. False si ya no se puede o si alguien del equipo lo tomó. Sin commit."""
    video = db.get(Video, video_id, with_for_update=True, populate_existing=True)
    if video is None or video.estado != EstadoVideo.EN_REVISION or _toma_vigente(db, video):
        return False
    if preparacion(video) in (adaptador_video.PENDIENTE, adaptador_video.FALLIDA):
        return False
    rifa = db.get(Rifa, video.rifa_id, with_for_update=True, populate_existing=True)
    if rifa is None or rifa.estado != EstadoRifa.EN_VENTA:
        return False
    _cambiar(video, EstadoVideo.PUBLICADO)
    video.publicado_en = video.decidido_en = comun.ahora()
    video.responsable_id = None
    _historial(video, "Revisión automática", "Aprobó y publicó el video: todo está claro")
    auditoria.registrar(db, "video.aprobado", "video", video.codigo, None, {"rifa": rifa.codigo, "automatica": True})
    eventos.publicar(db, "video.publicado", _datos_evento(video, rifa.codigo))
    return True


def devolver_a_revision(db: Session, video_id: uuid.UUID, actor: Usuario, motivo: str) -> bool:
    """La muestra encontró un error: deja de verse mientras lo mira otra persona. Sin commit."""
    video = db.get(Video, video_id, with_for_update=True, populate_existing=True)
    if video is None or video.estado != EstadoVideo.PUBLICADO:
        return False
    _cambiar(video, EstadoVideo.EN_REVISION)
    video.publicado_en = video.decidido_en = video.decidido_por = None
    video.vence_en = comun.ahora() + timedelta(hours=int(comun.parametro(db, "soc_video_revision_horas")))
    historia = {"en": comun.ahora().isoformat(), "actor": _nombre_panel(actor), "texto": motivo, "interno": True}
    video.historial = [*video.historial, historia]
    auditoria.registrar(db, "video.aprobacion_deshecha", "video", video.codigo, actor, {"origen": "muestra"})
    eventos.publicar(db, "video.retirado", _datos_evento(video, origen="muestra"))
    return True


def _motivo_para_aprobar(db: Session, datos: dict[str, Any]) -> Any:
    """Elegir un motivo de la lista ya explica por qué se aprueba; solo «Otro» pide escribirlo."""
    codigo, detalle = datos.get("motivo_codigo"), (datos.get("motivo_detalle") or "").strip()
    if codigo != "otro" and len(detalle) <= catalogo_motivos.MAXIMO_DETALLE:
        for m in catalogo_motivos.listar(db, "aprobar_con_falla"):
            if m.codigo == codigo:
                return m
    return catalogo_motivos.validar(db, "aprobar_con_falla", codigo, detalle)


def aprobar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    _exigir_decidible(db, video, actor)
    _exigir_preparado(video)
    detalle = (datos.get("motivo_detalle") or "").strip()
    elegido = _motivo_para_aprobar(db, datos) if datos.get("motivo_codigo") else None
    explica = detalle if elegido is None or elegido.codigo == "otro" else f"{elegido.texto}. {detalle}"
    proveedores.obtener("revision_automatica").exigir_para_aprobar(db, "videos", str(video.id), actor, explica)
    rifa = db.get(Rifa, video.rifa_id, with_for_update=True)
    assert rifa is not None
    if rifa.estado != EstadoRifa.EN_VENTA:
        raise ErrorClover(
            "RIFA_NO_EN_VENTA",
            "Los videos solo se publican para rifas en venta. Este no puede salir en Descubrir.",
            409,
            detalles={"rifa_codigo": rifa.codigo, "estado": rifa.estado},
        )
    chequeos = calcular_chequeos(db, rifa, texto_completo(video), video.ancho, video.alto, video.duracion_segundos)
    fallan = [c for c in chequeos if c["estado"] == "no_cumple"]
    motivo = None
    if fallan and elegido is None:
        raise ErrorClover(
            "CONFIRMACION_REQUERIDA",
            f"El chequeo «{fallan[0]['titulo']}» no cumple. Para aprobar, elige un motivo.",
            422,
            detalles={"chequeos": [c["clave"] for c in fallan], "lista": "aprobar_con_falla"},
        )
    if elegido is not None:
        motivo = {
            "codigo": elegido.codigo,
            "texto": elegido.texto,
            "detalle": detalle,
            "chequeos": [c["clave"] for c in fallan],
        }
    elif detalle:  # explicó por qué aprueba lo que frenó la revisión automática
        motivo = {"codigo": None, "texto": None, "detalle": detalle, "chequeos": []}
    _cambiar(video, EstadoVideo.PUBLICADO)
    ahora = comun.ahora()
    video.chequeos = chequeos
    video.publicado_en = ahora
    video.decidido_por = actor.id
    video.decidido_en = ahora
    video.motivo_aprobacion = motivo
    video.responsable_id = None
    _historial(
        video, _nombre_panel(actor), "Aprobó y publicó el video" + (" con un chequeo que no cumple" if fallan else "")
    )
    auditoria.registrar(
        db,
        "video.aprobado",
        "video",
        video.codigo,
        actor,
        {"rifa": rifa.codigo, "con_hallazgo": bool(fallan), "motivo": motivo and motivo["codigo"]},
    )
    eventos.publicar(db, "video.publicado", _datos_evento(video, rifa.codigo))
    db.commit()
    segundos = int(comun.parametro(db, "soc_video_deshacer_segundos"))
    return {
        **detalle_admin(db, actor, video.codigo),
        "mensaje": "Video aprobado. Ya aparece en Descubrir. Queda en la bitácora.",
        "deshacer_hasta": comun.en_bogota(ahora + timedelta(seconds=segundos)),
    }


def deshacer_aprobacion(db: Session, actor: Usuario, codigo: str) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    segundos = int(comun.parametro(db, "soc_video_deshacer_segundos"))
    if (
        video.estado != EstadoVideo.PUBLICADO
        or video.decidido_por != actor.id
        or video.decidido_en is None
        or comun.ahora() - video.decidido_en > timedelta(seconds=segundos)
    ):
        raise Conflicto("DESHACER_VENCIDO", "Ya no se puede deshacer esta aprobación. Si hace falta, retira el video.")
    _cambiar(video, EstadoVideo.EN_REVISION)
    video.publicado_en = None
    video.decidido_por = None
    video.decidido_en = None
    video.motivo_aprobacion = None
    _historial(video, _nombre_panel(actor), "Deshizo la aprobación")
    auditoria.registrar(db, "video.aprobacion_deshecha", "video", video.codigo, actor, {})
    eventos.publicar(db, "video.retirado", _datos_evento(video, origen="deshacer"))
    db.commit()
    return {**detalle_admin(db, actor, video.codigo), "mensaje": "Deshicimos la aprobación. El video volvió a la cola."}


def rechazar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    _exigir_decidible(db, video, actor)
    codigos = [str(c).strip() for c in (datos.get("motivos") or []) if str(c).strip()]
    if not codigos:
        raise ErrorClover(
            "MOTIVO_REQUERIDO",
            "Elige al menos un motivo de la lista.",
            422,
            detalles={"lista": "rechazo_video", "campo": "motivos"},
        )
    nota = (
        comun.limpiar_texto(datos.get("nota_rifador"), "nota_rifador", 20, 500, codigo="NOTA_INVALIDA")
        if (datos.get("nota_rifador") or "").strip()
        else ""
    )
    if len(nota) < 20:
        raise ErrorClover(
            "MOTIVO_REQUERIDO",
            "Escribe la nota para el rifador con al menos 20 caracteres.",
            422,
            detalles={"campo": "nota_rifador", "minimo": 20},
        )
    validos = []
    for c in dict.fromkeys(codigos):
        validos.append(catalogo_motivos.validar(db, "rechazo_video", c, nota).codigo)
    interna = (datos.get("nota_interna") or "").strip()[:500] or None
    _cambiar(video, EstadoVideo.RECHAZADO)
    ahora = comun.ahora()
    video.decidido_por = actor.id
    video.decidido_en = ahora
    video.motivos_rechazo = validos
    video.nota_rifador = nota
    video.nota_interna = interna
    video.responsable_id = None
    _historial(video, _nombre_panel(actor), "Rechazó el video")
    rifa = db.get(Rifa, video.rifa_id)
    auditoria.registrar(db, "video.rechazado", "video", video.codigo, actor, {"motivos": validos})
    eventos.publicar(db, "video.rechazado", _datos_evento(video, rifa.codigo if rifa else None, motivos=validos))
    db.commit()
    rifador = tarjetas.rifadores(db, {video.rifador_id}).get(video.rifador_id, {})
    return {
        **detalle_admin(db, actor, video.codigo),
        "mensaje": f"Video rechazado. {rifador.get('nombre', 'El rifador')} ya ve el motivo. Queda en la bitácora.",
    }


def retirar_por_moderacion(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    video = video_por_codigo(db, codigo, bloquear=True)
    if video.estado != EstadoVideo.PUBLICADO:
        raise Conflicto("VIDEO_NO_RETIRABLE", "Solo se retira un video publicado.")
    m = catalogo_motivos.validar(db, "retiro_video", datos.get("motivo_codigo"), datos.get("motivo_detalle"))
    detalle = (datos.get("motivo_detalle") or "").strip()
    _retirar(db, video, OrigenRetiro.MODERACION, detalle or m.texto, actor, _nombre_panel(actor))
    db.commit()
    return {**detalle_admin(db, actor, video.codigo), "mensaje": "Retiramos el video. Queda en la bitácora."}


# ---- Territorio ---------------------------------------------------------------------------------------------

# El territorio es el lugar de venta de la rifa (`rifas/lugares.py`), con los nombres que ya usaba el panel.
ALCANCES = {
    "nacional": TipoLugar.PAIS,
    "departamental": TipoLugar.DEPARTAMENTO,
    "municipal": TipoLugar.MUNICIPIO,
}


def territorio(db: Session, rifa: Rifa) -> dict[str, Any]:
    lugar = lugares.bloque(db, rifa)
    codigos = lugar["codigos"]
    return {
        "rifa_codigo": rifa.codigo,
        "alcance": next(a for a, t in ALCANCES.items() if t == lugar["tipo"]),
        "departamentos": sorted({c[:2] for c in codigos}),
        "municipios": codigos if lugar["tipo"] == TipoLugar.MUNICIPIO else [],
        "fuente": rifa.lugar_fuente or "Lo que eligió el rifador al crear la rifa.",
        "lugar": lugar,
        "editable": rifa.publicada_en is None,
    }


def fijar_territorio(db: Session, actor: Usuario, rifa_codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Cambia dónde se vende la rifa mientras no se haya publicado (después: 409 LUGAR_CONGELADO)."""
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == rifa_codigo.strip().upper()).with_for_update())
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    alcance = str(datos.get("alcance") or "")
    if alcance not in ALCANCES:
        raise ErrorClover("TERRITORIO_INVALIDO", "Elige el alcance: nacional, departamental o municipal.", 422)
    codigos = datos.get("municipios" if alcance == "municipal" else "departamentos") or []
    fuente = (str(datos.get("fuente") or "").strip() or "Registrado en el panel")[:120]
    lugares.fijar(db, rifa, ALCANCES[alcance], codigos, fuente=fuente)
    auditoria.registrar(
        db,
        "rifa.territorio_fijado",
        "rifa",
        rifa.codigo,
        actor,
        {"alcance": alcance, "codigos": lugares.codigos_de(db, rifa.id)},
    )
    db.commit()
    return territorio(db, rifa)
