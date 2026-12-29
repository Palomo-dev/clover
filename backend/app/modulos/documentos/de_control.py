"""Tu control: la constancia de autoexclusión y el informe de juego responsable, que solo lleva totales."""

from dataclasses import replace
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.documentos import personas, reportes
from app.documentos.archivos import Campo, nombre
from app.documentos.datos import fecha
from app.modulos.acceso.modelos import Usuario
from app.modulos.documentos.servicio import Listo

CAMPOS = [
    Campo("mes", "Mes", ancho=11),
    Campo("limites", "Límites puestos", "numero", 11),
    Campo("pausas", "Pausas", "numero", 10),
    Campo("autoexclusiones", "Autoexclusiones", "numero", 14),
    Campo("a_pedido", "Por soporte", "numero", 11),
    Campo("regresos", "Volvieron", "numero", 11),
    Campo("frenadas", "Compras frenadas", "numero", 12),
    Campo("frenado", "Valor frenado", "pesos", 15),
    Campo("cuentas", "Cuentas revisadas", "numero", 12),
]
MESES_MAXIMO = 24


def constancia(db: Session, usuario: Usuario) -> Listo:
    from app.modulos.juego_responsable import servicio
    from app.modulos.juego_responsable.modelos import Autoexclusion

    ex = servicio.autoexclusion_de(db, usuario) or db.scalar(
        select(Autoexclusion)
        .where(Autoexclusion.usuario_id == usuario.id)
        .order_by(Autoexclusion.inicio.desc())
        .limit(1)
    )
    if ex is None:
        raise NoEncontrado("No tienes una autoexclusión.", "AUTOEXCLUSION_NO_ENCONTRADA")
    return de_codigo(db, ex.codigo)


def de_codigo(db: Session, codigo: str) -> Listo:
    from app.modulos.juego_responsable import comun
    from app.modulos.juego_responsable.modelos import Autoexclusion, Origen, Plazo

    ex = db.scalar(select(Autoexclusion).where(Autoexclusion.codigo == codigo.upper()))
    if ex is None:
        raise NoEncontrado("No encontramos esa autoexclusión.", "AUTOEXCLUSION_NO_ENCONTRADA")
    u = db.get(Usuario, ex.usuario_id)
    assert u is not None
    ayuda = comun.texto_linea(str(comun.parametro(db, "juego_linea_ayuda", u.pais)))
    por_soporte = ex.origen == Origen.SOPORTE

    def hacer() -> bytes:
        return personas.constancia_autoexclusion(
            ex.codigo,
            f"{u.nombres or ''} {u.apellidos or ''}".strip() or u.codigo,
            ex.documento_final,
            comun.NOMBRE_PLAZO[Plazo(ex.plazo)].capitalize(),
            ex.inicio,
            ex.fin,
            "La propia persona, con ayuda de soporte y un código"
            if por_soporte
            else "La propia persona, con un código",
            ayuda,
            ex.terminada_en,
        )

    return Listo(nombre("constancia", ex.codigo, ext="pdf"), hacer)


def informe(db: Session, formato: str, desde: date, hasta: date, codigo_pais: str, quien: str) -> Listo:
    from app.modulos.internacional.modelos import Pais
    from app.modulos.juego_responsable import comun, panel
    from app.modulos.juego_responsable.modelos import Periodo

    if hasta < desde:
        raise ErrorClover("FECHAS_INVALIDAS", "La fecha final va después de la inicial.", 422)
    if (hasta.year - desde.year) * 12 + hasta.month - desde.month >= MESES_MAXIMO:
        raise ErrorClover("PERIODO_MUY_LARGO", f"Elige máximo {MESES_MAXIMO} meses.", 422)
    pais = db.get(Pais, codigo_pais.upper())
    if pais is None:
        raise NoEncontrado("No encontramos ese país.", "PAIS_NO_ENCONTRADO")
    # El valor frenado va en la moneda del país; en Colombia, en pesos como los demás informes.
    campos = CAMPOS
    if pais.moneda != "COP":
        campos = [
            replace(c, titulo=f"{c.titulo} ({pais.moneda})", tipo="numero") if c.tipo == "pesos" else c for c in CAMPOS
        ]
    inicio = desde.replace(day=1)
    fin = comun.siguiente(Periodo.MES, hasta.replace(day=1))

    def hacer() -> bytes:
        filas = panel.filas_informe(db, pais, comun.medianoche(inicio), comun.medianoche(fin))
        for f in filas:
            f["mes"] = f"{f['mes']:%m/%Y}"
        return reportes.generar(
            formato,
            f"Juego responsable · {pais.nombre}",
            campos,
            filas,
            codigo=f"JR-{pais.codigo}-{reloj.hoy_bogota():%Y%m%d}",
            periodo=f"{fecha(inicio)} a {fecha(min(reloj.hoy_bogota(), fin - timedelta(days=1)))}",
            quien=quien,
            cuando=reloj.ahora(),
            nota="Solo totales: sin nombres, códigos ni documentos de nadie.",
            resumen=[
                ("Límites puestos", str(sum(f["limites"] for f in filas))),
                ("Pausas", str(sum(f["pausas"] for f in filas))),
                ("Autoexclusiones", str(sum(f["autoexclusiones"] for f in filas))),
                ("Compras frenadas", str(sum(f["frenadas"] for f in filas))),
            ],
        )

    return Listo(nombre("juego-responsable", pais.codigo, inicio, hasta, ext=formato), hacer)
