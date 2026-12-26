"""Un combo: cada premio con su acta y su declaración, y los tres en los documentos de la rifa."""

from tests.dinero_entrega.test_combos_entrega import CELULAR, NEVERA, TELEVISOR, combo, entregar
from tests.documentos.ayudas import baja, falla, leer, todo_lo_disponible
from tests.fabricas import cabeceras, crear_rifador


def test_un_acta_y_una_declaracion_por_premio(cliente, db, textos):
    c = combo(cliente, db)
    laura = c.esc.laura.h
    entregar(cliente, c, NEVERA)
    r = cliente.get(f"/premios/{c.boleto}/documentos", headers=laura)
    assert r.status_code == 200, r.text
    filas = r.json()["documentos"]
    assert len(filas) == 6 and len({f["ruta"] for f in filas}) == 6
    listas = [f for f in filas if f["disponible"]]
    assert {f["clave"] for f in listas} == {"acta_entrega", "declaracion"}
    for f in filas:
        todo_lo_disponible(cliente, {"uno": f}, laura)
    # Un acta, la del entregado; las declaraciones, las tres: se firman antes. Cada una nombra solo su premio.
    assert sorted(f["clave"] for f in listas) == ["acta_entrega"] + ["declaracion"] * 3
    nombres = [p["nombre"] for p in (NEVERA, TELEVISOR, CELULAR)]
    vistos = []
    for f in listas:
        leer(textos)
        baja(cliente, f["ruta"], laura)
        t = leer(textos)
        (suyo,) = [n for n in nombres if n in t]
        vistos.append((f["clave"], suyo))
    assert ("acta_entrega", NEVERA["nombre"]) in vistos and len(set(vistos)) == 4
    # El premio de otra rifa no abre nada.
    ajeno = "00000000-0000-0000-0000-000000000009"
    r = cliente.get(f"/premios/{c.boleto}/acta.pdf?premio={ajeno}", headers=laura)
    assert r.status_code == 404

    # La autoridad: las mismas actas por premio; sin decir cuál, no se adivina.
    base, fiscal = f"/admin/rifas/{c.rifa}", c.esc.eq.fiscal.h
    falla(cliente, f"{base}/acta-entrega.pdf", 422, "PREMIO_REQUERIDO", fiscal)
    falla(cliente, f"{base}/acta-entrega.pdf?premio={ajeno}", 404, "PREMIO_NO_ENCONTRADO", fiscal)
    filas = cliente.get(f"{base}/documentos", headers=fiscal).json()["documentos"]
    actas = [f for f in filas if f["clave"] in ("acta_entrega", "declaracion")]
    assert len(actas) == 6 and sum(f["disponible"] for f in actas) == 2
    leer(textos)
    for f in actas:
        todo_lo_disponible(cliente, {"uno": f}, fiscal)
    t = leer(textos)
    assert NEVERA["nombre"] in t and TELEVISOR["nombre"] not in t

    # Quien rifa: un acta por premio, y sin decir cuál no se adivina.
    mia, suyo = f"/rifador/rifas/{c.rifa}", c.esc.rifador.h
    falla(cliente, f"{mia}/acta-entrega.pdf", 422, "PREMIO_REQUERIDO", suyo)
    actas = [
        f for f in cliente.get(f"{mia}/documentos", headers=suyo).json()["documentos"] if "acta-entrega" in f["ruta"]
    ]
    assert len(actas) == 3 and sum(f["disponible"] for f in actas) == 1
    for f in actas:
        todo_lo_disponible(cliente, {"uno": f}, suyo)

    # La ficha de fiscalización: una fila por premio, y solo la registrada se puede bajar.
    ficha = cliente.get(f"/fiscalizacion/rifas/{c.rifa}", headers=fiscal).json()
    actas = [x for x in ficha["comprobantes"] if x["tipo"] == "acta_entrega"]
    assert len(actas) == 3 and sum(x["disponible"] for x in actas) == 1
    baja(cliente, next(x["referencia"] for x in actas if x["disponible"]), fiscal)

    leer(textos)
    baja(cliente, f"/rifas/{c.rifa}/reglamento.pdf")
    t = leer(textos)
    assert all(p["nombre"] in t for p in (NEVERA, TELEVISOR, CELULAR))
    baja(cliente, f"/admin/rifas/{c.rifa}/solicitud-autorizacion.pdf", c.esc.eq.andrea.h)
    t = leer(textos)
    assert all(p["nombre"] in t for p in (NEVERA, TELEVISOR, CELULAR)) and "premio 3" in t
    _, otro = crear_rifador(db, "Otra Empresa S.A.S.")
    falla(cliente, f"/rifador/rifas/{c.rifa}/documentos", 404, "RIFA_NO_ENCONTRADA", cabeceras(otro))
