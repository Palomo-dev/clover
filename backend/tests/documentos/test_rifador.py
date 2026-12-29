"""Lo de quien rifa: solo sus rifas, y con alias. Ningún nombre ni documento de quien compra."""

import csv
import io
from datetime import timedelta

from openpyxl import load_workbook
from sqlalchemy import select

from app.core import reloj
from app.modulos.dinero_entrega.modelos import Desembolso, Entrega
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas import reglas
from app.modulos.sorteos.modelos import Liquidacion
from tests.dinero_entrega import ayudas as dinero
from tests.documentos.ayudas import EXCEL, baja, falla, hasta_transferir, leer, lista, todo_lo_disponible
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, vender_masivo

PRIVADO = ("Laura", "Restrepo", "4821", "Carlos", "Pérez")


def _sin_datos(texto: str) -> None:
    for p in PRIVADO:
        assert p not in texto, f"El reporte del rifador trae «{p}»"


def _celdas(datos: bytes) -> str:
    libro = load_workbook(io.BytesIO(datos))
    return " ".join(str(c.value) for h in libro for f in h.iter_rows() for c in f if c.value is not None)


def _en_venta(cliente, db, **k):
    rifador = dinero.Persona(*crear_rifador(db))
    rifa = crear_rifa(db, rifador.u, **k)
    laura = dinero.Persona(*crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    laura.u.alias = "lunaverde"
    db.commit()
    dinero.comprar(cliente, db, rifa, laura, [7, 52, 427])
    otro, _ = crear_usuario(db, nombres="Carlos", apellidos="Pérez")
    vender_masivo(db, rifa, 20, otro, excepto={7, 52, 427})
    return rifa, rifador


def test_en_venta_lo_que_hay_para_bajar(cliente, db, textos):
    rifa, rifador = _en_venta(cliente, db)
    base = f"/rifador/rifas/{rifa.codigo}"
    docs = lista(cliente, f"{base}/documentos", rifador.h)
    disponibles = {k for k, d in docs.items() if d["disponible"]}
    assert disponibles == {"reglamento", "afiche", "numeros_disponibles", "reporte_ventas"}
    todo_lo_disponible(cliente, docs, rifador.h)

    leer(textos)
    baja(cliente, f"{base}/reglamento.pdf", rifador.h)
    t = leer(textos)
    assert "Motos del Valle S.A.S." in t and "Res. 0000 de 2026" in t and "$ 80.000" in t
    baja(cliente, f"{base}/afiche.pdf", rifador.h)
    assert "Juega con responsabilidad" in leer(textos)
    baja(cliente, f"{base}/numeros-disponibles.pdf", rifador.h)
    t = leer(textos)
    assert "0999" in t and "0427" not in t and "0007" not in t


def test_reporte_de_ventas_con_alias(cliente, db, textos):
    rifa, rifador = _en_venta(cliente, db)
    base = f"/rifador/rifas/{rifa.codigo}/reporte-ventas"
    leer(textos)
    baja(cliente, f"{base}.pdf", rifador.h)
    t = leer(textos)
    assert "lunaverde" in t and "$ 1.840.000" in t and "23 de 1.000" in t and "En venta" in t
    _sin_datos(t)
    excel = _celdas(baja(cliente, f"{base}.xlsx", rifador.h, EXCEL))
    assert "lunaverde" in excel
    _sin_datos(excel)
    crudo = baja(cliente, f"{base}.csv", rifador.h, "text/csv").decode("utf-8-sig")
    filas = list(csv.DictReader(io.StringIO(crudo)))
    assert sum(int(f["boletos"]) for f in filas) == 23 and sum(int(f["valor"]) for f in filas) == 1_840_000
    assert {f["alias"] for f in filas} == {"lunaverde", "Comprador"}
    _sin_datos(crudo)
    assert cliente.get(f"{base}.docx", headers=rifador.h).status_code == 422


def test_la_rifa_de_otro_no_existe(cliente, db):
    rifa, _ = _en_venta(cliente, db)
    _, otro = crear_rifador(db, "Otra Empresa S.A.S.")
    _, laura = crear_usuario(db)
    for ruta in (
        "documentos",
        "reglamento.pdf",
        "afiche.pdf",
        "numeros-disponibles.pdf",
        "comprobante-publicacion.pdf",
        "reporte-ventas.pdf",
        "reporte-ventas.csv",
        "reporte-previo.pdf",
        "liquidacion.pdf",
        "transferencia.pdf",
    ):
        falla(cliente, f"/rifador/rifas/{rifa.codigo}/{ruta}", 404, "RIFA_NO_ENCONTRADA", cabeceras(otro))
        falla(cliente, f"/rifador/rifas/{rifa.codigo}/{ruta}", 403, "SIN_PERMISO", cabeceras(laura))


def test_sin_ventas_y_en_borrador(cliente, db):
    u, token = crear_rifador(db)
    rifa = crear_rifa(db, u)
    baja(cliente, f"/rifador/rifas/{rifa.codigo}/reporte-ventas.pdf", cabeceras(token))
    borrador = crear_rifa(db, u, estado="borrador", nombre="Otra moto")
    docs = lista(cliente, f"/rifador/rifas/{borrador.codigo}/documentos", cabeceras(token))
    assert {k for k, d in docs.items() if d["disponible"]} == {"reglamento"}
    borrador.precio_boleto = None
    db.commit()
    falla(cliente, f"/rifador/rifas/{borrador.codigo}/reglamento.pdf", 409, "RIFA_INCOMPLETA", cabeceras(token))


def test_acta_de_entrega_sin_el_documento_de_quien_gano(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    ruta = f"/rifador/rifas/{esc.rifa.codigo}/acta-entrega.pdf"
    falla(cliente, ruta, 404, "ENTREGA_NO_ENCONTRADA", esc.rifador.h)
    dinero.sortear(cliente, db, esc)
    falla(cliente, ruta, 404, "ACTA_NO_REGISTRADA", esc.rifador.h)
    dinero.hasta_acta(cliente, db, esc)
    docs = lista(cliente, f"/rifador/rifas/{esc.rifa.codigo}/documentos", esc.rifador.h)
    assert docs["acta_entrega"]["disponible"] and docs["acta_entrega"]["ruta"] == ruta
    leer(textos)
    baja(cliente, ruta, esc.rifador.h)
    t = leer(textos)
    assert "Laura Restrepo" in t and "•••• 4821" in t and "1000004821" not in t
    assert dinero.ACTA["serial"] in t and "Carrera 1 # 2-3" not in t  # ni la dirección que dio quien ganó
    assert "Documento: sin registrar" in t  # entrega otra persona: de ella no hay documento
    entrega = db.scalar(select(Entrega).where(Entrega.rifa_id == esc.rifa.id))
    entrega.quien_entrega = "motos del valle s.a.s"  # el mismo rifador, escrito a mano
    db.commit()
    baja(cliente, ruta, esc.rifador.h)
    assert "Documento: sin registrar" not in leer(textos)
    _, otro = crear_rifador(db, "Otra Empresa S.A.S.")
    falla(cliente, ruta, 404, "RIFA_NO_ENCONTRADA", cabeceras(otro))
    falla(cliente, ruta, 403, "SIN_PERMISO", esc.laura.h)


def test_comprobante_del_pago_de_publicacion(cliente, db, textos):
    u, token = crear_rifador(db)
    rifa = crear_rifa(db, u)
    ruta = f"/rifador/rifas/{rifa.codigo}/comprobante-publicacion.pdf"
    falla(cliente, ruta, 404, "PAGO_PREVIO_NO_ENCONTRADO", cabeceras(token))
    total = rifa.derechos_pagados + rifa.comision_pagada + rifa.poliza_pagada
    pago = Pago(
        referencia="PG-PRUEBAPREVIO",
        tipo="pago_previo_rifa",
        estado="aprobado",
        monto=total,
        medio="pse",
        pasarela="simulada",
        pagador_id=u.id,
        rifa_id=rifa.id,
        resuelto_en=reloj.ahora(),
    )
    db.add(pago)
    rifa.pago_previo_referencia = pago.referencia
    db.commit()
    docs = lista(cliente, f"/pagos/{pago.referencia}/documentos", cabeceras(token))
    assert docs["comprobante_publicacion"]["ruta"] == ruta and docs["comprobante_publicacion"]["disponible"]
    leer(textos)
    baja(cliente, ruta, cabeceras(token))
    t = leer(textos)
    assert "Derechos de explotación" in t and "14 %" in t and "$ 11.200.000" in t and "PSE" in t
    pago.monto += 1
    db.commit()
    falla(cliente, ruta, 409, "CUENTAS_NO_CUADRAN", cabeceras(token))


def test_del_cierre_a_la_transferencia(cliente, db, textos):
    esc = hasta_transferir(cliente, db)
    base = f"/rifador/rifas/{esc.rifa.codigo}"
    docs = lista(cliente, f"{base}/documentos", esc.rifador.h)
    todo_lo_disponible(cliente, docs, esc.rifador.h)
    assert not docs["numeros_disponibles"]["disponible"]
    assert all(
        docs[k]["disponible"]
        for k in ("reporte_previo", "liquidacion", "transferencia", "acta_resultado", "reporte_ventas")
    )
    d = db.scalar(select(Desembolso))
    valor = f"$ {d.valor:,}".replace(",", ".")

    leer(textos)
    baja(cliente, f"{base}/reporte-previo.pdf", esc.rifador.h)
    t = leer(textos)
    assert "0427" in t and "Huella de la lista" in t and "No trae nombres" in t
    _sin_datos(t)
    _sin_datos(_celdas(baja(cliente, f"{base}/reporte-previo.xlsx", esc.rifador.h, EXCEL)))
    baja(cliente, f"{base}/liquidacion.pdf", esc.rifador.h)
    t = leer(textos)
    assert valor in t and "Transferido" in t and "2,9 %" in t and "termina en 4321" in t
    assert "Derechos que te devolvemos" in t and "ensayo" not in t.lower()
    baja(cliente, f"{base}/transferencia.pdf", esc.rifador.h)
    t = leer(textos)
    assert valor in t and d.codigo in t and "Banco Ejemplo" in t

    baja(cliente, "/rifador/extracto.pdf", esc.rifador.h)
    t = leer(textos)
    assert valor in t and "Transferencia por" in t and "NIT 900" in t
    assert valor.replace("$ ", "").replace(".", "") in _celdas(
        baja(cliente, "/rifador/extracto.xlsx", esc.rifador.h, EXCEL)
    )


def test_liquidacion_con_descuento_y_cuentas_que_no_dan(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=30)
    ruta = f"/rifador/rifas/{esc.rifa.codigo}/liquidacion.pdf"
    falla(cliente, ruta, 404, "LIQUIDACION_NO_ENCONTRADA", esc.rifador.h)
    dinero.sortear(cliente, db, esc)
    dinero.liquidar(cliente, esc)
    from app.modulos.dinero_entrega import desembolsos

    assert desembolsos.descontar(db, esc.rifa, "contracargo:1", 80_000, "Contracargo del boleto 0427")
    db.commit()
    leer(textos)
    baja(cliente, ruta, esc.rifador.h)
    t = leer(textos)
    d = db.scalar(select(Desembolso))
    assert "Contracargo del boleto 0427" in t and f"$ {d.valor:,}".replace(",", ".") in t
    d.valor += 1
    db.commit()
    falla(cliente, ruta, 409, "CUENTAS_NO_CUADRAN", esc.rifador.h)


def test_liquidacion_de_una_rifa_verificada(cliente, db, textos):
    """La comisión sale de lo vendido: no hay nada que «devolver» ni derechos."""
    rifador = dinero.Persona(*crear_rifador(db))
    rifa = crear_rifa(db, rifador.u, estado="sorteada", nivel="verificada")
    docs = lista(cliente, f"/rifador/rifas/{rifa.codigo}/documentos", rifador.h)
    assert "comprobante_publicacion" not in docs
    from app.modulos.documentos import armar

    esc = reglas.liquidar(armar.reglas(db, rifa), 80_000, 500, 32_000_000, 0, 0, 0)
    db.add(
        Liquidacion(
            rifa_id=rifa.id,
            boletos_vendidos=500,
            ventas=esc.ventas,
            costo_pasarela=esc.costo_pasarela,
            derechos_pagados=0,
            derechos_causados=esc.derechos_causados,
            devolucion_derechos=0,
            comision_pagada=0,
            comision_causada=esc.comision_causada,
            devolucion_comision=0,
            comision_descontada=esc.comision_descontada,
            poliza_pagada=0,
            desembolso=esc.desembolso,
            pagado_por_adelantado=0,
            neto_despues_de_costos=esc.te_quedan,
            parametros={},
            estado_desembolso="espera_entrega",
            calculada_en=reloj.ahora(),
        )
    )
    db.commit()
    leer(textos)
    baja(cliente, f"/rifador/rifas/{rifa.codigo}/liquidacion.pdf", rifador.h)
    t = leer(textos)
    assert "Comisión de Clover" in t and "Comisión que te devolvemos" not in t and "Derechos" not in t
    assert f"$ {esc.desembolso:,}".replace(",", ".") in t


def test_extracto_fechas_y_vacio(cliente, db):
    u, token = crear_rifador(db)
    h = cabeceras(token)
    falla(cliente, "/rifador/extracto.pdf", 404, "SIN_MOVIMIENTOS", h)
    falla(cliente, "/rifador/extracto.pdf?desde=2026-12-10&hasta=2026-12-01", 422, "RANGO_INVALIDO", h)
    falla(cliente, "/rifador/extracto.pdf?desde=2024-01-01&hasta=2026-12-01", 422, "RANGO_MUY_LARGO", h)
    _, laura = crear_usuario(db)
    falla(cliente, "/rifador/extracto.pdf", 403, "SIN_PERMISO", cabeceras(laura))
    rifa = crear_rifa(db, u)
    vender_masivo(db, rifa, 5, crear_usuario(db)[0])
    baja(cliente, "/rifador/extracto.pdf", h)
    ayer = (reloj.hoy_bogota() - timedelta(days=400)).isoformat()
    falla(cliente, f"/rifador/extracto.pdf?desde={ayer}&hasta={ayer}", 404, "SIN_MOVIMIENTOS", h)


def test_extracto_de_un_mes_pasado_no_trae_lo_de_despues(cliente, db, textos):
    esc = hasta_transferir(cliente, db)
    corte = (esc.rifa.fecha_sorteo - timedelta(days=20)).date()  # ya había ventas; el sorteo, después
    leer(textos)
    baja(cliente, f"/rifador/extracto.pdf?desde={corte - timedelta(days=60)}&hasta={corte}", esc.rifador.h)
    t = leer(textos)
    assert "$ 880.000" in t and "Transferencia por" not in t and "Terminada" not in t


def test_topes_de_los_listados(cliente, db, monkeypatch, textos):
    from app.modulos.documentos import de_rifador

    esc = dinero.escenario(cliente, db, vendidos_extra=30)
    monkeypatch.setattr(de_rifador, "DISPONIBLES_MAXIMO", 100)
    leer(textos)
    baja(cliente, f"/rifador/rifas/{esc.rifa.codigo}/numeros-disponibles.pdf", esc.rifador.h)
    assert "primeros 100 de 969" in leer(textos)
    dinero.sortear(cliente, db, esc)
    monkeypatch.setattr(de_rifador, "VENDIDOS_EN_PDF", 10)
    base = f"/rifador/rifas/{esc.rifa.codigo}/reporte-previo"
    falla(cliente, f"{base}.pdf", 422, "PDF_MUY_LARGO", esc.rifador.h)
    baja(cliente, f"{base}.xlsx", esc.rifador.h, EXCEL)
