"""Entregar un combo: cada premio tiene su plazo, su cita y su acta; quien ganó se identifica una sola vez y usa un solo
código. La plata sale cuando están todas las actas validadas, nunca por partes (C12–C14, R16, R17, A7 y A8)."""

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core import proveedores, reloj
from app.modulos.archivos import servicio as archivos
from app.modulos.dinero_entrega import entregas
from app.modulos.dinero_entrega.modelos import Desembolso, Entrega
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from tests import fabricas as f
from tests.dinero_entrega import ayudas as a
from tests.fabricas import APARTAMENTO, CARRO, CELULAR, NEVERA, TELEVISOR

SERIAL = {
    NEVERA["nombre"]: "NEV4001122",
    TELEVISOR["nombre"]: "TV65889911",
    CELULAR["nombre"]: "356789104512346",
    CARRO["nombre"]: "93YRBB00XTJ123456",
}


@dataclass
class Combo:
    esc: a.Escenario
    boleto: str
    premios: dict[str, str]  # nombre → id
    codigo_entrega: str = ""

    @property
    def rifa(self) -> str:
        return self.esc.rifa.codigo


def bien(r) -> Any:
    assert r.status_code in (200, 201), r.text
    return r.json()


def error(r, estado: int, codigo: str) -> dict[str, Any]:
    assert r.status_code == estado, r.text
    assert r.json()["error"]["codigo"] == codigo, r.text
    return r.json()["error"]


def combo(cliente, db, lista=(NEVERA, TELEVISOR, CELULAR), verificar: bool = True, **k: Any) -> Combo:
    """Un combo ya sorteado, que ganó Laura con el 427, con su identidad verificada."""
    eq = a.equipo(db)
    rifador = a.Persona(*f.crear_rifador(db))
    rifa = f.crear_combo(db, rifador.u, list(lista), **k)
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=eq.andrea.u.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()
    laura = a.Persona(*f.crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    pago = a.comprar(cliente, db, rifa, laura, [427])
    esc = a.Escenario(eq, rifa, rifador, laura, pago)
    a.sortear(cliente, db, esc)
    boleto = a.boleto_ganador(cliente, esc)
    if verificar:
        bien(a.verificar(cliente, esc, boleto))
    vista = bien(cliente.get(f"/premios/{boleto}", headers=laura.h))
    return Combo(esc, boleto, {p["nombre"]: p["id"] for p in vista["combo"]["premios"]})


def proponer(cliente, c: Combo, premio: dict[str, Any], dias: int = 2):
    fecha = (reloj.hoy_bogota() + timedelta(days=dias)).isoformat()
    return cliente.post(
        f"/rifador/rifas/{c.rifa}/entrega/propuesta",
        params={"premio": c.premios[premio["nombre"]]},
        headers=c.esc.rifador.h,
        json={
            "fecha": fecha,
            "franja": "09:00-12:00",
            "lugar": "Calle 10 # 5-20, Cali",
            "quien_entrega": "Andrés Gómez",
            "telefono": "3001234567",
        },
    )


def acta(cliente, c: Combo, premio: dict[str, Any], **extra: Any):
    datos = {**a.ACTA, "serial": SERIAL.get(premio["nombre"]), "codigo_verificacion": c.codigo_entrega, **extra}
    return cliente.post(
        f"/rifador/rifas/{c.rifa}/entrega/acta",
        params={"premio": c.premios[premio["nombre"]]},
        headers=c.esc.rifador.h,
        json=datos,
    )


def agendar(cliente, c: Combo, *lista: dict[str, Any]) -> None:
    """Cita de cada premio para pasado mañana y su declaración firmada."""
    for p in lista:
        en = {"premio": c.premios[p["nombre"]]}
        bien(proponer(cliente, c, p))
        ruta = f"/premios/{c.boleto}"
        bien(
            cliente.post(
                f"{ruta}/entrega/aceptacion",
                params=en,
                headers=c.esc.laura.h,
                json={"direccion": "Carrera 1 # 2-3, Cali"},
            )
        )
        bien(
            cliente.put(
                f"{ruta}/declaracion", params=en, headers=c.esc.laura.h, json={"archivo_ref": f"dec-{p['valor']}.pdf"}
            )
        )
    if not c.codigo_entrega:
        c.codigo_entrega = a.codigo(cliente, c.esc)


def cerrar(cliente, c: Combo, premio: dict[str, Any], quien: a.Persona | None = None):
    return cliente.post(
        f"/admin/entregas/{c.rifa}/cierre",
        params={"premio": c.premios[premio["nombre"]]},
        headers=(quien or c.esc.eq.andrea).h,
        json={"revisado": True, "revision": {}},
    )


def entregar(cliente, c: Combo, *lista: dict[str, Any]) -> None:
    """Cita, acta y validación de esos premios."""
    agendar(cliente, c, *lista)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    for p in lista:
        bien(acta(cliente, c, p))
        bien(cerrar(cliente, c, p))


def desembolso(db, c: Combo) -> Desembolso | None:
    db.expire_all()
    return db.scalar(select(Desembolso).where(Desembolso.rifa_id == c.esc.rifa.id))


def en_db(db, c: Combo) -> dict[str, Entrega]:
    db.expire_all()
    nombres = {i: n for n, i in c.premios.items()}
    filas = db.scalars(select(Entrega).where(Entrega.rifa_id == c.esc.rifa.id, Entrega.estado != "anulada"))
    return {nombres[str(e.premio_id)]: e for e in filas}


# ---- Una entrega por premio --------------------------------------------------------------------------------------


def test_una_entrega_por_premio_con_su_plazo(cliente, db) -> None:
    c = combo(cliente, db, (APARTAMENTO, CARRO, CELULAR), cantidad=1000)
    vista = bien(cliente.get(f"/premios/{c.boleto}", headers=c.esc.laura.h))
    assert vista["combo"]["texto"] == "Ya vas en 0 de 3" and vista["combo"]["total"] == 3
    assert vista["pasos"]["identidad"] == "hecho", "la identidad se verifica una sola vez para todos"
    filas = en_db(db, c)
    assert {e.orden for e in filas.values()} == {1, 2, 3}
    dias = {n: (e.vence_en.date() - e.identidad_verificada_en.date()).days for n, e in filas.items()}
    assert dias[APARTAMENTO["nombre"]] == 90, "vivienda usa su propio plazo"
    assert dias[CARRO["nombre"]] == dias[CELULAR["nombre"]] == 30
    rifador = bien(cliente.get(f"/rifador/rifas/{c.rifa}/entrega", headers=c.esc.rifador.h))
    assert rifador["combo"]["texto"] == "3 premios por entregar"
    # Llamarla otra vez no crea más.
    for _ in range(2):
        entregas.asegurar_entregas(db, db.get(Rifa, c.esc.rifa.id))
    db.commit()
    assert db.scalar(select(func.count()).select_from(Entrega)) == 3


def test_al_escribir_hay_que_decir_de_cual_premio(cliente, db) -> None:
    c = combo(cliente, db)
    r = a.proponer(cliente, c.esc)
    e = error(r, 422, "PREMIO_REQUERIDO")
    assert set(e["detalles"]["premios"]) == set(c.premios.values())
    r = cliente.post(f"/admin/entregas/{c.rifa}/cierre", headers=c.esc.eq.andrea.h, json={"revisado": True})
    error(r, 422, "PREMIO_REQUERIDO")
    r = cliente.get(
        f"/rifador/rifas/{c.rifa}/entrega",
        params={"premio": "00000000-0000-0000-0000-000000000000"},
        headers=c.esc.rifador.h,
    )
    error(r, 404, "PREMIO_NO_ENCONTRADO")


def test_con_un_solo_premio_nada_cambia(cliente, db) -> None:
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    boleto = a.hasta_acta(cliente, db, esc)
    vista = bien(cliente.get(f"/premios/{boleto}", headers=esc.laura.h))
    assert vista["combo"] is None and vista["vivienda"] is None
    a.cerrar_entrega(cliente, esc)
    a.liquidar(cliente, esc)
    d = bien(cliente.get(f"/admin/finanzas/desembolsos/{esc.rifa.codigo}", headers=esc.eq.camila.h))
    assert d["estado"] == "por_pedir" and d["pedido_automatico"] is False, "con un premio, Finanzas lo pide a mano"
    assert proveedores.obtener("entregas").premios(db, esc.rifa.id) == []


# ---- Código y actas -----------------------------------------------------------------------------------------------


def test_un_solo_codigo_y_los_intentos_se_comparten(cliente, db) -> None:
    c = combo(cliente, db)
    agendar(cliente, c, NEVERA, TELEVISOR, CELULAR)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    bueno = c.codigo_entrega
    c.codigo_entrega = "000000" if bueno != "000000" else "111111"
    r = acta(cliente, c, NEVERA)
    assert r.status_code in (409, 422), r.text
    assert {e.codigo_intentos for e in en_db(db, c).values()} == {1}, "probar en otro premio no da más intentos"
    c.codigo_entrega = bueno
    for p in (NEVERA, TELEVISOR, CELULAR):
        bien(acta(cliente, c, p))
    assert all(e.codigo_validado_en for e in en_db(db, c).values())


def test_el_acta_con_el_serial_de_otro_premio_no_pasa(cliente, db) -> None:
    c = combo(cliente, db)
    agendar(cliente, c, NEVERA)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    e = error(acta(cliente, c, NEVERA, serial="tv 65-889911"), 422, "ACTA_DE_OTRO_PREMIO")
    assert e["detalles"]["premio_id"] == c.premios[TELEVISOR["nombre"]]
    bien(acta(cliente, c, NEVERA))
    d = bien(
        cliente.get(
            f"/admin/entregas/{c.rifa}", params={"premio": c.premios[NEVERA["nombre"]]}, headers=c.esc.eq.andrea.h
        )
    )
    leidas = {x["codigo"]: x["cumple"] for x in d["comprobaciones"]}
    assert leidas["premio_del_combo"] and leidas["serial_factura"] and leidas["premios_que_faltan"] is None


def test_corregir_un_acta_no_toca_las_otras(cliente, db) -> None:
    c = combo(cliente, db)
    agendar(cliente, c, NEVERA, TELEVISOR)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    bien(acta(cliente, c, NEVERA))
    bien(acta(cliente, c, TELEVISOR))
    bien(cerrar(cliente, c, NEVERA))
    r = cliente.post(
        f"/admin/entregas/{c.rifa}/correccion",
        params={"premio": c.premios[TELEVISOR["nombre"]]},
        headers=c.esc.eq.andrea.h,
        json={"motivo_codigo": "otro", "motivo_detalle": "La foto del televisor no se ve completa."},
    )
    bien(r)
    estados = {n: e.estado for n, e in en_db(db, c).items()}
    assert estados[NEVERA["nombre"]] == "cerrada" and estados[TELEVISOR["nombre"]] == "correccion_pedida"
    bien(acta(cliente, c, TELEVISOR, foto_premio_ref="foto-2.jpg"))
    bien(cerrar(cliente, c, TELEVISOR))


# ---- La plata sale cuando están todos -----------------------------------------------------------------------------


def test_la_plata_espera_a_la_ultima_acta(cliente, db) -> None:
    c = combo(cliente, db)
    finanzas = c.esc.eq.camila
    entregar(cliente, c, NEVERA)
    entregar(cliente, c, TELEVISOR)
    db.expire_all()
    assert db.get(Rifa, c.esc.rifa.id).estado == "sorteada"
    assert db.scalar(select(func.count()).where(TramiteOperador.tipo == "registrar_entrega")) == 0
    a.liquidar(cliente, c.esc)
    ruta = f"/admin/finanzas/desembolsos/{c.rifa}"
    d = bien(cliente.get(ruta, headers=finanzas.h))
    assert d["estado"] == "retenido"
    assert cliente.post(f"{ruta}/solicitud", headers=finanzas.h).status_code == 409, "no se paga por partes"
    propio = bien(cliente.get(f"/rifador/rifas/{c.rifa}/desembolso", headers=c.esc.rifador.h))
    assert propio["combo"]["entregados"] == 2 and propio["combo"]["faltan"] == 1

    entregar(cliente, c, CELULAR)
    db.expire_all()
    assert db.get(Rifa, c.esc.rifa.id).estado == "premio_entregado"
    tramites = db.scalars(select(TramiteOperador).where(TramiteOperador.tipo == "registrar_entrega")).all()
    assert len(tramites) == 1, "al operador se le informa una vez, con las tres actas"
    d = bien(cliente.get(ruta, headers=finanzas.h))
    assert d["estado"] == "por_aprobar" and d["pedido_automatico"], "se pide solo"
    bien(cliente.post(f"{ruta}/aprobacion", headers=finanzas.h, json={"revisado": True}))


def test_quien_valido_la_ultima_acta_no_aprueba_la_plata(cliente, db) -> None:
    c = combo(cliente, db, (NEVERA, CELULAR))
    entregar(cliente, c, NEVERA)
    a.liquidar(cliente, c.esc)
    agendar(cliente, c, CELULAR)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    bien(acta(cliente, c, CELULAR))
    bien(cerrar(cliente, c, CELULAR, c.esc.eq.daniel))  # superadministrador: puede cerrar y podría aprobar
    assert desembolso(db, c).pedido_por == c.esc.eq.daniel.u.id
    ruta = f"/admin/finanzas/desembolsos/{c.rifa}/aprobacion"
    r = cliente.post(ruta, headers=c.esc.eq.daniel.h, json={"revisado": True})
    assert r.status_code in (403, 409), r.text
    bien(cliente.post(ruta, headers=c.esc.eq.camila.h, json={"revisado": True}))


def test_dos_personas_validan_a_la_vez_los_dos_ultimos(cliente, app, db) -> None:
    c = combo(cliente, db, (NEVERA, CELULAR))
    agendar(cliente, c, NEVERA, CELULAR)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    bien(acta(cliente, c, NEVERA))
    bien(acta(cliente, c, CELULAR))
    a.liquidar(cliente, c.esc)
    barrera = threading.Barrier(2)

    def valida(par):
        propio, (premio, quien) = TestClient(app), par
        barrera.wait(timeout=30)
        return cerrar(propio, c, premio, quien)

    with ThreadPoolExecutor(max_workers=2) as ex:
        rs = list(ex.map(valida, [(NEVERA, c.esc.eq.andrea), (CELULAR, c.esc.eq.daniel)]))
    assert [r.status_code for r in rs] == [200, 200], [r.text for r in rs]
    db.expire_all()
    assert db.get(Rifa, c.esc.rifa.id).estado == "premio_entregado"
    assert desembolso(db, c).estado == "por_aprobar"
    assert db.scalar(select(func.count()).where(TramiteOperador.tipo == "registrar_entrega")) == 1


def test_con_un_premio_entregado_el_resultado_no_se_corrige(cliente, db) -> None:
    c = combo(cliente, db)
    entregar(cliente, c, NEVERA)
    sid = db.scalar(select(entregas.Sorteo.id).where(entregas.Sorteo.rifa_id == c.esc.rifa.id))
    fuentes = [
        {
            "fuente": n,
            "nombre_fuente": f"Fuente {n}",
            "numero_premio_mayor": "5005",
            "serie": "117",
            "evidencia_ref": f"errata-{n}.png",
        }
        for n in (1, 2)
    ]
    r = cliente.post(
        f"/admin/sorteos/{sid}/correccion",
        headers=c.esc.eq.julian.h,
        json={"motivo_codigo": "fe_de_erratas", "motivo_detalle": "La lotería corrigió.", "fuentes": fuentes},
    )
    assert error(r, 409, "CORRECCION_NO_PERMITIDA")["detalles"]["premios_entregados"] == 1


# ---- Vivienda ------------------------------------------------------------------------------------------------------


def paso(cliente, c: Combo, cual: str, quien: a.Persona | None = None, premio: dict[str, Any] = APARTAMENTO, **d: Any):
    return cliente.put(
        f"/rifador/rifas/{c.rifa}/entrega/vivienda/{cual}",
        params={"premio": c.premios[premio["nombre"]]},
        headers=(quien or c.esc.rifador).h,
        json=d,
    )


def hoy(dias: int = 0) -> str:
    return (reloj.hoy_bogota() + timedelta(days=dias)).isoformat()


def radicada(cliente, c: Combo) -> None:
    """Escritura firmada y en registro: solo falta el certificado nuevo."""
    bien(paso(cliente, c, "tradicion", fecha=hoy(-3), archivo_ref="tradicion-nueva.pdf"))
    bien(paso(cliente, c, "cita", notaria="Notaría 5 de Cali", fecha=hoy(3), hora="10:00"))
    a.ir_a(reloj.ahora() + timedelta(days=3))
    bien(paso(cliente, c, "escritura", fecha=hoy(), numero="1234", archivo_ref="escritura.pdf"))
    bien(paso(cliente, c, "registro", fecha=hoy(), numero="2027-370-6-100", archivo_ref="registro.pdf"))


def test_la_vivienda_va_paso_a_paso(cliente, db) -> None:
    c = combo(cliente, db, (APARTAMENTO, CELULAR), cantidad=1000)
    error(paso(cliente, c, "escritura", fecha=hoy(), archivo_ref="x.pdf"), 409, "TRAMITE_FUERA_DE_ORDEN")
    error(paso(cliente, c, "tradicion", premio=CELULAR, fecha=hoy(), archivo_ref="x.pdf"), 409, "TRAMITE_NO_APLICA")
    error(paso(cliente, c, "tradicion", fecha=hoy(-40), archivo_ref="x.pdf"), 422, "TRAMITE_INVALIDO")
    error(paso(cliente, c, "tradicion", fecha=hoy()), 422, "ARCHIVO_REQUERIDO")
    error(paso(cliente, c, "cita", notaria="Notaría 5 de Cali", fecha=hoy(200), hora="10:00"), 422, "TRAMITE_INVALIDO")
    radicada(cliente, c)
    error(
        paso(cliente, c, "cita", notaria="Notaría 5 de Cali", fecha=hoy(3), hora="10:00"), 409, "ESCRITURA_YA_FIRMADA"
    )
    error(paso(cliente, c, "certificado", fecha=hoy(), archivo_ref="cert.pdf"), 422, "TRAMITE_INVALIDO")

    # Sin el certificado a nombre de quien ganó no hay acta, aunque la cita esté acordada.
    agendar(cliente, c, APARTAMENTO)
    a.ir_a(reloj.ahora() + timedelta(days=2))
    assert acta(cliente, c, APARTAMENTO, serial=None).status_code in (409, 422)
    bien(paso(cliente, c, "certificado", fecha=hoy(), archivo_ref="cert.pdf", a_nombre_de_quien_gano=True))
    bien(acta(cliente, c, APARTAMENTO, serial=None, tarjeta_propiedad_ref=None))
    gano = bien(
        cliente.get(f"/premios/{c.boleto}", params={"premio": c.premios[APARTAMENTO["nombre"]]}, headers=c.esc.laura.h)
    )
    assert {p["codigo"]: p["estado"] for p in gano["vivienda"]["pasos"]}["llaves"] == "hecho"
    assert "documentos" not in gano["vivienda"]
    d = bien(cerrar(cliente, c, APARTAMENTO))
    assert "van 1 de 2" in d["mensaje"] and "iPhone 17" in d["mensaje"]
    # Los documentos de una entrega no se borran.
    for ref in ("escritura.pdf", "cert.pdf", "foto-premio.jpg", f"dec-{APARTAMENTO['valor']}.pdf"):
        assert archivos.en_uso(db, ref), ref
    assert not archivos.en_uso(db, "otro.pdf")


def test_la_prorroga_se_da_una_vez_y_con_la_escritura_radicada(cliente, db) -> None:
    c = combo(cliente, db, (APARTAMENTO, CELULAR), cantidad=1000)
    donde = {"params": {"premio": c.premios[APARTAMENTO["nombre"]]}}
    ruta = f"/admin/entregas/{c.rifa}/prorroga"
    motivo = {"motivo_codigo": "registro_demorado", "motivo_detalle": "Registro va atrasado."}
    andrea = c.esc.eq.andrea.h
    error(cliente.post(ruta, headers=andrea, json=motivo, **donde), 409, "ESCRITURA_SIN_RADICAR")
    en_celular = {"params": {"premio": c.premios[CELULAR["nombre"]]}}
    error(cliente.post(ruta, headers=andrea, json=motivo, **en_celular), 409, "TRAMITE_NO_APLICA")
    radicada(cliente, c)
    for quien in (c.esc.rifador, c.esc.laura, c.esc.eq.camila, c.esc.eq.fiscal):
        assert cliente.post(ruta, headers=quien.h, json=motivo, **donde).status_code == 403
    db.execute(Rifa.__table__.update().values(poliza_vigente_hasta=reloj.hoy_bogota() + timedelta(days=30)))
    db.commit()
    error(cliente.post(ruta, headers=andrea, json=motivo, **donde), 409, "POLIZA_NO_CUBRE")
    db.execute(Rifa.__table__.update().values(poliza_vigente_hasta=reloj.hoy_bogota() + timedelta(days=400)))
    db.commit()
    antes = en_db(db, c)[APARTAMENTO["nombre"]].vence_en
    d = bien(cliente.post(ruta, headers=andrea, json=motivo, **donde))
    despues = en_db(db, c)[APARTAMENTO["nombre"]].vence_en
    assert (despues - antes).days in (d["vivienda"]["prorrogas"][0]["dias"], d["vivienda"]["prorrogas"][0]["dias"] - 1)
    assert despues > antes and "El plazo pasa al" in d["mensaje"]
    error(cliente.post(ruta, headers=andrea, json=motivo, **donde), 409, "PRORROGA_YA_DADA")


def test_solo_el_rifador_sube_los_papeles_de_la_vivienda(cliente, db) -> None:
    c = combo(cliente, db, (APARTAMENTO, CELULAR), cantidad=1000)
    otro = a.Persona(*f.crear_rifador(db))
    for quien in (otro, c.esc.laura, c.esc.eq.andrea):
        r = paso(cliente, c, "tradicion", quien, fecha=hoy(), archivo_ref="x.pdf")
        assert r.status_code in (403, 404), r.text


# ---- Pausa, plazo y prescripción ------------------------------------------------------------------------------------


def test_la_pausa_es_de_todo_el_combo(cliente, db) -> None:
    c = combo(cliente, db)
    ruta = f"/admin/entregas/{c.rifa}"
    bien(cliente.post(f"{ruta}/pausa", headers=c.esc.eq.andrea.h, json={"motivo": "Posible fraude en la compra"}))
    for p in (NEVERA, CELULAR):
        error(proponer(cliente, c, p), 409, "ENTREGA_PAUSADA")
    bien(cliente.post(f"{ruta}/reanudacion", headers=c.esc.eq.andrea.h, json={"motivo": "Se revisó y está bien"}))
    bien(proponer(cliente, c, NEVERA))


def test_un_premio_atrasado_no_atrasa_a_los_demas(cliente, db) -> None:
    c = combo(cliente, db, (APARTAMENTO, CELULAR), cantidad=1000)
    a.ir_a(reloj.ahora() + timedelta(days=31))
    assert entregas.trabajo_vencer_entregas(db) == 1
    filas = en_db(db, c)
    assert filas[CELULAR["nombre"]].vencida_en and not filas[APARTAMENTO["nombre"]].vencida_en
    r = cliente.post(
        f"/admin/entregas/{c.rifa}/incumplimiento",
        params={"premio": c.premios[CELULAR["nombre"]]},
        headers=c.esc.eq.andrea.h,
        json={"motivo_codigo": "entrega_vencida", "motivo_detalle": "No entregó el celular a tiempo"},
    )
    bien(r)
    filas = en_db(db, c)
    assert filas[CELULAR["nombre"]].incumplimiento and not filas[APARTAMENTO["nombre"]].incumplimiento


def test_sin_reclamar_prescriben_todos_y_se_avisa_una_vez(cliente, db) -> None:
    c = combo(cliente, db, verificar=False)
    limite = next(iter(en_db(db, c).values())).plazo_reclamo
    a.ir_a(limite + timedelta(days=1))
    assert entregas.trabajo_vencer_entregas(db) == 3
    assert {e.estado for e in en_db(db, c).values()} == {"prescrita"}
    error(cliente.post(f"/premios/{c.boleto}/codigo", headers=c.esc.laura.h), 409, "CODIGO_NO_DISPONIBLE")


def test_el_reporte_trae_una_fila_por_premio(cliente, db) -> None:
    c = combo(cliente, db)
    entregar(cliente, c, NEVERA)
    filas = bien(cliente.get("/admin/entregas/reporte-premios", headers=c.esc.eq.andrea.h))["items"]
    assert [x["premio"] for x in filas] == [NEVERA["nombre"], TELEVISOR["nombre"], CELULAR["nombre"]]
    assert [x["premio_orden"] for x in filas] == [1, 2, 3]
    fiscal = proveedores.obtener("entregas").premios(db, c.esc.rifa.id)
    assert [p["estado"] for p in fiscal] == ["validada", "por_coordinar", "por_coordinar"]


@pytest.mark.nivel("verificada")
def test_en_verificada_tambien_espera_a_todos_y_no_hay_operador(cliente, db) -> None:
    c = combo(cliente, db, (NEVERA, CELULAR), nivel="verificada")
    entregar(cliente, c, NEVERA)
    a.liquidar(cliente, c.esc)
    d = bien(cliente.get(f"/admin/finanzas/desembolsos/{c.rifa}", headers=c.esc.eq.camila.h))
    assert d["estado"] == "retenido" and desembolso(db, c).estado == "retenido_entrega"
    entregar(cliente, c, CELULAR)
    assert desembolso(db, c).estado == "por_aprobar"
    assert db.scalar(select(func.count()).select_from(TramiteOperador)) == 0
