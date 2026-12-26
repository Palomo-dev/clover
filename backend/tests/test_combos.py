"""Combos: una rifa con varios premios para una sola persona (R7, R10, R13, A4 y C3).

El recorrido completo por HTTP en los dos niveles de garantías, los papeles de cada tipo de premio, la revisión y la
corrección premio por premio, el papel que se acepta con dos personas, los topes, los permisos y las carreras. La
entrega de cada premio se prueba en `tests/dinero_entrega/test_combos_entrega.py`.
"""

import copy
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text

from app.core import reloj
from app.modulos.rifas import garantias, premios
from app.modulos.rifas.modelos import PremioRifa, Rifa
from tests import fabricas as f
from tests.fabricas import APARTAMENTO, CARRO, CELULAR, COMPROBACIONES_OK, NEVERA, TELEVISOR, cabeceras, papeles_de

TITULAR = "Motos del Valle S.A.S."
verificada = pytest.mark.nivel("verificada")


@pytest.fixture(autouse=True)
def _hoy(cliente) -> None:
    f.ir_a(f.en_bogota(date(2026, 11, 10), "10:00"))


@pytest.fixture
def h(db) -> dict[str, str]:
    return cabeceras(f.crear_rifador(db)[1])


@pytest.fixture
def andrea(db) -> dict[str, str]:
    return cabeceras(f.crear_usuario(db, ("operaciones",), "Andrea", "Gómez")[1])


@pytest.fixture
def julian(db) -> dict[str, str]:
    return cabeceras(f.crear_usuario(db, ("operaciones",), "Julián", "Torres")[1])


def bien(r) -> Any:
    assert r.status_code in (200, 201), r.text
    return r.json()


def error(r, estado: int, codigo: str) -> dict[str, Any]:
    assert r.status_code == estado, r.text
    assert r.json()["error"]["codigo"] == codigo, r.text
    return r.json()["error"]


def datos_premio(p: dict[str, Any], n: int = 1) -> dict[str, Any]:
    fotos = [f"foto-{n}-{i}.jpg" for i in range(1, 4)]
    return {**{k: v for k, v in p.items() if k in ("nombre", "categoria", "valor", "datos")}, "fotos": fotos}


def nuevo_combo(cliente, h) -> str:
    codigo = bien(cliente.post("/rifador/rifas", headers=h))["codigo"]
    bien(cliente.put(f"/rifador/rifas/{codigo}/modo-premio", headers=h, json={"es_combo": True}))
    return codigo


def agregar(cliente, h, codigo: str, p: dict[str, Any], n: int = 1, papeles: bool = True) -> str:
    url = f"/rifador/rifas/{codigo}/premios"
    premio = bien(cliente.post(url, headers=h, json=datos_premio(p, n)))["id"]
    for papel in papeles_de(p) if papeles else []:
        bien(cliente.post(f"{url}/{premio}/evidencias", headers=h, json=papel))
    return premio


def armar(cliente, h, lista: list[dict[str, Any]], precio: int = 10_000, cantidad: int = 1000) -> tuple[str, list[str]]:
    """Un combo completo, sin enviar."""
    codigo = nuevo_combo(cliente, h)
    url = f"/rifador/rifas/{codigo}"
    ids = [agregar(cliente, h, codigo, p, i) for i, p in enumerate(lista, start=1)]
    bien(cliente.put(f"{url}/numeros", headers=h, json={"cantidad": cantidad, "precio": precio}))
    bien(cliente.put(f"{url}/sorteo", headers=h, json={"loteria": "medellin", "fecha": "2027-01-15"}))
    bien(cliente.put(f"{url}/gastos", headers=h, json={"quien_paga": "ganador"}))
    return codigo, ids


def enviar(cliente, h, codigo: str, paso: str = "envio"):
    return cliente.post(
        f"/rifador/rifas/{codigo}/{paso}", headers=h, json={"confirma_veracidad": True, "acepta_reglamento": True}
    )


def plan(cliente, h, codigo: str) -> dict[str, Any]:
    return bien(cliente.get(f"/rifador/rifas/{codigo}", headers=h))["plan_premios"]


def faltantes(cliente, h, codigo: str) -> set[str]:
    """Lo que no deja enviarla (R12). Es lo mismo que contesta el envío con 422 `RIFA_INCOMPLETA`."""
    return {x["codigo"] for x in bien(cliente.get(f"/rifador/rifas/{codigo}/resumen", headers=h))["faltantes"]}


def comprobaciones(db, codigo: str, premio: str | None = None) -> list[dict[str, Any]]:
    """Todas las que pide A4 en esa rifa (o las de un premio), confirmadas."""
    db.expire_all()
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo))
    return [
        {"clave": p.clave, "confirmado": True, "nota": "Comparado en dos tiendas." if p.base.exige_nota else None}
        for p in garantias.puntos(db, rifa)
        if premio is None or (p.premio is not None and str(p.premio.id) == premio)
    ]


def con(p: dict[str, Any], **cambios: Any) -> dict[str, Any]:
    return {**copy.deepcopy(p), **cambios}


# ---- El recorrido completo ---------------------------------------------------------------------------------------


@verificada
def test_un_combo_de_principio_a_fin_en_verificada(cliente, db, h, andrea) -> None:
    codigo, _ = armar(cliente, h, [NEVERA, TELEVISOR, CELULAR])
    p = plan(cliente, h, codigo)
    assert p["es_combo"] and p["cuantos"] == 3 and p["suma"] == 10_200_000
    assert p["suma_texto"] == "3 premios por $ 10.200.000"
    assert p["nombre"] == "Combo: nevera, televisor y celular" and p["nombre_automatico"]
    assert p["listos_texto"] == "3 de 3 premios con todo listo" and all(x["listo"] for x in p["premios"])
    assert [x["orden"] for x in p["premios"]] == [1, 2, 3]

    d = bien(enviar(cliente, h, codigo))
    assert d["estado"] == "en_revision"
    ficha = bien(cliente.get(f"/admin/rifas/{codigo}", headers=andrea))
    assert ficha["plan_premios"]["cumplen_texto"] == "3 de 3 cumplen"
    # Con las comprobaciones de un solo premio no alcanza: se confirma cada uno.
    r = cliente.post(
        f"/admin/rifas/{codigo}/decision",
        headers=andrea,
        json={"decision": "aprobar", "comprobaciones": COMPROBACIONES_OK},
    )
    error(r, 422, "COMPROBACIONES_INCOMPLETAS")
    bien(
        cliente.post(
            f"/admin/rifas/{codigo}/decision",
            headers=andrea,
            json={"decision": "aprobar", "comprobaciones": comprobaciones(db, codigo)},
        )
    )
    f.firmar_respaldo(cliente, h, codigo)
    bien(cliente.post(f"/rifador/rifas/{codigo}/publicacion", headers=h))

    # Quien compra: la lista, el buscador y la ficha dicen los tres.
    fila = next(x for x in bien(cliente.get("/rifas"))["items"] if x["codigo"] == codigo)
    assert fila["es_combo"] and [x["nombre"] for x in fila["premios"]] == [
        "Nevera Haceb 400 L",
        'Televisor Samsung 65"',
        "iPhone 17",
    ]
    publica = bien(cliente.get(f"/rifas/{codigo}"))
    assert publica["es_combo"] and publica["valor_premio"] == 10_200_000
    assert all(x["revisado"] and x["papeles_revisados"] for x in publica["premios"])
    texto = cliente.get(f"/rifas/{codigo}").text
    for privado in ("NEV4001122", "356789104512346", "FE-1"):
        assert privado not in texto, "un serial o una factura no salen al público"
    db.expire_all()
    estados = db.scalars(
        select(PremioRifa.estado).join(Rifa, Rifa.id == PremioRifa.rifa_id).where(Rifa.codigo == codigo)
    )
    assert set(estados) == {"aprobado"}


def test_un_combo_en_cinco_garantias_mide_el_40_sobre_la_suma(cliente, db, h) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, TELEVISOR, CELULAR], precio=25_500)  # el 40 % son 10,2 M justos
    url = f"/rifador/rifas/{codigo}"
    assert plan(cliente, h, codigo)["arreglos"] == [] and "REGLA_40_INCUMPLIDA" not in faltantes(cliente, h, codigo)
    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": 25_550})
    e = error(r, 422, "REGLA_40_INCUMPLIDA")
    assert e["detalles"]["valor_premio"] == 10_200_000 and e["detalles"]["precio_maximo"] == 25_500
    # Quitar un premio baja la suma: la rifa dice cómo arreglarlo y no se puede enviar.
    bien(cliente.delete(f"{url}/premios/{ids[1]}", headers=h))
    p = plan(cliente, h, codigo)
    assert {a["clave"] for a in p["arreglos"]} >= {"bajar_precio", "agregar_premio"}
    assert "REGLA_40_INCUMPLIDA" in faltantes(cliente, h, codigo)
    bajar = next(a for a in p["arreglos"] if a["clave"] == "bajar_precio")["valor"]
    bien(cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": bajar}))
    assert plan(cliente, h, codigo)["arreglos"] == [] and "REGLA_40_INCUMPLIDA" not in faltantes(cliente, h, codigo)


@verificada
def test_en_verificada_el_piso_es_30_por_ciento_de_la_suma(cliente, db, h) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, TELEVISOR, CELULAR], precio=34_000)  # 34 M: el 30 % son 10,2 M justos
    url = f"/rifador/rifas/{codigo}"
    assert plan(cliente, h, codigo)["arreglos"] == []
    r = cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 1000, "precio": 34_050})
    assert error(r, 422, "REGLA_40_INCUMPLIDA")["detalles"]["precio_maximo"] == 34_000
    bien(cliente.delete(f"{url}/premios/{ids[0]}", headers=h))
    e = error(enviar(cliente, h, codigo), 422, "RIFA_INCOMPLETA")
    assert "REGLA_40_INCUMPLIDA" in {x["codigo"] for x in e["detalles"]["faltantes"]}


# ---- Una rifa de un solo premio no cambia --------------------------------------------------------------------------


def test_una_rifa_de_un_premio_sigue_igual(cliente, db, h) -> None:
    rifador, token = f.crear_rifador(db)
    rifa = f.crear_rifa(db, rifador)
    publica = bien(cliente.get(f"/rifas/{rifa.codigo}"))
    assert publica["es_combo"] is False and publica["nombre"] == "Moto Yamaha MT-03 2027"
    fila = next(x for x in bien(cliente.get("/rifas"))["items"] if x["codigo"] == rifa.codigo)
    assert fila["es_combo"] is False and fila["premios"] == []
    propio = plan(cliente, cabeceras(token), rifa.codigo)
    assert propio["cuantos"] == 1 and propio["premios"][0]["valor"] == 32_000_000
    ident = propio["premios"][0]["id"]
    r = cliente.post(f"/rifador/rifas/{rifa.codigo}/premios", headers=cabeceras(token), json=datos_premio(CELULAR))
    error(r, 409, "RIFA_NO_ES_COMBO")
    r = cliente.delete(f"/rifador/rifas/{rifa.codigo}/premios/{ident}", headers=cabeceras(token))
    error(r, 409, "RIFA_NO_ES_COMBO")


def test_pasar_a_combo_conserva_lo_escrito_y_volver_pide_uno_solo(cliente, db, h) -> None:
    codigo = bien(cliente.post("/rifador/rifas", headers=h))["codigo"]
    url = f"/rifador/rifas/{codigo}"
    bien(cliente.put(f"{url}/premio", headers=h, json={**datos_premio(NEVERA), "descripcion": "Nueva, con factura."}))
    p = bien(cliente.put(f"{url}/modo-premio", headers=h, json={"es_combo": True}))["plan_premios"]
    assert p["cuantos"] == 1 and p["premios"][0]["nombre"] == NEVERA["nombre"] and len(p["premios"][0]["fotos"]) == 3
    segundo = agregar(cliente, h, codigo, CELULAR, 2)
    e = error(cliente.put(f"{url}/modo-premio", headers=h, json={"es_combo": False}), 409, "COMBO_CON_VARIOS_PREMIOS")
    assert e["detalles"]["premios"] == 2
    bien(cliente.delete(f"{url}/premios/{segundo}", headers=h))
    d = bien(cliente.put(f"{url}/modo-premio", headers=h, json={"es_combo": False}))
    assert d["plan_premios"]["es_combo"] is False
    db.expire_all()
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo))
    assert (rifa.nombre_premio, rifa.valor_premio) == (NEVERA["nombre"], NEVERA["valor"])


# ---- Armar el combo ------------------------------------------------------------------------------------------------


def test_de_dos_a_cinco_premios(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    primero = agregar(cliente, h, codigo, NEVERA, 1)
    assert "COMBO_MINIMO" in faltantes(cliente, h, codigo)
    for i in range(2, 6):
        agregar(cliente, h, codigo, con(TELEVISOR, serial={"serial": f"TV-{i}ABC"}), i)
    e = error(
        cliente.post(f"/rifador/rifas/{codigo}/premios", headers=h, json=datos_premio(CELULAR)), 409, "COMBO_LLENO"
    )
    assert e["detalles"]["maximo"] == 5
    # Quitar el primero corre a los demás: la portada es el que sigue.
    bien(cliente.delete(f"/rifador/rifas/{codigo}/premios/{primero}", headers=h))
    p = plan(cliente, h, codigo)
    assert [x["orden"] for x in p["premios"]] == [1, 2, 3, 4] and p["suma"] == 4 * TELEVISOR["valor"]


def test_ordenar_cambia_la_portada_y_pide_todos(cliente, db, h) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, CELULAR])
    url = f"/rifador/rifas/{codigo}/premios/orden"
    error(cliente.put(url, headers=h, json={"premios": ids[:1]}), 422, "ORDEN_INVALIDO")
    error(cliente.put(url, headers=h, json={"premios": [ids[0], ids[0]]}), 422, "ORDEN_INVALIDO")
    bien(cliente.put(url, headers=h, json={"premios": ids[::-1]}))
    p = plan(cliente, h, codigo)
    assert [x["id"] for x in p["premios"]] == ids[::-1] and p["nombre"] == "Combo: celular y nevera"
    db.expire_all()
    assert db.scalar(select(Rifa.categoria).where(Rifa.codigo == codigo)) == "Celulares"


def test_lo_que_un_premio_no_acepta(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    url = f"/rifador/rifas/{codigo}/premios"

    def intento(**k: Any):
        return cliente.post(url, headers=h, json={**datos_premio(NEVERA), **k})

    error(intento(nombre="$ 5.000.000 en efectivo"), 422, "PREMIO_EN_DINERO")
    error(intento(valor=0), 422, "VALOR_PREMIO_INVALIDO")
    error(intento(datos={"nuevo": False}), 422, "PREMIO_USADO")
    assert intento(categoria="No existe").status_code == 422
    assert intento(fotos=["a.jpg"]).status_code == 422
    assert plan(cliente, h, codigo)["cuantos"] == 0, "un intento rechazado no deja nada"


def test_en_un_combo_el_premio_y_los_papeles_van_en_cada_uno(cliente, db, h) -> None:
    codigo, _ = armar(cliente, h, [NEVERA, CELULAR])
    url = f"/rifador/rifas/{codigo}"
    error(cliente.put(f"{url}/premio?parcial=true", headers=h, json={"valor": 1_000_000}), 409, "RIFA_ES_COMBO")
    papel = {"tipo": "factura", "archivo_ref": "x.pdf", "datos": {"a_nombre_de": TITULAR}}
    error(cliente.post(f"{url}/evidencias", headers=h, json=papel), 422, "PREMIO_REQUERIDO")
    # El nombre del combo sí se puede cambiar, y deja de ser automático.
    bien(cliente.put(f"{url}/premio?parcial=true", headers=h, json={"nombre": "Combo para tu casa"}))
    agregar(cliente, h, codigo, TELEVISOR, 3)
    p = plan(cliente, h, codigo)
    assert p["nombre"] == "Combo para tu casa" and p["nombre_automatico"] is False


@verificada
def test_sin_poliza_el_combo_tiene_tope(cliente, db, h) -> None:
    codigo, ids = armar(cliente, h, [CARRO, CELULAR], precio=100_000)
    assert "COMBO_SUPERA_RESPALDO" in faltantes(cliente, h, codigo)
    bien(cliente.put(f"/rifador/rifas/{codigo}/premios/{ids[0]}?parcial=true", headers=h, json={"valor": 45_900_000}))
    assert "COMBO_SUPERA_RESPALDO" not in enviar(cliente, h, codigo).text  # 50.000.000 justos


def test_con_poliza_no_hay_tope(cliente, db, h) -> None:
    codigo, _ = armar(cliente, h, [CARRO, CELULAR], precio=100_000)
    assert "COMBO_SUPERA_RESPALDO" not in enviar(cliente, h, codigo).text


def test_falta_decir_quien_paga_los_gastos(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    agregar(cliente, h, codigo, APARTAMENTO, 1)
    agregar(cliente, h, codigo, CARRO, 2)
    assert "FALTA_QUIEN_PAGA_GASTOS" in faltantes(cliente, h, codigo)
    d = bien(cliente.put(f"/rifador/rifas/{codigo}/gastos", headers=h, json={"quien_paga": "rifador"}))
    g = d["plan_premios"]["gastos"]
    assert g["texto"].startswith("Los paga el rifador: escritura, registro, traspasos")
    assert g["impuesto"] == 48_400_000 and {x["clave"] for x in g["filas"]} == {"impuesto", "escritura", "traspasos"}
    assert cliente.put(f"/rifador/rifas/{codigo}/gastos", headers=h, json={"quien_paga": "x"}).status_code == 422


# ---- Los papeles de cada tipo ----------------------------------------------------------------------------------------


def _papel(cliente, h, codigo, premio, tipo, **datos):
    return cliente.post(
        f"/rifador/rifas/{codigo}/premios/{premio}/evidencias",
        headers=h,
        json={"tipo": tipo, "archivo_ref": f"{tipo}.pdf", "datos": datos},
    )


def test_cada_tipo_de_premio_pide_sus_papeles(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    casa = agregar(cliente, h, codigo, APARTAMENTO, 1, papeles=False)
    carro = agregar(cliente, h, codigo, CARRO, 2, papeles=False)
    celular = agregar(cliente, h, codigo, CELULAR, 3, papeles=False)
    pide = {x["id"]: [p["tipo"] for p in x["papeles"]] for x in plan(cliente, h, codigo)["premios"]}
    assert pide[casa] == ["tradicion", "avaluo", "paz_y_salvo"]
    assert pide[carro] == pide[celular] == ["factura", "serial"]
    assert {"FALTA_TRADICION", "FALTA_AVALUO", "FALTA_PAZ_Y_SALVO", "FALTA_FACTURA", "FALTA_SERIAL"} <= faltantes(
        cliente, h, codigo
    )
    error(_papel(cliente, h, codigo, casa, "factura", a_nombre_de=TITULAR), 422, "PAPEL_NO_APLICA")
    error(_papel(cliente, h, codigo, carro, "avaluo", fecha="2026-11-01", valor=1), 422, "PAPEL_NO_APLICA")


def test_los_papeles_de_una_vivienda(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    casa = agregar(cliente, h, codigo, APARTAMENTO, 1, papeles=False)

    def sube(tipo: str, **d: Any):
        return _papel(cliente, h, codigo, casa, tipo, **d)

    error(sube("tradicion", a_nombre_de=TITULAR), 422, "FALTA_FECHA_PAPEL")
    error(sube("tradicion", fecha="2027-01-01", a_nombre_de=TITULAR), 422, "FALTA_FECHA_PAPEL")
    error(sube("tradicion", fecha="2026-11-01", a_nombre_de="Otra Persona"), 422, "TRADICION_A_NOMBRE_DE_OTRO")
    error(
        sube("tradicion", fecha="2026-11-01", a_nombre_de=TITULAR, sin_limitaciones=False),
        422,
        "INMUEBLE_CON_LIMITACIONES",
    )
    error(sube("avaluo", fecha="2026-11-01"), 422, "FALTA_VALOR_AVALUO")
    error(sube("paz_y_salvo", cubre=["agua"]), 422, "PAZ_Y_SALVO_INVALIDO")
    bien(sube("tradicion", fecha="2026-11-01", a_nombre_de=TITULAR, sin_limitaciones=True))
    bien(sube("avaluo", fecha="2026-11-01", valor=170_000_000, registro_avaluador="AVAL-1"))
    assert "AVALUO_NO_COINCIDE" in faltantes(cliente, h, codigo)
    bien(sube("avaluo", fecha="2026-11-01", valor=APARTAMENTO["valor"], registro_avaluador="AVAL-1"))
    # Administración y predial pueden venir en archivos distintos; repetir uno reemplaza solo ese.
    bien(sube("paz_y_salvo", cubre=["administracion"]))
    premio = plan(cliente, h, codigo)["premios"][0]
    assert not next(c for c in premio["chequeo"] if c["clave"] == "paz_y_salvo")["cumple"]
    bien(sube("paz_y_salvo", cubre=["predial"]))
    bien(sube("paz_y_salvo", cubre=["predial"]))
    premio = plan(cliente, h, codigo)["premios"][0]
    assert premio["cumple"] and premio["papeles_texto"] == "Listo"
    assert sum(1 for p in premio["papeles"] if p["tipo"] == "paz_y_salvo") == 2


def test_la_vivienda_dice_donde_queda_y_no_muestra_la_matricula(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    agregar(cliente, h, codigo, con(APARTAMENTO, datos={"area_m2": 48}), 1)
    assert {"FALTA_DATO_VIVIENDA", "FALTA_DECLARAR_SIN_DEUDAS"} <= faltantes(cliente, h, codigo)
    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [APARTAMENTO, CARRO], cantidad=10_000)
    r = cliente.get(f"/rifas/{rifa.codigo}")
    casa = bien(r)["premios"][0]
    assert casa["detalle"] == "48 m² · 2 habitaciones" and casa["entrega_dias"] == 90
    assert "370-998877" not in r.text and "matricula_inmobiliaria" not in casa["datos"]


def test_un_carro_pide_los_17_caracteres_del_chasis(cliente, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    carro = agregar(cliente, h, codigo, CARRO, 1, papeles=False)
    error(_papel(cliente, h, codigo, carro, "serial", vin="123"), 422, "VIN_INVALIDO")
    bien(_papel(cliente, h, codigo, carro, "serial", **CARRO["serial"]))


def test_el_mismo_serial_no_va_en_dos_premios_ni_en_dos_rifas(cliente, db, h) -> None:
    codigo, _ = armar(cliente, h, [NEVERA, con(TELEVISOR, serial=NEVERA["serial"])])
    assert "SERIAL_REPETIDO" in faltantes(cliente, h, codigo)
    otro, _token = f.crear_rifador(db)
    f.crear_combo(db, otro, [NEVERA, CELULAR])
    codigo, _ = armar(cliente, h, [con(NEVERA, serial={"serial": "nev-400 1122"}), TELEVISOR])
    assert "SERIAL_REPETIDO" in faltantes(cliente, h, codigo), "se compara sin guiones, espacios ni mayúsculas"


# ---- Permisos --------------------------------------------------------------------------------------------------------


@verificada
def test_quien_puede_tocar_los_premios(cliente, db, h, andrea) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, CELULAR])
    ajeno = cabeceras(f.crear_rifador(db)[1])
    jugador = cabeceras(f.crear_usuario(db)[1])
    url = f"/rifador/rifas/{codigo}"
    for quien in (ajeno, jugador, {}):
        for r in (
            cliente.post(f"{url}/premios", headers=quien, json=datos_premio(TELEVISOR)),
            cliente.put(f"{url}/premios/{ids[0]}", headers=quien, json=datos_premio(TELEVISOR)),
            cliente.delete(f"{url}/premios/{ids[0]}", headers=quien),
            cliente.put(f"{url}/modo-premio", headers=quien, json={"es_combo": True}),
            cliente.put(f"{url}/gastos", headers=quien, json={"quien_paga": "rifador"}),
        ):
            assert r.status_code in (401, 403, 404), r.text
    # Un premio de otra rifa no se alcanza desde la propia.
    otra, _ = armar(
        cliente, ajeno, [con(TELEVISOR, serial={"serial": "ZX99"}), con(CELULAR, serial={"imei": "990000000077117"})]
    )
    error(cliente.delete(f"/rifador/rifas/{otra}/premios/{ids[0]}", headers=ajeno), 404, "PREMIO_NO_ENCONTRADO")
    error(cliente.delete(f"{url}/premios/no-es-un-id", headers=h), 404, "PREMIO_NO_ENCONTRADO")
    bien(enviar(cliente, h, codigo))
    fiscal = cabeceras(f.crear_fiscalizador(db)[1])
    finanzas = cabeceras(f.crear_usuario(db, ("finanzas",), "Camila", "Ríos")[1])
    cuerpo = {"premios": [ids[0]], "motivos": ["factura_no_corresponde"], "motivo_detalle": "Sube otra factura."}
    for quien in (h, jugador, fiscal, finanzas, {}):
        r = cliente.post(f"/admin/rifas/{codigo}/premios/devolucion", headers=quien, json=cuerpo)
        assert r.status_code in (401, 403), r.text
        r = cliente.post(f"/admin/rifas/{codigo}/premios/{ids[0]}/aprobacion", headers=quien, json={})
        assert r.status_code in (401, 403), r.text
    # Enviada a revisión ya no se cambia nada.
    assert cliente.delete(f"{url}/premios/{ids[0]}", headers=h).status_code == 409


# ---- Revisar premio por premio ---------------------------------------------------------------------------------------


@verificada
def test_devolver_un_premio_y_corregir_solo_ese(cliente, db, h, andrea) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, TELEVISOR, CELULAR])
    bien(enviar(cliente, h, codigo))
    url = f"/admin/rifas/{codigo}/premios"
    motivo = _motivo_devolver(cliente, db)
    cuerpo = {"premios": [ids[1]], "motivos": [motivo], "motivo_detalle": "La foto del serial no se lee."}
    r = bien(cliente.post(f"{url}/devolucion", headers=andrea, json=cuerpo))
    assert r["estado"] == "devuelta"
    estados = {x["id"]: x["estado"] for x in r["plan_premios"]["premios"]}
    assert estados == {ids[0]: "aprobado", ids[1]: "devuelto", ids[2]: "aprobado"}

    propio = f"/rifador/rifas/{codigo}/premios"
    p = plan(cliente, h, codigo)
    assert [x["puede_editar"] for x in p["premios"]] == [False, True, False]
    assert p["premios"][1]["observacion"] == "La foto del serial no se lee."
    e = error(_papel(cliente, h, codigo, ids[0], "serial", serial="NEV77"), 409, "PREMIO_YA_APROBADO")
    assert e["detalles"]["premio_id"] == ids[0]
    error(
        cliente.put(f"{propio}/{ids[2]}?parcial=true", headers=h, json={"descripcion": "Otra"}),
        409,
        "PREMIO_YA_APROBADO",
    )
    bien(_papel(cliente, h, codigo, ids[1], "serial", serial="TV65889912"))
    bien(enviar(cliente, h, codigo, "reenvio"))
    estados = {x["id"]: x["estado"] for x in plan(cliente, h, codigo)["premios"]}
    assert estados == {ids[0]: "aprobado", ids[1]: "por_revisar", ids[2]: "aprobado"}
    error(
        cliente.post(f"{url}/{ids[0]}/aprobacion", headers=andrea, json={"comprobaciones": []}),
        409,
        "PREMIO_YA_APROBADO",
    )


def _motivo_devolver(cliente, db) -> str:
    return db.scalar(
        text("SELECT codigo FROM motivos WHERE lista = 'devolver_rifa' AND activo ORDER BY orden, codigo LIMIT 1")
    )


@verificada
def test_aprobar_un_premio_guarda_quien_lo_comprobo(cliente, db, h, andrea) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, CELULAR])
    bien(enviar(cliente, h, codigo))
    url = f"/admin/rifas/{codigo}/premios/{ids[0]}/aprobacion"
    error(cliente.post(url, headers=andrea, json={}), 422, "COMPROBACIONES_INCOMPLETAS")
    r = bien(cliente.post(url, headers=andrea, json={"comprobaciones": comprobaciones(db, codigo, ids[0])}))
    assert r["estado"] == "en_revision" and r["plan_premios"]["premios"][0]["estado"] == "aprobado"
    # Para aprobar la rifa ya no se piden otra vez las de ese premio.
    resto = [c for c in comprobaciones(db, codigo) if c["clave"] not in {x["clave"] for x in _hechas(db, ids[0])}]
    d = cliente.post(
        f"/admin/rifas/{codigo}/decision", headers=andrea, json={"decision": "aprobar", "comprobaciones": resto}
    )
    assert bien(d)["estado"] == "aprobada"
    db.expire_all()
    assert all(p.revisado_por and p.revisado_en for p in db.scalars(select(PremioRifa).where(PremioRifa.id.in_(ids))))


def _hechas(db, premio: str) -> list[dict[str, Any]]:
    db.expire_all()
    return db.get(PremioRifa, __import__("uuid").UUID(premio)).comprobaciones


def _combo_con_avaluo_vencido(cliente, db, h) -> tuple[str, list[str]]:
    """El avalúo tiene más de un año: se puede enviar, pero no aprobar."""
    casa = con(APARTAMENTO, valor=40_000_000)
    codigo, ids = armar(cliente, h, [casa, CELULAR], precio=100_000)
    bien(
        _papel(
            cliente, h, codigo, ids[0], "avaluo", fecha="2025-10-20", valor=casa["valor"], registro_avaluador="AVAL-1"
        )
    )
    bien(enviar(cliente, h, codigo))
    return codigo, ids


@verificada
def test_un_papel_que_no_cumple_lo_aceptan_dos_personas(cliente, db, h, andrea, julian) -> None:
    codigo, ids = _combo_con_avaluo_vencido(cliente, db, h)
    url = f"/admin/rifas/{codigo}/premios/{ids[0]}"
    listas = {"comprobaciones": comprobaciones(db, codigo, ids[0])}
    e = error(cliente.post(f"{url}/aprobacion", headers=andrea, json=listas), 409, "PREMIO_NO_CUMPLE")
    assert e["detalles"]["reglas"] == ["avaluo_vigente"]
    # Devolver el otro no se puede sin devolver también el que no cumple.
    cuerpo = {"premios": [ids[1]], "motivos": [_motivo_devolver(cliente, db)], "motivo_detalle": "Corrige la factura."}
    error(
        cliente.post(f"/admin/rifas/{codigo}/premios/devolucion", headers=andrea, json=cuerpo),
        409,
        "OTRO_PREMIO_NO_CUMPLE",
    )

    pide = {"regla": "avaluo_vigente", "motivo_codigo": "vencido_hace_poco", "motivo_detalle": "Venció hace 20 días."}
    error(
        cliente.post(f"{url}/aceptacion", headers=andrea, json={**pide, "regla": "avaluador"}), 409, "REGLA_YA_CUMPLE"
    )
    error(cliente.post(f"{url}/aceptacion/aprobacion", headers=julian, json={}), 404, "APROBACION_NO_ENCONTRADA")
    bien(cliente.post(f"{url}/aceptacion", headers=andrea, json=pide))
    r = cliente.post(f"{url}/aceptacion/aprobacion", headers=andrea, json={})
    assert r.status_code in (403, 409), "quien lo pide no lo confirma"
    error(cliente.post(f"{url}/aprobacion", headers=andrea, json=listas), 409, "PREMIO_NO_CUMPLE")
    bien(cliente.post(f"{url}/aceptacion/aprobacion", headers=julian, json={}))
    d = bien(cliente.post(f"{url}/aprobacion", headers=andrea, json=listas))
    fila = next(c for c in d["plan_premios"]["premios"][0]["chequeo"] if c["clave"] == "avaluo_vigente")
    assert fila["cumple"] and fila["aceptada"]


@verificada
def test_si_el_papel_se_rechaza_sigue_sin_cumplir(cliente, db, h, andrea, julian) -> None:
    codigo, ids = _combo_con_avaluo_vencido(cliente, db, h)
    url = f"/admin/rifas/{codigo}/premios/{ids[0]}/aceptacion"
    pide = {"regla": "avaluo_vigente", "motivo_codigo": "vencido_hace_poco", "motivo_detalle": "Venció hace 20 días."}
    bien(cliente.post(url, headers=andrea, json=pide))
    motivo = db.scalar(text("SELECT codigo FROM motivos WHERE lista = 'rechazo_papel_premio' AND activo LIMIT 1"))
    bien(
        cliente.post(
            f"{url}/rechazo", headers=julian, json={"motivo_codigo": motivo, "motivo_detalle": "Debe traer uno nuevo."}
        )
    )
    listas = {"comprobaciones": comprobaciones(db, codigo, ids[0])}
    error(
        cliente.post(f"/admin/rifas/{codigo}/premios/{ids[0]}/aprobacion", headers=andrea, json=listas),
        409,
        "PREMIO_NO_CUMPLE",
    )


# ---- A la vez --------------------------------------------------------------------------------------------------------


def _a_la_vez(app, llamadas: list[Any]) -> list[Any]:
    barrera = threading.Barrier(len(llamadas))

    def una(llamada: Any):
        propio = TestClient(app)
        barrera.wait(timeout=30)
        return llamada(propio)

    with ThreadPoolExecutor(max_workers=len(llamadas)) as ex:
        return list(ex.map(una, llamadas))


def test_agregar_a_la_vez_no_pasa_de_cinco(cliente, app, db, h) -> None:
    codigo = nuevo_combo(cliente, h)
    for i in range(1, 4):
        agregar(cliente, h, codigo, con(NEVERA, serial={"serial": f"NV-{i}Q"}), i, papeles=False)
    url = f"/rifador/rifas/{codigo}/premios"
    rs = _a_la_vez(app, [lambda c, i=i: c.post(url, headers=h, json=datos_premio(CELULAR, i)) for i in range(6)])
    assert sorted(r.status_code for r in rs).count(201) == 2, [r.text for r in rs]
    assert {r.json()["error"]["codigo"] for r in rs if r.status_code != 201} == {"COMBO_LLENO"}
    db.expire_all()
    ordenes = db.scalars(
        select(PremioRifa.orden).join(Rifa, Rifa.id == PremioRifa.rifa_id).where(Rifa.codigo == codigo)
    )
    assert sorted(ordenes) == [1, 2, 3, 4, 5]


@verificada
def test_un_imei_mal_escrito_no_entra(cliente, h) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, CELULAR])
    papel = next(p for p in papeles_de(CELULAR) if p["tipo"] == "serial")
    url = f"/rifador/rifas/{codigo}/premios/{ids[1]}/evidencias"
    malo = {**papel, "datos": {"imei": "356789104512345"}}
    error(cliente.post(url, headers=h, json=malo), 422, "IMEI_INVALIDO")


@verificada
def test_dos_rifas_con_el_mismo_serial_enviadas_a_la_vez(cliente, app, db) -> None:
    casos = []
    for imei in ("356789104512353", "356789104512361"):
        h = cabeceras(f.crear_rifador(db)[1])
        codigo, _ = armar(cliente, h, [NEVERA, con(CELULAR, serial={"imei": imei})])
        casos.append((h, codigo))
    rs = _a_la_vez(app, [lambda c, h=h, codigo=codigo: enviar(c, h, codigo) for h, codigo in casos])
    assert sorted(r.status_code for r in rs) == [200, 422], [r.text for r in rs]
    malo = next(r for r in rs if r.status_code == 422)
    assert "SERIAL_REPETIDO" in malo.text


@verificada
def test_dos_personas_deciden_a_la_vez_el_mismo_premio(cliente, app, db, h, andrea, julian) -> None:
    codigo, ids = armar(cliente, h, [NEVERA, CELULAR])
    bien(enviar(cliente, h, codigo))
    listas = {"comprobaciones": comprobaciones(db, codigo, ids[0])}
    cuerpo = {"premios": [ids[0]], "motivos": [_motivo_devolver(cliente, db)], "motivo_detalle": "Corrige la factura."}
    base = f"/admin/rifas/{codigo}/premios"
    aprueba, devuelve = _a_la_vez(
        app,
        [
            lambda c: c.post(f"{base}/{ids[0]}/aprobacion", headers=andrea, json=listas),
            lambda c: c.post(f"{base}/devolucion", headers=julian, json=cuerpo),
        ],
    )
    assert devuelve.status_code in (200, 409) and aprueba.status_code in (200, 409)
    assert 200 in (aprueba.status_code, devuelve.status_code)
    db.expire_all()
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo))
    devueltos = db.scalar(select(func.count()).where(PremioRifa.rifa_id == rifa.id, PremioRifa.estado == "devuelto"))
    assert (rifa.estado == "devuelta") == (devueltos == 1)


# ---- Quien compra ----------------------------------------------------------------------------------------------------


def test_la_reserva_el_boleto_y_el_verificador_dicen_los_premios(cliente, db) -> None:
    from tests.dinero_entrega import ayudas as a

    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [NEVERA, TELEVISOR, CELULAR])
    laura = a.Persona(*f.crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    a.comprar(cliente, db, rifa, laura, [427])
    boletos = bien(cliente.get("/boletos", headers=laura.h))
    grupo = boletos["items"][0]
    assert grupo["rifa"]["es_combo"] and len(grupo["rifa"]["premios"]) == 3
    boleto = bien(cliente.get(f"/boletos/{grupo['boletos'][0]['id']}", headers=laura.h))
    assert boleto["talon"]["es_combo"] and len(boleto["talon"]["premios"]) == 3
    v = bien(cliente.get(f"/verificador/{boleto['talon']['codigo_verificacion']}"))
    assert v["es_combo"] and [p["orden"] for p in v["premios"]] == [1, 2, 3]


def test_un_combo_sale_en_la_categoria_de_cualquiera_de_sus_premios(cliente, db) -> None:
    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [NEVERA, CELULAR])
    f.crear_rifa(db, rifador)
    for categoria in ("celulares", "electrodomesticos"):
        datos = bien(cliente.get("/rifas", params={"categorias": categoria}))["items"]
        assert [x["codigo"] for x in datos] == [rifa.codigo], categoria
    assert rifa.codigo not in [
        x["codigo"] for x in bien(cliente.get("/rifas", params={"categorias": "carros"}))["items"]
    ]


@verificada
def test_ningun_texto_del_combo_afirma_lo_que_no_tiene(cliente, db) -> None:
    from tests.test_niveles_garantias import PROHIBIDAS

    rifador, token = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [con(APARTAMENTO, valor=40_000_000), CELULAR], nivel="verificada")
    for r in (
        cliente.get(f"/rifas/{rifa.codigo}"),
        cliente.get(f"/rifas/{rifa.codigo}/garantias"),
        cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token)),
    ):
        d = bien(r)
        plan_ = str(d.get("plan_premios", d.get("premios", d)))
        assert not PROHIBIDAS.search(plan_.replace("'autorizada'", "")), PROHIBIDAS.search(plan_)
        assert "seguro de" not in plan_.lower()


def test_hoy_es_el_reloj_de_ensayo() -> None:
    assert reloj.hoy_bogota() - date(2026, 11, 10) < timedelta(days=1)


def test_las_tarjetas_de_los_otros_modulos_dicen_los_premios(cliente, db) -> None:
    from app.modulos.social_contenido import tarjetas as de_contenido
    from app.modulos.social_mensajes import tarjetas as de_mensajes

    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [NEVERA, CELULAR])
    sola = f.crear_rifa(db, rifador)
    contenido = de_contenido.rifas(db, [rifa, sola])
    assert contenido[rifa.id]["valor_premio_texto"] == "2 premios por $ 7.300.000"
    assert [p["nombre"] for p in contenido[rifa.id]["premios"]] == [NEVERA["nombre"], CELULAR["nombre"]]
    assert contenido[sola.id]["valor_premio_texto"] == "Premio de $ 32.000.000" and contenido[sola.id]["premios"] == []
    mensajes = de_mensajes.tarjetas(db, {rifa.id, sola.id}, None)
    assert mensajes[rifa.id]["es_combo"] and len(mensajes[rifa.id]["premios"]) == 2
    assert mensajes[sola.id]["premios"] == [] and not mensajes[sola.id]["es_combo"]


def test_la_fiscalizacion_ve_cada_premio(cliente, db) -> None:
    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [NEVERA, CELULAR])
    fiscal = cabeceras(f.crear_fiscalizador(db)[1])
    d = bien(cliente.get(f"/fiscalizacion/rifas/{rifa.codigo}", headers=fiscal))
    assert d["es_combo"] and [p["valor"] for p in d["premios"]] == [NEVERA["valor"], CELULAR["valor"]]


def test_el_asistente_no_lee_una_factura_suelta_en_un_combo(cliente, db) -> None:
    from app.modulos.asistente import herramientas

    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [NEVERA, CELULAR], estado="borrador")
    fuente = herramientas.HerramientasRifador(db, rifador, None, herramientas.Recolector())
    r = fuente.leer_factura({"codigo": rifa.codigo, "archivo": "factura.pdf"})
    assert "cada premio lleva su propia factura" in r["nota"]


def test_los_documentos_traen_cada_premio_con_su_detalle(cliente, db) -> None:
    from app.modulos.documentos import armar

    rifador, _ = f.crear_rifador(db)
    rifa = f.crear_combo(db, rifador, [APARTAMENTO, NEVERA])
    d = armar.rifa(db, rifa)
    assert [(p.nombre, p.valor) for p in d.premios] == [(p["nombre"], p["valor"]) for p in (APARTAMENTO, NEVERA)]
    assert "m²" in d.premios[0].detalle, "la vivienda se describe por su área, no como «Nuevo»"
    assert d.valor_premio == rifa.valor_premio and d.entrega_dias == 90


def test_un_premio_que_se_llama_combo_no_da_combo_combo() -> None:
    codigos: dict[str, str] = {}
    solo = [PremioRifa(nombre="Combo para el hogar", valor=6_300_000)]
    assert premios.nombre_del_combo(solo, codigos) == "Combo para el hogar"
    assert premios.texto_suma(solo) == "1 premio por $ 6.300.000"
    dos = [*solo, PremioRifa(nombre="Nevera Samsung", valor=3_000_000)]
    assert premios.nombre_del_combo(dos, codigos) == "Combo: hogar y nevera"
    assert premios.texto_suma(dos) == "2 premios por $ 9.300.000"
    assert premios.nombre_del_combo([PremioRifa(nombre="Combo"), dos[1]], codigos) == "Combo: premio y nevera"


def test_pasar_a_combo_una_rifa_que_ya_se_llamaba_combo(cliente, db) -> None:
    rifador, token = f.crear_rifador(db)
    rifa = f.crear_rifa(db, rifador, estado="borrador", nombre="Combo gamer")
    url = f"/rifador/rifas/{rifa.codigo}/modo-premio"
    r = cliente.put(url, headers=cabeceras(token), json={"es_combo": True})
    assert "Combo: combo" not in r.text and "1 premios" not in r.text
    assert bien(r)["plan_premios"]["suma_texto"].startswith("1 premio por $ ")
