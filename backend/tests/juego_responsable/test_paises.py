"""Cada país con sus montos y su moneda: nada se convierte de pesos colombianos y cambiar de país no salta un límite."""

import pytest
from sqlalchemy import select

from app.modulos.aprobaciones.configuracion import validar_valor
from app.modulos.catalogo.modelos import Parametro
from app.modulos.internacional.modelos import Pais
from app.modulos.internacional.servicio import PAISES_BASE
from app.modulos.juego_responsable import comun
from app.modulos.juego_responsable.modelos import CompraFrenada, LimiteGasto
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona, comprar
from tests.juego_responsable.ayudas import CONTROL, activar, avanzar, bien, control, error, limite, mundo, reservar


def _vive_en(db, p: Persona, pais: str) -> None:
    """Como quedará cuando se abra el país: hoy la app solo deja elegir Colombia."""
    p.u.pais = pais
    db.commit()


def _rifa_en(db, m, pais: str, precio: int):
    r = f.crear_rifa(db, m.rifador.u, precio=precio)
    r.moneda = db.get(Pais, pais).moneda
    db.commit()
    return r


@pytest.mark.parametrize("pais", [p["codigo"] for p in PAISES_BASE])
def test_cada_pais_tiene_sus_montos_su_moneda_y_su_linea(cliente, db, pais):
    m = mundo(db)
    _vive_en(db, m.laura, pais)
    c = control(cliente, m.laura)
    moneda = db.get(Pais, pais).moneda
    assert c["moneda"] == moneda and c["linea_ayuda"]
    if pais != "CO":
        assert c["linea_ayuda"] != "106"
        assert c["opciones"]["botones"]["mes"] != comun.parametro(db, "juego_botones_mes")
        assert db.get(Parametro, f"juego_botones_mes_{pais.lower()}").unidad == moneda
    # Los valores de fábrica cumplen los mismos rangos que se exigen al cambiarlos.
    for clave in comun._CLAVES_PAIS:
        propia = clave if pais == "CO" else f"{clave}_{pais.lower()}"
        p = db.scalar(select(Parametro).where(Parametro.clave == propia))
        assert validar_valor(p, p.valor) == p.valor


def test_en_mexico_se_pone_y_se_frena_en_pesos_mexicanos(cliente, db):
    m = mundo(db)
    _vive_en(db, m.laura, "MX")
    rifa = _rifa_en(db, m, "MX", 250)
    assert control(cliente, m.laura)["opciones"]["botones"]["semana"] == [500, 1_500, 2_500, 5_000]
    c = bien(limite(cliente, m.laura, "semana", 500))
    assert (c["limites"][0]["moneda"], c["limites"][0]["valor"]) == ("MXN", 500)
    bien(reservar(cliente, rifa, m.laura, [1]))
    e = error(reservar(cliente, rifa, m.laura, [2, 3]), 409, "LIMITE_DE_GASTO")
    assert "MXN 500" in e["mensaje"] and e["detalles"]["moneda"] == "MXN" and e["detalles"]["alcanzan"] == 1
    db.expire_all()
    assert db.scalar(select(CompraFrenada)).moneda == "MXN"


def test_cambiar_de_pais_no_salta_el_limite(cliente, db):
    m = mundo(db)
    bien(limite(cliente, m.laura, "mes", 100_000))
    _vive_en(db, m.laura, "MX")
    rifa = _rifa_en(db, m, "MX", 250)
    c = control(cliente, m.laura)
    assert c["limites"] == [] and c["falta_en_esta_moneda"] is True
    e = error(reservar(cliente, rifa, m.laura, [1]), 409, "FALTA_LIMITE_EN_MONEDA")
    assert "MXN" in e["mensaje"]
    assert bien(limite(cliente, m.laura, "mes", 1_500))["falta_en_esta_moneda"] is False
    bien(reservar(cliente, rifa, m.laura, [1]))
    # El de Colombia sigue ahí para cuando vuelva.
    _vive_en(db, m.laura, "CO")
    assert control(cliente, m.laura)["limites"][0]["valor"] == 100_000


def test_quien_nunca_puso_limite_compra_igual_en_otro_pais(cliente, db):
    m = mundo(db)
    _vive_en(db, m.laura, "BR")
    bien(reservar(cliente, _rifa_en(db, m, "BR", 50), m.laura, [1]))


def test_el_limite_obligatorio_tambien_pasa_de_pais(cliente, db):
    m = mundo(db)
    activar(cliente, m.laura)
    avanzar(days=190)
    bien(cliente.post(f"{CONTROL}/regreso/codigo", headers=m.laura.h))
    cuerpo = {"periodo": "mes", "limite": 50_000, "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
    assert (
        bien(cliente.post(f"{CONTROL}/regreso", headers=m.laura.h, json=cuerpo))["autoexclusion"]["regreso"]["moneda"]
        == "COP"
    )
    avanzar(days=7, minutes=5)
    _vive_en(db, m.laura, "MX")  # se muda mientras espera: el límite que pidió sigue siendo en pesos colombianos
    bien(cliente.post(f"{CONTROL}/regreso/confirmacion", headers=m.laura.h))
    db.expire_all()
    viejo = db.scalar(select(LimiteGasto))
    assert (viejo.moneda, viejo.valor) == ("COP", 50_000)
    bien(limite(cliente, m.laura, "mes", 1_500))
    error(limite(cliente, m.laura, "mes", 5_000), 409, "LIMITE_OBLIGATORIO")


def test_la_pregunta_usa_el_umbral_del_pais(cliente, db):
    m = mundo(db)
    _vive_en(db, m.laura, "US")
    rifa = _rifa_en(db, m, "US", 250)
    comprar(cliente, db, rifa, m.laura, [1])
    assert control(cliente, m.laura)["preguntar_limite"] is None
    comprar(cliente, db, rifa, m.laura, [2])
    assert control(cliente, m.laura)["preguntar_limite"] == {"gastado": 500}


def test_el_informe_es_de_un_pais_en_su_moneda(cliente, db):
    from app.core import reloj

    m = mundo(db)
    _vive_en(db, m.laura, "MX")
    bien(limite(cliente, m.laura, "mes", 300))
    error(reservar(cliente, _rifa_en(db, m, "MX", 250), m.laura, [1, 2]), 409, "LIMITE_DE_GASTO")
    v = Persona(*f.crear_usuario(db, ("cumplimiento",), "Valentina", "Ortiz"))
    hoy = reloj.hoy_bogota()
    q = f"/admin/juego/informe.csv?desde={hoy:%Y-%m-01}&hasta={hoy}"
    mexico, colombia = cliente.get(f"{q}&pais=MX", headers=v.h), cliente.get(q, headers=v.h)
    assert mexico.status_code == colombia.status_code == 200
    assert "500" in mexico.text.splitlines()[-1] and "500" not in colombia.text.splitlines()[-1]
    error(cliente.get(f"{q}&pais=ZZ", headers=v.h), 404, "PAIS_NO_ENCONTRADO")
