"""Avisos por correo: boleto emitido, resultado y ganador. Cola, sin repetidos, reintentos y tope."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.core.seguridad import huella, token_opaco
from app.modulos.acceso.modelos import MensajeSimulado, Rol, Sesion
from app.modulos.acceso.notificador_correo import ClienteResend, Mensaje, Respuesta
from app.modulos.catalogo.modelos import Parametro
from app.modulos.pagos import servicio as pagos
from app.modulos.piloto import servicio as piloto
from app.modulos.piloto.modelos import PilEnvio
from tests import fabricas
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a, vender
from tests.piloto.conftest import LLAVE, FalsoResend, consentir


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):  # type: ignore[no-untyped-def]
    def larga(db, usuario):  # type: ignore[no-untyped-def]
        token = token_opaco()
        db.add(Sesion(usuario_id=usuario.id, token_huella=huella(token), expira_en=reloj.ahora() + timedelta(days=400)))
        db.commit()
        return token

    monkeypatch.setattr(fabricas, "sesion_para", larga)


def _participante(cliente, db, correo_: str, documento: str):  # type: ignore[no-untyped-def]
    u, t = crear_usuario(db, correo=correo_, documento=documento)
    piloto.invitar(db, correo_, None)
    db.commit()
    consentir(cliente, correo_)
    return u, t


def _comprar(cliente, db, rifa, token, numeros):  # type: ignore[no-untyped-def]
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, p.json()["referencia"]), "aprobado", None)
    a = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert a.status_code == 200, a.text
    return p.json()["referencia"]


def test_compra_aprobada_encola_un_solo_aviso_y_el_trabajo_lo_entrega(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    ana, token = _participante(cliente, db, "ana@correo.com", "1000004821")
    ref = _comprar(cliente, db, rifa, token, [427])
    filas = db.scalars(select(PilEnvio)).all()
    assert len(filas) == 1 and filas[0].plantilla == "boleto_emitido" and filas[0].estado == "pendiente"
    assert filas[0].clave == f"boleto:{ref}" and filas[0].cuerpo is None  # el texto se arma al enviar
    # Un aviso repetido del mismo pago no duplica.
    piloto.al_cambiar_pago(
        db, {"tipo": "compra_boletos", "hacia": "aprobado", "pagador_id": str(ana.id), "referencia": ref}
    )
    db.commit()
    assert len(db.scalars(select(PilEnvio)).all()) == 1
    # En ensayo con el notificador simulado, el trabajo deja el aviso en el buzón simulado.
    assert piloto.enviar_pendientes(db) == 1
    msg = db.scalar(select(MensajeSimulado).where(MensajeSimulado.destino == "ana@correo.com"))
    assert (
        msg.asunto == f"Tu boleto de la rifa {rifa.codigo}" and "0427" in msg.cuerpo and "ENSAYO-CLV-0427" in msg.cuerpo
    )
    db.expire_all()
    fila = db.scalar(select(PilEnvio))
    assert fila.estado == "enviado" and fila.destino is None
    assert piloto.enviar_pendientes(db) == 0


def test_sorteo_confirmado_avisa_a_cada_titular_y_aparte_al_ganador(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from tests.test_sorteos import _equipo, _sortear

    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_venta", cantidad=1000)
    ana, _ = _participante(cliente, db, "ana@correo.com", "1000004821")
    beto, _ = _participante(cliente, db, "beto@correo.com", "1000004822")
    intruso, _ = crear_usuario(db, correo="intruso@correo.com", documento="1000004823")  # no invitado
    vender(db, rifa, [427, 428], ana)
    vender(db, rifa, [12], beto)
    vender(db, rifa, [13], intruso)
    eq = _equipo(db)
    _sortear(cliente, rifa, eq, "5427")
    filas = {(f.plantilla, f.estado, f.motivo) for f in db.scalars(select(PilEnvio))}
    assert filas == {
        ("aviso_ganador", "pendiente", None),
        ("resultado_sorteo", "pendiente", None),
        ("resultado_sorteo", "omitido", "no_invitado"),
    }
    assert piloto.enviar_pendientes(db) == 2
    mios = (f"Ganaste la rifa {rifa.codigo}", f"Resultado de la rifa {rifa.codigo}")
    buzon = {m.destino: m for m in db.scalars(select(MensajeSimulado).where(MensajeSimulado.asunto.in_(mios)))}
    assert buzon["ana@correo.com"].asunto == f"Ganaste la rifa {rifa.codigo}"
    assert buzon["beto@correo.com"].asunto == f"Resultado de la rifa {rifa.codigo}"
    assert "427" in buzon["beto@correo.com"].cuerpo and "intruso@correo.com" not in buzon


def _cola(db, n: int = 1) -> None:  # type: ignore[no-untyped-def]
    crear_usuario(db, roles=(Rol.ADMINISTRADOR,), correo="equipo@clover.test")
    for i in range(n):
        piloto.encolar_aviso(
            db,
            Mensaje(
                "correo", "equipo@clover.test", f"Aviso {i}", "Tu rifa cambió de estado.", datos={"clave": f"x:{i}"}
            ),
        )
    db.commit()


def _real(monkeypatch, falso: FalsoResend) -> ClienteResend:  # type: ignore[no-untyped-def]
    from tests.piloto.conftest import config_real

    monkeypatch.setattr(piloto, "config_correo", lambda: config_real())
    return ClienteResend(LLAVE, transporte=falso, esperar=lambda s: None, intentos=1)


def test_con_resend_el_trabajo_reintenta_con_espera_y_luego_da_por_fallido(db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    falso = FalsoResend([Respuesta(503)] * 5)
    cliente_resend = _real(monkeypatch, falso)
    _cola(db)
    assert piloto.enviar_pendientes(db, cliente_resend) == 0
    db.expire_all()
    f = db.scalar(select(PilEnvio))
    assert f.estado == "pendiente" and f.intentos == 1 and f.proximo_intento_en > reloj.ahora()
    assert falso.llamadas[0]["cabeceras"]["Idempotency-Key"] == f"clover-{f.id}"
    for _ in range(4):
        ir_a(reloj.ahora() + timedelta(hours=1))
        piloto.enviar_pendientes(db, cliente_resend)
    db.expire_all()
    f = db.scalar(select(PilEnvio))
    assert f.estado == "fallido" and f.intentos == 5 and f.destino is None and f.cuerpo is None


def test_con_resend_un_aviso_que_sale_borra_el_destino_y_el_cuerpo(db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    falso = FalsoResend()
    _cola(db)
    assert piloto.enviar_pendientes(db, _real(monkeypatch, falso)) == 1
    assert falso.destinos() == ["equipo@clover.test"] and "Tu rifa cambió" in falso.llamadas[0]["json"]["text"]
    db.expire_all()
    f = db.scalar(select(PilEnvio))
    assert (f.estado, f.destino, f.asunto, f.cuerpo, f.proveedor_id) == ("enviado", None, None, None, "re-id-1")


def test_los_avisos_se_frenan_antes_del_tope_para_dejar_cupo_a_los_codigos(db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    db.get(Parametro, piloto.PARAM_TOPE).valor = 3
    db.get(Parametro, piloto.PARAM_RESERVA).valor = 1
    db.commit()
    falso = FalsoResend()
    _cola(db, 4)
    assert piloto.enviar_pendientes(db, _real(monkeypatch, falso)) == 2
    db.expire_all()
    esperando = db.scalars(select(PilEnvio).where(PilEnvio.estado == "pendiente")).all()
    assert len(esperando) == 2 and all(f.motivo == "tope_diario" for f in esperando)
    assert all(f.proximo_intento_en > reloj.ahora() for f in esperando)
    assert len(falso.llamadas) == 2
