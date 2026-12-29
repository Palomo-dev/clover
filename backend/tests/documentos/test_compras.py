"""Lo de quien compra: comprobantes, boletos, devolución, premio y reclamos. Solo sus propias cosas."""

import io
import re

from PIL import Image, ImageDraw
from sqlalchemy import select

from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega.modelos import Acta
from tests.dinero_entrega import ayudas as dinero
from tests.documentos.ayudas import OTRO_BOLETO, baja, falla, hasta_transferir, leer, lista, todo_lo_disponible
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario
from tests.soporte_control.ayudas import RECLAMO, comprador, equipo


def _compra(cliente, db, numeros, **k):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, **k)
    laura = dinero.Persona(*crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    return rifa, laura, dinero.comprar(cliente, db, rifa, laura, numeros)


def test_comprobante_y_boletos_de_una_compra(cliente, db, textos):
    _, laura, pago = _compra(cliente, db, [7, 52, 427])
    docs = lista(cliente, f"/pagos/{pago.referencia}/documentos", laura.h)
    assert set(docs) == {"comprobante_compra", "boletos"} and all(d["disponible"] for d in docs.values())
    todo_lo_disponible(cliente, docs, laura.h)

    leer(textos)
    baja(cliente, docs["comprobante_compra"]["ruta"], laura.h)
    t = leer(textos)
    assert "$ 240.000" in t and "Laura Restrepo" in t and "Tarjeta" in t and pago.referencia in t
    assert "•••• 4821" in t and "1000004821" not in t, "El documento sale terminado en…"
    assert "0007" in t and "0052" in t and "0427" in t
    assert "ensayo" not in t.lower()

    datos = baja(cliente, docs["boletos"]["ruta"], laura.h)
    t = leer(textos)
    assert datos.count(b"/Type /Page\n") == 3 or t.count("Boleto digital a tu nombre") == 3
    assert "ensayo" not in t.lower()
    # La autorización la dio el operador simulado: el papel no se presenta como autorizado de verdad.
    assert re.search(r"Res\. 0000 de 2026[^()]*\(de muestra, sin validez\)", t)
    for b in db.scalars(select(Boleto).where(Boleto.pago_id == pago.id)):
        assert b.codigo_verificacion.removeprefix("ENSAYO-") in t


def test_la_compra_de_otra_persona_no_existe(cliente, db):
    _, laura, pago = _compra(cliente, db, [7])
    _, otro = crear_usuario(db, nombres="Carlos")
    for ruta in ("documentos", "comprobante.pdf", "boletos.pdf", "devolucion.pdf"):
        falla(cliente, f"/pagos/{pago.referencia}/{ruta}", 404, "PAGO_NO_ENCONTRADO", cabeceras(otro))
        assert cliente.get(f"/pagos/{pago.referencia}/{ruta}").status_code == 401
    falla(cliente, f"/pagos/{pago.referencia}/devolucion.pdf", 404, "DEVOLUCION_NO_HECHA", laura.h)
    falla(cliente, "/pagos/PG-NO-EXISTE/documentos", 404, "PAGO_NO_ENCONTRADO", laura.h)


def test_pago_rechazado_no_tiene_boletos(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura = dinero.Persona(*crear_usuario(db))
    pago = dinero.comprar(cliente, db, rifa, laura, [7], resultado="rechazado")
    docs = lista(cliente, f"/pagos/{pago.referencia}/documentos", laura.h)
    assert not any(d["disponible"] for d in docs.values())
    todo_lo_disponible(cliente, docs, laura.h)


def test_la_rifa_verificada_nunca_dice_autorizada(cliente, db, textos):
    rifa, laura, pago = _compra(cliente, db, [7], nivel="verificada")
    leer(textos)
    for ruta, h in (
        (f"/pagos/{pago.referencia}/comprobante.pdf", laura.h),
        (f"/pagos/{pago.referencia}/boletos.pdf", laura.h),
        (f"/rifas/{rifa.codigo}/reglamento.pdf", None),
    ):
        baja(cliente, ruta, h)
        t = leer(textos)
        assert "Verificada por Clover" in t and "no tiene todavía autorización" in t, ruta
        assert "autorizada" not in t.lower() and "Res. " not in t and "5 garantías" not in t, ruta


def test_devolucion_de_una_rifa_que_no_siguio(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=3)
    rifa = esc.rifa
    rifa.parametros_congelados = {**rifa.parametros_congelados, "regla_ganador_no_vendido": "devolver_a_compradores"}
    db.commit()
    dinero.sortear(cliente, db, esc, numero="5888")
    codigo = cliente.get("/admin/finanzas/devoluciones", headers=esc.eq.camila.h).json()["items"][0]["id"]
    ruta = f"/pagos/{esc.pago.referencia}/devolucion.pdf"
    falla(cliente, ruta, 404, "DEVOLUCION_NO_HECHA", esc.laura.h)  # pedida no es hecha
    for quien in (esc.eq.camila, esc.eq.sofia):
        r = cliente.post(f"/admin/finanzas/devoluciones/{codigo}/aprobacion", headers=quien.h, json={})
        assert r.status_code == 200, r.text
    cliente.post(
        f"/ensayo/pasarela/devoluciones/{codigo}/resultado", headers=esc.eq.camila.h, json={"resultado": "hecha"}
    )
    db.expire_all()
    docs = lista(cliente, f"/pagos/{esc.pago.referencia}/documentos", esc.laura.h)
    assert docs["comprobante_devolucion"]["disponible"]
    leer(textos)
    baja(cliente, ruta, esc.laura.h)
    t = leer(textos)
    assert codigo in t and "$ 80.000" in t and "0427" in t and "Anulado" in t and "Tarjeta" in t


def _foto(color: str) -> bytes:
    b = io.BytesIO()
    img = Image.new("RGB", (900, 600), color)
    ImageDraw.Draw(img).ellipse((250, 100, 650, 500), fill="white")
    img.save(b, "JPEG")
    return b.getvalue()


def _firma() -> bytes:
    b = io.BytesIO()
    img = Image.new("RGBA", (600, 200), (0, 0, 0, 0))
    ImageDraw.Draw(img).line([(20, 150), (120, 40), (200, 160), (320, 60), (560, 130)], fill="black", width=8)
    img.save(b, "PNG")
    return b.getvalue()


def _subir(cliente, h, nombre, contenido, tipo, proposito):
    r = cliente.post(
        "/archivos", headers=h, files={"archivo": (nombre, contenido, tipo)}, data={"proposito": proposito}
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def test_acta_y_declaracion_del_premio(cliente, db, textos, monkeypatch, tmp_path):
    monkeypatch.setattr("app.modulos.archivos.almacen.CARPETA_ALMACEN", tmp_path)
    esc = dinero.escenario(cliente, db, vendidos_extra=5)
    dinero.sortear(cliente, db, esc)
    boleto = dinero.boleto_ganador(cliente, esc)
    docs = lista(cliente, f"/premios/{boleto}/documentos", esc.laura.h)
    assert set(docs) == {"acta_entrega", "declaracion"} and not docs["acta_entrega"]["disponible"]
    falla(cliente, f"/premios/{boleto}/acta.pdf", 404, "ACTA_NO_REGISTRADA", esc.laura.h)
    # La declaración se firma antes de recibir: se puede bajar ya, con la fecha, el lugar y el serial en blanco.
    assert docs["declaracion"]["disponible"]
    leer(textos)
    baja(cliente, f"/premios/{boleto}/declaracion.pdf", esc.laura.h)
    t = leer(textos)
    assert "Laura Restrepo" in t and "serial ____" in t and "El ______ de" in t and "None" not in t

    dinero.hasta_acta(cliente, db, esc)
    acta = db.scalar(select(Acta).where(Acta.vigente.is_(True)))
    # Con referencias que no son archivos de verdad, el acta sale igual, sin cuadros vacíos.
    leer(textos)
    baja(cliente, f"/premios/{boleto}/acta.pdf", esc.laura.h)
    t = leer(textos)
    assert acta.numero in t and "Laura Restrepo" in t and "Andrés Gómez" in t and "ME1RH0123" in t
    assert "Fotos de la entrega" not in t

    acta.foto_premio_ref = _subir(cliente, esc.rifador.h, "moto.jpg", _foto("#0a7"), "image/jpeg", "foto_entrega")
    acta.foto_con_ganador_ref = _subir(cliente, esc.rifador.h, "l.jpg", _foto("#a40"), "image/jpeg", "foto_entrega")
    acta.firma_recibe_ref = _subir(cliente, esc.rifador.h, "f.png", _firma(), "image/png", "foto_entrega")
    acta.firma_entrega_ref = _subir(cliente, esc.rifador.h, "g.png", _firma(), "image/png", "foto_entrega")
    db.commit()
    docs = lista(cliente, f"/premios/{boleto}/documentos", esc.laura.h)
    todo_lo_disponible(cliente, docs, esc.laura.h)
    leer(textos)
    baja(cliente, f"/premios/{boleto}/acta.pdf", esc.laura.h)
    t = leer(textos)
    assert "Fotos de la entrega" in t and "La entrega" in t
    acta.autoriza_fotos = False
    db.commit()
    baja(cliente, f"/premios/{boleto}/acta.pdf", esc.laura.h)
    t = leer(textos)
    assert "El premio" in t and "La entrega" not in t, "Sin permiso no sale la foto de la persona"

    baja(cliente, f"/premios/{boleto}/declaracion.pdf", esc.laura.h)
    t = leer(textos)
    assert "1000004821" in t and acta.numero.replace("AE", "DJ") in t and "$ 32.000.000" in t

    _, otro = crear_usuario(db)
    for ruta in ("documentos", "acta.pdf", "declaracion.pdf"):
        falla(cliente, f"/premios/{boleto}/{ruta}", 404, "PREMIO_NO_ENCONTRADO", cabeceras(otro))
        falla(cliente, f"/premios/{OTRO_BOLETO}/{ruta}", 404, "PREMIO_NO_ENCONTRADO", esc.laura.h)


def test_respuesta_a_un_reclamo(cliente, db, textos):
    _, h = comprador(db)
    _, hop = equipo(db, "operaciones")
    numero = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h).json()["numero"]
    ruta = f"/cuenta/reclamos/{numero}/respuesta.pdf"
    falla(cliente, ruta, 404, "RECLAMO_SIN_RESPUESTA", h)
    from app.modulos.soporte_control.modelos import SopCaso

    codigo = db.scalar(select(SopCaso.codigo).where(SopCaso.numero_publico == numero))
    respuesta = (
        "Revisamos tu pago y <b>sí</b> entró & quedó por devolver.\n\nTe lo devolvemos esta semana al mismo medio."
    )
    r = cliente.post(
        f"/admin/casos/{codigo}/resolucion", json={"resultado": "accion_tomada", "respuesta": respuesta}, headers=hop
    )
    assert r.status_code == 200, r.text
    leer(textos)
    baja(cliente, ruta, h)
    t = leer(textos)
    assert numero in t and "Hola, Laura" in t and "Te lo devolvemos esta semana" in t
    assert "/b" in t, "Lo que alguien escribe no se toma como formato"
    _, otro = comprador(db, "Carlos")
    falla(cliente, ruta, 404, "CASO_NO_ENCONTRADO", otro)


def test_mis_autorizaciones(cliente, db, textos):
    u, h = comprador(db, documento="1000004821")
    u.terminos_aceptados_en = u.datos_autorizados_en = None
    u.mayor_de_edad_declarado_en = None
    db.commit()
    falla(cliente, "/cuenta/autorizaciones.pdf", 404, "SIN_AUTORIZACIONES", h)
    from app.core import reloj

    u.terminos_aceptados_en = u.datos_autorizados_en = u.mayor_de_edad_declarado_en = reloj.ahora()
    db.commit()
    leer(textos)
    baja(cliente, "/cuenta/autorizaciones.pdf", h)
    t = leer(textos)
    assert "Política de tratamiento de datos" in t and "1000004821" not in t
    assert cliente.get("/cuenta/autorizaciones.pdf").status_code == 401


def test_el_acta_del_resultado_no_dice_quien_gano(cliente, db, textos):
    esc = hasta_transferir(cliente, db)
    ruta = f"/rifas/{esc.rifa.codigo}/acta-resultado.pdf"
    leer(textos)
    baja(cliente, ruta)
    t = leer(textos)
    assert "5427" in "".join(t.split()) or "0427" in t
    assert "Resultado confirmado" in t and "Fuente 1" in t and "Laura" not in t
    baja(cliente, ruta, esc.rifador.h)
    assert "Laura" not in leer(textos)
    baja(cliente, ruta, esc.laura.h)
    t = leer(textos)
    assert "Es de Laura R." in t and "Laura Restrepo" not in t
    falla(cliente, f"{ruta}?intento=2", 404, "RESULTADO_SIN_CONFIRMAR")
