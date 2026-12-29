"""Cliente de correo con Amazon SES (API v2). Mismo contrato que `ClienteResend`.

Se elige con `CLOVER_CORREO_PROVEEDOR=ses`.

- Sin llaves: firma con el rol de la tarea de ECS (`credenciales_aws.py`). El rol solo tiene permiso de enviar.
- Rebotes y quejas: la lista de supresión de la cuenta de SES deja de escribir sola a esas direcciones.
- SES no tiene llave de idempotencia. Si la respuesta se pierde por la red y se reintenta, la persona puede recibir
  dos veces el mismo correo; nunca dos códigos distintos.
- Los errores llevan solo el nombre del error de SES: nunca el destino, el contenido ni la credencial.
"""

from __future__ import annotations

import hashlib
import json
import re
import time
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from app.modulos.acceso.notificador_correo import ErrorEnvio, Transporte, espera_reintento, transporte_urllib
from app.modulos.archivos.almacen_s3 import FirmadorV4
from app.modulos.archivos.credenciales_aws import Credenciales, CredencialesNoDisponibles

RUTA = "/v2/email/outbound-emails"
# Etiquetas de SES: solo letras, números, guion y guion bajo.
_NO_ETIQUETA = re.compile(r"[^A-Za-z0-9_-]")


def _texto(valor: str) -> dict[str, str]:
    return {"Data": valor, "Charset": "UTF-8"}


def _nombre_error(cabeceras: dict[str, str]) -> str:
    """`x-amzn-errortype: MessageRejected:http://…` → `MessageRejected`. Solo letras: nada que venga del correo."""
    return re.sub(r"[^A-Za-z]", "", cabeceras.get("x-amzn-errortype", "").split(":")[0])[:60]


class ClienteSES:
    def __init__(
        self,
        credenciales: Credenciales,
        region: str,
        conjunto: str = "",
        transporte: Transporte = transporte_urllib,
        esperar: Callable[[float], None] = time.sleep,
        timeout: float = 10.0,
        intentos: int = 3,
        ahora: Callable[[], datetime] | None = None,
    ) -> None:
        if not re.fullmatch(r"[a-z]{2}(-[a-z]+)+-\d", region):
            raise ErrorEnvio("región de SES no válida (CLOVER_SES_REGION)")
        self._credenciales = credenciales
        self._region = region
        self._conjunto = conjunto
        self._url = f"https://email.{region}.amazonaws.com{RUTA}"
        self._transporte = transporte
        self._esperar = esperar
        self._timeout = timeout
        self._ahora = ahora or (lambda: datetime.now(UTC))
        self.intentos = max(1, intentos)

    def __repr__(self) -> str:
        return f"ClienteSES(region={self._region!r})"

    def _cabeceras(self, cuerpo: bytes) -> dict[str, str]:
        c = self._credenciales.obtener()
        firmador = FirmadorV4(c.llave_id, c.secreto, self._region, servicio="ses", token=c.token)
        return firmador.firmar_cabeceras(
            "POST",
            self._url,
            {"content-type": "application/json"},
            hashlib.sha256(cuerpo).hexdigest(),
            self._ahora(),
        )

    def enviar(
        self,
        remitente: str,
        para: str,
        asunto: str,
        texto: str,
        html_: str,
        idempotencia: str | None = None,  # SES no la admite; se acepta para tener el mismo contrato
        responder_a: str | None = None,
        etiquetas: dict[str, str] | None = None,
    ) -> tuple[str, int]:
        """Devuelve (id de SES, intentos usados). Lanza ErrorEnvio si no sale."""
        partes = {"Text": _texto(texto)}
        if html_:
            partes["Html"] = _texto(html_)
        carga: dict[str, Any] = {
            "FromEmailAddress": remitente,
            "Destination": {"ToAddresses": [para]},
            "Content": {"Simple": {"Subject": _texto(asunto), "Body": partes}},
        }
        if responder_a:
            carga["ReplyToAddresses"] = [responder_a]
        if etiquetas:
            carga["EmailTags"] = [
                {"Name": _NO_ETIQUETA.sub("_", k), "Value": _NO_ETIQUETA.sub("_", v)} for k, v in etiquetas.items()
            ]
        if self._conjunto:
            carga["ConfigurationSetName"] = self._conjunto
        cuerpo = json.dumps(carga).encode("utf-8")
        ultimo: ErrorEnvio | None = None
        for intento in range(1, self.intentos + 1):
            r = None
            try:
                # Se firma en cada intento: la firma lleva la hora y la credencial puede haberse renovado.
                r = self._transporte("POST", self._url, self._cabeceras(cuerpo), cuerpo, self._timeout)
            except CredencialesNoDisponibles:
                ultimo = ErrorEnvio("sin credenciales del rol de la tarea", None, True)
            except Exception as exc:  # red, DNS, TLS, tiempo agotado
                ultimo = ErrorEnvio(f"red: {type(exc).__name__}", None, True)
            else:
                if 200 <= r.estado < 300:
                    try:
                        return str(json.loads(r.cuerpo or b"{}").get("MessageId", "")), intento
                    except ValueError:
                        return "", intento
                reintentable = r.estado == 429 or r.estado >= 500
                ultimo = ErrorEnvio(
                    f"ses respondió {r.estado} {_nombre_error(r.cabeceras)}".strip(), r.estado, reintentable
                )
                if not reintentable:
                    break
            if intento < self.intentos:
                self._esperar(espera_reintento(intento, r))
        assert ultimo is not None
        raise ultimo
