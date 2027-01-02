"""Los correos donde avisa el banco. Clover no entra a ellos ni pide su clave: su dueño crea una regla que reenvía.

conectar            correo, banco y a dónde llega la plata
código de Gmail     llega solo y se muestra, mientras ese correo se está conectando
prueba              una transferencia de $ 1.000: si su aviso llega bien firmado, el correo queda probado
aprobar             otra persona. Solo desde ahí sus avisos confirman pagos
desconectar         con motivo, y al instante
"""

import re
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.breb import bancos, comun
from app.modulos.breb.modelos import MAQUINA_CORREO, BrebCorreo, BrebTransferencia, EstadoCorreo, EstadoTransferencia

ACCION = "breb.correo"
E = EstadoCorreo
_CORREO = re.compile(r"[a-z0-9._%+\-]+@[a-z0-9\-]+(\.[a-z0-9\-]+)+")
PASOS = {
    "gmail": [
        "En Gmail abre Configuración, «Reenvío y correo POP/IMAP», y toca «Agregar una dirección de reenvío».",
        "Escribe {direccion}. Google manda un código: aquí aparece solo.",
        "Escribe el código en Gmail.",
        "Crea un filtro con el remitente del banco y marca «Reenviar a» {direccion}.",
    ],
    "outlook": [
        "En Outlook abre Configuración, «Correo», «Reglas», y toca «Agregar nueva regla».",
        "Pon como condición el remitente del banco.",
        "Como acción elige «Redirigir a» y escribe {direccion}. Con «Reenviar a» no sirve: cambia el correo del banco.",
        "Guarda la regla. No pide código.",
    ],
}


def _falta(campo: str, mensaje: str) -> ErrorClover:
    return ErrorClover("DATOS_INVALIDOS", mensaje, 422, detalles={"campo": campo})


def obtener(db: Session, ident: str, bloquear: bool = False) -> BrebCorreo:
    try:
        q = select(BrebCorreo).where(BrebCorreo.id == uuid.UUID(ident))
    except ValueError:
        raise NoEncontrado("No encontramos ese correo.", "CORREO_NO_ENCONTRADO") from None
    c = db.scalar(q.with_for_update().execution_options(populate_existing=True) if bloquear else q)
    if c is None:
        raise NoEncontrado("No encontramos ese correo.", "CORREO_NO_ENCONTRADO")
    return c


def conectar(db: Session, actor: Usuario, datos: dict[str, Any]) -> BrebCorreo:
    formato = bancos.exigir(str(datos["banco"]))
    correo = str(datos["correo"]).strip().lower()
    if not _CORREO.fullmatch(correo) or len(correo) > 254:
        raise _falta("correo", "Ese correo no parece completo.")
    tipo, destino = str(datos["destino_tipo"]), "".join(str(datos["destino"]).split())
    if tipo == "cuenta" and not re.fullmatch(r"\d{4}", destino):
        raise _falta("destino", "Escribe los últimos 4 números de la cuenta.")
    if tipo == "llave" and not 4 <= len(destino) <= 64:
        raise _falta("destino", "Escribe la llave completa.")
    ya = db.scalar(
        select(BrebCorreo.id).where(
            BrebCorreo.correo == correo,
            BrebCorreo.banco == formato.clave,
            func.lower(BrebCorreo.destino) == destino.lower(),
            BrebCorreo.estado != E.DESCONECTADO,
        )
    )
    if ya is not None:
        raise Conflicto("CORREO_YA_CONECTADO", "Ese correo ya está conectado para ese banco.", detalles={"id": str(ya)})
    c = BrebCorreo(
        id=uuid.uuid4(),
        correo=correo,
        proveedor=str(datos["proveedor"]),
        dueno=comun.una_linea(str(datos.get("dueno") or ""), 120) or None,
        banco=formato.clave,
        destino_tipo=tipo,
        destino=destino,
        estado=E.POR_PROBAR,
        conectado_por=actor.id,
        conectado_en=reloj.ahora(),
    )
    db.add(c)
    db.flush()
    _bitacora(db, "breb.correo_conectado", c, actor)
    db.commit()
    return c


def _bitacora(db: Session, accion: str, c: BrebCorreo, actor: Usuario, **extra: Any) -> None:
    datos = {"banco": c.banco, "destino": c.destino, "correo": _tapado(c.correo), **extra}
    auditoria.registrar(db, accion, "breb_correo", c.id, actor, datos)


def _tapado(correo: str) -> str:
    antes, _, dominio = correo.partition("@")
    return f"{antes[:2]}•••@{dominio}"


def pedir_aprobacion(db: Session, actor: Usuario, ident: str, codigo: str | None, detalle: str | None) -> Aprobacion:
    return aprobaciones.pedir(db, actor, ACCION, str(obtener(db, ident).id), codigo, detalle)


def validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    c = obtener(db, objeto_id, bloquear=True)
    if c.estado != E.PROBADO:
        raise Conflicto(
            "CORREO_SIN_PROBAR",
            "Ese correo ya no espera aprobación."
            if c.estado in (E.ACTIVO, E.DESCONECTADO)
            else "Primero tiene que llegar la transferencia de prueba.",
        )
    return {"banco": bancos.nombre(c.banco), "destino": c.destino, "correo": c.correo}


def separacion(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    """Quien lo conectó no lo aprueba, aunque el pedido lo haya hecho otra persona."""
    c = obtener(db, ap.objeto_id)
    return (
        "No puedes aprobar un correo que conectaste tú." if paso == "aprobar" and c.conectado_por == actor.id else None
    )


def al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    c = obtener(db, ap.objeto_id, bloquear=True)
    MAQUINA_CORREO.validar(c.estado, E.ACTIVO)
    c.estado, c.aprobado_por, c.aprobado_en = E.ACTIVO, actor.id, reloj.ahora()
    c.codigo_gmail = c.codigo_en = None
    _bitacora(db, "breb.correo_activo", c, actor)
    return {"correo": str(c.id)}


def desconectar(db: Session, actor: Usuario, ident: str, codigo: str | None, detalle: str | None) -> BrebCorreo:
    from app.modulos.catalogo import motivos

    motivo = motivos.validar(db, "breb_desconectar", codigo, detalle)
    c = obtener(db, ident, bloquear=True)
    if c.estado == E.DESCONECTADO:
        raise Conflicto("CORREO_DESCONECTADO", "Ese correo ya está desconectado.")
    c.estado, c.desconectado_por, c.desconectado_en = E.DESCONECTADO, actor.id, reloj.ahora()
    c.motivo_codigo, c.motivo_detalle = motivo.codigo, comun.una_linea(detalle or "", 500) or None
    c.codigo_gmail = c.codigo_en = None
    _bitacora(db, "breb.correo_desconectado", c, actor, motivo=motivo.codigo)
    db.commit()
    return c


# ---- lo que se ve ------------------------------------------------------------------------------------------------


def _pedido(db: Session, c: BrebCorreo) -> Aprobacion | None:
    return db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION,
            Aprobacion.objeto_id == str(c.id),
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )


def callado(db: Session, c: BrebCorreo) -> bool:
    limite = reloj.ahora() - timedelta(hours=int(comun.parametro(db, "breb_sin_avisos_horas")))
    ultimo = max(x for x in (c.ultimo_aviso_en, c.aprobado_en, c.conectado_en) if x is not None)
    return c.estado == E.ACTIVO and ultimo < limite


def salida(db: Session, c: BrebCorreo, lector: Usuario, hoy: int | None = None) -> dict[str, Any]:
    ap = _pedido(db, c) if c.estado == E.PROBADO else None
    estado = "sin_avisos" if callado(db, c) else ("por_aprobar" if ap else str(c.estado))
    prueba = int(comun.parametro(db, "breb_prueba_valor"))
    direccion = obtener_settings().breb_direccion.strip() or None
    return {
        "id": str(c.id),
        "correo": c.correo,
        "proveedor": c.proveedor,
        "dueno": c.dueno,
        "banco": {"clave": c.banco, "nombre": bancos.nombre(c.banco)},
        "destino_tipo": c.destino_tipo,
        "destino": c.destino,
        "destino_texto": f"Llave {c.destino}" if c.destino_tipo == "llave" else f"Cuenta •••• {c.destino}",
        "estado": estado,
        "estado_texto": {
            "por_probar": "Esperando la primera prueba",
            "probado": "La prueba llegó",
            "por_aprobar": "Falta el sí de otra persona",
            "activo": "Funcionando",
            "sin_avisos": "Sin avisos hace rato",
            "desconectado": "Desconectado",
        }[estado],
        "ultimo_aviso_en": c.ultimo_aviso_en,
        "ultimo_valor": c.ultimo_valor,
        "ultimo_valor_texto": comun.pesos(c.ultimo_valor) if c.ultimo_valor else None,
        "hoy": hoy if hoy is not None else _hoy(db).get(c.id, 0),
        "conectado_por": comun.quien(db, c.conectado_por),
        "conectado_en": c.conectado_en,
        "aprobado_por": comun.quien(db, c.aprobado_por),
        "aprobado_en": c.aprobado_en,
        "desconectado_en": c.desconectado_en,
        "regla": {
            "direccion": direccion,
            "accion": "Reenviar a" if c.proveedor == "gmail" else "Redirigir a",
            "remitentes": sorted(f.remitentes) if (f := bancos.de(c.banco)) else [],
            "pasos": [p.format(direccion=direccion or "la dirección de Clover") for p in PASOS[c.proveedor]],
            "pide_codigo": c.proveedor == "gmail",
        },
        "codigo": {"codigo": " ".join(re.findall("...", c.codigo_gmail)), "llego_en": c.codigo_en, "para": c.correo}
        if c.codigo_gmail and c.estado == E.POR_PROBAR
        else None,
        "prueba": {
            "valor": prueba,
            "valor_texto": comun.pesos(prueba),
            "llego": c.probado_en is not None,
            "hora_del_banco": c.prueba_hora,
            "leida_en": c.probado_en,
        },
        "aprobacion": aprobaciones.salida(db, ap, lector) if ap else None,
        "puede_pedir_aprobacion": c.estado == E.PROBADO and ap is None,
        "puede_desconectar": c.estado != E.DESCONECTADO,
    }


def _hoy(db: Session) -> dict[uuid.UUID, int]:
    desde = reloj.ahora_bogota().replace(hour=0, minute=0, second=0, microsecond=0)
    filas = db.execute(
        select(BrebTransferencia.correo_id, func.count())
        .where(
            BrebTransferencia.correo_id.is_not(None),
            BrebTransferencia.leida_en >= desde,
            BrebTransferencia.estado != EstadoTransferencia.REPETIDA,
        )
        .group_by(BrebTransferencia.correo_id)
    )
    return {c: n for c, n in filas if c is not None}


def listar(db: Session, lector: Usuario, desconectados: bool = False) -> dict[str, Any]:
    q = select(BrebCorreo).order_by(BrebCorreo.conectado_en)
    if not desconectados:
        q = q.where(BrebCorreo.estado != E.DESCONECTADO)
    hoy = _hoy(db)
    filas = list(db.scalars(q))
    return {
        "hoy": sum(hoy.values()),
        "hasta": reloj.ahora(),
        "correos": [salida(db, c, lector, hoy.get(c.id, 0)) for c in filas],
        "bancos": bancos.lista(),
        "direccion": obtener_settings().breb_direccion.strip() or None,
    }
