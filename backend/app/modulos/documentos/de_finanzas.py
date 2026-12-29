"""Las descargas de Finanzas en PDF, Excel y CSV: el corte de la pasarela, las partidas de una conciliación, los
derechos, las comisiones y quién ha comprado.

Las cuentas son las de `dinero_entrega`, las de la pantalla. Llevan alias, nunca apellidos ni documentos.
"""

from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.documentos import reportes
from app.documentos.archivos import Campo, nombre
from app.documentos.datos import fecha, fecha_hora, miles, pesos
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.documentos.servicio import Listo, consecutivo
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas.modelos import EstadoRifa, Rifa

RIFAS_MAXIMO = 20_000
ESTADO_PARTIDA = {"abierta": "Abierta", "explicada": "Explicada", "resuelta": "Resuelta"}

CAMPOS_CORTE = [
    Campo("codigo", "Rifa", ancho=11),
    Campo("nombre", "Nombre", ancho=28),
    Campo("boletos", "Boletos", "numero", 10),
    Campo("valor", "En Clover", "pesos", 16),
    Campo("pagos", "Pagos", "numero", 9),
    Campo("pasarela", "En la pasarela", "pesos", 16),
    Campo("contracargos", "Contracargos", "pesos", 15),
    Campo("diferencia", "Diferencia", "pesos", 15),
    Campo("partidas_abiertas", "Partidas abiertas", "numero", 11),
]
CAMPOS_PARTIDAS = [
    Campo("codigo", "Partida", ancho=13),
    Campo("usuario", "Usuario", ancho=18),
    Campo("detalle", "Detalle", ancho=46),
    Campo("valor", "Valor", "pesos", 15),
    Campo("estado", "Estado", ancho=12),
    Campo("nota", "Nota", ancho=34),
]
CAMPOS_DERECHOS = [
    Campo("codigo", "Rifa", ancho=11),
    Campo("nombre", "Nombre", ancho=26),
    Campo("rifador", "Quien rifa", ancho=22),
    Campo("sorteo", "Sorteo", "fecha", 12),
    Campo("total_emitido", "Total emitido", "pesos", 16),
    Campo("tarifa", "Tarifa", ancho=8),
    Campo("pagado", "Pagados", "pesos", 15),
    Campo("causado", "Causados", "pesos", 15),
    Campo("por_girar", "Por girar", "pesos", 15),
    Campo("estado", "Estado", ancho=20),
]
CAMPOS_COMISIONES = [
    Campo("codigo", "Rifa", ancho=11),
    Campo("nombre", "Nombre", ancho=26),
    Campo("rifador", "Quien rifa", ancho=22),
    Campo("sorteo", "Sorteo", "fecha", 12),
    Campo("vendido", "Vendido", "pesos", 16),
    Campo("tarifa", "Tarifa", ancho=8),
    Campo("comision", "Comisión", "pesos", 15),
    Campo("pasarela", "Pasarela", "pesos", 14),
    Campo("neto", "Para quien rifa", "pesos", 16),
    Campo("estado", "Estado", ancho=13),
]
CAMPOS_COMPRADORES = [
    Campo("codigo", "Usuario", ancho=13),
    Campo("alias", "Alias", ancho=24),
    Campo("compras", "Compras", "numero", 10),
    Campo("boletos", "Boletos", "numero", 10),
    Campo("valor", "Valor", "pesos", 16),
    Campo("ultima_compra", "Última compra", "hora", 17),
]


def corte(db: Session, formato: str, quien: str, solo_radicadas: bool = False) -> Listo:
    """Cada rifa contra el último corte leído, como en la pantalla de conciliación."""
    from app.modulos.dinero_entrega import conciliacion
    from app.modulos.dinero_entrega.modelos import Conciliacion

    ultimo = conciliacion.ultimo_corte(db)
    if ultimo is None:
        raise NoEncontrado("Todavía no hemos leído ningún corte de la pasarela.", "CORTE_SIN_LEER")

    def hacer() -> bytes:
        en_pantalla = conciliacion.listar(db, Paginacion(1, RIFAS_MAXIMO))["filas"]
        cuentas = {
            r.codigo: (r, c)
            for r, c in db.execute(select(Rifa, Conciliacion).join(Rifa, Rifa.id == Conciliacion.rifa_id))
        }
        filas: list[dict[str, Any]] = []
        for f in en_pantalla:
            r, c = cuentas[f["rifa"]["codigo"]]
            if solo_radicadas and r.radicado is None:
                continue
            filas.append(
                {
                    "codigo": r.codigo,
                    "nombre": r.nombre_premio or "",
                    "boletos": c.clover_boletos,
                    "valor": c.clover_valor,
                    "pagos": c.pasarela_pagos,
                    "pasarela": c.pasarela_valor,
                    "contracargos": c.contracargos_valor,
                    "diferencia": c.diferencia,
                    "partidas_abiertas": f["partidas_abiertas"],
                }
            )
        return reportes.generar(
            formato,
            "Corte de la pasarela",
            CAMPOS_CORTE,
            filas,
            codigo=f"CP-{ultimo.fecha:%Y%m%d}",
            periodo=f"Corte del {fecha_hora(ultimo.corte_en)}",
            quien=quien,
            cuando=reloj.ahora(),
            nota="La diferencia es lo que recibió la pasarela, menos los contracargos, menos lo vendido en Clover.",
        )

    return Listo(nombre("corte-pasarela", ultimo.fecha, ext=formato), hacer)


def exigir_conciliable(r: Rifa) -> None:
    from app.modulos.dinero_entrega import conciliacion

    if r.estado not in conciliacion.RIFAS_CONCILIABLES | {EstadoRifa.EN_VENTA}:
        raise NoEncontrado("Esta rifa todavía no tiene ventas que conciliar.", "RIFA_SIN_CONCILIACION")


def partidas(db: Session, r: Rifa, formato: str, lector: Usuario, quien: str) -> Listo:
    from app.modulos.dinero_entrega import conciliacion

    exigir_conciliable(r)

    def hacer() -> bytes:
        det = conciliacion.detalle_conciliacion(db, r.codigo, lector)
        comparada = det["corte"] is not None  # sin corte no hay contra qué comparar: un cero diría que cuadra
        filas = [
            {
                "codigo": p["id"],
                "usuario": (p["usuario"] or {}).get("alias") or (p["usuario"] or {}).get("codigo") or "",
                "detalle": p["detalle"],
                "valor": p["valor"],
                "estado": ESTADO_PARTIDA.get(p["estado"], p["estado"]),
                "nota": p["nota"] or "",
            }
            for p in det["lista"]
        ]
        return reportes.generar(
            formato,
            "Partidas de la conciliación",
            CAMPOS_PARTIDAS,
            filas,
            codigo=f"PC-{consecutivo(r)}",
            periodo=f"{r.codigo} · {r.nombre_premio or ''}",
            quien=quien,
            cuando=reloj.ahora(),
            nota=None
            if comparada
            else "Todavía no hemos leído ningún corte de la pasarela: la rifa no se ha comparado.",
            resumen=[
                ("Vendido en Clover", pesos(det["clover"]["valor"], r.moneda)),
                ("Neto en la pasarela", pesos(det["pasarela"]["neto"] if comparada else None, r.moneda)),
                ("Diferencia", pesos(det["diferencia"] if comparada else None, r.moneda)),
                ("Partidas abiertas", str(det["partidas_abiertas"])),
            ],
        )

    return Listo(nombre("partidas", r.codigo, reloj.hoy_bogota(), ext=formato), hacer)


def _periodo(desde: date | None, hasta: date | None, que: str, todo: str) -> str:
    if desde and hasta:
        return f"{que} del {fecha(desde)} al {fecha(hasta)}"
    if desde:
        return f"{que} desde el {fecha(desde)}"
    return f"{que} hasta el {fecha(hasta)}" if hasta else todo


def _de_rifas(
    formato: str,
    titulo: str,
    sigla: str,
    campos: list[Campo],
    filas: list[dict[str, Any]],
    filtros: Any,
    segmento: str | None,
    quien: str,
    **extra: Any,
) -> bytes:
    """Los dos reportes que van rifa por rifa. `filas` son las de la pantalla."""
    planas = [
        {
            **{c.clave: f.get(c.clave) for c in campos},
            "codigo": f["rifa"]["codigo"],
            "nombre": f["rifa"]["nombre"] or "",
            "rifador": f["rifa"]["rifador"] or f["rifa"]["rifador_codigo"] or "",
            "sorteo": datetime.fromisoformat(f["rifa"]["sorteo"]) if f["rifa"]["sorteo"] else None,
            "estado": f["estado_texto"],
        }
        for f in filas
    ]
    textos = filtros.textos() + ([("Estado", segmento)] if segmento else [])
    return reportes.generar(
        formato,
        titulo,
        campos,
        planas,
        codigo=f"{sigla}-{reloj.hoy_bogota():%Y%m%d}",
        periodo=_periodo(filtros.desde, filtros.hasta, "Sorteos", "Todas las rifas"),
        quien=quien,
        cuando=reloj.ahora(),
        filtros=" · ".join(f"{k}: {v}" for k, v in textos) or None,
        **extra,
    )


def derechos(db: Session, formato: str, filtros: Any, segmento: str, quien: str) -> Listo:
    from app.modulos.dinero_entrega import finanzas

    def hacer() -> bytes:
        salida = finanzas.derechos(db, filtros, Paginacion(1, RIFAS_MAXIMO), segmento)
        t = salida["resumen"]["totales"]
        return _de_rifas(
            formato,
            "Derechos de explotación",
            "DE",
            CAMPOS_DERECHOS,
            salida["filas"],
            filtros,
            finanzas.TEXTO_DERECHOS.get(segmento),
            quien,
            nota="Los derechos causados se conocen al liquidar la rifa.",
            resumen=[
                ("Rifas", miles(t["rifas"])),
                ("Pagados", pesos(t["pagado"])),
                ("Por girar", pesos(t["por_girar"])),
            ],
        )

    return Listo(nombre("derechos", reloj.hoy_bogota(), ext=formato), hacer)


def comisiones(db: Session, formato: str, filtros: Any, segmento: str, quien: str) -> Listo:
    from app.modulos.dinero_entrega import finanzas

    textos = {"por_liquidar": "Por liquidar", "liquidadas": "Liquidadas"}

    def hacer() -> bytes:
        salida = finanzas.comisiones(db, filtros, Paginacion(1, RIFAS_MAXIMO), segmento)
        t = salida["resumen"]["totales"]
        return _de_rifas(
            formato,
            "Comisión de Clover",
            "CC",
            CAMPOS_COMISIONES,
            salida["filas"],
            filtros,
            textos.get(segmento),
            quien,
            nota="La comisión, la pasarela y lo que recibe quien rifa se conocen al liquidar.",
            resumen=[
                ("Rifas liquidadas", miles(t["rifas"])),
                ("Vendido, ya liquidado", pesos(t["vendido"])),
                ("Comisión", pesos(t["comision"])),
            ],
        )

    return Listo(nombre("comisiones", reloj.hoy_bogota(), ext=formato), hacer)


def compradores(db: Session, formato: str, desde: date | None, hasta: date | None, quien: str) -> Listo:
    """Quién ha comprado, por el valor. Cuentan los boletos vigentes; un regalo es de quien lo pagó."""
    if desde and hasta and desde > hasta:
        raise ErrorClover("RANGO_INVALIDO", "La fecha inicial va antes de la final.", 422, detalles={"campo": "desde"})

    def hacer() -> bytes:
        compro = func.coalesce(Pago.pagador_id, Boleto.titular_id)
        compra = func.coalesce(Boleto.pago_id, Boleto.id)
        valor = func.sum(Boleto.precio_pagado)
        ultima = func.max(Boleto.emitido_en)
        q = (
            select(compro.label("quien"), func.count(compra.distinct()), func.count(), valor, ultima)
            .outerjoin(Pago, Pago.id == Boleto.pago_id)
            .where(Boleto.estado != EstadoBoleto.ANULADO)
        )
        if desde:
            q = q.where(Boleto.emitido_en >= reloj.en_bogota(desde, time.min))
        if hasta:
            q = q.where(Boleto.emitido_en < reloj.en_bogota(hasta + timedelta(days=1), time.min))
        cuentas = db.execute(q.group_by(compro).order_by(valor.desc(), ultima.desc())).all()
        personas = {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_([c[0] for c in cuentas])))}
        filas = [
            {
                "codigo": personas[id_].codigo,
                "alias": personas[id_].alias or "Sin alias",
                "compras": compras,
                "boletos": boletos,
                "valor": int(suma or 0),
                "ultima_compra": ultimo,
            }
            for id_, compras, boletos, suma, ultimo in cuentas
        ]
        return reportes.generar(
            formato,
            "Quién ha comprado",
            CAMPOS_COMPRADORES,
            filas,
            codigo=f"QC-{reloj.hoy_bogota():%Y%m%d}",
            periodo=_periodo(desde, hasta, "Compras", "Todas las compras"),
            quien=quien,
            cuando=reloj.ahora(),
            nota="No cuenta los boletos anulados. Un boleto regalado cuenta para quien lo pagó.",
            resumen=[("Personas", miles(len(filas))), ("Boletos", miles(sum(f["boletos"] for f in filas)))],
        )

    return Listo(nombre("compradores", reloj.hoy_bogota(), ext=formato), hacer)
