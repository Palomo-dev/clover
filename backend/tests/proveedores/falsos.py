"""Una pasarela inventada que no se parece a la simulada: firma con otra cabecera, habla en centavos y con sus propias
palabras. Sirve para comprobar que Clover no depende de cómo habla ninguna."""

import hashlib
import hmac
import json
from datetime import datetime
from typing import Any, ClassVar

from app.core.externos import Aviso, AvisoIlegible, FirmaInvalida, OrdenRechazada
from app.modulos.pagos import pasarela as p

LLAVE = b"llave-de-la-pasarela-inventada"
_TIPOS = {
    "charge.paid": ("pago", "aprobado"),
    "charge.declined": ("pago", "rechazado"),
    "refund.ok": ("devolucion", "hecha"),
    "refund.failed": ("devolucion", "fallida"),
    "dispute.opened": ("contracargo", None),
    "dispute.won": ("contracargo_resuelto", "ganado"),
    "dispute.lost": ("contracargo_resuelto", "perdido"),
}


class PasarelaDePrueba:
    nombre = "prueba"
    real = True
    falla: ClassVar[BaseException | None] = None
    cobros: ClassVar[list[p.Cobro]] = []
    devoluciones: ClassVar[list[p.OrdenDevolucion]] = []
    respuestas: ClassVar[list[p.RespuestaContracargo]] = []
    lineas: ClassVar[list[p.LineaReporte]] = []
    estados: ClassVar[dict[str, p.EstadoCobro]] = {}

    @classmethod
    def limpiar(cls) -> None:
        cls.falla = None
        for guardado in (cls.cobros, cls.devoluciones, cls.respuestas, cls.lineas, cls.estados):
            guardado.clear()

    def _fallar(self) -> None:
        if type(self).falla is not None:
            raise type(self).falla

    def exigir_listo(self) -> None:
        return None

    def crear_cobro(self, cobro: p.Cobro) -> p.CobroAbierto:
        self._fallar()
        self.cobros.append(cobro)
        return p.CobroAbierto(f"https://pagos.prueba.test/c/{cobro.referencia}", f"ch_{cobro.referencia}")

    def consultar_pago(self, referencia: str, referencia_pasarela: str | None) -> p.EstadoCobro:
        self._fallar()
        return self.estados.get(referencia, p.EstadoCobro("pendiente"))

    def devolver(self, orden: p.OrdenDevolucion) -> str:
        self._fallar()
        if orden.valor <= 0:
            raise OrdenRechazada("Valor no válido.")
        self.devoluciones.append(orden)
        return f"re_{orden.referencia}"

    def leer_aviso(self, cuerpo: bytes, cabeceras: Any) -> Aviso:
        if not hmac.compare_digest(self.firmar(cuerpo), str(cabeceras.get("x-prueba-signature") or "")):
            raise FirmaInvalida
        try:
            crudo = json.loads(cuerpo)
            evento, objeto = str(crudo["id"]), crudo["data"]
            tipo, resultado = _TIPOS.get(crudo["type"], ("ignorado", None))
        except (ValueError, KeyError, TypeError) as e:
            raise AvisoIlegible from e
        datos: dict[str, Any] = {"resultado": resultado, "motivo": objeto.get("reason")}
        centavos = objeto.get("amount_in_cents")
        datos["monto"] = centavos // 100 if isinstance(centavos, int) and centavos % 100 == 0 else None
        if tipo == "pago":
            datos |= {"referencia": objeto["reference"], "referencia_pasarela": objeto["charge"], "moneda": "COP"}
        elif tipo == "devolucion":
            datos["referencia"] = objeto["reference"]
        elif tipo.startswith("contracargo"):
            datos |= {"referencia_contracargo": objeto["dispute"], "pago_referencia": objeto.get("reference")}
        return Aviso(evento, tipo, datos)

    def leer_reporte(self, db: Any, desde: datetime | None, hasta: datetime) -> list[p.LineaReporte]:
        self._fallar()
        return list(self.lineas)

    def responder_contracargo(self, respuesta: p.RespuestaContracargo) -> str:
        self._fallar()
        self.respuestas.append(respuesta)
        return f"ev_{respuesta.referencia_contracargo}"

    @staticmethod
    def firmar(cuerpo: bytes) -> str:
        return hmac.new(LLAVE, cuerpo, hashlib.sha256).hexdigest()

    @classmethod
    def aviso(cls, evento: str, tipo: str, **datos: Any) -> tuple[bytes, dict[str, str]]:
        cuerpo = json.dumps({"id": evento, "type": tipo, "data": datos}).encode()
        return cuerpo, {"X-Prueba-Signature": cls.firmar(cuerpo)}
