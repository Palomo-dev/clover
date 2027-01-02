"""La comparación con el extracto: lo que el correo dijo y el banco no tiene no juega."""

import io
from datetime import timedelta

import pytest
from openpyxl import Workbook
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.boletos.modelos import Boleto
from app.modulos.breb import extracto
from app.modulos.breb.modelos import BrebMovimiento, BrebTransferencia
from tests.breb.ayudas import correo, cuadra, pedir, saldo
from tests.fabricas import ir_a

URL = "/admin/finanzas/breb/extracto"


def _csv(*filas: tuple) -> bytes:
    lineas = ["Banco de Ejemplo;;;", "Fecha;Descripción;Referencia;Valor"]
    return ("\n".join([*lineas, *(";".join(str(x) for x in f) for f in filas), ";;Total;"]) + "\n").encode()


def _subir(cliente, quien, contenido: bytes, dia, hasta=None, nombre="e.csv"):
    return cliente.post(
        URL,
        files={"archivo": (nombre, contenido)},
        data={"desde": dia.isoformat(), "hasta": (hasta or dia).isoformat()},
        headers=quien.h,
    )


def _comprada(cliente, db, listo, comprobante="M1"):
    c = pedir(cliente, db)
    t = listo.caja.leer(db, correo(c.valor, comprobante=comprobante))[-1]
    assert t.estado == "confirmada"
    return c, t, reloj.hoy_bogota()


def _manana(hora: int = 3) -> None:
    ir_a(reloj.ahora_bogota().replace(hour=hora, minute=0) + timedelta(days=1))


def _frenados(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Boleto).where(Boleto.frenado_en.is_not(None)))


def test_cuadra(cliente, db, listo):
    c, _, dia = _comprada(cliente, db, listo)
    _manana()
    f = f"{dia:%d/%m/%Y}"
    valor = f"{c.valor:,}".replace(",", ".")
    r = _subir(cliente, listo.eq.camila, _csv((f, "Laura", "M1", valor), (f, "Pago luz", "S1", "-50.000")), dia)
    assert r.status_code == 201, r.text
    assert r.json() | {"id": ""} == {
        "id": "",
        "desde": dia.isoformat(),
        "hasta": dia.isoformat(),
        "entradas": 1,
        "nuevas": 1,
        "no_aparecen": 0,
    }
    assert _frenados(db) == 0
    n = cliente.get(f"{URL}/{dia}", headers=listo.eq.camila.h).json()
    assert n["confirmo"]["cuantas"] == n["en_extracto"]["cuantas"] == 1 and n["no_aparece"]["cuantas"] == 0
    assert cliente.get(URL, headers=listo.eq.camila.h).json()["items"][0]["estado_texto"] == "Cuadra"
    # Subirlo otra vez no cuenta nada dos veces.
    r = _subir(cliente, listo.eq.camila, _csv((f, "Laura", "M1", valor)), dia)
    assert r.json()["nuevas"] == 0 and db.scalar(select(func.count()).select_from(BrebMovimiento)) == 1


def test_lo_que_no_aparece_se_frena_y_se_aclara(cliente, db, listo):
    _, t, dia = _comprada(cliente, db, listo)
    _manana()
    r = _subir(cliente, listo.eq.camila, _csv(), dia)
    assert r.json()["no_aparecen"] == 1 and _frenados(db) == 2
    asuntos = list(db.scalars(select(MensajeSimulado.asunto)))
    assert asuntos.count("Transferencias que no aparecen en el extracto") >= 2  # a quienes aprueban en Finanzas
    n = cliente.get(f"{URL}/{dia}", headers=listo.eq.camila.h).json()
    [falta] = n["las_que_no_aparecen"]
    assert falta["comprobante"] == "M1" and falta["pago_detalle"]["boletos_frenados"] == 2
    url = f"/admin/finanzas/breb/transferencias/{t.id}/encontrada"
    assert cliente.post(url, json={}, headers=listo.eq.camila.h).status_code == 422
    r = cliente.post(url, json={"motivo_codigo": "banco_confirmo"}, headers=listo.eq.camila.h)
    assert r.status_code == 200 and _frenados(db) == 0
    _subir(cliente, listo.eq.camila, _csv(), dia)  # ya aclarada no se vuelve a frenar
    assert _frenados(db) == 0


def test_el_boleto_frenado_no_gana(cliente, db, listo):
    from app.core.errores import Conflicto
    from app.modulos.sorteos import servicio as sorteos

    _, _, dia = _comprada(cliente, db, listo)
    _manana()
    _subir(cliente, listo.eq.camila, _csv(), dia)
    db.expire_all()
    with pytest.raises(Conflicto, match="extracto"):
        sorteos.exigir_sin_freno(db.scalar(select(Boleto)))


def test_si_aparece_la_noche_siguiente_se_suelta_solo(cliente, db, listo):
    c, _, dia = _comprada(cliente, db, listo)
    _manana()
    _subir(cliente, listo.eq.camila, _csv(), dia)
    assert _frenados(db) == 2
    _manana()
    tarde = dia + timedelta(days=1)
    r = _subir(cliente, listo.eq.camila, _csv((f"{tarde:%d/%m/%Y}", "Laura", "M1", c.valor)), tarde)
    assert r.status_code == 201 and _frenados(db) == 0


def test_plata_que_clover_no_vio_no_confirma_nada_sola(cliente, db, listo):
    """Un archivo lo puede escribir cualquiera: con él solo, nadie recibe boletos."""
    c = pedir(cliente, db)
    dia = reloj.hoy_bogota()
    _manana()
    r = _subir(cliente, listo.eq.camila, _csv((f"{dia:%d/%m/%Y}", "Laura Restrepo", "M9", c.valor)), dia)
    assert r.status_code == 201
    t = db.scalar(select(BrebTransferencia))
    assert t.origen == "extracto" and t.estado == "por_identificar"
    assert db.scalar(select(func.count()).select_from(Boleto)) == 0
    assert saldo(db, "cobros_por_identificar") == -c.valor and cuadra(db)
    n = cliente.get(f"{URL}/{dia}", headers=listo.eq.camila.h).json()
    assert len(n["no_las_vio_clover"]) == 1


def test_mismo_comprobante_con_otro_valor(cliente, db, listo):
    """El correo dijo una cosa y el banco otra: se frena, no se da por buena."""
    _, _, dia = _comprada(cliente, db, listo)
    _manana()
    r = _subir(cliente, listo.eq.camila, _csv((f"{dia:%d/%m/%Y}", "Laura", "M1", "1.000")), dia)
    assert r.status_code == 201 and r.json()["no_aparecen"] == 1 and _frenados(db) == 2


def test_excel(cliente, db, listo):
    c, _, dia = _comprada(cliente, db, listo)
    _manana()
    libro = Workbook()
    for fila in (["Fecha", "Descripción", "Referencia", "Valor"], [dia, "Laura", "M1", c.valor], [dia, "x", "I", 1.5]):
        libro.active.append(fila)
    salida = io.BytesIO()
    libro.save(salida)
    r = _subir(cliente, listo.eq.camila, salida.getvalue(), dia, nombre="e.xlsx")
    assert r.status_code == 201 and r.json()["entradas"] == 1 and r.json()["no_aparecen"] == 0


def test_archivos_y_dias_que_no_sirven(cliente, db, listo):
    hoy = reloj.hoy_bogota()
    ayer = hoy - timedelta(days=1)
    f, h = f"{ayer:%d/%m/%Y}", listo.eq.camila
    for contenido, desde, hasta in (
        (b"cualquier cosa", ayer, ayer),
        (b"PK\x03\x04roto", ayer, ayer),
        (b"\x00\x01\x02", ayer, ayer),
        (_csv(("31/31/2026", "x", "1", "5")), ayer, ayer),
        (_csv((f, "x", "1", "cinco mil")), ayer, ayer),
        (_csv((f, "x", "1", "5000")), ayer - timedelta(days=3), ayer - timedelta(days=2)),
        (_csv(), hoy, hoy),
        (_csv(), ayer, ayer - timedelta(days=1)),
        (_csv(), ayer - timedelta(days=90), ayer),
    ):
        r = _subir(cliente, h, contenido, desde, hasta)
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "EXTRACTO_INVALIDO", r.text
    assert _subir(cliente, h, b"a" * (extracto.TOPE + 1), ayer).status_code == 413


def test_cada_noche_a_las_dos(cliente, db, listo):
    _, _, dia = _comprada(cliente, db, listo)
    _manana(hora=1)
    extracto.cada_noche(db)
    assert cliente.get(f"{URL}/{dia}", headers=listo.eq.camila.h).json()["comparada_en"] is None
    ir_a(reloj.ahora() + timedelta(hours=2))
    extracto.cada_noche(db)
    extracto.cada_noche(db)
    n = cliente.get(f"{URL}/{dia}", headers=listo.eq.camila.h).json()
    assert n["comparada_en"] and n["extracto"] is None
    pedidos = select(func.count()).select_from(MensajeSimulado).where(MensajeSimulado.asunto.like("Falta subir%"))
    una = db.scalar(pedidos)
    assert una >= 2 and _frenados(db) == 0  # sin extracto no se frena a nadie
