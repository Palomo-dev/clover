"""Programar y elegir: reglas de la ronda, una oportunidad por persona, y la prueba que cualquiera repite."""

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app.core import reloj
from app.core.db import nueva_sesion
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo.modelos import Parametro
from app.modulos.regalos import azar, servicio
from app.modulos.regalos.modelos import Ganador, Participante, Ronda
from app.modulos.transparencia import adaptadores
from tests import fabricas as f
from tests.regalos import ayudas as a


def test_de_programar_a_elegir_con_prueba_publica(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    antes = a.bien(cliente.get(esc.url, headers=esc.rifador.h))
    assert (antes["participan"], antes["rondas_usadas"], antes["puede_crear"]) == (6, 0, True)
    r = a.bien(a.programar(cliente, esc), 201)
    numero = int(esc.rifa.codigo.removeprefix("RF-"))
    assert r["codigo"] == f"RG-{numero:04d}-1" and r["que"] == "2 bonos de $ 100.000" and r["participan"] == 6
    codigo = r["codigo"]
    a.error(cliente.get(f"/regalos/{codigo}/prueba"), 409, "REGALO_SIN_ELEGIR")

    cuando = db.scalar(select(Ronda.elegir_en))
    f.ir_a(cuando - timedelta(minutes=2))
    assert servicio.trabajo_elegir(db) == 0
    f.ir_a(cuando - timedelta(seconds=59))  # un minuto antes: se cierra la lista, todavía sin número
    servicio.trabajo_elegir(db)
    p = a.bien(cliente.get(f"/regalos/{codigo}/prueba"))
    assert p["estado"] == "cerrado" and p["participantes"] == 6 and p["numero_aleatorio"] is None
    huella = p["huella_lista"]
    f.vender(db, esc.rifa, [900], f.crear_usuario(db)[0])  # llegó tarde: no entra
    f.ir_a(cuando)
    servicio.trabajo_elegir(db)
    a.pasar(db, segundos=100)

    p = a.bien(cliente.get(f"/regalos/{codigo}/prueba"))
    assert p["estado"] == "entregando" and p["participantes"] == 6 and p["huella_lista"] == huella
    assert p["comprobacion"] == {
        "lista_intacta": True,
        "numero_valido": True,
        "da_lo_mismo": True,
        "puestos": [g["puesto"] for g in p["ganadores"]],
    }
    # Cualquiera repite la cuenta con lo publicado y nada más.
    lista = cliente.get(f"/regalos/{codigo}/lista.json").content
    assert hashlib.sha256(lista).hexdigest() == huella and len(json.loads(lista)["claves"]) == 6
    puestos = []
    i = 0
    while len(puestos) < 2:
        texto = f"clover-regalos-1.0|{huella}|{p['numero_aleatorio']}|{i}"
        puesto = int(hashlib.sha256(texto.encode()).hexdigest(), 16) % 6 + 1
        i += 1
        if puesto not in puestos:
            puestos.append(puesto)
    assert puestos == [g["puesto"] for g in p["ganadores"]]
    # Ni la lista ni la página pública dicen quién es nadie.
    publico = lista.decode() + json.dumps(p)
    assert not any(str(x.u.id) in publico or str(x.u.correo) in publico for x in esc.gente)
    assert db.scalar(select(func.count()).select_from(Ganador)) == 2


def test_una_oportunidad_por_persona_y_quienes_quedan_por_fuera(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db, compradores=3)
    f.vender(db, esc.rifa, [500], esc.rifador.u)
    f.vender(db, esc.rifa, [501], esc.eq.camila.u)
    doble, _ = f.crear_usuario(db, nombres="Otra", apellidos="Cuenta")
    doble.tipo_documento, doble.numero_documento = "ce", esc.rifador.u.numero_documento
    f.vender(db, esc.rifa, [502], doble)
    v = a.bien(cliente.get(esc.url, headers=esc.rifador.h))
    assert v["participan"] == 3
    assert v["por_fuera"]["rifador_y_equipo"] == 2 and v["por_fuera"]["misma_persona"] == 1
    a.elegido(cliente, db, esc, cantidad=3)
    dentro = set(db.scalars(select(Participante.usuario_id)))
    assert dentro == {p.u.id for p in esc.gente}


@pytest.mark.parametrize(
    ("cambios", "estado", "codigo"),
    [
        ({"valor": 9_999}, 422, "REGALO_VALOR_MINIMO"),
        ({"cantidad": 21}, 422, "REGALO_CANTIDAD"),
        ({"cantidad": 7}, 422, "REGALO_CANTIDAD"),  # participan 6
        ({"descripcion": ""}, 422, "REGALO_DESCRIPCION"),
        ({"acepta": False}, 422, "COMPROMISO_REQUERIDO"),
        ({"elegir_en": None}, 422, "REGALO_FECHA"),
        ({"elegir_en": "2020-01-01T10:00:00-05:00"}, 422, "REGALO_FECHA"),
        ({"elegir_en": "2099-01-01T10:00:00-05:00"}, 422, "REGALO_FECHA"),  # después del cierre de ventas
    ],
)
def test_lo_que_no_se_puede(cliente, db, cambios, estado, codigo) -> None:  # type: ignore[no-untyped-def]
    a.error(a.programar(cliente, a.escenario(db), **cambios), estado, codigo)
    assert db.scalar(select(func.count()).select_from(Ronda)) == 0


def test_cinco_rondas_por_rifa_y_las_canceladas_no_cuentan(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigos = [a.bien(a.programar(cliente, esc), 201)["codigo"] for _ in range(5)]
    a.error(a.programar(cliente, esc), 409, "REGALOS_LIMITE")
    url = f"/rifador/regalos/{codigos[0]}/cancelacion"
    assert a.bien(cliente.post(url, headers=esc.rifador.h))["estado"] == "cancelado"
    assert a.bien(a.programar(cliente, esc), 201)["codigo"].endswith("-6")


def test_dos_envios_a_la_vez_no_pasan_del_limite_ni_se_repiten(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    for _ in range(4):
        a.bien(a.programar(cliente, esc), 201)
    with ThreadPoolExecutor(4) as hilos:
        salidas = list(hilos.map(lambda _: a.programar(cliente, esc).status_code, range(4)))
    assert sorted(salidas) == [201, 409, 409, 409]
    otra = a.escenario(db)
    with ThreadPoolExecutor(3) as hilos:
        iguales = list(hilos.map(lambda _: a.programar(cliente, otra, clave_cliente="intento-1").json(), range(3)))
    assert len({x["codigo"] for x in iguales}) == 1


def test_cambiar_fecha_y_elegir_ahora(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc), 201)["codigo"]
    url = f"/rifador/regalos/{codigo}"
    nueva = (reloj.ahora() + timedelta(days=2)).isoformat()
    a.bien(cliente.put(f"{url}/fecha", headers=esc.rifador.h, json={"elegir_en": nueva}))
    ajeno = a.Persona(*f.crear_rifador(db))
    a.error(cliente.post(f"{url}/eleccion", headers=ajeno.h), 404, "REGALO_NO_ENCONTRADO")
    assert a.bien(cliente.post(f"{url}/eleccion", headers=esc.rifador.h))["estado"] == "solicitado"
    for accion in ("eleccion", "cancelacion"):  # la lista ya se cerró
        a.error(cliente.post(f"{url}/{accion}", headers=esc.rifador.h), 409, "REGALO_YA_CERRO")
    a.pasar(db, segundos=100)
    assert a.ver(cliente, esc, codigo)["estado"] == "entregando"


def test_varios_procesos_eligen_una_sola_vez(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    a.bien(a.programar(cliente, esc, ahora_mismo=True), 201)
    f.ir_a(reloj.ahora() + timedelta(minutes=3))

    def correr(_: int) -> int:
        with nueva_sesion() as otra:
            return servicio.trabajo_elegir(otra)

    with ThreadPoolExecutor(4) as hilos:
        list(hilos.map(correr, range(4)))
    assert db.scalar(select(func.count()).select_from(Ganador)) == 2


def test_si_el_numero_no_llega_se_pide_el_mismo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    adaptadores.generador().silenciar_proxima()
    codigo = a.bien(a.programar(cliente, esc, ahora_mismo=True), 201)["codigo"]
    antes = db.scalar(select(Ronda.solicitud_ref))
    a.pasar(db, minutes=5)
    assert a.ver(cliente, esc, codigo)["estado"] == "solicitado"
    a.pasar(db, minutes=6)  # a los 10 minutos se reenvía
    a.pasar(db, minutes=2)
    assert a.ver(cliente, esc, codigo)["estado"] == "entregando"
    assert db.scalar(select(Ronda.solicitud_ref)) == antes


def test_la_comprobacion_descubre_una_lista_tocada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigo = a.elegido(cliente, db, esc)["codigo"]
    db.execute(update(Participante).where(Participante.puesto == 1).values(clave="0" * 24))
    db.commit()
    c = a.bien(cliente.get(f"/admin/regalos/{codigo}/comprobacion", headers=esc.eq.andrea.h))["comprobacion"]
    assert c["lista_intacta"] is False and c["da_lo_mismo"] is False


def test_si_la_rifa_se_cancela_no_se_elige(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc), 201)["codigo"]
    datos = {"rifa_id": str(esc.rifa.id), "hacia": "cancelada"}
    servicio.al_cambiar_rifa(db, datos)
    db.commit()
    a.pasar(db, days=2)
    assert a.ver(cliente, esc, codigo)["estado"] == "cancelado"
    assert db.scalar(select(func.count()).select_from(Participante)) == 0


def test_sin_compradores_o_sin_ventas_no_hay_regalo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db, compradores=0)
    a.error(a.programar(cliente, esc, cantidad=1), 409, "REGALO_SIN_COMPRADORES")
    db.execute(update(Boleto).values(estado="anulado"))
    f.ir_a(esc.rifa.cierre_ventas_en)
    a.error(a.programar(cliente, esc, cantidad=1), 409, "RIFA_NO_EN_VENTA")


def test_solo_lo_ve_quien_compro_y_nadie_mas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc), 201)["codigo"]
    v = a.bien(cliente.get(f"/regalos/{codigo}", headers=esc.gente[0].h))
    assert v["participas"] is True and v["participan"] == 6 and "total" not in v
    assert len(a.bien(cliente.get("/regalos", headers=esc.gente[0].h))["regalos"]) == 1
    _, extrano = f.crear_usuario(db)
    a.error(cliente.get(f"/regalos/{codigo}", headers=f.cabeceras(extrano)), 404, "REGALO_NO_ENCONTRADO")
    ruta = f"/rifas/{esc.rifa.codigo}/regalos"
    assert a.bien(cliente.get(ruta, headers=f.cabeceras(extrano)))["regalos"] == []


def test_el_dinero_se_apaga_desde_el_panel(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    db.get(Parametro, "regalos_dinero_activo").valor = False
    db.commit()
    a.error(a.programar(cliente, esc, tipo="dinero"), 409, "REGALO_DINERO_APAGADO")
    tipos = {t["tipo"]: t for t in a.bien(cliente.get(esc.url, headers=esc.rifador.h))["tipos"]}
    assert tipos["dinero"]["disponible"] is False and tipos["dinero"]["nota"]


def test_regalar_dinero(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    tipos = {t["tipo"]: t for t in a.bien(cliente.get(esc.url, headers=esc.rifador.h))["tipos"]}
    assert tipos["dinero"] == {"tipo": "dinero", "disponible": True, "nota": None}
    r = a.elegido(cliente, db, esc, tipo="dinero", descripcion=None)
    url = f"/regalos/{r['codigo']}/datos"
    persona = esc.persona(a.quien(db, r["ganadores"][0]["id"]).usuario_id)
    nequi = {"autoriza": True, "medio": "nequi", "titular": "Persona Pruebas"}
    e = a.error(cliente.put(url, headers=persona.h, json={**nequi, "numero": "300 000"}), 422, "REGALO_DATOS")
    assert e["mensaje"].endswith("Te faltan 4.") and e["detalles"]["campo"] == "numero"
    v = a.bien(cliente.put(url, headers=persona.h, json={**nequi, "numero": "300 000 0000"}))
    assert v["te_salio"]["datos"]["numero"] == "3000000000"
    p = a.bien(cliente.get(f"/admin/regalos/{r['codigo']}", headers=esc.eq.andrea.h))
    assert p["ganadores"][0]["datos"] == "Nequi terminado en 00"  # el panel nunca ve la cuenta completa
    assert "3000000000" not in json.dumps(p)
    # A una cuenta de banco le falta el documento: el banco lo pide para la transferencia.
    cuenta = {**nequi, "medio": "cuenta", "banco": "Banco Uno", "tipo_cuenta": "ahorros", "numero": "000-123456-00"}
    e = a.error(cliente.put(url, headers=persona.h, json=cuenta), 422, "REGALO_DATOS")
    assert e["detalles"]["campo"] == "documento"
    a.bien(cliente.put(url, headers=persona.h, json={**cuenta, "documento": "1.000.000.001"}))
    ganador = r["ganadores"][0]["id"]
    d = a.bien(cliente.get(f"/rifador/regalos/{r['codigo']}/ganadores/{ganador}/datos", headers=esc.rifador.h))["datos"]
    assert d["titular"] == "Persona Pruebas" and d["documento"] == "1000000001" and d["numero"] == "00012345600"
    # Y sigue como cualquier regalo: comprobante, «me llegó» y cumplido.
    base = f"/rifador/regalos/{r['codigo']}/ganadores/{ganador}"
    a.bien(cliente.post(f"{base}/prueba", headers=esc.rifador.h, json={"archivo_ref": "comprobante.jpg"}), 201)
    fin = a.bien(cliente.post(f"/regalos/{r['codigo']}/confirmacion", headers=persona.h, json={}))
    assert fin["te_salio"]["estado"] == "cumplido"


def test_la_cuenta_no_repite_puestos_ni_favorece_a_nadie() -> None:
    assert sorted(azar.primeros("ab" * 32, 7, 20, 20)) == list(range(1, 21))
    veces = [0] * 5
    for n in range(5_000):
        veces[azar.primeros("cd" * 32, n, 5, 1)[0] - 1] += 1
    assert all(900 < v < 1_100 for v in veces)
