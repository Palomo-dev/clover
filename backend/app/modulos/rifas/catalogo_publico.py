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

from sqlalchemy import case, false, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import formato_pb, formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.core.idiomas import nombre_en_espanol
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.boletos import numeros as boletos_numeros
from app.modulos.boletos import servicio as boletos_servicio
from app.modulos.boletos.modelos import Boleto, EstadoNumero, NumeroRifa
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio, Loteria
from app.modulos.jugadores import lugar as lugar_persona
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.pagos.modelos import Pago
from app.modulos.rifadores import cifras, requisitos
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import azar, busqueda, ciclo, lugares, premios, reglas, video_premio
from app.modulos.rifas import garantias as garantias_rifa
from app.modulos.rifas import servicio as srv
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, ModoPoliza, PremioRifa, Rifa, TipoEvidencia
from app.modulos.social_contenido import relaciones
from app.modulos.sorteos import fechas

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
ORDENES = ("sorteo_cercano", "precio", "recientes", "mas_vendidas", "recomendadas", "cercania")


def lo_buscado(db: Session, q: str) -> Any:
    """Condición sobre `Rifa` de lo que la persona escribió. Sin una palabra que buscar («?»), nada."""
    buscadas = busqueda.palabras(q)
    partes = [busqueda.rifas(db, buscadas)] if buscadas else []
    if codigo := busqueda.codigo(q):
        partes.append(Rifa.codigo == codigo)
    if comienzo := busqueda.empieza_codigo(q):
        partes.append(Rifa.codigo.startswith(comienzo))
    return or_(*partes) if partes else false()


def portadas(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, str]:
    if not ids:
        return {}
    salida: dict[uuid.UUID, str] = {}
    filas = db.scalars(
        select(EvidenciaRifa)
        .join(PremioRifa, PremioRifa.id == EvidenciaRifa.premio_id)
        .where(EvidenciaRifa.rifa_id.in_(ids), EvidenciaRifa.tipo == TipoEvidencia.FOTO)
        .order_by(EvidenciaRifa.rifa_id, PremioRifa.orden, EvidenciaRifa.orden)
    )
    filas = list(filas)
    existen = premios.fotos_que_existen(db, [e.archivo_ref for e in filas])
    for e in filas:
        if e.archivo_ref in existen:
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
    g = nombre_en_espanol(grupo.strip()).lower()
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
    persona: LugarPersona | None = None,
    todas: bool = False,
    combos: bool | None = None,
    sin_compra_minima: bool = False,
    pais: str | None = None,
) -> dict[str, Any]:
    """C1. `orden=recomendadas` (supuesto de esta ronda, sin modelo de recomendación): primero las rifas de
    las categorías o grupos en los intereses del usuario con sesión, luego el sorteo más cercano; sin sesión o
    sin intereses es igual a `sorteo_cercano`. `orden=mas_vendidas`: mayor porcentaje vendido primero.
    `persona`: dónde está quien mira (por omisión, el municipio de su registro). Solo salen las rifas que puede
    comprar ahí; con `todas`, también las demás, marcadas con `puede_comprar_aqui`. Un combo sale en la categoría de
    cualquiera de sus premios; `combos` deja solo los combos, o solo las rifas de un premio.
    `orden=cercania`: primero las que se venden en su municipio, luego en su departamento y luego en todo el país; si no
    se sabe dónde está, es igual a `sorteo_cercano`. `sin_compra_minima`: solo las que se compran desde 1 boleto.
    `pais`: las rifas de otro país, cada una en su moneda; se ven, pero no se compran desde aquí."""
    pag = pag or Paginacion(1, 20)
    oculto = proveedores.obtener("juego_responsable").bloqueo(db, usuario) if usuario else None
    pais = (pais or lugares.PAIS).upper()
    todas = todas or pais != lugares.PAIS
    consulta = (
        select(Rifa).join(PerfilRifador, PerfilRifador.usuario_id == Rifa.rifador_id).where(Rifa.estado == E.EN_VENTA)
    ).where(Rifa.pais == pais)
    if oculto:  # en pausa o con autoexclusión no se le muestra nada en venta
        consulta = consulta.where(false())
    if categoria:
        consulta = consulta.where(premios.en_categorias([nombre_en_espanol(categoria.strip())]))
    valores = [v.strip() for v in (categorias or []) if v.strip()]
    if valores:
        nombres = _nombres_de_categorias(db, valores)
        consulta = consulta.where(premios.en_categorias(nombres))
    if grupo and grupo.strip():
        nombres = _nombres_de_grupo(db, grupo)
        consulta = consulta.where(premios.en_categorias(nombres))
    if combos is not None:
        consulta = consulta.where(Rifa.es_combo.is_(combos))
    if sin_compra_minima:
        consulta = consulta.where(Rifa.compra_minima == 1)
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
    if (q or "").strip():
        consulta = consulta.where(lo_buscado(db, q or ""))
    persona = persona or lugar_persona.de_consulta(db, usuario, None, None)
    aqui = consulta.where(lugares.filtro(persona))
    todas_total, aqui_total = db.execute(
        consulta.with_only_columns(
            func.count(), func.count().filter(lugares.filtro(persona)), maintain_column_froms=True
        )
    ).one()
    total = todas_total if todas else aqui_total
    consulta = consulta if todas else aqui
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
    elif orden == "cercania":
        consulta = consulta.order_by(lugares.cercania(persona), Rifa.fecha_sorteo.asc(), Rifa.codigo)
    elif orden == "recomendadas":
        preferidas = nombres_de_intereses(db, usuario.intereses if usuario else None)
        if preferidas:
            interes = case((premios.en_categorias(preferidas), 0), else_=1)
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
    lots = catalogo.todas_las_loterias(db)
    portada_de = portadas(db, ids)
    conteos = boletos_servicio.conteos_de_rifas(db, filas)
    sellos = garantias_rifa.resumenes(db, filas)
    donde = lugares.bloques(db, filas)
    de_combo = premios.de_combos(db, filas)
    codigos = premios.codigos_categoria(db) if any(r.es_combo for r in filas) else {}
    portadas_premio = premios.portadas_de_combos(db, filas, de_combo)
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
                "portada": portada_de.get(r.id),
                "portada_url": f"/rifas/{r.codigo}/portada" if r.id in portada_de else None,
                "rifador": {
                    "id": codigos_rifador.get(r.rifador_id),
                    "nombre": p.nombre_titular if p else "",
                    "verificado": bool(p and p.verificado),
                    "foto_url": enlaces.foto_perfil(codigos_rifador.get(r.rifador_id) or "", p.foto_ref) if p else None,
                },
                "precio": r.precio_boleto,
                "moneda": r.moneda,
                "fecha_sorteo": srv.bogota(r.fecha_sorteo),
                "cantidad": r.cantidad_boletos,
                "vendidos": c.vendidos,
                "disponibles": c.disponibles,
                "porcentaje_vendido": c.porcentaje_vendido,
                "progreso": _progreso(c),
                "sello": sellos[r.id],
                "nivel_garantias": r.nivel_garantias,
                "numero_autorizacion": r.numero_autorizacion,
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
                "compra_minima": r.compra_minima,
                "pago_minimo": r.compra_minima * (r.precio_boleto or 0),
                "lugar": donde[r.id],
                "puede_comprar_aqui": lugares.puede_comprar(donde[r.id], persona),
                "es_combo": r.es_combo,
                "premios": premios.breves(de_combo[r.id], codigos, r.moneda, portadas_premio),
            }
        )
    return {
        **pag.armar(tarjetas, total).model_dump(),
        "texto": f"{total} {srv._plural(total, 'rifa', 'rifas')} en venta",
        "tu_lugar": persona.salida(),
        "fuera_de_tu_lugar": todas_total - aqui_total,
        "oculto": oculto,
    }


def tiene_boleto(db: Session, codigo: str, usuario: Usuario) -> bool:
    return (
        db.scalar(
            select(Boleto.id)
            .join(Rifa, Rifa.id == Boleto.rifa_id)
            .where(Rifa.codigo == codigo, Boleto.titular_id == usuario.id)
            .limit(1)
        )
        is not None
    )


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
    if azar.es_gna(rifa):
        texto = azar.como_se_elige(params, rifa.cantidad_boletos, None)
        return f"{texto} {azar.ejemplo(params, rifa.cantidad_boletos) or ''}".strip()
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


def _texto_plazos(db: Session, params: Any, rifa: Rifa) -> str:
    """«Tienes un año desde el sorteo para reclamarlo y el rifador tiene 30 días para entregarlo desde…»"""
    meses = int(catalogo.parametro(db, "plazo_reclamo_premio_meses", 0) or 0)
    if meses:
        plazo = "un año" if meses == 12 else f"{meses} {srv._plural(meses, 'mes', 'meses')}"
    else:
        plazo = f"{params.plazo_reclamo_premio_dias} días"
    if rifa.es_combo:
        lista = premios.de_rifa(db, rifa.id)
        return (
            f"Tienes {plazo} desde el sorteo para reclamarlos. Cada premio tiene su plazo desde que verificamos "
            f"tu identidad: "
            f"{premios.texto_entrega(db, lista)}"
        )
    dias = catalogo.dias_de_entrega(db, rifa.categoria)
    return (
        f"Tienes {plazo} desde el sorteo para reclamarlo. Desde que verificamos tu identidad, "
        f"el rifador tiene {dias} días para entregarlo."
    )


def ficha(db: Session, codigo: str, persona: LugarPersona | None = None) -> dict[str, Any]:
    persona = persona or LugarPersona()
    rifa = rifa_publica(db, codigo)
    donde = lugares.bloque(db, rifa)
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
    premio = srv.bloque_premio(rifa, evs, db)
    lista = premios.de_rifa(db, rifa.id)
    gastos = premios.gastos(params, lista, premios.codigos_categoria(db), rifa.quien_paga_gastos, rifa.moneda)
    siguiente = srv._siguiente_sorteo(db, rifa)
    regla = srv._regla_sorteo(params, rifa.cantidad_boletos)
    descripcion = srv.catalogo.descripcion_regla(regla) if regla else "las últimas cifras del premio mayor"
    gna = azar.es_gna(rifa)
    sorteo_en = fechas.vigente(db, rifa)
    dia_sorteo = srv.fecha_txt(sorteo_en) if sorteo_en else None
    reglas_ficha = [
        {
            "titulo": "Cómo se elige al ganador",
            "texto": f"{azar.como_se_elige(params, rifa.cantidad_boletos, dia_sorteo)} El resultado se publica en la "
            "app con su prueba."
            if gna
            else (
                f"El ganador sale de {descripcion}"
                f" de la {lot.nombre if lot else 'lotería'}"
                f"{' del ' + dia_sorteo if dia_sorteo else ''}. El resultado se "
                "publica en la app y puedes ver la evidencia."
            ),
        },
        {
            "titulo": "Si el número ganador no se vendió",
            "texto": azar.regla_no_vendido(params)
            if gna
            else srv.texto_regla_no_vendido(params, lot.nombre if lot else None, siguiente).replace(
                "Si ese boleto no se vendió, el premio", "El premio"
            ),
        },
        {
            "titulo": "Cómo se entrega el premio",
            "texto": "Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo "
            f"firmas un acta. {_texto_plazos(db, params, rifa)}",
        },
        {
            "titulo": "Boletos no vendidos",
            "texto": "Los boletos que no se vendan no participan en el sorteo.",
        },
    ]
    if rifa.es_combo:
        reglas_ficha[:0] = [
            {
                "titulo": "Quién gana",
                "texto": f"Un solo boleto gana los {len(lista)} premios. No se reparten entre varias personas.",
            }
        ]
        reglas_ficha += [
            {"titulo": "Cuándo se entrega", "texto": premios.texto_entrega(db, lista)},
            {
                "titulo": "Se puede pedir dinero a cambio",
                "texto": "No. Cada premio se entrega tal como aparece aquí.",
            },
        ]
    if gastos["texto"]:
        reglas_ficha.append({"titulo": "Gastos e impuestos", "texto": gastos["texto"]})
    if rifa.compra_minima > 1:
        reglas_ficha.append(
            {
                "titulo": "Compra mínima",
                "texto": f"Se compran {rifa.compra_minima} boletos o más: desde "
                f"{formato_pesos(rifa.compra_minima * (rifa.precio_boleto or 0), rifa.moneda)}. Si quedan menos, "
                "puedes comprar los que queden.",
            }
        )
    if donde["tipo"] != "pais":
        reglas_ficha.append(
            {
                "titulo": "Dónde se vende",
                "texto": f"Solo se vende en {lugares.en_frase(donde['texto'])}. El premio se puede reclamar desde "
                "cualquier lugar.",
            }
        )
    cierre = rifa.cierre_ventas_en
    cantidad = rifa.cantidad_boletos or 0
    usa_serie = not gna and bool(regla) and any(p.get("fuente") == "serie" for p in (regla or {}).get("partes", []))
    ancho = len(boletos_numeros.formato_numero(max(cantidad - 1, 0), cantidad, params.ancho_minimo_numero))
    rifador_id = db.scalar(select(Usuario.codigo).where(Usuario.id == rifa.rifador_id))
    cat = _categorias_por_nombre(db).get((rifa.categoria or "").lower())
    de_cada_premio = premios.publicos(db, rifa, lista, evs)
    fotos = [ref for p in de_cada_premio for ref in p["fotos"]]
    fotos_url = [f"/rifas/{rifa.codigo}/fotos/{n}" for n in range(1, len(fotos) + 1)]
    return {
        "es_combo": rifa.es_combo,
        "premios": de_cada_premio,
        "suma_texto": premios.texto_suma(lista, rifa.moneda) if rifa.es_combo else None,
        "quien_gana_texto": f"Una persona gana los {len(lista)}. Con un solo boleto. No se reparten."
        if rifa.es_combo
        else None,
        "gastos": gastos if gastos["quien_paga"] else None,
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
        "fotos": fotos,
        "fotos_url": fotos_url,
        "video": premio["video"],
        "video_premio": video_premio.publico(rifa, evs),
        "precio": rifa.precio_boleto,
        "moneda": rifa.moneda,
        "compra_minima": rifa.compra_minima,
        "compra_minima_vigente": reglas.compra_minima_vigente(rifa.compra_minima, c.disponibles),
        "pago_minimo": rifa.compra_minima * (rifa.precio_boleto or 0),
        "lugar": donde,
        "puede_comprar_aqui": lugares.puede_comprar(donde, persona),
        "tu_lugar": persona.salida(),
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
            "fecha_sorteo": srv.bogota(sorteo_en),
            "fecha_texto": srv.fecha_hora_txt(sorteo_en) if sorteo_en else None,
            "faltan": _faltan(sorteo_en),
            "tipo_sorteo": rifa.tipo_sorteo,
            "loteria": srv.loteria_salida(lot),
            "cierre_ventas_en": srv.bogota(cierre),
            "cierre_texto": f"Las ventas cierran el {srv.fecha_txt(cierre)} a las {srv.hora_txt(cierre)}."
            if cierre and en_venta
            else ("Ventas cerradas" if cierre else None),
            "cifras": params.tamanos_rifa.get(rifa.cantidad_boletos or 0),
            "como_se_elige": _texto_sorteo_c2(params, rifa, lot.nombre if lot else None),
            "ejemplo": azar.ejemplo(params, rifa.cantidad_boletos)
            if gna
            else srv.texto_ejemplo(params, rifa.cantidad_boletos),
            "cambio_fecha": fechas.para_publico(rifa, fechas.cambios(db, [rifa.id]).get(rifa.id), sorteo_en),
        },
        "sello": ciclo.sello_garantias(db, rifa),
        "nivel_garantias": rifa.nivel_garantias,
        "numero_autorizacion": rifa.numero_autorizacion,
        "rifador": {
            "id": rifador_id,
            "nombre": perfil.nombre_titular if perfil else "",
            "verificado": bool(perfil and perfil.verificado),
            "foto_url": enlaces.foto_perfil(rifador_id or "", perfil.foto_ref) if perfil else None,
            "ciudad": perfil.ciudad if perfil else None,
            "en_clover_desde": f"{srv.bogota(perfil.creado_en):%m/%Y}" if perfil and perfil.creado_en else None,
            "rifas_realizadas": cifras.realizadas(db, perfil) if perfil else 0,
            "premios_entregados": cifras.entregados(db, perfil) if perfil else 0,
            "seguidores": relaciones.contar_seguidores(db, rifa.rifador_id),
        },
        "reglas": reglas_ficha,
        "juego_responsable": srv.JUEGO_RESPONSABLE,
    }


# ---- C3 · Garantías ---------------------------------------------------------------------------------


def _filas_revision(db: Session, rifa: Rifa) -> list[dict[str, str]]:
    """Qué comprobó el equipo (sin nombres de personas ni notas internas) y cuándo."""
    revision = garantias_rifa.ultima_revision(db, rifa.id)
    if revision is None:
        return []
    todas = (*garantias_rifa.COMPROBACIONES, *garantias_rifa.COMPROBACIONES_VIVIENDA)
    publicos = {c.clave: c.publico for c in todas if c.grupo == "premio"}
    claves = [c["clave"].split(":")[0] for c in revision.comprobaciones]  # «premio_factura:2» en un combo
    hechas = list(dict.fromkeys(publicos[c] for c in claves if c in publicos))
    return [
        {"etiqueta": "Revisado por", "valor": "Equipo de Clover"},
        {"etiqueta": "Revisado el", "valor": srv.fecha_txt(revision.revisada_en)},
        {"etiqueta": "Qué comprobamos", "valor": " · ".join(hechas)},
    ]


def _premios_verificados(db: Session, rifa: Rifa, evs: list[EvidenciaRifa], vale: str) -> dict[str, Any]:
    """La fila «premio verificado» de un combo o de una vivienda: cada premio con sus papeles. La matrícula inmobiliaria
    y la dirección no se publican."""
    lista = premios.de_rifa(db, rifa.id)
    comprobante = []
    for p in premios.publicos(db, rifa, lista, evs):
        serial = next((e for e in evs if str(e.premio_id) == p["id"] and e.tipo == TipoEvidencia.SERIAL), None)
        datos = (serial.datos or {}) if serial else {}
        numero = next((datos[k] for k in premios.CLAVES_SERIAL if datos.get(k)), None)
        partes = [p["valor_texto"], premios.unir(p["papeles_revisados"]), f"Serial {numero}" if numero else None]
        comprobante.append({"etiqueta": p["nombre"] or "Premio", "valor": " · ".join(x for x in partes if x)})
    n = len(lista)
    if rifa.es_combo and n > 1:
        return {
            "titulo": f"Los {n} premios verificados",
            "descripcion": f"Uno por uno, con sus papeles. Todos están a nombre del rifador. {vale}".strip(),
            "dato": f"{n} premios · {formato_pesos(rifa.valor_premio or 0, rifa.moneda)}",
            "comprobante": [*comprobante, *_filas_revision(db, rifa)],
        }
    return {
        "descripcion": "Revisamos el certificado de tradición, el avalúo y los paz y salvos. El inmueble está a nombre "
        f"del rifador. {vale}".strip(),
        "dato": formato_pesos(rifa.valor_premio, rifa.moneda) if rifa.valor_premio else None,
        "comprobante": [*comprobante, *_filas_revision(db, rifa)],
    }


def _comprobante_respaldo(respaldo: dict[str, Any] | None, moneda: str) -> list[dict[str, str]]:
    if respaldo is None:
        return []
    if respaldo["tipo"] == "poliza":
        p = respaldo["poliza"]
        filas = [
            ("Número", f"Póliza N.º {p['numero']}"),
            ("Aseguradora", p["aseguradora"]),
            ("Valor asegurado", formato_pesos(p["valor_asegurado"], moneda)),
            ("Vigencia", f"Hasta el {srv.fecha_txt(date.fromisoformat(p['vigente_hasta']))}"),
        ]
    else:
        filas = [
            ("Código", respaldo["codigo"]),
            ("Responde", "Clover S.A.S."),
            ("Cubre hasta", formato_pesos(respaldo["cubre_hasta"], moneda)),
            ("Emitido el", srv.fecha_txt(respaldo["emitido"])),
        ]
    return [{"etiqueta": e, "valor": str(v)} for e, v in filas]


def garantias(db: Session, codigo: str) -> dict[str, Any]:
    rifa = rifa_publica(db, codigo)
    params = srv.params_rifa(db, rifa)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    completo = ciclo.sello_garantias(db, rifa)
    sello = {f["clave"]: f for f in completo["filas"]}
    verificada = garantias_rifa.es_verificada(rifa)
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
                formato_pesos(rifa.valor_premio, rifa.moneda) if rifa.valor_premio else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("Factura", f"N.º {numero_factura}" if numero_factura else None),
                dato("A nombre de", datos_factura.get("a_nombre_de") or titular),
                dato("Valor", formato_pesos(rifa.valor_premio, rifa.moneda) if rifa.valor_premio else None),
                dato("Serial", identificador),
                *_filas_revision(db, rifa),
            ]
        ),
    }
    if rifa.es_combo or any(e.tipo in premios.DE_VIVIENDA for e in evs):
        fila_premio |= _premios_verificados(db, rifa, evs, vale)
    comun = {
        "codigo": rifa.codigo,
        "nivel_garantias": rifa.nivel_garantias,
        "nivel_nombre": completo["nivel_nombre"],
        "titulo": "Garantías de esta rifa",
        "subtitulo": f"{rifa.nombre_premio or ''} · {titular}".strip(" ·"),
    }

    def con_estado(filas: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return [{**f, "estado": sello[f["clave"]]["estado"]} for f in filas]

    respaldo = proveedores.obtener("respaldos").bloque(db, rifa)
    if verificada:
        # Las que esta rifa no tiene se muestran igual, sin adorno: no se esconden (DIRECCION-2026 §8 bis).
        no_aplican = [
            {
                "clave": f["clave"],
                "titulo": f["titulo"],
                "cumple": f["cumple"],
                "descripcion": f["explicacion"],
                "dato": f["dato"],
                "comprobante": _comprobante_respaldo(respaldo, rifa.moneda) if f["cumple"] else [],
            }
            for f in completo["filas"][2:]
        ]
        return {
            **comun,
            "texto": f"El equipo de Clover revisó y aprobó esta rifa a mano. {completo['aviso']}",
            "filas": con_estado([fila_rifador, fila_premio, *no_aplican]),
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
                formato_pesos(rifa.poliza_valor_asegurado, rifa.moneda) if rifa.poliza_valor_asegurado else None,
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
                    formato_pesos(rifa.poliza_valor_asegurado, rifa.moneda) if rifa.poliza_valor_asegurado else None,
                ),
                dato(
                    "Vigencia",
                    f"Hasta el {srv.fecha_txt(rifa.poliza_vigente_hasta)}" if rifa.poliza_vigente_hasta else None,
                ),
            ]
        ),
    }

    if rifa.poliza_modo == ModoPoliza.RESPALDO:
        f = sello["poliza_vigente"]
        fila_poliza = {
            "clave": f["clave"],
            "titulo": f["titulo"],
            "cumple": f["cumple"],
            "descripcion": f["explicacion"],
            "dato": f["dato"],
            "comprobante": _comprobante_respaldo(respaldo, rifa.moneda) if f["cumple"] else [],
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
                formato_pesos(rifa.derechos_pagados, rifa.moneda) if rifa.derechos_pagados is not None else None,
            )
            if x
        )
        or None,
        "comprobante": limpiar(
            [
                dato("Comprobante", f"N.º {rifa.comprobante_derechos}" if rifa.comprobante_derechos else None),
                dato(
                    "Valor",
                    formato_pesos(rifa.derechos_pagados, rifa.moneda) if rifa.derechos_pagados is not None else None,
                ),
                dato("Base", f"{pct_derechos} de {formato_pesos(total, rifa.moneda)}" if total else None),
                dato("Pagado el", srv.fecha_txt(pago.resuelto_en) if pago and pago.resuelto_en else None),
            ]
        ),
    }
    return {
        **comun,
        "texto": "Cada sello tiene su comprobante. Clover los revisa antes de publicar la rifa.",
        "filas": con_estado([fila_rifador, fila_premio, fila_autorizada, fila_poliza, fila_derechos]),
    }
