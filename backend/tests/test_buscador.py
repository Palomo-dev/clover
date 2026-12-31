"""El buscador: rifadores y rifas en una respuesta, sin tildes, con una letra mal, por ciudad, lotería o código."""

from datetime import timedelta

import pytest
from sqlalchemy import text

from app.core import reloj
from app.modulos.rifas import busqueda
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido.modelos import Bloqueo, PerfilSocial, Seguimiento
from app.modulos.social_mensajes.modelos import EstadoSancion, Sancion, TipoSancion
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


def _buscar(cliente, q, token=None, **k):
    r = cliente.get("/buscar", params={"q": q, **k}, headers=cabeceras(token) if token else {})
    assert r.status_code == 200, r.text
    return r.json()


def _rifas(r):
    return [x["nombre"] for x in r["rifas"]["items"]]


def _rifadores(r):
    return [x["nombre"] for x in r["rifadores"]["items"]]


def _ciudad(db, rifador, ciudad):
    db.execute(text("UPDATE perfiles_rifador SET ciudad = :c WHERE usuario_id = :u"), {"c": ciudad, "u": rifador.id})
    db.commit()


def _alias(db, rifador, alias):
    db.add(PerfilSocial(usuario_id=rifador.id, alias=alias, quien_escribe="todos"))
    db.commit()


@pytest.fixture
def tienda(db):
    electro, _ = crear_rifador(db, "Electro Hogar Cali S.A.S.")
    bicis, _ = crear_rifador(db, "Bicis Tunja S.A.S.")
    _ciudad(db, bicis, "Tunja")
    lavadora = crear_rifa(db, electro, nombre="Lavadora 20 kg", categoria="Electrodomésticos", con_numeros=False)
    nevera = crear_rifa(
        db, electro, nombre="Nevera Samsung 400 L", categoria="Electrodomésticos", loteria="boyaca", con_numeros=False
    )
    return {"electro": electro, "bicis": bicis, "lavadora": lavadora, "nevera": nevera}


def test_python_y_la_base_dejan_el_texto_igual(db):
    for t in ("ÁRBOL Ñandú  S.A.S.", "MT-03 · 2027", "coração", "  Güiza!! ", "日本 tv", "", "Medellín, D. C."):
        assert db.scalar(text("SELECT clover_sencillo(:t)"), {"t": t}) == busqueda.sencillo(t), t


def test_salen_rifadores_y_rifas(cliente, tienda):
    r = _buscar(cliente, "electro")
    assert _rifadores(r) == ["Electro Hogar Cali S.A.S."]
    assert r["rifadores"]["items"][0]["rifas_en_venta"] == 2
    assert sorted(_rifas(r)) == ["Lavadora 20 kg", "Nevera Samsung 400 L"]
    assert (r["corregido"], r["parecidas"], r["palabras"]) == (None, None, ["electro"])


def test_un_rifador_verificado_sale_sin_rifas(cliente, tienda):
    r = _buscar(cliente, "tunja bicis")  # palabras al revés
    assert _rifadores(r) == ["Bicis Tunja S.A.S."]
    assert r["rifadores"]["items"][0]["rifas_en_venta"] == 0
    assert r["rifas"]["total"] == 0 and r["parecidas"]["rifas"]
    assert r["parecidas"]["rifadores"] == []


def test_uno_sin_verificar_y_sin_rifas_no_sale(cliente, db):
    crear_rifador(db, "Zapatos Sin Revisar", verificado=False)
    assert _buscar(cliente, "zapatos")["rifadores"]["total"] == 0


@pytest.mark.parametrize("q", ["boyaca", "Boyacá", "lotería de boyaca", "BOYACA nevera"])
def test_por_loteria_y_sin_tildes(cliente, tienda, q):
    assert _rifas(_buscar(cliente, q)) == ["Nevera Samsung 400 L"]


def test_por_ciudad_categoria_y_plural(cliente, tienda):
    assert _rifadores(_buscar(cliente, "tunja")) == ["Bicis Tunja S.A.S."]
    assert _buscar(cliente, "electrodomesticos")["rifas"]["total"] == 2
    assert _rifas(_buscar(cliente, "lavadoras")) == ["Lavadora 20 kg"]


def test_por_alias_pero_no_por_el_que_puso_clover(cliente, db, tienda):
    _alias(db, tienda["electro"], "aparatosya")
    _alias(db, tienda["bicis"], "comprador.0214")
    r = _buscar(cliente, "@aparatosya")
    assert r["rifadores"]["items"][0]["alias"] == "aparatosya"
    assert _buscar(cliente, "comprador")["rifadores"]["total"] == 0
    assert _buscar(cliente, "bicis")["rifadores"]["items"][0]["alias"] is None


@pytest.mark.parametrize("mal", ["labadora", "lavdaora", "lavadra", "labad"])
def test_una_letra_mal_se_arregla_y_se_dice(cliente, tienda, mal):
    r = _buscar(cliente, mal)
    assert (r["corregido"], _rifas(r)) == ("lavadora", ["Lavadora 20 kg"])
    assert r["palabras"] == ["lavadora"]


def test_tal_como_esta_no_arregla_nada(cliente, tienda):
    r = _buscar(cliente, "labadora", exacto=True)
    assert (r["corregido"], r["rifas"]["total"]) == (None, 0)
    assert "Lavadora 20 kg" in [x["nombre"] for x in r["parecidas"]["rifas"]]


def test_solo_arregla_la_palabra_mala(cliente, tienda):
    r = _buscar(cliente, "electro labadora")
    assert (r["corregido"], _rifas(r)) == ("electro lavadora", ["Lavadora 20 kg"])


def test_sin_nada_igual_no_llama_parecidas_a_otras(cliente, tienda):
    r = _buscar(cliente, "xylofono")
    assert r["rifas"]["total"] == r["rifadores"]["total"] == 0
    assert r["parecidas"]["son"] == "otras" and len(r["parecidas"]["rifas"]) == 2
    r = _buscar(cliente, "bicicleta")
    assert [x["nombre"] for x in r["parecidas"]["rifadores"]] == ["Bicis Tunja S.A.S."]


def test_por_codigo_aunque_ya_se_haya_sorteado(cliente, db, tienda):
    codigo = tienda["lavadora"].codigo
    numero = str(int(codigo.removeprefix("RF-")))
    for q in (codigo, codigo.lower().replace("-", " "), f"rf{numero}"):
        r = _buscar(cliente, q)
        assert _rifas(r) == ["Lavadora 20 kg"] and _rifadores(r) == ["Electro Hogar Cali S.A.S."], q
    tienda["lavadora"].estado = EstadoRifa.SORTEADA
    db.commit()
    assert _buscar(cliente, codigo)["rifas"]["items"][0]["estado_texto"] == "Sorteada"
    assert "Lavadora 20 kg" not in _rifas(_buscar(cliente, "electro"))


def test_un_borrador_no_sale_ni_por_codigo(cliente, db, tienda):
    borrador = crear_rifa(db, tienda["electro"], estado=EstadoRifa.EN_REVISION, nombre="Secreto", con_numeros=False)
    for q in (borrador.codigo, "secreto"):
        assert _buscar(cliente, q)["rifas"]["total"] == 0


def test_respeta_el_lugar_de_venta(cliente, db, tienda):
    crear_rifa(db, tienda["electro"], nombre="Estufa", lugar=("municipio", ["76001"]), con_numeros=False)
    assert _buscar(cliente, "estufa", municipio="05001")["rifas"]["total"] == 0
    assert _rifas(_buscar(cliente, "estufa", municipio="76001")) == ["Estufa"]


def test_lo_sigo_los_bloqueos_y_los_suspendidos(cliente, db, tienda):
    yo, token = crear_usuario(db)
    electro, bicis = tienda["electro"], tienda["bicis"]
    db.add(Seguimiento(seguidor_id=yo.id, seguido_id=electro.id))
    db.add(Bloqueo(bloqueador_id=bicis.id, bloqueado_id=yo.id))
    db.commit()
    assert _buscar(cliente, "electro", token)["rifadores"]["items"][0]["lo_sigo"] is True
    assert _buscar(cliente, "tunja", token)["rifadores"]["total"] == 0
    assert _buscar(cliente, "tunja")["rifadores"]["total"] == 1
    db.add(
        Sancion(
            usuario_id=electro.id,
            tipo=TipoSancion.SUSPENSION,
            estado=EstadoSancion.VIGENTE,
            dias=7,
            desde=reloj.ahora(),
            hasta=reloj.ahora() + timedelta(days=7),
            motivo_codigo="otro",
            detalle_usuario="Prueba",
        )
    )
    db.commit()
    assert _buscar(cliente, "electro")["rifadores"]["total"] == 0


def test_en_pausa_no_recibe_nada(cliente, db, tienda):
    _, token = crear_usuario(db)
    r = cliente.post("/cuenta/control/pausa", headers=cabeceras(token), json={"horas": 24})
    assert r.status_code in (200, 201), r.text
    r = _buscar(cliente, "electro", token)
    assert r["oculto"]["motivo"] == "pausa"
    assert r["rifas"]["total"] == r["rifadores"]["total"] == 0 and r["parecidas"] is None


def test_baja_por_una_sola_lista_y_cuenta_las_dos(cliente, tienda):
    r = _buscar(cliente, "electro", solo="rifas", por_pagina=1, pagina=2)
    assert len(r["rifas"]["items"]) == 1 and r["rifas"]["total"] == 2
    assert r["rifadores"]["items"] == [] and r["rifadores"]["total"] == 1


@pytest.mark.parametrize(
    "q", ["", " ", "?", "%", "_", "a", "'; drop table rifas; --", "\\", "%%%%", "\x00".strip("\x00")]
)
def test_lo_que_no_dice_nada_no_rompe(cliente, tienda, q):
    r = _buscar(cliente, q)
    assert r["rifas"]["total"] == 0


def test_el_catalogo_busca_igual_y_con_filtros(cliente, tienda):
    def lista(**k):
        return [x["nombre"] for x in cliente.get("/rifas", params=k).json()["items"]]

    assert lista(q="boyaca") == ["Nevera Samsung 400 L"]
    assert lista(q="cali lavadora") == ["Lavadora 20 kg"]
    assert lista(q="electro", loteria="medellin") == ["Lavadora 20 kg"]
    assert lista(q="?") == []
