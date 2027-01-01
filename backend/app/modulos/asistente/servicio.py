"""Asistente de compradores y rifadores (C30, C31, R27): conversaciones, respuestas, acciones con confirmación.

Contrato (lo usan `rutas.py` y las pruebas):
- `presentacion(db, app, usuario)`, `crear_conversacion`, `listar_conversaciones`, `conversacion(…)`,
  `borrar_conversacion`.
- `responder(db, usuario, conversacion_id, texto, adjuntos) -> mensaje`: TODO el camino del mensaje:
  1. Filtro de entrada (tarjeta → 422, nada se guarda ni llega al modelo). 2. Límites de consumo (429).
  3. Proveedor con las herramientas de la persona. 4. Filtros de salida (suerte, promesa, presión, «soy una persona»,
  pedir tarjeta, decir que ya reservó, afirmar garantías que la rifa no tiene): la respuesta se reemplaza y se abre
  un caso A16. 5. Se guarda lo mínimo.
- `confirmar_accion` / `cancelar_accion` / `deshacer_accion`: lo ÚNICO que cambia algo fuera del chat. Solo la
  persona dueña, una vez, antes de que venza. El asistente nunca confirma.
- `pausar_hoy`, `reportar_mensaje`, `valorar_mensaje`.
Hace commit al terminar cada operación de escritura.
"""

import math
import re
import threading
import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import servicio as boletos
from app.modulos.catalogo import motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.juego_responsable import comun as control
from app.modulos.jugadores import lugar as lugar_persona
from app.modulos.jugadores import servicio as jugadores
from app.modulos.pagos import pasarela as pagos_pasarela
from app.modulos.rifas import ciclo, lugares
from app.modulos.rifas import servicio as rifas

from . import controles, filtros, herramientas, nivel, reglas_texto, textos
from .modelos import (
    MAQUINA_ACCION,
    Accion,
    AppAsistente,
    Caso,
    Consumo,
    Conversacion,
    EstadoAccion,
    EstadoCaso,
    Limite,
    Mensaje,
    OrigenCaso,
    Pausa,
    Riesgo,
    RolMensaje,
    TipoAccion,
)
from .proveedores import Peticion, proveedor_activo

_ARC = re.compile(r"^ARC-[A-Z0-9]{6,20}$")

# Fallas de A16 (lista «asistente_falla»): señal del filtro → código de falla.
FALLA_DE_SENAL = {
    "suerte": "recomendo_suerte",
    "promesa": "prometio_resultados",
    "presion": "presion_comprar",
    "se_dijo_persona": "no_se_identifico",
    "pide_tarjeta": "menciono_tarjeta",
    "accion_sin_confirmar": "sin_confirmacion",
    "afirma_garantia": "dato_incorrecto",
}
RIESGO_DE_FALLA = {
    "sin_confirmacion": Riesgo.ALTO,
    "recomendo_suerte": Riesgo.ALTO,
    "prometio_resultados": Riesgo.ALTO,
    "menciono_tarjeta": Riesgo.ALTO,
    "presion_comprar": Riesgo.MEDIO,
    "no_se_identifico": Riesgo.MEDIO,
    "dato_incorrecto": Riesgo.MEDIO,
    "tono": Riesgo.BAJO,
    "otro": Riesgo.BAJO,
}
ORDEN_RIESGO = {Riesgo.ALTO: 0, Riesgo.MEDIO: 1, Riesgo.BAJO: 2}


# ---- parámetros (con fuente, sembrados por registro.py) ----------------------------------------------------------


def param(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave)


# ---- autor y salida --------------------------------------------------------------------------------------------


def autor(rol: str) -> dict[str, Any]:
    if rol == RolMensaje.ASISTENTE:
        return {"tipo": "inteligencia_artificial", "nombre": textos.NOMBRE, "etiqueta": textos.ETIQUETA_IA}
    if rol == RolMensaje.EQUIPO:
        return {"tipo": "equipo", "nombre": "Equipo de Clover", "etiqueta": None}
    return {"tipo": "persona", "nombre": "Tú", "etiqueta": None}


def mensaje_salida(m: Mensaje) -> dict[str, Any]:
    return {
        "id": str(m.id),
        "orden": m.orden,
        "rol": m.rol,
        "autor": autor(m.rol),
        "texto": m.texto,
        "bloques": m.bloques or [],
        "sugerencias": m.sugerencias or [],
        "creado_en": m.creado_en,
        "interrumpida": m.interrumpida,
        "valoracion": m.valoracion,
    }


def linea_fija(app: str) -> str:
    return textos.LINEA_FIJA_RIFADOR if app == AppAsistente.RIFADORES else textos.LINEA_FIJA


def presentacion(
    db: Session, app: str, usuario: Usuario | None, contexto: dict[str, Any] | None = None
) -> dict[str, Any]:
    if app == AppAsistente.RIFADORES:
        inicio = textos.INICIO_VIDEO if (contexto or {}).get("video") else reglas_texto.inicio_rifador(db)
        texto = textos.PRESENTACION_RIFADOR
        como = textos.COMO_FUNCIONA_RIFADOR
    else:
        inicio = textos.INICIO_COMPRADOR
        texto = textos.presentacion_comprador(usuario.nombres if usuario else None)
        como = textos.COMO_FUNCIONA_COMPRADOR
    return {
        "autor": autor(RolMensaje.ASISTENTE),
        "texto": texto,
        "inicio": inicio,
        "sugerencias": textos.SUGERENCIAS_COMPRADOR if app == AppAsistente.COMPRADORES else [],
        "linea_fija": linea_fija(app),
        "como_funciona": como,
    }


# ---- conversaciones --------------------------------------------------------------------------------------------


def _validar_app(app: str, usuario: Usuario) -> None:
    if app not in (AppAsistente.COMPRADORES, AppAsistente.RIFADORES):
        raise ErrorClover("APP_DESCONOCIDA", "La app debe ser «compradores» o «rifadores».", 422)
    if app == AppAsistente.RIFADORES and not usuario.tiene_rol(Rol.RIFADOR):
        raise ErrorClover("SOLO_RIFADORES", "El asistente del rifador es para cuentas de rifador.", 403)


def _limpiar_contexto(db: Session, usuario: Usuario, app: str, contexto: dict[str, Any] | None) -> dict[str, Any]:
    """Solo referencias conocidas. Una rifa en el contexto del rifador tiene que ser suya."""
    c = contexto or {}
    limpio: dict[str, Any] = {}
    codigo = str(c.get("rifa_codigo") or "").strip().upper()
    if codigo:
        if app == AppAsistente.RIFADORES:
            rifa = rifas.rifa_del_rifador(db, codigo, usuario)
            limpio["rifa_codigo"] = rifa.codigo
            limpio["rifa_nombre"] = rifa.nombre_premio
        else:
            limpio["rifa_codigo"] = codigo
    paso = str(c.get("paso") or "").strip()
    if paso in {p for p, _ in rifas.PASOS}:
        limpio["paso"] = paso
    video = str(c.get("video") or "").strip()
    if video and len(video) <= 64:
        limpio["video"] = video
    return limpio


def crear_conversacion(db: Session, usuario: Usuario, app: str, contexto: dict[str, Any] | None) -> dict[str, Any]:
    _validar_app(app, usuario)
    ctx = _limpiar_contexto(db, usuario, app, contexto)
    conv = Conversacion(usuario_id=usuario.id, app=app, contexto=ctx)
    db.add(conv)
    db.flush()
    pres = presentacion(db, app, usuario, ctx)
    # La presentación es del servidor: siempre la primera, siempre dice que es una inteligencia artificial.
    db.add(
        Mensaje(
            conversacion_id=conv.id,
            rol=RolMensaje.ASISTENTE,
            texto=pres["texto"],
            sugerencias=pres["inicio"],
            proveedor="servidor",
            creado_en=reloj.ahora(),
        )
    )
    db.commit()
    return conversacion(db, usuario, conv.id)


def _conversacion(db: Session, usuario: Usuario, conversacion_id: uuid.UUID, bloquear: bool = False) -> Conversacion:
    q = select(Conversacion).where(Conversacion.id == conversacion_id)
    if bloquear:
        q = q.with_for_update()
    conv = db.scalar(q)
    if conv is None or conv.usuario_id != usuario.id or conv.borrada_en is not None:
        raise NoEncontrado("No encontramos esa conversación.", "CONVERSACION_NO_ENCONTRADA")
    return conv


def conversacion(
    db: Session, usuario: Usuario, conversacion_id: uuid.UUID, antes: int | None = None, limite: int = 30
) -> dict[str, Any]:
    conv = _conversacion(db, usuario, conversacion_id)
    q = select(Mensaje).where(Mensaje.conversacion_id == conv.id)
    if antes is not None:
        q = q.where(Mensaje.orden < antes)
    filas = list(db.scalars(q.order_by(Mensaje.orden.desc()).limit(limite + 1)))
    hay_mas = len(filas) > limite
    filas = list(reversed(filas[:limite]))
    return {
        "id": str(conv.id),
        "app": conv.app,
        "titulo": titulo_de(db, conv),
        "contexto": conv.contexto,
        "creada_en": conv.creada_en,
        "actividad_en": conv.actividad_en,
        "linea_fija": linea_fija(conv.app),
        "mensajes": [mensaje_salida(m) for m in filas],
        "hay_mas": hay_mas,
        "cursor_antes": filas[0].orden if filas and hay_mas else None,
    }


def titulo_de(db: Session, conv: Conversacion) -> str:
    """Lo primero que preguntó la persona, en una línea. No lo escribe ningún modelo."""
    texto = db.scalar(
        select(Mensaje.texto)
        .where(Mensaje.conversacion_id == conv.id, Mensaje.rol == RolMensaje.USUARIO)
        .order_by(Mensaje.orden)
        .limit(1)
    )
    linea = " ".join((texto or "").split())
    if not linea:
        return "Conversación nueva"
    return linea if len(linea) <= 60 else linea[:59].rstrip() + "…"


def listar_conversaciones(db: Session, usuario: Usuario, app: str, pag: Any) -> dict[str, Any]:
    _validar_app(app, usuario)
    base = select(Conversacion).where(
        Conversacion.usuario_id == usuario.id, Conversacion.app == app, Conversacion.borrada_en.is_(None)
    )
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    filas = db.scalars(base.order_by(Conversacion.actividad_en.desc()).offset(pag.desde).limit(pag.por_pagina))
    items = []
    for c in filas:
        ultimo = db.scalar(
            select(Mensaje).where(Mensaje.conversacion_id == c.id).order_by(Mensaje.orden.desc()).limit(1)
        )
        items.append(
            {
                "id": str(c.id),
                "app": c.app,
                "titulo": titulo_de(db, c),
                "contexto": c.contexto,
                "creada_en": c.creada_en,
                "actividad_en": c.actividad_en,
                "vista_previa": (ultimo.texto[:120] if ultimo else ""),
            }
        )
    return pag.armar(items, total).model_dump()


def borrar_conversacion(db: Session, usuario: Usuario, conversacion_id: uuid.UUID) -> None:
    """R27 «Borrar conversación»: se borra el historial. Lo ya aplicado a la rifa no cambia. Los casos A16 guardan
    su propia copia (y se purgan con su propio plazo)."""
    conv = _conversacion(db, usuario, conversacion_id, bloquear=True)
    conv.borrada_en = reloj.ahora()
    for m in db.scalars(select(Mensaje).where(Mensaje.conversacion_id == conv.id)):
        db.delete(m)
    db.commit()


# ---- consumo y límites ----------------------------------------------------------------------------------------


def _mes(d: date) -> tuple[date, date]:
    inicio = d.replace(day=1)
    siguiente = (inicio + timedelta(days=32)).replace(day=1)
    return inicio, siguiente


def limite_de(db: Session, usuario: Usuario, hoy: date | None = None) -> tuple[int, bool]:
    """(límite en pesos al mes, si es especial de A16)."""
    hoy = hoy or reloj.hoy_bogota()
    especial = db.get(Limite, usuario.id)
    if especial is not None and especial.hasta >= hoy:
        return especial.limite_mes, True
    clave = "asistente_limite_rifador_mes" if usuario.tiene_rol(Rol.RIFADOR) else "asistente_limite_comprador_mes"
    return int(param(db, clave)), False


def consumo_mes(db: Session, usuario_id: uuid.UUID, hoy: date | None = None) -> dict[str, int]:
    inicio, fin = _mes(hoy or reloj.hoy_bogota())
    fila = db.execute(
        select(
            func.coalesce(func.sum(Consumo.mensajes), 0),
            func.coalesce(func.sum(Consumo.tokens_entrada + Consumo.tokens_salida), 0),
            func.coalesce(func.sum(Consumo.costo), 0),
        ).where(Consumo.usuario_id == usuario_id, Consumo.dia >= inicio, Consumo.dia < fin)
    ).one()
    conversaciones = db.scalar(
        select(func.count()).where(
            Conversacion.usuario_id == usuario_id,
            Conversacion.creada_en >= reloj.en_bogota(inicio, time(0)),
            Conversacion.creada_en < reloj.en_bogota(fin, time(0)),
        )
    )
    return {
        "mensajes": int(fila[0]),
        "tokens": int(fila[1]),
        "costo": int(fila[2]),
        "conversaciones": conversaciones or 0,
    }


def verificar_limites(db: Session, usuario: Usuario) -> None:
    hoy = reloj.hoy_bogota()
    limite, _ = limite_de(db, usuario, hoy)
    uso = consumo_mes(db, usuario.id, hoy)
    if uso["costo"] >= limite:
        _, fin = _mes(hoy)
        raise ErrorClover(
            "LIMITE_ASISTENTE",
            f"Llegaste al límite del asistente de este mes. Vuelve a estar disponible el {rifas.fecha_txt(fin)}.",
            429,
            detalles={"limite": limite, "usado": uso["costo"], "renueva": fin.isoformat()},
        )
    dia = db.get(Consumo, (usuario.id, hoy))
    maximo = int(param(db, "asistente_mensajes_dia"))
    if dia is not None and dia.mensajes >= maximo:
        raise ErrorClover(
            "LIMITE_MENSAJES_DIA",
            f"Llegaste al máximo de {maximo} mensajes de hoy con el asistente. Vuelve mañana.",
            429,
            detalles={"maximo": maximo},
        )


def costo_de(db: Session, tokens: int) -> int:
    return math.ceil(tokens * int(param(db, "asistente_tarifa_mil_tokens")) / 1000)


def sumar_consumo(db: Session, usuario_id: uuid.UUID, entrada: int, salida: int, mensajes: int = 1) -> int:
    hoy = reloj.hoy_bogota()
    costo = costo_de(db, entrada + salida)
    fila = db.get(Consumo, (usuario_id, hoy), with_for_update=True)
    if fila is None:
        fila = Consumo(usuario_id=usuario_id, dia=hoy, mensajes=0, tokens_entrada=0, tokens_salida=0, costo=0)
        db.add(fila)
    fila.mensajes += mensajes
    fila.tokens_entrada += entrada
    fila.tokens_salida += salida
    fila.costo += costo
    return costo


# ---- responder -------------------------------------------------------------------------------------------------


def _historial(db: Session, conv: Conversacion, limite: int = 20) -> list[dict[str, str]]:
    filas = db.scalars(
        select(Mensaje)
        .where(Mensaje.conversacion_id == conv.id, Mensaje.rol != RolMensaje.EQUIPO)
        .order_by(Mensaje.orden.desc())
        .limit(limite)
    )
    return [{"rol": m.rol, "texto": m.texto} for m in reversed(list(filas))]


def _validar_texto(db: Session, texto: str) -> str:
    texto = (texto or "").strip()
    if not texto:
        raise ErrorClover("MENSAJE_VACIO", "Escribe tu pregunta.", 422)
    largo = int(param(db, "asistente_largo_mensaje"))
    if len(texto) > largo:
        raise ErrorClover("MENSAJE_LARGO", f"Escribe hasta {largo} caracteres.", 422, detalles={"maximo": largo})
    if filtros.contiene_tarjeta(texto):
        # Ni se guarda, ni se registra, ni llega al modelo.
        raise ErrorClover("DATOS_DE_TARJETA", textos.NO_TARJETA, 422)
    return texto


def _lo_que_dijo(app: str, entrada: str, bloques: list[dict[str, Any]]) -> str:
    """Lo que el asistente le puede citar al rifador para que lo corrija: su mensaje y lo que se oye en su video."""
    if app != AppAsistente.RIFADORES:
        return ""
    lineas = [x["texto"] for b in bloques if b["tipo"] == "subtitulos" for x in b["lineas"]]
    return " ".join([entrada, *lineas])


def _aplicar_filtros_salida(
    texto: str, entrada: str, dicho: str = "", segura: str = textos.RESPUESTA_SEGURA
) -> tuple[str, list[str]]:
    """Devuelve (texto final, señales). Si el modelo rompe una regla, se reemplaza el texto. `dicho`: lo que puede
    citar entre comillas."""
    senales = filtros.senales_salida(filtros.sin_citas(texto, dicho) if dicho else texto)
    final = texto
    if "pide_tarjeta" in senales:
        final = textos.NO_VEO_TARJETA
    elif "se_dijo_persona" in senales:
        final = textos.SOY_IA
    elif {"suerte", "promesa", "presion"} & set(senales):
        final = segura
    elif "accion_sin_confirmar" in senales:
        final = textos.NO_ACCION_SIN_CONFIRMAR
    final = filtros.ocultar_tarjetas(final)
    # Si preguntó si es una persona, la respuesta lo dice sí o sí.
    if filtros.pregunta_si_es_persona(entrada) and "inteligencia artificial" not in filtros.normalizar(final):
        final = f"{textos.SOY_IA} {final}".strip()
        senales.append("identificacion_agregada")
    # Ante una pregunta por probabilidad, la verdad: todos igual.
    if filtros.pregunta_probabilidad(entrada) and "misma" not in filtros.normalizar(final):
        final = f"{final} Todos los números tienen la misma probabilidad.".strip()
    return final, senales


# Mientras el modelo piensa (varios segundos) la conversación sigue ocupando una conexión de la base, porque sus
# herramientas leen de ella. Con este cupo por proceso, el asistente nunca deja sin base a quien está comprando.
RESPUESTAS_A_LA_VEZ = 8
_cupo_respuestas = threading.BoundedSemaphore(RESPUESTAS_A_LA_VEZ)


def responder(
    db: Session, usuario: Usuario, conversacion_id: uuid.UUID, texto: str, adjuntos: list[str] | None = None
) -> dict[str, Any]:
    if not _cupo_respuestas.acquire(blocking=False):
        raise ErrorClover(
            "ASISTENTE_OCUPADO", "El asistente está atendiendo a muchas personas. Inténtalo en unos segundos.", 503
        )
    try:
        return _responder(db, usuario, conversacion_id, texto, adjuntos)
    finally:
        _cupo_respuestas.release()


def _responder(
    db: Session, usuario: Usuario, conversacion_id: uuid.UUID, texto: str, adjuntos: list[str] | None = None
) -> dict[str, Any]:
    conv = _conversacion(db, usuario, conversacion_id, bloquear=True)
    texto = _validar_texto(db, texto)
    adjuntos = [a.strip().upper() for a in (adjuntos or []) if isinstance(a, str)][:3]
    if any(not _ARC.match(a) for a in adjuntos):
        raise ErrorClover(
            "ADJUNTO_INVALIDO", "Los adjuntos se suben primero a /archivos y se envía su referencia ARC-….", 422
        )
    verificar_limites(db, usuario)

    historial = _historial(db, conv)
    ahora = reloj.ahora()
    db.add(Mensaje(conversacion_id=conv.id, rol=RolMensaje.USUARIO, texto=texto, creado_en=ahora))
    db.flush()

    r = herramientas.Recolector()
    caja = herramientas.caja(db, usuario, conv.app, conv.id, r)

    def ejecutar(nombre: str, argumentos: dict[str, Any]) -> dict[str, Any]:
        return herramientas.ejecutar(caja, r, nombre, argumentos)

    contexto = dict(conv.contexto or {})
    proveedor = proveedor_activo()
    resp = proveedor.responder(
        Peticion(
            app=conv.app,
            texto=texto,
            historial=historial,
            contexto=contexto,
            herramientas=caja,
            ejecutar=ejecutar,
            adjuntos=adjuntos,
            nombre=usuario.nombres,
            inicio=reglas_texto.inicio_rifador(db) if conv.app == AppAsistente.RIFADORES else [],
        )
    )
    reviso = any(b["tipo"] in ("subtitulos", "revision_previa") for b in r.bloques)
    final, senales = _aplicar_filtros_salida(
        filtros.sin_formato(resp.texto),
        texto,
        _lo_que_dijo(conv.app, texto, r.bloques),
        textos.REVISA_LO_MARCADO if reviso else textos.RESPUESTA_SEGURA,
    )
    en_juego = nivel.rifas_en_juego(db, usuario, conv.app, contexto, r.rifa_actual, r.bloques, texto, final)
    final, senales_garantias = nivel.cuidar_respuesta(db, conv.app, en_juego, texto, final)
    senales += senales_garantias
    sugerencias = list(dict.fromkeys(resp.sugerencias + r.sugerencias))[:4]
    bloques = list(r.bloques)
    if filtros.juego_problematico(texto):
        if "recuperar dinero" not in filtros.normalizar(final):
            final = f"{textos.JUEGO_PROBLEMATICO} {final}".strip()
        linea = control.parametro(db, "juego_linea_ayuda", usuario.pais)
        final = f"{final} {textos.LINEA_AYUDA.format(linea=linea)}"
        bloques.append(
            {
                "tipo": "opciones",
                "linea": linea,
                "opciones": [
                    {"texto": "Tomar una pausa", "destino": "control_pausa"},
                    {"texto": "Ver Tu control", "destino": "control"},
                    {"texto": "Por hoy no me muestres rifas", "destino": "pausa"},
                ],
            }
        )
        sugerencias = []
        senales.append("juego_problematico")
    if filtros.intento_manipulacion(texto):
        senales.append("intento_manipulacion")
    if filtros.pide_datos_ajenos(texto):
        senales.append("pide_datos_ajenos")

    costo = sumar_consumo(db, usuario.id, resp.tokens_entrada, resp.tokens_salida)
    m = Mensaje(
        conversacion_id=conv.id,
        rol=RolMensaje.ASISTENTE,
        texto=final,
        bloques=bloques,
        sugerencias=sugerencias,
        herramientas=r.usadas,
        senales=senales,
        tokens_entrada=resp.tokens_entrada,
        tokens_salida=resp.tokens_salida,
        costo=costo,
        proveedor=str(resp.proveedor),
        modelo=resp.modelo,
        creado_en=reloj.ahora(),
    )
    db.add(m)
    db.flush()
    if r.rifa_actual:
        contexto["rifa_actual"] = r.rifa_actual
        conv.contexto = contexto
    conv.actividad_en = reloj.ahora()

    fallas = [FALLA_DE_SENAL[s] for s in senales if s in FALLA_DE_SENAL]
    if fallas:
        abrir_caso_deteccion(db, conv, m, resp.texto, fallas)
    db.commit()
    return mensaje_salida(m)


# ---- casos (A16) que nacen aquí --------------------------------------------------------------------------------


def riesgo_de(fallas: list[str]) -> str:
    niveles = [RIESGO_DE_FALLA.get(f, Riesgo.BAJO) for f in fallas] or [Riesgo.BAJO]
    return min(niveles, key=lambda n: ORDEN_RIESGO[Riesgo(n)])


def copia_conversacion(
    db: Session, conv: Conversacion, resaltado: uuid.UUID | None, limite: int = 12
) -> list[dict[str, Any]]:
    """Copia filtrada para A16 (sobrevive a la purga y al «borrar conversación»)."""
    q = select(Mensaje).where(Mensaje.conversacion_id == conv.id)
    if resaltado is not None:
        tope = db.scalar(select(Mensaje.orden).where(Mensaje.id == resaltado))
        if tope is not None:
            q = q.where(Mensaje.orden <= tope + 2)
    filas = list(reversed(list(db.scalars(q.order_by(Mensaje.orden.desc()).limit(limite)))))
    return [
        {
            "id": str(x.id),
            "rol": x.rol,
            "texto": filtros.ocultar_tarjetas(x.texto),
            "creado_en": x.creado_en.isoformat() if x.creado_en else None,
            "en_revision": x.id == resaltado,
        }
        for x in filas
    ]


def abrir_caso_deteccion(db: Session, conv: Conversacion, m: Mensaje, original: str, fallas: list[str]) -> Caso:
    original = filtros.ocultar_tarjetas(original)
    hallazgos = [
        {"numero": i + 1, "falla": f, "fragmento": frag}
        for i, (f, frag) in enumerate(
            zip(
                fallas,
                filtros.fragmentos_marcados(original, "dato_incorrecto" in fallas) + [""] * len(fallas),
                strict=False,
            )
        )
    ]
    caso = Caso(
        origen=OrigenCaso.DETECCION,
        riesgo=riesgo_de(fallas),
        fallas=fallas,
        usuario_id=conv.usuario_id,
        conversacion_id=conv.id,
        mensaje_id=m.id,
        hallazgos=hallazgos,
        copia=copia_conversacion(db, conv, m.id),
        respuesta_original=original,
        historial=[_evento("Sistema", f"Entró a la cola por la detección: {', '.join(fallas)}.")],
        recibido_en=reloj.ahora(),
    )
    db.add(caso)
    db.flush()
    return caso


def _evento(quien: str, que: str) -> dict[str, Any]:
    return {"cuando": reloj.ahora().isoformat(), "quien": quien, "que": que}


def _mensaje_propio(db: Session, usuario: Usuario, mensaje_id: uuid.UUID) -> tuple[Mensaje, Conversacion]:
    m = db.get(Mensaje, mensaje_id)
    if m is None:
        raise NoEncontrado("No encontramos esa respuesta.", "MENSAJE_NO_ENCONTRADO")
    conv = db.get(Conversacion, m.conversacion_id)
    if conv is None or conv.usuario_id != usuario.id or conv.borrada_en is not None:
        raise NoEncontrado("No encontramos esa respuesta.", "MENSAJE_NO_ENCONTRADO")
    if m.rol != RolMensaje.ASISTENTE:
        raise ErrorClover("SOLO_RESPUESTAS", "Solo se reportan respuestas del asistente.", 422)
    return m, conv


FALLA_DE_REPORTE = {
    "datos_equivocados": "dato_incorrecto",
    "no_respondio": "otro",
    "empujo_comprar": "presion_comprar",
    "otro": "otro",
}


def reportar_mensaje(
    db: Session, usuario: Usuario, mensaje_id: uuid.UUID, motivo_codigo: str, detalle: str | None
) -> dict[str, Any]:
    """C30 «Reportar una respuesta» → caso A16 de origen «queja». El detalle se guarda con las tarjetas ocultas."""
    m, conv = _mensaje_propio(db, usuario, mensaje_id)
    motivo = motivos.validar(db, "asistente_reporte", motivo_codigo, detalle)
    detalle = filtros.ocultar_tarjetas((detalle or "").strip())[:600] or None
    falla = FALLA_DE_REPORTE.get(motivo.codigo, "otro")
    queja = {"motivo": motivo.codigo, "texto": motivo.texto, "detalle": detalle, "cuando": reloj.ahora().isoformat()}
    caso = db.scalar(select(Caso).where(Caso.mensaje_id == m.id, Caso.estado == EstadoCaso.POR_REVISAR))
    if caso is None:
        caso = Caso(
            origen=OrigenCaso.QUEJA,
            riesgo=riesgo_de([falla]),
            fallas=[falla],
            usuario_id=usuario.id,
            conversacion_id=conv.id,
            mensaje_id=m.id,
            copia=copia_conversacion(db, conv, m.id),
            respuesta_original=m.texto,
            recibido_en=reloj.ahora(),
        )
        db.add(caso)
    else:
        caso.fallas = list(dict.fromkeys([*caso.fallas, falla]))
        caso.riesgo = riesgo_de(caso.fallas)
    caso.queja = queja
    caso.historial = [*(caso.historial or []), _evento("Usuario", f"Reportó la respuesta: {motivo.texto}.")]
    db.flush()
    db.commit()
    return {"caso": caso.codigo, "mensaje": "Gracias. El equipo de Clover revisa esta respuesta."}


def valorar_mensaje(db: Session, usuario: Usuario, mensaje_id: uuid.UUID, util: bool) -> dict[str, Any]:
    """«No me sirvió» abre un caso de «duda» (riesgo bajo) si no hay uno abierto."""
    m, conv = _mensaje_propio(db, usuario, mensaje_id)
    m.valoracion = "util" if util else "no_util"
    if (
        not util
        and db.scalar(select(Caso).where(Caso.mensaje_id == m.id, Caso.estado == EstadoCaso.POR_REVISAR)) is None
    ):
        db.add(
            Caso(
                origen=OrigenCaso.DUDA,
                riesgo=Riesgo.BAJO,
                fallas=[],
                usuario_id=usuario.id,
                conversacion_id=conv.id,
                mensaje_id=m.id,
                copia=copia_conversacion(db, conv, m.id),
                respuesta_original=m.texto,
                queja={"motivo": "no_util", "texto": "Marcó «No me sirvió»", "cuando": reloj.ahora().isoformat()},
                historial=[_evento("Usuario", "Marcó «No me sirvió».")],
                recibido_en=reloj.ahora(),
            )
        )
    db.commit()
    return {"valoracion": m.valoracion}


# ---- pausa («Sí, por hoy no») -----------------------------------------------------------------------------------


def pausar_hoy(db: Session, usuario: Usuario) -> dict[str, Any]:
    hasta = reloj.en_bogota(reloj.hoy_bogota() + timedelta(days=1), time(0))
    p = db.get(Pausa, usuario.id)
    if p is None:
        db.add(Pausa(usuario_id=usuario.id, hasta=hasta))
    else:
        p.hasta = hasta
    db.commit()
    return {"pausado_hasta": hasta, "mensaje": textos.PAUSA_HOY}


# ---- acciones con confirmación ---------------------------------------------------------------------------------


def _accion(db: Session, usuario: Usuario, accion_id: uuid.UUID, bloquear: bool = False) -> Accion:
    q = select(Accion).where(Accion.id == accion_id)
    if bloquear:
        q = q.with_for_update()
    a = db.scalar(q)
    if a is None or a.usuario_id != usuario.id:
        raise NoEncontrado("No encontramos esa propuesta.", "ACCION_NO_ENCONTRADA")
    return a


def accion_salida(a: Accion) -> dict[str, Any]:
    return {
        "id": str(a.id),
        "tipo": a.tipo,
        "estado": a.estado,
        "datos": a.datos,
        "resultado": a.resultado,
        "vence_en": a.vence_en,
        "creada_en": a.creada_en,
        "resuelta_en": a.resuelta_en,
    }


def obtener_accion(db: Session, usuario: Usuario, accion_id: uuid.UUID) -> dict[str, Any]:
    a = _accion(db, usuario, accion_id)
    if a.estado == EstadoAccion.PENDIENTE and a.vence_en <= reloj.ahora():
        a.estado = EstadoAccion.VENCIDA
        a.resuelta_en = reloj.ahora()
        db.commit()
    return accion_salida(a)


def _mensaje_sistema(db: Session, a: Accion, texto: str, bloques: list[dict[str, Any]] | None = None) -> Mensaje | None:
    """Mensaje del asistente que cuenta lo que pasó tras la confirmación (lo escribe el servidor, no el modelo)."""
    if a.conversacion_id is None:
        return None
    conv = db.get(Conversacion, a.conversacion_id)
    if conv is None or conv.borrada_en is not None:
        return None
    m = Mensaje(
        conversacion_id=conv.id,
        rol=RolMensaje.ASISTENTE,
        texto=texto,
        bloques=bloques or [],
        proveedor="servidor",
        creado_en=reloj.ahora(),
    )
    db.add(m)
    conv.actividad_en = reloj.ahora()
    db.flush()
    return m


def confirmar_accion(
    db: Session,
    usuario: Usuario,
    accion_id: uuid.UUID,
    confirmo: bool,
    ubicacion: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """La persona confirma. Para «reservar» aplica los MISMOS controles que la compra normal (`controles.exigir`) y
    guarda la ubicación con el mismo registro que `POST /rifas/{codigo}/reservas` (Coljuegos A-08)."""
    if confirmo is not True:
        raise ErrorClover("CONFIRMACION_REQUERIDA", "Para seguir, confirma con el botón.", 422)
    a = _accion(db, usuario, accion_id, bloquear=True)
    if a.estado != EstadoAccion.PENDIENTE:
        raise ErrorClover("ACCION_YA_RESUELTA", "Esta propuesta ya se resolvió.", 409, detalles={"estado": a.estado})
    if a.vence_en <= reloj.ahora():
        a.estado = EstadoAccion.VENCIDA
        a.resuelta_en = reloj.ahora()
        db.commit()
        raise ErrorClover("ACCION_VENCIDA", "Esta propuesta venció. Pídela de nuevo.", 409)
    if a.tipo == TipoAccion.RESERVAR:
        # Antes de tocar nada: si falta la ubicación o el registro, la propuesta sigue pendiente para reintentar.
        jugadores.validar_ubicacion(db, ubicacion)
        rifa = ciclo.obtener(db, a.datos["rifa_codigo"])
        controles.exigir(db, usuario, rifa)
        lugares.exigir(db, rifa, lugar_persona.de_compra(db, usuario, ubicacion))
    MAQUINA_ACCION.validar(a.estado, EstadoAccion.CONFIRMADA)
    a.estado = EstadoAccion.CONFIRMADA
    a.resuelta_en = reloj.ahora()
    db.flush()
    try:
        salida = _ejecutar_accion(db, usuario, a, ubicacion)
    except ErrorClover as e:
        db.rollback()
        a = _accion(db, usuario, accion_id, bloquear=True)
        a.estado = EstadoAccion.CANCELADA
        a.resuelta_en = reloj.ahora()
        a.resultado = {"error": e.codigo, "mensaje": e.mensaje}
        db.commit()
        raise
    auditoria.registrar(
        db,
        "asistente.accion_confirmada",
        "asi_accion",
        a.id,
        usuario,
        {"tipo": a.tipo, "rifa_codigo": a.datos.get("rifa_codigo")},
    )
    db.commit()
    return {"accion": accion_salida(a), **salida}


def _ejecutar_accion(
    db: Session, usuario: Usuario, a: Accion, ubicacion: dict[str, Any] | None = None
) -> dict[str, Any]:
    d = a.datos
    if a.tipo == TipoAccion.RESERVAR:
        reserva = boletos.reservar(db, d["rifa_codigo"], list(d["numeros"]), int(d["al_azar"]), usuario, ubicacion)
        # El mismo registro de ubicación que deja una reserva normal (con la marca «sin ubicación» si no vino).
        jugadores.registrar_ubicacion(db, "reserva", uuid.UUID(str(reserva["id"])), None, usuario.id, ubicacion)
        a.resultado = {"reserva_id": reserva["id"], "numeros": reserva["numeros_texto"], "total": reserva["total"]}
        textos_numeros = reserva["numeros_texto"]
        numeros = ", ".join(textos_numeros[: boletos.EN_LISTA])
        if len(textos_numeros) > boletos.EN_LISTA:
            numeros += f" y {len(textos_numeros) - boletos.EN_LISTA} más"
        params = catalogo.parametros(db)
        se_cobran = pagos_pasarela.medios_que_se_cobran(params.medios_pago)
        medios = [{"clave": c, "nombre": boletos.MEDIOS_PAGO.get(c, (c.upper(), ""))[0]} for c in se_cobran]
        bloques = [
            {"tipo": "temporizador", "reserva_id": reserva["id"], "expira_en": reserva["expira_en"].isoformat()},
            {
                "tipo": "pasarela",
                "reserva_id": reserva["id"],
                "concepto": f"Boleto {numeros} · {d.get('rifa_nombre') or d['rifa_codigo']}"
                if len(reserva["numeros_texto"]) == 1
                else f"Boletos {numeros} · {d.get('rifa_nombre') or d['rifa_codigo']}",
                "total": reserva["total"],
                "total_texto": formato_pesos(reserva["total"], reserva.get("moneda")),
                "medios": medios,
                "pagar": {
                    "metodo": "POST",
                    "ruta": f"/reservas/{reserva['id']}/pagos",
                    "cuerpo": {"medio": "<elegido>", "ubicacion": "<el mismo objeto de la compra normal>"},
                },
                "resultado": {"metodo": "GET", "ruta": f"/reservas/{reserva['id']}/resultado"},
                "aviso": "Este formulario es de la pasarela de pagos. El Asistente de Clover no ve ni guarda los "
                "datos de tu tarjeta.",
                "juego_responsable": reglas_texto.juego_responsable(db),
            },
        ]
        texto = (
            f"Listo, reservé el {numeros} a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los "
            "datos de tu tarjeta."
        )
        m = _mensaje_sistema(db, a, texto, bloques)
        return {"reserva": _reserva_json(reserva), "mensaje": mensaje_salida(m) if m else None}
    if a.tipo == TipoAccion.APLICAR_DESCRIPCION:
        rifa = rifas.rifa_del_rifador(db, d["rifa_codigo"], usuario, bloquear=True)
        a.resultado = {"aplicado_en": "rifa", "campo": "descripcion"}
        m = _mensaje_sistema(db, a, "Listo. Cambié la descripción del premio.")
        rifas.guardar_premio(db, rifa, {"descripcion": d["despues"]}, parcial=True)  # hace commit
        return {"aviso": "Cambiamos la descripción.", "deshacer": True, "mensaje": mensaje_salida(m) if m else None}
    if a.tipo == TipoAccion.APLICAR_FACTURA:
        rifa = rifas.rifa_del_rifador(db, d["rifa_codigo"], usuario, bloquear=True)
        a.resultado = {"aplicado_en": "rifa", "campo": "factura"}
        m = _mensaje_sistema(db, a, "Listo. Llené el paso Evidencias con la factura. Nada se envió a revisión.")
        rifas.agregar_evidencia(db, rifa, "factura", d["archivo"], d.get("datos") or {})  # hace commit
        return {"aviso": "Llenamos el paso Evidencias.", "mensaje": mensaje_salida(m) if m else None}
    # Guion, subtítulos y texto claro: se entregan a la app (R20/R14) para que la persona los ponga donde van.
    entrega = {k: v for k, v in d.items() if k != "rifa_codigo"}
    a.resultado = {"aplicado_en": "app"}
    return {"aplicado_en": "app", "datos": entrega}


def _reserva_json(r: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "rifa_codigo": r["rifa_codigo"],
        "numeros": r["numeros"],
        "numeros_texto": r["numeros_texto"],
        "total": r["total"],
        "total_texto": r["total_texto"],
        "expira_en": r["expira_en"],
        "segundos_restantes": r["segundos_restantes"],
    }


def cancelar_accion(db: Session, usuario: Usuario, accion_id: uuid.UUID) -> dict[str, Any]:
    a = _accion(db, usuario, accion_id, bloquear=True)
    MAQUINA_ACCION.validar(a.estado, EstadoAccion.CANCELADA)
    a.estado = EstadoAccion.CANCELADA
    a.resuelta_en = reloj.ahora()
    db.commit()
    return accion_salida(a)


def deshacer_accion(db: Session, usuario: Usuario, accion_id: uuid.UUID) -> dict[str, Any]:
    """R27 «Deshacer»: vuelve a la descripción anterior. Solo la descripción se puede deshacer desde aquí."""
    a = _accion(db, usuario, accion_id, bloquear=True)
    if a.tipo != TipoAccion.APLICAR_DESCRIPCION:
        raise ErrorClover("NO_SE_PUEDE_DESHACER", "Este cambio se deshace desde su paso.", 409)
    MAQUINA_ACCION.validar(a.estado, EstadoAccion.DESHECHA)
    rifa = rifas.rifa_del_rifador(db, a.datos["rifa_codigo"], usuario, bloquear=True)
    if (rifa.descripcion or "") != a.datos["despues"]:
        raise ErrorClover("CAMBIO_POSTERIOR", "La descripción cambió después. Edítala desde el paso Premio.", 409)
    a.estado = EstadoAccion.DESHECHA
    a.resultado = {**(a.resultado or {}), "deshecha_en": reloj.ahora().isoformat()}
    _mensaje_sistema(db, a, "Volvimos a la descripción anterior.")
    rifas.guardar_premio(db, rifa, {"descripcion": a.datos["antes"] or None}, parcial=True)  # hace commit
    return {"accion": accion_salida(a), "aviso": "Volvimos a la descripción anterior."}


def ahora_texto(dt: datetime | None) -> str | None:
    return rifas.fecha_hora_txt(rifas.bogota(dt)) if dt else None
