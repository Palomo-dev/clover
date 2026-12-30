"""Una mesa de pruebas por proveedor: cómo se le hace decir cada cosa a su manera. Con ella, `test_comunes.py` le pasa a
todos las mismas pruebas. Al agregar un proveedor a `pagos/pasarela.py: PROVEEDORES`, a `dinero_entrega/proveedores.py:
BANCOS` o a `avisos/canales.py: PUSH` y `SMS`, va aquí su mesa; sin ella la suite falla.

La mesa finge el otro lado (sus servidores), no el adaptador: `se_cae` corta la red, no reemplaza el método."""

import json
from typing import Any

from pydantic import SecretStr

from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos import canales
from app.modulos.avisos.proveedores import ConfigCelular, PushExpo, SmsInfobip, SmsTwilio
from app.modulos.dinero_entrega import proveedores as b
from app.modulos.pagos import pasarela as p
from tests.proveedores.falsos import BancoDePrueba, CanalDePrueba, PasarelaDePrueba, PushDePrueba, SmsDePrueba

Correo = tuple[bytes, dict[str, str]]  # cuerpo y cabeceras, como llegan


def _cortar(monkeypatch: Any, clase: type, *metodos: str) -> None:
    """Los simulados no hablan por red: que no contesten es que falle la llamada."""

    def no_contesta(*_: Any, **__: Any) -> Any:
        raise TimeoutError("no contesta")

    for metodo in metodos:
        monkeypatch.setattr(clase, metodo, no_contesta)


# ---- Pasarelas ----------------------------------------------------------------------------------------------------


class MesaPasarelaSimulada:
    clase = p.PasarelaSimulada

    def limpiar(self) -> None:
        self.clase.estados.clear()

    def aviso(self, evento: str, pago: Any, resultado: str, monto: int | None = None) -> Correo:
        datos = {"referencia": pago.referencia, "resultado": resultado, "monto": monto or pago.monto}
        return self._firmado(evento, datos)

    def aviso_desconocido(self, evento: str, pago: Any) -> Correo:
        return self._firmado(evento, {"tipo": "algo_nuevo", "referencia": pago.referencia, "monto": pago.monto})

    def dice(self, pago: Any, resultado: str) -> None:
        self.clase.estados[pago.referencia] = p.EstadoCobro(resultado, pago.monto, "COP", f"SIM-{pago.referencia}")

    def se_cae(self, monkeypatch: Any) -> None:
        _cortar(monkeypatch, self.clase, "crear_cobro", "consultar_pago", "devolver", "leer_reporte")

    def _firmado(self, evento: str, datos: dict[str, Any]) -> Correo:
        cuerpo, firma = b.aviso_firmado(datos, evento)
        return cuerpo, {"X-Firma-Pasarela": firma}


class MesaPasarelaDePrueba:
    clase = PasarelaDePrueba

    def limpiar(self) -> None:
        self.clase.limpiar()

    def aviso(self, evento: str, pago: Any, resultado: str, monto: int | None = None) -> Correo:
        tipo = {"aprobado": "charge.paid", "rechazado": "charge.declined"}[resultado]
        return self._cobro(evento, tipo, pago, monto or pago.monto)

    def aviso_desconocido(self, evento: str, pago: Any) -> Correo:
        return self._cobro(evento, "charge.something_new", pago, pago.monto)

    def dice(self, pago: Any, resultado: str) -> None:
        self.clase.estados[pago.referencia] = p.EstadoCobro(resultado, pago.monto, "COP", f"ch_{pago.referencia}")

    def se_cae(self, monkeypatch: Any) -> None:
        monkeypatch.setattr(self.clase, "falla", TimeoutError("no contesta"))

    def _cobro(self, evento: str, tipo: str, pago: Any, monto: int) -> Correo:
        return self.clase.aviso(
            evento, tipo, reference=pago.referencia, charge=f"ch_{pago.referencia}", amount_in_cents=monto * 100
        )


# ---- Bancos -------------------------------------------------------------------------------------------------------


class MesaBancoSimulado:
    clase = b.BancoSimulado

    def limpiar(self) -> None:
        self.clase.estados.clear()

    def aviso(self, evento: str, referencia: str, resultado: str, valor: int | None = None) -> Correo:
        datos = {"tipo": "transferencia", "referencia": referencia, "resultado": resultado, "valor": valor}
        cuerpo, firma = b.aviso_firmado(datos, evento)
        return cuerpo, {"X-Firma": firma}

    def aviso_desconocido(self, evento: str, referencia: str, valor: int) -> Correo:
        return self.aviso(evento, referencia, "en_estudio", valor)

    def dice(self, referencia: str, resultado: str, valor: int) -> None:
        self.clase.estados[referencia] = b.EstadoTransferencia(resultado, valor)

    def se_cae(self, monkeypatch: Any) -> None:
        _cortar(monkeypatch, self.clase, "transferir", "consultar_transferencia")


class MesaBancoDePrueba:
    clase = BancoDePrueba

    def limpiar(self) -> None:
        self.clase.limpiar()

    def aviso(self, evento: str, referencia: str, resultado: str, valor: int | None = None) -> Correo:
        return self._movimiento(evento, {"pagada": "00", "devuelta": "91"}[resultado], referencia, valor)

    def aviso_desconocido(self, evento: str, referencia: str, valor: int) -> Correo:
        return self._movimiento(evento, "77", referencia, valor)

    def dice(self, referencia: str, resultado: str, valor: int) -> None:
        self.clase.estados[referencia] = b.EstadoTransferencia(resultado, valor)

    def se_cae(self, monkeypatch: Any) -> None:
        monkeypatch.setattr(self.clase, "falla", TimeoutError("no contesta"))

    def _movimiento(self, evento: str, codigo: str, referencia: str, valor: int | None) -> Correo:
        return self.clase.aviso(evento, codigo, ref=referencia, **({"valor": valor} if valor is not None else {}))


# ---- Notificaciones y SMS -----------------------------------------------------------------------------------------


class MesaCanal:
    """Solo para los que de verdad mandan: los simulados no pueden fallar."""

    def __init__(self, clase: type[CanalDePrueba]) -> None:
        self.clase = clase

    def limpiar(self) -> None:
        self.clase.errores.clear()
        self.clase.enviados.clear()

    def falla_una_vez(self, error: Exception) -> None:
        self.clase.errores.append(error)

    def ya_no_existe(self) -> None:
        self.clase.errores.append(canales.ErrorCanal("no_registrado", destino_invalido=True))

    @property
    def enviados(self) -> list[tuple[str, str]]:  # (destino, clave del envío)
        return self.clase.enviados


class MesaPorInternet:
    """Los que hablan por internet: se finge lo que contesta su servidor, y corre el conector de verdad."""

    def __init__(self, clase: type) -> None:
        self.enviados: list[tuple[str, str]] = []
        self.pedidos: list[tuple[str, dict[str, str], bytes]] = []
        self.fallas: list[Exception | Respuesta] = []
        mesa = self
        config = ConfigCelular(
            _env_file=None,
            twilio_cuenta="AC1",
            twilio_llave="SK1",
            twilio_secreto=SecretStr("secreto-de-prueba"),
            twilio_remitente="+15550001111",
            infobip_url="abc.api.infobip.com",
            infobip_llave=SecretStr("llave-de-prueba"),
        )

        class Conectado(clase):  # type: ignore[misc, valid-type]
            def __init__(self) -> None:
                super().__init__(config, mesa._servidor)

            def enviar(self, db: Any, destino: str, *resto: Any) -> str:
                mesa._ahora = (destino, resto[-1])
                return str(super().enviar(db, destino, *resto))

        self.clase = Conectado
        self._ahora = ("", "")

    def _servidor(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, espera: float) -> Respuesta:
        self.pedidos.append((url, cabeceras, cuerpo))
        if self.fallas:
            falla = self.fallas.pop(0)
            if isinstance(falla, Exception):
                raise falla
            return falla
        destino, clave = self._ahora
        self.enviados.append((destino, clave))
        uno = f"id-{clave}"
        return self._dice(
            200,
            data={"status": "ok", "id": uno},
            sid=uno,
            messages=[{"messageId": uno, "status": {"groupName": "PENDING"}}],
        )

    @staticmethod
    def _dice(estado: int, **datos: Any) -> Respuesta:
        return Respuesta(estado, json.dumps(datos).encode())

    def limpiar(self) -> None:
        self.enviados.clear()
        self.pedidos.clear()
        self.fallas.clear()

    def falla_una_vez(self, error: Exception) -> None:
        self.fallas.append(self._dice(503) if isinstance(error, canales.ErrorCanal) else error)

    def ya_no_existe(self) -> None:
        self.fallas.append(
            self._dice(
                400 if self.clase.nombre == "twilio" else 200,
                data={"status": "error", "message": "x", "details": {"error": "DeviceNotRegistered"}},
                code=21211,
                messages=[{"status": {"groupName": "UNDELIVERABLE", "name": "UNDELIVERABLE_NOT_DELIVERED"}}],
            )
        )


PASARELAS = {"simulada": MesaPasarelaSimulada(), "prueba": MesaPasarelaDePrueba()}
BANCOS = {"simulado": MesaBancoSimulado(), "prueba": MesaBancoDePrueba()}
CANALES = {
    ("push", "prueba"): MesaCanal(PushDePrueba),
    ("push", "expo"): MesaPorInternet(PushExpo),
    ("sms", "prueba"): MesaCanal(SmsDePrueba),
    ("sms", "twilio"): MesaPorInternet(SmsTwilio),
    ("sms", "infobip"): MesaPorInternet(SmsInfobip),
}
