"""Catálogo público para compradores (sin sesión): rifas en venta (C1), ficha (C2) y garantías (C3).

Solo lectura, salvo que la ficha vence las reservas cuyo plazo pasó antes de contar («en reserva ahora»),
con el contrato de boletos. Lee (sin escribir) `numeros_rifa`, `usuarios` y `categorias_premio`.

Segunda ronda: la tarjeta y la ficha traen lo que antes obligaba a pedir la ficha de cada tarjeta (N+1):
valor del premio, cierre, reservados, estado, rifador (código público «US-…»), categoría con su grupo,
ancho del número y si la regla usa la serie. Filtros nuevos: varias categorías, grupo, tramos de cantidad,
`orden=mas_vendidas` y `orden=recomendadas`.
"""

import uuid
from datetime import date, time, timedelta
from typing import Any

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import formato_pb, formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import numeros as boletos_numeros
from app.modulos.boletos import servicio as boletos_servicio
from app.modulos.boletos.modelos import EstadoNumero, NumeroRifa
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio, Loteria
from app.modulos.pagos.modelos import Pago
from app.modulos.rifadores import requisitos
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import ciclo
from app.modulos.rifas import servicio as srv
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa, TipoEvidencia

E = EstadoRifa

# Desde «en venta» en adelante la rifa es pública.
ESTADOS_PUBLICOS = (
    E.EN_VENTA,
    E.VENTAS_CERRADAS,
    E.GANADOR_NO_VENDIDO,
    E.SORTEADA,
    E.PREMIO_ENTREGADO,
    E.LIQUIDADA,
)
# Lo que ve el comprador (C2): «Sorteo pendiente» cuando cerraron las ventas.
ESTADO_VISIBLE_COMPRADOR = {
    E.EN_VENTA: "En venta",
    E.VENTAS_CERRADAS: "Sorteo pendiente",
    E.GANADOR_NO_VENDIDO: "Sorteo pendiente",
    E.SORTEADA: "Sorteada",
    E.PREMIO_ENTREGADO: "Premio entregado",
    E.LIQUIDADA: "Premio entregado",
}
ORDENES = ("sorteo_cercano", "precio", "recientes", "mas_vendidas", "recomendadas")


def _escapar_like(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _portadas(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, str]:
    if not ids:
        return {}
    salida: dict[uuid.UUID, str] = {}
    filas = db.scalars(
        select(EvidenciaRifa)
        .where(EvidenciaRifa.rifa_id.in_(ids), EvidenciaRifa.tipo == TipoEvidencia.FOTO)
        .order_by(EvidenciaRifa.rifa_id, EvidenciaRifa.orden)
    )
    for e in filas:
        salida.setdefault(e.rifa_id, e.archivo_ref)
    return salida


def _progreso(c: boletos_numeros.Conteos) -> str:
    return f"{c.porcentaje_vendido} % vendido · {srv.miles(c.disponibles)} disponibles"


def _codigos_usuario(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
    """Código público y estable del rifador: el de su usuario («US-100214»)."""
    if not ids:
        return {}
    return dict(db.execute(select(Usuario.id, Usuario.codigo).where(Usuario.id.in_(ids))).all())


def _categorias_por_nombre(db: Session) -> dict[str, CategoriaPremio]:
    return {c.nombre.lower(): c for c in catalogo.categorias(db, solo_usables=False)}


def _nombres_de_categorias(db: Session, valores: list[str]) -> list[str]:
    """Códigos o nombres → nombres guardados en la rifa (valida contra la lista única)."""
    return [catalogo.categoria(db, v, para_crear=False).nombre for v in valores]


def _nombres_de_grupo(db: Session, grupo: str) -> list[str]:
    g = grupo.strip().lower()
    filas = [c for c in catalogo.categorias(db, solo_usables=False) if c.grupo == g or c.grupo_nombre.lower() == g]
    if not filas:
        grupos = sorted({c.grupo for c in catalogo.categorias(db, solo_usables=False)})
        raise ErrorClover(
            "GRUPO_NO_PERMITIDO",
            "Elige un grupo de la lista de categorías.",
            422,
            detalles={"permitidos": grupos},
        )
    return [c.nombre for c in filas]


def nombres_de_intereses(db: Session, intereses: list[str] | None) -> list[str]:
    """Intereses del usuario (códigos de categoría o de grupo) → nombres de categoría de las rifas."""
    claves = {i.lower() for i in (intereses or [])}
    if not claves:
        return []
    return [c.nombre for c in catalogo.categorias(db, solo_usables=False) if c.codigo in claves or c.grupo in claves]


# ---- C1 · Rifas -------------------------------------------------------------------------------------


def listar(
    db: Session,
    categoria: str | None = None,
    precio_min: int | None = None,
    precio_max: int | None = None,
    sorteo_desde: date | None = None,
    sorteo_hasta: date | None = None,
    cantidad: int | None = None,
    loteria: str | None = None,
    q: str | None = None,
    orden: str = "sorteo_cercano",
    pag: Paginacion | None = None,
    categorias: list[str] | None = None,
    grupo: str | None = None,
    cantidad_min: int | None = None,
    cantidad_max: int | None = None,
    usuario: Usuario | None = None,
) -> dict[str, Any]:
    """C1. `orden=recomendadas` (supuesto de esta ronda, sin modelo de recomendación): primero las rifas de
    las categorías o grupos en los intereses del usuario con sesión, luego el sorteo más cercano; sin sesión o
    sin intereses es igual a `sorteo_cercano`. `orden=mas_vendidas`: mayor porcentaje vendido primero."""
    pag = pag or Paginacion(1, 20)
    consulta = (
        select(Rifa).join(PerfilRifador, PerfilRifador.usuario_id == Rifa.rifador_id).where(Rifa.estado == E.EN_VENTA)
    )
    if categoria:
        consulta = consulta.where(func.lower(Rifa.categoria) == categoria.strip().lower())
    valores = [v.strip() for v in (categorias or []) if v.strip()]
    if valores:
        nombres = _nombres_de_categorias(db, valores)
        consulta = consulta.where(func.lower(Rifa.categoria).in_([n.lower() for n in nombres]))
    if grupo and grupo.strip():
        nombres = _nombres_de_grupo(db, grupo)
        consulta = consulta.where(func.lower(Rifa.categoria).in_([n.lower() for n in nombres]))
    if cantidad_min is not None:
        consulta = consulta.where(Rifa.cantidad_boletos >= cantidad_min)
    if cantidad_max is not None:
        consulta = consulta.where(Rifa.cantidad_boletos <= cantidad_max)
    if precio_min is not None:
        consulta = consulta.where(Rifa.precio_boleto >= precio_min)
    if precio_max is not None:
        consulta = consulta.where(Rifa.precio_boleto <= precio_max)
    if sorteo_desde is not None:
        consulta = consulta.where(Rifa.fecha_sorteo >= reloj.en_bogota(sorteo_desde, time(0)))
    if sorteo_hasta is not None:
        fin = reloj.en_bogota(sorteo_hasta + timedelta(days=1), time(0))
        consulta = consulta.where(Rifa.fecha_sorteo < fin)
    if cantidad is not None:
        consulta = consulta.where(Rifa.cantidad_boletos == cantidad)
    if loteria:
        consulta = consulta.where(Rifa.loteria_codigo == loteria.strip().lower())
    texto = (q or "").strip()
    if texto:
        patron = f"%{_escapar_like(texto)}%"
        consulta = consulta.where(
            or_(
                Rifa.nombre_premio.ilike(patron, escape="\\"),
                PerfilRifador.nombre_titular.ilike(patron, escape="\\"),
            )
        )
    total = db.scalar(select(func.count()).select_from(consulta.subquery())) or 0
    if orden == "precio":
        consulta = consulta.order_by(Rifa.precio_boleto.asc(), Rifa.fecha_sorteo.asc(), Rifa.codigo)
    elif orden == "recientes":
        consulta = consulta.order_by(Rifa.publicada_en.desc().nulls_last(), Rifa.codigo.desc())
    elif orden == "mas_vendidas":
        vendidos = (
            select(func.count())
            .where(NumeroRifa.rifa_id == Rifa.id, NumeroRifa.estado == EstadoNumero.VENDIDO)
            .correlate(Rifa)
            .scalar_subquery()
        )
        avance = (vendidos * 10_000) / func.nullif(Rifa.cantidad_boletos, 0)  # puntos básicos, entero
        consulta = consulta.order_by(avance.desc().nulls_last(), vendidos.desc(), Rifa.fecha_sorteo.asc(), Rifa.codigo)
    elif orden == "recomendadas":
        preferidas = [n.lower() for n in nombres_de_intereses(db, usuario.intereses if usuario else None)]
        if preferidas:
            interes = case((func.lower(Rifa.categoria).in_(preferidas), 0), else_=1)
            consulta = consulta.order_by(interes, Rifa.fecha_sorteo.asc(), Rifa.codigo)
        else:
            consulta = consulta.order_by(Rifa.fecha_sorteo.asc(), Rifa.codigo)
    else:
        consulta = consulta.order_by(Rifa.fecha_sorteo.asc(), Rifa.codigo)
    filas = list(db.scalars(consulta.offset(pag.desde).limit(pag.por_pagina)))

    ids = [r.id for r in filas]
    rifadores = {r.rifador_id for r in filas}
    perfiles = {
        p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(rifadores)))
    }
    codigos_rifador = _codigos_usuario(db, rifadores)
    cats = _categorias_por_nombre(db)
    lots = {lot.codigo: lot for lot in db.scalars(select(Loteria))}
    portadas = _portadas(db, ids)
    conteos = boletos_servicio.conteos_de_rifas(db, filas)
    tarjetas = []
    for r in filas:
        c = conteos[r.id]
        p = perfiles.get(r.rifador_id)
        cat = cats.get((r.categoria or "").lower())
        tarjetas.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "categoria": r.categoria,
                "portada": portadas.get(r.id),
                "rifador": {
                    "id": codigos_rifador.get(r.rifador_id),
                    "nombre": p.nombre_titular if p else "",
                    "verificado": bool(p and p.verificado),
                },
                "precio": r.precio_boleto,
                "fecha_sorteo": srv.bogota(r.fecha_sorteo),
                "cantidad": r.cantidad_boletos,
                "vendidos": c.vendidos,
                "disponibles": c.disponibles,
                "porcentaje_vendido": c.porcentaje_vendido,
                "progreso": _progreso(c),
                "sello": ciclo.sello_garantias(db, r)["resumen"],
                "loteria": srv.loteria_salida(lots.get(r.loteria_codigo or "")),
                # Segunda ronda (aditivos)
                "valor_premio": r.valor_premio,
                "cierre_ventas_en": srv.bogota(r.cierre_ventas_en),
                "reservados": c.reservados,
                "estado": r.estado,
                "rifador_id": codigos_rifador.get(r.rifador_id),
                "categoria_codigo": cat.codigo if cat else None,
                "grupo": cat.grupo if cat else None,
                "grupo_nombre": cat.grupo_nombre if cat else None,
            }
        )
    return {
        **pag.armar(tarjetas, total).model_dump(),
        "texto": f"{total} {srv._plural(total, 'rifa', 'rifas')} en venta",
    }


# ---- C2 · Ficha -------------------------------------------------------------------------------------


def rifa_publica(db: Session, codigo: str) -> Rifa:
    """Solo rifas desde «en venta» en adelante; borradores y rifas en revisión no existen para el público."""
    rifa = ciclo.obtener(db, codigo)
    if rifa.estado not in ESTADOS_PUBLICOS:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def _texto_sorteo_c2(params: Any, rifa: Rifa, loteria: str | None) -> str | None:
    """«El ganador sale de las 3 últimas cifras del número del premio mayor de la Lotería de Medellín. Si el
    premio mayor es 5427, gana el boleto N.º 0427.» Regla y ejemplo salen del catálogo de tamaños."""
    regla = srv._regla_sorteo(params, rifa.cantidad_boletos)
    if regla is None:
        return None
    de = f" de la {loteria}" if loteria else ""
    ejemplo = srv.texto_ejemplo(params, rifa.cantidad_boletos) or ""
    return f"El ganador sale de {srv.catalogo.descripcion_regla(regla)}{de}. {ejemplo}".strip()


def _faltan(fecha: Any) -> str | None:
    if fecha is None:
        return None
    dias = (srv.bogota(fecha).date() - reloj.hoy_bogota()).days
    if dias < 0:
        return None
    if dias == 0:
        return "Es hoy"
    return f"Faltan {dias} {srv._plural(dias, 'día', 'días')}"


def ficha(db: Session, codigo: str) -> dict[str, Any]:
    rifa = rifa_publica(db, codigo)
    params = srv.params_rifa(db, rifa)
    evs = srv.evidencias(db, rifa.id)
    en_venta = rifa.estado == E.EN_VENTA
    # Antes de contar, vence las reservas cuyo plazo pasó (contrato de boletos) para que «en reserva
    # ahora» sea real.
    if en_venta and boletos_numeros.liberar_reservas_vencidas(db, rifa.id):
        db.commit()
    c = boletos_servicio.conteos_de_rifas(db, [rifa])[rifa.id]
    lot = db.get(Loteria, rifa.loteria_codigo) if rifa.loteria_codigo else None
    perfil = requisitos.perfil(db, rifa.rifador_id)
    premio = srv.bloque_premio(rifa, evs)
    siguiente = srv._siguiente_sorteo(db, rifa)
    regla = srv._regla_sorteo(params, rifa.cantidad_boletos)
    descripcion = srv.catalogo.descripcion_regla(regla) if regla else "las últimas cifras del premio mayor"
    reglas_ficha = [
        {
            "titulo": "Cómo se elige al ganador",
            "texto": (
                f"El ganador sale de {descripcion}"
                f" de la {lot.nombre if lot else 'lotería'}"
                f"{' del ' + srv.fecha_txt(rifa.fecha_sorteo) if rifa.fecha_sorteo else ''}. El resultado se "
                "publica en la app y puedes ver la evidencia oficial."
            ),
        },
        {
            "titulo": "Si el número ganador no se vendió",
            "texto": srv.texto_regla_no_vendido(params, lot.nombre if lot else None, siguiente).replace(
                "Si ese boleto no se vendió, el premio", "El premio"
            ),
        },
        {
            "titulo": "Cómo se entrega el premio",
            "texto": "Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo "
            "firmas un acta.",
        },
        {
            "titulo": "Boletos no vendidos",
            "texto": "Los boletos que no se vendan no participan en el sorteo.",
        },
    ]
    cierre = rifa.cierre_ventas_en
    cantidad = rifa.cantidad_boletos or 0
    usa_serie = bool(regla) and any(p.get("fuente") == "serie" for p in (regla or {}).get("partes", []))
    ancho = len(boletos_numeros.formato_numero(max(cantidad - 1, 0), cantidad, params.ancho_minimo_numero))
    rifador_id = db.scalar(select(Usuario.codigo).where(Usuario.id == rifa.rifador_id))
    cat = _categorias_por_nombre(db).get((rifa.categoria or "").lower())
    return {
        "rifador_id": rifador_id,
        "ancho_numero": ancho,
        "usa_serie": usa_serie,
        "cifras_ganadoras": params.tamanos_rifa.get(cantidad),
        "preguntas": proveedores.obtener("preguntas").contar(db, rifa.id),  # C20 (social_contenido); sustituto 0
        "categoria_codigo": cat.codigo if cat else None,
        "grupo": cat.grupo if cat else None,
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "estado_visible": ESTADO_VISIBLE_COMPRADOR.get(E(rifa.estado), rifa.estado),
        "nombre": rifa.nombre_premio,
        "categoria": rifa.categoria,
        "descripcion": rifa.descripcion,
        "valor_premio": rifa.valor_premio,
        "fotos": premio["fotos"],
        "video": premio["video"],
        "precio": rifa.precio_boleto,
        "conteos": {
            "emitidos": c.emitidos,
            "vendidos": c.vendidos,
            "disponibles": c.disponibles,
            "reservados": c.reservados,
            "porcentaje_vendido": c.porcentaje_vendido,
        },
        "vendidos_texto": f"{srv.miles(c.vendidos)} de {srv.miles(c.emitidos)} vendidos · {c.porcentaje_vendido} %",
        "en_vivo": f"En vivo · {srv.miles(c.reservados)} en reserva ahora" if en_venta else None,
        "sorteo": {
            "fecha_sorteo": srv.bogota(rifa.fecha_sorteo),
            "fecha_texto": srv.fecha_hora_txt(rifa.fecha_sorteo) if rifa.fecha_sorteo else None,
            "faltan": _faltan(rifa.fecha_sorteo),
            "loteria": srv.loteria_salida(lot),
            "cierre_ventas_en": srv.bogota(cierre),
            "cierre_texto": f"Las ventas cierran el {srv.fecha_txt(cierre)} a las {srv.hora_txt(cierre)}."
            if cierre and en_venta
            else ("Ventas cerradas" if cierre else None),
            "cifras": params.tamanos_rifa.get(rifa.cantidad_boletos or 0),
            "como_se_elige": _texto_sorteo_c2(params, rifa, lot.nombre if lot else None),
            "ejemplo": srv.texto_ejemplo(params, rifa.cantidad_boletos),
        },
        "sello": ciclo.sello_garantias(db, rifa),
        "rifador": {
            "id": rifador_id,
            "nombre": perfil.nombre_titular if perfil else "",
            "verificado": bool(perfil and perfil.verificado),
            "ciudad": perfil.ciudad if perfil else None,
            "en_clover_desde": f"{srv.bogota(perfil.creado_en):%m/%Y}" if perfil and perfil.creado_en else None,
            "rifas_realizadas": perfil.rifas_realizadas if perfil else 0,
            "premios_entregados": perfil.premios_entregados if perfil else 0,
        },
        "reglas": reglas_ficha,
        "juego_responsable": srv.JUEGO_RESPONSABLE,
    }


# ---- C3 · Garantías ---------------------------------------------------------------------------------


def garantias(db: Session, codigo: str) -> dict[str, Any]:
    rifa = rifa_publica(db, codigo)
    params = srv.params_rifa(db, rifa)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    sello = {f["clave"]: f for f in ciclo.sello_garantias(db, rifa)["filas"]}
    evs = srv.evidencias(db, rifa.id)
    factura = next(iter(srv._de_tipo(evs, TipoEvidencia.FACTURA)), None)
    serial = next(iter(srv._de_tipo(evs, TipoEvidencia.SERIAL)), None)
    datos_factura = (factura.datos if factura else None) or {}
    datos_serial = (serial.datos if serial else None) or {}
    titular = perfil.nombre_titular if perfil else ""
    total = rifa.total_emitido or 0
    pago = (
        db.scalar(select(Pago).where(Pago.referencia == rifa.pago_previo_referencia))
        if rifa.pago_previo_referencia
        else None
    )

    def dato(etiqueta: str, valor: Any) -> dict[str, str] | None:
        return {"etiqueta": etiqueta, "valor": str(valor)} if valor not in (None, "") else None

    def limpiar(filas: list[dict[str, str] | None]) -> list[dict[str, str]]:
        return [f for f in filas if f]

    # 1. Rifador verificado
    juridica = bool(perfil and perfil.tipo_persona == "juridica")
    verificado_en = f"{srv.bogota(perfil.verificado_en):%m/%Y}" if perfil and perfil.verificado_en else None
    fila_rifador = {
        "clave": "rifador_verificado",
        "titulo": "Rifador verificado",
        "cumple": sello["rifador_verificado"]["cumple"],
        "descripcion": "Revisamos la identidad del representante y los documentos de la empresa."
        if juridica
        else "Revisamos la identidad del rifador.",
        "dato": " · ".join(
            x
            for x in (
                f"NIT {perfil.nit}" if perfil and perfil.nit else None,
                f"Verificado en {verificado_en}" if verificado_en else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("NIT", perfil.nit if perfil else None),
                dato("Razón social" if juridica else "Nombre", titular),
                dato("Ciudad", perfil.ciudad if perfil else None),
                dato("Verificado", verificado_en),
            ]
        ),
    }

    # 2. Premio verificado
    minimo = formato_pb(params.premio_minimo_pb)
    if total and rifa.valor_premio:
        por_mil = (rifa.valor_premio * 1000 + total // 2) // total
        pct = formato_pb(por_mil * 10)
        vale = (
            f"Vale el {minimo} del total de boletos, el mínimo exigido."
            if pct == minimo
            else f"Vale el {pct} del total de boletos; el mínimo exigido es el {minimo}."
        )
    else:
        vale = ""
    numero_factura = datos_factura.get("numero_factura")
    identificador = datos_serial.get("vin") or datos_serial.get("serial") or datos_serial.get("imei")
    fila_premio = {
        "clave": "premio_verificado",
        "titulo": "Premio verificado",
        "cumple": sello["premio_verificado"]["cumple"],
        "descripcion": (
            f"Revisamos la factura y el serial. El premio es nuevo y está a nombre del rifador. {vale}"
        ).strip(),
        "dato": " · ".join(
            x
            for x in (
                f"Factura N.º {numero_factura}" if numero_factura else None,
                formato_pesos(rifa.valor_premio) if rifa.valor_premio else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("Factura", f"N.º {numero_factura}" if numero_factura else None),
                dato("A nombre de", datos_factura.get("a_nombre_de") or titular),
                dato("Valor", formato_pesos(rifa.valor_premio) if rifa.valor_premio else None),
                dato("Serial", identificador),
            ]
        ),
    }

    # 3. Autorizada
    fila_autorizada = {
        "clave": "autorizada",
        "titulo": sello["autorizada"]["titulo"],
        "cumple": sello["autorizada"]["cumple"],
        "descripcion": "Autorización para operar esta rifa, expedida por la autoridad de juegos de suerte y azar.",
        "dato": rifa.numero_autorizacion,
        "comprobante": limpiar(
            [
                dato("Resolución", rifa.numero_autorizacion),
                dato("Expedida el", srv.fecha_txt(rifa.autorizada_en) if rifa.autorizada_en else None),
                dato("Rifa", rifa.nombre_premio),
            ]
        ),
    }

    # 4. Póliza vigente
    fila_poliza = {
        "clave": "poliza_vigente",
        "titulo": "Póliza vigente",
        "cumple": sello["poliza_vigente"]["cumple"],
        "descripcion": "Respalda la entrega del premio por su valor total.",
        "dato": " · ".join(
            x
            for x in (
                f"Póliza N.º {rifa.poliza_numero}" if rifa.poliza_numero else None,
                rifa.poliza_aseguradora,
                formato_pesos(rifa.poliza_valor_asegurado) if rifa.poliza_valor_asegurado else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("Número", f"Póliza N.º {rifa.poliza_numero}" if rifa.poliza_numero else None),
                dato("Aseguradora", rifa.poliza_aseguradora),
                dato(
                    "Valor asegurado",
                    formato_pesos(rifa.poliza_valor_asegurado) if rifa.poliza_valor_asegurado else None,
                ),
                dato(
                    "Vigencia",
                    f"Hasta el {srv.fecha_txt(rifa.poliza_vigente_hasta)}" if rifa.poliza_vigente_hasta else None,
                ),
            ]
        ),
    }

    # 5. Derechos pagados
    pct_derechos = formato_pb(params.derechos_explotacion_pb)
    fila_derechos = {
        "clave": "derechos_pagados",
        "titulo": "Derechos pagados",
        "cumple": sello["derechos_pagados"]["cumple"],
        "descripcion": f"El rifador pagó por adelantado los derechos: el {pct_derechos} del total de boletos emitidos.",
        "dato": " · ".join(
            x
            for x in (
                f"Comprobante N.º {rifa.comprobante_derechos}" if rifa.comprobante_derechos else None,
                formato_pesos(rifa.derechos_pagados) if rifa.derechos_pagados is not None else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("Comprobante", f"N.º {rifa.comprobante_derechos}" if rifa.comprobante_derechos else None),
                dato("Valor", formato_pesos(rifa.derechos_pagados) if rifa.derechos_pagados is not None else None),
                dato("Base", f"{pct_derechos} de {formato_pesos(total)}" if total else None),
                dato("Pagado el", srv.fecha_txt(pago.resuelto_en) if pago and pago.resuelto_en else None),
            ]
        ),
    }
    return {
        "codigo": rifa.codigo,
        "titulo": "Garantías de esta rifa",
        "subtitulo": f"{rifa.nombre_premio or ''} · {titular}".strip(" ·"),
        "texto": "Cada sello tiene su comprobante. Clover los revisa antes de publicar la rifa.",
        "filas": [fila_rifador, fila_premio, fila_autorizada, fila_poliza, fila_derechos],
    }
