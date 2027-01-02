"""Cómo avisa cada banco y cómo es su extracto: el ÚNICO sitio que se toca para agregar uno.

`FORMATOS` está vacío a propósito. Un banco entra aquí solo cuando se tiene un correo suyo de verdad: con él se llena
el dominio que lo firma, quién lo manda y las expresiones, y se guarda la fecha en `probado_con`. Sin eso no se puede
elegir en el panel, y sin un banco no se puede prender la llave.

`PENDIENTES` son los que Clover va a usar y todavía no tienen su correo: se ven en el panel, sin poderse elegir. Cuando
llegue, `python -m scripts.revisar_correo_banco correo.eml` dice lo que hace falta para llenar su `Formato`.

Para agregar uno:
1. Del correo original (con todas sus cabeceras): `dominio` es el `d=` de su DKIM-Signature y debe ser el mismo del
   `From`. Su `h=` tiene que traer From, To, Subject, Date y Content-Type; si no los trae, ese banco no sirve así.
2. Cada expresión captura UN grupo y solo debe encajar en el aviso de que ENTRÓ plata, nunca en el de una salida. Quien
   transfiere escribe su nombre y a veces un mensaje: si ahí adentro encaja otra vez, el correo queda sospechoso.
3. Una prueba en `tests/breb/` con ese correo, sin datos de personas.
"""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from app.core import reloj
from app.core.errores import ErrorClover


@dataclass(frozen=True)
class Extracto:
    """Las columnas del archivo que se baja del banco, con su título tal cual."""

    fecha: str
    valor: str
    formatos_fecha: tuple[str, ...]
    comprobante: str | None = None
    nombre: str | None = None
    separador: str = ","  # del CSV
    codificacion: str = "utf-8-sig"


@dataclass(frozen=True)
class Formato:
    clave: str  # «bancolombia»
    nombre: str
    dominio: str  # el que firma y el del remitente, exacto
    remitentes: frozenset[str]
    valor: re.Pattern[str]
    destino: re.Pattern[str]  # la llave, o los últimos 4 de la cuenta
    comprobante: re.Pattern[str]
    nombre_de: re.Pattern[str] | None = None
    banco_de: re.Pattern[str] | None = None  # desde qué banco transfirió
    hora: re.Pattern[str] | None = None  # sin ella, la del correo
    formatos_hora: tuple[str, ...] = ()
    extracto: Extracto | None = None
    probado_con: str = ""  # la fecha del correo de verdad con que se hizo


FORMATOS: dict[str, Formato] = {}
PENDIENTES = {"bancolombia": "Bancolombia"}  # avisa por correo cada transferencia; falta uno de verdad para leerlo


def de(clave: str) -> Formato | None:
    return FORMATOS.get(clave)


def nombre(clave: str | None) -> str | None:
    formato = FORMATOS.get(clave or "")
    return formato.nombre if formato else PENDIENTES.get(clave or "", clave)


def lista() -> list[dict[str, Any]]:
    """Para escoger en el panel. `disponible` en false: falta un correo suyo."""
    listos = [{"clave": f.clave, "nombre": f.nombre, "disponible": True} for f in FORMATOS.values()]
    faltan = [{"clave": c, "nombre": n, "disponible": False} for c, n in PENDIENTES.items() if c not in FORMATOS]
    return listos + faltan


def exigir(clave: str) -> Formato:
    formato = FORMATOS.get(clave)
    if formato is None:
        raise ErrorClover(
            "BANCO_SIN_FORMATO",
            f"Todavía no sabemos leer los avisos de {PENDIENTES.get(clave, 'ese banco')}. "
            "Hace falta uno de sus correos para enseñarle a Clover.",
            422,
            detalles={"bancos": sorted(FORMATOS)},
        )
    return formato


def del_dominio(dominio: str) -> Formato | None:
    return next((f for f in FORMATOS.values() if f.dominio == dominio), None)


_NUMERO = re.compile(r"\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?")


def pesos(texto: str) -> int | None:
    """«$ 159.983», «159,983.00» o «159983». None si no son pesos enteros: nunca se redondea."""
    limpio = texto.replace("$", "").replace("COP", "").replace("+", "").strip()
    if not _NUMERO.fullmatch(limpio):
        return None
    entero, centavos = limpio, ""
    if len(limpio) > 3 and limpio[-3] in ".,":
        entero, centavos = limpio[:-3], limpio[-2:]
    valor = int(re.sub(r"[.,]", "", entero))
    return valor if valor > 0 and centavos in ("", "00") else None


def hora(texto: str, formatos: tuple[str, ...]) -> datetime | None:
    """Hora de Colombia."""
    for f in formatos:
        try:
            leida = datetime.strptime(" ".join(texto.split()), f)
        except ValueError:
            continue
        return reloj.en_bogota(leida.date(), leida.time())
    return None
