"""La misma cara en dos perfiles: se nota, lo mira una persona y el patrón se guarda cifrado y se borra a tiempo."""

import base64

import numpy as np
import pytest
from pydantic import SecretStr
from sqlalchemy import func, select, text

from app.core import eventos
from app.core.config import obtener_settings
from app.modulos.identidad import caras_repetidas, fotos, rostro
from app.modulos.identidad.modelos import PatronRostro
from app.modulos.rifadores.modelos import PerfilRifador, VerificacionIdentidad
from tests.identidad import fabrica as f
from tests.identidad.test_lectura import CHICA
from tests.identidad.test_rutas import _panel, prueba_completa, subir

pytestmark = pytest.mark.usefixtures("de_verdad")

UNA = "uno:" + base64.b64encode(b"1" * 32).decode()
DOS = "dos:" + base64.b64encode(b"2" * 32).decode()


def _alta(cliente, monkeypatch, correo: str, numero: str, *, vivo: float = 0.95, autoriza: bool = True):  # type: ignore[no-untyped-def]
    from tests.test_rifadores import datos_natural, ingresar_rifadores

    h = ingresar_rifadores(cliente, correo)
    datos = datos_natural() | {"numero_cedula": numero}
    r = cliente.post("/rifador/registro", headers=h, json=datos)
    assert r.status_code == 201, r.text
    monkeypatch.setattr(rostro, "en_vivo", lambda *_: vivo)
    quien = f.Persona(numero=numero, apellidos=("GOMEZ", "RUIZ"), nombres=("ANDRES", ""), sexo="M")
    refs = [subir(cliente, h, f.tomar(g(quien), **CHICA)) for g in (f.digital_frente, f.digital_respaldo)]
    cuerpo = {
        "cedula_frente_ref": refs[0],
        "cedula_reverso_ref": refs[1],
        "selfie_ref": prueba_completa(cliente, h) if autoriza else None,
        "biometria_autorizada": autoriza,
    }
    r = cliente.post("/rifador/verificacion", headers=h, json=cuerpo)
    assert r.status_code == 201, r.text
    return h, r.json()


def _cuantos(db) -> int:  # type: ignore[no-untyped-def]
    return db.scalar(select(func.count()).select_from(PatronRostro))


def _razon(db, cliente, h) -> dict | None:  # type: ignore[no-untyped-def]
    v = db.scalar(select(VerificacionIdentidad).order_by(VerificacionIdentidad.enviada_en.desc()))
    d = cliente.get(f"/admin/verificaciones/{v.id}", headers=h).json()
    return next((x for x in d["revision_automatica"]["razones"] if x["clave"] == "rostro_unico"), None)


def test_la_misma_cara_con_otra_cedula_la_mira_una_persona(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _, uno = _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    assert uno["estado"] == "aprobada"
    _, dos = _alta(cliente, monkeypatch, "dos@ejemplo.com", "1020304068")
    assert dos["estado"] == "en_revision_manual"  # nunca se rechaza sola
    assert "otro perfil" not in str(dos)  # a la persona no se le dice con quién se parece
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    p = _razon(db, cliente, h)
    primero = db.scalar(select(PerfilRifador).where(PerfilRifador.documento_numero == "1020304050"))
    assert p is not None and p["color"] == "rojo" and primero.nombre_titular in p["detalle"]


def test_otra_cara_no_se_confunde(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    otra = np.zeros(128, np.float32)
    otra[0] = 1
    monkeypatch.setattr(rostro, "patron", lambda *_: otra)
    _, dos = _alta(cliente, monkeypatch, "dos@ejemplo.com", "1020304068")
    assert dos["estado"] == "aprobada" and _cuantos(db) == 2


def test_volver_a_enviar_lo_de_uno_mismo_no_cuenta(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    v = db.scalar(select(VerificacionIdentidad))
    patron = caras_repetidas.abrir(db.scalar(select(PatronRostro)))
    assert caras_repetidas.buscar(db, v.rifador_id, "1020304050", patron) is None
    # Dos empresas de una misma persona: ya lo dice «un solo perfil por persona», no se repite con la cara.
    otro, _ = _panel(db, "otro@clover.test", "operaciones")
    assert caras_repetidas.buscar(db, otro.id, "1020304050", patron) is None
    assert caras_repetidas.buscar(db, otro.id, "999", patron) is not None


@pytest.mark.parametrize(("vivo", "autoriza"), [(0.02, True), (0.95, False)])
def test_sin_permiso_o_con_una_foto_de_pantalla_no_se_guarda(cliente, db, monkeypatch, vivo, autoriza) -> None:  # type: ignore[no-untyped-def]
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050", vivo=vivo, autoriza=autoriza)
    assert _cuantos(db) == 0


def test_se_guarda_cifrado_y_cambia_de_clave(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(UNA))
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    fila = db.scalar(select(PatronRostro))
    antes = caras_repetidas.abrir(fila)
    assert antes.shape == (128,) and antes.tobytes() not in fila.cifrado and fila.clave_id == "uno"
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(f"{DOS},{UNA}"))
    assert caras_repetidas.pendientes_de_rotar(db) == 1
    assert caras_repetidas.rotar(db) == 1 and caras_repetidas.pendientes_de_rotar(db) == 0
    db.expire_all()
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(DOS))
    assert np.array_equal(caras_repetidas.abrir(db.scalar(select(PatronRostro))), antes)


def test_un_patron_que_no_abre_no_frena_a_nadie_y_lo_mira_una_persona(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(UNA))
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(DOS))
    _, dos = _alta(cliente, monkeypatch, "dos@ejemplo.com", "1020304068")
    assert dos["estado"] == "en_revision_manual"


def test_se_borra_con_las_fotos_y_con_la_cuenta(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _alta(cliente, monkeypatch, "uno@ejemplo.com", "1020304050")
    _alta(cliente, monkeypatch, "dos@ejemplo.com", "1020304068")
    assert _cuantos(db) == 2
    db.execute(
        text(
            "UPDATE verificaciones_identidad SET enviada_en = enviada_en - interval '91 days' WHERE estado = 'aprobada'"
        )
    )
    db.commit()
    fotos.trabajo_borrar(db)
    assert _cuantos(db) == 1  # la que sigue en revisión se conserva hasta decidirla
    dueno = db.scalar(select(PatronRostro.usuario_id))
    eventos.publicar(db, "usuario.cuenta_eliminada", {"usuario_id": str(dueno)})
    db.commit()
    assert _cuantos(db) == 0
