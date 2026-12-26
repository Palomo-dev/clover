"""Exportaciones de fiscalización (A12) y PDF de la bitácora (A10/A12).

Los dibuja `app/documentos/` (docs/documentos.md). Cada PDF dice quién lo exportó, cuándo, su código y la
huella SHA-256 de sus datos; el Excel lo dice en la hoja «Acerca de». El CSV va limpio. Cada exportación deja:
- una fila en `sop_exportaciones` con la huella SHA-256 del archivo entregado, y
- un evento en la bitácora («fiscalizacion.exportacion»; la bitácora en PDF deja además «bitacora.exportada»).

    exportar(db, actor, reporte, formato, desde, hasta, filtros, rifa_codigo) -> Archivo   # hace commit
    exportar_bitacora_pdf(db, filtros, actor) -> (bytes, filas)                            # contrato para auditoria
    acta_resultado(db, actor, rifa_codigo) -> Archivo                                     # hace commit
"""

import hashlib
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.core.paginacion import Paginacion
from app.documentos import archivos, autoridad, personas, reportes
from app.documentos.archivos import Campo
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import consultas as bitacora
from app.modulos.auditoria import reportes as aportados
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.documentos import armar
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa, TipoSorteo
from app.modulos.soporte_control import fiscalizacion
from app.modulos.soporte_control.modelos import SopExportacion

REPORTES = ["rifas", "ventas", "resultados", "derechos", "bitacora", "ficha"]
FORMATOS = reportes.FORMATOS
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


def _quien(actor: Usuario) -> str:
    return f"Clover · {actor.usuario_panel or actor.codigo}"


CAMPOS: dict[str, list[Campo]] = {
    "rifas": [
        Campo("codigo", "Código", ancho=11),
        Campo("nombre", "Rifa", ancho=26),
        Campo("rifador", "Rifador", ancho=25),
        Campo("autorizacion", "Autorización", ancho=21),
        Campo("loteria", "Lotería", ancho=18),
        Campo("fecha_sorteo", "Sorteo", "fecha", 12),
        Campo("emitidos", "Emitidos", "numero", 11),
        Campo("vendidos", "Vendidos", "numero", 11),
        Campo("total_emitido", "Total emitido", "pesos", 16),
        Campo("estado_texto", "Estado", ancho=16),
    ],
    "ventas": [
        Campo("codigo", "Código", ancho=11),
        Campo("nombre", "Rifa", ancho=28),
        Campo("vendidos", "Vendidos", "numero", 11),
        Campo("emitidos", "Emitidos", "numero", 11),
        Campo("valor", "Recaudado en Clover", "pesos", 18),
        Campo("pasarela", "Reportado por la pasarela", "pesos", 18),
        Campo("diferencia", "Diferencia", "pesos", 13),
        Campo("estado", "Conciliación", ancho=17),
    ],
    "resultados": [
        Campo("codigo", "Código", ancho=11),
        Campo("nombre", "Rifa", ancho=26),
        Campo("loteria", "Lotería", ancho=20),
        Campo("fecha_sorteo", "Fecha del sorteo", "hora", 17),
        Campo("premio_mayor", "Premio mayor", ancho=13),
        Campo("serie", "Serie", ancho=9),
        Campo("cifras", "Cifras", "numero", 9),
        Campo("boleto_ganador", "Boleto ganador", ancho=14),
        Campo("fuentes", "Fuentes (de 2)", "numero", 10),
        Campo("estado_texto", "Estado", ancho=18),
    ],
    "derechos": [
        Campo("codigo", "Código", ancho=11),
        Campo("nombre", "Rifa", ancho=26),
        Campo("total_emitido", "Total emitido", "pesos", 17),
        Campo("derechos", "Derechos", "pesos", 16),
        Campo("pagado_en", "Pagados por el rifador", "fecha", 17),
        Campo("girado_operador_en", "Girados al operador", "fecha", 17),
        Campo("comprobante", "Comprobante", ancho=14),
    ],
    "bitacora": [
        Campo("codigo", "Registro", ancho=12),
        Campo("ocurrido_en", "Fecha y hora", "hora", 16),
        Campo("responsable", "Quién", ancho=18),
        Campo("accion", "Qué hizo", ancho=20),
        Campo("rifa_codigo", "Rifa", ancho=11),
        Campo("detalle", "Detalle", ancho=36),
        Campo("huella", "Huella", ancho=36),
    ],
}


def _detalle(datos: Any) -> str:
    """«consulta: fiscalizacion.rifas · página: 2», para leerlo sin saber de código. Lo vacío no se escribe."""

    def texto(v: Any) -> str:
        if isinstance(v, dict):
            return ", ".join(f"{k} {texto(x)}" for k, x in sorted(v.items()) if x not in (None, "", [], {}))
        if isinstance(v, list):
            return ", ".join(texto(x) for x in v)
        return ("sí" if v else "no") if isinstance(v, bool) else str(v)

    if not isinstance(datos, dict):
        return "" if datos is None else texto(datos)
    return " · ".join(
        f"{k.replace('_', ' ')}: {texto(v)}" for k, v in sorted(datos.items()) if v not in (None, "", [], {})
    )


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
                    "detalle": _detalle(fila["datos"]),
                    "huella": fila["huella"],
                }
            )
        if pagina * 100 >= total or not filas:
            break
        pagina += 1
    salida.reverse()  # en orden cronológico, como el CSV del núcleo
    return salida


def _ver(tipo: str, v: Any) -> str:
    return reportes.ver(Campo("", "", tipo), v)


def _ficha_pdf(db: Session, codigo: str, actor: Usuario, ahora: datetime) -> bytes:
    fi = fiscalizacion.ficha(db, codigo)
    r = db.scalar(select(Rifa).where(Rifa.codigo == fi["codigo"]))
    assert r is not None
    res, der, liq = fi["resultado"], fi["derechos"], fi["liquidacion"]
    con_derechos = bool(der["derechos"])
    historia = db.scalars(
        select(HistorialEstadoRifa).where(HistorialEstadoRifa.rifa_id == r.id).order_by(HistorialEstadoRifa.id)
    ).all()
    actores = {
        u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_({h.actor_id for h in historia if h.actor_id})))
    }

    def autor(h: HistorialEstadoRifa) -> str:
        u = actores.get(h.actor_id) if h.actor_id else None
        if u is None:
            return "Sistema"
        return "Rifador" if u.id == r.rifador_id else _quien(u)

    return autoridad.ficha(
        armar.rifa(db, r, completo=True),
        estado=fi["estado_texto"],
        vendidos=fi["ventas"]["vendidos"],
        recaudado=fi["ventas"]["recaudado"],
        pasarela=fi["ventas"]["pasarela"],
        resultado=[
            (
                "Premio mayor",
                f"{res['premio_mayor']} · serie {res['serie']}" if res["premio_mayor"] else "Por confirmar",
            ),
            ("Boleto ganador", res["boleto_ganador"] or "—"),
            ("Fuentes", f"{res['fuentes']} de 2"),
            ("Confirmado", _ver("hora", res["confirmado_en"])),
        ]
        if res
        else None,
        derechos=[
            ("Derechos", _ver("pesos", der["derechos"])),
            ("Pagados", _ver("fecha", der["pagado_en"])),
            ("Girados al operador", _ver("fecha", der["girado_operador_en"])),
            ("Comprobante", der["comprobante"] or "—"),
        ]
        if con_derechos
        else [("Derechos", "No aplican todavía"), ("Motivo", "Sin autorización de operador")]
        if not fi["datos_legales"]["autorizacion"]
        else [("Derechos", "Sin pagar")],
        liquidacion=[
            ("Vendido", _ver("pesos", liq["vendido"])),
            ("Costo de pasarela", _ver("pesos", -liq["costo_pasarela"])),
            ("Comisión de Clover", _ver("pesos", -liq["comision"])),
            ("Neto para el rifador", _ver("pesos", liq["neto"])),
            ("Desembolso", str(liq["estado_desembolso"]).replace("_", " ").capitalize()),
        ]
        if liq
        else None,
        comprobantes=[(c["nombre"], _ver("fecha", c["fecha"]), c["disponible"]) for c in fi["comprobantes"]],
        historia=[
            (_ver("hora", h.ocurrido_en), fiscalizacion.ESTADO_TEXTO.get(h.hacia, h.hacia), autor(h)) for h in historia
        ],
        exportado_por=_quien(actor),
        cuando=ahora,
    )


def _registrar(
    db: Session,
    actor: Usuario,
    reporte: str,
    formato: str,
    filtros: dict[str, Any],
    filas: int,
    nombre: str,
    hacer: Callable[[str], bytes],
) -> tuple[SopExportacion, bytes]:
    """`hacer(codigo)` arma el archivo: primero se aparta el código de la exportación, que va impreso en él."""
    ex = SopExportacion(
        reporte=reporte,
        formato=formato,
        filtros=filtros,
        filas=filas,
        huella="",
        nombre_archivo=nombre,
        pedida_por=actor.id,
        pedida_en=reloj.ahora(),
    )
    db.add(ex)
    db.flush()
    db.refresh(ex)
    contenido = hacer(ex.codigo)
    huella = ex.huella = hashlib.sha256(contenido).hexdigest()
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
    return ex, contenido


def _periodo(desde: date | datetime | None, hasta: date | datetime | None, ahora: datetime) -> str:
    inicio = f"Del {_ver('fecha', desde)}" if desde else "Desde el inicio"
    return f"{inicio} al {_ver('fecha', hasta or ahora)}"


def _texto_filtros(usados: dict[str, Any]) -> str | None:
    """«Lotería: medellin · Estado: en_venta»: lo que la persona filtró, sin las fechas (ya van en el período)."""
    nombres = {"q": "Busca", "loteria": "Lotería", "rifa_codigo": "Rifa", "accion": "Acción", "quien": "Quién"}
    partes = [
        f"{nombres.get(k, k.replace('_', ' ').capitalize())}: {v}"
        for k, v in usados.items()
        if v and k not in ("desde", "hasta")
    ]
    return " · ".join(partes) or None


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
    extra = aportados.de(reporte)
    if reporte not in REPORTES and extra is None:
        opciones = [*REPORTES, *aportados.claves()]
        raise ErrorClover("REPORTE_INVALIDO", "Elige un reporte de la lista.", 422, detalles={"opciones": opciones})
    if formato not in FORMATOS:
        raise ErrorClover("FORMATO_INVALIDO", "El formato es PDF, Excel o CSV.", 422, detalles={"opciones": FORMATOS})
    fiscalizacion.validar_rango(db, desde, hasta)
    ahora = reloj.ahora()
    hoy = ahora.astimezone(reloj.ZONA_NEGOCIO).date()
    try:
        filtros.desde, filtros.hasta = desde, hasta
        hacer: Callable[[str], bytes]
        if reporte == "ficha":
            if not rifa_codigo:
                raise ErrorClover(
                    "RIFA_REQUERIDA", "Elige la rifa de la ficha.", 422, detalles={"campo": "rifa_codigo"}
                )
            if formato != "pdf":
                raise ErrorClover("FORMATO_NO_DISPONIBLE", "La ficha completa se exporta en PDF.", 422)
            ficha = _ficha_pdf(db, rifa_codigo, actor, ahora)
            filas, nombre = 1, archivos.nombre("ficha", rifa_codigo, hoy, ext="pdf")

            def hacer(_codigo: str) -> bytes:
                return ficha
        else:
            if reporte == "bitacora":
                f = bitacora.Filtros(
                    desde=reloj.en_bogota(desde, datetime.min.time()) if desde else None,
                    hasta=reloj.en_bogota(hasta + timedelta(days=1), datetime.min.time()) if hasta else None,
                    rifa_codigo=filtros.q.upper() if filtros.q and filtros.q.upper().startswith("RF-") else None,
                )
                datos = _filas_bitacora(db, f)
            elif extra is not None:
                # La fecha es la del propio reporte (el sorteo, la compra, la transmisión), no la de la rifa.
                datos = extra.filas(
                    db,
                    fiscalizacion.todas(db, replace(filtros, desde=None, hasta=None)),
                    reloj.en_bogota(desde, datetime.min.time()) if desde else None,
                    reloj.en_bogota(hasta + timedelta(days=1), datetime.min.time()) if hasta else None,
                )
            else:
                datos = fiscalizacion.FILAS[reporte](db, fiscalizacion.todas(db, filtros))
                for d in datos:
                    if isinstance(d.get("rifador"), dict):
                        d["rifador"] = d["rifador"].get("nombre")
            que = "bitacora" if reporte == "bitacora" else f"reporte-{reporte}"
            filas, nombre = len(datos), archivos.nombre(que, desde, hasta or hoy, ext=formato)

            def hacer(codigo: str) -> bytes:
                return reportes.generar(
                    formato,
                    extra.titulo if extra else TITULOS[reporte],
                    extra.campos if extra else CAMPOS[reporte],
                    datos,
                    codigo=codigo,
                    periodo=_periodo(desde, hasta, ahora),
                    filtros=_texto_filtros(filtros.usados()),
                    quien=_quien(actor),
                    cuando=ahora,
                )

        ex, contenido = _registrar(
            db, actor, reporte, formato, {**filtros.usados(), "rifa_codigo": rifa_codigo}, filas, nombre, hacer
        )
        if reporte == "bitacora":
            _nota_bitacora(db, actor, formato, filas, filtros.usados(), ex.codigo)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Archivo(contenido, nombre, reportes.TIPO[formato], filas, ex.huella, ex.codigo)


def _nota_bitacora(db: Session, actor: Usuario, formato: str, filas: int, filtros: dict[str, Any], codigo: str) -> None:
    auditoria.registrar(
        db,
        "bitacora.exportada",
        "bitacora",
        None,
        actor,
        {"formato": formato, "filas": filas, "filtros": filtros, "exportacion": codigo},
    )


def exportar_bitacora(formato: str) -> Callable[[Session, bitacora.Filtros, Usuario], tuple[bytes, int]]:
    """Contrato para `auditoria` (POST /admin/bitacora/exportaciones con formato pdf o xlsx). Deja
    «bitacora.exportada» y la fila en sop_exportaciones. Hace commit."""

    def generar(db: Session, filtros: bitacora.Filtros, actor: Usuario) -> tuple[bytes, int]:
        ahora = reloj.ahora()
        try:
            datos = _filas_bitacora(db, filtros)
            hoy = ahora.astimezone(reloj.ZONA_NEGOCIO).date()
            ex, contenido = _registrar(
                db,
                actor,
                "bitacora",
                formato,
                filtros.usados(),
                len(datos),
                archivos.nombre("bitacora", hoy, ext=formato),
                lambda codigo: reportes.generar(
                    formato,
                    TITULOS["bitacora"],
                    CAMPOS["bitacora"],
                    datos,
                    codigo=codigo,
                    periodo=_periodo(filtros.desde, filtros.hasta, ahora),
                    filtros=_texto_filtros(filtros.usados()),
                    quien=_quien(actor),
                    cuando=ahora,
                ),
            )
            _nota_bitacora(db, actor, formato, len(datos), filtros.usados(), ex.codigo)
            db.commit()
        except Exception:
            db.rollback()
            raise
        return contenido, len(datos)

    return generar


exportar_bitacora_pdf = exportar_bitacora("pdf")


def acta_resultado(db: Session, actor: Usuario, rifa_codigo: str) -> Archivo:
    """Acta del resultado en PDF (A12 6.b). La apertura queda en la bitácora como «Consultó»."""
    r = fiscalizacion.rifa_visible(db, rifa_codigo)
    contenido = acta_resultado_pdf(db, r)
    huella = hashlib.sha256(contenido).hexdigest()
    auditoria.registrar(
        db,
        "fiscalizacion.consulta",
        "rifa",
        r.codigo,
        actor,
        {"consulta": "acta_resultado", "rifa_codigo": r.codigo, "huella": huella},
    )
    db.commit()
    return Archivo(contenido, archivos.nombre("acta-resultado", r.codigo, ext="pdf"), archivos.PDF, 1, huella, "")


def acta_resultado_pdf(db: Session, r: Rifa) -> bytes:
    """El acta es la misma para la autoridad, el rifador y quien compró: no lleva a quién se le entregó."""
    if r.tipo_sorteo == TipoSorteo.GNA:
        raise ErrorClover(
            "ACTA_SOLO_CON_LOTERIA", "Esta rifa sale con un número al azar: descarga la prueba del sorteo.", 409
        )
    s, capturas = fiscalizacion.sorteo_confirmado(db, r)
    ganador = fiscalizacion._numero(db, r, s.numero_ganador)
    vendidos, _ = fiscalizacion._ventas(db, [r.id]).get(r.id, (0, 0))
    boleto = db.scalar(
        select(Boleto).where(
            Boleto.rifa_id == r.id, Boleto.numero == s.numero_ganador, Boleto.estado != EstadoBoleto.ANULADO
        )
    )
    quien = db.get(Usuario, boleto.titular_id) if boleto else None
    assert s.confirmado_en is not None and s.numero_premio_mayor is not None
    return personas.acta_resultado(
        armar.rifa(db, r),
        codigo=f"AR-{r.codigo.removeprefix('RF-')}" + (f"-{s.intento}" if (s.intento or 1) > 1 else ""),
        premio_mayor=s.numero_premio_mayor,
        serie=s.serie or "—",
        ganador=ganador or "—",
        vendido=boleto is not None,
        confirmado=s.confirmado_en,
        fuentes=[(c.nombre_fuente, c.numero_premio_mayor, c.serie, c.capturado_en) for c in capturas],
        vendidos=vendidos,
        gana=(quien.alias or quien.nombre_publico) if quien else None,
        intento=s.intento or 1,
    )
