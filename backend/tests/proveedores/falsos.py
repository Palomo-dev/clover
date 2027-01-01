"""Una pasarela inventada que no se parece a la simulada: firma con otra cabecera, habla en centavos y con sus propias
palabras. Sirve para comprobar que Clover no depende de cómo habla ninguna."""

import hashlib
import hmac
import json
from datetime import datetime
from typing import Any, ClassVar
from urllib.parse import parse_qsl, urlencode

from app.core.externos import Aviso, AvisoIlegible, FirmaInvalida, OrdenRechazada
from app.modulos.dinero_entrega import proveedores as b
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
    medios: ClassVar[frozenset[str] | None] = None
    llave: ClassVar[bytes] = LLAVE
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

    def formulario(self, medio: str, pagador: p.Pagador) -> p.Formulario | None:
        return None

    def cobrar(self, cobro: p.Cobro, datos: p.DatosDeCobro, pagador: p.Pagador) -> p.EstadoCobro:
        raise OrdenRechazada("Solo cobra en su página.")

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

    @classmethod
    def firmar(cls, cuerpo: bytes) -> str:
        return hmac.new(cls.llave, cuerpo, hashlib.sha256).hexdigest()

    @classmethod
    def aviso(cls, evento: str, tipo: str, **datos: Any) -> tuple[bytes, dict[str, str]]:
        cuerpo = json.dumps({"id": evento, "type": tipo, "data": datos}).encode()
        return cuerpo, {"X-Prueba-Signature": cls.firmar(cuerpo)}


class SegundaPasarela(PasarelaDePrueba):
    """Otra más, para cuando hay varias. Numera sus cobros igual que la primera, y no cobra con Nequi."""

    nombre = "segunda"
    medios = frozenset({"pse", "tarjeta"})
    llave = b"llave-de-la-segunda"
    cobros: ClassVar[list[p.Cobro]] = []
    devoluciones: ClassVar[list[p.OrdenDevolucion]] = []
    respuestas: ClassVar[list[p.RespuestaContracargo]] = []
    lineas: ClassVar[list[p.LineaReporte]] = []
    estados: ClassVar[dict[str, p.EstadoCobro]] = {}


class BancoDePrueba:
    """Otro banco que tampoco se parece al simulado: manda formularios, no JSON, y firma con otra cabecera."""

    nombre = "prueba"
    real = True
    falla: ClassVar[BaseException | None] = None
    ordenes: ClassVar[list[b.OrdenTransferencia]] = []
    estados: ClassVar[dict[str, b.EstadoTransferencia]] = {}

    @classmethod
    def limpiar(cls) -> None:
        cls.falla = None
        cls.ordenes.clear()
        cls.estados.clear()

    def _fallar(self) -> None:
        if type(self).falla is not None:
            raise type(self).falla

    def exigir_listo(self) -> None:
        return None

    def transferir(self, orden: b.OrdenTransferencia) -> str:
        self._fallar()
        self.ordenes.append(orden)
        return f"B-{orden.referencia}"

    def consultar_transferencia(self, referencia: str, referencia_banco: str | None) -> b.EstadoTransferencia:
        self._fallar()
        return self.estados.get(referencia, b.EstadoTransferencia("pendiente"))

    def leer_aviso(self, cuerpo: bytes, cabeceras: Any) -> Aviso:
        if not hmac.compare_digest(PasarelaDePrueba.firmar(cuerpo), str(cabeceras.get("x-banco-sello") or "")):
            raise FirmaInvalida
        campos = dict(parse_qsl(cuerpo.decode()))
        if not {"mov", "ref", "codigo"} <= set(campos):
            raise AvisoIlegible
        resultado = {"00": "pagada", "91": "devuelta"}.get(campos["codigo"])
        if resultado is None:
            return Aviso(campos["mov"], "ignorado")
        valor = campos.get("valor", "").removesuffix(".00")
        datos = {"referencia": campos["ref"], "resultado": resultado, "valor": int(valor) if valor.isdigit() else None}
        return Aviso(campos["mov"], "transferencia", {**datos, "motivo": campos.get("causa")})

    @classmethod
    def aviso(cls, evento: str, codigo: str, **datos: Any) -> tuple[bytes, dict[str, str]]:
        cuerpo = urlencode({"mov": evento, "codigo": codigo, **datos}).encode()
        return cuerpo, {"X-Banco-Sello": PasarelaDePrueba.firmar(cuerpo)}


class CanalDePrueba:
    nombre = "prueba"
    real = True
    errores: ClassVar[list[Exception]] = []
    enviados: ClassVar[list[tuple[str, str]]] = []

    def _anotar(self, destino: str, clave: str) -> str:
        if self.errores:
            raise self.errores.pop(0)
        self.enviados.append((destino, clave))
        return f"id-{clave}"


class PushDePrueba(CanalDePrueba):
    def enviar(self, db: Any, token: str, plataforma: str, titulo: str, cuerpo: str, datos: Any, clave: str) -> str:
        return self._anotar(token, clave)


class SmsDePrueba(CanalDePrueba):
    def enviar(self, db: Any, celular: str, texto: str, clave: str) -> str:
        return self._anotar(celular, clave)
