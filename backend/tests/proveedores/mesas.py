"""Una mesa de pruebas por proveedor: cómo se le hace decir cada cosa a su manera. Con ella, `test_comunes.py` le pasa a
todos las mismas pruebas. Al agregar un proveedor a `pagos/pasarela.py: PROVEEDORES`, a `dinero_entrega/proveedores.py:
BANCOS` o a `avisos/canales.py: PUSH` y `SMS`, va aquí su mesa; sin ella la suite falla.

La mesa finge el otro lado (sus servidores), no el adaptador: `se_cae` corta la red, no reemplaza el método."""

import json
import time
from collections.abc import Callable
from typing import Any, ClassVar
from urllib.parse import parse_qs, urlsplit

from pydantic import SecretStr
from sqlalchemy.orm import object_session

from app.core.config import obtener_settings
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.avisos import canales
from app.modulos.avisos.proveedores import ConfigCelular, PushExpo, SmsInfobip, SmsTwilio
from app.modulos.dinero_entrega import proveedores as b
from app.modulos.pagos import mercadopago, wompi
from app.modulos.pagos import pasarela as p
from app.modulos.pagos.mercadopago import PasarelaMercadoPago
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


class MesaMercadoPago:
    """Finge los servidores de Mercado Pago. Sus avisos solo traen un número: lo que dicen está en `pagos`."""

    clase = PasarelaMercadoPago
    llaves: ClassVar[dict[str, str]] = {
        "mercadopago_llave_publica": "TEST-publica-de-mentira",
        "mercadopago_llave_privada": "TEST-privada-de-mentira",
        "mercadopago_secreto_avisos": "secreto-de-mentira",
    }
    _estados: ClassVar[dict[str, str]] = {"aprobado": "approved", "rechazado": "rejected"}

    def __init__(self) -> None:
        self.limpiar_lo_dicho()

    def limpiar_lo_dicho(self) -> None:
        self.pagos: dict[str, dict[str, Any]] = {}
        self.devueltos: dict[str, dict[str, Any]] = {}  # por la llave que evita repetir
        self.reclamos: dict[str, dict[str, Any]] = {}
        self.pedidas: list[tuple[str, str, dict[str, str]]] = []
        self.cobros: list[dict[str, Any]] = []
        self.paginas: list[dict[str, Any]] = []
        self.al_cobrar: Callable[[dict[str, Any]], Respuesta] | None = None
        self.al_devolver: Callable[[str], Respuesta] | None = None
        self.etiquetas: Any = ["normal", "test_user"]  # de quién es la llave, si empieza por APP_USR-
        self.primeros = "401354"
        self.medios = [
            self._tarjeta("visa", "credit_card", "^4", "^(4009|4575)"),
            self._tarjeta("debvisa", "debit_card", "^(4009|4575)", None),
            {**self._tarjeta("codensa", "credit_card", "^590712", None), "additional_info_needed": ["issuer_id"]},
            {
                "id": "pse",
                "payment_type_id": "bank_transfer",
                "status": "active",
                "financial_institutions": [
                    {"id": "1040", "description": "Banco Agrario"},
                    {"id": "1007", "description": "Bancolombia"},
                    {"id": "1052", "description": "Banco AV Villas"},
                ],
            },
        ]

    def limpiar(self) -> None:
        self.limpiar_lo_dicho()
        mercadopago._ES_DE_PRUEBA.olvidar()
        mercadopago._MEDIOS.olvidar()
        for nombre, valor in self.llaves.items():
            setattr(obtener_settings(), nombre, SecretStr(valor))
        mercadopago.transporte_urllib = self.red  # nunca sale a internet

    @staticmethod
    def _tarjeta(id_: str, tipo: str, si: str, no: str | None) -> dict[str, Any]:
        reglas = [{"bin": {"pattern": si, "exclusion_pattern": no, "installments_pattern": si}}]
        return {"id": id_, "payment_type_id": tipo, "status": "active", "settings": reglas}

    def red(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, _espera: float) -> Respuesta:
        self.pedidas.append((metodo, url, cabeceras))
        sitio = urlsplit(url)
        assert (sitio.scheme, sitio.hostname) == ("https", "api.mercadopago.com")
        partes = sitio.path.strip("/").split("/")
        if partes == ["users", "me"]:
            return self._responde(200, {"id": 1, "tags": self.etiquetas})
        if partes == ["checkout", "preferences"]:
            self.paginas.append(json.loads(cuerpo))
            n = len(self.paginas)
            return self._responde(
                201,
                {
                    "id": f"pref-{n}",
                    "init_point": f"https://www.mercadopago.com.co/checkout/v1/redirect?pref_id={n}",
                    "sandbox_init_point": f"https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id={n}",
                },
            )
        if partes == ["v1", "payment_methods"]:
            return self._responde(200, self.medios)
        if partes == ["v1", "payment_methods", "installments"]:
            return self._responde(200, [{"payment_method_id": "codensa", "issuer": {"id": 205, "name": "Codensa"}}])
        if partes[:2] == ["v1", "card_tokens"]:
            return self._responde(200, {"id": partes[2], "first_six_digits": self.primeros})
        if partes[:2] == ["v1", "chargebacks"]:
            return self._busca(self.reclamos, partes[2])
        if partes == ["v1", "payments", "search"]:
            referencia = parse_qs(sitio.query)["external_reference"][0]
            suyos = [x for x in self.pagos.values() if x["external_reference"] == referencia]
            return self._responde(200, {"results": suyos})
        if partes[-1] == "refunds":
            return self._devolver(partes[2], cabeceras["X-Idempotency-Key"], json.loads(cuerpo))
        if "refunds" in partes:
            return self._busca({str(x["id"]): x for x in self.devueltos.values()}, partes[4])
        if metodo == "POST":
            return self._cobrar(json.loads(cuerpo))
        return self._busca(self.pagos, partes[2])

    @staticmethod
    def _responde(estado: int, datos: Any) -> Respuesta:
        return Respuesta(estado, json.dumps(datos).encode())

    def _busca(self, donde: dict[str, dict[str, Any]], id_: str) -> Respuesta:
        return self._responde(200, donde[id_]) if id_ in donde else Respuesta(404, b"{}")

    def _cobrar(self, cuerpo: dict[str, Any]) -> Respuesta:
        self.cobros.append(cuerpo)
        if self.al_cobrar:
            return self.al_cobrar(cuerpo)
        pago = self._anotar(cuerpo["external_reference"], "pending", cuerpo["transaction_amount"])
        if cuerpo["payment_method_id"] == "pse":
            pago["transaction_details"] = {"external_resource_url": "https://banco.test/aprobar"}
        if cuerpo["payment_method_id"] == "boton_bancolombia":
            pago["payment_method"] = {"data": {"external_resource_url": "https://bancolombia.test/aprobar"}}
        return self._responde(201, pago)

    def _devolver(self, pago: str, llave: str, cuerpo: dict[str, Any]) -> Respuesta:
        if self.al_devolver:
            return self.al_devolver(pago)
        if llave not in self.devueltos:
            p = self.pagos[pago]
            valor = cuerpo.get("amount", p["transaction_amount"])
            self.devueltos[llave] = {"id": 900 + len(self.devueltos), "amount": valor, "status": "approved"}
            p["transaction_amount_refunded"] = p.get("transaction_amount_refunded", 0) + valor
            if p["transaction_amount_refunded"] >= p["transaction_amount"]:
                p["status"] = "refunded"
        return self._responde(201, self.devueltos[llave])

    def _anotar(self, referencia: str, estado: str, monto: int) -> dict[str, Any]:
        id_ = str(10_000_000 + int.from_bytes(referencia[3:].encode()[:6]))
        self.pagos[id_] = {
            "id": int(id_),
            "status": estado,
            "external_reference": referencia,
            "transaction_amount": float(monto),
            "transaction_amount_refunded": 0,
            "currency_id": "COP",
            "live_mode": False,
        }
        return self.pagos[id_]

    def pone(self, pago: Any, estado: str, monto: int | None = None) -> dict[str, Any]:
        return self._anotar(pago.referencia, estado, monto or pago.monto)

    def firmado(self, aviso: dict[str, Any], ts: int | None = None, secreto: str | None = None) -> Correo:
        ts = ts or int(time.time())
        firma = mercadopago.firma_aviso(
            str(aviso["data"]["id"]), "pedido-1", str(ts), secreto or self.llaves["mercadopago_secreto_avisos"]
        )
        return json.dumps(aviso).encode(), {"X-Signature": f"ts={ts},v1={firma}", "X-Request-Id": "pedido-1"}

    def de_pago(self, p: dict[str, Any], **firma: Any) -> Correo:
        aviso = {"id": 1, "live_mode": False, "type": "payment", "action": "payment.updated"}
        return self.firmado({**aviso, "data": {"id": str(p["id"])}}, **firma)

    def aviso(self, _evento: str, pago: Any, resultado: str, monto: int | None = None) -> Correo:
        return self.de_pago(self.pone(pago, self._estados[resultado], monto))

    def aviso_desconocido(self, _evento: str, pago: Any) -> Correo:
        return self.de_pago(self.pone(pago, "algo_nuevo"))

    def tocado(self, correo: Correo) -> Correo:
        """Solo firma el número del pago: tocarlo es cambiarlo por otro."""
        aviso = json.loads(correo[0])
        aviso["data"]["id"] += "1"
        return json.dumps(aviso).encode(), correo[1]

    def dice(self, pago: Any, resultado: str) -> None:
        self.pone(pago, self._estados.get(resultado, resultado))

    def se_cae(self, monkeypatch: Any) -> None:
        def no_contesta(*_: Any) -> Any:
            raise TimeoutError("no contesta")

        monkeypatch.setattr(mercadopago, "transporte_urllib", no_contesta)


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


PASARELAS = {
    "simulada": MesaPasarelaSimulada(),
    "prueba": MesaPasarelaDePrueba(),
    "wompi": MesaWompi(),
    "mercadopago": MesaMercadoPago(),
}
BANCOS = {"simulado": MesaBancoSimulado(), "prueba": MesaBancoDePrueba()}
CANALES = {
    ("push", "prueba"): MesaCanal(PushDePrueba),
    ("push", "expo"): MesaPorInternet(PushExpo),
    ("sms", "prueba"): MesaCanal(SmsDePrueba),
    ("sms", "twilio"): MesaPorInternet(SmsTwilio),
    ("sms", "infobip"): MesaPorInternet(SmsInfobip),
}
