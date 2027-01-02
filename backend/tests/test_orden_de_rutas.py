"""La API busca la ruta de cada pedido una por una. Las del en vivo, que piden cien mil personas, van de primeras: en
el puesto de antes, buscarlas costaba más que atenderlas. Moverlas no puede quitarle el pedido a ninguna otra."""

import re
import uuid
from collections.abc import Iterator

from fastapi import FastAPI
from starlette.routing import Match

from app import main as principal
from app.core import modulos
from app.main import crear_app
from app.modulos.en_vivo import rutas as en_vivo


def _todas(app: FastAPI) -> Iterator[tuple[str, str]]:
    """Método y dirección de cada ruta, con algo escrito en lugar de cada `{parámetro}`."""
    for direccion, metodos in app.openapi()["paths"].items():
        for metodo in metodos:
            for relleno in ("RF-00001", str(uuid.uuid4()), "7"):
                yield metodo.upper(), re.sub(r"\{[^}]+\}", relleno, direccion)


def _quien_atiende(app: FastAPI, metodo: str, direccion: str) -> tuple[str, int]:
    """La función que atiende y en qué puesto estaba entre los grupos de rutas."""
    for puesto, ruta in enumerate(app.router.routes):
        pedido = {"type": "http", "method": metodo, "path": direccion, "root_path": "", "headers": []}
        encaja, resto = ruta.matches(pedido)
        if encaja != Match.FULL:
            continue
        while hasattr(ruta, "original_router"):  # un grupo, que puede traer otros adentro
            _, resto, ruta, _ = ruta._match(pedido)
        f = resto["endpoint"]
        return f"{f.__module__}.{f.__qualname__}", puesto
    return "nadie", -1


def test_cada_direccion_la_atiende_la_misma_de_antes(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    ahora = crear_app()
    for m in modulos.activos():
        monkeypatch.setattr(m, "de_primeras", [])
    comprar = (principal.boletos, principal.pagos)
    monkeypatch.setattr(principal, "MODULOS", tuple(m for m in principal.MODULOS if m not in comprar) + comprar)
    antes = crear_app()
    direcciones = list(_todas(ahora))
    assert len(direcciones) > 1_500
    quien = {(m, d): (_quien_atiende(antes, m, d)[0], _quien_atiende(ahora, m, d)[0]) for m, d in direcciones}
    assert {k: v for k, v in quien.items() if v[0] != v[1]} == {}
    assert [k for k, v in quien.items() if v[0] == "nadie"] == []


def test_lo_que_pide_la_gente_del_en_vivo_se_encuentra_de_una_vez() -> None:
    app = crear_app()
    primero = min(i for i, r in enumerate(app.router.routes) if hasattr(r, "original_router"))
    for metodo, resto in (("GET", "pulso"), ("GET", "publico"), ("GET", "mio"), ("POST", "presencia")):
        quien, puesto = _quien_atiende(app, metodo, f"/rifas/RF-00001/en-vivo/{resto}")
        assert quien.startswith("app.modulos.en_vivo.") and puesto - primero < 2, resto


def test_comprar_tambien_se_encuentra_de_una_vez() -> None:
    app = crear_app()
    primero = min(i for i, r in enumerate(app.router.routes) if hasattr(r, "original_router"))
    for direccion, modulo in (
        ("/rifas/RF-00001/reservas", "boletos"),
        (f"/reservas/{uuid.uuid4()}/pagos", "boletos"),
        ("/pasarela/notificaciones", "pagos"),
    ):
        quien, puesto = _quien_atiende(app, "POST", direccion)
        assert quien.startswith(f"app.modulos.{modulo}.") and puesto - primero < 4, direccion


def test_las_de_primeras_son_de_las_declaradas_y_no_se_repiten() -> None:
    (m,) = [m for m in modulos.activos() if m.nombre == "en_vivo"]
    assert m.de_primeras == [en_vivo.publicas, en_vivo.comprador]
    assert all(r in m.routers for r in m.de_primeras)
    grupos = [r.original_router for r in crear_app().router.routes if hasattr(r, "original_router")]
    assert len(grupos) == len({id(g) for g in grupos})
