"""Sorteo con número aleatorio (pieza 2): acompaña a la lotería, no la reemplaza.

Reglas (norma §3.3.3.1 p. 35–36, §3.3.4 p. 36, §8):
- El número lo pide el sistema a la hora autorizada, solo (`ejecutar`, trabajo en segundo plano). No hay ruta ni
  función pública que reciba un número: el único que escribe `numero_aleatorio` es `_resolver`, con lo que trae el
  generador, y solo una vez por intento.
- Antes, dos personas distintas ARMAN el sorteo (doble control); ninguna puede haber aprobado esa rifa.
- Ganador = número módulo 10^cifras (universo «emitidos», la norma) o el vendido en la posición número módulo vendidos
  (universo «vendidos», variante). Se valida contra la lista de vendidos SELLADA al cierre.
- Número sin vender → «próximo a reprogramar»; sin respuesta → procedimiento de falla con doble control. Nunca se pide
  un número nuevo para descartar uno que ya llegó; reenviar es reenviar LA MISMA solicitud.
- Bitácora en cada acto.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso import permisos as acceso_permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import ReporteVentas
from app.modulos.transparencia import adaptadores, comun, sellado
from app.modulos.transparencia.modelos import (
    ESTADOS_CERRADOS_GNA,
    MAQUINA_SORTEO_GNA,
    AccionDecision,
    Acta,
    ConfigSorteo,
    Decision,
    EstadoDecision,
    EstadoReprogramacion,
    EstadoSorteoGna,
    Reprogramacion,
    SorteoGna,
    TipoHuella,
    TipoSorteo,
)

E = EstadoSorteoGna

ESTADOS_TEXTO = {
    E.PROGRAMADO: "Programado",
    E.ARMANDO: "Esperando a la persona 2",
    E.ARMADO: "Armado",
    E.SOLICITADO: "Esperando respuesta",
    E.SIN_RESPUESTA: "Falla · sin respuesta",
    E.GANADOR: "Ganador vendido",
    E.SIN_VENDER: "Sin vender · próximo a reprogramar",
    E.DETENIDO: "Detenido · por reprogramar",
    E.SUSPENDIDO: "Suspendido · por reprogramar",
    E.NO_ARMADO: "No se armó a tiempo · por reprogramar",
    E.REPROGRAMADO: "Reprogramado",
}

# Rifas con sorteo propio: desde que la autoridad la autoriza hasta el final.
ESTADOS_RIFA_CON_SORTEO = {
    EstadoRifa.AUTORIZADA,
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
    EstadoRifa.PREMIO_ENTREGADO,
    EstadoRifa.LIQUIDADA,
}
ESTADOS_RIFA_EDITABLE = {EstadoRifa.BORRADOR, EstadoRifa.DEVUELTA, EstadoRifa.EN_REVISION}


# ============================================================== tipo de sorteo (TR1, sustituto de A-11)


def opciones_tipo(db: Session, rifa: Rifa) -> dict[str, Any]:
    disponible = bool(comun.parametro(db, "gna_disponible"))
    cantidad = rifa.cantidad_boletos
    loteria_ok = cantidad is None or cantidad <= 10_000
    tipo = sellado.tipo_sorteo(db, rifa)
    cierre = rifa.cierre_ventas_en
    return {
        "rifa": rifa.codigo,
        "tipo_sorteo": tipo,
        "editable": rifa.estado in ESTADOS_RIFA_EDITABLE and getattr(rifa, "tipo_sorteo", None) is None,
        "cantidad_boletos": cantidad,
        "fecha_sorteo": comun.iso(rifa.fecha_sorteo),
        "cierre_ventas": comun.iso(cierre),
        "cierre_ventas_texto": comun.fecha_hora(cierre),
        "opciones": [
            {
                "tipo": "loteria",
                "titulo": "Con una lotería tradicional",
                "disponible": loteria_ok,
                "motivo_no_disponible": None
                if loteria_ok
                else f"No disponible para {comun.miles(cantidad)} boletos: el premio mayor tiene 4 cifras.",
                "puntos": [
                    "Gana el boleto que coincide con las últimas cifras del premio mayor de la lotería que elijas.",
                    "Rifas de 100, 1.000 o 10.000 boletos.",
                    "El sorteo lo hace y lo transmite la lotería. No necesitas transmitir.",
                    "Apenas sale el resultado, registras el número ganador y el enlace oficial.",
                ],
                "transmision_obligatoria": False,
            },
            {
                "tipo": "gna",
                "titulo": "Con número aleatorio en vivo",
                "disponible": disponible,
                "motivo_no_disponible": None
                if disponible
                else (
                    "Todavía no está disponible. Lo activamos cuando el operador y la autoridad aprueben el generador."
                ),
                "puntos": [
                    "Clover pide un número al azar que cualquiera puede comprobar, a la hora autorizada, y lo "
                    "transmite en vivo.",
                    "Cualquier tamaño del catálogo, también 100.000 boletos.",
                    "La transmisión en vivo es obligatoria, en la fecha y hora de la autorización.",
                    "Tiene un costo por sorteo: [por cotizar].",
                ],
                "transmision_obligatoria": True,
                "costo": None,
                "costo_texto": "[por cotizar]",
            },
        ],
        "sin_vender": "No hay ganador en ese intento y debes pedir a la autoridad una nueva fecha. Clover te guía.",
        "fuente": "Norma §6.1 p. 43 y §15.2.8 p. 78 (tipo de sorteo: GNA o Lotería); §2.2 p. 22 (transmisión con GNA)",
    }


def fijar_tipo(db: Session, rifa: Rifa, tipo: str, actor: Usuario) -> dict[str, Any]:
    if tipo not in (TipoSorteo.LOTERIA, TipoSorteo.GNA):
        raise ErrorClover("TIPO_SORTEO_INVALIDO", "El tipo de sorteo es «loteria» o «gna».", 422)
    if getattr(rifa, "tipo_sorteo", None) is not None:
        raise ErrorClover("TIPO_SORTEO_DEL_NUCLEO", "El tipo de sorteo ya lo guarda la rifa.", 409)
    if rifa.estado not in ESTADOS_RIFA_EDITABLE:
        raise ErrorClover(
            "TIPO_SORTEO_NO_EDITABLE",
            "No puedes cambiar cómo se elige al ganador después de que la autoridad apruebe la rifa.",
            409,
        )
    if tipo == TipoSorteo.GNA and not comun.parametro(db, "gna_disponible"):
        raise ErrorClover("GNA_NO_DISPONIBLE", "El sorteo con número aleatorio todavía no está disponible.", 409)
    if tipo == TipoSorteo.LOTERIA and rifa.cantidad_boletos and rifa.cantidad_boletos > 10_000:
        raise ErrorClover(
            "LOTERIA_NO_DISPONIBLE",
            f"Con {comun.miles(rifa.cantidad_boletos)} boletos solo se puede sortear con número aleatorio: el premio "
            "mayor de las loterías tiene 4 cifras.",
            409,
        )
    fila = db.get(ConfigSorteo, rifa.id)
    if fila is None:
        fila = ConfigSorteo(rifa_id=rifa.id, tipo_sorteo=tipo, actualizado_por=actor.id, actualizado_en=reloj.ahora())
        db.add(fila)
    else:
        fila.tipo_sorteo = tipo
        fila.actualizado_por = actor.id
        fila.actualizado_en = reloj.ahora()
    auditoria.registrar(db, "transparencia.tipo_sorteo", "rifa", rifa.codigo, actor, {"tipo_sorteo": tipo})
    db.commit()
    return opciones_tipo(db, rifa)


# ============================================================== sorteo actual


def asegurar_sorteo(db: Session, rifa: Rifa) -> SorteoGna | None:
    """El intento vigente de una rifa con número aleatorio; crea el primero si hace falta. Sin commit."""
    if sellado.tipo_sorteo(db, rifa) != TipoSorteo.GNA or rifa.estado not in ESTADOS_RIFA_CON_SORTEO:
        return None
    actual = sorteo_actual(db, rifa.id)
    if actual is not None:
        return actual
    if rifa.fecha_sorteo is None:
        return None
    s = SorteoGna(
        rifa_id=rifa.id,
        intento=1,
        estado=E.PROGRAMADO,
        programado_para=rifa.fecha_sorteo,
        acto=rifa.numero_autorizacion,
        universo=str(comun.parametro(db, "gna_universo")),
        cifras=comun.cifras(db, rifa.cantidad_boletos),
        emitidos=rifa.cantidad_boletos or 0,
        generador=adaptadores.generador().nombre,
    )
    db.add(s)
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.sorteo_programado",
        "rifa",
        rifa.codigo,
        None,
        {"intento": 1, "programado_para": comun.iso(s.programado_para), "universo": s.universo},
    )
    return s


def sorteo_actual(db: Session, rifa_id: uuid.UUID, bloquear: bool = False) -> SorteoGna | None:
    q = select(SorteoGna).where(SorteoGna.rifa_id == rifa_id).order_by(SorteoGna.intento.desc()).limit(1)
    if bloquear:
        q = q.with_for_update()
    return db.scalar(q)


def intentos(db: Session, rifa_id: uuid.UUID) -> list[SorteoGna]:
    return list(db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == rifa_id).order_by(SorteoGna.intento)))


def _exigir_sorteo(db: Session, codigo: str, bloquear: bool = True) -> tuple[Rifa, SorteoGna]:
    rifa = comun.rifa_por_codigo(db, codigo)
    asegurar_sorteo(db, rifa)
    s = sorteo_actual(db, rifa.id, bloquear=bloquear)
    if s is None:
        raise NoEncontrado("Esta rifa no tiene sorteo con número aleatorio.", "SORTEO_GNA_NO_ENCONTRADO")
    return rifa, s


def _cambiar(db: Session, s: SorteoGna, hacia: EstadoSorteoGna) -> None:
    MAQUINA_SORTEO_GNA.validar(s.estado, hacia)
    s.estado = hacia


# ============================================================== revisión previa (TA1a: 7 de 7)


def revision(db: Session, rifa: Rifa, s: SorteoGna) -> list[dict[str, Any]]:
    from app.modulos.transparencia import transmision

    ajustes = sellado.ajustes(db)
    items: list[dict[str, Any]] = []

    def item(clave: str, que: str, ok: bool, detalle: str) -> None:
        items.append(
            {"clave": clave, "que": que, "ok": ok, "estado": "en_orden" if ok else "falla", "detalle": detalle}
        )

    cerradas = rifa.estado != EstadoRifa.EN_VENTA and rifa.ventas_cerradas_en is not None
    lista = sellado.lista_de(db, rifa.id)
    item(
        "ventas_cerradas",
        "Ventas cerradas",
        cerradas,
        f"{comun.fecha_hora(rifa.ventas_cerradas_en)} · {comun.miles(lista[0].vendidos) if lista else '?'} vendidos"
        if cerradas
        else "Las ventas siguen abiertas",
    )
    reporte = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == rifa.id))
    item(
        "boleteria_reportada",
        "Boletería reportada",
        reporte is not None,
        f"a la autoridad · {comun.fecha_hora(reporte.generado_en)}" if reporte else "Falta el reporte de boletería",
    )
    if lista:
        estado = sellado.estado_sello(db, lista[1])
        item(
            "lista_sellada",
            "Lista de vendidos sellada",
            True,
            f"huella {comun.corta(lista[1].huella)} · "
            + ("bloque confirmado" if estado["estado"] == "sellado" else f"sello {estado['estado']}"),
        )
    else:
        item("lista_sellada", "Lista de vendidos sellada", False, "La lista de vendidos no está sellada")
    try:
        info = adaptadores.generador().info(ajustes)
        auditada = bool(info["auditoria"]["valida"]) and int(info["auditoria"].get("criticas_o_altas", 0)) == 0
        item(
            "contrato",
            "Contrato del sorteo",
            auditada,
            f"{comun.corta(info['contrato'])} · auditoría {info['auditoria']['firma']}",
        )
        minimo = int(ajustes["gna_saldo_minimo_solicitudes"])
        saldo = int(info["saldo_solicitudes"])
        item(
            "saldo",
            "Saldo del servicio de azar",
            saldo >= minimo,
            f"alcanza para {saldo} solicitudes" if saldo >= minimo else f"alcanza para {saldo}; mínimo {minimo}",
        )
    except ErrorClover as exc:
        item("contrato", "Contrato del sorteo", False, exc.mensaje)
        item("saldo", "Saldo del servicio de azar", False, exc.mensaje)
    ok_tx, detalle_tx = transmision.lista_para_sorteo(db, s)
    item("transmision", "Transmisión", ok_tx, detalle_tx)
    desfase = abs(reloj.desplazamiento().total_seconds())
    item(
        "reloj",
        "Reloj del sistema",
        True,
        "hora del servidor; en ensayo el reloj puede estar adelantado a propósito"
        if desfase
        else "hora del servidor sin desplazamiento",
    )
    return items


# ============================================================== doble control


def _nombre(u: Usuario | None) -> str | None:
    if u is None:
        return None
    return " ".join(p for p in (u.nombres, u.apellidos) if p) or u.codigo


def _rol(db: Session, u: Usuario) -> str | None:
    roles = acceso_permisos.roles_panel(u)
    return roles[0] if roles else None


def _exigir_persona_independiente(db: Session, rifa: Rifa, actor: Usuario) -> None:
    if actor.id in ciclo.quien_aprobo(db, rifa.id):
        raise ErrorClover(
            "APROBO_LA_RIFA",
            "Quien aprobó esta rifa no puede armar su sorteo. Pídeselo a otra persona del equipo.",
            409,
        )


def _ventana_armado(db: Session, s: SorteoGna) -> tuple[datetime, datetime]:
    desde = s.programado_para - timedelta(hours=int(comun.parametro(db, "gna_armado_desde_horas")))
    hasta = s.programado_para - timedelta(minutes=int(comun.parametro(db, "gna_armado_limite_minutos")))
    return desde, hasta


def armar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    """Persona 1: revisa la lista y arma. No pide ningún número."""
    rifa, s = _exigir_sorteo(db, codigo)
    if s.estado != E.PROGRAMADO:
        raise ErrorClover("SORTEO_NO_PROGRAMADO", "Este sorteo ya se armó o ya no se puede armar.", 409)
    _exigir_persona_independiente(db, rifa, actor)
    desde, hasta = _ventana_armado(db, s)
    ahora = reloj.ahora()
    if not desde <= ahora <= hasta:
        raise ErrorClover(
            "ARMADO_FUERA_DE_HORA",
            f"El sorteo se arma entre las {comun.fecha_hora(desde)} y las {comun.fecha_hora(hasta)}.",
            409,
            detalles={"desde": comun.iso(desde), "hasta": comun.iso(hasta)},
        )
    items = revision(db, rifa, s)
    if not all(i["ok"] for i in items):
        raise ErrorClover(
            "REVISION_NO_SUPERADA",
            "La revisión previa tiene puntos en falla: el sorteo no se puede armar.",
            409,
            detalles={"revision": items},
        )
    _cambiar(db, s, E.ARMANDO)
    s.armado_por = actor.id
    s.armado_en = ahora
    s.revision_armado = items
    auditoria.registrar(db, "transparencia.sorteo_armado_1", "rifa", rifa.codigo, actor, {"intento": s.intento})
    db.commit()
    return vista_panel(db, rifa, actor)


def confirmar(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    """Persona 2, distinta de la 1: revisa de nuevo y confirma. Desde aquí sale solo a la hora autorizada."""
    rifa, s = _exigir_sorteo(db, codigo)
    if s.estado != E.ARMANDO:
        raise ErrorClover("SORTEO_SIN_PERSONA_1", "Primero otra persona debe revisar y armar el sorteo.", 409)
    if s.armado_por == actor.id:
        raise ErrorClover(
            "MISMA_PERSONA", "La segunda revisión la hace una persona distinta de la que armó el sorteo.", 409
        )
    _exigir_persona_independiente(db, rifa, actor)
    _, hasta = _ventana_armado(db, s)
    ahora = reloj.ahora()
    if ahora > hasta:
        raise ErrorClover(
            "ARMADO_FUERA_DE_HORA", f"El sorteo debía quedar armado antes de las {comun.fecha_hora(hasta)}.", 409
        )
    items = revision(db, rifa, s)
    if not all(i["ok"] for i in items):
        raise ErrorClover(
            "REVISION_NO_SUPERADA",
            "La revisión previa tiene puntos en falla: el sorteo no se puede armar.",
            409,
            detalles={"revision": items},
        )
    lista = sellado.lista_de(db, rifa.id)
    _cambiar(db, s, E.ARMADO)
    s.confirmado_por = actor.id
    s.confirmado_en = ahora
    s.revision_confirmacion = items
    s.lista_huella = lista[1].huella if lista else None
    s.semilla = f"{rifa.codigo}|{s.intento}|{s.lista_huella}"
    auditoria.registrar(
        db,
        "transparencia.sorteo_armado",
        "rifa",
        rifa.codigo,
        actor,
        {"intento": s.intento, "persona_1": str(s.armado_por), "lista_huella": s.lista_huella},
    )
    db.commit()
    return vista_panel(db, rifa, actor)


# ============================================================== trabajo: la solicitud sale sola


def ejecutar(db: Session) -> int:
    """Trabajo en segundo plano. Sin intervención: vence el armado, pide el número a la hora autorizada, recoge la
    respuesta, abre la falla. Hace su commit."""
    ahora = reloj.ahora()
    activos = [E.PROGRAMADO, E.ARMANDO, E.ARMADO, E.SOLICITADO, E.SIN_RESPUESTA, E.SUSPENDIDO]
    # Primero, rifas con número aleatorio que aún no tienen intento.
    rifas_gna = db.scalars(
        select(Rifa)
        .join(ConfigSorteo, ConfigSorteo.rifa_id == Rifa.id)
        .where(ConfigSorteo.tipo_sorteo == TipoSorteo.GNA, Rifa.estado.in_(ESTADOS_RIFA_CON_SORTEO))
    )
    for r in list(rifas_gna):
        asegurar_sorteo(db, r)
    db.commit()
    ids = list(db.scalars(select(SorteoGna.id).where(SorteoGna.estado.in_(activos))))
    hechos = 0
    ajustes = sellado.ajustes(db)
    for sid in ids:
        s = db.scalar(select(SorteoGna).where(SorteoGna.id == sid).with_for_update())
        if s is None or s.estado not in activos:
            db.rollback()
            continue
        rifa = db.get(Rifa, s.rifa_id)
        if rifa is None:
            db.rollback()
            continue
        if _paso(db, rifa, s, ahora, ajustes):
            hechos += 1
        db.commit()
    return hechos


def _paso(db: Session, rifa: Rifa, s: SorteoGna, ahora: datetime, ajustes: dict[str, Any]) -> bool:
    _, limite = _ventana_armado(db, s)
    if s.estado in (E.PROGRAMADO, E.ARMANDO) and ahora > limite:
        _cambiar(db, s, E.NO_ARMADO)
        s.motivo_cierre = "El sorteo no quedó armado con las dos personas a tiempo."
        texto = (
            f"El sorteo de la rifa {rifa.codigo} ({rifa.nombre_premio}) programado para el "
            f"{comun.fecha_hora(s.programado_para)} no quedó armado a tiempo. Se pedirá la reprogramación."
        )
        _avisar_autoridad(db, f"Sorteo no armado: {rifa.codigo}", texto)
        _avisar_rifador(db, rifa, "Tu sorteo debe reprogramarse", texto)
        auditoria.registrar(db, "transparencia.sorteo_no_armado", "rifa", rifa.codigo, None, {"intento": s.intento})
        return True
    if s.estado == E.ARMADO and ahora >= s.programado_para:
        _solicitar(db, rifa, s, ahora, ajustes)
        return True
    if s.estado in (E.SOLICITADO, E.SIN_RESPUESTA, E.SUSPENDIDO) and s.solicitud_ref:
        respuesta = adaptadores.generador().consultar(s.solicitud_ref, s.semilla or "", _base_espera(s), ajustes)
        if respuesta is not None:
            if s.estado == E.SUSPENDIDO:
                if s.respuesta_tardia is None:
                    s.respuesta_tardia = {
                        "ref": respuesta.ref,
                        "recibida_en": comun.iso(respuesta.recibida_en),
                        "numero_aleatorio": str(respuesta.numero),
                        "nota": "Llegó después de suspender el sorteo: no se usa y queda público.",
                    }
                    auditoria.registrar(
                        db, "transparencia.respuesta_tardia", "rifa", rifa.codigo, None, s.respuesta_tardia
                    )
                    return True
                return False
            _resolver(db, rifa, s, respuesta, ajustes)
            return True
        if s.estado == E.SOLICITADO:
            espera = timedelta(minutes=int(ajustes["gna_espera_respuesta_minutos"]))
            if ahora >= _base_espera(s) + espera:
                _abrir_falla(db, rifa, s, ahora)
                return True
    return False


def _base_espera(s: SorteoGna) -> datetime:
    base = s.solicitud_en or reloj.ahora()
    if s.ultimo_reenvio_en and s.ultimo_reenvio_en > base:
        return s.ultimo_reenvio_en
    return base


def _solicitar(db: Session, rifa: Rifa, s: SorteoGna, ahora: datetime, ajustes: dict[str, Any]) -> None:
    if s.solicitud_ref is not None:
        raise ErrorClover("SORTEO_YA_SOLICITADO", "Este sorteo ya pidió su número.", 409)
    solicitud = adaptadores.generador().solicitar(s.semilla or "", ajustes)
    _cambiar(db, s, E.SOLICITADO)
    s.solicitud_ref = solicitud.ref
    s.solicitud_en = solicitud.enviada_en
    s.solicitud_datos = solicitud.datos
    s.retraso_segundos = max(0, int((ahora - s.programado_para).total_seconds()))
    auditoria.registrar(
        db,
        "transparencia.numero_solicitado",
        "rifa",
        rifa.codigo,
        None,
        {"intento": s.intento, "solicitud": s.solicitud_ref, "retraso_segundos": s.retraso_segundos},
    )


def _abrir_falla(db: Session, rifa: Rifa, s: SorteoGna, ahora: datetime) -> None:
    _cambiar(db, s, E.SIN_RESPUESTA)
    s.aviso_falla_en = ahora
    texto = (
        f"La solicitud del número del sorteo de la rifa {rifa.codigo} ({rifa.nombre_premio}), enviada a las "
        f"{comun.hora_seg(s.solicitud_en)}, no tuvo respuesta en "
        f"{comun.parametro(db, 'gna_espera_respuesta_minutos')} minutos. La solicitud sigue abierta."
    )
    _avisar_autoridad(db, f"Falla del sorteo: {rifa.codigo}", texto)
    auditoria.registrar(
        db, "transparencia.sorteo_sin_respuesta", "rifa", rifa.codigo, None, {"solicitud": s.solicitud_ref}
    )


def _resolver(db: Session, rifa: Rifa, s: SorteoGna, respuesta: Any, ajustes: dict[str, Any]) -> None:
    """Lo único que escribe el número: lo trae el generador. Una sola vez por intento."""
    if s.numero_aleatorio is not None:
        raise ErrorClover("NUMERO_YA_RECIBIDO", "Este sorteo ya tiene su número: no se cambia ni se repite.", 409)
    generador = adaptadores.generador()
    verificada = bool(generador.verificar(respuesta.numero, respuesta.prueba))
    if not verificada:
        auditoria.registrar(
            db, "transparencia.prueba_invalida", "rifa", rifa.codigo, None, {"respuesta": respuesta.ref}
        )
        return  # no se usa un número sin prueba válida: sigue esperando o abre la falla
    lista = sellado.lista_de(db, rifa.id)
    vendidos = [int(n) for n in (lista[1].contenido.get("vendidos", []) if lista else [])]
    numero = int(respuesta.numero)
    if s.universo == "vendidos":
        ganador = vendidos[numero % len(vendidos)] if vendidos else None
    else:
        ganador = numero % (10**s.cifras)
    vendido = ganador is not None and ganador in set(vendidos)
    ahora = reloj.ahora()
    s.respuesta_ref = respuesta.ref
    s.recibido_en = respuesta.recibida_en
    s.numero_aleatorio = str(numero)
    s.prueba = respuesta.prueba
    s.prueba_verificada = True
    s.numero_ganador = ganador
    s.vendido = vendido
    boleto = None
    if vendido:
        boleto = db.scalar(
            select(Boleto).where(
                Boleto.rifa_id == rifa.id, Boleto.numero == ganador, Boleto.estado != EstadoBoleto.ANULADO
            )
        )
        s.boleto_ganador_id = boleto.id if boleto else None
        _cambiar(db, s, E.GANADOR)
    else:
        _cambiar(db, s, E.SIN_VENDER)
        s.motivo_cierre = "El número sorteado corresponde a un boleto sin vender (norma §3.3.3.1 p. 36)."
    s.publicacion = {
        "registro": comun.iso(ahora),
        "pagina_publica": comun.iso(ahora),
        "app": comun.iso(ahora),
        "transmision": comun.iso(ahora),
        "autoridad": comun.iso(ahora),
        "ganador": comun.iso(ahora) if boleto else None,
    }
    num_txt = comun.numero_texto(ganador, s.cifras)
    datos = {
        "intento": s.intento,
        "numero_aleatorio": s.numero_aleatorio,
        "numero_ganador": num_txt,
        "vendido": vendido,
        "transaccion": s.respuesta_ref,
        "universo": s.universo,
    }
    auditoria.registrar(db, "transparencia.numero_recibido", "rifa", rifa.codigo, None, datos)
    texto = (
        f"Sorteo de la rifa {rifa.codigo} ({rifa.nombre_premio}), intento {s.intento}: número sorteado {num_txt}. "
        + ("Boleto vendido: hay ganador." if vendido else "Boleto sin vender: el sorteo queda próximo a reprogramar.")
        + f" Transacción {s.respuesta_ref}."
    )
    _avisar_autoridad(db, f"Resultado del sorteo: {rifa.codigo}", texto)
    _avisar_rifador(db, rifa, "Resultado de tu sorteo", texto)
    if boleto is not None:
        titular = db.get(Usuario, boleto.titular_id)
        if titular is not None and titular.correo:
            notificador().enviar(
                db,
                "correo",
                titular.correo,
                "¡Tu boleto ganó!",
                f"Tu boleto {num_txt} de la rifa {rifa.nombre_premio} ganó el sorteo. Te contactamos para la entrega.",
            )
    eventos.publicar(
        db,
        "transparencia.sorteo_resuelto",
        {
            "rifa_codigo": rifa.codigo,
            "rifa_id": str(rifa.id),
            "sorteo_gna_id": str(s.id),
            "intento": s.intento,
            "resultado": "ganador_vendido" if vendido else "ganador_no_vendido",
            "numero_ganador": ganador,
            "boleto_ganador_id": str(boleto.id) if boleto else None,
            "transaccion": s.respuesta_ref,
        },
    )
    _generar_acta(db, rifa, s)


# ============================================================== avisos


def _avisar_autoridad(db: Session, asunto: str, texto: str) -> None:
    notificador().enviar(db, "correo", str(comun.parametro(db, "correo_autoridad")), asunto, texto)


def _avisar_rifador(db: Session, rifa: Rifa, asunto: str, texto: str) -> None:
    rifador = db.get(Usuario, rifa.rifador_id)
    if rifador is not None and rifador.correo:
        notificador().enviar(db, "correo", rifador.correo, asunto, texto)


# ============================================================== decisiones con doble control


ACCIONES_POR_ESTADO = {
    AccionDecision.DETENER: {E.PROGRAMADO, E.ARMANDO, E.ARMADO},
    AccionDecision.SEGUIR_ESPERANDO: {E.SIN_RESPUESTA},
    AccionDecision.REENVIAR: {E.SIN_RESPUESTA},
    AccionDecision.SUSPENDER: {E.SIN_RESPUESTA},
}


def proponer(
    db: Session, codigo: str, accion: str, motivo: str, hasta: datetime | None, actor: Usuario
) -> dict[str, Any]:
    rifa, s = _exigir_sorteo(db, codigo)
    try:
        acc = AccionDecision(accion)
    except ValueError:
        raise ErrorClover("ACCION_INVALIDA", "La acción no existe.", 422) from None
    if s.estado not in ACCIONES_POR_ESTADO[acc]:
        raise ErrorClover(
            "ACCION_NO_PERMITIDA", f"No se puede «{acc.value}» con el sorteo en «{ESTADOS_TEXTO[E(s.estado)]}».", 409
        )
    if len((motivo or "").strip()) < 10:
        raise ErrorClover("MOTIVO_CORTO", "Escribe el motivo (mínimo 10 caracteres): queda en el acta.", 422)
    abierta = db.scalar(select(Decision).where(Decision.sorteo_id == s.id, Decision.estado == EstadoDecision.PROPUESTA))
    if abierta is not None:
        raise ErrorClover("DECISION_ABIERTA", "Ya hay una propuesta esperando la segunda firma.", 409)
    if acc == AccionDecision.SEGUIR_ESPERANDO:
        maximo = (s.solicitud_en or reloj.ahora()) + timedelta(
            minutes=int(comun.parametro(db, "gna_espera_maxima_minutos"))
        )
        if hasta is None or hasta <= reloj.ahora() or hasta > maximo:
            raise ErrorClover(
                "ESPERA_INVALIDA", f"Se puede seguir esperando hasta las {comun.hora_seg(maximo)} como máximo.", 422
            )
    if acc == AccionDecision.REENVIAR and s.reenvios >= int(comun.parametro(db, "gna_reenvios_maximos")):
        raise ErrorClover("SIN_REENVIOS", "Ya se usó el reenvío permitido de esta solicitud.", 409)
    d = Decision(
        sorteo_id=s.id,
        accion=acc,
        motivo=motivo.strip(),
        hasta=hasta,
        estado=EstadoDecision.PROPUESTA,
        propuesta_por=actor.id,
        propuesta_en=reloj.ahora(),
    )
    db.add(d)
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.decision_propuesta",
        "rifa",
        rifa.codigo,
        actor,
        {"decision": str(d.id), "accion": acc.value, "motivo": d.motivo, "intento": s.intento},
    )
    db.commit()
    return vista_panel(db, rifa, actor)


def resolver_decision(
    db: Session, codigo: str, decision_id: uuid.UUID, aprobar: bool, actor: Usuario
) -> dict[str, Any]:
    rifa, s = _exigir_sorteo(db, codigo)
    d = db.scalar(select(Decision).where(Decision.id == decision_id, Decision.sorteo_id == s.id).with_for_update())
    if d is None or d.estado != EstadoDecision.PROPUESTA:
        raise NoEncontrado("No hay una propuesta abierta con ese número.", "DECISION_NO_ENCONTRADA")
    if d.propuesta_por == actor.id:
        raise ErrorClover("MISMA_PERSONA", "La segunda firma la pone una persona distinta de quien propuso.", 409)
    d.resuelta_por = actor.id
    d.resuelta_en = reloj.ahora()
    if not aprobar:
        d.estado = EstadoDecision.RECHAZADA
        auditoria.registrar(db, "transparencia.decision_rechazada", "rifa", rifa.codigo, actor, {"decision": str(d.id)})
        db.commit()
        return vista_panel(db, rifa, actor)
    if s.estado not in ACCIONES_POR_ESTADO[AccionDecision(d.accion)]:
        raise ErrorClover("ACCION_NO_PERMITIDA", "El sorteo cambió de estado: la propuesta ya no aplica.", 409)
    d.estado = EstadoDecision.APROBADA
    ajustes = sellado.ajustes(db)
    if d.accion == AccionDecision.DETENER:
        _cambiar(db, s, E.DETENIDO)
        s.motivo_cierre = d.motivo
        _avisar_autoridad(
            db, f"Sorteo detenido: {rifa.codigo}", f"Se detuvo el sorteo antes de la solicitud: {d.motivo}"
        )
    elif d.accion == AccionDecision.SEGUIR_ESPERANDO:
        s.espera_hasta = d.hasta
    elif d.accion == AccionDecision.REENVIAR:
        if s.numero_aleatorio is not None or s.solicitud_ref is None:
            raise ErrorClover("NUMERO_YA_RECIBIDO", "Ya llegó un número: no se reenvía nada.", 409)
        adaptadores.generador().reenviar(s.solicitud_ref, ajustes)
        s.reenvios += 1
        s.ultimo_reenvio_en = reloj.ahora()
        _cambiar(db, s, E.SOLICITADO)
    elif d.accion == AccionDecision.SUSPENDER:
        _cambiar(db, s, E.SUSPENDIDO)
        s.motivo_cierre = d.motivo
        _avisar_autoridad(db, f"Sorteo suspendido: {rifa.codigo}", f"Sin respuesta del generador: {d.motivo}")
        _avisar_rifador(db, rifa, "Tu sorteo fue suspendido", f"Debes pedir la reprogramación. Motivo: {d.motivo}")
    auditoria.registrar(
        db,
        "transparencia.decision_aprobada",
        "rifa",
        rifa.codigo,
        actor,
        {"decision": str(d.id), "accion": d.accion, "propuesta_por": str(d.propuesta_por), "intento": s.intento},
    )
    if s.estado in (E.DETENIDO, E.SUSPENDIDO):
        _generar_acta(db, rifa, s)
    db.commit()
    return vista_panel(db, rifa, actor)


# ============================================================== acta


def _contenido_acta(db: Session, rifa: Rifa, s: SorteoGna) -> dict[str, Any]:
    from app.modulos.transparencia import transmision

    lista = sellado.lista_de(db, rifa.id)
    decisiones = list(db.scalars(select(Decision).where(Decision.sorteo_id == s.id).order_by(Decision.propuesta_en)))
    return {
        "v": sellado.VERSION_SUSTITUTA,
        "tipo": "acta_sorteo",
        "rifa": rifa.codigo,
        "nombre_rifa": rifa.nombre_premio,
        "autorizacion": s.acto or rifa.numero_autorizacion,
        "intento": s.intento,
        "hora_autorizada": comun.iso(s.programado_para),
        "universo": s.universo,
        "cifras": s.cifras,
        "lista_vendidos": {
            "huella": lista[1].huella if lista else None,
            "vendidos": lista[0].vendidos if lista else None,
            "emitidos": lista[0].emitidos if lista else None,
        },
        "armado": {
            "persona_1": str(s.armado_por) if s.armado_por else None,
            "persona_1_en": comun.iso(s.armado_en),
            "persona_2": str(s.confirmado_por) if s.confirmado_por else None,
            "persona_2_en": comun.iso(s.confirmado_en),
        },
        "solicitud": {"ref": s.solicitud_ref, "en": comun.iso(s.solicitud_en), "reenvios": s.reenvios},
        "respuesta": {
            "ref": s.respuesta_ref,
            "en": comun.iso(s.recibido_en),
            "numero_aleatorio": s.numero_aleatorio,
            "prueba_verificada": s.prueba_verificada,
        },
        "resultado": {
            "estado": s.estado,
            "numero_ganador": comun.numero_texto(s.numero_ganador, s.cifras),
            "vendido": s.vendido,
            "motivo": s.motivo_cierre,
        },
        "decisiones": [
            {"accion": d.accion, "estado": d.estado, "motivo": d.motivo, "en": comun.iso(d.propuesta_en)}
            for d in decisiones
        ],
        "transmision": transmision.resumen_para_acta(db, s),
        "generador": s.generador,
    }


def _generar_acta(db: Session, rifa: Rifa, s: SorteoGna) -> Acta:
    existente = db.scalar(select(Acta).where(Acta.sorteo_id == s.id))
    if existente is not None:
        return existente
    contenido = _contenido_acta(db, rifa, s)
    acta = Acta(sorteo_id=s.id, contenido=contenido, huella=comun.huella_de(contenido), generada_en=reloj.ahora())
    db.add(acta)
    db.flush()
    return acta


def firmar_acta(db: Session, codigo: str, nota: str | None, actor: Usuario) -> dict[str, Any]:
    rifa, s = _exigir_sorteo(db, codigo)
    acta = db.scalar(select(Acta).where(Acta.sorteo_id == s.id).with_for_update())
    if acta is None:
        raise ErrorClover("ACTA_NO_DISPONIBLE", "El acta se genera cuando el sorteo termina.", 409)
    ahora = reloj.ahora()
    if acta.firma1_por is None:
        acta.firma1_por, acta.firma1_en, acta.firma1_nota = actor.id, ahora, nota
        accion = "transparencia.acta_firma_1"
    elif acta.firma2_por is None:
        if acta.firma1_por == actor.id:
            raise ErrorClover("MISMA_PERSONA", "La segunda firma del acta la pone una persona distinta.", 409)
        acta.firma2_por, acta.firma2_en, acta.firma2_nota = actor.id, ahora, nota
        accion = "transparencia.acta_firmada"
        sellado.registrar_documento(
            db,
            TipoHuella.ACTA,
            f"{rifa.codigo}-{s.intento}",
            rifa.id,
            {**acta.contenido, "firmas": [str(acta.firma1_por), str(acta.firma2_por)], "huella_acta": acta.huella},
        )
    else:
        raise ErrorClover("ACTA_FIRMADA", "El acta ya tiene las dos firmas.", 409)
    auditoria.registrar(db, accion, "rifa", rifa.codigo, actor, {"intento": s.intento, "huella_acta": acta.huella})
    db.commit()
    return vista_panel(db, rifa, actor)


# ============================================================== reprogramación (§3.3.1.6, TR2e)


def solicitar_reprogramacion(
    db: Session, rifa: Rifa, fecha_propuesta: datetime | None, motivo: str | None, rifador: Usuario
) -> dict[str, Any]:
    s = sorteo_actual(db, rifa.id, bloquear=True)
    if s is None or s.estado not in ESTADOS_CERRADOS_GNA:
        raise ErrorClover("SIN_REPROGRAMACION", "Este sorteo no necesita reprogramación.", 409)
    if db.scalar(
        select(Reprogramacion).where(
            Reprogramacion.sorteo_id == s.id,
            Reprogramacion.estado.in_([EstadoReprogramacion.SOLICITADA, EstadoReprogramacion.REGISTRADA]),
        )
    ):
        raise ErrorClover("REPROGRAMACION_ABIERTA", "Ya enviaste la solicitud de reprogramación.", 409)
    if fecha_propuesta is not None and fecha_propuesta <= reloj.ahora():
        raise ErrorClover("FECHA_INVALIDA", "La nueva fecha debe ser futura.", 422)
    r = Reprogramacion(
        sorteo_id=s.id,
        rifa_id=rifa.id,
        estado=EstadoReprogramacion.SOLICITADA,
        motivo=(motivo or _motivo_por_estado(s)).strip(),
        fecha_propuesta=fecha_propuesta,
        solicitada_por=rifador.id,
        solicitada_en=reloj.ahora(),
    )
    db.add(r)
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.reprogramacion_solicitada",
        "rifa",
        rifa.codigo,
        rifador,
        {"intento": s.intento, "fecha_propuesta": comun.iso(fecha_propuesta)},
    )
    db.commit()
    return vista_rifador(db, rifa)


def _motivo_por_estado(s: SorteoGna) -> str:
    return {
        E.SIN_VENDER: "Número ganador sin vender",
        E.SUSPENDIDO: "Sorteo suspendido sin respuesta del generador",
        E.DETENIDO: "Sorteo detenido antes de la solicitud",
        E.NO_ARMADO: "El sorteo no se armó a tiempo",
    }.get(E(s.estado), "Reprogramación")


def registrar_reprogramacion(
    db: Session, codigo: str, acto: str, nueva_fecha: datetime, motivo: str | None, actor: Usuario
) -> dict[str, Any]:
    """Persona 1 del panel: registra la autorización de la autoridad (acto y nueva fecha)."""
    rifa, s = _exigir_sorteo(db, codigo)
    if s.estado not in ESTADOS_CERRADOS_GNA:
        raise ErrorClover("SIN_REPROGRAMACION", "Este sorteo no necesita reprogramación.", 409)
    minimo = reloj.ahora() + timedelta(hours=int(comun.parametro(db, "gna_reprogramacion_minimo_horas")))
    if nueva_fecha < minimo:
        raise ErrorClover("FECHA_INVALIDA", f"La nueva fecha debe ser posterior a {comun.fecha_hora(minimo)}.", 422)
    if len((acto or "").strip()) < 3:
        raise ErrorClover(
            "ACTO_REQUERIDO", "Escribe el número del acto de la autoridad que autoriza la nueva fecha.", 422
        )
    r = db.scalar(
        select(Reprogramacion)
        .where(Reprogramacion.sorteo_id == s.id, Reprogramacion.estado == EstadoReprogramacion.SOLICITADA)
        .with_for_update()
    )
    if db.scalar(
        select(Reprogramacion).where(
            Reprogramacion.sorteo_id == s.id, Reprogramacion.estado == EstadoReprogramacion.REGISTRADA
        )
    ):
        raise ErrorClover("REPROGRAMACION_ABIERTA", "Ya hay una reprogramación esperando la segunda firma.", 409)
    if r is None:
        r = Reprogramacion(
            sorteo_id=s.id,
            rifa_id=rifa.id,
            estado=EstadoReprogramacion.SOLICITADA,
            motivo=motivo or _motivo_por_estado(s),
        )
        db.add(r)
    r.estado = EstadoReprogramacion.REGISTRADA
    r.acto = acto.strip()
    r.nueva_fecha = nueva_fecha
    r.registrada_por = actor.id
    r.registrada_en = reloj.ahora()
    db.flush()
    auditoria.registrar(
        db,
        "transparencia.reprogramacion_registrada",
        "rifa",
        rifa.codigo,
        actor,
        {"intento": s.intento, "acto": r.acto, "nueva_fecha": comun.iso(nueva_fecha)},
    )
    db.commit()
    return vista_panel(db, rifa, actor)


def aprobar_reprogramacion(db: Session, codigo: str, reprogramacion_id: uuid.UUID, actor: Usuario) -> dict[str, Any]:
    """Persona 2: confirma. Cierra el intento y crea el siguiente, que se arma de nuevo con doble control."""
    rifa, s = _exigir_sorteo(db, codigo)
    r = db.scalar(
        select(Reprogramacion)
        .where(Reprogramacion.id == reprogramacion_id, Reprogramacion.sorteo_id == s.id)
        .with_for_update()
    )
    if r is None or r.estado != EstadoReprogramacion.REGISTRADA:
        raise NoEncontrado("No hay una reprogramación registrada con ese número.", "REPROGRAMACION_NO_ENCONTRADA")
    if r.registrada_por == actor.id:
        raise ErrorClover(
            "MISMA_PERSONA", "La reprogramación la confirma una persona distinta de quien la registró.", 409
        )
    if s.estado not in ESTADOS_CERRADOS_GNA or r.nueva_fecha is None:
        raise ErrorClover("SIN_REPROGRAMACION", "Este sorteo ya no se puede reprogramar.", 409)
    _cambiar(db, s, E.REPROGRAMADO)
    nuevo = SorteoGna(
        rifa_id=rifa.id,
        intento=s.intento + 1,
        estado=E.PROGRAMADO,
        programado_para=r.nueva_fecha,
        acto=r.acto,
        universo=s.universo,
        cifras=s.cifras,
        emitidos=s.emitidos,
        generador=adaptadores.generador().nombre,
    )
    db.add(nuevo)
    db.flush()
    r.estado = EstadoReprogramacion.APROBADA
    r.aprobada_por = actor.id
    r.aprobada_en = reloj.ahora()
    r.nuevo_sorteo_id = nuevo.id
    auditoria.registrar(
        db,
        "transparencia.sorteo_reprogramado",
        "rifa",
        rifa.codigo,
        actor,
        {"intento_anterior": s.intento, "intento": nuevo.intento, "acto": r.acto, "fecha": comun.iso(r.nueva_fecha)},
    )
    _avisar_rifador(
        db, rifa, "Tu sorteo tiene nueva fecha", f"El sorteo se hará el {comun.fecha_hora(r.nueva_fecha)} ({r.acto})."
    )
    db.commit()
    return vista_panel(db, rifa, actor)


# ============================================================== vistas


def _persona(db: Session, uid: uuid.UUID | None, en: datetime | None) -> dict[str, Any] | None:
    if uid is None:
        return None
    u = db.get(Usuario, uid)
    return {"nombre": _nombre(u), "rol": _rol(db, u) if u else None, "en": comun.iso(en), "hora": comun.hora_seg(en)}


def _resultado(db: Session, rifa: Rifa, s: SorteoGna) -> dict[str, Any] | None:
    if s.numero_aleatorio is None:
        return None
    n = s.numero_aleatorio
    ultimas = n[-s.cifras :] if len(n) >= s.cifras else n.zfill(s.cifras)
    ganador_txt = comun.numero_texto(s.numero_ganador, s.cifras)
    titular = None
    if s.boleto_ganador_id:
        b = db.get(Boleto, s.boleto_ganador_id)
        titular = b.titular_nombre_publico if b else None
    return {
        "numero_aleatorio": n,
        "numero_aleatorio_inicio": n[: -s.cifras] if len(n) > s.cifras else "",
        "ultimas_cifras": ultimas,
        "cifras": s.cifras,
        "universo": s.universo,
        "numero_ganador": ganador_txt,
        "vendido": s.vendido,
        "ganador_publico": titular,
        "transaccion": s.respuesta_ref,
        "transaccion_corta": comun.corta(s.respuesta_ref),
        "recibido_en": comun.iso(s.recibido_en),
        "recibido_hora": comun.hora_seg(s.recibido_en),
        "prueba_verificada": s.prueba_verificada,
        "explicacion": (
            f"Del número al azar cuentan las últimas {s.cifras} cifras."
            if s.universo == "emitidos"
            else "Gana el vendido en la posición «número al azar módulo cantidad de vendidos» de la lista sellada."
        ),
    }


def _pasos(s: SorteoGna) -> list[dict[str, Any]]:
    armado = s.confirmado_en is not None
    solicitado = s.solicitud_en is not None
    recibido = s.recibido_en is not None

    def paso(n: int, titulo: str, hecho: bool, en_curso: bool, hora: datetime | None, detalle: str) -> dict[str, Any]:
        return {
            "paso": n,
            "titulo": titulo,
            "estado": "hecho" if hecho else ("en_curso" if en_curso else "pendiente"),
            "hora": comun.hora_seg(hora),
            "detalle": detalle,
        }

    return [
        paso(1, "Armar el sorteo", armado, s.estado == E.ARMANDO, s.confirmado_en, "Dos personas revisan y confirman."),
        paso(
            2,
            "Solicitud automática",
            solicitado,
            s.estado == E.ARMADO,
            s.solicitud_en,
            "A la hora autorizada, sin intervención.",
        ),
        paso(
            3,
            "Número con su prueba",
            recibido,
            s.estado in (E.SOLICITADO, E.SIN_RESPUESTA),
            s.recibido_en,
            "La prueba se verifica.",
        ),
        paso(4, "Ganador y publicación", recibido, False, s.recibido_en, "Automáticos, en tiempo real."),
        paso(5, "Acta del sorteo", False, recibido, None, "Firmada por las dos personas."),
    ]


def _acta_vista(db: Session, s: SorteoGna) -> dict[str, Any] | None:
    acta = db.scalar(select(Acta).where(Acta.sorteo_id == s.id))
    if acta is None:
        return None
    return {
        "huella": acta.huella,
        "huella_corta": comun.corta(acta.huella),
        "generada_en": comun.iso(acta.generada_en),
        "firma_1": _persona(db, acta.firma1_por, acta.firma1_en),
        "firma_2": _persona(db, acta.firma2_por, acta.firma2_en),
        "firmada": acta.firma2_por is not None,
        "contenido": acta.contenido,
    }


def vista_panel(db: Session, rifa: Rifa, actor: Usuario | None = None) -> dict[str, Any]:
    from app.modulos.transparencia import transmision

    s = asegurar_sorteo(db, rifa)
    if s is None:
        raise NoEncontrado("Esta rifa no tiene sorteo con número aleatorio.", "SORTEO_GNA_NO_ENCONTRADO")
    ajustes = sellado.ajustes(db)
    ahora = reloj.ahora()
    desde, hasta = _ventana_armado(db, s)
    perfil = db.get(PerfilRifador, rifa.rifador_id)
    lista = sellado.lista_de(db, rifa.id)
    try:
        info = adaptadores.generador().info(ajustes)
    except ErrorClover as exc:
        info = {"error": exc.mensaje}
    decisiones = list(db.scalars(select(Decision).where(Decision.sorteo_id == s.id).order_by(Decision.propuesta_en)))
    reprogramaciones = list(
        db.scalars(
            select(Reprogramacion)
            .where(Reprogramacion.rifa_id == rifa.id)
            .order_by(func.coalesce(Reprogramacion.solicitada_en, Reprogramacion.registrada_en))
        )
    )
    espera = int(ajustes["gna_espera_respuesta_minutos"])
    salida: dict[str, Any] = {
        "rifa": {
            "codigo": rifa.codigo,
            "nombre": rifa.nombre_premio,
            "autorizacion": s.acto or rifa.numero_autorizacion,
            "rifador": perfil.nombre_titular if perfil else None,
            "estado": rifa.estado,
        },
        "sorteo": {
            "id": str(s.id),
            "intento": s.intento,
            "estado": s.estado,
            "estado_texto": ESTADOS_TEXTO[E(s.estado)],
            "programado_para": comun.iso(s.programado_para),
            "programado_texto": comun.fecha_hora(s.programado_para),
            "faltan_segundos": max(0, int((s.programado_para - ahora).total_seconds())),
            "armar_desde": comun.iso(desde),
            "armar_hasta": comun.iso(hasta),
            "universo": s.universo,
            "cifras": s.cifras,
            "emitidos": s.emitidos,
            "generador": s.generador,
            "ensayo": not getattr(adaptadores.generador(), "es_real", False),
        },
        "pasos": _pasos(s),
        "revision": revision(db, rifa, s) if s.estado in (E.PROGRAMADO, E.ARMANDO) else (s.revision_confirmacion or []),
        "doble_control": {
            "persona_1": _persona(db, s.armado_por, s.armado_en),
            "persona_2": _persona(db, s.confirmado_por, s.confirmado_en),
            "regla": "Dos personas distintas; ninguna aprobó esta rifa.",
        },
        "lista_vendidos": {
            "huella": lista[1].huella if lista else None,
            "huella_corta": comun.corta(lista[1].huella) if lista else None,
            "vendidos": lista[0].vendidos if lista else None,
        },
        "solicitud": {
            "ref": s.solicitud_ref,
            "ref_corta": comun.corta(s.solicitud_ref),
            "enviada_en": comun.iso(s.solicitud_en),
            "enviada_hora": comun.hora_seg(s.solicitud_en),
            "retraso_segundos": s.retraso_segundos,
            "reenvios": s.reenvios,
            "contrato": info.get("contrato"),
            "servicio": info.get("servicio"),
            "red": info.get("red"),
            "confirmaciones_pedidas": info.get("confirmaciones"),
            "espera_maxima_minutos": espera,
            "explorador": adaptadores.generador().url_transaccion(s.solicitud_ref, ajustes)
            if s.solicitud_ref and "error" not in info
            else None,
            "sin_boton": "No hay botón para pedir otro número.",
        },
        "resultado": _resultado(db, rifa, s),
        "publicacion": s.publicacion,
        "falla": {
            "abierta": s.estado == E.SIN_RESPUESTA,
            "desde": comun.iso(s.aviso_falla_en),
            "espera_hasta": comun.iso(s.espera_hasta),
            "reenvios_restantes": max(0, int(ajustes["gna_reenvios_maximos"]) - s.reenvios),
            "opciones": [a.value for a, estados in ACCIONES_POR_ESTADO.items() if s.estado in estados],
            "respuesta_tardia": s.respuesta_tardia,
            "pregunta_abierta": "Si se permite una segunda solicitud el mismo día (PLAN-transparencia §6, pregunta 5).",
        },
        "decisiones": [
            {
                "id": str(d.id),
                "accion": d.accion,
                "motivo": d.motivo,
                "hasta": comun.iso(d.hasta),
                "estado": d.estado,
                "propuesta": _persona(db, d.propuesta_por, d.propuesta_en),
                "resuelta": _persona(db, d.resuelta_por, d.resuelta_en),
            }
            for d in decisiones
        ],
        "acta": _acta_vista(db, s),
        "reprogramaciones": [_reprogramacion_vista(db, r) for r in reprogramaciones],
        "transmision": transmision.resumen_corto(db, s),
        "intentos": [_intento_corto(x) for x in intentos(db, rifa.id)],
        "motivo_cierre": s.motivo_cierre,
    }
    if actor is not None:
        salida["acciones"] = {
            "armar": s.estado == E.PROGRAMADO and desde <= ahora <= hasta,
            "confirmar": s.estado == E.ARMANDO and s.armado_por != actor.id and ahora <= hasta,
            "proponer": [a.value for a, estados in ACCIONES_POR_ESTADO.items() if s.estado in estados],
            "firmar_acta": bool(
                salida["acta"]
                and not salida["acta"]["firmada"]
                and (
                    salida["acta"]["firma_1"] is None
                    or db.scalar(select(Acta.firma1_por).where(Acta.sorteo_id == s.id)) != actor.id
                )
            ),
            "pedir_numero": False,
        }
    return salida


def _reprogramacion_vista(db: Session, r: Reprogramacion) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "estado": r.estado,
        "motivo": r.motivo,
        "fecha_propuesta": comun.iso(r.fecha_propuesta),
        "acto": r.acto,
        "nueva_fecha": comun.iso(r.nueva_fecha),
        "solicitada": _persona(db, r.solicitada_por, r.solicitada_en),
        "registrada": _persona(db, r.registrada_por, r.registrada_en),
        "aprobada": _persona(db, r.aprobada_por, r.aprobada_en),
    }


def _intento_corto(s: SorteoGna) -> dict[str, Any]:
    return {
        "intento": s.intento,
        "estado": s.estado,
        "estado_texto": ESTADOS_TEXTO[E(s.estado)],
        "programado_para": comun.iso(s.programado_para),
        "numero_ganador": comun.numero_texto(s.numero_ganador, s.cifras),
        "vendido": s.vendido,
        "transaccion": s.respuesta_ref,
    }


def vista_rifador(db: Session, rifa: Rifa) -> dict[str, Any]:
    """TR2 · día del sorteo (variante A: transmite Clover)."""
    from app.modulos.transparencia import transmision

    tipo = sellado.tipo_sorteo(db, rifa)
    if tipo != TipoSorteo.GNA:
        return {"rifa": rifa.codigo, "tipo_sorteo": tipo, "sorteo": None}
    s = asegurar_sorteo(db, rifa)
    db.commit()
    if s is None:
        return {"rifa": rifa.codigo, "tipo_sorteo": tipo, "sorteo": None}
    ahora = reloj.ahora()
    lista = sellado.lista_de(db, rifa.id)
    reporte = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == rifa.id))
    tx = transmision.de_sorteo(db, s)
    prueba_ok, _ = transmision.lista_para_sorteo(db, s)
    abierta = db.scalar(
        select(Reprogramacion)
        .where(Reprogramacion.sorteo_id == s.id)
        .order_by(func.coalesce(Reprogramacion.registrada_en, Reprogramacion.solicitada_en).desc())
        .limit(1)
    )
    return {
        "rifa": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "tipo_sorteo": tipo,
        "variante": "A",
        "variante_texto": (
            "Clover conduce y transmite el sorteo. Tú compartes el enlace y, si quieres, lo retransmites."
        ),
        "sorteo": {
            "intento": s.intento,
            "estado": s.estado,
            "estado_texto": ESTADOS_TEXTO[E(s.estado)],
            "programado_para": comun.iso(s.programado_para),
            "faltan_segundos": max(0, int((s.programado_para - ahora).total_seconds())),
        },
        "preparacion": [
            {
                "que": "Ventas cerradas",
                "hecho": rifa.ventas_cerradas_en is not None,
                "detalle": f"{comun.fecha_hora(rifa.ventas_cerradas_en)} · "
                f"{comun.miles(lista[0].vendidos) if lista else '?'} de {comun.miles(rifa.cantidad_boletos)}"
                if rifa.ventas_cerradas_en
                else None,
            },
            {
                "que": "Boletería reportada a la autoridad",
                "hecho": reporte is not None,
                "detalle": comun.fecha_hora(reporte.generado_en) if reporte else None,
            },
            {
                "que": "Lista de vendidos sellada",
                "hecho": lista is not None,
                "detalle": f"huella {lista[1].huella[:8]}" if lista else None,
            },
            {"que": "Prueba de transmisión", "hecho": prueba_ok, "detalle": transmision.texto_prueba(tx)},
            {"que": "Sorteo en vivo", "hecho": s.recibido_en is not None, "detalle": "Lo conduce el equipo de Clover."},
        ],
        "enlace": str(comun.parametro(db, "sorteo_pagina_publica_url")).format(rifa=rifa.codigo),
        "redes": list(comun.parametro(db, "transmision_redes")),
        "audiencia": transmision.audiencia_actual(db, tx) if tx else None,
        "resultado": _resultado(db, rifa, s),
        "el_numero_no_lo_pides_tu": "Lo pide el sistema a la hora en punto. No puedes adelantarlo ni repetirlo.",
        "reprogramacion": {
            "necesaria": s.estado in ESTADOS_CERRADOS_GNA,
            "motivo": _motivo_por_estado(s) if s.estado in ESTADOS_CERRADOS_GNA else None,
            "boletos_que_siguen": lista[0].vendidos if lista else None,
            "ultima": _reprogramacion_vista(db, abierta) if abierta else None,
            "pregunta_abierta": "Si cada nuevo intento necesita aprobación de la autoridad o se puede pactar de "
            "antemano (DUDAS D-22).",
        },
    }
