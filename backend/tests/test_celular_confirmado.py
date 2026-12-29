"""Un celular solo sirve para ingresar o recuperar la cuenta si se confirmó con un código. El que se escribe en el
registro de jugador es un dato de contacto: puede ser de otra persona."""

from sqlalchemy import select

from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria.modelos import EventoAuditoria
from tests.fabricas import cabeceras, crear_usuario, ultimo_codigo
from tests.test_acceso import ingresar
from tests.test_jugadores import _sin_registro

DE_OTRA = "+573205556677"
REGISTRO = {
    "tipo_documento": "cc",
    "numero_documento": "1.017.234.567",
    "primer_nombre": "Ana María",
    "primer_apellido": "Pérez",
    "genero": "femenino",
    "fecha_nacimiento": "1990-03-04",
    "nacimiento_municipio": "76001",
    "expedicion_fecha": "2008-04-10",
    "expedicion_municipio": "76001",
    "celular": "320 555 6677",
    "municipio": "76001",
}


def _registrar_con_celular_ajeno(cliente, db):  # type: ignore[no-untyped-def]
    ana, token = _sin_registro(db, datos_completos=False)
    r = cliente.put("/cuenta/jugador", json=REGISTRO, headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["registrado"], r.text
    return ana, token


def test_registrar_el_celular_de_otra_persona_no_le_abre_la_cuenta_a_nadie(cliente, db) -> None:  # type: ignore[no-untyped-def]
    ana, token = _registrar_con_celular_ajeno(cliente, db)
    # Queda como contacto por confirmar, y se dice.
    cuenta = cliente.get("/usuarios/yo/cuenta", headers=cabeceras(token)).json()
    assert cuenta["celular"] is None and cuenta["celular_por_confirmar"] == DE_OTRA
    assert cliente.get("/usuarios/yo", headers=cabeceras(token)).json()["celular"] is None
    # La dueña del número pide su código: entra a una cuenta suya y nueva, no a la de Ana.
    duena = ingresar(cliente, "320 555 6677", canal="celular")
    assert duena["es_nuevo"] is True and duena["usuario"]["id"] != str(ana.id)
    # Y desde ahí siempre a la misma. El registro de Ana conserva su dato de contacto.
    assert ingresar(cliente, DE_OTRA, canal="celular")["usuario"]["id"] == duena["usuario"]["id"]
    assert cliente.get("/cuenta/jugador", headers=cabeceras(token)).json()["datos"]["celular"] == DE_OTRA


def test_si_la_duena_ya_tenia_cuenta_sigue_entrando_a_la_suya(cliente, db) -> None:  # type: ignore[no-untyped-def]
    duena = ingresar(cliente, DE_OTRA, canal="celular")
    _registrar_con_celular_ajeno(cliente, db)
    otra_vez = ingresar(cliente, DE_OTRA, canal="celular")
    assert otra_vez["es_nuevo"] is False and otra_vez["usuario"]["id"] == duena["usuario"]["id"]


def test_un_celular_viejo_sin_confirmar_no_abre_la_cuenta_y_se_libera(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Cuentas de antes del arreglo: tienen el celular en la cuenta, pero nadie lo confirmó."""
    ana, _ = crear_usuario(db)
    ana.celular = DE_OTRA
    db.commit()
    entra = ingresar(cliente, DE_OTRA, canal="celular")
    assert entra["es_nuevo"] is True and entra["usuario"]["id"] != str(ana.id)
    db.expire_all()
    assert db.get(Usuario, ana.id).celular is None
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "usuario.celular_sin_confirmar_retirado"))


def test_confirmarlo_con_el_codigo_si_lo_deja_ingresar(cliente, db) -> None:  # type: ignore[no-untyped-def]
    ana, token = _registrar_con_celular_ajeno(cliente, db)
    h = cabeceras(token)
    r = cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "celular", "destino": DE_OTRA})
    assert r.status_code == 201, r.text
    codigo = ultimo_codigo(cliente, DE_OTRA, "celular")
    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion", headers=h, json={"canal": "celular", "destino": DE_OTRA, "codigo": codigo}
    )
    assert r.status_code == 200, r.text
    cuenta = cliente.get("/usuarios/yo/cuenta", headers=h).json()
    assert cuenta["celular"] == DE_OTRA and cuenta["celular_por_confirmar"] is None
    assert ingresar(cliente, DE_OTRA, canal="celular")["usuario"]["id"] == str(ana.id)
