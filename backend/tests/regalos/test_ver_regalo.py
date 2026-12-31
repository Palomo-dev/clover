"""Quién queda por fuera, qué trae `te_salio`, quién abre cada archivo y la información que se agrega."""

import uuid

import pytest
from sqlalchemy import select, update

from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.regalos.direcciones import comparable
from app.modulos.regalos.modelos import Participante
from app.modulos.rifadores.modelos import CuentaBancaria
from tests import fabricas as f
from tests.regalos import ayudas as a
from tests.test_archivos import JPG, PDF, _subir, almacen_temporal  # noqa: F401

CASA = "Calle 10 # 5-20, apto 301"


@pytest.mark.parametrize(
    ("una", "otra", "igual"),
    [
        (CASA, "CL 10 No. 05 – 20 Apartamento 301", True),
        (CASA, "cll 10 n° 5 20 ap 301, Medellín, Antioquia", True),
        ("Carrera 7A # 45-10", "Kra. 7 a no 45 - 10", True),
        ("Avenida Siempre Viva 742 torre 2", "AV SIEMPRE VIVA 742 TO 2", True),
        (CASA, "Calle 10 # 5-20, apto 302", False),
        (CASA, "Carrera 10 # 5-20, apto 301", False),
        (CASA, "Calle 10 # 5-20", False),
        ("Calle 10 sur # 5-20", "Calle 10 # 5-20", False),
        ("Vereda La Palma", "vereda la palma", None),  # no alcanza para saber
        ("Finca El Roble 1", "finca el roble 1", None),
        ("", None, None),
    ],
)
def test_direcciones_escritas_de_varias_formas(una, otra, igual) -> None:
    x, y = (comparable(d, "Antioquia", "Medellín") for d in (una, otra))
    assert (x, y) == (None, None) if igual is None else (x == y) is igual and x


def _vive(db, u, **cambios) -> None:  # type: ignore[no-untyped-def]
    """La dirección de su registro; `crear_usuario` ya registra a quien compra."""
    if (datos := db.get(DatosJugador, u.id)) is None:
        f.registrar_jugador(db, u, **cambios)
        return
    for campo, valor in cambios.items():
        setattr(datos, campo, valor)
    db.commit()


@pytest.mark.parametrize("caso", ["rifador", "equipo", "cuenta", "direccion"])
def test_quien_tiene_que_ver_con_el_rifador_no_participa(cliente, db, caso) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db, compradores=3)
    _vive(db, esc.rifador.u, direccion=CASA)
    vecino, ajeno = esc.gente[0].u, esc.gente[1].u
    _vive(db, vecino, direccion="Calle 10 # 5-20, apto 302")
    _vive(db, ajeno, direccion=CASA, municipio="11001")  # la misma, pero en otra ciudad
    # Quien comparte la cuenta también rifa: es la única forma de tener una cuenta bancaria registrada.
    otra, _ = f.crear_rifador(db, con_cuenta=False) if caso == "cuenta" else f.crear_usuario(db)
    fuera, motivo = {
        "rifador": (esc.rifador.u, "rifador_y_equipo"),
        "equipo": (esc.eq.camila.u, "rifador_y_equipo"),
        "cuenta": (otra, "misma_cuenta"),
        "direccion": (otra, "misma_direccion"),
    }[caso]
    if caso == "cuenta":
        db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == esc.rifador.u.id)).huella_numero = "h" * 64
        db.add(
            CuentaBancaria(
                rifador_id=otra.id,
                banco="Banco Ejemplo",
                tipo="ahorros",
                ultimos4="4321",
                boveda_ref="BOV-SIM-OTRA",
                titular="Otra Persona",
                certificacion_ref="c.pdf",
                confirmada=False,
                huella_numero="h" * 64,
            )
        )
    if caso == "direccion":
        _vive(db, otra, direccion="cl 10 no 5 20 apartamento 301 Medellín")
    f.vender(db, esc.rifa, [700], fuera)
    r = a.elegido(cliente, db, esc, cantidad=3)
    assert set(db.scalars(select(Participante.usuario_id))) == {p.u.id for p in esc.gente}
    # Queda en la bitácora cuántas personas y por qué, sin decir quiénes ni qué dirección.
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "regalo.cerrado"))
    assert evento.datos["por_fuera"] == {
        **dict.fromkeys(("rifador_y_equipo", "misma_persona", "misma_cuenta", "misma_direccion"), 0),
        motivo: 1,
    }
    publico = cliente.get(f"/regalos/{r['codigo']}/prueba").text
    for texto in (str(evento.datos), publico, str(r)):
        assert str(fuera.id) not in texto and "5-20" not in texto and "apartamento" not in texto


def test_te_salio_trae_plazos_imagen_y_si_lo_ve_clover(cliente, db, almacen_temporal) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    codigo, gid = r["codigo"], r["ganadores"][0]["id"]
    persona = esc.persona(a.quien(db, gid).usuario_id)
    mio = lambda: a.bien(cliente.get(f"/regalos/{codigo}", headers=persona.h))["te_salio"]  # noqa: E731
    assert mio()["alias"] == a.ver(cliente, esc, codigo)["ganadores"][0]["alias"]
    v = mio()
    assert v["ganador_id"] == gid and v["plazos"]["dejar_datos"] and v["lo_ve_clover"] is None
    assert v["plazos"]["entrega"] is None and v["prueba"] is None and v["informacion_quedan"] == 0
    a.con_datos(cliente, db, esc, r)
    assert mio()["plazos"]["entrega"]
    ref = _subir(cliente, esc.rifador.t, JPG, "prueba_regalo", "bono.jpg").json()["referencia"]
    a.bien(a.subir(cliente, esc, codigo, gid, ref), 201)
    v = mio()
    foto = v["prueba"]["archivo"]
    assert foto["es_imagen"] and foto["tipo_contenido"] == "image/jpeg" and v["plazos"]["confirmar"]
    assert cliente.get(foto["url"], headers=persona.h).content == JPG
    a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json={"motivo": "llego_menos"}))
    v = mio()
    assert v["plazos"]["arreglo"] and v["acciones"]["agregar_informacion"] and v["informacion_quedan"] == 3
    a.pasar(db, days=2, hours=1)
    assert set(mio()["lo_ve_clover"]) == {"desde", "responde_antes_de"} and all(mio()["lo_ve_clover"].values())


def test_quien_abre_la_foto_y_quien_la_prueba(cliente, db, almacen_temporal) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db, compradores=3)
    foto = _subir(cliente, esc.rifador.t, JPG, "foto_regalo", "foto de Marta.jpg").json()["referencia"]
    suelta = _subir(cliente, esc.rifador.t, JPG, "foto_regalo", "otra.jpg").json()["referencia"]
    factura = _subir(cliente, esc.rifador.t, PDF, "evidencia").json()["referencia"]
    r = a.elegido(cliente, db, esc, cantidad=1, foto_ref=foto)
    codigo, gid = r["codigo"], r["ganadores"][0]["id"]
    _, gana = a.con_datos(cliente, db, esc, r)
    pierde = next(p for p in esc.gente if p.u.id != gana.u.id)
    otro_rifador = a.Persona(*f.crear_rifador(db))
    otra_rifa = f.crear_rifa(db, otro_rifador.u, estado="en_venta")
    tercero = a.Persona(*f.crear_usuario(db))
    f.vender(db, otra_rifa, [1], tercero.u)

    abre = lambda ref, p: cliente.get(f"/archivos/{ref}/contenido", headers=p.h).status_code  # noqa: E731
    assert [abre(foto, p) for p in (gana, pierde, esc.rifador, tercero, otro_rifador)] == [200, 200, 200, 404, 404]
    assert cliente.get(f"/archivos/{foto}/contenido").status_code == 401
    # Solo la imagen: la ficha del archivo trae el nombre con que se subió. Y nada más del rifador.
    assert cliente.get(f"/archivos/{foto}", headers=gana.h).status_code == 404
    assert [abre(ref, gana) for ref in (suelta, factura)] == [404, 404]

    ref = _subir(cliente, esc.rifador.t, JPG, "prueba_regalo", "pago.jpg").json()["referencia"]
    a.bien(a.subir(cliente, esc, codigo, gid, ref), 201)
    url = f"/regalos/{codigo}/ganadores/{gid}/archivo"
    ven = [cliente.get(url, headers=p.h).status_code for p in (gana, esc.rifador, pierde, tercero, otro_rifador)]
    assert ven == [200, 200, 404, 404, 404]
    assert [abre(ref, p) for p in (esc.eq.andrea, esc.rifador, pierde, tercero)] == [200, 200, 404, 404]


def test_agregar_informacion_a_un_regalo_en_revision(cliente, db, almacen_temporal) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    codigo = r["codigo"]
    gid, persona = a.con_datos(cliente, db, esc, r)
    url = f"/regalos/{codigo}/informacion"
    mandar = lambda p=persona, **c: cliente.post(url, headers=p.h, json=c)  # noqa: E731
    a.error(mandar(texto="Hola"), 409, "REGALO_SIN_RECLAMO")
    a.bien(a.subir(cliente, esc, codigo, gid), 201)
    dice = {"motivo": "llego_menos", "detalle": "Llegó la mitad."}
    for _ in range(2):
        v = a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json=dice))["te_salio"]
        assert v["informacion_quedan"] == 3
    a.error(mandar(texto="  "), 422, "INFORMACION_REQUERIDA")
    ajeno = next(p for p in esc.gente if p.u.id != persona.u.id)
    assert mandar(ajeno, texto="Yo también").status_code in (403, 404, 409)
    ref = _subir(cliente, persona.t, JPG, "reclamo_regalo", "chat.jpg").json()["referencia"]
    for _ in range(2):  # doble toque: cuenta una vez
        v = a.bien(mandar(texto="Aquí está el chat.", archivo_ref=ref))["te_salio"]
    assert v["informacion_quedan"] == 2 and [i["texto"] for i in v["reclamo"]["informacion"]] == ["Aquí está el chat."]
    # Repetir «no me llegó» con algo nuevo también lo agrega, en vez de un 409.
    v = a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json={**dice, "detalle": "Y sin sello."}))
    assert v["te_salio"]["informacion_quedan"] == 1 and v["te_salio"]["reclamo"]["detalle"] == "Llegó la mitad."
    a.pasar(db, days=2, hours=1)  # ya lo tiene una persona de Clover: todavía puede agregar
    a.bien(mandar(texto="Última."))
    assert a.error(mandar(texto="Otra más."), 409, "INFORMACION_LIMITE")["detalles"] == {"maximo": 3}

    panel = a.bien(cliente.get(f"/admin/regalos/{codigo}", headers=esc.eq.andrea.h))["ganadores"][0]["reclamo"]
    assert [i["texto"] for i in panel["informacion"]] == ["Aquí está el chat.", "Y sin sello.", "Última."]
    archivo = f"/regalos/{codigo}/ganadores/{gid}/archivo?que=reclamo&informacion={panel['informacion'][0]['id']}"
    assert cliente.get(archivo, headers=esc.rifador.h).content == JPG
    assert cliente.get(archivo, headers=ajeno.h).status_code == 404
    malo = archivo.replace(panel["informacion"][0]["id"], str(uuid.uuid4()))
    assert cliente.get(malo, headers=persona.h).status_code == 404
    acciones = list(db.scalars(select(EventoAuditoria.accion).where(EventoAuditoria.accion.like("%informacion%"))))
    assert acciones == ["regalo.informacion_agregada"] * 3
    # Ya es prueba del caso: no se puede borrar.
    assert cliente.delete(f"/archivos/{ref}", headers=persona.h).status_code == 409
    assert db.scalar(select(Archivo.eliminado_en).where(Archivo.referencia == ref)) is None


def test_despues_del_sorteo_el_regalo_se_sigue_viendo_y_recibiendo(cliente, db, almacen_temporal) -> None:  # type: ignore[no-untyped-def]  # noqa: F811
    """El boleto deja de estar «vigente» al sortear: el regalo que ya le salió no se le puede perder."""
    from app.modulos.sorteos.servicio import resolver_boletos

    esc = a.escenario(db, compradores=3)
    foto = _subir(cliente, esc.rifador.t, JPG, "foto_regalo", "bono.jpg").json()["referencia"]
    r = a.elegido(cliente, db, esc, cantidad=2, foto_ref=foto)
    codigo = r["codigo"]
    gana = esc.persona(a.quien(db, r["ganadores"][0]["id"]).usuario_id)
    boleto = db.scalar(select(Boleto).where(Boleto.titular_id == gana.u.id))
    resolver_boletos(db, esc.rifa.id, boleto.id)  # uno ganó también la rifa; los demás, no
    db.commit()
    for i in range(2):
        gid, persona = a.con_datos(cliente, db, esc, r, i)
        assert [x["codigo"] for x in a.bien(cliente.get("/regalos", headers=persona.h))["regalos"]] == [codigo]
        assert [
            x["codigo"] for x in a.bien(cliente.get(f"/rifas/{esc.rifa.codigo}/regalos", headers=persona.h))["regalos"]
        ]
        assert cliente.get(f"/archivos/{foto}/contenido", headers=persona.h).status_code == 200
        a.bien(a.subir(cliente, esc, codigo, gid, f"prueba-{i}.jpg"), 201)
        a.bien(cliente.post(f"/regalos/{codigo}/confirmacion", headers=persona.h, json={}))
    assert a.ver(cliente, esc, codigo)["estado"] == "cumplido"


def test_si_la_rifa_se_cancela_quien_salio_lo_sigue_viendo_y_los_demas_no(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db, compradores=3)
    r = a.elegido(cliente, db, esc, cantidad=1)
    gana = esc.persona(a.quien(db, r["ganadores"][0]["id"]).usuario_id)
    db.execute(update(Boleto).where(Boleto.rifa_id == esc.rifa.id).values(estado="anulado"))
    db.commit()
    a.con_datos(cliente, db, esc, r)
    for p in esc.gente:
        suyos = a.bien(cliente.get("/regalos", headers=p.h))["regalos"]
        assert len(suyos) == (1 if p.u.id == gana.u.id else 0)
        una = cliente.get(f"/regalos/{r['codigo']}", headers=p.h)
        assert una.status_code == (200 if p.u.id == gana.u.id else 404)


def test_a_quien_no_tiene_alias_no_se_le_ve_el_nombre(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db, compradores=3)
    db.execute(update(Usuario).where(Usuario.id == esc.gente[0].u.id).values(alias=None))
    db.commit()
    r = a.elegido(cliente, db, esc, cantidad=3)
    publico = cliente.get(f"/regalos/{r['codigo']}/prueba").text
    assert "Persona0" not in str(r) and "Persona0" not in publico
    assert sorted(g["alias"] for g in r["ganadores"])[0] == "Comprador 0000"
