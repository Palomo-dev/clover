"""Contrato público del módulo sorteos (cierre real de una rifa: R15, R17, A6 y C11).

    cerrar_ventas(db, codigo, actor) -> dict                 # A6: cierra ventas, reporte previo, sorteo 1
    cerrar_ventas_vencidas(db) -> int                        # trabajo: rifas en venta con el cierre vencido
    reenviar_reporte(db, codigo, actor) -> dict              # A6: manda ya el reporte previo sin radicado
    capturar_resultado(db, sorteo_id, datos, actor) -> dict  # A6: fuente 1 o 2 (se puede reemplazar)
    confirmar_resultado(db, sorteo_id, actor) -> dict        # A6: tercera persona; ganador o no vendido
    pedir_confirmacion(db, sorteo_id, responsable, nota, actor)  # A6: le avisa a quien puede confirmar
    pedir_nueva_captura(db, sorteo_id, fuente, nota, actor)  # A6: marca la captura; no cuenta hasta reemplazarla
    listar_sorteos(db, estado=None) / detalle_sorteo(db, sorteo_id, usuario)
    por_atender(db) -> list[tuple]                           # A6: lo que espera a una persona, para el menú
    calendario(db, mes) -> list[dict]                        # A6: días del mes con sorteos y pendientes
    validar_correccion(db, sorteo_id, datos, actor) -> dict  # A6: doble aprobación «sorteo.corregir» (pedir)
    aplicar_correccion(db, aprobacion, actor) -> dict        # A6: al aprobar; no hace commit
    resultado_publico(db, codigo, usuario=None) -> dict      # C11 (público; con sesión, «tus números»)
    sorteo_rifador(db, codigo, rifador) -> dict              # R15 (solo el dueño)
    liquidar(db, codigo, actor) -> dict                      # R17 / A6: liquidación con asientos
    ver_liquidacion(db, codigo, rifador=None) -> dict

Un sorteo con número aleatorio (`tipo = 'gna'`) no se captura, confirma ni corrige aquí: el resultado lo aplica
`sorteos/aleatorio.py` cuando el módulo `transparencia` recibe el número con su prueba.

Las operaciones de escritura hacen commit al final. Los boletos pasan a ganador / no ganador con
`resolver_boletos` (UPDATE validado con MAQUINA_BOLETO), única escritura sobre tablas de boletos.
"""

import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

import structlog
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.core import eventos, proveedores, reloj, validacion
from app.core.dinero import en_su_moneda, formato_pb, formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.aprobaciones.servicio import MINIMO_DETALLE_RECHAZO_LIBRE
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos import numeros
from app.modulos.boletos.modelos import MAQUINA_BOLETO, Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Loteria
from app.modulos.catalogo.servicio import Parametros
from app.modulos.operador import servicio as operador
from app.modulos.operador.modelos import EstadoTramite, TipoTramite, TramiteOperador
from app.modulos.pagos import servicio as pagos
from app.modulos.rifadores.modelos import CuentaBancaria, TipoCuenta
from app.modulos.rifas import azar, ciclo, garantias, premios, reglas
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, Rifa, TipoSorteo
from app.modulos.sorteos import fechas
from app.modulos.sorteos.esquemas import SolicitudCaptura
from app.modulos.sorteos.modelos import (
    MAQUINA_SORTEO,
    CapturaResultado,
    ConfirmadoComo,
    Duda,
    EstadoDesembolso,
    EstadoSorteo,
    Liquidacion,
    OrigenCaptura,
    ReporteVentas,
    ResultadoSorteo,
    Sorteo,
)

log = structlog.get_logger("clover.sorteos")

REGLA_SORTEAR_DE_NUEVO = "sortear_de_nuevo"
# Mínimo de la nota escrita de «pedir nueva captura»: el mismo mínimo general de los motivos del panel.
MINIMO_NOTA = MINIMO_DETALLE_RECHAZO_LIBRE
NOTA_DESEMBOLSO = "Se desembolsa cuando la entrega del premio esté registrada."
CONFIRMADO_POR_PUBLICO = "Equipo de sorteos de Clover, en dos fuentes distintas"
CONFIRMADO_POR_LA_PRUEBA = "La prueba del número aleatorio, que cualquiera puede comprobar"
RAZON_SIN_CAPTURA = (
    "Este sorteo usa un número aleatorio: el número llega solo, con su prueba. Nadie lo captura ni lo confirma."
)
_PALABRA_CIFRAS = {2: "dos", 3: "tres", 4: "cuatro"}
_ESTADOS_LIQUIDABLES = {EstadoRifa.SORTEADA, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA}
CONFIRMADO_POR_CLOVER = "Clover, en dos fuentes distintas"
CONFIRMADO_POR_UNA_PERSONA = "Una persona del equipo de Clover, con el resultado oficial"
MOTIVOS_REEMPLAZO = ("nueva_captura", "nueva_lectura", "correccion")
ACCION_CORREGIR = "sorteo.corregir"
# Estados de la rifa en los que se puede corregir un resultado confirmado (aún sin entrega ni liquidación).
_ESTADOS_CORREGIBLES = {EstadoRifa.SORTEADA, EstadoRifa.GANADOR_NO_VENDIDO}
_TEXTO_DESEMBOLSO = {
    EstadoDesembolso.ESPERA_ENTREGA: "Espera la entrega del premio",
    EstadoDesembolso.PENDIENTE_APROBACION: "En revisión",
    EstadoDesembolso.TRANSFERIDO: "Transferido",
}


# ---- Utilidades -----------------------------------------------------------------------------------


def _bogota(instante: datetime | None) -> datetime | None:
    return instante.astimezone(reloj.ZONA_NEGOCIO) if instante else None


def _fecha(instante: datetime) -> str:
    return f"{instante.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}"


def _hora(instante: datetime) -> str:
    return f"{instante.astimezone(reloj.ZONA_NEGOCIO):%H:%M}"


def _params_rifa(db: Session, rifa: Rifa) -> Parametros:
    """Los parámetros congelados al pagar; si la rifa no los tiene, los vigentes."""
    if rifa.parametros_congelados:
        return catalogo.parametros_desde_dict(rifa.parametros_congelados)
    return catalogo.parametros(db)


def _nombre_loteria(db: Session, codigo: str | None) -> str:
    lot = db.get(Loteria, codigo) if codigo else None
    return lot.nombre if lot else (codigo or "")


def _nombre_del_sorteo(db: Session, sorteo: Sorteo) -> str:
    """La lotería o «Número aleatorio»."""
    return azar.NOMBRE if sorteo.tipo == TipoSorteo.GNA else _nombre_loteria(db, sorteo.loteria_codigo)


def persona(db: Session, usuario_id: uuid.UUID | None) -> dict[str, str] | None:
    if usuario_id is None:
        return None
    u = db.get(Usuario, usuario_id)
    if u is None:
        return {"id": str(usuario_id), "nombre": "Usuario"}
    nombre = " ".join(p for p in (u.nombres, u.apellidos) if p) or u.alias or u.codigo
    return {"id": str(u.id), "nombre": nombre}


def _regla_de(sorteo: Sorteo) -> dict[str, Any]:
    """La regla copiada al crear el sorteo; los sorteos sin regla usan las últimas `cifras` del número."""
    return sorteo.regla or {"partes": [{"fuente": "numero", "ultimas": sorteo.cifras}]}


def _ganador_de(sorteo: Sorteo, numero_premio_mayor: str, serie: str) -> int:
    return catalogo.numero_ganador(_regla_de(sorteo), numero_premio_mayor, serie)


def _cifras_txt(sorteo: Sorteo, numero: int) -> str:
    """Las cifras que cuentan, tal como salen del premio mayor: 5427 en rifa de 1.000 → «427»."""
    return str(numero).rjust(sorteo.cifras, "0")


def _fmt(db: Session, rifa: Rifa, numero: int) -> str:
    """Número de boleto con el ancho de la rifa: «0427» (o «75427» en una de 100.000)."""
    return numeros.formato_numero(numero, rifa.cantidad_boletos)


def _regla(db: Session, rifa: Rifa, sorteo: Sorteo) -> str:
    if sorteo.tipo == TipoSorteo.GNA:
        return azar.como_se_elige(_params_rifa(db, rifa), rifa.cantidad_boletos, _fecha(sorteo.fecha_sorteo))
    loteria = _nombre_loteria(db, sorteo.loteria_codigo)
    partes = _regla_de(sorteo)["partes"]
    if len(partes) != 1 or partes[0]["fuente"] != "numero":
        return (
            f"El ganador es el boleto que coincide con {catalogo.descripcion_regla(_regla_de(sorteo))} "
            f"de la {loteria} del {_fecha(sorteo.fecha_sorteo)}."
        )
    palabra = _PALABRA_CIFRAS.get(sorteo.cifras, str(sorteo.cifras))
    cuales = f"cuyas {palabra} cifras" if sorteo.cifras >= 4 else f"cuyas últimas {palabra} cifras"
    return (
        f"El ganador es el boleto {cuales} coinciden con las del premio mayor de la "
        f"{_nombre_loteria(db, sorteo.loteria_codigo)} del {_fecha(sorteo.fecha_sorteo)}."
    )


def como_se_gana(db: Session, rifa: Rifa) -> str:
    """«las 2 últimas cifras del premio mayor»."""
    return catalogo.descripcion_regla(catalogo.regla_para(_params_rifa(db, rifa), rifa.cantidad_boletos or 0))


def _regla_no_vendido(db: Session, rifa: Rifa) -> str:
    if azar.es_gna(rifa):
        return azar.regla_no_vendido(_params_rifa(db, rifa))
    loteria = _nombre_loteria(db, rifa.loteria_codigo)
    if _params_rifa(db, rifa).regla_ganador_no_vendido == REGLA_SORTEAR_DE_NUEVO:
        return (
            "Si el número ganador no se vendió, el premio se sortea de nuevo entre los boletos "
            f"vendidos con el siguiente sorteo de la {loteria}."
        )
    return "Si el número ganador no se vendió, Clover decide cómo sigue la rifa y te avisa."


def rifa_por_id(db: Session, rifa_id: uuid.UUID) -> Rifa:
    rifa = db.get(Rifa, rifa_id)
    if rifa is None:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def sorteo_por_id(db: Session, sorteo_id: uuid.UUID, bloquear: bool = False) -> Sorteo:
    q = select(Sorteo).where(Sorteo.id == sorteo_id)
    if bloquear:
        q = q.with_for_update()
    sorteo = db.scalar(q)
    if sorteo is None:
        raise NoEncontrado("No encontramos ese sorteo.", "SORTEO_NO_ENCONTRADO")
    return sorteo


def _sorteos_de(db: Session, rifa_id: uuid.UUID) -> list[Sorteo]:
    return list(db.scalars(select(Sorteo).where(Sorteo.rifa_id == rifa_id).order_by(Sorteo.intento)))


def capturas_de(db: Session, sorteo_id: uuid.UUID) -> dict[int, CapturaResultado]:
    filas = db.scalars(select(CapturaResultado).where(CapturaResultado.sorteo_id == sorteo_id))
    return {c.fuente: c for c in filas}


def comparar(uno: Any, dos: Any) -> list[dict[str, str | None]]:
    """Diferencias entre dos capturas (filas o dicts): número y serie siempre; número y fecha del sorteo de
    la lotería solo cuando las dos fuentes los traen."""

    def val(c: Any, campo: str) -> Any:
        return c.get(campo) if isinstance(c, dict) else getattr(c, campo)

    salida: list[dict[str, str | None]] = []
    for campo in ("numero_premio_mayor", "serie"):
        a, b = val(uno, campo), val(dos, campo)
        if a != b:
            salida.append({"campo": campo, "fuente_1": a, "fuente_2": b})
    for campo in ("numero_sorteo_loteria", "fecha_sorteo_loteria"):
        a, b = val(uno, campo), val(dos, campo)
        if a is not None and b is not None and str(a) != str(b):
            salida.append({"campo": campo, "fuente_1": str(a), "fuente_2": str(b)})
    return salida


def diferencias(capturas: dict[int, CapturaResultado]) -> list[dict[str, str | None]] | None:
    """None si falta una fuente; lista vacía si coinciden."""
    if 1 not in capturas or 2 not in capturas:
        return None
    return comparar(capturas[1], capturas[2])


def pendientes_de_recaptura(capturas: dict[int, CapturaResultado]) -> list[int]:
    """Fuentes con nueva captura pedida: no cuentan para confirmar hasta que se reemplacen."""
    return sorted(f for f, c in capturas.items() if c.nueva_captura_pedida_en is not None)


def _fecha_del_sorteo(sorteo: Sorteo) -> date:
    return sorteo.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date()


def _exigir_fecha_loteria(sorteo: Sorteo, fecha: date | str | None) -> date | None:
    """La fecha del sorteo de la lotería, si llega, es la del sorteo de la rifa (en Bogotá)."""
    if fecha is None:
        return None
    if isinstance(fecha, str):
        fecha = date.fromisoformat(fecha)
    esperada = _fecha_del_sorteo(sorteo)
    if fecha != esperada:
        raise ErrorClover(
            "FECHA_SORTEO_NO_COINCIDE",
            f"La fecha del sorteo de la lotería debe ser la del sorteo de esta rifa: {esperada:%d/%m/%Y}.",
            422,
            detalles={"esperada": esperada.isoformat(), "recibida": fecha.isoformat()},
        )
    return fecha


def _reporte_dict(rep: ReporteVentas | None) -> dict[str, Any] | None:
    if rep is None:
        return None
    return {
        "emitidos": rep.emitidos,
        "vendidos": rep.vendidos,
        "no_vendidos": rep.no_vendidos,
        "anulados": rep.anulados,
        "recaudo": rep.recaudo,
        "porcentaje_vendido": (rep.vendidos * 100) // rep.emitidos if rep.emitidos else 0,
        "radicado_operador": rep.radicado_operador,
        "enviado_al_operador": rep.radicado_operador is not None,
        "generado_en": _bogota(rep.generado_en),
    }


def _reporte(db: Session, rifa_id: uuid.UUID) -> ReporteVentas | None:
    return db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == rifa_id))


def separacion_rifa(db: Session, rifa: Rifa, actor: Any, que: str) -> None:
    """Quien aprobó la rifa no envía su reporte previo, no captura ni confirma su resultado."""
    if actor is not None and actor.id in ciclo.quien_aprobo(db, rifa.id):
        raise ErrorClover(
            "SEPARACION_DE_FUNCIONES",
            f"No puedes {que}: aprobaste esta rifa. Lo hace alguien de Clover que no la aprobó.",
            403,
        )


# ---- Cierre de ventas y reporte previo --------------------------------------------------------------


def _enviar_reporte(db: Session, rifa: Rifa, rep: ReporteVentas, actor: Any) -> None:
    """Manda el reporte al operador. Si no responde, queda sin radicado y se le insiste solo hasta que lo reciba."""
    vendidos = sorted(
        db.scalars(select(Boleto.numero).where(Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO))
    )
    datos = {
        "rifa": rifa.codigo,
        "referencia": f"{rifa.codigo}-previo",  # la misma en todos los intentos: el operador reconoce uno repetido
        "intento": 1,
        "autorizacion": rifa.numero_autorizacion,
        "tipo_sorteo": rifa.tipo_sorteo,
        "loteria": rifa.loteria_codigo,
        "fecha_sorteo": rifa.fecha_sorteo.isoformat() if rifa.fecha_sorteo else None,
        "emitidos": rep.emitidos,
        "vendidos": rep.vendidos,
        "no_vendidos": rep.no_vendidos,
        "anulados": rep.anulados,
        "recaudo": rep.recaudo,
        "numeros_vendidos": vendidos,
    }
    tramite = operador.tramitar_o_insistir(
        db, rifa.modo_operador, TipoTramite.REPORTAR_BOLETERIA, datos, rifa.id, rifa.rifador_id, actor
    )
    if tramite is None:
        return
    if tramite.estado == EstadoTramite.FALLIDO:
        codigo = tramite.respuesta.get("codigo")
        log.warning("reporte_previo_sin_enviar", rifa=rifa.codigo, codigo=codigo)
        auditoria.registrar(db, "reporte_ventas.envio_fallido", "rifa", rifa.codigo, actor, {"codigo": codigo})
        return
    rep.radicado_operador = tramite.radicado


def al_recibir_operador(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de `operador.recibido`: el reporte previo que no había salido ya tiene su radicado."""
    if datos["tipo"] != TipoTramite.REPORTAR_BOLETERIA:
        return
    rep = _reporte(db, uuid.UUID(datos["rifa_id"]))
    if rep is not None:
        rep.radicado_operador = datos["radicado"]


def _cerrar(db: Session, codigo: str, actor: Any) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    if rifa.estado != EstadoRifa.EN_VENTA:
        raise Conflicto("RIFA_NO_EN_VENTA", "Solo se cierran las ventas de una rifa en venta.")
    ahora = reloj.ahora()
    if rifa.cierre_ventas_en is None or ahora < rifa.cierre_ventas_en:
        cierre = rifa.cierre_ventas_en
        texto = f"el {_fecha(cierre)} a las {_hora(cierre)}" if cierre else "en la fecha programada"
        raise Conflicto(
            "CIERRE_ANTICIPADO",
            f"Todavía no puedes cerrar las ventas. Cierran {texto}.",
            detalles={"cierre_ventas_en": _bogota(cierre).isoformat() if cierre else None},
        )
    separacion_rifa(db, rifa, actor, "cerrar las ventas ni enviar el reporte previo de esta rifa")

    reservas = numeros.cerrar_reservas_activas(db, rifa.id, "cierre_de_ventas")
    vendidos, recaudo = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))
    anulados = (
        db.scalar(
            select(func.count())
            .select_from(Boleto)
            .where(Boleto.rifa_id == rifa.id, Boleto.estado == EstadoBoleto.ANULADO)
        )
        or 0
    )
    emitidos = rifa.cantidad_boletos or 0
    rep = ReporteVentas(
        rifa_id=rifa.id,
        emitidos=emitidos,
        vendidos=vendidos,
        no_vendidos=emitidos - vendidos,
        anulados=anulados,
        recaudo=recaudo,
        generado_en=ahora,
        generado_por=getattr(actor, "id", None),
    )
    db.add(rep)
    db.flush()
    _enviar_reporte(db, rifa, rep, actor)

    ciclo.cambiar_estado(
        db,
        rifa,
        EstadoRifa.VENTAS_CERRADAS,
        actor,
        motivo="cierre_de_ventas",
        datos={"vendidos": vendidos, "emitidos": emitidos, "reservas_cerradas": reservas},
    )
    params = _params_rifa(db, rifa)
    sorteo = Sorteo(
        rifa_id=rifa.id,
        tipo=rifa.tipo_sorteo,
        intento=1,
        loteria_codigo=rifa.loteria_codigo,
        fecha_sorteo=rifa.fecha_sorteo,
        cifras=catalogo.cifras_para(params, emitidos),
        regla=None if azar.es_gna(rifa) else catalogo.regla_para(params, emitidos),
        estado=EstadoSorteo.PROGRAMADO,
    )
    db.add(sorteo)
    db.flush()
    auditoria.registrar(
        db,
        "reporte_ventas.generado",
        "rifa",
        rifa.codigo,
        actor,
        {
            "emitidos": emitidos,
            "vendidos": vendidos,
            "no_vendidos": emitidos - vendidos,
            "anulados": anulados,
            "recaudo": recaudo,
            "radicado": rep.radicado_operador,
            "sorteo_id": str(sorteo.id),
        },
    )
    return {
        "rifa_codigo": rifa.codigo,
        "estado": rifa.estado,
        "ventas_cerradas_en": _bogota(ahora),
        "reservas_cerradas": reservas,
        "reporte": _reporte_dict(rep),
        "sorteo_id": str(sorteo.id),
        "fecha_sorteo": _bogota(sorteo.fecha_sorteo),
        "cifras": sorteo.cifras,
        "mensaje": (
            f"Cerramos las ventas: {vendidos} de {emitidos} boletos vendidos. "
            + (
                "La lista de boletos vendidos quedó guardada antes del sorteo."
                if garantias.es_verificada(rifa)
                else "El reporte previo ya está en el operador."
                if rep.radicado_operador
                else "El operador no respondió: le volvemos a mandar el reporte previo hasta que lo reciba."
            )
        ),
    }


def cerrar_ventas(db: Session, codigo: str, actor: Any) -> dict[str, Any]:
    salida = _cerrar(db, codigo, actor)
    db.commit()
    return salida


def cerrar_ventas_vencidas(db: Session) -> int:
    """Trabajo: cierra todas las rifas en venta cuyo cierre ya pasó. Idempotente; hace su commit."""
    codigos = list(
        db.scalars(
            select(Rifa.codigo).where(Rifa.estado == EstadoRifa.EN_VENTA, Rifa.cierre_ventas_en <= reloj.ahora())
        )
    )
    cerradas = 0
    for codigo in codigos:
        try:
            _cerrar(db, codigo, None)
            db.commit()
            cerradas += 1
        except ErrorClover as e:
            db.rollback()
            log.warning("cierre_automatico_fallido", rifa=codigo, codigo=e.codigo)
        except Exception:  # sea lo que sea, no frena el cierre de las demás: esta se intenta de nuevo en la otra vuelta
            db.rollback()
            log.exception("cierre_automatico_con_error", rifa=codigo)
    return cerradas


def reenviar_reporte(db: Session, codigo: str, actor: Any) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    rep = _reporte(db, rifa.id)
    if rep is None:
        raise Conflicto("SIN_REPORTE_PREVIO", "Esta rifa todavía no tiene reporte previo: primero cierra las ventas.")
    if garantias.es_verificada(rifa):
        raise Conflicto("SIN_OPERADOR", "Esta rifa no pasa por un operador: no hay a quién enviarle el reporte.")
    if rep.radicado_operador:
        raise Conflicto("REPORTE_YA_ENVIADO", "El reporte previo ya está en el operador.")
    separacion_rifa(db, rifa, actor, "enviar el reporte previo de esta rifa")
    _enviar_reporte(db, rifa, rep, actor)
    db.commit()
    salida = _reporte_dict(rep)
    assert salida is not None
    return salida


# ---- Captura del resultado y confirmación ----------------------------------------------------------


def exigir_hora_del_sorteo(db: Session, sorteo: Sorteo) -> None:
    if reloj.ahora() < sorteo.fecha_sorteo:
        raise Conflicto(
            "RESULTADO_ANTES_DEL_SORTEO",
            f"Todavía no hay resultado: la {_nombre_loteria(db, sorteo.loteria_codigo)} juega el "
            f"{_fecha(sorteo.fecha_sorteo)} a las {_hora(sorteo.fecha_sorteo)}.",
            detalles={"fecha_sorteo": _bogota(sorteo.fecha_sorteo).isoformat()},  # type: ignore[union-attr]
        )


def _exigir_loteria(sorteo: Sorteo) -> None:
    if sorteo.tipo == TipoSorteo.GNA:
        raise Conflicto("SORTEO_SIN_CAPTURA", RAZON_SIN_CAPTURA)


def exigir_programado(sorteo: Sorteo) -> None:
    _exigir_loteria(sorteo)
    if sorteo.estado != EstadoSorteo.PROGRAMADO:
        raise Conflicto(
            "SORTEO_CONFIRMADO",
            "Este resultado ya está confirmado. Corregirlo pide doble aprobación y motivo.",
        )


def capturar_resultado(db: Session, sorteo_id: uuid.UUID, datos: dict[str, Any], actor: Any) -> dict[str, Any]:
    sorteo = sorteo_por_id(db, sorteo_id, bloquear=True)
    exigir_programado(sorteo)
    exigir_hora_del_sorteo(db, sorteo)
    rifa = rifa_por_id(db, sorteo.rifa_id)
    separacion_rifa(db, rifa, actor, "capturar el resultado de esta rifa")
    fuente = int(datos["fuente"])
    otra = 2 if fuente == 1 else 1
    capturas = capturas_de(db, sorteo.id)
    if otra in capturas and capturas[otra].capturado_por == actor.id:
        raise ErrorClover(
            "SEPARACION_DE_FUNCIONES",
            f"Ya capturaste la fuente {otra}. La fuente {fuente} la captura otra persona.",
            403,
        )
    nuevos = _datos_captura(sorteo, datos)
    guardar_captura(db, sorteo, rifa, capturas, fuente, nuevos, actor, actor.id, reloj.ahora(), "nueva_captura")
    db.flush()
    auditoria.registrar(
        db,
        "sorteo.fuente_capturada",
        "sorteo",
        sorteo.id,
        actor,
        {"rifa": rifa.codigo, "fuente": fuente, **nuevos},
    )
    db.commit()
    return detalle_sorteo(db, sorteo.id, actor)


def _datos_captura(sorteo: Sorteo, datos: dict[str, Any]) -> dict[str, Any]:
    numero_sorteo = (datos.get("numero_sorteo_loteria") or "").strip() or None
    return {
        "nombre_fuente": datos["nombre_fuente"].strip(),
        "numero_premio_mayor": datos["numero_premio_mayor"],
        "serie": datos["serie"],
        "evidencia_ref": datos["evidencia_ref"].strip(),
        "numero_sorteo_loteria": numero_sorteo,
        "fecha_sorteo_loteria": _exigir_fecha_loteria(sorteo, datos.get("fecha_sorteo_loteria")),
    }


def _foto_captura(c: CapturaResultado) -> dict[str, Any]:
    """Todos los datos de una captura, para la bitácora (no lleva datos sensibles)."""
    return {
        "nombre_fuente": c.nombre_fuente,
        "numero_premio_mayor": c.numero_premio_mayor,
        "serie": c.serie,
        "evidencia_ref": c.evidencia_ref,
        "numero_sorteo_loteria": c.numero_sorteo_loteria,
        "fecha_sorteo_loteria": c.fecha_sorteo_loteria.isoformat() if c.fecha_sorteo_loteria else None,
        "origen": c.origen,
        "lectura_id": str(c.lectura_id) if c.lectura_id else None,
        "capturado_por": str(c.capturado_por) if c.capturado_por else None,
        "capturado_en": c.capturado_en.isoformat(),
        "nueva_captura_pedida_en": c.nueva_captura_pedida_en.isoformat() if c.nueva_captura_pedida_en else None,
        "nueva_captura_pedida_por": str(c.nueva_captura_pedida_por) if c.nueva_captura_pedida_por else None,
        "nueva_captura_nota": c.nueva_captura_nota,
    }


def guardar_captura(
    db: Session,
    sorteo: Sorteo,
    rifa: Rifa,
    capturas: dict[int, CapturaResultado],
    fuente: int,
    nuevos: dict[str, Any],
    actor: Any,
    capturado_por: uuid.UUID | None,
    capturado_en: datetime,
    motivo: str,
) -> None:
    """Con `lectura_id` la leyó Clover; si no, la escribió una persona. Crea la captura o reemplaza la que había: no
    se edita, la anterior queda completa en la bitácora («sorteo.captura_reemplazada») y de ahí sale `anteriores`."""
    lectura = nuevos.get("lectura_id")
    nuevos = {**nuevos, "lectura_id": lectura, "origen": OrigenCaptura.CLOVER if lectura else OrigenCaptura.PERSONA}
    previa = capturas.get(fuente)
    if previa is None:
        nueva = CapturaResultado(
            sorteo_id=sorteo.id, fuente=fuente, capturado_por=capturado_por, capturado_en=capturado_en, **nuevos
        )
        db.add(nueva)
        capturas[fuente] = nueva
        return
    auditoria.registrar(
        db,
        "sorteo.captura_reemplazada",
        "sorteo",
        sorteo.id,
        actor,
        {"rifa": rifa.codigo, "fuente": fuente, "motivo": motivo, "anterior": _foto_captura(previa)},
    )
    for campo, valor in nuevos.items():
        setattr(previa, campo, valor)
    previa.capturado_por = capturado_por
    previa.capturado_en = capturado_en
    previa.nueva_captura_pedida_en = None
    previa.nueva_captura_pedida_por = None
    previa.nueva_captura_nota = None


def pedir_nueva_captura(db: Session, sorteo_id: uuid.UUID, fuente: int, nota: str, actor: Any) -> dict[str, Any]:
    """A6 · Quien confirma (o un superadministrador) pide capturar de nuevo una fuente. La captura queda
    marcada y no cuenta para confirmar hasta que alguien la reemplace."""
    sorteo = sorteo_por_id(db, sorteo_id, bloquear=True)
    exigir_programado(sorteo)
    rifa = rifa_por_id(db, sorteo.rifa_id)
    separacion_rifa(db, rifa, actor, "pedir una nueva captura de este sorteo")
    texto = (nota or "").strip()
    if len(texto) < MINIMO_NOTA:
        raise ErrorClover(
            "NOTA_REQUERIDA",
            f"Escribe qué debe revisar quien capture de nuevo (al menos {MINIMO_NOTA} caracteres).",
            422,
            detalles={"minimo": MINIMO_NOTA, "campo": "nota"},
        )
    capturas = capturas_de(db, sorteo.id)
    captura = capturas.get(fuente)
    if captura is None:
        raise Conflicto(
            "FUENTE_SIN_CAPTURA",
            f"La fuente {fuente} todavía no está capturada: no hace falta pedir una nueva captura.",
            detalles={"fuente": fuente},
        )
    if captura.nueva_captura_pedida_en is not None:
        raise Conflicto(
            "NUEVA_CAPTURA_YA_PEDIDA",
            f"Ya se pidió una nueva captura de la fuente {fuente}. Espera a que la reemplacen.",
            detalles={"fuente": fuente},
        )
    captura.nueva_captura_pedida_en = reloj.ahora()
    captura.nueva_captura_pedida_por = actor.id
    captura.nueva_captura_nota = texto
    db.flush()
    auditoria.registrar(
        db,
        "sorteo.nueva_captura_pedida",
        "sorteo",
        sorteo.id,
        actor,
        {
            "rifa": rifa.codigo,
            "fuente": fuente,
            "nota": texto,
            "capturo": str(captura.capturado_por),
            "numero_premio_mayor": captura.numero_premio_mayor,
            "serie": captura.serie,
        },
    )
    db.commit()
    salida = detalle_sorteo(db, sorteo.id, actor)
    nombre = (persona(db, captura.capturado_por) or {}).get("nombre", "Quien capturó")
    salida["mensaje"] = f"Le pedimos a {nombre} una nueva captura de la fuente {fuente}. Queda en la bitácora."
    return salida


def _quienes_confirman(db: Session, rifa: Rifa, sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> list[Usuario]:
    """A quiénes se les puede pedir: tienen el permiso, no aprobaron la rifa ni capturaron una de sus fuentes. Vacía
    mientras el sorteo no se pueda confirmar."""
    if sorteo.estado != EstadoSorteo.PROGRAMADO or sorteo.tipo == TipoSorteo.GNA:
        return []
    # Una duda la decide una persona aunque las fuentes no coincidan o falte una.
    if sorteo.duda is None and (diferencias(capturas) != [] or pendientes_de_recaptura(capturas)):
        return []
    fuera = {*ciclo.quien_aprobo(db, rifa.id), *(c.capturado_por for c in capturas.values())}
    return [u for u in permisos.personas_con(db, "sorteos.confirmar") if u.id not in fuera]


def _pedido_confirmacion(db: Session, sorteo: Sorteo) -> dict[str, Any] | None:
    """El último pedido que sigue en pie. Si después se reemplazó una captura, ya no vale: hay que pedirlo otra vez."""
    ev = db.scalar(
        select(EventoAuditoria)
        .where(
            EventoAuditoria.entidad == "sorteo",
            EventoAuditoria.entidad_id == str(sorteo.id),
            EventoAuditoria.accion.in_(("sorteo.confirmacion_pedida", "sorteo.captura_reemplazada")),
        )
        .order_by(EventoAuditoria.id.desc())
        .limit(1)
    )
    if ev is None or ev.accion != "sorteo.confirmacion_pedida" or sorteo.estado != EstadoSorteo.PROGRAMADO:
        return None
    datos = ev.datos or {}
    return {
        "responsable": persona(db, _uuid_o_none(datos.get("responsable"))),
        "pedido_por": persona(db, _uuid_o_none(ev.actor_id)),
        "pedido_en": _bogota(ev.ocurrido_en),
        "nota": datos.get("nota"),
    }


def pedir_confirmacion(
    db: Session, sorteo_id: uuid.UUID, responsable: str, nota: str | None, actor: Any
) -> dict[str, Any]:
    """A6 · Le pide a una persona del equipo que confirme. No confirma nada ni le da un permiso que no tenga: le llega
    un correo y queda en la bitácora. Cualquier otra con permiso puede confirmar antes."""
    from app.modulos.acceso import asignaciones
    from app.modulos.acceso.notificador import notificador

    sorteo = sorteo_por_id(db, sorteo_id, bloquear=True)
    exigir_programado(sorteo)
    rifa = rifa_por_id(db, sorteo.rifa_id)
    capturas = capturas_de(db, sorteo.id)
    if diferencias(capturas) != [] or pendientes_de_recaptura(capturas):
        raise Conflicto(
            "SORTEO_SIN_COMPARAR",
            "Primero captura las dos fuentes y revisa que coincidan. Después pide la confirmación.",
        )
    elegida = asignaciones.buscar(db, responsable)
    if elegida.id not in {u.id for u in _quienes_confirman(db, rifa, sorteo, capturas)}:
        raise Conflicto(
            "NO_PUEDE_CONFIRMAR",
            "Esa persona no puede confirmar este sorteo: aprobó la rifa, capturó una fuente o no tiene el permiso.",
        )
    ya = _pedido_confirmacion(db, sorteo)
    if ya and ya["responsable"] and str(ya["responsable"]["id"]) == str(elegida.id):
        raise Conflicto("CONFIRMACION_YA_PEDIDA", "Ya le pediste a esa persona que confirme este sorteo.")
    texto = (nota or "").strip()
    avisada = False
    if elegida.correo:
        try:
            with db.begin_nested():
                notificador().enviar(
                    db,
                    "correo",
                    elegida.correo,
                    f"Confirma el sorteo de {rifa.codigo}",
                    f"Te pidieron confirmar el sorteo de {rifa.codigo} · {rifa.nombre_premio}. Las dos fuentes "
                    f"coinciden. Entra al panel, en Sorteos, y revísalo antes de confirmar."
                    + (f"\n\nNota: {texto}" if texto else ""),
                )
            avisada = True
        except Exception:  # el pedido queda igual: se ve en el sorteo y en la bitácora
            log.exception("pedido_confirmacion_sin_correo", sorteo=str(sorteo.id))
    auditoria.registrar(
        db,
        "sorteo.confirmacion_pedida",
        "sorteo",
        sorteo.id,
        actor,
        {"rifa": rifa.codigo, "responsable": str(elegida.id), "nota": texto or None, "avisada": avisada},
    )
    db.commit()
    salida = detalle_sorteo(db, sorteo.id, actor)
    nombre = (persona(db, elegida.id) or {}).get("nombre", "esa persona")
    salida["mensaje"] = f"Le pedimos a {nombre} que confirme. " + (
        "Le llegó un correo." if avisada else "No pudimos mandarle el correo: avísale tú."
    )
    return salida


def resolver_boletos(db: Session, rifa_id: uuid.UUID, ganador_id: uuid.UUID) -> int:
    """Boleto ganador → ganador; el resto de los vigentes → no_ganador. Validado con MAQUINA_BOLETO."""
    MAQUINA_BOLETO.validar(EstadoBoleto.VIGENTE, EstadoBoleto.GANADOR)
    MAQUINA_BOLETO.validar(EstadoBoleto.VIGENTE, EstadoBoleto.NO_GANADOR)
    db.execute(
        update(Boleto)
        .where(Boleto.id == ganador_id, Boleto.estado == EstadoBoleto.VIGENTE)
        .values(estado=EstadoBoleto.GANADOR)
    )
    resultado = db.execute(
        update(Boleto)
        .where(Boleto.rifa_id == rifa_id, Boleto.estado == EstadoBoleto.VIGENTE)
        .values(estado=EstadoBoleto.NO_GANADOR)
    )
    return int(resultado.rowcount or 0)  # type: ignore[attr-defined]


def _reabrir_boletos(db: Session, rifa_id: uuid.UUID) -> int:
    """Corrección (A6): ganador y no ganadores vuelven a vigente para resolver de nuevo. MAQUINA_BOLETO."""
    MAQUINA_BOLETO.validar(EstadoBoleto.GANADOR, EstadoBoleto.VIGENTE)
    MAQUINA_BOLETO.validar(EstadoBoleto.NO_GANADOR, EstadoBoleto.VIGENTE)
    resultado = db.execute(
        update(Boleto)
        .where(Boleto.rifa_id == rifa_id, Boleto.estado.in_([EstadoBoleto.GANADOR, EstadoBoleto.NO_GANADOR]))
        .values(estado=EstadoBoleto.VIGENTE)
    )
    return int(resultado.rowcount or 0)  # type: ignore[attr-defined]


def exigir_sin_freno(boleto: Boleto | None) -> None:
    """El boleto que ganó no juega mientras no se aclare si su plata llegó al banco. El resultado espera: ni gana sin
    haber pagado, ni pierde alguien que sí pagó."""
    if boleto is not None and boleto.frenado_en is not None:
        raise Conflicto(
            "BOLETO_GANADOR_FRENADO",
            "El boleto que ganó está frenado: su pago no aparece en el extracto del banco. Aclárenlo en Finanzas, en "
            "Pagos con llave, y vuelvan a confirmar el resultado.",
            detalles={"boleto_id": str(boleto.id)},
        )


def _resolver(
    db: Session,
    rifa: Rifa,
    sorteo: Sorteo,
    premio: str,
    serie: str,
    actor: Any,
    siguiente: Sorteo | None = None,
    motivo_extra: str = "",
) -> tuple[str, dict[str, Any]]:
    """Fija el resultado del sorteo y lo aplica: ganador vendido (rifa sorteada, demás no ganadores) o no
    vendido (rifa ganador_no_vendido y, con la regla «sortear de nuevo», el intento siguiente).

    `siguiente` es el intento siguiente que ya existe (corrección); si existe no se crea otro.
    Devuelve el mensaje y el efecto para la bitácora. No hace commit."""
    numero_ganador = _ganador_de(sorteo, premio, serie)
    sorteo.numero_premio_mayor = premio
    sorteo.serie = serie
    sorteo.numero_ganador = numero_ganador
    boleto = db.scalar(
        select(Boleto).where(
            Boleto.rifa_id == rifa.id, Boleto.numero == numero_ganador, Boleto.estado == EstadoBoleto.VIGENTE
        )
    )
    exigir_sin_freno(boleto)
    cifras_txt = _cifras_txt(sorteo, numero_ganador)
    datos_estado = {"numero_ganador": _fmt(db, rifa, numero_ganador), "intento": sorteo.intento}
    if boleto is not None:
        sorteo.resultado = ResultadoSorteo.GANADOR_VENDIDO
        sorteo.boleto_ganador_id = boleto.id
        no_ganadores = resolver_boletos(db, rifa.id, boleto.id)
        if rifa.estado != EstadoRifa.SORTEADA:
            ciclo.cambiar_estado(
                db, rifa, EstadoRifa.SORTEADA, actor, motivo=f"resultado_confirmado{motivo_extra}", datos=datos_estado
            )
        mensaje = (
            f"Resultado confirmado. El boleto N.º {_fmt(db, rifa, numero_ganador)} ganó: "
            f"{rifa.nombre_premio}. Queda en la bitácora."
        )
        efecto: dict[str, Any] = {"boleto_ganador": _fmt(db, rifa, numero_ganador), "no_ganadores": no_ganadores}
        return mensaje, efecto

    sorteo.resultado = ResultadoSorteo.GANADOR_NO_VENDIDO
    sorteo.boleto_ganador_id = None
    ciclo.cambiar_estado(
        db, rifa, EstadoRifa.GANADOR_NO_VENDIDO, actor, motivo=f"ganador_no_vendido{motivo_extra}", datos=datos_estado
    )
    vendidos = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]
    loteria = _nombre_loteria(db, sorteo.loteria_codigo)
    if _params_rifa(db, rifa).regla_ganador_no_vendido == REGLA_SORTEAR_DE_NUEVO:
        if siguiente is None:
            fecha = catalogo.siguiente_sorteo(db, sorteo.loteria_codigo, sorteo.fecha_sorteo).sorteo_en
            siguiente = Sorteo(
                rifa_id=rifa.id,
                intento=sorteo.intento + 1,
                loteria_codigo=sorteo.loteria_codigo,
                fecha_sorteo=fecha,
                cifras=sorteo.cifras,
                regla=sorteo.regla,
                estado=EstadoSorteo.PROGRAMADO,
            )
            db.add(siguiente)
        mensaje = (
            f"El número {cifras_txt} no se vendió. El premio se sortea de nuevo entre los {vendidos} "
            f"boletos vendidos con el sorteo de la {loteria} del {_fecha(siguiente.fecha_sorteo)}."
        )
    else:
        mensaje = (
            f"El número {cifras_txt} no se vendió. Cómo sigue la rifa lo decide el panel de Clover; "
            "los boletos siguen vigentes."
        )
    return mensaje, {"boleto_ganador": None, "nuevo_intento": siguiente.intento if siguiente else None}


SIN_OPERADOR_AUN = " El operador no respondió: le volvemos a mandar el resultado hasta que lo reciba."


def reportar_resultado(db: Session, rifa: Rifa, sorteo: Sorteo, datos: dict[str, Any], actor: Any) -> bool:
    """Lo mismo con lotería que con número aleatorio: el número ya salió y es público. Si el operador no responde, el
    resultado queda, se anota y se le insiste. Devuelve False si quedó pendiente."""
    correccion = f"-{datos['correccion']}" if datos.get("correccion") else ""
    base = {
        "rifa": rifa.codigo,
        "referencia": f"{rifa.codigo}-{sorteo.intento}{correccion}",
        "intento": sorteo.intento,
        "fecha_sorteo": sorteo.fecha_sorteo.isoformat(),
        "resultado": sorteo.resultado,
    }
    tramite = operador.tramitar_o_insistir(
        db, rifa.modo_operador, "registrar_resultado", {**base, **datos}, rifa.id, rifa.rifador_id, actor
    )
    if tramite is None or tramite.estado != EstadoTramite.FALLIDO:
        return True
    codigo = tramite.respuesta.get("codigo")
    log.warning("resultado_sin_registrar_en_operador", rifa=rifa.codigo, codigo=codigo)
    auditoria.registrar(db, "sorteo.registro_fallido", "sorteo", sorteo.id, actor, {"codigo": codigo})
    return False


def _que_lo_dicen(sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> list[CapturaResultado]:
    """Las fuentes que traen el resultado confirmado, en orden."""
    dice = (sorteo.numero_premio_mayor, sorteo.serie)
    return [c for _, c in sorted(capturas.items()) if (c.numero_premio_mayor, c.serie) == dice]


def _registrar_en_operador(
    db: Session, rifa: Rifa, sorteo: Sorteo, capturas: dict[int, CapturaResultado], actor: Any, **extra: Any
) -> bool:
    return reportar_resultado(
        db,
        rifa,
        sorteo,
        {
            "loteria": sorteo.loteria_codigo,
            "numero_premio_mayor": sorteo.numero_premio_mayor,
            "serie": sorteo.serie,
            "numero_ganador": _fmt(db, rifa, sorteo.numero_ganador or 0),
            "fuentes": [c.nombre_fuente for c in _que_lo_dicen(sorteo, capturas)],
            **extra,
        },
        actor,
    )


def confirmar_resultado(db: Session, sorteo_id: uuid.UUID, actor: Any) -> dict[str, Any]:
    sorteo = sorteo_por_id(db, sorteo_id, bloquear=True)
    exigir_programado(sorteo)
    exigir_hora_del_sorteo(db, sorteo)
    rifa = ciclo.obtener(db, rifa_por_id(db, sorteo.rifa_id).codigo, bloquear=True)
    capturas = capturas_de(db, sorteo.id)
    distintas = diferencias(capturas)
    if distintas is None:
        faltan = [str(f) for f in (1, 2) if f not in capturas]
        raise Conflicto(
            "FALTAN_FUENTES",
            f"Falta capturar la fuente {' y la '.join(faltan)}. Hacen falta las dos para confirmar.",
            detalles={"faltan": faltan},
        )
    pendientes = pendientes_de_recaptura(capturas)
    if pendientes:
        raise Conflicto(
            "NUEVA_CAPTURA_PENDIENTE",
            f"Se pidió una nueva captura de la fuente {' y la '.join(map(str, pendientes))}. "
            "No se confirma hasta que la reemplacen.",
            detalles={"fuentes": pendientes},
        )
    if distintas:
        raise Conflicto(
            "RESULTADOS_NO_COINCIDEN",
            "Las dos fuentes no coinciden. Nadie puede confirmar hasta que coincidan: pide una nueva captura.",
            detalles={"diferencias": distintas},
        )
    separacion_rifa(db, rifa, actor, "confirmar el resultado de esta rifa")
    if actor.id in {capturas[1].capturado_por, capturas[2].capturado_por}:
        raise ErrorClover(
            "SEPARACION_DE_FUNCIONES",
            "No puedes confirmar este resultado: capturaste una de las fuentes. Lo confirma una tercera persona.",
            403,
        )

    if _otro_dia(sorteo, capturas):
        raise Conflicto(
            "LA_LOTERIA_JUGO_OTRO_DIA",
            "La lotería jugó un día distinto al de la rifa. Acepta primero el cambio de día.",
        )
    mensaje = confirmar(db, sorteo, rifa, capturas, 1, actor, ConfirmadoComo.PERSONAS)
    db.commit()
    salida = detalle_sorteo(db, sorteo.id, actor)
    salida["mensaje"] = mensaje
    return salida


def _otro_dia(sorteo: Sorteo, capturas: dict[int, CapturaResultado]) -> bool:
    fechas = {c.fecha_sorteo_loteria for c in capturas.values() if c.fecha_sorteo_loteria}
    return bool(fechas - {_fecha_del_sorteo(sorteo)})


def confirmar(
    db: Session,
    sorteo: Sorteo,
    rifa: Rifa,
    capturas: dict[int, CapturaResultado],
    elegida: int,
    actor: Any,
    como: ConfirmadoComo,
) -> str:
    """Deja en firme el resultado de la captura `elegida`: ganador, operador, bitácora y el evento que le avisa a quien
    ganó, a quienes compraron y a quien rifa. `actor=None`: lo confirmó Clover. Quien llama ya revisó quién puede y
    tiene bloqueados el sorteo y la rifa. No hace commit."""
    MAQUINA_SORTEO.validar(sorteo.estado, EstadoSorteo.CONFIRMADO)
    sorteo.estado = EstadoSorteo.CONFIRMADO
    sorteo.confirmado_por = actor.id if actor is not None else None
    sorteo.confirmado_en = reloj.ahora()
    sorteo.confirmado_como = como
    sorteo.duda = sorteo.duda_desde = None
    premio = capturas[elegida].numero_premio_mayor
    mensaje, efecto = _resolver(db, rifa, sorteo, premio, capturas[elegida].serie, actor)
    db.flush()
    if not _registrar_en_operador(db, rifa, sorteo, capturas, actor):
        mensaje += SIN_OPERADOR_AUN
    auditoria.registrar(
        db,
        "sorteo.confirmado",
        "sorteo",
        sorteo.id,
        actor,
        {
            "rifa": rifa.codigo,
            "intento": sorteo.intento,
            "numero_premio_mayor": premio,
            "serie": sorteo.serie,
            "numero_ganador": _fmt(db, rifa, sorteo.numero_ganador or 0),
            "resultado": sorteo.resultado,
            "como": como,
            **efecto,
        },
    )
    eventos.publicar(
        db,
        "sorteo.confirmado",
        {
            "sorteo_id": str(sorteo.id),
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "intento": sorteo.intento,
            "resultado": sorteo.resultado,
            "numero_ganador": _fmt(db, rifa, sorteo.numero_ganador or 0),
        },
    )
    return mensaje


def quien_ganaria(db: Session, rifa: Rifa, sorteo: Sorteo, premio: str, serie: str) -> tuple[str, Boleto | None]:
    """El número de boleto que gana con ese premio mayor y, si se vendió, el boleto."""
    numero = _ganador_de(sorteo, premio, serie)
    boleto = db.scalar(
        select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.numero == numero, Boleto.estado == EstadoBoleto.VIGENTE)
    )
    return _fmt(db, rifa, numero), boleto


# ---- Consultas del panel (A6) -----------------------------------------------------------------------


def _vendidos(db: Session, rifa: Rifa, rep: ReporteVentas | None) -> int:
    """Vendidos del reporte previo; antes del reporte, los boletos no anulados de hoy."""
    if rep is not None:
        return rep.vendidos
    return numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]


def _resumen(
    db: Session,
    sorteo: Sorteo,
    rifa: Rifa,
    capturas: dict[int, CapturaResultado],
    rep: ReporteVentas | None = None,
    correccion_pendiente: bool | None = None,
) -> dict[str, Any]:
    from app.modulos.sorteos import lectura

    dif = diferencias(capturas)
    if rep is None:
        rep = _reporte(db, rifa.id)
    if correccion_pendiente is None:
        correccion_pendiente = bool(_correcciones_pendientes(db, [sorteo.id]))
    return {
        "id": str(sorteo.id),
        "rifa_codigo": rifa.codigo,
        "rifa_nombre": rifa.nombre_premio,
        "rifa_estado": rifa.estado,
        "tipo_sorteo": sorteo.tipo,
        "loteria": _nombre_del_sorteo(db, sorteo),
        "fecha_sorteo": _bogota(sorteo.fecha_sorteo),
        "intento": sorteo.intento,
        "cifras": sorteo.cifras,
        "estado": sorteo.estado,
        "resultado": sorteo.resultado,
        "fuentes_capturadas": len(capturas),
        "coinciden": None if dif is None else not dif,
        "vendidos": _vendidos(db, rifa, rep),
        "emitidos": rep.emitidos if rep is not None else rifa.cantidad_boletos,
        "correccion_pendiente": correccion_pendiente,
        "duda": sorteo.duda,
        "confirmado_como": sorteo.confirmado_como,
        "decidir_antes": lectura.decidir_antes(sorteo),
        "numero_premio_mayor": sorteo.numero_premio_mayor,
        "confirmo": persona(db, sorteo.confirmado_por),
    }


def _correcciones_pendientes(db: Session, sorteo_ids: list[uuid.UUID]) -> set[str]:
    if not sorteo_ids:
        return set()
    return set(
        db.scalars(
            select(Aprobacion.objeto_id).where(
                Aprobacion.accion == ACCION_CORREGIR,
                Aprobacion.estado == EstadoAprobacion.PENDIENTE,
                Aprobacion.objeto_id.in_([str(i) for i in sorteo_ids]),
            )
        )
    )


def por_atender(db: Session) -> list[tuple[datetime, datetime | None]]:
    """La fecha y el plazo de cada rifa que espera a una persona: las de la pestaña «Pendientes» de Sorteos. Son las que
    tienen una duda del resultado, un sorteo con número aleatorio sin hacer, un ganador sin vender y sin fecha nueva, o
    un cambio de fecha por firmar. Lo que Clover sigue leyendo solo no espera a nadie."""
    from app.modulos.sorteos import cambio_fecha, lectura

    ahora = reloj.ahora()
    otro = aliased(Sorteo)
    ultimo = select(func.max(otro.intento)).where(otro.rifa_id == Sorteo.rifa_id).scalar_subquery()
    no_vendido = Rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO
    salida: dict[uuid.UUID, tuple[datetime, datetime | None]] = {}
    for s in db.scalars(
        select(Sorteo)
        .join(Rifa, Rifa.id == Sorteo.rifa_id)
        .where(
            Sorteo.intento == ultimo,
            or_(
                and_(no_vendido, or_(Sorteo.estado == EstadoSorteo.CONFIRMADO, Sorteo.intento == 1)),
                and_(
                    ~no_vendido,
                    Sorteo.estado == EstadoSorteo.PROGRAMADO,
                    Sorteo.fecha_sorteo <= ahora,
                    or_(Sorteo.duda.is_not(None), Sorteo.tipo != TipoSorteo.LOTERIA),
                ),
            ),
        )
    ):
        salida[s.rifa_id] = (s.fecha_sorteo, lectura.decidir_antes(s) if s.duda else None)
    por_firmar = select(Aprobacion.objeto_id).where(
        Aprobacion.accion == cambio_fecha.ACCION, Aprobacion.estado == EstadoAprobacion.PENDIENTE
    )
    vigente = fechas.vigente_sql()
    for rifa_id, fecha in db.execute(
        select(Rifa.id, vigente).where(
            Rifa.codigo.in_(por_firmar), Rifa.estado.in_(fechas.ANTES_DEL_SORTEO), vigente > ahora
        )
    ):
        salida.setdefault(rifa_id, (fecha, None))
    return list(salida.values())


def listar_sorteos(
    db: Session, estado: str | None = None, desde: int = 0, limite: int = 20
) -> tuple[list[dict[str, Any]], int]:
    """Una página de la cola de sorteos (por fecha del sorteo) y el total que cumple el filtro."""
    q = select(Sorteo, Rifa).join(Rifa, Rifa.id == Sorteo.rifa_id)
    conteo = select(func.count()).select_from(Sorteo)
    if estado:
        if estado not in {e.value for e in EstadoSorteo}:
            raise ErrorClover("ESTADO_INVALIDO", "Filtra por «programado» o «confirmado».", 422)
        q = q.where(Sorteo.estado == estado)
        conteo = conteo.where(Sorteo.estado == estado)
    total = db.scalar(conteo) or 0
    q = q.order_by(Sorteo.fecha_sorteo, Sorteo.intento, Sorteo.id).offset(desde).limit(limite)
    filas = db.execute(q).all()
    ids = [s.id for s, _ in filas]
    por_sorteo: dict[uuid.UUID, dict[int, CapturaResultado]] = {i: {} for i in ids}
    if ids:
        for c in db.scalars(select(CapturaResultado).where(CapturaResultado.sorteo_id.in_(ids))):
            por_sorteo[c.sorteo_id][c.fuente] = c
    rifa_ids = list({r.id for _, r in filas})
    reportes = (
        {rep.rifa_id: rep for rep in db.scalars(select(ReporteVentas).where(ReporteVentas.rifa_id.in_(rifa_ids)))}
        if rifa_ids
        else {}
    )
    pendientes = _correcciones_pendientes(db, ids)
    return [_resumen(db, s, r, por_sorteo[s.id], reportes.get(r.id), str(s.id) in pendientes) for s, r in filas], total


def _separacion(
    db: Session, rifa: Rifa, sorteo: Sorteo, capturas: dict[int, CapturaResultado], usuario: Any
) -> dict[str, Any]:
    aprobaron = ciclo.quien_aprobo(db, rifa.id)
    capturaron = {c.capturado_por for c in capturas.values()}
    razon: str | None = None
    uid = getattr(usuario, "id", None)
    puede_cap = usuario is not None and permisos.puede(db, usuario, "sorteos.capturar")
    puede_conf = usuario is not None and permisos.puede(db, usuario, "sorteos.confirmar")
    gna = sorteo.tipo == TipoSorteo.GNA
    programado = sorteo.estado == EstadoSorteo.PROGRAMADO and not gna
    recaptura = pendientes_de_recaptura(capturas)
    dif = diferencias(capturas)
    puede_capturar = puede_cap and programado and uid not in aprobaron
    puede_confirmar = (
        puede_conf and programado and uid not in aprobaron and dif == [] and not recaptura and uid not in capturaron
    )
    if gna:
        razon = RAZON_SIN_CAPTURA
    elif sorteo.estado == EstadoSorteo.CONFIRMADO:
        razon = "El resultado ya está confirmado."
    elif not puede_cap and not puede_conf:
        razon = "Tu rol solo permite consultar."
    elif uid in aprobaron:
        razon = "No puedes capturar ni confirmar este sorteo: aprobaste esta rifa."
    elif len(capturas) < 2:
        razon = "Faltan fuentes por capturar."
    elif recaptura:
        razon = f"Se pidió una nueva captura de la fuente {' y la '.join(map(str, recaptura))}."
    elif dif:
        razon = "Bloqueado: las dos fuentes no coinciden."
    elif uid in capturaron:
        razon = "Capturaste una de las fuentes: lo confirma una tercera persona."
    elif not puede_conf:
        razon = "Tu rol captura fuentes pero no confirma el resultado."

    razon_correccion: str | None = None
    puede_corregir = usuario is not None and permisos.puede(db, usuario, "sorteos.corregir")
    if gna:
        razon_correccion = "Un número aleatorio con su prueba no se corrige."
    elif sorteo.estado != EstadoSorteo.CONFIRMADO:
        razon_correccion = "Solo se corrige un resultado confirmado."
    elif not puede_corregir:
        razon_correccion = "Tu rol no puede pedir correcciones del resultado."
    elif uid in aprobaron:
        razon_correccion = "No puedes pedir la corrección: aprobaste esta rifa."
    elif rifa.estado not in _ESTADOS_CORREGIBLES:
        razon_correccion = "La rifa ya avanzó a la entrega o la liquidación: el resultado no se corrige aquí."
    elif _premios_entregados(db, rifa):
        razon_correccion = "Ya se entregó uno de los premios del combo: el resultado no se corrige aquí."
    elif db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == rifa.id)) is not None:
        razon_correccion = "La rifa ya tiene liquidación: el resultado no se corrige aquí."
    elif _correcciones_pendientes(db, [sorteo.id]):
        razon_correccion = "Ya hay una corrección esperando la segunda aprobación."
    return {
        "aprobaron_la_rifa": [p for p in (persona(db, a) for a in aprobaron) if p],
        "fuente_1": persona(db, capturas[1].capturado_por) if 1 in capturas else None,
        "fuente_2": persona(db, capturas[2].capturado_por) if 2 in capturas else None,
        "confirmo": persona(db, sorteo.confirmado_por),
        "puedes_capturar": puede_capturar,
        "puedes_confirmar": puede_confirmar,
        "razon": None if puede_confirmar else razon,
        "puedes_pedir_nueva_captura": puede_conf and programado and uid not in aprobaron and bool(capturas),
        "puedes_pedir_correccion": razon_correccion is None,
        "razon_correccion": razon_correccion,
    }


def _captura_dict(db: Session, c: CapturaResultado) -> dict[str, Any]:
    return {
        "fuente": c.fuente,
        "nombre_fuente": c.nombre_fuente,
        "numero_premio_mayor": c.numero_premio_mayor,
        "serie": c.serie,
        "evidencia_ref": c.evidencia_ref,
        "origen": c.origen,
        "lectura_id": str(c.lectura_id) if c.lectura_id else None,
        "capturado_por": persona(db, c.capturado_por),
        "capturado_en": _bogota(c.capturado_en),
        "numero_sorteo_loteria": c.numero_sorteo_loteria,
        "fecha_sorteo_loteria": c.fecha_sorteo_loteria,
        "nueva_captura": (
            {
                "pedida_en": _bogota(c.nueva_captura_pedida_en),
                "pedida_por": persona(db, c.nueva_captura_pedida_por),
                "nota": c.nueva_captura_nota,
            }
            if c.nueva_captura_pedida_en is not None
            else None
        ),
    }


def _uuid_o_none(valor: Any) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(valor)) if valor else None
    except ValueError:
        return None


def _instante(valor: Any) -> datetime | None:
    try:
        return _bogota(datetime.fromisoformat(str(valor))) if valor else None
    except ValueError:
        return None


def _anteriores(db: Session, sorteo: Sorteo) -> list[dict[str, Any]]:
    """Capturas reemplazadas, de la bitácora (`sorteo.captura_reemplazada`), de la más antigua a la última."""
    eventos = db.scalars(
        select(EventoAuditoria)
        .where(
            EventoAuditoria.entidad == "sorteo",
            EventoAuditoria.entidad_id == str(sorteo.id),
            EventoAuditoria.accion == "sorteo.captura_reemplazada",
        )
        .order_by(EventoAuditoria.id)
    )
    salida = []
    for ev in eventos:
        datos = ev.datos or {}
        ant = datos.get("anterior") or {}
        fecha = ant.get("fecha_sorteo_loteria")
        salida.append(
            {
                "fuente": int(datos.get("fuente") or 0),
                "nombre_fuente": ant.get("nombre_fuente"),
                "numero_premio_mayor": ant.get("numero_premio_mayor"),
                "serie": ant.get("serie"),
                "evidencia_ref": ant.get("evidencia_ref"),
                "numero_sorteo_loteria": ant.get("numero_sorteo_loteria"),
                "fecha_sorteo_loteria": date.fromisoformat(fecha) if fecha else None,
                "capturado_por": persona(db, _uuid_o_none(ant.get("capturado_por"))),
                "capturado_en": _instante(ant.get("capturado_en")),
                "reemplazada_en": _bogota(ev.ocurrido_en),
                "reemplazada_por": persona(db, ev.actor_id),
                "motivo": datos["motivo"] if datos.get("motivo") in MOTIVOS_REEMPLAZO else "nueva_captura",
            }
        )
    return salida


def _boleto_dict(db: Session, rifa: Rifa, boleto: Boleto) -> dict[str, Any]:
    titular = db.get(Usuario, boleto.titular_id)
    return {
        "numero": _fmt(db, rifa, boleto.numero),
        "titular_nombre": boleto.titular_nombre,
        "titular_nombre_publico": boleto.titular_nombre_publico,
        "estado": boleto.estado,
        "comprador": {"codigo": titular.codigo, "alias": titular.alias} if titular else None,
        "comprado_en": _bogota(boleto.emitido_en),
        "valor": boleto.precio_pagado,
    }


def _correccion(db: Session, sorteo: Sorteo) -> dict[str, Any] | None:
    ap = db.scalar(
        select(Aprobacion)
        .where(Aprobacion.accion == ACCION_CORREGIR, Aprobacion.objeto_id == str(sorteo.id))
        .order_by(Aprobacion.pedida_en.desc(), Aprobacion.codigo.desc())
        .limit(1)
    )
    if ap is None:
        return None
    return {
        "id": str(ap.id),
        "codigo": ap.codigo,
        "estado": ap.estado,
        "pedida_por": persona(db, ap.pedida_por),
        "pedida_en": _bogota(ap.pedida_en),
        "motivo_codigo": ap.motivo_codigo,
        "motivo_detalle": ap.motivo_detalle,
    }


def detalle_sorteo(db: Session, sorteo_id: uuid.UUID, usuario: Any) -> dict[str, Any]:
    from app.modulos.sorteos import cambio_fecha, lectura  # los dos usan este archivo

    sorteo = sorteo_por_id(db, sorteo_id)
    rifa = rifa_por_id(db, sorteo.rifa_id)
    capturas = capturas_de(db, sorteo.id)
    dif = diferencias(capturas)
    numero = sorteo.numero_ganador
    if numero is None and dif == []:
        numero = _ganador_de(sorteo, capturas[1].numero_premio_mayor, capturas[1].serie)
    boleto = None
    if sorteo.boleto_ganador_id:
        boleto = db.get(Boleto, sorteo.boleto_ganador_id)
    elif numero is not None and sorteo.estado == EstadoSorteo.PROGRAMADO:
        boleto = db.scalar(
            select(Boleto).where(
                Boleto.rifa_id == rifa.id, Boleto.numero == numero, Boleto.estado == EstadoBoleto.VIGENTE
            )
        )
    siguiente = db.scalar(
        select(Sorteo)
        .where(Sorteo.rifa_id == rifa.id, Sorteo.intento > sorteo.intento)
        .order_by(Sorteo.intento)
        .limit(1)
    )
    return {
        **_resumen(db, sorteo, rifa, capturas),
        "regla": _regla(db, rifa, sorteo),
        "capturas": [_captura_dict(db, c) for _, c in sorted(capturas.items())],
        "diferencias": dif or [],
        "numero_premio_mayor": sorteo.numero_premio_mayor,
        "serie": sorteo.serie,
        "transaccion": sorteo.transaccion,
        "numero_ganador": _fmt(db, rifa, numero) if numero is not None else None,
        "boleto_ganador": _boleto_dict(db, rifa, boleto) if boleto else None,
        "reporte": _reporte_dict(_reporte(db, rifa.id)),
        "separacion": _separacion(db, rifa, sorteo, capturas, usuario),
        "confirmado_en": _bogota(sorteo.confirmado_en),
        "siguiente_intento": programado_dict(db, siguiente),
        "mensaje": None,
        "anteriores": _anteriores(db, sorteo),
        "correccion": _correccion(db, sorteo),
        "pueden_confirmar": [persona(db, u.id) for u in _quienes_confirman(db, rifa, sorteo, capturas)],
        "pedido_confirmacion": _pedido_confirmacion(db, sorteo),
        "lectura": lectura.vista(db, rifa, sorteo, capturas),
        "fecha": cambio_fecha.vista(db, rifa, usuario),
    }


def calendario(db: Session, mes: str) -> list[dict[str, Any]]:
    """A6 · Días del mes (AAAA-MM, en Bogotá) con sorteos: los creados y las rifas en venta cuyo sorteo cae
    ese mes (todavía sin sorteo). Solo devuelve los días que tienen algo, en orden."""
    try:
        anio, numero_mes = (int(x) for x in mes.split("-"))
        inicio = date(anio, numero_mes, 1)
    except (ValueError, TypeError) as e:
        raise ErrorClover(
            "MES_INVALIDO", "Escribe el mes como AAAA-MM, por ejemplo 2026-12.", 422, detalles={"mes": mes}
        ) from e
    fin = (inicio.replace(day=28) + timedelta(days=4)).replace(day=1)
    desde, hasta = reloj.en_bogota(inicio, time(0)), reloj.en_bogota(fin, time(0))
    dias: dict[date, dict[str, Any]] = {}

    def dia(d: date) -> dict[str, Any]:
        return dias.setdefault(
            d, {"fecha": d, "sorteos": 0, "por_confirmar": 0, "por_capturar": 0, "rifas_en_venta": 0}
        )

    sorteos = list(db.scalars(select(Sorteo).where(Sorteo.fecha_sorteo >= desde, Sorteo.fecha_sorteo < hasta)))
    por_sorteo: dict[uuid.UUID, dict[int, CapturaResultado]] = {s.id: {} for s in sorteos}
    if sorteos:
        for c in db.scalars(select(CapturaResultado).where(CapturaResultado.sorteo_id.in_(list(por_sorteo)))):
            por_sorteo[c.sorteo_id][c.fuente] = c
    ahora = reloj.ahora()
    for s in sorteos:
        fila = dia(_fecha_del_sorteo(s))
        fila["sorteos"] += 1
        if s.estado != EstadoSorteo.PROGRAMADO or s.tipo == TipoSorteo.GNA:
            continue  # con número aleatorio nadie captura ni confirma
        capturas = por_sorteo[s.id]
        validas = len(capturas) - len(pendientes_de_recaptura(capturas))
        if validas == 2:
            fila["por_confirmar"] += 1
        elif ahora >= s.fecha_sorteo:
            fila["por_capturar"] += 1
    en_venta = db.scalars(
        select(Rifa.fecha_sorteo).where(
            Rifa.estado == EstadoRifa.EN_VENTA, Rifa.fecha_sorteo >= desde, Rifa.fecha_sorteo < hasta
        )
    )
    for fecha in en_venta:
        fila = dia(fecha.astimezone(reloj.ZONA_NEGOCIO).date())
        fila["sorteos"] += 1
        fila["rifas_en_venta"] += 1
    return [dias[d] for d in sorted(dias)]


def programado_dict(db: Session, sorteo: Sorteo | None) -> dict[str, Any] | None:
    if sorteo is None:
        return None
    return {
        "id": str(sorteo.id),
        "intento": sorteo.intento,
        "loteria": _nombre_del_sorteo(db, sorteo),
        "fecha_sorteo": _bogota(sorteo.fecha_sorteo),
    }


# ---- Corrección de un resultado confirmado (A6, doble aprobación «sorteo.corregir») --------------------


def _sorteo_por_texto(db: Session, objeto_id: str, bloquear: bool = False) -> Sorteo:
    try:
        sid = uuid.UUID(str(objeto_id))
    except ValueError as e:
        raise NoEncontrado("No encontramos ese sorteo.", "SORTEO_NO_ENCONTRADO") from e
    return sorteo_por_id(db, sid, bloquear=bloquear)


def _premios_entregados(db: Session, rifa: Rifa) -> int:
    """En un combo la rifa sigue «sorteada» hasta la última acta: con una validada, el resultado ya no se toca."""
    return proveedores.obtener("entregas").premios_entregados(db, rifa.id) if rifa.es_combo else 0


def _exigir_corregible(db: Session, sorteo: Sorteo, rifa: Rifa) -> Sorteo | None:
    """Solo se corrige el último resultado confirmado de una rifa sin entrega ni liquidación. Devuelve el
    intento siguiente si existe (programado y sin capturas; si ya avanzó, no se corrige)."""
    _exigir_loteria(sorteo)
    if sorteo.estado != EstadoSorteo.CONFIRMADO:
        raise Conflicto(
            "SORTEO_NO_CONFIRMADO",
            "Solo se corrige un resultado confirmado. Si las fuentes no coinciden, pide una nueva captura.",
        )
    if db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == rifa.id)) is not None:
        raise Conflicto("RIFA_LIQUIDADA", "Esta rifa ya tiene liquidación: su resultado no se corrige desde Sorteos.")
    if rifa.estado not in _ESTADOS_CORREGIBLES:
        raise Conflicto(
            "CORRECCION_NO_PERMITIDA",
            "La rifa ya avanzó a la entrega del premio: su resultado no se corrige desde Sorteos.",
            detalles={"estado": rifa.estado},
        )
    entregados = _premios_entregados(db, rifa)
    if entregados:
        raise Conflicto(
            "CORRECCION_NO_PERMITIDA",
            "Ya se entregó uno de los premios del combo: su resultado no se corrige desde Sorteos.",
            detalles={"premios_entregados": entregados},
        )
    posteriores = [s for s in _sorteos_de(db, rifa.id) if s.intento > sorteo.intento]
    if any(s.estado == EstadoSorteo.CONFIRMADO for s in posteriores) or len(posteriores) > 1:
        raise Conflicto(
            "CORRECCION_NO_PERMITIDA",
            "Este no es el último resultado de la rifa: corrige el intento más reciente.",
            detalles={"intento": sorteo.intento},
        )
    siguiente = posteriores[0] if posteriores else None
    if siguiente is not None and capturas_de(db, siguiente.id):
        raise Conflicto(
            "CORRECCION_NO_PERMITIDA",
            f"El intento {siguiente.intento} ya tiene fuentes capturadas: este resultado ya no se corrige.",
            detalles={"intento": siguiente.intento},
        )
    return siguiente


def _foto_resultado(db: Session, rifa: Rifa, sorteo: Sorteo) -> dict[str, Any]:
    boleto = db.get(Boleto, sorteo.boleto_ganador_id) if sorteo.boleto_ganador_id else None
    return {
        "numero_premio_mayor": sorteo.numero_premio_mayor,
        "serie": sorteo.serie,
        "numero_ganador": _fmt(db, rifa, sorteo.numero_ganador) if sorteo.numero_ganador is not None else None,
        "resultado": sorteo.resultado,
        "boleto_ganador": (
            {"numero": _fmt(db, rifa, boleto.numero), "titular_nombre_publico": boleto.titular_nombre_publico}
            if boleto
            else None
        ),
        "rifa_estado": rifa.estado,
        "confirmado_por": str(sorteo.confirmado_por) if sorteo.confirmado_por else None,
        "confirmado_en": sorteo.confirmado_en.isoformat() if sorteo.confirmado_en else None,
    }


def validar_correccion(db: Session, objeto_id: str, datos: dict[str, Any], actor: Any) -> dict[str, Any]:
    """Al pedir «sorteo.corregir»: `objeto_id` = id del sorteo; `datos.fuentes` = las dos fuentes nuevas
    completas (fuente 1 y 2, con número, serie y evidencia). Devuelve los datos normalizados con el antes y el
    después previsto."""
    sorteo = _sorteo_por_texto(db, objeto_id)
    rifa = rifa_por_id(db, sorteo.rifa_id)
    _exigir_corregible(db, sorteo, rifa)
    try:
        fuentes = TypeAdapter(list[SolicitudCaptura]).validate_python(datos.get("fuentes") or [])
    except ValidationError as e:
        raise ErrorClover(
            "FUENTES_INVALIDAS",
            "Revisa las dos fuentes nuevas: cada una lleva fuente (1 o 2), nombre, premio mayor de 4 cifras, "
            "serie de 3 y evidencia.",
            422,
            detalles={
                "errores": [
                    {"campo": ".".join(map(str, x["loc"])), "mensaje": validacion.explicar(x)} for x in e.errors()
                ]
            },
        ) from e
    if sorted(f.fuente for f in fuentes) != [1, 2]:
        raise ErrorClover(
            "FUENTES_INCOMPLETAS", "La corrección lleva las dos fuentes nuevas: la 1 y la 2.", 422, detalles={}
        )
    nuevas = {f.fuente: _datos_captura(sorteo, f.model_dump()) for f in fuentes}
    distintas = comparar(nuevas[1], nuevas[2])
    if distintas:
        raise ErrorClover(
            "RESULTADOS_NO_COINCIDEN",
            "Las dos fuentes nuevas no coinciden. Revisa la captura antes de pedir la corrección.",
            422,
            detalles={"diferencias": distintas},
        )
    premio, serie = nuevas[1]["numero_premio_mayor"], nuevas[1]["serie"]
    if (premio, serie) == (sorteo.numero_premio_mayor, sorteo.serie):
        raise ErrorClover(
            "SIN_CAMBIOS",
            "Las fuentes nuevas dicen lo mismo que el resultado confirmado: no hay nada que corregir.",
            422,
            detalles={"numero_premio_mayor": premio, "serie": serie},
        )
    numero = _ganador_de(sorteo, premio, serie)
    boleto = db.scalar(
        select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.numero == numero, Boleto.estado != EstadoBoleto.ANULADO)
    )
    return {
        "rifa_codigo": rifa.codigo,
        "sorteo_id": str(sorteo.id),
        "intento": sorteo.intento,
        "fuentes": [
            {"fuente": f, **{k: (v.isoformat() if isinstance(v, date) else v) for k, v in nuevas[f].items()}}
            for f in (1, 2)
        ],
        "antes": _foto_resultado(db, rifa, sorteo),
        "despues": {
            "numero_premio_mayor": premio,
            "serie": serie,
            "numero_ganador": _fmt(db, rifa, numero),
            "ganador_vendido": boleto is not None,
            "boleto_ganador": (
                {"numero": _fmt(db, rifa, boleto.numero), "titular_nombre_publico": boleto.titular_nombre_publico}
                if boleto
                else None
            ),
        },
    }


def separacion_correccion(db: Session, aprobacion: Aprobacion, actor: Any, paso: str) -> str | None:
    """Quien aprobó la rifa no pide ni aprueba la corrección; quien confirmó el resultado no la aprueba.
    «Quien pide no aprueba» (y por eso las capturas nuevas no las aprueba quien las trajo) lo verifica
    el módulo de aprobaciones (MISMA_PERSONA)."""
    try:
        sorteo = _sorteo_por_texto(db, aprobacion.objeto_id)
    except NoEncontrado:
        return None
    if actor.id in ciclo.quien_aprobo(db, sorteo.rifa_id) and paso in {"pedir", "aprobar"}:
        return (
            "No puedes pedir la corrección: aprobaste esta rifa."
            if paso == "pedir"
            else "No puedes aprobar la corrección: aprobaste esta rifa."
        )
    if paso == "aprobar" and sorteo.confirmado_por == actor.id:
        return "Confirmaste el resultado original: la segunda aprobación la da otra persona."
    return None


def aplicar_correccion(db: Session, aprobacion: Aprobacion, actor: Any) -> dict[str, Any]:
    """Segunda aprobación de «sorteo.corregir», en la transacción de la aprobación (no hace commit): boletos a
    vigente, capturas nuevas, ganador recalculado con la regla del tamaño y resuelto como al confirmar."""
    datos = aprobacion.datos or {}
    sorteo = _sorteo_por_texto(db, aprobacion.objeto_id, bloquear=True)
    rifa = ciclo.obtener(db, rifa_por_id(db, sorteo.rifa_id).codigo, bloquear=True)
    siguiente = _exigir_corregible(db, sorteo, rifa)
    antes = _foto_resultado(db, rifa, sorteo)
    previo = datos.get("antes") or {}
    if (antes["numero_premio_mayor"], antes["serie"]) != (previo.get("numero_premio_mayor"), previo.get("serie")):
        raise Conflicto(
            "SORTEO_CAMBIO_ENTRE_TANTO",
            "El resultado cambió después de este pedido. Rechaza el pedido y haz uno nuevo.",
        )
    reabiertos = _reabrir_boletos(db, rifa.id)
    capturas = capturas_de(db, sorteo.id)
    for f in datos.get("fuentes") or []:
        nuevos = _datos_captura(sorteo, f)
        guardar_captura(
            db,
            sorteo,
            rifa,
            capturas,
            int(f["fuente"]),
            nuevos,
            actor,
            aprobacion.pedida_por,
            aprobacion.pedida_en,
            "correccion",
        )
    db.flush()
    sorteo.confirmado_por = actor.id
    sorteo.confirmado_en = reloj.ahora()
    premio, serie = capturas[1].numero_premio_mayor, capturas[1].serie
    # Si antes el número no se vendió y había intento siguiente, se usa ese (o se borra si ahora hay ganador).
    mensaje, efecto = _resolver(db, rifa, sorteo, premio, serie, actor, siguiente, motivo_extra="_correccion")
    borrado = None
    if sorteo.resultado == ResultadoSorteo.GANADOR_VENDIDO and siguiente is not None:
        borrado = {"id": str(siguiente.id), "intento": siguiente.intento}
        db.delete(siguiente)
    db.flush()
    if not _registrar_en_operador(db, rifa, sorteo, capturas, actor, correccion=aprobacion.codigo):
        mensaje += SIN_OPERADOR_AUN
    despues = _foto_resultado(db, rifa, sorteo)
    auditoria.registrar(
        db,
        "sorteo.corregido",
        "sorteo",
        sorteo.id,
        actor,
        {
            "rifa": rifa.codigo,
            "intento": sorteo.intento,
            "aprobacion": aprobacion.codigo,
            "pedida_por": str(aprobacion.pedida_por),
            "motivo_codigo": aprobacion.motivo_codigo,
            "antes": antes,
            "despues": despues,
            "boletos_reabiertos": reabiertos,
            "intento_siguiente_borrado": borrado,
            **efecto,
        },
    )
    eventos.publicar(
        db,
        "sorteo.corregido",
        {
            "sorteo_id": str(sorteo.id),
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "aprobacion": aprobacion.codigo,
            "resultado": sorteo.resultado,
        },
    )
    return {
        "rifa_codigo": rifa.codigo,
        "sorteo_id": str(sorteo.id),
        "antes": antes,
        "despues": despues,
        "mensaje": mensaje.replace("Resultado confirmado.", "Resultado corregido.", 1),
    }


# ---- Resultado consultable (C11) y vista del rifador (R15) -------------------------------------------


def _mensaje_gna(
    db: Session,
    rifa: Rifa,
    sorteo: Sorteo,
    estado: str,
    cifras_txt: str | None,
    ganador: Boleto | None,
    nuevo: Sorteo | None,
) -> str | None:
    if estado == "esperando_sorteo":
        return None
    if estado == "confirmando":
        return (
            f"El sorteo estaba programado para el {_fecha(sorteo.fecha_sorteo)} a las {_hora(sorteo.fecha_sorteo)}. "
            "Publicamos el número apenas llegue con su prueba. Si se cambia la fecha, te avisamos."
        )
    if ganador is not None:
        return f"El número aleatorio termina en {cifras_txt}: gana el boleto {_fmt(db, rifa, ganador.numero)}."
    sigue = (
        f"El sorteo se repite el {_fecha(nuevo.fecha_sorteo)} y los boletos siguen participando."
        if nuevo is not None
        else "Clover te avisa cómo sigue la rifa."
    )
    return f"El número {cifras_txt} no se vendió. {sigue}" if cifras_txt else sigue


def _quien_confirmo(sorteo: Sorteo) -> str:
    if sorteo.tipo == TipoSorteo.GNA:
        return CONFIRMADO_POR_LA_PRUEBA
    if sorteo.confirmado_como == ConfirmadoComo.CLOVER:
        return CONFIRMADO_POR_CLOVER
    if sorteo.confirmado_como == ConfirmadoComo.UNA_PERSONA:
        return CONFIRMADO_POR_UNA_PERSONA
    return CONFIRMADO_POR_PUBLICO


def _resultado(db: Session, rifa: Rifa, usuario: Any | None) -> dict[str, Any] | None:
    sorteos = _sorteos_de(db, rifa.id)
    if not sorteos:
        return None
    confirmados = [s for s in sorteos if s.estado == EstadoSorteo.CONFIRMADO]
    sorteo = confirmados[-1] if confirmados else sorteos[0]
    if confirmados and sorteos[-1].estado == EstadoSorteo.PROGRAMADO and sorteos[-1].intento > sorteo.intento:
        nuevo = sorteos[-1]
    else:
        nuevo = None
    capturas = capturas_de(db, sorteo.id)
    rep = _reporte(db, rifa.id)
    confirmado = sorteo.estado == EstadoSorteo.CONFIRMADO
    if confirmado:
        estado = "confirmado"
    elif reloj.ahora() >= sorteo.fecha_sorteo:
        estado = "confirmando"
    else:
        estado = "esperando_sorteo"
    gna = sorteo.tipo == TipoSorteo.GNA
    loteria = _nombre_del_sorteo(db, sorteo)
    ganador = db.get(Boleto, sorteo.boleto_ganador_id) if sorteo.boleto_ganador_id else None
    cifras_txt = _cifras_txt(sorteo, sorteo.numero_ganador) if sorteo.numero_ganador is not None else None
    mensaje: str | None = None
    if gna:
        mensaje = _mensaje_gna(db, rifa, sorteo, estado, cifras_txt, ganador, nuevo)
    elif estado == "confirmando" and sorteo.duda == Duda.OTRO_DIA:
        mensaje = (
            f"La {loteria} no jugó el {_fecha(sorteo.fecha_sorteo)}. Estamos confirmando el resultado y te avisamos."
        )
    elif estado == "confirmando":
        mensaje = (
            f"La {loteria} jugó su sorteo el {_fecha(sorteo.fecha_sorteo)} a las {_hora(sorteo.fecha_sorteo)}. "
            "Comparamos el premio mayor en dos fuentes distintas antes de publicarlo."
        )
    elif confirmado and ganador is not None:
        partes = _regla_de(sorteo)["partes"]
        if len(partes) == 1 and partes[0]["fuente"] == "numero":
            mensaje = (
                f"El premio mayor fue {sorteo.numero_premio_mayor}: termina en {cifras_txt}, "
                f"gana el boleto {_fmt(db, rifa, ganador.numero)}."
            )
        else:
            mensaje = (
                f"El premio mayor fue {sorteo.numero_premio_mayor}, serie {sorteo.serie}: "
                f"gana el boleto {_fmt(db, rifa, ganador.numero)}."
            )
    elif confirmado:
        vendidos = rep.vendidos if rep else 0
        if nuevo is not None:
            mensaje = (
                f"El número {cifras_txt} no se vendió. El premio se sortea de nuevo entre los {vendidos} "
                f"boletos vendidos con el sorteo de la {loteria} del {_fecha(nuevo.fecha_sorteo)}."
            )
        else:
            mensaje = f"El número {cifras_txt} no se vendió. Clover te avisa cómo sigue la rifa."

    salida: dict[str, Any] = {
        "rifa_codigo": rifa.codigo,
        "rifa_nombre": rifa.nombre_premio,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
        "tipo_sorteo": sorteo.tipo,
        "transaccion": sorteo.transaccion,
        "loteria": loteria,
        "resultados_url": catalogo.pagina_de_resultados(db, None if gna else sorteo.loteria_codigo),
        "fecha_sorteo": _bogota(sorteo.fecha_sorteo),
        "intento": sorteo.intento,
        "estado": estado,
        "cifras": sorteo.cifras,
        "regla": _regla(db, rifa, sorteo),
        "regla_no_vendido": _regla_no_vendido(db, rifa),
        "numero_premio_mayor": sorteo.numero_premio_mayor,
        "serie": sorteo.serie,
        "cifras_ganadoras": cifras_txt,
        "numero_ganador": (_fmt(db, rifa, sorteo.numero_ganador) if sorteo.numero_ganador is not None else None),
        "ganador_vendido": (sorteo.resultado == ResultadoSorteo.GANADOR_VENDIDO) if confirmado else None,
        "ganador_nombre_publico": ganador.titular_nombre_publico if ganador else None,
        "boletos_vendidos": rep.vendidos if rep else None,
        "boletos_emitidos": rep.emitidos if rep else rifa.cantidad_boletos,
        "fuentes": (
            [
                {
                    "fuente": c.fuente,
                    "nombre_fuente": c.nombre_fuente,
                    "evidencia_ref": c.evidencia_ref,
                    "capturado_en": _bogota(c.capturado_en),
                }
                for c in _que_lo_dicen(sorteo, capturas)
            ]
            if confirmado
            else []
        ),
        "confirmado_en": _bogota(sorteo.confirmado_en),
        "confirmado_por": _quien_confirmo(sorteo) if confirmado else None,
        "mensaje": mensaje,
        "nuevo_sorteo": programado_dict(db, nuevo),
    }
    if usuario is not None:
        propios = list(
            db.scalars(
                select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.titular_id == usuario.id).order_by(Boleto.numero)
            )
        )
        propios.sort(key=lambda b: b.estado != EstadoBoleto.GANADOR)
        salida["tus_numeros"] = [{"numero": _fmt(db, rifa, b.numero), "estado": b.estado} for b in propios]
        if confirmado and sorteo.resultado == ResultadoSorteo.GANADOR_VENDIDO and propios:
            salida["ganaste"] = any(b.estado == EstadoBoleto.GANADOR for b in propios)
    return salida


def resultado_publico(db: Session, codigo: str, usuario: Any | None = None) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo)
    salida = _resultado(db, rifa, usuario)
    if salida is None:
        raise NoEncontrado(
            "Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas.", "SORTEO_NO_PROGRAMADO"
        )
    # C11: el resultado de otra persona muestra solo el número ganador. El nombre público («Laura R.») lo
    # ven el propio ganador y el rifador (R15); el verificador público (C15) lo muestra boleto por boleto.
    if not salida.get("ganaste"):
        salida["ganador_nombre_publico"] = None
    return salida


def _rifa_del_rifador(db: Session, codigo: str, rifador: Any) -> Rifa:
    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def sorteo_rifador(db: Session, codigo: str, rifador: Any) -> dict[str, Any]:
    rifa = _rifa_del_rifador(db, codigo, rifador)
    rep = _reporte(db, rifa.id)
    resultado = _resultado(db, rifa, None)
    sorteos = _sorteos_de(db, rifa.id)
    cierre = None
    reporte_previo = None
    if rep is not None:
        cierre = {
            "ventas_cerradas_en": _bogota(rep.generado_en),
            "emitidos": rep.emitidos,
            "vendidos": rep.vendidos,
            "no_vendidos": rep.no_vendidos,
            "recaudo": rep.recaudo,
            "porcentaje_vendido": (rep.vendidos * 100) // rep.emitidos if rep.emitidos else 0,
            "ayuda": f"Los {rep.no_vendidos} boletos sin vender no participan en el sorteo.",
        }
        reporte_previo = {
            "radicado": rep.radicado_operador,
            "enviado_al_operador": rep.radicado_operador is not None,
            "generado_en": _bogota(rep.generado_en),
            "texto": (
                f"Es la lista de los {rep.vendidos} boletos vendidos. Se envía antes del sorteo para que "
                "nadie pueda cambiarla después."
            ),
        }
    publicado_en = resultado["confirmado_en"] if resultado else None
    if reporte_previo is not None and rep is not None:
        enviado = _envio_al_operador(db, rifa) if rep.radicado_operador else None
        reporte_previo["enviado_operador_en"] = enviado
        reporte_previo["linea_tiempo"] = _linea_reporte(db, rifa, rep, enviado, resultado)
    ganador = ganador_entrega = None
    if resultado and resultado["ganador_vendido"]:
        ganador_entrega = _ganador_entrega(db, rifa, sorteos, resultado)
        ganador = {k: ganador_entrega[k] for k in ("numero", "nombre_publico")}
        resultado["ganador_nombre_publico"] = ganador["nombre_publico"]
    regla = _regla(db, rifa, sorteos[0]) if sorteos else None
    return {
        "rifa_codigo": rifa.codigo,
        "rifa_nombre": rifa.nombre_premio,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
        "estado": rifa.estado,
        "estado_visible": garantias.estado_visible(rifa),
        "nivel_garantias": rifa.nivel_garantias,
        "tipo_sorteo": rifa.tipo_sorteo,
        "loteria": azar.nombre_sorteo(rifa, _nombre_loteria(db, rifa.loteria_codigo)),
        "fecha_sorteo": _bogota(rifa.fecha_sorteo),
        "cierre_ventas_en": _bogota(rifa.cierre_ventas_en),
        "cierre": cierre,
        "reporte_previo": reporte_previo,
        "regla": resultado["regla"] if resultado else regla,
        "regla_no_vendido": _regla_no_vendido(db, rifa),
        "resultado": resultado,
        "ganador": ganador,
        "ganador_entrega": ganador_entrega,
        "ventas_cerradas_en": _bogota(rep.generado_en) if rep else _bogota(rifa.ventas_cerradas_en),
        "resultado_publicado_en": publicado_en,
        "siguiente_intento": programado_dict(db, _por_jugar_otra_vez(sorteos)),
    }


def _por_jugar_otra_vez(sorteos: list[Sorteo]) -> Sorteo | None:
    """El intento que falta después de uno que cayó en un número sin vender."""
    return next((s for s in sorteos if s.intento > 1 and s.estado == EstadoSorteo.PROGRAMADO), None)


def _hito(paso: str, titulo: str, hecho: bool, fecha: datetime | None) -> dict[str, Any]:
    return {"paso": paso, "titulo": titulo, "estado": "hecho" if hecho else "pendiente", "fecha": _bogota(fecha)}


def _envio_al_operador(db: Session, rifa: Rifa) -> datetime | None:
    """Hora en que el operador recibió el reporte previo (trámite «reportar boletería» con radicado)."""
    tramite = db.scalar(
        select(TramiteOperador)
        .where(
            TramiteOperador.rifa_id == rifa.id,
            TramiteOperador.tipo == TipoTramite.REPORTAR_BOLETERIA,
            TramiteOperador.radicado.is_not(None),
        )
        .order_by(TramiteOperador.creado_en.desc())
        .limit(1)
    )
    if tramite is None:
        return None
    return _bogota(tramite.respondido_en or tramite.creado_en)


def _linea_reporte(
    db: Session, rifa: Rifa, rep: ReporteVentas, enviado: datetime | None, resultado: dict[str, Any] | None
) -> list[dict[str, Any]]:
    """R15 (a) · Ventas cerradas → lista a Clover → lista al operador → sorteo → resultado publicado."""
    fecha_sorteo = resultado["fecha_sorteo"] if resultado else _bogota(rifa.fecha_sorteo)
    loteria = _nombre_loteria(db, rifa.loteria_codigo)
    publicado = resultado["confirmado_en"] if resultado else None
    al_operador = (
        []
        if garantias.es_verificada(rifa)
        else [_hito("lista_al_operador", "Lista enviada al operador", enviado is not None, enviado)]
    )
    return [
        _hito("ventas_cerradas", "Ventas cerradas", True, rep.generado_en),
        _hito("lista_a_clover", "Lista enviada a Clover", True, rep.generado_en),
        *al_operador,
        _hito(
            "sorteo",
            "Sorteo con número aleatorio" if azar.es_gna(rifa) else f"Sorteo de la {loteria}",
            fecha_sorteo is not None and reloj.ahora() >= fecha_sorteo,
            fecha_sorteo,
        ),
        _hito("resultado_publicado", "Resultado publicado en Clover", publicado is not None, publicado),
    ]


def _ganador_entrega(db: Session, rifa: Rifa, sorteos: list[Sorteo], resultado: dict[str, Any]) -> dict[str, Any]:
    """R15 (c) · Datos del ganador para coordinar la entrega: el alias y la ciudad; el nombre, desde que se verifica.
    Nunca documento ni contacto directo. En qué va su identidad lo dice `dinero_entrega`, el dueño de la entrega."""
    sorteo = next((s for s in reversed(sorteos) if s.boleto_ganador_id is not None), None)
    boleto = db.get(Boleto, sorteo.boleto_ganador_id) if sorteo and sorteo.boleto_ganador_id else None
    titular = db.get(Usuario, boleto.titular_id) if boleto else None
    publicado = resultado["confirmado_en"]
    entregas: proveedores.Entregas = proveedores.obtener("entregas")
    identidad = entregas.identidad_ganador(db, rifa.id) or {}
    avisado, enviada = identidad.get("avisado_en"), identidad.get("enviada_en")
    verificada = identidad.get("verificada_en")
    return {
        "numero": resultado["numero_ganador"],
        "nombre_publico": (boleto.titular_nombre_publico if boleto and verificada else None)
        or (titular.alias if titular else None)
        or "Comprador",
        "nombre_completo": boleto.titular_nombre if boleto and verificada else None,
        "ciudad": titular.ciudad if titular else None,
        "verificacion_identidad": identidad.get("estado", "pendiente"),
        "verificacion_identidad_texto": identidad.get("texto", "Todavía no verifica su identidad"),
        "resultado_publicado_en": publicado,
        "notificado_en": _bogota(avisado),
        "identidad_verificada_en": _bogota(verificada),
        "linea_tiempo": [
            _hito("resultado_publicado", "Resultado publicado", publicado is not None, publicado),
            _hito("ganador_notificado", "Ganador notificado", avisado is not None, avisado),
            _hito("verificando_identidad", "Verificando identidad", enviada is not None, enviada),
            _hito("identidad_verificada", "Identidad verificada", verificada is not None, verificada),
        ],
    }


# ---- Liquidación (R17) ------------------------------------------------------------------------------


_CLAVES_PORCENTAJE = ("pasarela_pb", "derechos_explotacion_pb", "comision_plataforma_pb", "poliza_prima_pb")
_SOLO_CON_OPERADOR = ("derechos_explotacion_pb", "poliza_prima_pb")


def _porcentajes(db: Session, params: Parametros, congelados: bool) -> dict[str, Any]:
    fuentes = {p.clave: p for p in catalogo.listar_parametros(db)}
    salida = {}
    for clave in _CLAVES_PORCENTAJE:
        if params.comision_al_liquidar and clave in _SOLO_CON_OPERADOR:
            continue  # «Verificada por Clover»: esos costos no existen, ni en 0 %
        pb = int(getattr(params, clave))
        p = fuentes.get(clave)
        salida[clave] = {
            "clave": clave,
            "pb": pb,
            "texto": formato_pb(pb),
            "fuente": p.fuente if p else "supuesto",
            "referencia": p.referencia if p else None,
        }
    return {
        "porcentajes": salida,
        "derechos_se_ajustan_a_lo_vendido": params.derechos_se_ajustan_a_lo_vendido,
        "comision_se_ajusta_a_lo_vendido": params.comision_se_ajusta_a_lo_vendido,
        "congelados": congelados,
    }


_PASOS_DESEMBOLSO = (
    ("calculada", "Liquidación calculada"),
    ("entrega_registrada", "Entrega registrada"),
    ("en_revision", "En revisión"),
    ("aprobado", "Aprobado"),
    ("transferido", "Transferido"),
)
_TIPO_CUENTA_VISIBLE = {TipoCuenta.AHORROS: "Ahorros", TipoCuenta.CORRIENTE: "Corriente"}


def _fecha_estado(db: Session, rifa: Rifa, estado: EstadoRifa) -> datetime | None:
    return db.scalar(
        select(HistorialEstadoRifa.ocurrido_en)
        .where(HistorialEstadoRifa.rifa_id == rifa.id, HistorialEstadoRifa.hacia == estado)
        .order_by(HistorialEstadoRifa.id.desc())
        .limit(1)
    )


def _linea_desembolso(db: Session, rifa: Rifa, liq: Liquidacion) -> list[dict[str, Any]]:
    """R17 · Calculada → entrega registrada → en revisión → aprobado → transferido.

    Hoy solo hay fecha cierta para «calculada»; la entrega (R16) y la aprobación del desembolso son de otra
    ronda. Si la rifa ya registró la entrega o quedó liquidada, se toman esas fechas del historial."""
    entregada = _fecha_estado(db, rifa, EstadoRifa.PREMIO_ENTREGADO)
    liquidada = _fecha_estado(db, rifa, EstadoRifa.LIQUIDADA)
    hechos = 1
    if liq.estado_desembolso == EstadoDesembolso.PENDIENTE_APROBACION or entregada is not None:
        hechos = 2
    if liq.estado_desembolso == EstadoDesembolso.TRANSFERIDO or liquidada is not None:
        hechos = len(_PASOS_DESEMBOLSO)
    fechas = {
        "calculada": liq.calculada_en,
        "entrega_registrada": entregada,
        "en_revision": entregada,
        "transferido": liquidada,
    }
    salida = []
    for i, (paso, titulo) in enumerate(_PASOS_DESEMBOLSO):
        estado = "hecho" if i < hechos else ("actual" if i == hechos else "pendiente")
        fecha = fechas.get(paso) if estado != "pendiente" else None
        salida.append({"paso": paso, "titulo": titulo, "estado": estado, "fecha": _bogota(fecha)})
    return salida


def _doble_aprobacion(db: Session, desembolso: int) -> dict[str, Any]:
    """Control operativo vigente (no se congela con la rifa): por encima del umbral, dos personas aprueban."""
    umbral = catalogo.parametros(db).umbral_doble_aprobacion
    requerida = desembolso > umbral
    return {
        "requerida": requerida,
        "umbral": umbral,
        "texto": (
            f"Por ser mayor que {formato_pesos(umbral)}, tu desembolso lo aprueban dos personas de Clover."
            if requerida
            else f"Los desembolsos mayores que {formato_pesos(umbral)} los aprueban dos personas de Clover."
        ),
    }


def _cuenta_destino(db: Session, rifador_id: uuid.UUID) -> dict[str, Any] | None:
    cuenta = db.scalar(
        select(CuentaBancaria)
        .where(CuentaBancaria.rifador_id == rifador_id, CuentaBancaria.activa.is_(True))
        .order_by(CuentaBancaria.creada_en.desc())
        .limit(1)
    )
    if cuenta is None:
        return None
    return {
        "banco": cuenta.banco,
        "tipo": cuenta.tipo,
        "tipo_visible": _TIPO_CUENTA_VISIBLE.get(cuenta.tipo, cuenta.tipo),  # type: ignore[call-overload]
        "ultimos4": cuenta.ultimos4,
        "numero": f"terminada en {cuenta.ultimos4}",
        "titular": cuenta.titular,
    }


@en_su_moneda
def _liquidacion_dict(db: Session, rifa: Rifa, liq: Liquidacion) -> dict[str, Any]:
    neto_premio = liq.neto_despues_de_costos - rifa.valor_premio if rifa.valor_premio is not None else None
    return {
        "rifa_codigo": rifa.codigo,
        "rifa_nombre": rifa.nombre_premio,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
        "boletos_vendidos": liq.boletos_vendidos,
        "boletos_emitidos": rifa.cantidad_boletos,
        "precio_boleto": rifa.precio_boleto,
        "total_emitido": rifa.total_emitido,
        "ventas": liq.ventas,
        "costo_pasarela": liq.costo_pasarela,
        "derechos_pagados": liq.derechos_pagados,
        "derechos_causados": liq.derechos_causados,
        "devolucion_derechos": liq.devolucion_derechos,
        "comision_pagada": liq.comision_pagada,
        "comision_causada": liq.comision_causada,
        "devolucion_comision": liq.devolucion_comision,
        "comision_descontada": liq.comision_descontada,
        "nivel_garantias": rifa.nivel_garantias,
        "poliza_pagada": liq.poliza_pagada,
        "desembolso": liq.desembolso,
        "pagado_por_adelantado": liq.pagado_por_adelantado,
        "neto_despues_de_costos": liq.neto_despues_de_costos,
        "valor_premio": rifa.valor_premio,
        "neto_despues_del_premio": neto_premio,
        "estado_desembolso": liq.estado_desembolso,
        "estado_desembolso_texto": _TEXTO_DESEMBOLSO.get(liq.estado_desembolso, liq.estado_desembolso),  # type: ignore[call-overload]
        "nota": liq.nota,
        "porcentajes": list((liq.parametros.get("porcentajes") or {}).values()),
        "calculada_en": _bogota(liq.calculada_en),
        "linea_desembolso": _linea_desembolso(db, rifa, liq),
        "doble_aprobacion": _doble_aprobacion(db, liq.desembolso),
        "cuenta_destino": _cuenta_destino(db, rifa.rifador_id),
    }


def liquidar(db: Session, codigo: str, actor: Any) -> dict[str, Any]:
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    if db.scalar(select(Liquidacion.id).where(Liquidacion.rifa_id == rifa.id)) is not None:
        raise Conflicto("LIQUIDACION_EXISTENTE", "Esta rifa ya tiene su liquidación. No se calcula dos veces.")
    pendientes = _correcciones_pendientes(db, [x.id for x in _sorteos_de(db, rifa.id)])
    if pendientes:
        raise Conflicto(
            "CORRECCION_PENDIENTE",
            "El resultado de esta rifa tiene una corrección esperando la segunda aprobación. Liquida después.",
        )
    if rifa.estado not in _ESTADOS_LIQUIDABLES:
        raise Conflicto(
            "RIFA_NO_SORTEADA",
            "Solo se liquida una rifa sorteada: primero confirma el resultado con un ganador.",
            detalles={"estado": rifa.estado},
        )
    params = _params_rifa(db, rifa)
    vendidos, _recaudo = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))
    derechos_pagados = rifa.derechos_pagados or 0
    comision_pagada = rifa.comision_pagada or 0
    poliza_pagada = rifa.poliza_pagada or 0
    esc = reglas.liquidar(
        params,
        rifa.precio_boleto or 0,
        vendidos,
        rifa.valor_premio or 0,
        derechos_pagados,
        comision_pagada,
        poliza_pagada,
    )
    ahora = reloj.ahora()
    liq = Liquidacion(
        rifa_id=rifa.id,
        boletos_vendidos=esc.boletos_vendidos,
        ventas=esc.ventas,
        costo_pasarela=esc.costo_pasarela,
        derechos_pagados=derechos_pagados,
        derechos_causados=esc.derechos_causados,
        devolucion_derechos=esc.devolucion_derechos,
        comision_pagada=comision_pagada,
        comision_causada=esc.comision_causada,
        devolucion_comision=esc.devolucion_comision,
        comision_descontada=esc.comision_descontada,
        poliza_pagada=poliza_pagada,
        desembolso=esc.desembolso,
        pagado_por_adelantado=esc.pagado_por_adelantado,
        neto_despues_de_costos=esc.te_quedan,
        parametros=_porcentajes(db, params, bool(rifa.parametros_congelados)),
        estado_desembolso=EstadoDesembolso.ESPERA_ENTREGA,
        nota=NOTA_DESEMBOLSO,
        calculada_por=getattr(actor, "id", None),
        calculada_en=ahora,
    )
    db.add(liq)
    try:
        db.flush()
    except IntegrityError as e:
        db.rollback()
        raise Conflicto("LIQUIDACION_EXISTENTE", "Esta rifa ya tiene su liquidación. No se calcula dos veces.") from e

    lineas = [
        ("custodia_compradores", esc.ventas, 0),
        ("pasarela_costos", 0, esc.costo_pasarela),
        ("rifador_por_pagar", 0, esc.ventas - esc.costo_pasarela - esc.comision_descontada),
        # «Verificada por Clover»: la comisión sale de lo vendido y desde ya es ingreso de Clover.
        ("comision_ganada", 0, esc.comision_descontada),
        ("derechos_por_pagar_operador", esc.devolucion_derechos, 0),
        ("rifador_por_pagar", 0, esc.devolucion_derechos),
        ("comision_cobrada_anticipada", esc.devolucion_comision, 0),
        ("rifador_por_pagar", 0, esc.devolucion_comision),
    ]
    if any(d or c for _, d, c in lineas):
        pagos.asentar(db, f"Liquidación de la rifa {rifa.codigo}", lineas, rifa_id=rifa.id)
    operador.tramitar_si_hay(
        db,
        rifa.modo_operador,
        "liquidar_derechos",
        {
            "rifa": rifa.codigo,
            "boletos_vendidos": esc.boletos_vendidos,
            "ventas": esc.ventas,
            "derechos_pagados": derechos_pagados,
            "derechos_causados": esc.derechos_causados,
            "devolucion_derechos": esc.devolucion_derechos,
        },
        rifa.id,
        rifa.rifador_id,
        actor,
    )
    auditoria.registrar(
        db,
        "liquidacion.calculada",
        "rifa",
        rifa.codigo,
        actor,
        {
            "boletos_vendidos": esc.boletos_vendidos,
            "ventas": esc.ventas,
            "costo_pasarela": esc.costo_pasarela,
            "devolucion_derechos": esc.devolucion_derechos,
            "devolucion_comision": esc.devolucion_comision,
            "comision_descontada": esc.comision_descontada,
            "desembolso": esc.desembolso,
            "desembolso_texto": formato_pesos(esc.desembolso, rifa.moneda),
        },
    )
    eventos.publicar(
        db,
        "dinero.rifa_liquidada",
        {"rifa_codigo": rifa.codigo, "ventas": esc.ventas, "comision": esc.comision_causada, "neto": esc.desembolso},
    )
    db.commit()
    return _liquidacion_dict(db, rifa, liq)


def ver_liquidacion(db: Session, codigo: str, rifador: Any | None = None) -> dict[str, Any]:
    rifa = _rifa_del_rifador(db, codigo, rifador) if rifador is not None else ciclo.obtener(db, codigo)
    liq = db.scalar(select(Liquidacion).where(Liquidacion.rifa_id == rifa.id))
    if liq is None:
        raise NoEncontrado(
            "Esta rifa todavía no tiene liquidación. Se calcula después del sorteo.", "LIQUIDACION_NO_ENCONTRADA"
        )
    return _liquidacion_dict(db, rifa, liq)
