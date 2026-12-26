"""Un reporte en PDF, Excel o CSV con los mismos datos y la misma huella.

    generar("pdf", titulo, campos, filas, codigo=…, periodo=…, quien=…, cuando=…) -> bytes

Los campos dicen el título, el tipo y el ancho de cada columna; los tres formatos salen de ahí.
"""

from collections.abc import Sequence
from datetime import date, datetime
from typing import Any

from app.core import reloj
from app.core.errores import ErrorClover
from app.documentos import archivos, autoridad
from app.documentos.archivos import Campo
from app.documentos.datos import fecha, miles, pesos
from app.documentos.piezas import Columna

TIPO = {"pdf": archivos.PDF, "xlsx": archivos.EXCEL, "csv": archivos.CSV}
FORMATOS = list(TIPO)
# Una hoja con marca tarda unos 5 ms por fila: más que esto se lee mejor en Excel, que no tiene ese tope.
MAXIMO_PDF = 2_000


def ver(campo: Campo, v: Any) -> str:
    """Cómo se lee un valor en el PDF."""
    if v is None or v == "":
        return "—"
    if campo.tipo == "pesos":
        return pesos(int(v))
    if isinstance(v, datetime):
        t = v.astimezone(reloj.ZONA_NEGOCIO) if v.tzinfo else v
        return fecha(v) if campo.tipo == "fecha" else t.strftime("%d/%m/%Y\u00a0%H:%M")
    if isinstance(v, date):
        return fecha(v)
    if isinstance(v, str) and len(v) == 64 and " " not in v:
        return f"{v[:32]} {v[32:]}"  # una huella completa, en dos renglones
    return miles(v) if isinstance(v, int) and not isinstance(v, bool) else str(v)


def _filas_de_total(campos: Sequence[Campo], filas: Sequence[dict[str, Any]]) -> tuple[list[str], list[str] | None]:
    claves = [k.clave for k in campos if k.tipo == "pesos"]
    if not claves or not filas:
        return claves, None
    return claves, [
        "Total" if i == 0 else pesos(sum(int(f.get(k.clave) or 0) for f in filas)) if k.clave in claves else " "
        for i, k in enumerate(campos)
    ]


def generar(
    formato: str,
    titulo: str,
    campos: Sequence[Campo],
    filas: Sequence[dict[str, Any]],
    *,
    codigo: str,
    periodo: str,
    quien: str,
    cuando: datetime,
    filtros: str | None = None,
    nota: str | None = None,
    resumen: Sequence[tuple[str, str]] = (),
) -> bytes:
    if formato == "csv":
        return archivos.a_csv(campos, filas)
    claves, total = _filas_de_total(campos, filas)
    if formato == "xlsx":
        acerca = [("Período", periodo), ("Exportado por", quien), ("Cuándo", ver(Campo("", "", "hora"), cuando))]
        if filtros:
            acerca.append(("Filtros", filtros))
        if nota:
            acerca.append(("Nota", nota))
        return archivos.a_excel(
            titulo, campos, filas, subtitulo=periodo, acerca=[*acerca, *resumen, ("Código", codigo)], totales=claves
        )
    if formato != "pdf":
        raise ErrorClover("FORMATO_INVALIDO", "El formato es PDF, Excel o CSV.", 422, detalles={"opciones": FORMATOS})
    if len(filas) > MAXIMO_PDF:
        raise ErrorClover(
            "PDF_MUY_LARGO",
            f"Son {miles(len(filas))} registros y en PDF caben {miles(MAXIMO_PDF)}. Expórtalo en Excel o acota las fechas.",
            422,
            detalles={"total": len(filas), "maximo": MAXIMO_PDF},
        )
    return autoridad.reporte(
        titulo,
        codigo=codigo,
        periodo=periodo,
        filtros=filtros,
        columnas=[
            Columna(k.titulo, k.ancho, "d" if k.tipo in ("pesos", "numero") else "i", i == 0)
            for i, k in enumerate(campos)
        ],
        filas=[[ver(k, f.get(k.clave)) for k in campos] for f in filas],
        exportado_por=quien,
        cuando=cuando,
        huella=archivos.huella_datos(campos, filas),
        total=total,
        nota=nota,
        resumen=resumen,
    )
