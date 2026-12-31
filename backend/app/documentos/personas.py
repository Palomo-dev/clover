"""Documentos para quien compra y para cualquiera que quiera comprobar: boleto, comprobantes, pruebas y entrega."""

from collections.abc import Sequence
from datetime import date, datetime

from reportlab.lib.colors import Color
from reportlab.pdfgen.canvas import Canvas

from app.core.dinero import en_su_moneda
from app.documentos import marca as m
from app.documentos.datos import (
    Boleto,
    Entrega,
    Paso,
    Rifa,
    fecha,
    fecha_hora,
    miles,
    pesos,
)
from app.documentos.piezas import (
    Aviso,
    Chips,
    Cifras,
    Columna,
    Columnas,
    Digitos,
    Filas,
    Firmas,
    Fotos,
    Huella,
    Pasos,
    Pila,
    Qr,
    Tabla,
    Tarjeta,
    Texto,
    Titulo,
    escribir,
    pildora,
    plano,
)
from app.documentos.plantilla import Documento, web


class _Talon:
    """El boleto: verde Trébol, número gigante y un talón con el QR, separado por la línea de corte."""

    TALON = 148.0

    def __init__(self, r: Rifa, b: Boleto, url: str) -> None:
        self.r, self.b, self.url = r, b, url

    def alto(self, w: float) -> float:
        return 232

    def pintar(self, c: Canvas, x: float, y: float, w: float) -> None:
        h, corte = self.alto(w), x + w - self.TALON
        m.esquina_ganadora(c, x, y, w, h, 22, m.TREBOL)
        # Línea de corte con sus dos muescas.
        c.setFillColor(m.BLANCO)
        c.circle(corte, y, 9, stroke=0, fill=1)
        c.circle(corte, y - h, 9, stroke=0, fill=1)
        c.setStrokeColor(Color(0, 0, 0, alpha=0.35))
        c.setLineWidth(1)
        c.setDash(2, 4)
        c.line(corte, y - 16, corte, y - h + 16)
        c.setDash()
        px = x + 22
        a = pildora(c, self.b.estado, px, y - 20, m.NEGRO, m.BLANCO, con_visto=self.b.estado == "Pagado")
        pildora(c, self.r.nivel, px + a + 6, y - 20, m.BLANCO, m.PINO, con_visto=True)
        libre, cuerpo = corte - px - 20, 104.0
        while m.ancho(self.b.numero, m.MONUMENTAL, cuerpo, -0.055) > libre:
            cuerpo -= 2
        escribir(
            c, self.b.numero, px - cuerpo * 0.045, y - 48 - 104 * 0.76, m.MONUMENTAL, cuerpo, -0.055, color=m.NEGRO
        )
        t = Titulo(self.r.nombre, 17)
        while t.alto(libre) > 42:
            t.cuerpo -= 1
        t.pintar(c, px, y - 142, libre)
        yy = y - 142 - t.alto(libre) - 13
        escribir(c, self.r.rifador, px, yy, m.MEDIO, 9.6, color=m.NEGRO)
        escribir(
            c,
            f"{self.r.loteria or 'Número al azar'} · {fecha_hora(self.r.sorteo)}",
            px,
            yy - 14,
            m.MEDIO,
            9.6,
            color=m.NEGRO,
        )
        Qr(self.url, 92, aire=9).pintar(c, corte, y - 26, self.TALON)
        escribir(c, "Código del boleto", corte, y - 154, m.MEDIO, 7.8, 0, "c", self.TALON, m.NEGRO)
        escribir(c, self.b.codigo, corte, y - 169, m.CIFRAS, 11.5, -0.01, "c", self.TALON, m.NEGRO)
        escribir(c, "Pagaste", corte, y - 192, m.MEDIO, 7.8, 0, "c", self.TALON, m.NEGRO)
        escribir(c, pesos(self.b.valor), corte, y - 208, m.TITULO, 14, -0.02, "c", self.TALON, m.NEGRO)


def _como_sale(r: Rifa, boleto: str, ejemplo: str) -> Tarjeta:
    return Tarjeta(
        [
            Columnas(
                [
                    Pila(
                        [
                            Titulo("Así sale el ganador", 13, m.BLANCO),
                            Texto(r.como_sale, 9, m.MENTA),
                            Texto(
                                f"Si {'el número queda' if r.regla else 'termina'} en {ejemplo[-r.cifras :]}, gana el {boleto}.",
                                9,
                                m.MENTA,
                                fuente=m.FUERTE,
                            ),
                        ],
                        3,
                    ),
                    Digitos(ejemplo, r.cifras, 30 if len(ejemplo) < 5 else 26),
                ],
                (1.35, 1),
                centrar=True,
            )
        ],
        m.PINO,
        None,
        16,
    )


@en_su_moneda
def boleto(
    r: Rifa, b: Boleto, *, oculto: dict[str, str] | None = None, doc: Documento | None = None, cierra: bool = True
) -> bytes:
    """El tiquete electrónico: una hoja por boleto, con todo lo que pide el punto 6.1 de la norma."""
    url = f"{web()}/v/{b.codigo}"
    doc = doc or Documento(
        "Boleto",
        b.codigo,
        subtitulo=f"{r.nombre} · boleto {b.numero}",
        juego=True,
        datos_ocultos=oculto,
        sin_encabezado=True,
        verificar=url,
    )
    c = doc.c
    m.logo(c, doc.x, doc.h - 34, 21)
    escribir(c, f"Rifa {r.codigo}", doc.x, doc.h - 43, m.FUERTE, 9, 0, "d", doc.ancho, m.NEGRO)
    escribir(c, "Boleto digital a tu nombre", doc.x, doc.h - 55, m.TEXTO, 8, 0, "d", doc.ancho, m.TERCIARIO)
    doc.y = doc.h - 72
    doc.poner(_Talon(r, b, f"https://{url}"), aire=10)
    ejemplo = ("4" * max(0, 4 - r.cifras) + b.numero[-r.cifras :]).rjust(r.cifras, "0")
    doc.poner(_como_sale(r, b.numero, ejemplo), aire=10)
    premios = (
        [("Premio", plano(r.premios[0].nombre))]
        if len(r.premios) == 1
        else [(f"Premio {i}", plano(p.nombre)) for i, p in enumerate(r.premios, 1)]
    )
    doc.poner(
        Columnas(
            [
                Tarjeta(
                    [
                        Titulo("Tu compra", 11.5),
                        Filas(
                            [
                                ("Titular", plano(b.titular)),
                                ("Documento", b.documento),
                                ("Comprado", fecha_hora(b.comprado, True)),
                                ("Desde", b.lugar),
                                ("Pagaste con", b.medio),
                                ("Referencia", b.referencia),
                            ],
                            8.4,
                            0.34,
                            aire=4.1,
                        ),
                    ],
                    relleno=13,
                    aire=9,
                ),
                Tarjeta(
                    [
                        Titulo("La rifa", 11.5),
                        Filas(
                            [
                                *premios,
                                ("Valor del premio", pesos(r.valor_premio)),
                                ("Boletos", f"{miles(r.boletos)} de {pesos(r.precio)}"),
                                ("Se vende en", r.lugar),
                                ("Cierran ventas", fecha_hora(r.cierre)),
                                ("Reclama hasta el", fecha(r.vence)),
                            ],
                            8.4,
                            0.36,
                            aire=4.1,
                        ),
                    ],
                    relleno=13,
                    aire=9,
                ),
            ]
        ),
        aire=10,
    )
    # Sin fecha ni bloque: el archivo debe ser igual antes y después de sellarse (el verificador compara su huella).
    sello = f"Compara esta huella con la del registro público en {url}"
    doc.poner(
        Columnas(
            [
                Pila(
                    [
                        Texto("Responde por la rifa", 8.4, m.TERCIARIO),
                        Texto(
                            f"<b>{plano(r.rifador)}</b> · {r.identificacion}<br/>{plano(r.domicilio)}"
                            + (f"<br/>Representante: {plano(r.representante)}" if r.representante else ""),
                            8.6,
                            interlinea=1.38,
                        ),
                        Texto(
                            f"<b>Autorización:</b> {r.autorizacion_texto}" if r.autorizacion else r.autorizacion_texto,
                            8.4,
                        ),
                    ],
                    3,
                ),
                Pila([Huella(b.huella, "Huella de tu boleto (SHA-256)"), Texto(sello, 7.8, m.TERCIARIO)], 4),
            ],
            (1, 1.25),
            aire=22,
        ),
        aire=9,
    )
    doc.poner(
        Texto(
            "El boleto es personal: el premio no es al portador, y el boleto no se revende ni se pasa a otra persona. Se entrega como se anuncia y nunca se "
            "cambia por dinero. Solo mayores de 18 años.",
            7.8,
            m.TERCIARIO,
        )
    )
    return doc.bytes() if cierra else b""


def boletos(r: Rifa, bs: Sequence[Boleto]) -> bytes:
    """«Guardar todos en un PDF»: una hoja por boleto."""
    doc = Documento(
        "Tus boletos", r.codigo, subtitulo=r.nombre, juego=True, sin_encabezado=True, verificar=f"{web()}/v"
    )
    for i, b in enumerate(bs):
        if i:
            doc.c.showPage()
        boleto(r, b, doc=doc, cierra=False)
    return doc.bytes()


@en_su_moneda
def comprobante_compra(r: Rifa, bs: Sequence[Boleto]) -> bytes:
    b = bs[0]
    n = len(bs)
    doc = Documento(
        "Comprobante de compra",
        b.referencia,
        estilo="destacado",
        protagonista=pesos(sum(x.valor for x in bs)),
        subtitulo=f"{n} boleto{'s' if n > 1 else ''} de {plano(r.nombre)}",
        estado="Pagado",
        juego=True,
        nota_pie="No es una factura electrónica de venta",
    )
    doc.poner(
        Filas(
            [
                ("A nombre de", f"{plano(b.titular)} · {b.documento}"),
                ("Fecha", fecha_hora(b.comprado, True)),
                ("Medio de pago", b.medio),
                ("Referencia", b.referencia),
                ("Rifa", f"{r.codigo} · {plano(r.nombre)}"),
                ("Quién rifa", f"{plano(r.rifador)} · {r.identificacion}"),
                ("Sorteo", f"{fecha_hora(r.sorteo)} · {r.loteria or 'Número al azar'}"),
            ],
            9.4,
        ),
        aire=20,
    )
    doc.seccion("Tus números")
    doc.poner(Chips([x.numero for x in bs]), aire=16)
    doc.poner(
        Tabla(
            [
                Columna("Boleto", 0.8, fuerte=True),
                Columna("Código", 1.6),
                Columna("Rifa", 2.4),
                Columna("Valor", 1, "d"),
            ],
            [[x.numero, x.codigo, r.nombre, pesos(x.valor)] for x in bs],
            ["Total", "", "", pesos(sum(x.valor for x in bs))] if n > 1 else None,
        ),
        aire=18,
    )
    doc.poner(
        Aviso(
            "Cada boleto tiene su propio PDF y su código. Los encuentras en «Boletos», en la app o en la web."
            + ("" if r.autorizacion else f" {r.nivel}. {r.autorizacion_texto}"),
            "Tus boletos ya están a tu nombre",
        )
    )
    return doc.bytes()


@en_su_moneda
def comprobante_devolucion(
    r: Rifa, bs: Sequence[Boleto], codigo: str, motivo: str, cuando: datetime, destino: str, *, sigue: bool = False
) -> bytes:
    total = sum(b.valor for b in bs)
    doc = Documento(
        "Comprobante de devolución",
        codigo,
        estilo="destacado",
        protagonista=pesos(total),
        estado="Devuelto",
        subtitulo="Te devolvimos el cobro de más. Tu boleto sigue activo."
        if sigue
        else "Te devolvimos todo lo que pagaste, sin descuentos.",
    )
    doc.poner(
        Filas(
            [
                ("A nombre de", f"{plano(bs[0].titular)} · {bs[0].documento}"),
                ("Fecha de la devolución", fecha_hora(cuando)),
                ("Llega a", destino),
                ("Por qué", plano(motivo)),
                ("Rifa", f"{r.codigo} · {plano(r.nombre)}"),
                ("Compra original", f"{bs[0].referencia} · {fecha(bs[0].comprado)}"),
            ],
            9.4,
        ),
        aire=18,
    )
    doc.poner(
        Tabla(
            [
                Columna("Boleto", fuerte=True),
                Columna("Código", 1.6),
                Columna("Estado", 1.4),
                Columna("Devuelto", 1, "d"),
            ],
            [[b.numero, b.codigo, "Sigue activo" if sigue else "Anulado", pesos(b.valor)] for b in bs],
            ["Total", "", "", pesos(total)],
        ),
        aire=18,
    )
    doc.poner(
        Aviso(
            "El tiempo en que lo ves en tu cuenta depende de tu banco o billetera. Si no llega, abre un reclamo en la app con "
            f"el código {codigo}.",
            "Cuándo te llega",
        )
    )
    return doc.bytes()


@en_su_moneda
def respaldo(r: Rifa, emitido: date, estado: str = "Activo") -> bytes:
    codigo = r.respaldo or "—"
    url = f"{web()}/rc/{codigo.split('-')[-1]}"
    doc = Documento(
        "Respaldo de entrega",
        codigo,
        estilo="destacado",
        protagonista=codigo,
        estado=estado,
        verificar=url,
        subtitulo="Clover S.A.S. responde ante quien gane si el rifador no entrega el premio.",
    )
    doc.poner(
        Columnas(
            [
                Filas(
                    [
                        ("Cubre hasta", pesos(r.valor_premio)),
                        ("Rifa", f"{r.codigo} · {plano(r.nombre)}"),
                        ("Rifador", plano(r.rifador)),
                        (r.rotulo_documento, r.nit),
                        ("Vale desde", fecha(emitido)),
                        ("Hasta", "El acta de entrega firmada"),
                    ],
                    9.6,
                    0.34,
                ),
                Qr(f"https://{url}", 118, url),
            ],
            (2.5, 1),
            aire=26,
        ),
        aire=22,
    )
    doc.seccion("Cómo funciona")
    doc.poner(
        Pasos(
            [
                (
                    "Clover verifica a quien ganó",
                    f"Desde ese día el rifador tiene {r.entrega_dias} días para entregar el premio.",
                    True,
                ),
                ("Si no entrega", "Clover revisa el caso y le escribe a quien ganó.", True),
                (
                    "Clover responde",
                    f"Entrega el premio o uno equivalente, hasta {pesos(r.valor_premio)}. Nunca lo cambia por dinero.",
                    True,
                ),
                ("Termina", "Cuando quien ganó recibe y firma el acta de entrega.", True),
            ]
        ),
        aire=20,
    )
    doc.poner(
        Aviso(
            "No es un seguro ni una póliza: es un compromiso de Clover S.A.S. Tampoco reemplaza la autorización de un operador "
            f"de juegos. {r.autorizacion_texto if not r.autorizacion else ''}".strip(),
            "Qué no es este documento",
        ),
        aire=26,
    )
    doc.poner(Firmas([("Clover S.A.S.", "Representante legal", None)]))
    return doc.bytes()


def constancia_autoexclusion(
    codigo: str,
    persona: str,
    documento: str | None,
    plazo: str,
    inicio: datetime,
    hasta: datetime | None,
    la_pidio: str,
    ayuda: str,
    terminada: datetime | None = None,
) -> bytes:
    """Para la persona. No lleva enlace para comprobarla: nadie más debe poder saber que existe."""
    cuando = fecha(hasta) if hasta else "que la persona pida volver"
    doc = Documento(
        "Constancia de autoexclusión",
        codigo,
        estilo="destacado",
        protagonista=codigo,
        estado="Terminada" if terminada else "Activa",
        subtitulo=(
            f"Estuvo activa hasta el {fecha(terminada)}."
            if terminada
            else f"No puede comprar boletos en Clover hasta {'el ' if hasta else ''}{cuando}."
        ),
    )
    doc.poner(
        Filas(
            [
                ("Persona", plano(persona)),
                ("Documento", f"Terminado en {documento}" if documento else "Sin registrar todavía"),
                ("Plazo", f"{plazo}, desde el {fecha_hora(inicio)}"),
                ("La pidió", la_pidio),
                ("Alcance", "Todas las rifas, en la app y en la web"),
            ],
            9.6,
            0.3,
        ),
        aire=22,
    )
    doc.seccion("Condiciones")
    doc.poner(
        Texto(
            "No se puede acortar, ni por la persona ni por Clover. Los boletos comprados antes siguen en juego y los "
            "premios se entregan. Si una compra entra durante este plazo, se devuelve completa. Al cumplirse el plazo "
            "sigue activa hasta que la persona pida volver."
        ),
        aire=18,
    )
    doc.poner(Aviso(ayuda, "Si necesitas hablar con alguien"), aire=20)
    return doc.bytes()


def acta_resultado(
    r: Rifa,
    *,
    codigo: str,
    premio_mayor: str,
    serie: str,
    ganador: str,
    vendido: bool,
    confirmado: datetime,
    fuentes: Sequence[tuple[str, str, str, datetime]],
    vendidos: int,
    gana: str | None,
    intento: int = 1,
) -> bytes:
    """Sorteo con lotería: el número oficial, las dos fuentes y el boleto que gana."""
    doc = Documento(
        "Acta del resultado",
        codigo,
        subtitulo=f"{r.codigo} · {plano(r.nombre)}",
        emitido=fecha_hora(confirmado),
        estado="Resultado confirmado" if vendido else "Número sin vender",
        juego=True,
        verificar=f"{web()}/r/{r.codigo.lower()}",
    )
    doc.poner(
        Tarjeta(
            [
                Columnas(
                    [
                        Pila(
                            [
                                Texto("Boleto ganador", 9.5, m.MENTA, fuente=m.FUERTE),
                                Titulo(ganador, 46, m.BLANCO, m.MONUMENTAL, -0.05, interlinea=1.0),
                                Texto(
                                    (f"Es de {plano(gana)}" if gana else "")
                                    if vendido
                                    else "Nadie lo compró: se sortea de nuevo.",
                                    9.2,
                                    m.MENTA,
                                ),
                            ],
                            4,
                        ),
                        Pila(
                            [
                                Texto(f"Premio mayor · serie {serie}", 9, m.MENTA, "d"),
                                Digitos(premio_mayor, r.cifras, 34),
                            ],
                            6,
                        ),
                    ],
                    (1, 1.1),
                    centrar=True,
                )
            ],
            m.PINO,
            None,
            20,
            radio=18,
        ),
        aire=16,
    )
    doc.poner(
        Filas(
            [
                ("Lotería", f"{r.loteria} · {fecha_hora(r.sorteo)}"),
                ("Cifras que cuentan", r.regla or f"Las {r.cifras} últimas"),
                ("Ventas cerradas", fecha_hora(r.cierre)),
                (
                    "Boletos",
                    f"{miles(vendidos)} vendido{'' if vendidos == 1 else 's'} · {miles(r.boletos - vendidos)} sin vender",
                ),
                ("Sorteo número", str(intento)),
                ("Autorización", r.autorizacion_texto),
                ("Confirmado", fecha_hora(confirmado, True)),
            ]
        ),
        aire=18,
    )
    doc.seccion("Dos fuentes que coinciden", "Clover publica el resultado solo cuando las dos dicen el mismo número.")
    doc.poner(
        Tabla(
            [Columna("Fuente", 2.6, fuerte=True), Columna("Número"), Columna("Serie"), Columna("Registrada", 1.6)],
            [[n, num, s, fecha_hora(t, True)] for n, num, s, t in fuentes],
        ),
        aire=16,
    )
    doc.poner(
        Aviso(
            (
                f"Quien ganó tiene hasta el {fecha(r.vence)} para reclamar el premio. El rifador debe entregarlo en "
                f"{r.entrega_dias} días desde que Clover verifica a quien ganó."
            )
            if vendido
            else "La rifa se sortea otra vez entre los boletos vendidos, con el siguiente sorteo de la misma lotería.",
            "Lo que sigue",
        )
    )
    return doc.bytes()


def prueba_sorteo(
    r: Rifa,
    *,
    codigo: str,
    azar: str,
    ganador: str,
    vendidos: int,
    huella_lista: str,
    pasos: Sequence[Paso],
    tecnicos: Sequence[tuple[str, str]],
    ronda: str | None = None,
) -> bytes:
    """Sorteo con número al azar: lo que alguien necesita para repetir la cuenta sin pedirle permiso a Clover.

    `ronda`: la del faro público, si el número salió de ahí."""
    url = f"{web()}/s/{r.codigo.lower()}"
    doc = Documento(
        "Prueba del sorteo",
        codigo,
        estilo="destacado",
        etiqueta="Número ganador",
        protagonista=ganador,
        subtitulo=f"{plano(r.nombre)} · {fecha_hora(r.sorteo)}",
        estado="Comprobable",
        juego=True,
        verificar=url,
    )
    corte = len(azar) - r.cifras
    primero = corte % 5  # grupos de 5, contados desde el final
    doc.poner(
        Columnas(
            [
                Pila(
                    [
                        Titulo("Paso a paso", 13),
                        Pasos([(p.titulo, p.detalle, p.hecho) for p in pasos]),
                    ],
                    8,
                ),
                Pila([Qr(f"https://{url}", 112, "Compruébalo tú")]),
            ],
            (2.6, 1),
            aire=24,
        ),
        aire=18,
    )
    doc.poner(
        Tarjeta(
            [
                Texto("El número al azar que llegó", 9, fuente=m.FUERTE),
                Texto(
                    " ".join(t for t in (azar[:primero], *(azar[i : i + 5] for i in range(primero, corte, 5))) if t)
                    + f' <font name="{m.CIFRAS}" size="12" backColor="#00B86B">&nbsp;{azar[corte:]}&nbsp;</font>',
                    9.4,
                    interlinea=1.6,
                ),
            ],
            m.SUPERFICIE,
            None,
            14,
            5,
        ),
        aire=16,
    )
    doc.seccion("Datos técnicos", "Para quien quiera revisar el registro público por su cuenta.")
    doc.poner(Filas(tecnicos, 8.4, 0.24, aire=4), aire=12)
    doc.poner(Huella(huella_lista, f"Huella de la lista, con {miles(vendidos)} boletos vendidos (SHA-256)"), aire=12)
    lista = ("3. Compara la lista", "Viene en el paquete, sin nombres. Su huella es la de arriba.")
    if ronda:
        como = [
            (f"1. Abre la ronda {ronda}", "En el faro público (api.drand.sh). Copia su valor, «randomness»."),
            (
                "2. Repite la cuenta",
                "SHA-256 de clover-azar-1|semilla|valor, en decimal. "
                f"Sus últimas {r.cifras} cifras dan el boleto {ganador}.",
            ),
            lista,
        ]
    else:
        como = [
            ("1. Abre la respuesta", "Búscala en el explorador: trae el mismo número al azar."),
            (f"2. Toma {r.cifras} cifras", f"Las últimas dan {ganador}: ese boleto gana."),
            lista,
        ]
    doc.poner(
        Columnas(
            [Tarjeta([Titulo(t, 10.5, tracking=-0.01), Texto(d, 8.2)], m.SUPERFICIE, None, 11, 3, 10) for t, d in como],
            aire=8,
        )
    )
    return doc.bytes()


def prueba_sello(r: Rifa, b: Boleto, lote: str, juntos: int) -> bytes:
    url = f"{web()}/v/{b.codigo}"
    doc = Documento(
        "Prueba del sello",
        b.codigo,
        estilo="destacado",
        etiqueta="Sello público del boleto",
        protagonista=b.numero,
        subtitulo=f"{plano(r.nombre)} · {b.codigo}",
        estado="Sellado",
        verificar=url,
    )
    doc.poner(
        Texto(
            "La huella de tu boleto quedó en un registro público que nadie puede cambiar ni borrar, tampoco Clover. Si alguien "
            "cambia un solo dato del boleto, la huella ya no coincide.",
            10,
        ),
        aire=16,
    )
    doc.poner(Huella(b.huella, "Huella del boleto (SHA-256)"), aire=16)
    doc.poner(
        Columnas(
            [
                Filas(
                    [
                        ("Registro", "Bitcoin, con OpenTimestamps"),
                        ("Sellado", fecha_hora(b.sellado, True)),
                        ("Bloque", str(b.bloque or "—")),
                        ("Lote", f"{lote} · junto con {miles(juntos)} boletos"),
                        ("Comprado", fecha_hora(b.comprado, True)),
                    ],
                    9,
                    0.26,
                ),
                Qr(f"https://{url}", 98, "Verificar"),
            ],
            (3, 1),
            aire=24,
        ),
        aire=16,
    )
    doc.poner(Huella(b.transaccion or "—", "Transacción"), aire=18)
    doc.seccion("Qué datos forman la huella")
    doc.poner(
        Texto(
            "Rifa, número, titular en clave, valor, fecha de compra, sorteo y número de autorización, si la rifa lo tiene. Tu "
            "nombre y tu documento no salen en el registro público."
        ),
        aire=14,
    )
    doc.poner(
        Aviso(
            f"El archivo «{b.codigo.lower()}.ots» sirve para comprobar el sello con cualquier programa de OpenTimestamps.",
            "La prueba también va en un archivo",
        )
    )
    return doc.bytes()


def prueba_regalo(
    r: Rifa,
    *,
    codigo: str,
    regalo: str,
    cuantos: int,
    participaron: int,
    cerrada: datetime,
    azar_en: datetime,
    azar: str,
    ganan: Sequence[tuple[int, str, str]],
    huella_lista: str,
) -> bytes:
    doc = Documento(
        "Cómo se eligió el regalo",
        codigo,
        estilo="destacado",
        etiqueta="Regalo entre compradores",
        protagonista=regalo,
        subtitulo=f"{plano(r.nombre)} · {fecha_hora(azar_en)}",
        estado="Nadie pudo escoger",
        juego=True,
    )
    doc.poner(
        Cifras(
            [
                ("Participaron", f"{miles(participaron)} personas"),
                ("Ganaron", str(cuantos)),
                ("Lista sellada", fecha_hora(cerrada, True)[-8:]),
            ]
        )
    )
    doc.poner(
        Tabla(
            [Columna("Puesto en la lista", 1.2, fuerte=True), Columna("Quién ganó", 2), Columna("Boleto", 1)],
            [[miles(p), alias, bol] for p, alias, bol in ganan],
        ),
        aire=18,
    )
    doc.seccion("Cómo repetir la cuenta")
    doc.poner(
        Pasos(
            [
                (
                    "La lista se cerró antes",
                    f"{fecha_hora(cerrada, True)}. Un puesto por persona, sin importar cuántos boletos tenga.",
                    True,
                ),
                ("Después salió el número al azar", f"{fecha_hora(azar_en, True)} · {azar}", True),
                ("Los dos datos dan los puestos", "Con la misma lista y el mismo número, siempre sale lo mismo.", True),
            ]
        ),
        aire=16,
    )
    doc.poner(Huella(huella_lista, "Huella de la lista (SHA-256)"), aire=16)
    doc.poner(
        Aviso(
            "Un regalo no es el premio de la rifa ni lo reemplaza. Lo paga el rifador, directo a quien gana. Clover no recibe ni "
            "guarda esa plata."
        )
    )
    return doc.bytes()


@en_su_moneda
def acta_entrega(r: Rifa, e: Entrega, *, firmada: bool = True, firmas: dict[str, str] | None = None) -> bytes:
    # Una persona natural que entrega ella misma no firma «en nombre de» sí misma.
    en_nombre_de = plano(e.entrega).casefold() != plano(r.rifador).casefold()
    firma_como = f"En nombre de {r.rifador}" if en_nombre_de else "Entrega el premio"
    doc = Documento(
        "Acta de entrega del premio",
        e.acta,
        subtitulo=f"{r.codigo} · {plano(r.nombre)}",
        emitido=fecha_hora(e.cuando),
        estado="Firmada" if firmada else "Pendiente de firma",
    )
    doc.poner(
        Columnas(
            [
                Tarjeta(
                    [
                        Titulo("Entrega", 11.5),
                        Texto(
                            f"<b>{plano(e.entrega)}</b><br/>{e.entrega_documento}"
                            + (f"<br/>En nombre de {plano(r.rifador)}<br/>{r.identificacion}" if en_nombre_de else ""),
                            9.2,
                        ),
                    ],
                    aire=5,
                ),
                Tarjeta(
                    [
                        Titulo("Recibe", 11.5),
                        Texto(
                            f"<b>{plano(e.recibe)}</b><br/>{e.recibe_documento}<br/>Boleto ganador "
                            f"{e.boleto}<br/>Rifa {r.codigo}",
                            9.2,
                        ),
                    ],
                    aire=5,
                ),
            ]
        ),
        aire=16,
    )
    doc.poner(
        Filas(
            [
                ("Premio", plano(e.premio)),
                ("Serial", e.serial),
                ("Valor anunciado", pesos(r.valor_premio)),
                ("Lugar", plano(e.lugar)),
                ("Fecha y hora", fecha_hora(e.cuando)),
            ]
        ),
        aire=12,
    )
    if e.fotos:
        doc.seccion("Fotos de la entrega", junto=130)
        doc.poner(Fotos(e.fotos), aire=10)
    doc.seccion("Lo que declaran", junto=170)
    doc.poner(
        Texto(
            f"<b>Quien entrega:</b> declaro que entregué el premio descrito, nuevo y a nombre de quien lo recibe, y que los datos "
            f"de esta acta son ciertos.<br/><b>Quien recibe:</b> declaro que recibí el premio y que corresponde a lo que "
            f"anunció la rifa {r.codigo}.",
            9.2,
        ),
        aire=20,
    )
    nota = f"Firmó en Clover · {fecha_hora(e.cuando)}" if firmada else None
    doc.poner(
        Firmas([(e.entrega, firma_como, nota), (e.recibe, "Recibe el premio", nota)], firmas or {}),
        aire=12,
    )
    return doc.bytes()


@en_su_moneda
def declaracion(r: Rifa, e: Entrega) -> bytes:
    """Formato para imprimir y firmar ante notario. Antes del acta, la fecha, el lugar y el serial van en blanco."""
    if e.cuando:
        recibi = f"El {fecha(e.cuando)}, en {plano(e.lugar)}, recibí"
    else:
        recibi = "El ______ de __________________ de 20____, en ______________________________, recibí"
    doc = Documento(
        "Declaración juramentada de quien ganó",
        e.acta.replace("AE", "DJ"),
        subtitulo="Para firmar ante notario y subir a Clover",
        emitido=f"Súbela hasta el {fecha(e.declaracion_hasta)}" if e.declaracion_hasta else None,
    )
    doc.poner(
        Texto(
            f"Yo, <b>{plano(e.recibe)}</b>, mayor de edad, con {e.recibe_documento}, declaro bajo la gravedad de juramento:",
            10.5,
            interlinea=1.6,
        ),
        aire=14,
    )
    doc.clausulas(
        [
            (
                "Gané la rifa",
                f"Soy titular del boleto {e.boleto} de la rifa {r.codigo}, «{plano(r.nombre)}», sorteada el "
                f"{fecha(r.sorteo)} con {('la ' + r.loteria) if r.loteria else 'un número al azar'}.",
            ),
            (
                "Recibí el premio",
                f"{recibi} de {plano(r.rifador)}, {r.identificacion}: "
                f"{plano(e.premio)}, serial {e.serial or '____________________'}, por un valor de {pesos(r.valor_premio)}.",
            ),
            ("Es lo que se anunció", "El premio es nuevo, está completo y corresponde a lo que ofrecía la rifa."),
            ("No me cobraron por entregarlo", "Nadie me pidió dinero ni otra cosa a cambio del premio."),
        ]
    )
    doc.poner(
        Texto(
            "Firmo en la ciudad de ______________________________ el ______ de ______________________ de 20____.", 10
        ),
        aire=30,
    )
    doc.poner(Firmas([(e.recibe, e.recibe_documento, None)]), aire=16)
    doc.poner(Tarjeta([Texto("Espacio para la notaría", 8.6, m.TERCIARIO)], borde=m.TERCIARIO, minimo=132), aire=12)
    return doc.bytes()


def respuesta_reclamo(
    *,
    codigo: str,
    nombre: str,
    asunto: str,
    recibido: date,
    respondido: date,
    decision: str,
    parrafos: Sequence[str],
    firma: tuple[str, str],
) -> bytes:
    """La carta con que Clover responde un reclamo, y la plantilla de cualquier otra carta."""
    doc = Documento(
        f"Respuesta a tu reclamo {codigo}", codigo, subtitulo=plano(asunto), emitido=fecha(respondido), estado=decision
    )
    doc.poner(Texto(f"Hola, {plano(nombre)}:", 10.5), aire=10)
    for p in parrafos:
        doc.poner(Texto(p, 10, interlinea=1.55), aire=9)
    doc.poner(Filas([("Recibimos tu reclamo", fecha(recibido)), ("Te respondimos", fecha(respondido))], 9), aire=20)
    doc.poner(
        Aviso(
            "Responde en el mismo reclamo, desde la app. Si sigues en desacuerdo, puedes acudir a la Superintendencia de "
            "Industria y Comercio.",
            "Si no estás de acuerdo",
        ),
        aire=26,
    )
    doc.poner(Firmas([(firma[0], firma[1], None)]))
    return doc.bytes()
