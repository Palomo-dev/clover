"""El número del premio en la foto de su caja, su placa o la pantalla. Todo dibujado aquí, con números inventados."""

import io

import numpy as np
import pytest
import zxingcpp
from PIL import Image, ImageDraw, ImageFilter

from app.modulos.identidad import papel, serial
from app.modulos.rifas.modelos import EvidenciaRifa
from tests.fabricas import cabeceras, crear_rifa, crear_rifador
from tests.identidad import papeles as f
from tests.identidad.fabrica import letra

UNO, DOS = "356938035643809", "490154203237518"  # los de ejemplo de la norma, con su cifra de control
VIN = "9FKRH0710T2000123"


def _foto(
    renglones: list[str | tuple[str, str]], giro: float = 0, fondo=(246, 246, 244), borrosa: float = 0.6
) -> bytes:
    """Cada renglón es un texto o (texto, código de barras que va debajo)."""
    hoja = Image.new("RGB", (1300, 180 + 190 * len(renglones)), fondo)
    lapiz, y = ImageDraw.Draw(hoja), 70
    for r in renglones:
        dicho, barra = r if isinstance(r, tuple) else (r, None)
        lapiz.text((90, y), dicho, font=letra(44), fill=(28, 28, 30))
        y += 70
        if barra:
            dibujo = zxingcpp.create_barcode(barra, zxingcpp.BarcodeFormat.Code128)
            hoja.paste(Image.fromarray(np.array(zxingcpp.write_barcode_to_image(dibujo, scale=3))), (90, y))
            y += 110
    mesa = Image.new("RGB", (hoja.width + 300, hoja.height + 300), (104, 88, 72))
    mesa.paste(hoja, (150, 150))
    mesa = mesa.rotate(giro, fillcolor=(104, 88, 72), resample=Image.Resampling.BICUBIC)
    mesa = mesa.filter(ImageFilter.GaussianBlur(borrosa))
    salida = io.BytesIO()
    mesa.save(salida, "JPEG", quality=88)
    return salida.getvalue()


@pytest.mark.parametrize("giro", [0, 4])
def test_imei_de_la_caja(giro: float) -> None:
    caja = [("IMEI1: " + UNO, UNO), ("IMEI2: " + DOS, DOS), ("EAN", "7701234567897")]
    d = serial.leer(_foto(caja, giro), "imei")
    assert (d.serial, d.otro) == (UNO, DOS)


def test_imei_de_la_pantalla_con_espacios() -> None:
    d = serial.leer(
        _foto(["Número de serie  F2LZK0XN14Q", "IMEI  35 693803 564380 9", "EID  8904 9032 0050 0888"]), "imei"
    )
    assert d.serial == UNO and d.otro is None


def test_un_imei_que_no_cumple_su_cifra_de_control_no_se_usa() -> None:
    assert serial.leer(_foto(["IMEI: " + UNO[:-1] + "3"]), "imei").serial is None


def test_chasis_y_motor_de_la_placa() -> None:
    d = serial.leer(_foto([f"CHASIS: {VIN}", "MOTOR: 157FMI-2A44821"], giro=2), "vin")
    assert d.serial == VIN and d.motor == "157FMI-2A44821"


def test_serie_con_su_codigo_de_barras() -> None:
    assert (
        serial.leer(
            _foto([("MODEL: UN55AU7000", "UN55AU7000"), ("S/N: 0BXJ3CNT700412", "0BXJ3CNT700412")]), "serial"
        ).serial
        == "0BXJ3CNT700412"
    )


def test_si_las_letras_salen_borrosas_manda_el_codigo_de_barras() -> None:
    renglones = [("MODEL: UN55AU7000", 98), ("SN NHHD8412", 72)]
    assert serial._con_rotulo(renglones, ["UN55AU7000", "0BXJ3CNT700412"]) == "0BXJ3CNT700412"
    assert serial._con_rotulo(renglones, []) is None
    assert serial._con_rotulo(renglones, ["0BXJ3CNT700412", "0BXJ3CNT700999"]) is None


def test_con_dos_chasis_o_sin_numero_no_adivina() -> None:
    assert serial.leer(_foto([VIN, "9FKRH0710T2000999"]), "vin").serial is None
    assert serial.leer(_foto(["TELEVISOR 55 PULGADAS", "HECHO EN MEXICO"]), "serial").serial is None


def test_el_uno_del_rotulo_no_es_parte_del_numero() -> None:
    assert serial._imeis([(f"IMEI1{UNO}", 99)], []) == [UNO]
    assert serial._imeis([(f"IMEI 1 {UNO}", 99), (f"IMEI 2 {DOS}", 99)], []) == [UNO, DOS]
    assert serial._imeis([(f"IMEI 2 {DOS}", 99)], [DOS, UNO]) == [UNO, DOS]


# ---- En la rifa ------------------------------------------------------------------------------------------------------


@pytest.fixture
def armada(cliente, db, de_verdad):
    papel.olvidar()
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    return rifa, cabeceras(token)


def _subir(cliente, h, contenido: bytes, nombre: str, tipo: str) -> str:
    r = cliente.post(
        "/archivos", headers=h, data={"proposito": "evidencia"}, files={"archivo": (nombre, contenido, tipo)}
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def test_se_compara_con_la_factura_y_no_guarda_nada(cliente, db, armada) -> None:
    rifa, h = armada
    antes = db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id).count()
    foto = _subir(cliente, h, _foto([f"VIN {VIN}"]), "chasis.jpg", "image/jpeg")
    factura = _subir(cliente, h, f.factura(), "factura.pdf", "application/pdf")
    url = f"/rifador/rifas/{rifa.codigo}/serial/lectura"
    r = cliente.post(url, headers=h, json={"archivo_ref": foto, "factura_ref": factura})
    assert r.status_code == 200, r.text
    assert r.json()["lectura"] == {"serial": VIN, "motor": None, "en_factura": "coincide"}
    otra = _subir(cliente, h, _foto(["VIN 9FKRH0710T2099999"]), "chasis.jpg", "image/jpeg")
    r = cliente.post(url, headers=h, json={"archivo_ref": otra, "factura_ref": factura}).json()["lectura"]
    assert r["serial"] == "9FKRH0710T2099999" and r["en_factura"] == "no_coincide"
    assert cliente.post(url, headers=h, json={"archivo_ref": foto}).json()["lectura"]["en_factura"] is None
    db.expire_all()
    assert db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id).count() == antes


def test_la_foto_de_otra_persona_no_se_lee(cliente, db, armada) -> None:
    rifa, h = armada
    _, ajeno = crear_rifador(db)
    foto = _subir(cliente, cabeceras(ajeno), _foto([f"VIN {VIN}"]), "chasis.jpg", "image/jpeg")
    url = f"/rifador/rifas/{rifa.codigo}/serial/lectura"
    assert cliente.post(url, headers=h, json={"archivo_ref": foto}).status_code == 422
    assert cliente.post(url, headers=cabeceras(ajeno), json={"archivo_ref": foto}).status_code == 404


def test_sin_lector_nadie_dice_que_coincide(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    r = cliente.post(
        f"/rifador/rifas/{rifa.codigo}/serial/lectura", headers=cabeceras(token), json={"archivo_ref": "s.jpg"}
    )
    assert r.json() == {"lectura": None}
