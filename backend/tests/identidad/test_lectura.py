"""El lector con «fotos» de cédulas inventadas: lo que sirve se lee bien y lo que no, se rechaza con su motivo."""

import io
from collections.abc import Callable
from datetime import date
from functools import lru_cache

import pytest
from PIL import Image, ImageDraw, ImageOps

from app.core.errores import ErrorClover
from app.modulos.identidad import lectura
from tests.identidad import fabrica as f

HOY = date(2026, 12, 28)
P = f.Persona()
CHICA = {"ancho": 1500, "alto": 2000}  # el tamaño con que las apps mandan la foto


@lru_cache(maxsize=12)
def _foto(cual: str) -> bytes:
    hacer: dict[str, Callable[[], Image.Image]] = {
        "amarilla_frente": lambda: f.amarilla_frente(P),
        "amarilla_respaldo": lambda: f.amarilla_respaldo(P),
        "digital_frente": lambda: f.digital_frente(P),
        "digital_respaldo": lambda: f.digital_respaldo(P),
    }
    return f.tomar(hacer[cual](), **CHICA)


def _papel(*renglones: str) -> bytes:
    img = Image.new("RGB", (f.ANCHO, f.ALTO), (240, 238, 232))
    for i, r in enumerate(renglones):
        ImageDraw.Draw(img).text((90, 90 + i * 100), r, (30, 30, 40), f.letra(52))
    return f.tomar(img, **CHICA)


def _girada(foto: bytes, grados: int) -> bytes:
    salida = io.BytesIO()
    Image.open(io.BytesIO(foto)).rotate(grados, expand=True).save(salida, "JPEG", quality=88)
    return salida.getvalue()


def _motivo(fotos: list[bytes]) -> tuple[str, str | None]:
    with pytest.raises(ErrorClover) as e:
        lectura.leer(fotos, HOY)
    assert e.value.codigo == "DOCUMENTO_NO_SIRVE" and e.value.estado_http == 422
    d = e.value.detalles or {}
    assert d["titulo"] and e.value.mensaje.startswith(d["titulo"])
    return d["motivo"], d["lado"]


ESPERADO = {
    "numero_documento": "1017234567",
    "primer_apellido": "RESTREPO",
    "segundo_apellido": "PEÑA",
    "segundo_nombre": "FERNANDA",
    "fecha_nacimiento": "1994-03-28",
    "genero": "femenino",
    "nacimiento_municipio": "05001",
    "expedicion_fecha": "2012-04-17",
    "expedicion_municipio": "05266",
}


@pytest.mark.parametrize(("clase", "giro"), [("amarilla", 0), ("digital", 0), ("digital", 90), ("amarilla", 180)])
def test_lee_todos_los_datos(clase: str, giro: int) -> None:
    fotos = [_foto(f"{clase}_{lado}") for lado in ("frente", "respaldo")]
    c = lectura.leer([_girada(x, giro) for x in fotos] if giro else fotos, HOY)
    assert c.clase == clase and c.documento_pb >= 8500
    leidos = {k: c.datos[k].valor for k in ESPERADO if k in c.datos}
    assert leidos == ESPERADO
    assert c.datos["primer_nombre"].valor in ("MARIA", "MARÍA")
    assert c.retrato is not None


def test_sin_poder_leer_el_codigo_de_barras_usa_el_texto() -> None:
    respaldo = f.tomar(f.amarilla_respaldo(P, con_codigo=False), **CHICA)
    c = lectura.leer([_foto("amarilla_frente"), respaldo], HOY)
    assert c.numero == P.numero and c.datos["fecha_nacimiento"].valor == "1994-03-28"
    assert c.documento_pb < 9500


def test_lo_que_no_es_una_cedula_no_pasa() -> None:
    assert _motivo([_papel("Factura de venta", "Tienda La Esquina", "Total $ 45.000")])[0] == "no_es_cedula"
    assert _motivo([f.selfie()])[0] == "no_es_cedula"
    licencia = _papel("REPUBLICA DE COLOMBIA", "LICENCIA DE CONDUCCION", "No. 1017234567", "MARIA RESTREPO")
    assert _motivo([licencia]) == ("otro_documento", "frente")


def test_lados_cambiados_o_repetidos() -> None:
    frente, respaldo = _foto("amarilla_frente"), _foto("amarilla_respaldo")
    assert _motivo([respaldo, frente]) == ("lado_equivocado", "frente")
    assert _motivo([frente, frente]) == ("lado_equivocado", "respaldo")
    assert _motivo([frente]) == ("falta_respaldo", "respaldo")


def test_los_dos_lados_tienen_que_ser_de_la_misma_cedula() -> None:
    otra = f.Persona(numero="52345678", apellidos=("TORRES", "RUIZ"), nombres=("ANA", ""), sexo="F")
    respaldo = f.tomar(f.digital_respaldo(otra), **CHICA)
    assert _motivo([_foto("digital_frente"), respaldo])[0] == "lados_distintos"


def test_fotocopia_sin_foto_y_vencida() -> None:
    copia = f.tomar(ImageOps.grayscale(f.amarilla_frente(P)).convert("RGB"), **CHICA)
    assert _motivo([copia]) == ("fotocopia", "frente")
    tapada = f.tomar(f.amarilla_frente(P, Image.new("RGB", (500, 640), (200, 190, 150))), **CHICA)
    assert _motivo([tapada]) == ("sin_foto", "frente")
    v = f.Persona(vence=date(2025, 1, 2))
    assert _motivo([f.tomar(i, **CHICA) for i in (f.digital_frente(v), f.digital_respaldo(v))])[0] == "vencida"


def test_dice_si_falta_luz_o_hay_un_reflejo() -> None:
    assert _motivo([f.tomar(f.amarilla_frente(P), luz=0.09, ruido=9, **CHICA)]) == ("oscura", "frente")
    assert _motivo([f.tomar(f.amarilla_frente(P), reflejo=0.5, **CHICA)]) == ("reflejo", "frente")


def test_un_archivo_que_no_es_foto() -> None:
    with pytest.raises(ErrorClover) as e:
        lectura.leer([b"\xff\xd8\xff\xe0 esto no es una foto"], HOY)
    assert e.value.codigo == "FOTO_NO_ABRE"
