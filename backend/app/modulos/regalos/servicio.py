"""Programar un regalo y elegir a quién le sale.

    programar(db, rifador, codigo_rifa, datos) -> Ronda     valida, guarda el compromiso y publica `regalo.programado`
    avanzar(db, ronda_id) -> bool                           cierra la lista → pide el número → elige; un paso a la vez
    trabajo_elegir(db) -> int                               lo mismo con todas las que ya les toca

Orden que hace imposible escoger: la lista se cierra y su huella queda guardada (con commit) ANTES de pedir el número, y
el número lo da el generador de `transparencia`. Quien participa tiene una oportunidad, compre uno o varios boletos.
"""

import logging
import uuid
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.config import obtener_settings
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.seguridad import huella_con_secreto
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import ROLES_PANEL, Usuario, UsuarioRol
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.boletos.numeros import formato_numero
from app.modulos.jugadores.modelos import DatosJugador, Municipio
from app.modulos.regalos import azar, comun
from app.modulos.regalos.comun import iso, parametro
from app.modulos.regalos.direcciones import comparable
from app.modulos.regalos.modelos import (
    GANADOR_FINAL,
    MAQUINA_RONDA,
    SIN_ELEGIR,
    EstadoGanador,
    EstadoRonda,
    Ganador,
    Participante,
    Ronda,
    TipoRegalo,
)
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador
from app.modulos.rifas import ciclo
from app.modulos.rifas.compradores import SIN_ALIAS
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.transparencia import adaptadores, sellado

log = logging.getLogger(__name__)
R, G = EstadoRonda, EstadoGanador
UN_MINUTO = timedelta(minutes=1)
PROPOSITO_FOTO = "foto_regalo"
MOTIVOS_POR_FUERA = ("rifador_y_equipo", "misma_persona", "misma_cuenta", "misma_direccion")


# ---- Buscar y bloquear ----------------------------------------


def por_codigo(db: Session, codigo: str, bloquear: bool = False) -> Ronda:
    q = select(Ronda).where(Ronda.codigo == (codigo or "").strip().upper())
    if bloquear:
        q = q.with_for_update().execution_options(populate_existing=True)
    r = db.scalar(q)
    if r is None:
        raise NoEncontrado("No encontramos ese regalo.", "REGALO_NO_ENCONTRADO")
    return r


def propia(db: Session, rifador: Usuario, codigo: str, bloquear: bool = False) -> Ronda:
    r = por_codigo(db, codigo, bloquear)
    if r.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos ese regalo.", "REGALO_NO_ENCONTRADO")
    return r


def rifa_de(db: Session, r: Ronda) -> Rifa:
    rifa = db.get(Rifa, r.rifa_id)
    assert rifa is not None
    return rifa


def rifa_propia(db: Session, rifador: Usuario, codigo: str, bloquear: bool = False) -> Rifa:
    rifa = ciclo.obtener(db, codigo, bloquear=bloquear)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def cambiar(db: Session, r: Ronda, hacia: EstadoRonda, actor: Any = None, datos: dict[str, Any] | None = None) -> None:
    """Cambia el estado, deja bitácora y publica `regalo.<estado>`. Sin commit."""
    desde = r.estado
    MAQUINA_RONDA.validar(desde, hacia)
    r.estado = hacia
    anunciar(db, r, str(hacia), actor, {"desde": desde, **(datos or {})})
    db.flush()


def anunciar(db: Session, r: Ronda, que: str, actor: Any = None, datos: dict[str, Any] | None = None) -> None:
    base = {"regalo": r.codigo, "rifa_codigo": rifa_de(db, r).codigo, **(datos or {})}
    auditoria.registrar(db, f"regalo.{que}", "regalo", r.codigo, actor, base)
    eventos.publicar(
        db, f"regalo.{que}", {**base, "rifa_id": str(r.rifa_id), "rifador_id": str(r.rifador_id), "que": titulo(r)}
    )


def titulo(r: Ronda) -> str:
    return comun.que_es(r.tipo, r.cantidad, r.valor, r.descripcion)


# ---- Quiénes participan ----------------------------------------


def _por_fuera(db: Session, rifa: Rifa) -> dict[uuid.UUID, str]:
    """Quien rifa, el equipo de Clover y quienes comparten su documento, su cuenta bancaria o su dirección.

    Solo sirve para sacarlas de la lista: afuera sale cuántas son por cada motivo, nunca quiénes."""
    fuera: dict[uuid.UUID, str] = {rifa.rifador_id: "rifador_y_equipo"}
    roles = [str(x) for x in ROLES_PANEL]
    for u in db.scalars(select(UsuarioRol.usuario_id).where(UsuarioRol.rol.in_(roles))):
        fuera[u] = "rifador_y_equipo"
    perfil, persona = db.get(PerfilRifador, rifa.rifador_id), db.get(Usuario, rifa.rifador_id)
    documentos = [
        x for x in (perfil.documento_numero if perfil else None, persona.numero_documento if persona else None) if x
    ]
    if documentos:
        for u in db.scalars(select(Usuario.id).where(Usuario.numero_documento.in_(documentos))):
            fuera.setdefault(u, "misma_persona")
    huellas = select(CuentaBancaria.huella_numero).where(
        CuentaBancaria.rifador_id == rifa.rifador_id, CuentaBancaria.huella_numero.is_not(None)
    )
    for u in db.scalars(select(CuentaBancaria.rifador_id).where(CuentaBancaria.huella_numero.in_(huellas))):
        fuera.setdefault(u, "misma_cuenta")
    for u in _misma_direccion(db, rifa):
        fuera.setdefault(u, "misma_direccion")
    return fuera


def _misma_direccion(db: Session, rifa: Rifa) -> list[uuid.UUID]:
    """Quienes compraron y viven donde vive quien rifa, según su registro. La dirección es optativa: si falta alguna, no
    se compara. No se miran las que se dejan para recibir un premio o un regalo, porque se piden solo para eso."""
    suyos = db.get(DatosJugador, rifa.rifador_id)
    if suyos is None or not suyos.direccion:
        return []
    municipio = db.get(Municipio, suyos.municipio)
    lugares = (municipio.departamento, municipio.nombre) if municipio else ()
    suya = comparable(suyos.direccion, *lugares)
    if suya is None:
        return []
    filas = db.execute(
        select(DatosJugador.usuario_id, DatosJugador.direccion).where(
            DatosJugador.municipio == suyos.municipio,
            DatosJugador.direccion.is_not(None),
            DatosJugador.usuario_id != rifa.rifador_id,
            DatosJugador.usuario_id.in_(select(Boleto.titular_id).where(Boleto.rifa_id == rifa.id)),
        )
    )
    return [u for u, otra in filas if comparable(otra, *lugares) == suya]


def compradores(db: Session, rifa: Rifa, corte: datetime) -> tuple[list[tuple[uuid.UUID, int]], dict[str, int]]:
    """([(persona, su primer número)], {motivo: cuántos quedan por fuera}). Una fila por persona."""
    filas = db.execute(
        select(Boleto.titular_id, func.min(Boleto.numero))
        .join(Usuario, Usuario.id == Boleto.titular_id)
        .where(
            Boleto.rifa_id == rifa.id,
            Boleto.estado == EstadoBoleto.VIGENTE,
            Boleto.emitido_en <= corte,
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
        )
        .group_by(Boleto.titular_id)
    ).all()
    fuera = _por_fuera(db, rifa)
    dentro, conteo = [], dict.fromkeys(MOTIVOS_POR_FUERA, 0)
    for persona, numero in filas:
        if persona in fuera:
            conteo[fuera[persona]] += 1
        else:
            dentro.append((persona, int(numero)))
    return dentro, conteo


# ---- Programar ----------------------------------------


def rondas_usadas(db: Session, rifa_id: uuid.UUID) -> int:
    return (
        db.scalar(select(func.count()).select_from(Ronda).where(Ronda.rifa_id == rifa_id, Ronda.estado != R.CANCELADO))
        or 0
    )


def impedimento(db: Session, rifa: Rifa) -> ErrorClover | None:
    """Por qué esta rifa no puede tener un regalo nuevo; None: puede. Lo usan la pantalla y `programar`."""
    if rifa.estado != EstadoRifa.EN_VENTA or (rifa.cierre_ventas_en and rifa.cierre_ventas_en <= reloj.ahora()):
        return Conflicto("RIFA_NO_EN_VENTA", "Las ventas cerraron. Ya no se pueden crear más regalos.")
    maximo = int(parametro(db, "regalo_rondas_maximo"))
    if rondas_usadas(db, rifa.id) >= maximo:
        return Conflicto(
            "REGALOS_LIMITE",
            f"Ya hiciste las {maximo} rondas de esta rifa. En la próxima puedes hacer otras {maximo}.",
            detalles={"maximo": maximo},
        )
    puestos = proveedores.frenos(db, rifa.rifador_id)
    if puestos:
        return Conflicto(puestos[0]["codigo"], puestos[0]["mensaje"], detalles={"frenos": puestos})
    return None


def _error(codigo: str, mensaje: str, campo: str, **detalles: Any) -> ErrorClover:
    return ErrorClover(codigo, mensaje, 422, detalles={"campo": campo, **detalles})


def _validar(db: Session, rifador: Usuario, datos: dict[str, Any]) -> None:
    tipo, cantidad, valor = datos["tipo"], datos["cantidad"], datos["valor"]
    if tipo == TipoRegalo.DINERO and parametro(db, "regalos_dinero_activo") is not True:
        raise ErrorClover("REGALO_DINERO_APAGADO", comun.SIN_DINERO, 409)
    minimo, maximo = int(parametro(db, "regalo_valor_minimo")), int(parametro(db, "regalo_ganadores_maximo"))
    if valor < minimo:
        raise _error(
            "REGALO_VALOR_MINIMO", f"El mínimo es {formato_pesos(minimo)} por persona.", "valor", minimo=minimo
        )
    if not 1 <= cantidad <= maximo:
        raise _error("REGALO_CANTIDAD", f"Pueden ser de 1 a {maximo} ganadores por ronda.", "cantidad", maximo=maximo)
    if tipo != TipoRegalo.DINERO and len((datos.get("descripcion") or "").strip()) < 3:
        que = "en qué tienda se usa el bono" if tipo == TipoRegalo.BONO else "qué producto es"
        raise _error("REGALO_DESCRIPCION", f"Escribe {que}.", "descripcion")
    vence: date | None = datos.get("vence_bono")
    if vence is not None and vence < reloj.hoy_bogota() + timedelta(days=30):
        raise _error("REGALO_BONO_VENCE", "El bono debe servir por lo menos 30 días.", "vence_bono")
    archivos.validar_referencia(db, datos.get("foto_ref"), rifador.id, {PROPOSITO_FOTO})
    if datos.get("acepta") is not True:
        dias = int(parametro(db, "regalo_dias_entrega"))
        raise _error("COMPROMISO_REQUERIDO", f"Marca que lo entregas en {dias} días.", "acepta")


def _fecha(rifa: Rifa, elegir_en: datetime | None) -> datetime:
    ahora = reloj.ahora()
    if elegir_en is None:
        raise _error("REGALO_FECHA", "Elige la fecha y la hora, o «Ahora mismo».", "elegir_en")
    if elegir_en.tzinfo is None:
        elegir_en = elegir_en.replace(tzinfo=reloj.ZONA_NEGOCIO)
    if elegir_en < ahora + timedelta(minutes=5):
        raise _error("REGALO_FECHA", "Elige una hora por lo menos 5 minutos después de ahora.", "elegir_en")
    cierre = rifa.cierre_ventas_en
    if cierre is not None and elegir_en > cierre:
        raise _error(
            "REGALO_FECHA", f"Elige una fecha antes del {comun.dia(cierre)}.", "elegir_en", antes_de=iso(cierre)
        )
    return elegir_en.replace(second=0, microsecond=0)


def _nombre_defecto(elegir_en: datetime) -> str:
    return f"Regalo del {elegir_en.astimezone(reloj.ZONA_NEGOCIO):%d/%m}"


def programar(db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any]) -> Ronda:
    acceso.exigir_sin_suspension(db, rifador)
    rifa = rifa_propia(db, rifador, codigo, bloquear=True)  # el conteo de rondas se hace con la rifa bloqueada
    clave = (datos.get("clave_cliente") or "").strip() or None
    if clave:
        ya = db.scalar(select(Ronda).where(Ronda.rifa_id == rifa.id, Ronda.clave_cliente == clave))
        if ya is not None:
            return ya
    problema = impedimento(db, rifa)
    if problema is not None:
        raise problema
    adaptadores.exigir_generador()
    _validar(db, rifador, datos)
    ahora = reloj.ahora()
    inmediato = bool(datos.get("ahora_mismo"))
    elegir_en = ahora if inmediato else _fecha(rifa, datos.get("elegir_en"))
    personas = len(compradores(db, rifa, ahora)[0])
    if personas == 0:
        raise Conflicto("REGALO_SIN_COMPRADORES", "Todavía nadie ha comprado. Primero necesitas compradores.")
    if personas < datos["cantidad"]:
        raise _error(
            "REGALO_CANTIDAD",
            f"Hoy participan {personas} personas: no pueden ser más ganadores que participantes.",
            "cantidad",
            maximo=personas,
        )
    consecutivo = (db.scalar(select(func.max(Ronda.consecutivo)).where(Ronda.rifa_id == rifa.id)) or 0) + 1
    r = Ronda(
        id=uuid.uuid4(),
        codigo=f"RG-{int(rifa.codigo.removeprefix('RF-')):04d}-{consecutivo}",
        rifa_id=rifa.id,
        rifador_id=rifador.id,
        consecutivo=consecutivo,
        clave_cliente=clave,
        nombre=(datos.get("nombre") or "").strip() or _nombre_defecto(elegir_en),
        tipo=datos["tipo"],
        descripcion=(datos.get("descripcion") or "").strip() or None,
        foto_ref=datos.get("foto_ref"),
        vence_bono=datos.get("vence_bono"),
        valor=datos["valor"],
        cantidad=datos["cantidad"],
        elegir_en=elegir_en,
        ahora_mismo=inmediato,
        estado=R.PROGRAMADO,
        compromiso=comun.COMPROMISO.format(dias=int(parametro(db, "regalo_dias_entrega"))),
        compromiso_en=ahora,
        version=azar.VERSION,
        puestos_usados=0,
    )
    db.add(r)
    db.flush()
    anunciar(
        db,
        r,
        "programado",
        rifador,
        {"tipo": r.tipo, "valor": r.valor, "cantidad": r.cantidad, "elegir_en": iso(elegir_en), "participan": personas},
    )
    db.commit()
    if inmediato:
        avanzar(db, r.id)
        db.refresh(r)
    return r


def _exigir_programado(r: Ronda) -> None:
    if r.estado != R.PROGRAMADO:
        raise Conflicto("REGALO_YA_CERRO", "La lista ya se cerró: no se puede cambiar.", detalles={"estado": r.estado})


def cambiar_fecha(db: Session, rifador: Usuario, codigo: str, elegir_en: datetime) -> Ronda:
    r = propia(db, rifador, codigo, bloquear=True)
    _exigir_programado(r)
    antes, r.elegir_en = r.elegir_en, _fecha(rifa_de(db, r), elegir_en)
    if r.nombre == _nombre_defecto(antes):  # el que puso Clover dice la fecha; el que escribió el rifador no se toca
        r.nombre = _nombre_defecto(r.elegir_en)
    anunciar(db, r, "fecha_cambiada", rifador, {"antes": iso(antes), "elegir_en": iso(r.elegir_en)})
    db.commit()
    return r


def elegir_ahora(db: Session, rifador: Usuario, codigo: str) -> Ronda:
    r = propia(db, rifador, codigo, bloquear=True)
    _exigir_programado(r)
    r.elegir_en, r.ahora_mismo = reloj.ahora(), True
    auditoria.registrar(db, "regalo.adelantado", "regalo", r.codigo, rifador, {})
    db.commit()
    avanzar(db, r.id)
    db.refresh(r)
    return r


def cancelar(db: Session, r: Ronda, motivo: str, actor: Any, quien: str) -> None:
    """La fila viene bloqueada. Solo antes de cerrar la lista (el sistema, hasta antes de elegir). Sin commit."""
    r.cancelado_en, r.cancelado_motivo = reloj.ahora(), motivo
    r.cancelado_por = getattr(actor, "id", None)
    cambiar(db, r, R.CANCELADO, actor, {"motivo": motivo, "quien": quien})


def cancelar_propia(db: Session, rifador: Usuario, codigo: str) -> Ronda:
    r = propia(db, rifador, codigo, bloquear=True)
    _exigir_programado(r)
    cancelar(db, r, "Lo canceló el rifador.", rifador, "rifador")
    db.commit()
    return r


def al_cambiar_rifa(db: Session, datos: dict[str, Any]) -> None:
    """Si la rifa se cancela, los regalos que no se han elegido tampoco van. Los ya elegidos se entregan."""
    if datos.get("hacia") != EstadoRifa.CANCELADA:
        return
    q = select(Ronda).where(Ronda.rifa_id == uuid.UUID(str(datos["rifa_id"])), Ronda.estado.in_(list(SIN_ELEGIR)))
    for r in db.scalars(q.with_for_update()):
        cancelar(db, r, "La rifa se canceló.", None, "sistema")


# ---- Elegir ----------------------------------------


def _clave(r: Ronda, persona: uuid.UUID) -> str:
    return huella_con_secreto(f"regalo:{r.codigo}:{persona}", obtener_settings().secreto_app)[:24]


def _bloquear(db: Session, id_: uuid.UUID) -> Ronda | None:
    return db.scalar(
        select(Ronda).where(Ronda.id == id_).with_for_update(skip_locked=True).execution_options(populate_existing=True)
    )


def avanzar(db: Session, id_: uuid.UUID) -> bool:
    """Da los pasos que ya le toquen a esta ronda, cada uno con su commit. Repetirlo no cambia nada."""
    movio = False
    for paso in (_cerrar_lista, _pedir_numero, _elegir):
        r = _bloquear(db, id_)
        if r is None:  # otro proceso la está trabajando
            db.rollback()
            return movio
        movio = paso(db, r) or movio
        db.commit()
    return movio


def _cerrar_lista(db: Session, r: Ronda) -> bool:
    ahora = reloj.ahora()
    corte = r.elegir_en if r.ahora_mismo else r.elegir_en - UN_MINUTO
    if r.estado != R.PROGRAMADO or ahora < corte:
        return False
    rifa = rifa_de(db, r)
    personas, fuera = compradores(db, rifa, corte)
    if not personas:
        cancelar(db, r, "Nadie tenía un boleto vigente al cerrar la lista.", None, "sistema")
        return True
    # El orden lo da la clave (un HMAC): no depende de quién compró primero ni lo puede acomodar nadie.
    ordenados = sorted((_clave(r, persona), persona, numero) for persona, numero in personas)
    ids = [persona for _, persona, _ in ordenados]
    # Quien rifa y la prueba pública ven el alias; a quien no tiene, nunca una parte de su nombre.
    con_alias = db.execute(select(Usuario.id, Usuario.alias).where(Usuario.id.in_(ids), Usuario.alias.is_not(None)))
    alias: dict[uuid.UUID, str] = {u: a for u, a in con_alias if a}
    db.add_all(
        Participante(
            ronda_id=r.id,
            puesto=i,
            usuario_id=persona,
            clave=clave,
            alias=alias.get(persona) or f"{SIN_ALIAS} {formato_numero(numero, rifa.cantidad_boletos)}",
            boleto=formato_numero(numero, rifa.cantidad_boletos),
        )
        for i, (clave, persona, numero) in enumerate(ordenados, start=1)
    )
    r.participantes, r.excluidos = len(ordenados), fuera
    r.lista_cerrada_en = ahora
    r.huella_lista = azar.huella_lista(r.codigo, [clave for clave, _, _ in ordenados])
    datos = {"participantes": r.participantes, "huella": r.huella_lista, "por_fuera": fuera}
    cambiar(db, r, R.CERRADO, None, datos)
    return True


def semilla(r: Ronda, generador: Any) -> str:
    """Lo que se junta con el azar: la lista cerrada y, con el generador propio, la ronda del faro. Es la primera que
    sale después de cerrar la lista y de la hora de elegir: la dan dos horas ya guardadas, no quien la pide."""
    assert r.huella_lista is not None and r.lista_cerrada_en is not None
    if not hasattr(generador, "sembrar"):
        return r.huella_lista
    return str(generador.sembrar(r.huella_lista, max(r.elegir_en, r.lista_cerrada_en)))


def numero_es_de(r: Ronda, generador: Any, numero: int, prueba: dict[str, Any]) -> bool:
    """El número pasa su prueba y salió de ESTA lista, no de otra."""
    esperada = semilla(r, generador)
    return prueba.get("semilla", esperada) == esperada and bool(generador.verificar(numero, prueba))


def _pedir_numero(db: Session, r: Ronda) -> bool:
    if r.estado != R.CERRADO or reloj.ahora() < r.elegir_en or not adaptadores.generador_listo():
        return False
    ajustes, generador = sellado.ajustes(db), adaptadores.generador()
    s = generador.solicitar(semilla(r, generador), ajustes)
    r.solicitud_ref, r.solicitud_en = s.ref, s.enviada_en
    r.generador, r.generador_real = generador.servicio, bool(getattr(generador, "es_real", False))
    cambiar(db, r, R.SOLICITADO, None, {"solicitud": s.ref})
    return True


def _elegir(db: Session, r: Ronda) -> bool:
    if r.estado != R.SOLICITADO or r.solicitud_ref is None or r.solicitud_en is None:
        return False
    ajustes, ahora = sellado.ajustes(db), reloj.ahora()
    generador = adaptadores.generador_del_servicio(r.generador) or adaptadores.generador()
    respuesta = generador.consultar(r.solicitud_ref, semilla(r, generador), r.reenviado_en or r.solicitud_en, ajustes)
    if respuesta is None:
        espera = timedelta(minutes=int(parametro(db, "regalo_minutos_reenvio")))
        if ahora >= (r.reenviado_en or r.solicitud_en) + espera:
            generador.reenviar(r.solicitud_ref, ajustes)  # la misma solicitud: no puede dar otro número
            r.reenviado_en = ahora
        return False
    if not numero_es_de(r, generador, respuesta.numero, respuesta.prueba):
        log.error("El número del regalo %s no pasa la verificación: no se usa.", r.codigo)
        return False
    assert r.huella_lista is not None and r.participantes is not None
    r.numero_aleatorio, r.azar_en, r.azar_prueba = str(respuesta.numero), respuesta.recibida_en, respuesta.prueba
    r.elegidos_en = ahora
    salieron = azar.primeros(r.huella_lista, r.numero_aleatorio, r.participantes, min(r.cantidad, r.participantes))
    cambiar(db, r, R.ENTREGANDO, None, {"puestos": salieron, "participantes": r.participantes})
    for puesto in salieron:
        nuevo_ganador(db, r, puesto)
    return True


def nuevo_ganador(db: Session, r: Ronda, puesto: int, en_lugar_de: Ganador | None = None) -> Ganador:
    p = db.get(Participante, (r.id, puesto))
    assert p is not None
    ahora = reloj.ahora()
    r.puestos_usados += 1
    g = Ganador(
        id=uuid.uuid4(),
        ronda_id=r.id,
        usuario_id=p.usuario_id,
        orden=r.puestos_usados,
        puesto=puesto,
        alias=p.alias,
        boleto=p.boleto,
        en_lugar_de=en_lugar_de.id if en_lugar_de else None,
        estado=G.POR_DATOS,
        elegido_en=ahora,
        datos_vence_en=comun.fin_del_dia(ahora, int(parametro(db, "regalo_dias_datos"))),
        avisos_datos=1,
        recordatorios=0,
        reclamos=0,
        agradecimiento_publico=False,
    )
    db.add(g)
    db.flush()
    anunciar(
        db,
        r,
        "ganador_elegido",
        None,
        {
            "ganador_id": str(g.id),
            "usuario_id": str(g.usuario_id),
            "puesto": puesto,
            "datos_hasta": iso(g.datos_vence_en),
            "suplente": en_lugar_de is not None,
        },
    )
    return g


def siguiente_puesto(r: Ronda) -> int | None:
    """El que sigue en la misma lista y con el mismo número: tampoco aquí escoge nadie. None: no queda nadie."""
    assert r.huella_lista is not None and r.numero_aleatorio is not None and r.participantes is not None
    if r.puestos_usados >= r.participantes:
        return None
    return azar.primeros(r.huella_lista, r.numero_aleatorio, r.participantes, r.puestos_usados + 1)[-1]


def recalcular(db: Session, r: Ronda) -> None:
    """Cuando no queda nadie por recibir, la ronda se cierra sola."""
    db.flush()
    vivos = db.scalar(
        select(func.count())
        .select_from(Ganador)
        .where(Ganador.ronda_id == r.id, Ganador.estado.not_in(list(GANADOR_FINAL)))
    )
    if r.estado == R.ENTREGANDO and not vivos:
        r.cerrado_en = reloj.ahora()
        cambiar(db, r, R.CUMPLIDO, None, {})


def trabajo_elegir(db: Session) -> int:
    ahora, hechos = reloj.ahora(), 0
    ids = db.scalars(
        select(Ronda.id).where(
            Ronda.estado.in_(list(SIN_ELEGIR)),
            or_(Ronda.elegir_en <= ahora + UN_MINUTO, Ronda.estado != R.PROGRAMADO),
        )
    ).all()
    db.commit()
    for id_ in ids:
        try:
            hechos += avanzar(db, id_)
        except Exception:  # el generador no respondió: se intenta en la próxima vuelta
            db.rollback()
            log.exception("Regalo %s", id_)
    return hechos
