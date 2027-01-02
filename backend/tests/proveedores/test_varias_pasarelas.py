"""Varias pasarelas a la vez: los pagos nuevos se reparten al azar y cada pago sigue siendo de la que lo abrió."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import conciliacion, contracargos
from app.modulos.dinero_entrega.modelos import Contracargo, LineaCorte
from app.modulos.pagos import pasarela
from app.modulos.pagos.modelos import Pago
from tests.proveedores.falsos import PasarelaDePrueba, SegundaPasarela
from tests.proveedores.test_pasarela import _avisar, _pagar


@pytest.fixture
def dos(esc, monkeypatch):
    clases = {"prueba": PasarelaDePrueba, "segunda": SegundaPasarela}
    for nombre, clase in clases.items():
        clase.limpiar()
        monkeypatch.setitem(pasarela.PROVEEDORES, nombre, clase)
    monkeypatch.setattr(obtener_settings(), "pasarela", " prueba, Segunda ,prueba")
    yield clases
    for clase in clases.values():
        clase.limpiar()
    reloj.fijar_desplazamiento(timedelta(0))


def _le_toca(monkeypatch, nombre: str) -> None:
    """Gana el sorteo esa, si está entre las que pueden cobrar."""
    monkeypatch.setattr(pasarela, "_al_azar", lambda xs: next((x for x in xs if x.nombre == nombre), xs[0]))


def _con(cliente, db, esc, monkeypatch, nombre: str, numero: int) -> Pago:
    _le_toca(monkeypatch, nombre)
    r = _pagar(cliente, esc, numero)
    assert r.status_code == 201, r.text
    db.expire_all()
    pago = db.scalar(select(Pago).where(Pago.referencia == r.json()["referencia"]))
    assert pago.pasarela == nombre
    return pago


def _aprueba(cliente, clase, pago, cobro: str = "ch_1", evento: str = "1"):
    return _avisar(
        cliente, clase, evento, "charge.paid", reference=pago.referencia, charge=cobro,
        amount_in_cents=pago.monto * 100,
    )  # fmt: skip


def test_se_reparten_al_azar_entre_las_dos(dos):
    veces = [pasarela.para_cobrar("pse").nombre for _ in range(400)]
    assert set(veces) == {"prueba", "segunda"}
    assert 120 < veces.count("prueba") < 280  # repetida en la lista no pesa doble


def test_a_la_que_pesa_mas_le_tocan_mas(dos, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "pasarela", "prueba:3, segunda:1")
    veces = [pasarela.para_cobrar("pse").nombre for _ in range(4000)]
    assert 2800 < veces.count("prueba") < 3200  # tres de cada cuatro
    # La que acaba de fallar se salta, pese lo que pese.
    assert {pasarela.para_cobrar("pse", ["prueba"]).nombre for _ in range(40)} == {"segunda"}
    assert {p.nombre for p in pasarela.en_turno("pse", ["prueba"])} == {"prueba", "segunda"}


@pytest.mark.parametrize(
    ("puesto", "pesos"),
    [
        ("wompi", {"wompi": 1}),
        ("simulada", {"simulada": 1}),
        ("", {}),
        (" MercadoPago : 3 , wompi:1, wompi:9", {"mercadopago": 3, "wompi": 1}),
        ("mercadopago:3,wompi", {"mercadopago": 3, "wompi": 1}),
        # Mal escrito no se adivina: ese nombre no existe, así que no cobra y producción lo avisa.
        ("wompi:0,mercadopago:mucho,bold:", {"wompi:0": 1, "mercadopago:mucho": 1, "bold:": 1}),
    ],
)
def test_los_pesos_se_leen_de_la_lista(puesto, pesos):
    assert pasarela.pesos(puesto) == pesos
    assert pasarela.nombres(puesto) == list(pesos)


def test_la_que_no_esta_lista_le_deja_el_turno_a_la_otra(dos, monkeypatch):
    def sin_llaves(_self):
        raise ErrorClover("PASARELA_NO_CONFIGURADA", "Sin llaves.", 503)

    monkeypatch.setattr(PasarelaDePrueba, "exigir_listo", sin_llaves)
    monkeypatch.setattr(SegundaPasarela, "exigir_listo", lambda _self: None)
    assert {pasarela.para_cobrar("pse").nombre for _ in range(40)} == {"segunda"}
    with pytest.raises(ErrorClover) as e:
        pasarela.para_cobrar("nequi")  # solo la primera tiene ese medio
    assert e.value.codigo == "PASARELA_NO_CONFIGURADA"


def test_solo_le_toca_a_quien_acepta_ese_medio(dos, monkeypatch):
    assert {pasarela.para_cobrar("nequi").nombre for _ in range(40)} == {"prueba"}
    monkeypatch.setattr(obtener_settings(), "pasarela", "segunda")
    assert pasarela.medios_que_se_cobran(["pse", "nequi", "tarjeta"]) == ["pse", "tarjeta"]
    with pytest.raises(Exception) as e:
        pasarela.para_cobrar("nequi")
    assert e.value.codigo == "MEDIO_SIN_PASARELA"


def test_quien_compra_solo_ve_los_medios_que_alguna_cobra(cliente, esc, dos, monkeypatch):
    monkeypatch.setattr(obtener_settings(), "pasarela", "segunda")
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h).json()
    detalle = cliente.get(f"/reservas/{r['id']}", headers=esc.laura.h).json()
    assert {m["clave"] for m in detalle["medios_pago"]} == {"pse", "tarjeta"}
    todo = cliente.get("/parametros").json()
    assert todo["medios_que_se_cobran"] == ["pse", "tarjeta"]
    [puestos] = [p["valor"] for p in todo["parametros"] if p["clave"] == "medios_pago"]
    assert "nequi" in puestos  # el panel sigue viendo lo que está puesto
    ayuda = cliente.get("/ayuda/preguntas", params={"app": "compradores"}).text
    assert "PSE" in ayuda and "Nequi" not in ayuda
    malo = cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=esc.laura.h)
    assert malo.status_code == 409 and malo.json()["error"]["codigo"] == "MEDIO_SIN_PASARELA"


def test_si_una_no_abre_el_cobro_el_siguiente_intento_va_a_la_otra(cliente, db, esc, dos, monkeypatch):
    _le_toca(monkeypatch, "prueba")
    monkeypatch.setattr(PasarelaDePrueba, "falla", TimeoutError("x"))
    monkeypatch.setattr(SegundaPasarela, "falla", None)
    r = cliente.post(f"/rifas/{esc.rifa.codigo}/reservas", json={"numeros": [500]}, headers=esc.laura.h).json()
    url = f"/reservas/{r['id']}/pagos"
    assert cliente.post(url, json={"medio": "pse"}, headers=esc.laura.h).status_code == 503
    assert cliente.post(url, json={"medio": "pse"}, headers=esc.laura.h).status_code == 201
    assert len(SegundaPasarela.cobros) == 1


def test_las_dos_pueden_numerar_igual(cliente, db, esc, dos, monkeypatch):
    """Mismo número de aviso, de cobro y de contracargo: ninguno tapa al otro."""
    pagos = [_con(cliente, db, esc, monkeypatch, n, 500 + i) for i, n in enumerate(dos)]
    for pago, clase in zip(pagos, dos.values(), strict=True):
        r = _aprueba(cliente, clase, pago)
        assert r.status_code == 200 and r.json()["estado_pago"] == "aprobado", r.text
        r = _avisar(cliente, clase, "2", "dispute.opened", dispute="77", reference=pago.referencia)
        assert r.status_code == 200, r.text
    db.expire_all()
    assert len(db.scalars(select(Contracargo).where(Contracargo.referencia_contracargo == "77")).all()) == 2
    r = _avisar(cliente, SegundaPasarela, "3", "dispute.lost", dispute="77")
    assert r.status_code == 200, r.text
    db.expire_all()
    quedo = {db.get(Pago, c.pago_id).pasarela: c.estado for c in db.scalars(select(Contracargo))}
    assert quedo["segunda"] == "perdido" and quedo["prueba"] in contracargos.CONTRACARGOS_ABIERTOS


def test_una_no_decide_sobre_lo_que_cobro_la_otra(cliente, db, esc, dos, monkeypatch):
    pago = _con(cliente, db, esc, monkeypatch, "prueba", 500)
    r = _aprueba(cliente, SegundaPasarela, pago)
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "PAGO_NO_ENCONTRADO"
    db.expire_all()
    assert db.get(Pago, pago.id).estado == "pendiente"
    evento = select(EventoAuditoria).where(EventoAuditoria.accion == "pago.aviso_de_otra_pasarela")
    assert db.scalar(evento) is not None
    assert _aprueba(cliente, PasarelaDePrueba, pago).json()["estado_pago"] == "aprobado"
    r = _avisar(cliente, SegundaPasarela, "9", "dispute.opened", dispute="d", reference=pago.referencia)
    assert r.status_code == 404
    assert db.scalar(select(Contracargo)) is None


def test_la_que_se_deja_de_usar_termina_lo_que_empezo(cliente, db, esc, dos, monkeypatch):
    pago = _con(cliente, db, esc, monkeypatch, "segunda", 500)
    monkeypatch.setattr(obtener_settings(), "pasarela", "prueba")
    assert {pasarela.para_cobrar("pse").nombre for _ in range(20)} == {"prueba"}
    assert _aprueba(cliente, SegundaPasarela, pago).json()["estado_pago"] == "aprobado"


def test_el_corte_del_dia_suma_las_dos_o_espera(cliente, db, esc, dos, monkeypatch):
    for i, (nombre, clase) in enumerate(dos.items()):
        pago = _con(cliente, db, esc, monkeypatch, nombre, 500 + i)
        assert _aprueba(cliente, clase, pago).status_code == 200
        clase.lineas.append(pasarela.LineaReporte("cobro", pago.referencia, "ch_1", pago.monto, reloj.ahora()))
    reloj.fijar_desplazamiento(timedelta(days=1))
    monkeypatch.setattr(SegundaPasarela, "falla", TimeoutError("x"))
    with pytest.raises(Exception) as e:
        conciliacion.leer_corte(db, None)
    assert e.value.codigo == "PASARELA_NO_RESPONDE"
    db.rollback()
    assert db.scalar(select(LineaCorte)) is None
    monkeypatch.setattr(SegundaPasarela, "falla", None)
    corte = conciliacion.leer_corte(db, None)
    db.commit()
    lineas = db.scalars(select(LineaCorte).where(LineaCorte.referencia_pasarela == "ch_1")).all()
    assert corte.origen == "varias" and {x.pasarela for x in lineas} == {"prueba", "segunda"}
