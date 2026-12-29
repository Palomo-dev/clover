"""El respaldo de entrega (RC-…), cómo se eligió un regalo (RG-…) y el reporte de respaldos para el equipo."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto
from app.documentos import personas, reportes
from app.documentos.archivos import Campo, nombre
from app.documentos.datos import pesos
from app.modulos.documentos import armar
from app.modulos.documentos.servicio import Listo, activo, en_lista
from app.modulos.rifas.modelos import Rifa

CAMPOS_RESPALDOS = [
    Campo("codigo", "Respaldo", ancho=12),
    Campo("rifa", "Rifa", ancho=11),
    Campo("premio", "Premio", ancho=28),
    Campo("estado", "Estado", ancho=20),
    Campo("activado", "Activo desde", "fecha", 13),
    Campo("cubre", "Cubre hasta", "pesos", 15),
    Campo("usos", "Usos", "numero", 7),
    Campo("comprado", "Clover compró", "pesos", 15),
    Campo("de_ventas", "De las ventas", "pesos", 15),
    Campo("de_fondo", "Del fondo", "pesos", 15),
    Campo("cobrado", "Pagó el rifador", "pesos", 15),
]


def respaldo(db: Session, codigo: str) -> Listo:
    """El certificado público. Solo existe si Clover lo emitió; con póliza de una aseguradora no hay respaldo."""
    from app.modulos.respaldo import servicio

    r, rifa = servicio.emitido(db, codigo)
    estado = servicio.ESTADO_PUBLICO[servicio.R(r.estado)][1]
    emitido = armar.dia(r.activado_en)
    assert emitido is not None

    def hacer() -> bytes:
        d = armar.rifa(db, rifa)
        d.respaldo, d.entrega_dias = r.codigo, r.dias_entrega
        return personas.respaldo(d, emitido, estado)

    return Listo(nombre("respaldo", r.codigo, ext="pdf"), hacer)


def regalo(db: Session, codigo: str) -> Listo:
    from app.modulos.regalos import servicio, vistas

    r = servicio.por_codigo(db, codigo)
    if r.elegidos_en is None:
        raise Conflicto("REGALO_SIN_ELEGIR", "Este regalo todavía no se ha elegido.")
    rifa = servicio.rifa_de(db, r)

    def hacer() -> bytes:
        azar = str(r.numero_aleatorio)
        assert r.lista_cerrada_en and r.azar_en and r.huella_lista
        return personas.prueba_regalo(
            armar.rifa(db, rifa),
            codigo=r.codigo,
            regalo=servicio.titulo(r),
            cuantos=r.cantidad,
            participaron=r.participantes or 0,
            cerrada=r.lista_cerrada_en,
            azar_en=r.azar_en,
            azar=" ".join(azar[i : i + 4] for i in range(0, len(azar), 4)),
            ganan=[
                (g.puesto, g.alias if g.estado != "vencido" else f"{g.alias} (no dejó sus datos)", g.boleto)
                for g in vistas.ganadores(db, r)
            ],
            huella_lista=r.huella_lista,
        )

    return Listo(nombre("prueba-regalo", r.codigo, ext="pdf"), hacer)


def lista(db: Session, r: Rifa) -> list[dict[str, Any]]:
    """El renglón del respaldo de una rifa, si Clover la respalda."""
    if not activo("respaldo"):
        return []
    from app.modulos.respaldo import servicio

    b = servicio.bloque(db, r)
    if b is None or b["tipo"] != "respaldo" or not b["vigente"]:
        return []
    return [
        en_lista(
            "respaldo",
            "Respaldo de entrega",
            f"Clover responde hasta {pesos(b['cubre_hasta'], r.moneda)} si el rifador no entrega.",
            f"/respaldos/{b['codigo']}/documento",
            lambda: respaldo(db, b["codigo"]),
        )
    ]


def lista_regalos(db: Session, r: Rifa) -> list[dict[str, Any]]:
    if not activo("regalos"):
        return []
    from app.modulos.regalos.modelos import Ronda
    from app.modulos.regalos.servicio import titulo

    rondas = db.scalars(
        select(Ronda).where(Ronda.rifa_id == r.id, Ronda.elegidos_en.is_not(None)).order_by(Ronda.consecutivo)
    )
    return [
        en_lista(
            f"regalo_{x.consecutivo}",
            f"Cómo se eligió el regalo {x.codigo}",
            f"{titulo(x)}. La lista sellada, el número al azar y los puestos.",
            f"/regalos/{x.codigo}/documento",
            lambda codigo=x.codigo: regalo(db, codigo),
        )
        for x in rondas
    ]


def reporte_respaldos(db: Session, formato: str, quien: str) -> Listo:
    from app.modulos.respaldo import casos, fondo

    def hacer() -> bytes:
        filas = casos.filas_reporte(db)
        return reportes.generar(
            formato,
            "Respaldos de entrega",
            CAMPOS_RESPALDOS,
            filas,
            codigo=f"RR-{reloj.hoy_bogota():%Y%m%d}",
            periodo="Todos los respaldos emitidos",
            quien=quien,
            cuando=reloj.ahora(),
            nota="El respaldo de entrega Clover no es un seguro ni una póliza.",
            resumen=[
                ("Respaldos", str(len(filas))),
                ("Usados", str(sum(1 for f in filas if f["usos"]))),
                ("Clover compró", pesos(sum(f["comprado"] for f in filas))),
                ("En el fondo", pesos(fondo.saldo(db))),
            ],
        )

    return Listo(nombre("respaldos", reloj.hoy_bogota(), ext=formato), hacer)
