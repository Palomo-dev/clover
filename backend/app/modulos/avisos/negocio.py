"""Qué se avisa cuando pasa algo en el negocio: un suscriptor por evento (`app/core/eventos.py`).

Lo que ya tenía su texto en otro módulo (premio, desembolso, reclamo, sanciones) llega por el proveedor `avisos`; aquí
está lo demás. Quien rifa ve el alias de quien compra, nunca su nombre ni su documento.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.dinero import en_su_moneda, formato_pesos
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.avisos import control, difusiones, paises, regalos, servicio
from app.modulos.avisos.difusiones import fecha, numero, premio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AppAviso, Aviso, PedidoSorteoAleatorio
from app.modulos.boletos.modelos import Boleto
from app.modulos.boletos.numeros import codigo_publico
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifas import garantias
from app.modulos.rifas import premios as premios_rifa
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, Rifa
from app.modulos.sorteos import fechas
from app.modulos.sorteos.modelos import ResultadoSorteo, Sorteo

Datos = dict[str, Any]


def _rifa(db: Session, codigo: str | None) -> Rifa | None:
    return db.scalar(select(Rifa).where(Rifa.codigo == codigo.upper())) if codigo else None


ALGUIEN = "Alguien"


def _alias(db: Session, usuario_id: uuid.UUID) -> str:
    """El alias público; si no tiene perfil social, nadie en particular (nunca un pedazo de su nombre)."""
    from app.modulos.social_contenido.modelos import PerfilSocial

    alias = db.scalar(select(PerfilSocial.alias).where(PerfilSocial.usuario_id == usuario_id))
    if alias is None:
        alias = db.scalar(select(Usuario.alias).where(Usuario.id == usuario_id))
    return alias or ALGUIEN


def _visible(db: Session, usuario_id: uuid.UUID) -> str:
    """Como lo ve cualquiera en un chat o una pregunta pública: el nombre de quien rifa o el alias de quien compra."""
    from app.modulos.social_contenido.relaciones import nombre_visible

    u = db.get(Usuario, usuario_id)
    return nombre_visible(db, u) if u is not None and u.activo else "Alguien"


def _publico(db: Session, usuario_id: uuid.UUID) -> str:
    """El nombre con el que rifa, si rifa; si no, su alias. Quien solo rifa no tiene alias de comprador."""
    from app.modulos.rifadores.modelos import PerfilRifador

    perfil = db.get(PerfilRifador, usuario_id)
    return perfil.nombre_titular if perfil else _alias(db, usuario_id)


def _nombre_rifador(db: Session, usuario_id: uuid.UUID) -> str:
    from app.modulos.rifadores.modelos import PerfilRifador

    perfil = db.get(PerfilRifador, usuario_id)
    return perfil.nombre_titular if perfil else "Quien rifa"


# ---- pagos ----------------------------------------------------------------------------------------------------------


def pago_cambiado(db: Session, d: Datos) -> None:
    pago = db.scalar(select(Pago).where(Pago.referencia == d["referencia"]))
    if pago is None or pago.rifa_id is None or eventos.ya_paso(pago.estado, d["hacia"]):
        return
    rifa = db.get(Rifa, pago.rifa_id)
    if rifa is None:
        return
    if pago.tipo == TipoPago.COMPRA_BOLETOS:
        _compra(db, pago, rifa, d)
    elif d["hacia"] == EstadoPago.RECHAZADO:
        servicio.avisar(
            db,
            pago.pagador_id,
            "dinero_rifador",
            "Tu pago no pasó",
            f"No se aprobó el pago para publicar {premio(rifa)}. Puedes intentarlo de nuevo.",
            clave=f"pago:{pago.referencia}:rechazado",
            enlace=enlace("mi_rifa_revision", rifa=rifa.codigo),
        )
    elif d["hacia"] in (EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO):
        _devolucion(db, pago, rifa, d["hacia"], "dinero_rifador", enlace("mi_rifa_revision", rifa=rifa.codigo))


def _compra(db: Session, pago: Pago, rifa: Rifa, d: Datos) -> None:
    hacia = d["hacia"]
    if hacia == EstadoPago.APROBADO and d["desde"] == EstadoPago.PENDIENTE:
        boletos = list(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id).order_by(Boleto.numero)))
        if not boletos:
            return
        cuantos, uno = len(boletos), len(boletos) == 1
        numeros = [numero(db, rifa, b.numero) for b in boletos]
        servicio.avisar(
            db,
            pago.pagador_id,
            "compra_aprobada",
            f"Tu boleto {numeros[0]} está listo" if uno else f"Tus {cuantos} boletos están listos",
            f"{premio(rifa)}. El sorteo es el {fecha(rifa.fecha_sorteo)}.",
            clave=f"compra:{pago.referencia}:aprobada",
            enlace=enlace("boleto", boleto=boletos[0].id, rifa=rifa.codigo) if uno else enlace("boletos"),
            correo=servicio.Correo(texto=_texto_compra(pago, rifa, boletos, numeros)),
        )
        servicio.avisar(
            db,
            rifa.rifador_id,
            "venta",
            f"{_alias(db, pago.pagador_id)} compró {cuantos} boleto{'' if uno else 's'}",
            premio(rifa),
            clave=f"venta:{pago.referencia}",
            grupo=f"venta:{rifa.codigo}",
            enlace=enlace("mi_rifa", rifa=rifa.codigo),
        )
    elif hacia == EstadoPago.RECHAZADO:
        if (pago.detalle or {}).get("dejado"):  # no escribió el código: está eligiendo otra vez cómo pagar
            return
        servicio.avisar(
            db,
            pago.pagador_id,
            "compra_rechazada",
            "Tu pago no pasó",
            f"{premio(rifa)}. Puedes intentarlo otra vez mientras tus números sigan apartados.",
            clave=f"compra:{pago.referencia}:rechazada",
            enlace=enlace("compra_fallida", reserva=pago.reserva_id, rifa=rifa.codigo)
            if pago.reserva_id
            else enlace("rifa", rifa=rifa.codigo),
        )
    elif hacia in (EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO):
        _devolucion(db, pago, rifa, hacia, "devolucion", enlace("boletos"))


@en_su_moneda
def _texto_compra(pago: Pago, rifa: Rifa, boletos: list[Boleto], numeros: list[str]) -> str:
    from app.core.config import obtener_settings

    muestra = 30
    lista = ", ".join(numeros[:muestra]) + (f" y {len(numeros) - muestra} más" if len(numeros) > muestra else "")
    uno = len(boletos) == 1
    texto = (
        f"{'Tu número' if uno else 'Tus números'} para {premio(rifa)} (rifa {rifa.codigo}): {lista}.\n\n"
        f"Pagaste {formato_pesos(pago.monto)}. El sorteo es el {difusiones.fecha_hora(rifa.fecha_sorteo)}."
    )
    if uno:
        codigo = codigo_publico(boletos[0].codigo_verificacion)
        texto += (
            f"\n\nCódigo de verificación: {codigo}. Cualquiera puede comprobarlo en "
            f"{obtener_settings().url_verificador}."
        )
    return texto


@en_su_moneda
def _devolucion(db: Session, pago: Pago, rifa: Rifa, hacia: str, tipo: str, a: dict[str, Any]) -> None:
    detalle = pago.detalle or {}
    if hacia == EstadoPago.DEVUELTO:
        monto = int(detalle.get("monto_por_devolver") or pago.monto)
        titulo = f"Te devolvimos {formato_pesos(monto)}"
        texto = f"Es la devolución de tu pago por {premio(rifa)}. Según tu banco, puede tardar en verse."
    else:
        # El monto exacto (puede ser parcial) se anota justo después de este evento: aquí no se promete una cifra.
        titulo = "Vamos a devolverte un pago"
        texto = f"Corresponde a {premio(rifa)}. Te avisamos cuando salga la devolución."
    servicio.avisar(db, pago.pagador_id, tipo, titulo, texto, clave=f"pago:{pago.referencia}:{hacia}", enlace=a)


# ---- la rifa ---------------------------------------------------------------------------------------------------------


def rifa_cambiada(db: Session, d: Datos) -> None:
    rifa = db.get(Rifa, uuid.UUID(d["rifa_id"]))
    if rifa is None or eventos.ya_paso(rifa.estado, d["hacia"]):
        return
    E = EstadoRifa
    hacia, desde = d["hacia"], d["desde"]
    nombre = premio(rifa)
    de_quien_rifa = d.get("actor_id") == str(rifa.rifador_id)
    aviso: tuple[str, str, str, str] | None = None  # tipo, título, detalle, pantalla
    if hacia == E.DEVUELTA:
        nota = (rifa.observaciones or "").strip()
        aviso = (
            "revision_rifa",
            f"Corrige tu rifa: {nombre}",
            nota or "Abre la revisión para ver qué falta.",
            "revision",
        )
    elif hacia == E.RECHAZADA:
        aviso = (
            "revision_rifa",
            f"No aprobamos tu rifa: {nombre}",
            "En la revisión puedes leer el motivo.",
            "revision",
        )
    elif hacia == E.EN_REVISION and desde == E.RECHAZADA:
        aviso = (
            "revision_rifa",
            f"Volvimos a abrir la revisión: {nombre}",
            "Te avisamos apenas haya respuesta.",
            "revision",
        )
    elif hacia == E.AUTORIZADA or (hacia == E.APROBADA and garantias.es_verificada(rifa)):
        aviso = ("revision_rifa", f"Tu rifa está lista: {nombre}", "Publícala para empezar a vender.", "revision")
    elif hacia == E.VENTAS_CERRADAS:
        aviso = (
            "sorteo_rifador",
            f"Cerraron las ventas: {nombre}",
            f"El sorteo es el {difusiones.fecha_hora(rifa.fecha_sorteo)}.",
            "sorteo",
        )
    elif hacia == E.CANCELADA and desde != E.BORRADOR and not de_quien_rifa:
        aviso = ("sorteo_rifador", f"Se canceló tu rifa: {nombre}", "A quienes compraron se les devuelve su pago.", "")
    elif hacia == E.LIQUIDADA and d.get("motivo") != "desembolso_transferido":
        aviso = (
            "dinero_rifador",
            f"Tu liquidación está lista: {nombre}",
            "Mira el detalle, peso por peso.",
            "liquidacion",
        )
    if aviso is not None:
        vez = db.scalar(
            select(func.count()).select_from(HistorialEstadoRifa).where(HistorialEstadoRifa.rifa_id == rifa.id)
        )
        tipo, titulo, detalle, pantalla = aviso
        servicio.avisar(
            db,
            rifa.rifador_id,
            tipo,
            titulo,
            detalle,
            clave=f"rifa:{rifa.codigo}:{hacia}:{vez}",
            enlace=enlace(f"mi_rifa_{pantalla}" if pantalla else "mi_rifa", rifa=rifa.codigo),
        )
    if hacia == E.EN_VENTA and desde in (E.APROBADA, E.AUTORIZADA):
        _publicada(db, rifa)


def _publicada(db: Session, rifa: Rifa) -> None:
    base = {"rifa_id": str(rifa.id), "rifador_id": str(rifa.rifador_id)}
    difusiones.abrir(
        db,
        f"de_quien_sigo:{rifa.codigo}",
        "de_quien_sigo",
        {**base, "rifador": _nombre_rifador(db, rifa.rifador_id)},
    )
    cuales = {rifa.categoria, *(p.categoria for p in premios_rifa.de_rifa(db, rifa.id))} - {None}
    valores = {str(c).lower() for c in cuales}
    intereses = {
        clave
        for c in catalogo.categorias(db, solo_usables=False)
        if c.codigo in valores or c.nombre.lower() in valores
        for clave in (c.codigo, c.grupo)
    }
    if intereses:
        difusiones.abrir(db, f"de_interes:{rifa.codigo}", "de_interes", {**base, "intereses": sorted(intereses)})


# ---- el sorteo ------------------------------


def sorteo_confirmado(db: Session, d: Datos) -> None:
    _resultado(db, d, corregido=False)


def sorteo_corregido(db: Session, d: Datos) -> None:
    _resultado(db, d, corregido=True)


def _resultado(db: Session, d: Datos, corregido: bool) -> None:
    sorteo, rifa = db.get(Sorteo, uuid.UUID(d["sorteo_id"])), db.get(Rifa, uuid.UUID(d["rifa_id"]))
    if sorteo is None or rifa is None or sorteo.numero_ganador is None:
        return
    vez = f"corregido:{d.get('aprobacion')}" if corregido else "confirmado"
    clave = f"resultado:{sorteo.id}:{vez}"
    difusiones.abrir(
        db,
        clave,
        "resultado",
        {"rifa_id": str(rifa.id), "sorteo_id": str(sorteo.id), "corregido": corregido},
    )
    salio = numero(db, rifa, sorteo.numero_ganador)
    if sorteo.resultado == ResultadoSorteo.GANADOR_NO_VENDIDO:
        titulo, detalle = f"{premio(rifa)}: salió el {salio}, sin vender", "Mira qué sigue con tu rifa."
    elif corregido:
        titulo, detalle = f"{premio(rifa)}: corregimos el resultado", f"El número ganador es el {salio}."
    else:
        return  # con boleto ganador, el aviso a quien rifa sale al crear la entrega
    servicio.avisar(
        db,
        rifa.rifador_id,
        "sorteo_rifador",
        titulo,
        detalle,
        # Con el generador aleatorio, `transparencia` ya mandó «Resultado de tu sorteo» con esta clave.
        clave=clave if corregido else f"sorteo:{rifa.codigo}:{sorteo.intento}",
        enlace=enlace("mi_rifa_sorteo", rifa=rifa.codigo),
    )


def _cambio_de_dia(db: Session, rifa: Rifa, nueva: datetime, d: Datos) -> None:
    """Con lotería: a quienes compraron, con el motivo, y a quien rifa."""
    from app.modulos.sorteos import cambio_fecha

    dia = cambio_fecha.dia_txt(nueva.astimezone(reloj.ZONA_NEGOCIO).date())
    ya_jugo = nueva <= reloj.ahora()
    clave = cambio_fecha.clave_aviso(d["cambio_id"])
    difusiones.abrir(
        db, clave, "cambio_de_dia", {"rifa_id": d["rifa_id"], "dia": dia, "motivo": d["motivo"], "ya_jugo": ya_jugo}
    )
    servicio.avisar(
        db,
        rifa.rifador_id,
        "sorteo_rifador",
        f"El sorteo de tu rifa {'se jugó el' if ya_jugo else 'pasa al'} {dia}",
        f"{premio(rifa)}. {d['motivo']}. Los boletos vendidos siguen valiendo y el cierre de ventas no se mueve.",
        clave=clave,
        enlace=enlace("mi_rifa_sorteo", rifa=rifa.codigo),
    )


def sorteo_reprogramado(db: Session, d: Datos) -> None:
    nueva = datetime.fromisoformat(d["nueva_fecha"])
    rifa = _rifa(db, d["rifa_codigo"])
    if d.get("cambio_id"):
        if rifa is not None and not (eventos.es_reintento() and fechas.vigente(db, rifa) != nueva):
            _cambio_de_dia(db, rifa, nueva, d)
        return
    if rifa is None or (eventos.es_reintento() and rifa.fecha_sorteo != nueva):  # la movieron otra vez
        return
    difusiones.abrir(
        db,
        f"nueva_fecha:{d['rifa_codigo']}:{d['nueva_fecha']}",
        "nueva_fecha",
        {"rifa_id": d["rifa_id"], "fecha_texto": difusiones.fecha_hora(nueva)},
    )


# ---- los pasos de la entrega (los que no tenían aviso) ---------------------------------------------------------------


def entrega_paso(db: Session, d: Datos) -> None:
    from app.modulos.dinero_entrega import por_premio
    from app.modulos.dinero_entrega.modelos import Entrega
    from app.modulos.dinero_entrega.modelos import EstadoEntrega as P

    entrega = db.scalar(select(Entrega).where(Entrega.codigo == d["entrega"]))
    rifa = _rifa(db, d["rifa_codigo"])
    if entrega is None or rifa is None or eventos.ya_paso(entrega.estado, d["hacia"]):
        return
    hacia, nombre = d["hacia"], por_premio.nombre(db, rifa, entrega) or premio(rifa)
    clave = f"entrega:{entrega.codigo}:{hacia}:{entrega.actualizada_en.isoformat()}"
    ganador: tuple[str, str] | None = None
    rifador: tuple[str, str] | None = None
    if hacia in (P.IDENTIDAD_RECHAZADA, P.POR_COORDINAR):
        # En un combo la identidad se verifica una vez para todos los premios: se avisa con el primero.
        if por_premio.activas(db, rifa.id)[0].id != entrega.id:
            return
        if hacia == P.IDENTIDAD_RECHAZADA:
            ganador = ("Falta repetir una foto", "Ábrelo para ver cuál. Sin eso no podemos entregarte el premio.")
        elif d["desde"] in (P.IDENTIDAD_PENDIENTE, P.IDENTIDAD_RECHAZADA) and entrega.identidad_verificada_en is None:
            # Escogió verificarse en persona: nadie ha visto su cédula todavía.
            ganador = ("Muestra tu cédula al recibir el premio", "Ahora sigue acordar el día y el lugar de la entrega.")
            rifador = (
                "Quien ganó te muestra la cédula al recibir",
                f"Propón día, hora y lugar para entregar {nombre}.",
            )
        elif d["desde"] in (P.IDENTIDAD_PENDIENTE, P.IDENTIDAD_EN_REVISION, P.IDENTIDAD_RECHAZADA):
            ganador = ("Verificamos tu identidad", "Ahora sigue acordar el día y el lugar de la entrega.")
            rifador = ("Quien ganó ya verificó su identidad", f"Propón día, hora y lugar para entregar {nombre}.")
    elif hacia == P.PROPUESTA_RIFADOR:
        ganador = (f"Te propusieron una fecha para {nombre}", "Acéptala o propón otra.")
    elif hacia == P.PROPUESTA_GANADOR:
        titulo = "Quien ganó propuso una fecha" if d["desde"] == P.POR_COORDINAR else "Quien ganó propuso otra fecha"
        rifador = (titulo, f"Es para la entrega de {nombre}. Acéptala o propón otra.")
    elif hacia == P.AGENDADA:
        cuando = entrega.propuesta_fecha.strftime("%d/%m/%Y") if entrega.propuesta_fecha else ""
        titulo = f"Entrega acordada: {nombre}"
        ganador = rifador = (titulo, f"Es el {cuando}. Mira la hora y el lugar en Clover." if cuando else "")
    elif hacia == P.ACTA_POR_REVISAR:
        ganador = (f"Registraron la entrega de {nombre}", "Confirma que te llegó. Si no fue así, abre un reclamo.")
    elif hacia == P.CORRECCION_PEDIDA:
        rifador = ("Corrige el acta de entrega", f"Es la de {nombre}. La fecha límite no cambia.")
    elif hacia == P.CERRADA:
        rifador = (f"Validamos la entrega de {nombre}", "Guardamos el acta con su declaración.")
    elif hacia == P.ANULADA and "corrección del resultado" in str(d.get("motivo") or ""):
        ganador = (
            f"{nombre}: corregimos el resultado",
            "Se corrigió el número ganador y tu boleto ya no tiene este premio. Mira el resultado y, si tienes dudas, "
            "abre un reclamo.",
        )
    if ganador is not None and ganador[0]:
        pantalla = "resultado" if hacia == P.ANULADA else "premio"
        servicio.avisar(
            db,
            entrega.ganador_id,
            "entrega",
            *ganador,
            clave=f"{clave}:ganador",
            enlace=enlace(pantalla, boleto=entrega.boleto_id, rifa=rifa.codigo),
        )
    if rifador is not None:
        servicio.avisar(
            db,
            entrega.rifador_id,
            "entrega_rifador",
            *rifador,
            clave=f"{clave}:rifador",
            enlace=enlace("mi_rifa_entrega", rifa=rifa.codigo),
        )


def entrega_identidad(db: Session, d: Datos) -> None:
    """Escogió mostrar la cédula en persona y después se verificó en la app: la entrega no cambia de paso."""
    from app.modulos.dinero_entrega.modelos import Entrega

    entrega = db.scalar(select(Entrega).where(Entrega.codigo == d["entrega"]))
    if entrega is None or d["resultado"] == "en_revision":
        return
    clave = f"entrega:{entrega.codigo}:identidad:{d['resultado']}:{d['intento']}"
    aprobada = d["resultado"] == "aprobada"
    servicio.avisar(
        db,
        entrega.ganador_id,
        "entrega",
        *(
            ("Verificamos tu identidad", "La entrega sigue igual.")
            if aprobada
            else ("Falta repetir una foto", "Ábrelo para ver cuál. Si no, muestra tu cédula el día de la entrega.")
        ),
        clave=f"{clave}:ganador",
        enlace=enlace("premio", boleto=entrega.boleto_id, rifa=d["rifa_codigo"]),
    )
    if aprobada:
        servicio.avisar(
            db,
            entrega.rifador_id,
            "entrega_rifador",
            "Quien ganó ya verificó su identidad",
            "Ya no tienes que revisar su cédula el día de la entrega.",
            clave=f"{clave}:rifador",
            enlace=enlace("mi_rifa_entrega", rifa=d["rifa_codigo"]),
        )


# ---- mensajes, preguntas y videos ----------------------------------------------------


def mensaje_recibido(db: Session, d: Datos) -> None:
    from app.modulos.social_mensajes.modelos import Conversacion, Participante, TipoConversacion, TipoMensaje

    if d.get("tipo_mensaje") == TipoMensaje.SISTEMA or not d.get("autor_id") or not d["destinatarios"]:
        return
    conv_id, autor = uuid.UUID(d["conversacion_id"]), uuid.UUID(d["autor_id"])
    conv = db.get(Conversacion, conv_id)
    if conv is None:
        return
    callados = set(
        db.scalars(
            select(Participante.usuario_id).where(
                Participante.conversacion_id == conv_id, Participante.silenciada.is_(True)
            )
        )
    )
    rifador_id = uuid.UUID(d["rifador_id"]) if d.get("rifador_id") else None
    if conv.tipo == TipoConversacion.GRUPO:
        titulo = f"Mensajes nuevos en {conv.nombre or 'tu grupo'}"
    else:
        titulo = f"{_visible(db, autor)} te escribió"
    rifa = _rifa(db, d.get("rifa_codigo"))
    es_grupo = conv.tipo == TipoConversacion.GRUPO
    for persona in {uuid.UUID(x) for x in d["destinatarios"]} - callados - {autor}:
        rifa_el = persona == rifador_id
        app = _app_de_grupo(db, persona) if es_grupo else AppAviso.COMPRADORES
        servicio.avisar(
            db,
            persona,
            "mensaje",
            titulo,
            premio(rifa) if rifa is not None else "",
            clave=f"mensaje:{d['mensaje_id']}",
            grupo=f"mensaje:{conv_id}",
            de_grupo=es_grupo,
            app=AppAviso.RIFADORES if rifa_el else app,
            enlace=enlace("mi_conversacion" if rifa_el else "conversacion", conversacion=conv_id),
        )


# Entre personas y grupos: solo el alias, nada por correo. Un rechazo o un bloqueo no se publica y no avisa a nadie.
# Cada clave es «grupo:persona|día»: volver a pedirlo otro día sí avisa, y la cuenta es de personas, no de intentos.


def _distintos(juntos: list[str]) -> int:
    return len({c.split("|")[0] for c in juntos})


def _hay_bloqueo(db: Session, una: uuid.UUID, otra: uuid.UUID) -> bool:
    return bool(proveedores.obtener("relaciones").esta_bloqueado(db, una, otra))


def amistad_creada(db: Session, d: Datos) -> None:
    persona, amigo = uuid.UUID(d["usuario_id"]), uuid.UUID(d["amigo_id"])
    u = db.get(Usuario, amigo)
    if u is None or _hay_bloqueo(db, persona, amigo):
        return
    quien = _alias(db, amigo)

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        if (n := _distintos(juntos)) > 1:
            return f"Tienes {n} amistades nuevas", "Se siguen entre ustedes: ya pueden escribirse.", enlace("mi_perfil")
        if u.tiene_rol(Rol.RIFADOR):
            destino = enlace("rifador", rifador=u.codigo)
        else:
            destino = enlace("persona", alias=quien) if quien != ALGUIEN else enlace("mi_perfil")
        return f"{quien} también te sigue", "Ya pueden escribirse directo.", destino

    servicio.avisar_junto(db, persona, "amistad", "amistad", f"amistad:{amigo}|{reloj.hoy_bogota()}", texto)


def solicitud_recibida(db: Session, d: Datos) -> None:
    de, para = uuid.UUID(d["de_id"]), uuid.UUID(d["para_id"])
    if _hay_bloqueo(db, de, para):
        return

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        if (n := _distintos(juntos)) > 1:
            return f"{n} personas quieren escribirte", "Acepta sus solicitudes o diles que no.", enlace("solicitudes")
        destino = enlace("solicitudes", conversacion=d["conversacion_id"])
        return f"{_alias(db, de)} quiere escribirte", "Acepta su solicitud o dile que no.", destino

    # Una sola vez por conversación, aunque escriba más mientras espera.
    clave = f"solicitud:{d['conversacion_id']}"
    servicio.avisar_junto(db, para, "solicitud_mensaje", "solicitud_recibida", clave, texto)


def solicitud_aceptada(db: Session, d: Datos) -> None:
    de, para = uuid.UUID(d["de_id"]), uuid.UUID(d["para_id"])

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        if (n := _distintos(juntos)) > 1:
            return f"{n} personas aceptaron tu solicitud", "Ya pueden chatear.", enlace("mensajes")
        destino = enlace("conversacion", conversacion=d["conversacion_id"])
        return f"{_alias(db, para)} aceptó tu solicitud", "Ya pueden chatear.", destino

    clave = f"solicitud:{d['conversacion_id']}:aceptada"
    servicio.avisar_junto(db, de, "solicitud_mensaje", "solicitud_aceptada", clave, texto)


def _nombre_grupo(db: Session, d: Datos) -> str:
    from app.modulos.social_mensajes.modelos import Conversacion

    conv = db.get(Conversacion, uuid.UUID(d["grupo_id"]))
    return (conv.nombre if conv else None) or "un grupo"


def _app_de_grupo(db: Session, persona: uuid.UUID) -> str:
    """Quien rifa tiene sus grupos en las dos apps; quien compra, solo en la suya."""
    u = db.get(Usuario, persona)
    return AppAviso.AMBAS if u is not None and u.tiene_rol(Rol.RIFADOR) else AppAviso.COMPRADORES


def grupo_invitacion(db: Session, d: Datos) -> None:
    persona, quien = uuid.UUID(d["usuario_id"]), uuid.UUID(d["invitado_por"])
    if _hay_bloqueo(db, persona, quien):
        return

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        if (n := _distintos(juntos)) > 1:
            return f"Te invitaron a {n} grupos", "Decide a cuáles entras.", enlace("invitaciones")
        destino = enlace("invitaciones", conversacion=d["grupo_id"])
        return f"{_publico(db, quien)} te invitó a {_nombre_grupo(db, d)}", "Decide si entras.", destino

    clave = f"invitacion:{d['grupo_id']}|{reloj.hoy_bogota()}"
    servicio.avisar_junto(db, persona, "grupo", "grupo_invitacion", clave, texto, app=_app_de_grupo(db, persona))


def grupo_solicitud_recibida(db: Session, d: Datos) -> None:
    quien = uuid.UUID(d["usuario_id"])

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        n = _distintos(juntos)
        if len({c.split(":")[1] for c in juntos}) > 1:
            return f"{n} solicitudes para entrar a tus grupos", "Decide quiénes entran.", enlace("mensajes")
        destino = enlace("grupo_solicitudes", conversacion=d["grupo_id"])
        nombre = _nombre_grupo(db, d)
        if n > 1:
            return f"{n} personas quieren entrar a {nombre}", "Decide quiénes entran.", destino
        return f"{_alias(db, quien)} quiere entrar a {nombre}", "Decide si entra.", destino

    clave = f"pide:{d['grupo_id']}:{quien}|{reloj.hoy_bogota()}"
    for persona in sorted(uuid.UUID(x) for x in d["administradores"]):
        if persona != quien and not _hay_bloqueo(db, persona, quien):
            app = _app_de_grupo(db, persona)
            servicio.avisar_junto(db, persona, "grupo", "grupo_solicitud", clave, texto, app=app)


def grupo_solicitud_aceptada(db: Session, d: Datos) -> None:
    persona = uuid.UUID(d["usuario_id"])

    def texto(juntos: list[str]) -> tuple[str, str, dict[str, Any]]:
        if (n := _distintos(juntos)) > 1:
            return f"Ya estás en {n} grupos nuevos", "Te aceptaron: ya puedes escribir.", enlace("mensajes")
        destino = enlace("conversacion", conversacion=d["grupo_id"])
        return f"Ya estás en {_nombre_grupo(db, d)}", "Te aceptaron: ya puedes escribir.", destino

    clave = f"entra:{d['grupo_id']}|{reloj.hoy_bogota()}"
    servicio.avisar_junto(db, persona, "grupo", "grupo_aceptada", clave, texto, app=_app_de_grupo(db, persona))


def novedad_publicada(db: Session, d: Datos) -> None:
    rifa = _rifa(db, d["rifa_codigo"])
    if rifa is not None:
        difusiones.abrir(
            db,
            f"novedad:{d['mensaje_id']}",
            "novedad_canal",
            {"rifa_id": str(rifa.id), "conversacion_id": d["conversacion_id"]},
        )


def pregunta_creada(db: Session, d: Datos) -> None:
    from app.modulos.social_contenido.modelos import Pregunta

    p = db.scalar(select(Pregunta).where(Pregunta.codigo == d["pregunta_codigo"]))
    if p is None or p.oculta:
        return
    servicio.avisar(
        db,
        uuid.UUID(d["rifador_id"]),
        "pregunta",
        f"{_visible(db, p.autor_id)} te hizo una pregunta",
        p.texto,
        clave=f"pregunta:{p.codigo}",
        enlace=enlace("mis_preguntas", pregunta=p.codigo, rifa=d["rifa_codigo"]),
    )


_POR_QUE_PASO = {
    "queja": "Es una queja: respóndela tú.",
    "tema_apagado": "Es de un tema que el asistente no responde.",
    "sin_dato": "El asistente no tenía ese dato.",
}


def automatica_pasada(db: Session, d: Datos) -> None:
    """La respuesta automática no contestó: le toca a quien rifa. Un aviso por conversación sin leer basta."""
    rifa = _rifa(db, d.get("rifa_codigo"))
    if rifa is None:
        return
    try:
        conv_id = uuid.UUID(str(d.get("conversacion_id")))
    except ValueError:  # sin conversación de verdad (una prueba de las respuestas): no hay a dónde ir
        return
    servicio.avisar(
        db,
        uuid.UUID(d["rifador_id"]),
        "pregunta",
        "Una pregunta espera tu respuesta",
        f"{premio(rifa)}. {_POR_QUE_PASO.get(d.get('motivo') or '', 'El asistente te la pasó.')}",
        clave=f"automatica:{d['registro_id']}",
        grupo=f"mensaje:{conv_id}",
        enlace=enlace("mi_conversacion", conversacion=conv_id),
    )


def pregunta_respondida(db: Session, d: Datos) -> None:
    rifa = _rifa(db, d.get("rifa_codigo"))
    if rifa is None or d.get("editada"):
        return
    servicio.avisar(
        db,
        uuid.UUID(d["autor_id"]),
        "respuesta_pregunta",
        "Respondieron tu pregunta",
        premio(rifa),
        clave=f"respuesta:{d['pregunta_codigo']}",
        enlace=enlace("rifa_preguntas", rifa=rifa.codigo, pregunta=d["pregunta_codigo"]),
    )


def _video(db: Session, d: Datos, titulo: str, detalle: str) -> None:
    servicio.avisar(
        db,
        uuid.UUID(d["rifador_id"]),
        "revision_video",
        titulo,
        detalle,
        clave=f"video:{d['video_codigo']}:{d['estado']}",
        enlace=enlace("mis_videos", video=d["video_codigo"], rifa=d.get("rifa_codigo")),
    )


def video_publicado(db: Session, d: Datos) -> None:
    rifa = _rifa(db, d.get("rifa_codigo"))
    _video(db, d, "Tu video ya está en Descubrir", premio(rifa) if rifa else "")


def video_rechazado(db: Session, d: Datos) -> None:
    _video(db, d, "Tu video no se publicó", "Mira el motivo y sube otra versión.")


# ---- la cuenta ------------------------------


def sesion_reemplazada(db: Session, d: Datos) -> None:
    servicio.avisar(
        db,
        uuid.UUID(d["usuario_id"]),
        "ingreso_nuevo",
        "Entraron a tu cuenta desde otro dispositivo",
        "Cerramos la sesión anterior. Si no lo hiciste tú, escríbenos.",
        clave=f"ingreso:{d['momento']}",
        enlace=enlace("cuenta"),
    )


def cuenta_eliminada(db: Session, d: Datos) -> None:
    from app.modulos.internacional.modelos import InteresPais
    from app.modulos.regalos.modelos import AvisoPedido

    for modelo in (Aviso, AvisoPedido, InteresPais, PedidoSorteoAleatorio):
        db.execute(delete(modelo).where(modelo.usuario_id == uuid.UUID(d["usuario_id"])))


def cuenta_bloqueada(db: Session, d: Datos) -> None:
    if eventos.ya_paso(_bloqueada(db, d), True):
        return
    _de_cuenta(db, d, "Bloqueamos tu cuenta", "Nuestro equipo la está revisando. Tus boletos siguen siendo válidos.")


def _bloqueada(db: Session, d: Datos) -> bool:
    return bool(proveedores.obtener("bloqueos_cuenta").cuenta_bloqueada(db, uuid.UUID(d["usuario_id"])))


def cuenta_desbloqueada(db: Session, d: Datos) -> None:
    if eventos.ya_paso(_bloqueada(db, d), False):
        return
    _de_cuenta(db, d, "Tu cuenta ya está activa", "Terminamos la revisión: puedes volver a entrar.")


def _de_cuenta(db: Session, d: Datos, titulo: str, detalle: str) -> None:
    servicio.avisar(
        db,
        uuid.UUID(d["usuario_id"]),
        "cuenta",
        titulo,
        detalle,
        clave=f"cuenta:{titulo[:12]}:{reloj.ahora().isoformat()}",
        enlace=enlace("cuenta"),
    )


# ---- sello público ----------------------------------------------------


def lote_sellado(db: Session, d: Datos) -> None:
    difusiones.abrir(db, f"sellado:{d['lote']}", "sellado", {"lote": d["lote"]})


SUSCRIPCIONES: dict[str, eventos.Suscriptor] = {
    "pago.estado_cambiado": pago_cambiado,
    "rifa.estado_cambiado": rifa_cambiada,
    "sorteo.confirmado": sorteo_confirmado,
    "sorteo.corregido": sorteo_corregido,
    "sorteo.reprogramado": sorteo_reprogramado,
    "entrega.paso": entrega_paso,
    "entrega.identidad_en_curso": entrega_identidad,
    "mensaje.recibido": mensaje_recibido,
    "mensaje.solicitud_recibida": solicitud_recibida,
    "mensaje.solicitud_aceptada": solicitud_aceptada,
    "amistad.creada": amistad_creada,
    "grupo.invitacion": grupo_invitacion,
    "grupo.solicitud_recibida": grupo_solicitud_recibida,
    "grupo.solicitud_aceptada": grupo_solicitud_aceptada,
    "canal.novedad_publicada": novedad_publicada,
    "pregunta.creada": pregunta_creada,
    "pregunta.respondida": pregunta_respondida,
    "automatica.pasada": automatica_pasada,
    "video.publicado": video_publicado,
    "video.rechazado": video_rechazado,
    "sesion.reemplazada": sesion_reemplazada,
    "usuario.cuenta_eliminada": cuenta_eliminada,
    "cuenta.bloqueada": cuenta_bloqueada,
    "cuenta.desbloqueada": cuenta_desbloqueada,
    "transparencia.lote_sellado": lote_sellado,
    **regalos.SUSCRIPCIONES,
    **paises.SUSCRIPCIONES,
    **control.SUSCRIPCIONES,
}


def suscribir() -> None:
    for nombre, funcion in SUSCRIPCIONES.items():
        eventos.suscribir(nombre, funcion)
