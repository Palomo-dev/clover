"""El respaldo de entrega de una rifa: firma del compromiso, tope, activación al publicar, cierre y verificación.

    asegurar(db, rifa, bloquear=False) -> Respaldo      # la fila de la rifa, al día con sus premios. Sin commit
    exigir_para_publicar(db, rifa) / activar(db, rifa, actor)
    bloque(db, rifa) -> dict | None                     # lo que se puede afirmar (interfaz `respaldos`)
    recalcular(db, r) / vigilar(db)                     # el estado sale de las entregas y de los casos
    publico(db, codigo) / vista_rifador(db, rifador, codigo)

Ocupa el puesto de «Entrega respaldada»: no es una sexta garantía, ni un seguro, ni una póliza.
"""

import re
import uuid
from collections.abc import Sequence
from datetime import date, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.config import obtener_settings
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.seguridad import codigo_numerico, comparar, huella, huella_con_secreto
from app.modulos.acceso.modelos import Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import por_premio
from app.modulos.dinero_entrega.modelos import Entrega, EstadoEntrega
from app.modulos.respaldo import comun
from app.modulos.respaldo.comun import parametro
from app.modulos.respaldo.modelos import (
    ANTES_DE_COMPRAR,
    CASO_ABIERTO,
    FINALES,
    MAQUINA_CASO,
    MAQUINA_RESPALDO,
    VIGENTES,
    CasoRespaldo,
    EstadoCaso,
    EstadoPolizaPropia,
    EstadoRespaldo,
    Respaldo,
)
from app.modulos.rifadores import requisitos
from app.modulos.rifas import ciclo, garantias, premios
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import EstadoRifa, ModoPoliza, Rifa

R = EstadoRespaldo
C = EstadoCaso
ACCION_COMPRAR = "respaldo.comprar"
ANTES_DE_PUBLICAR = {
    EstadoRifa.BORRADOR,
    EstadoRifa.EN_REVISION,
    EstadoRifa.DEVUELTA,
    EstadoRifa.APROBADA,
    EstadoRifa.RADICADA,
    EstadoRifa.AUTORIZADA,
}


def codigo_de(rifa: Rifa) -> str:
    return rifa.codigo.replace("RF-", "RC-", 1)


def enlace(codigo: str) -> str:
    sitio = obtener_settings().url_publica.split("://")[-1].rstrip("/")
    return f"{sitio}/rc/{codigo.removeprefix('RC-')}"


def registrar(
    db: Session, r: Respaldo, hacia: EstadoRespaldo, actor: Any = None, datos: dict[str, Any] | None = None
) -> None:
    """Cambia el estado, deja bitácora y publica `respaldo.<estado>`. Sin commit."""
    desde = r.estado
    if desde == hacia:
        return
    MAQUINA_RESPALDO.validar(desde, hacia)
    r.estado = hacia
    if hacia in FINALES:
        r.cerrado_en = reloj.ahora()
    rifa = db.get(Rifa, r.rifa_id)
    assert rifa is not None
    base = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "desde": desde, "hacia": str(hacia), **(datos or {})}
    auditoria.registrar(db, f"respaldo.{hacia}", "respaldo", r.codigo, actor, base)
    eventos.publicar(db, f"respaldo.{hacia}", {**base, "rifador_id": str(r.rifador_id)})
    db.flush()


# ---- La fila de cada rifa ----------------------------------------------------------------------------------


def aplica(db: Session, rifa: Rifa) -> bool:
    """¿Esta rifa cumple «Entrega respaldada» con el respaldo? En «verificada», siempre; con operador, si lo eligió."""
    return garantias.nivel_de(db, rifa) == "verificada" or rifa.poliza_modo == ModoPoliza.RESPALDO


def dias_de_entrega(db: Session, rifa: Rifa) -> int:
    categorias = [p.categoria for p in premios.de_rifa(db, rifa.id)] or [rifa.categoria]
    return max(catalogo.dias_de_entrega(db, c) for c in categorias)


def nombre_premio(db: Session, rifa: Rifa) -> str:
    if rifa.es_combo:
        return f"cada uno de los {len(premios.de_rifa(db, rifa.id))} premios"
    return rifa.nombre_premio or "el premio"


@en_su_moneda
def texto_compromiso(db: Session, rifa: Rifa, r: Respaldo) -> str:
    perfil = requisitos.perfil(db, rifa.rifador_id)
    return comun.COMPROMISO.format(
        rifador=perfil.nombre_titular if perfil else "El rifador",
        premio=nombre_premio(db, rifa),
        rifa=rifa.codigo,
        dias=r.dias_entrega,
        valor=formato_pesos(r.cubre_hasta),
    )


def de_rifa(db: Session, rifa_id: uuid.UUID, bloquear: bool = False) -> Respaldo | None:
    q = select(Respaldo).where(Respaldo.rifa_id == rifa_id)
    if bloquear:
        q = q.with_for_update().execution_options(populate_existing=True)
    return db.scalar(q)


def asegurar(db: Session, rifa: Rifa, bloquear: bool = False) -> Respaldo:
    """La fila del respaldo, creada si falta y al día con los premios mientras la rifa no se publique. Si el premio
    cambió después de firmar, la firma ya no vale y hay que firmar otra vez. Sin commit."""
    r = de_rifa(db, rifa.id, bloquear)
    if r is None:
        # La rifa se bloquea antes de insertar: dos peticiones a la vez no crean dos filas.
        db.flush()
        db.execute(select(Rifa.id).where(Rifa.id == rifa.id).with_for_update())
        r = de_rifa(db, rifa.id, bloquear)
    if r is None:
        r = Respaldo(
            id=uuid.uuid4(),
            codigo=codigo_de(rifa),
            rifa_id=rifa.id,
            rifador_id=rifa.rifador_id,
            estado=R.PENDIENTE,
            codigo_firma_intentos=0,
            usos=0,
        )
        db.add(r)
        _al_dia(db, rifa, r)
        db.flush()
        return r
    if rifa.estado in ANTES_DE_PUBLICAR and r.estado in (R.PENDIENTE, R.FIRMADO):
        _al_dia(db, rifa, r)
        if r.estado == R.FIRMADO and r.compromiso_huella != huella(texto_compromiso(db, rifa, r)):
            r.firmado_en = r.firmado_por = r.firmante_nombre = None
            r.compromiso_texto = r.compromiso_huella = r.compromiso_version = None
            registrar(db, r, R.PENDIENTE, None, {"motivo": "cambiaron_los_premios"})
        db.flush()
    return r


def _al_dia(db: Session, rifa: Rifa, r: Respaldo) -> None:
    r.cubre_hasta = rifa.valor_premio or 0
    r.dias_entrega = dias_de_entrega(db, rifa)


# ---- Tope: por encima, póliza de una aseguradora o un tope mayor que aprueban dos personas -------------------


def tope(db: Session) -> int:
    return catalogo.parametros(db).combo_tope_sin_poliza


def poliza_aceptada(r: Respaldo | None, valor: int) -> bool:
    return bool(
        r is not None
        and r.poliza_estado == EstadoPolizaPropia.ACEPTADA
        and r.poliza
        and int(r.poliza["valor_asegurado"]) >= valor
    )


def supera_tope(db: Session, rifa: Rifa, r: Respaldo | None) -> bool:
    valor = rifa.valor_premio or 0
    permitido = max(tope(db), (r.tope_aprobado or 0) if r is not None else 0)
    return valor > permitido and not poliza_aceptada(r, valor)


@en_su_moneda
def texto_tope(db: Session, rifa: Rifa) -> str:
    que = "Los premios suman" if rifa.es_combo else "El premio vale"
    return (
        f"{que} {formato_pesos(rifa.valor_premio or 0)} y el respaldo de Clover cubre hasta {formato_pesos(tope(db))}. "
        "Sube la póliza de una aseguradora o habla con Clover."
    )


# ---- Interfaz `respaldos` (core/proveedores) ----------------------------------------------------------------


def exigir_para_publicar(db: Session, rifa: Rifa) -> None:
    if not aplica(db, rifa):
        return  # cinco garantías con póliza: ya la validó el paso R11
    r = asegurar(db, rifa, bloquear=True)
    if poliza_aceptada(r, rifa.valor_premio or 0):
        return
    if supera_tope(db, rifa, r):
        raise Conflicto(
            "RESPALDO_SUPERA_TOPE",
            texto_tope(db, rifa),
            detalles={"tope": tope(db), "valor": rifa.valor_premio, "respaldo": r.codigo},
        )
    if r.estado != R.FIRMADO:
        raise Conflicto(
            "RESPALDO_SIN_FIRMAR",
            "Antes de publicar, firma el compromiso del respaldo de entrega o sube la póliza de una aseguradora.",
            detalles={"respaldo": r.codigo, "estado": r.estado},
        )


def activar(db: Session, rifa: Rifa, actor: Any) -> None:
    if not aplica(db, rifa):
        return
    r = asegurar(db, rifa, bloquear=True)
    if poliza_aceptada(r, rifa.valor_premio or 0):
        r.activado_en = reloj.ahora()  # la entrega la asegura la póliza: Clover no emite respaldo
        return
    r.activado_en = reloj.ahora()
    registrar(db, r, R.ACTIVO, actor, {"cubre_hasta": r.cubre_hasta})


def _vigencia(r: Respaldo, rifa: Rifa) -> tuple[bool, bool]:
    """(la cubre una póliza, sigue vigente)."""
    if poliza_aceptada(r, rifa.valor_premio or 0):
        assert r.poliza is not None
        hasta = date.fromisoformat(r.poliza["vigente_hasta"])
        return True, r.activado_en is not None and hasta >= reloj.hoy_bogota()
    # Cerrado o entregado por Clover: la garantía se cumplió. Solo «anulado» y lo no publicado no la afirman.
    return False, r.activado_en is not None and r.estado != R.ANULADO


def vigentes(db: Session, rifas: Sequence[Rifa]) -> set[uuid.UUID]:
    """Las rifas cuyo respaldo se puede afirmar, en una sola consulta (listas)."""
    de = {r.id: r for r in rifas}
    respaldos = db.scalars(select(Respaldo).where(Respaldo.rifa_id.in_(de)))
    return {r.rifa_id for r in respaldos if _vigencia(r, de[r.rifa_id])[1]}


def bloque(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    r = de_rifa(db, rifa.id)
    if r is None:
        return None
    con_poliza, vigente = _vigencia(r, rifa)
    return {
        "tipo": "poliza" if con_poliza else "respaldo",
        "codigo": r.codigo,
        "estado": r.estado,
        "vigente": vigente,
        "cubre_hasta": r.cubre_hasta,
        "dias_entrega": r.dias_entrega,
        "enlace": enlace(r.codigo),
        "emitido": reloj.en_zona(r.activado_en) if r.activado_en else None,
        "firmado_en": reloj.en_zona(r.firmado_en) if r.firmado_en else None,
        "poliza": r.poliza if con_poliza else None,
    }


class ImplementacionRespaldos:
    def exigir_para_publicar(self, db: Session, rifa: Rifa) -> None:
        exigir_para_publicar(db, rifa)

    def activar(self, db: Session, rifa: Rifa, actor: Any) -> None:
        activar(db, rifa, actor)

    def bloque(self, db: Session, rifa: Rifa) -> dict[str, Any] | None:
        return bloque(db, rifa)

    def vigentes(self, db: Session, rifas: Sequence[Rifa]) -> set[uuid.UUID]:
        return vigentes(db, rifas)

    def tope_ampliado(self, db: Session, rifa: Rifa) -> bool:
        return not supera_tope(db, rifa, de_rifa(db, rifa.id))

    def usado(self, db: Session, rifa_id: uuid.UUID) -> bool:
        return db.scalar(select(CasoRespaldo.id).where(CasoRespaldo.rifa_id == rifa_id).limit(1)) is not None

    def compra_en_curso(self, db: Session, entrega_id: uuid.UUID) -> bool:
        return (
            db.scalar(
                select(CasoRespaldo.id).where(
                    CasoRespaldo.entrega_id == entrega_id, CasoRespaldo.estado == C.COMPRA_APROBADA
                )
            )
            is not None
        )


def freno(db: Session, rifador_id: uuid.UUID) -> dict[str, str] | None:
    """Mientras Clover responde por una entrega suya, o le debe plata al fondo, el rifador no crea ni publica rifas."""
    casos = db.scalars(
        select(CasoRespaldo)
        .join(Respaldo, Respaldo.id == CasoRespaldo.respaldo_id)
        .where(Respaldo.rifador_id == rifador_id, CasoRespaldo.estado != C.CANCELADO)
    ).all()
    if any(c.estado in CASO_ABIERTO for c in casos):
        return {
            "codigo": "ENTREGA_SIN_CUMPLIR",
            "mensaje": "Clover está respondiendo por un premio que no entregaste. Mientras dure el caso no puedes "
            "crear ni publicar rifas.",
        }
    debe = sum(c.de_fondo - c.cobrado for c in casos)
    if debe > 0:
        return {
            "codigo": "DEBE_AL_RESPALDO",
            "mensaje": f"Debes {formato_pesos(debe)} del premio que Clover compró por ti. Págalos para crear o "
            "publicar rifas.",
        }
    return None


# ---- Estado: sale de las entregas y de los casos --------------------------------------------------------------


def recalcular(db: Session, r: Respaldo, actor: Any = None) -> None:
    """Deja el respaldo en el estado que le toca según sus entregas y casos. Idempotente. Sin commit."""
    if r.estado not in VIGENTES:
        return
    rifa = db.get(Rifa, r.rifa_id)
    assert rifa is not None
    if rifa.estado == EstadoRifa.CANCELADA:
        if r.estado != R.COMPRA_APROBADA:
            registrar(db, r, R.ANULADO, actor, {"motivo": "rifa_cancelada"})
        return
    entregas = por_premio.activas(db, rifa.id)
    casos = list(db.scalars(select(CasoRespaldo).where(CasoRespaldo.respaldo_id == r.id)))
    cerradas = {e.id for e in entregas if e.estado in (EstadoEntrega.CERRADA, EstadoEntrega.PRESCRITA)}
    vivas = {e.id for e in entregas}
    for c in casos:
        # El rifador entregó antes de la compra, o una corrección del sorteo cambió a quien ganó.
        if c.estado in ANTES_DE_COMPRAR and (c.entrega_id in cerradas or c.entrega_id not in vivas):
            motivo = "El rifador entregó el premio." if c.entrega_id in cerradas else "El resultado se corrigió."
            cancelar_caso(db, c, r, motivo, actor)
    r.usos = sum(1 for c in casos if c.estado == C.ENTREGADO)
    if entregas and len(cerradas) == len(entregas):
        registrar(db, r, R.ENTREGADO_POR_CLOVER if r.usos else R.CERRADO, actor, {"usos": r.usos})
        return
    if any(c.estado == C.COMPRA_APROBADA for c in casos):
        hacia = R.COMPRA_APROBADA
    elif any(c.estado in CASO_ABIERTO for c in casos):
        hacia = R.EN_USO
    else:
        limite = reloj.ahora() + timedelta(days=int(parametro(db, "respaldo_aviso_dias")))
        por_vencer = any(_corre_plazo_del_rifador(e) and e.vence_en <= limite for e in entregas)
        hacia = R.POR_VENCER if por_vencer else R.ACTIVO
    if hacia == R.COMPRA_APROBADA and r.estado in (R.ACTIVO, R.POR_VENCER):
        registrar(db, r, R.EN_USO, actor)
    registrar(db, r, hacia, actor)


def _corre_plazo_del_rifador(e: Entrega) -> bool:
    from app.modulos.dinero_entrega.modelos import IDENTIDAD_RESUELTA

    return e.estado in IDENTIDAD_RESUELTA and e.estado != EstadoEntrega.CERRADA


def aprobacion_de_compra(db: Session, c: CasoRespaldo) -> Aprobacion | None:
    """El pedido de la segunda aprobación que sigue esperando, si lo hay."""
    return db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION_COMPRAR,
            Aprobacion.objeto_id == c.codigo,
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )


def cancelar_caso(db: Session, c: CasoRespaldo, r: Respaldo, motivo: str, actor: Any = None) -> None:
    MAQUINA_CASO.validar(c.estado, C.CANCELADO)
    c.estado, c.cancelado_en, c.cancelado_motivo = C.CANCELADO, reloj.ahora(), motivo
    ap = aprobacion_de_compra(db, c)
    if ap is not None:  # ya no hay nada que aprobar
        ap.estado, ap.resuelta_en, ap.nota = EstadoAprobacion.CANCELADA, reloj.ahora(), motivo
    rifa = db.get(Rifa, c.rifa_id)
    datos = {"rifa_codigo": rifa.codigo if rifa else None, "caso": c.codigo, "respaldo": r.codigo, "motivo": motivo}
    auditoria.registrar(db, "respaldo.caso_cancelado", "respaldo", r.codigo, actor, datos)
    eventos.publicar(
        db,
        "respaldo.caso_cancelado",
        {**datos, "ganador_id": str(c.ganador_id), "rifador_id": str(r.rifador_id)},
    )
    db.flush()


def _de_evento(db: Session, datos: dict[str, Any]) -> tuple[Rifa, Respaldo] | None:
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == datos.get("rifa_codigo")))
    r = de_rifa(db, rifa.id, bloquear=True) if rifa is not None else None
    return (rifa, r) if rifa is not None and r is not None else None


def al_cambiar_entrega(db: Session, datos: dict[str, Any]) -> None:
    """`entrega.cerrada`, `entrega.prescrita`, `sorteo.corregido`: el respaldo se cierra solo al terminar."""
    if encontrado := _de_evento(db, datos):
        recalcular(db, encontrado[1])


def al_cambiar_rifa(db: Session, datos: dict[str, Any]) -> None:
    if datos.get("hacia") != EstadoRifa.CANCELADA or not (encontrado := _de_evento(db, datos)):
        return
    _, r = encontrado
    if r.estado in (R.PENDIENTE, R.FIRMADO):
        registrar(db, r, R.ANULADO, None, {"motivo": "rifa_cancelada"})
    else:
        recalcular(db, r)


def vigilar(db: Session) -> int:
    """Trabajo diario: por vencer (8 días antes), cierres que faltaran y aportes al fondo pendientes."""
    from app.modulos.respaldo import casos, fondo

    cambios = 0
    ids = list(db.scalars(select(Respaldo.id).where(Respaldo.estado.in_([str(e) for e in VIGENTES]))))
    for id_ in ids:
        r = db.scalar(select(Respaldo).where(Respaldo.id == id_).with_for_update())
        if r is None:
            continue
        antes = r.estado
        casos.sincronizar(db, r)
        recalcular(db, r)
        cambios += antes != r.estado
        db.commit()
    cambios += fondo.aportes_pendientes(db)
    return cambios


# ---- Firma del compromiso ------------------------------------------------------------------------------------


def _del_rifador(db: Session, rifador: Usuario, codigo: str, bloquear: bool = False) -> tuple[Rifa, Respaldo]:
    rifa = ciclo.obtener(db, codigo)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa entre las tuyas.", "RIFA_NO_ENCONTRADA")
    if not aplica(db, rifa):
        raise Conflicto(
            "RESPALDO_NO_APLICA", "Esta rifa lleva la póliza de una aseguradora: no necesita el respaldo de Clover."
        )
    if rifa.publicada_en is not None and de_rifa(db, rifa.id) is None:
        raise NoEncontrado("Esta rifa se publicó antes de que existiera el respaldo.", "RESPALDO_NO_ENCONTRADO")
    return rifa, asegurar(db, rifa, bloquear)


def _exigir_firmable(db: Session, rifa: Rifa, r: Respaldo) -> None:
    if rifa.estado not in ANTES_DE_PUBLICAR or r.estado == R.ANULADO:
        raise Conflicto("RESPALDO_NO_FIRMABLE", "El compromiso se firma antes de publicar la rifa.")
    if r.estado == R.FIRMADO:
        raise Conflicto("RESPALDO_YA_FIRMADO", "Ya firmaste el compromiso. Se activa al publicar.")
    if not rifa.valor_premio:
        raise Conflicto("RESPALDO_SIN_PREMIO", "Primero completa el premio y su valor.")
    if supera_tope(db, rifa, r):
        raise Conflicto("RESPALDO_SUPERA_TOPE", texto_tope(db, rifa), detalles={"tope": tope(db)})


def _huella_firma(r: Respaldo, codigo: str) -> str:
    return huella_con_secreto(f"respaldo:{r.id}:{codigo}", obtener_settings().secreto_app)


def enviar_codigo(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """Manda el código de 4 dígitos para firmar: al celular; si no hay SMS, al correo."""
    rifa, r = _del_rifador(db, rifador, codigo, bloquear=True)
    _exigir_firmable(db, rifa, r)
    s, ahora = obtener_settings(), reloj.ahora()
    if r.codigo_firma_enviado_en is not None:
        espera = (r.codigo_firma_enviado_en + timedelta(seconds=s.otp_reenvio_segundos) - ahora).total_seconds()
        if espera > 0:
            raise ErrorClover(
                "ESPERA_PARA_REENVIAR",
                f"Puedes pedir otro código en {int(espera) + 1} segundos.",
                429,
                detalles={"segundos": int(espera) + 1},
            )
    por_celular = bool(rifador.celular_confirmado) and s.ingreso_celular
    canal, destino = ("celular", rifador.celular) if por_celular else ("correo", rifador.correo)
    if not destino:
        raise ErrorClover("SIN_DESTINO_PARA_CODIGO", "Agrega tu correo para recibir el código de la firma.", 422)
    minutos = int(parametro(db, "respaldo_codigo_minutos"))
    clave = codigo_numerico(4)
    r.codigo_firma_huella = _huella_firma(r, clave)
    r.codigo_firma_enviado_en, r.codigo_firma_vence_en = ahora, ahora + timedelta(minutes=minutos)
    r.codigo_firma_intentos = 0
    notificador().enviar(
        db,
        canal,
        destino,
        "Código para firmar tu compromiso de entrega",
        f"Tu código para firmar el respaldo {r.codigo} es {clave}. Vence en {minutos} minutos. No lo compartas.",
    )
    auditoria.registrar(
        db, "respaldo.codigo_enviado", "respaldo", r.codigo, rifador, {"rifa_codigo": rifa.codigo, "canal": canal}
    )
    db.commit()
    return {
        "canal": canal,
        "destino": _tapar(destino),
        "cifras": 4,
        "vence_en": reloj.en_zona(r.codigo_firma_vence_en),
        "reenviar_en_segundos": s.otp_reenvio_segundos,
    }


def _tapar(destino: str) -> str:
    if "@" in destino:
        antes, _, dominio = destino.partition("@")
        return f"{antes[:2]}***@{dominio}"
    return f"*** {destino[-4:]}"


def firmar(db: Session, rifador: Usuario, codigo: str, clave: str, acepta: bool) -> dict[str, Any]:
    rifa, r = _del_rifador(db, rifador, codigo, bloquear=True)
    _exigir_firmable(db, rifa, r)
    if not acepta:
        raise ErrorClover("COMPROMISO_SIN_ACEPTAR", "Lee el compromiso y marca que lo aceptas.", 422)
    ahora = reloj.ahora()
    if r.codigo_firma_huella is None or r.codigo_firma_vence_en is None or ahora >= r.codigo_firma_vence_en:
        raise ErrorClover("CODIGO_VENCIDO", "El código venció. Pide uno nuevo.", 422)
    maximo = int(parametro(db, "respaldo_codigo_intentos"))
    if r.codigo_firma_intentos >= maximo:
        raise ErrorClover("DEMASIADOS_INTENTOS", "Hiciste demasiados intentos. Pide un código nuevo.", 429)
    if not comparar(r.codigo_firma_huella, _huella_firma(r, (clave or "").strip())):
        r.codigo_firma_intentos += 1
        quedan = maximo - r.codigo_firma_intentos
        db.commit()  # el intento fallido queda contado
        raise ErrorClover("CODIGO_INCORRECTO", "El código no coincide. Revísalo.", 422, detalles={"quedan": quedan})
    perfil = requisitos.perfil(db, rifador.id)
    texto = texto_compromiso(db, rifa, r)
    r.compromiso_version, r.compromiso_texto, r.compromiso_huella = comun.VERSION_COMPROMISO, texto, huella(texto)
    r.firmado_en, r.firmado_por = ahora, rifador.id
    r.firmante_nombre = (perfil.representante_nombre or perfil.nombre_titular) if perfil else rifador.nombre_publico
    r.codigo_firma_huella = r.codigo_firma_vence_en = None
    registrar(db, r, R.FIRMADO, rifador, {"huella": r.compromiso_huella, "cubre_hasta": r.cubre_hasta})
    db.commit()
    return vista_rifador(db, rifador, codigo)


# ---- Por encima del tope ---------------------------------------------------------------------------------------


def pedir_tope(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """«Hablar con Clover»: el equipo ve la rifa en «Por atender» y decide si dos personas aprueban un tope mayor."""
    rifa, r = _del_rifador(db, rifador, codigo, bloquear=True)
    if rifa.estado not in ANTES_DE_PUBLICAR or not supera_tope(db, rifa, r):
        raise Conflicto("TOPE_NO_SUPERADO", "El respaldo de Clover ya cubre los premios de esta rifa.")
    if r.tope_pedido_en is None:
        r.tope_pedido_en = reloj.ahora()
        datos = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "valor": rifa.valor_premio}
        auditoria.registrar(db, "respaldo.tope_pedido", "respaldo", r.codigo, rifador, datos)
        eventos.publicar(db, "respaldo.tope_pedido", {**datos, "rifador_id": str(rifador.id)})
    db.commit()
    return vista_rifador(db, rifador, codigo)


def subir_poliza(db: Session, rifador: Usuario, codigo: str, datos: dict[str, Any]) -> dict[str, Any]:
    """Póliza de una aseguradora en una rifa sin operador. Vale cuando el equipo la acepta."""
    rifa, r = _del_rifador(db, rifador, codigo, bloquear=True)
    if rifa.estado not in ANTES_DE_PUBLICAR:
        raise Conflicto("RESPALDO_NO_FIRMABLE", "La póliza se sube antes de publicar la rifa.")
    if not rifa.valor_premio:
        raise Conflicto("RESPALDO_SIN_PREMIO", "Primero completa el premio y su valor.")
    if datos["valor_asegurado"] < rifa.valor_premio:
        raise ErrorClover(
            "POLIZA_NO_CUBRE_PREMIO",
            f"La póliza cubre {formato_pesos(datos['valor_asegurado'], rifa.moneda)}. Debe cubrir al menos "
            f"{formato_pesos(rifa.valor_premio, rifa.moneda)}.",
            422,
        )
    minima = rifas.vigencia_minima(rifa, rifas.params_rifa(db, rifa))
    if minima and datos["vigente_hasta"] < minima:
        raise ErrorClover(
            "POLIZA_VENCE_ANTES", f"La póliza debe estar vigente al menos hasta el {rifas.fecha_txt(minima)}.", 422
        )
    archivos.validar_referencia(db, datos["documento_ref"], rifador.id, {"poliza"})
    r.poliza = {**datos, "vigente_hasta": datos["vigente_hasta"].isoformat()}
    r.poliza_estado, r.poliza_revisada_por = EstadoPolizaPropia.EN_REVISION, None
    evento = {"rifa_codigo": rifa.codigo, "respaldo": r.codigo, "valor_asegurado": datos["valor_asegurado"]}
    auditoria.registrar(db, "respaldo.poliza_recibida", "respaldo", r.codigo, rifador, evento)
    eventos.publicar(db, "respaldo.poliza_recibida", {**evento, "rifador_id": str(rifador.id)})
    db.commit()
    return vista_rifador(db, rifador, codigo)


# ---- Vistas -------------------------------------------------------------------------------------------------------

TEXTO_ESTADO = {
    R.PENDIENTE: "Falta tu firma",
    R.FIRMADO: "Firmado. Se activa al publicar",
    R.ACTIVO: "Activo",
    R.POR_VENCER: "Por vencer",
    R.EN_USO: "En uso",
    R.COMPRA_APROBADA: "Clover compró el premio",
    R.ENTREGADO_POR_CLOVER: "Lo entregó Clover",
    R.CERRADO: "Cerrado",
    R.ANULADO: "Anulado",
}


def vista_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    rifa, r = _del_rifador(db, rifador, codigo)
    valor = rifa.valor_premio or 0
    con_poliza = poliza_aceptada(r, valor)
    supera = supera_tope(db, rifa, r)
    casos = db.scalars(select(CasoRespaldo).where(CasoRespaldo.respaldo_id == r.id).order_by(CasoRespaldo.pedido_en))
    entregas = {e.id: e for e in por_premio.activas(db, rifa.id)}
    vence = min((e.vence_en for e in entregas.values() if _corre_plazo_del_rifador(e)), default=None)
    firmable = rifa.estado in ANTES_DE_PUBLICAR and r.estado == R.PENDIENTE and valor > 0 and not supera
    salida = {
        "nombre": comun.NOMBRE,
        "codigo": r.codigo,
        "rifa_codigo": rifa.codigo,
        "estado": r.estado,
        "estado_texto": "Póliza de una aseguradora" if con_poliza else TEXTO_ESTADO[R(r.estado)],
        "cumple": "poliza" if con_poliza else ("respaldo" if r.estado != R.PENDIENTE else None),
        "aviso": comun.NO_ES_SEGURO,
        "costo_texto": "Incluido en la comisión",
        "cubre_hasta": r.cubre_hasta,
        "dias_entrega": r.dias_entrega,
        "vence_entrega": reloj.en_zona(vence) if vence else None,
        "compromiso": {
            "texto": r.compromiso_texto or texto_compromiso(db, rifa, r),
            "version": r.compromiso_version or comun.VERSION_COMPROMISO,
            "huella": r.compromiso_huella,
            "firmante": r.firmante_nombre,
            "metodo": "Código de un solo uso" if r.firmado_en else None,
            "firmado_en": reloj.en_zona(r.firmado_en) if r.firmado_en else None,
        },
        "tope": {
            "valor": tope(db),
            "aprobado": r.tope_aprobado,
            "superado": supera,
            "texto": texto_tope(db, rifa) if supera else None,
            "pedido_en": reloj.en_zona(r.tope_pedido_en) if r.tope_pedido_en else None,
        },
        "poliza": {**r.poliza, "estado": r.poliza_estado} if r.poliza else None,
        "enlace": enlace(r.codigo) if r.activado_en and not con_poliza else None,
        "casos": [
            {
                "codigo": c.codigo,
                "premio": por_premio.nombre(db, rifa, entregas[c.entrega_id]) if c.entrega_id in entregas else None,
                "estado": c.estado,
                "pedido_en": reloj.en_zona(c.pedido_en),
                "valor_compra": c.valor_compra if c.aprobada_en else None,
                "de_tus_ventas": c.de_ventas,
                "te_cobramos": c.de_fondo,
                "pagaste": c.cobrado,
                "debes": c.de_fondo - c.cobrado,
            }
            for c in casos
        ],
        "acciones": {
            "firmar": firmable,
            "hablar_con_clover": supera and rifa.estado in ANTES_DE_PUBLICAR and r.tope_pedido_en is None,
            "subir_poliza": rifa.estado in ANTES_DE_PUBLICAR and garantias.nivel_de(db, rifa) == "verificada",
        },
    }
    db.commit()
    return salida


ESTADO_PUBLICO = {
    R.ACTIVO: ("activo", "Activo"),
    R.POR_VENCER: ("activo", "Activo"),
    R.EN_USO: ("en_uso", "En uso: Clover está respondiendo"),
    R.COMPRA_APROBADA: ("en_uso", "En uso: Clover está respondiendo"),
    R.ENTREGADO_POR_CLOVER: ("cerrado", "Cerrado: Clover entregó el premio"),
    R.CERRADO: ("cerrado", "Cerrado: premio entregado"),
    R.ANULADO: ("anulado", "Anulado: la rifa se canceló y se devolvió la plata"),
}


def normalizar_codigo(codigo: str) -> str | None:
    m = re.fullmatch(r"(?:RC-?)?(\d{1,9})", codigo.strip().upper())
    return f"RC-{int(m.group(1)):05d}" if m else None


def emitido(db: Session, codigo: str) -> tuple[Respaldo, Rifa]:
    """El respaldo que Clover emitió con ese código. Uno sin activar no existe para el público."""
    normal = normalizar_codigo(codigo)
    r = db.scalar(select(Respaldo).where(Respaldo.codigo == normal)) if normal else None
    if r is None or R(r.estado) not in ESTADO_PUBLICO or r.activado_en is None:
        raise NoEncontrado(
            f"El código {normal or codigo.strip()[:20]} no es de Clover. No compres un boleto que muestre ese "
            "respaldo.",
            "RESPALDO_NO_EXISTE",
        )
    rifa = db.get(Rifa, r.rifa_id)
    assert rifa is not None
    return r, rifa


def publico(db: Session, codigo: str) -> dict[str, Any]:
    """`goclover.app/rc/00142`: cualquiera comprueba si el respaldo existe y cómo va. Sin datos de quien ganó."""
    r, rifa = emitido(db, codigo)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    clave, texto = ESTADO_PUBLICO[R(r.estado)]
    assert r.activado_en is not None
    aviso = f"Hace las veces de la póliza mientras no trabajemos con una aseguradora. {comun.NO_ES_SEGURO}"
    if garantias.es_verificada(rifa):
        aviso += " Esta rifa no tiene todavía autorización de operador."
    return {
        "codigo": r.codigo,
        "nombre": comun.NOMBRE,
        "estado": clave,
        "estado_texto": texto,
        "emitido": reloj.en_zona(r.activado_en),
        "cerrado_en": reloj.en_zona(r.cerrado_en) if clave == "cerrado" and r.cerrado_en else None,
        "responde": comun.QUIEN_RESPONDE,
        "texto": f"Clover S.A.S. responde ante quien gane si el rifador no entrega el premio en {r.dias_entrega} días.",
        "rifa": {
            "codigo": rifa.codigo,
            "premio": rifa.nombre_premio,
            "sorteo": reloj.en_zona(rifa.fecha_sorteo) if rifa.fecha_sorteo else None,
            "premios": [p.nombre for p in premios.de_rifa(db, rifa.id)] if rifa.es_combo else [],
        },
        "rifador": perfil.nombre_titular if perfil else None,
        "cubre_hasta": r.cubre_hasta,
        "cubre_hasta_texto": formato_pesos(r.cubre_hasta, rifa.moneda),
        "dias_entrega": r.dias_entrega,
        "usos": r.usos,
        "aviso": aviso,
        "enlace": enlace(r.codigo),
        "documento": f"/respaldos/{r.codigo}/documento.pdf",
    }
