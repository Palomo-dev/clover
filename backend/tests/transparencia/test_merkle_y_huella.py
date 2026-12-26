"""Árbol de Merkle y huella del boleto: la prueba verifica, y deja de verificar si se altera un dato."""

import copy

import pytest
from sqlalchemy.orm import Session

from app.modulos.transparencia import comun, merkle, sellado
from app.modulos.transparencia.modelos import Huella, Lote
from tests.transparencia import ayudas


def _huellas(n: int) -> list[str]:
    return [comun.sha256_hex(f"boleto-{i}".encode()) for i in range(n)]


@pytest.mark.parametrize("n", [1, 2, 3, 5, 8, 13, 100])
def test_cada_prueba_llega_a_la_raiz(n: int) -> None:
    huellas = _huellas(n)
    raiz, pruebas = merkle.construir(huellas)
    for h, p in zip(huellas, pruebas, strict=True):
        assert merkle.verificar(h, p, raiz)


def test_la_prueba_falla_si_cambia_la_huella_o_un_hermano() -> None:
    huellas = _huellas(9)
    raiz, pruebas = merkle.construir(huellas)
    otra = comun.sha256_hex(b"otro boleto")
    assert not merkle.verificar(otra, pruebas[4], raiz)
    alterada = copy.deepcopy(pruebas[4])
    alterada[0]["hash"] = "00" * 32
    assert not merkle.verificar(huellas[4], alterada, raiz)
    lado = copy.deepcopy(pruebas[4])
    lado[0]["lado"] = "izq" if lado[0]["lado"] == "der" else "der"
    assert not merkle.verificar(huellas[4], lado, raiz)
    # La prueba de otra hoja no sirve para esta.
    assert not merkle.verificar(huellas[4], pruebas[5], raiz)


def test_la_hoja_y_el_nodo_tienen_dominios_distintos() -> None:
    """Un nodo interno no se puede hacer pasar por una hoja (separación 0x00 / 0x01)."""
    a, b = _huellas(2)
    raiz, _ = merkle.construir([a, b])
    nodo_como_huella = merkle.nodo(merkle.hoja(a), merkle.hoja(b)).hex()
    assert not merkle.verificar(nodo_como_huella, [], raiz)


def test_prueba_del_boleto_verifica_y_deja_de_verificar_si_se_altera_un_dato(db: Session) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    ayudas.sellar_todo(db)
    h = db.query(Huella).filter(Huella.boleto_id == e.boletos[2].id).one()
    lote = db.get(Lote, h.lote_id)
    assert lote is not None and lote.estado == "sellado"
    # 1) La huella se recalcula con los datos del boleto y la prueba llega a la raíz sellada.
    assert comun.huella_de(h.contenido) == h.huella
    assert merkle.verificar(h.huella, h.prueba, lote.raiz)
    # 2) Se altera UN dato (el número): cambia la huella y la prueba deja de verificar.
    alterado = {**h.contenido, "numero": "0472"}
    assert not merkle.verificar(comun.huella_de(alterado), h.prueba, lote.raiz)
    # 3) Igual con el titular en clave y con el valor.
    for campo, valor in (("titular", "0" * 64), ("valor", 1)):
        assert not merkle.verificar(comun.huella_de({**h.contenido, campo: valor}), h.prueba, lote.raiz)


def test_la_huella_no_lleva_datos_personales_en_claro(db: Session) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    b = e.boletos[0]
    h = sellado.registrar_huella_boleto(db, b)
    texto = comun.canonico(h.contenido).decode()
    assert e.comprador.nombres not in texto and e.comprador.apellidos not in texto
    assert (e.comprador.numero_documento or "x") not in texto
    assert h.contenido["titular"] == sellado.titular_en_clave(e.comprador.id)
    assert h.origen == "sustituto" and h.version == "trn-2" and h.contenido["codigo"].startswith("CLV-")


def test_registrar_la_huella_es_idempotente(db: Session) -> None:
    e = ayudas.escena(db, tipo="loteria", cerrar=False)
    h1 = sellado.registrar_huella_boleto(db, e.boletos[0])
    h2 = sellado.registrar_huella_boleto(db, e.boletos[0])
    assert h1.id == h2.id
