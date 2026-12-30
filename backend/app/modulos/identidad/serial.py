"""Lee el número de un premio en la foto de su placa, su caja o la pantalla del celular.

    leer(contenido, clase) -> DatosSerial      # clase: imei, vin o serial

Un IMEI se comprueba con su cifra de control. Un código de barras manda sobre las letras leídas. Si hay duda, o dos
números que podrían ser, no devuelve ninguno: lo escribe la persona. Lo leído siempre se puede corregir.
"""

import re
from dataclasses import dataclass, field
from typing import Literal

import cv2
import zxingcpp

from app.modulos.identidad import factura, imagen, texto
from app.modulos.identidad import papel as papeles
from app.modulos.identidad.papel import limpio
from app.modulos.identidad.texto import llano, parecido
from app.modulos.rifas.reglas import imei_valido

Clase = Literal["imei", "vin", "serial"]
SEGURIDAD_MINIMA = 85  # un IMEI no la necesita: tiene cifra de control
LARGO_VIN = 17

# «IMEI 1 35…» o «IMEI135…»: el 1 y el 2 dicen cuál es, no son parte del número.
_CUAL_IMEI = re.compile(r"IMEI ?\(?([12])\)?(?=\D|\d{15}(?!\d))")
_IMEI = re.compile(r"(?=(?<!\d)(\d(?:[ /-]?\d){14})(?!\d))")
_ROTULO = r"\b(?:SERIAL(?: ?(?:NUMBER|NO))?|(?:NUMERO |NO\.? )?(?:DE )?SERIE|S ?/ ?N|N ?/ ?S|SN)\b"
_SERIAL = re.compile(_ROTULO + r"\W{0,3}(?:N(?:O|RO|UMERO)?\b\.?)?\W{0,3}([A-Z0-9][A-Z0-9-]{4,29})(?![A-Z0-9])")
_ROTULO_SOLO = re.compile(_ROTULO + r"\W*$")
_SOLO_DATO = re.compile(r"^[A-Z0-9][A-Z0-9-]{4,29}$")
_OTRO_DATO = re.compile(r"\b(?:MODELO?|REF(?:ERENCIA)?|SKU|P ?/ ?N|PART|LOTE?|EAN|UPC)\b")
_ROTULO_VIN = re.compile(r"^.*?\b(?:CHASIS|VIN|SERIE|SERIAL)\b(?: ?(?:N(?:O|RO|UMERO)?)\b)?")


@dataclass(frozen=True)
class DatosSerial:
    serial: str | None = field(default=None, repr=False)
    otro: str | None = field(default=None, repr=False)  # el segundo IMEI de un celular de dos líneas
    motor: str | None = field(default=None, repr=False)


def _renglones(foto: imagen.Foto) -> list[tuple[str, int]]:
    """(texto, seguridad), de arriba abajo. Un rótulo queda junto a su dato."""
    filas = papeles.en_filas(texto.leer(foto).renglones)
    return [(limpio(" ".join(r.texto for r in f)), min(r.seguridad for r in f)) for f in filas]


def _barras(foto: imagen.Foto) -> list[str]:
    gris = cv2.cvtColor(foto, cv2.COLOR_BGR2GRAY)
    leidas = sorted((b for b in zxingcpp.read_barcodes(gris) if b.valid), key=lambda b: b.position.top_left.y)
    return [b.text.strip().upper() for b in leidas]


def _imeis(renglones: list[tuple[str, int]], barras: list[str]) -> list[str]:
    del_uno: list[str] = []
    del_dos: list[str] = []
    for r, _ in renglones:
        cual = _CUAL_IMEI.search(r)
        donde = del_dos if cual and cual[1] == "2" else del_uno
        donde += [re.sub(r"\D", "", m[1]) for m in _IMEI.finditer(_CUAL_IMEI.sub(" ", r))]
    en_barras = [b for b in barras if re.fullmatch(r"\d{15}", b) and b not in del_dos]
    return [x for x in dict.fromkeys([*del_uno, *en_barras, *del_dos]) if imei_valido(x)]


def _como_vin(t: str) -> str | None:
    """Un chasis no lleva I, O ni Q: si salen, son un 1 y un 0."""
    t = llano(t).translate(str.maketrans("IOQ", "100"))
    parece = len(t) == LARGO_VIN and sum(c.isdigit() for c in t) >= 5 and re.search(r"[A-Z]", t)
    return t if parece else None


def _chasis(renglones: list[tuple[str, int]], barras: list[str]) -> str | None:
    de_barras = {v for b in barras if (v := _como_vin(b))}
    hallados = de_barras or {
        v
        for r, seguridad in renglones
        if seguridad >= SEGURIDAD_MINIMA
        for t in (_ROTULO_VIN.sub("", r), *r.split())
        if (v := _como_vin(t))
    }
    return hallados.pop() if len(hallados) == 1 else None


def _unica_barra(renglones: list[tuple[str, int]], barras: list[str]) -> str | None:
    """El código que queda cuando se quitan el del producto (EAN) y los que dicen ser el modelo o la referencia."""
    otros = "".join(llano(r) for r, _ in renglones if _OTRO_DATO.search(r))
    quedan = {b for b in map(llano, barras) if re.fullmatch(r"(?=.*\d)[A-Z0-9]{6,30}", b)}
    quedan = {b for b in quedan if not re.fullmatch(r"\d{8}|\d{12,14}", b) and b not in otros}
    return quedan.pop() if len(quedan) == 1 else None


def _con_rotulo(renglones: list[tuple[str, int]], barras: list[str]) -> str | None:
    hallados: dict[str, int] = {}
    for i, (r, seguridad) in enumerate(renglones):
        dato = m[1] if (m := _SERIAL.search(r)) else None
        if dato is None and _ROTULO_SOLO.search(r) and i + 1 < len(renglones) and _SOLO_DATO.match(renglones[i + 1][0]):
            dato, seguridad = renglones[i + 1][0], min(seguridad, renglones[i + 1][1])
        if dato and re.search(r"\d", dato):
            hallados[llano(dato)] = seguridad
    if not hallados:
        return _unica_barra(renglones, barras)
    if len(hallados) > 1:
        return None
    dato, seguridad = hallados.popitem()
    for b in map(llano, barras):
        if b.endswith(dato):
            return dato
        if len(b) == len(dato) and parecido(b, dato) >= 0.75:
            return b
    # Letras borrosas: mejor el código de barras, si solo queda uno.
    return dato if seguridad >= SEGURIDAD_MINIMA else _unica_barra(renglones, barras)


def leer(contenido: bytes, clase: Clase) -> DatosSerial:
    if contenido.startswith(b"%PDF"):
        p = papeles.abrir(contenido)
        renglones, barras = [(r, p.seguridad_pb // 100) for r in p.renglones], []
    else:
        foto = imagen.abrir(contenido)
        renglones, barras = _renglones(foto), _barras(foto)
    if clase == "imei":
        uno, otro, *_ = [*_imeis(renglones, barras), None, None]
        return DatosSerial(uno, otro)
    if clase == "serial":
        return DatosSerial(_con_rotulo(renglones, barras))
    motores = {m[1] for r, s in renglones if s >= SEGURIDAD_MINIMA for m in factura.ES_MOTOR.finditer(r)}
    motores = {x for x in motores if re.search(r"\d", x)}
    return DatosSerial(_chasis(renglones, barras), motor=motores.pop() if len(motores) == 1 else None)


__all__ = ["Clase", "DatosSerial", "leer"]
