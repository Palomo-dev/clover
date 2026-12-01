"""Prueba mínima del módulo «asistente». Solo se recoge si el módulo está activo (CLOVER_MODULOS o integrado)."""

from app.core import modulos


def test_el_modulo_se_registra(cliente) -> None:  # type: ignore[no-untyped-def]
    m = {x.nombre: x for x in modulos.activos()}["asistente"]
    assert m.nombre == "asistente"
    assert cliente.get("/salud").status_code == 200
