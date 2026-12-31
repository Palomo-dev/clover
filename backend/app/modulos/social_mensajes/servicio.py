"""Conversaciones y mensajes (C24, C25, R22, R23), el contrato con el asistente y el respaldo por consulta.

Contrato del módulo (lo usan grupos, canal, reportes, tiempo real y rutas):
    obtener(db, ident) -> Conversacion                              # uuid o «CV-000001»; 404
    acceso(db, conv, usuario) -> Acceso                             # 404 si no la puede leer
    razon_no_escribir(db, conv, usuario, acc) -> str | None
    abrir(db, usuario, usuario_id=None, rifa_codigo=None) -> Conversacion          # uno a uno, idempotente
    insertar_mensaje(db, conv, autor_id, tipo, texto, ...) -> Mensaje               # NO hace commit
    enviar(db, usuario, ident, texto, adjuntos, rifa_codigo, id_cliente) -> (Mensaje, nuevo)  # hace commit
    mensajes(db, usuario, ident, antes, despues, limite) -> dict
    marcar_leido / ajustes / bandeja / contador / novedades / revision
    salidas(db, mensajes, lector_id) -> list[dict]

Orden de los mensajes: `secuencia` global. Se inserta con un candado de transacción
(`pg_advisory_xact_lock(CANDADO_MENSAJES)`) que dura hasta el commit: el orden de la secuencia es el orden de
confirmación, así el cursor de reconexión (`despues`) nunca se salta un mensaje confirmado tarde.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import String, and_, cast, func, or_, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.archivos import servicio as archivos
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_mensajes import filtro, fotos, personas, reglas, sanciones, solicitudes, tarjetas, timbre
from app.modulos.social_mensajes.modelos import (
    Conversacion,
    EntradaGrupo,
    EstadoConversacion,
    EstadoMensaje,
    EstadoParticipante,
    EstadoSolicitud,
    Mensaje,
    Participante,
    RolParticipante,
    TipoConversacion,
    TipoMensaje,
)

CANDADO_MENSAJES = 7_101_402  # llave de pg_advisory_xact_lock para insertar mensajes en orden
PROPOSITO_ADJUNTO = "adjunto_mensaje"
LIMITE_PAGINA = 50

_NO_ENCONTRADA = "No encontramos esa conversación."


def relaciones() -> Any:
    return proveedores.obtener("relaciones")


def crear_o_leer[T](db: Session, fila: T, leer: Callable[[], T | None]) -> tuple[T, bool]:
    """Inserta `fila`; si otra petición la creó al mismo tiempo, devuelve la de esa petición. No hace commit.

    La unicidad la decide la base. El SAVEPOINT deja la transacción sana cuando el índice único rechaza la fila."""
    try:
        with db.begin_nested():
            db.add(fila)
            db.flush()
        return fila, True
    except IntegrityError:
        otra = leer()
        if otra is None:
            raise
        return otra, False


def clave_par(a: uuid.UUID, b: uuid.UUID) -> str:
    x, y = sorted([str(a), str(b)])
    return f"{x}:{y}"


# ---- Lectura y permisos ---------------------------------------------------------------------------------------


def obtener(db: Session, ident: str | uuid.UUID, bloquear: bool = False) -> Conversacion:
    try:
        filtro_id = Conversacion.id == uuid.UUID(str(ident))
    except ValueError:
        filtro_id = Conversacion.codigo == str(ident).strip().upper()
    q = select(Conversacion).where(filtro_id)
    if bloquear:
        q = q.with_for_update()
    conv = db.scalar(q)
    if conv is None:
        raise NoEncontrado(_NO_ENCONTRADA, "CONVERSACION_NO_ENCONTRADA")
    return conv


@dataclass
class Acceso:
    participante: Participante | None
    es_rifador_canal: bool = False  # dueño de la rifa del canal: el único que publica
    hasta_secuencia: int | None = None  # ex miembro de un grupo: ve hasta cuando salió

    @property
    def activo(self) -> bool:
        return self.es_rifador_canal or (
            self.participante is not None and self.participante.estado == EstadoParticipante.ACTIVO
        )


def _participante(db: Session, conv_id: uuid.UUID, usuario_id: uuid.UUID) -> Participante | None:
    return db.get(Participante, (conv_id, usuario_id))


def acceso(db: Session, conv: Conversacion, usuario: Usuario) -> Acceso:
    """Quién puede leer una conversación. Todo lo demás es 404 (no revela que existe)."""
    sanciones.exigir_no_expulsado(db, usuario)
    part = _participante(db, conv.id, usuario.id)
    if conv.tipo == TipoConversacion.CANAL:
        rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
        if rifa is not None and rifa.rifador_id == usuario.id:
            return Acceso(part, es_rifador_canal=True)
        if rifa is not None and tarjetas.es_comprador(db, rifa.id, usuario.id):
            return Acceso(part)
        raise NoEncontrado(_NO_ENCONTRADA, "CONVERSACION_NO_ENCONTRADA")
    if part is None:
        raise NoEncontrado(_NO_ENCONTRADA, "CONVERSACION_NO_ENCONTRADA")
    if part.estado == EstadoParticipante.ACTIVO:
        return Acceso(part)
    if conv.tipo == TipoConversacion.GRUPO and part.estado in (EstadoParticipante.SALIO, EstadoParticipante.QUITADO):
        hasta = db.scalar(
            select(func.max(Mensaje.secuencia)).where(
                Mensaje.conversacion_id == conv.id, Mensaje.creado_en <= (part.salio_en or reloj.ahora())
            )
        )
        return Acceso(part, hasta_secuencia=int(hasta or 0))
    raise NoEncontrado(_NO_ENCONTRADA, "CONVERSACION_NO_ENCONTRADA")


def _otro(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> Participante | None:
    return db.scalar(
        select(Participante).where(Participante.conversacion_id == conv.id, Participante.usuario_id != usuario_id)
    )


def contraparte(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> uuid.UUID | None:
    """La otra persona de un uno a uno."""
    otro = _otro(db, conv, usuario_id)
    return otro.usuario_id if otro else None


def _mensajes_de(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> int:
    return (
        db.scalar(select(func.count()).where(Mensaje.conversacion_id == conv.id, Mensaje.autor_id == usuario_id)) or 0
    )


def razon_no_escribir(db: Session, conv: Conversacion, usuario: Usuario, acc: Acceso) -> str | None:
    """Por qué no puede escribir (C25 «Bloqueado», «No puedes enviar…»; C26 «En revisión»…), o None."""
    if conv.tipo == TipoConversacion.CANAL:
        rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
        if rifa is None or rifa.estado in tarjetas.ESTADOS_CANAL_CERRADO or conv.estado == EstadoConversacion.CERRADA:
            return "canal_cerrado"
        if not acc.es_rifador_canal:
            return "canal_solo_lectura"
    elif not acc.activo:
        return "ya_no_eres_miembro"
    if conv.estado == EstadoConversacion.EN_REVISION:
        return "grupo_en_revision"
    if conv.estado == EstadoConversacion.CERRADA:
        return "cerrada"
    ef = sanciones.efecto(db, usuario.id)
    if ef is not None and ef.impide_escribir:
        return "expulsado" if ef.expulsado else "suspendido"
    # Antes que el bloqueo: quien mandó la solicitud no se entera de si la rechazaron o lo bloquearon.
    if solicitudes.sin_aceptar(conv, usuario.id) and _mensajes_de(db, conv, usuario.id) >= int(
        reglas.parametro(db, "solicitud_mensajes_maximo")
    ):
        return "solicitud_pendiente"
    if conv.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR):
        otro = _otro(db, conv, usuario.id)
        if otro is None or relaciones().esta_bloqueado(db, usuario.id, otro.usuario_id):
            return "no_disponible"
        if sanciones.expulsados(db, {otro.usuario_id}):
            return "no_disponible"
    return None


_ERRORES_RAZON = {
    "canal_solo_lectura": ("CANAL_SOLO_LECTURA", "Este canal es de solo lectura: solo publica el rifador.", 403),
    "canal_cerrado": ("CANAL_CERRADO", "Este canal está cerrado. Puedes seguir leyéndolo.", 409),
    "ya_no_eres_miembro": ("YA_NO_ERES_MIEMBRO", "Ya no eres parte de este grupo.", 403),
    "grupo_en_revision": (
        "GRUPO_EN_REVISION",
        "Este grupo está en revisión. Por ahora no se pueden enviar mensajes.",
        409,
    ),
    "cerrada": ("CONVERSACION_CERRADA", "Esta conversación está cerrada.", 409),
    "no_disponible": ("NO_PUEDES_ESCRIBIR", "No puedes enviar mensajes en esta conversación.", 403),
}


def exigir_escribir(db: Session, conv: Conversacion, usuario: Usuario, acc: Acceso) -> None:
    razon = razon_no_escribir(db, conv, usuario, acc)
    if razon is None:
        return
    if razon in ("suspendido", "expulsado"):
        sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if razon == "no_disponible":
        db.rollback()
        sanciones.registrar_intento(db, usuario.id, "bloqueado_por_relacion", conv.id)
        db.commit()
    if razon == "solicitud_pendiente":
        raise ErrorClover(
            "SOLICITUD_PENDIENTE",
            "Le llegó como solicitud. Podrás seguir escribiendo cuando la acepte.",
            409,
            detalles={"razon": razon},
        )
    codigo, mensaje, estado = _ERRORES_RAZON[razon]
    raise ErrorClover(codigo, mensaje, estado, detalles={"razon": razon})


# ---- Abrir un uno a uno ---------------------------------------------------------------------------------------


def _mayor_de_edad(u: Usuario) -> bool:
    return u.mayor_de_edad_declarado_en is not None


def abrir(
    db: Session, usuario: Usuario, usuario_id: str | None = None, rifa_codigo: str | None = None
) -> tuple[Conversacion, bool]:
    """Abre (o devuelve) el chat uno a uno. Con `rifa_codigo` la contraparte es su rifador y la rifa queda a la
    vista. Devuelve (conversación, creada)."""
    sanciones.exigir_no_expulsado(db, usuario)
    rifa = None
    if rifa_codigo:
        rifa = tarjetas.rifa_por_codigo(db, rifa_codigo)
        if rifa is None or rifa.estado not in tarjetas.ESTADOS_PUBLICOS:
            raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    if usuario_id:
        otro = personas.buscar_usuario(db, usuario_id)
    elif rifa is not None:
        otro = db.get(Usuario, rifa.rifador_id)
    else:
        raise ErrorClover("DESTINO_REQUERIDO", "Dinos con quién quieres hablar.", 422)
    if otro is None or not otro.activo or otro.eliminado_en is not None or personas.es_del_panel_solamente(db, otro.id):
        raise NoEncontrado("No encontramos a esa persona.", "USUARIO_NO_ENCONTRADO")
    if otro.id == usuario.id:
        raise ErrorClover("CONVERSACION_CONSIGO", "No puedes escribirte a ti mismo.", 422)
    if rifa is not None and rifa.rifador_id not in (otro.id, usuario.id):
        raise ErrorClover("RIFA_DE_OTRO", "Esa rifa no es de la persona con la que quieres hablar.", 422)

    yo_rifador = personas.es_rifador(db, usuario.id)
    otro_rifador = personas.es_rifador(db, otro.id)
    if yo_rifador and otro_rifador:
        raise SinPermiso("Los chats son entre compradores, o entre un comprador y un rifador.")
    tipo = TipoConversacion.RIFADOR if (yo_rifador or otro_rifador) else TipoConversacion.DIRECTA

    clave = clave_par(usuario.id, otro.id)
    conv = db.scalar(select(Conversacion).where(Conversacion.clave_par == clave))
    if conv is not None:
        if rifa is not None and conv.rifa_id != rifa.id:
            conv.rifa_id = rifa.id
            db.commit()
        return conv, False

    # Conversación nueva: reglas para empezar a escribirle a alguien.
    sanciones.exigir_puede_escribir(db, usuario)
    if not _mayor_de_edad(usuario):
        raise ErrorClover(
            "MAYOR_DE_EDAD_REQUERIDO", "Para escribir en Clover confirma primero que eres mayor de edad.", 403
        )
    rel = relaciones()
    como = "no" if rel.esta_bloqueado(db, usuario.id, otro.id) else rel.como_escribir(db, usuario.id, otro.id)
    if como == "no":
        raise ErrorClover("NO_PUEDES_ESCRIBIR", "No puedes escribirle a esta persona.", 403)
    if sanciones.expulsados(db, {otro.id}):
        raise NoEncontrado("No encontramos a esa persona.", "USUARIO_NO_ENCONTRADO")
    if yo_rifador:
        # Un rifador no escribe en frío: solo a quien compró en sus rifas (para coordinar la entrega o responder).
        compro = db.scalar(
            select(func.count())
            .select_from(Rifa)
            .where(Rifa.rifador_id == usuario.id, Rifa.id.in_(tarjetas.rifas_compradas(db, otro.id) or [uuid.uuid4()]))
        )
        if not compro:
            raise ErrorClover(
                "RIFADOR_NO_INICIA",
                "Solo puedes escribirle a quien compró en tus rifas. Si te escribe, le puedes responder.",
                403,
            )
    if rifa is None and tipo == TipoConversacion.RIFADOR:
        rifador_id = usuario.id if yo_rifador else otro.id
        rifa = db.scalar(
            select(Rifa)
            .where(Rifa.rifador_id == rifador_id, Rifa.estado.in_(tarjetas.ESTADOS_PUBLICOS))
            .order_by(Rifa.publicada_en.desc().nulls_last())
            .limit(1)
        )
    if como == "solicitud":
        solicitudes.exigir_cupo(db, usuario)
    ahora = reloj.ahora()
    conv = Conversacion(
        tipo=tipo,
        clave_par=clave,
        rifa_id=rifa.id if rifa else None,
        creado_por=usuario.id,
        estado=EstadoConversacion.ACTIVA,
        solicitud=EstadoSolicitud.PENDIENTE if como == "solicitud" else None,
        solicitud_de=usuario.id if como == "solicitud" else None,
        creada_en=ahora,
    )
    conv, nueva = crear_o_leer(db, conv, lambda: db.scalar(select(Conversacion).where(Conversacion.clave_par == clave)))
    if not nueva:  # los dos tocaron «Escribir» a la vez: es el mismo chat
        db.commit()
        return conv, False
    for uid, es_rifador in ((usuario.id, yo_rifador), (otro.id, otro_rifador)):
        db.add(
            Participante(
                conversacion_id=conv.id,
                usuario_id=uid,
                rol=RolParticipante.RIFADOR if es_rifador else RolParticipante.MIEMBRO,
                estado=EstadoParticipante.ACTIVO,
                unido_en=ahora,
            )
        )
    db.commit()
    db.refresh(conv)
    return conv, True


# ---- Insertar y enviar ------------------------------------------------------------------------------------------


def insertar_mensaje(
    db: Session,
    conv: Conversacion,
    autor_id: uuid.UUID | None,
    tipo: str,
    texto_visible: str,
    *,
    fragmentos: list[dict[str, Any]] | None = None,
    original: str | None = None,
    adjuntos: list[str] | None = None,
    rifa_id: uuid.UUID | None = None,
    titulo: str | None = None,
    etiqueta: str | None = None,
    en_nombre_de: uuid.UUID | None = None,
    datos: dict[str, Any] | None = None,
    id_cliente: str | None = None,
) -> Mensaje:
    """Inserta en orden (candado hasta el commit), actualiza la conversación y lo deja leído para su autor.
    No hace commit: quien llama confirma (y después toca el timbre)."""
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": CANDADO_MENSAJES})
    ahora = reloj.ahora()
    m = Mensaje(
        conversacion_id=conv.id,
        autor_id=autor_id,
        tipo=tipo,
        texto=texto_visible,
        fragmentos=fragmentos or [],
        original=original,
        adjuntos=adjuntos or [],
        rifa_id=rifa_id,
        titulo=titulo,
        etiqueta=etiqueta,
        en_nombre_de=en_nombre_de,
        datos=datos or {},
        estado=EstadoMensaje.VISIBLE,
        id_cliente=id_cliente,
        creado_en=ahora,
    )
    db.add(m)
    db.flush()
    db.execute(
        update(Conversacion)
        .where(Conversacion.id == conv.id)
        .values(ultima_secuencia=m.secuencia, ultimo_mensaje_en=ahora)
    )
    # Un mensaje nuevo saca la conversación de «Archivados» para los demás.
    db.execute(
        update(Participante)
        .where(Participante.conversacion_id == conv.id, Participante.archivada.is_(True))
        .values(archivada=False)
    )
    if autor_id is not None:
        db.execute(
            update(Participante)
            .where(Participante.conversacion_id == conv.id, Participante.usuario_id == autor_id)
            .values(leido_hasta=m.secuencia, marcada_no_leida=False)
        )
    return m


def _exigir_limites(db: Session, usuario: Usuario, texto_largo: int, adjuntos: list[str]) -> None:
    maximo = int(reglas.parametro(db, "mensaje_largo_maximo"))
    if texto_largo > maximo:
        raise ErrorClover(
            "MENSAJE_MUY_LARGO", f"El mensaje puede tener hasta {maximo} caracteres.", 422, detalles={"maximo": maximo}
        )
    max_adj = int(reglas.parametro(db, "mensaje_adjuntos_maximo"))
    if len(adjuntos) > max_adj:
        raise ErrorClover(
            "DEMASIADOS_ADJUNTOS",
            f"Puedes enviar hasta {max_adj} fotos por mensaje.",
            422,
            detalles={"maximo": max_adj},
        )
    ahora = reloj.ahora()
    propios = and_(Mensaje.autor_id == usuario.id, Mensaje.tipo != TipoMensaje.AUTOMATICO)
    en_minuto = db.scalar(select(func.count()).where(propios, Mensaje.creado_en > ahora - timedelta(minutes=1)))
    por_minuto = int(reglas.parametro(db, "mensajes_por_minuto"))
    if (en_minuto or 0) >= por_minuto:
        raise ErrorClover(
            "DEMASIADOS_MENSAJES",
            "Enviaste muchos mensajes seguidos. Espera un minuto y vuelve a intentarlo.",
            429,
            detalles={"limite": por_minuto, "ventana": "minuto"},
        )
    inicio_dia = reloj.en_bogota(reloj.hoy_bogota(), datetime.min.time())
    en_dia = db.scalar(select(func.count()).where(propios, Mensaje.creado_en >= inicio_dia))
    por_dia = int(reglas.parametro(db, "mensajes_por_dia"))
    if (en_dia or 0) >= por_dia:
        raise ErrorClover(
            "DEMASIADOS_MENSAJES",
            "Llegaste al límite de mensajes de hoy. Mañana puedes seguir escribiendo.",
            429,
            detalles={"limite": por_dia, "ventana": "dia"},
        )


def _fragmentos(res: filtro.Resultado) -> list[dict[str, Any]]:
    return [{"tipo": f.tipo, "inicio": f.inicio, "fin": f.fin, "etiqueta": f.etiqueta} for f in res.fragmentos]


def _publicar_filtrado(
    db: Session, conv: Conversacion, autor_id: uuid.UUID, m: Mensaje | None, tipos: list[str]
) -> None:
    for t in tipos:
        sanciones.registrar_intento(db, autor_id, t, conv.id, m.id if m else None)
    rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
    receptor = None
    if conv.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR):
        otro = _otro(db, conv, autor_id)
        receptor = str(otro.usuario_id) if otro else None
    eventos.publicar(
        db,
        "mensaje.filtrado",
        {
            "mensaje_id": str(m.id) if m else None,
            "conversacion_id": str(conv.id),
            "tipo_conversacion": conv.tipo,
            "autor_id": str(autor_id),
            "receptor_id": receptor,
            "tipos": tipos,
            "rifa_codigo": rifa.codigo if rifa else None,
            "rifa_id": str(rifa.id) if rifa else None,
            "rifador_id": str(rifa.rifador_id) if rifa else None,
        },
    )


def destinatarios(db: Session, conv: Conversacion, excepto: uuid.UUID | None) -> list[uuid.UUID]:
    if conv.tipo == TipoConversacion.CANAL:
        return []  # el canal llega a todos los compradores de la rifa; el evento lleva la rifa
    return [
        uid
        for uid in db.scalars(
            select(Participante.usuario_id).where(
                Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
            )
        )
        if uid != excepto
    ]


def publicar_recibido(db: Session, conv: Conversacion, m: Mensaje) -> None:
    rifa = db.get(Rifa, conv.rifa_id) if conv.rifa_id else None
    eventos.publicar(
        db,
        "mensaje.recibido",
        {
            "mensaje_id": str(m.id),
            "secuencia": m.secuencia,
            "conversacion_id": str(conv.id),
            "conversacion_codigo": conv.codigo,
            "tipo_conversacion": conv.tipo,
            "tipo_mensaje": m.tipo,
            "autor_id": str(m.autor_id) if m.autor_id else None,
            "destinatarios": [str(u) for u in destinatarios(db, conv, m.autor_id)],
            "rifa_codigo": rifa.codigo if rifa else None,
            "rifador_id": str(rifa.rifador_id) if rifa else None,
            "es_automatico": m.tipo == TipoMensaje.AUTOMATICO,
            "hubo_filtro": bool(m.fragmentos),
        },
    )


def _validar_adjuntos(db: Session, usuario: Usuario, adjuntos: list[str]) -> list[str]:
    limpios: list[str] = []
    for ref in adjuntos:
        ref = (ref or "").strip()
        if not ref.startswith(archivos.PREFIJO_REFERENCIA):
            raise ErrorClover("ARCHIVO_INVALIDO", "Sube la foto antes de enviarla.", 422, detalles={"referencia": ref})
        archivos.validar_referencia(db, ref, usuario.id, {PROPOSITO_ADJUNTO})
        if ref not in limpios:
            limpios.append(ref)
    return limpios


def enviar(
    db: Session,
    usuario: Usuario,
    ident: str,
    texto_crudo: str | None,
    adjuntos: list[str] | None = None,
    rifa_codigo: str | None = None,
    id_cliente: str | None = None,
) -> tuple[Mensaje, bool]:
    conv = obtener(db, ident)
    acc = acceso(db, conv, usuario)
    if conv.tipo == TipoConversacion.CANAL:
        if not acc.es_rifador_canal:
            exigir_escribir(db, conv, usuario, acc)
        from app.modulos.social_mensajes import canal

        rifa = db.get(Rifa, conv.rifa_id)
        if len(adjuntos or []) > 1:
            raise ErrorClover("DEMASIADOS_ADJUNTOS", "Una novedad lleva una foto.", 422, detalles={"maximo": 1})
        foto = adjuntos[0] if adjuntos else None
        return canal.publicar_novedad(db, usuario, rifa.codigo, texto_crudo, None, foto, id_cliente), True
    id_cliente = (id_cliente or "").strip()[:64] or None
    if id_cliente:
        ya = db.scalar(select(Mensaje).where(Mensaje.autor_id == usuario.id, Mensaje.id_cliente == id_cliente))
        if ya is not None:
            if ya.conversacion_id != conv.id:
                raise Conflicto("ID_CLIENTE_REPETIDO", "Ese identificador ya se usó en otra conversación.")
            return ya, False
    exigir_escribir(db, conv, usuario, acc)
    if solicitudes.sin_aceptar(conv, usuario.id) and not _mensajes_de(db, conv, usuario.id):
        # El chat se abrió antes: vale lo que la otra persona tenga elegido ahora, al mandar el primer mensaje.
        solicitudes.al_primer_mensaje(db, conv, relaciones().como_escribir(db, usuario.id, solicitudes.otra(db, conv)))
    es_solicitud = solicitudes.sin_aceptar(conv, usuario.id)
    if es_solicitud and adjuntos:
        raise ErrorClover(
            "SOLICITUD_SIN_FOTOS", "Podrás enviar fotos cuando acepte tu solicitud. Por ahora, escríbele.", 422
        )
    texto_crudo = (texto_crudo or "").strip()
    adjuntos = adjuntos or []
    rifa = None
    if rifa_codigo:
        rifa = tarjetas.rifa_por_codigo(db, rifa_codigo)
        if rifa is None or rifa.estado not in tarjetas.ESTADOS_PUBLICOS:
            raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    if not texto_crudo and not adjuntos and rifa is None:
        raise ErrorClover("MENSAJE_VACIO", "Escribe un mensaje antes de enviarlo.", 422)
    # El candado de inserción se toma ANTES de contar: envíos simultáneos de la misma persona no se saltan el límite.
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": CANDADO_MENSAJES})
    if id_cliente:  # el mismo envío pudo entrar mientras se esperaba el candado
        ya = db.scalar(select(Mensaje).where(Mensaje.autor_id == usuario.id, Mensaje.id_cliente == id_cliente))
        if ya is not None and ya.conversacion_id == conv.id:
            return ya, False
    if es_solicitud:
        exigir_escribir(db, conv, usuario, acc)  # otra vez con el candado: dos envíos a la vez no pasan los dos
    _exigir_limites(db, usuario, len(texto_crudo), adjuntos)
    adjuntos = _validar_adjuntos(db, usuario, adjuntos)
    res = filtro.filtrar(texto_crudo)
    tipo = TipoMensaje.RIFA if rifa is not None else TipoMensaje.TEXTO
    m = insertar_mensaje(
        db,
        conv,
        usuario.id,
        tipo,
        res.texto,
        fragmentos=_fragmentos(res),
        original=texto_crudo if res.hubo_filtro else None,
        adjuntos=adjuntos,
        rifa_id=rifa.id if rifa else None,
        id_cliente=id_cliente,
    )
    if fotos.pide_revision(conv):
        for ref in adjuntos:
            fotos.enviar_a_revision(db, conv, usuario.id, ref, m)
    if res.hubo_filtro:
        _publicar_filtrado(db, conv, usuario.id, m, res.tipos)
    if es_solicitud:
        # Sin `mensaje.recibido`: no suena como un mensaje, no entra al tiempo real ni la contesta el asistente.
        solicitudes.publicar_recibida(db, conv, m)
    else:
        if solicitudes.por_responder(conv, usuario.id):
            solicitudes.marcar_aceptada(db, conv)  # contestar es aceptar
        publicar_recibido(db, conv, m)
    db.commit()
    timbre.tocar()
    return m, True


def revision(texto_crudo: str | None) -> dict[str, Any]:
    """C25/R23: qué ocultaría el filtro antes de enviar. No guarda nada."""
    res = filtro.filtrar((texto_crudo or "").strip())
    return {
        "ocultaria": res.hubo_filtro,
        "tipos": res.tipos,
        "avisos": [{"tipo": t, "texto": reglas.AVISOS_REVISION[t]} for t in res.tipos],
        "texto_resultante": res.texto,
    }


# ---- Salida de un mensaje -------------------------------------------------------------------------------------


def _vista_previa(
    m: Mensaje | None, lector_id: uuid.UUID, nombres: dict[uuid.UUID, personas.Persona], grupo: bool
) -> str:
    if m is None:
        return ""
    if m.estado != EstadoMensaje.VISIBLE:
        return reglas.TEXTO_OCULTO_MODERACION
    if m.tipo == TipoMensaje.AUTOMATICO:
        return f"Respuesta automática: {m.texto}"
    cuerpo = m.texto
    if not cuerpo and m.tipo == TipoMensaje.RIFA:
        cuerpo = "Compartiste una rifa" if m.autor_id == lector_id else "Compartió una rifa"
    elif not cuerpo and m.adjuntos:
        cuerpo = "Foto"
    if m.tipo in (TipoMensaje.SISTEMA, TipoMensaje.DATO_CLOVER, TipoMensaje.NOVEDAD):
        if m.tipo == TipoMensaje.NOVEDAD and m.autor_id == lector_id:
            return f"Tú: {cuerpo}"
        return cuerpo
    if m.autor_id == lector_id:
        return f"Tú: {cuerpo}"
    if grupo and m.autor_id in nombres:
        return f"{nombres[m.autor_id].nombre}: {cuerpo}"
    return cuerpo


def salidas(
    db: Session,
    lista: list[Mensaje],
    lector_id: uuid.UUID,
    *,
    visto_hasta: int | None = None,
    con_lecturas: bool = False,
    conv: Conversacion | None = None,
) -> list[dict[str, Any]]:
    autores = {m.autor_id for m in lista} | {m.en_nombre_de for m in lista}
    nombres = personas.personas(db, autores)
    fuera = sanciones.expulsados(db, {a for a in autores if a})
    rifas = tarjetas.tarjetas(db, {m.rifa_id for m in lista if m.tipo == TipoMensaje.RIFA}, lector_id)
    lecturas: dict[int, int] = {}
    if con_lecturas and conv is not None and conv.tipo == TipoConversacion.CANAL:
        lecturas = _lecturas_canal(db, conv, [m.secuencia for m in lista if m.tipo == TipoMensaje.NOVEDAD])
    en_revision = fotos.de_mensajes(db, lista)
    salida = []
    for m in lista:
        adjuntos, esperan = fotos.salida_adjuntos(m, en_revision, lector_id)
        oculto = m.estado != EstadoMensaje.VISIBLE or (m.autor_id in fuera)
        autor = nombres.get(m.autor_id) if m.autor_id else None
        es_yo = m.autor_id == lector_id
        item: dict[str, Any] = {
            "id": str(m.id),
            "secuencia": m.secuencia,
            "conversacion_id": str(m.conversacion_id),
            "tipo": m.tipo,
            "autor": (
                {**autor.salida(), "es_yo": es_yo}
                if autor
                else {"id": None, "nombre": "Clover", "tipo": "clover", "verificado": True, "es_yo": False}
            ),
            "texto": reglas.TEXTO_OCULTO_MODERACION if oculto else m.texto,
            "fragmentos": [] if oculto else m.fragmentos,
            "avisos": []
            if oculto
            else [
                {"tipo": t, "texto": reglas.AVISOS_FILTRO[t]} for t in dict.fromkeys(f["tipo"] for f in m.fragmentos)
            ],
            "aviso_remitente": (
                [reglas.AVISOS_REMITENTE[t] for t in dict.fromkeys(f["tipo"] for f in m.fragmentos)]
                if es_yo and m.fragmentos and not oculto
                else []
            ),
            "adjuntos": [] if oculto else adjuntos,
            "fotos_en_revision": 0 if oculto else esperan,
            "rifa": None if oculto else rifas.get(m.rifa_id) if m.rifa_id and m.tipo == TipoMensaje.RIFA else None,
            "titulo": m.titulo,
            "etiqueta": m.etiqueta,
            "en_nombre_de": nombres[m.en_nombre_de].salida() if m.en_nombre_de in nombres else None,
            "datos": {} if oculto else m.datos,
            "estado": "oculto" if oculto else m.estado,
            "enviado_en": m.creado_en,
        }
        if es_yo and m.id_cliente:  # con qué nombre lo mandó: su app reconoce la burbuja que ya tenía pintada
            item["id_cliente"] = m.id_cliente
        if es_yo and visto_hasta is not None:
            item["visto"] = visto_hasta >= m.secuencia
        if m.secuencia in lecturas:
            item["lo_vieron"] = lecturas[m.secuencia]
        salida.append(item)
    return salida


def _lecturas_canal(db: Session, conv: Conversacion, secuencias: list[int]) -> dict[int, int]:
    if not secuencias:
        return {}
    filas = db.execute(
        select(Participante.leido_hasta).where(
            Participante.conversacion_id == conv.id, Participante.rol == RolParticipante.LECTOR
        )
    ).scalars()
    leidos = list(filas)
    return {s: sum(1 for x in leidos if x >= s) for s in secuencias}


# ---- Listar mensajes, leer y ajustes ---------------------------------------------------------------------------


def mensajes(
    db: Session,
    usuario: Usuario,
    ident: str,
    antes: int | None = None,
    despues: int | None = None,
    limite: int = 30,
) -> dict[str, Any]:
    conv = obtener(db, ident)
    acc = acceso(db, conv, usuario)
    limite = max(1, min(limite, LIMITE_PAGINA))
    q = select(Mensaje).where(Mensaje.conversacion_id == conv.id, Mensaje.estado != EstadoMensaje.BORRADO)
    if acc.hasta_secuencia is not None:
        q = q.where(Mensaje.secuencia <= acc.hasta_secuencia)
    if despues is not None:
        filas = list(db.scalars(q.where(Mensaje.secuencia > despues).order_by(Mensaje.secuencia).limit(limite + 1)))
        hay_mas = len(filas) > limite
        filas = filas[:limite]
    else:
        if antes is not None:
            q = q.where(Mensaje.secuencia < antes)
        filas = list(db.scalars(q.order_by(Mensaje.secuencia.desc()).limit(limite + 1)))
        hay_mas = len(filas) > limite
        filas = list(reversed(filas[:limite]))
    visto_hasta = None
    if conv.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR):
        otro = _otro(db, conv, usuario.id)
        visto_hasta = otro.leido_hasta if otro and not solicitudes.sin_aceptar(conv, usuario.id) else 0
    items = salidas(db, filas, usuario.id, visto_hasta=visto_hasta, con_lecturas=acc.es_rifador_canal, conv=conv)
    return {
        "items": items,
        "cursor_antes": filas[0].secuencia if filas else antes,
        "cursor_despues": filas[-1].secuencia if filas else despues,
        "hay_mas": hay_mas,
        "visto_hasta": visto_hasta,
    }


def _asegurar_participante_canal(db: Session, conv: Conversacion, usuario: Usuario, acc: Acceso) -> Participante:
    part = acc.participante
    if part is None:
        part = Participante(
            conversacion_id=conv.id,
            usuario_id=usuario.id,
            rol=RolParticipante.RIFADOR if acc.es_rifador_canal else RolParticipante.LECTOR,
            estado=EstadoParticipante.ACTIVO,
            unido_en=reloj.ahora(),
        )
        part, _ = crear_o_leer(db, part, lambda: db.get(Participante, (conv.id, usuario.id)))
    return part


def marcar_leido(db: Session, usuario: Usuario, ident: str, hasta: int | None) -> dict[str, Any]:
    conv = obtener(db, ident)
    acc = acceso(db, conv, usuario)
    if conv.tipo == TipoConversacion.CANAL:
        part = _asegurar_participante_canal(db, conv, usuario, acc)
    elif acc.participante is None or not acc.activo:
        raise ErrorClover("YA_NO_ERES_MIEMBRO", "Ya no eres parte de este grupo.", 403)
    else:
        part = acc.participante
    tope = conv.ultima_secuencia
    nuevo = tope if hasta is None else max(0, min(int(hasta), tope))
    if nuevo > part.leido_hasta:
        part.leido_hasta = nuevo
    part.marcada_no_leida = False
    if nuevo >= tope:
        proveedores.obtener("avisos").leer_grupo(db, usuario.id, f"mensaje:{conv.id}")
    db.commit()
    timbre.tocar()
    return {"conversacion_id": str(conv.id), "leido_hasta": part.leido_hasta}


def en_perfil(conv: Conversacion, part: Participante | None) -> bool:
    """¿El grupo sale en mi perfil? Uno público, o el que un rifador abrió para sus seguidores, salvo que lo quite;
    uno privado, solo si lo activo."""
    if part is None:
        return False
    if part.en_perfil is not None:
        return part.en_perfil
    return conv.publico or (part.rol == RolParticipante.CREADOR and conv.entrada == EntradaGrupo.SEGUIDORES)


def ajustes(db: Session, usuario: Usuario, ident: str, cambios: dict[str, Any]) -> dict[str, Any]:
    conv = obtener(db, ident)
    acc = acceso(db, conv, usuario)
    part = (
        _asegurar_participante_canal(db, conv, usuario, acc)
        if conv.tipo == TipoConversacion.CANAL
        else acc.participante
    )
    if part is None:
        raise NoEncontrado(_NO_ENCONTRADA, "CONVERSACION_NO_ENCONTRADA")
    if cambios.get("archivada") and conv.tipo == TipoConversacion.CANAL:
        raise ErrorClover("NO_SE_ARCHIVA", "Los canales no se archivan. Puedes silenciarlos.", 422)
    if (
        cambios.get("archivada")
        and conv.tipo == TipoConversacion.GRUPO
        and part.rol
        in (
            RolParticipante.CREADOR,
            RolParticipante.ADMINISTRADOR,
        )
    ):
        raise ErrorClover("NO_SE_ARCHIVA", "No se archiva un grupo que administras. Puedes silenciarlo.", 422)
    for campo in ("silenciada", "archivada"):
        if cambios.get(campo) is not None:
            setattr(part, campo, bool(cambios[campo]))
    if cambios.get("no_leida") is not None:
        part.marcada_no_leida = bool(cambios["no_leida"])
    if cambios.get("en_perfil") is not None:
        if conv.tipo != TipoConversacion.GRUPO or part.estado != EstadoParticipante.ACTIVO:
            raise ErrorClover("SOLO_GRUPOS", "Solo eliges si se ven en tu perfil los grupos en los que estás.", 422)
        part.en_perfil = bool(cambios["en_perfil"])
    db.commit()
    return {
        "conversacion_id": str(conv.id),
        "silenciada": part.silenciada,
        "archivada": part.archivada,
        "no_leida": part.marcada_no_leida,
        "en_perfil": en_perfil(conv, part) if conv.tipo == TipoConversacion.GRUPO else None,
    }


# ---- Bandeja, contador y novedades ------------------------------------------------------------------------------


def _canales_visibles(db: Session, usuario: Usuario) -> list[Conversacion]:
    """Canales de las rifas donde compró o que publica. Crea el canal si aún no existe (rifas publicadas antes
    de que el módulo escuchara `rifa.estado_cambiado`)."""
    from app.modulos.social_mensajes import canal

    rifa_ids = set(tarjetas.rifas_compradas(db, usuario.id))
    rifa_ids |= set(
        db.scalars(select(Rifa.id).where(Rifa.rifador_id == usuario.id, Rifa.estado.in_(tarjetas.ESTADOS_PUBLICOS)))
    )
    if not rifa_ids:
        return []
    existentes = {
        c.rifa_id: c
        for c in db.scalars(
            select(Conversacion).where(Conversacion.tipo == TipoConversacion.CANAL, Conversacion.rifa_id.in_(rifa_ids))
        )
    }
    faltan = [rid for rid in rifa_ids if rid not in existentes]
    if faltan:
        # Siempre en el mismo orden: dos peticiones que crean varios canales a la vez no se traban entre sí.
        rifas = select(Rifa).where(Rifa.id.in_(faltan), Rifa.estado.in_(tarjetas.ESTADOS_PUBLICOS)).order_by(Rifa.id)
        for rifa in db.scalars(rifas).all():
            existentes[rifa.id] = canal.asegurar_canal(db, rifa)
        db.commit()
    return list(existentes.values())


def _no_leidos(db: Session, leidos: dict[uuid.UUID, int], usuario_id: uuid.UUID) -> dict[uuid.UUID, int]:
    if not leidos:
        return {}
    # Solo los posteriores a lo leído en cada conversación, contados en la base (no se traen filas).
    por_conversacion = [
        and_(Mensaje.conversacion_id == cid, Mensaje.secuencia > hasta) for cid, hasta in leidos.items()
    ]
    filas = db.execute(
        select(Mensaje.conversacion_id, func.count())
        .where(
            or_(*por_conversacion),
            Mensaje.estado == EstadoMensaje.VISIBLE,
            or_(Mensaje.autor_id.is_(None), Mensaje.autor_id != usuario_id),
            Mensaje.tipo != TipoMensaje.SISTEMA,
        )
        .group_by(Mensaje.conversacion_id)
    ).all()
    return {cid: int(n) for cid, n in filas}


def _ultimos(db: Session, conv_ids: list[uuid.UUID]) -> dict[uuid.UUID, Mensaje]:
    if not conv_ids:
        return {}
    sub = (
        select(Mensaje.conversacion_id, func.max(Mensaje.secuencia).label("s"))
        .where(Mensaje.conversacion_id.in_(conv_ids), Mensaje.estado != EstadoMensaje.BORRADO)
        .group_by(Mensaje.conversacion_id)
        .subquery()
    )
    return {
        m.conversacion_id: m
        for m in db.scalars(
            select(Mensaje).join(
                sub, and_(Mensaje.conversacion_id == sub.c.conversacion_id, Mensaje.secuencia == sub.c.s)
            )
        )
    }


FILTROS_BANDEJA = ("todos", "rifadores", "compradores", "grupos", "canales")


def _filas_bandeja(db: Session, usuario: Usuario, archivadas: bool | None) -> list[dict[str, Any]]:
    partes = list(
        db.execute(
            select(Participante, Conversacion)
            .join(Conversacion, Conversacion.id == Participante.conversacion_id)
            .where(
                Participante.usuario_id == usuario.id,
                Participante.estado == EstadoParticipante.ACTIVO,
                Conversacion.tipo != TipoConversacion.CANAL,
                Conversacion.estado != EstadoConversacion.CERRADA,
                solicitudes.sin_ajenas(usuario.id),
            )
        ).all()
    )
    canales = _canales_visibles(db, usuario)
    part_canal = {
        p.conversacion_id: p
        for p in db.scalars(
            select(Participante).where(
                Participante.usuario_id == usuario.id, Participante.conversacion_id.in_([c.id for c in canales])
            )
        )
    }
    filas: list[tuple[Conversacion, Participante | None]] = [(c, p) for p, c in partes]
    filas += [(c, part_canal.get(c.id)) for c in canales]
    # Uno a uno: sin mensajes todavía no aparece en la bandeja (C25 «Conversación nueva» solo para quien la abrió).
    filas = [
        (c, p)
        for c, p in filas
        if c.tipo in (TipoConversacion.GRUPO, TipoConversacion.CANAL)
        or c.ultima_secuencia > 0
        or c.creado_por == usuario.id
    ]
    if archivadas is not None:
        filas = [(c, p) for c, p in filas if bool(p and p.archivada) == archivadas]
    ids = [c.id for c, _ in filas]
    ultimos = _ultimos(db, ids)
    no_leidos = _no_leidos(db, {c.id: (p.leido_hasta if p else 0) for c, p in filas}, usuario.id)
    # Contraparte de los uno a uno y miembros de los grupos.
    otros = {
        cid: uid
        for cid, uid in db.execute(
            select(Participante.conversacion_id, Participante.usuario_id).where(
                Participante.conversacion_id.in_(
                    [c.id for c, _ in filas if c.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR)]
                ),
                Participante.usuario_id != usuario.id,
            )
        )
    }
    miembros = dict(
        db.execute(
            select(Participante.conversacion_id, func.count())
            .where(
                Participante.conversacion_id.in_([c.id for c, _ in filas if c.tipo == TipoConversacion.GRUPO]),
                Participante.estado == EstadoParticipante.ACTIVO,
            )
            .group_by(Participante.conversacion_id)
        ).all()
    )
    nombres = personas.personas(db, set(otros.values()) | {m.autor_id for m in ultimos.values()})
    fichas = tarjetas.tarjetas(db, {c.rifa_id for c, _ in filas}, usuario.id)
    salida = []
    for c, p in filas:
        ultimo = ultimos.get(c.id)
        rifa = fichas.get(c.rifa_id) if c.rifa_id else None
        fila: dict[str, Any] = {
            "id": str(c.id),
            "codigo": c.codigo,
            "tipo": c.tipo,
            "nombre": None,
            "verificado": False,
            "contraparte": None,
            "soy_rifador": bool(p and p.rol == RolParticipante.RIFADOR),
            "rifa": {"codigo": rifa["codigo"], "titulo": rifa["titulo"]} if rifa else None,
            "miembros": None,
            "rol": p.rol if p else RolParticipante.LECTOR,
            "vista_previa": _vista_previa(ultimo, usuario.id, nombres, c.tipo == TipoConversacion.GRUPO),
            "ultimo_mensaje_en": c.ultimo_mensaje_en,  # None: todavía no hay mensajes (un canal nuevo)
            "creada_en": c.creada_en,
            "no_leidos": no_leidos.get(c.id, 0) + (1 if p and p.marcada_no_leida and not no_leidos.get(c.id) else 0),
            "silenciada": bool(p and p.silenciada),
            "archivada": bool(p and p.archivada),
            "estado": c.estado,
            "foto_url": None,
            "solicitud": solicitudes.salida(c, usuario.id),
        }
        if c.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR):
            otro = nombres.get(otros.get(c.id))  # type: ignore[arg-type]
            if otro:
                fila["nombre"] = otro.nombre
                fila["verificado"] = otro.verificado
                fila["contraparte"] = otro.salida()
                fila["foto_url"] = otro.foto_url
        elif c.tipo == TipoConversacion.GRUPO:
            fila["nombre"] = c.nombre
            fila["miembros"] = int(miembros.get(c.id, 0))
            fila["foto_url"] = enlaces.foto_grupo(c.codigo, c.foto_ref)
            fila["publico"] = c.publico
            fila["categoria"] = c.categoria
            fila["en_perfil"] = en_perfil(c, p)
        else:
            fila["nombre"] = rifa["titulo"] if rifa else "Canal"
            fila["compradores"] = None
        salida.append(fila)
    # Lo más reciente primero; sin mensajes todavía (un canal nuevo, un grupo recién creado) al final.
    salida.sort(
        key=lambda f: (f["ultimo_mensaje_en"] is not None, f["ultimo_mensaje_en"] or reloj.ahora()), reverse=True
    )
    return salida


def bandeja(
    db: Session, usuario: Usuario, filtro_tipo: str = "todos", q: str | None = None, archivadas: bool = False
) -> list[dict[str, Any]]:
    sanciones.exigir_no_expulsado(db, usuario)
    if filtro_tipo not in FILTROS_BANDEJA:
        raise ErrorClover(
            "FILTRO_INVALIDO", "Elige un filtro de la lista.", 422, detalles={"opciones": list(FILTROS_BANDEJA)}
        )
    filas = _filas_bandeja(db, usuario, archivadas)
    if filtro_tipo == "rifadores":
        filas = [f for f in filas if f["tipo"] == TipoConversacion.RIFADOR and not f["soy_rifador"]]
    elif filtro_tipo == "compradores":
        filas = [
            f
            for f in filas
            if f["tipo"] == TipoConversacion.DIRECTA or (f["tipo"] == TipoConversacion.RIFADOR and f["soy_rifador"])
        ]
    elif filtro_tipo == "grupos":
        filas = [f for f in filas if f["tipo"] == TipoConversacion.GRUPO]
    elif filtro_tipo == "canales":
        filas = [f for f in filas if f["tipo"] == TipoConversacion.CANAL]
    termino = (q or "").strip().lower()
    if termino:
        con_texto = set(
            str(cid)
            for cid in db.scalars(
                select(Mensaje.conversacion_id)
                .where(
                    Mensaje.conversacion_id.in_([uuid.UUID(f["id"]) for f in filas]),
                    Mensaje.estado == EstadoMensaje.VISIBLE,
                    Mensaje.texto.ilike(f"%{_escapar_like(termino)}%", escape="\\"),
                )
                .distinct()
            )
        )
        filas = [f for f in filas if termino in (f["nombre"] or "").lower() or f["id"] in con_texto]
    return filas


def _escapar_like(t: str) -> str:
    return t.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def contador(db: Session, usuario: Usuario) -> dict[str, Any]:
    sanciones.exigir_no_expulsado(db, usuario)
    filas = _filas_bandeja(db, usuario, archivadas=False)
    con = [f for f in filas if f["no_leidos"] and not f["silenciada"]]
    return {
        "no_leidos": sum(f["no_leidos"] for f in con),
        "conversaciones_con_no_leidos": len(con),
        "solicitudes": solicitudes.contar(db, usuario),
    }


def conversaciones_visibles(db: Session, usuario_id: uuid.UUID) -> tuple[list[uuid.UUID], dict[uuid.UUID, int]]:
    """Ids de las conversaciones que la persona puede leer EN ESTE MOMENTO (para tiempo real y novedades)."""
    ids = list(
        db.scalars(
            select(Participante.conversacion_id)
            .join(Conversacion, Conversacion.id == Participante.conversacion_id)
            .where(
                Participante.usuario_id == usuario_id,
                Participante.estado == EstadoParticipante.ACTIVO,
                Conversacion.tipo != TipoConversacion.CANAL,
                solicitudes.sin_ajenas(usuario_id),
            )
        )
    )
    rifa_ids = set(tarjetas.rifas_compradas(db, usuario_id))
    rifa_ids |= set(db.scalars(select(Rifa.id).where(Rifa.rifador_id == usuario_id)))
    if rifa_ids:
        ids += list(
            db.scalars(
                select(Conversacion.id).where(
                    Conversacion.tipo == TipoConversacion.CANAL, Conversacion.rifa_id.in_(rifa_ids)
                )
            )
        )
    return ids, {}


def novedades(db: Session, usuario: Usuario, despues: int, limite: int = 200) -> dict[str, Any]:
    """Respaldo por consulta del tiempo real: lo nuevo de TODAS mis conversaciones después de `despues`."""
    sanciones.exigir_no_expulsado(db, usuario)
    ids, _ = conversaciones_visibles(db, usuario.id)
    filas: list[Mensaje] = []
    if ids:
        filas = list(
            db.scalars(
                select(Mensaje)
                .where(
                    Mensaje.conversacion_id.in_(ids),
                    Mensaje.secuencia > despues,
                    Mensaje.estado != EstadoMensaje.BORRADO,
                )
                .order_by(Mensaje.secuencia)
                .limit(limite)
            )
        )
    tope = db.scalar(select(func.max(Mensaje.secuencia))) or 0
    cursor = filas[-1].secuencia if len(filas) == limite else max(despues, int(tope))
    return {"items": salidas(db, filas, usuario.id), "cursor": cursor, "hay_mas": len(filas) == limite}


# ---- Encabezado de una conversación ----------------------------------------------------------------------------


def _cuantos_miembros(db: Session, conv: Conversacion) -> int:
    activos = select(func.count()).where(
        Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
    )
    return int(db.scalar(activos) or 0)


def detalle(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    conv = obtener(db, ident)
    acc = acceso(db, conv, usuario)
    razon = razon_no_escribir(db, conv, usuario, acc)
    ficha = tarjetas.tarjetas(db, {conv.rifa_id}, usuario.id).get(conv.rifa_id) if conv.rifa_id else None
    salida: dict[str, Any] = {
        "id": str(conv.id),
        "codigo": conv.codigo,
        "tipo": conv.tipo,
        "estado": conv.estado,
        "rifa": ficha,
        "puede_escribir": razon is None,
        "razon": razon,
        "aviso_seguridad": reglas.AVISO_SEGURIDAD,
        "silenciada": bool(acc.participante and acc.participante.silenciada),
        "archivada": bool(acc.participante and acc.participante.archivada),
        "leido_hasta": acc.participante.leido_hasta if acc.participante else 0,
        "ultima_secuencia": conv.ultima_secuencia,
    }
    if conv.tipo in (TipoConversacion.DIRECTA, TipoConversacion.RIFADOR):
        otro = _otro(db, conv, usuario.id)
        p = personas.persona(db, otro.usuario_id) if otro else None
        salida["contraparte"] = p.salida() if p else None
        salida["soy_rifador"] = bool(acc.participante and acc.participante.rol == RolParticipante.RIFADOR)
        salida["visto_hasta"] = otro.leido_hasta if otro and not solicitudes.sin_aceptar(conv, usuario.id) else 0
        salida["solicitud"] = solicitudes.salida(conv, usuario.id)
        if otro and conv.tipo == TipoConversacion.RIFADOR and salida["soy_rifador"] and conv.rifa_id:
            # R23: «Compradora · 1 boleto de esta rifa»
            salida["boletos_de_la_contraparte"] = len(
                tarjetas.boletos_de(db, [conv.rifa_id], otro.usuario_id).get(conv.rifa_id, [])
            )
    elif conv.tipo == TipoConversacion.GRUPO:
        salida["nombre"] = conv.nombre
        salida["reglas"] = reglas.REGLAS_GRUPO
        salida["foto_url"] = enlaces.foto_grupo(conv.codigo, conv.foto_ref)
        salida["miembros"] = _cuantos_miembros(db, conv)
    else:
        salida["solo_lectura"] = not acc.es_rifador_canal
        salida["aviso_canal"] = reglas.AVISO_CANAL
        salida["compradores"] = tarjetas.compradores_distintos(db, conv.rifa_id) if conv.rifa_id else 0
        if conv.rifa_id:
            rifa = db.get(Rifa, conv.rifa_id)
            salida["rifador"] = personas.persona(db, rifa.rifador_id).salida() if rifa else None
    return salida


def rifa_en_venta(rifa: Rifa) -> bool:
    return rifa.estado == EstadoRifa.EN_VENTA


# ---- Interfaz «mensajeria» para el asistente --------------------------------------------------------------------


class ProveedorMensajeria:
    """Lo que pide `app.core.proveedores`. Nada hace commit."""

    def sin_leer(self, db: Session, usuario: Usuario) -> int | None:
        try:
            return int(contador(db, usuario)["no_leidos"])
        except ErrorClover:  # una cuenta expulsada no tiene bandeja
            return None

    def codigos(self, db: Session, ids: list[str]) -> dict[str, str]:
        filas = db.execute(
            select(Conversacion.id, Conversacion.codigo).where(cast(Conversacion.id, String).in_(ids))
        )  # como texto: el registro de ensayo guarda referencias que no son un id
        return {str(i): codigo for i, codigo in filas}

    def contexto(self, db: Session, conversacion_id: str, limite: int = 20) -> list[dict[str, Any]]:
        conv = obtener(db, conversacion_id)
        filas = list(
            db.scalars(
                select(Mensaje)
                .where(Mensaje.conversacion_id == conv.id, Mensaje.estado == EstadoMensaje.VISIBLE)
                .order_by(Mensaje.secuencia.desc())
                .limit(max(1, min(limite, 50)))
            )
        )
        rifador_ids = set(
            db.scalars(
                select(Participante.usuario_id).where(
                    Participante.conversacion_id == conv.id, Participante.rol == RolParticipante.RIFADOR
                )
            )
        )
        return [
            {
                "id": str(m.id),
                "autor_id": str(m.autor_id) if m.autor_id else None,
                "autor_rol": "rifador"
                if m.autor_id in rifador_ids
                else ("clover" if m.autor_id is None else "comprador"),
                "tipo": m.tipo,
                "texto": m.texto,  # ya filtrado: el asistente nunca ve lo oculto
                "enviado_en": m.creado_en,
                "rifa_codigo": None,
            }
            for m in reversed(filas)
        ]

    def enviar_automatico(
        self, db: Session, conversacion_id: str, texto: str, en_nombre_de: uuid.UUID, etiqueta: str
    ) -> str:
        conv = obtener(db, conversacion_id)
        part = _participante(db, conv.id, en_nombre_de)
        if conv.tipo != TipoConversacion.RIFADOR or part is None or part.rol != RolParticipante.RIFADOR:
            raise ErrorClover(
                "AUTOMATICA_NO_PERMITIDA", "Solo hay respuestas automáticas en chats con un rifador, en su nombre.", 422
            )
        if conv.estado != EstadoConversacion.ACTIVA or conv.solicitud in (
            EstadoSolicitud.PENDIENTE,
            EstadoSolicitud.RECHAZADA,
        ):
            raise ErrorClover("CONVERSACION_CERRADA", "Esta conversación está cerrada.", 409)
        otro = _otro(db, conv, en_nombre_de)
        if otro is None or relaciones().esta_bloqueado(db, en_nombre_de, otro.usuario_id):
            # Se bloquearon mientras la respuesta esperaba.
            raise ErrorClover("NO_PUEDES_ESCRIBIR", "No puedes enviar mensajes en esta conversación.", 403)
        ef = sanciones.efecto(db, en_nombre_de)
        if ef is not None and ef.impide_escribir:
            raise sanciones.error_por_efecto(ef)
        res = filtro.filtrar((texto or "").strip()[: int(reglas.parametro(db, "mensaje_largo_maximo"))])
        if not res.texto:
            raise ErrorClover("MENSAJE_VACIO", "La respuesta automática está vacía.", 422)
        m = insertar_mensaje(
            db,
            conv,
            en_nombre_de,
            TipoMensaje.AUTOMATICO,
            res.texto,
            fragmentos=_fragmentos(res),
            original=texto if res.hubo_filtro else None,
            etiqueta=(etiqueta or reglas.ETIQUETA_AUTOMATICA)[:80],
            en_nombre_de=en_nombre_de,
        )
        publicar_recibido(db, conv, m)
        timbre.tocar()
        return str(m.id)


# ---- Adjuntos ---------------------------------------------------------------------------------------------------


def abrir_adjunto(db: Session, usuario: Usuario, referencia: str) -> tuple[Any, Any]:
    """Foto de un mensaje para quien pertenece a esa conversación (404 a los demás, igual que si no existiera)."""
    from app.modulos.archivos import servicio as archivos
    from app.modulos.archivos.modelos import Archivo

    no = NoEncontrado("No encontramos esa foto.", "ADJUNTO_NO_ENCONTRADO")
    sanciones.exigir_no_expulsado(db, usuario)
    ids, _ = conversaciones_visibles(db, usuario.id)
    if not ids:
        raise no
    con_esa_foto = select(Mensaje).where(
        Mensaje.conversacion_id.in_(ids),
        Mensaje.adjuntos.contains([referencia]),
        Mensaje.estado == EstadoMensaje.VISIBLE,
    )
    # La misma foto puede ir en varios mensajes: en uno sin publicar y en otro (un chat privado) enviada de una vez.
    m = next((x for x in db.scalars(con_esa_foto) if fotos.la_puede_ver(db, x, referencia, usuario.id)), None)
    if m is None or (m.autor_id and sanciones.expulsados(db, {m.autor_id})):
        raise no
    archivo = db.scalar(select(Archivo).where(Archivo.referencia == referencia, Archivo.eliminado_en.is_(None)))
    if archivo is None:
        raise no
    return archivo, archivos.abrir(archivo)  # si se perdió del almacén: 404 y queda en el registro
