"""Exportaciones de fiscalización (A12) y PDF de la bitácora (A10/A12).

Cada archivo lleva marca de agua (usuario, fecha y hora), la huella SHA-256 de sus datos en el pie, y deja:
- una fila en `sop_exportaciones` con la huella SHA-256 del archivo entregado, y
- un evento en la bitácora («fiscalizacion.exportacion»; la bitácora en PDF deja además «bitacora.exportada»).

    exportar(db, actor, reporte, formato, desde, hasta, filtros, rifa_codigo) -> Archivo   # hace commit
    exportar_bitacora_pdf(db, filtros, actor) -> (bytes, filas)                            # contrato para auditoria
    acta_resultado(db, actor, rifa_codigo) -> Archivo                                     # hace commit
"""

import csv
import hashlib
import io
import json
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover
from app.core.paginacion import Paginacion
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import consultas as bitacora
from app.modulos.auditoria import servicio as auditoria
from app.modulos.soporte_control import fiscalizacion
from app.modulos.soporte_control.modelos import SopExportacion
from app.modulos.soporte_control.pdf import DocumentoPdf

REPORTES = ["rifas", "ventas", "resultados", "derechos", "bitacora", "ficha"]
FORMATOS = ["pdf", "csv"]
TITULOS = {
    "rifas": "Rifas",
    "ventas": "Ventas",
    "resultados": "Resultados",
    "derechos": "Derechos de explotación",
    "bitacora": "Bitácora",
    "ficha": "Ficha completa de una rifa",
}


@dataclass
class Archivo:
    contenido: bytes
    nombre: str
    tipo: str
    filas: int
    huella: str
    codigo: str


def _f(v: Any) -> str:
    if v is None:
        return "—"
    if isinstance(v, datetime):
        return v.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y %H:%M")
    if isinstance(v, date):
        return v.strftime("%d/%m/%Y")
    return str(v)


def _pesos(v: int | None) -> str:
    return "—" if v is None else formato_pesos(int(v))


def _marca(actor: Usuario, ahora: datetime) -> str:
    quien = actor.usuario_panel or actor.codigo
    return f"Clover · {quien} · {ahora.astimezone(reloj.ZONA_NEGOCIO).strftime('%d/%m/%Y %H:%M')}"


def _celda_csv(valor: Any) -> str:
    texto = "" if valor is None else (valor.isoformat() if isinstance(valor, date | datetime) else str(valor))
    if texto[:1] in ("=", "+", "-", "@", "\t", "\r"):
        texto = "'" + texto  # que una hoja de cálculo no lo tome como fórmula
    return texto


# ---- Tablas de cada reporte: (columnas PDF, encabezados CSV, fila → celdas PDF, fila → celdas CSV) -----------

COLUMNAS: dict[str, list[tuple[str, float, str, str, Any]]] = {
    # (título, ancho PDF, alineación, clave CSV, formateador PDF)
    "rifas": [
        ("Id", 62, "i", "codigo", _f),
        ("Rifa", 170, "i", "nombre", _f),
        ("Rifador", 140, "i", "rifador", lambda v: _f((v or {}).get("nombre"))),
        ("Autorización", 100, "i", "autorizacion", _f),
        ("Lotería", 90, "i", "loteria", _f),
        ("Fecha del sorteo", 82, "i", "fecha_sorteo", _f),
        ("Vendidos", 55, "d", "vendidos", _f),
        ("Emitidos", 55, "d", "emitidos", _f),
        ("Valor", 80, "d", "total_emitido", _pesos),
        ("Estado", 90, "i", "estado_texto", _f),
    ],
    "ventas": [
        ("Id", 62, "i", "codigo", _f),
        ("Rifa", 190, "i", "nombre", _f),
        ("Vendidos", 55, "d", "vendidos", _f),
        ("Emitidos", 55, "d", "emitidos", _f),
        ("Valor", 90, "d", "valor", _pesos),
        ("Pasarela", 90, "d", "pasarela", _pesos),
        ("Diferencia", 80, "d", "diferencia", _pesos),
        ("Estado", 150, "i", "estado", _f),
    ],
    "resultados": [
        ("Id", 62, "i", "codigo", _f),
        ("Rifa", 170, "i", "nombre", _f),
        ("Lotería", 90, "i", "loteria", _f),
        ("Fecha del sorteo", 82, "i", "fecha_sorteo", _f),
        ("Premio mayor", 62, "i", "premio_mayor", lambda v: v or "Por confirmar"),
        ("Serie", 40, "i", "serie", _f),
        ("Cifras", 40, "d", "cifras", _f),
        ("Boleto ganador", 70, "i", "boleto_ganador", lambda v: f"N.º {v}" if v else "—"),
        ("Fuentes", 45, "d", "fuentes", lambda v: f"{v} de 2"),
        ("Estado", 90, "i", "estado_texto", _f),
    ],
    "derechos": [
        ("Id", 62, "i", "codigo", _f),
        ("Rifa", 190, "i", "nombre", _f),
        ("Valor", 90, "d", "total_emitido", _pesos),
        ("Derechos", 90, "d", "derechos", _pesos),
        ("Pagado por el rifador", 100, "i", "pagado_en", _f),
        ("Girado al operador", 100, "i", "girado_operador_en", lambda v: _f(v) if v else "Sin registro"),
        ("Comprobante", 110, "i", "comprobante", _f),
    ],
    "bitacora": [
        ("Registro", 62, "i", "codigo", _f),
        ("Fecha y hora", 72, "i", "ocurrido_en", _f),
        ("Responsable", 120, "i", "responsable", _f),
        ("Acción", 120, "i", "accion", _f),
        ("Rifa", 55, "i", "rifa_codigo", _f),
        ("Detalle", 250, "i", "detalle", _f),
        ("Huella", 90, "i", "huella", lambda v: (v or "")[:16] + "…"),
    ],
}


def _filas_bitacora(db: Session, f: bitacora.Filtros) -> list[dict[str, Any]]:
    salida: list[dict[str, Any]] = []
    pagina = 1
    while True:
        filas, total = bitacora.pagina(db, f, Paginacion(pagina, 100))
        if total > bitacora.MAXIMO_EXPORTACION:
            raise ErrorClover(
                "EXPORTACION_MUY_GRANDE",
                f"Son {total} registros. Acota las fechas o los filtros para exportar como mucho "
                f"{bitacora.MAXIMO_EXPORTACION}.",
                422,
                detalles={"total": total, "maximo": bitacora.MAXIMO_EXPORTACION},
            )
        for fila in filas:
            actor = fila.get("actor") or {}
            salida.append(
                {
                    "codigo": fila["codigo"],
                    "ocurrido_en": fila["ocurrido_en"],
                    "responsable": actor.get("nombre") or ("Sistema" if not fila.get("actor_id") else ""),
                    "accion": fila["accion"],
                    "rifa_codigo": fila.get("rifa_codigo"),
                    "detalle": json.dumps(fila["datos"], ensure_ascii=False, sort_keys=True, default=str),
                    "huella": fila["huella"],
                }
            )
        if pagina * 100 >= total or not filas:
            break
        pagina += 1
    salida.reverse()  # en orden cronológico, como el CSV del núcleo
    return salida


def _huella_datos(encabezados: list[str], filas: list[dict[str, Any]]) -> str:
    h = hashlib.sha256()
    for fila in filas:
        h.update(json.dumps([_celda_csv(fila.get(k)) for k in encabezados], ensure_ascii=False).encode())
    return h.hexdigest()


def _documento_tabla(
    reporte: str, filas: list[dict[str, Any]], actor: Usuario, ahora: datetime, subtitulo: str
) -> tuple[bytes, str]:
    columnas = COLUMNAS[reporte]
    claves = [c[3] for c in columnas]
    huella_datos = _huella_datos(claves, filas)
    doc = DocumentoPdf(
        f"Clover · Fiscalización · {TITULOS[reporte]}",
        _marca(actor, ahora),
        f"Exportado por {actor.usuario_panel or actor.codigo} el {_f(ahora)} · Huella de los datos {huella_datos}",
    )
    doc.parrafo(subtitulo, gris=0.3)
    doc.parrafo(f"{len(filas)} filas · Solo lectura: este archivo no cambia datos.", gris=0.3)
    doc.tabla(
        [(c[0], c[1], c[2]) for c in columnas],
        [[c[4](fila.get(c[3])) for c in columnas] for fila in filas],
    )
    return doc.bytes(), huella_datos


def _csv(reporte: str, filas: list[dict[str, Any]], actor: Usuario, ahora: datetime, subtitulo: str) -> bytes:
    columnas = COLUMNAS[reporte]
    claves = [c[3] for c in columnas]
    buffer = io.StringIO()
    escritor = csv.writer(buffer, lineterminator="\r\n")
    escritor.writerow([f"# {_marca(actor, ahora)} · {subtitulo} · huella de los datos {_huella_datos(claves, filas)}"])
    escritor.writerow(claves)
    for fila in filas:
        valores = []
        for k in claves:
            v = fila.get(k)
            if k == "rifador":
                v = (v or {}).get("nombre")
            valores.append(_celda_csv(v))
        escritor.writerow(valores)
    return ("﻿" + buffer.getvalue()).encode("utf-8")


def _ficha_pdf(db: Session, codigo: str, actor: Usuario, ahora: datetime) -> tuple[bytes, int]:
    fi = fiscalizacion.ficha(db, codigo)
    legal, ventas = fi["datos_legales"], fi["ventas"]
    doc = DocumentoPdf(
        f"Clover · Ficha de {fi['codigo']} · {fi['nombre']}",
        _marca(actor, ahora),
        f"Exportado por {actor.usuario_panel or actor.codigo} el {_f(ahora)} · Solo lectura",
    )
    rifador = fi["rifador"] or {}
    doc.parrafo(
        f"{fi['codigo']} · {rifador.get('nombre') or '—'}"
        + (f" · NIT {rifador['nit']}" if rifador.get("nit") else "")
        + f" · {fi['estado_texto']}"
    )
    doc.subtitulo("Datos legales")
    pb = legal["premio_porcentaje_pb"]
    doc.datos(
        [
            ("Autorización", _f(legal["autorizacion"])),
            ("Lotería", _f(legal["loteria"])),
            ("Fecha del sorteo", _f(legal["fecha_sorteo"])),
            ("Valor del boleto", _pesos(legal["valor_boleto"])),
            ("Boletos", _f(legal["boletos"])),
            ("Total emitido", _pesos(legal["total_emitido"])),
            ("Premio", f"{_pesos(legal['premio'])}" + (f" ({pb / 100:.2f} % del total emitido)" if pb else "")),
            ("Póliza vigente hasta", _f(legal["poliza_vigente_hasta"])),
        ]
    )
    doc.subtitulo("Ventas")
    doc.datos(
        [
            ("Vendidos", f"{ventas['vendidos']} de {ventas['emitidos']}"),
            ("Recaudado", _pesos(ventas["recaudado"])),
            ("Pasarela", _pesos(ventas["pasarela"])),
            ("Diferencia", _pesos(ventas["diferencia"])),
        ]
    )
    res = fi["resultado"]
    doc.subtitulo("Resultado")
    if res:
        doc.datos(
            [
                ("Premio mayor", _f(res["premio_mayor"]) if res["premio_mayor"] else "Por confirmar"),
                ("Cifras", _f(res["cifras"])),
                ("Boleto ganador", f"N.º {res['boleto_ganador']}" if res["boleto_ganador"] else "—"),
                ("Fuentes", f"{res['fuentes']} de 2"),
                ("Confirmado", _f(res["confirmado_en"])),
            ]
        )
    else:
        doc.parrafo("Sin sorteo todavía.")
    doc.subtitulo("Derechos")
    der = fi["derechos"]
    doc.datos(
        [
            ("Derechos", _pesos(der["derechos"])),
            ("Pagados", _f(der["pagado_en"])),
            ("Girados al operador", _f(der["girado_operador_en"]) if der["girado_operador_en"] else "Sin registro"),
        ]
    )
    if fi["liquidacion"]:
        liq = fi["liquidacion"]
        doc.subtitulo("Liquidación")
        doc.datos(
            [
                ("Vendido", _pesos(liq["vendido"])),
                ("Comisión de Clover", _pesos(-liq["comision"])),
                ("Costo de pasarela", _pesos(-liq["costo_pasarela"])),
                ("Neto para el rifador", _pesos(liq["neto"])),
                ("Desembolso", _f(liq["estado_desembolso"])),
            ]
        )
    doc.subtitulo("Comprobantes")
    doc.tabla(
        [("Comprobante", 300, "i"), ("Fecha", 120, "i"), ("Estado", 150, "i")],
        [
            [c["nombre"], _f(c["fecha"]), "Disponible" if c["disponible"] else "Todavía no existe"]
            for c in fi["comprobantes"]
        ],
        tamano=8.5,
    )
    return doc.bytes(), 1


def _registrar(
    db: Session,
    actor: Usuario,
    reporte: str,
    formato: str,
    filtros: dict[str, Any],
    filas: int,
    contenido: bytes,
    nombre: str,
) -> SopExportacion:
    huella = hashlib.sha256(contenido).hexdigest()
    ex = SopExportacion(
        reporte=reporte,
        formato=formato,
        filtros=filtros,
        filas=filas,
        huella=huella,
        nombre_archivo=nombre,
        pedida_por=actor.id,
        pedida_en=reloj.ahora(),
    )
    db.add(ex)
    db.flush()
    db.refresh(ex)
    auditoria.registrar(
        db,
        "fiscalizacion.exportacion",
        "exportacion",
        ex.codigo,
        actor,
        {
            "codigo": ex.codigo,
            "reporte": reporte,
            "formato": formato,
            "filas": filas,
            "filtros": filtros,
            "huella": huella,
            "archivo": nombre,
        },
    )
    return ex


def exportar(
    db: Session,
    actor: Usuario,
    reporte: str,
    formato: str,
    desde: date | None,
    hasta: date | None,
    filtros: fiscalizacion.Filtros,
    rifa_codigo: str | None = None,
) -> Archivo:
    if reporte not in REPORTES:
        raise ErrorClover("REPORTE_INVALIDO", "Elige un reporte de la lista.", 422, detalles={"opciones": REPORTES})
    if formato not in FORMATOS:
        raise ErrorClover("FORMATO_INVALIDO", "El formato es PDF o CSV.", 422, detalles={"opciones": FORMATOS})
    fiscalizacion.validar_rango(db, desde, hasta)
    ahora = reloj.ahora()
    try:
        filtros.desde, filtros.hasta = desde, hasta
        sello = ahora.astimezone(reloj.ZONA_NEGOCIO).strftime("%Y-%m-%d")
        rango = f"{desde.isoformat() if desde else 'inicio'}_a_{hasta.isoformat() if hasta else sello}"
        subtitulo = f"Rango {_f(desde) if desde else 'desde el inicio'} – {_f(hasta) if hasta else _f(ahora)}" + (
            f" · Filtros: {filtros.usados()}"
            if any(v for k, v in filtros.usados().items() if k not in ("desde", "hasta"))
            else ""
        )
        if reporte == "ficha":
            if not rifa_codigo:
                raise ErrorClover(
                    "RIFA_REQUERIDA", "Elige la rifa de la ficha.", 422, detalles={"campo": "rifa_codigo"}
                )
            if formato != "pdf":
                raise ErrorClover("FORMATO_NO_DISPONIBLE", "La ficha completa se exporta en PDF.", 422)
            contenido, filas = _ficha_pdf(db, rifa_codigo, actor, ahora)
            nombre = f"fiscalizacion_ficha_{rifa_codigo.upper()}_{sello}.pdf"
        else:
            if reporte == "bitacora":
                f = bitacora.Filtros(
                    desde=reloj.en_bogota(desde, datetime.min.time()) if desde else None,
                    hasta=reloj.en_bogota(hasta + timedelta(days=1), datetime.min.time()) if hasta else None,
                    rifa_codigo=filtros.q.upper() if filtros.q and filtros.q.upper().startswith("RF-") else None,
                )
                datos = _filas_bitacora(db, f)
            else:
                datos = fiscalizacion.FILAS[reporte](db, fiscalizacion.todas(db, filtros))
            filas = len(datos)
            if formato == "pdf":
                contenido, _ = _documento_tabla(reporte, datos, actor, ahora, subtitulo)
            else:
                contenido = _csv(reporte, datos, actor, ahora, subtitulo)
            nombre = f"{'bitacora' if reporte == 'bitacora' else 'fiscalizacion_' + reporte}_{rango}.{formato}"
        ex = _registrar(
            db, actor, reporte, formato, {**filtros.usados(), "rifa_codigo": rifa_codigo}, filas, contenido, nombre
        )
        if reporte == "bitacora":
            auditoria.registrar(
                db,
                "bitacora.exportada",
                "bitacora",
                None,
                actor,
                {"formato": formato, "filas": filas, "filtros": filtros.usados(), "exportacion": ex.codigo},
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    tipo = "application/pdf" if formato == "pdf" else "text/csv; charset=utf-8"
    return Archivo(contenido, nombre, tipo, filas, ex.huella, ex.codigo)


def exportar_bitacora_pdf(db: Session, filtros: bitacora.Filtros, actor: Usuario) -> tuple[bytes, int]:
    """Contrato para `auditoria` (POST /admin/bitacora/exportaciones con formato=pdf). Deja «bitacora.exportada»
    y la fila en sop_exportaciones. Hace commit."""
    ahora = reloj.ahora()
    try:
        datos = _filas_bitacora(db, filtros)
        contenido, _ = _documento_tabla("bitacora", datos, actor, ahora, f"Filtros: {filtros.usados() or 'ninguno'}")
        ex = _registrar(db, actor, "bitacora", "pdf", filtros.usados(), len(datos), contenido, "bitacora-clover.pdf")
        auditoria.registrar(
            db,
            "bitacora.exportada",
            "bitacora",
            None,
            actor,
            {"formato": "pdf", "filas": len(datos), "filtros": filtros.usados(), "exportacion": ex.codigo},
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return contenido, len(datos)


def acta_resultado(db: Session, actor: Usuario, rifa_codigo: str) -> Archivo:
    """Acta del resultado en PDF (A12 6.b). La apertura queda en la bitácora como «Consultó»."""
    r = fiscalizacion.rifa_visible(db, rifa_codigo)
    s, capturas = fiscalizacion.sorteo_confirmado(db, r)
    lots = fiscalizacion._loterias(db)
    ahora = reloj.ahora()
    ganador = fiscalizacion._numero(db, r, s.numero_ganador)
    doc = DocumentoPdf(
        f"Acta del resultado · {r.codigo}",
        _marca(actor, ahora),
        f"Consultado por {actor.usuario_panel or actor.codigo} el {_f(ahora)} · Solo lectura",
    )
    doc.parrafo(
        f"{lots.get(s.loteria_codigo, s.loteria_codigo)} · {_f(s.fecha_sorteo)} · Premio mayor "
        f"{s.numero_premio_mayor} · Boleto ganador N.º {ganador or '—'}"
    )
    doc.datos(
        [
            ("Rifa", f"{r.codigo} · {r.nombre_premio}"),
            ("Autorización", _f(r.numero_autorizacion)),
            ("Intento", _f(s.intento)),
            ("Premio mayor", f"{s.numero_premio_mayor} · serie {s.serie}"),
            ("Cifras que usa", _f(s.cifras)),
            ("Boleto ganador", f"N.º {ganador}" if ganador else "No vendido"),
            ("Resultado", _f(s.resultado)),
            ("Confirmado", _f(s.confirmado_en)),
        ]
    )
    doc.subtitulo("Fuentes")
    doc.tabla(
        [("Fuente", 50, "d"), ("Nombre", 250, "i"), ("Número", 60, "i"), ("Serie", 50, "i"), ("Registrada", 110, "i")],
        [[str(c.fuente), c.nombre_fuente, c.numero_premio_mayor, c.serie, _f(c.capturado_en)] for c in capturas],
        tamano=8.5,
    )
    contenido = doc.bytes()
    auditoria.registrar(
        db,
        "fiscalizacion.consulta",
        "rifa",
        r.codigo,
        actor,
        {"consulta": "acta_resultado", "rifa_codigo": r.codigo, "huella": hashlib.sha256(contenido).hexdigest()},
    )
    db.commit()
    return Archivo(
        contenido, f"acta_resultado_{r.codigo}.pdf", "application/pdf", 1, hashlib.sha256(contenido).hexdigest(), ""
    )
