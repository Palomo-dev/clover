"""Leer una cédula: reconocer qué es, sacar cada dato, cruzar los dos lados y decir por qué no sirve.

Tres documentos: la cédula de ciudadanía amarilla (código de barras en el respaldo), la digital y la de extranjería
(zona de lectura mecánica en el respaldo). La regla es no inventar: lo que no se lee queda vacío, lo que se lee con
duda se marca, y si los dos lados no son de la misma cédula se rechaza.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import date
from enum import StrEnum

from app.modulos.identidad import barras, imagen, lugares, mecanica, rostro
from app.modulos.identidad import texto as txt
from app.modulos.identidad.imagen import Foto
from app.modulos.identidad.rechazos import Lado, Motivo, rechazar
from app.modulos.identidad.texto import Pagina, Renglon, contiene, llano, parecido


class Clase(StrEnum):
    AMARILLA = "amarilla"
    DIGITAL = "digital"
    EXTRANJERIA = "extranjeria"


class Origen(StrEnum):
    BARRAS = "codigo_barras"
    MECANICA = "zona_lectura_mecanica"
    IMPRESO = "texto_impreso"


@dataclass(frozen=True)
class Dato:
    valor: str
    seguridad: int
    origen: Origen


Datos = dict[str, Dato]


@dataclass(frozen=True)
class Cara:
    """Un lado de la cédula ya leído."""

    lado: Lado
    clase: Clase
    datos: Datos
    seguro: bool = False  # leyó el código de barras o una zona mecánica con todos sus dígitos
    retrato: Foto | None = field(default=None, repr=False)  # el rostro impreso, para compararlo; solo en memoria


@dataclass(frozen=True)
class Cedula:
    clase: Clase
    datos: Datos = field(default_factory=dict)
    documento_pb: int = 0  # qué tan segura es la lectura, en puntos básicos
    retrato: Foto | None = field(default=None, repr=False)

    @property
    def numero(self) -> str:
        return self.datos["numero_documento"].valor

    @property
    def nacimiento(self) -> date | None:
        d = self.datos.get("fecha_nacimiento")
        return date.fromisoformat(d.valor) if d else None


# ---- Qué documento es ----------------------------------------------------------------------------------------

_OTROS = {
    "LICENCIADECONDUCCION": "Es una licencia de conducción",
    "LICENCIADETRANSITO": "Es una licencia de tránsito",
    "TARJETADEIDENTIDAD": "Es una tarjeta de identidad",
    "TARJETAPROFESIONAL": "Es una tarjeta profesional",
    "LIBRETAMILITAR": "Es una libreta militar",
    "PASAPORTE": "Es un pasaporte",
    "PERMISOPORPROTECCIONTEMPORAL": "Es un permiso por protección temporal",
    "DOCUMENTOENTRAMITE": "Es la contraseña del trámite",
    "REGISTROCIVIL": "Es un registro civil",
}
_CLAVES = (
    "REPUBLICADECOLOMBIA", "CEDULADEEXTRANJERIA", "FECHADENACIMIENTO", "LUGARDENACIMIENTO", "REGISTRADORNACIONAL",
    "ICCOL", "ICC0L", *_OTROS,
)  # fmt: skip


def _reconocer(todo: str) -> tuple[Lado, Clase] | None:
    def hay(*textos: str) -> int:
        return sum(contiene(todo, t) for t in textos)

    if hay("CEDULADEEXTRANJERIA"):
        return Lado.FRENTE, Clase.EXTRANJERIA
    encabezado = hay("REPUBLICADECOLOMBIA", "CEDULADECIUDADANIA", "IDENTIFICACIONPERSONAL")
    if "NUIP" in todo and encabezado + hay("NACIONALIDAD", "FECHAYLUGARDEEXPEDICION", "FECHADEEXPIRACION") >= 2:
        return Lado.FRENTE, Clase.DIGITAL
    if encabezado >= 2 and hay("APELLIDOS", "NOMBRES"):
        return Lado.FRENTE, Clase.AMARILLA
    if re.search(r"[I1]CC[O0]L[0-9O]{6}", todo):
        return Lado.RESPALDO, Clase.DIGITAL
    if hay("FECHADENACIMIENTO", "LUGARDENACIMIENTO", "ESTATURA", "FECHAYLUGARDEEXPEDICION", "INDICEDERECHO") >= 2:
        return Lado.RESPALDO, Clase.AMARILLA
    return None


def _por_calidad(p: Pagina, lado: Lado, si_no: Motivo) -> None:
    """La foto no alcanzó: si se ve por qué, se dice; si no, el motivo general."""
    c = imagen.medir(p.foto)
    if c.luz < 45:
        rechazar(Motivo.OSCURA, lado)
    if c.reflejo > 0.05:
        rechazar(Motivo.REFLEJO, lado)
    if c.nitidez < 45 and len(p.renglones) >= 3:  # sin nada escrito no se sabe si está borrosa o es una mesa
        rechazar(Motivo.BORROSA, lado)
    rechazar(si_no, lado)


# ---- Sacar los datos impresos --------------------------------------------------------------------------------

_ROTULOS = (
    "REPUBLICADECOLOMBIA", "IDENTIFICACIONPERSONAL", "CEDULADECIUDADANIA", "CEDULADEEXTRANJERIA", "APELLIDOS",
    "NOMBRES", "NACIONALIDAD", "ESTATURA", "FECHADENACIMIENTO", "LUGARDENACIMIENTO", "FECHAYLUGARDEEXPEDICION",
    "FECHADEEXPIRACION", "FECHADEEXPEDICION", "FECHADEVENCIMIENTO", "INDICEDERECHO", "REGISTRADORNACIONAL", "CEDULADE",
    "CIUDADANIA", "MIGRACION",
)  # fmt: skip
_ROTULOS_CORTOS = {"SEXO", "GS", "GSRH", "FIRMA", "NUMERO", "NUIP", "RH", "VENCE", "NO"}


def _es_rotulo(r: Renglon) -> bool:
    t = r.llano
    return t in _ROTULOS_CORTOS or any(abs(len(t) - len(x)) <= 3 and parecido(t, x) >= 0.82 for x in _ROTULOS)


def _rotulo(p: Pagina, *nombres: str) -> Renglon | None:
    mejor, nota = None, 0.8
    for r in p.renglones:
        for n in nombres:
            v = parecido(r.llano, n)
            if v > nota:
                mejor, nota = r, v
    return mejor


def _junto(p: Pagina, rotulo: Renglon | None, arriba: bool, renglones: int = 1) -> list[Renglon]:
    """Lo que está pegado encima (amarilla) o debajo (digital) de un rótulo, de cerca a lejos."""
    if rotulo is None:
        return []
    salida: list[Renglon] = []
    borde, alto = (rotulo.y1 if arriba else rotulo.y2), rotulo.alto
    candidatos = [
        r
        for r in p.renglones
        if r is not rotulo
        and min(r.x2, rotulo.x2 + 2 * alto) - max(r.x1, rotulo.x1 - 2 * alto) > 0
        and (r.medio < rotulo.y1 if arriba else r.medio > rotulo.y2)
    ]
    for r in sorted(candidatos, key=lambda r: abs(r.medio - rotulo.medio)):
        lejos = (borde - r.y2) if arriba else (r.y1 - borde)
        if lejos > 1.6 * max(alto, r.alto) or _es_rotulo(r) or len(salida) == renglones:
            break
        salida.append(r)
        borde, alto = (r.y1 if arriba else r.y2), max(alto, r.alto)
    return salida


def _nombre_impreso(rs: list[Renglon]) -> Dato | None:
    if not rs:
        return None
    t = " ".join(re.sub(r"[^A-ZÁÉÍÓÚÜÑ' -]", " ", rs[0].texto.translate(str.maketrans("015", "OIS"))).split())
    if len(llano(t)) < 2:
        return None
    return Dato(t, min(96, rs[0].seguridad), Origen.IMPRESO)


def _numero_impreso(p: Pagina) -> Dato | None:
    """El número con puntos («1.017.234.567»). Entre varios, el de letra más grande."""
    mejor: tuple[float, Dato] | None = None
    for r in p.renglones:
        for m in re.finditer(r"(?<![A-Z0-9])[0-9OIL][0-9OIL.,' ]{4,14}[0-9OIL](?![A-Z0-9])", r.texto):
            crudo = m[0].translate(str.maketrans("OIL", "011"))
            solo = re.sub(r"\D", "", crudo)
            con_puntos = bool(re.fullmatch(r"\d{1,3}([.,' ]+\d{3}){1,3}", crudo.strip()))
            if not 6 <= len(solo) <= 10 or solo[0] == "0" or not (con_puntos or len(solo) >= 7):
                continue
            peso = r.alto * (2 if con_puntos else 1)
            if mejor is None or peso > mejor[0]:
                mejor = peso, Dato(solo, min(97 if con_puntos else 88, r.seguridad), Origen.IMPRESO)
    return mejor[1] if mejor else None


_UNEN = {"DE", "DEL", "LA", "LAS", "LOS", "Y", "SAN", "SANTA", "VAN", "VON", "DA", "DI", "DOS", "MC"}


def _partir(todo: str) -> tuple[str, str | None, bool]:
    """«DE LA CRUZ PÉREZ» → («DE LA CRUZ», «PÉREZ»). El tercer valor: si la división es segura."""
    grupos: list[str] = []
    suelto: list[str] = []
    for palabra in todo.split():
        suelto.append(palabra)
        if palabra not in _UNEN:
            grupos.append(" ".join(suelto))
            suelto = []
    if suelto:
        grupos.append(" ".join(suelto))
    if not grupos:
        return "", None, False
    return grupos[0], " ".join(grupos[1:]) or None, len(grupos) <= 2


def _poner_nombres(datos: Datos, apellidos: Dato | None, nombres: Dato | None) -> None:
    for todo, primero, segundo in (
        (apellidos, "primer_apellido", "segundo_apellido"),
        (nombres, "primer_nombre", "segundo_nombre"),
    ):
        if todo is None:
            continue
        a, b, seguro = _partir(todo.valor)
        if not a:
            continue
        nota = todo.seguridad if seguro else min(todo.seguridad, 80)
        datos[primero] = replace(todo, valor=a, seguridad=nota)
        if b:
            datos[segundo] = replace(todo, valor=b, seguridad=nota)


def _poner_lugar(datos: Datos, que: str, texto: str, seguridad: int) -> None:
    encontrado = lugares.lugar(texto)
    if encontrado is None:
        return
    clave = f"{que}_municipio" if encontrado.municipio else f"{que}_pais"
    nota = min(96, seguridad) if encontrado.exacto else min(78, seguridad)
    datos[clave] = Dato(encontrado.municipio or encontrado.pais or "", nota, Origen.IMPRESO)


def _poner_fecha(datos: Datos, campo: str, rs: list[Renglon]) -> str:
    """Guarda la fecha y devuelve lo que queda del texto (ahí viene el lugar de expedición)."""
    todo = " ".join(r.texto for r in rs)
    hallada = lugares.fecha(todo)
    if hallada is None:
        return ""
    cuando, (a, b) = hallada
    datos[campo] = Dato(cuando.isoformat(), min([96, *(r.seguridad for r in rs)]), Origen.IMPRESO)
    return (todo[b:] or todo[:a]).strip(" .,-")


def _impresos(p: Pagina, arriba: bool) -> Datos:
    """Fechas, lugares y sexo por su rótulo. Vale para la amarilla (dato encima) y las otras (dato debajo)."""
    datos: Datos = {}

    def de(*rotulos: str, renglones: int = 1) -> list[Renglon]:
        rs = _junto(p, _rotulo(p, *rotulos), arriba, renglones)
        return rs[::-1] if arriba else rs

    nace = p.renglones and _rotulo(p, "FECHADENACIMIENTO")
    if nace:
        # En la amarilla la fecha va al lado del rótulo, en el mismo renglón o pegada a él.
        mismos = [r for r in p.renglones if abs(r.medio - nace.medio) < 1.2 * nace.alto and lugares.fecha(r.texto)]
        _poner_fecha(datos, "fecha_nacimiento", mismos[:1] or de("FECHADENACIMIENTO"))
    if rs := de("LUGARDENACIMIENTO", renglones=2):
        rs = [r for r in rs if not lugares.fecha(r.texto)]
        _poner_lugar(datos, "nacimiento", " ".join(r.texto for r in rs), min((r.seguridad for r in rs), default=0))
        if not ({"nacimiento_municipio", "nacimiento_pais"} & set(datos)):
            for r in rs:
                _poner_lugar(datos, "nacimiento", r.texto, min(80, r.seguridad))
    if rs := de("FECHAYLUGARDEEXPEDICION", "FECHADEEXPEDICION"):
        donde = _poner_fecha(datos, "expedicion_fecha", rs)
        if donde:
            _poner_lugar(datos, "expedicion", donde, rs[0].seguridad)
    # La amarilla no vence: ese rótulo solo existe en las otras.
    if not arriba and (rs := de("FECHADEEXPIRACION", "FECHADEVENCIMIENTO")):
        _poner_fecha(datos, "vencimiento_documento", rs)
    if (rs := de("SEXO")) and rs[0].llano in ("M", "F"):
        genero = "femenino" if rs[0].llano == "F" else "masculino"
        datos["genero"] = Dato(genero, min(95, rs[0].seguridad), Origen.IMPRESO)
    return datos


# ---- Un lado -------------------------------------------------------------------------------------------------


def _abrir(foto: Foto, lado: Lado, extra: Callable[[Foto], object | None] | None = None) -> tuple[Pagina, Clase]:
    p = txt.leer(foto, _CLAVES)
    otro = next((nombre for clave, nombre in _OTROS.items() if contiene(p.todo, clave, 0.9)), None)
    if otro:
        rechazar(Motivo.OTRO_DOCUMENTO, lado, f"{otro}. Necesitamos tu cédula de ciudadanía o de extranjería.")
    que = _reconocer(p.todo)
    if que is None:
        _por_calidad(p, lado, Motivo.NO_ES_CEDULA)
        raise AssertionError  # pragma: no cover
    if que[0] != lado:
        rechazar(Motivo.LADO_EQUIVOCADO, lado)
    return p, que[1]


def leer_frente(foto: Foto) -> Cara:
    p, clase = _abrir(foto, Lado.FRENTE)
    x1, y1, x2, y2 = p.zona()
    if imagen.medir(imagen.recortar(p.foto, (x1, y1, x2, y2))).color < 9:
        rechazar(Motivo.FOTOCOPIA, Lado.FRENTE)
    arriba = clase == Clase.AMARILLA
    datos = {} if arriba else _impresos(p, arriba=False)
    if numero := _numero_impreso(p):
        datos["numero_documento"] = numero
    _poner_nombres(
        datos,
        _nombre_impreso(_junto(p, _rotulo(p, "APELLIDOS"), arriba)),
        _nombre_impreso(_junto(p, _rotulo(p, "NOMBRES"), arriba)),
    )
    if not {"numero_documento", "primer_apellido", "primer_nombre"} <= set(datos):
        _por_calidad(p, Lado.FRENTE, Motivo.INCOMPLETA)
    impresas = rostro.caras(p.foto)
    if not impresas:
        rechazar(Motivo.SIN_FOTO, Lado.FRENTE)
    return Cara(Lado.FRENTE, clase, datos, retrato=rostro.retrato(p.foto, impresas[0]))


def _de_barras(b: barras.DatosBarras) -> Datos:
    crudos = {
        "numero_documento": b.numero,
        "primer_nombre": b.primer_nombre,
        "segundo_nombre": b.segundo_nombre,
        "primer_apellido": b.primer_apellido,
        "segundo_apellido": b.segundo_apellido,
        "genero": b.genero,
        "fecha_nacimiento": b.fecha_nacimiento.isoformat(),
    }
    return {c: Dato(v, 99, Origen.BARRAS) for c, v in crudos.items() if v}


def _de_mecanica(m: mecanica.DatosMecanica) -> Datos:
    nota = 99 if m.completa else 96  # nacimiento y vencimiento siempre traen su dígito comprobado
    datos: Datos = {
        "fecha_nacimiento": Dato(m.fecha_nacimiento.isoformat(), 99, Origen.MECANICA),
        "vencimiento_documento": Dato(m.vencimiento.isoformat(), 99, Origen.MECANICA),
    }
    if m.numero:
        datos["numero_documento"] = Dato(m.numero, nota, Origen.MECANICA)
    if m.genero:
        datos["genero"] = Dato(m.genero, nota, Origen.MECANICA)
    _poner_nombres(
        datos,
        Dato(m.apellidos, nota, Origen.MECANICA) if m.apellidos else None,
        Dato(m.nombres, nota, Origen.MECANICA) if m.nombres else None,
    )
    if m.extranjeria and m.pais in lugares.PAIS_POR_CODIGO:
        datos["nacimiento_pais"] = Dato(lugares.PAIS_POR_CODIGO[m.pais], 85, Origen.MECANICA)
    return datos


# «A-1500150-00123456-M-0079123456-20081231»: el renglón pequeño junto al código de barras.
_PIE = re.compile(r"[-\s.]([MF])[-\s.]*(\d{8,10})[-\s.]+((?:19|20)\d{6})")


def leer_respaldo(foto: Foto, hoy: date) -> Cara:
    codigo, _ = barras.buscar(foto)
    if codigo:
        # El código solo ya dice que es una cédula amarilla. El texto agrega los lugares y la expedición.
        impresos = _impresos(txt.leer(foto, _CLAVES), arriba=True)
        return Cara(Lado.RESPALDO, Clase.AMARILLA, {**impresos, **_de_barras(codigo)}, seguro=True)
    p, clase = _abrir(foto, Lado.RESPALDO)
    if clase == Clase.AMARILLA:
        datos = _impresos(p, arriba=True)
        pie = _PIE.search(" ".join(r.texto for r in p.renglones))
        if pie:
            datos["numero_documento"] = Dato(pie[2].lstrip("0"), 90, Origen.IMPRESO)
            datos["genero"] = Dato("femenino" if pie[1] == "F" else "masculino", 92, Origen.IMPRESO)
        if not {"numero_documento", "fecha_nacimiento"} <= set(datos):
            _por_calidad(p, Lado.RESPALDO, Motivo.INCOMPLETA)
        return Cara(Lado.RESPALDO, clase, datos)
    m = mecanica.interpretar((r.texto for r in sorted(p.renglones, key=lambda r: r.medio)), hoy)
    if m is None or not m.numero:
        _por_calidad(p, Lado.RESPALDO, Motivo.INCOMPLETA)
        raise AssertionError  # pragma: no cover
    return Cara(Lado.RESPALDO, Clase.EXTRANJERIA if m.extranjeria else clase, _de_mecanica(m), seguro=m.completa)


# ---- Los dos lados -------------------------------------------------------------------------------------------


def _un_digito(a: str, b: str) -> bool:
    return len(a) == len(b) and sum(x != y for x, y in zip(a, b, strict=True)) == 1


def _nombre_completo(d: Datos) -> str:
    claves = ("primer_apellido", "segundo_apellido", "primer_nombre", "segundo_nombre")
    return " ".join(d[c].valor for c in claves if c in d)


def unir(frente: Cara, respaldo: Cara, hoy: date) -> Cedula:
    if frente.clase != respaldo.clase:
        rechazar(Motivo.LADOS_DISTINTOS, None, "Toma las dos fotos de tu misma cédula otra vez.")
    f, r = frente.datos, respaldo.datos
    # Cuánto se parecen los nombres de los dos lados (en la amarilla, sin código de barras, el respaldo no los trae).
    nombres = parecido(_nombre_completo(f), _nombre_completo(r)) if "primer_apellido" in r else None
    if frente.clase != Clase.EXTRANJERIA:
        a, b = f["numero_documento"].valor, r["numero_documento"].valor
        # Un solo dígito distinto con el mismo nombre es una letra mal leída: manda el lado con código.
        if a != b and not (respaldo.seguro and _un_digito(a, b) and (nombres or 0) >= 0.85):
            rechazar(Motivo.LADOS_DISTINTOS, None)
    if nombres is not None and nombres < 0.6:
        rechazar(Motivo.LADOS_DISTINTOS, None, "Los nombres no coinciden. Toma las dos fotos de tu cédula otra vez.")

    datos: Datos = dict(f)
    for campo, dato in r.items():
        previo = datos.get(campo)
        if previo is None:
            datos[campo] = dato
        elif llano(previo.valor) == llano(dato.valor):
            # Los dos lados dicen lo mismo: vale la escritura impresa, que trae las tildes y la eñe.
            datos[campo] = Dato(previo.valor, max(dato.seguridad, 98), dato.origen)
        elif dato.seguridad >= previo.seguridad:
            parecidos = campo.startswith(("primer_", "segundo_")) and parecido(previo.valor, dato.valor) >= 0.8
            con_ene = parecidos and "Ñ" in previo.valor and len(previo.valor) >= len(dato.valor)
            datos[campo] = replace(previo, seguridad=90) if con_ene else dato
    if frente.clase == Clase.EXTRANJERIA and "numero_documento" in f:
        datos["numero_documento"] = f["numero_documento"]  # la zona mecánica trae el de la tarjeta, no el de la persona
    if "primer_apellido" in r and "segundo_apellido" not in r:
        _quitar_si_sobra(datos, "segundo_apellido", respaldo)
    if "primer_nombre" in r and "segundo_nombre" not in r:
        _quitar_si_sobra(datos, "segundo_nombre", respaldo)
    _coherentes(datos, hoy)
    vence = datos.get("vencimiento_documento")
    if vence and date.fromisoformat(vence.valor) < hoy:
        rechazar(Motivo.VENCIDA, None)
    notas = [datos[c].seguridad for c in ("numero_documento", "primer_apellido", "primer_nombre", "fecha_nacimiento")]
    base = 9500 if respaldo.seguro else 8300
    return Cedula(frente.clase, datos, min(9900, base + min(notas) * 4), frente.retrato)


def _quitar_si_sobra(datos: Datos, campo: str, respaldo: Cara) -> None:
    """El código de barras dice que no tiene segundo nombre o apellido: lo impreso se partió mal."""
    primero = campo.replace("segundo", "primer")
    if respaldo.seguro and respaldo.clase == Clase.AMARILLA and campo in datos:
        junto = f"{datos[primero].valor} {datos[campo].valor}"
        if llano(junto) == llano(respaldo.datos[primero].valor):
            datos[primero] = replace(datos[primero], valor=junto)
        del datos[campo]


def _coherentes(datos: Datos, hoy: date) -> None:
    """Una fecha imposible es una fecha mal leída: se quita para que la persona la escriba."""

    def cuando(campo: str) -> date | None:
        d = datos.get(campo)
        return date.fromisoformat(d.valor) if d else None

    nacio, expedida = cuando("fecha_nacimiento"), cuando("expedicion_fecha")
    if nacio and not (date(1900, 1, 1) <= nacio <= hoy):
        del datos["fecha_nacimiento"]
        nacio = None
    if expedida and (expedida > hoy or (nacio and expedida.year - nacio.year < 17)):
        del datos["expedicion_fecha"]
