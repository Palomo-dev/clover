"""Fiscalización (A12): consultas de solo lectura para la autoridad.

Reglas:
- Solo se ven las rifas que ya se radicaron ante el operador (las que están en revisión interna no: A12 §3).
- **Datos mínimos.** Ningún dato de compradores (ni nombre, ni documento, ni correo). Del rifador: razón social
  o nombre, y el NIT si es persona jurídica, como la ficha de A12. Boletos ganadores solo por su número.
- Cada consulta de la autoridad queda en la bitácora («fiscalizacion.consulta», lo registra la ruta).

    filtrar(...) -> Filtros
    rifas(db, f, pag) / ventas(db, f, pag) / resultados(db, f, pag) / derechos(db, f, pag) -> (filas, total, totales)
    resumen(db) -> dict
    ficha(db, codigo) -> dict
"""

import uuid
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import formato_pesos
from app.core.errores import ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.archivos import servicio as archivos
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Loteria
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.dinero_entrega import giros
from app.modulos.operador.modelos import EstadoTramite, TramiteOperador
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifadores.modelos import PerfilRifador, TipoPersona
from app.modulos.rifas import azar, premios
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa, TipoEvidencia
from app.modulos.sorteos.modelos import CapturaResultado, EstadoSorteo, Liquidacion, ReporteVentas, Sorteo

# Estados que no ve la autoridad: la rifa todavía no se radicó ante el operador.
ESTADOS_INTERNOS = [EstadoRifa.BORRADOR, EstadoRifa.EN_REVISION, EstadoRifa.DEVUELTA, EstadoRifa.APROBADA]
ESTADO_TEXTO = {
    EstadoRifa.RADICADA: "Radicada",
    EstadoRifa.AUTORIZADA: "Autorizada",
    EstadoRifa.EN_VENTA: "En venta",
    EstadoRifa.VENTAS_CERRADAS: "Sorteo por confirmar",
    EstadoRifa.GANADOR_NO_VENDIDO: "Ganador no vendido",
    EstadoRifa.SORTEADA: "Sorteada",
    EstadoRifa.PREMIO_ENTREGADO: "Premio entregado",
    EstadoRifa.LIQUIDADA: "Liquidada",
    EstadoRifa.RECHAZADA: "No autorizada",
    EstadoRifa.CANCELADA: "Cancelada",
}


@dataclass
class Filtros:
    desde: date | None = None
    hasta: date | None = None
    loteria: str | None = None
    estado: str | None = None
    rifador: str | None = None  # código US-… o parte del nombre
    q: str | None = None  # id, nombre de la rifa o número de autorización

    def usados(self) -> dict[str, Any]:
        return {k: str(v) for k, v in asdict(self).items() if v not in (None, "")}


def validar_rango(db: Session, desde: date | None, hasta: date | None) -> None:
    from app.modulos.soporte_control import declaraciones

    if desde and hasta:
        if hasta < desde:
            raise ErrorClover("RANGO_INVALIDO", "La fecha «Hasta» no puede ser anterior a «Desde».", 422)
        meses = int(declaraciones.valor(db, declaraciones.P_EXPORTACION_MESES))
        if (hasta - desde).days > meses * 31:
            raise ErrorClover(
                "RANGO_MUY_LARGO",
                f"El rango supera {meses} meses. Elige un rango más corto.",
                422,
                detalles={"maximo_meses": meses},
            )


def _patron(texto: str) -> str:
    limpio = texto.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{limpio}%"


def _base(f: Filtros) -> Select:
    """Rifas visibles para la autoridad con los filtros. La fecha filtra por la autorización (o el envío)."""
    q = (
        select(Rifa)
        .join(PerfilRifador, PerfilRifador.usuario_id == Rifa.rifador_id)
        .where(
            Rifa.estado.not_in(ESTADOS_INTERNOS),
            Rifa.radicado.is_not(None),
            Rifa.nivel_garantias == NivelGarantias.CINCO_GARANTIAS,  # las demás no pasan por la autoridad
        )
    )
    referencia = func.coalesce(Rifa.autorizada_en, Rifa.enviada_en, Rifa.creada_en)
    if f.desde:
        q = q.where(referencia >= reloj.en_bogota(f.desde, datetime.min.time()))
    if f.hasta:
        q = q.where(referencia < reloj.en_bogota(f.hasta + timedelta(days=1), datetime.min.time()))
    if f.loteria:
        q = q.where(Rifa.loteria_codigo == f.loteria.strip().lower())
    if f.estado:
        q = q.where(Rifa.estado == f.estado.strip())
    if f.rifador:
        valor = f.rifador.strip()
        from app.modulos.acceso.modelos import Usuario

        q = q.where(
            or_(
                PerfilRifador.nombre_titular.ilike(_patron(valor)),
                Rifa.rifador_id.in_(select(Usuario.id).where(Usuario.codigo == valor.upper())),
            )
        )
    if f.q:
        p = _patron(f.q)
        q = q.where(or_(Rifa.codigo.ilike(p), Rifa.nombre_premio.ilike(p), Rifa.numero_autorizacion.ilike(p)))
    return q


def _pagina(db: Session, f: Filtros, pag: Paginacion) -> tuple[list[Rifa], int]:
    base = _base(f)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    filas = db.scalars(
        base.order_by(Rifa.fecha_sorteo.desc().nulls_last(), Rifa.codigo.desc()).offset(pag.desde).limit(pag.por_pagina)
    )
    return list(filas), total


def todas(db: Session, f: Filtros, limite: int = 5000) -> list[Rifa]:
    return list(db.scalars(_base(f).order_by(Rifa.fecha_sorteo.desc().nulls_last(), Rifa.codigo.desc()).limit(limite)))


# ---- Piezas por rifa (consultas agrupadas, sin N+1) ---------------------------------------------------------


def _perfiles(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, PerfilRifador]:
    ids = {r.rifador_id for r in rifas}
    return {p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(ids)))}


def _loterias(db: Session) -> dict[str, str]:
    return {lot.codigo: lot.nombre for lot in db.scalars(select(Loteria))}


def _ventas(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, tuple[int, int]]:
    if not ids:
        return {}
    filas = db.execute(
        select(Boleto.rifa_id, func.count(), func.coalesce(func.sum(Boleto.precio_pagado), 0))
        .where(Boleto.rifa_id.in_(ids), Boleto.estado != EstadoBoleto.ANULADO)
        .group_by(Boleto.rifa_id)
    ).all()
    return {r: (int(n), int(v)) for r, n, v in filas}


def _pasarela(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, tuple[int, int]]:
    """Recaudo confirmado por la pasarela (pagos de boletos aprobados) y devoluciones (por devolver o devueltos)."""
    if not ids:
        return {}
    salida: dict[uuid.UUID, list[int]] = {}
    for rifa_id, estado, monto in db.execute(
        select(Pago.rifa_id, Pago.estado, func.coalesce(func.sum(Pago.monto), 0))
        .where(Pago.rifa_id.in_(ids), Pago.tipo == TipoPago.COMPRA_BOLETOS)
        .group_by(Pago.rifa_id, Pago.estado)
    ):
        par = salida.setdefault(rifa_id, [0, 0])
        if estado == EstadoPago.APROBADO:
            par[0] += int(monto)
        elif estado in (EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO):
            par[1] += int(monto)
    return {k: (v[0], v[1]) for k, v in salida.items()}


def _sorteos(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, Sorteo]:
    """El último intento de sorteo de cada rifa."""
    if not ids:
        return {}
    salida: dict[uuid.UUID, Sorteo] = {}
    for s in db.scalars(select(Sorteo).where(Sorteo.rifa_id.in_(ids)).order_by(Sorteo.rifa_id, Sorteo.intento)):
        salida[s.rifa_id] = s
    return salida


def _fuentes(db: Session, sorteo_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not sorteo_ids:
        return {}
    return dict(
        db.execute(
            select(CapturaResultado.sorteo_id, func.count(func.distinct(CapturaResultado.fuente)))
            .where(CapturaResultado.sorteo_id.in_(sorteo_ids))
            .group_by(CapturaResultado.sorteo_id)
        ).all()
    )


def _pagos_previos(db: Session, rifas: list[Rifa]) -> dict[str, Pago]:
    refs = [r.pago_previo_referencia for r in rifas if r.pago_previo_referencia]
    if not refs:
        return {}
    return {p.referencia: p for p in db.scalars(select(Pago).where(Pago.referencia.in_(refs)))}


def _total_emitido(r: Rifa) -> int:
    return int((r.cantidad_boletos or 0) * (r.precio_boleto or 0))


def _rifador(perfil: PerfilRifador | None) -> dict[str, Any] | None:
    if perfil is None:
        return None
    juridica = perfil.tipo_persona == TipoPersona.JURIDICA
    return {"nombre": perfil.nombre_titular, "nit": perfil.nit if juridica else None}


def _numero(db: Session, r: Rifa, n: int | None) -> str | None:
    if n is None:
        return None
    return catalogo.formato_numero(catalogo.parametros(db), r.cantidad_boletos or 0, n)


# ---- Pestañas ------------------------------------------------------------------------------------------------


def filas_rifas(db: Session, rifas: list[Rifa]) -> list[dict[str, Any]]:
    perfiles, lots = _perfiles(db, rifas), _loterias(db)
    ventas = _ventas(db, [r.id for r in rifas])
    return [
        {
            "codigo": r.codigo,
            "nombre": r.nombre_premio,
            "rifador": _rifador(perfiles.get(r.rifador_id)),
            "autorizacion": r.numero_autorizacion,
            "radicado": r.radicado,
            "loteria": azar.nombre_sorteo(r, lots.get(r.loteria_codigo or "", r.loteria_codigo)),
            "fecha_sorteo": r.fecha_sorteo,
            "vendidos": ventas.get(r.id, (0, 0))[0],
            "emitidos": r.cantidad_boletos,
            "total_emitido": _total_emitido(r),
            "estado": r.estado,
            "estado_texto": ESTADO_TEXTO.get(r.estado, r.estado),
        }
        for r in rifas
    ]


def filas_ventas(db: Session, rifas: list[Rifa]) -> list[dict[str, Any]]:
    ids = [r.id for r in rifas]
    ventas, pasarela = _ventas(db, ids), _pasarela(db, ids)
    filas = []
    for r in rifas:
        vendidos, valor = ventas.get(r.id, (0, 0))
        recaudo, devoluciones = pasarela.get(r.id, (0, 0))
        diferencia = recaudo - valor
        if diferencia == 0:
            estado = "Conciliado" + (" · devolución en trámite" if devoluciones else "")
        else:
            estado = "Con diferencia"
        filas.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "vendidos": vendidos,
                "emitidos": r.cantidad_boletos,
                "valor": valor,
                "pasarela": recaudo,
                "diferencia": diferencia,
                "devoluciones": devoluciones,
                "estado": estado,
            }
        )
    return filas


def filas_resultados(db: Session, rifas: list[Rifa]) -> list[dict[str, Any]]:
    sorteos = _sorteos(db, [r.id for r in rifas])
    fuentes = _fuentes(db, [s.id for s in sorteos.values()])
    lots = _loterias(db)
    filas = []
    for r in rifas:
        s = sorteos.get(r.id)
        confirmado = s is not None and s.estado == EstadoSorteo.CONFIRMADO
        filas.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "loteria": azar.nombre_sorteo(r, lots.get(r.loteria_codigo or "", r.loteria_codigo)),
                "fecha_sorteo": s.fecha_sorteo if s else r.fecha_sorteo,
                "intento": s.intento if s else None,
                "premio_mayor": s.numero_premio_mayor if confirmado else None,
                "serie": s.serie if confirmado else None,
                "cifras": s.cifras if s else None,
                "boleto_ganador": _numero(db, r, s.numero_ganador) if confirmado else None,
                "fuentes": fuentes.get(s.id, 0) if s else 0,
                "confirmado_en": s.confirmado_en if s else None,
                "estado": r.estado,
                "estado_texto": ESTADO_TEXTO.get(r.estado, r.estado),
            }
        )
    return filas


def filas_derechos(db: Session, rifas: list[Rifa]) -> list[dict[str, Any]]:
    previos = _pagos_previos(db, rifas)
    girados = giros.de_rifas(db, [r.id for r in rifas])
    filas = []
    for r in rifas:
        pago = previos.get(r.pago_previo_referencia or "")
        filas.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "total_emitido": _total_emitido(r),
                "derechos": int(r.derechos_pagados or 0),
                "pagado_en": pago.resuelto_en if pago and pago.estado == EstadoPago.APROBADO else None,
                "pago_referencia": r.pago_previo_referencia,
                "girado_operador_en": girados[r.id].girado_en if r.id in girados else None,
                "comprobante": r.comprobante_derechos,
            }
        )
    return filas


FILAS = {"rifas": filas_rifas, "ventas": filas_ventas, "resultados": filas_resultados, "derechos": filas_derechos}


def totales(tabla: str, filas: list[dict[str, Any]]) -> dict[str, int]:
    if tabla == "ventas":
        return {k: sum(f[k] for f in filas) for k in ("vendidos", "valor", "pasarela", "diferencia")}
    if tabla == "derechos":
        return {"total_emitido": sum(f["total_emitido"] for f in filas), "derechos": sum(f["derechos"] for f in filas)}
    if tabla == "rifas":
        return {"total_emitido": sum(f["total_emitido"] for f in filas), "vendidos": sum(f["vendidos"] for f in filas)}
    return {}


def pagina(db: Session, tabla: str, f: Filtros, pag: Paginacion) -> tuple[list[dict[str, Any]], int, dict[str, int]]:
    rifas, total = _pagina(db, f, pag)
    filas = FILAS[tabla](db, rifas)
    return filas, total, totales(tabla, filas)


def resumen(db: Session) -> dict[str, Any]:
    rifas = todas(db, Filtros())
    ids = [r.id for r in rifas]
    ventas = _ventas(db, ids)
    autorizadas = [r for r in rifas if r.numero_autorizacion]
    vendido = sum(v for _, v in ventas.values())
    derechos = sum(int(r.derechos_pagados or 0) for r in rifas)
    # Solo cuenta lo que ya tiene resultado confirmado: una rifa programada o a la venta no es un sorteo realizado.
    sorteos = db.scalar(
        select(func.count(func.distinct(Sorteo.rifa_id))).where(
            Sorteo.rifa_id.in_(ids), Sorteo.estado == EstadoSorteo.CONFIRMADO
        )
    )
    ahora = reloj.ahora()
    return {
        "datos_al": ahora,
        "rifas": len(rifas),
        "rifas_autorizadas": len(autorizadas),
        "ventas": vendido,
        "derechos_pagados": derechos,
        "sorteos_realizados": int(sorteos or 0),
        "texto": (
            f"Datos al {ahora.strftime('%d/%m/%Y %H:%M')} · {len(autorizadas)} rifas autorizadas · "
            f"Ventas {formato_pesos(vendido)} · Derechos pagados {formato_pesos(derechos)}"
        ),
    }


# ---- Ficha de una rifa ----------------------------------------------------------------------------------------


def rifa_visible(db: Session, codigo: str) -> Rifa:
    r = db.scalar(_base(Filtros()).where(Rifa.codigo == codigo.strip().upper()))
    if r is None:
        raise NoEncontrado("No encontramos esa rifa entre las radicadas.", "RIFA_NO_ENCONTRADA")
    return r


class Documentos:
    """Proveedor «fiscalizacion» (app/core/proveedores.py): la autoridad abre solo la factura y la póliza del premio
    y la resolución que respondió el operador, y solo de las rifas que ya puede ver."""

    def documento_de_rifa(self, db: Session, lector: Any, referencia: str) -> dict[str, Any] | None:
        if not permisos.puede(db, lector, "fiscalizacion.ver", lectura=True):
            return None
        factura = select(EvidenciaRifa.rifa_id).where(
            EvidenciaRifa.tipo == TipoEvidencia.FACTURA, EvidenciaRifa.archivo_ref == referencia
        )
        resolucion = select(TramiteOperador.rifa_id).where(
            TramiteOperador.estado == EstadoTramite.APROBADO,
            TramiteOperador.respuesta["documento_ref"].astext == referencia,
        )
        for consulta, condicion in (
            ("factura", Rifa.id.in_(factura)),
            ("resolucion", Rifa.id.in_(resolucion)),
            ("poliza", Rifa.poliza_documento_ref == referencia),
            ("giro_operador", Rifa.id == giros.rifa_del_soporte(db, referencia)),
        ):
            r = db.scalar(_base(Filtros()).where(condicion).limit(1))
            if r is not None:
                return {"consulta": consulta, "rifa_codigo": r.codigo}
        return None


def _abrible(db: Session, referencia: str | None) -> str | None:
    """La ruta para bajar un documento que subieron a Clover; None si solo hay un número o el archivo ya no está."""
    return f"/archivos/{referencia}/contenido" if archivos.tipo_contenido(db, referencia) else None


def _resolucion_ref(db: Session, r: Rifa) -> str | None:
    """El documento que adjuntó el equipo al registrar la respuesta del operador (A5)."""
    respuesta = db.scalar(
        select(TramiteOperador.respuesta)
        .where(TramiteOperador.rifa_id == r.id, TramiteOperador.estado == EstadoTramite.APROBADO)
        .where(TramiteOperador.respuesta["documento_ref"].astext.is_not(None))
        .order_by(TramiteOperador.creado_en.desc())
        .limit(1)
    )
    return respuesta["documento_ref"] if respuesta else None


def comprobantes(db: Session, r: Rifa, sorteo: Sorteo | None) -> list[dict[str, Any]]:
    factura = db.scalar(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == r.id, EvidenciaRifa.tipo == TipoEvidencia.FACTURA)
    )
    reporte = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == r.id))
    previo = _pagos_previos(db, [r]).get(r.pago_previo_referencia or "")
    confirmado = sorteo is not None and sorteo.estado == EstadoSorteo.CONFIRMADO
    prueba = f"/rifas/{r.codigo}/prueba-sorteo.pdf" if confirmado else None

    resolucion = _abrible(db, _resolucion_ref(db, r))
    poliza = _abrible(db, r.poliza_documento_ref)
    ruta_factura = _abrible(db, factura.archivo_ref if factura else None)
    giro = giros.de_rifas(db, [r.id]).get(r.id)
    soporte_giro = _abrible(db, giro.soporte_ref if giro else None)

    def c(
        tipo: str, nombre: str, fecha: Any, disponible: bool, ref: str | None = None, archivo: str | None = None
    ) -> dict[str, Any]:
        """`archivo` es la ruta para bajarlo; sin él hay constancia (número, fecha) pero nada que abrir."""
        archivo = archivo or (ref if ref and ref.startswith("/") else None)
        return {
            "tipo": tipo,
            "nombre": nombre,
            "fecha": fecha,
            "disponible": disponible,
            "referencia": ref,
            "archivo": archivo,
        }

    entregas: proveedores.Entregas = proveedores.obtener("entregas")
    actas = entregas.actas(db, r.id)
    ruta_acta = f"/admin/rifas/{r.codigo}/acta-entrega.pdf"

    return [
        c(
            "resolucion",
            "Resolución de autorización",
            r.autorizada_en,
            resolucion is not None,
            r.numero_autorizacion,
            resolucion,
        ),
        c("poliza", "Póliza del premio", None, poliza is not None, r.poliza_documento_ref or r.poliza_numero, poliza),
        c(
            "factura",
            "Factura del premio",
            factura.creada_en if factura else None,
            ruta_factura is not None,
            factura.archivo_ref if factura else None,
            ruta_factura,
        ),
        c(
            "pago_derechos",
            "Comprobante de pago de derechos",
            previo.resuelto_en if previo else None,
            bool(r.derechos_pagados),
            r.comprobante_derechos,
            f"/admin/rifas/{r.codigo}/derechos.pdf" if r.derechos_pagados else None,
        ),
        c(
            "giro_operador",
            "Comprobante de giro al operador",
            giro.girado_en if giro else None,
            soporte_giro is not None,
            giro.referencia if giro else None,
            soporte_giro,
        ),
        c(
            "reporte_previo",
            "Reporte previo al sorteo",
            reporte.generado_en if reporte else None,
            reporte is not None,
            reporte.radicado_operador if reporte else None,
            f"/admin/rifas/{r.codigo}/reporte-previo-autoridad.pdf" if reporte else None,
        ),
        # Con número aleatorio no hay acta de la lotería: la prueba del sorteo es pública.
        c("prueba_sorteo", "Prueba del sorteo", sorteo.confirmado_en if confirmado else None, confirmado, prueba)
        if azar.es_gna(r)
        else c(
            "acta_resultado",
            "Acta del resultado",
            sorteo.confirmado_en if confirmado else None,
            confirmado,
            f"/fiscalizacion/rifas/{r.codigo}/acta.pdf" if confirmado else None,
        ),
        # Un combo tiene un acta por premio; sin entrega todavía, una sola fila que dice que no hay.
        *(
            c(
                "acta_entrega",
                f"Acta de entrega · premio {a['orden']}" if a["premio_id"] else "Acta de entrega",
                a["entregado_en"],
                a["numero"] is not None,
                (f"{ruta_acta}?premio={a['premio_id']}" if a["premio_id"] else ruta_acta) if a["numero"] else None,
            )
            for a in actas or [{"premio_id": None, "orden": 1, "entregado_en": None, "numero": None}]
        ),
    ]


def ficha(db: Session, codigo: str) -> dict[str, Any]:
    r = rifa_visible(db, codigo)
    perfil = db.get(PerfilRifador, r.rifador_id)
    lots = _loterias(db)
    vendidos, valor = _ventas(db, [r.id]).get(r.id, (0, 0))
    recaudo, devoluciones = _pasarela(db, [r.id]).get(r.id, (0, 0))
    sorteo = _sorteos(db, [r.id]).get(r.id)
    fuentes = _fuentes(db, [sorteo.id]).get(sorteo.id, 0) if sorteo else 0
    liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == r.id))
    derechos = filas_derechos(db, [r])[0]
    total = _total_emitido(r)
    confirmado = sorteo is not None and sorteo.estado == EstadoSorteo.CONFIRMADO
    return {
        "codigo": r.codigo,
        "nombre": r.nombre_premio,
        "estado": r.estado,
        "estado_texto": ESTADO_TEXTO.get(r.estado, r.estado),
        "rifador": _rifador(perfil),
        "datos_legales": {
            "autorizacion": r.numero_autorizacion,
            "radicado": r.radicado,
            "loteria": azar.nombre_sorteo(r, lots.get(r.loteria_codigo or "", r.loteria_codigo)),
            "fecha_sorteo": r.fecha_sorteo,
            "valor_boleto": r.precio_boleto,
            "boletos": r.cantidad_boletos,
            "total_emitido": total,
            "premio": r.valor_premio,
            "premio_porcentaje_pb": round((r.valor_premio or 0) * 10_000 / total) if total else None,
            "poliza_vigente_hasta": r.poliza_vigente_hasta,
        },
        "ventas": {
            "vendidos": vendidos,
            "emitidos": r.cantidad_boletos,
            "recaudado": valor,
            "pasarela": recaudo,
            "diferencia": recaudo - valor,
            "devoluciones": devoluciones,
            "conciliado": recaudo == valor,
        },
        "resultado": {
            "loteria": azar.nombre_sorteo(r, lots.get(sorteo.loteria_codigo or "", sorteo.loteria_codigo))
            if sorteo
            else None,
            "transaccion": sorteo.transaccion if confirmado and sorteo else None,
            "fecha_sorteo": sorteo.fecha_sorteo if sorteo else None,
            "intento": sorteo.intento if sorteo else None,
            "premio_mayor": sorteo.numero_premio_mayor if confirmado else None,
            "serie": sorteo.serie if confirmado else None,
            "cifras": sorteo.cifras if sorteo else None,
            "boleto_ganador": _numero(db, r, sorteo.numero_ganador) if confirmado else None,
            "fuentes": fuentes,
            "confirmado_en": sorteo.confirmado_en if confirmado else None,
        }
        if sorteo
        else None,
        "es_combo": r.es_combo,
        "premios": premios.breves_de(db, r),
        "entrega": {
            "estado": proveedores.obtener("entregas").estado(db, r.codigo),
            "premios": proveedores.obtener("entregas").premios(db, r.id),
        },
        "derechos": {
            "derechos": derechos["derechos"],
            "pagado_en": derechos["pagado_en"],
            "girado_operador_en": derechos["girado_operador_en"],
            "comprobante": derechos["comprobante"],
        },
        "liquidacion": {
            "vendido": liq.ventas,
            "comision": liq.comision_causada,
            "costo_pasarela": liq.costo_pasarela,
            "neto": liq.desembolso,
            "estado_desembolso": liq.estado_desembolso,
        }
        if liq
        else None,
        "comprobantes": comprobantes(db, r, sorteo),
    }


def sorteo_confirmado(db: Session, r: Rifa) -> tuple[Sorteo, list[CapturaResultado]]:
    s = _sorteos(db, [r.id]).get(r.id)
    if s is None or s.estado != EstadoSorteo.CONFIRMADO:
        raise ErrorClover(
            "COMPROBANTE_NO_DISPONIBLE",
            "Este comprobante todavía no existe. Aparece cuando se complete el paso.",
            404,
            detalles={"rifa_codigo": r.codigo, "comprobante": "acta_resultado"},
        )
    capturas = list(
        db.scalars(select(CapturaResultado).where(CapturaResultado.sorteo_id == s.id).order_by(CapturaResultado.fuente))
    )
    return s, capturas
