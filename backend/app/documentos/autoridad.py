"""Documentos para el equipo y la autoridad: solicitud, derechos, ficha y reportes. Todos en la familia formal."""

from collections.abc import Sequence
from datetime import date, datetime

from app.core.dinero import en_su_moneda
from app.documentos.datos import Rifa, fecha, fecha_hora, miles, pesos, porcentaje
from app.documentos.piezas import (
    Aviso,
    Cifras,
    Columna,
    Columnas,
    Filas,
    Firmas,
    Huella,
    Pila,
    Tabla,
    Texto,
    Titulo,
    plano,
)
from app.documentos.plantilla import Documento


@en_su_moneda
def solicitud(
    r: Rifa,
    *,
    codigo: str,
    ante: str,
    cuando: date,
    documentos: Sequence[tuple[str, str, int | None, str]],
    contacto: str,
    derechos: int | None = None,
    tarifa: str,
    premio_minimo: str,
) -> bytes:
    """Carátula del expediente que se radica ante el operador o la autoridad, con el índice de lo que va adentro."""
    doc = Documento(
        "Solicitud de autorización de rifa",
        codigo,
        subtitulo=f"Para {plano(ante)}",
        emitido=fecha(cuando),
        estado="Para radicar",
    )
    doc.poner(
        Texto(
            f"<b>{plano(r.rifador)}</b>, {r.identificacion}, por medio de Clover S.A.S., pide autorización para la rifa «{plano(r.nombre)}» "
            "con los datos de este expediente.",
            10.2,
        ),
        aire=14,
    )
    doc.poner(
        Columnas(
            [
                Pila(
                    [
                        Titulo("Quién rifa", 12),
                        Filas(
                            [
                                ("Razón social", plano(r.rifador)),
                                (r.rotulo_documento, r.nit),
                                ("Representante", plano(r.representante)),
                                ("Domicilio", plano(r.domicilio)),
                                ("Contacto", contacto),
                            ],
                            8.6,
                            0.36,
                            aire=4,
                        ),
                    ],
                    6,
                ),
                Pila(
                    [
                        Titulo("La rifa", 12),
                        Filas(
                            [
                                ("Inicio de ventas", fecha(r.publicada)),
                                ("Fin de ventas", fecha_hora(r.cierre)),
                                ("Sorteo", fecha_hora(r.sorteo)),
                                ("Cómo sale", r.loteria or "Número aleatorio"),
                                ("Dónde se vende", r.lugar),
                                *([("Le corresponde a", plano(r.autoriza))] if r.autoriza else []),
                            ],
                            8.6,
                            0.38,
                            aire=4,
                        ),
                    ],
                    6,
                ),
            ],
            aire=26,
        ),
        aire=18,
    )
    derechos = r.emitido * 14 // 100 if derechos is None else derechos
    doc.seccion("Emisión y plan de premios")
    doc.poner(
        Tabla(
            [Columna("Concepto", 2.2, fuerte=True), Columna("Cálculo", 2.2), Columna("Valor", 1.1, "d")],
            [
                ["Valor total de la emisión", f"{miles(r.boletos)} boletos × {pesos(r.precio)}", pesos(r.emitido)],
                *[[p.nombre, p.detalle or "Con IVA", pesos(p.valor)] for p in r.premios],
                [
                    "Plan de premios",
                    f"{porcentaje(round(r.valor_premio * 100 / r.emitido, 2))} de la emisión · mínimo {premio_minimo}",
                    pesos(r.valor_premio),
                ],
                ["Derechos de explotación", f"{tarifa} de la emisión", pesos(derechos)],
            ],
        ),
        aire=12,
    )
    doc.seccion("Documentos del expediente", "Cada archivo lleva su huella: si cambia, se nota.")
    doc.poner(
        Tabla(
            [
                Columna("N.º", 0.4, "d"),
                Columna("Documento", 2.8, fuerte=True),
                Columna("Archivo", 2.4),
                Columna("Páginas", 0.7, "d"),
                Columna("Huella", 1.3),
            ],
            [[i, n, a, p, h[:12] + "…" if len(h) > 12 else h] for i, (n, a, p, h) in enumerate(documentos, 1)],
        ),
        aire=18,
    )
    doc.seccion("Declaración y firmas", junto=150)
    doc.poner(
        Texto(
            "Declaramos que los datos de esta solicitud y los documentos del expediente son ciertos. Las ventas no empiezan "
            "hasta tener el número de autorización.",
            9.4,
        ),
        aire=8,
    )
    doc.poner(
        Firmas(
            [(r.representante, f"Representante de {r.rifador}", None), ("Clover S.A.S.", "Representante legal", None)]
        )
    )
    return doc.bytes()


@en_su_moneda
def comprobante_derechos(
    r: Rifa,
    *,
    codigo: str,
    vendido: int | None,
    pagado: datetime | None,
    girado: date | None,
    movimiento: str,
    medio: str,
    derechos: int | None = None,
    causados: int | None = None,
    tarifa: str = "14 %",
) -> bytes:
    """`derechos` y `causados`: lo que de verdad se pagó y lo que corresponde a lo vendido, si ya está calculado."""
    derechos = r.emitido * 14 // 100 if derechos is None else derechos
    doc = Documento(
        "Comprobante de derechos de explotación",
        codigo,
        subtitulo=f"{r.codigo} · {plano(r.nombre)}",
        emitido=fecha(pagado),
        estado="Pagados",
    )
    doc.poner(
        Cifras([("Emisión", pesos(r.emitido)), ("Tarifa", tarifa), ("Derechos pagados", pesos(derechos))]), aire=16
    )
    doc.poner(
        Filas(
            [
                ("Pagó", f"{plano(r.rifador)} · {r.identificacion}"),
                ("Fecha del pago", fecha_hora(pagado)),
                ("Medio", medio),
                ("Movimiento", movimiento),
                ("Autorización", r.autorizacion_texto),
                ("Girado al operador", fecha(girado) if girado else "Pendiente de giro"),
            ]
        ),
        aire=18,
    )
    if vendido is not None:
        real = vendido * 14 // 100 if causados is None else causados
        doc.seccion("Ajuste al cierre de ventas", "Los derechos se recalculan sobre lo que de verdad se vendió.")
        doc.poner(
            Tabla(
                [Columna("Concepto", 2, fuerte=True), Columna("Cálculo", 2), Columna("Valor", 1.1, "d")],
                [
                    ["Pagados por adelantado", f"{tarifa} de {pesos(r.emitido)}", pesos(derechos)],
                    ["Corresponden a lo vendido", f"{tarifa} de {pesos(vendido)}", pesos(-real)],
                ],
                ["Se devuelven al rifador", "", pesos(derechos - real)],
            ),
            aire=16,
        )
    doc.poner(Aviso("Los derechos de explotación financian los servicios de salud del país.", "Para qué sirven"))
    return doc.bytes()


@en_su_moneda
def ficha(
    r: Rifa,
    *,
    estado: str,
    vendidos: int,
    pasarela: int,
    resultado: Sequence[tuple[str, str]] | None,
    derechos: Sequence[tuple[str, str]],
    liquidacion: Sequence[tuple[str, str]] | None,
    comprobantes: Sequence[tuple[str, str, bool]],
    historia: Sequence[tuple[str, str, str]],
    exportado_por: str,
    cuando: datetime,
    recaudado: int | None = None,
) -> bytes:
    """Todo lo de una rifa en un documento, para quien la fiscaliza."""
    recaudado = vendidos * r.precio if recaudado is None else recaudado
    doc = Documento(
        "Ficha completa de la rifa",
        r.codigo,
        subtitulo=f"{plano(r.nombre)} · {plano(r.rifador)}",
        emitido=fecha_hora(cuando),
        estado=estado,
        exportado_por=exportado_por,
        nota_pie="Solo lectura",
    )
    doc.poner(
        Cifras(
            [
                ("Emitido", pesos(r.emitido)),
                ("Recaudado", pesos(recaudado)),
                ("Vendidos", f"{miles(vendidos)} de {miles(r.boletos)}"),
                ("Premio", pesos(r.valor_premio)),
            ]
        ),
        aire=16,
    )
    bloques = [
        (
            "Datos de la rifa",
            [
                ("Autorización", r.autorizacion_texto),
                ("Sorteo", fecha_hora(r.sorteo)),
                ("Cómo sale", r.loteria or "Número aleatorio"),
                ("Boleto", f"{miles(r.boletos)} de {pesos(r.precio)}"),
                ("Premio sobre lo emitido", porcentaje(round(r.valor_premio * 100 / r.emitido, 2))),
                ("Se vende en", r.lugar),
            ],
        ),
        (
            "Quién rifa",
            [
                ("Nombre", plano(r.rifador)),
                (r.rotulo_documento, r.nit),
                ("Representante", plano(r.representante)),
                ("Domicilio", plano(r.domicilio)),
                ("Respaldo de entrega", r.respaldo or "—"),
            ],
        ),
        (
            "Ventas",
            [
                ("Cierre", fecha_hora(r.cierre)),
                ("Recaudado en Clover", pesos(recaudado)),
                ("Reportado por la pasarela", pesos(pasarela)),
                ("Diferencia", pesos(pasarela - recaudado)),
            ],
        ),
        ("Resultado", list(resultado) if resultado else [("Estado", "Sin sorteo todavía")]),
        ("Derechos", list(derechos)),
        ("Liquidación", list(liquidacion) if liquidacion else [("Estado", "Todavía no existe")]),
    ]
    for i in range(0, len(bloques), 2):
        doc.poner(
            Columnas([Pila([Titulo(t, 12), Filas(f, 8.8, 0.42)], 8) for t, f in bloques[i : i + 2]], aire=28), aire=20
        )
    doc.seccion("Comprobantes")
    doc.poner(
        Tabla(
            [Columna("Comprobante", 2.4, fuerte=True), Columna("Fecha", 1.2), Columna("Estado", 1.2)],
            [[n, f, "Disponible" if d else "Todavía no existe"] for n, f, d in comprobantes],
        ),
        aire=18,
    )
    doc.seccion("Historia")
    doc.poner(
        Tabla(
            [Columna("Fecha", 1.2), Columna("Qué pasó", 2.6, fuerte=True), Columna("Quién", 1.4)],
            [list(h) for h in historia],
        )
    )
    return doc.bytes()


def reporte(
    titulo: str,
    *,
    codigo: str,
    periodo: str,
    columnas: Sequence[Columna],
    filas: Sequence[Sequence[object]],
    exportado_por: str,
    cuando: datetime,
    huella: str,
    filtros: str | None = None,
    resumen: Sequence[tuple[str, str]] = (),
    total: Sequence[object] | None = None,
    nota: str | None = None,
) -> bytes:
    """Un solo molde para todos los reportes del panel. Cambian las columnas; la hoja no."""
    doc = Documento(
        titulo,
        codigo,
        subtitulo=" · ".join(t for t in (periodo, filtros) if t),
        emitido=fecha_hora(cuando),
        horizontal=True,
        exportado_por=exportado_por,
        nota_pie=f"{miles(len(filas))} registro{'s' if len(filas) != 1 else ''} · huella de los datos {huella[:24]}…",
    )
    if resumen:
        doc.poner(Cifras(resumen, 16), aire=14)
    if nota:
        doc.poner(Texto(nota, 9), aire=10)
    if filas:
        doc.poner(Tabla(columnas, filas, total, cuerpo=8), aire=14)
    else:
        doc.poner(Aviso("No hay registros con estas fechas y filtros.", "Sin resultados"), aire=14)
    doc.poner(Huella(huella, "Huella de los datos (SHA-256)"))
    return doc.bytes()


def acta_control(
    *,
    titulo: str,
    codigo: str,
    asunto: str,
    cuando: datetime,
    datos: Sequence[tuple[str, str]],
    decision: str,
    personas: Sequence[tuple[str, str, str | None]],
) -> bytes:
    """Decisiones que exigen dos personas: quién la pidió, quién la aprobó y por qué."""
    doc = Documento(
        titulo, codigo, subtitulo=plano(asunto), emitido=fecha_hora(cuando), estado="Aprobada por dos personas"
    )
    doc.poner(Filas(datos), aire=18)
    doc.seccion("La decisión")
    doc.poner(Texto(plano(decision), 10), aire=24)
    doc.poner(Firmas(personas))
    return doc.bytes()
