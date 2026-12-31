"""Con el lector encendido, la prueba se abre: coincide solo lo que de verdad dice."""

import io
from datetime import timedelta

import pytest

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.identidad import papel
from app.modulos.regalos import entrega
from app.modulos.regalos.modelos import Prueba
from tests.identidad import papeles
from tests.regalos import ayudas as a

DATOS = {"autoriza": True, "medio": "nequi", "numero": "3001234567", "titular": "Laura María Restrepo Gómez"}


@pytest.fixture(autouse=True)
def _de_verdad(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(obtener_settings(), "lector_documento", "propio")
    papel.olvidar()


def _hoy() -> str:
    return f"{papeles.larga(reloj.hoy_bogota())} a las 12:01 a. m."


def _subir_archivo(cliente, esc, contenido: bytes, nombre="pantalla.png", tipo="image/png") -> str:  # type: ignore[no-untyped-def]
    r = cliente.post(
        "/archivos",
        headers=esc.rifador.h,
        data={"proposito": "prueba_regalo"},
        files={"archivo": (nombre, io.BytesIO(contenido), tipo)},
    )
    return str(a.bien(r, 201)["referencia"])


def _plata(cliente, db):  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, tipo="dinero", descripcion=None)
    ids = [a.con_datos(cliente, db, esc, r, i, **DATOS)[0] for i in range(2)]
    return esc, r["codigo"], ids


def _lectura(cliente, esc, codigo: str, gid: str, ref: str):  # type: ignore[no-untyped-def]
    url = f"/rifador/regalos/{codigo}/ganadores/{gid}/lectura"
    v = a.bien(cliente.post(url, headers=esc.rifador.h, json={"archivo_ref": ref}))
    return v, {c["codigo"]: c["texto"] for c in v["chequeos"] if not c["cumplido"]}


def test_un_comprobante_bueno_coincide_y_no_sirve_para_otra_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, dos) = _plata(cliente, db)
    ref = _subir_archivo(cliente, esc, papeles.pantalla(papeles.billetera(cuando=_hoy())))
    v, mal = _lectura(cliente, esc, codigo, uno, ref)
    assert v["coincide"] is True and mal == {}
    assert v["lectura"]["valor"] == 100_000 and v["lectura"]["destino"] == "Nequi terminado en 67"
    assert v["lectura"]["dia"] == reloj.hoy_bogota().isoformat() and "T00:01" in v["lectura"]["fecha"]
    g = a.bien(a.subir(cliente, esc, codigo, uno, ref), 201)["ganadores"]
    assert next(x for x in g if x["id"] == uno)["estado"] == "enviado"
    # El mismo pago, en otro pantallazo: el archivo es distinto y la referencia es la misma.
    otra = _subir_archivo(cliente, esc, papeles.pantalla(["Tu plata llegó", *papeles.billetera(cuando=_hoy())]))
    _, mal = _lectura(cliente, esc, codigo, dos, otra)
    assert mal == {"no_repetida": "Esta prueba ya se usó en otro regalo"}


def test_un_comprobante_con_una_hora_que_no_ha_llegado_no_sirve(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, _) = _plata(cliente, db)
    ref = _subir_archivo(cliente, esc, papeles.pantalla(papeles.billetera(cuando=_hoy())))
    # Sin depender de la hora a la que corre la prueba: para el margen, esa hora de hoy todavía no llega.
    monkeypatch.setattr(entrega, "RELOJ_ADELANTADO", -timedelta(days=2))
    v, mal = _lectura(cliente, esc, codigo, uno, ref)
    assert v["coincide"] is False and mal == {"fecha": "Tiene una hora que todavía no ha llegado"}


def test_lo_que_no_coincide_lo_ve_una_persona_con_su_motivo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, _) = _plata(cliente, db)
    corta = papeles.billetera("$ 10.000,00", "310 999 8877", _hoy())
    corta[2] = "Pedro Luna"
    ref = _subir_archivo(cliente, esc, papeles.pantalla(corta))
    _, mal = _lectura(cliente, esc, codigo, uno, ref)
    assert mal == {
        "valor": "Leímos $ 10.000 y el regalo es de $ 100.000",
        "destino": "No vemos que haya llegado a Nequi terminado en 67",
    }
    g = a.bien(a.subir(cliente, esc, codigo, uno, ref), 201)["ganadores"]
    assert next(x for x in g if x["id"] == uno)["estado"] == "en_revision"


def test_una_programada_no_cuenta_y_una_sin_fecha_lo_dice(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, _) = _plata(cliente, db)
    filas = ["Envío programado", *papeles.billetera(cuando="Hoy")[1:]]
    _, mal = _lectura(cliente, esc, codigo, uno, _subir_archivo(cliente, esc, papeles.pantalla(filas)))
    assert mal == {"hecha": "El envío todavía no está hecho", "fecha": "No vemos la fecha"}


def test_un_video_y_una_foto_sin_guia_los_mira_una_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, tipo="producto", descripcion="Casco integral", valor=250_000, cantidad=1)
    casa = {"autoriza": True, "direccion": "Calle 00 # 00-00, apto. 000", "ciudad": "Medellín", "talla": "M"}
    gid, _ = a.con_datos(cliente, db, esc, r, 0, **casa)
    foto = _subir_archivo(
        cliente,
        esc,
        papeles.pantalla(
            ["Feliz cumpleaños", "Muchas gracias por todo", "Un abrazo grande", "Nos vemos en la próxima rifa"]
        ),
    )
    video = _subir_archivo(cliente, esc, b"\x00\x00\x00\x18ftypmp42" + b"\0" * 400, "entrega.mp4", "video/mp4")
    for ref, texto in ((foto, "No pudimos leer la prueba"), (video, "Los videos los mira una persona de Clover")):
        v, mal = _lectura(cliente, esc, r["codigo"], gid, ref)
        assert v["coincide"] is False and v["lectura"] is None and mal["legible"] == texto

    hoy = reloj.hoy_bogota().strftime("%d/%m/%Y")
    guia = _subir_archivo(cliente, esc, papeles.pantalla(papeles.guia(fecha=hoy)))
    v, mal = _lectura(cliente, esc, r["codigo"], gid, guia)
    assert v["coincide"] is True, mal


def test_no_se_guarda_lo_que_dice_el_comprobante(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, _) = _plata(cliente, db)
    a.bien(
        a.subir(
            cliente, esc, codigo, uno, _subir_archivo(cliente, esc, papeles.pantalla(papeles.billetera(cuando=_hoy())))
        ),
        201,
    )
    guardado = str(db.query(Prueba).one().lectura)
    assert "3001234567" not in guardado and "RESTREPO" not in guardado.upper()


def test_un_archivo_danado_no_tumba_nada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc, codigo, (uno, _) = _plata(cliente, db)
    ref = _subir_archivo(cliente, esc, b"%PDF-1.7\n" + b"x" * 300, "roto.pdf", "application/pdf")
    v, mal = _lectura(cliente, esc, codigo, uno, ref)
    assert v["coincide"] is False and mal["legible"] == "No pudimos leer la prueba"
