"""Un ejemplo de cada documento, con datos inventados. Sirve para revisarlos y para las pruebas.

python -m app.documentos.ejemplos <carpeta>
"""

import hashlib
import random
import sys
from collections.abc import Callable
from datetime import date, datetime, timedelta
from pathlib import Path

from app.core.reloj import ZONA_NEGOCIO
from app.documentos import archivos, autoridad, legales, personas, rifadores
from app.documentos import reportes as modelo
from app.documentos.archivos import Campo, nombre
from app.documentos.datos import Boleto, Entrega, Paso, Premio, Rifa, pesos
from app.documentos.plantilla import MUESTRA


def T(a: int, me: int, d: int, h: int = 0, mi: int = 0, s: int = 0) -> datetime:
    return datetime(a, me, d, h, mi, s, tzinfo=ZONA_NEGOCIO)


def H(t: str) -> str:
    return hashlib.sha256(t.encode()).hexdigest()


MOTO = Rifa(
    "RF-00142",
    "Moto Yamaha MT-03 2027",
    "Motos del Valle S.A.S.",
    "900.000.000-0",
    "Calle 00 # 00-00, Cali",
    80_000,
    1000,
    [
        Premio(
            "Moto Yamaha MT-03 2027",
            32_000_000,
            "Nueva, con matrícula y SOAT del primer año pagados a nombre de quien gane.",
        )
    ],
    T(2027, 1, 15, 23),
    T(2027, 1, 14, 23),
    3,
    "Lotería de Medellín",
    representante="Andrés Gómez",
    respaldo="RC-00142",
    enlace="goclover.app/r/mt-03",
    publicada=date(2026, 11, 20),
)
TRACER = Rifa(
    "RF-00231",
    "Yamaha Tracer 9 GT 2027",
    "Motos del Valle S.A.S.",
    "900.000.000-0",
    "Calle 00 # 00-00, Cali",
    2_000,
    100_000,
    [Premio("Yamaha Tracer 9 GT 2027", 82_000_000, "Nueva, con matrícula y SOAT del primer año pagados.")],
    T(2027, 2, 5, 20),
    T(2027, 2, 4, 23),
    5,
    None,
    "Res. 0000 de 2026",
    date(2026, 11, 3),
    representante="Andrés Gómez",
    publicada=date(2026, 11, 20),
)
COMBO = Rifa(
    "RF-00188",
    "Combo moto, celular y viaje",
    "Motos del Valle S.A.S.",
    "900.000.000-0",
    "Calle 00 # 00-00, Cali",
    20_000,
    10_000,
    [
        Premio("Moto Yamaha NMAX 2027", 19_500_000, "Nueva, con matrícula y SOAT del primer año"),
        Premio("iPhone 17 de 256 GB", 5_200_000, "Nuevo, sellado y con garantía"),
        Premio("Viaje a San Andrés para dos", 35_300_000, "Tiquetes, hotel y traslados, con fecha a tu elección"),
    ],
    T(2027, 2, 26, 23),
    T(2027, 2, 25, 23),
    4,
    "Lotería de Medellín",
    lugar="Valle del Cauca",
    representante="Andrés Gómez",
    respaldo="RC-00188",
    compra_minima=2,
    publicada=date(2026, 12, 22),
)


def _boleto(r: Rifa, n: str, cod: str, cuando: datetime, lugar: str = "Medellín (05001)") -> Boleto:
    return Boleto(
        n,
        cod,
        "Laura Restrepo",
        "C.C. *** 4821",
        r.precio,
        cuando,
        "Nequi",
        "PG-83CYU673D4",
        lugar,
        H(cod),
        "Pagado",
        cuando + timedelta(hours=2, minutes=20),
        978416,
        H("tx" + cod),
    )


B1 = _boleto(MOTO, "0427", "CLV-0427-7KQ2", T(2026, 12, 23, 12, 38, 14))
B2 = _boleto(MOTO, "0433", "CLV-0433-2MX8", T(2026, 12, 23, 12, 38, 14))
B3 = _boleto(TRACER, "00427", "CLV-00427-T9G2", T(2026, 11, 28, 18, 32, 5))
B4 = _boleto(COMBO, "6152", "CLV-6152-5RD7", T(2026, 12, 24, 9, 12, 41), "Cali (76001)")
ENTREGA = Entrega(
    "AE-00142",
    "Moto Yamaha MT-03 2027",
    "Chasis 9FK00000000000000 · motor H000E-000000",
    "Laura Restrepo",
    "C.C. 1.000.004.821",
    "Andrés Gómez",
    "C.C. 0.000.000.000",
    T(2027, 1, 22, 10, 35),
    "Sede Motos del Valle, Cali",
    "0427",
    [("La moto, de frente", None), ("El serial del chasis", None), ("Quien gana, con el premio", None)],
    date(2027, 1, 29),
)
AZAR = "59274018336541902774615093228417659380512946731508" + "7362201844930512731508"
ALIAS = [
    "laura.r",
    "kike84",
    "dianita",
    "jm.torres",
    "elprofe",
    "sofi.g",
    "camilo_v",
    "nataruiz",
    "donjulio",
    "mafe22",
    "tatob",
    "rocio.p",
]
CORTE = T(2026, 12, 24, 9, 41)
QUIEN = "Clover · finanzas.02"


def _lista(reales: bool) -> tuple[list[tuple[str, str]], list[str]]:
    azar = random.Random(142)
    fuera = set(azar.sample([n for n in range(1000) if n not in (427, 433)], 100))
    si = [
        (f"{n:04d}", (f"Persona {n:03d} · C.C. *** {azar.randrange(1000, 9999)}" if reales else azar.choice(ALIAS)))
        for n in range(1000)
        if n not in fuera
    ]
    return si, [f"{n:04d}" for n in sorted(fuera)]


def _reporte(
    titulo: str, que: str, campos: list[Campo], filas: list[dict[str, object]], **extra: object
) -> dict[str, bytes]:
    """El mismo reporte en PDF, Excel y CSV, con la misma huella."""
    f = (date(2026, 10, 1), date(2026, 12, 24))
    return {
        nombre(que, *f, ext=formato): modelo.generar(
            formato,
            titulo,
            campos,
            filas,
            codigo="EX-00218",
            periodo="Del 01/10/2026 al 24/12/2026",
            quien=QUIEN,
            cuando=CORTE,
            **extra,  # type: ignore[arg-type]
        )
        for formato in modelo.FORMATOS
    }


def reportes() -> dict[str, bytes]:
    s: dict[str, bytes] = {}
    base = [
        (
            "RF-00142",
            "Moto Yamaha MT-03 2027",
            "Motos del Valle S.A.S.",
            80_000,
            1000,
            640,
            date(2027, 1, 15),
            "En venta",
            None,
        ),
        (
            "RF-00231",
            "Yamaha Tracer 9 GT 2027",
            "Motos del Valle S.A.S.",
            2_000,
            100_000,
            71_904,
            date(2027, 2, 5),
            "En venta",
            "Res. 0000 de 2026",
        ),
        (
            "RF-00151",
            "iPhone 17 Pro Max",
            "Tecno Andina S.A.S.",
            10_000,
            1000,
            1000,
            date(2026, 12, 11),
            "Entrega validada",
            None,
        ),
        (
            "RF-00139",
            "Kia Picanto 2026",
            "Ruedas del Café S.A.S.",
            20_000,
            10_000,
            9_412,
            date(2026, 12, 18),
            "Por entregar",
            "Res. 0000 de 2026",
        ),
        (
            "RF-00168",
            "Nevera y lavadora",
            "Electro Hogar Cali S.A.S.",
            10_000,
            1000,
            871,
            date(2026, 12, 30),
            "En venta",
            None,
        ),
        (
            "RF-00188",
            "Combo moto, celular y viaje",
            "Motos del Valle S.A.S.",
            20_000,
            10_000,
            312,
            date(2027, 2, 26),
            "En venta",
            None,
        ),
    ]
    rifas = [
        dict(
            codigo=c,
            nombre=n,
            rifador=r,
            autorizacion=a or "Sin autorización todavía",
            sorteo=d,
            emitidos=e,
            vendidos=v,
            total_emitido=p * e,
            recaudado=p * v,
            estado=t,
        )
        for c, n, r, p, e, v, d, t, a in base
    ]
    s |= _reporte(
        "Rifas",
        "reporte-rifas",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("rifador", "Rifador", ancho=25),
            Campo("autorizacion", "Autorización", ancho=23),
            Campo("sorteo", "Sorteo", "fecha", 12),
            Campo("emitidos", "Emitidos", "numero", 11),
            Campo("vendidos", "Vendidos", "numero", 11),
            Campo("total_emitido", "Total emitido", "pesos", 16),
            Campo("recaudado", "Recaudado", "pesos", 16),
            Campo("estado", "Estado", ancho=16),
        ],
        rifas,
        resumen=[
            ("Rifas", "6"),
            ("Autorizadas", "2"),
            ("Verificadas por Clover", "4"),
            ("Recaudado", pesos(sum(x["recaudado"] for x in rifas))),
        ],
    )
    s |= _reporte(
        "Ventas",
        "reporte-ventas",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=28),
            Campo("vendidos", "Vendidos", "numero", 11),
            Campo("emitidos", "Emitidos", "numero", 11),
            Campo("recaudado", "Recaudado en Clover", "pesos", 18),
            Campo("pasarela", "Reportado por la pasarela", "pesos", 18),
            Campo("diferencia", "Diferencia", "pesos", 13),
            Campo("estado", "Conciliación", ancho=17),
        ],
        [
            {
                **x,
                "pasarela": x["recaudado"] - (20_000 if i == 3 else 0),
                "diferencia": 20_000 if i == 3 else 0,
                "estado": "Por revisar" if i == 3 else "Cuadra",
            }
            for i, x in enumerate(rifas)
        ],
    )
    s |= _reporte(
        "Resultados",
        "reporte-resultados",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("como", "Cómo salió", ancho=22),
            Campo("cuando", "Fecha y hora", "hora", 17),
            Campo("premio_mayor", "Número oficial", ancho=14),
            Campo("serie", "Serie", ancho=9),
            Campo("ganador", "Boleto ganador", ancho=14),
            Campo("fuentes", "Fuentes", ancho=10),
            Campo("estado", "Estado", ancho=18),
        ],
        [
            dict(
                codigo="RF-00151",
                nombre="iPhone 17 Pro Max",
                como="Lotería de Medellín",
                cuando=T(2026, 12, 11, 23),
                premio_mayor="7318",
                serie="112",
                ganador="0318",
                fuentes="2 de 2",
                estado="Confirmado",
            ),
            dict(
                codigo="RF-00139",
                nombre="Kia Picanto 2026",
                como="Lotería de Medellín",
                cuando=T(2026, 12, 18, 23),
                premio_mayor="2904",
                serie="047",
                ganador="2904",
                fuentes="2 de 2",
                estado="Confirmado",
            ),
        ],
    )
    s |= _reporte(
        "Derechos de explotación",
        "reporte-derechos",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("total_emitido", "Total emitido", "pesos", 17),
            Campo("derechos", "Derechos (14 %)", "pesos", 16),
            Campo("pagado", "Pagados por el rifador", "fecha", 17),
            Campo("girado", "Girados al operador", "fecha", 17),
            Campo("comprobante", "Comprobante", ancho=14),
        ],
        [
            dict(
                codigo="RF-00231",
                nombre="Yamaha Tracer 9 GT 2027",
                total_emitido=200_000_000,
                derechos=28_000_000,
                pagado=date(2026, 11, 2),
                girado=date(2026, 11, 15),
                comprobante="MV-004198",
            ),
            dict(
                codigo="RF-00139",
                nombre="Kia Picanto 2026",
                total_emitido=200_000_000,
                derechos=28_000_000,
                pagado=date(2026, 10, 13),
                girado=date(2026, 10, 15),
                comprobante="MV-003927",
            ),
        ],
    )
    acciones = [
        "Aprobó la rifa",
        "Confirmó el resultado",
        "Validó el acta",
        "Pidió un pago",
        "Aprobó un pago",
        "Consultó la ficha",
    ]
    s |= _reporte(
        "Bitácora",
        "bitacora",
        [
            Campo("codigo", "Registro", ancho=12),
            Campo("cuando", "Fecha y hora", "hora", 16),
            Campo("quien", "Quién", ancho=18),
            Campo("accion", "Qué hizo", ancho=20),
            Campo("rifa", "Rifa", ancho=11),
            Campo("detalle", "Detalle", ancho=36),
            Campo("huella", "Huella", ancho=36),
        ],
        [
            dict(
                codigo=f"BT-{120_400 + i}",
                cuando=T(2026, 12, 20 + i // 12, 8 + i % 12, (i * 17) % 60),
                quien=f"operaciones.0{1 + i % 3}",
                accion=acciones[i % 6],
                rifa=base[i % 6][0],
                detalle="Desde el panel, con segundo código",
                huella=H(f"bt{i}")[:32],
            )
            for i in range(38)
        ],
        nota="Cada registro lleva la huella del anterior: si alguien cambia o borra uno, la cadena se rompe.",
    )
    s |= _reporte(
        "Sorteos y pruebas",
        "reporte-sorteos-y-pruebas",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("lista", "Lista cerrada", "hora", 17),
            Campo("pedido", "Número pedido", "hora", 17),
            Campo("recibido", "Número recibido", "hora", 17),
            Campo("ganador", "Boleto ganador", ancho=14),
            Campo("prueba", "Prueba", ancho=14),
            Campo("transaccion", "Transacción", ancho=34),
        ],
        [
            dict(
                codigo="RF-00231",
                nombre="Yamaha Tracer 9 GT 2027",
                lista=T(2027, 2, 4, 23),
                pedido=T(2027, 2, 5, 20),
                recibido=T(2027, 2, 5, 20, 1),
                ganador="31508",
                prueba="PS-00231",
                transaccion="0x" + H("resp")[:32],
            )
        ],
    )
    s |= _reporte(
        "Boletos sellados",
        "reporte-boletos-sellados",
        [
            Campo("boleto", "Boleto", ancho=10),
            Campo("rifa", "Rifa", ancho=11),
            Campo("huella", "Huella del boleto", ancho=40),
            Campo("lote", "Lote", ancho=10),
            Campo("sellado", "Sellado", "hora", 16),
            Campo("bloque", "Bloque", "numero", 11),
            Campo("estado", "Estado", ancho=12),
        ],
        [
            dict(
                boleto=f"{n:04d}",
                rifa="RF-00142",
                huella=H(f"b{n}"),
                lote=f"L-{412 + n // 9:04d}",
                sellado=T(2026, 12, 23, 14, 58) if n < 24 else None,
                bloque=978_416 if n < 24 else None,
                estado="Sellado" if n < 24 else "En camino",
            )
            for n in range(28)
        ],
    )
    s |= _reporte(
        "Transmisiones",
        "reporte-transmisiones",
        [
            Campo("codigo", "Código", ancho=11),
            Campo("nombre", "Rifa", ancho=26),
            Campo("senal", "Señal", ancho=16),
            Campo("inicio", "Empezó", "hora", 17),
            Campo("fin", "Terminó", "hora", 17),
            Campo("personas", "Personas viendo", "numero", 14),
            Campo("cortes", "Cortes", "numero", 9),
            Campo("grabacion", "Grabación", ancho=22),
        ],
        [
            dict(
                codigo="RF-00231",
                nombre="Yamaha Tracer 9 GT 2027",
                senal="Principal",
                inicio=T(2027, 2, 5, 19, 50),
                fin=T(2027, 2, 5, 20, 14),
                personas=4_318,
                cortes=0,
                grabacion="Guardada hasta el 05/02/2032",
            )
        ],
    )
    s |= _reporte(
        "Corte de finanzas",
        "corte-finanzas",
        [
            Campo("fecha", "Fecha", "fecha", 12),
            Campo("codigo", "Rifa", ancho=11),
            Campo("concepto", "Concepto", ancho=30),
            Campo("referencia", "Referencia", ancho=16),
            Campo("entra", "Entra", "pesos", 16),
            Campo("sale", "Sale", "pesos", 16),
            Campo("estado", "Estado", ancho=14),
        ],
        [
            dict(
                fecha=date(2026, 12, 23),
                codigo="RF-00142",
                concepto="Venta de boletos",
                referencia="PG-83CYU673D4",
                entra=160_000,
                sale=0,
                estado="Cuadra",
            ),
            dict(
                fecha=date(2026, 12, 23),
                codigo="RF-00142",
                concepto="Costo de la pasarela",
                referencia="PG-83CYU673D4",
                entra=0,
                sale=4_640,
                estado="Cuadra",
            ),
            dict(
                fecha=date(2026, 12, 23),
                codigo="RF-00151",
                concepto="Desembolso al rifador",
                referencia="CLV-D-00151",
                entra=0,
                sale=9_710_000,
                estado="Transferido",
            ),
            dict(
                fecha=date(2026, 12, 23),
                codigo="RF-00139",
                concepto="Devolución por cobro doble",
                referencia="DV-00031",
                entra=0,
                sale=20_000,
                estado="Transferido",
            ),
            dict(
                fecha=date(2026, 12, 23),
                codigo="RF-00188",
                concepto="Comisión de publicación",
                referencia="CLV-005113",
                entra=16_000_000,
                sale=0,
                estado="Cuadra",
            ),
        ],
    )
    s |= _reporte(
        "Comisiones",
        "reporte-comisiones",
        [
            Campo("codigo", "Rifa", ancho=11),
            Campo("rifador", "Rifador", ancho=26),
            Campo("base", "Total emitido", "pesos", 17),
            Campo("comision", "Comisión (8 %)", "pesos", 16),
            Campo("devuelta", "Devuelta", "pesos", 14),
            Campo("neta", "Comisión neta", "pesos", 16),
            Campo("estado", "Estado", ancho=14),
        ],
        [
            dict(
                codigo="RF-00142",
                rifador="Motos del Valle S.A.S.",
                base=80_000_000,
                comision=6_400_000,
                devuelta=0,
                neta=6_400_000,
                estado="En venta",
            ),
            dict(
                codigo="RF-00151",
                rifador="Tecno Andina S.A.S.",
                base=10_000_000,
                comision=800_000,
                devuelta=0,
                neta=800_000,
                estado="Cerrada",
            ),
            dict(
                codigo="RF-00139",
                rifador="Ruedas del Café S.A.S.",
                base=200_000_000,
                comision=16_000_000,
                devuelta=940_800,
                neta=15_059_200,
                estado="Por entregar",
            ),
        ],
    )
    lista, _ = _lista(False)
    s |= _reporte(
        "Boletería",
        "boleteria-rf-00142",
        [
            Campo("boleto", "Boleto", ancho=10),
            Campo("estado", "Estado", ancho=14),
            Campo("comprado", "Comprado", "hora", 17),
            Campo("valor", "Valor", "pesos", 13),
            Campo("medio", "Medio", ancho=14),
            Campo("municipio", "Municipio (DANE)", ancho=18),
            Campo("codigo", "Código", ancho=18),
        ],
        [
            dict(
                boleto=b,
                estado="Vendido",
                comprado=T(2026, 12, 1 + i % 23, 8 + i % 12, i % 60),
                valor=80_000,
                medio=["Nequi", "PSE", "Tarjeta"][i % 3],
                municipio=["05001", "76001", "11001"][i % 3],
                codigo=f"CLV-{b}-{H(b)[:4].upper()}",
            )
            for i, (b, _a) in enumerate(lista[:46])
        ],
        nota="Rifa RF-00142 · Moto Yamaha MT-03 2027",
    )
    s |= _reporte(
        "Compradores de tu rifa",
        "compradores-rf-00142",
        [
            Campo("alias", "Quién compró", ancho=20),
            Campo("boletos", "Boletos", "numero", 10),
            Campo("numeros", "Números", ancho=34),
            Campo("valor", "Valor", "pesos", 14),
            Campo("ultima", "Última compra", "hora", 17),
            Campo("municipio", "Municipio", ancho=16),
        ],
        [
            dict(
                alias=a,
                boletos=1 + i % 3,
                numeros=" · ".join(lista[i * 7 + k][0] for k in range(1 + i % 3)),
                valor=80_000 * (1 + i % 3),
                ultima=T(2026, 12, 23, 9 + i % 9, i * 4 % 60),
                municipio=["Medellín", "Cali", "Bogotá"][i % 3],
            )
            for i, a in enumerate(ALIAS)
        ],
        nota="Lleva alias. No trae nombres ni documentos.",
    )
    return s


def documentos() -> dict[str, Callable[[], bytes]]:
    si, no = _lista(False)
    si_real, _ = _lista(True)
    pasos_azar = [
        Paso("La lista se cerró antes", "04/02/2027 · 23:00:00 · 71.904 boletos"),
        Paso("Se pidió el número", "05/02/2027 · 20:00:04, desde el contrato del sorteo"),
        Paso("El número llegó de afuera", "05/02/2027 · 20:01:29"),
        Paso("Gana el boleto 31508", "Son las 5 últimas cifras del número"),
    ]
    tecnicos = [
        ("Contrato", "0x" + H("contrato")[:40]),
        ("Solicitud", "0x" + H("sol")),
        ("Respuesta", "0x" + H("resp")),
        ("Bloque", "68.114.207"),
        ("Confirmaciones pedidas", "3"),
    ]
    mr = MOTO.codigo
    return {
        nombre("boleto", "0427", mr, ext="pdf"): lambda: personas.boleto(MOTO, B1),
        nombre("boleto", "00427", TRACER.codigo, ext="pdf"): lambda: personas.boleto(TRACER, B3),
        nombre("boleto", "6152", COMBO.codigo, ext="pdf"): lambda: personas.boleto(COMBO, B4),
        nombre("boletos", mr, ext="pdf"): lambda: personas.boletos(MOTO, [B1, B2]),
        nombre("comprobante-compra", "PG-83CYU673D4", ext="pdf"): lambda: personas.comprobante_compra(MOTO, [B1, B2]),
        nombre("comprobante-devolucion", "DV-00031", ext="pdf"): lambda: personas.comprobante_devolucion(
            MOTO,
            [B2],
            "DV-00031",
            "Te cobramos dos veces el mismo boleto.",
            T(2026, 12, 24, 8, 15),
            "Nequi · *** 3333",
            sigue=True,
        ),
        nombre("prueba-sello", "CLV-0427-7KQ2", ext="pdf"): lambda: personas.prueba_sello(MOTO, B1, "L-0412", 1284),
        nombre("acta-resultado", mr, ext="pdf"): lambda: personas.acta_resultado(
            MOTO,
            codigo="AR-00142",
            premio_mayor="4427",
            serie="183",
            ganador="0427",
            vendido=True,
            confirmado=T(2027, 1, 15, 23, 24, 10),
            fuentes=[
                ("Lotería de Medellín, página oficial", "4427", "183", T(2027, 1, 15, 23, 18, 42)),
                ("Acta de la lotería", "4427", "183", T(2027, 1, 15, 23, 23, 5)),
            ],
            vendidos=900,
            gana="laura.r",
        ),
        nombre("prueba-sorteo", TRACER.codigo, ext="pdf"): lambda: personas.prueba_sorteo(
            TRACER,
            codigo="PS-00231",
            azar=AZAR,
            ganador="31508",
            vendidos=71_904,
            huella_lista=H("lista-tracer"),
            pasos=pasos_azar,
            tecnicos=tecnicos,
        ),
        nombre("prueba-regalo", "RG-0142-3", ext="pdf"): lambda: personas.prueba_regalo(
            MOTO,
            codigo="RG-0142-3",
            regalo="2 bonos de $ 100.000",
            cuantos=2,
            participaron=412,
            cerrada=T(2026, 12, 25, 17, 59, 58),
            azar_en=T(2026, 12, 25, 18),
            azar="8 401 936 552 1427",
            ganan=[(87, "laura.r", "0427"), (301, "kike84", "0731")],
            huella_lista=H("regalo"),
        ),
        nombre("acta-entrega", mr, ext="pdf"): lambda: personas.acta_entrega(MOTO, ENTREGA),
        nombre("declaracion", mr, ext="pdf"): lambda: personas.declaracion(MOTO, ENTREGA),
        nombre("respuesta-reclamo", "RL-00087", ext="pdf"): lambda: personas.respuesta_reclamo(
            codigo="RL-00087",
            nombre="Laura",
            asunto="Me cobraron dos veces el mismo boleto",
            recibido=date(2026, 12, 23),
            respondido=date(2026, 12, 24),
            decision="A tu favor",
            parrafos=[
                "Revisamos tu compra del 23/12/2026. Tienes razón: la pasarela cobró dos veces el boleto 0433 de la rifa «Moto Yamaha MT-03 2027».",
                "Hoy te devolvimos <b>$ 80.000</b> a tu Nequi terminado en 3333. La referencia es <b>DV-00031</b>. Tu boleto 0433 sigue activo y participa en el sorteo.",
                "Ya corregimos la falla con la pasarela. Gracias por avisarnos.",
            ],
            firma=("Equipo de ayuda", "Clover S.A.S."),
        ),
        nombre("respaldo", "RC-00142", ext="pdf"): lambda: personas.respaldo(MOTO, date(2026, 11, 20)),
        nombre("constancia", "CLV-AE-00031", ext="pdf"): lambda: personas.constancia_autoexclusion(
            "CLV-AE-00031",
            "Laura Restrepo",
            "4821",
            "6 meses",
            T(2026, 12, 23, 18, 24),
            T(2027, 6, 23, 18, 24),
            "La propia persona, con un código",
            "Línea 106, salud mental: gratis y a toda hora.",
        ),
        nombre("reglamento", mr, ext="pdf"): lambda: rifadores.reglamento(MOTO, date(2026, 11, 20)),
        nombre("reglamento", COMBO.codigo, ext="pdf"): lambda: rifadores.reglamento(COMBO, date(2026, 12, 22)),
        nombre("afiche-qr", mr, ext="pdf"): lambda: rifadores.afiche(MOTO),
        nombre("comprobante-pago", "CLV-004821", ext="pdf"): lambda: rifadores.comprobante_publicacion(
            MOTO,
            referencia="CLV-004821",
            cuando=T(2026, 11, 18, 9, 52, 8),
            medio="PSE · Bancolombia",
            conceptos=[("Comisión de Clover", "8 % de $ 80.000.000", 6_400_000)],
        ),
        nombre("reporte-ventas", mr, CORTE.date(), ext="pdf"): lambda: rifadores.reporte_ventas(
            MOTO,
            corte=CORTE,
            vendidos=640,
            compradores=412,
            por_dia=[
                ("15", 31),
                ("16", 22),
                ("17", 27),
                ("18", 40),
                ("19", 52),
                ("20", 61),
                ("21", 44),
                ("22", 36),
                ("23", 57),
                ("24", 12),
            ],
            lugares=[("Cali", 214), ("Medellín", 163), ("Bogotá", 121), ("Pereira", 48), ("Otros 31", 94)],
            ventas=[
                (
                    f"23/12/2026 · {18 - i // 3:02d}:{(53 - i * 11) % 60:02d}",
                    1 + i % 3,
                    ALIAS[i % 12],
                    80_000 * (1 + i % 3),
                    " · ".join(si[i * 9 + k][0] for k in range(1 + i % 3)),
                )
                for i in range(24)
            ],
        ),
        nombre("reporte-previo", "R-00142-0114", ext="pdf"): lambda: rifadores.reporte_previo(
            MOTO,
            codigo="R-00142-0114",
            vendidos=si,
            sin_vender=no,
            anulados=[],
            huella=H("lista142"),
            cerrado=MOTO.cierre,
        ),
        nombre("reporte-previo-autoridad", "R-00142-0114", ext="pdf"): lambda: rifadores.reporte_previo(
            MOTO,
            codigo="R-00142-0114",
            vendidos=si_real,
            sin_vender=no,
            anulados=[],
            huella=H("lista142"),
            cerrado=MOTO.cierre,
            para_autoridad=True,
        ),
        nombre("liquidacion", mr, ext="pdf"): lambda: rifadores.liquidacion(
            MOTO,
            codigo="LQ-00142",
            vendidos=900,
            pasarela=2_088_000,
            comision_pagada=6_400_000,
            comision_real=5_760_000,
            cuenta="Bancolombia, termina en 4321",
            estado="Transferida",
            emitido=T(2027, 1, 26, 15, 2),
            pasos=[
                ("Entrega registrada", "22/01/2027 · 10:35", True),
                ("En revisión", "La revisaron dos personas de Clover", True),
                ("Aprobada", "26/01/2027", True),
                ("Transferida", "27/01/2027 · 14:08", True),
            ],
        ),
        nombre("comprobante-transferencia", "CLV-D-00142", ext="pdf"): lambda: rifadores.comprobante_transferencia(
            MOTO,
            codigo="CLV-D-00142",
            valor=70_552_000,
            cuando=T(2027, 1, 27, 14, 8, 31),
            banco="Bancolombia",
            cuenta="Ahorros · termina en 4321",
            liquidacion_codigo="LQ-00142",
        ),
        nombre("extracto-pagos", "motos-del-valle", date(2026, 12, 24), ext="pdf"): lambda: rifadores.extracto(
            rifador="Motos del Valle S.A.S.",
            nit="900.000.000-0",
            codigo="XT-2026-12",
            desde=date(2026, 12, 1),
            hasta=date(2026, 12, 24),
            resumen=[
                ("Vendido", "$ 214.800.000"),
                ("Te transferimos", "$ 114.966.400"),
                ("Ventas guardadas", "$ 96.400.000"),
                ("Te queda después de comisión y pasarela", "$ 83.332.400"),
            ],
            por_rifa=[
                ("Moto Yamaha MT-03 2027", 51_200_000, 1_484_800, 6_400_000, 0, "En venta"),
                ("Moto Honda CB 190R", 32_800_000, 951_200, 2_880_000, 0, "Sortea pronto"),
                ("iPhone 17", 12_400_000, 359_600, 992_000, 0, "Por entregar"),
                ("Kia Picanto 2026", 118_400_000, 3_433_600, 9_472_000, 114_966_400, "Terminada"),
            ],
            movimientos=[
                ("18/12/2026", "Transferencia por Kia Picanto 2026", "CLV-D-00131", 114_966_400),
                ("16/12/2026", "Comisión por iPhone 17", "CLV-005019", -992_000),
                ("09/12/2026", "Comisión por Moto Honda CB 190R", "CLV-004977", -2_880_000),
                ("04/12/2026", "Devolución de comisión, Kia Picanto 2026", "CLV-D-00127", 528_000),
            ],
        ),
        nombre("solicitud-autorizacion", TRACER.codigo, ext="pdf"): lambda: autoridad.solicitud(
            TRACER,
            codigo="SA-00231",
            ante="Operador autorizado",
            cuando=date(2026, 10, 26),
            contacto="rifas@motosdelvalle.ejemplo.co",
            documentos=[
                (n, a, p, H(a))
                for n, a, p in [
                    ("Certificado de existencia", "certificado-camara.pdf", 3),
                    ("Documento del representante", "documento-representante.pdf", 1),
                    ("Factura del premio", "factura-tracer-9.pdf", 2),
                    ("Prueba de propiedad", "propiedad-tracer-9.pdf", 1),
                    ("Garantía de cumplimiento", "garantia-cumplimiento.pdf", 6),
                    ("Modelo del boleto", "clover-boleto-rf-00231.pdf", 1),
                    ("Reglamento", "clover-reglamento-rf-00231.pdf", 3),
                    ("Pago de derechos", "clover-derechos-rf-00231.pdf", 1),
                ]
            ],
            tarifa="14 %",
            premio_minimo="30 %",
        ),
        nombre("derechos", TRACER.codigo, ext="pdf"): lambda: autoridad.comprobante_derechos(
            TRACER,
            codigo="MV-004198",
            vendido=71_904 * 2_000,
            pagado=T(2026, 11, 2, 11, 20),
            girado=T(2026, 11, 15, 9, 3),
            movimiento="MV-004198",
            medio="PSE · Bancolombia",
        ),
        nombre("ficha", mr, date(2027, 1, 28), ext="pdf"): lambda: autoridad.ficha(
            MOTO,
            estado="Terminada",
            vendidos=900,
            pasarela=72_000_000,
            exportado_por="Fiscalización · consulta.01",
            cuando=T(2027, 1, 28, 9, 0),
            resultado=[
                ("Premio mayor", "4427 · serie 183"),
                ("Boleto ganador", "0427"),
                ("Fuentes", "2 de 2"),
                ("Confirmado", "15/01/2027 · 23:24"),
            ],
            derechos=[("Derechos", "No aplican todavía"), ("Motivo", "Sin autorización de operador")],
            liquidacion=[
                ("Pasarela", "− $ 2.088.000"),
                ("Comisión neta", "$ 5.760.000"),
                ("Transferido", "$ 70.552.000"),
                ("Fecha", "27/01/2027 · 14:08"),
            ],
            comprobantes=[
                ("Factura del premio", "20/11/2026", True),
                ("Respaldo de entrega", "20/11/2026", True),
                ("Reporte antes del sorteo", "14/01/2027", True),
                ("Acta del resultado", "15/01/2027", True),
                ("Acta de entrega", "22/01/2027", True),
                ("Declaración de quien ganó", "29/01/2027", False),
            ],
            historia=[
                ("18/11/2026 · 09:52", "Enviada a revisión", "Motos del Valle S.A.S."),
                ("20/11/2026 · 08:30", "Aprobada y publicada", "Dos personas de Clover"),
                ("14/01/2027 · 23:00", "Ventas cerradas", "Sistema"),
                ("15/01/2027 · 23:24", "Resultado confirmado", "Dos personas de Clover"),
                ("22/01/2027 · 10:35", "Premio entregado", "Motos del Valle S.A.S."),
                ("27/01/2027 · 14:08", "Desembolso transferido", "Dos personas de Clover"),
            ],
        ),
        nombre("acta-control", "DC-00054", ext="pdf"): lambda: autoridad.acta_control(
            titulo="Acta de cancelación de rifa",
            codigo="DC-00054",
            asunto="RF-00168 · Nevera y lavadora",
            cuando=T(2026, 12, 24, 10, 5),
            datos=[
                ("Pidió", "operaciones.01 · 24/12/2026 09:31"),
                ("Aprobó", "direccion.01 · 24/12/2026 10:05"),
                ("Boletos por devolver", "871 · $ 8.710.000"),
                ("Plazo de la devolución", "Hasta el 31/12/2026"),
            ],
            decision="Se cancela la rifa porque el proveedor no confirmó la factura del premio. Se devuelve el total a cada persona que compró y se le avisa por correo y en la app.",
            personas=[
                ("Persona que pidió", "Operaciones", "Con segundo código · 24/12/2026 09:31"),
                ("Persona que aprobó", "Dirección", "Con segundo código · 24/12/2026 10:05"),
            ],
        ),
        nombre("terminos", ext="pdf"): lambda: legales.terminos_compradores(date(2026, 12, 1)),
        nombre("terminos-rifadores", ext="pdf"): lambda: legales.terminos_rifadores(date(2026, 12, 1)),
        nombre("politica-datos", ext="pdf"): lambda: legales.politica_datos(date(2026, 12, 1)),
        nombre("autorizaciones", ext="pdf"): lambda: legales.constancia(
            codigo="AU-000418",
            nombre="Laura Restrepo",
            documento="C.C. *** 4821",
            cuando=CORTE,
            aceptadas=[
                ("Términos y condiciones", "01/12/2026", T(2026, 12, 23, 12, 30, 2), True),
                ("Política de tratamiento de datos", "01/12/2026", T(2026, 12, 23, 12, 30, 2), True),
                ("Soy mayor de 18 años", "—", T(2026, 12, 23, 12, 30, 2), True),
                ("Usar la foto de mi rostro para verificarme", "01/12/2026", T(2026, 12, 23, 12, 41, 50), True),
                ("Recibir novedades por correo", "01/12/2026", T(2026, 12, 24, 8, 2, 11), False),
            ],
        ),
    }


def paquetes(hechos: dict[str, bytes]) -> dict[str, bytes]:
    """Los ZIP y los JSON: lo que se baja para comprobar o para radicar."""
    boleto = {
        "documento": "boleto",
        "version": 1,
        "codigo": B1.codigo,
        "rifa": MOTO.codigo,
        "numero": B1.numero,
        "valor": B1.valor,
        "comprado": B1.comprado.isoformat(),
        "sorteo": MOTO.sorteo.isoformat(),
        "loteria": MOTO.loteria,
        "autorizacion": None,
        "titular_en_clave": H("laura"),
        "huella": B1.huella,
        "sello": {
            "registro": "bitcoin-opentimestamps",
            "bloque": B1.bloque,
            "sellado": B1.sellado.isoformat() if B1.sellado else None,
        },
    }
    lista = {
        "documento": "lista-vendidos",
        "version": 1,
        "rifa": TRACER.codigo,
        "cerrada": TRACER.cierre.isoformat(),
        "algoritmo": "sha256",
        "boletos": [{"numero": f"{n:05d}", "huella": H(f"t{n}")} for n in range(12)],
    }
    prueba = nombre("prueba-sorteo", TRACER.codigo, ext="pdf")
    leeme = (
        "Prueba del sorteo RF-00231 · Yamaha Tracer 9 GT 2027\n\n"
        "1. Abre el PDF: explica paso a paso cómo salió el ganador.\n"
        "2. clover-lista-vendidos-rf-00231.json trae los boletos que participaron, sin nombres.\n"
        "3. huellas.txt sirve para comprobar que ningún archivo cambió: sha256sum -c huellas.txt\n\n"
        "Clover S.A.S. · goclover.app\nJuega con responsabilidad · +18 · Aplican condiciones\n"
    )
    datos_lista = archivos.a_json(lista)
    return {
        nombre("boleto", "0427", MOTO.codigo, ext="json"): archivos.a_json(boleto),
        nombre("lista-vendidos", TRACER.codigo, ext="json"): datos_lista,
        nombre("prueba-sorteo", TRACER.codigo, ext="zip"): archivos.a_zip(
            [(prueba, hechos[prueba]), (nombre("lista-vendidos", TRACER.codigo, ext="json"), datos_lista)], leeme
        ),
    }


def todos() -> dict[str, bytes]:
    ficha = MUESTRA.set(True)
    try:
        hechos = {n: f() for n, f in documentos().items()}
        return hechos | reportes() | paquetes(hechos)
    finally:
        MUESTRA.reset(ficha)


if __name__ == "__main__":
    destino = Path(sys.argv[1])
    destino.mkdir(parents=True, exist_ok=True)
    for archivo, contenido in todos().items():
        (destino / archivo).write_bytes(contenido)
        print(f"{len(contenido) / 1024:7.0f} KB  {archivo}")
