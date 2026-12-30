"""Canal de la rifa (C28, R24): novedades del rifador para quienes compraron. Solo lectura para ellos.

- Existe un canal por rifa pública. Se crea al pasar la rifa a «en venta» (evento `rifa.estado_cambiado`) o,
  si la rifa ya estaba en venta, la primera vez que alguien lo abre.
- Solo publica el rifador de la rifa. Una novedad con teléfono, correo, enlace o dato de pago NO se publica con
  fragmentos ocultos: se rechaza para que la corrija (llega a muchas personas; R24 variante 5).
- Clover publica por su cuenta («Dato de Clover»): ventas cerradas, resultado del sorteo y los regalos ya recibidos
  que el rifador pidió mostrar (el alias y qué fue; nunca el comprobante, que trae cuentas y nombres).
- El rifador borra una novedad suya mientras la rifa siga en marcha: queda en la bitácora. Con el premio entregado o el
  canal cerrado ya no, porque lo que prometió es prueba.
- Al liquidarse o cancelarse la rifa, el canal se cierra: se sigue leyendo, no se publica.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros
from app.modulos.catalogo.modelos import Loteria
from app.modulos.rifas import azar
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_mensajes import filtro, fotos, reglas, sanciones, servicio, tarjetas, timbre
from app.modulos.social_mensajes.modelos import (
    Conversacion,
    EstadoConversacion,
    EstadoMensaje,
    Mensaje,
    TipoConversacion,
    TipoMensaje,
)
from app.modulos.sorteos.modelos import ResultadoSorteo

PROPOSITO_FOTO_NOVEDAD = "adjunto_mensaje"

_ERROR_NOVEDAD = {
    "telefono": (
        "NOVEDAD_CON_CONTACTO",
        "Quita el número de teléfono. Las novedades no pueden llevar datos de contacto.",
    ),
    "correo": ("NOVEDAD_CON_CONTACTO", "Quita el correo. Las novedades no pueden llevar datos de contacto."),
    "contacto": (
        "NOVEDAD_CON_CONTACTO",
        "Quita el enlace de contacto. Las novedades no pueden llevar datos de contacto.",
    ),
    "enlace_pago": ("NOVEDAD_CON_ENLACE", "Quita el enlace. Los boletos solo se pagan dentro de Clover."),
    "dato_pago": ("NOVEDAD_CON_ENLACE", "Quita el dato de pago. Los boletos solo se pagan dentro de Clover."),
}


def asegurar_canal(db: Session, rifa: Rifa) -> Conversacion:
    """Devuelve el canal de la rifa; lo crea si falta. Dos peticiones a la vez reciben el mismo. No hace commit."""
    buscar = select(Conversacion).where(Conversacion.tipo == TipoConversacion.CANAL, Conversacion.rifa_id == rifa.id)
    conv = db.scalar(buscar)
    if conv is not None:
        return conv
    conv = Conversacion(
        tipo=TipoConversacion.CANAL,
        rifa_id=rifa.id,
        creado_por=rifa.rifador_id,
        estado=EstadoConversacion.CERRADA
        if rifa.estado in tarjetas.ESTADOS_CANAL_CERRADO
        else EstadoConversacion.ACTIVA,
    )
    return servicio.crear_o_leer(db, conv, lambda: db.scalar(buscar))[0]


def _rifa_publica(db: Session, codigo: str) -> Rifa:
    rifa = tarjetas.rifa_por_codigo(db, codigo)
    if rifa is None or rifa.estado not in tarjetas.ESTADOS_PUBLICOS:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def abrir(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    """GET /rifas/{codigo}/canal: compradores con boleto y el rifador. Los demás: 404."""
    rifa = _rifa_publica(db, codigo)
    sanciones.exigir_no_expulsado(db, usuario)
    if rifa.rifador_id != usuario.id and not tarjetas.es_comprador(db, rifa.id, usuario.id):
        raise NoEncontrado("No encontramos el canal de esa rifa.", "CANAL_NO_ENCONTRADO")
    conv = asegurar_canal(db, rifa)
    db.commit()
    return servicio.detalle(db, usuario, str(conv.id))


def _rifa_del_rifador(db: Session, usuario: Usuario, codigo: str) -> Rifa:
    rifa = tarjetas.rifa_por_codigo(db, codigo)
    if rifa is None or rifa.rifador_id != usuario.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    if rifa.estado not in tarjetas.ESTADOS_PUBLICOS:
        raise ErrorClover("CANAL_NO_DISPONIBLE", "El canal se abre cuando la rifa sale a la venta.", 409)
    return rifa


def publicar_novedad(
    db: Session,
    usuario: Usuario,
    codigo: str,
    texto_crudo: str | None,
    titulo: str | None,
    foto_ref: str | None,
    id_cliente: str | None = None,
) -> Mensaje:
    rifa = _rifa_del_rifador(db, usuario, codigo)
    conv = asegurar_canal(db, rifa)
    db.commit()  # el canal existe aunque la novedad se rechace (el intento rechazado apunta a él)
    id_cliente = (id_cliente or "").strip()[:64] or None
    if id_cliente:
        ya = db.scalar(select(Mensaje).where(Mensaje.autor_id == usuario.id, Mensaje.id_cliente == id_cliente))
        if ya is not None:
            return ya
    if rifa.estado in tarjetas.ESTADOS_CANAL_CERRADO or conv.estado == EstadoConversacion.CERRADA:
        raise ErrorClover("CANAL_CERRADO", "Este canal está cerrado. Los compradores pueden seguir leyéndolo.", 409)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    texto = (texto_crudo or "").strip()
    titulo = (titulo or "").strip() or None
    desde = reloj.ahora() - timedelta(days=1)
    hechas = db.scalar(
        select(func.count()).where(
            Mensaje.autor_id == usuario.id, Mensaje.tipo == TipoMensaje.NOVEDAD, Mensaje.creado_en >= desde
        )
    )
    tope = int(reglas.parametro(db, "novedades_por_dia"))
    if (hechas or 0) >= tope:
        raise ErrorClover(
            "DEMASIADAS_NOVEDADES",
            f"Puedes publicar hasta {tope} novedades al día. Mañana puedes seguir.",
            429,
            detalles={"limite": tope},
        )
    if not texto:
        raise ErrorClover("NOVEDAD_VACIA", "Escribe la novedad antes de publicarla.", 422)
    maximo = int(reglas.parametro(db, "novedad_largo_maximo"))
    if len(texto) > maximo:
        raise ErrorClover(
            "NOVEDAD_MUY_LARGA", f"La novedad puede tener hasta {maximo} caracteres.", 422, detalles={"maximo": maximo}
        )
    if titulo and len(titulo) > 80:
        raise ErrorClover("TITULO_MUY_LARGO", "El título puede tener hasta 80 caracteres.", 422)
    res = filtro.filtrar(f"{titulo or ''}\n{texto}")
    if res.hubo_filtro:
        db.rollback()
        sanciones.registrar_intento(db, usuario.id, "canal_rechazado", conv.id)
        db.commit()
        codigo_error, mensaje = _ERROR_NOVEDAD[res.tipos[0]]
        raise ErrorClover(codigo_error, mensaje, 422, detalles={"tipos": res.tipos, "campo": "texto"})
    adjuntos = []
    if foto_ref:
        archivos.validar_referencia(db, foto_ref, usuario.id, {PROPOSITO_FOTO_NOVEDAD})
        adjuntos = [foto_ref]
    if id_cliente:  # con el candado de inserción: el mismo envío repetido a la vez no se publica dos veces
        db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": servicio.CANDADO_MENSAJES})
        ya = db.scalar(select(Mensaje).where(Mensaje.autor_id == usuario.id, Mensaje.id_cliente == id_cliente))
        if ya is not None:
            return ya
    m = servicio.insertar_mensaje(
        db, conv, usuario.id, TipoMensaje.NOVEDAD, texto, titulo=titulo, adjuntos=adjuntos, id_cliente=id_cliente
    )
    for ref in adjuntos:
        fotos.enviar_a_revision(db, conv, usuario.id, ref, m)
    eventos.publicar(
        db,
        "canal.novedad_publicada",
        {
            "mensaje_id": str(m.id),
            "conversacion_id": str(conv.id),
            "rifa_codigo": rifa.codigo,
            "rifador_id": str(usuario.id),
        },
    )
    auditoria.registrar(db, "canal.novedad_publicada", "mensaje", m.id, usuario, {"rifa_codigo": rifa.codigo})
    db.commit()
    timbre.tocar()
    return m


def borrar_novedad(db: Session, usuario: Usuario, codigo: str, mensaje_id: str) -> None:
    rifa = _rifa_del_rifador(db, usuario, codigo)
    conv = asegurar_canal(db, rifa)
    try:
        mid = uuid.UUID(mensaje_id)
    except ValueError as exc:
        raise NoEncontrado("No encontramos esa novedad.", "NOVEDAD_NO_ENCONTRADA") from exc
    m = db.get(Mensaje, mid)
    if m is None or m.conversacion_id != conv.id or m.tipo != TipoMensaje.NOVEDAD or m.autor_id != usuario.id:
        raise NoEncontrado("No encontramos esa novedad.", "NOVEDAD_NO_ENCONTRADA")
    if m.estado == EstadoMensaje.BORRADO:
        return
    if rifa.estado == EstadoRifa.PREMIO_ENTREGADO or rifa.estado in tarjetas.ESTADOS_CANAL_CERRADO:
        raise ErrorClover("NOVEDAD_NO_SE_BORRA", "La rifa ya terminó: las novedades quedan como están.", 409)
    fotos.retirar_de_mensaje(db, m)
    m.estado = EstadoMensaje.BORRADO
    m.cambiado_en = reloj.ahora()
    auditoria.registrar(db, "canal.novedad_borrada", "mensaje", m.id, usuario, {"rifa_codigo": rifa.codigo})
    db.commit()
    timbre.tocar()


# ---- Publicaciones de Clover (eventos del núcleo) ---------------------------------------------------------------


def _fecha(d: Any) -> str:
    return d.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y a las %H:%M") if d else ""


def _con_que(db: Session, rifa: Rifa) -> str:
    """«la Lotería de Medellín» o «número aleatorio»."""
    if azar.es_gna(rifa):
        return "número aleatorio"
    lo = db.get(Loteria, rifa.loteria_codigo) if rifa.loteria_codigo else None
    return f"la {lo.nombre}" if lo else "la lotería"


def _dato_clover(db: Session, conv: Conversacion, titulo: str, texto: str, datos: dict[str, Any]) -> Mensaje:
    return servicio.insertar_mensaje(db, conv, None, TipoMensaje.DATO_CLOVER, texto, titulo=titulo, datos=datos)


def al_cambiar_estado_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `rifa.estado_cambiado` (corre en la transacción del núcleo; no hace commit)."""
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None:
        return
    hacia = datos.get("hacia")
    if hacia == EstadoRifa.EN_VENTA:
        asegurar_canal(db, rifa)
        return
    conv = db.scalar(
        select(Conversacion).where(Conversacion.tipo == TipoConversacion.CANAL, Conversacion.rifa_id == rifa.id)
    )
    if conv is None:
        if hacia not in (EstadoRifa.VENTAS_CERRADAS,):
            return
        conv = asegurar_canal(db, rifa)
    if hacia == EstadoRifa.VENTAS_CERRADAS:
        ya = select(Mensaje.id).where(
            Mensaje.conversacion_id == conv.id,
            Mensaje.tipo == TipoMensaje.DATO_CLOVER,
            Mensaje.datos["evento"].astext == "ventas_cerradas",
        )
        if eventos.ya_paso(rifa.estado, hacia) or db.scalar(ya.limit(1)) is not None:
            return
        vendidos = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]
        cantidad = rifa.cantidad_boletos or 0
        _dato_clover(
            db,
            conv,
            "Ventas cerradas",
            f"Ventas cerradas: {vendidos:,} de {cantidad:,} boletos. El sorteo es el {_fecha(rifa.fecha_sorteo)} "
            f"con {_con_que(db, rifa)}.".replace(",", "."),
            {"evento": "ventas_cerradas", "vendidos": vendidos, "cantidad": cantidad},
        )
    elif hacia in (EstadoRifa.LIQUIDADA, EstadoRifa.CANCELADA) and conv.estado != EstadoConversacion.CERRADA:
        conv.estado = EstadoConversacion.CERRADA
    timbre.tocar()


def al_confirmar_sorteo(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `sorteo.confirmado`: Clover publica el resultado en el canal."""
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None:
        return
    conv = asegurar_canal(db, rifa)
    ganador = datos.get("numero_ganador")
    numero = numeros.formato_numero(int(ganador), rifa.cantidad_boletos) if ganador is not None else None
    resultado = datos.get("resultado") or {}
    mayor = resultado.get("numero") if isinstance(resultado, dict) else None
    texto = f"Resultado del sorteo con {_con_que(db, rifa)}."
    if mayor:
        texto += f" El premio mayor fue {mayor}."
    if numero and resultado == ResultadoSorteo.GANADOR_NO_VENDIDO:
        texto += f" El número {numero} no se vendió."
    elif numero:
        texto += f" Gana el boleto N.º {numero}."
    _dato_clover(db, conv, "Resultado del sorteo", texto, {"evento": "sorteo_confirmado", "numero_ganador": numero})
    timbre.tocar()


def al_cambiar_la_fecha(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `sorteo.reprogramado`: con lotería, el día nuevo y el motivo quedan en el canal."""
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None or not datos.get("cambio_id"):
        return
    conv = asegurar_canal(db, rifa)
    if conv.estado == EstadoConversacion.CERRADA:
        return
    nueva = datetime.fromisoformat(datos["nueva_fecha"]).astimezone(reloj.ZONA_NEGOCIO)
    _dato_clover(
        db,
        conv,
        "Nueva fecha del sorteo",
        f"El sorteo es el {nueva:%d/%m/%Y} a las {nueva:%H:%M}. {datos['motivo']}. Los boletos siguen valiendo.",
        {"evento": "sorteo_nueva_fecha", "fecha": datos["nueva_fecha"]},
    )
    timbre.tocar()


def al_recibirse_un_regalo(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `regalo.entrega_para_mostrar`: cuenta en el canal que un regalo ya se entregó."""
    rifa = db.get(Rifa, uuid.UUID(str(datos["rifa_id"])))
    if rifa is None or rifa.estado not in tarjetas.ESTADOS_PUBLICOS:
        return
    conv = asegurar_canal(db, rifa)
    cual = f"{datos['regalo']}-{datos['puesto']}"
    ya = select(Mensaje.id).where(
        Mensaje.conversacion_id == conv.id,
        Mensaje.tipo == TipoMensaje.DATO_CLOVER,
        Mensaje.datos["regalo"].astext == cual,
    )
    if conv.estado == EstadoConversacion.CERRADA or db.scalar(ya.limit(1)) is not None:
        return
    como = "Confirmó que lo recibió." if datos["quien"] == "ganador" else "Clover revisó la prueba de la entrega."
    _dato_clover(
        db,
        conv,
        "Regalo entregado",
        f"{datos['alias']} · {datos['regalo_de_uno']}. {como}",
        {"evento": "regalo_entregado", "regalo": cual},
    )
    timbre.tocar()
