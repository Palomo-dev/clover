"""Cuántas veces va a la base cada pantalla: la configuración se lee una vez y las listas no preguntan rifa por rifa."""

from sqlalchemy import event, select

from app.core.db import motor
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas import garantias
from app.modulos.rifas.modelos import Rifa
from tests.fabricas import crear_rifa, crear_rifador


class Consultas(list):
    def __enter__(self):
        event.listen(motor(), "before_cursor_execute", self._anotar)
        return self

    def __exit__(self, *_):
        event.remove(motor(), "before_cursor_execute", self._anotar)

    def _anotar(self, _c, _cur, sql, *_):
        self.append(sql)

    def de(self, tabla: str) -> int:
        return sum(f"FROM {tabla}" in s for s in self)


def test_la_configuracion_se_lee_una_vez_y_un_cambio_se_ve_de_una(db):
    catalogo.parametro(db, "reserva_minutos")
    db.rollback()  # la petición siguiente
    with Consultas() as q:
        for _ in range(5):
            assert catalogo.parametros(db).reserva_minutos == catalogo.parametro(db, "reserva_minutos")
    assert q.de("parametros") == 1 and q.de("tamanos_rifa") == 1

    fila = db.scalar(select(Parametro).where(Parametro.clave == "reserva_minutos"))
    antes = fila.valor
    fila.valor = antes + 5
    assert catalogo.parametros(db).reserva_minutos == antes + 5  # antes de guardar, en la misma petición
    db.flush()
    with Consultas() as q:
        for _ in range(5):
            assert catalogo.parametros(db).reserva_minutos == antes + 5
    assert q.de("parametros") <= 2  # si siguen iguales y, porque cambiaron, cuáles son
    db.rollback()
    assert catalogo.parametros(db).reserva_minutos == antes


def test_las_listas_no_preguntan_rifa_por_rifa(cliente, db):
    rifador, token = crear_rifador(db)
    yo = {"Authorization": f"Bearer {token}"}

    def cuantas(ruta: str) -> int:
        with Consultas() as q:
            assert cliente.get(ruta, headers=yo).status_code == 200
        return len(q)

    rutas = ("/rifas?por_pagina=50", "/rifador/inicio")
    crear_rifa(db, rifador, "en_venta")
    for r in rutas:
        cliente.get(r, headers=yo)
    con_una = [cuantas(r) for r in rutas]
    for _ in range(4):
        crear_rifa(db, rifador, "en_venta")
    for r in rutas:
        cliente.get(r, headers=yo)
    assert [cuantas(r) for r in rutas] == con_una

    with Consultas() as q:
        cliente.get("/rifador/rifas?con_detalle=true", headers=yo)
    assert q.de("parametros") == 1 and q.de("perfiles_rifador") <= 2


def test_el_sello_de_las_listas_es_el_de_la_ficha(cliente, db):
    rifador, _ = crear_rifador(db)
    for estado in ("en_venta", "en_venta", "borrador"):
        crear_rifa(db, rifador, estado)
    rifas = list(db.scalars(select(Rifa)))
    assert garantias.resumenes(db, rifas) == {r.id: garantias.sello(db, r)["resumen"] for r in rifas}
    for t in cliente.get("/rifas").json()["items"]:
        assert t["sello"] == cliente.get(f"/rifas/{t['codigo']}").json()["sello"]["resumen"]


def test_los_parametros_se_arman_una_vez_y_nunca_quedan_viejos(db):
    from app.core.db import nueva_sesion

    def leer(clave: str = "reserva_minutos"):
        with nueva_sesion() as otra:
            return catalogo.parametro(otra, clave)

    antes = leer()
    with Consultas() as q:
        leer()
    assert len(q) == 1 and "hashtextextended" in q[0]  # solo pregunta si siguen iguales

    def cambiar(valor) -> None:
        with nueva_sesion() as otra:
            otra.get(Parametro, "reserva_minutos").valor = valor
            otra.commit()

    try:
        for valor in (antes + 5, antes, antes + 5):  # también al volver a uno de antes
            cambiar(valor)
            assert leer() == valor
    finally:
        cambiar(antes)

    lista = leer("medios_pago")
    lista.append("otro")  # quien lo cambia en su petición no se lo cambia a los demás
    assert "otro" not in leer("medios_pago")


def test_abrir_descubrir_no_lee_lo_mismo_varias_veces(cliente, db):
    from tests.fabricas import cabeceras, crear_usuario
    from tests.social_contenido.ayudas import rifa_en_venta, video_directo

    for _ in range(3):
        rifador, _t = crear_rifador(db)
        video_directo(db, rifa_en_venta(db, rifador))
    _, token = crear_usuario(db)
    with Consultas() as q:
        r = cliente.get("/descubrir", headers=cabeceras(token))
    assert r.status_code == 200 and len(r.json()["items"]) == 3
    # Una vez al ordenar y otra al armar las tarjetas: entre las dos se guarda la lista.
    assert q.de("categorias_premio") <= 2 and q.de("loterias") == 1
    assert q.de("parametros") <= 2
