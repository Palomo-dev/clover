"""Lo justo de MP4 para cortar: lee lo que escribe ffmpeg y dice dónde empieza y cuánto dura cada pedazo."""

import struct
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field


@dataclass
class Pista:
    tipo: str  # vide | soun
    escala: int
    duracion: int = 0  # la de cada muestra, si el pedazo no la trae
    ancho: int = 0
    alto: int = 0
    codec: str = ""


@dataclass
class Inicio:
    datos: bytes
    pistas: dict[int, Pista] = field(default_factory=dict)

    def de(self, tipo: str) -> Pista | None:
        return next((p for p in self.pistas.values() if p.tipo == tipo), None)


@dataclass
class Pedazo:
    datos: bytes
    tiempos: dict[str, tuple[float, float]]  # tipo -> (empieza, dura), en segundos


def _u32(b: bytes, i: int) -> int:
    return int(struct.unpack_from(">I", b, i)[0])


def _u64(b: bytes, i: int) -> int:
    return int(struct.unpack_from(">Q", b, i)[0])


def cajas(b: bytes, i: int = 0, fin: int | None = None) -> Iterator[tuple[bytes, int, int]]:
    """(tipo, dónde empieza su contenido, dónde termina)."""
    fin = len(b) if fin is None else fin
    while i + 8 <= fin:
        largo = _u32(b, i)
        if largo < 8 or i + largo > fin:
            raise ValueError("MP4 dañado.")
        yield b[i + 4 : i + 8], i + 8, i + largo
        i += largo


def _hija(b: bytes, tipo: bytes, i: int, fin: int) -> tuple[int, int]:
    for t, a, z in cajas(b, i, fin):
        if t == tipo:
            return a, z
    raise ValueError(f"Falta {tipo.decode()}.")


def leer_inicio(datos: bytes) -> Inicio:
    r = Inicio(datos)
    a, z = _hija(datos, b"moov", 0, len(datos))
    for t, i, f in cajas(datos, a, z):
        if t == b"trak":
            tk, _ = _hija(datos, b"tkhd", i, f)
            numero = _u32(datos, tk + (20 if datos[tk] else 12))
            mi, mf = _hija(datos, b"mdia", i, f)
            md, _ = _hija(datos, b"mdhd", mi, mf)
            hd, _ = _hija(datos, b"hdlr", mi, mf)
            p = Pista(datos[hd + 8 : hd + 12].decode(), _u32(datos, md + (20 if datos[md] else 12)))
            ni, nf = _hija(datos, b"minf", mi, mf)
            si, sf = _hija(datos, b"stbl", ni, nf)
            di, df = _hija(datos, b"stsd", si, sf)
            p.codec = "mp4a.40.2"
            if p.tipo == "vide":
                _, vi, vf = next(cajas(datos, di + 8, df))
                p.ancho, p.alto = struct.unpack_from(">HH", datos, vi + 24)
                ci, _ = _hija(datos, b"avcC", vi + 78, vf)
                p.codec = "avc1." + datos[ci + 1 : ci + 4].hex()
            r.pistas[numero] = p
    mi, mf = _hija(datos, b"mvex", a, z)
    for t, i, _ in cajas(datos, mi, mf):
        if t == b"trex" and _u32(datos, i + 4) in r.pistas:
            r.pistas[_u32(datos, i + 4)].duracion = _u32(datos, i + 12)
    return r


def _duracion(b: bytes, i: int, cada: int) -> int:
    """La de un `trun`: la suma de sus muestras, o `cada` una si no la dice."""
    banderas, cuantas = _u32(b, i) & 0xFFFFFF, _u32(b, i + 4)
    if not banderas & 0x100:
        return cada * cuantas
    i += 8 + 4 * bool(banderas & 0x1) + 4 * bool(banderas & 0x4)
    paso = 4 * sum(bool(banderas & x) for x in (0x100, 0x200, 0x400, 0x800))
    return sum(_u32(b, i + n * paso) for n in range(cuantas))


def leer_pedazo(datos: bytes, inicio: Inicio) -> Pedazo:
    a, z = _hija(datos, b"moof", 0, len(datos))
    tiempos = {}
    for t, i, f in cajas(datos, a, z):
        if t != b"traf":
            continue
        h, _ = _hija(datos, b"tfhd", i, f)
        banderas, p = _u32(datos, h) & 0xFFFFFF, inicio.pistas[_u32(datos, h + 4)]
        cada = p.duracion
        if banderas & 0x8:
            cada = _u32(datos, h + 8 + 8 * bool(banderas & 0x1) + 4 * bool(banderas & 0x2))
        d, _ = _hija(datos, b"tfdt", i, f)
        empieza = _u64(datos, d + 4) if datos[d] else _u32(datos, d + 4)
        dura = sum(_duracion(datos, k, cada) for t2, k, _ in cajas(datos, i, f) if t2 == b"trun")
        tiempos[p.tipo] = (empieza / p.escala, dura / p.escala)
    return Pedazo(datos, tiempos)


def leer(pedir: Callable[[int], bytes]) -> Iterator[Inicio | Pedazo]:
    """`pedir(n)` da n bytes exactos, o menos si se acabó. Primero sale el inicio y después los pedazos."""
    junto, inicio = b"", None
    while len(cabeza := pedir(8)) == 8:
        largo, tipo = _u32(cabeza, 0), cabeza[4:]
        cuerpo = pedir(largo - 8)
        if largo < 8 or len(cuerpo) != largo - 8:
            return  # se cortó a la mitad: ese pedazo no sirve
        if tipo not in (b"ftyp", b"moov", b"moof", b"mdat"):
            continue
        junto += cabeza + cuerpo
        if tipo == b"moov":
            inicio, junto = leer_inicio(junto), b""
            yield inicio
        elif tipo == b"mdat" and inicio:
            yield leer_pedazo(junto, inicio)
            junto = b""
