"""Conectar un correo del banco: la regla, el código de Gmail, la prueba y el sí de otra persona."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.breb import bancos
from app.modulos.breb.modelos import BrebCorreo
from tests.breb.ayudas import CORREO, DIRECCION, LLAVE, aprobar, correo, firmar, pedir, saldo

URL = "/admin/finanzas/breb/correos"
NUEVO = "avisos.clover2@gmail.com"


def _conectar(cliente, quien, **k):
    datos = {"correo": NUEVO, "proveedor": "gmail", "banco": "ejemplo", "destino_tipo": "llave", "destino": LLAVE, **k}
    return cliente.post(URL, json=datos, headers=quien.h)


def _de_google(para: str = NUEVO, codigo: str = "482107315", **k) -> bytes:
    """Su forma exacta no está confirmada: solo se exige quién lo manda y firma, el código y que nombre el correo."""
    crudo = (
        f"From: Gmail Team <{k.pop('de', 'forwarding-noreply@google.com')}>\r\nTo: {k.pop('a', DIRECCION)}\r\n"
        f"Subject: (#{codigo}) Confirmación de reenvío de Gmail: {para}\r\nDate: Mon, 04 Jan 2027 10:00:00 -0500\r\n"
        "Message-ID: <x@google.com>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n"
        f"{para} quiere reenviar su correo.\r\nhttps://mail-settings.google.com/mail/123456789\r\n"
    ).encode()
    return firmar(crudo, **{"dominio": "google.com", "clave": "google", **k})


def test_de_principio_a_fin(cliente, db, listo):
    camila, sofia = listo.eq.camila, listo.eq.sofia
    r = _conectar(cliente, camila, dueno="Camila Ríos")
    assert r.status_code == 201, r.text
    c = r.json()
    assert c["estado_texto"] == "Esperando la primera prueba" and c["codigo"] is None
    assert c["regla"]["direccion"] == DIRECCION and c["regla"]["pide_codigo"] and len(c["regla"]["pasos"]) == 4
    url = f"{URL}/{c['id']}"
    pedido = cliente.post(f"{url}/aprobacion", json={"motivo_codigo": "nuevo"}, headers=camila.h)
    assert pedido.status_code == 409 and pedido.json()["error"]["codigo"] == "CORREO_SIN_PROBAR"

    listo.caja.leer(db, _de_google())
    assert cliente.get(url, headers=camila.h).json()["codigo"]["codigo"] == "482 107 315"

    [prueba] = listo.caja.leer(db, correo(1_000, para=NUEVO))
    assert prueba.estado == "prueba" and saldo(db, "cobros_por_identificar") == -1_000
    c = cliente.get(url, headers=camila.h).json()
    assert c["estado"] == "probado" and c["prueba"]["llego"] and c["codigo"] is None and c["puede_pedir_aprobacion"]

    c = cliente.post(f"{url}/aprobacion", json={"motivo_codigo": "nuevo"}, headers=camila.h).json()
    assert c["estado"] == "por_aprobar" and c["estado_texto"] == "Falta el sí de otra persona"
    ap = c["aprobacion"]["id"]
    assert aprobar(cliente, ap, camila).status_code in (403, 409)
    assert aprobar(cliente, ap, sofia).status_code == 200
    c = cliente.get(url, headers=camila.h).json()
    assert c["estado_texto"] == "Funcionando" and c["aprobado_por"] == "Sofía Mejía"
    # Ya confirma pagos.
    compra = pedir(cliente, db)
    assert listo.caja.leer(db, correo(compra.valor, para=NUEVO))[-1].estado == "confirmada"
    lista = cliente.get(URL, headers=camila.h).json()
    assert lista["hoy"] == 2 and {x["correo"]: x["hoy"] for x in lista["correos"]} == {CORREO: 0, NUEVO: 2}


def test_quien_lo_conecto_no_lo_aprueba_aunque_lo_pida_otro(cliente, db, listo):
    c = _conectar(cliente, listo.eq.camila).json()
    listo.caja.leer(db, correo(1_000, para=NUEVO))
    r = cliente.post(f"{URL}/{c['id']}/aprobacion", json={"motivo_codigo": "nuevo"}, headers=listo.eq.sofia.h).json()
    assert aprobar(cliente, r["aprobacion"]["id"], listo.eq.camila).status_code == 409
    assert aprobar(cliente, r["aprobacion"]["id"], listo.eq.daniel).status_code == 200


def test_negado_vuelve_a_poderse_pedir(cliente, db, listo):
    c = _conectar(cliente, listo.eq.camila).json()
    listo.caja.leer(db, correo(1_000, para=NUEVO))
    url = f"{URL}/{c['id']}"
    ap = cliente.post(f"{url}/aprobacion", json={"motivo_codigo": "nuevo"}, headers=listo.eq.camila.h).json()
    cuerpo = {"motivo_codigo": "datos_no_coinciden", "motivo_detalle": "Ese correo no es de Clover"}
    cliente.post(f"/admin/aprobaciones/{ap['aprobacion']['id']}/rechazo", json=cuerpo, headers=listo.eq.sofia.h)
    c = cliente.get(url, headers=listo.eq.camila.h).json()
    assert c["estado"] == "probado" and c["puede_pedir_aprobacion"]


def test_outlook_redirige_y_no_pide_codigo(cliente, db, listo):
    c = _conectar(cliente, listo.eq.camila, correo="pagos@outlook.com", proveedor="outlook").json()
    assert c["regla"]["accion"] == "Redirigir a" and not c["regla"]["pide_codigo"]
    assert any("Redirigir a" in p for p in c["regla"]["pasos"])


@pytest.mark.parametrize(
    "como",
    [
        {"de": "forwarding-noreply@google.com", "dominio": "ladron.test", "clave": "ladron"},
        {"de": "forwarding-noreply@ladron.test", "dominio": "ladron.test", "clave": "ladron"},
        {"de": "otra-cosa@google.com"},
        {"para": "otro@gmail.com"},
        {"a": "otra@direccion.test"},
        {"length": True},
        {"codigo": "12"},
    ],
)
def test_el_codigo_solo_de_google_y_para_ese_correo(cliente, db, listo, como):
    c = _conectar(cliente, listo.eq.camila).json()
    listo.caja.leer(db, _de_google(**como))
    assert cliente.get(f"{URL}/{c['id']}", headers=listo.eq.camila.h).json()["codigo"] is None


def test_el_codigo_solo_mientras_se_conecta(cliente, db, listo):
    """A uno que ya funciona no se le guarda ninguno: nadie lo puede usar para reenviar otra cosa."""
    listo.caja.leer(db, _de_google(CORREO))
    db.expire_all()
    assert db.scalar(select(BrebCorreo.codigo_gmail)) is None


def test_desconectar(cliente, db, listo):
    url = f"{URL}/{listo.correo.id}/desconectar"
    assert cliente.post(url, json={}, headers=listo.eq.camila.h).status_code == 422
    compra = pedir(cliente, db)
    r = cliente.post(url, json={"motivo_codigo": "seguridad"}, headers=listo.eq.camila.h)
    assert r.status_code == 200 and r.json()["estado"] == "desconectado"
    assert cliente.post(url, json={"motivo_codigo": "seguridad"}, headers=listo.eq.camila.h).status_code == 409
    [t] = listo.caja.leer(db, correo(compra.valor))
    assert t.estado == "sospechosa"  # desde ya no confirma nada
    assert cliente.get(URL, headers=listo.eq.camila.h).json()["correos"] == []
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "breb.correo_desconectado"))
    assert CORREO not in str(evento.datos)


def test_sin_avisos_hace_rato(cliente, db, listo):
    listo.correo.ultimo_aviso_en = reloj.ahora() - timedelta(days=3)
    db.commit()
    [c] = cliente.get(URL, headers=listo.eq.camila.h).json()["correos"]
    assert c["estado"] == "sin_avisos" and c["estado_texto"] == "Sin avisos hace rato"


@pytest.mark.parametrize(
    ("cambio", "codigo"),
    [
        ({"correo": "sin arroba"}, "DATOS_INVALIDOS"),
        ({"destino_tipo": "cuenta", "destino": "12"}, "DATOS_INVALIDOS"),
        ({"banco": "bancolombia"}, "BANCO_SIN_FORMATO"),
        ({"correo": CORREO.upper()}, "CORREO_YA_CONECTADO"),
    ],
)
def test_datos_que_no_sirven(cliente, db, listo, cambio, codigo):
    assert _conectar(cliente, listo.eq.camila, **cambio).json()["error"]["codigo"] == codigo


def test_bancolombia_se_ve_pero_espera_su_correo(cliente, db, listo):
    """Apagado: nadie sabe todavía cómo escribe. Aquí no hay remitente ni dominio suyo."""
    lista = cliente.get(URL, headers=listo.eq.camila.h).json()["bancos"]
    assert {"clave": "bancolombia", "nombre": "Bancolombia", "disponible": False} in lista
    assert bancos.de("bancolombia") is None
    assert "Bancolombia" in _conectar(cliente, listo.eq.camila, banco="bancolombia").json()["error"]["mensaje"]


def test_el_guion_dice_lo_que_falta_para_leer_un_banco(monkeypatch):
    from scripts.revisar_correo_banco import revisar

    crudo = correo(159_983, comprobante="M1")
    assert "valor=159983" in revisar(crudo)[-1]
    monkeypatch.delitem(bancos.FORMATOS, "ejemplo")
    salida = "\n".join(revisar(crudo))
    assert "La firma sirve: sí" in salida and "Falta su Formato" in salida and "Recibiste $ 159.983" in salida
