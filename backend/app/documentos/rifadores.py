"""Documentos para quien rifa: reglamento, pagos, reportes, liquidación y el afiche con el QR."""

from collections.abc import Sequence
from datetime import date, datetime

from app.core.dinero import en_su_moneda
from app.documentos import marca as m
from app.documentos.datos import Rifa, fecha, fecha_hora, miles, pesos, porcentaje
from app.documentos.piezas import (
    Aviso,
    Chips,
    Cifras,
    Columna,
    Columnas,
    Filas,
    Huella,
    Pasos,
    Pila,
    Qr,
    Tabla,
    Texto,
    Titulo,
    escribir,
    pildora,
    plano,
)
from app.documentos.plantilla import RESPONSABLE, Documento, web


@en_su_moneda
def reglamento(r: Rifa, version: date) -> bytes:
    """El reglamento sale de los datos de la rifa: lo que se publica y lo que se firma dicen lo mismo."""
    url = r.enlace or f"{web()}/r/{r.codigo.lower()}"
    doc = Documento(
        "Reglamento de la rifa",
        r.codigo,
        subtitulo=plano(r.nombre),
        emitido=f"Versión del {fecha(version)}",
        estado=r.nivel,
        juego=True,
        verificar=url,
    )
    doc.poner(
        Cifras(
            [
                ("Boleto", pesos(r.precio)),
                ("Boletos", miles(r.boletos)),
                ("Premio", pesos(r.valor_premio)),
                ("Sorteo", fecha(r.sorteo)),
            ]
        )
    )
    if len(r.premios) > 1:
        doc.poner(
            Tabla(
                [Columna("Premio", 2, fuerte=True), Columna("Qué incluye", 3), Columna("Valor", 1.2, "d")],
                [[p.nombre, p.detalle, pesos(p.valor)] for p in r.premios],
                ["Todo el combo", "", pesos(r.valor_premio)],
            ),
            aire=16,
        )
    no_vendido = (
        "Si el número ganador no se vendió, la rifa se sortea de nuevo entre los vendidos, con el siguiente sorteo de la misma "
        "lotería. Te avisamos la fecha."
        if r.loteria
        else "Si el número ganador no se vendió, la rifa se sortea de nuevo entre los vendidos, en una fecha nueva que aprueba "
        "Clover. Te avisamos la fecha."
    )
    minimo = f" La compra mínima es de {r.compra_minima} boletos." if r.compra_minima else ""
    un_premio = r.premios[0]
    donde = r.lugar[0].lower() + r.lugar[1:] if r.lugar.startswith("Todo") else r.lugar
    doc.clausulas(
        [
            (
                "Quién responde",
                f"La rifa es de {plano(r.rifador)}, {r.identificacion}, con domicilio en {plano(r.domicilio)}. Clover verificó su "
                f"identidad y presta la plataforma. {('Autorización: ' + r.autorizacion_texto + '.') if r.autorizacion else r.autorizacion_texto}",
            ),
            (
                "El premio",
                (
                    f"{plano(un_premio.nombre)}. {plano(un_premio.detalle)}".strip()
                    if len(r.premios) == 1
                    else "Un solo boleto gana todos los premios de la tabla."
                )
                + f" Vale {pesos(r.valor_premio)}, el {porcentaje(r.valor_premio * 100 / r.emitido)} del total de boletos. Es nuevo y "
                "nunca se cambia por dinero.",
            ),
            (
                "Quién puede comprar",
                f"Personas mayores de 18 años, con sus datos reales. Se vende en {donde}. Una persona puede comprar hasta "
                f"100 boletos por compra.{minimo}",
            ),
            (
                "Cómo se compra",
                f"Solo en Clover. Cada boleto cuesta {pesos(r.precio)} y queda a nombre de quien lo compra. Los números se guardan "
                "10 minutos mientras se paga. Lo que se pague por fuera no participa.",
            ),
            (
                "Hasta cuándo se vende",
                f"Hasta el {fecha_hora(r.cierre)}, o antes si se acaban los boletos. Después nadie compra ni anula boletos, y la "
                "lista de vendidos se guarda antes del sorteo.",
            ),
            ("Cómo sale el ganador", f"El {fecha_hora(r.sorteo)}. {r.como_sale}\n{no_vendido}"),
            (
                "Cómo se publica el resultado",
                "Se publica en Clover cuando dos fuentes coinciden, y le avisamos a cada persona que compró."
                if r.loteria
                else "Se publica en Clover apenas llega el número, con la prueba para que cualquiera lo compruebe.",
            ),
            (
                "Entrega del premio",
                f"El rifador lo entrega en un máximo de {r.entrega_dias} días desde que Clover verifica a quien "
                f"ganó, con acta, fotos y firmas. Quien gana "
                f"presenta su documento original. Tiene hasta el {fecha(r.vence)} para reclamarlo.",
            ),
            (
                "Si el premio no se entrega",
                f"Clover responde con el respaldo de entrega {r.respaldo}, hasta {pesos(r.valor_premio)}. No es un seguro ni una "
                "póliza."
                if r.respaldo
                else "Responde la garantía que respalda esta rifa, por el valor total del premio.",
            ),
            (
                "Impuestos",
                "Los premios de rifas pagan el impuesto de ganancia ocasional, del 20 %. Antes de la entrega te decimos cuánto es, "
                "quién lo paga y cómo.",
            ),
            (
                "Si la rifa se cancela",
                "Se devuelve el total pagado por cada boleto, sin descuentos, al mismo medio de pago.",
            ),
            (
                "Datos personales",
                "Clover trata los datos según su política. El rifador ve el alias de quien compra; el nombre y el documento solo se "
                "usan para entregar el premio y para cumplir la ley.",
            ),
            ("Reclamos", "Se abren en la app o en la web, en «Ayuda». Se responden en máximo 15 días hábiles."),
        ]
    )
    return doc.bytes()


@en_su_moneda
def comprobante_publicacion(
    r: Rifa, *, referencia: str, cuando: datetime, medio: str, conceptos: Sequence[tuple[str, str, int]]
) -> bytes:
    total = sum(v for _, _, v in conceptos)
    doc = Documento(
        "Comprobante de pago",
        referencia,
        estilo="destacado",
        etiqueta="Pagaste para enviar tu rifa a revisión",
        protagonista=pesos(total),
        subtitulo=f"{r.codigo} · {plano(r.nombre)}",
        estado="Pagado",
        nota_pie="No es una factura electrónica de venta",
    )
    doc.poner(
        Filas(
            [
                ("A nombre de", f"{plano(r.rifador)} · {r.identificacion}"),
                ("Fecha", fecha_hora(cuando, True)),
                ("Medio de pago", medio),
                ("Referencia", referencia),
            ],
            9.4,
        ),
        aire=18,
    )
    doc.poner(
        Tabla(
            [Columna("Concepto", 1.6, fuerte=True), Columna("Cómo se calcula", 2.6), Columna("Valor", 1.1, "d")],
            [[a, b, pesos(v)] for a, b, v in conceptos],
            ["Total", "", pesos(total)],
        ),
        aire=18,
    )
    doc.poner(
        Aviso(
            "Revisamos tu identidad, el premio y las evidencias. Si vendes menos boletos de los que emitiste, al final te "
            "devolvemos la parte que corresponde a los que no vendiste. Si no aprobamos la rifa, te devolvemos el total.",
            "Lo que sigue",
        )
    )
    return doc.bytes()


@en_su_moneda
def reporte_ventas(
    r: Rifa,
    *,
    corte: datetime,
    vendidos: int,
    compradores: int,
    por_dia: Sequence[tuple[str, int]],
    ventas: Sequence[tuple[str, int, str, int, str]],
    lugares: Sequence[tuple[str, int]],
    estado: str = "En venta",
) -> bytes:
    """Lleva alias y cantidad de boletos. No trae nombres ni documentos."""
    recaudo = vendidos * r.precio
    doc = Documento(
        "Reporte de ventas",
        r.codigo,
        subtitulo=plano(r.nombre),
        emitido=f"Corte {fecha_hora(corte)}",
        estado=estado,
        nota_pie="Lleva alias y cantidad de boletos. No trae nombres ni documentos",
    )
    doc.poner(
        Cifras(
            [
                ("Recaudo", pesos(recaudo)),
                ("Vendidos", f"{miles(vendidos)} de {miles(r.boletos)}"),
                ("Compradores", miles(compradores)),
                ("Avance", porcentaje(round(vendidos * 100 / r.boletos, 1))),
            ]
        ),
        aire=18,
    )
    doc.poner(
        Columnas(
            [
                Pila([Titulo("Boletos por día", 13), _Barras(por_dia)], 10),
                Pila([Titulo("Dónde compran", 13), Filas([(a, f"{miles(n)} boletos") for a, n in lugares], 9)], 10),
            ],
            (1.7, 1),
            aire=26,
        ),
        aire=20,
    )
    doc.seccion("Ventas", f"Las {len(ventas)} compras más recientes. El detalle completo va en Excel.")
    doc.poner(
        Tabla(
            [
                Columna("Fecha", 1.5),
                Columna("Quién compró", 1.4, fuerte=True),
                Columna("Boletos", 0.7, "d"),
                Columna("Números", 2.2),
                Columna("Valor", 1.1, "d"),
            ],
            [[f, alias, n, nums, pesos(v)] for f, n, alias, v, nums in ventas],
            None,
        )
    )
    return doc.bytes()


class _Barras:
    """Barras simples: un solo color, valor encima y el eje sin adornos."""

    def __init__(self, datos: Sequence[tuple[str, int]], alto: float = 118) -> None:
        self.datos, self._alto = datos, alto

    def alto(self, w: float) -> float:
        return self._alto

    def pintar(self, c, x: float, y: float, w: float) -> None:  # type: ignore[no-untyped-def]
        n, mayor = len(self.datos), max(v for _, v in self.datos) or 1
        paso, base = w / n, y - self._alto + 14
        for i, (rotulo, v) in enumerate(self.datos):
            h = (self._alto - 32) * v / mayor
            a = min(26.0, paso * 0.66)
            bx = x + i * paso + (paso - a) / 2
            m.esquina_ganadora(c, bx, base + max(h, 2), a, max(h, 2), 5, m.PINO if i < n - 1 else m.TREBOL)
            escribir(c, str(v), x + i * paso, base + h + 5, m.FUERTE, 7.8, 0, "c", paso, m.NEGRO)
            escribir(c, rotulo, x + i * paso, base - 11, m.TEXTO, 7.4, 0, "c", paso, m.TERCIARIO)
        c.setStrokeColor(m.LINEA)
        c.setLineWidth(0.8)
        c.line(x, base, x + w, base)


@en_su_moneda
def reporte_previo(
    r: Rifa,
    *,
    codigo: str,
    vendidos: Sequence[tuple[str, str]],
    sin_vender: Sequence[str],
    anulados: Sequence[str],
    huella: str,
    cerrado: datetime,
    para_autoridad: bool = False,
) -> bytes:
    """La lista cerrada antes del sorteo. Quien rifa ve el alias; Clover y la autoridad, nombre y documento."""
    doc = Documento(
        "Reporte antes del sorteo",
        codigo,
        subtitulo=f"{r.codigo} · {plano(r.nombre)}",
        emitido=fecha_hora(cerrado),
        estado="Lista cerrada",
        verificar=f"{web()}/r/{r.codigo.lower()}",
        nota_pie="Trae nombres y documentos: es confidencial"
        if para_autoridad
        else "Lleva alias. No trae nombres ni documentos",
    )
    doc.poner(
        Cifras(
            [
                ("Vendidos", miles(len(vendidos))),
                ("Sin vender", miles(len(sin_vender))),
                ("Anulados", miles(len(anulados))),
                ("Emitidos", miles(r.boletos)),
            ]
        )
    )
    doc.poner(
        Filas(
            [
                ("Cierre de ventas", fecha_hora(cerrado, True)),
                ("Sorteo", f"{fecha_hora(r.sorteo)} · {r.loteria or 'Número al azar'}"),
                ("Responde por la rifa", f"{plano(r.rifador)} · {r.identificacion}"),
                ("Autorización", r.autorizacion_texto),
                ("Valor vendido", pesos(len(vendidos) * r.precio)),
            ]
        ),
        aire=14,
    )
    doc.poner(Huella(huella, "Huella de la lista (SHA-256)"), aire=16)
    doc.seccion("Boletos vendidos", "Solo estos participan. La lista no cambia después del cierre.")
    n = 2 if para_autoridad else 4
    alto_col = -(-len(vendidos) // n)
    cols = [
        Columna("Boleto", 0.7, fuerte=True),
        Columna("Nombre y documento" if para_autoridad else "Quién", 2.4 if para_autoridad else 1.1),
    ] * n
    filas = []
    for i in range(alto_col):
        fila: list[str] = []
        for k in range(n):
            j = i * n + k  # en orden de lectura, para que cada hoja siga la numeración
            fila += list(vendidos[j]) if j < len(vendidos) else [" ", " "]
        filas.append(fila)
    doc.poner(Tabla(cols, filas, cuerpo=8, aire=3.2), aire=16)
    if sin_vender:
        doc.seccion("Boletos sin vender", "No participan del sorteo.")
        _corridos(doc, sin_vender)
    if anulados:
        doc.seccion("Boletos anulados")
        _corridos(doc, anulados)
    return doc.bytes()


def _corridos(doc: Documento, nums: Sequence[str]) -> None:
    """Números seguidos, de a pocos renglones completos: un párrafo no se parte entre dos hojas."""

    def texto(lista: Sequence[str]) -> Texto:
        return Texto("  ".join(lista), 8.6, m.TERCIARIO, interlinea=1.6)

    renglones: list[Sequence[str]] = []
    for i in range(0, len(nums), 500):  # medir de a 500: con miles, un solo párrafo se vuelve lento
        p = texto([*(renglones.pop() if renglones else []), *nums[i : i + 500]])._p()
        p.wrap(doc.ancho, 10_000)
        renglones += [palabras for _, palabras in p.blPara.lines]
    for i in range(0, len(renglones), 6):
        doc.poner(texto([n for r in renglones[i : i + 6] for n in r]), aire=12 if i + 6 >= len(renglones) else 0)


@en_su_moneda
def liquidacion(
    r: Rifa,
    *,
    codigo: str,
    vendidos: int,
    pasarela: int,
    comision_pagada: int,
    comision_real: int,
    cuenta: str,
    estado: str,
    emitido: datetime,
    pasos: Sequence[tuple[str, str, bool]],
    derechos: tuple[int, int] | None = None,
    ajustes: Sequence[tuple[str, int]] = (),
    tarifa_pasarela: str = "2,9 %",
    poliza: int = 0,
) -> bytes:
    """`ajustes`: descuentos ya pedidos sobre el desembolso (concepto, valor positivo). `poliza`: la que pagó antes."""
    bruto = vendidos * r.precio
    netas, dev = bruto - pasarela, comision_pagada - comision_real
    dev_derechos = derechos[0] - derechos[1] if derechos else 0
    total = netas + dev + dev_derechos - sum(v for _, v in ajustes)
    adelanto = comision_pagada + (derechos[0] if derechos else 0) + poliza
    doc = Documento(
        "Liquidación",
        codigo,
        estilo="destacado",
        etiqueta="Te desembolsamos",
        protagonista=pesos(total),
        subtitulo=f"{plano(r.nombre)} · {r.codigo} · {cuenta}",
        estado=estado,
    )
    filas: list[list[str]] = [
        ["Boletos vendidos", f"{miles(vendidos)} × {pesos(r.precio)}", pesos(bruto)],
        ["Pasarela de pagos", f"{tarifa_pasarela} de lo vendido", pesos(-pasarela)],
        [
            "Comisión que te devolvemos",
            f"Pagaste {pesos(comision_pagada)}; por lo vendido son {pesos(comision_real)}",
            pesos(dev),
        ]
        if dev >= 0
        else ["Comisión de Clover", "Por lo vendido. No la pagaste por adelantado", pesos(dev)],
    ]
    if derechos:
        filas.append(["Derechos que te devolvemos", "Por los boletos que no se vendieron", pesos(dev_derechos)])
    filas += [["Descuento", concepto, pesos(-v)] for concepto, v in ajustes]
    doc.seccion("La cuenta")
    doc.poner(
        Tabla(
            [Columna("Concepto", 2.1, fuerte=True), Columna("De dónde sale", 1.9), Columna("Valor", 1.1, "d")],
            filas,
            [
                "Te desembolsamos",
                "Ventas, menos pasarela, más lo que devolvemos"
                if comision_pagada >= comision_real and not ajustes
                else "Todo lo anterior, sumado y restado",
                pesos(total),
            ],
        ),
        aire=18,
    )
    doc.poner(
        Columnas(
            [
                Pila([Titulo("Cómo va", 13), Pasos(pasos)], 10),
                Pila(
                    [
                        Titulo("Tu resultado", 13),
                        Filas(
                            [
                                ("Te desembolsamos", pesos(total)),
                                ("Pagaste por adelantado", pesos(-adelanto)),
                                ("Valor del premio", pesos(-r.valor_premio)),
                                ("Te queda", pesos(total - adelanto - r.valor_premio)),
                            ],
                            9,
                        ),
                    ],
                    10,
                ),
            ],
            (1, 1.15),
            aire=28,
        ),
        aire=18,
    )
    doc.poner(
        Texto(
            f"Liquidación del {fecha_hora(emitido)}. «Tu resultado» es una referencia: no incluye impuestos ni otros gastos de tu empresa.",
            8.4,
            m.TERCIARIO,
        )
    )
    return doc.bytes()


@en_su_moneda
def comprobante_transferencia(
    r: Rifa, *, codigo: str, valor: int, cuando: datetime, banco: str, cuenta: str, liquidacion_codigo: str
) -> bytes:
    doc = Documento(
        "Comprobante de transferencia",
        codigo,
        estilo="destacado",
        etiqueta="Te transferimos",
        protagonista=pesos(valor),
        subtitulo=f"{plano(r.nombre)} · {r.codigo}",
        estado="Transferido",
    )
    doc.poner(
        Filas(
            [
                ("Fecha", fecha_hora(cuando, True)),
                ("Banco", banco),
                ("Cuenta", cuenta),
                ("Titular", f"{plano(r.rifador)} · {r.identificacion}"),
                ("Referencia", codigo),
                ("Liquidación", liquidacion_codigo),
                ("Quién transfiere", "Clover S.A.S."),
            ],
            9.6,
        ),
        aire=20,
    )
    doc.poner(
        Aviso(
            "Solo transferimos a una cuenta a nombre de quien rifa. Si algo no cuadra, escríbenos desde «Pagos» con la referencia.",
            "Tu plata, a tu cuenta",
        )
    )
    return doc.bytes()


def extracto(
    *,
    rifador: str,
    nit: str,
    codigo: str,
    desde: date,
    hasta: date,
    resumen: Sequence[tuple[str, str]],
    movimientos: Sequence[tuple[str, str, str, int]],
    por_rifa: Sequence[tuple[str, int, int, int, int, str]],
    rotulo_documento: str = "NIT",
) -> bytes:
    doc = Documento(
        "Extracto de pagos",
        codigo,
        subtitulo=f"{plano(rifador)} · {rotulo_documento} {nit}",
        emitido=f"Del {fecha(desde)} al {fecha(hasta)}",
    )
    doc.poner(Cifras(resumen[:2]), aire=8)
    doc.poner(Cifras(resumen[2:]), aire=18)
    doc.seccion("Por rifa")
    doc.poner(
        Tabla(
            [
                Columna("Rifa", 2.1, fuerte=True),
                Columna("Vendido", 1.1, "d"),
                Columna("Pasarela", 1, "d"),
                Columna("Comisión", 1, "d"),
                Columna("Transferido", 1.1, "d"),
                Columna("Estado", 1.2),
            ],
            [[n, pesos(v), pesos(-p), pesos(-k), pesos(t) if t else "—", e] for n, v, p, k, t, e in por_rifa],
            [
                "Total",
                pesos(sum(f[1] for f in por_rifa)),
                pesos(-sum(f[2] for f in por_rifa)),
                pesos(-sum(f[3] for f in por_rifa)),
                pesos(sum(f[4] for f in por_rifa)),
                "",
            ],
        ),
        aire=20,
    )
    doc.seccion("Movimientos")
    doc.poner(
        Tabla(
            [
                Columna("Fecha", 1),
                Columna("Movimiento", 2.6, fuerte=True),
                Columna("Referencia", 1.2),
                Columna("Valor", 1.1, "d"),
            ],
            [[f, d, ref, pesos(v)] for f, d, ref, v in movimientos],
        )
    )
    return doc.bytes()


@en_su_moneda
def afiche(r: Rifa) -> bytes:
    """Para la vitrina: se lee de lejos y se escanea de cerca. La línea de juego responsable no se puede quitar."""
    url = r.enlace or f"{web()}/r/{r.codigo.lower()}"
    doc = Documento("Afiche", r.codigo, subtitulo=r.nombre, sin_encabezado=True, juego=True)
    c, x, w = doc.c, 28.0, doc.w - 56
    arriba, alto = doc.h - 28, 690.0
    m.esquina_ganadora(c, x, arriba, w, alto, 28, m.PINO)
    m.logo(c, x + 30, arriba - 30, 30, claro=True)
    pildora(c, r.nivel, x + w - 30, arriba - 36, m.MENTA, m.PINO, "d", con_visto=True)
    t = Titulo(r.nombre, 42, m.BLANCO, m.MONUMENTAL, -0.04, interlinea=1.04)
    while t.cuerpo > 33 and t.alto(w - 60) > t.cuerpo * 1.1:  # mejor en un renglón, si no toca achicarlo mucho
        t.cuerpo -= 1
    if t.alto(w - 60) > t.cuerpo * 1.1:
        t.cuerpo = 40
        while t.alto(w - 60) > 92:
            t.cuerpo -= 1
    y = arriba - 88
    t.pintar(c, x + 30, y, w - 60)
    y -= t.alto(w - 60) + 10
    escribir(c, f"Boleto a {pesos(r.precio)}", x + 30, y - 16, m.TITULO, 19, -0.02, color=m.MENTA)
    y -= 46
    base = arriba - alto + 118
    caja = y - base
    m.esquina_ganadora(c, x + 30, y, w - 60, caja, 22, m.TREBOL)
    lado = min(262.0, caja - 36 - 118)
    Qr(f"https://{url}", lado, aire=18).pintar(c, x + 30, y - (caja - 84 - lado - 36) / 2 - 4, w - 60)
    escribir(c, "Escanea y elige tu número", x + 30, base + 46, m.TITULO, 20, -0.02, "c", w - 60, m.NEGRO)
    escribir(c, url, x + 30, base + 24, m.FUERTE, 12, 0, "c", w - 60, m.NEGRO)
    escribir(
        c,
        f"Sortea el {fecha_hora(r.sorteo)} · {r.loteria or 'Número al azar'}",
        x + 30,
        base - 28,
        m.FUERTE,
        12,
        color=m.BLANCO,
    )
    Texto(
        f"Rifa de {plano(r.rifador.rstrip('.'))}. "
        + (f"Autorización {r.autorizacion_texto}." if r.autorizacion else r.autorizacion_texto),
        10,
        m.MENTA,
    ).pintar(c, x + 30, base - 38, w - 60)
    escribir(c, RESPONSABLE, x + 30, base - 90, m.MEDIO, 10, color=m.BLANCO)
    return doc.bytes()


def numeros(r: Rifa, titulo: str, codigo: str, nums: Sequence[str]) -> bytes:
    """Lista corta de números, para imprimir (por ejemplo, los disponibles)."""
    doc = Documento(titulo, codigo, subtitulo=f"{r.codigo} · {plano(r.nombre)}")
    for i in range(0, len(nums), 160):
        doc.poner(Chips(nums[i : i + 160], m.SUPERFICIE, m.NEGRO, 10), aire=6)
    return doc.bytes()


__all__ = [
    "afiche",
    "comprobante_publicacion",
    "comprobante_transferencia",
    "extracto",
    "liquidacion",
    "numeros",
    "reglamento",
    "reporte_previo",
    "reporte_ventas",
]
