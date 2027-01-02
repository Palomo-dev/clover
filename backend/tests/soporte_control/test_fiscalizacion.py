"""A12 · Fiscalización: solo lectura, datos mínimos, consultas y exportaciones que dejan registro."""

import hashlib
import io
import os
import uuid
from datetime import date
from pathlib import Path

from openpyxl import load_workbook
from sqlalchemy import select

from app.core import reloj
from app.documentos import archivos, autoridad, personas, reportes
from app.modulos.auditoria import consultas as bitacora
from app.modulos.soporte_control import exportar
from app.modulos.soporte_control.exportar import exportar_bitacora_pdf
from app.modulos.soporte_control.modelos import SopExportacion
from app.modulos.sorteos.modelos import CapturaResultado, Sorteo
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_rifador, vender
from tests.soporte_control.ayudas import codigo_error, comprador, equipo, eventos_bitacora


def _escenario(db):  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db, "Electro Antioquia S.A.S.")
    en_venta = crear_rifa(db, rifador, nombre="Moto Yamaha MT-03 2027")
    revision = crear_rifa(db, rifador, estado="en_revision", nombre="Cámara Sony ZV-E10 II")
    sorteada = crear_rifa(
        db,
        rifador,
        estado="sorteada",
        cantidad=1000,
        precio=25_000,
        valor_premio=10_990_000,
        nombre='Televisor LG OLED 65"',
        con_numeros=True,
    )
    laura, _ = comprador(db, documento="1020304050", correo="laura@ejemplo.com")
    vender(db, en_venta, [427, 37], laura)
    vender(db, sorteada, [381], laura)
    fiscal = equipo(db, "superadministrador", "Daniel", "Cárdenas")[0]
    s = Sorteo(
        rifa_id=sorteada.id,
        intento=1,
        loteria_codigo="medellin",
        fecha_sorteo=sorteada.fecha_sorteo,
        cifras=3,
        estado="confirmado",
        numero_premio_mayor="5381",
        serie="117",
        numero_ganador=381,
        resultado="ganador_vendido",
        confirmado_por=fiscal.id,
        confirmado_en=reloj.ahora(),
    )
    db.add(s)
    db.flush()
    for fuente in (1, 2):
        db.add(
            CapturaResultado(
                sorteo_id=s.id,
                fuente=fuente,
                nombre_fuente=f"Fuente {fuente}",
                numero_premio_mayor="5381",
                serie="117",
                evidencia_ref="evidencia.pdf",
                capturado_por=fiscal.id,
                capturado_en=reloj.ahora(),
            )
        )
    db.commit()
    return en_venta, revision, sorteada, laura


def _fiscal(db):  # type: ignore[no-untyped-def]
    u, token = crear_fiscalizador(db)
    return u, cabeceras(token)


def test_la_autoridad_solo_ve_rifas_radicadas_y_cada_consulta_queda_registrada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    en_venta, revision, sorteada, _ = _escenario(db)
    f, h = _fiscal(db)
    r = cliente.get("/fiscalizacion/rifas", headers=h)
    assert r.status_code == 200, r.text
    codigos = {i["codigo"] for i in r.json()["items"]}
    assert codigos == {en_venta.codigo, sorteada.codigo}
    assert revision.codigo not in codigos  # en revisión: la autoridad no la ve hasta que se radica
    fila = next(i for i in r.json()["items"] if i["codigo"] == en_venta.codigo)
    assert fila["vendidos"] == 2 and fila["autorizacion"] == "Res. 0000 de 2026"
    assert fila["rifador"] == {"nombre": "Electro Antioquia S.A.S.", "nit": fila["rifador"]["nit"]}
    assert r.json()["totales_pagina"]["vendidos"] == 3
    ev = eventos_bitacora(db, "fiscalizacion.consulta")
    assert ev and ev[-1].actor_id == f.id and ev[-1].datos["consulta"] == "fiscalizacion.rifas"
    assert cliente.get(f"/fiscalizacion/rifas/{revision.codigo}", headers=h).status_code == 404
    resumen = cliente.get("/fiscalizacion/resumen", headers=h).json()
    assert resumen["rifas_autorizadas"] == 2 and "Solo lectura" in resumen["banda"]


def test_ninguna_respuesta_para_la_autoridad_expone_datos_del_comprador(cliente, db) -> None:  # type: ignore[no-untyped-def]
    en_venta, _, sorteada, laura = _escenario(db)
    _, h = _fiscal(db)
    respuestas = [
        cliente.get(f"/fiscalizacion/{t}", headers=h).text for t in ("rifas", "ventas", "resultados", "derechos")
    ]
    respuestas += [cliente.get(f"/fiscalizacion/rifas/{c}", headers=h).text for c in (en_venta.codigo, sorteada.codigo)]
    for reporte in ("rifas", "ventas", "resultados", "derechos"):
        for formato in ("csv", "pdf"):
            r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": reporte, "formato": formato}, headers=h)
            assert r.status_code == 200, r.text
            respuestas.append(r.content.decode("latin-1"))
    for texto in respuestas:
        for dato in ("Laura", "Restrepo", "laura@ejemplo.com", "1020304050", laura.codigo, str(laura.id)):
            assert dato not in texto, f"«{dato}» apareció en una respuesta de A12"


def test_ventas_resultados_y_derechos(cliente, db) -> None:  # type: ignore[no-untyped-def]
    en_venta, _, sorteada, _ = _escenario(db)
    _, h = _fiscal(db)
    ventas = cliente.get("/fiscalizacion/ventas", headers=h).json()
    fila = next(i for i in ventas["items"] if i["codigo"] == en_venta.codigo)
    assert fila["vendidos"] == 2 and fila["valor"] == 160_000
    assert fila["pasarela"] == 0 and fila["diferencia"] == -160_000  # vendidos sin pago de pasarela en esta prueba
    assert ventas["totales_pagina"]["valor"] == 185_000
    res = cliente.get("/fiscalizacion/resultados", headers=h).json()
    fila = next(i for i in res["items"] if i["codigo"] == sorteada.codigo)
    assert (fila["premio_mayor"], fila["boleto_ganador"], fila["fuentes"], fila["cifras"]) == ("5381", "0381", 2, 3)
    # Las que siguen a la venta o programadas no son sorteos realizados.
    assert res["total"] > 1
    assert cliente.get("/fiscalizacion/resumen", headers=h).json()["sorteos_realizados"] == 1
    der = cliente.get("/fiscalizacion/derechos", headers=h).json()
    fila = next(i for i in der["items"] if i["codigo"] == sorteada.codigo)
    assert fila["total_emitido"] == 25_000_000 and fila["derechos"] == 3_500_000
    assert der["totales_pagina"]["derechos"] == sum(i["derechos"] for i in der["items"])
    ficha = cliente.get(f"/fiscalizacion/rifas/{sorteada.codigo}", headers=h).json()
    assert ficha["datos_legales"]["premio_porcentaje_pb"] == 4396
    acta = next(c for c in ficha["comprobantes"] if c["tipo"] == "acta_resultado")
    assert acta["disponible"] is True
    # Filtros
    assert cliente.get(f"/fiscalizacion/rifas?q={sorteada.codigo}", headers=h).json()["total"] == 1
    assert cliente.get("/fiscalizacion/rifas?loteria=bogota", headers=h).json()["total"] == 0
    r = cliente.get("/fiscalizacion/rifas?desde=2025-01-01&hasta=2026-12-31", headers=h)
    assert r.status_code == 422 and codigo_error(r) == "RANGO_MUY_LARGO"


def test_exportar_deja_registro_con_quien_y_huella(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _escenario(db)
    f, h = _fiscal(db)
    impreso: dict[str, object] = {}
    original = autoridad.reporte
    monkeypatch.setattr(autoridad, "reporte", lambda *a, **k: impreso.update(k) or original(*a, **k))
    r = cliente.post(
        "/fiscalizacion/exportaciones",
        json={"reporte": "rifas", "formato": "pdf", "desde": "2026-10-01", "hasta": "2026-12-31"},
        headers=h,
    )
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "application/pdf"
    assert r.content.startswith(b"%PDF") and r.content.rstrip().endswith(b"%%EOF")
    assert r.headers["content-disposition"].endswith('"clover-reporte-rifas-2026-10-01-2026-12-31.pdf"')
    assert (f.usuario_panel or f.codigo) in str(impreso["exportado_por"])
    assert impreso["codigo"] == r.headers["x-exportacion"]
    assert impreso["periodo"] == "Del 01/10/2026 al 31/12/2026"
    _guardar("rifas.pdf", r.content)
    assert r.headers["x-huella"] == hashlib.sha256(r.content).hexdigest()
    ex = db.scalar(select(SopExportacion))
    assert ex.huella == r.headers["x-huella"] and ex.pedida_por == f.id and ex.reporte == "rifas"
    ev = eventos_bitacora(db, "fiscalizacion.exportacion")
    assert ev[-1].actor_id == f.id and ev[-1].datos["huella"] == ex.huella
    lista = cliente.get("/fiscalizacion/exportaciones", headers=h).json()
    assert lista["total"] == 1 and lista["items"][0]["codigo"] == ex.codigo
    # El CSV va limpio: solo los datos, para que otro programa lo lea.
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "ventas", "formato": "csv"}, headers=h)
    texto = r.content.decode("utf-8-sig")
    assert texto.startswith("codigo,nombre,vendidos,emitidos,valor,pasarela,diferencia,estado")
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "ventas", "formato": "xlsx"}, headers=h)
    assert r.headers["content-type"] == archivos.EXCEL
    libro = load_workbook(io.BytesIO(r.content))
    assert libro.sheetnames[-1] == "Acerca de" and any(
        r.headers["x-exportacion"] in str(c.value) for fila in libro["Acerca de"].iter_rows() for c in fila
    )
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "ventas", "formato": "doc"}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "FORMATO_INVALIDO"
    r = cliente.post(
        "/fiscalizacion/exportaciones",
        json={"reporte": "rifas", "formato": "pdf", "desde": "2025-01-01", "hasta": "2026-12-31"},
        headers=h,
    )
    assert r.status_code == 422 and codigo_error(r) == "RANGO_MUY_LARGO"
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "nada", "formato": "pdf"}, headers=h)
    assert codigo_error(r) == "REPORTE_INVALIDO"


def test_la_bitacora_se_exporta_en_pdf(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _escenario(db)
    _, h = _fiscal(db)
    cliente.get("/fiscalizacion/rifas", headers=h)  # deja un «Consultó» en la bitácora
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "bitacora", "formato": "pdf"}, headers=h)
    assert r.status_code == 200, r.text
    assert r.content.startswith(b"%PDF") and int(r.headers["x-filas"]) >= 1
    _guardar("bitacora.pdf", r.content)
    assert eventos_bitacora(db, "bitacora.exportada")[-1].datos["formato"] == "pdf"
    # Finanzas (bitacora.exportar) también, Operaciones no.
    _, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    assert (
        cliente.post(
            "/fiscalizacion/exportaciones", json={"reporte": "bitacora", "formato": "pdf"}, headers=hfin
        ).status_code
        == 200
    )
    _, hop = equipo(db, "operaciones")
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "bitacora", "formato": "pdf"}, headers=hop)
    assert r.status_code == 403
    # Finanzas exporta la bitácora, pero no ve los reportes de A12.
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "rifas", "formato": "pdf"}, headers=hfin)
    assert r.status_code == 403
    # El contrato para auditoria (POST /admin/bitacora/exportaciones con formato pdf, al integrar).
    yo, _ = equipo(db, "cumplimiento", "Valentina", "Ortiz")
    contenido, filas = exportar_bitacora_pdf(db, bitacora.Filtros(), yo)
    assert contenido.startswith(b"%PDF") and filas >= 1


def test_acta_del_resultado_y_ficha_en_pdf(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    en_venta, _, sorteada, _ = _escenario(db)
    impreso: dict[str, object] = {}
    original = personas.acta_resultado
    monkeypatch.setattr(personas, "acta_resultado", lambda *a, **k: impreso.update(k) or original(*a, **k))
    _f, h = _fiscal(db)
    r = cliente.get(f"/fiscalizacion/rifas/{en_venta.codigo}/acta.pdf", headers=h)
    assert r.status_code == 404 and codigo_error(r) == "COMPROBANTE_NO_DISPONIBLE"
    r = cliente.get(f"/fiscalizacion/rifas/{sorteada.codigo}/acta.pdf", headers=h)
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    assert (impreso["premio_mayor"], impreso["ganador"], impreso["vendido"]) == ("5381", "0381", True)
    assert f"clover-acta-resultado-{sorteada.codigo.lower()}.pdf" in r.headers["content-disposition"]
    _guardar("acta.pdf", r.content)
    assert eventos_bitacora(db, "fiscalizacion.consulta")[-1].datos["consulta"] == "acta_resultado"
    r = cliente.post(
        "/fiscalizacion/exportaciones",
        json={"reporte": "ficha", "formato": "pdf", "rifa_codigo": sorteada.codigo},
        headers=h,
    )
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    _guardar("ficha.pdf", r.content)
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "ficha", "formato": "pdf"}, headers=h)
    assert codigo_error(r) == "RIFA_REQUERIDA"


def test_la_autoridad_no_ve_a9_ni_a11(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = _fiscal(db)
    for ruta in (
        "/admin/casos",
        "/admin/casos/resumen",
        "/admin/bloqueos",
        "/admin/configuracion",
        "/admin/configuracion/historial",
        f"/admin/casos/CS-{uuid.uuid4().hex[:6]}",
    ):
        r = cliente.get(ruta, headers=h)
        assert r.status_code == 403 and codigo_error(r) == "SIN_PERMISO", ruta
    # Operaciones no tiene fiscalización.
    _, hop = equipo(db, "operaciones")
    assert cliente.get("/fiscalizacion/rifas", headers=hop).status_code == 403
    # Cumplimiento sí, y sus consultas no llenan la bitácora (solo las de la autoridad).
    _, hcum = equipo(db, "cumplimiento", "Valentina", "Ortiz")
    antes = len(eventos_bitacora(db, "fiscalizacion.consulta"))
    assert cliente.get("/fiscalizacion/rifas", headers=hcum).status_code == 200
    assert len(eventos_bitacora(db, "fiscalizacion.consulta")) == antes
    assert date.today() is not None


def test_un_pdf_muy_largo_manda_a_excel(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _escenario(db)
    _, h = _fiscal(db)
    monkeypatch.setattr(reportes, "MAXIMO_PDF", 0)
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "rifas", "formato": "pdf"}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "PDF_MUY_LARGO"
    assert db.scalar(select(SopExportacion)) is None  # no queda como hecha
    r = cliente.post("/fiscalizacion/exportaciones", json={"reporte": "rifas", "formato": "xlsx"}, headers=h)
    assert r.status_code == 200


def _guardar(nombre: str, datos: bytes) -> None:
    """Con CLOVER_VER_PDF=<carpeta> deja los archivos para mirarlos."""
    if carpeta := os.environ.get("CLOVER_VER_PDF"):
        Path(carpeta, nombre).write_bytes(datos)


def test_el_detalle_de_la_bitacora_se_lee_sin_saber_de_codigo() -> None:
    datos = {
        "consulta": "fiscalizacion.rifas",
        "filtros": {"q": None, "loteria": "medellin"},
        "pagina": 1,
        "nota": None,
    }
    assert exportar._detalle(datos) == "consulta: fiscalizacion.rifas · filtros: loteria medellin · pagina: 1"
    assert exportar._detalle(None) == "" and exportar._detalle({}) == ""
