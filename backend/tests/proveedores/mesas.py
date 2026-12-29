"""Una mesa de pruebas por proveedor: cómo se le hace decir cada cosa a su manera. Con ella, `test_comunes.py` le pasa a
todos las mismas pruebas. Al agregar un proveedor a `pagos/pasarela.py: PROVEEDORES`, a `dinero_entrega/proveedores.py:
BANCOS` o a `avisos/canales.py: PUSH` y `SMS`, va aquí su mesa; sin ella la suite falla.

La mesa finge el otro lado (sus servidores), no el adaptador: `se_cae` corta la red, no reemplaza el método."""

from typing import Any

from app.modulos.avisos import canales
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


PASARELAS = {"simulada": MesaPasarelaSimulada(), "prueba": MesaPasarelaDePrueba()}
BANCOS = {"simulado": MesaBancoSimulado(), "prueba": MesaBancoDePrueba()}
CANALES = {("push", "prueba"): MesaCanal(PushDePrueba), ("sms", "prueba"): MesaCanal(SmsDePrueba)}
