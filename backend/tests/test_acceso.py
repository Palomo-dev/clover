"""Acceso: registro e ingreso con código de un solo uso, sesiones y roles."""

import re

import pytest

from tests.fabricas import cabeceras, crear_admin, crear_fiscalizador, crear_usuario


def _codigo(cliente, destino: str, canal: str = "correo") -> str:
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": canal})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)


def ingresar(cliente, destino: str, app: str = "compradores", canal: str = "correo") -> dict:
    assert cliente.post("/acceso/codigos", json={"canal": canal, "destino": destino}).status_code == 201
    r = cliente.post(
        "/acceso/sesiones",
        json={"canal": canal, "destino": destino, "codigo": _codigo(cliente, destino, canal), "app": app},
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_registro_de_comprador_con_correo_y_datos(cliente):
    sesion = ingresar(cliente, "Laura@Ejemplo.com")
    assert sesion["es_nuevo"] is True
    assert sesion["usuario"]["roles"] == ["comprador"]
    assert sesion["usuario"]["datos_completos"] is False
    h = cabeceras(sesion["token"])
    r = cliente.put(
        "/usuarios/yo/datos",
        headers=h,
        json={
            "nombres": "Laura",
            "apellidos": "Restrepo",
            "tipo_documento": "cc",
            "numero_documento": "1000004821",
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "autoriza_datos": True,
            "alias": "laura.r",
        },
    )
    assert r.status_code == 200, r.text
    yo = r.json()
    assert yo["datos_completos"] is True
    assert yo["nombre_publico"] == "Laura R."
    assert yo["documento"] == "terminada en 4821"  # nunca el número completo
    assert "1000004821" not in r.text


def test_mayoria_de_edad_obligatoria(cliente):
    h = cabeceras(ingresar(cliente, "menor@ejemplo.com")["token"])
    r = cliente.put(
        "/usuarios/yo/datos",
        headers=h,
        json={
            "nombres": "Ana",
            "apellidos": "Pérez",
            "tipo_documento": "cc",
            "numero_documento": "123456789",
            "mayor_de_edad": False,
            "acepta_terminos": True,
            "autoriza_datos": True,
        },
    )
    assert r.status_code == 422
    assert r.json()["error"]["codigo"] == "MAYORIA_DE_EDAD_REQUERIDA"


@pytest.mark.parametrize("campo", ["nombres", "apellidos"])
def test_el_nombre_no_lleva_numeros(cliente, campo):
    h = cabeceras(ingresar(cliente, "conumeros@ejemplo.com")["token"])
    datos = {
        "nombres": "Ana",
        "apellidos": "D'Ángelo Núñez-Peña",
        "tipo_documento": "cc",
        "numero_documento": "123456780",
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    r = cliente.put("/usuarios/yo/datos", headers=h, json={**datos, campo: "Ana 3"})
    e = r.json()["error"]
    assert (r.status_code, e["codigo"], e["detalles"]["campo"]) == (422, "DATO_INVALIDO", campo)
    assert cliente.put("/usuarios/yo/datos", headers=h, json=datos).status_code == 200
    # Tampoco al cambiarlo después desde la cuenta.
    r = cliente.patch("/usuarios/yo", headers=h, json={campo: "Ana 3"})
    assert (r.status_code, r.json()["error"]["detalles"]["campo"]) == (422, campo)


def test_ingreso_por_celular_y_reingreso(cliente):
    primera = ingresar(cliente, "300 000 0000", canal="celular")
    segunda = ingresar(cliente, "+57 3000000000", canal="celular")
    assert primera["usuario"]["id"] == segunda["usuario"]["id"]
    assert segunda["es_nuevo"] is False
    assert segunda["usuario"]["celular"] == "+573000000000"


def test_codigo_incorrecto_descuenta_intentos_y_bloquea(cliente):
    cliente.post("/acceso/codigos", json={"canal": "correo", "destino": "x@ejemplo.com"})
    cuerpo = {"canal": "correo", "destino": "x@ejemplo.com", "codigo": "000000", "app": "compradores"}
    r1 = cliente.post("/acceso/sesiones", json=cuerpo)
    assert r1.status_code == 400 and r1.json()["error"]["mensaje"] == "El código no es correcto. Te quedan 2 intentos."
    cliente.post("/acceso/sesiones", json=cuerpo)
    r3 = cliente.post("/acceso/sesiones", json=cuerpo)
    assert r3.status_code == 429 and r3.json()["error"]["codigo"] == "DEMASIADOS_INTENTOS"


def test_panel_no_crea_cuentas(cliente):
    cliente.post("/acceso/codigos", json={"canal": "correo", "destino": "nadie@ejemplo.com"})
    r = cliente.post(
        "/acceso/sesiones",
        json={
            "canal": "correo",
            "destino": "nadie@ejemplo.com",
            "codigo": _codigo(cliente, "nadie@ejemplo.com"),
            "app": "panel",
        },
    )
    assert r.status_code == 403


def test_sesion_requerida_y_cierre(cliente):
    assert cliente.get("/usuarios/yo").status_code == 401
    h = cabeceras(ingresar(cliente, "cierre@ejemplo.com")["token"])
    assert cliente.get("/usuarios/yo", headers=h).status_code == 200
    assert cliente.delete("/acceso/sesiones/actual", headers=h).status_code == 204
    assert cliente.get("/usuarios/yo", headers=h).status_code == 401


def test_roles_del_panel(cliente, db):
    _, t_comprador = crear_usuario(db)
    _, t_admin = crear_admin(db)
    _, t_fiscal = crear_fiscalizador(db)
    assert cliente.get("/admin/bitacora", headers=cabeceras(t_comprador)).status_code == 403
    assert cliente.get("/admin/bitacora", headers=cabeceras(t_admin)).status_code == 200
    assert cliente.get("/admin/bitacora", headers=cabeceras(t_fiscal)).status_code == 200
    # El fiscalizador solo lee: no puede mover el reloj de ensayo (acción de administrador).
    r = cliente.put("/ensayo/reloj", headers=cabeceras(t_fiscal), json={"reiniciar": True})
    assert r.status_code == 403
