"""Utilidades del módulo: parámetros propios, motivos, personas, fechas y separación de funciones."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.catalogo import motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import Rifa

REFERENCIA_ENSAYO = "Supuesto del módulo dinero_entrega; por validar con el abogado y con Finanzas"

# Parámetros nuevos que declara el módulo (se siembran por `Modulo.parametros`). Nunca constantes sueltas.
PARAMETROS: list[dict[str, Any]] = [
    {
        "clave": "desembolso_plazo_dias_habiles",
        "valor": 3,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": "Pantalla A7 (g2 §0.5): plazo de pago de 3 días hábiles desde que se pide, sin festivos",
        "descripcion": "Plazo para pagar un desembolso desde que se pide.",
    },
    {
        "clave": "devolucion_plazo_dias_habiles",
        "valor": 5,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": REFERENCIA_ENSAYO,
        "descripcion": "Plazo para pagar una devolución desde que se pide.",
    },
    {
        "clave": "contracargo_plazo_respuesta_dias",
        "valor": 7,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": "Pantalla A7 (Contracargos «Por responder» con fecha límite); el plazo lo fija cada banco",
        "descripcion": "Días para responder un contracargo con evidencia.",
    },
    {
        "clave": "entrega_revision_dias_habiles",
        "valor": 5,
        "unidad": "días hábiles",
        "fuente": "supuesto",
        "referencia": "Pantalla R16: «Clover la revisa en hasta 5 días hábiles»",
        "descripcion": "Tiempo en que Clover revisa el acta de entrega.",
    },
    {
        "clave": "identidad_ganador_retencion_meses",
        "valor": 6,
        "unidad": "meses",
        "fuente": "supuesto",
        "referencia": "Pantalla C13: las fotos se borran 6 meses después de la entrega (propuesta, la valida legal)",
        "descripcion": "Meses que se guardan las referencias de identidad del ganador después de cerrar la entrega.",
    },
    {
        "clave": "entrega_franjas",
        "valor": ["09:00-12:00", "12:00-15:00", "15:00-18:00"],
        "unidad": "lista",
        "fuente": "supuesto",
        "referencia": "Pantalla C14: franjas fijas de la contrapropuesta",
        "descripcion": "Franjas horarias para proponer la entrega del premio.",
    },
    {
        "clave": "entrega_tarjeta_propiedad_grupos",
        "valor": ["motos", "carros", "vehiculos"],
        "unidad": "lista",
        "fuente": "supuesto",
        "referencia": "Pantalla R16 (duda abierta: si se pide la tarjeta de propiedad)",
        "descripcion": "Categorías o grupos de premio cuya acta exige la tarjeta de propiedad o el trámite de "
        "matrícula.",
    },
]
# Norma de Coljuegos (docs/coljuegos/PLAN.md A-18 y A-19).
PARAMETROS += [
    {
        "clave": "declaracion_plazo_dias_habiles",
        "valor": 5,
        "unidad": "días hábiles",
        "fuente": "ley",
        "referencia": "Decreto 1068 de 2015 art. 2.7.3.11 (modificado por el Decreto 1486 de 2024); Coljuegos, "
        "requerimientos técnicos de rifas (abril de 2025) §3.3.4.1 p.38",
        "descripcion": "Días hábiles, desde la entrega del premio, para presentar la declaración jurada del ganador. "
        "Si se vence, el rifador no puede tramitar nuevas rifas.",
    },
    {
        "clave": "codigo_verificacion_max_intentos",
        "valor": 5,
        "unidad": "intentos",
        "fuente": "supuesto",
        "referencia": "Seguridad del código único de verificación (Coljuegos §3.3.4 p.38 no fija intentos)",
        "descripcion": "Intentos fallidos al digitar el código del ganador antes de bloquearlo.",
    },
]
_PAGOS_SOLOS = "Diagrama del servidor aprobado el 24/12/2026 («Pagos que salen solos»)"
PARAMETROS += [
    {
        "clave": "pago_solo_encendido",
        "valor": True,
        "unidad": "sí/no",
        "fuente": "supuesto",
        "referencia": _PAGOS_SOLOS,
        "descripcion": "Interruptor general de los pagos que salen solos. Apagarlo es inmediato y lo hace una persona; "
        "encenderlo lo aprueban dos.",
    },
    {
        "clave": "pago_solo_tope",
        "valor": 20_000_000,
        "unidad": "pesos",
        "fuente": "supuesto",
        "referencia": _PAGOS_SOLOS,
        "descripcion": "Hasta este valor un desembolso puede salir solo si todo está en orden. Nunca pasa del umbral "
        "de "
        "la doble aprobación.",
    },
    {
        "clave": "pago_solo_dias_cuenta",
        "valor": 7,
        "unidad": "días",
        "fuente": "supuesto",
        "referencia": _PAGOS_SOLOS,
        "descripcion": "Días que debe llevar verificada la cuenta bancaria del rifador para que un pago salga solo.",
    },
    {
        "clave": "pago_solo_hora_salida",
        "valor": "18:00",
        "unidad": "hora de Colombia",
        "fuente": "supuesto",
        "referencia": _PAGOS_SOLOS,
        "descripcion": "Hora, en día hábil, en que salen los pagos aprobados por el sistema.",
    },
    {
        "clave": "pago_solo_hora_limite",
        "valor": "17:30",
        "unidad": "hora de Colombia",
        "fuente": "supuesto",
        "referencia": _PAGOS_SOLOS,
        "descripcion": "Hasta esta hora se puede frenar un pago que sale solo ese día.",
    },
]

_DEFECTOS = {p["clave"]: p["valor"] for p in PARAMETROS}


def parametro(db: Session, clave: str) -> Any:
    """Parámetro propio (sembrado por `Modulo.parametros`); si aún no está sembrado, el valor declarado."""
    if clave in _DEFECTOS:
        return catalogo.parametro(db, clave, _DEFECTOS[clave])
    return catalogo.parametro(db, clave)


def fuente_parametro(db: Session, clave: str) -> dict[str, Any]:
    fila = db.get(Parametro, clave)
    return {"clave": clave, "valor": parametro(db, clave), "fuente": fila.fuente if fila else "supuesto"}


# ---- Motivos -----------------------------------------------------------------------------------------

# Lista nueva para C13 (rechazo de la verificación del ganador). Se siembra por `Modulo.motivos`.
MOTIVOS: list[dict[str, Any]] = [
    {"lista": "rechazo_ganador", "codigo": c, "texto": t, "minimo_detalle": 0, "detalle_opcional": True, "orden": i}
    for i, (c, t) in enumerate(
        [
            ("respaldo_borroso", "La foto del respaldo de la cédula salió borrosa."),
            ("frente_borroso", "La foto del frente de la cédula salió borrosa."),
            ("cedula_no_coincide", "La cédula no coincide con la titular del boleto."),
            ("selfie_no_coincide", "La selfie no coincide con la foto de la cédula."),
            ("foto_de_pantalla", "La foto parece tomada de una pantalla o de una fotocopia."),
            ("prueba_de_vida", "La prueba de vida no se completó."),
            ("otro", "Otro motivo"),
        ],
        start=1,
    )
]
TEXTO_RECHAZO = {m["codigo"]: m["texto"] for m in MOTIVOS}
MOTIVOS.append(
    {
        "lista": "giro_derechos",
        "codigo": "giro_hecho",
        "texto": "Giro hecho en el banco",
        "minimo_detalle": 0,
        "detalle_opcional": True,
        "orden": 1,
    }
)


def validar_motivo(db: Session, lista: str, codigo: str | None, detalle: str | None) -> tuple[str, str]:
    m = motivos.validar(db, lista, codigo, detalle)
    return m.codigo, (detalle or "").strip()


def texto_motivo(db: Session, lista: str, codigo: str | None) -> str | None:
    if not codigo:
        return None
    for m in motivos.listar(db, lista):
        if m.codigo == codigo:
            return m.texto
    return codigo


# ---- Personas y fechas -------------------------------------------------------------------------------


def persona(db: Session, usuario_id: uuid.UUID | None) -> dict[str, Any] | None:
    if usuario_id is None:
        return None
    u = db.get(Usuario, usuario_id)
    if u is None:
        return None
    nombre = f"{u.nombres or ''} {u.apellidos or ''}".strip() or (u.alias or u.codigo)
    return {"id": str(u.id), "clave": u.usuario_panel or u.alias or u.codigo, "nombre": nombre}


def usuario_breve(db: Session, usuario_id: uuid.UUID | None) -> dict[str, Any] | None:
    if usuario_id is None:
        return None
    u = db.get(Usuario, usuario_id)
    if u is None:
        return None
    return {"id": str(u.id), "codigo": u.codigo, "alias": u.alias or u.nombre_publico, "nombre": u.nombre_publico}


def iso(instante: datetime | None) -> str | None:
    return instante.astimezone(reloj.ZONA_NEGOCIO).isoformat() if instante else None


def fecha_txt(instante: datetime | date | None) -> str | None:
    if instante is None:
        return None
    if isinstance(instante, datetime):
        instante = instante.astimezone(reloj.ZONA_NEGOCIO)
        return instante.strftime("%d/%m/%Y %H:%M")
    return instante.strftime("%d/%m/%Y")


def pesos(valor: int) -> dict[str, Any]:
    return {"valor": valor, "texto": formato_pesos(valor)}


# ---- Filtros de las colas ------------------------------------------------------------------------------


def id_rifador(db: Session, rifador: str) -> uuid.UUID | None:
    """El filtro `rifador` acepta el código US-… o el identificador. None si no existe."""
    limpio = rifador.strip()
    try:
        return uuid.UUID(limpio)
    except ValueError:
        return db.scalar(select(Usuario.id).where(Usuario.codigo == limpio.upper()))


def filtros_rifa(db: Session, q: str | None, loteria: str | None, rifador: str | None) -> list[Any]:
    """`q` busca en el código y el nombre de la rifa y en el nombre de quien rifa."""
    condiciones: list[Any] = []
    if loteria:
        condiciones.append(Rifa.loteria_codigo == loteria)
    if rifador:
        condiciones.append(Rifa.rifador_id == id_rifador(db, rifador))  # None: «IS NULL», ninguna
    if q and q.strip():
        limpio = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        patron = f"%{limpio}%"
        titular = select(PerfilRifador.usuario_id).where(PerfilRifador.nombre_titular.ilike(patron))
        condiciones.append(
            or_(Rifa.codigo.ilike(patron), Rifa.nombre_premio.ilike(patron), Rifa.rifador_id.in_(titular))
        )
    return condiciones


# ---- Reglas de quién puede -------------------------------------------------------------------------


def exigir_escritura_panel(db: Session, actor: Usuario, *permisos_pedidos: str) -> None:
    permisos.exigir(db, actor, *permisos_pedidos)


def ya_firmada(que: str) -> Conflicto:
    """Dos personas firmaron a la vez y la otra llegó primero: esta no cuenta como segunda firma."""
    return Conflicto(
        "YA_FIRMADA", f"Otra persona ya dio la primera firma de {que}. Actualiza la página para ver cómo va."
    )


def misma_persona(mensaje: str, detalles: dict[str, Any] | None = None) -> Conflicto:
    return Conflicto("MISMA_PERSONA", mensaje, detalles=detalles)


def puede(db: Session, actor: Usuario, permiso: str) -> bool:
    return permisos.puede(db, actor, permiso)


def bloqueo(razon: str, **extra: Any) -> dict[str, Any]:
    return {"razon": razon, **{k: v for k, v in extra.items() if v is not None}}
