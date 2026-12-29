"""Los avisos de los regalos en el recorrido real: a quien le salió, a quien lo entrega y a quien pidió saberlo."""

import re
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.avisos.modelos import Aviso
from app.modulos.avisos.tipos import TIPOS
from tests.avisos.ayudas import PROHIBIDAS, a_las, avisos, buzon, centro, mover, telefono, titulos
from tests.regalos import ayudas as a


@pytest.fixture(autouse=True)
def _textos_de_todos(db):  # type: ignore[no-untyped-def]
    """En cada recorrido: nada prohibido, nada de vender y a quien rifa solo le sale el alias."""
    yield
    db.expire_all()
    for x in db.scalars(select(Aviso).where(Aviso.tipo.like("regalo%"))):
        texto = f"{x.titulo} {x.detalle}"
        assert not PROHIBIDAS.search(texto), texto
        assert not re.search(r"compra|participa y|Pruebas|laura@|None", texto), texto
        assert len(x.titulo) <= 80, x.titulo


def _uno(db, u, tipo: str, parte: str) -> Aviso:  # type: ignore[no-untyped-def]
    de = [x for x in avisos(db, u, tipo) if parte in x.titulo]
    assert len(de) == 1, titulos(db, u)
    return de[0]


def test_del_te_salio_al_cierre_avisa_una_vez_a_cada_parte(cliente, db) -> None:  # type: ignore[no-untyped-def]
    a_las(9)
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    codigo, g = r["codigo"], r["ganadores"][0]
    u = esc.persona(a.quien(db, g["id"]).usuario_id).u
    salio = _uno(db, u, "regalo_ganado", "Te salió un regalo: 1 bono de $ 100.000")
    assert "Deja tus datos" in salio.detalle and salio.enlace["ruta"] == f"/perfil/regalos/{codigo}/datos"
    ya = _uno(db, esc.rifador.u, "regalo_rifador", "Ya se eligió")
    assert g["alias"] in ya.detalle and ya.enlace["ruta"] == f"/rifas/{esc.rifa.codigo}/regalos/{codigo}"
    # A quienes no les salió, nada: un regalo no se anuncia.
    assert not [x for p in esc.gente if p.u.id != u.id for x in avisos(db, p.u) if x.tipo.startswith("regalo")]
    a.pasar(db, days=2)
    a.pasar(db, minutes=5)
    assert len(avisos(db, u, "regalo_plazo")) == 1

    gid, persona = a.con_datos(cliente, db, esc, r)
    entregar = _uno(db, esc.rifador.u, "regalo_plazo_rifador", f"Entrégale el regalo a {g['alias']}")
    assert "subir la prueba" in entregar.detalle
    a.bien(a.subir(cliente, esc, codigo, gid), 201)
    assert "Confírmalo" in _uno(db, u, "regalo", "Ya te enviaron tu regalo").detalle
    a.pasar(db, days=6)
    a.pasar(db, minutes=5)
    _uno(db, u, "regalo_plazo", "Falta que nos digas si te llegó")
    a.pasar(db, days=2)
    _uno(db, u, "regalo", "Dimos tu regalo por recibido")
    todos = centro(cliente, persona.t)["items"]
    assert len({x["titulo"] for x in todos}) == len(todos)
    suyos = centro(cliente, esc.rifador.t, "rifadores")["items"]
    assert {x["tipo"] for x in suyos if x["tipo"].startswith("regalo")} == {"regalo_rifador", "regalo_plazo_rifador"}


def test_correo_solo_para_lo_que_hace_perder_algo_y_de_noche_espera(cliente, db) -> None:  # type: ignore[no-untyped-def]
    assert {t for t, x in TIPOS.items() if t.startswith("regalo") and x.correo != "no"} == {
        "regalo_ganado",
        "regalo_plazo",
        "regalo_plazo_rifador",
    }
    assert not any(x.urgente for t, x in TIPOS.items() if t.startswith("regalo"))
    a_las(22)
    esc = a.escenario(db)
    for p in esc.gente:
        telefono(db, p.u)
    r = a.elegido(cliente, db, esc, cantidad=1)
    u = esc.persona(a.quien(db, r["ganadores"][0]["id"]).usuario_id).u
    mover(db)
    assert avisos(db, u, "regalo_ganado") and not buzon(db, "push", f"tel-{u.id}")
    a_las(8)
    mover(db)
    assert [m.asunto for m in buzon(db, "push", f"tel-{u.id}")] == ["Te salió un regalo: 1 bono de $ 100.000"]


def test_plazos_del_rifador_reclamo_y_lo_que_resuelve_clover(cliente, db) -> None:  # type: ignore[no-untyped-def]
    a_las(9)
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    codigo, rifador = r["codigo"], esc.rifador.u
    gid, persona = a.con_datos(cliente, db, esc, r)
    alias = r["ganadores"][0]["alias"]
    a.pasar(db, days=2, hours=16)
    a.pasar(db, minutes=5)
    _uno(db, rifador, "regalo_plazo_rifador", "Se acaba el plazo para entregarle")
    a.pasar(db, days=1)
    _uno(db, rifador, "regalo_plazo_rifador", f"No le has entregado el regalo a {alias}")
    a.bien(a.subir(cliente, esc, codigo, gid), 201)

    dice = {"motivo": "llego_menos", "detalle": "Llegó la mitad."}
    for _ in range(2):  # doble toque
        a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json=dice))
    x = _uno(db, rifador, "regalo_plazo_rifador", f"{alias} dice que no le llegó bien")
    assert "para arreglarlo" in x.detalle and "la mitad" not in x.detalle
    a.pasar(db, days=2, hours=1)
    a.pasar(db, minutes=5)
    assert "Te contestamos" in _uno(db, persona.u, "regalo", "Una persona de Clover está viendo").detalle

    url = f"/admin/regalos/{codigo}/ganadores/{gid}"
    otra = {"respuesta": "entregar_otra_vez", "explicacion": "El bono llegó incompleto"}
    a.bien(cliente.post(f"{url}/resolucion", headers=esc.eq.andrea.h, json=otra))
    assert "incompleto." in _uno(db, persona.u, "regalo", "te deben entregar el regalo otra vez").detalle
    _uno(db, rifador, "regalo_plazo_rifador", f"Entrégale otra vez el regalo a {alias}")
    a.bien(a.subir(cliente, esc, codigo, gid, "dos.jpg"), 201)
    _uno(db, persona.u, "regalo", "Te enviaron tu regalo otra vez")
    a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json=dice))
    assert "segunda vez" in avisos(db, rifador, "regalo_plazo_rifador")[-1].detalle
    si = {"respuesta": "si_se_entrego", "explicacion": "El comprobante está completo."}
    a.bien(cliente.post(f"{url}/resolucion", headers=esc.eq.andrea.h, json=si))
    _uno(db, persona.u, "regalo", "Clover lo revisó: el regalo sí se entregó")
    _uno(db, rifador, "regalo_rifador", "Clover cerró el regalo")


def test_prueba_rechazada_y_mensaje_del_equipo_llegan_al_rifador(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.regalos.lector import Lectura, simulado

    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    gid, _ = a.con_datos(cliente, db, esc, r)
    simulado.fijar("corta.jpg", Lectura(9_500, 10_000, reloj.ahora()))
    a.bien(a.subir(cliente, esc, r["codigo"], gid, "corta.jpg"), 201)
    url = f"/admin/regalos/{r['codigo']}/ganadores/{gid}/prueba/pedido"
    a.bien(cliente.post(url, headers=esc.eq.andrea.h, json={"mensaje": "El valor no coincide."}))
    x = _uno(db, esc.rifador.u, "regalo_plazo_rifador", "Sube otra prueba")
    assert x.detalle.startswith("El valor no coincide. Tienes hasta")
    assert not titulos(db, esc.rifador.u, "regalo_rifador")[1:]  # el mismo hecho no se avisa dos veces


def test_se_vence_y_le_toca_a_otra_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    viejo = esc.persona(a.quien(db, r["ganadores"][0]["id"]).usuario_id).u
    for dias in (2, 3, 3):
        a.pasar(db, days=dias)
    _uno(db, viejo, "regalo", "Se venció el plazo de tu regalo")
    assert len(avisos(db, viejo, "regalo_plazo")) == 2
    nuevo = a.ver(cliente, esc, r["codigo"])["ganadores"][1]
    u = esc.persona(a.quien(db, nuevo["id"]).usuario_id).u
    _uno(db, u, "regalo_ganado", "Te salió un regalo")
    _uno(db, esc.rifador.u, "regalo_rifador", f"Ahora tu regalo es para {nuevo['alias']}")


def test_avisame_cuando_elijan(cliente, db) -> None:  # type: ignore[no-untyped-def]
    a_las(9)
    esc = a.escenario(db, compradores=4)
    codigo = a.bien(a.programar(cliente, esc, cantidad=1), 201)["codigo"]
    url = f"/regalos/{codigo}/aviso"
    ver = lambda p: a.bien(cliente.get(f"/regalos/{codigo}", headers=p.h))["avisame"]  # noqa: E731
    assert ver(esc.gente[0]) == {"pedido": False, "disponible": True}
    for p in (*esc.gente, esc.gente[0]):
        assert a.bien(cliente.put(url, headers=p.h))["avisame"]["pedido"] is True
    for _ in range(2):
        assert a.bien(cliente.delete(url, headers=esc.gente[1].h))["avisame"]["pedido"] is False
    ajeno = a.f.crear_usuario(db)[1]
    assert cliente.put(url, headers=a.f.cabeceras(ajeno)).status_code == 404
    assert cliente.put(url).status_code == 401
    a.f.vender(db, esc.rifa, [900], esc.eq.camila.u)  # es del equipo: no participa
    a.error(cliente.put(url, headers=esc.eq.camila.h), 409, "REGALO_NO_PARTICIPAS")

    a.pasar(db, days=1)
    a.pasar(db, segundos=100)
    mover(db)
    mover(db)
    salio = a.quien(db, a.ver(cliente, esc, codigo)["ganadores"][0]["id"]).usuario_id
    for p in esc.gente:
        ya = [t for t in titulos(db, p.u) if t.startswith("Ya eligieron")]
        assert len(ya) == int(p is not esc.gente[1] and p.u.id != salio), p.u.nombres
    a.error(cliente.put(url, headers=esc.gente[1].h), 409, "REGALO_AVISO_TARDE")
    assert ver(esc.gente[1])["disponible"] is False


@pytest.mark.parametrize("quien", ["rifador", "clover"])
def test_si_se_cancela_lo_sabe_quien_lo_esperaba(cliente, db, quien) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.regalos import servicio

    esc = a.escenario(db, compradores=3)
    codigo = a.bien(a.programar(cliente, esc, cantidad=1), 201)["codigo"]
    a.bien(cliente.put(f"/regalos/{codigo}/aviso", headers=esc.gente[0].h))
    r = servicio.por_codigo(db, codigo)
    actor = esc.rifador.u if quien == "rifador" else esc.eq.andrea.u
    servicio.cancelar(db, r, "Se agotaron los bonos.", actor, quien)
    db.commit()
    mover(db)
    assert [t for t in titulos(db, esc.gente[0].u) if "canceló" in t] == ["Se canceló el regalo: Regalo del viernes"]
    assert not titulos(db, esc.gente[1].u, "regalo")
    assert len(titulos(db, esc.rifador.u, "regalo_rifador")) == int(quien == "clover")


def test_avisos_del_plazo_no_salen_si_el_plazo_es_mas_corto(db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.regalos.entrega import _toca_recordar

    ahora, un_dia = reloj.ahora(), timedelta(days=1)
    clave = "regalo_aviso_entrega_dias_antes"
    assert _toca_recordar(db, ahora + un_dia / 2, ahora - 2 * un_dia, None, clave)
    assert not _toca_recordar(db, ahora + un_dia / 2, ahora, None, clave)
    assert not _toca_recordar(db, ahora + un_dia / 2, ahora - 2 * un_dia, ahora + un_dia / 2, clave)
    assert not _toca_recordar(db, ahora + 2 * un_dia, ahora - 2 * un_dia, None, clave)
