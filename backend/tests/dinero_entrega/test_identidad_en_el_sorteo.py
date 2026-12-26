"""R15: en qué va la identidad de quien ganó, leída de la entrega y no de un texto fijo."""

from datetime import timedelta
from typing import Any

from app.core import proveedores, reloj
from tests.dinero_entrega import ayudas as dinero
from tests.fabricas import ir_a


def _ganador(cliente: Any, esc: dinero.Escenario) -> dict[str, Any]:
    r = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/sorteo", headers=esc.rifador.h)
    assert r.status_code == 200, r.text
    assert "1000004821" not in r.text
    return r.json()["ganador_entrega"]


def _hechos(g: dict[str, Any]) -> list[str]:
    return [h["paso"] for h in g["linea_tiempo"] if h["estado"] == "hecho"]


def test_verificada_se_dice_verificada(cliente, db) -> None:
    esc = dinero.escenario(cliente, db, vendidos_extra=5)
    dinero.sortear(cliente, db, esc)
    g = _ganador(cliente, esc)
    assert g["verificacion_identidad"] == "pendiente" and g["notificado_en"]
    assert g["verificacion_identidad_texto"] == "Todavía no verifica su identidad"
    assert _hechos(g) == ["resultado_publicado", "ganador_notificado"]

    boleto = dinero.boleto_ganador(cliente, esc)
    assert dinero.verificar(cliente, esc, boleto).status_code == 200
    g = _ganador(cliente, esc)
    assert g["verificacion_identidad"] == "verificada" and g["identidad_verificada_en"]
    assert g["verificacion_identidad_texto"] == "Identidad verificada"
    assert len(_hechos(g)) == 4


def test_en_revision_y_rechazada(cliente, db) -> None:
    esc = dinero.escenario(cliente, db, vendidos_extra=5)
    dinero.sortear(cliente, db, esc)
    boleto = dinero.boleto_ganador(cliente, esc)
    assert dinero.verificar(cliente, esc, boleto, "rechazada", motivo_codigo="foto_borrosa").status_code == 200
    g = _ganador(cliente, esc)
    assert g["verificacion_identidad"] == "rechazada" and g["identidad_verificada_en"] is None
    assert dinero.verificar(cliente, esc, boleto, "en_revision").status_code == 200
    g = _ganador(cliente, esc)
    assert (g["verificacion_identidad"], g["verificacion_identidad_texto"]) == ("pendiente", "Verificando identidad")
    assert _hechos(g)[-1] == "verificando_identidad"


def test_en_persona_no_se_da_por_verificada_antes_de_ver_la_cedula(cliente, db) -> None:
    esc = dinero.escenario(cliente, db, vendidos_extra=5)
    dinero.sortear(cliente, db, esc)
    boleto = dinero.boleto_ganador(cliente, esc)
    r = dinero.verificar(cliente, esc, boleto, biometria_autorizada=False)
    assert r.status_code == 200, r.text
    g = _ganador(cliente, esc)
    assert g["verificacion_identidad"] == "pendiente"
    assert g["verificacion_identidad_texto"] == "Muestra su cédula el día de la entrega"

    assert dinero.proponer(cliente, esc).status_code == 200
    h = {"headers": esc.laura.h}
    assert cliente.post(f"/premios/{boleto}/entrega/aceptacion", json={"direccion": "Cl 1 # 2-3"}, **h).is_success
    ir_a(reloj.ahora() + timedelta(days=2))
    acta = dinero.con_codigo(cliente, esc, cedula_vista_en_persona=True)
    r = cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=acta)
    assert r.status_code == 200, r.text
    g = _ganador(cliente, esc)
    assert g["verificacion_identidad"] == "verificada" and g["identidad_verificada_en"]


def test_entregas_a_tiempo(cliente, db) -> None:
    entregas = proveedores.obtener("entregas")
    esc = dinero.escenario(cliente, db, vendidos_extra=5)
    dinero.sortear(cliente, db, esc)
    dinero.hasta_acta(cliente, db, esc)
    assert entregas.a_tiempo(db, esc.rifador.u.id) == {"a_tiempo": 0, "total": 0}  # el acta aún no está validada
    dinero.cerrar_entrega(cliente, esc)
    db.expire_all()
    assert entregas.a_tiempo(db, esc.rifador.u.id) == {"a_tiempo": 1, "total": 1}
    perfil = cliente.get(f"/rifadores/{esc.rifador.u.codigo}/perfil").json()
    assert perfil["entregas_a_tiempo"] == {"cuantos": 1, "total": 1, "texto": "1 de 1 a tiempo"}

    from app.modulos.dinero_entrega import por_premio

    e = por_premio.activas(db, esc.rifa.id)[0]
    e.vence_en = reloj.ahora() - timedelta(days=5)
    db.commit()
    assert entregas.a_tiempo(db, esc.rifador.u.id) == {"a_tiempo": 0, "total": 1}
