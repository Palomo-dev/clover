"""Sellador real con OpenTimestamps (fase 1), con la biblioteca oficial `opentimestamps` (python-opentimestamps).

Lo que sale del sistema es SOLO una huella de 32 bytes por lote: SHA-256(raíz del lote ‖ nonce de 16 bytes), igual que
hace el cliente oficial (`otsclient/cmds.py`, `stamp_command`: agrega un nonce aleatorio y envía la punta). Ningún dato
de personas, ni cifrado.

- `enviar`: envía la punta a los calendarios públicos (`ots_calendarios`) y exige `ots_minimo_calendarios` respuestas.
  Devuelve el `.ots` pendiente (`DetachedTimestampFile` cuyo digest es la raíz del lote).
- `completar`: como `ots upgrade`, pide a cada calendario de las atestaciones pendientes (`get_timestamp`) y, si llega
  una `BitcoinBlockHeaderAttestation`, devuelve la altura del bloque. Un calendario que aún no tiene el bloque responde
  con la misma atestación pendiente; un 404 llega como `CommitmentNotFoundError`.
- `ots_boleto`: arma el `.ots` de UN boleto: su huella, el camino de Merkle hasta la raíz expresado como operaciones
  OpenTimestamps (prepend/append/sha256) y el sello del lote. Así `ots verify boleto.json.ots` funciona sin Clover.

La fecha del bloque no se consulta: verificarla exige un nodo de Bitcoin o un explorador, que no están autorizados en
esta fase. Se guarda la altura y la hora en que Clover la vio.

Biblioteca: `opentimestamps>=0.5,<0.6` (pedida en INTEGRAR.md). Se importa solo si este adaptador está encendido.
"""

import os
from collections.abc import Callable, Iterator
from typing import Any
from urllib.parse import urlparse

from app.modulos.transparencia.adaptadores import ErrorAdaptador
from app.modulos.transparencia.adaptadores.sello_simulado import Completado, Envio

AGENTE = "python-opentimestamps"  # el de la biblioteca: no identifica a nadie


def _biblioteca() -> Any:
    try:
        import opentimestamps.calendar as calendario
        import opentimestamps.core.notary as notario
        import opentimestamps.core.op as op
        import opentimestamps.core.serialize as serial
        import opentimestamps.core.timestamp as ts
    except ImportError as exc:  # pragma: no cover - depende del entorno
        raise ErrorAdaptador(
            "Falta la biblioteca oficial «opentimestamps» (python-opentimestamps). Está pedida en INTEGRAR.md."
        ) from exc

    class Lib:
        RemoteCalendar = calendario.RemoteCalendar
        CommitmentNotFoundError = calendario.CommitmentNotFoundError
        Timestamp = ts.Timestamp
        DetachedTimestampFile = ts.DetachedTimestampFile
        OpSHA256 = op.OpSHA256
        OpAppend = op.OpAppend
        OpPrepend = op.OpPrepend
        PendingAttestation = notario.PendingAttestation
        BitcoinBlockHeaderAttestation = notario.BitcoinBlockHeaderAttestation
        BytesSerializationContext = serial.BytesSerializationContext
        BytesDeserializationContext = serial.BytesDeserializationContext

    return Lib


def _serializar(lib: Any, detached: Any) -> bytes:
    ctx = lib.BytesSerializationContext()
    detached.serialize(ctx)
    return ctx.getbytes()


def _deserializar(lib: Any, ots: bytes) -> Any:
    return lib.DetachedTimestampFile.deserialize(lib.BytesDeserializationContext(ots))


def _sellos_con_atestaciones(stamp: Any) -> Iterator[Any]:
    if stamp.attestations:
        yield stamp
    for hijo in stamp.ops.values():
        yield from _sellos_con_atestaciones(hijo)


def _altura(lib: Any, timestamp: Any) -> int | None:
    alturas = [a.height for _msg, a in timestamp.all_attestations() if isinstance(a, lib.BitcoinBlockHeaderAttestation)]
    return min(alturas) if alturas else None


def _host(url: str) -> str:
    return (urlparse(url).hostname or "").lower()


def _dominio(url: str) -> str:
    """Dominio registrable aproximado (dos últimas etiquetas). En la prueba real del 01/12/2026 el calendario
    configurado `ots.btc.catallaxy.com` devolvió su atestación pendiente con `btc.calendar.catallaxy.com`: se
    permite el mismo dominio, nunca uno distinto."""
    partes = _host(url).split(".")
    return ".".join(partes[-2:]) if len(partes) >= 2 else _host(url)


class SelladorOpenTimestamps:
    nombre = "opentimestamps"
    cadena = "bitcoin"
    cadena_texto = "Bitcoin, con OpenTimestamps"
    es_real = True

    def __init__(self, fabrica_calendario: Callable[[str], Any] | None = None) -> None:
        # Las pruebas pasan una fábrica de calendarios dobles: nunca la red.
        self._fabrica = fabrica_calendario
        self.enviados: list[bytes] = []  # lo que salió (para la prueba de «solo una huella»)

    def reiniciar(self) -> None:
        self.enviados.clear()

    def comprobar(self) -> None:
        """Al arrancar en producción: que la biblioteca esté y cargue. No toca la red."""
        _biblioteca()

    def _calendario(self, lib: Any, url: str) -> Any:
        return self._fabrica(url) if self._fabrica else lib.RemoteCalendar(url, user_agent=AGENTE)

    def enviar(self, raiz: bytes, ajustes: dict[str, Any]) -> Envio:
        if len(raiz) != 32:
            raise ValueError("Solo se sella una raíz SHA-256 de 32 bytes")
        lib = _biblioteca()
        urls: list[str] = list(ajustes["ots_calendarios"])
        minimo = int(ajustes.get("ots_minimo_calendarios", 2))
        espera = float(ajustes.get("ots_segundos_espera", 15))
        sello = lib.Timestamp(raiz)
        punta = sello.ops.add(lib.OpAppend(os.urandom(16))).ops.add(lib.OpSHA256())
        respuestas: list[dict[str, Any]] = []
        for url in urls:
            try:
                self.enviados.append(punta.msg)
                punta.merge(self._calendario(lib, url).submit(punta.msg, timeout=espera))
                respuestas.append({"url": url, "respondio": True})
            except Exception as exc:
                respuestas.append({"url": url, "respondio": False, "error": f"{type(exc).__name__}: {exc}"[:240]})
        ok = sum(1 for r in respuestas if r["respondio"])
        if ok < minimo:
            raise ErrorAdaptador(f"Respondieron {ok} de {len(urls)} calendarios de OpenTimestamps (mínimo {minimo})")
        ots = _serializar(lib, lib.DetachedTimestampFile(lib.OpSHA256(), sello))
        return Envio(id_anchor=punta.msg.hex(), ots=ots, calendarios=respuestas)

    def completar(self, id_anchor: str, ots: bytes | None, enviado_en: Any, ajustes: dict[str, Any]) -> Completado:
        if not ots:
            raise ErrorAdaptador("El lote no tiene prueba .ots guardada")
        lib = _biblioteca()
        detached = _deserializar(lib, ots)
        permitidos = {_dominio(u) for u in ajustes["ots_calendarios"]}
        espera = float(ajustes.get("ots_segundos_espera", 15))
        if _altura(lib, detached.timestamp) is None:
            for sello in list(_sellos_con_atestaciones(detached.timestamp)):
                for atestacion in list(sello.attestations):
                    if not isinstance(atestacion, lib.PendingAttestation):
                        continue
                    if not atestacion.uri.startswith("https://") or _dominio(atestacion.uri) not in permitidos:
                        continue  # solo los calendarios configurados
                    try:
                        mejor = self._calendario(lib, atestacion.uri).get_timestamp(sello.msg, timeout=espera)
                        sello.merge(mejor)
                    except Exception:  # noqa: S112 - pendiente (404) o sin red: se reintenta en la próxima revisión
                        continue
        nuevo = _serializar(lib, detached)
        return Completado(altura=_altura(lib, detached.timestamp), fecha_bloque=None, ots=nuevo)

    def url_bloque(self, altura: int | None, ajustes: dict[str, Any]) -> str | None:
        if altura is None:
            return None
        return str(ajustes.get("explorador_bitcoin_url", "")).replace("{altura}", str(altura)) or None

    def ots_boleto(self, huella: str, prueba: list[dict[str, str]], ots_lote: bytes | None) -> bytes | None:
        if not ots_lote:
            return None
        lib = _biblioteca()
        lote = _deserializar(lib, ots_lote)
        raiz = lote.timestamp.msg
        sello = lib.Timestamp(bytes.fromhex(huella))
        actual = sello.ops.add(lib.OpPrepend(b"\x00")).ops.add(lib.OpSHA256())  # hoja
        for paso in prueba:
            hermano = bytes.fromhex(paso["hash"])
            if paso["lado"] == "izq":
                actual = actual.ops.add(lib.OpPrepend(b"\x01" + hermano))
            else:
                actual = actual.ops.add(lib.OpAppend(hermano)).ops.add(lib.OpPrepend(b"\x01"))
            actual = actual.ops.add(lib.OpSHA256())
        if actual.msg != raiz:
            raise ErrorAdaptador("La prueba de Merkle del boleto no llega a la raíz del lote")
        actual.merge(lote.timestamp)
        return _serializar(lib, lib.DetachedTimestampFile(lib.OpSHA256(), sello))
