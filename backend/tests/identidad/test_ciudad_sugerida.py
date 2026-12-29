"""La ciudad del perfil público se propone con la cédula que ya se envió; nunca se guarda sola."""

import pytest

from app.core import reloj
from app.modulos.rifadores.modelos import PerfilRifador, VerificacionIdentidad
from tests.fabricas import cabeceras, crear_rifador
from tests.identidad.test_lectura import _foto, _papel
from tests.identidad.test_rutas import subir

RUTA = "/rifador/perfil-publico/ciudad-sugerida"


@pytest.fixture
def rifador(db):  # type: ignore[no-untyped-def]
    u, token = crear_rifador(db, "Marta Ruiz")
    return u, cabeceras(token)


def _verificada(cliente, db, u, h, frente: bytes, respaldo: bytes) -> None:  # type: ignore[no-untyped-def]
    db.add(
        VerificacionIdentidad(
            rifador_id=u.id,
            proveedor="propio",
            referencia_proveedor="REF-1",
            biometria_autorizada=True,
            resultado="aprobada",
            estado="aprobada",
            enviada_en=reloj.ahora(),
            cedula_frente_ref=subir(cliente, h, frente),
            cedula_reverso_ref=subir(cliente, h, respaldo),
        )
    )
    db.commit()


@pytest.mark.usefixtures("de_verdad")
def test_propone_donde_se_expidio_la_cedula(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    u, h = rifador
    assert cliente.get(RUTA, headers=h).json() == {"ciudad": None}  # sin fotos no hay de dónde
    antes = db.get(PerfilRifador, u.id).ciudad
    _verificada(cliente, db, u, h, _foto("amarilla_frente"), _foto("amarilla_respaldo"))
    r = cliente.get(RUTA, headers=h)
    assert r.status_code == 200 and r.json() == {"ciudad": "Envigado"}
    db.expire_all()
    assert db.get(PerfilRifador, u.id).ciudad == antes


@pytest.mark.usefixtures("de_verdad")
def test_si_no_se_lee_no_propone_nada(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    u, h = rifador
    _verificada(cliente, db, u, h, _papel("Factura de venta", "Total"), _papel("Otra hoja", "Sin cédula"))
    assert cliente.get(RUTA, headers=h).json() == {"ciudad": None}


def test_el_lector_simulado_no_inventa_la_ciudad(cliente, db, rifador) -> None:  # type: ignore[no-untyped-def]
    u, h = rifador
    _verificada(cliente, db, u, h, _papel("Cédula uno"), _papel("Cédula dos"))
    assert cliente.get(RUTA, headers=h).json() == {"ciudad": None}
