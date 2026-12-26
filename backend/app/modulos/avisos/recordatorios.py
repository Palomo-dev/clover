"""«Recuérdame el sorteo»: activar, quitar y avisar el día antes.

Sale el día antes desde `avisos_sorteo_hora`. Quien lo activa cuando esa hora ya pasó lo recibe la mañana del sorteo. El
celular respeta las horas de silencio, como todo lo que no es urgente (`envios.salida_al_celular`).
"""

from datetime import datetime, time, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto
from app.modulos.acceso.modelos import Usuario
from app.modulos.avisos import servicio
from app.modulos.avisos.difusiones import cuando_es, fecha_hora, premio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import RecordatorioSorteo
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifas import azar, catalogo_publico
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos import fechas

CON_SORTEO_POR_DELANTE = (EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO)


def _cuando(db: Session, sorteo: datetime, activado: datetime) -> tuple[datetime, int] | None:
    """(cuándo avisar, días antes): el día antes o, si ya pasó, el mismo día. None si no alcanza."""
    hora = time(int(catalogo.parametro(db, "avisos_sorteo_hora", 9)))
    dia = sorteo.astimezone(reloj.ZONA_NEGOCIO).date()
    for dias in (1, 0):
        momento = datetime.combine(dia - timedelta(days=dias), hora, tzinfo=reloj.ZONA_NEGOCIO)
        if activado < momento < sorteo:
            return momento, dias
    return None


def _espera_fecha(db: Session, rifa: Rifa, fecha: datetime | None) -> bool:
    """Salió un número sin vender, o el sorteo al azar no se hizo, y todavía no hay nueva fecha."""
    if rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
        return fecha is None or fecha <= reloj.ahora()
    if rifa.estado != EstadoRifa.VENTAS_CERRADAS or not azar.es_gna(rifa):
        return False
    from app.modulos.transparencia.modelos import EstadoSorteoGna as G
    from app.modulos.transparencia.modelos import SorteoGna

    ultimo = select(SorteoGna.estado).where(SorteoGna.rifa_id == rifa.id).order_by(SorteoGna.intento.desc()).limit(1)
    return db.scalar(ultimo) in (G.NO_ARMADO, G.DETENIDO, G.SUSPENDIDO)


def _salida(db: Session, rifa: Rifa, r: RecordatorioSorteo | None) -> dict[str, Any]:
    cuando = None
    fecha = fechas.vigente(db, rifa)
    if r is not None and fecha and rifa.estado in CON_SORTEO_POR_DELANTE:
        cuando = _cuando(db, fecha, r.activado_en)
    pendiente = cuando is not None and r is not None and r.avisado_para != fecha
    texto = f"Te avisamos el {fecha_hora(cuando[0])}." if cuando and pendiente else None
    if r is not None and _espera_fecha(db, rifa, fecha):
        fecha, texto = None, "Te avisamos el día antes de la nueva fecha."
    return {
        "rifa_codigo": rifa.codigo,
        "activo": r is not None,
        "fecha_sorteo": reloj.en_zona(fecha) if fecha else None,
        "avisa_en": cuando[0] if cuando and pendiente else None,
        "texto": texto,
    }


def ver(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    rifa = catalogo_publico.rifa_publica(db, codigo)
    return _salida(db, rifa, db.get(RecordatorioSorteo, (usuario.id, rifa.id)))


def activar(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    """Idempotente: activarlo dos veces no cambia nada."""
    rifa = catalogo_publico.rifa_publica(db, codigo)
    r = db.get(RecordatorioSorteo, (usuario.id, rifa.id))
    if r is None:
        ahora = reloj.ahora()
        fecha = fechas.vigente(db, rifa)
        if not _espera_fecha(db, rifa, fecha):
            if rifa.estado not in CON_SORTEO_POR_DELANTE or fecha is None or fecha <= ahora:
                raise Conflicto("SORTEO_YA_PASO", "Esta rifa no tiene un sorteo por delante.")
            if _cuando(db, fecha, ahora) is None:
                raise Conflicto("SORTEO_MUY_CERCA", "El sorteo es hoy: ya no alcanzamos a recordártelo.")
        # Dos toques a la vez dejan un solo recordatorio.
        fila = {"usuario_id": usuario.id, "rifa_id": rifa.id, "activado_en": ahora}
        db.execute(insert(RecordatorioSorteo).values(**fila).on_conflict_do_nothing())
        db.commit()
        r = db.get(RecordatorioSorteo, (usuario.id, rifa.id))
    return _salida(db, rifa, r)


def quitar(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    rifa = catalogo_publico.rifa_publica(db, codigo)
    r = db.get(RecordatorioSorteo, (usuario.id, rifa.id))
    if r is not None:
        db.delete(r)
        db.commit()
    return _salida(db, rifa, None)


def avisar(db: Session, limite: int = 500) -> int:
    ahora = reloj.ahora()
    fecha = fechas.vigente_sql()
    filas = db.execute(
        select(RecordatorioSorteo, Rifa, fecha)
        .join(Rifa, Rifa.id == RecordatorioSorteo.rifa_id)
        .where(
            Rifa.estado.in_(CON_SORTEO_POR_DELANTE),
            fecha > ahora,
            fecha < ahora + timedelta(days=2),
            RecordatorioSorteo.avisado_para.is_distinct_from(fecha),
        )
        .order_by(fecha, RecordatorioSorteo.usuario_id)
        .with_for_update(of=RecordatorioSorteo, skip_locked=True)
    )
    hechos = 0
    for r, rifa, sorteo_en in filas.all():
        cuando = _cuando(db, sorteo_en, r.activado_en)
        if cuando is None or ahora < cuando[0]:
            continue
        # Si se activó antes y el trabajo estuvo quieto un día, dice «hoy», no «mañana».
        dias = (sorteo_en.astimezone(reloj.ZONA_NEGOCIO).date() - reloj.hoy_bogota()).days
        dia = sorteo_en.astimezone(reloj.ZONA_NEGOCIO).date()
        servicio.avisar(
            db,
            r.usuario_id,
            "sorteo_cercano",
            f"{cuando_es(dias)} el sorteo: {premio(rifa)}",
            f"Es el {fecha_hora(sorteo_en)}. Nos pediste que te lo recordáramos.",
            # La misma clave del aviso general a quien tiene boletos: el mismo día no llegan los dos.
            clave=f"sorteo_cercano:{rifa.codigo}:{dia}:{dias}",
            enlace=enlace("rifa_sorteo", rifa=rifa.codigo),
        )
        r.avisado_para = sorteo_en
        hechos += 1
        if hechos >= limite:
            break
    db.commit()
    return hechos
