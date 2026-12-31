"""El número al azar propio: sale de la lista sellada y de un faro público firmado; nadie lo escoge y cualquiera lo
repite. Nunca toca la red: el faro de las pruebas firma con SU clave, con las mismas cuentas que el de verdad."""

import copy
import hashlib
import json
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.transparencia import adaptadores, sorteo
from app.modulos.transparencia.adaptadores import faro
from app.modulos.transparencia.adaptadores.azar_propio import GeneradorPropio, numero_de
from app.modulos.transparencia.modelos import SorteoGna
from tests.fabricas import ir_a
from tests.transparencia import ayudas

# De la red de verdad (ronda 1000 de quicknet).
FIRMA_1000 = "b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39"
AZAR_1000 = "fe290beca10872ef2fb164d2aa4442de4566183ec51c56ff3cd603d930e54fdd"
SEMILLA = "RF-00001|1|" + "ab" * 32 + "|1000"


class FaroDePrueba:
    """Firma cada ronda con una clave de mentira y contesta como los servidores del faro."""

    def __init__(self) -> None:
        from py_ecc.bls.point_compression import compress_G2
        from py_ecc.optimized_bls12_381 import G2, multiply

        self.secreto = 987654321
        self.clave = "".join(f"{x:096x}" for x in compress_G2(multiply(G2, self.secreto)))
        self.pedidas: list[str] = []
        self.caidos: set[str] = set()
        self.al_contestar: Callable[[str, dict[str, Any]], Any] = lambda _servidor, r: r

    def firmar(self, ronda: int) -> str:
        from py_ecc.bls.hash_to_curve import hash_to_G1
        from py_ecc.bls.point_compression import compress_G1
        from py_ecc.optimized_bls12_381 import multiply

        punto = hash_to_G1(hashlib.sha256(ronda.to_bytes(8, "big")).digest(), faro._DST, hashlib.sha256)
        return f"{compress_G1(multiply(punto, self.secreto)):096x}"

    def ahora(self) -> datetime:
        return (reloj.ahora() - reloj.desplazamiento()).astimezone(UTC)

    def __call__(self, url: str, espera: float) -> bytes:
        servidor, _, cual = url.partition(f"/{faro.RED}/public/")
        self.pedidas.append(cual)
        if servidor in self.caidos:
            raise TimeoutError
        ultima = faro.ronda_despues_de(self.ahora()) - 1
        ronda = ultima if cual == "latest" else int(cual)
        if ronda > ultima:
            raise OSError("425 todavía no sale")
        firma = self.firmar(ronda)
        r = {"round": ronda, "signature": firma, "randomness": hashlib.sha256(bytes.fromhex(firma)).hexdigest()}
        salida = self.al_contestar(servidor, r)
        return salida if isinstance(salida, bytes) else json.dumps(salida).encode()


@pytest.fixture
def faro_de_prueba(monkeypatch: pytest.MonkeyPatch) -> Iterator[FaroDePrueba]:
    f = FaroDePrueba()
    monkeypatch.setattr(faro, "bajar", f)
    monkeypatch.setattr(faro, "CLAVE_PUBLICA", f.clave)
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "propio")
    faro.firma_valida.cache_clear()
    faro.olvidar()
    yield f
    faro.firma_valida.cache_clear()
    faro.olvidar()


# ---- el faro --------------------------------------------------------------------------------------------------------


def test_la_firma_de_la_red_de_verdad_se_comprueba() -> None:
    faro.firma_valida.cache_clear()
    assert faro.firma_valida(1000, FIRMA_1000) and faro.Ronda(1000, FIRMA_1000).aleatoriedad == AZAR_1000
    otra = FIRMA_1000[:-1] + ("8" if FIRMA_1000[-1] != "8" else "9")
    infinito = "c0" + "00" * 47
    for ronda, firma in (
        (1001, FIRMA_1000),
        (1000, otra),
        (1000, infinito),
        (1000, FIRMA_1000.upper()),
        (1000, FIRMA_1000[:-2]),
        (1000, ""),
        (1000, "zz" * 48),
        (0, FIRMA_1000),
        (-1, FIRMA_1000),
    ):
        assert not faro.firma_valida(ronda, firma), (ronda, firma)


def test_la_ronda_sale_de_la_hora_y_siempre_es_despues() -> None:
    assert faro.hora_de(1000) == datetime(2023, 8, 23, 15, 59, 24, tzinfo=UTC)
    base = faro.hora_de(1000)
    for ms, ronda in ((-1, 1000), (0, 1001), (1, 1001), (2999, 1001), (3000, 1002)):
        instante = base + timedelta(milliseconds=ms)
        assert faro.ronda_despues_de(instante) == ronda
        assert instante < faro.hora_de(ronda) <= instante + timedelta(seconds=3)
    with pytest.raises(ValueError):
        faro.ronda_despues_de(datetime(2020, 1, 1, tzinfo=UTC))


def test_basta_un_servidor_bueno_y_los_que_mienten_no_cuentan(faro_de_prueba: FaroDePrueba) -> None:
    bueno = faro.SERVIDORES[2]
    firma_de_otra = faro_de_prueba.firmar(999)
    mentiras: dict[str, Callable[[dict[str, Any]], Any]] = {
        faro.SERVIDORES[0]: lambda r: {**r, "signature": firma_de_otra},
        faro.SERVIDORES[1]: lambda r: {
            "round": 1000,
            "signature": firma_de_otra,  # el valor sí corresponde a la firma: solo se nota al comprobarla
            "randomness": hashlib.sha256(bytes.fromhex(firma_de_otra)).hexdigest(),
        },
        faro.SERVIDORES[3]: lambda r: b"<html>",
    }
    faro_de_prueba.al_contestar = lambda s, r: mentiras[s](r) if s in mentiras else r
    ronda = faro.pedir(1000)
    assert ronda is not None and ronda.firma == faro_de_prueba.firmar(1000)
    faro_de_prueba.caidos = {bueno}
    faro.olvidar()
    assert faro.pedir(1000) is None
    # Una ronda buena pero que no es la pedida tampoco sirve.
    faro_de_prueba.caidos = set()
    vieja = {"round": 999, "signature": firma_de_otra}
    faro_de_prueba.al_contestar = lambda _s, _r: vieja
    faro.olvidar()
    assert faro.pedir(1000) is None
    for raro in ([], None, {}, {"round": "x", "signature": 3}, {"round": 1000, "signature": None}):
        faro_de_prueba.al_contestar = lambda _s, _r, raro=raro: raro
        faro.olvidar()
        assert faro.pedir(1000) is None


def test_las_rifas_de_la_misma_hora_preguntan_una_sola_vez(
    faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    faro_de_prueba.caidos = set(faro.SERVIDORES)
    for _ in range(50):
        assert faro.pedir(1000) is None
    assert len(faro_de_prueba.pedidas) == len(faro.SERVIDORES)
    # Unos segundos después se vuelve a intentar, y lo que llega sirve para todas.
    faro_de_prueba.caidos = set()
    monkeypatch.setattr(faro, "_CALLADO", 0.0)
    assert len({faro.pedir(1000) for _ in range(50)}) == 1 and faro.pedir(1000) is not None
    assert len(faro_de_prueba.pedidas) <= 2 * len(faro.SERVIDORES)


# ---- el generador ---------------------------------------------------------------------------------------------------


def _prueba_buena(monkeypatch: pytest.MonkeyPatch) -> tuple[GeneradorPropio, int, dict[str, Any]]:
    monkeypatch.setattr(faro, "bajar", lambda _u, _e: json.dumps({"round": 1000, "signature": FIRMA_1000}).encode())
    g = GeneradorPropio()
    s = g.solicitar(SEMILLA, {})
    r = g.consultar(s.ref, SEMILLA, reloj.ahora(), {})
    assert r is not None
    return g, r.numero, r.prueba


def test_el_numero_es_la_formula_publicada(monkeypatch: pytest.MonkeyPatch) -> None:
    g, numero, prueba = _prueba_buena(monkeypatch)
    a_mano = hashlib.sha256(f"clover-azar-1|{SEMILLA}|{AZAR_1000}".encode()).hexdigest()
    assert numero == int(a_mano, 16) == numero_de(SEMILLA, AZAR_1000)
    assert g.verificar(numero, prueba) and len(str(numero)) <= 100


def test_cambiar_cualquier_pieza_se_nota(monkeypatch: pytest.MonkeyPatch) -> None:
    g, numero, prueba = _prueba_buena(monkeypatch)
    assert not g.verificar(numero + 1, prueba)
    cambios: dict[str, list[Any]] = {
        "tipo": ["SIMULADA", None],
        "version": ["clover-azar-2"],
        "semilla": [SEMILLA.replace("RF-00001", "RF-00002"), SEMILLA.replace("|1|", "|2|"), SEMILLA[:-1] + "1", 5, ""],
        "ronda": [1001, "1000", True, None, -1],
        "firma": ["", None, 7, FIRMA_1000[::-1]],
        "aleatoriedad": ["00" * 32, None],
        "faro": ["otra-red"],
    }
    for clave, valores in cambios.items():
        for v in valores:
            assert not g.verificar(numero, {**prueba, clave: v}), (clave, v)
        falta = copy.deepcopy(prueba)
        del falta[clave]
        assert not g.verificar(numero, falta), clave
    assert not g.verificar(numero, {})


def test_antes_de_la_hora_no_hay_numero_y_ni_se_pregunta(faro_de_prueba: FaroDePrueba) -> None:
    g = GeneradorPropio()
    hora = reloj.ahora() + timedelta(minutes=5)
    semilla = g.sembrar("RF-00001|1|" + "ab" * 32, hora)
    s = g.solicitar(semilla, {})
    assert g.consultar(s.ref, semilla, reloj.ahora(), {}) is None and faro_de_prueba.pedidas == []


def test_pedirlo_mil_veces_da_el_mismo_numero(faro_de_prueba: FaroDePrueba) -> None:
    g = GeneradorPropio()
    semilla = g.sembrar("RF-00001|1|" + "ab" * 32, reloj.ahora() - timedelta(minutes=1))
    s = g.solicitar(semilla, {})
    primero = g.consultar(s.ref, semilla, reloj.ahora(), {})
    assert primero is not None
    otra = g.reenviar(s.ref, {})
    segundo = GeneradorPropio().consultar(otra.ref, semilla, reloj.ahora() + timedelta(minutes=9), {})
    assert segundo is not None
    assert (segundo.numero, segundo.ref, segundo.prueba) == (primero.numero, primero.ref, primero.prueba)


def test_el_reloj_de_ensayo_no_vale_en_produccion(
    faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    g = GeneradorPropio()
    semilla = g.sembrar("RF-00001|1|" + "ab" * 32, reloj.ahora() + timedelta(days=30))
    reloj.fijar_desplazamiento(timedelta(days=31))
    s = g.solicitar(semilla, {})
    monkeypatch.setattr(faro_de_prueba, "ahora", lambda: datetime.now(UTC) + timedelta(seconds=10))
    monkeypatch.setattr(
        "app.modulos.transparencia.adaptadores.azar_propio._ahora_de_verdad", lambda: faro_de_prueba.ahora()
    )
    r = g.consultar(s.ref, semilla, reloj.ahora(), {})
    assert r is not None and r.prueba["reloj_de_ensayo"] is True
    assert g.verificar(r.numero, r.prueba)
    assert not g.verificar(r.numero, {**r.prueba, "reloj_de_ensayo": False})
    monkeypatch.setattr(adaptadores, "_es_produccion", lambda: True)
    assert not g.verificar(r.numero, r.prueba)


def test_la_revision_previa_prueba_el_faro_y_el_reloj(
    faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    g = GeneradorPropio()
    assert "firma se comprobó" in g.probar()
    cuantas = len(faro_de_prueba.pedidas)
    g.probar()
    assert len(faro_de_prueba.pedidas) == cuantas  # no se le pregunta en cada vista
    g.reiniciar()
    faro_de_prueba.caidos = set(faro.SERVIDORES)
    with pytest.raises(ErrorClover) as e:
        g.probar()
    assert e.value.codigo == "FARO_SIN_RESPUESTA"
    faro_de_prueba.caidos = set()
    verdad = datetime.now(UTC)
    monkeypatch.setattr(faro_de_prueba, "ahora", lambda: verdad - timedelta(minutes=2))
    with pytest.raises(ErrorClover) as e:
        g.probar()
    assert e.value.codigo == "RELOJ_DESFASADO"


# ---- de punta a punta -----------------------------------------------------------------------------------------------


def _s(db: Session, e: ayudas.Escena) -> SorteoGna:
    db.expire_all()
    s = db.scalar(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id))
    assert s is not None
    return s


def _faro_en_hora(f: FaroDePrueba, monkeypatch: pytest.MonkeyPatch) -> None:
    """Hace que la hora adelantada de las pruebas sea también la del faro, como en la vida real."""
    monkeypatch.setattr(f, "ahora", lambda: reloj.ahora().astimezone(UTC))
    monkeypatch.setattr(
        "app.modulos.transparencia.adaptadores.azar_propio._ahora_de_verdad", lambda: reloj.ahora().astimezone(UTC)
    )
    monkeypatch.setattr("app.modulos.transparencia.adaptadores.azar_propio.reloj.desplazamiento", lambda: timedelta(0))


@pytest.mark.parametrize("cantidad", [100, 1000, 10000, 100000])
def test_de_punta_a_punta(
    db: Session, cliente: TestClient, faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch, cantidad: int
) -> None:
    _faro_en_hora(faro_de_prueba, monkeypatch)
    vendidos = list(range(0, cantidad, max(1, cantidad // 50)))
    e = ayudas.escena(db, cantidad=cantidad, vendidos=vendidos)
    ayudas.armar(cliente, e)
    s = _s(db, e)
    ronda = faro.ronda_despues_de(s.programado_para)
    assert s.generador == "propio" and s.semilla == f"{e.rifa.codigo}|1|{s.lista_huella}|{ronda}"
    antes = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert "del faro público" in json.dumps(antes, ensure_ascii=False)
    # Un segundo antes no hay número en ninguna parte.
    ir_a(ayudas.hora_sorteo(e) - timedelta(seconds=1))
    ayudas.ejecutar(db)
    assert _s(db, e).numero_aleatorio is None and _s(db, e).solicitud_ref is None
    ayudas.sortear(db, e, segundos=5)
    s = _s(db, e)
    assert s.numero_aleatorio is not None and s.prueba_verificada
    esperado = numero_de(s.semilla or "", faro.Ronda(ronda, faro_de_prueba.firmar(ronda)).aleatoriedad)
    assert int(s.numero_aleatorio) == esperado and s.numero_ganador == esperado % cantidad
    assert s.vendido is (s.numero_ganador in vendidos)
    # Volver a correr el trabajo no lo cambia.
    ir_a(ayudas.hora_sorteo(e) + timedelta(minutes=20))
    ayudas.ejecutar(db)
    assert _s(db, e).numero_aleatorio == str(esperado)
    # Lo que ve cualquiera.
    p = cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo").json()
    assert p["datos"]["ensayo"] is False and p["datos"]["contrato"] is None and p["datos"]["auditoria"] is None
    assert p["datos"]["explorador"].endswith(f"/public/{ronda}") and str(ronda) in p["comprobarlo"][0]
    assert s.semilla in p["comprobarlo"][1]
    c = cliente.get(
        f"/admin/transparencia/autoridad/sorteos/{e.rifa.codigo}/comprobacion", headers=e.h("andrea")
    ).json()
    assert c["coincide"] is True and "ronda del faro" in c["texto"]


def test_la_prueba_de_otro_sorteo_no_sirve(
    db: Session, cliente: TestClient, faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Una prueba buena, pero de otra lista, otra hora u otra rifa, no puede entrar aquí."""
    _faro_en_hora(faro_de_prueba, monkeypatch)
    e = ayudas.escena(db)
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e, segundos=5)
    s = _s(db, e)
    numero, prueba = int(s.numero_aleatorio or 0), dict(s.prueba or {})
    assert sorteo.prueba_vale(e.rifa, s, numero, prueba)
    g = GeneradorPropio()
    for otra in (
        g.sembrar(f"RF-99999|1|{s.lista_huella}", s.programado_para),
        g.sembrar(f"{e.rifa.codigo}|2|{s.lista_huella}", s.programado_para),
        g.sembrar(f"{e.rifa.codigo}|1|{'00' * 32}", s.programado_para),
        g.sembrar(f"{e.rifa.codigo}|1|{s.lista_huella}", s.programado_para - timedelta(minutes=1)),
    ):
        r = g.consultar(g.solicitar(otra, {}).ref, otra, reloj.ahora(), {})
        assert r is not None and g.verificar(r.numero, r.prueba)
        assert not sorteo.prueba_vale(e.rifa, s, r.numero, r.prueba)
        # Ni aunque alguien con acceso a la base cambie también la semilla guardada.
        s.semilla = otra
        assert not sorteo.prueba_vale(e.rifa, s, r.numero, r.prueba)
        db.rollback()


def test_si_el_faro_no_responde_no_hay_numero_y_despues_sale_el_mismo(
    db: Session, cliente: TestClient, faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    _faro_en_hora(faro_de_prueba, monkeypatch)
    e = ayudas.escena(db)
    ayudas.armar(cliente, e)
    faro_de_prueba.caidos = set(faro.SERVIDORES)
    ayudas.sortear(db, e, segundos=30)
    assert _s(db, e).estado == "solicitado" and _s(db, e).numero_aleatorio is None
    ir_a(ayudas.hora_sorteo(e) + timedelta(minutes=10, seconds=5))
    ayudas.ejecutar(db)
    assert _s(db, e).estado == "sin_respuesta"
    faro_de_prueba.caidos = set(faro.SERVIDORES[1:])
    faro._calladas.clear()  # la otra vuelta del trabajo es 5 segundos después
    ayudas.ejecutar(db)
    s = _s(db, e)
    ronda = faro.ronda_despues_de(s.programado_para)
    assert s.numero_aleatorio == str(
        numero_de(s.semilla or "", faro.Ronda(ronda, faro_de_prueba.firmar(ronda)).aleatoriedad)
    )


def test_un_sorteo_ya_hecho_se_comprueba_con_el_generador_que_uso(
    db: Session, cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "simulado")
    e = ayudas.escena(db)
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "propio")
    c = cliente.get(
        f"/admin/transparencia/autoridad/sorteos/{e.rifa.codigo}/comprobacion", headers=e.h("andrea")
    ).json()
    assert c["coincide"] is True
    assert cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo").json()["datos"]["ensayo"] is True


def test_el_pdf_explica_como_repetir_la_cuenta(
    db: Session, cliente: TestClient, faro_de_prueba: FaroDePrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    from pypdfium2 import PdfDocument

    e = ayudas.escena(db, cantidad=100, vendidos=list(range(100)))  # con todos vendidos siempre hay quien gane
    _faro_en_hora(faro_de_prueba, monkeypatch)
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    s = _s(db, e)
    r = cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo.pdf")
    assert r.status_code == 200
    texto = " ".join(" ".join(p.get_textpage().get_text_range() for p in PdfDocument(r.content)).split())
    assert f"Abre la ronda {s.prueba['ronda']}" in texto and "SHA-256 de clover-azar-1|semilla|valor" in texto
    assert "explorador" not in texto and "Contrato" not in texto


def test_sin_faro_no_se_puede_armar(db: Session, cliente: TestClient, faro_de_prueba: FaroDePrueba) -> None:
    e = ayudas.escena(db)
    ayudas.preparar_transmision(cliente, e)
    faro_de_prueba.caidos = set(faro.SERVIDORES)
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REVISION_NO_SUPERADA"


def test_en_produccion_el_propio_si_vale(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(adaptadores, "_es_produccion", lambda: True)
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "propio")
    adaptadores.exigir_generador()
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "simulado")
    with pytest.raises(ErrorClover):
        adaptadores.exigir_generador()
