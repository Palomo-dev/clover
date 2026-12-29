"""Lee la factura de compra de un premio y la compara con lo que escribió quien rifa.

    leer(contenido, hoy) -> DatosFactura
    comparar(datos, titular, documento, empresa, premio, valor, serial) -> list[Revision]

Las mismas reglas de los certificados: lo que no se alcanza a leer se dice («sin_leer») y lo mira una persona;
`no_coincide` solo sale cuando el papel dice otra cosa. Que la empresa salga como vendedora no la hace compradora. No
prueba que la factura sea auténtica: para eso está el enlace a la DIAN, con su CUFE.
"""

import re
from dataclasses import dataclass, field, replace
from datetime import date, timedelta

from app.core.dinero import MONEDA, formato_pesos
from app.modulos.identidad import papel as papeles
from app.modulos.identidad.certificados import _NIT, Estado, Revision, _cifras, fechas, titular_en
from app.modulos.identidad.papel import MotivoPapel, Papel, no_sirve
from app.modulos.identidad.texto import contiene, llano, parecido

DIAN = "https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey="
_ES_FACTURA = ("FACTURA", "DOCUMENTOEQUIVALENTE", "CUFE", "TIQUETEPOS")
_OTROS = ("EXISTENCIAYREPRESENTACION", "CERTIFICACIONBANCARIA", "TARJETADEPROPIEDAD", "LICENCIADETRANSITO")
_COMPRADOR = re.compile(
    r"\b(?:(?<!AL )CLIENTE|ADQUIRI?ENTE|COMPRADOR|FACTURA(?:R|DO) A|SENOR(?:ES|A)?(?: ?\((?:ES|A)\))?|RECEPTOR)\b(?!ES)"
)
_RENGLONES_COMPRADOR = 6
_NUMERO = re.compile(r"\b(?:N(?:O|RO|UMERO|UM)?\.? ?:? ?|# ?)([A-Z]{0,6} ?-? ?\d{1,12})\b")
_DE_FECHA = re.compile(r"EMISION|EMITID|EXPEDICION|GENERACION|FECHA DE (?:LA )?FACTURA|FECHA FACTURA")
_VENCE = re.compile(r"VENC|VTO")
_MONTO = re.compile(r"(?<![\d.,A-Z\-])(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:[.,]\d{1,2})?(?![\d.,]*\d)")
# El primero que aparezca manda: «total a pagar» dice más que un «total» suelto.
_TOTALES = (
    re.compile(r"\b(?:NETO|TOTAL|VALOR) A PAGAR\b|\b(?:GRAN TOTAL|TOTAL (?:DE LA )?(?:FACTURA|DOCUMENTO|OPERACION))\b"),
    re.compile(
        r"(?<!SUB )(?<!SUB)\b(?:VALOR )?TOTAL\b(?! ?(?:IVA|IMPUESTO|DESCUENTO|BRUTO|BASE|UNIDADES|ITEMS|LINEAS|RETE))"
    ),
)
_DATO = r"\W{0,3}(?:N(?:O|RO|UMERO)?\b\.?)?\W{0,3}([A-Z0-9][A-Z0-9-]{5,29})\b"
_ES_SERIAL = re.compile(r"\b(?:CHASIS|VIN|SERIAL|SERIE|IMEI(?: ?1)?|S/N)\b" + _DATO)
ES_MOTOR = re.compile(r"\bMOTOR\b" + _DATO)
_ROTULO_SERIAL = re.compile(r"\b(?:CHASIS|VIN|SERIAL(?:ES)?|SERIE|IMEI|S/N)\b")


@dataclass(frozen=True)
class DatosFactura:
    papel: Papel = field(repr=False)
    numero: str | None
    fecha: date | None
    vendedor: str | None
    vendedor_nit: str | None
    comprador: str | None = field(repr=False)
    total: int | None
    cufe: str | None
    serial: str | None = None
    motor: str | None = None

    @property
    def enlace_dian(self) -> str | None:
        return f"{DIAN}{self.cufe}" if self.cufe else None


def _montos(renglon: str) -> list[int]:
    return [int(re.sub(r"\D", "", m[1])) for m in _MONTO.finditer(renglon)]


def _total(p: Papel) -> int | None:
    """El valor que está junto a «total». Si el mismo rótulo trae dos distintos, ninguno: no se adivina."""
    for rotulo in _TOTALES:
        hallados: list[int] = []
        for i, r in enumerate(p.renglones):
            m = rotulo.search(r)
            if m is None:
                continue
            suyos = _montos(r[m.end() :])
            if not suyos and not re.search(r"[A-Z]", r[m.end() :]):  # el rótulo solo: el valor va debajo
                suyos = _montos(" ".join(p.renglones[i + 1 : i + 2]))[:1]
            hallados += [x for x in suyos[-1:] if x]
        if hallados:
            return hallados[0] if len(set(hallados)) == 1 else None
    return None


def _bloque_comprador(p: Papel) -> tuple[Papel | None, str | None]:
    """Los renglones que dicen quién compró, y el nombre como sale ahí."""
    renglones: list[str] = []
    nombre = None
    for i, r in enumerate(p.renglones):
        m = _COMPRADOR.search(r)
        if m is None:
            continue
        renglones += [r[m.end() :], *p.renglones[i + 1 : i + 1 + _RENGLONES_COMPRADOR]]
        if nombre is None:
            propio = re.sub(r"^\W*(?:NOMBRE|RAZON SOCIAL)?\W*", "", r[m.end() :])
            debajo = re.sub(r"^\W*(?:NOMBRE|RAZON SOCIAL)?\W*", "", " ".join(p.renglones[i + 1 : i + 2]))
            nombre = next((x.strip() for x in (propio, debajo) if len(re.findall(r"[A-Z]{3,}", x)) >= 1), None)
    limpio = tuple(x for x in renglones if x.strip())
    return (replace(p, renglones=limpio) if limpio else None), (nombre or "")[:160] or None


def _vendedor(p: Papel) -> tuple[str | None, str | None]:
    """Quien factura va arriba, con su NIT. Si el primer NIT ya es el de quien compró, no se sabe."""
    for i, r in enumerate(p.renglones):
        if _COMPRADOR.search(r):
            break
        if m := _NIT.search(r):
            antes = r[: m.start()].strip(" -:,") or " ".join(p.renglones[max(0, i - 1) : i])
            return antes[:160] or None, _cifras(m[1])
    return None, None


def _fecha(p: Papel, hoy: date) -> date | None:
    todas = [(donde, f) for donde, f in fechas(p.plano) if f <= hoy + timedelta(days=1)]
    for m in _DE_FECHA.finditer(p.plano):
        cerca = [f for donde, f in todas if 0 <= donde - m.start() <= 60]
        if cerca and not _VENCE.search(p.plano[max(0, m.start() - 12) : m.end()]):
            return cerca[0]
    sin_vencer = [f for donde, f in todas if not _VENCE.search(p.plano[max(0, donde - 40) : donde])]
    return sin_vencer[0] if len(set(sin_vencer)) == 1 else None


def _numero(p: Papel) -> str | None:
    for i, r in enumerate(p.renglones):
        if "FACTURA" not in r:
            continue
        for x in (r[r.index("FACTURA") :], *p.renglones[i + 1 : i + 2]):
            if (m := _NUMERO.search(x)) and "NIT" not in x[: m.start()]:
                return re.sub(r"\s", "", m[1])
    return None


def _cufe(p: Papel) -> str | None:
    """96 cifras y letras de la A a la F, a veces en varios renglones. De una foto no: una letra mal leída no sirve."""
    if p.de_foto:
        return None
    junto = ""
    for trozo in re.split(r"[^0-9A-Z]+", p.plano):
        junto = junto + trozo if re.fullmatch(r"[0-9A-F]{12,96}", trozo) else ""
        if len(junto) == 96:
            return junto.lower()
    return None


def _identificador(p: Papel, rotulo: re.Pattern[str]) -> str | None:
    """Para no tener que copiarlo a mano. Solo de un PDF y si es uno: de una foto, una letra puede salir cambiada."""
    if p.de_foto:
        return None
    hallados = {m[1] for r in p.renglones for m in rotulo.finditer(r) if re.search(r"\d", m[1])}
    return hallados.pop() if len(hallados) == 1 else None


def leer(contenido: bytes, hoy: date) -> DatosFactura:
    p = papeles.abrir(contenido)
    todo = p.llano
    if any(x in todo for x in _OTROS) or not any(contiene(todo, x, 0.85) for x in _ES_FACTURA):
        no_sirve(MotivoPapel.OTRO_DOCUMENTO, "Ese documento no es una factura", "Sube la factura de compra del premio.")
    vendedor, nit = _vendedor(p)
    return DatosFactura(
        p,
        _numero(p),
        _fecha(p, hoy),
        vendedor,
        nit,
        _bloque_comprador(p)[1],
        _total(p),
        _cufe(p),
        _identificador(p, _ES_SERIAL),
        _identificador(p, ES_MOTOR),
    )


def _comprador(d: DatosFactura, titular: str, documento: str | None, empresa: bool) -> Estado:
    bloque, _ = _bloque_comprador(d.papel)
    if bloque is not None and titular_en(bloque, titular, documento, empresa) == Estado.COINCIDE:
        return Estado.COINCIDE
    if bloque is None or d.comprador is None:
        return Estado.SIN_LEER
    # Sale en otra parte (dos columnas mezcladas, o es quien vende): lo mira una persona.
    if titular_en(d.papel, titular, documento, empresa) != Estado.NO_COINCIDE:
        return Estado.SIN_LEER
    return Estado.NO_COINCIDE


def _producto(p: Papel, nombre: str) -> Estado:
    palabras = {llano(x) for x in nombre.split() if len(llano(x)) >= 3 or re.search(r"\d", x)}
    if not palabras:
        return Estado.SIN_LEER
    hay = sum(contiene(p.llano, x, 0.86) for x in palabras)
    return Estado.COINCIDE if hay * 10 >= len(palabras) * 6 else Estado.SIN_LEER


def comparar_serial(p: Papel, serial: str) -> Estado | None:
    """None: la factura no trae ningún serial, y eso no dice nada malo."""
    buscado = llano(serial)
    if buscado in p.llano:
        return Estado.COINCIDE
    if not any(_ROTULO_SERIAL.search(r) for r in p.renglones):
        return None
    if p.de_foto:
        trozos = [llano(t) for r in p.renglones for t in r.split()]
        if any(len(t) >= 6 and parecido(t, buscado) >= 0.8 for t in trozos):
            return Estado.SIN_LEER
    return Estado.NO_COINCIDE


def comparar(
    d: DatosFactura,
    titular: str,
    documento: str | None,
    empresa: bool,
    premio: str | None,
    valor: int | None,
    serial: str | None,
) -> list[Revision]:
    quien = _comprador(d, titular, documento, empresa)
    salida = [
        Revision(
            "comprador", "Está a nombre de quien rifa", quien, d.comprador if quien == Estado.NO_COINCIDE else None
        )
    ]
    if valor:
        si = Estado.SIN_LEER if d.total is None else Estado.COINCIDE if d.total == valor else Estado.NO_COINCIDE
        dice = formato_pesos(d.total, MONEDA) if d.total is not None and si == Estado.NO_COINCIDE else None
        salida.append(Revision("valor", "El valor del premio", si, dice))
    if premio:
        salida.append(Revision("producto", "El premio sale en la factura", _producto(d.papel, premio)))
    if serial and (del_serial := comparar_serial(d.papel, serial)) is not None:
        salida.append(Revision("serial", "El serial es el de la factura", del_serial))
    return salida


__all__ = ["DatosFactura", "comparar", "comparar_serial", "leer"]
