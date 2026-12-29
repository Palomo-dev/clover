"""Lee el comprobante con el que un rifador prueba que entregó un regalo: un envío de plata, un bono o la guía.

    leer(contenido, hoy) -> DatosComprobante       # 422 CERTIFICADO_NO_SIRVE si no abre o no tiene nada que leer
    llego(datos, tipo, entrega) -> bool            # ¿dice a dónde llegó, y es a donde pidió quien ganó?

Sirve para cualquier banco o billetera: no conoce sus formatos, busca los rótulos. Si hay dos valores o dos fechas
posibles, no escoge: queda sin leer y lo mira una persona. No prueba que el comprobante sea auténtico; por
eso quien ganó todavía confirma que le llegó.
"""

import re
from dataclasses import dataclass, field
from datetime import date, time
from typing import Any

from app.modulos.identidad import papel as papeles
from app.modulos.identidad.certificados import Estado, fechas, titular_en
from app.modulos.identidad.papel import Papel
from app.modulos.identidad.texto import contiene, llano

# El lector de fotos a veces se come una vocal con tilde («GUA», «TRANSACCIN»): los rótulos lo aguantan.
_CIFRA = r"(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:[.,]\d{1,2})?(?![\d.,]*\d)"
_CON_SIGNO = re.compile(r"\$ ?" + _CIFRA)
_MONTO = re.compile(r"(?<![\d.,A-Z\-/])" + _CIFRA)
_ROTULO = re.compile(
    r"\b(?:VALOR|MONTO|CUANTO|IMPORTE|TOTAL|ENVIASTE|PAGASTE|TRANSFERISTE|RECARGASTE|RECARGA|BONO DE|BONO POR)\b"
)
# Otras cifras del mismo comprobante que no son lo que se entregó.
_OTRA_COSA = re.compile(r"\b(?:COSTO|COMISIO?N|TARIFA|IVA|GMF|4 ?X ?(?:1000|MIL)|DISPONIBLE|SALDO|FLETE|DECLARADO)\b")
_VENCE = re.compile(r"VENC|VALIDO|VIGEN|HASTA")
_FECHA = re.compile(r"FECHA|ENVIADO|REALIZAD|HECH[OA]")
_HORA = re.compile(r"\b(\d{1,2}):(\d{2})(?::\d{2})?(?: ?([AP])\.? ?M\b)?")
_REFERENCIA = re.compile(
    r"\b(?:REFERENCIA|COMPROBANTE|APROBACIO?N|AUTORIZACIO?N|TRANSACCIO?N|GUI?A|CUS)\b"
    r"\W*(?:(?:DE )?(?:N(?:O|RO|UMERO)?\b\.?))?\W*((?=[A-Z0-9-]*\d{4})[A-Z0-9-]{6,30})\b"
)
_ROTULO_REFERENCIA = re.compile(r"\b(?:REFERENCIA|COMPROBANTE|APROBACIO?N|AUTORIZACIO?N|GUI?A|CUS)\b[^0-9]*$")
_SOLO_REFERENCIA = re.compile(r"(?=[A-Z0-9-]*\d{4})[A-Z0-9-]{6,30}")
_SIN_TERMINAR = re.compile(
    r"\b(?:PROGRAMAD|PENDIENTE|EN PROCESO|RECHAZAD|FALLID|NO EXITOS|NO FUE EXITOS|"
    r"CANCELAD|REVERSAD|DEVUELT|INSUFICIENTE)"
)
_GUIA = re.compile(
    r"\b(?:GUI?A|REMESA|REMITENTE|DESTINATARIO|TRANSPORTADORA|SERVIENTREGA|INTERRAPIDI?SIMO|COORDINADORA|DEPRISA|"
    r"ENTREGADO)\b"
)
_TAPADO = re.compile(r"(?:[*X•.]{1,}|TERMINAD[OA] EN) ?(\d{4})\b")
_LEJOS_HORA = 45  # letras después de la fecha en las que todavía es su hora


@dataclass(frozen=True)
class DatosComprobante:
    papel: Papel = field(repr=False)
    valor: int | None
    dia: date | None
    hora: time | None
    referencia: str | None
    sin_terminar: bool  # programado, pendiente, rechazado…
    es_guia: bool

    @property
    def legible_pb(self) -> int:
        return self.papel.seguridad_pb


def _cifras(t: str) -> str:
    return re.sub(r"\D", "", t)


def _montos(patron: re.Pattern[str], renglon: str) -> list[int]:
    return [x for m in patron.finditer(renglon) if (x := int(_cifras(m[1])))]


def _valor(p: Papel) -> int | None:
    rotulados: set[int] = set()
    sueltos: set[int] = set()
    saltar = False
    for i, r in enumerate(p.renglones):
        if saltar:  # la cifra que va debajo de «costo» o de «saldo»
            saltar = False
            if not re.search(r"[A-Z]{3}", r):
                continue
        if _OTRA_COSA.search(r):
            saltar = not _montos(_MONTO, r)
            continue
        if m := _ROTULO.search(r):
            suyos = _montos(_MONTO, r[m.end() :])
            debajo = p.renglones[i + 1] if i + 1 < len(p.renglones) else ""
            if not suyos and not re.search(r"[A-Z]{4}", debajo):
                suyos = _montos(_MONTO, debajo)[:1]
            rotulados |= set(suyos)
        sueltos |= set(_montos(_CON_SIGNO, r))
    posibles = rotulados or sueltos
    return posibles.pop() if len(posibles) == 1 else None


def _dia(p: Papel, hoy: date) -> tuple[date | None, time | None]:
    todas = [
        (donde, f)
        for donde, f in fechas(p.plano)
        if f <= hoy and not _VENCE.search(p.plano[max(0, donde - 30) : donde])
    ]
    if len({f for _, f in todas}) > 1:
        todas = [(donde, f) for donde, f in todas if _FECHA.search(p.plano[max(0, donde - 30) : donde])]
    if len({f for _, f in todas}) != 1:
        return None, None
    donde, dia = todas[0]
    m = _HORA.search(p.plano, donde, donde + _LEJOS_HORA)
    if m is None:
        return dia, None
    hora, minuto = int(m[1]), int(m[2])
    if m[3]:
        hora = hora % 12 + (12 if m[3] == "P" else 0)
    return dia, time(hora, minuto) if hora < 24 and minuto < 60 else None


def _referencia(p: Papel) -> str | None:
    for i, r in enumerate(p.renglones):
        if m := _REFERENCIA.search(r):
            return m[1]
        if _ROTULO_REFERENCIA.search(r) and i + 1 < len(p.renglones):
            debajo = p.renglones[i + 1]
            if _SOLO_REFERENCIA.fullmatch(debajo):
                return debajo
    return None


def leer(contenido: bytes, hoy: date) -> DatosComprobante:
    p = papeles.abrir(contenido)
    dia, hora = _dia(p, hoy)
    return DatosComprobante(
        p,
        _valor(p),
        dia,
        hora,
        _referencia(p),
        _SIN_TERMINAR.search(p.plano) is not None,
        _GUIA.search(p.plano) is not None,
    )


def llego(d: DatosComprobante, tipo: str, entrega: dict[str, Any]) -> bool:
    p = d.papel
    if tipo == "producto":
        ciudad = llano(str(entrega.get("ciudad") or ""))
        return bool(ciudad) and contiene(p.llano, ciudad, 0.86)
    if numero := str(entrega.get("numero") or ""):
        if any(numero in _cifras(r) for r in p.renglones):
            return True
        if any(numero.endswith(m[1]) for r in p.renglones for m in _TAPADO.finditer(r)):
            return True
    if (llave := llano(str(entrega.get("llave") or ""))) and llave in p.llano:
        return True
    titular = str(entrega.get("titular") or "")
    return len(titular.split()) > 1 and titular_en(p, titular, entrega.get("documento"), False) == Estado.COINCIDE


__all__ = ["DatosComprobante", "leer", "llego"]
