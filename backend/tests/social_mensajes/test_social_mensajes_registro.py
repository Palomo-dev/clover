"""Prueba mínima del módulo «social_mensajes». Solo se recoge si el módulo está activo (CLOVER_MODULOS o integrado)."""

from app.core import modulos


def test_el_modulo_se_registra(cliente) -> None:  # type: ignore[no-untyped-def]
    m = {x.nombre: x for x in modulos.activos()}["social_mensajes"]
    assert m.nombre == "social_mensajes"
    assert cliente.get("/salud").status_code == 200
