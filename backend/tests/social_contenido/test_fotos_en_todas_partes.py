"""La foto de perfil sale en todas las listas donde sale la persona, y al cambiarla cambia su dirección en todas."""

from typing import Any

from app.modulos.sorteos.modelos import Sorteo  # noqa: F401  (relaciones entre tablas)
from tests.fabricas import cabeceras, crear_admin, crear_rifador, vender
from tests.social_contenido.ayudas import PNG, rifa_en_venta, subir_archivo
from tests.social_contenido.ayudas import crear_usuario_con_alias as crear_usuario


def _poner_foto(cliente: Any, token: str, ruta: str) -> None:
    ref = subir_archivo(cliente, token, PNG, proposito="foto_perfil", nombre="yo.png")
    r = cliente.patch(ruta, headers=cabeceras(token), json={"foto_ref": ref})
    assert r.status_code == 200, r.text


def _donde_sale_el_rifador(cliente: Any, db: Any, rifador: Any, rifa: Any, comprador: str) -> dict[str, str | None]:
    """Cada lugar en el que una app pinta a quien rifa."""
    h = cabeceras(comprador)

    def ver(ruta: str) -> Any:
        r = cliente.get(ruta, headers=h)
        assert r.status_code == 200, r.text
        return r.json()

    conv = cliente.post("/conversaciones", headers=h, json={"rifa_codigo": rifa.codigo})
    assert conv.status_code in (200, 201), conv.text
    cliente.post(f"/conversaciones/{conv.json()['id']}/mensajes", headers=h, json={"texto": "Hola"})
    busqueda = ver("/buscar?q=motos")
    (fila,) = [c for c in ver("/mensajes/bandeja")["items"] if c["tipo"] == "rifador"]
    return {
        "perfil": ver(f"/rifadores/{rifador.codigo}/perfil")["foto_url"],
        "catalogo": ver("/rifas")["items"][0]["rifador"]["foto_url"],
        "ficha": ver(f"/rifas/{rifa.codigo}")["rifador"]["foto_url"],
        "buscador": busqueda["rifadores"]["items"][0]["foto_url"],
        "bandeja": fila["foto_url"],
        "chat": ver(f"/conversaciones/{conv.json()['id']}")["contraparte"]["foto_url"],
    }


def test_la_foto_del_rifador_sale_en_todas_partes_y_cambia_al_cambiarla(cliente, db) -> None:
    rifador, t_rifador = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)
    _, token = crear_usuario(db)
    assert set(_donde_sale_el_rifador(cliente, db, rifador, rifa, token).values()) == {None}

    vistas = []
    for _ in range(2):
        _poner_foto(cliente, t_rifador, "/rifador/perfil-publico")
        donde = _donde_sale_el_rifador(cliente, db, rifador, rifa, token)
        (url,) = set(donde.values())
        assert url and url.startswith(f"/perfiles/{rifador.codigo}/foto?v="), donde
        assert cliente.get(f"{url}&ancho=320", headers=cabeceras(token)).status_code == 200
        vistas.append(url)
    assert vistas[0] != vistas[1]  # si no cambiara, el teléfono seguiría mostrando la anterior


def test_la_de_quien_compra_solo_si_la_muestra_y_el_equipo_la_ve(cliente, db) -> None:
    rifador, t_rifador = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)
    laura, t_laura = crear_usuario(db)
    vender(db, rifa, [1], laura)
    r = cliente.post(f"/rifas/{rifa.codigo}/preguntas", headers=cabeceras(t_laura), json={"texto": "¿Es nueva?"})
    assert r.status_code == 201, r.text
    _poner_foto(cliente, t_laura, "/cuenta/perfil-social")

    def donde() -> set[str | None]:
        ventas = cliente.get(f"/rifador/rifas/{rifa.codigo}/ventas/recientes", headers=cabeceras(t_rifador))
        preguntas = cliente.get(f"/rifas/{rifa.codigo}/preguntas")
        return {ventas.json()["items"][0]["foto_url"], preguntas.json()["items"][0]["autor_foto_url"]}

    assert donde() == {None}
    r = cliente.put("/cuenta/privacidad", headers=cabeceras(t_laura), json={"mostrar_foto": True})
    assert r.status_code == 200, r.text
    (url,) = donde()
    assert url and url.startswith(f"/perfiles/{laura.codigo}/foto?v=")


def test_el_panel_ve_la_foto_y_nadie_mas_entra_por_ahi(cliente, db) -> None:
    rifador, t_rifador = crear_rifador(db)
    laura, t_laura = crear_usuario(db)
    _, t_admin = crear_admin(db)
    ruta = f"/admin/personas/{rifador.codigo}/foto"
    assert cliente.get(ruta, headers=cabeceras(t_admin)).status_code == 404
    _poner_foto(cliente, t_rifador, "/rifador/perfil-publico")
    _poner_foto(cliente, t_laura, "/cuenta/perfil-social")  # no la muestra a otros: el equipo sí la ve
    for codigo in (rifador.codigo, laura.codigo):
        r = cliente.get(f"/admin/personas/{codigo}/foto?ancho=320", headers=cabeceras(t_admin))
        assert r.status_code == 200 and r.headers["content-type"].startswith("image/")
        assert "private" in r.headers["cache-control"]
    assert cliente.get(ruta, headers=cabeceras(t_laura)).status_code == 403
    assert cliente.get(ruta, headers=cabeceras(t_rifador)).status_code == 403
    assert cliente.get(ruta).status_code == 401
