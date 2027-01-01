"""Notificador por correo real (Amazon SES o Resend, por su API HTTP). No cambia `notificador.py`.

Proveedor: `CLOVER_CORREO_PROVEEDOR=ses` (por defecto; en AWS, con el rol de la tarea: `correo_ses.py`) o `resend`.
Resend no sirve para Clover en internet: su política de uso prohíbe los servicios de juegos de azar (24/12/2026).

Se elige con `CLOVER_NOTIFICADOR=correo` (el núcleo lo conecta: ver infra/PEDIDOS.md, pedido N2). Con
`simulado` (o sin la variable) todo sigue igual que hoy: buzón simulado.

Qué hace y qué no:
- Canales `celular` (código por SMS) y `sms` (avisos a quien no tiene correo): salen por el proveedor de `CLOVER_SMS`.
  Sin uno real, el código da `INGRESO_SOLO_CORREO` y el aviso queda en el registro.
- Canal `correo`: pregunta a la **política** registrada (la del módulo `piloto`: invitados, consentimiento, tope
  diario y registro de envíos) si envía, omite o encola. Sin política y con el piloto cerrado
  (`CLOVER_PILOTO_CERRADO=true`, por defecto) se niega a enviar códigos: falla cerrado, nunca abre el registro.
- Los códigos de ingreso salen en la misma petición (con reintentos y espera). Si no salen, la persona ve un
  error y puede pedir otro. Los demás avisos nunca tumban la operación que los causó: se encolan o se registran.
- La llave de Resend solo se lee de `CLOVER_RESEND_API_KEY`; nunca va en mensajes de error ni en registros.
- Sin dependencias nuevas: HTTP con la biblioteca estándar y un transporte inyectable (las pruebas usan dobles).
"""

from __future__ import annotations

import json
import random
import re
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any, Protocol
from uuid import uuid4

import structlog
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover

log = structlog.get_logger("clover.correo")


# ---- configuración (prefijo CLOVER_; no toca app/core/config.py) ----------------------------------------------


class ConfigCorreo(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore")

    notificador: str = "simulado"  # simulado | correo
    correo_proveedor: str = Field(default="ses", pattern="^(resend|ses)$")
    ses_region: str = ""  # p. ej. us-east-1 (solo con «ses»)
    ses_conjunto: str = ""  # conjunto de configuración de SES: métricas de rebotes y quejas (opcional)
    resend_api_key: SecretStr = SecretStr("")
    resend_url: str = "https://api.resend.com"
    # «Clover <hola@tu-dominio>»: el dominio debe estar verificado en el proveedor (registros SPF y DKIM).
    correo_remitente: str = ""
    correo_responder_a: str = ""
    correo_timeout_segundos: float = 10.0
    correo_reintentos: int = 3  # intentos totales por código de ingreso, dentro de la petición
    # Piloto cerrado: solo invitados. Sin la política del módulo `piloto` no sale ningún código.
    piloto_cerrado: bool = True

    @property
    def usa_correo_real(self) -> bool:
        return self.notificador == "correo"

    def faltantes(self) -> list[str]:
        """Variables que faltan para enviar correo real (nombres, nunca valores)."""
        faltan = []
        if self.correo_proveedor == "ses":
            if not self.ses_region:
                faltan.append("CLOVER_SES_REGION")
        elif not self.resend_api_key.get_secret_value():
            faltan.append("CLOVER_RESEND_API_KEY")
        if not re.search(r"<?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?", self.correo_remitente or ""):
            faltan.append("CLOVER_CORREO_REMITENTE")
        return faltan


@lru_cache
def config_correo() -> ConfigCorreo:
    return ConfigCorreo()


# ---- transporte HTTP mínimo (inyectable) ----------------------------------------------------------------------


@dataclass
class Respuesta:
    estado: int
    cuerpo: bytes = b""
    cabeceras: dict[str, str] = field(default_factory=dict)


Transporte = Callable[[str, str, dict[str, str], bytes, float], Respuesta]


def transporte_urllib(metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, timeout: float) -> Respuesta:
    """POST/GET con la biblioteca estándar. Los errores HTTP vuelven como Respuesta, no como excepción."""
    if not url.startswith("https://"):
        raise ValueError("solo https")
    peticion = urllib.request.Request(url, data=cuerpo or None, headers=cabeceras, method=metodo)  # noqa: S310
    try:
        with urllib.request.urlopen(peticion, timeout=timeout) as r:  # noqa: S310 (solo https, validado arriba)
            return Respuesta(r.status, r.read(), {k.lower(): v for k, v in r.headers.items()})
    except urllib.error.HTTPError as e:
        return Respuesta(e.code, e.read() or b"", {k.lower(): v for k, v in (e.headers or {}).items()})


# ---- cliente de Resend -----------------------------------------------------------------------------------------


class ErrorEnvio(Exception):
    """Fallo al enviar. El mensaje nunca lleva la llave, cabeceras ni el cuerpo del correo."""

    def __init__(self, motivo: str, estado: int | None = None, reintentable: bool = False) -> None:
        super().__init__(motivo)
        self.motivo = motivo
        self.estado = estado
        self.reintentable = reintentable


def _limpiar(texto: str, secreto: str) -> str:
    texto = texto.replace(secreto, "***") if secreto else texto
    return re.sub(r"re_[A-Za-z0-9_]{8,}", "re_***", texto)[:200]


def espera_reintento(intento: int, r: Respuesta | None) -> float:
    if r is not None and r.estado == 429:
        try:
            return min(float(r.cabeceras.get("retry-after", "1")), 5.0)
        except ValueError:
            return 1.0
    return min(0.5 * 2 ** (intento - 1), 4.0) + random.uniform(0, 0.25)


class ClienteResend:
    """POST {resend_url}/emails con reintentos y espera exponencial (429, 5xx y fallas de red)."""

    def __init__(
        self,
        api_key: str,
        url: str = "https://api.resend.com",
        transporte: Transporte = transporte_urllib,
        esperar: Callable[[float], None] = time.sleep,
        timeout: float = 10.0,
        intentos: int = 3,
    ) -> None:
        if not api_key:
            raise ErrorEnvio("falta la llave de Resend (CLOVER_RESEND_API_KEY)")
        self._llave = api_key
        self._url = url.rstrip("/") + "/emails"
        self._transporte = transporte
        self._esperar = esperar
        self._timeout = timeout
        self.intentos = max(1, intentos)

    def __repr__(self) -> str:  # nunca muestra la llave
        return f"ClienteResend(url={self._url!r})"

    def enviar(
        self,
        remitente: str,
        para: str,
        asunto: str,
        texto: str,
        html_: str,
        idempotencia: str | None = None,
        responder_a: str | None = None,
        etiquetas: dict[str, str] | None = None,
    ) -> tuple[str, int]:
        """Devuelve (id del proveedor, intentos usados). Lanza ErrorEnvio si no sale."""
        carga: dict[str, Any] = {"from": remitente, "to": [para], "subject": asunto, "text": texto, "html": html_}
        if responder_a:
            carga["reply_to"] = responder_a
        if etiquetas:
            carga["tags"] = [{"name": k, "value": v} for k, v in etiquetas.items()]
        cuerpo = json.dumps(carga).encode("utf-8")
        cabeceras = {
            "Authorization": f"Bearer {self._llave}",
            "Content-Type": "application/json",
            "User-Agent": "clover-backend",
        }
        if idempotencia:
            cabeceras["Idempotency-Key"] = idempotencia[:256]
        ultimo: ErrorEnvio | None = None
        for intento in range(1, self.intentos + 1):
            r: Respuesta | None = None
            try:
                r = self._transporte("POST", self._url, cabeceras, cuerpo, self._timeout)
            except Exception as exc:  # red, DNS, TLS, tiempo agotado
                ultimo = ErrorEnvio(_limpiar(f"red: {type(exc).__name__}", self._llave), None, True)
            else:
                if 200 <= r.estado < 300:
                    try:
                        return str(json.loads(r.cuerpo or b"{}").get("id", "")), intento
                    except ValueError:
                        return "", intento
                reintentable = r.estado == 429 or r.estado >= 500
                ultimo = ErrorEnvio(f"resend respondió {r.estado}", r.estado, reintentable)
                if not reintentable:
                    break
            if intento < self.intentos:
                self._esperar(espera_reintento(intento, r))
        assert ultimo is not None
        raise ultimo


class ClienteCorreo(Protocol):
    """Lo que el notificador y la cola necesitan de un proveedor (`ClienteResend`, `ClienteSES`)."""

    intentos: int

    def enviar(
        self,
        remitente: str,
        para: str,
        asunto: str,
        texto: str,
        html_: str,
        idempotencia: str | None = None,
        responder_a: str | None = None,
        etiquetas: dict[str, str] | None = None,
    ) -> tuple[str, int]: ...


def crear_cliente(c: ConfigCorreo, intentos: int | None = None) -> ClienteCorreo:
    """Cliente del proveedor elegido en `CLOVER_CORREO_PROVEEDOR`."""
    intentos = intentos or c.correo_reintentos
    if c.correo_proveedor == "ses":
        from app.modulos.acceso.correo_ses import ClienteSES
        from app.modulos.archivos.credenciales_aws import credenciales_de_tarea

        return ClienteSES(
            credenciales_de_tarea(),
            c.ses_region,
            c.ses_conjunto,
            timeout=c.correo_timeout_segundos,
            intentos=intentos,
        )
    return ClienteResend(
        c.resend_api_key.get_secret_value(), c.resend_url, timeout=c.correo_timeout_segundos, intentos=intentos
    )


# ---- mensaje, clasificación y forma ------------------------------------------------------------------------------

CODIGO_INGRESO = "codigo_ingreso"
AVISO = "aviso"

_RE_CODIGO = re.compile(r"\b(?:c[oó]digo)\b.*\b\d{6}\b", re.IGNORECASE | re.DOTALL)


def clasificar(asunto: str, cuerpo: str) -> str:
    """`codigo_ingreso` si el mensaje lleva un código de un solo uso (ingreso a apps o al panel), si no `aviso`.

    El núcleo todavía no dice el tipo al llamar (pedido N2 en infra/PEDIDOS.md); mientras tanto se reconoce por
    la forma del texto, que el núcleo fija en acceso/servicio.py y acceso/panel.py.
    """
    return CODIGO_INGRESO if _RE_CODIGO.search(f"{asunto}\n{cuerpo}") else AVISO


@dataclass
class Mensaje:
    canal: str
    destino: str
    asunto: str
    cuerpo: str
    tipo: str = AVISO
    plantilla: str = "generico"
    html: str | None = None
    datos: dict[str, Any] = field(default_factory=dict)


def envolver_html(asunto: str, texto: str, pie: str | None = None) -> str:
    """La forma de todos los correos (`plantilla_correo.py`): marca 2026, nada remoto y el texto escapado."""
    from app.modulos.acceso.plantilla_correo import componer

    codigo = re.search(r"código[^.\d]{0,40}\b(\d{6})\b", texto)
    return componer(asunto, texto, destacado=codigo.group(1) if codigo else None, pie=pie)


# ---- direcciones que rebotan (las cuenta el módulo `avisos`) -------------------------------------------------------

_bloqueos: list[Callable[[Session, str], str | None]] = []


def registrar_bloqueos(consulta: Callable[[Session, str], str | None] | None) -> None:
    """`consulta(db, correo)` → «rebote» (no existe: no se le escribe nada), «queja» (solo códigos) o None."""
    _bloqueos[:] = [consulta] if consulta is not None else []


def bloqueo_de(db: Session, correo: str) -> str | None:
    return _bloqueos[0](db, correo) if _bloqueos else None


# ---- política (la registra el módulo `piloto`) ---------------------------------------------------------------


@dataclass
class Decision:
    accion: str  # enviar | omitir | encolar
    motivo: str = ""


class Politica(Protocol):
    def decidir(self, db: Session, mensaje: Mensaje) -> Decision:
        """Puede lanzar ErrorClover (p. ej. tope diario alcanzado al pedir un código)."""

    def preparar(self, db: Session, mensaje: Mensaje) -> Mensaje:
        """Aplica la plantilla (asunto, texto y HTML)."""

    def encolar(self, db: Session, mensaje: Mensaje) -> None: ...

    def registrar(
        self, db: Session, mensaje: Mensaje, estado: str, motivo: str = "", proveedor_id: str = "", intentos: int = 0
    ) -> None: ...

    def relleno(self) -> None:
        """Espera parecida a un envío real cuando se omite un código (para que el tiempo no delate la lista)."""


_politica: list[Politica] = []


def registrar_politica(politica: Politica | None) -> None:
    _politica.clear()
    if politica is not None:
        _politica.append(politica)


def politica_actual() -> Politica | None:
    return _politica[0] if _politica else None


# ---- notificador -------------------------------------------------------------------------------------------------


class NotificadorCorreo:
    def __init__(self, cliente: ClienteCorreo, config: ConfigCorreo) -> None:
        self.cliente = cliente
        self.config = config

    def enviar(self, db: Session, canal: str, destino: str, asunto: str, cuerpo: str) -> None:
        if canal in ("celular", "sms") and _hay_sms():
            self._por_sms(db, destino, asunto, cuerpo, es_codigo=canal == "celular")
            return
        if canal == "celular":
            raise ErrorClover("INGRESO_SOLO_CORREO", "Por ahora el ingreso es solo con correo.", 422)
        tipo = clasificar(asunto, cuerpo) if canal == "correo" else AVISO
        mensaje = Mensaje(canal=canal, destino=(destino or "").strip().lower(), asunto=asunto, cuerpo=cuerpo, tipo=tipo)
        politica = politica_actual()
        if canal != "correo" or not mensaje.destino:
            log.info("correo_omitido", motivo="sin_canal_de_correo", canal=canal)
            if politica is not None:
                politica.registrar(db, mensaje, "omitido", "sin_canal_de_correo")
            return
        bloqueo = bloqueo_de(db, mensaje.destino)
        if bloqueo == "rebote" and tipo == CODIGO_INGRESO:
            raise ErrorClover("CORREO_REBOTA", "Ese correo nos devuelve los mensajes. Revísalo o usa otro.", 422)
        if bloqueo and tipo != CODIGO_INGRESO:
            if politica is not None:
                politica.registrar(db, mensaje, "omitido", f"bloqueado_{bloqueo}")
            return
        if politica is None:
            if self.config.piloto_cerrado and tipo == CODIGO_INGRESO:
                raise _sin_politica()
            self._enviar_directo(db, mensaje, None)
            return
        decision = politica.decidir(db, mensaje)  # puede lanzar TOPE_DIARIO_CORREOS (igual para todos)
        if decision.accion == "omitir":
            politica.registrar(db, mensaje, "omitido", decision.motivo)
            if tipo == CODIGO_INGRESO:
                politica.relleno()
            return
        if decision.accion == "encolar":
            politica.encolar(db, mensaje)
            return
        self._enviar_directo(db, politica.preparar(db, mensaje), politica)

    def _por_sms(self, db: Session, celular: str, asunto: str, cuerpo: str, es_codigo: bool) -> None:
        """Cada SMS cuesta: a quien no puede recibir no se le manda, y quien lo pidió no se entera de por qué."""
        politica = politica_actual()
        if politica is None:
            if self.config.piloto_cerrado and es_codigo:
                raise _sin_politica()
            _enviar_sms(db, celular, cuerpo, es_codigo)
            return
        ok, motivo = politica.puede_recibir(db, celular, es_codigo)
        if ok:
            _enviar_sms(db, celular, cuerpo, es_codigo)
            return
        tipo = CODIGO_INGRESO if es_codigo else AVISO
        politica.registrar(db, Mensaje("celular", celular, asunto, cuerpo, tipo=tipo), "omitido", motivo)
        if es_codigo:
            politica.relleno()

    def _enviar_directo(self, db: Session, mensaje: Mensaje, politica: Politica | None) -> None:
        html_ = mensaje.html or envolver_html(mensaje.asunto, mensaje.cuerpo)
        try:
            proveedor_id, intentos = self.cliente.enviar(
                self.config.correo_remitente,
                mensaje.destino,
                mensaje.asunto,
                mensaje.cuerpo,
                html_,
                responder_a=self.config.correo_responder_a or None,
                etiquetas={"tipo": mensaje.tipo},
            )
        except ErrorEnvio as e:
            log.warning("correo_no_enviado", tipo=mensaje.tipo, motivo=e.motivo, estado=e.estado)
            if politica is not None:
                politica.registrar(db, mensaje, "fallido", e.motivo, intentos=self.cliente.intentos)
            if mensaje.tipo == CODIGO_INGRESO:
                raise ErrorClover(
                    "CORREO_NO_ENVIADO", "No pudimos enviarte el código. Inténtalo de nuevo en un momento.", 503
                ) from None
            return
        log.info("correo_enviado", tipo=mensaje.tipo, intentos=intentos)
        if politica is not None:
            politica.registrar(db, mensaje, "enviado", proveedor_id=proveedor_id, intentos=intentos)


def _sin_politica() -> ErrorClover:
    log.error("correo_sin_politica_piloto")
    return ErrorClover("PILOTO_NO_CONFIGURADO", "Todavía no podemos enviar códigos. Inténtalo más tarde.", 503)


def _hay_sms() -> bool:
    from app.modulos.avisos import canales

    sms = canales.sms()
    return sms is not None and sms.real and obtener_settings().ingreso_celular


def _enviar_sms(db: Session, celular: str, texto: str, es_codigo: bool) -> None:
    """Con el proveedor de `CLOVER_SMS`. Si un código no sale, la persona lo sabe; un aviso no frena lo que lo causó."""
    from app.modulos.avisos import canales

    try:
        sms = canales.sms()
        if sms is None:
            raise canales.ErrorCanal("sin_proveedor")
        clave = str(uuid4())
        sms.enviar(db, celular, texto, clave)
        confirmar = getattr(sms, "confirmar", None)
        if es_codigo and confirmar is not None:
            confirmar(clave)
    except canales.ErrorCanal as e:
        log.warning("sms_no_enviado", motivo=e.motivo, codigo=es_codigo)
        if es_codigo and not e.reintentable:
            raise ErrorClover(
                "SMS_RECHAZADO",
                "No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo.",
                422,
            ) from None
        if es_codigo:
            raise ErrorClover(
                "SMS_NO_ENVIADO", "No pudimos enviarte el código. Inténtalo de nuevo en un momento.", 503
            ) from None


@lru_cache
def _cliente() -> ClienteCorreo:
    return crear_cliente(config_correo())


def notificador_correo() -> NotificadorCorreo:
    """Lo que el núcleo devuelve en `notificador()` cuando `CLOVER_NOTIFICADOR=correo` (pedido N2)."""
    c = config_correo()
    faltan = c.faltantes()
    if faltan:
        raise ErrorClover("NOTIFICADOR_NO_CONFIGURADO", "Todavía no podemos enviar correos. Inténtalo más tarde.", 503)
    return NotificadorCorreo(_cliente(), c)
