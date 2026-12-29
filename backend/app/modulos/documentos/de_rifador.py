"""Las descargas de quien rifa. Los reportes llevan alias y números: nunca nombres ni documentos de quien compra."""

import uuid
from collections.abc import Sequence
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pb
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.documentos import archivos, reportes, rifadores
from app.documentos.archivos import Campo, nombre
from app.documentos.datos import fecha, fecha_hora, miles, pesos
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoNumero, NumeroRifa
from app.modulos.documentos import armar
from app.modulos.documentos.servicio import (
    Listo,
    acta_de,
    consecutivo,
    en_lista,
    entrega_de_rifa,
    filas_de_entrega,
    reglamento,
)
from app.modulos.jugadores import municipios
from app.modulos.jugadores.modelos import Municipio, UbicacionCompra
from app.modulos.pagos.modelos import EstadoPago, Pago
from app.modulos.rifadores import ventas as ventas_rifa
from app.modulos.rifas import garantias, reglas
from app.modulos.rifas.catalogo_publico import ESTADOS_PUBLICOS
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos import servicio as sorteos
from app.modulos.sorteos.modelos import Liquidacion, ReporteVentas

VENTAS_EN_PDF = 40
VENTAS_MAXIMO = 20_000
LUGARES_EN_PDF = 6
DISPONIBLES_MAXIMO = 3_000
VENDIDOS_EN_PDF = 5_000
EXTRACTO_DIAS = 366

ESTADO = {
    EstadoRifa.EN_VENTA: "En venta",
    EstadoRifa.VENTAS_CERRADAS: "Ventas cerradas",
    EstadoRifa.GANADOR_NO_VENDIDO: "Se sortea de nuevo",
    EstadoRifa.SORTEADA: "Por entregar",
    EstadoRifa.PREMIO_ENTREGADO: "Premio entregado",
    EstadoRifa.LIQUIDADA: "Terminada",
    EstadoRifa.CANCELADA: "Cancelada",
}


def propia(db: Session, codigo: str, rifador: Usuario) -> Rifa:
    return sorteos._rifa_del_rifador(db, codigo, rifador)


def _publicada(r: Rifa) -> None:
    if r.estado not in ESTADOS_PUBLICOS:
        raise NoEncontrado("Se puede descargar cuando la rifa esté en venta.", "RIFA_SIN_PUBLICAR")


# ---- Para vender -----------------------------------------------------------------------------------------------------


def afiche(db: Session, r: Rifa) -> Listo:
    _publicada(r)
    return Listo(nombre("afiche-qr", r.codigo, ext="pdf"), lambda: rifadores.afiche(armar.rifa(db, r)))


def numeros_disponibles(db: Session, r: Rifa) -> Listo:
    if r.estado != EstadoRifa.EN_VENTA:
        raise NoEncontrado("La rifa no está en venta: no tiene números disponibles.", "SIN_NUMEROS_DISPONIBLES")
    libres = (NumeroRifa.rifa_id == r.id, NumeroRifa.estado == EstadoNumero.DISPONIBLE)
    total = db.scalar(select(func.count()).select_from(NumeroRifa).where(*libres)) or 0
    if not total:
        raise NoEncontrado("Todos los números están vendidos o reservados.", "SIN_NUMEROS_DISPONIBLES")

    def hacer() -> bytes:
        nums = db.scalars(
            select(NumeroRifa.numero).where(*libres).order_by(NumeroRifa.numero).limit(DISPONIBLES_MAXIMO)
        )
        titulo = "Números disponibles"
        if total > DISPONIBLES_MAXIMO:
            titulo += f" · primeros {miles(DISPONIBLES_MAXIMO)} de {miles(total)}"
        formato = _formato(db, r)
        return rifadores.numeros(
            armar.rifa(db, r), titulo, f"Corte {fecha_hora(reloj.ahora())}", [formato(n) for n in nums]
        )

    return Listo(nombre("numeros-disponibles", r.codigo, reloj.hoy_bogota(), ext="pdf"), hacer)


def _formato(db: Session, r: Rifa) -> Any:
    """Como `armar.numero`, sin releer las reglas en cada número."""
    ancho = len(armar.numero(db, r, 0))
    return lambda n: str(n).zfill(ancho)


def comprobante_publicacion(db: Session, r: Rifa) -> Listo:
    pago = (
        db.scalar(select(Pago).where(Pago.referencia == r.pago_previo_referencia)) if r.pago_previo_referencia else None
    )
    if pago is None or pago.estado != EstadoPago.APROBADO or pago.resuelto_en is None:
        raise NoEncontrado("Esta rifa no tiene un pago de publicación aprobado.", "PAGO_PREVIO_NO_ENCONTRADO")
    params = armar.reglas(db, r)
    detalle = pago.detalle or {}
    partes = {
        k: (guardado if guardado is not None else detalle.get(k)) or 0
        for k, guardado in (
            ("derechos", r.derechos_pagados),
            ("comision", r.comision_pagada),
            ("poliza", r.poliza_pagada),
        )
    }
    if sum(partes.values()) != pago.monto:
        raise Conflicto("CUENTAS_NO_CUADRAN", "Las cuentas de este documento no cuadran. Escríbenos y lo revisamos.")
    d = armar.rifa(db, r)
    emitido = f"de {pesos(d.emitido, r.moneda)} emitidos"
    conceptos = [
        (concepto, calculo, partes[k])
        for k, concepto, calculo in (
            ("derechos", "Derechos de explotación", f"{formato_pb(params.derechos_explotacion_pb)} {emitido}"),
            (
                "comision",
                "Comisión de Clover",
                f"{formato_pb(params.comision_plataforma_pb)} {emitido}",
            ),
            ("poliza", "Póliza de cumplimiento", f"{formato_pb(params.poliza_prima_pb)} del valor del premio"),
        )
        if partes[k]
    ]
    return Listo(
        nombre("comprobante-pago", pago.referencia, ext="pdf"),
        lambda: rifadores.comprobante_publicacion(
            d,
            referencia=pago.referencia,
            cuando=pago.resuelto_en or pago.creado_en,
            medio=armar.MEDIO.get(pago.medio or "", pago.medio or armar.SIN_DATO),
            conceptos=conceptos,
        ),
    )


# ---- Ventas ----------------------------------------------------------------------------------------------------------

CAMPOS_VENTAS = [
    Campo("fecha", "Fecha", "hora", 18),
    Campo("alias", "Quién compró", "texto", 22),
    Campo("boletos", "Boletos", "numero", 10),
    Campo("numeros", "Números", "texto", 40),
    Campo("valor", "Valor", "pesos", 14),
    Campo("medio", "Medio de pago", "texto", 16),
]
NOTA_ALIAS = "Lleva alias y cantidad de boletos. No trae nombres ni documentos."


def _compras(db: Session, r: Rifa, cuantas: int) -> list[dict[str, Any]]:
    # `nombre_publico` viene en esas filas y aquí se deja por fuera a propósito.
    return [
        {
            "fecha": f["hora"],
            "alias": f["alias"],
            "boletos": f["cantidad"],
            "numeros": f["numeros"],
            "valor": f["total"],
            "medio": f["medio_visible"] or armar.SIN_DATO,
        }
        for f in ventas_rifa.ventas_recientes(db, r, Paginacion(1, cuantas)).items
    ]


def _lugares(db: Session, r: Rifa, total: int) -> list[tuple[str, int]]:
    """Boletos por municipio de compra: los que más compran, el resto junto y lo que no se sabe."""
    ultima = (
        select(UbicacionCompra.reserva_id, UbicacionCompra.municipio)
        .where(UbicacionCompra.municipio.is_not(None))
        .distinct(UbicacionCompra.reserva_id)
        .order_by(UbicacionCompra.reserva_id, UbicacionCompra.registrada_en.desc())
        .subquery()
    )
    filas = db.execute(
        select(Municipio.nombre, func.count())
        .select_from(Boleto)
        .join(ultima, ultima.c.reserva_id == Boleto.reserva_id)
        .join(Municipio, Municipio.codigo == ultima.c.municipio)
        .where(Boleto.rifa_id == r.id, Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Municipio.codigo, Municipio.nombre)
        .order_by(func.count().desc(), Municipio.nombre)
    ).all()
    salida = [(municipios.nombre_propio(n), int(c)) for n, c in filas[:LUGARES_EN_PDF]]
    otros = sum(int(c) for _, c in filas[LUGARES_EN_PDF:])
    sin = total - sum(int(c) for _, c in filas)
    return salida + [(t, n) for t, n in (("Otros lugares", otros), (armar.SIN_DATO, sin)) if n] or [(armar.SIN_DATO, 0)]


def reporte_ventas(db: Session, r: Rifa, formato: str = "pdf") -> Listo:
    _publicada(r)
    ahora = reloj.ahora()
    archivo = nombre("reporte-ventas", r.codigo, reloj.hoy_bogota(), ext=formato)

    def hacer() -> bytes:
        if formato != "pdf":
            filas = _compras(db, r, VENTAS_MAXIMO)
            return reportes.generar(
                formato,
                "Reporte de ventas",
                CAMPOS_VENTAS,
                filas,
                codigo=r.codigo,
                periodo=f"{r.codigo} · {r.nombre_premio or ''} · corte {fecha_hora(ahora)}",
                quien=armar.rifador(db, r.rifador_id)[0],
                cuando=ahora,
                nota=NOTA_ALIAS,
            )
        v = ventas_rifa.ventas(db, r)
        vendidos = v["total"]["boletos"]
        return rifadores.reporte_ventas(
            armar.rifa(db, r),
            corte=ahora,
            vendidos=vendidos,
            compradores=v["compradores_distintos"],
            por_dia=[(f"{x['fecha']:%d/%m}", x["boletos"]) for x in v["por_dia"]],
            ventas=[
                (fecha_hora(f["fecha"]), f["boletos"], f["alias"], f["valor"], _corto(f["numeros"]))
                for f in _compras(db, r, VENTAS_EN_PDF)
            ],
            lugares=_lugares(db, r, vendidos),
            estado=ESTADO.get(EstadoRifa(r.estado), "En venta"),
        )

    return Listo(archivo, hacer)


def _corto(nums: str) -> str:
    """Una compra de 100 boletos no llena la hoja: el detalle completo va en Excel."""
    lista = nums.split(", ")
    return nums if len(lista) <= 12 else f"{', '.join(lista[:12])} y {len(lista) - 12} más"


def cierre(db: Session, r: Rifa) -> ReporteVentas:
    rep = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == r.id))
    if rep is None:
        raise NoEncontrado("Este reporte sale cuando cierren las ventas.", "VENTAS_SIN_CERRAR")
    return rep


CAMPOS_CIERRE = [Campo("numero", "Boleto", "texto", 12), Campo("estado", "Estado", "texto", 14)]
CAMPOS_CIERRE_ALIAS = [*CAMPOS_CIERRE, Campo("alias", "Quién compró", "texto", 22)]
CAMPOS_CIERRE_AUTORIDAD = [
    *CAMPOS_CIERRE,
    Campo("nombre", "Nombre", "texto", 30),
    Campo("documento", "Documento", "texto", 20),
]


def reporte_previo(
    db: Session, r: Rifa, formato: str = "pdf", *, para_autoridad: bool = False, quien: str | None = None
) -> Listo:
    """La lista tal como quedó al cerrar: lo que se anuló después del cierre sigue apareciendo vendido."""
    rep = cierre(db, r)
    if formato == "pdf" and rep.vendidos > VENDIDOS_EN_PDF:
        raise ErrorClover(
            "PDF_MUY_LARGO",
            f"Son {miles(rep.vendidos)} boletos y en PDF caben {miles(VENDIDOS_EN_PDF)}. Descárgalo en Excel.",
            422,
            detalles={"total": rep.vendidos, "maximo": VENDIDOS_EN_PDF},
        )
    codigo = f"R-{consecutivo(r)}-{reloj.en_zona(rep.generado_en):%m%d}"

    def hacer() -> bytes:
        formatear = _formato(db, r)
        vendidos: list[dict[str, Any]] = []
        anulados: set[int] = set()
        for b in db.execute(
            select(
                Boleto.numero,
                Boleto.estado,
                Boleto.anulado_en,
                Boleto.titular_nombre,
                Usuario.alias,
                Usuario.tipo_documento,
                Usuario.numero_documento,
            )
            .join(Usuario, Usuario.id == Boleto.titular_id)
            .where(Boleto.rifa_id == r.id)
            .order_by(Boleto.numero)
        ):
            if b.estado == EstadoBoleto.ANULADO and (b.anulado_en is None or b.anulado_en <= rep.generado_en):
                anulados.add(b.numero)
                continue
            vendidos.append(
                {
                    "n": b.numero,
                    "numero": formatear(b.numero),
                    "estado": "Vendido",
                    "alias": b.alias or ventas_rifa.ALIAS_SIN_ALIAS,
                    "nombre": b.titular_nombre,
                    "documento": armar.terminado(b.tipo_documento, b.numero_documento),
                }
            )
        ocupados = {f["n"] for f in vendidos}
        anulados -= ocupados
        sin_vender = [
            n
            for n in db.scalars(select(NumeroRifa.numero).where(NumeroRifa.rifa_id == r.id).order_by(NumeroRifa.numero))
            if n not in ocupados and n not in anulados
        ]
        otros = [
            {"numero": formatear(n), "estado": estado}
            for estado, lista in (("Anulado", sorted(anulados)), ("Sin vender", sin_vender))
            for n in lista
        ]
        # La misma huella para quien rifa y para la autoridad: solo números y estado.
        huella = _huella_sellada(db, r) or archivos.huella_datos(CAMPOS_CIERRE, [*vendidos, *otros])
        if formato == "xlsx":
            return reportes.generar(
                formato,
                "Reporte antes del sorteo",
                CAMPOS_CIERRE_AUTORIDAD if para_autoridad else CAMPOS_CIERRE_ALIAS,
                [*vendidos, *otros],
                codigo=codigo,
                periodo=f"{r.codigo} · {r.nombre_premio or ''} · cierre de ventas {fecha_hora(rep.generado_en, True)}",
                quien=quien or armar.rifador(db, r.rifador_id)[0],
                cuando=reloj.ahora(),
                nota="Trae nombres y documentos: es confidencial." if para_autoridad else NOTA_ALIAS,
                resumen=[("Huella de la lista", huella)],
            )
        return rifadores.reporte_previo(
            armar.rifa(db, r, completo=para_autoridad),
            codigo=codigo,
            vendidos=[
                (f["numero"], f"{f['nombre']} · {f['documento']}" if para_autoridad else f["alias"]) for f in vendidos
            ],
            sin_vender=[formatear(n) for n in sin_vender],
            anulados=[formatear(n) for n in sorted(anulados)],
            huella=huella,
            cerrado=rep.generado_en,
            para_autoridad=para_autoridad,
        )

    que = "reporte-previo-autoridad" if para_autoridad else "reporte-previo"
    return Listo(nombre(que, codigo, ext=formato), hacer)


def _huella_sellada(db: Session, r: Rifa) -> str | None:
    from app.modulos.documentos.servicio import activo

    if not activo("transparencia"):
        return None
    from app.modulos.transparencia import sellado

    lista = sellado.lista_de(db, r.id)
    return lista[1].huella if lista else None


# ---- Cuentas ---------------------------------------------------------------------------------------------------------


def _cuenta(c: dict[str, Any] | None) -> str:
    if not c or not c.get("terminacion"):
        return "Cuenta sin registrar"
    return f"{c.get('banco') or 'Cuenta'}, termina en {c['terminacion']}"


def liquidacion(db: Session, r: Rifa, rifador: Usuario) -> Listo:
    from app.modulos.dinero_entrega import desembolsos
    from app.modulos.dinero_entrega.modelos import Desembolso

    sorteos.ver_liquidacion(db, r.codigo, rifador)  # 404 si todavía no hay
    vista = desembolsos.vista_rifador(db, rifador, r.codigo)  # confirma si crea el desembolso
    liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == r.id))
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == r.id))
    assert liq is not None and d is not None
    ajustes = [(a["concepto"], int(a["valor"])) for a in d.ajustes or []]
    total = (
        liq.ventas
        - liq.costo_pasarela
        + liq.comision_pagada
        - liq.comision_causada
        + liq.derechos_pagados
        - liq.derechos_causados
        - sum(v for _, v in ajustes)
    )
    if total != d.valor or liq.ventas != liq.boletos_vendidos * (r.precio_boleto or 0):
        # Una cuenta que no da se revisa: no se entrega un documento con un total que no es el que se transfiere.
        raise Conflicto("CUENTAS_NO_CUADRAN", "Las cuentas de este documento no cuadran. Escríbenos y lo revisamos.")
    codigo = f"LQ-{consecutivo(r)}"

    def hacer() -> bytes:
        pasos = []
        for p in vista["linea"]:
            cuando = datetime.fromisoformat(p["fecha"]) if p["fecha"] else None
            pasos.append((p["titulo"], fecha_hora(cuando) if cuando else p["nota"] or "", p["estado"] == "hecho"))
        return rifadores.liquidacion(
            armar.rifa(db, r),
            codigo=codigo,
            vendidos=liq.boletos_vendidos,
            pasarela=liq.costo_pasarela,
            comision_pagada=liq.comision_pagada,
            comision_real=liq.comision_causada,
            cuenta=_cuenta(d.cuenta_destino or vista["cuenta_destino"]),
            estado=vista["estado"],
            emitido=liq.calculada_en,
            pasos=pasos,
            derechos=(liq.derechos_pagados, liq.derechos_causados) if liq.derechos_pagados else None,
            ajustes=ajustes,
            tarifa_pasarela=formato_pb(armar.reglas(db, r).pasarela_pb),
            poliza=liq.poliza_pagada,
        )

    return Listo(nombre("liquidacion", codigo, ext="pdf"), hacer)


TIPO_CUENTA = {"ahorros": "Ahorros", "corriente": "Corriente"}


def transferencia(db: Session, r: Rifa, rifador: Usuario) -> Listo:
    from app.modulos.dinero_entrega.modelos import Desembolso, EstadoDesembolso

    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == r.id))
    if d is None or d.estado != EstadoDesembolso.TRANSFERIDO or d.transferido_en is None:
        raise NoEncontrado("Todavía no te hemos transferido lo de esta rifa.", "TRANSFERENCIA_NO_HECHA")
    cuenta, cuando = d.cuenta_destino or {}, d.transferido_en
    tipo = TIPO_CUENTA.get(cuenta.get("tipo") or "", cuenta.get("tipo") or "Cuenta")
    return Listo(
        nombre("comprobante-transferencia", d.codigo, ext="pdf"),
        lambda: rifadores.comprobante_transferencia(
            armar.rifa(db, r),
            codigo=d.codigo,
            valor=d.valor,
            cuando=cuando,
            banco=cuenta.get("banco") or armar.SIN_DATO,
            cuenta=f"{tipo} · termina en {cuenta['terminacion']}" if cuenta.get("terminacion") else armar.SIN_DATO,
            liquidacion_codigo=f"LQ-{consecutivo(r)}",
        ),
    )


CAMPOS_EXTRACTO = [
    Campo("fecha", "Fecha", "fecha", 12),
    Campo("movimiento", "Movimiento", "texto", 46),
    Campo("rifa", "Rifa", "texto", 12),
    Campo("referencia", "Referencia", "texto", 20),
    Campo("valor", "Valor", "pesos", 16),
]


def _movimientos(db: Session, rifador: Usuario, desde: datetime, hasta: datetime) -> list[dict[str, Any]]:
    """Lo que de verdad entró o salió: pagos de publicación, devoluciones y transferencias."""
    from app.modulos.dinero_entrega.modelos import (
        Desembolso,
        DestinatarioDevolucion,
        Devolucion,
        EstadoDesembolso,
        EstadoDestinatario,
        TipoDevolucion,
    )
    from app.modulos.pagos.modelos import TipoPago

    salida: list[dict[str, Any]] = []

    def agrega(cuando: datetime | None, texto: str, r: Rifa | None, referencia: str, valor: int) -> None:
        salida.append(
            {
                "cuando": cuando,
                "fecha": armar.dia(cuando),
                "movimiento": texto + (f" {r.nombre_premio or r.codigo}" if r else ""),
                "rifa": r.codigo if r else None,
                "referencia": referencia,
                "valor": valor,
            }
        )

    for p, r in db.execute(
        select(Pago, Rifa)
        .outerjoin(Rifa, Rifa.id == Pago.rifa_id)
        .where(
            Pago.pagador_id == rifador.id,
            Pago.tipo == TipoPago.PAGO_PREVIO_RIFA,
            Pago.estado.in_((EstadoPago.APROBADO, EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO)),
            Pago.resuelto_en.between(desde, hasta),
        )
    ):
        agrega(p.resuelto_en, "Pago de publicación,", r, p.referencia, -p.monto)
    for d, r in db.execute(
        select(Desembolso, Rifa)
        .join(Rifa, Rifa.id == Desembolso.rifa_id)
        .where(
            Rifa.rifador_id == rifador.id,
            Desembolso.estado == EstadoDesembolso.TRANSFERIDO,
            Desembolso.transferido_en.between(desde, hasta),
        )
    ):
        agrega(d.transferido_en, "Transferencia por", r, d.codigo, d.valor)
    for dest, dev, r in db.execute(
        select(DestinatarioDevolucion, Devolucion, Rifa)
        .join(Devolucion, Devolucion.id == DestinatarioDevolucion.devolucion_id)
        .outerjoin(Rifa, Rifa.id == Devolucion.rifa_id)
        .where(
            DestinatarioDevolucion.usuario_id == rifador.id,
            Devolucion.tipo == TipoDevolucion.PAGO_PREVIO_RIFADOR,
            DestinatarioDevolucion.estado == EstadoDestinatario.DEVUELTA,
            DestinatarioDevolucion.devuelta_en.between(desde, hasta),
        )
    ):
        agrega(dest.devuelta_en, "Devolución del pago de publicación,", r, dev.codigo, dest.valor)
    return sorted(salida, key=lambda f: f["cuando"], reverse=True)


def _por_rifa(
    db: Session, rifador: Usuario, con_movimiento: set[str], desde: datetime, hasta: datetime
) -> list[dict[str, Any]]:
    """Cada rifa que vendió o tuvo movimientos en el período, con sus cuentas completas al último día pedido."""
    from app.modulos.dinero_entrega.modelos import Desembolso, EstadoDesembolso

    rifas = list(db.scalars(select(Rifa).where(Rifa.rifador_id == rifador.id).order_by(Rifa.publicada_en.desc())))
    ids = [r.id for r in rifas]
    totales, recientes = numeros.ventas(db, ids, hasta=hasta), numeros.ventas(db, ids, desde=desde, hasta=hasta)
    pasado = hasta < reloj.ahora()
    salida = []
    for r in rifas:
        if r.id not in recientes and r.codigo not in con_movimiento:
            continue
        if r.estado not in (*ESTADOS_PUBLICOS, EstadoRifa.CANCELADA):
            continue
        n, ventas = totales.get(r.id, (0, 0))
        liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == r.id))
        if liq is not None and liq.calculada_en <= hasta:
            pasarela, comision, descontada = liq.costo_pasarela, liq.comision_causada, liq.comision_descontada
        else:
            params = armar.reglas(db, r)
            esc = reglas.liquidar(
                params,
                r.precio_boleto or 0,
                n,
                r.valor_premio or 0,
                r.derechos_pagados or 0,
                r.comision_pagada or 0,
                r.poliza_pagada or 0,
            )
            pasarela, descontada = esc.costo_pasarela, esc.comision_descontada
            comision = esc.comision_causada if params.comision_al_liquidar else r.comision_pagada or 0
        d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == r.id))
        hecho = (
            d is not None
            and d.estado == EstadoDesembolso.TRANSFERIDO
            and d.transferido_en is not None
            and d.transferido_en <= hasta
        )
        sin_guardar = hecho or r.estado == EstadoRifa.CANCELADA
        estado = ESTADO.get(EstadoRifa(r.estado), "—")
        if pasado:  # el estado de ese día no se guarda: solo se sabe si ya se había transferido
            estado = "Transferida" if hecho else "—"
        salida.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio or r.codigo,
                "vendido": ventas,
                "pasarela": pasarela,
                "comision": comision,
                "transferido": d.valor if d is not None and hecho else 0,
                "guardadas": 0 if sin_guardar else ventas,
                "te_queda": 0 if sin_guardar else ventas - pasarela - descontada,
                "estado": estado,
            }
        )
    return salida


# Los mismos nombres en el PDF, el Excel, la API y la pantalla de Pagos.
CIFRAS_EXTRACTO = {
    "vendido": "Vendido",
    "transferido": "Te transferimos",
    "guardadas": "Ventas guardadas",
    "te_queda": "Te queda después de comisión y pasarela",
}


def _datos_extracto(
    db: Session, rifador: Usuario, desde: date | None, hasta: date | None
) -> tuple[date, date, list[dict[str, Any]], list[dict[str, Any]], dict[str, int]]:
    hasta = hasta or reloj.hoy_bogota()
    desde = desde or hasta.replace(day=1)
    if hasta < desde:
        raise ErrorClover("RANGO_INVALIDO", "La fecha «Hasta» no puede ser anterior a «Desde».", 422)
    if (hasta - desde).days > EXTRACTO_DIAS:
        raise ErrorClover("RANGO_MUY_LARGO", "El extracto cubre máximo un año. Elige un rango más corto.", 422)
    inicio = reloj.en_bogota(desde, time.min)
    fin = reloj.en_bogota(hasta + timedelta(days=1), time.min) - timedelta(microseconds=1)
    movimientos = _movimientos(db, rifador, inicio, fin)
    por_rifa = _por_rifa(db, rifador, {f["rifa"] for f in movimientos}, inicio, fin)
    return desde, hasta, movimientos, por_rifa, {k: sum(f[k] for f in por_rifa) for k in CIFRAS_EXTRACTO}


def extracto_datos(
    db: Session, rifador: Usuario, desde: date | None = None, hasta: date | None = None
) -> dict[str, Any]:
    """Lo mismo del PDF y del Excel, para la pantalla. Sin movimientos llega en ceros."""
    desde, hasta, movimientos, por_rifa, sumas = _datos_extracto(db, rifador, desde, hasta)
    return {
        "desde": desde,
        "hasta": hasta,
        "resumen": [
            {"clave": k, "texto": texto, "valor": sumas[k], "valor_texto": pesos(sumas[k])}
            for k, texto in CIFRAS_EXTRACTO.items()
        ],
        "por_rifa": por_rifa,
        "movimientos": [{k: f[k] for k in ("fecha", "movimiento", "referencia", "valor")} for f in movimientos],
    }


def extracto(
    db: Session, rifador: Usuario, desde: date | None = None, hasta: date | None = None, formato: str = "pdf"
) -> Listo:
    desde, hasta, movimientos, por_rifa, sumas = _datos_extracto(db, rifador, desde, hasta)
    if not movimientos and not por_rifa:
        raise NoEncontrado("No tienes ventas ni movimientos en esas fechas.", "SIN_MOVIMIENTOS")
    codigo = f"XT-{hasta:%Y-%m}"
    resumen = [(texto, pesos(sumas[k])) for k, texto in CIFRAS_EXTRACTO.items()]

    def hacer() -> bytes:
        quien, rotulo, documento = armar.rifador(db, rifador.id)
        if formato == "xlsx":
            return reportes.generar(
                formato,
                "Extracto de pagos",
                CAMPOS_EXTRACTO,
                movimientos,
                codigo=codigo,
                periodo=f"Del {fecha(desde)} al {fecha(hasta)}",
                quien=quien,
                cuando=reloj.ahora(),
                resumen=[
                    *resumen,
                    *(
                        (
                            f["nombre"],
                            f"Vendido {pesos(f['vendido'])} · pasarela {pesos(f['pasarela'])} · comisión "
                            f"{pesos(f['comision'])} · transferido {pesos(f['transferido'])} · te queda "
                            f"{pesos(f['te_queda'])} · {f['estado']}",
                        )
                        for f in por_rifa
                    ),
                ],
            )
        return rifadores.extracto(
            rifador=quien,
            nit=documento,
            rotulo_documento=rotulo,
            codigo=codigo,
            desde=desde,
            hasta=hasta,
            resumen=resumen,
            movimientos=[(fecha(f["fecha"]), f["movimiento"], f["referencia"], f["valor"]) for f in movimientos]
            or [("—", "Sin movimientos en estas fechas", "—", 0)],
            por_rifa=[
                (f["nombre"], f["vendido"], f["pasarela"], f["comision"], f["transferido"], f["estado"])
                for f in por_rifa
            ],
        )

    quien_es = armar.rifador(db, rifador.id)[0]
    return Listo(nombre("extracto-pagos", quien_es, hasta, ext=formato), hacer)


def acta_entrega(db: Session, r: Rifa, premio: uuid.UUID | None = None) -> Listo:
    """El acta que registró: con el nombre de quien ganó, que ya ve en R16, y su documento terminado en…"""
    return acta_de(db, entrega_de_rifa(db, r, premio), para="rifador")


# ---- Lista -----------------------------------------------------------------------------------------------------------


def lista(db: Session, r: Rifa, rifador: Usuario) -> list[dict[str, Any]]:
    base = f"/rifador/rifas/{r.codigo}"
    filas: Sequence[tuple[str, str, str, str, Any, tuple[str, ...]]] = [
        (
            "reglamento",
            "Reglamento",
            "Lo que se publica con tu rifa.",
            "reglamento",
            lambda: reglamento(db, r),
            ("pdf",),
        ),
        ("afiche", "Afiche con QR", "Para imprimir y pegar en tu local.", "afiche", lambda: afiche(db, r), ("pdf",)),
        (
            "numeros_disponibles",
            "Números disponibles",
            "Los que quedan por vender en este momento.",
            "numeros-disponibles",
            lambda: numeros_disponibles(db, r),
            ("pdf",),
        ),
        (
            "reporte_ventas",
            "Reporte de ventas",
            "Con alias. El detalle completo va en Excel y CSV.",
            "reporte-ventas",
            lambda: reporte_ventas(db, r),
            ("pdf", "xlsx", "csv"),
        ),
        (
            "reporte_previo",
            "Reporte antes del sorteo",
            "La lista cerrada de los boletos que participan.",
            "reporte-previo",
            lambda: reporte_previo(db, r, "xlsx"),
            ("pdf", "xlsx"),
        ),
        (
            "liquidacion",
            "Liquidación",
            "Lo que vendiste, los costos y lo que te desembolsamos.",
            "liquidacion",
            lambda: liquidacion(db, r, rifador),
            ("pdf",),
        ),
        (
            "transferencia",
            "Comprobante de transferencia",
            "Lo que te transferimos y a qué cuenta.",
            "transferencia",
            lambda: transferencia(db, r, rifador),
            ("pdf",),
        ),
    ]
    salida = [
        en_lista(clave, titulo, detalle, f"{base}/{ruta}", preparar, formatos)
        for clave, titulo, detalle, ruta, preparar, formatos in filas
    ]
    if not garantias.es_verificada(r) or r.pago_previo_referencia:
        salida.insert(
            1,
            en_lista(
                "comprobante_publicacion",
                "Comprobante de pago",
                "Lo que pagaste para enviar tu rifa a revisión.",
                f"{base}/comprobante-publicacion",
                lambda: comprobante_publicacion(db, r),
            ),
        )
    if armar.usa_loteria(db, r):
        from app.modulos.documentos.servicio import acta_resultado

        salida.append(
            en_lista(
                "acta_resultado",
                "Acta del resultado",
                "El número de la lotería, las dos fuentes y el boleto ganador.",
                f"/rifas/{r.codigo}/acta-resultado",
                lambda: acta_resultado(db, r),
            )
        )
    salida += filas_de_entrega(
        db,
        r,
        base,
        [
            (
                "acta_entrega",
                "Acta de entrega",
                "Qué entregaste, cuándo, dónde y las firmas.",
                "acta-entrega",
                lambda premio: acta_entrega(db, r, premio),
            )
        ],
    )
    from app.modulos.documentos import de_garantias

    return salida + de_garantias.lista(db, r) + de_garantias.lista_regalos(db, r)
