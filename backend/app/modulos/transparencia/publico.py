"""Página pública del sorteo (TC4, TC5; §3.3.3.1 p. 35), su prueba (TC3; §8.2 p. 54–55) y la comprobación de la
autoridad (TA4a)."""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import Rifa
from app.modulos.sorteos import fechas
from app.modulos.sorteos.modelos import EstadoSorteo
from app.modulos.sorteos.modelos import Sorteo as SorteoNucleo
from app.modulos.transparencia import adaptadores, autoridad, comun, sellado, sorteo, transmision
from app.modulos.transparencia.modelos import Acta, SorteoGna, TipoSorteo

E = sorteo.E


def _rifa_publica(db: Session, rifa: Rifa) -> dict[str, Any]:
    perfil = db.get(PerfilRifador, rifa.rifador_id)
    lista = sellado.lista_de(db, rifa.id)
    return {
        "codigo": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "rifador": perfil.nombre_titular if perfil else None,
        "ciudad": perfil.ciudad if perfil else None,
        "autorizacion": rifa.numero_autorizacion,
        "boletos": rifa.cantidad_boletos,
        "vendidos": lista[0].vendidos if lista else None,
        "valor_boleto": rifa.precio_boleto,
        "premio": rifa.valor_premio,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
        "fecha_sorteo": comun.iso(fechas.vigente(db, rifa)),
        "cierre_ventas": comun.iso(rifa.cierre_ventas_en),
        "cierre_ventas_texto": comun.fecha_hora(rifa.cierre_ventas_en),
        "estado": rifa.estado,
    }


def _regla_loteria(db: Session, rifa: Rifa) -> str:
    """«las 3 últimas cifras del número del premio mayor»; con 100.000 boletos, también la serie."""
    params = catalogo.parametros(db)
    regla = params.reglas_sorteo.get(rifa.cantidad_boletos or 0)
    return catalogo.descripcion_regla(regla) if regla else "las últimas cifras del premio mayor"


def _regla(db: Session, rifa: Rifa, tipo: str) -> dict[str, Any]:
    cifras = comun.cifras(db, rifa.cantidad_boletos)
    if tipo == TipoSorteo.LOTERIA:
        return {
            "tipo": "loteria",
            "titulo": f"Esta rifa se sortea con la lotería ({rifa.loteria_codigo})",
            "cifras": cifras,
            "explicacion": f"Gana el boleto que coincide con {_regla_loteria(db, rifa)}.",
            "transmision_obligatoria": False,
            "nota": "Con lotería la norma no exige transmisión (§2.2 p. 22: la pide para los sorteos con número "
            "aleatorio). El número ganador lo registra el rifador y Clover lo compara con dos fuentes.",
        }
    universo = str(comun.parametro(db, "gna_universo"))
    return {
        "tipo": "gna",
        "titulo": "Un número que nadie puede elegir",
        "cifras": cifras,
        "universo": universo,
        "pasos": [
            "Se cierra la lista: al cierre de ventas sellamos la lista de boletos vendidos. Nadie puede agregar ni "
            "quitar uno.",
            "El número sale en vivo: a la hora autorizada el sistema pide el número solo, con una prueba de que nadie "
            "lo tocó.",
            f"Las últimas {cifras} cifras: si ese boleto se vendió, gana.",
        ],
        "sin_vender": "No hay ganador en ese intento. El sorteo queda «próximo a reprogramar» y "
        + ("el rifador pide una nueva fecha a la autoridad." if autoridad.aplica(rifa) else "se pone una nueva fecha.")
        + " Tu boleto sigue participando.",
        "variante": "Sortear entre todos los números emitidos, como dice la norma (p. 36). La otra opción, sortear "
        "solo entre los vendidos, evita reprogramar pero hay que preguntarla a Coljuegos.",
        "transmision_obligatoria": True,
    }


def _tus_boletos(db: Session, rifa: Rifa, usuario: Usuario | None, cifras: int) -> list[str]:
    if usuario is None:
        return []
    return [
        comun.numero_boleto(n, cifras) or ""
        for n in db.scalars(
            select(Boleto.numero)
            .where(Boleto.rifa_id == rifa.id, Boleto.titular_id == usuario.id, Boleto.estado != EstadoBoleto.ANULADO)
            .order_by(Boleto.numero)
        )
    ]


def _momento(s: SorteoGna) -> str:
    if s.estado in (E.PROGRAMADO, E.ARMANDO, E.ARMADO):
        return "antes"
    if s.estado in (E.SOLICITADO, E.SIN_RESPUESTA):
        return "en_vivo"
    if s.estado == E.GANADOR:
        return "resultado"
    if s.estado == E.SIN_VENDER:
        return "sin_vender"
    return "reprogramar"


def _detalle_solicitud(s: SorteoGna) -> str | None:
    """Con el número propio la ronda del faro se conoce desde que se arma: cualquiera la puede esperar."""
    generador = adaptadores.generador_de(s.generador)
    if hasattr(generador, "ronda_del_sorteo") and s.semilla:
        return f"ronda {comun.miles(generador.ronda_del_sorteo(s.semilla, s.solicitud_ref))} del faro público"
    return f"transacción {comun.corta(s.solicitud_ref)}" if s.solicitud_ref else None


def _pasos_publicos(db: Session, rifa: Rifa, s: SorteoGna) -> list[dict[str, Any]]:
    lista = sellado.lista_de(db, rifa.id)
    recibido = s.recibido_en is not None
    return [
        {
            "paso": 1,
            "titulo": "Lista de vendidos sellada",
            "hecho": lista is not None,
            "detalle": f"{comun.miles(lista[0].vendidos)} boletos · huella {comun.corta(lista[1].huella)}"
            if lista
            else None,
        },
        {
            "paso": 2,
            "titulo": "Número pedido",
            "hecho": s.solicitud_en is not None,
            "hora": comun.hora_seg(s.solicitud_en),
            "detalle": _detalle_solicitud(s),
        },
        {
            "paso": 3,
            "titulo": "Número recibido con su prueba" if recibido else "Esperando el número con su prueba",
            "hecho": recibido,
            "hora": comun.hora_seg(s.recibido_en),
            "detalle": None if recibido else "La red confirma la solicitud antes de responder.",
        },
        {
            "paso": 4,
            "titulo": "Boleto ganador",
            "hecho": recibido,
            "detalle": f"Las últimas {s.cifras} cifras del número.",
        },
    ]


def pagina_sorteo(db: Session, codigo: str, usuario: Usuario | None) -> dict[str, Any]:
    """Página pública del sorteo de una rifa (enlace único, §3.3.3.1 p. 35)."""
    rifa = comun.rifa_por_codigo(db, codigo)
    if rifa.estado not in sorteo.ESTADOS_RIFA_CON_SORTEO:
        raise NoEncontrado("Esta rifa todavía no tiene sorteo público.", "SORTEO_NO_PUBLICO")
    tipo = sellado.tipo_sorteo(db, rifa)
    cifras = comun.cifras(db, rifa.cantidad_boletos)
    base: dict[str, Any] = {
        "enlace": str(comun.parametro(db, "sorteo_pagina_publica_url")).format(rifa=rifa.codigo),
        "dominio_nota": "La norma pide esta página en el dominio del operador tecnológico (p. 35; DUDAS D-28).",
        "rifa": _rifa_publica(db, rifa),
        "tipo_sorteo": tipo,
        "regla": _regla(db, rifa, tipo),
        "tus_boletos": _tus_boletos(db, rifa, usuario, cifras),
        "aviso_legal": "+18 · Juega con responsabilidad",
    }
    if tipo == TipoSorteo.LOTERIA:
        intentos = list(
            db.scalars(
                select(SorteoNucleo).where(SorteoNucleo.rifa_id == rifa.id).order_by(SorteoNucleo.intento.desc())
            )
        )
        nucleo = intentos[0] if intentos else None
        # Salió un número sin vender: el que viene es otro intento, y el que ya jugó no se pierde de vista.
        previo = next((x for x in intentos[1:] if x.estado == EstadoSorteo.CONFIRMADO), None)
        base["loteria"] = {
            "loteria": rifa.loteria_codigo,
            "fecha": comun.iso(nucleo.fecha_sorteo if nucleo else rifa.fecha_sorteo),
            "intento": nucleo.intento if nucleo else 1,
            "estado": nucleo.estado if nucleo else None,
            "numero_ganador": comun.numero_boleto(nucleo.numero_ganador, cifras) if nucleo else None,
            "resultado": nucleo.resultado if nucleo else None,
            "anterior": {
                "intento": previo.intento,
                "fecha": comun.iso(previo.fecha_sorteo),
                "numero_ganador": comun.numero_boleto(previo.numero_ganador, cifras),
                "resultado": previo.resultado,
            }
            if previo
            else None,
            "resultados_url": catalogo.pagina_de_resultados(db, rifa.loteria_codigo),
        }
        lista = sellado.lista_de(db, rifa.id)
        base["lista_vendidos"] = {"huella": lista[1].huella, "vendidos": lista[0].vendidos} if lista else None
        return base
    s = sorteo.asegurar_sorteo(db, rifa)
    db.commit()
    if s is None:
        return {**base, "sorteo": None}
    ahora = reloj.ahora()
    tx = transmision.publica(db, s)
    base.update(
        {
            "sorteo": {
                "intento": s.intento,
                "momento": _momento(s),
                "estado": s.estado,
                "estado_texto": sorteo.ESTADOS_TEXTO[E(s.estado)],
                "hora_autorizada": comun.iso(s.programado_para),
                "hora_autorizada_texto": comun.fecha_hora(s.programado_para),
                "faltan_segundos": max(0, int((s.programado_para - ahora).total_seconds())),
                "falla": "Estamos esperando el número: la solicitud sigue abierta."
                if s.estado == E.SIN_RESPUESTA
                else None,
                "reenvios": s.reenvios,
            },
            "transmision": tx,
            "pasos": _pasos_publicos(db, rifa, s),
            "resultado": sorteo._resultado(db, rifa, s),
            "nota_video": f"El resultado no depende de la transmisión: {comun.donde_queda_el_numero()}.",
            "intentos": [sorteo._intento_corto(x) for x in sorteo.intentos(db, rifa.id)],
        }
    )
    return base


def _sorteo_intento(db: Session, rifa: Rifa, intento: int | None) -> SorteoGna:
    q = select(SorteoGna).where(SorteoGna.rifa_id == rifa.id)
    q = q.where(SorteoGna.intento == intento) if intento else q.order_by(SorteoGna.intento.desc()).limit(1)
    s = db.scalar(q)
    if s is None:
        raise NoEncontrado("Esta rifa no tiene sorteo con número aleatorio.", "SORTEO_GNA_NO_ENCONTRADO")
    return s


def prueba_sorteo(db: Session, codigo: str, intento: int | None) -> dict[str, Any]:
    """TC3b y TC3c: lo que exige §8.2 p. 55 (hash, fecha y hora, explorador, número) y el detalle técnico."""
    rifa = comun.rifa_por_codigo(db, codigo)
    s = _sorteo_intento(db, rifa, intento)
    ajustes = sellado.ajustes(db)
    lista = sellado.lista_de(db, rifa.id)
    generador = adaptadores.generador_de(s.generador)
    try:
        info = generador.info(ajustes)
        explorador = generador.url_transaccion(s.respuesta_ref, ajustes) if s.respuesta_ref else None
    except Exception:
        info, explorador = {}, None
    tx = transmision.de_sorteo(db, s)
    acta = db.scalar(select(Acta).where(Acta.sorteo_id == s.id))
    boleto_venta = None
    if s.boleto_ganador_id:
        b = db.get(Boleto, s.boleto_ganador_id)
        boleto_venta = comun.fecha_hora(b.emitido_en) if b else None
    return {
        "rifa": _rifa_publica(db, rifa),
        "intento": s.intento,
        "estado": s.estado,
        "estado_texto": sorteo.ESTADOS_TEXTO[E(s.estado)],
        "pasos": [
            {
                "titulo": "Lista de vendidos sellada",
                "hora": comun.fecha_hora(lista[0].cerrada_en) if lista else None,
                "detalle": f"{comun.miles(lista[0].vendidos)} boletos" if lista else None,
            },
            {"titulo": "Número pedido, en vivo", "hora": comun.iso(s.solicitud_en)},
            {"titulo": "Número recibido con su prueba", "hora": comun.iso(s.recibido_en)},
            {
                "titulo": f"Ganador: el boleto {comun.numero_boleto(s.numero_ganador, s.cifras)}"
                if s.vendido
                else "Sin ganador en este intento",
                "detalle": f"Vendido el {boleto_venta}" if boleto_venta else None,
            },
        ],
        "resultado": sorteo._resultado(db, rifa, s),
        "datos": {
            "transaccion": s.respuesta_ref,
            "fecha_hora": comun.iso(s.recibido_en),
            "explorador": explorador,
            "numero_aleatorio": s.numero_aleatorio,
            "red": info.get("red", "[por definir]"),
            "servicio": info.get("servicio"),
            "contrato": info.get("contrato"),
            "auditoria": info.get("auditoria"),
            "solicitud": s.solicitud_ref,
            "confirmaciones_pedidas": info.get("confirmaciones"),
            "lista_huella": s.lista_huella,
            "lista_huella_grupos": comun.en_grupos(s.lista_huella),
            "prueba": s.prueba,
            "prueba_verificada": s.prueba_verificada,
            "reenvios": s.reenvios,
            "respuesta_tardia": s.respuesta_tardia,
            "ensayo": not getattr(generador, "es_real", False),
        },
        "grabacion": transmision.grabacion_vista(db, s, tx) if tx else None,
        "acta_huella": acta.huella if acta else None,
        "comprobarlo": [
            *(
                generador.como_comprobarlo(s.prueba)
                if hasattr(generador, "como_comprobarlo")
                else [
                    "Abre la respuesta en el explorador: verás el número al azar y que el contrato aceptó su prueba."
                    if explorador
                    else "Repite el cálculo con la semilla y la solicitud de la prueba: da el mismo número al azar."
                ]
            ),
            f"Toma las últimas {s.cifras} cifras, en decimal."
            if s.universo != "vendidos"
            else "Divídelo entre la cantidad de vendidos: lo que sobra es la posición en la lista, desde cero.",
            "Busca ese número en la lista de vendidos y compara su huella con la de arriba.",
        ],
    }


def lista_vendidos(db: Session, codigo: str) -> dict[str, Any]:
    rifa = comun.rifa_por_codigo(db, codigo)
    lista = sellado.lista_de(db, rifa.id)
    if lista is None:
        raise NoEncontrado("La lista de vendidos se sella al cierre de ventas.", "LISTA_NO_SELLADA")
    fila, h = lista
    return {
        "rifa": rifa.codigo,
        "emitidos": fila.emitidos,
        "vendidos": fila.vendidos,
        "cerrada_en": comun.iso(fila.cerrada_en),
        "huella": h.huella,
        "sello": sellado.estado_sello(db, h),
        "numeros": h.contenido.get("vendidos", []),
        "sin_nombres": "Solo números: ningún nombre ni documento.",
        "como_comprobar": "Descarga los datos (lista-vendidos.json) y calcula su SHA-256: debe dar la huella.",
    }


def lista_vendidos_json(db: Session, codigo: str) -> tuple[bytes, str]:
    rifa = comun.rifa_por_codigo(db, codigo)
    lista = sellado.lista_de(db, rifa.id)
    if lista is None:
        raise NoEncontrado("La lista de vendidos se sella al cierre de ventas.", "LISTA_NO_SELLADA")
    return comun.canonico(lista[1].contenido), f"lista-vendidos-{rifa.codigo}.json"


# ============================================================== autoridad (TA4a, TA4c)


def sorteos_autoridad(db: Session) -> list[dict[str, Any]]:
    salida = []
    for s, rifa in db.execute(
        select(SorteoGna, Rifa).join(Rifa, Rifa.id == SorteoGna.rifa_id).order_by(SorteoGna.programado_para.desc())
    ).all():
        salida.append(
            {
                "rifa": rifa.codigo,
                "nombre": rifa.nombre_premio,
                "autorizacion": s.acto or rifa.numero_autorizacion,
                "intento": s.intento,
                "fecha": comun.iso(s.programado_para),
                "numero": comun.numero_boleto(s.numero_ganador, s.cifras),
                "transaccion": s.respuesta_ref,
                "estado": s.estado,
                "estado_texto": sorteo.ESTADOS_TEXTO[E(s.estado)],
            }
        )
    return salida


def comprobar_sorteo(db: Session, codigo: str, intento: int | None) -> dict[str, Any]:
    """Comprobación en el momento: la prueba se verifica de nuevo y el ganador se recalcula con la lista sellada."""
    rifa = comun.rifa_por_codigo(db, codigo)
    s = _sorteo_intento(db, rifa, intento)
    prueba_ok = None
    ganador_recalculado = None
    if s.numero_aleatorio is not None:
        prueba_ok = sorteo.prueba_vale(rifa, s, int(s.numero_aleatorio), s.prueba or {})
        lista = sellado.lista_de(db, rifa.id)
        vendidos = [int(n) for n in (lista[1].contenido.get("vendidos", []) if lista else [])]
        n = int(s.numero_aleatorio)
        if s.universo == "vendidos":
            ganador_recalculado = vendidos[n % len(vendidos)] if vendidos else None
        else:
            ganador_recalculado = n % (10**s.cifras)
    lista = sellado.lista_de(db, rifa.id)
    lista_ok = bool(lista and comun.huella_de(lista[1].contenido) == lista[1].huella == s.lista_huella)
    acta = db.scalar(select(Acta).where(Acta.sorteo_id == s.id))
    coincide = bool(prueba_ok and ganador_recalculado == s.numero_ganador and lista_ok) if s.numero_aleatorio else None
    return {
        "rifa": rifa.codigo,
        "intento": s.intento,
        "coincide": coincide,
        "texto": getattr(
            adaptadores.generador_de(s.generador),
            "que_coincide",
            "El número, la hora y el contrato coinciden con lo publicado",
        )
        if coincide
        else ("Aún no hay número" if coincide is None else "Algo no coincide con lo publicado"),
        "prueba_verificada_ahora": prueba_ok,
        "ganador_publicado": comun.numero_boleto(s.numero_ganador, s.cifras),
        "ganador_recalculado": comun.numero_boleto(ganador_recalculado, s.cifras),
        "lista_coincide": lista_ok,
        "transaccion": s.respuesta_ref,
        "fecha_hora": comun.iso(s.recibido_en),
        "numero_aleatorio": s.numero_aleatorio,
        "hora_autorizada": comun.iso(s.programado_para),
        "solicitud_en": comun.iso(s.solicitud_en),
        "lista": {"vendidos": lista[0].vendidos, "huella": lista[1].huella} if lista else None,
        "acta": {
            "huella": acta.huella,
            "firmada": acta.firma2_por is not None,
        }
        if acta
        else None,
        "comprobado_en": comun.iso(reloj.ahora()),
    }


def transmisiones_autoridad(db: Session) -> list[dict[str, Any]]:
    from app.modulos.transparencia.modelos import Transmision

    salida = []
    for tx, s, rifa in db.execute(
        select(Transmision, SorteoGna, Rifa)
        .join(SorteoGna, SorteoGna.id == Transmision.sorteo_id)
        .join(Rifa, Rifa.id == Transmision.rifa_id)
        .order_by(SorteoGna.programado_para.desc())
    ).all():
        rep = transmision.reporte(db, s) or {}
        salida.append(
            {
                "rifa": rifa.codigo,
                "nombre": rifa.nombre_premio,
                "intento": s.intento,
                "hora_autorizada": comun.iso(s.programado_para),
                "al_aire": rep.get("al_aire"),
                "unicos": rep.get("unicos"),
                "fallas": len(rep.get("fallas") or []),
                "cortes": rep.get("cortes"),
                "grabacion_guardada_hasta": (rep.get("grabacion") or {}).get("guardada_hasta"),
                "estado": tx.estado,
            }
        )
    return salida


def reporte_transmision(db: Session, codigo: str, intento: int | None) -> dict[str, Any]:
    rifa = comun.rifa_por_codigo(db, codigo)
    s = _sorteo_intento(db, rifa, intento)
    rep = transmision.reporte(db, s)
    if rep is None:
        raise NoEncontrado("Este sorteo no tiene transmisión.", "TRANSMISION_NO_ENCONTRADA")
    return {"rifa": rifa.codigo, "nombre": rifa.nombre_premio, "intento": s.intento, **rep}


def uuid_o_none(valor: str | None) -> uuid.UUID | None:
    try:
        return uuid.UUID(valor) if valor else None
    except ValueError:
        return None
