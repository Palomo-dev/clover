"""Una mesa de pruebas por proveedor: cómo se le hace decir cada cosa a su manera. Con ella, `test_comunes.py` le pasa a
todos las mismas pruebas. Al agregar un proveedor a `pagos/pasarela.py: PROVEEDORES`, a `dinero_entrega/proveedores.py:
BANCOS` o a `avisos/canales.py: PUSH` y `SMS`, va aquí su mesa; sin ella la suite falla.

La mesa finge el otro lado (sus servidores), no el adaptador: `se_cae` corta la red, no reemplaza el método."""

import json
from collections.abc import Callable
from typing import Any, ClassVar

from pydantic import SecretStr
from sqlalchemy.orm import object_session

from app.core.config import obtener_settings
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos import canales
from app.modulos.avisos.proveedores import ConfigCelular, PushExpo, SmsInfobip, SmsTwilio
from app.modulos.dinero_entrega import proveedores as b
from app.modulos.pagos import pasarela as p
from app.modulos.pagos import wompi
from app.modulos.pagos.wompi import PasarelaWompi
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


class MesaWompi:
    """Finge los servidores de Wompi: el aviso firmado y la consulta de una transacción."""

    clase = PasarelaWompi
    recibe_devoluciones = False  # no tiene cómo: ver test_wompi.py
    llaves: ClassVar[dict[str, str]] = {
        "wompi_llave_publica": "pub_test_de-mentira",
        "wompi_llave_privada": "prv_test_de-mentira",
        "wompi_secreto_eventos": "test_events_de-mentira",
        "wompi_secreto_integridad": "test_integrity_de-mentira",
    }
    _estados: ClassVar[dict[str, str]] = {"aprobado": "APPROVED", "rechazado": "DECLINED"}

    def __init__(self) -> None:
        self.transacciones: dict[str, dict[str, Any]] = {}
        self.pedidas: list[tuple[str, str, dict[str, str]]] = []
        self.cobros: list[dict[str, Any]] = []
        self.al_cobrar: Callable[[dict[str, Any]], Respuesta] | None = None  # en vez de dejarlo pendiente
        self.sin_comercio = False
        self.codigos: list[tuple[str, str]] = []  # (llave con que llegó, código)
        self.al_codigo: Callable[[dict[str, Any], str], Respuesta] | None = None
        self.envios = 1

    def limpiar(self) -> None:
        self.transacciones.clear()
        self.pedidas.clear()
        self.cobros.clear()
        self.al_cobrar, self.sin_comercio = None, False
        self.codigos.clear()
        self.al_codigo, self.envios = None, 1
        wompi._ENLACES.olvidar()
        wompi._BANCOS.olvidar()
        for nombre, valor in self.llaves.items():
            setattr(obtener_settings(), nombre, SecretStr(valor))
        wompi.transporte_urllib = self.red  # nunca sale a internet

    def red(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, _espera: float) -> Respuesta:
        self.pedidas.append((metodo, url, cabeceras))
        if "/merchants/" in url:
            return Respuesta(500) if self.sin_comercio else self._responde(200, self._comercio())
        if url.endswith("/pse/financial_institutions"):
            return self._responde(200, [self._banco("0", "Seleccione su banco"), self._banco("1007", "BANCOLOMBIA")])
        if "/webhook_events/" in url:
            return self._codigo(url, cabeceras["Authorization"].removeprefix("Bearer "), json.loads(cuerpo))
        if metodo == "POST":
            return self._cobrar(json.loads(cuerpo))
        if "?reference=" in url:
            suyas = [t for t in self.transacciones.values() if t["reference"] == url.split("?reference=")[1]]
            return self._responde(200, suyas)
        t = self.transacciones.get(url.rsplit("/", 1)[1])
        return Respuesta(200, json.dumps({"data": t}).encode()) if t else Respuesta(404, b"{}")

    @staticmethod
    def _responde(estado: int, datos: Any) -> Respuesta:
        return Respuesta(estado, json.dumps({"data": datos}).encode())

    @staticmethod
    def _banco(codigo: str, nombre: str) -> dict[str, str]:
        return {"financial_institution_code": codigo, "financial_institution_name": nombre}

    def _comercio(self) -> dict[str, Any]:
        """Cada aceptación sirve una sola vez: una distinta por consulta, como Wompi."""
        n = len(self.pedidas)
        return {
            "presigned_acceptance": {"acceptance_token": f"acepta-{n}", "permalink": "https://wompi.test/terminos.pdf"},
            "presigned_personal_data_auth": {
                "acceptance_token": f"datos-{n}",
                "permalink": "https://wompi.test/datos.pdf",
            },
        }

    def _cobrar(self, cuerpo: dict[str, Any]) -> Respuesta:
        self.cobros.append(cuerpo)
        if self.al_cobrar:
            return self.al_cobrar(cuerpo)
        t = {
            "id": f"1234-{cuerpo['reference'][3:]}",
            "status": "PENDING",
            "payment_method": {"type": cuerpo["payment_method"]["type"], "extra": {}},
            **{k: cuerpo[k] for k in ("reference", "amount_in_cents", "currency")},
        }
        if cuerpo["payment_method"]["type"] == "DAVIPLATA":
            sitio = (
                f"https://api-sandbox.wompi.co/v1/webhook_events/daviplata_response/sandbox?transaction_id={t['id']}"
            )
            t["payment_method"]["extra"]["url_services"] = {
                "token": "llave-1",
                "code_otp_send": f"{sitio}&operation=RESEND_OTP",
                "code_otp_validate": f"{sitio}&operation=VALIDATE_OTP_API",
            }
        self.transacciones[t["id"]] = t
        return self._responde(201, t)

    def _codigo(self, url: str, llave: str, cuerpo: dict[str, Any]) -> Respuesta:
        """Como el ensayo de Wompi: 574829 aprueba, 932015 no, y cualquier otro deja otro intento, de dos. Cada envío
        cambia la llave, y la anterior ya no sirve."""
        t = self.transacciones[url.split("transaction_id=")[1].split("&")[0]]
        if t["status"] != "PENDING":
            return Respuesta(404, b'{"error": {"type": "NOT_FOUND_ERROR"}}')
        if llave != f"llave-{self.envios}":
            return Respuesta(401, b"{}")
        if "RESEND" in url:
            if self.envios == 2:
                return Respuesta(422, b'{"data": {"status": "PENDING"}}')
            self.envios, self.codigos = 2, []
            return self._responde(200, {"authorization": {"access_token": "llave-2"}})
        self.codigos.append((llave, cuerpo["code"]))
        if self.al_codigo:
            return self.al_codigo(t, cuerpo["code"])
        if len(self.codigos) > 2:
            return Respuesta(422, b'{"data": {"status": "PENDING"}}')
        t["status"] = {"574829": "APPROVED", "932015": "DECLINED"}.get(cuerpo["code"], "PENDING")
        pasos = {"PurchaseIntention": [{}], **({} if t["status"] == "PENDING" else {"ConfirmIntention": [{}]})}
        van = {"currentValidateCode": len(self.codigos), "limitValidateCode": 2}
        return self._responde(200, {"transaction": {"status": t["status"], "steps": pasos}, "attempts": van})

    def transaccion(self, pago: Any, estado: str, monto: int | None = None) -> dict[str, Any]:
        return {
            "id": f"1234-{pago.referencia[3:]}",
            "reference": pago.referencia,
            "status": estado,
            "amount_in_cents": (monto or pago.monto) * 100,
            "currency": "COP",
            "payment_method_type": "PSE",
        }

    def firmado(self, transaccion: dict[str, Any], **cambios: Any) -> Correo:
        aviso = {
            "event": "transaction.updated",
            "data": {"transaction": transaccion},
            "environment": "test",
            "signature": {"properties": ["transaction.id", "transaction.status", "transaction.amount_in_cents"]},
            "timestamp": 1_767_139_200,
            **cambios,
        }
        firma = wompi.firma_aviso(aviso, self.llaves["wompi_secreto_eventos"]).upper()
        aviso["signature"]["checksum"] = firma
        return json.dumps(aviso).encode(), {"X-Event-Checksum": firma}

    def aviso(self, _evento: str, pago: Any, resultado: str, monto: int | None = None) -> Correo:
        return self.firmado(self.transaccion(pago, self._estados[resultado], monto))

    def aviso_desconocido(self, _evento: str, pago: Any) -> Correo:
        return self.firmado(self.transaccion(pago, "ALGO_NUEVO"))

    def tocado(self, correo: Correo) -> Correo:
        """Wompi firma los datos, no el cuerpo entero: tocarlo es cambiar uno de ellos."""
        aviso = json.loads(correo[0])
        aviso["data"]["transaction"]["amount_in_cents"] += 100
        return json.dumps(aviso).encode(), correo[1]

    def dice(self, pago: Any, resultado: str) -> None:
        t = self.transaccion(pago, self._estados.get(resultado, resultado))
        self.transacciones[t["id"]] = t
        db = object_session(pago)
        assert db is not None
        pago.referencia_pasarela = t["id"]  # lo dejó la vuelta de la persona: sin él no se puede preguntar
        db.commit()

    def se_cae(self, monkeypatch: Any) -> None:
        def no_contesta(*_: Any) -> Any:
            raise TimeoutError("no contesta")

        monkeypatch.setattr(wompi, "transporte_urllib", no_contesta)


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


PASARELAS = {"simulada": MesaPasarelaSimulada(), "prueba": MesaPasarelaDePrueba(), "wompi": MesaWompi()}
BANCOS = {"simulado": MesaBancoSimulado(), "prueba": MesaBancoDePrueba()}
CANALES = {
    ("push", "prueba"): MesaCanal(PushDePrueba),
    ("push", "expo"): MesaPorInternet(PushExpo),
    ("sms", "prueba"): MesaCanal(SmsDePrueba),
    ("sms", "twilio"): MesaPorInternet(SmsTwilio),
    ("sms", "infobip"): MesaPorInternet(SmsInfobip),
}
