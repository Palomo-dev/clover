"""R14 · Quiénes compraron en mi rifa: una fila por persona, con todos sus boletos vigentes y solo su alias."""

from datetime import timedelta

from app.core import reloj
from app.modulos.boletos.modelos import EstadoBoleto
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, poblar_numeros, vender


def _persona(db, nombres: str, alias: str | None = None):
    u, _ = crear_usuario(db, nombres=nombres, apellidos="Secreto")
    u.alias = alias
    db.commit()
    return u


def test_una_fila_por_persona_con_su_total(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    poblar_numeros(db, rifa)
    ana, beto, caro = _persona(db, "Anabel", "ana.m"), _persona(db, "Norberto"), _persona(db, "Carolina")
    vender(db, rifa, list(range(0, 130)), ana)  # más de las cien últimas ventas
    devueltos = vender(db, rifa, [200, 201], beto)
    vender(db, rifa, [300], caro)
    devueltos[0].estado, devueltos[0].anulado_en = EstadoBoleto.ANULADO, reloj.ahora()
    devueltos[1].emitido_en += timedelta(hours=1)
    db.commit()

    def pedir(quien: str = token, **params):
        return cliente.get(f"/rifador/rifas/{rifa.codigo}/compradores", headers=cabeceras(quien), params=params)

    r = pedir()
    assert r.status_code == 200, r.text
    d = r.json()
    # Dos personas sin alias son dos filas; el boleto anulado no cuenta.
    assert d["total"] == 3 and len({x["clave"] for x in d["items"]}) == 3
    assert (d["items"][0]["alias"], d["items"][0]["boletos"], d["items"][0]["numero"]) == ("Comprador", 1, 201)
    assert sorted((x["alias"], x["boletos"]) for x in d["items"]) == [
        ("Comprador", 1),
        ("Comprador", 1),
        ("ana.m", 130),
    ]
    for secreto in ("Anabel", "Norberto", "Carolina", "Secreto", str(ana.id)):
        assert secreto not in r.text

    primero = pedir(orden="boletos", por_pagina=1).json()
    assert primero["items"][0] | {"ultima_compra": ""} == {
        "clave": primero["items"][0]["clave"],
        "alias": "ana.m",
        "foto_url": None,
        "boletos": 130,
        "numero": None,
        "ultima_compra": "",
    }
    assert primero["total"] == 3
    # La búsqueda es por alias: el nombre de alguien no lo encuentra.
    assert [x["alias"] for x in pedir(alias="@ANA").json()["items"]] == ["ana.m"]
    assert pedir(alias="Norberto").json()["total"] == 0

    _, otro = crear_rifador(db)
    assert pedir(otro).status_code == 404
