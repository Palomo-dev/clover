"""Un banco de ejemplo, sus correos firmados de verdad y la llave de Clover ya lista para cobrar."""

import math
import re
import secrets
import uuid
from base64 import b64encode, encodebytes
from dataclasses import dataclass
from datetime import datetime, timedelta
from email.utils import format_datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

import dkim
from sqlalchemy import func, select, text

from app.core import reloj
from app.modulos.boletos.modelos import NumeroRifa
from app.modulos.breb import transferencias
from app.modulos.breb.bancos import Extracto, Formato
from app.modulos.breb.modelos import BrebCorreo, BrebLlave, BrebTransferencia
from app.modulos.pagos.modelos import MovimientoContable
from tests.dinero_entrega.ayudas import Equipo, Persona, equipo
from tests.fabricas import crear_rifa, crear_rifador, crear_usuario

DOMINIO = "avisos.bancoejemplo.test"
REMITENTE = f"alertas@{DOMINIO}"
CORREO = "pagos.clover@gmail.com"
DIRECCION = "pagos@avisos.clover.test"
LLAVE = "@CLOVERPRUEBA"

EJEMPLO = Formato(
    clave="ejemplo",
    nombre="Banco de Ejemplo",
    dominio=DOMINIO,
    remitentes=frozenset({REMITENTE}),
    valor=re.compile(r"Recibiste (\$ ?[\d.,]+)"),
    destino=re.compile(r"en tu llave (@[A-Za-z0-9]+)"),
    comprobante=re.compile(r"Comprobante: (\w+)"),
    nombre_de=re.compile(r"De: (.+?) \|"),
    banco_de=re.compile(r"Banco: (.+?) \|"),
    hora=re.compile(r"Hora: (\d\d/\d\d/\d{4} \d\d:\d\d:\d\d)"),
    formatos_hora=("%d/%m/%Y %H:%M:%S",),
    extracto=Extracto(
        fecha="Fecha",
        valor="Valor",
        comprobante="Referencia",
        nombre="Descripción",
        formatos_fecha=("%d/%m/%Y",),
        separador=";",
    ),
    probado_con="inventado",
)


def _primo(bits: int) -> int:
    while True:
        n = secrets.randbits(bits) | (3 << (bits - 2)) | 1
        if all(n % p for p in (3, 5, 7, 11, 13, 17, 19, 23, 29, 31)) and all(
            pow(a, n - 1, n) == 1 for a in (2, 3, 5, 7, 11)
        ):
            return n


def _der(tipo: int, contenido: bytes) -> bytes:
    n = len(contenido)
    largo = bytes([n]) if n < 128 else bytes([0x80 | (k := (n.bit_length() + 7) // 8)]) + n.to_bytes(k, "big")
    return bytes([tipo]) + largo + contenido


def _enteros(*numeros: int) -> bytes:
    return _der(0x30, b"".join(_der(2, x.to_bytes(x.bit_length() // 8 + 1, "big")) for x in numeros))


@lru_cache
def claves(de: str = "banco") -> tuple[bytes, bytes]:
    """La privada (PEM) y lo que el dueño publica en su DNS. Se hacen al correr: no se guarda ninguna."""
    bits, e = (768 if de == "corta" else 1024), 65_537
    while True:
        p, q = _primo(bits // 2), _primo(bits // 2)
        if p != q and math.gcd(e, (p - 1) * (q - 1)) == 1:
            break
    n, d = p * q, pow(e, -1, (p - 1) * (q - 1))
    privada = _enteros(0, n, e, d, p, q, d % (p - 1), d % (q - 1), pow(q, -1, p))
    pem = b"-----BEGIN RSA PRIVATE " + b"KEY-----\n" + encodebytes(privada) + b"-----END RSA PRIVATE " + b"KEY-----\n"
    algoritmo = bytes.fromhex("300d06092a864886f70d0101010500")
    return pem, b"v=DKIM1; k=rsa; p=" + b64encode(_der(0x30, algoritmo + _der(3, b"\0" + _enteros(n, e))))


ZONA: dict[str, bytes] = {}


def dns(nombre: bytes, timeout: float = 5) -> bytes | None:
    n = nombre.decode().rstrip(".")
    if n in ZONA:
        return ZONA[n]
    de = {
        f"s1._domainkey.{DOMINIO}": "banco",
        "s1._domainkey.google.com": "google",
        "s1._domainkey.ladron.test": "ladron",
        f"s1._domainkey.{DOMINIO}.ladron.test": "ladron",
        f"s1._domainkey.otro.{DOMINIO}": "ladron",
    }.get(n)
    return claves(de)[1] if de else None


CUBRE = [b"from", b"to", b"subject", b"date", b"message-id", b"mime-version", b"content-type"]


def firmar(crudo: bytes, dominio: str = DOMINIO, clave: str = "banco", cubre: list[bytes] | None = None, **k: Any):
    sello = dkim.sign(
        crudo,
        b"s1",
        dominio.encode(),
        claves(clave)[0],
        canonicalize=(b"relaxed", b"relaxed"),
        include_headers=cubre or CUBRE,
        **k,
    )
    return sello + crudo


def texto_aviso(
    valor: str, hora: datetime, comprobante: str, nombre: str, destino: str = LLAVE, mensaje: str = ""
) -> str:
    local = reloj.en_zona(hora)
    return (
        f"Recibiste {valor} en tu llave {destino}. De: {nombre} | Banco: Nequi | Comprobante: {comprobante} "
        f"Hora: {local:%d/%m/%Y %H:%M:%S} {mensaje}"
    )


def correo(
    valor: int | str,
    hora: datetime | None = None,
    comprobante: str | None = None,
    nombre: str = "Laura Restrepo",
    *,
    destino: str = LLAVE,
    para: str = CORREO,
    de: str = f"Banco de Ejemplo <{REMITENTE}>",
    asunto: str = "Recibiste una transferencia",
    id_: str | None = None,
    html: str | None = None,
    mensaje: str = "",
    cuerpo: str | None = None,
    firmado: bool = True,
    **firma: Any,
) -> bytes:
    hora = hora or reloj.ahora()
    plata = valor if isinstance(valor, str) else f"$ {valor:,}".replace(",", ".")
    plano = cuerpo or texto_aviso(plata, hora, comprobante or uuid.uuid4().hex[:10].upper(), nombre, destino, mensaje)
    cabeceras = [
        f"From: {de}",
        f"To: {para}",
        f"Subject: {asunto}",
        f"Date: {format_datetime(hora)}",
        f"Message-ID: <{id_ or uuid.uuid4().hex}@{DOMINIO}>",
        "MIME-Version: 1.0",
    ]
    if html is None:
        cabeceras.append("Content-Type: text/plain; charset=utf-8")
        partes = plano
    else:
        cabeceras.append('Content-Type: multipart/alternative; boundary="raya"')
        partes = (
            f"--raya\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n{plano}\r\n"
            f"--raya\r\nContent-Type: text/html; charset=utf-8\r\n\r\n{html.replace('{plano}', plano)}\r\n--raya--"
        )
    crudo = ("\r\n".join(cabeceras) + "\r\n\r\n" + partes + "\r\n").encode()
    return firmar(crudo, **firma) if firmado else crudo


class Caja:
    def __init__(self, raiz: Path) -> None:
        self.raiz = raiz

    def llega(self, crudo: bytes, nombre: str | None = None) -> None:
        (self.raiz / "entrada" / (nombre or uuid.uuid4().hex)).write_bytes(crudo)

    def leer(self, db, *crudos: bytes) -> list[BrebTransferencia]:
        """Llegan y los lee el trabajo. Devuelve lo que quedó, en orden de llegada."""
        for c in crudos:
            self.llega(c)
        transferencias.leer_correos(db)
        db.expire_all()
        return list(db.scalars(select(BrebTransferencia).order_by(BrebTransferencia.leida_en)))


@dataclass
class Listo:
    eq: Equipo
    caja: Caja
    llave: BrebLlave
    correo: BrebCorreo


def poner(db, clave: str, valor: str) -> None:
    db.execute(text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = :c"), {"c": clave, "v": valor})
    db.commit()


def listo(db, caja: Caja) -> Listo:
    eq = equipo(db)
    for p in (eq.camila, eq.sofia):
        p.u.contrasena_huella = "x"  # entran al panel: a ellas les llegan los avisos de Finanzas
    antes = reloj.ahora() - timedelta(days=3)
    llave = BrebLlave(
        llave=LLAVE,
        titular="Clover",
        banco="ejemplo",
        cuenta_final="4821",
        estado="activa",
        propuesta_por=eq.camila.u.id,
        propuesta_en=antes,
        aprobada_por=eq.sofia.u.id,
        aprobada_en=antes,
    )
    suyo = BrebCorreo(
        correo=CORREO,
        proveedor="gmail",
        dueno="Camila Ríos",
        banco="ejemplo",
        destino_tipo="llave",
        destino=LLAVE,
        estado="activo",
        conectado_por=eq.camila.u.id,
        conectado_en=antes,
        aprobado_por=eq.sofia.u.id,
        aprobado_en=antes,
    )
    db.add_all([llave, suyo])
    db.commit()
    poner(db, "breb_activo", "true")
    return Listo(eq, caja, llave, suyo)


@dataclass
class Compra:
    rifa: Any
    persona: Persona
    reserva: str
    referencia: str
    transferencia: dict[str, Any]

    @property
    def valor(self) -> int:
        return self.transferencia["valor"]


def rifa_en_venta(db, precio: int = 80_000, **k: Any) -> Any:
    rifador, _ = crear_rifador(db)
    return crear_rifa(db, rifador, estado="en_venta", precio=precio, **k)


_documentos = iter(range(1_100_000_000, 1_200_000_000))


def persona(db, nombres: str = "Laura", apellidos: str = "Restrepo") -> Persona:
    return Persona(*crear_usuario(db, nombres=nombres, apellidos=apellidos, documento=str(next(_documentos))))


def reservar(cliente, rifa, quien: Persona, numeros: list[int]) -> str:
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros}, headers=quien.h)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def pedir(cliente, db, rifa=None, quien: Persona | None = None, numeros: tuple[int, ...] = (427, 512)) -> Compra:
    rifa = rifa or rifa_en_venta(db)
    quien = quien or persona(db)
    reserva = reservar(cliente, rifa, quien, list(numeros))
    r = cliente.post(f"/reservas/{reserva}/pagos", json={"medio": "bre_b"}, headers=quien.h)
    assert r.status_code == 201, r.text
    db.expire_all()
    return Compra(rifa, quien, reserva, r.json()["referencia"], r.json()["transferencia"])


def ver(cliente, c: Compra) -> dict[str, Any]:
    r = cliente.get(f"/pagos/{c.referencia}/transferencia", headers=c.persona.h)
    assert r.status_code == 200, r.text
    return r.json()


def numero(db, rifa, n: int) -> str:
    db.expire_all()
    return db.scalar(select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == n))


def saldo(db, cuenta: str) -> int:
    db.expire_all()
    m = MovimientoContable
    return int(
        db.scalar(select(func.coalesce(func.sum(m.debito - m.credito), 0)).where(m.cuenta == cuenta))  # type: ignore[attr-defined]
    )


def cuadra(db) -> bool:
    m = MovimientoContable
    debe, haber = db.execute(select(func.sum(m.debito), func.sum(m.credito))).one()
    return debe == haber


def aprobar(cliente, ap_id: str, quien: Persona):
    return cliente.post(f"/admin/aprobaciones/{ap_id}/aprobacion", json={}, headers=quien.h)
