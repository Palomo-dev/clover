"""Códigos para autorizar algo delicado con la sesión ya abierta: la cuenta bancaria del rifador o la autoexclusión.

    enviar(db, usuario, proposito, ligado_a, asunto, texto, canal=None) -> dict   # {canal, destino tapado, …}
    verificar(db, usuario, proposito, ligado_a, codigo) -> CodigoAcceso           # lo gasta; sin commit

Mismas reglas del código de ingreso (`otp_*`: vencimiento, intentos y espera) y misma tabla, con tres diferencias:
- El código queda atado al propósito, a la persona y a `ligado_a` (la huella de lo que autoriza). No abre sesión, no le
  sirve a otra persona ni para otra cuenta bancaria.
- Solo sale a un contacto confirmado que no sea recién puesto (`contacto_nuevo_dias`): quien tome una sesión ajena no
  puede agregar su propio celular y recibir ahí el código.
- Hay un tope de envíos al día (`confirmacion_envios_dia`).

Quien llama bloquea antes su propia fila (el perfil), así dos pedidos a la vez van en orden.
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover
from app.core.seguridad import codigo_numerico, comparar, huella_con_secreto
from app.modulos.acceso.modelos import Canal, CodigoAcceso, Usuario
from app.modulos.acceso.notificador import notificador
from app.modulos.catalogo import servicio as catalogo

CIFRAS = 6


def tapar(destino: str) -> str:
    """«la***@ejemplo.com» · «*** 4567»."""
    if "@" in destino:
        antes, _, dominio = destino.partition("@")
        return f"{antes[:2]}***@{dominio}"
    return f"*** {destino[-4:]}"


def _dias_contacto_nuevo(db: Session) -> int:
    return int(catalogo.parametro(db, "contacto_nuevo_dias", 7))


def contactos(
    db: Session, usuario: Usuario, contacto_nuevo_sirve: bool = False
) -> tuple[dict[str, str], datetime | None]:
    """(contactos que pueden recibir el código, desde cuándo servirá el que hoy es muy nuevo)."""
    espera = timedelta(days=0 if contacto_nuevo_sirve else _dias_contacto_nuevo(db))
    listos: dict[str, str] = {}
    desde: list[datetime] = []
    datos = (
        (Canal.CELULAR, usuario.celular, usuario.celular_confirmado_en, usuario.celular_cambiado_en),
        (Canal.CORREO, usuario.correo, usuario.correo_confirmado_en, usuario.correo_cambiado_en),
    )
    for canal, destino, confirmado, cambiado in datos:
        if not destino or confirmado is None:
            continue
        if canal == Canal.CELULAR and not obtener_settings().ingreso_celular:
            continue  # con el correo real todavía no hay SMS
        if cambiado is not None and reloj.ahora() < cambiado + espera:
            desde.append(cambiado + espera)
        else:
            listos[str(canal)] = destino
    return listos, min(desde, default=None)


def _elegir(
    db: Session, usuario: Usuario, canal: str | None, contacto_nuevo_sirve: bool = False
) -> tuple[str, str, list[str]]:
    listos, desde = contactos(db, usuario, contacto_nuevo_sirve)
    if not listos and desde is not None:
        dia = desde.astimezone(reloj.ZONA_NEGOCIO)
        raise Conflicto(
            "CONTACTO_RECIEN_CAMBIADO",
            f"Cambiaste tu contacto hace poco. Por seguridad, podrás hacer esto desde el {dia:%d/%m/%Y}.",
            detalles={"desde": dia.isoformat()},
        )
    if not listos:
        raise ErrorClover("SIN_DESTINO_PARA_CODIGO", "Confirma tu correo o tu celular para recibir el código.", 422)
    if canal is not None and canal not in listos:
        raise ErrorClover(
            "CANAL_NO_DISPONIBLE",
            "Por ahí no podemos enviarte este código. Usa el otro medio.",
            422,
            detalles={"campo": "canal", "disponibles": list(listos)},
        )
    elegido = canal or next(iter(listos))
    return elegido, listos[elegido], [c for c in listos if c != elegido]


def _huella(proposito: str, usuario: Usuario, ligado_a: str, codigo: str) -> str:
    return huella_con_secreto(f"{proposito}:{usuario.id}:{ligado_a}:{codigo}", obtener_settings().secreto_app)


def _demasiados_intentos() -> ErrorClover:
    minutos = obtener_settings().otp_bloqueo_minutos
    return ErrorClover("DEMASIADOS_INTENTOS", f"Hiciste demasiados intentos. Espera {minutos} minutos.", 429)


def _ultimo(db: Session, usuario: Usuario, proposito: str, bloquear: bool = False) -> CodigoAcceso | None:
    q = (
        select(CodigoAcceso)
        .where(CodigoAcceso.usuario_id == usuario.id, CodigoAcceso.proposito == proposito)
        .order_by(CodigoAcceso.creado_en.desc(), CodigoAcceso.id)
        .limit(1)
    )
    return db.scalar(q.with_for_update() if bloquear else q)


def enviar(
    db: Session,
    usuario: Usuario,
    proposito: str,
    ligado_a: str,
    asunto: str,
    texto: Callable[[str, int], str],
    canal: str | None = None,
    contacto_nuevo_sirve: bool = False,
) -> dict[str, Any]:
    """Manda el código y deja sin efecto el anterior. `texto(codigo, minutos)`. Sin commit.

    `contacto_nuevo_sirve`: para algo que protege a la persona y no mueve plata, como la autoexclusión, también vale el
    correo que confirmó hace poco."""
    s, ahora = obtener_settings(), reloj.ahora()
    elegido, destino, otros = _elegir(db, usuario, canal, contacto_nuevo_sirve)
    ultimo = _ultimo(db, usuario, proposito)
    if ultimo is not None:
        bloqueado_hasta = ultimo.creado_en + timedelta(minutes=s.otp_bloqueo_minutos)
        if ultimo.intentos >= s.otp_max_intentos and ahora < bloqueado_hasta:
            raise _demasiados_intentos()
        espera = (ultimo.creado_en + timedelta(seconds=s.otp_reenvio_segundos) - ahora).total_seconds()
        if espera > 0 and ultimo.usado_en is None:
            raise ErrorClover(
                "ESPERA_PARA_REENVIAR",
                f"Puedes pedir otro código en {int(espera) + 1} segundos.",
                429,
                detalles={"segundos": int(espera) + 1},
            )
    enviados = db.scalar(
        select(func.count())
        .select_from(CodigoAcceso)
        .where(
            CodigoAcceso.usuario_id == usuario.id,
            CodigoAcceso.proposito == proposito,
            CodigoAcceso.creado_en > ahora - timedelta(days=1),
        )
    )
    if (enviados or 0) >= int(catalogo.parametro(db, "confirmacion_envios_dia", 6)):
        raise ErrorClover("DEMASIADOS_ENVIOS", "Pediste muchos códigos hoy. Inténtalo mañana.", 429)
    codigo = codigo_numerico(CIFRAS)
    registro = CodigoAcceso(
        canal=elegido,
        destino=destino,
        proposito=proposito,
        usuario_id=usuario.id,
        ligado_a=ligado_a,
        codigo_huella=_huella(proposito, usuario, ligado_a, codigo),
        expira_en=ahora + timedelta(minutes=s.otp_minutos),
        creado_en=ahora,
    )
    db.add(registro)
    db.flush()
    notificador().enviar(db, elegido, destino, asunto, texto(codigo, s.otp_minutos))
    return {
        "canal": elegido,
        "destino": tapar(destino),
        "otros_canales": otros,
        "cifras": CIFRAS,
        "vence_en": reloj.en_zona(registro.expira_en),
        "reenviar_en_segundos": s.otp_reenvio_segundos,
    }


def verificar(db: Session, usuario: Usuario, proposito: str, ligado_a: str, codigo: str) -> CodigoAcceso:
    """Gasta el código. Si está mal, guarda el intento (hace commit) y lanza el error."""
    s, ahora = obtener_settings(), reloj.ahora()
    # Siempre el último: pedir uno nuevo anula los de antes, usados o no.
    registro = _ultimo(db, usuario, proposito, bloquear=True)
    if (
        registro is None
        or registro.usado_en is not None
        or registro.destino not in (usuario.correo, usuario.celular)  # cambió su contacto después de pedirlo
    ):
        raise ErrorClover("CODIGO_INEXISTENTE", "Pide un código nuevo para seguir.", 400, {"campo": "codigo"})
    if registro.intentos >= s.otp_max_intentos:
        raise _demasiados_intentos()
    if ahora > registro.expira_en:
        raise ErrorClover("CODIGO_VENCIDO", "Este código venció. Pide uno nuevo.", 400, {"campo": "codigo"})
    if not comparar(registro.ligado_a or "", ligado_a):
        raise Conflicto(
            "CODIGO_DE_OTROS_DATOS",
            "Cambiaste los datos después de pedir el código. Pide uno nuevo.",
            detalles={"campo": "codigo"},
        )
    if not comparar(registro.codigo_huella, _huella(proposito, usuario, ligado_a, (codigo or "").strip())):
        registro.intentos += 1
        restantes = s.otp_max_intentos - registro.intentos
        db.commit()
        if restantes <= 0:
            raise _demasiados_intentos()
        raise ErrorClover(
            "CODIGO_INCORRECTO",
            f"El código no es correcto. Te quedan {restantes} intentos."
            if restantes > 1
            else "El código no es correcto. Te queda 1 intento.",
            400,
            detalles={"campo": "codigo", "intentos_restantes": restantes},
        )
    registro.usado_en = ahora
    return registro
