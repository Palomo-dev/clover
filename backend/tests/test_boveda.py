"""C3: el número de la cuenta se guarda cifrado, solo lo abre el envío al banco y cada lectura queda en la bitácora."""

import base64
from datetime import timedelta

import pytest
import structlog
from pydantic import SecretStr, ValidationError
from sqlalchemy import select, table, text

from app.core.cifrado import leer_llavero
from app.core.config import CLAVE_BOVEDA_DE_EJEMPLO, Entorno, Settings, obtener_settings
from app.core.errores import ErrorClover
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import ordenes, proveedores
from app.modulos.dinero_entrega.modelos import Desembolso, OrdenDinero
from app.modulos.rifadores import boveda, cuentas_panel
from app.modulos.rifadores.modelos import CuentaBancaria, CuentaEnBoveda
from tests.dinero_entrega import ayudas as a
from tests.fabricas import crear_rifador, crear_usuario, registrar_cuenta
from tests.proveedores.conftest import otro_banco, por_pagar  # noqa: F401
from tests.test_rifadores import NUMERO_CUENTA, cuenta, registrar_juridica

UNA = "uno:" + base64.b64encode(b"1" * 32).decode()
DOS = "dos:" + base64.b64encode(b"2" * 32).decode()


def _claves(monkeypatch, valor: str) -> None:
    monkeypatch.setattr(obtener_settings(), "boveda_claves", SecretStr(valor))


def _lecturas(db) -> list[EventoAuditoria]:
    return list(db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "boveda.cuenta_leida")))


def _toda_la_base(db) -> str:
    """Todo lo guardado, como texto: ninguna tabla puede tener el número a la vista."""
    tablas = db.scalars(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).all()
    return "\n".join(str(db.execute(select(text("*")).select_from(table(t))).all()) for t in tablas)


def test_el_numero_queda_cifrado_y_no_sale_por_ninguna_parte(cliente, db):
    h = registrar_juridica(cliente)
    with structlog.testing.capture_logs() as registros:
        r = registrar_cuenta(cliente, h, cuenta())
    assert r.status_code == 200, r.text
    c = db.scalar(select(CuentaBancaria))
    fila = db.scalar(select(CuentaEnBoveda))
    assert c.boveda_ref == fila.ref and boveda.tiene_numero(c.boveda_ref)
    assert boveda.abrir(db, c, "TR-1") == NUMERO_CUENTA
    for donde in (r.text, cliente.get("/rifador/cuenta-bancaria", headers=h).text, str(registros), _toda_la_base(db)):
        assert NUMERO_CUENTA not in donde
    assert c.boveda_ref not in r.text and NUMERO_CUENTA.encode() not in fila.cifrado


def test_cada_lectura_queda_en_la_bitacora_sin_el_numero(cliente, db):
    registrar_cuenta(cliente, registrar_juridica(cliente), cuenta())
    c = db.scalar(select(CuentaBancaria))
    assert _lecturas(db) == []
    boveda.abrir(db, c, "TR-000001-1")
    [evento] = _lecturas(db)
    assert evento.datos["para"] == "TR-000001-1" and NUMERO_CUENTA not in str(vars(evento))


def test_no_se_abre_si_la_cambiaron_o_la_pasaron_a_otra_cuenta(cliente, db):
    registrar_cuenta(cliente, registrar_juridica(cliente), cuenta())
    c = db.scalar(select(CuentaBancaria))
    fila = db.scalar(select(CuentaEnBoveda))
    otro, _ = crear_rifador(db)
    suya = boveda.guardar(db, otro.id, "99988877766")
    ajena = db.get(CuentaEnBoveda, suya)
    original = fila.cifrado, fila.nonce
    fila.cifrado, fila.nonce = ajena.cifrado, ajena.nonce  # alguien con la base pone su cuenta en la de otro
    db.flush()
    with pytest.raises(ErrorClover) as e:
        boveda.abrir(db, c, "TR-1")
    assert e.value.codigo == "BOVEDA_NO_ABRE" and e.value.estado_http == 503
    fila.cifrado, fila.nonce = original
    db.flush()
    assert boveda.abrir(db, c, "TR-1") == NUMERO_CUENTA


def test_se_puede_cambiar_la_clave_sin_perder_ninguna(db, monkeypatch):
    _claves(monkeypatch, UNA)
    u, _ = crear_rifador(db)
    c = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id))
    c.boveda_ref = boveda.guardar(db, u.id, NUMERO_CUENTA)
    db.commit()
    _claves(monkeypatch, f"{DOS},{UNA}")  # la primera cifra; todas abren
    assert boveda.abrir(db, c, "TR-1") == NUMERO_CUENTA
    assert boveda.pendientes_de_rotar(db) == 1 and boveda.rotar(db) == 1 and boveda.rotar(db) == 0
    _claves(monkeypatch, DOS)  # ya se puede retirar la vieja
    db.expire_all()
    assert boveda.abrir(db, c, "TR-2") == NUMERO_CUENTA
    assert db.scalar(select(CuentaEnBoveda.clave_id)) == "dos"
    _claves(monkeypatch, UNA)
    with pytest.raises(ErrorClover, match="bóveda"):
        boveda.abrir(db, c, "TR-3")


def test_la_clave_vale_con_o_sin_nombre():
    """Un gestor de secretos genera 43 letras y números al azar: son 32 bytes en base64 sin el «=» final."""
    [(id_, clave)] = leer_llavero("aB3" * 14 + "x").items()
    assert len(clave) == 32 and len(id_) == 9
    assert list(leer_llavero(f"{DOS},{'aB3' * 14}x")) == ["dos", id_]


def test_quien_vuelve_a_registrar_la_misma_cuenta_no_espera_otra_vez(db):
    """La cuenta volvió porque a Clover le faltaba el número, no por algo del rifador."""
    u, _ = crear_rifador(db)
    equipo, _ = crear_usuario(db)
    vieja = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id))
    vieja.activa, vieja.confirmada, vieja.huella_numero = False, False, "h" * 64
    vieja.motivo_devolucion, vieja.devuelta_en = boveda.SIN_NUMERO, vieja.creada_en
    vieja.verificada_en = vieja.creada_en - timedelta(days=30)
    db.flush()
    nueva = CuentaBancaria(
        rifador_id=u.id,
        banco=vieja.banco,
        tipo=vieja.tipo,
        ultimos4=vieja.ultimos4,
        boveda_ref=boveda.guardar(db, u.id, NUMERO_CUENTA),
        titular=vieja.titular,
        certificacion_ref=vieja.certificacion_ref,
        huella_numero=vieja.huella_numero,
        creada_en=vieja.creada_en + timedelta(minutes=1),
    )
    db.add(nueva)
    db.commit()
    cuentas_panel.decidir(db, equipo, nueva.id, "confirmar")
    assert nueva.verificada_en == vieja.verificada_en


@pytest.mark.parametrize("claves", ["", CLAVE_BOVEDA_DE_EJEMPLO, "uno:no-es-base64", "uno:YWJj", f"{UNA},{UNA}"])
def test_produccion_no_arranca_sin_su_clave_y_el_error_no_la_muestra(claves):
    base = {
        "entorno": "produccion",
        "modo_operador": "aliado",
        "pasarela_secreto": "x" * 32,
        "secreto_app": "secreto-que-no-debe-verse-en-el-error",
        "banco_secreto": "z" * 32,
    }
    assert Settings(**base, boveda_claves=UNA).es_produccion
    with pytest.raises(ValidationError, match="CLOVER_BOVEDA_CLAVES") as e:
        Settings(**base, boveda_claves=claves)
    assert "secreto-que-no-debe-verse" not in str(e.value)
    assert not claves or claves not in str(e.value)
    assert base64.b64encode(b"1" * 32).decode() not in repr(Settings(**base, boveda_claves=UNA))


def _aprobar(cliente, esc, url):
    return cliente.post(f"{url}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})


def test_solo_el_envio_al_banco_recibe_el_numero(cliente, db, por_pagar, otro_banco):  # noqa: F811
    esc, url = por_pagar
    c = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id))
    c.boveda_ref = boveda.guardar(db, esc.rifador.u.id, NUMERO_CUENTA)
    db.commit()
    assert _aprobar(cliente, esc, url).status_code == 200
    assert _lecturas(db) == []
    with structlog.testing.capture_logs() as registros:
        assert ordenes.enviar(db) == 1
    [orden] = otro_banco.ordenes
    assert (orden.numero, orden.banco, orden.tipo) == (NUMERO_CUENTA, c.banco, c.tipo)
    assert NUMERO_CUENTA not in repr(orden) and NUMERO_CUENTA not in str(registros)
    [evento] = _lecturas(db)
    assert evento.datos["para"] == orden.referencia
    assert NUMERO_CUENTA not in cliente.get(url, headers=esc.eq.camila.h).text


def test_a_una_cuenta_sin_numero_no_se_le_paga_de_verdad(cliente, db, por_pagar, otro_banco):  # noqa: F811
    """Las que dicen BOV-SIM- son de cuando el número se descartaba: no hay a dónde mandar la plata."""
    esc, url = por_pagar
    c = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id))
    bien, c.boveda_ref = c.boveda_ref, "BOV-SIM-VIEJA"
    db.commit()
    r = _aprobar(cliente, esc, url)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CUENTA_SIN_NUMERO", r.text
    # Y si ya iba en camino, vuelve como si el banco la hubiera devuelto.
    c.boveda_ref = bien
    db.commit()
    assert _aprobar(cliente, esc, url).status_code == 200
    c.boveda_ref = "BOV-SIM-VIEJA"
    db.commit()
    assert ordenes.enviar(db) == 1 and otro_banco.ordenes == []
    db.expire_all()
    assert db.scalar(select(Desembolso.estado)) == "devuelto_banco"
    a.libro_cuadra(db)


def test_si_la_boveda_no_abre_la_orden_espera_y_se_ve(cliente, db, por_pagar, otro_banco, monkeypatch):  # noqa: F811
    esc, url = por_pagar
    assert _aprobar(cliente, esc, url).status_code == 200
    _claves(monkeypatch, UNA)
    assert ordenes.enviar(db) == 0 and otro_banco.ordenes == []
    db.expire_all()
    orden = db.scalar(select(OrdenDinero))
    assert (orden.estado, orden.intentos, orden.ultimo_error) == ("por_enviar", 1, "BOVEDA_NO_ABRE")


def test_una_cuenta_sin_numero_no_se_puede_confirmar(db):
    u, _ = crear_rifador(db)
    equipo, _ = crear_usuario(db)
    c = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id))
    c.confirmada, c.devuelta_en, c.motivo_devolucion = False, c.creada_en, boveda.SIN_NUMERO
    db.commit()
    with pytest.raises(ErrorClover) as e:
        cuentas_panel.decidir(db, equipo, c.id, "confirmar")
    assert e.value.codigo == "CUENTA_SIN_NUMERO"


def test_en_ensayo_el_banco_simulado_no_abre_la_boveda(cliente, db, por_pagar):  # noqa: F811
    esc, url = por_pagar
    assert proveedores.banco().real is False and obtener_settings().entorno != Entorno.PRODUCCION
    assert _aprobar(cliente, esc, url).status_code == 200
    assert ordenes.enviar(db) == 1 and _lecturas(db) == []
