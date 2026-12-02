"""Sellador real con OpenTimestamps, con la biblioteca oficial y calendarios DOBLES: nunca toca la red.

Se salta si la biblioteca `opentimestamps` no está instalada (está pedida en INTEGRAR.md).
"""

from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

pytest.importorskip("opentimestamps")

from opentimestamps.core.notary import BitcoinBlockHeaderAttestation, PendingAttestation
from opentimestamps.core.op import OpSHA256
from opentimestamps.core.serialize import BytesDeserializationContext
from opentimestamps.core.timestamp import DetachedTimestampFile, Timestamp

from app.core import reloj
from app.modulos.transparencia import adaptadores, merkle, sellado
from app.modulos.transparencia.adaptadores.sello_ots import SelladorOpenTimestamps
from app.modulos.transparencia.modelos import Ancla, Huella, Lote
from tests.fabricas import ir_a
from tests.transparencia import ayudas

ALTURA = 978_416


class CalendarioDoble:
    """Imita `RemoteCalendar`: `submit` devuelve una atestación pendiente; `get_timestamp`, el bloque cuando «llega»."""

    def __init__(self, url: str, red: "RedDoble") -> None:
        self.url = url
        self.red = red

    def submit(self, digest: bytes, timeout: Any = None) -> Timestamp:
        if self.url in self.red.caidos:
            raise OSError("sin conexión (doble)")
        self.red.recibidos.append((self.url, digest))
        ts = Timestamp(digest)
        ts.attestations.add(PendingAttestation(self.url))
        return ts

    def get_timestamp(self, commitment: bytes, timeout: Any = None) -> Timestamp:
        self.red.consultas.append((self.url, commitment))
        ts = Timestamp(commitment)
        if self.red.confirmado:
            ts.ops.add(OpSHA256()).attestations.add(BitcoinBlockHeaderAttestation(ALTURA))
        else:
            ts.attestations.add(PendingAttestation(self.url))
        return ts


class RedDoble:
    def __init__(self) -> None:
        self.recibidos: list[tuple[str, bytes]] = []
        self.consultas: list[tuple[str, bytes]] = []
        self.caidos: set[str] = set()
        self.confirmado = False

    def fabrica(self, url: str) -> CalendarioDoble:
        return CalendarioDoble(url, self)


def _usar(red: RedDoble) -> SelladorOpenTimestamps:
    s = SelladorOpenTimestamps(fabrica_calendario=red.fabrica)
    adaptadores.usar(sellador=s)
    return s


def _ots(datos: bytes) -> DetachedTimestampFile:
    return DetachedTimestampFile.deserialize(BytesDeserializationContext(datos))


def test_solo_sale_una_huella_de_32_bytes_con_nonce(db: Session) -> None:
    red = RedDoble()
    _usar(red)
    ayudas.escena(db, tipo="loteria", cerrar=False)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    lote = db.scalars(select(Lote)).one()
    assert lote.estado == "sellando"
    urls = {u for u, _ in red.recibidos}
    assert len(urls) == 4  # los cuatro calendarios públicos del parámetro
    enviados = {d for _, d in red.recibidos}
    assert len(enviados) == 1  # la misma punta a todos
    punta = enviados.pop()
    assert len(punta) == 32 and punta != bytes.fromhex(lote.raiz)  # raíz + nonce, como el cliente oficial
    ancla = db.scalars(select(Ancla)).one()
    assert ancla.cadena == "bitcoin" and ancla.estado == "pendiente" and ancla.ots
    archivo = _ots(ancla.ots)
    assert archivo.file_digest == bytes.fromhex(lote.raiz)
    assert all(isinstance(a, PendingAttestation) for _, a in archivo.timestamp.all_attestations())


def test_upgrade_pasa_de_sellando_a_sellado_con_su_bloque(db: Session, cliente: TestClient) -> None:
    red = RedDoble()
    _usar(red)
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    # Antes de la revisión (30 min) no consulta.
    assert sellado.completar_sellos(db) == 0 and red.consultas == []
    ir_a(reloj.ahora() + timedelta(minutes=31))
    assert sellado.completar_sellos(db) == 0  # el calendario aún no tiene el bloque
    assert len(red.consultas) == 4
    db.commit()
    red.confirmado = True
    ir_a(reloj.ahora() + timedelta(minutes=31))
    assert sellado.completar_sellos(db) == 1
    db.commit()
    lote = db.scalars(select(Lote)).one()
    ancla = db.scalars(select(Ancla)).one()
    assert lote.estado == "sellado" and ancla.altura_block == ALTURA and ancla.estado == "confirmado"
    assert ancla.url and str(ALTURA) in ancla.url
    v = cliente.get(f"/verificador/{e.boletos[0].codigo_verificacion}/sello").json()
    assert v["resultado"] == "valido_sellado" and v["sello_publico"]["bloque"] == ALTURA
    assert v["sello_publico"]["ensayo"] is False


def test_el_ots_de_un_boleto_lleva_su_camino_de_merkle_hasta_el_bloque(db: Session, cliente: TestClient) -> None:
    red = RedDoble()
    red.confirmado = True
    _usar(red)
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    ir_a(reloj.ahora() + timedelta(minutes=31))
    sellado.completar_sellos(db)
    db.commit()
    b = e.boletos[2]
    h = db.scalar(select(Huella).where(Huella.boleto_id == b.id))
    lote = db.get(Lote, h.lote_id)
    datos = cliente.get(f"/verificador/{b.codigo_verificacion}/datos.json").content
    r = cliente.get(f"/verificador/{b.codigo_verificacion}/prueba.ots")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/vnd.opentimestamps.ots")
    archivo = _ots(r.content)
    # El .ots es del archivo de datos: su digest es el SHA-256 de datos.json (así lo verifica `ots verify`).
    import hashlib

    assert archivo.file_digest == hashlib.sha256(datos).digest() == bytes.fromhex(h.huella)
    # Siguiendo las operaciones se pasa por la raíz del lote y se llega al bloque.
    mensajes = set()

    def recorrer(ts: Timestamp) -> None:
        mensajes.add(ts.msg)
        for hijo in ts.ops.values():
            recorrer(hijo)

    recorrer(archivo.timestamp)
    assert bytes.fromhex(lote.raiz) in mensajes
    alturas = [
        a.height for _, a in archivo.timestamp.all_attestations() if isinstance(a, BitcoinBlockHeaderAttestation)
    ]
    assert alturas == [ALTURA]
    assert merkle.verificar(h.huella, h.prueba, lote.raiz)


def test_si_no_responden_suficientes_calendarios_el_lote_falla_y_se_reintenta(db: Session) -> None:
    red = RedDoble()
    red.caidos = {
        "https://alice.btc.calendar.opentimestamps.org",
        "https://bob.btc.calendar.opentimestamps.org",
        "https://finney.calendar.eternitywall.com",
    }
    _usar(red)
    ayudas.escena(db, tipo="loteria", cerrar=False)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    lote = db.scalars(select(Lote)).one()
    assert lote.estado == "falla" and "1 de 4" in (lote.ultimo_error or "")
    red.caidos = set()
    ir_a(lote.proximo_intento_en + timedelta(seconds=1))
    sellado.enviar_lotes(db)
    db.commit()
    db.refresh(lote)
    assert lote.estado == "sellando" and lote.intentos == 2


def test_acepta_otro_host_del_mismo_calendario(db: Session) -> None:
    """Visto en la prueba real: `ots.btc.catallaxy.com` responde con `btc.calendar.catallaxy.com`."""
    red = RedDoble()
    red.confirmado = True
    s = _usar(red)
    ts = Timestamp(b"\x22" * 32)
    ts.attestations.add(PendingAttestation("https://btc.calendar.catallaxy.com"))
    from opentimestamps.core.serialize import BytesSerializationContext

    ctx = BytesSerializationContext()
    DetachedTimestampFile(OpSHA256(), ts).serialize(ctx)
    resultado = s.completar("x", ctx.getbytes(), reloj.ahora(), sellado.ajustes(db))
    assert resultado.altura == ALTURA and red.consultas[0][0] == "https://btc.calendar.catallaxy.com"


def test_no_consulta_calendarios_que_no_estan_configurados(db: Session) -> None:
    red = RedDoble()
    s = _usar(red)
    ts = Timestamp(b"\x11" * 32)
    ts.attestations.add(PendingAttestation("https://calendario-desconocido.example"))
    from opentimestamps.core.serialize import BytesSerializationContext

    ctx = BytesSerializationContext()
    DetachedTimestampFile(OpSHA256(), ts).serialize(ctx)
    ajustes = sellado.ajustes(db)
    resultado = s.completar("x", ctx.getbytes(), reloj.ahora(), ajustes)
    assert resultado.altura is None and red.consultas == []
