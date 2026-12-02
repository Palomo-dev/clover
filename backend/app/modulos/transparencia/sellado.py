"""Sellado (pieza 1): huellas, lotes con árbol de Merkle, envío al sellador, reintentos y prueba completa.

Flujo: huella del boleto (A-09 o sustituto) → lote de `sello_lote_minutos` → raíz de Merkle → sellador (solo la raíz)
→ «sellando» → el trabajo completa la prueba → «sellado» con su bloque. Si el sellador falla, el lote se reintenta
solo con espera creciente; agotados los intentos queda para revisión de una persona; a las 24 h sin sello se avisa al
rifador y a la autoridad. El boleto sigue válido todo el tiempo (§7.1.5).
"""

import hashlib
import uuid
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import adaptadores, comun, merkle, pdf
from app.modulos.transparencia.adaptadores import ErrorAdaptador
from app.modulos.transparencia.modelos import (
    MAQUINA_LOTE,
    Ancla,
    EstadoAncla,
    EstadoLote,
    Huella,
    IntentoLote,
    ListaVendidos,
    Lote,
    OrigenHuella,
    TipoHuella,
)

log = structlog.get_logger()

VERSION_SUSTITUTA = "trn-1"


def ajustes(db: Session) -> dict[str, Any]:
    return {p["clave"]: comun.parametro(db, p["clave"]) for p in comun.PARAMETROS}


# ============================================================== huella del boleto


def tipo_sorteo(db: Session, rifa: Rifa) -> str:
    """A-11: si el núcleo ya tiene `rifas.tipo_sorteo`, manda ese; si no, el sustituto de este módulo."""
    del_nucleo = getattr(rifa, "tipo_sorteo", None)
    if del_nucleo:
        return str(del_nucleo)
    from app.modulos.transparencia.modelos import ConfigSorteo

    fila = db.get(ConfigSorteo, rifa.id)
    return fila.tipo_sorteo if fila else "loteria"


def titular_en_clave(titular_id: uuid.UUID) -> str:
    """El titular entra a la huella en clave: SHA-256 de su id interno. Nunca el nombre ni el documento."""
    return hashlib.sha256(f"clover-titular|{titular_id}".encode()).hexdigest()


def contenido_sustituto(db: Session, boleto: Boleto, rifa: Rifa) -> dict[str, Any]:
    """Contenido canónico de la huella mientras el núcleo no publique la suya (A-09)."""
    cifras = comun.cifras(db, rifa.cantidad_boletos)
    pago_ref = db.scalar(select(Pago.referencia).where(Pago.id == boleto.pago_id)) if boleto.pago_id else None
    tipo = tipo_sorteo(db, rifa)
    return {
        "v": VERSION_SUSTITUTA,
        "codigo": boleto.codigo_verificacion,
        "rifa": rifa.codigo,
        "numero": comun.numero_texto(boleto.numero, cifras),
        "titular": titular_en_clave(boleto.titular_id),
        "venta": comun.iso(boleto.emitido_en),
        "valor": boleto.precio_pagado,
        "tipo_sorteo": tipo,
        "loteria": rifa.loteria_codigo if tipo == "loteria" else None,
        "sorteo": comun.iso(rifa.fecha_sorteo),
        "autorizacion": rifa.numero_autorizacion,
        "pago": pago_ref,
        "municipio": None,  # A-08 (municipio DANE de la compra) aún no existe en el núcleo
    }


def _visible(db: Session, boleto: Boleto, rifa: Rifa) -> dict[str, Any]:
    cifras = comun.cifras(db, rifa.cantidad_boletos)
    return {
        "codigo": boleto.codigo_verificacion,
        "rifa": rifa.nombre_premio,
        "numero": comun.numero_texto(boleto.numero, cifras),
        "titular": boleto.titular_nombre_publico,
        "valor": boleto.precio_pagado,
        "venta": comun.fecha_hora(boleto.emitido_en),
    }


def generar_pdf(db: Session, boleto: Boleto, rifa: Rifa, h: Huella) -> bytes:
    visible = _visible(db, boleto, rifa)
    url = str(comun.parametro(db, "verificador_url")).format(codigo=boleto.codigo_verificacion, huella=h.huella)
    lineas = [
        "Boleto Clover",
        f"Rifa: {visible['rifa']}",
        f"Numero: {visible['numero']}",
        f"Titular: {visible['titular']}",
        f"Codigo de verificacion: {boleto.codigo_verificacion}",
        f"Valor: $ {comun.miles(boleto.precio_pagado)}",
        f"Vendido: {visible['venta']}",
        f"Sorteo: {comun.fecha_hora(rifa.fecha_sorteo)}",
        f"Autorizacion: {rifa.numero_autorizacion or '-'}",
        f"Huella (SHA-256): {h.huella}",
        f"Verificador (QR): {url}",
        "Juega con responsabilidad. +18.",
    ]
    return pdf.generar(lineas, h.contenido, visible, h.version)


def registrar_huella_boleto(db: Session, boleto: Boleto) -> Huella:
    """Idempotente. Usa la huella del núcleo si existe (A-09); si no, el sustituto."""
    existente = db.scalar(select(Huella).where(Huella.boleto_id == boleto.id))
    if existente is not None:
        return existente
    rifa = db.get(Rifa, boleto.rifa_id)
    if rifa is None:
        raise NoEncontrado("No encontramos la rifa del boleto.")
    huella_nucleo = getattr(boleto, "hash_boleto", None)
    if huella_nucleo:
        contenido = getattr(boleto, "contenido_hash", None) or {}
        h = Huella(
            tipo=TipoHuella.BOLETO,
            referencia=boleto.codigo_verificacion,
            boleto_id=boleto.id,
            rifa_id=rifa.id,
            huella=str(huella_nucleo).lower(),
            version=str(getattr(boleto, "version_hash", None) or "nucleo"),
            origen=OrigenHuella.NUCLEO,
            contenido=contenido if isinstance(contenido, dict) else {"nucleo": contenido},
            calculada_en=reloj.ahora(),
        )
    else:
        contenido = contenido_sustituto(db, boleto, rifa)
        h = Huella(
            tipo=TipoHuella.BOLETO,
            referencia=boleto.codigo_verificacion,
            boleto_id=boleto.id,
            rifa_id=rifa.id,
            huella=comun.huella_de(contenido),
            version=VERSION_SUSTITUTA,
            origen=OrigenHuella.SUSTITUTO,
            contenido=contenido,
            calculada_en=reloj.ahora(),
        )
    db.add(h)
    db.flush()
    h.hash_pdf = comun.sha256_hex(generar_pdf(db, boleto, rifa, h))
    return h


def registrar_documento(
    db: Session, tipo: TipoHuella, referencia: str, rifa_id: uuid.UUID | None, contenido: dict[str, Any]
) -> Huella:
    """Huella de un documento propio (lista de vendidos, acta, grabación). Idempotente por (tipo, referencia)."""
    existente = db.scalar(select(Huella).where(Huella.tipo == tipo, Huella.referencia == referencia))
    if existente is not None:
        return existente
    h = Huella(
        tipo=tipo,
        referencia=referencia,
        rifa_id=rifa_id,
        huella=comun.huella_de(contenido),
        version=VERSION_SUSTITUTA,
        origen=OrigenHuella.MODULO,
        contenido=contenido,
        calculada_en=reloj.ahora(),
    )
    db.add(h)
    db.flush()
    return h


def al_cambiar_pago(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `pago.estado_cambiado`: al aprobarse un pago, guarda la huella de sus boletos (sin commit)."""
    if datos.get("hacia") != "aprobado" or not datos.get("referencia"):
        return
    pago_id = db.scalar(select(Pago.id).where(Pago.referencia == datos["referencia"]))
    if pago_id is None:
        return
    for b in db.scalars(select(Boleto).where(Boleto.pago_id == pago_id)):
        registrar_huella_boleto(db, b)


def registrar_boletos_pendientes(db: Session, limite: int = 2000) -> int:
    """Barrido: todo boleto emitido sin huella (por si el evento no llegó). Sin commit."""
    pendientes = list(
        db.scalars(
            select(Boleto)
            .outerjoin(Huella, Huella.boleto_id == Boleto.id)
            .where(Huella.id.is_(None))
            .order_by(Boleto.emitido_en)
            .limit(limite)
        )
    )
    for b in pendientes:
        registrar_huella_boleto(db, b)
    return len(pendientes)


# ============================================================== lista de vendidos sellada


def numeros_vendidos(db: Session, rifa_id: uuid.UUID) -> list[int]:
    return sorted(
        db.scalars(
            select(Boleto.numero).where(Boleto.rifa_id == rifa_id, Boleto.estado != EstadoBoleto.ANULADO).distinct()
        )
    )


def sellar_lista_vendidos(db: Session, rifa: Rifa) -> ListaVendidos:
    """Al cierre de ventas, en toda rifa (también con lotería). Idempotente: la lista se sella una sola vez."""
    existente = db.scalar(select(ListaVendidos).where(ListaVendidos.rifa_id == rifa.id))
    if existente is not None:
        return existente
    vendidos = numeros_vendidos(db, rifa.id)
    cifras = comun.cifras(db, rifa.cantidad_boletos)
    cerrada = rifa.ventas_cerradas_en or reloj.ahora()
    contenido = {
        "v": VERSION_SUSTITUTA,
        "tipo": "lista_vendidos",
        "rifa": rifa.codigo,
        "emitidos": rifa.cantidad_boletos,
        "cifras": cifras,
        "cerrada_en": comun.iso(cerrada),
        "vendidos": [comun.numero_texto(n, cifras) for n in vendidos],
    }
    h = registrar_documento(db, TipoHuella.LISTA_VENDIDOS, rifa.codigo, rifa.id, contenido)
    lista = ListaVendidos(
        rifa_id=rifa.id,
        huella_id=h.id,
        emitidos=rifa.cantidad_boletos or 0,
        vendidos=len(vendidos),
        cerrada_en=cerrada,
    )
    db.add(lista)
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.lista_vendidos_sellada",
        "rifa",
        rifa.codigo,
        None,
        {"huella": h.huella, "vendidos": len(vendidos), "emitidos": rifa.cantidad_boletos},
    )
    eventos.publicar(
        db,
        "transparencia.lista_sellada",
        {"rifa_codigo": rifa.codigo, "rifa_id": str(rifa.id), "huella": h.huella, "vendidos": len(vendidos)},
    )
    return lista


def al_cambiar_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `rifa.estado_cambiado`: al cerrar ventas, sella la lista de vendidos (sin commit)."""
    if datos.get("hacia") != "ventas_cerradas":
        return
    rifa = db.get(Rifa, uuid.UUID(datos["rifa_id"]))
    if rifa is not None:
        sellar_lista_vendidos(db, rifa)


def sellar_listas_pendientes(db: Session) -> int:
    """Barrido: rifas con ventas cerradas (o después) sin lista sellada."""
    from app.modulos.rifas.modelos import EstadoRifa

    estados = [
        EstadoRifa.VENTAS_CERRADAS,
        EstadoRifa.GANADOR_NO_VENDIDO,
        EstadoRifa.SORTEADA,
        EstadoRifa.PREMIO_ENTREGADO,
        EstadoRifa.LIQUIDADA,
    ]
    rifas = list(
        db.scalars(
            select(Rifa)
            .outerjoin(ListaVendidos, ListaVendidos.rifa_id == Rifa.id)
            .where(Rifa.estado.in_(estados), ListaVendidos.id.is_(None))
        )
    )
    for r in rifas:
        sellar_lista_vendidos(db, r)
    return len(rifas)


def lista_de(db: Session, rifa_id: uuid.UUID) -> tuple[ListaVendidos, Huella] | None:
    lista = db.scalar(select(ListaVendidos).where(ListaVendidos.rifa_id == rifa_id))
    if lista is None:
        return None
    return lista, db.get(Huella, lista.huella_id)  # type: ignore[return-value]


# ============================================================== lotes


def _inicio_ventana(instante: datetime, minutos: int) -> datetime:
    t = reloj.en_zona(instante)
    base = t.replace(second=0, microsecond=0)
    return base - timedelta(minutes=base.minute % max(1, minutos))


def armar_lotes(db: Session, forzar: bool = False) -> int:
    """Agrupa en lotes las huellas sin lote cuya ventana ya cerró (o todas si `forzar`). Sin commit."""
    minutos = int(comun.parametro(db, "sello_lote_minutos"))
    corte = _inicio_ventana(reloj.ahora(), minutos)
    q = select(Huella).where(Huella.lote_id.is_(None))
    if not forzar:
        q = q.where(Huella.calculada_en < corte)
    huellas = list(db.scalars(q.order_by(Huella.calculada_en, Huella.referencia).with_for_update()))
    if not huellas:
        return 0
    grupos: dict[datetime, list[Huella]] = defaultdict(list)
    for h in huellas:
        grupos[_inicio_ventana(h.calculada_en, minutos)].append(h)
    sellador = adaptadores.sellador()
    for desde, grupo in sorted(grupos.items()):
        raiz, pruebas = merkle.construir([h.huella for h in grupo])
        lote = Lote(
            desde=desde,
            hasta=desde + timedelta(minutes=minutos),
            cantidad=len(grupo),
            raiz=raiz,
            estado=EstadoLote.PENDIENTE,
            adaptador=sellador.nombre,
            creado_en=reloj.ahora(),
        )
        db.add(lote)
        db.flush()
        for i, (h, prueba) in enumerate(zip(grupo, pruebas, strict=True)):
            h.lote_id = lote.id
            h.indice = i
            h.prueba = list(prueba)
    db.flush()
    return len(grupos)


def _espera(ajustes_: dict[str, Any], intento: int) -> timedelta:
    escalones = list(ajustes_["sello_reintentos_minutos"]) or [10]
    return timedelta(minutes=int(escalones[min(intento - 1, len(escalones) - 1)]))


def _enviar_lote(db: Session, lote: Lote, ajustes_: dict[str, Any], actor: Usuario | None = None) -> bool:
    sellador = adaptadores.sellador()
    ahora = reloj.ahora()
    lote.intentos += 1
    try:
        envio = sellador.enviar(bytes.fromhex(lote.raiz), ajustes_)
    except (ErrorAdaptador, OSError, TimeoutError) as exc:
        lote.ultimo_error = str(exc)[:500]
        db.add(
            IntentoLote(
                lote_id=lote.id,
                numero=lote.intentos,
                en=ahora,
                resultado="falla",
                error=lote.ultimo_error,
                manual_por=getattr(actor, "id", None),
            )
        )
        maximo = int(ajustes_["sello_intentos_maximos"])
        if lote.estado != EstadoLote.FALLA:
            MAQUINA_LOTE.validar(lote.estado, EstadoLote.FALLA)
            lote.estado = EstadoLote.FALLA
        if lote.intentos >= maximo:
            MAQUINA_LOTE.validar(lote.estado, EstadoLote.REVISION)
            lote.estado = EstadoLote.REVISION
            lote.proximo_intento_en = None
        else:
            lote.proximo_intento_en = ahora + _espera(ajustes_, lote.intentos)
        auditoria.registrar(
            db,
            "transparencia.lote_falla",
            "lote",
            lote.codigo,
            actor,
            {"intento": lote.intentos, "error": lote.ultimo_error, "estado": lote.estado},
        )
        return False
    MAQUINA_LOTE.validar(lote.estado, EstadoLote.SELLANDO)
    lote.estado = EstadoLote.SELLANDO
    lote.proximo_intento_en = None
    lote.ultimo_error = None
    revision = int(ajustes_["ots_revision_minutos"]) if sellador.es_real else 0
    db.add(
        Ancla(
            lote_id=lote.id,
            adaptador=sellador.nombre,
            cadena=sellador.cadena,
            estado=EstadoAncla.PENDIENTE,
            id_anchor=envio.id_anchor,
            ots=envio.ots,
            hash_ots=comun.sha256_hex(envio.ots) if envio.ots else None,
            calendarios=envio.calendarios,
            enviado_en=ahora,
            proxima_revision_en=ahora + timedelta(minutes=revision),
        )
    )
    db.add(
        IntentoLote(
            lote_id=lote.id, numero=lote.intentos, en=ahora, resultado="ok", manual_por=getattr(actor, "id", None)
        )
    )
    if actor is not None or lote.intentos > 1:
        auditoria.registrar(db, "transparencia.lote_enviado", "lote", lote.codigo, actor, {"intento": lote.intentos})
    return True


def enviar_lotes(db: Session) -> int:
    """Envía los lotes pendientes y reintenta los que fallaron cuando les toca. Sin commit."""
    ahora = reloj.ahora()
    ajustes_ = ajustes(db)
    lotes = list(
        db.scalars(
            select(Lote)
            .where(
                (Lote.estado == EstadoLote.PENDIENTE)
                | ((Lote.estado == EstadoLote.FALLA) & (Lote.proximo_intento_en <= ahora))
            )
            .order_by(Lote.id)
            .with_for_update()
        )
    )
    enviados = 0
    for lote in lotes:
        if _enviar_lote(db, lote, ajustes_):
            enviados += 1
    db.flush()
    return enviados


def completar_sellos(db: Session) -> int:
    """Pide la prueba completa de los lotes «sellando» cuando les toca. Sin commit."""
    ahora = reloj.ahora()
    ajustes_ = ajustes(db)
    sellador = adaptadores.sellador()
    anclas = list(
        db.scalars(
            select(Ancla)
            .where(
                Ancla.estado == EstadoAncla.PENDIENTE,
                Ancla.adaptador == sellador.nombre,
                Ancla.proxima_revision_en <= ahora,
            )
            .with_for_update()
        )
    )
    completados = 0
    for ancla in anclas:
        ancla.revisado_en = ahora
        try:
            resultado = sellador.completar(ancla.id_anchor, ancla.ots, ancla.enviado_en, ajustes_)
        except (ErrorAdaptador, OSError, TimeoutError) as exc:
            log.warning("sello_sin_completar", ancla=str(ancla.id), error=str(exc))
            resultado = None
        revision = int(ajustes_["ots_revision_minutos"]) if sellador.es_real else 0
        ancla.proxima_revision_en = ahora + timedelta(minutes=revision)
        if resultado is None:
            continue
        if resultado.ots is not None and resultado.ots != ancla.ots:
            ancla.ots = resultado.ots
            ancla.hash_ots = comun.sha256_hex(resultado.ots)
        if resultado.altura is None:
            continue
        ancla.estado = EstadoAncla.CONFIRMADO
        ancla.altura_block = resultado.altura
        ancla.fecha_bloque = resultado.fecha_bloque
        ancla.confirmado_en = ahora
        ancla.url = sellador.url_bloque(resultado.altura, ajustes_)
        lote = db.get(Lote, ancla.lote_id)
        if lote is not None and lote.estado == EstadoLote.SELLANDO:
            MAQUINA_LOTE.validar(lote.estado, EstadoLote.SELLADO)
            lote.estado = EstadoLote.SELLADO
            lote.sellado_en = ahora
            eventos.publicar(
                db,
                "transparencia.lote_sellado",
                {
                    "lote": lote.codigo,
                    "cadena": ancla.cadena,
                    "altura_block": ancla.altura_block,
                    "id_anchor": ancla.id_anchor,
                    "url": ancla.url,
                    "cantidad": lote.cantidad,
                },
            )
        completados += 1
    db.flush()
    return completados


def avisar_demoras(db: Session) -> int:
    """A las `sello_horas_aviso_demora` horas sin sello: aviso al rifador y a la autoridad, una vez por lote."""
    horas = int(comun.parametro(db, "sello_horas_aviso_demora"))
    limite = reloj.ahora() - timedelta(hours=horas)
    lotes = list(
        db.scalars(
            select(Lote).where(
                Lote.estado.in_([EstadoLote.PENDIENTE, EstadoLote.FALLA, EstadoLote.REVISION, EstadoLote.SELLANDO]),
                Lote.aviso_demora_en.is_(None),
                Lote.desde < limite,
            )
        )
    )
    correo = str(comun.parametro(db, "correo_autoridad"))
    for lote in lotes:
        rifas = list(
            db.scalars(select(Rifa).join(Huella, Huella.rifa_id == Rifa.id).where(Huella.lote_id == lote.id).distinct())
        )
        texto = (
            f"El lote {lote.codigo} ({lote.cantidad} huellas) lleva más de {horas} horas sin sello público. "
            "Los boletos siguen siendo válidos; Clover lo está revisando."
        )
        notificador().enviar(db, "correo", correo, f"Sello demorado: {lote.codigo}", texto)
        for r in rifas:
            rifador = db.get(Usuario, r.rifador_id)
            if rifador is not None and rifador.correo:
                notificador().enviar(db, "correo", rifador.correo, "Algunos boletos tienen el sello demorado", texto)
        lote.aviso_demora_en = reloj.ahora()
        auditoria.registrar(
            db, "transparencia.sello_demorado", "lote", lote.codigo, None, {"horas": horas, "rifas": len(rifas)}
        )
        eventos.publicar(db, "transparencia.sello_demorado", {"lote": lote.codigo, "rifas": [r.codigo for r in rifas]})
    db.flush()
    return len(lotes)


def trabajo_sellos(db: Session) -> int:
    """Trabajo en segundo plano: huellas que falten, listas al cierre, lotes, envíos, pruebas y avisos."""
    total = registrar_boletos_pendientes(db) + sellar_listas_pendientes(db)
    total += armar_lotes(db) + enviar_lotes(db) + completar_sellos(db) + avisar_demoras(db)
    db.commit()
    return total


def lote_por_codigo(db: Session, codigo: str, bloquear: bool = False) -> Lote:
    try:
        numero = int(codigo.upper().removeprefix("L-"))
    except ValueError:
        raise NoEncontrado("No encontramos ese lote.", "LOTE_NO_ENCONTRADO") from None
    q = select(Lote).where(Lote.id == numero)
    if bloquear:
        q = q.with_for_update()
    lote = db.scalar(q)
    if lote is None:
        raise NoEncontrado("No encontramos ese lote.", "LOTE_NO_ENCONTRADO")
    return lote


def reintentar(db: Session, codigo: str, actor: Usuario) -> Lote:
    lote = lote_por_codigo(db, codigo, bloquear=True)
    if lote.estado not in (EstadoLote.FALLA, EstadoLote.REVISION, EstadoLote.PENDIENTE):
        raise ErrorClover("LOTE_SIN_FALLA", "Solo se reintenta un lote pendiente o con falla.", 409)
    _enviar_lote(db, lote, ajustes(db), actor)
    db.commit()
    return lote


def marcar_revision(db: Session, codigo: str, actor: Usuario) -> Lote:
    lote = lote_por_codigo(db, codigo, bloquear=True)
    if lote.estado not in (EstadoLote.FALLA, EstadoLote.REVISION):
        raise ErrorClover("LOTE_SIN_FALLA", "Solo se marca para revisión un lote con falla.", 409)
    if lote.estado != EstadoLote.REVISION:
        MAQUINA_LOTE.validar(lote.estado, EstadoLote.REVISION)
    lote.estado = EstadoLote.REVISION
    lote.proximo_intento_en = None
    lote.marcado_revision_por = actor.id
    auditoria.registrar(db, "transparencia.lote_revision", "lote", lote.codigo, actor, {"intentos": lote.intentos})
    db.commit()
    return lote


# ============================================================== estado y prueba de una huella


def ancla_de(db: Session, lote_id: int | None) -> Ancla | None:
    if lote_id is None:
        return None
    return db.scalar(select(Ancla).where(Ancla.lote_id == lote_id).order_by(Ancla.enviado_en.desc()).limit(1))


def estado_sello(db: Session, h: Huella) -> dict[str, Any]:
    """Estado del sello de una huella para las mesas: pendiente | sellando | sellado | demorado."""
    lote = db.get(Lote, h.lote_id) if h.lote_id else None
    ancla = ancla_de(db, h.lote_id)
    ajustes_ = ajustes(db)
    if lote is None or lote.estado == EstadoLote.PENDIENTE:
        estado = "pendiente"
    elif lote.estado == EstadoLote.SELLADO:
        estado = "sellado"
    elif lote.estado == EstadoLote.SELLANDO:
        estado = "sellando"
    else:
        estado = "demorado"
    sellador = adaptadores.sellador()
    textos = {
        "pendiente": "Huella guardada: entra al próximo lote",
        "sellando": "Sellando: tu boleto ya es válido",
        "sellado": "Sellado",
        "demorado": "El sello público se está demorando",
    }
    salida: dict[str, Any] = {
        "estado": estado,
        "estado_texto": textos[estado],
        "huella": h.huella,
        "huella_corta": comun.corta(h.huella),
        "huella_grupos": comun.en_grupos(h.huella),
        "huella_guardada_en": comun.iso(h.calculada_en),
        "huella_guardada_texto": comun.fecha_hora(h.calculada_en),
        "origen_huella": h.origen,
        "version": h.version,
        "registro": ancla.cadena if ancla else getattr(sellador, "cadena", None),
        "registro_texto": _cadena_texto(ancla.adaptador if ancla else sellador.nombre),
        "ensayo": not (ancla.adaptador == "opentimestamps" if ancla else getattr(sellador, "es_real", False)),
        "lote": lote.codigo if lote else None,
        "sellado_junto_con": (lote.cantidad - 1) if lote else None,
        "raiz": lote.raiz if lote else None,
        "prueba_merkle": h.prueba,
        "transaccion": ancla.id_anchor if ancla else None,
        "transaccion_corta": comun.corta(ancla.id_anchor) if ancla else None,
        "enviado_en": comun.iso(ancla.enviado_en) if ancla else None,
        "enviado_texto": comun.fecha_hora(ancla.enviado_en) if ancla else None,
        "bloque": ancla.altura_block if ancla else None,
        "bloque_texto": comun.miles(ancla.altura_block) if ancla and ancla.altura_block else None,
        "fecha_bloque": comun.iso(ancla.fecha_bloque) if ancla else None,
        "sellado_en": comun.iso(ancla.confirmado_en) if ancla else None,
        "sellado_texto": comun.fecha_hora(ancla.confirmado_en) if ancla else None,
        "confirmacion": (ancla.estado if ancla else "pendiente"),
        "url_bloque": ancla.url if ancla else None,
        "tiene_ots": bool(ancla and ancla.ots),
        "intentos": lote.intentos if lote else 0,
        "intentos_maximos": int(ajustes_["sello_intentos_maximos"]),
        "proximo_intento_en": comun.iso(lote.proximo_intento_en) if lote else None,
        "proximo_intento_texto": comun.hora_seg(lote.proximo_intento_en)[:5]
        if lote and lote.proximo_intento_en
        else None,
        "aviso_horas": int(ajustes_["sello_horas_aviso_demora"]),
    }
    return salida


def _cadena_texto(adaptador: str) -> str:
    return {"opentimestamps": "Registro público de Bitcoin, con OpenTimestamps"}.get(
        adaptador, "Registro de ensayo (simulado: no es una cadena pública)"
    )


def prueba_valida(db: Session, h: Huella) -> bool:
    """La prueba de Merkle de la huella llega a la raíz de su lote."""
    if h.lote_id is None or h.prueba is None:
        return False
    lote = db.get(Lote, h.lote_id)
    return lote is not None and merkle.verificar(h.huella, h.prueba, lote.raiz)


def ots_de(db: Session, h: Huella) -> bytes | None:
    """`.ots` de la huella (boleto o documento): su camino de Merkle + el sello del lote. Solo con OpenTimestamps."""
    ancla = ancla_de(db, h.lote_id)
    if ancla is None or not ancla.ots or h.prueba is None:
        return None
    if ancla.adaptador == "opentimestamps":
        from app.modulos.transparencia.adaptadores.sello_ots import SelladorOpenTimestamps

        return SelladorOpenTimestamps().ots_boleto(h.huella, h.prueba, ancla.ots)
    return None


def resumen_rifa(db: Session, rifa_id: uuid.UUID) -> dict[str, Any]:
    """Cuántos boletos de la rifa están sellados, sellando, pendientes y demorados (TR3)."""
    filas = db.execute(
        select(Lote.estado, func.count(Huella.id))
        .select_from(Huella)
        .outerjoin(Lote, Lote.id == Huella.lote_id)
        .where(Huella.rifa_id == rifa_id, Huella.tipo == TipoHuella.BOLETO)
        .group_by(Lote.estado)
    ).all()
    c = {"sellado": 0, "sellando": 0, "pendiente": 0, "demorado": 0}
    for estado, n in filas:
        if estado == EstadoLote.SELLADO:
            c["sellado"] += n
        elif estado == EstadoLote.SELLANDO:
            c["sellando"] += n
        elif estado in (EstadoLote.FALLA, EstadoLote.REVISION):
            c["demorado"] += n
        else:
            c["pendiente"] += n
    return c
