"""Lee un correo sin creerle. No abre adjuntos ni enlaces, y no toca la base.

    leer(crudo) -> Lectura
        aviso        lo firmó el banco y se entiende
        codigo       el de Google para reenviar un correo
        sospechoso   se hace pasar por un aviso del banco, o lo es y algo no cuadra
        ajeno        cualquier otra cosa: no se guarda

De las seis revisiones, aquí van la firma y el remitente (`revisiones`); las otras cuatro necesitan saber qué se
esperaba y están en `transferencias`.

La firma (DKIM) tiene que ser del dominio exacto del banco, el mismo del remitente, y cubrir remitente, destinatario,
asunto, fecha, tipo de contenido y el cuerpo COMPLETO. Con eso nadie puede cambiar lo que dice un correo verdadero; que
no se use dos veces, ni el de otra cuenta, lo ven la huella, el destinatario y el destino.

Un dato que aparezca dos veces con valores distintos, en el texto o escondido en el HTML, no se escoge: es sospechoso.
"""

import email
import email.policy
import re
import unicodedata
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from email.message import Message
from email.utils import getaddresses, parsedate_to_datetime
from html.parser import HTMLParser
from typing import Any

import dkim
import dns.exception
import dns.resolver
from dkim.util import InvalidTagValueList, parse_tag_value

from app.modulos.breb import bancos
from app.modulos.breb.comun import huella, una_linea

TOPE = 512 * 1024
_TOPE_CABECERAS = 64 * 1024
_MAS_FIRMAS = 5
_MAS_PARTES = 20
_UNA_VEZ = ("from", "to", "subject", "date", "message-id", "content-type")
_A_LO_SUMO_UNA = ("sender", "mime-version", "content-transfer-encoding")
_FIRMADAS = {"from", "to", "subject", "date", "content-type"}
_SI_VIENEN = {"mime-version", "content-transfer-encoding"}
_CORREO = re.compile(r"[a-z0-9._%+\-]+@([a-z0-9\-]+(?:\.[a-z0-9\-]+)+)")
GOOGLE, DE_GOOGLE = "google.com", "forwarding-noreply@google.com"
_CODIGO = re.compile(r"(?<!\d)(\d{3}\s?\d{3}\s?\d{3})(?!\d)")
_ENLACE = re.compile(r"https?://\S+")

Dns = Callable[..., bytes | None]


class SinRespuesta(Exception):
    """No se pudo preguntar la firma ahora. No dice nada del correo: se intenta más tarde."""


class NoSirve(Exception):
    pass


@dataclass(frozen=True)
class Aviso:
    banco: str
    para: str  # el correo al que le avisó el banco
    valor: int
    hora: datetime
    destino: str
    comprobante: str
    nombre: str | None
    banco_origen: str | None = None


@dataclass(frozen=True)
class Lectura:
    clase: str  # aviso | codigo | sospechoso | ajeno
    revisiones: list[dict[str, Any]] = field(default_factory=list)
    aviso: Aviso | None = None
    banco: str | None = None
    remitente: str | None = None
    texto: str | None = None
    valor: int | None = None  # el que dice un sospechoso
    motivo: str | None = None
    mensaje: str | None = None  # huella del Message-ID
    huella: str | None = None  # huella de lo que firmó el banco
    codigo: str | None = None
    correos: tuple[str, ...] = ()  # los que nombra el correo de Google


def revision(clave: str, pasa: bool | None, detalle: str) -> dict[str, Any]:
    """`pasa` en None: no se alcanzó a mirar."""
    return {"clave": clave, "pasa": pasa, "detalle": detalle}


def consultar_dns(nombre: bytes, timeout: float = 5) -> bytes | None:
    try:
        respuesta = dns.resolver.resolve(nombre.decode("ascii"), "TXT", lifetime=timeout)
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
        return None
    except (dns.exception.DNSException, OSError) as e:
        raise SinRespuesta(type(e).__name__) from e
    except ValueError:
        return None
    return next((b"".join(r.strings) for r in respuesta), None)


# ---- por partes --------------------------------------------------------------------------------------------------


def partir(crudo: bytes) -> tuple[bytes, list[tuple[str, bytes]]]:
    """El correo con saltos de línea parejos y sus cabeceras. Lo que dos programas podrían entender distinto no pasa."""
    if len(crudo) > TOPE:
        raise NoSirve("El correo pesa demasiado.")
    if b"\x00" in crudo or b"\r" in crudo.replace(b"\r\n", b""):
        raise NoSirve("El correo viene dañado.")
    correo = re.sub(rb"\r?\n", b"\r\n", crudo)
    arriba, _, _ = correo.partition(b"\r\n\r\n")
    if len(arriba) > _TOPE_CABECERAS or re.search(rb"[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]", arriba):
        raise NoSirve("Las cabeceras del correo vienen dañadas.")
    cabeceras: list[tuple[str, bytes]] = []
    for linea in arriba.split(b"\r\n"):
        if linea[:1] in (b" ", b"\t"):
            if not cabeceras:
                raise NoSirve("Las cabeceras del correo vienen dañadas.")
            nombre, valor = cabeceras[-1]
            cabeceras[-1] = (nombre, valor + b"\r\n" + linea)
            continue
        partes = re.match(rb"([\x21-\x39\x3b-\x7e]+):(.*)", linea, re.S)
        if partes is None:
            raise NoSirve("Las cabeceras del correo vienen dañadas.")
        cabeceras.append((partes[1].decode("ascii").lower(), partes[2]))
    return correo, cabeceras


def valor(cabeceras: list[tuple[str, bytes]], nombre: str) -> str:
    return next((v.decode("utf-8", "replace").strip() for n, v in cabeceras if n == nombre), "")


def _exigir_una(cabeceras: list[tuple[str, bytes]]) -> None:
    nombres = [n for n, _ in cabeceras]
    for n in _UNA_VEZ:
        if nombres.count(n) != 1:
            raise NoSirve(f"El correo trae {nombres.count(n)} veces «{n}» y debe traerla una.")
    for n in _A_LO_SUMO_UNA:
        if nombres.count(n) > 1:
            raise NoSirve(f"El correo trae varias veces «{n}».")


def direccion(valor: str) -> str | None:
    """La única dirección de esa cabecera, en minúsculas. None si hay varias o no es clara."""
    direcciones = getaddresses([_parejo(valor)])
    if len(direcciones) != 1:
        return None
    sola = direcciones[0][1].lower()
    return sola if _CORREO.fullmatch(sola) else None


# ---- la firma ----------------------------------------------------------------------------------------------------


def _firma(correo: bytes, cabeceras: list[tuple[str, bytes]], dominio: str, exige: set[str], dns_: Dns) -> str | None:
    """None si la firma de ese dominio sirve; si no, por qué."""
    firmas = [v for n, v in cabeceras if n == "dkim-signature"]
    if not firmas:
        return "El correo no viene firmado."
    if len(firmas) > _MAS_FIRMAS:
        return "El correo trae demasiadas firmas."
    presentes = {n for n, _ in cabeceras}
    por_que = "Lo firmó otro dominio, no el del banco."
    for i, firma in enumerate(firmas):
        try:
            partes = {k.decode("ascii"): v for k, v in parse_tag_value(firma).items()}
        except (InvalidTagValueList, UnicodeDecodeError):
            continue
        if partes.get("d", b"").decode("ascii", "replace").strip().lower() != dominio:
            continue
        cubre = {x.strip().lower() for x in partes.get("h", b"").decode("ascii", "replace").split(":")}
        if "l" in partes:
            por_que = "La firma no cubre todo el correo."
        elif partes.get("a", b"").strip() not in (b"rsa-sha256", b"ed25519-sha256"):
            por_que = "La firma usa un método viejo."
        elif (exige | (_SI_VIENEN & presentes if exige == _FIRMADAS else set())) - cubre:
            por_que = "La firma no cubre todos los datos del correo."
        elif _comprobar(correo, i, dns_):
            return None
        else:
            por_que = "La firma del banco no corresponde a este correo."
    return por_que


def revisar_firma(correo: bytes, cabeceras: list[tuple[str, bytes]], dominio: str) -> str | None:
    """La misma revisión que se le hace a un aviso, para el guion `revisar_correo_banco`."""
    try:
        _exigir_una(cabeceras)
    except NoSirve as e:
        return str(e)
    return _firma(correo, cabeceras, dominio, _FIRMADAS, consultar_dns)


def _comprobar(correo: bytes, cual: int, dns_: Dns) -> bool:
    en_prueba = False

    def preguntar(nombre: bytes, timeout: float = 5) -> bytes | None:
        nonlocal en_prueba
        dicho = dns_(nombre, timeout=timeout)
        marcas = re.search(rb"(?:^|;)\s*t\s*=\s*([^;]*)", dicho or b"")
        en_prueba = marcas is not None and b"y" in marcas[1].replace(b" ", b"").split(b":")
        return dicho

    try:
        bien = dkim.DKIM(correo, minkey=1024, timeout=5).verify(idx=cual, dnsfunc=preguntar)
    except SinRespuesta:
        raise
    except Exception:  # cualquier rareza del correo es una firma que no sirve
        return False
    return bool(bien) and not en_prueba


# ---- el texto ----------------------------------------------------------------------------------------------------


class _Todo(HTMLParser):
    """TODO el texto, también el que no se ve: si alguien escondió otro valor, que se note."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.partes: list[str] = []
        self._callar = 0

    def handle_starttag(self, tag: str, attrs: Any) -> None:
        self._callar += tag in ("script", "style")
        if tag not in ("span", "b", "strong", "i", "em", "font", "a", "u"):
            self.partes.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style"):
            self._callar = max(0, self._callar - 1)

    def handle_data(self, data: str) -> None:
        if not self._callar:
            self.partes.append(data)


def _parejo(texto: str) -> str:
    sin_invisibles = "".join(c for c in texto if unicodedata.category(c) != "Cf")
    return " ".join(unicodedata.normalize("NFKC", sin_invisibles).split())


def leer_textos(mensaje: Message) -> list[str]:
    partes = [p for p in mensaje.walk() if not p.is_multipart()]
    if len(partes) > _MAS_PARTES or any(p.get_content_type() == "message/rfc822" for p in mensaje.walk()):
        raise NoSirve("El correo trae otros correos adentro.")
    salida = []
    for p in partes:
        if p.get_content_type() not in ("text/plain", "text/html") or p.get_content_disposition() == "attachment":
            continue
        contenido = p.get_payload(decode=True)
        if not isinstance(contenido, bytes):
            raise NoSirve("El texto del correo viene dañado.")
        try:
            texto = contenido.decode(p.get_content_charset("utf-8"))
        except (LookupError, UnicodeDecodeError) as e:
            raise NoSirve("El texto del correo no se puede leer.") from e
        if p.get_content_type() == "text/html":
            lector = _Todo()
            lector.feed(texto)
            lector.close()
            texto = "".join(lector.partes)
        salida.append(_parejo(texto))
    if any(p.defects for p in mensaje.walk()) or not any(salida):
        raise NoSirve("El correo no trae texto que se pueda leer.")
    return salida


def _hallados(expresion: re.Pattern[str], textos: Iterable[str]) -> set[str]:
    return {m[1].strip() for t in textos for m in expresion.finditer(t)}


def _unico(expresion: re.Pattern[str], textos: Iterable[str], que: str) -> str:
    hallados = {x.casefold(): x for x in _hallados(expresion, textos)}
    if len(hallados) != 1:
        raise NoSirve(f"El correo no dice {que}." if not hallados else f"El correo dice {que} dos veces, distinto.")
    return next(iter(hallados.values()))


def _aviso(formato: bancos.Formato, textos: list[str], para: str, fecha: datetime) -> Aviso:
    valores = {bancos.pesos(x) for x in _hallados(formato.valor, textos)}
    if len(valores) != 1 or None in valores:
        raise NoSirve("El correo dice valores distintos, o no se entiende cuánto llegó.")
    hora = fecha
    if formato.hora is not None:
        leida = bancos.hora(_unico(formato.hora, textos, "la hora"), formato.formatos_hora)
        if leida is None:
            raise NoSirve("No se entiende a qué hora llegó.")
        hora = leida
    nombres = _hallados(formato.nombre_de, textos) if formato.nombre_de else set()
    origen = _hallados(formato.banco_de, textos) if formato.banco_de else set()
    return Aviso(
        banco=formato.clave,
        para=para,
        valor=next(v for v in valores if v is not None),
        hora=hora,
        destino=_unico(formato.destino, textos, "a qué llave o cuenta llegó"),
        comprobante=una_linea(_unico(formato.comprobante, textos, "el comprobante"), 64),
        nombre=una_linea(next(iter(nombres)), 120) if len(nombres) == 1 else None,
        banco_origen=una_linea(next(iter(origen)), 60) if len(origen) == 1 else None,
    )


# ---- todo junto --------------------------------------------------------------------------------------------------


def leer(crudo: bytes, dns_: Dns | None = None) -> Lectura:
    """Nunca falla por culpa del correo: lo que no se entiende se descarta o queda sospechoso."""
    try:
        return _leer(crudo, dns_ or consultar_dns)
    except SinRespuesta:
        raise
    except Exception:
        return _sin_entender(crudo, "El correo no se entiende.")


def _sin_entender(crudo: bytes, motivo: str) -> Lectura:
    """No se sabe de quién dice ser. Solo importa si nombra a un banco conocido."""
    nombra = next((f for f in bancos.FORMATOS.values() if f.dominio.encode() in crudo[:_TOPE_CABECERAS]), None)
    if nombra is None:
        return Lectura("ajeno", motivo=motivo)
    return Lectura("sospechoso", [revision("firma", False, motivo)], banco=nombra.clave, motivo=motivo)


def _leer(crudo: bytes, dns_: Dns) -> Lectura:
    try:
        correo, cabeceras = partir(crudo)
    except NoSirve as e:
        return _sin_entender(crudo, str(e))
    remitente = direccion(valor(cabeceras, "from"))
    dominio = remitente.rpartition("@")[2] if remitente else ""
    if remitente == DE_GOOGLE:
        return _de_google(correo, cabeceras, dns_)
    formato = bancos.del_dominio(dominio)
    if formato is None:
        return _de_otro(correo, cabeceras, remitente)
    return _del_banco(formato, correo, cabeceras, remitente or "", dns_)


def _del_banco(
    formato: bancos.Formato, correo: bytes, cabeceras: list[tuple[str, bytes]], remitente: str, dns_: Dns
) -> Lectura:
    revisiones: list[dict[str, Any]] = []
    textos: list[str] = []
    aviso = None
    try:
        _exigir_una(cabeceras)
        falla = _firma(correo, cabeceras, formato.dominio, _FIRMADAS, dns_)
        motivo = falla
    except NoSirve as e:
        falla = motivo = str(e)
    revisiones.append(revision("firma", falla is None, falla or f"Lo firmó {formato.dominio}"))
    conocido = remitente in formato.remitentes
    revisiones.append(
        revision("remitente", conocido, remitente if conocido else f"{remitente} no es de los que usa el banco")
    )
    if not conocido:
        motivo = motivo or "No lo mandó una de las direcciones del banco."
    try:
        mensaje = email.message_from_bytes(correo, policy=email.policy.compat32)
        textos = leer_textos(mensaje)
        para = direccion(valor(cabeceras, "to"))
        if para is None:
            raise NoSirve("No se sabe a qué correo le avisó el banco.")
        aviso = _aviso(formato, textos, para, _fecha(cabeceras))
    except (NoSirve, ValueError, TypeError) as e:
        motivo = motivo or (str(e) if isinstance(e, NoSirve) else "El correo no se entiende.")
    firmado = [_parejo(valor(cabeceras, n)) for n in ("from", "to", "subject", "date")]
    datos = {
        "revisiones": revisiones,
        "banco": formato.clave,
        "remitente": remitente,
        "mensaje": huella(_parejo(valor(cabeceras, "message-id"))),
        "huella": huella(formato.clave, *firmado, *textos),
    }
    if motivo or aviso is None:
        dijo = {bancos.pesos(x) for x in _hallados(formato.valor, textos)} - {None}
        return Lectura(
            "sospechoso",
            motivo=motivo,
            texto=una_linea(" ".join(textos[:1]), 600) or None,
            valor=dijo.pop() if len(dijo) == 1 else None,
            **datos,  # type: ignore[arg-type]
        )
    return Lectura("aviso", aviso=aviso, valor=aviso.valor, **datos)  # type: ignore[arg-type]


def _fecha(cabeceras: list[tuple[str, bytes]]) -> datetime:
    fecha = parsedate_to_datetime(valor(cabeceras, "date"))
    return fecha if fecha.tzinfo else fecha.replace(tzinfo=UTC)


def _de_otro(correo: bytes, cabeceras: list[tuple[str, bytes]], remitente: str | None) -> Lectura:
    """Solo interesa si está escrito como el aviso de un banco conocido: alguien que se hace pasar por él."""
    try:
        textos = leer_textos(email.message_from_bytes(correo, policy=email.policy.compat32))
    except (NoSirve, ValueError, TypeError):
        textos = []
    for f in bancos.FORMATOS.values():
        valores = {v for x in _hallados(f.valor, textos) if (v := bancos.pesos(x))}
        if valores:
            de = una_linea(remitente or valor(cabeceras, "from"), 254)
            return Lectura(
                "sospechoso",
                [
                    revision("firma", False, f"No lo firmó {f.dominio}"),
                    revision("remitente", False, f"{de} no es de los que usa el banco"),
                ],
                banco=f.clave,
                remitente=de,
                texto=una_linea(textos[0], 600),
                valor=valores.pop() if len(valores) == 1 else None,
                motivo="Se hace pasar por el banco.",
                mensaje=huella(_parejo(valor(cabeceras, "message-id"))),
            )
    return Lectura("ajeno", remitente=remitente)


def _de_google(correo: bytes, cabeceras: list[tuple[str, bytes]], dns_: Dns) -> Lectura:
    """El código para confirmar el reenvío. No se abre su enlace: lo escribe una persona en su Gmail."""
    try:
        _exigir_una(cabeceras)
        if _firma(correo, cabeceras, GOOGLE, {"from", "to", "subject", "date"}, dns_):
            return Lectura("ajeno", remitente=DE_GOOGLE, motivo="No lo firmó Google.")
        mensaje = email.message_from_bytes(correo, policy=email.policy.default)
        asunto = _parejo(str(mensaje["subject"]))
        textos = [_ENLACE.sub(" ", t) for t in leer_textos(email.message_from_bytes(correo))]
    except (NoSirve, ValueError, TypeError) as e:
        return Lectura("ajeno", remitente=DE_GOOGLE, motivo=str(e))
    codigos = _hallados(_CODIGO, [asunto]) or _hallados(_CODIGO, textos)
    limpios = {re.sub(r"\D", "", c) for c in codigos}
    if len(limpios) != 1:
        return Lectura("ajeno", remitente=DE_GOOGLE, motivo="No se encontró el código.")
    nombrados = {m[0] for t in [asunto, *textos] for m in _CORREO.finditer(t.lower())}
    para = direccion(valor(cabeceras, "to"))
    return Lectura("codigo", remitente=DE_GOOGLE, codigo=limpios.pop(), correos=(para or "", *sorted(nombrados)))
