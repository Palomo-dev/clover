"""Retomar la verificación: lo que el servidor ya revisó no se vuelve a pedir si la app se cierra."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.identidad import vida
from app.modulos.identidad.modelos import EstadoPrueba, Paso, PruebaVida
from app.modulos.rifadores.modelos import PerfilRifador
from tests.fabricas import cabeceras, crear_rifador
from tests.identidad.test_lectura import _papel
from tests.identidad.test_rutas import subir

NADA = {"frente": None, "respaldo": None, "selfie": None}


@pytest.fixture
def rifador(db):  # type: ignore[no-untyped-def]
    u, token = crear_rifador(db, "Marta Ruiz")
    db.get(PerfilRifador, u.id).estado_verificacion = "sin_enviar"
    db.commit()
    return u, cabeceras(token)


@pytest.fixture(autouse=True)
def lector_que_acepta(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    """Aquí no se prueba la lectura: toda foto sirve."""
    from app.modulos.jugadores import lector

    class Acepta:
        def revisar(self, *_: object) -> None: ...

    monkeypatch.setattr(lector, "lector_actual", lambda: Acepta())


def _avance(cliente, h) -> dict:  # type: ignore[no-untyped-def]
    r = cliente.get("/identidad/avance", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def _lado(cliente, h, lado: str) -> str:  # type: ignore[no-untyped-def]
    ref = subir(cliente, h, _papel(f"Foto de prueba {lado}"))
    r = cliente.post("/identidad/documento/lado", json={"archivo": ref, "lado": lado}, headers=h)
    assert r.status_code == 200, r.text
    return ref


def _selfie(cliente, db, u, h, hace: timedelta = timedelta()) -> str:  # type: ignore[no-untyped-def]
    ref = subir(cliente, h, _papel("Selfie de prueba"))
    ahora = reloj.ahora()
    db.add(
        PruebaVida(
            usuario_id=u.id,
            pasos=[str(p) for p in Paso],
            hechos=4,
            intentos=0,
            estado=EstadoPrueba.COMPLETA,
            selfie_ref=ref,
            vida_pb=9000,
            vence_en=ahora,
            completada_en=ahora - hace,
        )
    )
    db.commit()
    return ref


def test_lo_revisado_se_retoma_y_gana_la_ultima_foto(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    u, h = rifador
    assert cliente.get("/identidad/avance").status_code == 401
    assert _avance(cliente, h) == NADA
    subir(cliente, h, _papel("Una foto sin revisar"))  # subida, pero nadie la revisó
    assert _avance(cliente, h) == NADA
    _lado(cliente, h, "frente")
    frente = _lado(cliente, h, "frente")
    assert _avance(cliente, h) == {**NADA, "frente": frente}
    respaldo = _lado(cliente, h, "respaldo")
    selfie = _selfie(cliente, db, u, h)
    assert _avance(cliente, h) == {"frente": frente, "respaldo": respaldo, "selfie": selfie}
    # Cada quien ve solo lo suyo.
    _, otro = crear_rifador(db, "Otra Persona")
    assert _avance(cliente, cabeceras(otro)) == NADA
    # Lo que se borra ya no cuenta.
    assert cliente.delete(f"/archivos/{respaldo}", headers=h).status_code == 204
    assert _avance(cliente, h)["respaldo"] is None


def test_la_selfie_vieja_se_repite(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    u, h = rifador
    _selfie(cliente, db, u, h, timedelta(minutes=vida.MINUTOS_PARA_USARLA + 1))
    assert _avance(cliente, h) == NADA


def test_lo_enviado_no_se_vuelve_a_ofrecer(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    """Después de un rechazo se toman todas de nuevo; de esas nuevas, las que sirvan sí se retoman."""
    u, h = rifador
    _lado(cliente, h, "frente")  # una anterior que cambió antes de enviar
    fotos = {"cedula_frente_ref": _lado(cliente, h, "frente"), "cedula_reverso_ref": _lado(cliente, h, "respaldo")}
    fotos["selfie_ref"] = _selfie(cliente, db, u, h)
    r = cliente.post("/rifador/verificacion", json={**fotos, "biometria_autorizada": True}, headers=h)
    assert r.status_code == 201, r.text
    assert _avance(cliente, h) == NADA
    db.scalar(select(PerfilRifador).where(PerfilRifador.usuario_id == u.id)).estado_verificacion = "rechazada"
    db.commit()
    nueva = _lado(cliente, h, "frente")
    assert _avance(cliente, h) == {**NADA, "frente": nueva}
