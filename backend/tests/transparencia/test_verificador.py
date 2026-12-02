"""Verificador público: por código, por QR y comparando el PDF (§7.2), con la prueba y el caso que no coincide."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.transparencia import comun, pdf
from app.modulos.transparencia.modelos import Huella, ReporteArchivo
from tests.transparencia import ayudas


def test_por_codigo_sellado_con_la_prueba(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    ayudas.sellar_todo(db)
    b = e.boletos[2]
    codigo = b.codigo_verificacion.removeprefix("ENSAYO-")  # en ensayo se puede escribir sin el prefijo
    r = cliente.get(f"/verificador/{codigo}/sello")
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["resultado"] == "valido_sellado" and v["comprobado_con"] == "codigo"
    assert v["huellas"]["coinciden"] is True and v["huellas"]["calculada_ahora"] == v["huellas"]["sellada"]
    assert v["sello_publico"]["prueba_merkle_valida"] is True and v["sello_publico"]["bloque"]
    assert v["boleto"]["numero"] == 427 and v["boleto"]["titular"]  # datos de §6.1 del núcleo (C15)
    assert v["diferencias"] == []


def test_por_codigo_antes_del_sello_es_valido_y_sellando(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    v = cliente.get(f"/verificador/{e.boletos[0].codigo_verificacion}/sello").json()
    assert v["resultado"] == "valido_sellando" and v["sello_publico"]["estado"] == "pendiente"


def test_codigo_que_no_existe(cliente: TestClient) -> None:
    r = cliente.get("/verificador/CLV-0000-ZZZZ/sello")
    assert r.status_code == 404


def test_por_qr_coincide_y_no_coincide(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[0]
    sello = cliente.get(f"/boletos/{b.id}/sello", headers=e.h("comprador")).json()
    h = sello["sello"]["huella"]
    assert h in sello["qr"]
    v = cliente.get(f"/verificador/{b.codigo_verificacion}/sello", params={"huella": h}).json()
    assert v["resultado"] in ("valido_sellando", "valido_sellado") and v["comprobado_con"] == "qr"
    falsa = "f" * 64
    v = cliente.get(f"/verificador/{b.codigo_verificacion}/sello", params={"huella": falsa}).json()
    assert v["resultado"] == "no_coincide" and v["diferencias"][0]["clave"] == "huella_qr"


def test_por_pdf_igual(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[2]
    archivo = cliente.get(f"/boletos/{b.id}/comprobante.pdf", headers=e.h("comprador"))
    assert archivo.status_code == 200 and archivo.content.startswith(b"%PDF")
    h = db.scalar(select(Huella).where(Huella.boleto_id == b.id))
    assert h.hash_pdf == comun.sha256_hex(archivo.content)  # determinista: hash_pdf de §15.2.11
    r = cliente.post("/verificador/pdf", files={"archivo": ("boleto-0427.pdf", archivo.content, "application/pdf")})
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["resultado"] in ("valido_sellando", "valido_sellado") and v["archivo"]["guardado"] is False
    assert v["archivo"]["nombre"] == "boleto-0427.pdf"
    # También con el PDF crudo en el cuerpo.
    r = cliente.post("/verificador/pdf", content=archivo.content, headers={"content-type": "application/pdf"})
    assert r.status_code == 200 and r.json()["huellas"]["coinciden"] is True


def test_por_pdf_alterado_muestra_que_cambio_y_se_puede_reportar(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[2]
    original = cliente.get(f"/boletos/{b.id}/comprobante.pdf", headers=e.h("comprador")).content
    leido = pdf.leer(original)
    assert leido is not None
    contenido = {**leido["contenido"], "numero": "0472"}
    visible = {**leido["visible"], "numero": "0472", "titular": "Carlos M."}
    falso = pdf.generar(["Boleto Clover", "Numero: 0472"], contenido, visible, "trn-1")
    v = cliente.post("/verificador/pdf", files={"archivo": ("boleto-0472.pdf", falso, "application/pdf")}).json()
    assert v["resultado"] == "no_coincide" and v["titulo"] == "Este boleto no coincide"
    cambios = {d["clave"]: (d["en_archivo"], d["sellado"]) for d in v["diferencias"]}
    assert cambios["numero"][0] == "0472" and cambios["numero"][1] in ("427", "0427")
    assert cambios["titular"] == ("Carlos M.", "Laura R.") or cambios["titular"][0] == "Carlos M."
    assert v["huellas"]["calculada_ahora"] != v["huellas"]["sellada"]
    assert v["boleto_real"]["numero"] == "427"
    r = cliente.post(
        "/verificador/reportes",
        json={"codigo": b.codigo_verificacion, "hash_archivo": v["archivo"]["hash"], "diferencias": v["diferencias"]},
    )
    assert r.status_code == 201
    assert db.scalar(select(func.count()).select_from(ReporteArchivo)) == 1
    assert db.scalar(
        select(func.count())
        .select_from(EventoAuditoria)
        .where(EventoAuditoria.accion == "transparencia.archivo_reportado")
    )


def test_pdf_con_un_byte_cambiado_no_coincide(db: Session, cliente: TestClient) -> None:
    """Si alguien cambia el texto visible sin tocar los datos de verificación, el hash del archivo lo delata."""
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[2]
    original = cliente.get(f"/boletos/{b.id}/comprobante.pdf", headers=e.h("comprador")).content
    alterado = original.replace(b"Laura R.", b"Lauro R.")
    v = cliente.post("/verificador/pdf", content=alterado, headers={"content-type": "application/pdf"}).json()
    assert v["resultado"] == "no_coincide" and v["diferencias"][0]["clave"] == "archivo"


def test_archivo_que_no_es_boleto(cliente: TestClient) -> None:
    r = cliente.post("/verificador/pdf", content=b"%PDF-1.4 hola", headers={"content-type": "application/pdf"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_NO_ES_BOLETO"


def test_datos_publicos_de_la_huella_dan_la_huella(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[0]
    crudo = cliente.get(f"/verificador/{b.codigo_verificacion}/datos.json")
    assert crudo.status_code == 200
    v = cliente.get(f"/verificador/{b.codigo_verificacion}/sello").json()
    assert comun.sha256_hex(crudo.content) == v["huellas"]["sellada"]
    assert b"Laura" not in crudo.content
    # En ensayo no hay .ots: lo dice.
    assert cliente.get(f"/verificador/{b.codigo_verificacion}/prueba.ots").status_code == 404
