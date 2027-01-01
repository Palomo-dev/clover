"""La transmisión real: señales, avisos firmados, grabación y audiencia, con un Mux imitado que nunca toca la red."""

import hashlib
import hmac
import json
import time
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.notificador_correo import Respuesta
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.transparencia import adaptadores, senales, sorteo, transmision
from app.modulos.transparencia.adaptadores import transmision_mux
from app.modulos.transparencia.modelos import EventoTransmision, Huella, PresenciaTransmision, Transmision
from tests.fabricas import ir_a
from tests.transparencia import ayudas

SECRETO = "secreto-de-prueba-de-los-avisos"
VIDEO = [b"un sorteo ", b"de verdad"]


class MuxImitado:
    def __init__(self) -> None:
        self.senales: dict[str, dict[str, Any]] = {}
        self.pedidos: list[tuple[str, str]] = []
        self.cuerpos: list[dict[str, Any]] = []
        self.grabaciones: list[dict[str, Any]] = []
        self.caido = False
        self.fallan_despues_de: int | None = None
        self.rechazo: tuple[int, str] | None = None

    def pedir(self, metodo: str, url: str, cabeceras: dict[str, str], cuerpo: bytes, timeout: float) -> Respuesta:
        assert url.startswith("https://api.mux.com/video/v1/") and cabeceras["Authorization"].startswith("Basic ")
        ruta = url.removeprefix("https://api.mux.com/video/v1")
        self.pedidos.append((metodo, ruta))
        if self.caido:
            raise OSError("sin conexión")
        if self.rechazo:
            estado, texto = self.rechazo
            return Respuesta(estado, json.dumps({"error": {"type": "invalid", "messages": [texto]}}).encode())
        if metodo == "POST":
            if self.fallan_despues_de is not None and len(self.senales) >= self.fallan_despues_de:
                return Respuesta(500)
            pedido = json.loads(cuerpo)
            self.cuerpos.append(pedido)
            n = len(self.senales) + 1
            self.senales[f"s{n}"] = {
                "id": f"s{n}",
                "stream_key": f"clave-secreta-{n}",
                "status": "idle",
                "playback_ids": [{"id": f"ver{n}", "policy": "public"}],
                "passthrough": pedido["passthrough"],
                "test": pedido["test"],
                "simulcast_targets": [{**t, "status": "idle"} for t in pedido.get("simulcast_targets", [])],
            }
            return self._si(self.senales[f"s{n}"])
        if ruta.startswith("/assets"):
            ref = ruta.split("live_stream_id=")[1].split("&")[0]
            return self._si([g for g in self.grabaciones if g["live_stream_id"] == ref])
        ref = ruta.split("/")[2]
        if metodo == "PUT":
            assert ruta.endswith("/disable")
            self.senales[ref]["status"] = "disabled"
        return self._si(self.senales[ref])

    @staticmethod
    def _si(datos: Any) -> Respuesta:
        return Respuesta(200, json.dumps({"data": datos}).encode())

    def grabar(self, ref: str, desde: datetime, segundos: float, estado: str = "ready", mp4: str = "ready") -> str:
        ident = f"a{len(self.grabaciones) + 1}"
        self.grabaciones.append(
            {
                "id": ident,
                "live_stream_id": ref,
                "status": estado,
                "duration": segundos,
                "created_at": str(int(desde.timestamp())),
                "recording_times": [{"started_at": desde.isoformat(), "duration": segundos}],
                "playback_ids": [{"id": f"ver-{ident}"}],
                "static_renditions": {"files": [{"name": "highest.mp4", "ext": "mp4", "status": mp4}]},
            }
        )
        return ident


@pytest.fixture
def mux(monkeypatch: pytest.MonkeyPatch) -> Iterator[MuxImitado]:
    for clave, valor in {
        "MUX_TOKEN_ID": "id-de-prueba",
        "MUX_TOKEN_SECRETO": "token-de-prueba",
        "MUX_SECRETO_AVISOS": SECRETO,
        "MUX_GRATIS": "true",
        "YOUTUBE_CLAVE": "clave-youtube",
        "FACEBOOK_CLAVE": "clave-facebook",
    }.items():
        monkeypatch.setenv(f"CLOVER_{clave}", valor)
    transmision_mux.config_mux.cache_clear()
    m = MuxImitado()
    adaptadores.usar(transmisor=transmision_mux.TransmisorMux(m.pedir, lambda url: iter(VIDEO)))
    yield m
    transmision_mux.config_mux.cache_clear()


def _tx(db: Session, e: ayudas.Escena) -> Transmision:
    db.expire_all()
    s = sorteo.sorteo_actual(db, e.rifa.id)
    assert s is not None
    tx = transmision.de_sorteo(db, s)
    assert tx is not None
    return tx


def _base(e: ayudas.Escena) -> str:
    return f"/admin/transparencia/transmisiones/{e.rifa.codigo}"


def _crear(cliente: TestClient, e: ayudas.Escena) -> None:
    r = cliente.post(f"{_base(e)}/senales", headers=e.h("andrea"))
    assert r.status_code == 200, r.text


def _avisar(
    cliente: TestClient, tx: Transmision, senal: str, tipo: str, en: datetime | None = None, **cambios: Any
) -> Any:
    datos = (tx.proveedor_datos or {})[senal]
    cuerpo = json.dumps(
        {
            "type": f"video.live_stream.{tipo}",
            "created_at": (en or datetime.now(UTC)).isoformat().replace("+00:00", "Z"),
            "data": {"id": datos["id"], "passthrough": f"{tx.id}:{senal}", "stream_key": "no-se-guarda", **cambios},
        }
    ).encode()
    return cliente.post("/transmisiones/avisos/mux", content=cuerpo, headers={"Mux-Signature": _firmar(cuerpo)})


def _firmar(cuerpo: bytes, secreto: str = SECRETO, hace: int = 0) -> str:
    t = str(int(time.time()) - hace)
    return f"t={t},v1=" + hmac.new(secreto.encode(), f"{t}.".encode() + cuerpo, hashlib.sha256).hexdigest()


def _llega_video(cliente: TestClient, db: Session, e: ayudas.Escena) -> None:
    for senal in senales.SENALES:
        assert _avisar(cliente, _tx(db, e), senal, "active").json() == {"efecto": "aplicado"}


def _al_aire(cliente: TestClient, db: Session, e: ayudas.Escena) -> None:
    _crear(cliente, e)
    _llega_video(cliente, db, e)
    r = cliente.post(f"{_base(e)}/inicio", headers=e.h("andrea"))
    assert r.status_code == 200, r.text


def test_mirar_no_crea_nada_y_crear_deja_dos_senales(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    e = ayudas.escena(db)
    vista = cliente.get(_base(e), headers=e.h("andrea")).json()
    assert mux.pedidos == [] and vista["conexion"]["creadas"] is False
    assert cliente.post(f"{_base(e)}/claves", headers=e.h("andrea")).status_code == 409
    _crear(cliente, e)
    tx = _tx(db, e)
    assert [c["passthrough"] for c in mux.cuerpos] == [f"{tx.id}:principal", f"{tx.id}:alterna"]
    # Facebook no recibe dos señales con la misma clave.
    redes = [[t["passthrough"] for t in c["simulcast_targets"]] for c in mux.cuerpos]
    assert redes == [["youtube", "facebook"], ["youtube"]]
    assert all(c["test"] and e.rifa.codigo not in json.dumps(c) for c in mux.cuerpos)
    assert "clave-secreta" not in json.dumps(tx.proveedor_datos)  # la clave no se guarda
    r = cliente.post(f"{_base(e)}/senales", headers=e.h("andrea"))
    assert r.status_code == 409 and len(mux.senales) == 2
    claves = cliente.post(f"{_base(e)}/claves", headers=e.h("andrea"))
    assert claves.json()["alterna"]["clave"] == "clave-secreta-2" and claves.headers["cache-control"] == "no-store"
    acciones = list(db.scalars(select(EventoAuditoria.accion).where(EventoAuditoria.accion.like("transparencia.%"))))
    assert "transparencia.claves_vistas" in acciones
    assert cliente.post(f"{_base(e)}/claves", headers=e.h("rifador")).status_code == 403


def test_si_falla_a_la_mitad_no_se_repite_la_que_ya_quedo(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    e = ayudas.escena(db)
    mux.fallan_despues_de = 1
    assert cliente.post(f"{_base(e)}/senales", headers=e.h("andrea")).status_code == 503
    mux.fallan_despues_de = None
    _crear(cliente, e)
    assert [c["passthrough"].split(":")[1] for c in mux.cuerpos] == ["principal", "alterna"]
    # La gratis se corta a los 5 minutos: se puede crear otra, solo la que se cortó.
    mux.senales["s1"]["status"] = "disabled"
    transmision.vigilar(db)
    _crear(cliente, e)
    assert (_tx(db, e).proveedor_datos or {})["principal"]["id"] == "s3" and len(mux.senales) == 3


@pytest.mark.parametrize(
    ("estado", "de_mux", "dice"),
    [
        (400, "Live streams are unavailable on the free plan", "plan"),
        (401, "Unauthorized request", "llaves"),
        (422, "algo más", "no aceptó"),
    ],
)
def test_un_rechazo_de_mux_no_pide_intentar_de_nuevo(
    db: Session, cliente: TestClient, mux: MuxImitado, estado: int, de_mux: str, dice: str
) -> None:
    e = ayudas.escena(db)
    mux.rechazo = (estado, de_mux)
    r = cliente.post(f"{_base(e)}/senales", headers=e.h("andrea"))
    error = r.json()["error"]
    assert (r.status_code, error["codigo"]) == (409, "VIDEO_RECHAZADO")
    assert dice in error["mensaje"] and "Inténtalo de nuevo" not in error["mensaje"]
    mux.rechazo = (429, "Too many requests")  # esto sí se arregla esperando
    assert cliente.post(f"{_base(e)}/senales", headers=e.h("andrea")).status_code == 503


def test_la_prueba_exige_que_haya_llegado_video(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    e = ayudas.escena(db)
    _crear(cliente, e)
    prueba = {"json": {"items": ayudas.PRUEBA_OK}, "headers": e.h("andrea")}
    r = cliente.put(f"{_base(e)}/prueba", **prueba)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SENAL_SIN_PROBAR"
    assert cliente.post(f"{_base(e)}/inicio", headers=e.h("andrea")).json()["error"]["codigo"] == "SIN_VIDEO"
    _llega_video(cliente, db, e)
    assert cliente.put(f"{_base(e)}/prueba", **prueba).status_code == 200
    # Antes de salir al aire, apagar el programa no es una falla.
    _avisar(cliente, _tx(db, e), "alterna", "idle")
    tx = _tx(db, e)
    s = sorteo.sorteo_actual(db, e.rifa.id)
    assert tx.alterna == "lista" and transmision.lista_para_sorteo(db, s)[0] is True


def test_sin_las_claves_de_las_redes_no_se_dice_que_salen(
    db: Session, cliente: TestClient, mux: MuxImitado, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CLOVER_FACEBOOK_CLAVE", "")
    transmision_mux.config_mux.cache_clear()
    e = ayudas.escena(db)
    _al_aire(cliente, db, e)
    vista = cliente.get(_base(e), headers=e.h("andrea")).json()
    assert vista["conexion"]["redes_sin_conectar"] == ["facebook"]
    s = sorteo.sorteo_actual(db, e.rifa.id)
    assert "al menos 2 redes" in transmision.lista_para_sorteo(db, s)[1]
    publica = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()["transmision"]
    assert {d["clave"] for d in publica["destinos"]} == {"pagina", "app", "youtube"}
    dia = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/dia-sorteo", headers=e.h("rifador")).json()
    assert dia["redes"] == ["youtube"]


def test_los_avisos_mueven_las_senales(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    e = ayudas.escena(db)
    _al_aire(cliente, db, e)
    publica = f"/rifas/{e.rifa.codigo}/sorteo-en-vivo"
    assert cliente.get(publica).json()["transmision"]["video"] == "https://stream.mux.com/ver1.m3u8"
    ahora = datetime.now(UTC)
    _avisar(cliente, _tx(db, e), "principal", "disconnected", ahora + timedelta(seconds=2))
    assert _tx(db, e).principal == "caida"
    # Uno más viejo que llega tarde, y el mismo repetido, no cambian nada.
    r = _avisar(cliente, _tx(db, e), "principal", "active", ahora + timedelta(seconds=1))
    assert r.json() == {"efecto": "repetido"} and _tx(db, e).principal == "caida"
    # Mux dice «active» mientras espera a que el programa vuelva: sigue caída.
    mux.senales["s1"]["status"] = mux.senales["s2"]["status"] = "active"
    transmision.vigilar(db)
    assert _tx(db, e).principal == "caida"
    ir_a(reloj.ahora() + timedelta(seconds=6))
    t = cliente.get(publica).json()["transmision"]
    assert t["senal"] == "alterna" and t["video"] == "https://stream.mux.com/ver2.m3u8"
    _avisar(cliente, _tx(db, e), "principal", "connected", ahora + timedelta(seconds=3))
    assert _tx(db, e).principal == "caida"  # entró el programa, pero todavía no hay video
    _avisar(cliente, _tx(db, e), "principal", "recording", ahora + timedelta(seconds=4))
    assert _tx(db, e).principal == "lista" and _tx(db, e).senal_activa == "alterna"


def test_sin_avisos_el_trabajo_lo_descubre_preguntando(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    e = ayudas.escena(db)
    _crear(cliente, e)
    mux.senales["s1"]["status"] = "active"
    mux.senales["s1"]["simulcast_targets"][0]["status"] = "broadcasting"
    mux.senales["s1"]["simulcast_targets"][1]["status"] = "errored"
    transmision.vigilar(db)
    assert senales.sin_probar(_tx(db, e)) == ["alterna"]
    assert cliente.post(f"{_base(e)}/inicio", headers=e.h("andrea")).status_code == 200
    tx = _tx(db, e)
    assert tx.principal == "al_aire" and tx.alterna == "caida"  # no se dice «lista» si no llega nada
    transmision.vigilar(db)
    estados = {d["clave"]: d["estado"] for d in _tx(db, e).destinos}
    assert estados["youtube"] == "al_aire" and estados["facebook"] == "caida"
    mux.caido = True  # si Mux no contesta, no se inventa una caída
    transmision.vigilar(db)
    assert _tx(db, e).principal == "al_aire"
    mux.caido = False
    mux.senales["s1"]["status"] = "idle"
    transmision.vigilar(db)
    assert _tx(db, e).principal == "caida"


def test_solo_vale_un_aviso_firmado_y_reciente(db: Session, cliente: TestClient, mux: MuxImitado) -> None:
    ruta, cuerpo = "/transmisiones/avisos/mux", b'{"type": "video.asset.ready", "data": {}}'
    for firma in ("", "t=1", "t=x,v1=y", "v1=ñ", _firmar(cuerpo, "otro"), _firmar(cuerpo, hace=600), _firmar(b"{}")):
        r = cliente.post(ruta, content=cuerpo, headers={"Mux-Signature": firma.encode()})
        assert r.status_code == 401, firma
    for raro in (cuerpo, b"[]", b"no es json", b'{"type": 3}', b"\xff"):
        r = cliente.post(ruta, content=raro, headers={"Mux-Signature": _firmar(raro)})
        assert r.json() == {"efecto": "ignorado"}, raro
    e = ayudas.escena(db)
    _crear(cliente, e)
    tx = _tx(db, e)
    assert _avisar(cliente, tx, "principal", "active", id="otra").json() == {"efecto": "ignorado"}
    assert _avisar(cliente, tx, "principal", "active", passthrough=f"{uuid.uuid4()}:principal").json() == {
        "efecto": "ignorado"
    }


def test_sin_secreto_no_se_acepta_ningun_aviso(
    cliente: TestClient, mux: MuxImitado, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CLOVER_MUX_SECRETO_AVISOS", "")
    transmision_mux.config_mux.cache_clear()
    r = cliente.post("/transmisiones/avisos/mux", content=b"{}", headers={"Mux-Signature": _firmar(b"{}", "")})
    assert r.status_code == 503


def _terminar(cliente: TestClient, db: Session, e: ayudas.Escena, minutos: int = 10) -> datetime:
    """Termina y devuelve la hora de verdad en que salió al aire, corrida para que haya durado esos minutos."""
    assert cliente.post(f"{_base(e)}/fin", headers=e.h("andrea")).status_code == 200
    tx = _tx(db, e)
    hasta = datetime.now(UTC)
    desde = hasta - timedelta(minutes=minutos)
    tx.proveedor_datos = {**(tx.proveedor_datos or {}), "aire": [desde.isoformat(), hasta.isoformat()]}
    db.commit()
    return desde


@pytest.fixture
def en_vivo(db: Session, cliente: TestClient, mux: MuxImitado) -> ayudas.Escena:
    e = ayudas.escena(db)
    _al_aire(cliente, db, e)
    return e


def test_la_grabacion_se_guarda_con_la_huella_del_archivo(
    db: Session, cliente: TestClient, mux: MuxImitado, en_vivo: ayudas.Escena
) -> None:
    e = en_vivo
    publica = f"/rifas/{e.rifa.codigo}/sorteo-en-vivo"
    desde = _terminar(cliente, db, e)
    mux.grabar("s1", desde - timedelta(hours=3), 120)  # la de la prueba no cuenta
    mux.grabar("s1", desde, 200)
    mux.grabar("s2", desde, 600, mp4="preparing")
    transmision.vigilar(db)
    tx = _tx(db, e)
    assert (tx.grabacion or {})["estado"] == "procesando" and mux.senales["s1"]["status"] == "disabled"
    assert db.scalar(select(Huella).where(Huella.tipo == "grabacion")) is None
    t = cliente.get(publica).json()["transmision"]
    assert t["grabacion"] is None and t["video"] is None
    vista = cliente.get(_base(e), headers=e.h("andrea")).json()
    assert vista["grabacion"]["guardada_hasta_texto"] == "Guardando la grabación"
    mux.grabaciones[-1]["static_renditions"]["files"][0]["status"] = "ready"
    transmision.vigilar(db)
    huella = hashlib.sha256(b"".join(VIDEO)).hexdigest()
    g = cliente.get(publica).json()["transmision"]["grabacion"]
    assert g["huella"] == huella and g["duracion_segundos"] == 600  # la que más cubre
    assert g["enlace"] == "https://stream.mux.com/ver-a3/highest.mp4"
    doc = db.scalar(select(Huella).where(Huella.tipo == "grabacion"))
    assert doc is not None and doc.contenido["huella_archivo"] == huella
    assert [a["senal"] for a in doc.contenido["archivos"]] == ["alterna", "principal"]
    pedidos = len(mux.pedidos)
    transmision.vigilar(db)
    assert len(mux.pedidos) == pedidos  # ya no se vuelve a preguntar


def test_sin_archivo_se_dice_que_no_quedo_grabacion(
    db: Session, cliente: TestClient, mux: MuxImitado, en_vivo: ayudas.Escena
) -> None:
    e = en_vivo
    _terminar(cliente, db, e)
    transmision.vigilar(db)
    assert (_tx(db, e).grabacion or {})["estado"] == "procesando"  # recién terminó: se le da tiempo
    tx = _tx(db, e)
    antes = [(datetime.now(UTC) - timedelta(minutes=m)).isoformat() for m in (40, 20)]
    tx.proveedor_datos = {**(tx.proveedor_datos or {}), "aire": antes}
    db.commit()
    transmision.vigilar(db)
    tx = _tx(db, e)
    assert (tx.grabacion or {})["estado"] == "sin_grabacion" and (tx.grabacion or {})["huella"] is None
    assert db.scalar(select(Huella).where(Huella.tipo == "grabacion")) is None
    tipos = list(db.scalars(select(EventoTransmision.tipo).where(EventoTransmision.transmision_id == tx.id)))
    assert tipos.count("sin_grabacion") == 1
    vista = cliente.get(_base(e), headers=e.h("andrea")).json()
    assert vista["grabacion"]["guardada_hasta_texto"] == "No quedó grabación"
    rep = cliente.get(f"/admin/transparencia/autoridad/transmisiones/{e.rifa.codigo}", headers=e.h("andrea"))
    assert rep.status_code == 200 and rep.json()["grabacion"]["guardada_hasta"] is None


def test_la_audiencia_se_cuenta_sin_repetir_ni_inventar(
    db: Session, cliente: TestClient, mux: MuxImitado, en_vivo: ayudas.Escena
) -> None:
    e = en_vivo
    ruta = f"/rifas/{e.rifa.codigo}/sorteo-en-vivo/presencia"

    def presente(sesion: uuid.UUID, destino: str, dispositivo: str, **cabeceras: str) -> int:
        cuerpo = {"sesion": str(sesion), "destino": destino, "dispositivo": dispositivo}
        nombres = {"pais": "CloudFront-Viewer-Country", "depto": "CloudFront-Viewer-Country-Region-Name"}
        return cliente.post(ruta, json=cuerpo, headers={nombres[k]: v for k, v in cabeceras.items()}).status_code

    una, otra = uuid.uuid4(), uuid.uuid4()
    assert presente(una, "pagina", "computador") == presente(una, "pagina", "computador") == 204
    aud = cliente.get(_base(e), headers=e.h("andrea")).json()["audiencia"]
    assert aud["total"] == 1 and aud["propia"]["por_ubicacion"] is None and aud["redes"] == {}
    assert presente(otra, "app", "android", pais="CO", depto="Antioquia") == 204
    ir_a(reloj.ahora() + timedelta(seconds=60))
    presente(otra, "app", "android")
    ir_a(reloj.ahora() + timedelta(seconds=30))
    aud = cliente.get(_base(e), headers=e.h("andrea")).json()["audiencia"]
    assert aud["propia"]["conectados"] == 1 and aud["propia"]["unicos"] == 2
    assert aud["propia"]["por_dispositivo"] == {"computador": 50, "android": 50}
    assert aud["propia"]["por_ubicacion"] == {"Antioquia": 100}
    assert cliente.post(ruta, json={"sesion": "x", "destino": "app", "dispositivo": "tv"}).status_code == 422
    transmision.vigilar(db)
    cliente.post(f"{_base(e)}/fin", headers=e.h("andrea"))
    assert db.scalar(select(PresenciaTransmision)) is None  # queda el resumen, no los avisos
    tx = _tx(db, e)
    assert (tx.resumen or {})["propia"]["unicos"] == 2 and tx.pico == 1
    assert presente(uuid.uuid4(), "app", "iphone") == 204 and db.scalar(select(PresenciaTransmision)) is None


def test_conectar_despues_de_programar_pasa_a_la_real(
    db: Session, cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    e = ayudas.escena(db)
    ayudas.preparar_transmision(cliente, e)
    assert _tx(db, e).proveedor == "simulada"
    for red in ("YOUTUBE", "FACEBOOK"):
        monkeypatch.setenv(f"CLOVER_{red}_CLAVE", "")
    transmision_mux.config_mux.cache_clear()
    adaptadores.usar(transmisor=transmision_mux.TransmisorMux(MuxImitado().pedir))
    vista = cliente.get(_base(e), headers=e.h("andrea")).json()
    # La prueba que se hizo sin video de verdad ya no vale.
    assert vista["transmision"]["proveedor"] == "mux" and vista["prueba"] is None
    assert {d["estado"] for d in vista["destinos"] if d["tipo"] == "red"} == {"sin_conectar"}
    transmision_mux.config_mux.cache_clear()
