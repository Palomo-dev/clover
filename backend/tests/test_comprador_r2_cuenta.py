"""C16 · Cuenta: datos sueltos (PATCH), cambio de correo o celular con código, notificaciones,
dispositivos para push y eliminar la cuenta."""

import re

import pytest
from sqlalchemy import select, text

from app.modulos.acceso.modelos import DispositivoPush, Usuario
from app.modulos.boletos.modelos import Boleto
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, vender


@pytest.fixture(scope="module")
def app():  # type: ignore[no-untyped-def]
    """La app con el router de cuenta (el integrador lo incluye en main.py)."""
    from app.main import crear_app
    from app.modulos.acceso import rutas_cuenta

    a = crear_app()
    if not any(getattr(r, "path", None) == "/usuarios/yo/cuenta" for r in a.routes):
        a.include_router(rutas_cuenta.router)
    return a


def _codigo(cliente, destino: str, canal: str = "correo") -> str:
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": canal})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)


def _usuario(db, u) -> Usuario:
    db.expire_all()
    return db.get(Usuario, u.id)


# ---- PATCH /usuarios/yo -------------------------------------------------------------------------------


def test_cuenta_trae_los_datos_nuevos(cliente, db):
    _laura, token = crear_usuario(db, documento="1000004821")
    r = cliente.get("/usuarios/yo/cuenta", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["documento"] == "terminada en 4821" and "1000004821" not in r.text
    assert c["ciudad"] is None and c["intereses"] == []
    assert c["preferencias"] == {
        "sorteos": True,
        "resultados": True,
        "novedades_rifas": False,
        "mensajes": True,
        "premios": True,
        "seguidos": False,
        "correo": False,
        "preguntas": True,
        "revisiones": True,
        "sorteo_entrega": True,
        "resumen_ventas": False,
        "fijas": ["resultados", "premios"],
    }
    assert c["mayor_de_edad"] is True and c["mayor_de_edad_declarado_en"] is not None
    assert c["puede_cambiar_nombre"] is True
    # GET /usuarios/yo (UsuarioPublico) no cambia.
    assert "ciudad" not in cliente.get("/usuarios/yo", headers=cabeceras(token)).json()


def test_patch_sin_boletos_cambia_todo(cliente, db):
    laura, token = crear_usuario(db)
    r = cliente.patch(
        "/usuarios/yo",
        headers=cabeceras(token),
        json={
            "nombres": "Laura María",
            "apellidos": "Restrepo Gómez",
            "alias": "laura.r",
            "ciudad": "Medellín",
            "intereses": ["Tecnología", "motos", "Videojuegos", "motos"],
        },
    )
    assert r.status_code == 200, r.text
    c = r.json()
    assert (c["nombres"], c["apellidos"], c["alias"], c["ciudad"]) == (
        "Laura María",
        "Restrepo Gómez",
        "laura.r",
        "Medellín",
    )
    assert c["intereses"] == ["tecnologia", "motos", "videojuegos"]  # códigos, sin repetir
    assert c["nombre_publico"] == "Laura R."
    u = _usuario(db, laura)
    assert u.ciudad == "Medellín" and u.intereses == ["tecnologia", "motos", "videojuegos"]

    # Lo que no llega no cambia; null borra el alias.
    r = cliente.patch("/usuarios/yo", headers=cabeceras(token), json={"alias": None})
    assert r.json()["alias"] is None and r.json()["ciudad"] == "Medellín"


def test_patch_con_boletos_no_cambia_el_nombre(cliente, db):
    rifador, _ = crear_rifador(db)
    moto = crear_rifa(db, rifador)
    laura, token = crear_usuario(db)
    vender(db, moto, [427], laura)
    assert cliente.get("/usuarios/yo/cuenta", headers=cabeceras(token)).json()["puede_cambiar_nombre"] is False
    r = cliente.patch("/usuarios/yo", headers=cabeceras(token), json={"nombres": "Otra"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DATOS_NOMINATIVOS"
    assert _usuario(db, laura).nombres == "Laura"
    # El mismo nombre no es un cambio; el alias y la ciudad sí se pueden cambiar.
    r = cliente.patch(
        "/usuarios/yo",
        headers=cabeceras(token),
        json={"nombres": "Laura", "apellidos": "Restrepo", "alias": "lau", "ciudad": "Cali"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["alias"] == "lau"


def test_patch_valida_intereses_y_alias(cliente, db):
    _laura, token = crear_usuario(db)
    r = cliente.patch("/usuarios/yo", headers=cabeceras(token), json={"intereses": ["motos", "juguetes"]})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "INTERES_NO_PERMITIDO"
    assert r.json()["error"]["detalles"]["no_permitidos"] == ["juguetes"]
    r = cliente.patch("/usuarios/yo", headers=cabeceras(token), json={"alias": "<script>"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ALIAS_INVALIDO"
    assert cliente.patch("/usuarios/yo", json={"alias": "x"}).status_code == 401


# ---- Cambio de correo o celular con código ---------------------------------------------------------------


def test_cambio_de_correo_con_codigo(cliente, db):
    laura, token = crear_usuario(db, correo="laura@ejemplo.com")
    h = cabeceras(token)
    r = cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "correo", "destino": "Laura.Nueva@Ejemplo.com"})
    assert r.status_code == 201, r.text
    assert r.json()["destino"] == "laura.nueva@ejemplo.com"
    codigo = _codigo(cliente, "laura.nueva@ejemplo.com")

    malo = "000000" if codigo != "000000" else "111111"
    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion",
        headers=h,
        json={"canal": "correo", "destino": "laura.nueva@ejemplo.com", "codigo": malo},
    )
    assert r.status_code == 400 and r.json()["error"]["codigo"] == "CODIGO_INCORRECTO"
    assert _usuario(db, laura).correo == "laura@ejemplo.com"

    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion",
        headers=h,
        json={"canal": "correo", "destino": "laura.nueva@ejemplo.com", "codigo": codigo},
    )
    assert r.status_code == 200, r.text
    assert r.json()["correo"] == "laura.nueva@ejemplo.com"
    assert _usuario(db, laura).correo == "laura.nueva@ejemplo.com"
    # El código ya se usó.
    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion",
        headers=h,
        json={"canal": "correo", "destino": "otro@ejemplo.com", "codigo": codigo},
    )
    assert r.status_code == 400


def test_cambio_de_celular_y_destino_de_otra_cuenta(cliente, db):
    _otra, _ = crear_usuario(db, correo="ocupado@ejemplo.com")
    _laura, token = crear_usuario(db, correo="laura@ejemplo.com")
    h = cabeceras(token)
    r = cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "correo", "destino": "ocupado@ejemplo.com"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DESTINO_EN_USO"
    r = cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "correo", "destino": "laura@ejemplo.com"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MISMO_DESTINO"

    r = cliente.post("/usuarios/yo/contacto", headers=h, json={"canal": "celular", "destino": "300 123 4567"})
    assert r.status_code == 201, r.text
    codigo = _codigo(cliente, "+573001234567", "celular")
    r = cliente.post(
        "/usuarios/yo/contacto/confirmacion",
        headers=h,
        json={"canal": "celular", "destino": "3001234567", "codigo": codigo},
    )
    assert r.status_code == 200, r.text
    assert r.json()["celular"] == "+573001234567"


# ---- Notificaciones y dispositivos ---------------------------------------------------------------------


def test_preferencias_de_notificacion(cliente, db):
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    assert cliente.get("/usuarios/yo/notificaciones", headers=h).json()["novedades_rifas"] is False
    r = cliente.put(
        "/usuarios/yo/notificaciones",
        headers=h,
        json={"novedades_rifas": True, "mensajes": False, "resultados": False},
    )
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["novedades_rifas"] is True and p["mensajes"] is False
    assert p["resultados"] is True  # fija: siempre te avisamos si ganas o no
    assert p["sorteos"] is True  # no llegó: no cambia
    assert _usuario(db, laura).preferencias_notificacion == {
        "sorteos": True,
        "resultados": True,
        "novedades_rifas": True,
        "mensajes": False,
        "premios": True,
        "seguidos": False,
        "correo": False,
        "preguntas": True,
        "revisiones": True,
        "sorteo_entrega": True,
        "resumen_ventas": False,
    }
    assert cliente.get("/usuarios/yo/notificaciones", headers=h).json() == p


def test_dispositivos_push(cliente, db):
    laura, token = crear_usuario(db)
    otra, token_otra = crear_usuario(db, nombres="Ana", apellidos="Pérez")
    ficha = "fcm:APA91bH-token-de-prueba_123"
    r = cliente.post(
        "/usuarios/yo/dispositivos", headers=cabeceras(token), json={"token": ficha, "plataforma": "android"}
    )
    assert r.status_code == 201, r.text
    assert r.json()["plataforma"] == "android"
    # El mismo teléfono entra con otra cuenta: el token pasa a esa cuenta.
    r = cliente.post(
        "/usuarios/yo/dispositivos", headers=cabeceras(token_otra), json={"token": ficha, "plataforma": "android"}
    )
    assert r.status_code == 201
    db.expire_all()
    assert db.scalar(select(DispositivoPush.usuario_id).where(DispositivoPush.token == ficha)) == otra.id
    assert cliente.delete(f"/usuarios/yo/dispositivos/{ficha}", headers=cabeceras(token)).status_code == 404
    assert cliente.delete(f"/usuarios/yo/dispositivos/{ficha}", headers=cabeceras(token_otra)).status_code == 204
    r = cliente.post(
        "/usuarios/yo/dispositivos", headers=cabeceras(token), json={"token": ficha, "plataforma": "nokia"}
    )
    assert r.status_code == 422
    assert laura.id != otra.id


# ---- Eliminar la cuenta ------------------------------------------------------------------------------------


def test_no_se_elimina_con_boletos_vigentes_ni_reservas(cliente, db):
    rifador, _ = crear_rifador(db)
    moto = crear_rifa(db, rifador)
    laura, token = crear_usuario(db)
    vender(db, moto, [427], laura)
    r = cliente.delete("/usuarios/yo", headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CUENTA_CON_BOLETOS"
    assert r.json()["error"]["detalles"]["boletos_vigentes"] == 1

    ana, token_ana = crear_usuario(db, nombres="Ana", apellidos="Pérez")
    res = cliente.post(f"/rifas/{moto.codigo}/reservas", json={"numeros": [5]}, headers=cabeceras(token_ana))
    assert res.status_code == 201
    r = cliente.delete("/usuarios/yo", headers=cabeceras(token_ana))
    assert r.status_code == 409 and r.json()["error"]["detalles"]["reservas_activas"] == 1
    assert _usuario(db, ana).activo is True


def test_eliminar_cuenta_sin_boletos_vigentes(cliente, db):
    rifador, _ = crear_rifador(db)
    moto = crear_rifa(db, rifador)
    laura, token = crear_usuario(db, correo="laura@ejemplo.com")
    boleto = vender(db, moto, [427], laura)[0]
    db.execute(text("UPDATE boletos SET estado = 'no_ganador' WHERE id = :b"), {"b": boleto.id})
    db.commit()
    h = cabeceras(token)
    cliente.post("/usuarios/yo/dispositivos", headers=h, json={"token": "token-de-push-123", "plataforma": "ios"})

    r = cliente.delete("/usuarios/yo", headers=h)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["eliminada"] is True and d["boletos_conservan_titular"] is True
    assert "ley" in d["texto"]

    u = _usuario(db, laura)
    assert u.activo is False and u.eliminado_en is not None
    assert (u.correo, u.celular, u.alias, u.ciudad) == (None, None, None, None)
    # Las sesiones quedan revocadas y el correo libre para una cuenta nueva.
    assert cliente.get("/usuarios/yo", headers=h).status_code == 401
    assert db.scalar(select(DispositivoPush).where(DispositivoPush.usuario_id == laura.id)) is None
    # El boleto conserva su copia nominativa.
    assert db.get(Boleto, boleto.id).titular_nombre == "Laura Restrepo"
    nueva, _ = crear_usuario(db, correo="laura@ejemplo.com", documento="99999999")
    assert nueva.id != laura.id


def test_rifador_con_rifas_en_curso_no_se_elimina(cliente, db):
    rifador, token = crear_rifador(db)
    crear_rifa(db, rifador)
    r = cliente.delete("/usuarios/yo", headers=cabeceras(token))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CUENTA_CON_RIFAS"
