"""Zona de lectura mecánica (TD1 de la OACI, tres renglones de 30) de la cédula digital y la de extranjería.

    ICCOL000000012305001<<<<<<<<<<     tipo, país, número de la tarjeta y su dígito
    0403151F3203190COL1234567890<0     nacimiento, sexo, vencimiento, nacionalidad, NUIP y dígito de todo
    WALTEROS<<LAURA<<<<<<<<<<<<<<<     apellidos << nombres

Los dígitos de control dicen si se leyó bien: aquí no se adivina.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

_A_NUMERO = str.maketrans("OQDILZSBG", "000112586")
_A_LETRA = str.maketrans("0158", "OISB")
_LARGO = 30


@dataclass(frozen=True)
class DatosMecanica:
    extranjeria: bool
    pais: str  # nacionalidad, tres letras
    numero: str | None  # NUIP; en la de extranjería, el número de la tarjeta
    apellidos: str
    nombres: str
    genero: str | None
    fecha_nacimiento: date
    vencimiento: date
    completa: bool  # cuadran todos los dígitos de control


def digito(texto: str) -> str:
    total = 0
    for i, c in enumerate(texto):
        valor = 0 if c == "<" else int(c) if c.isdigit() else ord(c) - 55
        total += valor * (7, 3, 1)[i % 3]
    return str(total % 10)


def _limpio(texto: str) -> str:
    t = re.sub(r"[«‹《〈＜くㄑ]", "<", texto.upper().replace(" ", ""))
    return re.sub(r"[^A-Z0-9<]", "", t)


def _fecha(aammdd: str, hoy: date, futura: bool) -> date | None:
    if not aammdd.isdigit():
        return None
    ano = 2000 + int(aammdd[:2])
    if not futura and ano > hoy.year:
        ano -= 100
    try:
        return date(ano, int(aammdd[2:4]), int(aammdd[4:]))
    except ValueError:
        return None


def _segundo(renglon: str) -> tuple[str, str, str, str, str] | None:
    """nacimiento+dígito, sexo, vencimiento+dígito, país y el resto."""
    m = re.match(r"^([0-9A-Z]{7})([MFX<])([0-9A-Z]{7})([A-Z0-9]{3})([A-Z0-9<]*)$", renglon)
    if m is None:
        return None
    nace, vence = m[1].translate(_A_NUMERO), m[3].translate(_A_NUMERO)
    if not (nace.isdigit() and vence.isdigit()):
        return None
    if digito(nace[:6]) != nace[6] or digito(vence[:6]) != vence[6]:
        return None
    return nace, m[2], vence, m[4].translate(_A_LETRA), m[5]


def interpretar(textos: Iterable[str], hoy: date) -> DatosMecanica | None:
    renglones = [r for r in (_limpio(t) for t in textos) if len(r) >= 15]
    for i, renglon in enumerate(renglones):
        partes = _segundo(renglon)
        if partes is None:
            continue
        nace, sexo, vence, pais, resto = partes
        nacio, vencimiento = _fecha(nace[:6], hoy, False), _fecha(vence[:6], hoy, True)
        if nacio is None or vencimiento is None:
            continue
        primero = renglones[i - 1].ljust(_LARGO, "<")[:_LARGO] if i else ""
        tercero = renglones[i + 1] if i + 1 < len(renglones) else ""
        cabeza = re.match(r"^[ICA1][A-Z0-9<]([A-Z0-9]{3})", primero)
        emisor = cabeza[1].translate(_A_LETRA) if cabeza else ""
        if emisor and emisor != "COL":
            return None  # es de otro país
        tarjeta = primero[5:14]
        tarjeta_bien = bool(primero) and digito(tarjeta) == primero[14:15].translate(_A_NUMERO)
        opcional = resto[:11].ljust(11, "<")
        nuip = re.sub(r"\D", "", opcional.translate(_A_NUMERO))
        final = resto[11:12].translate(_A_NUMERO)
        completa = tarjeta_bien and (
            digito(primero[5:30] + nace + vence + opcional.translate(_A_NUMERO)) == final
            or digito(primero[5:30] + nace + vence + opcional) == final
        )
        apellidos, _, nombres = tercero.translate(_A_LETRA).partition("<<")
        extranjeria = pais != "COL"
        numero = tarjeta.replace("<", "") if extranjeria else nuip
        return DatosMecanica(
            extranjeria=extranjeria,
            pais=pais,
            numero=numero or None,
            apellidos=" ".join(apellidos.replace("<", " ").split()),
            nombres=" ".join(nombres.replace("<", " ").split()),
            genero={"F": "femenino", "M": "masculino"}.get(sexo),
            fecha_nacimiento=nacio,
            vencimiento=vencimiento,
            completa=completa,
        )
    return None
