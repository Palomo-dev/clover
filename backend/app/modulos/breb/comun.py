"""Parámetros, motivos y utilidades de la llave Bre-B."""

import base64
import hashlib
import re
import unicodedata
import uuid
from datetime import date, datetime
from typing import Any

import structlog
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.cifrado import Cifrado, NoAbre, cifrar, descifrar, leer_llavero
from app.core.config import obtener_settings
from app.core.dinero import MONEDA, formato_pesos
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import servicio as catalogo

log = structlog.get_logger("clover.breb")

VER, PEDIR, APROBAR, DEVOLVER = "finanzas.ver", "finanzas.pedir", "finanzas.aprobar", "finanzas.devolver"

_DISENO = "Diseño aprobado el 02/01/2027 («Pagar con llave Bre-B»)"


def _p(clave: str, valor: Any, unidad: str, descripcion: str, referencia: str = _DISENO) -> dict[str, Any]:
    return {
        "clave": clave,
        "valor": valor,
        "unidad": unidad,
        "fuente": "supuesto",
        "referencia": referencia,
        "descripcion": descripcion,
    }


PARAMETROS: list[dict[str, Any]] = [
    _p(
        "breb_activo", False, "sí/no", "Si se ofrece pagar con la llave Bre-B. Además hacen falta la llave y un correo."
    ),
    _p("bancolombia_activo", False, "sí/no", "Si se ofrece pagar aprobando en la página de Bancolombia."),
    _p(
        "pagos_reparto",
        {},
        "partes de 100 por medio",
        "Cómo se reparte cada medio entre las pasarelas. El que no esté aquí sigue lo de la configuración.",
    ),
    _p("breb_espera_minutos", 15, "minutos", "Cuánto se espera la transferencia, y se guardan los números."),
    _p("breb_gracia_minutos", 20, "minutos", "Cuánto más se espera si la persona dice que ya transfirió."),
    _p(
        "breb_tarde_horas",
        24,
        "horas",
        "Hasta cuándo una transferencia que llega tarde todavía se une sola a su pago.",
    ),
    _p("breb_revision_horas", 24, "horas", "Cuánto se guardan los números mientras se revisa un valor distinto."),
    _p("breb_cobros_por_persona", 3, "pagos", "Cuántas transferencias puede tener una persona esperando a la vez."),
    _p("breb_sin_avisos_horas", 24, "horas", "Cuándo se dice que un correo del banco lleva rato sin avisar."),
    _p("breb_prueba_valor", 1000, "pesos", "Lo que se transfiere para probar un correo al conectarlo."),
]
_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}
DIAS_DEL_CORREO = 30  # lo que dura el correo y el texto de los sospechosos; en S3 lo borra la regla del balde


def parametro(db: Session, clave: str) -> Any:
    return catalogo.parametro(db, clave, _DEFECTOS[clave])


def _motivos(lista: str, *filas: tuple[str, str]) -> list[dict[str, Any]]:
    return [
        {"lista": lista, "codigo": c, "texto": t, "minimo_detalle": 10, "detalle_opcional": c != "otro", "orden": i}
        for i, (c, t) in enumerate(filas, start=1)
    ]


MOTIVOS = [
    *_motivos(
        "breb_unir",
        ("nombre_coincide", "El nombre y la hora coinciden con los de la compra."),
        ("la_persona_mostro", "La persona escribió y los datos coinciden."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_devolver",
        ("sin_compra", "No es de ninguna compra."),
        ("lo_pidio", "La persona pidió su plata."),
        ("valor_distinto", "Llegó otro valor."),
        ("prueba", "Era la transferencia de prueba."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_llave",
        ("cambio_de_banco", "Clover cambió de banco o de cuenta."),
        ("primera_llave", "Es la primera llave."),
        ("seguridad", "Por seguridad."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_correo",
        ("nuevo", "Es un correo nuevo del banco."),
        ("reemplazo", "Reemplaza a otro correo."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_desconectar",
        ("no_avisa", "Dejó de avisar."),
        ("cambio_de_correo", "El banco ahora avisa a otro correo."),
        ("seguridad", "Alguien pudo entrar a ese correo."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_descartar",
        ("no_es_del_banco", "No lo mandó el banco."),
        ("repetido", "Ya se había recibido."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_encontrada",
        ("otro_dia", "Está en el extracto con otra fecha."),
        ("banco_confirmo", "El banco confirmó que entró."),
        ("otro", "Otro motivo"),
    ),
    *_motivos(
        "breb_rechazo",
        ("datos_no_coinciden", "Los datos no coinciden."),
        ("falta_informacion", "Falta información."),
        ("otro", "Otro motivo"),
    ),
]


# ---- textos y huellas --------------------------------------------------------------------------------------------


def pesos(valor: int) -> str:
    """La llave es de un banco de Colombia: siempre en pesos colombianos, sin importar de qué se esté hablando."""
    return formato_pesos(valor, MONEDA)


def huella(*partes: str) -> str:
    return hashlib.sha256("\x1f".join(partes).encode()).hexdigest()


def una_linea(texto: str, tope: int) -> str:
    """Sin saltos ni caracteres de control: lo escribió alguien de afuera y una persona lo va a leer en el panel."""
    limpio = "".join(c if unicodedata.category(c)[0] != "C" else " " for c in texto)
    return " ".join(limpio.split())[:tope]


def palabras(nombre: str | None) -> set[str]:
    plano = unicodedata.normalize("NFKD", nombre or "").encode("ascii", "ignore").decode().lower()
    return {p for p in re.findall(r"[a-z]+", plano) if len(p) > 2}


def mismo_nombre(a: str | None, b: str | None) -> bool:
    """Al menos un nombre y un apellido iguales."""
    return len(palabras(a) & palabras(b)) >= 2


def dia(hora: datetime) -> date:
    en_bogota = reloj.en_zona(hora)
    assert en_bogota is not None
    return en_bogota.date()


def quien(db: Session, usuario_id: uuid.UUID | None) -> str | None:
    u = db.get(Usuario, usuario_id) if usuario_id else None
    return " ".join(x for x in (u.nombres, u.apellidos) if x) or u.usuario_panel or u.codigo if u else None


# ---- a dónde se le devuelve a la persona -------------------------------------------------------------------------


def _llavero() -> dict[str, bytes]:
    return leer_llavero(obtener_settings().boveda_claves.get_secret_value())


def guardar(texto: str, ligado_a: str) -> list[str]:
    c = cifrar(_llavero(), texto, ligado_a)
    return [c.clave_id, base64.b64encode(c.nonce).decode(), base64.b64encode(c.datos).decode()]


def abrir(partes: list[str] | None, ligado_a: str) -> str | None:
    if not partes:
        return None
    try:
        return descifrar(
            _llavero(), Cifrado(partes[0], base64.b64decode(partes[1]), base64.b64decode(partes[2])), ligado_a
        )
    except NoAbre:
        return None


# ---- avisarle a Finanzas -----------------------------------------------------------------------------------------


def avisar_finanzas(db: Session, asunto: str, lineas: list[str]) -> None:
    """Un correo a quienes aprueban en Finanzas. Si no sale, queda igual a la vista en el panel."""
    from app.modulos.acceso.notificador import notificador

    for u in permisos.personas_con(db, APROBAR):
        if not u.correo:
            continue
        try:
            with db.begin_nested():
                texto = "\n".join([*lineas, "", "Entra al panel, en Finanzas, Pagos con llave."])
                notificador().enviar(db, "correo", u.correo, asunto, texto)
        except Exception:
            log.exception("finanzas_sin_correo")
