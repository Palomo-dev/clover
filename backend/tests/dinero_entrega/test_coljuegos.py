"""Norma de Coljuegos (docs/coljuegos/PLAN.md, bloque a) en la entrega del premio.

A-02 plazo para reclamar desde la fecha del sorteo, leído de los parámetros · A-17 estados del premio y prescripción ·
A-18 código único de verificación · A-19 cinco días hábiles para la declaración jurada · A-13 documentos solo en PDF.
"""

import io
import shutil
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import select, text

from app.core import reloj
from app.core.semilla_catalogo import sembrar_todo
from app.modulos.archivos import almacen as almacen_mod
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import desembolsos, entregas, premio
from app.modulos.dinero_entrega.modelos import Entrega
from app.modulos.sorteos.modelos import Sorteo
from tests.dinero_entrega import ayudas as a

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
JPG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"


def _listo(cliente, db, **k):
    esc = a.escenario(cliente, db, vendidos_extra=k.pop("vendidos_extra", 10))
    a.sortear(cliente, db, esc)
    return esc, a.boleto_ganador(cliente, esc)


def _entrega(db, esc) -> Entrega:
    db.expire_all()
    return db.scalar(select(Entrega).where(Entrega.rifa_id == esc.rifa.id, Entrega.estado != "anulada"))


def _fecha_sorteo(db, esc) -> datetime:
    return db.scalar(select(Sorteo.fecha_sorteo).where(Sorteo.rifa_id == esc.rifa.id))


def _meses(db, valor: int) -> None:
    db.execute(
        text("UPDATE parametros SET valor = to_jsonb(CAST(:v AS int)) WHERE clave = 'plazo_reclamo_premio_meses'"),
        {"v": valor},
    )
    db.commit()


@pytest.fixture
def solo_en_dias(db):
    """Sin `plazo_reclamo_premio_meses`, manda `plazo_reclamo_premio_dias`. Al terminar vuelve el del catálogo."""
    db.execute(text("DELETE FROM parametros WHERE clave = 'plazo_reclamo_premio_meses'"))
    db.commit()
    yield
    sembrar_todo(db)
    db.commit()


@pytest.fixture
def plazo_corto(db):
    """Un plazo de 6 meses, para probar que un cambio del parámetro llega a las entregas abiertas."""
    _meses(db, 6)
    yield
    _meses(db, 12)


# ---- A-02 · Plazo para reclamar ---------------------------------------------------------------------


def test_plazo_de_reclamo_desde_la_fecha_del_sorteo_con_el_parametro_en_dias(cliente, db, solo_en_dias):
    esc, boleto = _listo(cliente, db)
    sorteo = _fecha_sorteo(db, esc).astimezone(reloj.ZONA_NEGOCIO).date()
    dias = catalogo.parametros(db).plazo_reclamo_premio_dias
    e = _entrega(db, esc)
    assert e.plazo_reclamo == premio.fin_del_dia(sorteo + timedelta(days=dias))
    assert e.codigo_vence_en == e.plazo_reclamo  # A-18: el código vale lo mismo que el plazo
    p = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert p["plazo"].startswith((sorteo + timedelta(days=dias)).isoformat())


def test_plazo_de_un_anio_en_meses_y_se_aplica_a_las_entregas_abiertas(cliente, db):
    esc, boleto = _listo(cliente, db)
    sorteo = _fecha_sorteo(db, esc).astimezone(reloj.ZONA_NEGOCIO).date()
    e = _entrega(db, esc)
    assert e.plazo_reclamo.astimezone(reloj.ZONA_NEGOCIO).date() == premio.sumar_meses(sorteo, 12)
    assert premio.sumar_meses(date(2028, 2, 29), 12) == date(2029, 2, 28)
    # El rifador no puede proponer más allá del plazo de reclamo mientras el ganador no reclame… pero el plazo del
    # rifador (plazo_entrega_dias) empieza cuando el ganador reclama.
    assert a.verificar(cliente, esc, boleto).status_code == 200
    e = _entrega(db, esc)
    dias = catalogo.parametros(db).plazo_entrega_dias
    assert e.vence_en == premio.fin_del_dia(e.identidad_verificada_en + timedelta(days=dias))


def test_si_el_parametro_cambia_las_entregas_sin_reclamar_toman_el_plazo_nuevo(cliente, db, plazo_corto):
    esc, _ = _listo(cliente, db)
    antes = _entrega(db, esc).plazo_reclamo
    _meses(db, 12)
    entregas.trabajo_vencer_entregas(db)
    e = _entrega(db, esc)
    assert e.plazo_reclamo > antes + timedelta(days=170) and e.codigo_vence_en == e.plazo_reclamo


# ---- A-17 · Estados del premio y prescripción --------------------------------------------------------


def test_premio_sin_reclamar_prescribe_al_vencer_el_plazo(cliente, db):
    esc, boleto = _listo(cliente, db)
    p = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert p["estado_premio"]["codigo"] == "pendiente_por_reclamar" and p["estado_premio"]["reporte"] == "Por pagar"
    # A los 11 meses todavía no prescribe.
    a.ir_a(reloj.ahora() + timedelta(days=330))
    assert entregas.trabajo_vencer_entregas(db) == 0
    # Pasado el año, prescribe (una sola vez) y avisa.
    a.ir_a(_entrega(db, esc).plazo_reclamo + timedelta(minutes=1))
    assert entregas.trabajo_vencer_entregas(db) == 1
    assert entregas.trabajo_vencer_entregas(db) == 0
    e = _entrega(db, esc)
    assert e.estado == "prescrita" and e.prescrita_en is not None
    p = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert p["variante"] == "vencido" and p["estado_premio"]["texto"] == "Prescrito"
    r = a.verificar(cliente, esc, boleto)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PLAZO_VENCIDO"
    r = cliente.post(f"/premios/{boleto}/codigo", headers=esc.laura.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CODIGO_NO_DISPONIBLE"
    vista = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert vista["estado"] == "Prescrito" and vista["estado_premio"]["codigo"] == "prescrito"
    cola = cliente.get("/admin/entregas?pestana=cerradas", headers=esc.eq.andrea.h).json()
    assert cola["items"][0]["estado"] == "prescrito" and cola["resumen"]["prescritas"] == 1
    filtro = "/admin/entregas?pestana=todas&estado_premio=prescrito"
    assert cliente.get(filtro, headers=esc.eq.andrea.h).json()["total"] == 1
    assert cliente.get("/admin/entregas", headers=esc.eq.andrea.h).json()["total"] == 0  # ya no está pendiente
    # Bitácora y avisos.
    buzon = cliente.get("/ensayo/buzon", params={"destino": esc.laura.u.correo, "canal": "correo"}, headers=esc.laura.h)
    assert any("prescribió" in m["asunto"] for m in buzon.json())


def test_en_revision_no_prescribe(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto, "en_revision")
    a.ir_a(_entrega(db, esc).plazo_reclamo + timedelta(days=1))
    entregas.trabajo_vencer_entregas(db)
    assert _entrega(db, esc).estado == "identidad_en_revision"


def test_reporte_premios_por_tiquete(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    cab = esc.eq.andrea.h
    filas = cliente.get("/admin/entregas/reporte-premios", headers=cab).json()["items"]
    assert len(filas) == 1
    f = filas[0]
    assert f["estado_premio"] == "Por pagar" and f["combinacion_ganadora"] == "0427" and f["valor_premio"] == 32_000_000
    assert f["fecha_pago"] is None and f["fecha_venta"] and f["intento"] == 1
    a.hasta_acta(cliente, db, esc)
    f = cliente.get("/admin/entregas/reporte-premios", headers=cab).json()["items"][0]
    assert f["estado_premio"] == "Pagado" and f["fecha_pago"]
    # Filtro por fecha del sorteo.
    manana = (reloj.hoy_bogota() + timedelta(days=1)).isoformat()
    assert cliente.get(f"/admin/entregas/reporte-premios?desde={manana}", headers=cab).json()["total"] == 0
    assert cliente.get("/admin/entregas/reporte-premios", headers=esc.eq.camila.h).status_code == 200
    assert cliente.get("/admin/entregas/reporte-premios", headers=esc.rifador.h).status_code == 403


def test_desembolso_de_premio_prescrito_queda_retenido(cliente, db):
    esc, _ = _listo(cliente, db)
    a.liquidar(cliente, esc)
    a.ir_a(_entrega(db, esc).plazo_reclamo + timedelta(minutes=1))
    entregas.trabajo_vencer_entregas(db)
    d = cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.camila.h).json()
    assert d["estado"] == "retenido" and d["retencion"]["causa"] == "prescrito"
    assert desembolsos is not None


# ---- A-18 · Código de verificación ----------------------------------------------------------------


def test_codigo_por_correo_guardado_como_huella_y_aviso_al_rifador(cliente, db):
    esc, boleto = _listo(cliente, db)
    buzon = cliente.get("/ensayo/buzon", params={"destino": esc.laura.u.correo, "canal": "correo"}, headers=esc.laura.h)
    aviso = next(m for m in buzon.json() if "Ganaste" in m["asunto"])
    import re

    codigo = re.search(r"código de verificación es ([A-Z0-9]{4}-[A-Z0-9]{4})", aviso["cuerpo"]).group(1)
    e = _entrega(db, esc)
    assert e.codigo_huella and codigo.replace("-", "") not in e.codigo_huella and len(e.codigo_huella) == 64
    p = cliente.get(f"/premios/{boleto}", headers=esc.laura.h)
    assert codigo not in p.text and p.json()["codigo_verificacion"]["vence"]
    buzon_r = cliente.get(
        "/ensayo/buzon", params={"destino": esc.rifador.u.correo, "canal": "correo"}, headers=esc.rifador.h
    )
    assert any("Ya hay resultado" in m["asunto"] for m in buzon_r.json())
    # El código del correo sirve para registrar la entrega (también en minúsculas y sin guion).
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    acta = {**a.ACTA, "codigo_verificacion": codigo.replace("-", "").lower()}
    r = cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=acta)
    assert r.status_code == 200, r.text
    assert r.json()["codigo_validado_en"] and r.json()["pide_codigo_verificacion"] is False
    r = cliente.post(f"/premios/{boleto}/codigo", headers=esc.laura.h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] in ("CODIGO_YA_USADO", "CODIGO_NO_DISPONIBLE")


def test_codigo_nuevo_anula_el_anterior_y_se_bloquea_por_intentos(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    viejo = a.codigo(cliente, esc)
    nuevo = a.codigo(cliente, esc)
    assert viejo != nuevo
    url = f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta"
    r = cliente.post(url, headers=esc.rifador.h, json={**a.ACTA, "codigo_verificacion": viejo})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "CODIGO_INVALIDO"
    assert r.json()["error"]["detalles"]["restantes"] == 4
    for _ in range(4):
        cliente.post(url, headers=esc.rifador.h, json={**a.ACTA, "codigo_verificacion": "AAAA-AAAA"})
    r = cliente.post(url, headers=esc.rifador.h, json={**a.ACTA, "codigo_verificacion": nuevo})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CODIGO_BLOQUEADO"
    assert cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()["codigo_verificacion"]["bloqueado"] is True
    # La ganadora genera otro y la entrega se registra.
    r = cliente.post(url, headers=esc.rifador.h, json={**a.ACTA, "codigo_verificacion": a.codigo(cliente, esc)})
    assert r.status_code == 200, r.text
    assert _entrega(db, esc).estado == "acta_por_revisar"


def test_codigo_vencido(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)  # reclamó a tiempo: no prescribe
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    codigo = a.codigo(cliente, esc)
    a.ir_a(_entrega(db, esc).codigo_vence_en + timedelta(minutes=1))
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta",
        headers=esc.rifador.h,
        json={**a.ACTA, "codigo_verificacion": codigo},
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CODIGO_VENCIDO"


# ---- A-19 · Declaración jurada en 5 días hábiles ----------------------------------------------------


def test_plazo_de_la_declaracion_cuenta_dias_habiles_con_festivos(db):
    # Martes 5 de enero de 2027; el lunes 11 es festivo (Reyes): 6, 7, 8, 12 y 13 → miércoles 13.
    entregado = reloj.en_bogota(date(2027, 1, 5), datetime.min.time().replace(hour=10))
    vence = premio.plazo_declaracion(db, entregado)
    assert vence.date() == date(2027, 1, 13) and (vence.hour, vence.minute) == (23, 59)
    assert int(catalogo.parametro(db, "declaracion_plazo_dias_habiles")) == 5


def test_declaracion_vencida_marca_la_rifa_y_avisa(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.con_codigo(cliente, esc)
    )
    assert r.status_code == 200, r.text
    decl = r.json()["declaracion_ganador"]
    assert decl["vence"] and decl["vencida"] is False and "nuevas rifas" in decl["aviso"]
    e = _entrega(db, esc)
    assert e.declaracion_vence_en == premio.plazo_declaracion(db, db.scalar(select(entregas.Acta.entregado_en)))
    buzon = cliente.get(
        "/ensayo/buzon", params={"destino": esc.rifador.u.correo, "canal": "correo"}, headers=esc.rifador.h
    )
    assert any("Declaración jurada" in m["asunto"] for m in buzon.json())
    impl = entregas.ImplementacionEntregas()
    assert impl.declaraciones_vencidas(db, esc.rifador.u.id) == []
    a.ir_a(e.declaracion_vence_en + timedelta(minutes=1))
    assert entregas.trabajo_vencer_entregas(db) == 1
    assert entregas.trabajo_vencer_entregas(db) == 0
    assert impl.declaraciones_vencidas(db, esc.rifador.u.id) == [esc.rifa.codigo]
    fila = cliente.get("/admin/entregas", headers=esc.eq.andrea.h).json()
    assert fila["items"][0]["declaracion"]["vencida"] is True and fila["resumen"]["declaraciones_vencidas"] == 1
    # Presentada tarde: deja de bloquear (supuesto; ENTREGA.md), pero la marca de vencida queda.
    r = cliente.put(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/declaracion-ganador",
        headers=esc.rifador.h,
        json={"archivo_ref": "declaracion.pdf"},
    )
    assert r.status_code == 200
    assert impl.declaraciones_vencidas(db, esc.rifador.u.id) == []
    assert _entrega(db, esc).declaracion_vencida_en is not None


def test_declaracion_subida_antes_no_vence(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)  # la ganadora subió la declaración antes del acta
    a.ir_a(reloj.ahora() + timedelta(days=30))
    entregas.trabajo_vencer_entregas(db)
    assert _entrega(db, esc).declaracion_vencida_en is None


# ---- A-13 · Documentos solo en PDF ---------------------------------------------------------------


@pytest.fixture
def almacen(monkeypatch):
    carpeta = Path(tempfile.mkdtemp(prefix="clover-almacen-de-"))
    monkeypatch.setattr(almacen_mod, "CARPETA_ALMACEN", carpeta / "almacen")
    yield
    shutil.rmtree(carpeta, ignore_errors=True)


def _subir(cliente, persona, contenido: bytes, proposito: str, nombre: str):
    return cliente.post(
        "/archivos", headers=persona.h, data={"proposito": proposito}, files={"archivo": (nombre, contenido)}
    )


def test_la_foto_de_la_declaracion_se_guarda_en_pdf(cliente, db, almacen):
    esc, _ = _listo(cliente, db)
    foto = io.BytesIO()
    Image.new("RGBA", (900, 1200), (0, 0, 0, 0)).save(foto, format="PNG")
    r = _subir(cliente, esc.laura, foto.getvalue(), "declaracion_jurada", "Declaración.PNG")
    assert r.status_code == 201, r.text
    archivo = r.json()
    assert archivo["tipo_contenido"] == "application/pdf" and archivo["nombre"] == "Declaración.pdf"
    contenido = cliente.get(f"/archivos/{archivo['referencia']}/contenido", headers=esc.laura.h).content
    assert contenido.startswith(b"%PDF-") and len(contenido) == archivo["tamano"]


def test_declaracion_y_tarjeta_solo_en_pdf(cliente, db, almacen):
    esc, boleto = _listo(cliente, db)
    r = _subir(cliente, esc.laura, JPG, "declaracion_jurada", "declaracion.jpg")  # una foto dañada
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FOTO_ILEGIBLE", r.text
    pdf = _subir(cliente, esc.laura, PDF, "declaracion_jurada", "declaracion.pdf")
    assert pdf.status_code == 201, pdf.text
    assert _subir(cliente, esc.rifador, PDF, "foto_entrega", "foto.pdf").status_code == 415
    assert _subir(cliente, esc.rifador, JPG, "acta_entrega", "tarjeta.jpg").status_code == 415
    foto = _subir(cliente, esc.rifador, JPG, "foto_entrega", "foto.jpg").json()["referencia"]
    tarjeta = _subir(cliente, esc.rifador, PDF, "acta_entrega", "tarjeta.pdf").json()["referencia"]
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    # Una referencia de otro propósito (una foto como si fuera la declaración) se rechaza.
    otra = _subir(cliente, esc.laura, JPG, "identidad", "cedula.jpg").json()["referencia"]
    r = cliente.put(f"/premios/{boleto}/declaracion", headers=esc.laura.h, json={"archivo_ref": otra})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    r = cliente.put(
        f"/premios/{boleto}/declaracion", headers=esc.laura.h, json={"archivo_ref": pdf.json()["referencia"]}
    )
    assert r.status_code == 200, r.text
    # La tarjeta de propiedad como foto no sirve; como PDF sí.
    acta = a.con_codigo(
        cliente, esc, foto_premio_ref=foto, firma_entrega_ref=foto, firma_recibe_ref=foto, tarjeta_propiedad_ref=foto
    )
    r = cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=acta)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"
    acta["tarjeta_propiedad_ref"] = tarjeta
    r = cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=acta)
    assert r.status_code == 200, r.text
