"""Lee la certificación bancaria y el certificado de Cámara de Comercio, y compara con lo que escribió el rifador.

    leer_banco(contenido, bancos, hoy) -> DatosBanco
    comparar_banco(datos, titular, documento, banco, tipo, numero) -> list[Revision]
    leer_camara(contenido, hoy) -> DatosCamara
    comparar_camara(datos, razon_social, nit, representante, cedula) -> list[Revision]

Reglas:
- Lo que no se alcanza a leer se dice («sin_leer») y lo mira una persona. Nunca se inventa ni se da por bueno.
- `no_coincide` solo sale cuando el documento dice otra cosa.
- Compara lo que dice el papel; no llama al banco ni a la Cámara. No prueba que el papel sea auténtico.
"""

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from enum import StrEnum
from typing import Any

from app.modulos.identidad import papel as papeles
from app.modulos.identidad.papel import MotivoPapel, Papel, no_sirve
from app.modulos.identidad.texto import contiene, llano, parecido

DIAS_VIGENCIA = 30


class Estado(StrEnum):
    COINCIDE = "coincide"
    NO_COINCIDE = "no_coincide"
    SIN_LEER = "sin_leer"


@dataclass(frozen=True)
class Revision:
    clave: str
    texto: str
    estado: Estado
    dice: str | None = None  # lo que dice el papel, cuando no es lo que se escribió

    def salida(self) -> dict[str, Any]:
        return {"clave": self.clave, "texto": self.texto, "estado": str(self.estado), "dice": self.dice}


# ---- Fechas ------------------------------------------------------------------------------------------------------

_MESES = ("ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC")
_MES = r"(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE|" + (
    "|".join(_MESES) + r")\b"
)
_FECHAS = (
    # 2026-12-05 · 2026/12/05
    (re.compile(r"\b(20\d\d)\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{1,2})\b"), lambda m: (m[1], m[2], m[3])),
    # 05/12/2026
    (re.compile(r"\b(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(20\d\d)\b"), lambda m: (m[3], m[2], m[1])),
    # 5 DE DICIEMBRE DE 2026 · (5) DIAS DEL MES DE DICIEMBRE DEL ANO 2026 · 05-DIC-2026
    (
        re.compile(
            r"\b(\d{1,2})\)?\s*(?:DIAS?\s*)?(?:DEL?\s*)?(?:MES\s*(?:DE\s*)?)?[-/.]?\s*"
            + _MES
            + r"\.?\s*[-/.,]?\s*(?:DEL?\s*)?(?:ANO\s*)?\(?(20\d\d)\b"
        ),
        lambda m: (m[3], _mes(m[2]), m[1]),
    ),
    # DICIEMBRE 5 DE 2026
    (
        re.compile(r"\b" + _MES + r"\.?\s*(\d{1,2})\s*,?\s*(?:DEL?\s*)?(20\d\d)\b"),
        lambda m: (m[3], _mes(m[1]), m[2]),
    ),
)
_EXPEDIDO = re.compile(r"EXPEDI|EXPIDE|EMISION|EMITID|GENERAD|FECHA DE (?:LA )?(?:CERTIFICACION|CONSULTA)")
_CERCA = 130  # letras después de «se expide…» en las que se busca la fecha


def _mes(nombre: str) -> int:
    return _MESES.index("SEP" if nombre.startswith("SET") else nombre[:3]) + 1


def fechas(plano: str) -> list[tuple[int, date]]:
    salida = []
    for patron, partes in _FECHAS:
        for m in patron.finditer(plano):
            try:
                salida.append((m.start(), date(*(int(x) for x in partes(m)))))
            except ValueError:
                continue
    return sorted(salida)


def expedido(p: Papel, hoy: date) -> date | None:
    """La fecha en que se expidió. Con la frase («se expide el…») vale cualquiera; sin ella, solo si es reciente:
    una fecha vieja suelta puede ser la de apertura de la cuenta o la de constitución."""
    todas = [(donde, f) for donde, f in fechas(p.plano) if f <= hoy + timedelta(days=1)]
    dichas = [f for m in _EXPEDIDO.finditer(p.plano) for donde, f in todas if 0 <= donde - m.start() <= _CERCA]
    recientes = [f for _, f in todas if (hoy - f).days <= DIAS_VIGENCIA]
    if recientes:
        return max(recientes)
    return max(dichas) if dichas else None


def _vigente(p: Papel, hoy: date) -> date | None:
    f = expedido(p, hoy)
    if f and (hoy - f).days > DIAS_VIGENCIA:
        no_sirve(
            MotivoPapel.VENCIDO,
            f"El documento es del {f:%d/%m/%Y}",
            f"Necesitamos uno de los últimos {DIAS_VIGENCIA} días.",
        )
    return f


# ---- Números y nombres -------------------------------------------------------------------------------------------

_NUMERO = re.compile(r"(?<![\dA-Z])\d(?:[\d.\-]*\d)?(?![\d])|(?<![\d.\-])\d{2,5}(?: \d{2,6}){1,4}(?![\d])")
_TAPADO = re.compile(r"[X*#]{2,}[\s\-X*#]*(\d{3,4})(?!\d)")


def _cifras(t: str) -> str:
    return re.sub(r"\D", "", t)


def numeros(p: Papel) -> list[tuple[int, str]]:
    """(renglón, solo cifras) de cada número del papel."""
    salida = []
    for i, r in enumerate(p.renglones):
        for m in _NUMERO.finditer(r):
            salida.append((i, _cifras(m[0])))
            salida += [(i, _cifras(x)) for x in m[0].split(" ") if " " in m[0]]
    return salida


def _casi(a: str, b: str) -> bool:
    """Una sola cifra distinta: en una foto pudo leerse mal."""
    return len(a) == len(b) and sum(x != y for x, y in zip(a, b, strict=True)) == 1


def _buscar(p: Papel, numero: str) -> Estado:
    """COINCIDE si está; SIN_LEER si en una foto hay uno casi igual; si no, NO_COINCIDE."""
    n = numero.lstrip("0")
    leidos = {x.lstrip("0") for _, x in numeros(p)}
    if n in leidos:
        return Estado.COINCIDE
    if p.de_foto and any(_casi(n, x) for x in leidos):
        return Estado.SIN_LEER
    return Estado.NO_COINCIDE


_SOCIEDAD = re.compile(
    r"(?:SOCIEDADPORACCIONESSIMPLIFICADA|SOCIEDADANONIMA|SAS|SA|LTDA|LIMITADA|SENC|SCA|EU|ESAL)?(?:BIC)?(?:ENLIQUIDACION)?$"
)


def _razon(nombre: str) -> str:
    """Sin «S.A.S.» ni sus variantes: cada papel las escribe distinto."""
    todo = llano(nombre)
    corta = _SOCIEDAD.sub("", todo)
    return corta if len(corta) >= 3 else todo


def _palabras(nombre: str) -> list[str]:
    return [t for t in re.findall(r"[A-Z]+", papeles.limpio(nombre)) if len(t) >= 3]


def _nombre_en(p: Papel, nombre: str) -> bool:
    """Todas las palabras del nombre en un renglón (o en dos seguidos), en cualquier orden: unos papeles ponen primero
    los apellidos. No basta con algunas: dos hermanos comparten los apellidos."""
    buscadas = _palabras(nombre)
    if len(buscadas) < 2:
        return False
    for i, r in enumerate(p.renglones):
        dichas = _palabras(" ".join((r, *p.renglones[i + 1 : i + 2])))
        if all(b in dichas or (p.de_foto and any(parecido(b, d) >= 0.8 for d in dichas)) for b in buscadas):
            return True
    return False


# ---- Certificación bancaria --------------------------------------------------------------------------------------

_DE_CUENTA = ("CUENTA", "AHORRO", "CORRIENTE", "DEPOSITO", "PRODUCTO")
_DICE_CERTIFICA = ("CERTIFICA", "HACECONSTAR", "CONSTANCIA", "REFERENCIABANCARIA")
_ES_CAMARA = "CAMARADECOMERCIO"


@dataclass(frozen=True)
class DatosBanco:
    papel: Papel = field(repr=False)
    banco: str | None
    tipo: str | None  # ahorros | corriente
    numero: str | None = field(repr=False)
    ultimos4: str | None
    expedida: date | None


def _es_banco(p: Papel, nombre: str) -> bool:
    n = llano(nombre)
    if len(n) < 4:  # «Nu»: tan corto que solo vale como palabra completa
        return re.search(rf"\b{re.escape(papeles.limpio(nombre))}\b", p.plano) is not None
    return n in p.llano


def _tipo(p: Papel) -> str | None:
    ahorros = "AHORRO" in p.llano
    corriente = re.search(r"CUENTAS?(?:DE|TIPO)?CORRIENTE|CTACTE|CORRIENTE(?:NO|NRO|NUMERO|\d)", p.llano) is not None
    return None if ahorros == corriente else "ahorros" if ahorros else "corriente"


def _numero_de_cuenta(p: Papel) -> str | None:
    """El número que está junto a «cuenta». Si hay dos distintos, ninguno: no se adivina."""
    opciones: list[str] = []
    ajenos = {
        _cifras(m[0]) for r in p.renglones for m in re.finditer(r"(?:NIT|C\.? ?C\.?|CEDULA)[^\d]{0,30}[\d.\-]+", r)
    }
    for i, n in numeros(p):
        cerca = llano(" ".join(p.renglones[max(0, i - 1) : i + 1]))
        parece = 9 <= len(n) <= 17 and n not in ajenos and not re.match(r"20\d\d[01]\d[0-3]\d", n)
        if parece and n not in opciones and any(x in cerca for x in _DE_CUENTA):
            opciones.append(n)
    enteras = [n for n in opciones if not any(n != otra and n in otra for otra in opciones)]
    return enteras[0] if len(enteras) == 1 else None


def leer_banco(contenido: bytes, bancos: list[str], hoy: date) -> DatosBanco:
    p = papeles.abrir(contenido)
    todo = p.llano
    if _ES_CAMARA in todo and "EXISTENCIAYREPRESENTACION" in todo:
        no_sirve(MotivoPapel.OTRO_DOCUMENTO, "Ese es el certificado de Cámara de Comercio", "Sube el del banco.")
    if not any(x in todo for x in _DE_CUENTA[:3]) or not any(contiene(todo, x) for x in _DICE_CERTIFICA):
        no_sirve(
            MotivoPapel.OTRO_DOCUMENTO,
            "Ese documento no es una certificación bancaria",
            "Pídela en la app o en la página de tu banco y sube el PDF.",
        )
    numero = _numero_de_cuenta(p)
    tapado = _TAPADO.search(p.plano)
    nombrados = [b for b in bancos if _es_banco(p, b)]
    return DatosBanco(
        papel=p,
        banco=nombrados[0] if len(nombrados) == 1 else None,
        tipo=_tipo(p),
        numero=numero,
        ultimos4=numero[-4:] if numero else tapado[1] if tapado else None,
        expedida=_vigente(p, hoy),
    )


def titular_en(p: Papel, titular: str, documento: str | None, empresa: bool) -> Estado:
    """El número del documento manda; si no sale (o sale tapado), el nombre completo."""
    base = _cifras((documento or "").split("-")[0])
    por_numero = _buscar(p, base) if base else Estado.NO_COINCIDE
    if por_numero == Estado.NO_COINCIDE and empresa and base:  # el NIT con el dígito de verificación pegado
        por_numero = _buscar(p, _cifras(documento or ""))
    if por_numero == Estado.COINCIDE:
        return Estado.COINCIDE
    if contiene(p.llano, _razon(titular), 0.92) if empresa else _nombre_en(p, titular):
        return Estado.COINCIDE
    return por_numero


def titular_del_banco(d: DatosBanco, titular: str, documento: str | None, empresa: bool) -> Estado:
    return titular_en(d.papel, titular, documento, empresa)


def comparar_banco(
    d: DatosBanco, titular: str, documento: str | None, empresa: bool, banco: str, tipo: str, numero: str
) -> list[Revision]:
    p = d.papel
    cuenta = _buscar(p, numero)
    if cuenta == Estado.NO_COINCIDE and d.numero is None:
        tapados = _TAPADO.findall(p.plano)
        cuenta = Estado.SIN_LEER if not tapados else _segun(any(numero.endswith(t) for t in tapados))
    otro = Estado.NO_COINCIDE if d.banco else Estado.SIN_LEER
    el_banco = Estado.COINCIDE if _es_banco(p, banco) else otro
    return [
        Revision("titular", "El titular eres tú", titular_del_banco(d, titular, documento, empresa)),
        Revision("banco", "El banco", el_banco, d.banco if el_banco == Estado.NO_COINCIDE else None),
        Revision(
            "tipo",
            "El tipo de cuenta",
            _segun(d.tipo == tipo) if d.tipo else Estado.SIN_LEER,
            d.tipo if d.tipo and d.tipo != tipo else None,
        ),
        Revision(
            "numero",
            "El número de la cuenta",
            cuenta,
            f"termina en {d.ultimos4}" if cuenta == Estado.NO_COINCIDE and d.ultimos4 else None,
        ),
        _fecha(d.expedida),
    ]


def _segun(bien: bool) -> Estado:
    return Estado.COINCIDE if bien else Estado.NO_COINCIDE


def _fecha(f: date | None) -> Revision:
    return Revision(
        "expedido",
        f"Es de los últimos {DIAS_VIGENCIA} días",
        Estado.COINCIDE if f else Estado.SIN_LEER,
        f"{f:%d/%m/%Y}" if f else None,
    )


# ---- Certificado de Cámara de Comercio ---------------------------------------------------------------------------

_NIT = re.compile(r"N\.? ?I\.? ?T\.?[^\d]{0,25}(\d{1,3}(?:[. ]?\d{3}){2})(?:\s?-\s?(\d))?(?!\d)")
# «NOMBRE, IDENTIFICACION Y DOMICILIO» es un título, no el dato: «nombre» solo cuenta con dos puntos.
_RAZON = re.compile(
    r"^(?:(?:NOMBRE|DENOMINACION) O )?RAZON SOCIAL\s*:?\s*(.*)$|^(?:NOMBRE|DENOMINACION)(?: SOCIAL)?\s*:\s*(.*)$"
)


@dataclass(frozen=True)
class DatosCamara:
    papel: Papel = field(repr=False)
    razon_social: str | None
    nit: str | None  # solo la base, sin dígito de verificación
    expedido: date | None


def leer_camara(contenido: bytes, hoy: date) -> DatosCamara:
    p = papeles.abrir(contenido)
    todo = p.llano
    if not contiene(todo, _ES_CAMARA, 0.9):
        no_sirve(
            MotivoPapel.OTRO_DOCUMENTO,
            "Ese documento no es de una Cámara de Comercio",
            "Sube el certificado de existencia y representación legal de tu empresa.",
        )
    if not contiene(todo, "REPRESENTACIONLEGAL", 0.9):
        no_sirve(
            MotivoPapel.OTRO_DOCUMENTO,
            "Ese certificado no dice quién representa a la empresa",
            "Necesitamos el de existencia y representación legal, con todas sus páginas.",
        )
    razon, desde = None, 0
    for i, r in enumerate(p.renglones):
        m = _RAZON.match(r)
        valor = (m[1] or m[2] or " ".join(p.renglones[i + 1 : i + 2])).strip(" :.-") if m else ""
        if len(llano(valor)) >= 3 and "CAMARADECOMERCIO" not in llano(valor):
            razon, desde = valor[:160], i
            break
    # El primer NIT después de la razón social es el de la empresa; los otros son de la Cámara o del revisor fiscal.
    m = _NIT.search(" ".join(p.renglones[desde:])) if razon else None
    return DatosCamara(p, razon, _cifras(m[1]) if m else None, _vigente(p, hoy))


def comparar_camara(
    d: DatosCamara, razon_social: str, nit: str, representante: str | None, cedula: str
) -> list[Revision]:
    p, base = d.papel, nit.split("-")[0]
    if d.nit == base:
        el_nit = Estado.COINCIDE
    elif d.nit and not (p.de_foto and _casi(d.nit, base)):
        el_nit = Estado.NO_COINCIDE
    else:
        esta = _buscar(p, base) == Estado.COINCIDE or _buscar(p, _cifras(nit)) == Estado.COINCIDE
        el_nit = Estado.COINCIDE if esta and not d.nit else Estado.SIN_LEER
    escrita = _razon(razon_social)
    if d.razon_social:
        dicha = _razon(d.razon_social)
        la_razon = _segun(dicha == escrita or parecido(dicha, escrita) >= 0.9 or dicha.startswith(escrita))
    else:
        la_razon = Estado.COINCIDE if contiene(p.llano, escrita, 0.92) else Estado.SIN_LEER
    quien = _buscar(p, cedula)
    if quien != Estado.COINCIDE and p.de_foto and representante and _nombre_en(p, representante):
        quien = Estado.SIN_LEER  # el nombre está; el número no se leyó bien
    return [
        Revision("nit", "El NIT", el_nit, d.nit if el_nit == Estado.NO_COINCIDE else None),
        Revision(
            "razon_social",
            "La razón social",
            la_razon,
            d.razon_social if la_razon == Estado.NO_COINCIDE else None,
        ),
        Revision("representante", "El representante legal", quien),
        _fecha(d.expedido),
    ]
