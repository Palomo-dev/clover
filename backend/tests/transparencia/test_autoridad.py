"""La autoridad ve todo en solo lectura; al escribir recibe 403 SOLO_LECTURA. Verificado en el servidor."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.fabricas import cabeceras, crear_fiscalizador, crear_usuario
from tests.transparencia import ayudas


def test_la_autoridad_lee_todo(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    ayudas.sellar_todo(db)
    _f, token = crear_fiscalizador(db)
    h = cabeceras(token)
    c = e.rifa.codigo
    for ruta in (
        "/admin/transparencia/sorteos",
        f"/admin/transparencia/sorteos/{c}",
        f"/admin/transparencia/autoridad/sorteos/{c}/comprobacion",
        "/admin/transparencia/autoridad/boletos",
        f"/admin/transparencia/autoridad/boletos/{e.boletos[0].codigo_verificacion}",
        "/admin/transparencia/autoridad/boletos-blockchain.csv",
        "/admin/transparencia/autoridad/transmisiones",
        f"/admin/transparencia/transmisiones/{c}",
        "/admin/transparencia/lotes",
    ):
        r = cliente.get(ruta, headers=h)
        assert r.status_code == 200, (ruta, r.text)
    fila = cliente.get("/admin/transparencia/autoridad/boletos", headers=h).json()["boletos"][0]
    assert fila["rifa_nombre"] == e.rifa.nombre_premio
    csv = cliente.get("/admin/transparencia/autoridad/boletos-blockchain.csv", headers=h).text
    assert (
        csv.lstrip("\ufeff")
        .splitlines()[0]
        .startswith("id,id_blockchain,fecha_firma_blockchain,registro_anchor,id_anchor")
    )
    vista = cliente.get(f"/admin/transparencia/sorteos/{c}", headers=h).json()
    assert vista["acciones"]["pedir_numero"] is False


def test_la_autoridad_no_puede_escribir(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    _f, token = crear_fiscalizador(db)
    h = cabeceras(token)
    c = e.rifa.codigo
    escrituras = [
        ("post", f"/admin/transparencia/sorteos/{c}/armado", None),
        ("post", f"/admin/transparencia/sorteos/{c}/confirmacion", None),
        (
            "post",
            f"/admin/transparencia/sorteos/{c}/decisiones",
            {"accion": "detener", "motivo": "porque sí, de prueba"},
        ),
        ("post", f"/admin/transparencia/sorteos/{c}/acta/firmas", {}),
        (
            "post",
            f"/admin/transparencia/sorteos/{c}/reprogramaciones",
            {"acto": "Res. 1", "nueva_fecha": "2030-01-01T20:00:00-05:00"},
        ),
        ("put", f"/admin/transparencia/transmisiones/{c}/prueba", {"items": ayudas.PRUEBA_OK}),
        ("post", f"/admin/transparencia/transmisiones/{c}/inicio", None),
        ("post", f"/admin/transparencia/transmisiones/{c}/senal", {"hacia": "alterna"}),
        ("post", f"/admin/transparencia/transmisiones/{c}/aviso", {"aviso": "gracias"}),
        ("post", f"/admin/transparencia/transmisiones/{c}/fin", None),
        ("post", "/admin/transparencia/lotes/L-0001/reintento", None),
        ("post", "/admin/transparencia/lotes/L-0001/revision", None),
        ("post", "/admin/transparencia/ensayo/simular", {"pieza": "sello"}),
    ]
    for metodo, ruta, cuerpo in escrituras:
        r = getattr(cliente, metodo)(ruta, headers=h, **({"json": cuerpo} if cuerpo is not None else {}))
        assert r.status_code == 403, (ruta, r.status_code, r.text)
        assert r.json()["error"]["codigo"] == "SOLO_LECTURA", (ruta, r.text)


def test_un_comprador_no_entra_al_panel(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    _u, token = crear_usuario(db)
    assert cliente.get(f"/admin/transparencia/sorteos/{e.rifa.codigo}", headers=cabeceras(token)).status_code == 403
