"""Documentos con la marca: que salgan todos, que se dejen comprobar y que digan lo que deben decir."""

import base64
import csv
import io
import json
import re
import zipfile
from dataclasses import replace
from datetime import date, datetime
from typing import Any

import pytest
from openpyxl import load_workbook

from app.documentos import archivos, ejemplos, personas, rifadores
from app.documentos.archivos import Campo
from app.documentos.datos import Premio
from app.documentos.piezas import Columna, Tabla, partir
from app.documentos.plantilla import Documento, web
from app.modulos.transparencia import pdf as lector
from app.modulos.transparencia.comun import canonico

PDF = ejemplos.documentos()


@pytest.fixture(scope="module")
def hechos() -> dict[str, bytes]:
    return {n: f() for n, f in PDF.items()}


def _paginas(datos: bytes) -> int:
    return len(re.findall(rb"/Type /Page\b(?!s)", datos))


@pytest.fixture
def textos(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Todo lo que se escribe en la hoja (las fuentes van recortadas y el PDF no se deja leer como texto)."""
    from reportlab.pdfgen.canvas import Canvas
    from reportlab.pdfgen.textobject import PDFTextObject

    salida: list[str] = []
    for clase, metodo in ((PDFTextObject, "_formatText"),):
        original = getattr(clase, metodo)

        def espia(yo: Any, texto: Any, *a: Any, _o: Any = original, **k: Any) -> Any:
            salida.append(texto if isinstance(texto, str) else str(texto))
            return _o(yo, texto, *a, **k)

        monkeypatch.setattr(clase, metodo, espia)
    assert Canvas
    return salida


def test_lo_real_no_dice_ejemplo(textos: list[str]) -> None:
    personas.boleto(ejemplos.MOTO, ejemplos.B1)
    assert "Datos de ejemplo" not in _junto(textos)


def _junto(textos: list[str]) -> str:
    return re.sub(r"\s+", " ", " ".join(textos).replace("\u00a0", " "))


@pytest.mark.parametrize("cual", list(PDF))
def test_sale_y_es_igual_cada_vez(cual: str, hechos: dict[str, bytes]) -> None:
    assert hechos[cual].startswith(b"%PDF-")
    assert _paginas(hechos[cual]) >= 1
    assert PDF[cual]() == hechos[cual], "Con los mismos datos deben salir los mismos bytes"


@pytest.mark.parametrize("cual", list(PDF))
def test_nombre_de_archivo(cual: str) -> None:
    assert re.fullmatch(r"clover-[a-z0-9]+(-[a-z0-9]+)*\.pdf", cual)


def test_el_verificador_lee_el_boleto() -> None:
    contenido, visible = {"rifa": "RF-00142", "numero": 427, "titular": "ñandú"}, {"numero": "0427"}
    oculto = {
        "CloverContenido": base64.b64encode(canonico(contenido)).decode(),
        "CloverVisible": base64.b64encode(canonico(visible)).decode(),
        "CloverVersion": "v1",
    }
    datos = personas.boleto(ejemplos.MOTO, ejemplos.B1, oculto=oculto)
    leido = lector.leer(datos)
    assert leido == {"contenido": contenido, "visible": visible, "version": "v1"}


@pytest.mark.parametrize("rifa,boleto", [(ejemplos.MOTO, ejemplos.B1), (ejemplos.COMBO, ejemplos.B4)])
def test_verificada_no_promete_autorizacion(textos: list[str], rifa: Any, boleto: Any) -> None:
    personas.boleto(rifa, boleto)
    rifadores.reglamento(rifa, date(2026, 12, 1))
    rifadores.afiche(rifa)
    t = _junto(textos).replace(web(), "")
    assert "Verificada por Clover" in t
    assert "no tiene todavía autorización de operador" in t
    for prohibida in ("legal", "autorizada", "oficial", "Coljuegos", "5 garantías", "ensayo", "Ensayo"):
        assert not re.search(rf"\b{prohibida}\b", t), prohibida


def test_autorizada_lleva_su_numero(textos: list[str]) -> None:
    personas.boleto(ejemplos.TRACER, ejemplos.B3)
    t = _junto(textos)
    assert "5 garantías" in t and "Res. 0000 de 2026" in t and "Verificada por Clover" not in t


def test_boleto_lleva_lo_que_pide_la_norma(textos: list[str]) -> None:
    personas.boleto(ejemplos.MOTO, ejemplos.B1)
    t = _junto(textos)
    for dato in (
        "23/12/2026 · 12:38:14", "0427", "CLV-0427-7KQ2", "$ 80.000", "15/01/2027 · 23:00", "Lotería de Medellín",
        "15/01/2028", "$ 32.000.000", "Motos del Valle S.A.S.", "900.000.000-0", "Calle 00 # 00-00, Cali", "Andrés Gómez",  # noqa: E501
        "Nequi", "Medellín (05001)", "Pagado", "no es al portador",
    ):  # fmt: skip
        assert dato in t, dato


def test_el_reporte_del_rifador_no_trae_documentos(textos: list[str]) -> None:
    PDF["clover-reporte-previo-r-00142-0114.pdf"]()
    assert "C.C." not in _junto(textos)


def test_el_respaldo_dice_que_no_es_seguro(textos: list[str]) -> None:
    personas.respaldo(ejemplos.MOTO, date(2026, 11, 20))
    assert "No es un seguro ni una póliza" in _junto(textos)


def test_el_boleto_no_cambia_al_sellarse() -> None:
    """El verificador compara la huella del archivo: el PDF de hoy debe ser igual al que se baje mañana, ya sellado."""
    antes = replace(ejemplos.B1, sellado=None, bloque=None)
    assert personas.boleto(ejemplos.MOTO, antes) == personas.boleto(ejemplos.MOTO, ejemplos.B1)


def test_combo_lista_cada_premio(textos: list[str]) -> None:
    personas.boleto(ejemplos.COMBO, ejemplos.B4)
    t = _junto(textos)
    assert all(p.nombre in t for p in ejemplos.COMBO.premios) and "$ 60.000.000" in t


def test_aguanta_nombres_largos_y_muchos_premios() -> None:
    r = replace(
        ejemplos.MOTO, nombre="Camioneta Toyota Land Cruiser Prado blindada " * 3,
        rifador="Comercializadora y distribuidora de vehículos del suroccidente colombiano S.A.S.",
        premios=[Premio(f"Premio {i} con un nombre bastante largo", 1_000_000, "Detalle " * 12) for i in range(8)],
    )  # fmt: skip
    b = replace(ejemplos.B1, titular="María Fernanda de los Ángeles Restrepo Echavarría de la Torre")
    for datos in (personas.boleto(r, b), rifadores.reglamento(r, date(2026, 12, 1)), rifadores.afiche(r)):
        assert datos.startswith(b"%PDF-")


def test_tabla_vacia_y_larga() -> None:
    vacio = Documento("Reporte", "EX-1")
    vacio.poner(Tabla([Columna("Rifa"), Columna("Valor", 1, "d")], []))
    assert _paginas(vacio.bytes()) == 1
    largo = Documento("Reporte", "EX-2")
    largo.poner(Tabla([Columna("Rifa"), Columna("Valor", 1, "d")], [[f"RF-{i:05d}", "$ 1"] for i in range(400)]))
    assert _paginas(largo.bytes()) > 5


def test_partir_no_se_come_letras() -> None:
    t = "una frase con unahuellalarguisimaquenocabeenlacelda y final"
    assert "".join(partir(t, "Helvetica", 9, 60)).replace(" ", "") == t.replace(" ", "")


CAMPOS = [Campo("codigo", "Código"), Campo("valor", "Valor", "pesos"), Campo("cuando", "Cuándo", "hora")]
FILAS: list[dict[str, Any]] = [
    {"codigo": "0427", "valor": 80_000, "cuando": datetime(2026, 12, 23, 12, 38, tzinfo=ejemplos.ZONA_NEGOCIO)},
    {"codigo": "=1+1", "valor": 0, "cuando": None},
]


def test_csv_limpio_y_seguro() -> None:
    crudo = archivos.a_csv(CAMPOS, FILAS)
    assert crudo.startswith(b"\xef\xbb\xbf")
    filas = list(csv.reader(io.StringIO(crudo.decode("utf-8-sig"))))
    assert filas[0] == ["codigo", "valor", "cuando"]
    assert filas[1] == ["0427", "80000", "2026-12-23T12:38:00-05:00"]
    assert not filas[2][0].startswith("="), "Una celda no puede abrirse como fórmula"


def test_excel_guarda_numeros_de_verdad() -> None:
    crudo = archivos.a_excel("Ventas", CAMPOS, FILAS, acerca=[("Exportado por", "finanzas.02")], totales=["valor"])
    libro = load_workbook(io.BytesIO(crudo))
    assert libro.sheetnames[-1] == "Acerca de"
    celdas = [c for fila in libro.worksheets[0].iter_rows() for c in fila if c.value is not None]
    assert any(c.value == 80_000 for c in celdas) and any(c.value == "0427" for c in celdas)
    assert all(c.data_type != "f" for c in celdas if str(c.value).endswith("1+1"))


def test_la_huella_cambia_con_un_solo_dato() -> None:
    otra = [{**FILAS[0], "valor": 80_001}, FILAS[1]]
    assert archivos.huella_datos(CAMPOS, FILAS) != archivos.huella_datos(CAMPOS, otra)


def test_paquete_con_huellas(hechos: dict[str, bytes]) -> None:
    import hashlib

    for nombre, datos in ejemplos.paquetes(hechos).items():
        if nombre.endswith(".json"):
            assert json.loads(datos)["version"] == 1
            continue
        with zipfile.ZipFile(io.BytesIO(datos)) as z:
            assert "LEEME.txt" in z.namelist()
            for linea in z.read("huellas.txt").decode().splitlines():
                huella, archivo = linea.split(maxsplit=1)
                assert hashlib.sha256(z.read(archivo.lstrip("*"))).hexdigest() == huella
