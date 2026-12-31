"""Identidad repetida: el panel dice con quién coincide, deja comparar y cada caso tiene su cierre."""

import numpy as np
import pytest
from sqlalchemy import func, select

from app.core import eventos, reloj
from app.modulos.identidad import caras_repetidas
from app.modulos.identidad.modelos import ParejaRevisada, PatronRostro
from app.modulos.identidad.rostro import MODELO_PATRON
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, TipoPersona, VerificacionIdentidad
from app.modulos.soporte_control.modelos import SopAlerta
from tests.fabricas import cabeceras, crear_rifador, fotos_identidad
from tests.identidad.test_cara_repetida import _alta
from tests.identidad.test_rutas import _panel

NOTA = "Los llamamos por video a los dos: son gemelos."


def _cara(n: int) -> np.ndarray:
    cara = np.zeros(128, np.float32)
    cara[n] = 1
    return cara


def _persona(db, nombre: str, documento: str, cara: int, estado: str):  # type: ignore[no-untyped-def]
    """Un rifador que ya envió su verificación, con su cara guardada. Sin leer una cédula: eso ya se prueba aparte."""
    u, token = crear_rifador(db, nombre)
    perfil = db.get(PerfilRifador, u.id)
    perfil.tipo_persona, perfil.nit, perfil.representante_nombre = TipoPersona.NATURAL, None, None
    perfil.documento_numero, perfil.estado_verificacion = documento, estado
    v = VerificacionIdentidad(
        rifador_id=u.id,
        proveedor="propio",
        referencia_proveedor=f"PRUEBA-{documento}",
        biometria_autorizada=True,
        resultado="revision_manual",
        estado=estado,
        enviada_en=reloj.ahora(),
        **fotos_identidad(db, u.id),
    )
    db.add(v)
    db.flush()
    fila = PatronRostro(verificacion_id=v.id, usuario_id=u.id, modelo=MODELO_PATRON, creada_en=reloj.ahora())
    caras_repetidas._cerrar(fila, caras_repetidas._llavero(), _cara(cara))
    db.add(fila)
    db.commit()
    return cabeceras(token), v


@pytest.fixture
def dos(db):  # type: ignore[no-untyped-def]
    """La misma cara con dos cédulas. La primera ya está aprobada; la segunda espera a una persona."""
    _persona(db, "Marta Ruiz", "1020304050", 0, "aprobada")
    suya, v = _persona(db, "Lucía Ruiz", "1020304068", 0, "en_revision_manual")
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    return suya, h, f"/admin/verificaciones/{v.id}", v


def _error(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["codigo"]


@pytest.mark.usefixtures("de_verdad")
def test_el_detalle_dice_con_quien_coincide_y_trae_sus_fotos(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    """De punta a punta, con cédulas y fotos."""
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    _alta(cliente, monkeypatch, "dos@ejemplo.com", "1020304068")
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    v = db.scalar(select(VerificacionIdentidad).where(VerificacionIdentidad.estado == "en_revision_manual"))
    url = f"/admin/verificaciones/{v.id}"
    [otra] = cliente.get(url, headers=h).json()["repetidas"]
    primero = db.scalar(select(PerfilRifador).where(PerfilRifador.documento_numero == "1020304050"))
    assert otra["rifador_id"] == str(primero.usuario_id) and otra["nombre_titular"] == primero.nombre_titular
    assert otra["coincide"] == ["cara"] and otra["cara"] == "misma" and otra["distintas"] is None
    assert otra["estado"] == "aprobada" and otra["documento"].endswith("4050") and "1020304050" not in str(otra)
    assert {x["estado"] for x in otra["imagenes"]} == {"disponible"}
    # Desde el otro lado también se ve, aunque ya esté aprobada.
    [vuelta] = cliente.get(f"/admin/verificaciones/{otra['verificacion_id']}", headers=h).json()["repetidas"]
    assert vuelta["documento"].endswith("4068")


def test_mismo_documento_con_otra_cara_se_nota(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _persona(db, "Marta Ruiz", "1020304050", 0, "aprobada")
    _, v = _persona(db, "Marta Ruiz", "1020304050", 1, "en_revision_manual")
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    [otra] = cliente.get(f"/admin/verificaciones/{v.id}", headers=h).json()["repetidas"]
    assert otra["coincide"] == ["documento"] and otra["cara"] == "otra"


def test_la_misma_cuenta_bancaria_tambien_se_ve(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _persona(db, "Marta Ruiz", "1020304050", 0, "aprobada")
    _, v = _persona(db, "Pedro Díaz", "1020304068", 1, "en_revision_manual")
    for c in db.scalars(select(CuentaBancaria)):
        c.huella_numero = "la-misma"
    db.commit()
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    [otra] = cliente.get(f"/admin/verificaciones/{v.id}", headers=h).json()["repetidas"]
    assert otra["coincide"] == ["cuenta_bancaria"] and otra["cara"] == "otra"


def test_sin_coincidencias_la_lista_va_vacia(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _persona(db, "Marta Ruiz", "1020304050", 0, "aprobada")
    _, v = _persona(db, "Pedro Díaz", "1020304068", 1, "en_revision_manual")
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    assert cliente.get(f"/admin/verificaciones/{v.id}", headers=h).json()["repetidas"] == []


def test_aprobar_pide_decir_que_son_personas_distintas_y_no_vuelve_a_avisar(cliente, db, dos) -> None:  # type: ignore[no-untyped-def]
    _, h, url, v = dos
    cuerpo = {"decision": "aprobar", "confirma_revision": True, "nota": NOTA}
    r = cliente.post(f"{url}/decision", headers=h, json=cuerpo)
    assert r.status_code == 422 and _error(r) == "IDENTIDAD_REPETIDA"
    corta = cliente.post(f"{url}/decision", headers=h, json=cuerpo | {"personas_distintas": True, "nota": "gemelos"})
    assert corta.status_code == 422
    assert db.scalar(select(func.count()).select_from(ParejaRevisada)) == 0
    r = cliente.post(f"{url}/decision", headers=h, json=cuerpo | {"personas_distintas": True})
    assert r.status_code == 200, r.text
    db.expire_all()
    patron = caras_repetidas.abrir(db.scalar(select(PatronRostro).where(PatronRostro.usuario_id == v.rifador_id)))
    assert caras_repetidas.buscar(db, v.rifador_id, "1020304068", patron) is None
    [otra] = cliente.get(url, headers=h).json()["repetidas"]
    assert otra["distintas"]["en"] and otra["distintas"]["por"]


@pytest.mark.parametrize(
    ("motivo", "alertas", "lee"),
    [
        ("persona_con_otra_cuenta", 0, "Ya tienes otra cuenta de rifador en Clover."),
        ("suplantacion", 1, "No pudimos confirmar que esta identidad sea tuya."),
    ],
)
def test_rechazar_por_repetida_cierra_el_caso(cliente, db, dos, motivo, alertas, lee) -> None:  # type: ignore[no-untyped-def]
    suya, h, url, v = dos
    primero = db.scalar(select(PerfilRifador).where(PerfilRifador.documento_numero == "1020304050"))
    cuerpo = {"decision": "rechazar", "motivo_codigo": motivo, "motivo_detalle": "Comparamos las fotos de los dos."}
    otra_vez = cliente.post(f"{url}/decision", headers=h, json=cuerpo | {"permitir_nuevo_intento": True})
    assert _error(otra_vez) == "NUEVO_INTENTO_NO_PERMITIDO"
    r = cliente.post(f"{url}/decision", headers=h, json=cuerpo)
    assert r.status_code == 200 and r.json()["verificacion"]["permitir_nuevo_intento"] is False, r.text
    ve = cliente.get("/rifador/verificacion", headers=suya).json()
    assert ve["motivo"]["texto"] == lee and ve["puede_reintentar"] is False
    # Ni quién es la otra persona ni cómo se supo.
    assert primero.nombre_titular not in str(ve) and "4050" not in str(ve) and "cara" not in str(ve["motivo"]).lower()
    abiertas = db.scalars(select(SopAlerta).where(SopAlerta.regla == "identidad_suplantada")).all()
    assert len(abiertas) == alertas
    if alertas:
        assert set(abiertas[0].usuarios) == {str(v.rifador_id), str(primero.usuario_id)}


def test_a_quien_no_puede_corregir_no_se_le_pide_repetir_una_foto(cliente, db, dos) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.avisos.modelos import Aviso

    _, h, url, v = dos
    cuerpo = {"motivo_codigo": "persona_con_otra_cuenta", "motivo_detalle": "Comparamos las fotos de los dos."}
    cliente.post(f"{url}/decision", headers=h, json=cuerpo | {"decision": "rechazar"})
    asuntos = str([vars(a) for a in db.scalars(select(Aviso).where(Aviso.usuario_id == v.rifador_id))])
    assert "corregir una foto" not in asuntos and "no fue aprobada" in asuntos


def test_la_pareja_se_borra_con_la_cuenta(cliente, db, dos) -> None:  # type: ignore[no-untyped-def]
    _, h, url, v = dos
    cuerpo = {"decision": "aprobar", "confirma_revision": True, "nota": NOTA, "personas_distintas": True}
    assert cliente.post(f"{url}/decision", headers=h, json=cuerpo).status_code == 200
    eventos.publicar(db, "usuario.cuenta_eliminada", {"usuario_id": str(v.rifador_id)})
    db.commit()
    assert db.scalar(select(func.count()).select_from(ParejaRevisada)) == 0


def test_una_cedula_se_verifica_en_una_sola_cuenta(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    """Si la aprobada es la que suplanta, cumplimiento la bloquea y la persona de verdad puede verificarse."""
    from app.modulos.acceso import servicio as acceso
    from app.modulos.rifadores import previa

    _, falsa = _persona(db, "Marta Ruiz", "1020304050", 0, "aprobada")
    _, v = _persona(db, "Marta Ruiz", "1020304050", 1, "en_revision_manual")
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    aprobar = {"decision": "aprobar", "nota": NOTA, "confirma_revision": True}
    url = f"/admin/verificaciones/{v.id}/decision"
    r = cliente.post(url, json=aprobar, headers=h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CEDULA_YA_VERIFICADA"
    monkeypatch.setattr(acceso, "cuenta_bloqueada", lambda _db, ident: ident == falsa.rifador_id)
    assert previa.cedula_ocupada(db, "1020304050") is False
    r = cliente.post(url, json=aprobar, headers=h)
    assert r.status_code == 200, r.text
