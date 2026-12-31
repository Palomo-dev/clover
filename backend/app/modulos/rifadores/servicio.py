"""Servicio de rifadores: alta (R2), verificación de identidad (R3, R4), cuenta bancaria (R5),
inicio (R6) y la cola mínima de verificaciones del panel (A3).

Contrato público (además de `requisitos.py`):

    registrar(db, usuario, datos) -> PerfilRifador
    perfil_de(db, usuario_id) -> PerfilRifador                     # NoEncontrado si no hay perfil
    enviar_verificacion(db, usuario, datos) -> dict (R4)
    estado_verificacion(db, usuario) -> dict (R4)
    pedir_codigo_cuenta(db, usuario, datos) -> dict                # valida la cuenta y manda el código (R5)
    guardar_cuenta(db, usuario, datos) -> CuentaBancaria           # exige ese código en `datos["codigo"]`
    cuenta_activa(db, rifador_id) -> CuentaBancaria | None
    inicio(db, usuario) -> dict (R6)
    cola_verificaciones(db, actor, pag, estado) -> Pagina[dict] (A3)
    decidir_verificacion(db, admin, verificacion_id, decision, motivo_codigo, motivo) -> dict (A3)
    normalizar_nit(valor) -> «900000000-5» · digito_verificacion(base) -> int

En archivos aparte del mismo módulo: `ventas.py` (R14), `historial.py` (R18), `perfil_publico.py` (R19),
`previa.py` (validar antes del código de registro), `videollamadas.py` y `recordatorio_banco.py`. Los plazos de R4
salen de los parámetros `verificacion_*` y de los festivos.

Las operaciones de escritura hacen commit al final. Nada sensible (documento, número de cuenta,
referencia del proveedor) va a la bitácora ni sale por la API: como mucho los últimos 4 dígitos.
"""

import re
import unicodedata
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.config import obtener_settings
from app.core.dinero import en_su_moneda, formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso, YaDecidido
from app.core.paginacion import Pagina, Paginacion
from app.core.proveedores import obtener as obtener_interfaz
from app.core.seguridad import codigo_alfanumerico, huella_con_secreto
from app.modulos.acceso import asignaciones, confirmaciones, permisos
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Canal, Proposito, Rol, Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos import numeros
from app.modulos.boletos import servicio as boletos_servicio
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Loteria
from app.modulos.identidad import caras_repetidas, comparar, fotos, repetidas
from app.modulos.internacional import servicio as internacional
from app.modulos.internacional import textos as textos_legales
from app.modulos.operador import servicio as operador
from app.modulos.rifadores import boveda, cifras, lecturas, previa, videollamadas
from app.modulos.rifadores import proveedor as proveedores
from app.modulos.rifadores.modelos import (
    MAQUINA_VERIFICACION,
    CuentaBancaria,
    EstadoVerificacion,
    PerfilRifador,
    ResultadoProveedor,
    TipoCuenta,
    TipoPersona,
    VerificacionIdentidad,
)
from app.modulos.rifas import ciclo, garantias
from app.modulos.rifas.modelos import EstadoRifa, Rifa

# Plazos de la revisión manual (R4): parámetros `verificacion_dias_habiles`,
# `verificacion_videollamada_dias_habiles` y `verificacion_hora_limite`, contados en días hábiles
# (lunes a viernes sin los festivos de la tabla) con `catalogo.sumar_dias_habiles`.
# Cédula: solo cifras. Cuenta bancaria: largo aceptado (validación técnica, no regla del negocio).
CEDULA_CIFRAS = (5, 10)
CUENTA_CIFRAS = (6, 20)

ESTADO_VERIFICACION_VISIBLE = {
    EstadoVerificacion.SIN_ENVIAR: "Sin enviar",
    EstadoVerificacion.APROBADA: "Aprobada",
    EstadoVerificacion.EN_REVISION_MANUAL: "En revisión manual",
    EstadoVerificacion.RECHAZADA: "Rechazada",
}
RESULTADO_PROVEEDOR_VISIBLE = {
    ResultadoProveedor.APROBADA: "Aprobada",
    ResultadoProveedor.REVISION_MANUAL: "Revisión manual",
    ResultadoProveedor.RECHAZADA: "Rechazada",
}
TIPO_PERSONA_VISIBLE = {TipoPersona.NATURAL: "Persona natural", TipoPersona.JURIDICA: "Persona jurídica"}
TIPO_CUENTA_VISIBLE = {TipoCuenta.AHORROS: "Ahorros", TipoCuenta.CORRIENTE: "Corriente"}
ESTADO_CUENTA_VISIBLE = {"por_confirmar": "Por confirmar", "confirmada": "Confirmada", "devuelta": "Por corregir"}

_DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
_MESES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]  # fmt: skip


# ---- Catálogo de motivos de rechazo (R4; mismo texto en el panel A3) -----------------------------


@dataclass(frozen=True)
class MotivoRechazo:
    codigo: str
    texto: str
    como_corregir: tuple[str, ...]
    boton: str
    paso: str  # a dónde lleva el botón: cedula_frente | cedula_reverso | selfie | registro | soporte


MOTIVOS_RECHAZO: dict[str, MotivoRechazo] = {
    m.codigo: m
    for m in (
        MotivoRechazo(
            "reverso_cortado",
            "El reverso de la cédula quedó cortado: no se ven los números de la parte de abajo.",
            (
                "1. Pon la cédula sobre una superficie oscura.",
                "2. Aleja un poco el celular hasta ver las cuatro esquinas.",
                "3. Toma de nuevo solo el reverso.",
            ),
            "Corregir la foto del reverso",
            "cedula_reverso",
        ),
        MotivoRechazo(
            "frente_borroso",
            "La foto del frente está borrosa y no se leen tus datos.",
            ("Toma de nuevo el frente con buena luz y el celular quieto.",),
            "Corregir la foto del frente",
            "cedula_frente",
        ),
        MotivoRechazo(
            "selfie_no_coincide",
            "La selfie no coincide con la foto de tu cédula.",
            (
                "Repite la selfie mirando de frente, sin gafas ni gorra. "
                "Si cambiaste mucho de aspecto, pide videollamada.",
            ),
            "Repetir la selfie",
            "selfie",
        ),
        MotivoRechazo(
            "representante_no_coincide",
            "El nombre de la cédula no coincide con el representante legal del certificado de Cámara de Comercio.",
            (
                "Revisa que el certificado sea el más reciente o que se verifique la persona que "
                "figura como representante legal.",
            ),
            "Revisar mis datos",
            "registro",
        ),
        MotivoRechazo(
            "cedula_vencida",
            "La cédula está vencida o reportada.",
            ("Verifícate con tu cédula vigente. Si crees que es un error, escríbenos.",),
            "Hablar con soporte",
            "soporte",
        ),
    )
}
MOTIVO_POR_DEFECTO = "reverso_cortado"

# A3 (segunda ronda) · Los motivos del panel (lista `rechazo_perfil` de la tabla `motivos`) y lo que ve el
# rifador en R4. Con texto en R4 se usa ese; si no, el texto de la lista con su forma de corregir.
LISTA_RECHAZO_PERFIL = "rechazo_perfil"
EQUIVALENTE_R4: dict[str, str] = {
    "cedula_borrosa": "frente_borroso",
    "rostro_no_coincide": "selfie_no_coincide",
    "empresa_no_coincide": "representante_no_coincide",
}
# código -> (cómo corregir, botón, paso). El texto sale de la lista (`_TEXTO_LISTA` si la lista no responde).
SIN_TEXTO_R4: dict[str, tuple[tuple[str, ...], str, str]] = {
    "selfie_no_en_vivo": (
        ("Tómala de nuevo con buena luz, sin gafas y sin otra pantalla de por medio.",),
        "Repetir la selfie",
        "selfie",
    ),
    "datos_no_coinciden": (
        ("Revisa que los datos de tu registro sean los de tu cédula y envía de nuevo.",),
        "Revisar mis datos",
        "registro",
    ),
    "cedula_alterada": (("Si crees que es un error, escríbenos.",), "Hablar con soporte", "soporte"),
    "menor_de_edad": (("Para crear rifas en Clover debes ser mayor de 18 años.",), "Hablar con soporte", "soporte"),
    "cedula_registrada": (
        ("Si esa cuenta es tuya, ingresa con ella. Si crees que es un error, escríbenos.",),
        "Hablar con soporte",
        "soporte",
    ),
    "persona_con_otra_cuenta": (
        ("Ingresa con esa cuenta. Si crees que es un error, escríbenos.",),
        "Hablar con soporte",
        "soporte",
    ),
    "suplantacion": (("Si crees que es un error, escríbenos.",), "Hablar con soporte", "soporte"),
    "otro": (("Escríbenos y te contamos qué revisar.",), "Hablar con soporte", "soporte"),
}
_TEXTO_LISTA = {
    "selfie_no_en_vivo": "La selfie no se tomó en vivo",
    "datos_no_coinciden": "Los datos no coinciden con los de la cédula",
    "cedula_alterada": "La cédula parece alterada",
    "menor_de_edad": "Es menor de 18 años",
    "cedula_registrada": "La cédula ya está registrada en otra cuenta",
    "otro": "Otro motivo (descríbelo)",
}
# Lo que lee el rifador cuando el texto de la lista es para el equipo: ni de quién es la otra cuenta ni cómo se supo.
_TEXTO_R4 = {
    "persona_con_otra_cuenta": "Ya tienes otra cuenta de rifador en Clover.",
    "suplantacion": "No pudimos confirmar que esta identidad sea tuya.",
}
# Motivos que desmarcan y bloquean «Permitir un nuevo intento» (A3 §7: motivos 4, 6 y 7).
SIN_NUEVO_INTENTO = frozenset(
    {"cedula_alterada", "menor_de_edad", "cedula_registrada", "persona_con_otra_cuenta", "suplantacion"}
)
# A3 · Aprobar cuando el proveedor no aprobó solo: casilla y nota de al menos 20 caracteres (supuesto de pantalla).
MINIMO_NOTA_APROBACION = 20


def motivo_r4(codigo: str | None, texto_lista: str | None = None) -> MotivoRechazo | None:
    """Lo que ve el rifador en R4 para un código del panel (los 9 nuevos y los 5 de la primera ronda)."""
    if not codigo:
        return None
    if codigo in MOTIVOS_RECHAZO:
        return MOTIVOS_RECHAZO[codigo]
    if codigo in EQUIVALENTE_R4:
        base = MOTIVOS_RECHAZO[EQUIVALENTE_R4[codigo]]
        return MotivoRechazo(codigo, base.texto, base.como_corregir, base.boton, base.paso)
    if codigo in SIN_TEXTO_R4:
        como, boton, paso = SIN_TEXTO_R4[codigo]
        texto = _TEXTO_R4.get(codigo) or texto_lista or _TEXTO_LISTA[codigo]
        return MotivoRechazo(codigo, texto if texto.endswith(".") else f"{texto}.", como, boton, paso)
    return None


def _motivo(codigo: str | None) -> MotivoRechazo:
    if not codigo:
        raise ErrorClover("MOTIVO_REQUERIDO", "Elige el motivo del rechazo.", 422, {"campo": "motivo_codigo"})
    m = MOTIVOS_RECHAZO.get(codigo)
    if m is None:
        raise ErrorClover(
            "MOTIVO_DESCONOCIDO",
            "Ese motivo no está en la lista. Elige uno de los motivos de rechazo.",
            422,
            {"campo": "motivo_codigo", "opciones": sorted(MOTIVOS_RECHAZO)},
        )
    return m


# ---- Formatos ------------------------------------------------------------------------------------


def _fecha(d: date) -> str:
    return f"{d:%d/%m/%Y}"


def _bog(instante: datetime | None) -> datetime | None:
    """Toda fecha que sale de este módulo va con la zona de Bogotá (-05:00)."""
    return instante.astimezone(reloj.ZONA_NEGOCIO) if instante else None


def _fecha_hora(instante: datetime) -> str:
    """«03/03/2025 · 10:15» en hora de Bogotá."""
    b = instante.astimezone(reloj.ZONA_NEGOCIO)
    return f"{b:%d/%m/%Y} · {b:%H:%M}"


def _miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _frase(texto: str) -> str:
    """Cierra con punto sin duplicarlo: «Motos del Valle S.A.S.» no lleva otro punto."""
    return texto if texto.endswith(".") else f"{texto}."


def _plural(n: int, singular: str, plural: str) -> str:
    return f"{_miles(n)} {singular if n == 1 else plural}"


def enmascarar(numero: str | None) -> str:
    return f"terminada en {numero[-4:]}" if numero else ""


def _error_campo(codigo: str, mensaje: str, campo: str, estado: int = 422) -> ErrorClover:
    return ErrorClover(codigo, mensaje, estado, {"campo": campo})


def _comparable(texto: str) -> str:
    """Para comparar titulares: sin tildes, sin puntuación, sin mayúsculas ni espacios repetidos."""
    sin_tildes = "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", sin_tildes.casefold())


def huella_de_cuenta(banco: str, numero: str) -> str:
    """HMAC del número: dice si dos personas usan la misma cuenta, no cuál es."""
    return huella_con_secreto(f"cuenta:{_comparable(banco)}:{numero}", obtener_settings().secreto_app)


# ---- NIT (DIAN) ----------------------------------------------------------------------------------

_RE_NIT = re.compile(r"^(\d{3})\.?(\d{3})\.?(\d{3})-?(\d)$")
_PESOS_DIAN = (3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71)
MENSAJE_NIT_FORMATO = "Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0."
MENSAJE_NIT_DIGITO = "El dígito de verificación no corresponde a este NIT. Revísalo."


def digito_verificacion(base: str) -> int:
    """Dígito de verificación del NIT con el algoritmo de la DIAN (módulo 11 con pesos primos)."""
    suma = sum(int(c) * p for c, p in zip(reversed(base), _PESOS_DIAN, strict=False))
    residuo = suma % 11
    return residuo if residuo in (0, 1) else 11 - residuo


def normalizar_nit(valor: str) -> str:
    """«900.000.000-5» o «9000000005» → «900000000-5». Valida formato y dígito de verificación."""
    m = _RE_NIT.match(re.sub(r"\s", "", valor or ""))
    if m is None:
        raise _error_campo("NIT_INVALIDO", MENSAJE_NIT_FORMATO, "nit")
    base = "".join(m.groups()[:3])
    if digito_verificacion(base) != int(m.group(4)):
        raise _error_campo("NIT_DIGITO_INVALIDO", MENSAJE_NIT_DIGITO, "nit")
    return f"{base}-{m.group(4)}"


def nit_visible(nit: str | None) -> str | None:
    """«900000000-5» → «900.000.000-5»."""
    if not nit:
        return None
    base, dv = nit.split("-")
    return f"{base[:3]}.{base[3:6]}.{base[6:]}-{dv}"


# ---- R2 · Registro -------------------------------------------------------------------------------


def _texto(datos: dict[str, Any], campo: str, mensaje: str) -> str:
    valor = re.sub(r"\s+", " ", (datos.get(campo) or "")).strip()
    if not valor:
        raise _error_campo("CAMPO_REQUERIDO", mensaje, campo)
    return valor


def _cedula(datos: dict[str, Any], campo: str, mensaje_vacio: str) -> str:
    crudo = (datos.get(campo) or "").strip()
    if not crudo:
        raise _error_campo("CAMPO_REQUERIDO", mensaje_vacio, campo)
    numero = re.sub(r"[\s.]", "", crudo)
    minimo, maximo = CEDULA_CIFRAS
    if not numero.isdigit() or not minimo <= len(numero) <= maximo:
        raise _error_campo("CEDULA_INVALIDA", "Revisa la cédula: escribe solo los números, sin letras.", campo)
    return numero


leer_cedula = _cedula  # lo usa previa.py


def perfil_de(db: Session, usuario_id: uuid.UUID, bloquear: bool = False) -> PerfilRifador:
    perfil = db.get(PerfilRifador, usuario_id, with_for_update=bloquear)
    if perfil is None:
        raise NoEncontrado("Crea tu cuenta de rifador para seguir.", "SIN_PERFIL_RIFADOR")
    return perfil


def registrar(db: Session, usuario: Usuario, datos: dict[str, Any], idioma: str | None = None) -> PerfilRifador:
    """R2: crea el perfil (natural o jurídica) y le da al usuario el rol rifador."""
    if db.get(PerfilRifador, usuario.id) is not None:
        raise Conflicto(
            "RIFADOR_YA_REGISTRADO",
            "Ya tienes una cuenta de rifador. Sigue desde Inicio.",
        )
    params = catalogo.parametros(db)
    tipo = datos.get("tipo_persona")
    if tipo not in (TipoPersona.NATURAL, TipoPersona.JURIDICA):
        raise _error_campo("TIPO_PERSONA_REQUERIDO", "Elige si rifas como persona natural o jurídica.", "tipo_persona")
    nit = representante = certificado = None
    if tipo == TipoPersona.NATURAL:
        nombre = _texto(datos, "nombre_completo", "Escribe tu nombre completo.")
        documento = _cedula(datos, "numero_cedula", "Escribe tu número de cédula.")
    else:
        nombre = _texto(datos, "razon_social", "Escribe la razón social.")
        if not (datos.get("nit") or "").strip():
            raise _error_campo("CAMPO_REQUERIDO", "Escribe el NIT.", "nit")
        nit = normalizar_nit(datos["nit"])
        representante = _texto(datos, "representante_nombre", "Escribe el nombre del representante legal.")
        documento = _cedula(datos, "representante_cedula", "Escribe la cédula del representante legal.")
        if not (datos.get("certificado_camara_ref") or "").strip():
            raise _error_campo(
                "CERTIFICADO_REQUERIDO", "Sube el certificado de Cámara de Comercio.", "certificado_camara_ref"
            )
        certificado = datos["certificado_camara_ref"].strip()
        archivos.validar_referencia(db, certificado, usuario.id, {PropositoArchivo.CERTIFICADO_CAMARA})
    if not datos.get("mayor_de_edad"):
        raise _error_campo(
            "MAYORIA_DE_EDAD_REQUERIDA",
            f"Confirma que eres mayor de {params.edad_minima} años para seguir.",
            "mayor_de_edad",
        )
    if not datos.get("acepta_terminos"):
        raise _error_campo("TERMINOS_REQUERIDOS", "Acepta los términos para seguir.", "acepta_terminos")
    if not datos.get("autoriza_datos"):
        raise _error_campo(
            "AUTORIZACION_DATOS_REQUERIDA", "Autoriza el tratamiento de datos para seguir.", "autoriza_datos"
        )
    if tipo == TipoPersona.NATURAL and previa.cedula_ocupada(db, documento, salvo=usuario.id):
        raise Conflicto(
            "CEDULA_YA_REGISTRADA",
            "Esta cédula ya tiene una cuenta de rifador. Ingresa con esa cuenta o escríbenos.",
            detalles={"campo": "numero_cedula"},
        )
    nit_duplicado = Conflicto(
        "NIT_YA_REGISTRADO", "Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos."
    )
    if nit and db.scalar(select(PerfilRifador.usuario_id).where(PerfilRifador.nit == nit)):
        raise nit_duplicado
    lectura = None
    if certificado and nit:
        lectura = lecturas.revisar_camara(db, usuario, certificado, nombre, nit, representante, documento)
    ciudad = re.sub(r"\s+", " ", datos.get("ciudad") or "").strip() or None
    perfil = PerfilRifador(
        usuario_id=usuario.id,
        tipo_persona=tipo,
        nombre_titular=nombre,
        nit=nit,
        representante_nombre=representante,
        documento_numero=documento,
        certificado_camara_ref=certificado,
        certificado_lectura=lectura,
        ciudad=ciudad,
        estado_verificacion=EstadoVerificacion.SIN_ENVIAR,
    )
    db.add(perfil)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise nit_duplicado from None
    acceso.agregar_rol(db, usuario, Rol.RIFADOR)
    usuario.mayor_de_edad_declarado_en = usuario.mayor_de_edad_declarado_en or reloj.ahora()
    usuario.datos_autorizados_en = usuario.datos_autorizados_en or reloj.ahora()
    textos_legales.aceptar(db, usuario, textos_legales.DE_RIFADORES, idioma)
    auditoria.registrar(
        db,
        "rifador.registrado",
        "rifador",
        usuario.id,
        usuario,
        {
            "tipo_persona": tipo,
            "nit": nit,  # dato público de la empresa; el documento de la persona no va aquí
            "ciudad": ciudad,
            "certificado_camara": bool(certificado),
            "declaraciones": {"mayor_de_edad": True, "acepta_terminos": True, "autoriza_datos": True},
        },
    )
    db.commit()
    db.refresh(perfil)
    return perfil


def perfil_publico(db: Session, perfil: PerfilRifador) -> dict[str, Any]:
    return {
        "usuario_id": perfil.usuario_id,
        "moneda": internacional.moneda_de(db, perfil.usuario_id),
        "tipo_persona": perfil.tipo_persona,
        "tipo_persona_visible": TIPO_PERSONA_VISIBLE[TipoPersona(perfil.tipo_persona)],
        "nombre_titular": perfil.nombre_titular,
        "nit": perfil.nit,
        "nit_visible": nit_visible(perfil.nit),
        "representante_nombre": perfil.representante_nombre,
        "documento": enmascarar(perfil.documento_numero),
        "certificado_camara_ref": perfil.certificado_camara_ref,
        "ciudad": perfil.ciudad,
        "estado_verificacion": perfil.estado_verificacion,
        "estado_verificacion_visible": ESTADO_VERIFICACION_VISIBLE[EstadoVerificacion(perfil.estado_verificacion)],
        "verificado": perfil.verificado,
        "insignia": "Rifador verificado" if perfil.verificado else None,
        "verificado_en": _bog(perfil.verificado_en),
        "rifas_realizadas": cifras.realizadas(db, perfil),
        "premios_entregados": cifras.entregados(db, perfil),
        "creado_en": _bog(perfil.creado_en),
    }


# ---- R3 / R4 · Verificación ----------------------------------------------------------------------


def _ultima_verificacion(db: Session, rifador_id: uuid.UUID) -> VerificacionIdentidad | None:
    return db.scalar(
        select(VerificacionIdentidad)
        .where(VerificacionIdentidad.rifador_id == rifador_id)
        .order_by(VerificacionIdentidad.enviada_en.desc(), VerificacionIdentidad.id)
        .limit(1)
    )


def _intentos(db: Session, rifador_id: uuid.UUID) -> int:
    return len(db.scalars(select(VerificacionIdentidad.id).where(VerificacionIdentidad.rifador_id == rifador_id)).all())


def nuevo_intento_permitido(db: Session, verificaciones: list[VerificacionIdentidad]) -> dict[uuid.UUID, bool]:
    """A3 · Para las verificaciones rechazadas: si el rifador puede enviar otra. Se lee del motivo (los que
    bloquean) y de la decisión del panel guardada en la bitácora (`permitir_nuevo_intento`), en una consulta.
    Pendiente del integrador: columna `verificaciones_identidad.permite_nuevo_intento`."""
    rechazadas = [v for v in verificaciones if v.estado == EstadoVerificacion.RECHAZADA]
    if not rechazadas:
        return {}
    decididas: dict[str, bool] = {}
    eventos = db.execute(
        select(EventoAuditoria.entidad_id, EventoAuditoria.datos)
        .where(
            EventoAuditoria.entidad == "verificacion_identidad",
            EventoAuditoria.accion == "verificacion.rechazada",
            EventoAuditoria.entidad_id.in_([str(v.id) for v in rechazadas]),
        )
        .order_by(EventoAuditoria.id)
    )
    for entidad_id, datos in eventos:
        if isinstance(datos, dict) and "permitir_nuevo_intento" in datos:
            decididas[entidad_id] = bool(datos["permitir_nuevo_intento"])
    return {v.id: (v.motivo_codigo not in SIN_NUEVO_INTENTO) and decididas.get(str(v.id), True) for v in rechazadas}


def _respuesta_estimada(db: Session, enviada_en: datetime, videollamada: bool) -> datetime:
    """Fecha límite de la revisión manual: N días hábiles (sin festivos) después del envío, a la hora límite."""
    params = catalogo.parametros(db)
    dias = params.verificacion_videollamada_dias_habiles if videollamada else params.verificacion_dias_habiles
    return catalogo.sumar_dias_habiles(db, enviada_en, dias, params.verificacion_hora_limite)


def _registrar_ante_operador(db: Session, perfil: PerfilRifador, actor: Usuario) -> None:
    """Al quedar aprobada: trámite «registrar rifador» ante el operador (sin datos sensibles). Si la plataforma no
    tiene operador, no hay trámite: se registran cuando exista (docs/niveles-de-garantias.md)."""
    operador.tramitar_si_hay(
        db,
        operador.modo_actual(),
        "registrar_rifador",
        {
            "rifador_id": str(perfil.usuario_id),
            "tipo_persona": perfil.tipo_persona,
            "nombre_titular": perfil.nombre_titular,
            "nit": perfil.nit,
            "ciudad": perfil.ciudad,
            "verificado_en": perfil.verificado_en.isoformat() if perfil.verificado_en else None,
        },
        rifador_id=perfil.usuario_id,
        actor=actor,
    )


def enviar_verificacion(
    db: Session, usuario: Usuario, datos: dict[str, Any], *, por_videollamada: bool = False
) -> dict[str, Any]:
    """R3 «Enviar»: pide la verificación al proveedor y deja el estado de R4.

    `por_videollamada`: la pidió sin mandar fotos. No hay nada que preguntarle al proveedor: la hace una persona, con
    la cédula original en la mano."""
    perfil = perfil_de(db, usuario.id, bloquear=True)
    if perfil.estado_verificacion == EstadoVerificacion.APROBADA:
        raise Conflicto("VERIFICACION_YA_APROBADA", "Tu identidad ya está verificada. No tienes que repetirla.")
    if perfil.estado_verificacion == EstadoVerificacion.EN_REVISION_MANUAL:
        raise Conflicto(
            "VERIFICACION_EN_REVISION",
            "Ya estamos revisando tu identidad. Te avisamos apenas tengamos respuesta.",
        )
    if perfil.estado_verificacion == EstadoVerificacion.RECHAZADA:
        ultima = _ultima_verificacion(db, perfil.usuario_id)
        if ultima is not None and nuevo_intento_permitido(db, [ultima]).get(ultima.id, True) is False:
            raise Conflicto(
                "VERIFICACION_SIN_NUEVO_INTENTO",
                "No puedes enviar otra verificación con estos datos. Si crees que es un error, escríbenos.",
                detalles={"motivo_codigo": ultima.motivo_codigo},
            )
    biometria = bool(datos.get("biometria_autorizada"))
    frente = (datos.get("cedula_frente_ref") or "").strip()
    reverso = (datos.get("cedula_reverso_ref") or "").strip()
    selfie = (datos.get("selfie_ref") or "").strip() or None
    if not por_videollamada and (not frente or not reverso or (biometria and not selfie)):
        raise ErrorClover(
            "VERIFICACION_INCOMPLETA",
            "Completa los cuatro pasos para enviar.",
            422,
            {
                "faltan": [n for n, v in (("cedula_frente", frente), ("cedula_reverso", reverso)) if not v]
                + (["selfie"] if biometria and not selfie else [])
            },
        )
    if not biometria:
        selfie = None  # sin autorización no se trata la imagen facial
    escenario = datos.get("escenario")
    motivo_codigo = datos.get("motivo_codigo")
    if obtener_settings().es_produccion and (escenario or motivo_codigo):
        raise ErrorClover(
            "ESCENARIO_SOLO_EN_ENSAYO", "El escenario de la verificación solo existe en el entorno de ensayo.", 422
        )
    guardadas = [None if por_videollamada else fotos.para_guardar(db, usuario, r) for r in (frente, reverso, selfie)]
    motivo: MotivoRechazo | None = None
    if escenario == ResultadoProveedor.RECHAZADA:
        motivo = _motivo(motivo_codigo or MOTIVO_POR_DEFECTO)
    if por_videollamada:
        nombre_proveedor = "videollamada"
        respuesta = proveedores.RespuestaProveedor(
            ResultadoProveedor.REVISION_MANUAL, f"VID-{codigo_alfanumerico(12)}", datos={"modalidad": "videollamada"}
        )
    else:
        prov = proveedores.proveedor_identidad()
        nombre_proveedor = prov.nombre
        respuesta = prov.verificar(
            proveedores.SolicitudVerificacion(
                cedula_frente_ref=frente,
                cedula_reverso_ref=reverso,
                selfie_ref=selfie,
                biometria_autorizada=biometria,
                escenario=escenario,
                motivo_codigo=motivo.codigo if motivo else None,
                documento=perfil.documento_numero,
                fotos=comparar.juntar(db, usuario, frente, reverso, selfie) if prov.pide_fotos else None,
            )
        )
    ahora = reloj.ahora()
    v = VerificacionIdentidad(
        rifador_id=perfil.usuario_id,
        proveedor=nombre_proveedor,
        referencia_proveedor=respuesta.referencia,
        biometria_autorizada=biometria,
        resultado=respuesta.resultado,
        estado=EstadoVerificacion.EN_REVISION_MANUAL,
        enviada_en=ahora,
        respuesta_estimada_en=_respuesta_estimada(db, ahora, videollamada=not biometria),
        cedula_frente_ref=guardadas[0],
        cedula_reverso_ref=guardadas[1],
        selfie_ref=guardadas[2],
    )
    db.add(v)
    db.flush()
    repetida = caras_repetidas.anotar(db, v, perfil.documento_numero, respuesta.patron)
    if repetida:
        respuesta.datos["rostro_repetido"] = repetida
    # La revisión automática aprueba lo que está todo claro. Decir que no, aunque el proveedor la rechace, siempre lo
    # hace una persona: lo que sugirió el proveedor queda en las razones que ve el panel.
    hacia = EstadoVerificacion.EN_REVISION_MANUAL
    if obtener_interfaz("revision_automatica").identidad(db, v, perfil, respuesta):
        hacia = EstadoVerificacion.APROBADA
        v.estado, v.resuelta_en, v.respuesta_estimada_en = hacia, ahora, None
    elif not biometria:
        videollamadas.abrir(db, v, usuario)
    MAQUINA_VERIFICACION.validar(perfil.estado_verificacion, hacia)
    desde = perfil.estado_verificacion
    perfil.estado_verificacion = hacia
    if hacia == EstadoVerificacion.APROBADA:
        perfil.verificado_en = ahora
    auditoria.registrar(
        db,
        f"verificacion.{hacia}",
        "verificacion_identidad",
        v.id,
        usuario,
        {
            "rifador_id": str(perfil.usuario_id),
            "desde": desde,
            "hacia": str(hacia),
            "proveedor": nombre_proveedor,
            "resultado_proveedor": str(respuesta.resultado),
            "biometria_autorizada": biometria,
            "motivo_codigo": respuesta.motivo_codigo,  # lo que sugirió el proveedor; no es una decisión
        },
    )
    if hacia == EstadoVerificacion.APROBADA:
        _registrar_ante_operador(db, perfil, usuario)
        eventos.publicar(
            db,
            "identidad.decidida",
            {
                "verificacion_id": str(v.id),
                "rifador_id": str(v.rifador_id),
                "estado": str(hacia),
                "motivo_codigo": None,
                "actor_id": None,  # la aprobó el sistema
            },
        )
    db.commit()
    return _estado_r4(db, perfil, usuario, v)


def estado_verificacion(db: Session, usuario: Usuario) -> dict[str, Any]:
    perfil = perfil_de(db, usuario.id)
    return _estado_r4(db, perfil, usuario, _ultima_verificacion(db, perfil.usuario_id))


def _estado_r4(db: Session, perfil: PerfilRifador, usuario: Usuario, v: VerificacionIdentidad | None) -> dict[str, Any]:
    juridica = perfil.tipo_persona == TipoPersona.JURIDICA
    estado = EstadoVerificacion(perfil.estado_verificacion)
    base: dict[str, Any] = {
        "estado": str(estado),
        "estado_visible": ESTADO_VERIFICACION_VISIBLE[estado],
        "modalidad": None,
        "linea_tiempo": [],
        "motivo": None,
        "respuesta_estimada": None,
        "bloque_titulo": None,
        "bloque": [],
        "boton": None,
        "enlace": None,
        "pie": None,
        "puede_reintentar": False,
        "videollamada": videollamadas.de_verificacion(db, v) if v else None,
        "intento": _intentos(db, perfil.usuario_id),
        "enviada_en": _bog(v.enviada_en) if v else None,
        "resuelta_en": _bog(v.resuelta_en) if v else None,
    }
    if v is None or estado == EstadoVerificacion.SIN_ENVIAR:
        base["titulo"] = "Verifica al representante legal" if juridica else "Verifica tu identidad"
        base["cuerpo"] = (
            f"{perfil.representante_nombre}, como representante legal de {_frase(perfil.nombre_titular)} "
            "Lo haces una sola vez."
            if juridica
            else "Lo haces una sola vez. Tarda unos 3 minutos."
        )
        base["boton"] = "Enviar"
        return base

    base["modalidad"] = (
        "videollamada"
        if not v.biometria_autorizada
        else ("revision_manual" if v.resultado == ResultadoProveedor.REVISION_MANUAL else "automatica")
    )
    enviada = {"hito": "Enviada", "estado": "hecho", "fecha": _bog(v.enviada_en), "texto": _fecha_hora(v.enviada_en)}

    if estado == EstadoVerificacion.EN_REVISION_MANUAL:
        videollamada = not v.biometria_autorizada
        contacto = usuario.correo or usuario.celular_confirmado or "tu correo"
        base["titulo"] = "Estamos revisando tus datos"
        base["cuerpo"] = (
            f"Elegiste verificarte por videollamada. Te escribimos a {contacto} para agendarla."
            if videollamada and not base["videollamada"]["agendada_para"]
            else f"Tu videollamada es el {_fecha_hora(base['videollamada']['agendada_para'])}. Ten a mano tu cédula."
            if videollamada
            else "Una persona de nuestro equipo está mirando tus fotos. Pasa cuando la revisión automática "
            "no alcanza a confirmar algo, no significa que haya un problema."
        )
        limite = v.respuesta_estimada_en or _respuesta_estimada(db, v.enviada_en, videollamada)
        dias_videollamada = catalogo.parametros(db).verificacion_videollamada_dias_habiles
        base["respuesta_estimada"] = {
            "etiqueta": "RESPUESTA A MÁS TARDAR",
            "en": _bog(limite),
            "texto": _fecha_hora(limite),
            "pie": (
                f"Hasta {dias_videollamada} días hábiles."
                if videollamada
                else "Normalmente es en menos de 1 día hábil. Te avisamos por correo y aquí."
            ),
        }
        base["linea_tiempo"] = [
            enviada,
            {
                "hito": "En revisión manual",
                "estado": "actual",
                "fecha": _bog(v.enviada_en),
                "texto": f"Desde {_fecha_hora(v.enviada_en)}",
            },
            {"hito": "Respuesta", "estado": "pendiente", "fecha": None, "texto": "Pendiente"},
        ]
        base["bloque_titulo"] = "Mientras tanto"
        base["bloque"] = [
            "Puedes registrar tu cuenta bancaria y preparar tu primera rifa como borrador.",
            "Para enviar una rifa a revisión necesitas la verificación aprobada.",
        ]
        base["boton"] = "Continuar"
        base["enlace"] = "Ir al inicio"
        return base

    resuelta = v.resuelta_en or v.enviada_en
    revisada = {"hito": "Revisada", "estado": "hecho", "fecha": _bog(resuelta), "texto": _fecha_hora(resuelta)}
    final = {
        "hito": ESTADO_VERIFICACION_VISIBLE[estado],
        "estado": "hecho",
        "fecha": _bog(resuelta),
        "texto": _fecha_hora(resuelta),
    }
    base["linea_tiempo"] = [enviada, revisada, final]

    if estado == EstadoVerificacion.APROBADA:
        base["titulo"] = "Identidad verificada"
        base["cuerpo"] = (
            f"{perfil.representante_nombre} quedó verificado como representante legal de "
            f"{_frase(perfil.nombre_titular)}"
            if juridica
            else "Ya eres un rifador verificado."
        )
        base["bloque_titulo"] = "Qué sigue"
        base["bloque"] = [
            "Registra la cuenta donde te enviamos el dinero.",
            "Tu perfil muestra la insignia de rifador verificado. La pone Clover; no se edita.",
        ]
        base["boton"] = "Continuar"
        return base

    # Rechazada
    m = motivo_r4(v.motivo_codigo)
    como = m.como_corregir if m else tuple((v.como_corregir or "").splitlines())
    permite = nuevo_intento_permitido(db, [v]).get(v.id, True)
    base["titulo"] = "Falta corregir una foto"
    base["cuerpo"] = "Lo demás quedó bien. Solo tienes que repetir lo que te indicamos."
    base["motivo"] = {
        "codigo": v.motivo_codigo or "",
        "texto": v.motivo or (m.texto if m else ""),
        "como_corregir": list(como),
        "boton": m.boton if m else "Hablar con soporte",
        "paso": m.paso if m else "soporte",
    }
    base["bloque_titulo"] = "Cómo corregirlo"
    base["bloque"] = list(como)
    base["boton"] = base["motivo"]["boton"]
    base["enlace"] = "¿Crees que es un error? Escríbenos"
    base["pie"] = "Puedes corregir y reenviar las veces que necesites."
    base["puede_reintentar"] = True
    if not permite:
        base["titulo"] = "No pudimos verificar tu identidad"
        base["cuerpo"] = "Revisamos tus datos y no podemos verificarte con esta cédula."
        base["bloque_titulo"] = "Qué puedes hacer"
        base["pie"] = None
        base["puede_reintentar"] = False
    return base


# ---- R5 · Cuenta bancaria ------------------------------------------------------------------------


def cuenta_activa(db: Session, rifador_id: uuid.UUID) -> CuentaBancaria | None:
    return db.scalar(
        select(CuentaBancaria)
        .where(CuentaBancaria.rifador_id == rifador_id, CuentaBancaria.activa.is_(True))
        .order_by(CuentaBancaria.creada_en.desc())
        .limit(1)
    )


@dataclass(frozen=True)
class _CuentaValida:
    banco: str
    tipo: str
    ultimos4: str
    huella_numero: str
    numero: str = field(repr=False)  # completo: de aquí solo va a la bóveda
    certificacion: str
    lectura: list[dict[str, Any]] | None = None

    @property
    def ligado_a(self) -> str:
        """Lo que autoriza el código: este banco, este tipo y este número, no otros."""
        return huella_con_secreto(f"{self.huella_numero}:{self.tipo}", obtener_settings().secreto_app)


def bancos(db: Session) -> list[str]:
    """La lista para elegir el banco, por orden alfabético. La cambia el equipo desde los parámetros."""
    return sorted(catalogo.parametro(db, "cuenta_bancos", []), key=_comparable)


def _validar_cuenta(db: Session, usuario: Usuario, perfil: PerfilRifador, datos: dict[str, Any]) -> _CuentaValida:
    juridica = perfil.tipo_persona == TipoPersona.JURIDICA
    banco = re.sub(r"\s+", " ", datos.get("banco") or "").strip()
    if not banco:
        raise _error_campo("BANCO_REQUERIDO", "Elige el banco.", "banco")
    tipo = datos.get("tipo")
    if tipo not in (TipoCuenta.AHORROS, TipoCuenta.CORRIENTE):
        raise _error_campo("TIPO_CUENTA_REQUERIDO", "Elige si es de ahorros o corriente.", "tipo")
    numero = re.sub(r"[\s-]", "", datos.get("numero") or "")
    minimo, maximo = CUENTA_CIFRAS
    if not numero.isdigit() or not minimo <= len(numero) <= maximo:
        raise _error_campo("NUMERO_CUENTA_INVALIDO", "Escribe el número de cuenta completo.", "numero")
    confirmacion = re.sub(r"[\s-]", "", datos.get("numero_confirmacion") or "")
    if confirmacion != numero:
        raise _error_campo(
            "NUMEROS_NO_COINCIDEN", "Los números de cuenta no coinciden. Revísalos.", "numero_confirmacion"
        )
    certificacion = (datos.get("certificacion_ref") or "").strip()
    if not certificacion:
        raise _error_campo("CERTIFICACION_REQUERIDA", "Sube la certificación bancaria.", "certificacion_ref")
    archivos.validar_referencia(db, certificacion, usuario.id, {PropositoArchivo.CERTIFICACION_BANCARIA})
    ultimos4 = numero[-4:]
    lectura = lecturas.revisar_certificacion(db, usuario, perfil, certificacion, banco, str(tipo), numero)
    if lectura is not None:
        return _CuentaValida(
            banco, str(tipo), ultimos4, huella_de_cuenta(banco, numero), numero, certificacion, lectura
        )
    # Con el lector simulado, lo que «dice» el papel lo manda la prueba.
    titular_leido = (datos.get("titular_certificacion") or "").strip()
    if titular_leido and _comparable(titular_leido) != _comparable(perfil.nombre_titular):
        if juridica:
            titulo = f"La cuenta no está a nombre de {_frase(perfil.nombre_titular)}"
            cuerpo = (
                f"La certificación dice que el titular es {titular_leido}. Por seguridad, solo "
                "desembolsamos a cuentas del titular verificado. Sube la certificación de una cuenta "
                "de la empresa."
            )
        else:
            titulo = "La cuenta no está a tu nombre."
            cuerpo = "La certificación dice que el titular es otra persona. Solo desembolsamos a cuentas a tu nombre."
        raise ErrorClover(
            "TITULAR_NO_COINCIDE",
            f"{titulo} {cuerpo}",
            422,
            {"campo": "certificacion_ref", "titulo": titulo, "cuerpo": cuerpo, "boton": "Subir otra certificación"},
        )
    ultimos_leidos = (datos.get("numero_certificacion_ultimos4") or "").strip()
    if ultimos_leidos and ultimos_leidos != ultimos4:
        raise _error_campo(
            "NUMERO_NO_COINCIDE_CERTIFICACION",
            f"El número de la certificación termina en {ultimos_leidos} y el que escribiste termina en "
            f"{ultimos4}. Revisa los dos.",
            "numero",
        )
    return _CuentaValida(banco, str(tipo), ultimos4, huella_de_cuenta(banco, numero), numero, certificacion)


def pedir_codigo_cuenta(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    """R5: revisa toda la cuenta y, si está bien, manda el código que la autoriza. Todavía no guarda nada."""
    nueva = _validar_cuenta(db, usuario, perfil_de(db, usuario.id), datos)
    perfil = perfil_de(db, usuario.id, bloquear=True)
    salida = confirmaciones.enviar(
        db,
        usuario,
        Proposito.CUENTA_BANCARIA,
        nueva.ligado_a,
        "Código para tu cuenta bancaria",
        lambda codigo, minutos: (
            f"Tu código para recibir tus pagos en la cuenta terminada en {nueva.ultimos4} es {codigo}. Vence en "
            f"{minutos} minutos. No lo compartas con nadie. Si no lo pediste tú, escríbenos ya."
        ),
        datos.get("canal"),
    )
    auditoria.registrar(
        db, "rifador.codigo_cuenta_enviado", "rifador", perfil.usuario_id, usuario, {"canal": salida["canal"]}
    )
    db.commit()
    return {**salida, "cuenta": enmascarar(nueva.ultimos4)}


def guardar_cuenta(db: Session, usuario: Usuario, datos: dict[str, Any]) -> CuentaBancaria:
    """R5: registra (o reemplaza) la cuenta donde se desembolsa, con el código que la autorizó. Aquí quedan los
    últimos 4 dígitos; el número completo va cifrado a la bóveda."""
    nueva = _validar_cuenta(db, usuario, perfil_de(db, usuario.id), datos)
    # Desde aquí con la fila del perfil: dos cambios a la vez entran en orden y el segundo encuentra el código gastado.
    # Leer la certificación va antes, porque toma unos segundos y cierra la transacción.
    perfil = perfil_de(db, usuario.id, bloquear=True)
    if not (datos.get("codigo") or "").strip():
        raise _error_campo("CODIGO_REQUERIDO", "Escribe el código que te enviamos.", "codigo")
    usado = confirmaciones.verificar(db, usuario, Proposito.CUENTA_BANCARIA, nueva.ligado_a, datos["codigo"])
    ahora = reloj.ahora()
    anterior = cuenta_activa(db, perfil.usuario_id)
    db.execute(
        update(CuentaBancaria)
        .where(CuentaBancaria.rifador_id == perfil.usuario_id, CuentaBancaria.activa.is_(True))
        .values(activa=False)
    )
    cuenta = CuentaBancaria(
        rifador_id=perfil.usuario_id,
        banco=nueva.banco,
        tipo=nueva.tipo,
        ultimos4=nueva.ultimos4,
        boveda_ref=boveda.guardar(db, perfil.usuario_id, nueva.numero),
        huella_numero=nueva.huella_numero,
        titular=perfil.nombre_titular,
        certificacion_ref=nueva.certificacion,
        certificacion_lectura=nueva.lectura,
        # Supuesto: en ensayo queda confirmada; en producción la confirma una persona (máx. 1 día hábil).
        confirmada=not obtener_settings().es_produccion,
        activa=True,
        creada_en=ahora,
    )
    if cuenta.confirmada:
        # Si solo renovó la certificación de la misma cuenta, no vuelve a esperar.
        misma = anterior is not None and anterior.huella_numero == cuenta.huella_numero and anterior.tipo == cuenta.tipo
        cuenta.verificada_en = (anterior.verificada_en if anterior and misma else None) or ahora
    db.add(cuenta)
    perfil.banco_recordar_en = None
    db.flush()
    auditoria.registrar(
        db,
        "rifador.cuenta_bancaria_registrada",
        "cuenta_bancaria",
        cuenta.id,
        usuario,
        {
            "rifador_id": str(perfil.usuario_id),
            "banco": nueva.banco,
            "tipo": nueva.tipo,
            "ultimos4": nueva.ultimos4,
            "confirmada": cuenta.confirmada,
            "codigo_por": usado.canal,
            "reemplaza": str(anterior.id) if anterior else None,
        },
    )
    # El aviso sale por el medio que NO recibió el código: quien tenga uno solo no cambia la cuenta en silencio.
    al_celular = usado.canal == Canal.CORREO and usuario.celular_confirmado_en and obtener_settings().ingreso_celular
    obtener_interfaz("avisos").avisar(
        db,
        perfil.usuario_id,
        "seguridad",
        "Cambiaste tu cuenta bancaria" if anterior else "Registraste tu cuenta bancaria",
        "Ahí te llegan los pagos de tus rifas. Si no lo hiciste tú, escríbenos ya.",
        app="rifadores",
        correo_a=usuario.celular if al_celular else None,
        enlace=("mi_banco", {}),
    )
    db.commit()
    db.refresh(cuenta)
    return cuenta


def pagos_automaticos_desde(db: Session, cuenta: CuentaBancaria) -> datetime | None:
    """Una cuenta nueva espera unos días antes de recibir pagos automáticos. None: falta que la confirmemos."""
    if not cuenta.confirmada:
        return None
    dias = int(catalogo.parametro(db, "pago_solo_dias_cuenta", 7))
    return (cuenta.verificada_en or cuenta.creada_en) + timedelta(days=dias)


def _texto_espera(desde: datetime | None) -> str | None:
    if desde is None or desde <= reloj.ahora():
        return None
    dia = desde.astimezone(reloj.ZONA_NEGOCIO).date()
    return (
        f"Por seguridad, los pagos automáticos a esta cuenta empiezan el {_fecha(dia)}. Antes, los aprueba una persona."
    )


def mismo_nombre(uno: str, otro: str) -> bool:
    return _comparable(uno) == _comparable(otro)


def motivo_cuenta(cuenta: CuentaBancaria) -> str:
    """Por qué se devolvió, en una frase: el motivo de la lista y lo que escribió quien la revisó."""
    partes = [p.strip().rstrip(".") for p in (cuenta.motivo_texto, cuenta.detalle_devolucion) if p and p.strip()]
    return ". ".join(partes) + "."


def cuenta_publica(
    db: Session, cuenta: CuentaBancaria, perfil: PerfilRifador, mensaje: str | None = None
) -> dict[str, Any]:
    from app.modulos.dinero_entrega.desembolsos import pago_devuelto_de  # import circular

    desde = pagos_automaticos_desde(db, cuenta)
    estado, devuelta_en = cuenta.estado, cuenta.devuelta_en
    motivo = motivo_cuenta(cuenta) if cuenta.devuelta_en else None
    if estado == "confirmada" and (devuelto := pago_devuelto_de(db, cuenta)):
        # La revisamos bien, pero el banco devolvió un pago: hasta que la corrija, no le podemos pagar.
        estado, (motivo, devuelta_en) = "devuelta", devuelto
    return {
        "id": cuenta.id,
        "banco": cuenta.banco,
        "tipo": cuenta.tipo,
        "tipo_visible": TIPO_CUENTA_VISIBLE[TipoCuenta(cuenta.tipo)],
        "numero": enmascarar(cuenta.ultimos4),
        "ultimos4": cuenta.ultimos4,
        "titular": cuenta.titular,
        "nit_visible": nit_visible(perfil.nit),
        "certificacion_ref": cuenta.certificacion_ref,
        "confirmada": cuenta.confirmada,
        "estado": estado,
        "estado_visible": ESTADO_CUENTA_VISIBLE[estado],
        "devuelta_en": _bog(devuelta_en),
        "motivo_devolucion": motivo,
        "creada_en": _bog(cuenta.creada_en),
        "verificada_en": _bog(cuenta.verificada_en),
        "pagos_automaticos_desde": _bog(desde),
        "espera_texto": _texto_espera(desde),
        "mensaje": mensaje,
    }


def mensaje_cuenta_guardada(cuenta: CuentaBancaria) -> str:
    if cuenta.confirmada:
        return "Cuenta guardada."
    return "Cuenta guardada. La confirmamos en máximo 1 día hábil."


# ---- R6 · Inicio ---------------------------------------------------------------------------------

_SUFIJOS_SOCIEDAD = re.compile(
    r"[\s,]+(s\.?\s?a\.?\s?s\.?|s\.?\s?a\.?|ltda\.?|s\.?\s?en\s?c\.?(\s?s\.?)?|e\.?\s?u\.?)$", re.IGNORECASE
)
ESTADOS_ACTIVOS = (
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
    EstadoRifa.AUTORIZADA,
    EstadoRifa.RADICADA,
    EstadoRifa.APROBADA,
    EstadoRifa.EN_REVISION,
    EstadoRifa.DEVUELTA,
)
ESTADOS_CON_NUMEROS = (
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
)


def nombre_corto(perfil: PerfilRifador) -> str:
    """«Motos del Valle S.A.S.» → «Motos del Valle»; persona natural → primer nombre."""
    if perfil.tipo_persona == TipoPersona.JURIDICA:
        return _SUFIJOS_SOCIEDAD.sub("", perfil.nombre_titular).strip() or perfil.nombre_titular
    return perfil.nombre_titular.split()[0]


def _cupo(db: Session, rifador_id: uuid.UUID) -> dict[str, Any]:
    c = ciclo.cupo_mes(db, rifador_id)
    mes = _MESES[int(c.mes[5:7]) - 1]
    if c.restantes > 0:
        texto = f"Te queda 1 rifa en {mes}" if c.restantes == 1 else f"Te quedan {c.restantes} rifas en {mes}"
    else:
        texto = f"Ya creaste {c.usadas} rifas en {mes}. Podrás crear otra desde el {_fecha(c.proximo_mes_desde)}."
    return {
        "mes": c.mes,
        "usadas": c.usadas,
        "maximo": c.maximo,
        "restantes": c.restantes,
        "indicador": f"{min(c.usadas, c.maximo)} de {c.maximo}",
        "texto": texto,
        "pie": "Cuentan por el mes en que envías la rifa a revisión.",
        "accion": "Crear rifa" if c.restantes > 0 else "Preparar un borrador",
        "puede_enviar": c.restantes > 0,
        "proximo_mes_desde": _fecha(c.proximo_mes_desde),
    }


@en_su_moneda
def _tarjeta_rifa(
    rifa: Rifa,
    loterias: dict[str, str],
    hoy: date,
    recaudos: dict[uuid.UUID, tuple[int, int]],
    conteos: dict[uuid.UUID, numeros.Conteos],
    db: Session,
) -> dict[str, Any]:
    tarjeta: dict[str, Any] = {
        "codigo": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "estado": rifa.estado,
        "estado_visible": garantias.estado_visible(rifa),
        "nivel_garantias": garantias.nivel_de(db, rifa),
        "sorteo_en": _bog(rifa.fecha_sorteo),
        "sorteo_texto": f"Sorteo {_fecha_hora(rifa.fecha_sorteo)}" if rifa.fecha_sorteo else None,
        "loteria": loterias.get(rifa.loteria_codigo or ""),
        "loteria_texto": None,
        "faltan_dias": None,
        "con_ventas": False,
        "emitidos": rifa.cantidad_boletos,
        "vendidos": None,
        "reservados": None,
        "disponibles": None,
        "porcentaje": None,
        "avance_texto": None,
        "recaudo": None,
        "recaudo_texto": None,
        "numero_autorizacion": rifa.numero_autorizacion,
        "enviada_texto": (
            f"Enviada a revisión el {_fecha(rifa.enviada_en.astimezone(reloj.ZONA_NEGOCIO).date())}"
            if rifa.enviada_en and rifa.estado in (EstadoRifa.EN_REVISION, EstadoRifa.APROBADA, EstadoRifa.DEVUELTA)
            else None
        ),
    }
    if rifa.fecha_sorteo is not None:
        faltan = (rifa.fecha_sorteo.astimezone(reloj.ZONA_NEGOCIO).date() - hoy).days
        if faltan >= 0:
            tarjeta["faltan_dias"] = faltan
            if faltan == 0:
                cuando = "Hoy es el sorteo"
            elif faltan == 1:
                cuando = "Falta 1 día"
            else:
                cuando = f"Faltan {_miles(faltan)} días"
            tarjeta["loteria_texto"] = f"{tarjeta['loteria']} · {cuando}" if tarjeta["loteria"] else cuando
    if rifa.estado in ESTADOS_CON_NUMEROS and rifa.cantidad_boletos:
        # Solo lectura: no vence reservas aquí (lo hace el trabajo en segundo plano).
        c = conteos[rifa.id]
        recaudo = recaudos.get(rifa.id, (0, 0))[1]
        tarjeta.update(
            con_ventas=True,
            emitidos=c.emitidos,
            vendidos=c.vendidos,
            reservados=c.reservados,
            disponibles=c.disponibles,
            porcentaje=c.porcentaje_vendido,
            avance_texto=f"{_miles(c.vendidos)} de {_miles(c.emitidos)} boletos · {c.porcentaje_vendido} %",
            recaudo=recaudo,
            recaudo_texto=formato_pesos(recaudo),
        )
    return tarjeta


def inicio(db: Session, usuario: Usuario) -> dict[str, Any]:
    """R6: saludo, insignia, ventas de hoy, cupo del mes, rifas activas y tareas pendientes."""
    perfil = perfil_de(db, usuario.id)
    ahora_b = reloj.ahora_bogota()
    hoy = ahora_b.date()
    nombre = nombre_corto(perfil)
    moneda = internacional.moneda_de(db, perfil.usuario_id)

    rifas = list(
        db.scalars(
            select(Rifa)
            .where(Rifa.rifador_id == perfil.usuario_id)
            .order_by(Rifa.fecha_sorteo.asc().nulls_last(), Rifa.creada_en)
        )
    )
    activas = [r for r in rifas if r.estado in ESTADOS_ACTIVOS]
    activas.sort(key=lambda r: ESTADOS_ACTIVOS.index(EstadoRifa(r.estado)))
    en_venta = [r for r in activas if r.estado == EstadoRifa.EN_VENTA]
    con_numeros = [r.id for r in activas if r.estado in ESTADOS_CON_NUMEROS]
    loterias = {lot.codigo: lot.nombre for lot in db.scalars(select(Loteria))}
    recaudos = numeros.ventas(db, con_numeros)

    ventas_hoy = None
    if en_venta:
        medianoche = reloj.en_bogota(hoy, time.min)
        hoy_por_rifa = numeros.ventas(db, [r.id for r in en_venta], desde=medianoche)
        boletos = sum(n for n, _ in hoy_por_rifa.values())
        recaudo = sum(t for _, t in hoy_por_rifa.values())
        ventas_hoy = {
            "etiqueta": "VENTAS DE HOY",
            "boletos": boletos,
            "boletos_texto": _plural(boletos, "boleto", "boletos"),
            "recaudo": recaudo,
            "recaudo_texto": formato_pesos(recaudo, moneda),
            "pie": "En todas tus rifas en venta." if boletos else "Hoy aún no hay ventas. Compartir tu rifa ayuda.",
        }

    aviso = None
    ultima = _ultima_verificacion(db, perfil.usuario_id)
    if perfil.estado_verificacion == EstadoVerificacion.EN_REVISION_MANUAL and ultima is not None:
        limite = ultima.respuesta_estimada_en or _respuesta_estimada(
            db, ultima.enviada_en, not ultima.biometria_autorizada
        )
        aviso = {
            "codigo": "verificacion_en_revision",
            "texto": (
                "Estamos revisando tu identidad. Respuesta a más tardar el "
                f"{_fecha(limite.astimezone(reloj.ZONA_NEGOCIO).date())}. Puedes preparar tu rifa como borrador."
            ),
            "enlace": "Ver estado",
            "pantalla": "R4",
        }
    elif perfil.estado_verificacion == EstadoVerificacion.RECHAZADA:
        aviso = {
            "codigo": "verificacion_rechazada",
            "texto": "Falta corregir una foto de tu verificación.",
            "enlace": "Corregir",
            "pantalla": "R4",
        }

    tareas: list[dict[str, Any]] = []
    if perfil.estado_verificacion == EstadoVerificacion.SIN_ENVIAR:
        tareas.append({"codigo": "verificacion_pendiente", "texto": "Termina tu verificación", "pantalla": "R3"})
    elif perfil.estado_verificacion == EstadoVerificacion.RECHAZADA:
        tareas.append(
            {"codigo": "verificacion_rechazada", "texto": "Corrige tu verificación de identidad", "pantalla": "R4"}
        )
    if cuenta_activa(db, perfil.usuario_id) is None:
        tareas.append({"codigo": "cuenta_bancaria", "texto": "Registra tu cuenta bancaria", "pantalla": "R5"})
    for r in rifas:
        nombre_rifa = f"«{r.nombre_premio}»" if r.nombre_premio else r.codigo
        if r.estado == EstadoRifa.DEVUELTA:
            tareas.append(
                {
                    "codigo": "rifa_con_observaciones",
                    "texto": f"Tu rifa {nombre_rifa} tiene observaciones. Corrígela y reenvíala.",
                    "pantalla": "R13",
                    "rifa": r.codigo,
                }
            )
        elif r.estado == EstadoRifa.APROBADA and garantias.es_verificada(r):
            tareas.append(
                {
                    "codigo": "rifa_por_publicar",
                    "texto": f"El equipo de Clover aprobó tu rifa {nombre_rifa}. Publícala para empezar a vender.",
                    "pantalla": "R13",
                    "rifa": r.codigo,
                }
            )
        elif r.estado == EstadoRifa.AUTORIZADA:
            tareas.append(
                {
                    "codigo": "rifa_por_publicar",
                    "texto": f"Tu rifa {nombre_rifa} está autorizada. Publícala para empezar a vender.",
                    "pantalla": "R13",
                    "rifa": r.codigo,
                }
            )
        elif r.estado == EstadoRifa.BORRADOR:
            tareas.append(
                {
                    "codigo": "borrador",
                    "texto": f"Termina tu borrador {nombre_rifa}" if r.nombre_premio else "Termina tu rifa en borrador",
                    "pantalla": "R7",
                    "rifa": r.codigo,
                }
            )

    conteos = boletos_servicio.conteos_de_rifas(db, [r for r in activas if r.id in con_numeros and r.cantidad_boletos])
    tarjetas = [_tarjeta_rifa(r, loterias, hoy, recaudos, conteos, db) for r in activas]
    return {
        "moneda": moneda,
        "saludo": f"Hola, {nombre}",
        "nombre": nombre,
        "fecha_texto": f"{_DIAS[hoy.weekday()]} {_fecha(hoy)}",
        "insignia": {"verificado": perfil.verificado, "texto": "Rifador verificado" if perfil.verificado else None},
        "aviso": aviso,
        "ventas_hoy": ventas_hoy,
        "cupo": _cupo(db, perfil.usuario_id),
        "rifas_activas": tarjetas,
        "rifas_activas_total": len(tarjetas),
        "vacio": (
            None
            if tarjetas
            else {
                "titulo": "Aún no tienes rifas",
                "cuerpo": "Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. "
                "La revisamos contigo antes de publicarla.",
            }
        ),
        "tareas": tareas,
        "tareas_total": len(tareas),
        # Contadores de R6/R22. null = el módulo de mensajes o de preguntas aún no existe (proveedor sustituto).
        "mensajes_sin_leer": obtener_interfaz("mensajeria").sin_leer(db, usuario),
        "preguntas_sin_responder": obtener_interfaz("preguntas").pendientes_rifador(db, perfil.usuario_id),
    }


# ---- A3 · Cola de verificaciones del panel -------------------------------------------------------


# Riesgo de A3 derivado del resultado del proveedor (supuesto: el panel lo deriva igual; BRECHAS §0.8).
RIESGO_PROVEEDOR = {
    ResultadoProveedor.RECHAZADA: "alto",
    ResultadoProveedor.REVISION_MANUAL: "medio",
    ResultadoProveedor.APROBADA: "bajo",
}


def _fila_panel(
    v: VerificacionIdentidad,
    perfil: PerfilRifador,
    usuario: Usuario | None,
    permite: dict[uuid.UUID, bool] | None = None,
) -> dict[str, Any]:
    estado = EstadoVerificacion(v.estado)
    return {
        "id": v.id,
        "rifador_id": v.rifador_id,
        "usuario_codigo": usuario.codigo if usuario else None,
        "nombre_titular": perfil.nombre_titular,
        "representante_nombre": perfil.representante_nombre,
        "tipo_persona": perfil.tipo_persona,
        "tipo_persona_visible": TIPO_PERSONA_VISIBLE[TipoPersona(perfil.tipo_persona)],
        "documento": f"C.C. {enmascarar(perfil.documento_numero)}",
        "ciudad": perfil.ciudad,
        "enviada_en": _bog(v.enviada_en),
        "vence_en": _bog(v.respuesta_estimada_en),
        "resultado_proveedor": v.resultado,
        "resultado_proveedor_visible": RESULTADO_PROVEEDOR_VISIBLE[ResultadoProveedor(v.resultado)],
        "modalidad": "videollamada"
        if not v.biometria_autorizada
        else "revision_manual"
        if v.resultado == ResultadoProveedor.REVISION_MANUAL
        else "automatica",
        "biometria_autorizada": v.biometria_autorizada,
        "estado": v.estado,
        "estado_visible": ESTADO_VERIFICACION_VISIBLE[estado],
        "motivo_codigo": v.motivo_codigo,
        "motivo": v.motivo,
        "resuelta_en": _bog(v.resuelta_en),
        "riesgo": RIESGO_PROVEEDOR.get(ResultadoProveedor(v.resultado)),
        "permitir_nuevo_intento": (permite or {}).get(v.id) if estado == EstadoVerificacion.RECHAZADA else None,
    }


def cola_verificaciones(
    db: Session,
    actor: Usuario,
    pag: Paginacion,
    estado: str | None = EstadoVerificacion.EN_REVISION_MANUAL,
) -> Pagina[dict[str, Any]]:
    """A3: verificaciones por estado (por defecto, las que esperan revisión manual), las más viejas primero."""
    filtro = [VerificacionIdentidad.estado == estado] if estado else []
    total = db.scalar(select(func.count()).select_from(VerificacionIdentidad).where(*filtro)) or 0
    q = (
        select(VerificacionIdentidad, PerfilRifador, Usuario)
        .join(PerfilRifador, PerfilRifador.usuario_id == VerificacionIdentidad.rifador_id)
        .join(Usuario, Usuario.id == PerfilRifador.usuario_id)
        .where(*filtro)
        .order_by(VerificacionIdentidad.enviada_en.asc(), VerificacionIdentidad.id)
        .offset(pag.desde)
        .limit(pag.por_pagina)
    )
    resultado = db.execute(q).all()
    permite = nuevo_intento_permitido(db, [v for v, _, _ in resultado])
    revisiones = obtener_interfaz("revision_automatica").de_varios(
        db, "identidad", [str(v.id) for v, _, _ in resultado]
    )
    a_cargo = asignaciones.responsables(db, "perfil", [str(v.id) for v, _, _ in resultado])
    filas = [
        {
            **_fila_panel(v, p, u, permite),
            "revision_automatica": revisiones.get(str(v.id)),
            "responsable": a_cargo.get(str(v.id)),
        }
        for v, p, u in resultado
    ]
    auditoria.registrar(
        db,
        "panel.verificaciones_consultadas",
        "verificacion_identidad",
        None,
        actor,
        {"estado": estado, "pagina": pag.pagina, "resultados": len(filas), "total": total},
    )
    db.commit()
    return pag.armar(filas, total)


def _verificacion(db: Session, verificacion_id: uuid.UUID) -> VerificacionIdentidad:
    v = db.get(VerificacionIdentidad, verificacion_id)
    if v is None:
        raise NoEncontrado("No encontramos esa verificación.", "VERIFICACION_NO_ENCONTRADA")
    return v


def detalle_verificacion(db: Session, lector: Usuario, verificacion_id: uuid.UUID) -> dict[str, Any]:
    """A3: la fila de la cola más lo que ayuda a decidir. El documento sale enmascarado, como en la cola."""
    from app.modulos.jugadores.modelos import DatosJugador

    v = _verificacion(db, verificacion_id)
    perfil, usuario = perfil_de(db, v.rifador_id), db.get(Usuario, v.rifador_id)
    suyas = (
        select(func.count()).select_from(VerificacionIdentidad).where(VerificacionIdentidad.rifador_id == v.rifador_id)
    )
    compras, boletos, valor = db.execute(
        select(
            func.count(func.distinct(Boleto.pago_id)), func.count(), func.coalesce(func.sum(Boleto.precio_pagado), 0)
        ).where(Boleto.titular_id == v.rifador_id, Boleto.estado != EstadoBoleto.ANULADO)
    ).one()
    salida = {
        **_fila_panel(v, perfil, usuario, nuevo_intento_permitido(db, [v])),
        "revision_automatica": obtener_interfaz("revision_automatica").de(db, "identidad", str(v.id)),
        "responsable": asignaciones.responsables(db, "perfil", [str(v.id)]).get(str(v.id)),
        "nacimiento": db.scalar(select(DatosJugador.fecha_nacimiento).where(DatosJugador.usuario_id == v.rifador_id)),
        "intento": db.scalar(suyas.where(VerificacionIdentidad.enviada_en <= v.enviada_en)) or 1,
        "intentos": db.scalar(suyas) or 1,
        "compras": {"cantidad": compras, "boletos": boletos, "valor": int(valor)},
        "reportes": obtener_interfaz("sanciones").reportes_de(db, v.rifador_id),
        "puedes_ver_documento": v.rifador_id != lector.id and permisos.puede(db, lector, PERMISO_DOCUMENTO),
        "certificado_url": f"/archivos/{certificado}/contenido"
        if (certificado := perfil.certificado_camara_ref or "").startswith(archivos.PREFIJO_REFERENCIA)
        else None,
        "certificado_lectura": perfil.certificado_lectura,
        "imagenes": fotos.para_revisar(db, lector, {v.rifador_id}, v, v.fotos_borradas_en),
        "repetidas": repetidas.de(db, lector, v),
    }
    auditoria.registrar(db, "panel.verificacion_consultada", "verificacion_identidad", str(v.id), lector, {})
    db.commit()
    return salida


PERMISO_DOCUMENTO = "perfiles.ver_documento"


def ver_documento(
    db: Session, actor: Usuario, verificacion_id: uuid.UUID, motivo_codigo: str | None, motivo_detalle: str | None
) -> dict[str, Any]:
    """El único lugar que da el número completo. Pide motivo y deja en la bitácora quién lo vio y por qué, sin el
    número. El registro se guarda antes de responder: si no se puede registrar, no se muestra."""
    motivo = catalogo_motivos.validar(db, "ver_documento", motivo_codigo, motivo_detalle)
    v = _verificacion(db, verificacion_id)
    if v.rifador_id == actor.id:
        raise SinPermiso("Esta verificación es tuya: la atiende otra persona del equipo.")
    perfil = perfil_de(db, v.rifador_id)
    numero, visto = perfil.documento_numero, reloj.ahora()
    auditoria.registrar(
        db,
        "panel.documento_consultado",
        "verificacion_identidad",
        str(v.id),
        actor,
        {"motivo_codigo": motivo.codigo, "motivo": (motivo_detalle or "").strip(), "terminado_en": numero[-4:]},
    )
    db.commit()
    return {"tipo": "C.C.", "numero": numero, "terminado_en": numero[-4:], "visto_en": _bog(visto)}


def pasar_verificacion(
    db: Session,
    actor: Usuario,
    verificacion_id: uuid.UUID,
    responsable: str | None,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
) -> dict[str, Any]:
    v = _verificacion(db, verificacion_id)
    if v.estado != EstadoVerificacion.EN_REVISION_MANUAL:
        raise Conflicto("CASO_YA_RESUELTO", "Esta verificación ya se decidió.")
    return asignaciones.pasar(
        db, actor, "perfil", str(v.id), responsable, motivo_codigo, motivo_detalle, interesado=v.rifador_id
    )


def _avisar_rifador(db: Session, usuario: Usuario | None, asunto: str, cuerpo: str) -> None:
    if usuario is not None:
        obtener_interfaz("avisos").avisar(db, usuario.id, "identidad", asunto, cuerpo, enlace=("mi_identidad", {}))


def _exigir_con_que_comparar(db: Session, v: VerificacionIdentidad) -> None:
    """No se aprueba a ciegas: están las tres fotos o hay una videollamada agendada."""
    faltan = fotos.faltantes(db, v)
    if not faltan or videollamadas.agendada(db, v.id):
        return
    raise ErrorClover(
        "VERIFICACION_SIN_FOTOS",
        "No se puede aprobar sin la foto de la cédula y la selfie. Si pidió videollamada, agéndala primero. Si no, "
        "recházala para que las envíe.",
        422,
        {"faltan": faltan},
    )


def decidir_verificacion(
    db: Session,
    admin: Usuario,
    verificacion_id: uuid.UUID,
    decision: str,
    motivo_codigo: str | None = None,
    motivo: str | None = None,
    *,
    motivo_detalle: str | None = None,
    permitir_nuevo_intento: bool | None = None,
    nota: str | None = None,
    confirma_revision: bool | None = None,
    personas_distintas: bool | None = None,
) -> dict[str, Any]:
    """A3: aprobar o rechazar una verificación en revisión manual.

    Rechazar: motivo de la lista `rechazo_perfil` + detalle (mínimo de la lista). Con uno de los 5 códigos de
    la primera ronda y sin `motivo_detalle`, se acepta como antes (nota en `motivo`). Aprobar: tiene que haber fotos
    o videollamada agendada (y que ya sea la hora), y la casilla `confirma_revision`; cuando el proveedor no aprobó
    solo, además una nota de al menos MINIMO_NOTA_APROBACION."""
    v = db.get(VerificacionIdentidad, verificacion_id, with_for_update=True)
    if v is None:
        raise NoEncontrado("No encontramos esa verificación.", "VERIFICACION_NO_ENCONTRADA")
    if v.rifador_id == admin.id:
        raise SinPermiso("No puedes decidir tu propia verificación. Pásala a otra persona del equipo.")
    perfil = perfil_de(db, v.rifador_id, bloquear=True)
    hacia = EstadoVerificacion.APROBADA if decision == "aprobar" else EstadoVerificacion.RECHAZADA
    if not MAQUINA_VERIFICACION.puede(v.estado, hacia):
        quien = db.get(Usuario, v.resuelta_por) if v.resuelta_por else None
        raise YaDecidido(MAQUINA_VERIFICACION.entidad, v.estado, hacia, quien.nombre_publico if quien else None)
    MAQUINA_VERIFICACION.validar(perfil.estado_verificacion, hacia)
    nota_interna = (motivo or "").strip() or None
    m: MotivoRechazo | None = None
    permite: bool | None = None
    if hacia == EstadoVerificacion.RECHAZADA:
        codigo = (motivo_codigo or "").strip()
        if codigo in MOTIVOS_RECHAZO and motivo_detalle is None:
            # Primera ronda: código del catálogo de R4 y nota libre en `motivo`.
            m = _motivo(codigo)
            if not nota_interna:
                raise _error_campo(
                    "MOTIVO_REQUERIDO", "Cuéntanos qué viste: el motivo es obligatorio para rechazar.", "motivo"
                )
        else:
            detalle = motivo_detalle if motivo_detalle is not None else motivo
            elegido = catalogo_motivos.validar(db, LISTA_RECHAZO_PERFIL, codigo, detalle)
            m = motivo_r4(elegido.codigo, elegido.texto)
            if m is None:  # código nuevo en la lista que R4 aún no conoce: texto de la lista, ir a soporte
                texto = elegido.texto if elegido.texto.endswith(".") else f"{elegido.texto}."
                m = MotivoRechazo(elegido.codigo, texto, SIN_TEXTO_R4["otro"][0], "Hablar con soporte", "soporte")
            nota_interna = (detalle or "").strip()
        if m.codigo in SIN_NUEVO_INTENTO:
            if permitir_nuevo_intento is True:
                raise ErrorClover(
                    "NUEVO_INTENTO_NO_PERMITIDO",
                    "Con este motivo no se puede permitir un nuevo intento.",
                    422,
                    {"campo": "permitir_nuevo_intento", "motivo_codigo": m.codigo},
                )
            permite = False
        else:
            permite = permitir_nuevo_intento is not False
    else:
        _exigir_con_que_comparar(db, v)
        videollamadas.exigir_que_empezo(db, v.id)
        if not confirma_revision:
            raise ErrorClover(
                "CONFIRMACION_REQUERIDA",
                "Marca la casilla: revisé la cédula y la selfie, y confirmo que son de la misma persona.",
                422,
                {"campo": "confirma_revision"},
            )
        if v.resultado != ResultadoProveedor.APROBADA:
            # El proveedor no aprobó solo: la persona explica por qué aprueba.
            texto = (nota if nota is not None else motivo or "").strip()
            if len(texto) < MINIMO_NOTA_APROBACION:
                raise ErrorClover(
                    "MOTIVO_REQUERIDO",
                    f"Explica por qué apruebas con al menos {MINIMO_NOTA_APROBACION} caracteres.",
                    422,
                    {"campo": "nota", "minimo": MINIMO_NOTA_APROBACION},
                )
            nota_interna = texto
    parecidas: list[uuid.UUID] = []
    if hacia == EstadoVerificacion.APROBADA:
        if perfil.tipo_persona == TipoPersona.NATURAL and previa.cedula_ocupada(
            db, perfil.documento_numero, salvo=perfil.usuario_id
        ):
            raise Conflicto(
                "CEDULA_YA_VERIFICADA",
                "Esta cédula ya está verificada en otra cuenta. Rechaza esta. Si la otra no es de esa persona, "
                "bloquéala primero.",
            )
        explicacion = nota if nota is not None else motivo
        parecidas = repetidas.misma_cara(db, v.rifador_id)
        if parecidas and not (personas_distintas and len((explicacion or "").strip()) >= MINIMO_NOTA_APROBACION):
            raise ErrorClover(
                "IDENTIDAD_REPETIDA",
                "Su cara se parece a la de otra cuenta. Compara las fotos: si son dos personas, márcalo y explica por "
                f"qué con al menos {MINIMO_NOTA_APROBACION} caracteres. Si es la misma, recházala.",
                422,
                {"campo": "nota" if personas_distintas else "personas_distintas", "cuentas": len(parecidas)},
            )
        obtener_interfaz("revision_automatica").exigir_para_aprobar(db, "identidad", str(v.id), admin, explicacion)
        nota_interna = nota_interna or (explicacion or "").strip() or None
    ahora = reloj.ahora()
    desde = v.estado
    v.estado = hacia
    v.resuelta_en = ahora
    v.resuelta_por = admin.id
    if m is not None:
        v.motivo_codigo = m.codigo
        v.motivo = m.texto
        v.como_corregir = "\n".join(m.como_corregir)
    perfil.estado_verificacion = hacia
    for otra in parecidas:
        repetidas.son_distintas(db, admin, v.id, v.rifador_id, otra)
    if hacia == EstadoVerificacion.APROBADA:
        perfil.verificado_en = ahora
    auditoria.registrar(
        db,
        f"verificacion.{hacia}",
        "verificacion_identidad",
        v.id,
        admin,
        {
            "rifador_id": str(v.rifador_id),
            "desde": desde,
            "hacia": str(hacia),
            "decision": decision,
            "motivo_codigo": m.codigo if m else None,
            "nota": nota_interna,  # nota interna del panel; el rifador ve el texto del catálogo
            "permitir_nuevo_intento": permite,
            "confirma_revision": confirma_revision,
            **({"personas_distintas": [str(i) for i in parecidas]} if parecidas else {}),
            "panel": "A3",
        },
    )
    eventos.publicar(
        db,
        "identidad.decidida",
        {
            "verificacion_id": str(v.id),
            "rifador_id": str(v.rifador_id),
            "estado": str(hacia),
            "motivo_codigo": m.codigo if m else None,
            "actor_id": str(admin.id),
        },
    )
    videollamadas.al_decidir(db, v, admin)
    usuario_rifador = db.get(Usuario, v.rifador_id)
    if hacia == EstadoVerificacion.APROBADA:
        _registrar_ante_operador(db, perfil, admin)
        _avisar_rifador(
            db,
            usuario_rifador,
            "Identidad verificada",
            "Ya puedes registrar tu cuenta bancaria y crear tu primera rifa.",
        )
    elif not permite:
        _avisar_rifador(
            db, usuario_rifador, "Tu verificación no fue aprobada", "Abre Clover para ver por qué y qué puedes hacer."
        )
    else:
        _avisar_rifador(
            db, usuario_rifador, "Falta corregir una foto", "Abre Clover para ver qué repetir. Lo demás quedó bien."
        )
    db.commit()
    mensaje = (
        "Perfil aprobado. Queda en la bitácora."
        if hacia == EstadoVerificacion.APROBADA
        else "Perfil rechazado. Queda en la bitácora."
    )
    return {
        "mensaje": mensaje,
        "verificacion": _fila_panel(v, perfil, usuario_rifador, {v.id: permite} if permite is not None else None),
    }
