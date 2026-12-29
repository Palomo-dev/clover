"""C4: la respuesta a un contracargo sale de verdad hacia la pasarela. Si no puede salir, el panel no dice que salió."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.core.externos import OrdenRechazada
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import contracargos
from app.modulos.dinero_entrega.modelos import Contracargo
from tests.dinero_entrega.test_contracargos_conciliacion import _contracargo
from tests.proveedores.test_pasarela import _avisar, _comprado

EVIDENCIAS = ["boleto_nominativo", "segundo_paso"]


@pytest.fixture
def disputa(cliente, db, esc, otra_pasarela):
    pago = _comprado(cliente, db, otra_pasarela, esc)
    _avisar(
        cliente, otra_pasarela, "ev-d", "dispute.opened", reason="No la reconoce", dispute="dp_1",
        reference=pago.referencia, amount_in_cents=pago.monto * 100,
    )  # fmt: skip
    return pago, f"/admin/finanzas/contracargos/{db.scalar(select(Contracargo.codigo))}"


def _responder(cliente, esc, url):
    r = cliente.post(f"{url}/respuesta", headers=esc.eq.camila.h, json={"evidencias": EVIDENCIAS})
    assert r.status_code == 200, r.text
    return r.json()


def _ver(cliente, esc, url):
    return cliente.get(url, headers=esc.eq.camila.h).json()


def _adelantar(horas: int = 2) -> None:
    reloj.fijar_desplazamiento(reloj.desplazamiento() + timedelta(hours=horas))


def test_la_respuesta_sale_con_la_evidencia_elegida(cliente, db, esc, otra_pasarela, disputa):
    pago, url = disputa
    assert _ver(cliente, esc, url)["respuesta_llega_al_banco"] is True
    r = _responder(cliente, esc, url)
    assert "Sale hacia el banco" in r["mensaje"] and r["respuesta"]["envio"] == "por_enviar"
    assert otra_pasarela.respuestas == []  # sale después, en un trabajo
    assert contracargos.enviar_respuestas(db) == 1 and contracargos.enviar_respuestas(db) == 0
    [enviada] = otra_pasarela.respuestas
    assert (enviada.referencia_contracargo, enviada.valor) == ("dp_1", pago.monto)
    assert (enviada.pago_referencia, enviada.pago_referencia_pasarela) == (pago.referencia, pago.referencia_pasarela)
    assert [e["codigo"] for e in enviada.evidencias] == EVIDENCIAS and all(e["titulo"] for e in enviada.evidencias)
    visto = _ver(cliente, esc, url)["respuesta"]
    assert visto["envio"] == "enviada" and visto["enviada_en"]
    accion = EventoAuditoria.accion == "contracargo.respuesta_enviada"
    assert db.scalar(select(func.count()).select_from(EventoAuditoria).where(accion)) == 1


def test_si_la_pasarela_no_contesta_se_insiste_y_se_avisa(cliente, db, esc, otra_pasarela, disputa):
    _, url = disputa
    _responder(cliente, esc, url)
    otra_pasarela.falla = TimeoutError("no contesta")
    for _ in range(contracargos.INTENTOS_PARA_AVISAR):
        assert contracargos.enviar_respuestas(db) == 0
        assert contracargos.enviar_respuestas(db) == 0  # no insiste sin parar
        _adelantar()
    visto = _ver(cliente, esc, url)
    assert visto["respuesta"]["envio"] == "por_enviar" and visto["revision"] == "respuesta_sin_enviar"
    otra_pasarela.falla = None
    assert contracargos.enviar_respuestas(db) == 1 and len(otra_pasarela.respuestas) == 1
    visto = _ver(cliente, esc, url)
    assert visto["respuesta"]["envio"] == "enviada" and visto["revision"] is None


def test_si_la_pasarela_no_la_recibe_lo_mira_una_persona(cliente, db, esc, otra_pasarela, disputa):
    _, url = disputa
    _responder(cliente, esc, url)
    otra_pasarela.falla = OrdenRechazada("El plazo para responder ya pasó.")
    assert contracargos.enviar_respuestas(db) == 0
    _adelantar()
    otra_pasarela.falla = None
    assert contracargos.enviar_respuestas(db) == 0 and otra_pasarela.respuestas == []  # ya dijo que no
    visto = _ver(cliente, esc, url)
    assert visto["respuesta"]["envio"] == "rechazada" and visto["revision"] == "respuesta_sin_enviar"


def test_sin_pasarela_real_se_guarda_y_se_dice_la_verdad(cliente, db, esc):
    _contracargo(cliente, esc)
    url = f"/admin/finanzas/contracargos/{db.scalar(select(Contracargo.codigo))}"
    assert _ver(cliente, esc, url)["respuesta_llega_al_banco"] is False
    r = _responder(cliente, esc, url)
    assert r["mensaje"].startswith("Guardamos la respuesta") and "Todavía no le llega al banco" in r["mensaje"]
    assert r["respuesta"]["envio"] == "guardada" and r["estado"] == "respondido"
    assert contracargos.enviar_respuestas(db) == 0
    assert _ver(cliente, esc, url)["respuesta"]["envio"] == "guardada"
