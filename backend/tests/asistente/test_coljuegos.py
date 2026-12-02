"""Coljuegos 2025 (docs/coljuegos/PLAN.md, bloque a): la compra guiada no es un atajo alrededor de ningún control.

Cada prueba compara el camino del asistente con la compra normal del núcleo, o cambia un parámetro y revisa que el
asistente lo siga. A-08 ubicación · A-05 registro · A-04 edad · A-03 reserva · A-01 cierre · A-06 sesión única ·
y que ninguna cifra de reglas esté escrita a mano.
"""

import ast
import json
import re
import uuid
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select, text

from app.core import reloj
from app.modulos import asistente
from app.modulos.asistente.modelos import Accion, EstadoAccion
from app.modulos.boletos.modelos import Reserva
from app.modulos.jugadores import servicio as jugadores
from app.modulos.jugadores.modelos import DatosJugador, UbicacionCompra
from app.modulos.rifas.modelos import Rifa
from tests.asistente.conftest import bloques, confirmar, conversar, preguntar
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a

MEDELLIN = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 25}


def _escenario(db, **k):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, **k)
    laura, token = crear_usuario(db)
    return rifa, laura, token


def _proponer(cliente, token, rifa, numero="0427") -> dict:
    conv = conversar(cliente, token)
    return preguntar(cliente, token, conv, f"Quiero el {numero} de la {rifa.codigo}").json()


def _accion(m: dict) -> str:
    return bloques(m, "resumen_compra")[0]["accion_id"]


def _param(db, clave: str, valor) -> None:
    db.execute(
        text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = :c"), {"v": json.dumps(valor), "c": clave}
    )
    db.commit()


def _reservas(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Reserva)) or 0


# ---- A-08 · ubicación de la compra --------------------------------------------------------------------------------


def _ubicacion_de(db, reserva_id) -> UbicacionCompra:
    db.expire_all()
    return db.scalar(select(UbicacionCompra).where(UbicacionCompra.reserva_id == reserva_id))


def test_a08_la_compra_guiada_guarda_la_misma_ubicacion_que_la_compra_normal(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    # Compra normal (C4) con ubicación.
    normal = cliente.post(
        f"/rifas/{rifa.codigo}/reservas", json={"numeros": [1], "ubicacion": MEDELLIN}, headers=cabeceras(token)
    )
    assert normal.status_code == 201, normal.text
    # Compra guiada (C31) con el mismo objeto.
    r = cliente.post(
        f"/asistente/acciones/{_accion(_proponer(cliente, token, rifa))}/confirmacion",
        json={"confirmo": True, "ubicacion": MEDELLIN},
        headers=cabeceras(token),
    )
    assert r.status_code == 200, r.text
    a, b = _ubicacion_de(db, normal.json()["id"]), _ubicacion_de(db, r.json()["reserva"]["id"])
    campos = (
        "etapa",
        "usuario_id",
        "latitud",
        "longitud",
        "precision_m",
        "municipio",
        "metodo",
        "sin_ubicacion",
        "motivo",
    )
    assert {c: getattr(a, c) for c in campos} == {c: getattr(b, c) for c in campos}
    assert b.etapa == "reserva" and b.usuario_id == laura.id and float(b.latitud) == MEDELLIN["latitud"]
    assert b.sin_ubicacion is False


def test_a08_sin_ubicacion_queda_la_misma_marca_que_la_compra_normal(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    normal = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [2]}, headers=cabeceras(token)).json()
    guiada = confirmar(cliente, token, _accion(_proponer(cliente, token, rifa))).json()
    a, b = _ubicacion_de(db, normal["id"]), _ubicacion_de(db, guiada["reserva"]["id"])
    assert (a.sin_ubicacion, a.motivo) == (b.sin_ubicacion, b.motivo) == (True, "no_enviada_en_ensayo")


def test_a08_si_la_ubicacion_es_obligatoria_tampoco_se_salta(cliente, db, monkeypatch) -> None:
    rifa, _, token = _escenario(db)
    monkeypatch.setattr(jugadores, "ubicacion_obligatoria", lambda db: True)
    normal = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [3]}, headers=cabeceras(token))
    accion = _accion(_proponer(cliente, token, rifa))
    guiada = confirmar(cliente, token, accion)
    assert normal.status_code == guiada.status_code == 422
    assert normal.json()["error"]["codigo"] == guiada.json()["error"]["codigo"] == "UBICACION_REQUERIDA"
    assert _reservas(db) == 0
    db.expire_all()
    assert db.get(Accion, uuid.UUID(accion)).estado == EstadoAccion.PENDIENTE  # puede reintentar con el permiso dado
    r = cliente.post(
        f"/asistente/acciones/{accion}/confirmacion",
        json={"confirmo": True, "ubicacion": MEDELLIN},
        headers=cabeceras(token),
    )
    assert r.status_code == 200 and _reservas(db) == 1


def test_a08_el_bloque_de_pago_pide_la_ubicacion_otra_vez(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    c = confirmar(cliente, token, _accion(_proponer(cliente, token, rifa))).json()
    pasarela = bloques(c["mensaje"], "pasarela")[0]
    assert "ubicacion" in pasarela["pagar"]["cuerpo"]


# ---- A-05 · registro completo antes de comprar ---------------------------------------------------------------------


def test_a05_sin_registro_de_jugador_no_hay_resumen_ni_reserva(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    db.execute(DatosJugador.__table__.delete().where(DatosJugador.usuario_id == laura.id))
    db.commit()
    m = _proponer(cliente, token, rifa)
    assert not bloques(m, "resumen_compra")
    [reg] = bloques(m, "completar_registro")
    assert reg["codigo_error"] == "DATOS_JUGADOR_INCOMPLETOS"
    assert reg["acciones"][0]["destino"] == "registro_jugador"
    assert m["texto"].startswith("Antes de tu primera compra completa tu registro de jugador")


def test_a05_si_el_registro_se_cae_entre_el_resumen_y_el_toque_no_reserva(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    accion = _accion(_proponer(cliente, token, rifa))
    db.execute(DatosJugador.__table__.delete().where(DatosJugador.usuario_id == laura.id))
    db.commit()
    r = confirmar(cliente, token, accion)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DATOS_JUGADOR_INCOMPLETOS"
    assert _reservas(db) == 0


def test_a05_registro_por_actualizar_tambien_frena(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    datos = db.get(DatosJugador, laura.id)
    datos.confirmado_en = reloj.ahora() - timedelta(days=400)
    db.commit()
    m = _proponer(cliente, token, rifa)
    assert bloques(m, "completar_registro")[0]["codigo_error"] == "DATOS_JUGADOR_POR_ACTUALIZAR"
    assert not bloques(m, "resumen_compra")


# ---- A-04 · edad con la fecha de nacimiento -------------------------------------------------------------------------


def test_a04_quien_cumple_la_edad_manana_no_compra_hoy(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    menor, token = crear_usuario(db, nombres="Pao", apellidos="Vélez")
    hoy = reloj.hoy_bogota()
    manana = hoy + timedelta(days=1)
    datos = db.get(DatosJugador, menor.id)
    datos.fecha_nacimiento = date(manana.year - 18, manana.month, manana.day)
    db.commit()
    m = _proponer(cliente, token, rifa)
    assert not bloques(m, "resumen_compra")
    assert "18 años o más" in m["texto"]


def test_a04_la_edad_sale_del_parametro(cliente, db) -> None:
    rifa, laura, token = _escenario(db)
    _param(db, "edad_minima", 21)
    datos = db.get(DatosJugador, laura.id)
    datos.fecha_nacimiento = date(reloj.hoy_bogota().year - 20, 1, 1)
    db.commit()
    m = _proponer(cliente, token, rifa)
    assert "21 años o más" in m["texto"] and not bloques(m, "resumen_compra")


# ---- A-03 · reserva de 10 minutos del núcleo -----------------------------------------------------------------------


def test_a03_el_plazo_de_la_reserva_es_el_del_parametro_no_uno_propio(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    _param(db, "reserva_minutos", 7)
    m = _proponer(cliente, token, rifa)
    assert "7:00 minutos" in bloques(m, "resumen_compra")[0]["pregunta"]
    c = confirmar(cliente, token, _accion(m)).json()
    assert 6 * 60 < c["reserva"]["segundos_restantes"] <= 7 * 60
    db.expire_all()
    reserva = db.get(Reserva, c["reserva"]["id"])
    normal = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [9]}, headers=cabeceras(token)).json()
    assert abs(normal["segundos_restantes"] - c["reserva"]["segundos_restantes"]) <= 5
    assert reserva is not None


# ---- A-01 · cierre de ventas ---------------------------------------------------------------------------------------


def test_a01_despues_del_cierre_no_propone_ni_reserva(cliente, db) -> None:
    rifa, _, token = _escenario(db)
    fila = db.get(Rifa, rifa.id)
    fila.cierre_ventas_en = reloj.ahora() + timedelta(minutes=5)
    db.commit()
    accion = _accion(_proponer(cliente, token, rifa))  # antes del cierre: hay resumen
    ir_a(reloj.ahora() + timedelta(minutes=6))  # la propuesta (15 min) sigue viva; las ventas ya cerraron
    r = confirmar(cliente, token, accion)
    normal = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [11]}, headers=cabeceras(token))
    assert r.status_code == normal.status_code == 409
    assert r.json()["error"]["codigo"] == normal.json()["error"]["codigo"] == "VENTAS_CERRADAS"
    assert _reservas(db) == 0
    m = _proponer(cliente, token, rifa, "0012")
    assert not bloques(m, "resumen_compra")
    assert m["texto"].startswith("Las ventas de esta rifa cerraron el")


# ---- A-06 · una sola sesión ---------------------------------------------------------------------------------------


def _ingresar(cliente, correo: str) -> str:
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": correo}).status_code in (200, 201, 202)
    buzon = cliente.get("/ensayo/buzon", params={"destino": correo, "canal": "correo"}).json()
    codigo = re.search(r"\b(\d{6})\b", buzon[0]["cuerpo"]).group(1)
    r = cliente.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": correo, "codigo": codigo, "app": "compradores"}
    )
    assert r.status_code in (200, 201), r.text
    return r.json()["token"]


def test_a06_la_sesion_reemplazada_no_sirve_para_el_asistente(cliente, db) -> None:
    rifa, laura, _ = _escenario(db)
    viejo = _ingresar(cliente, laura.correo)
    conv = conversar(cliente, viejo)
    accion = _accion(preguntar(cliente, viejo, conv, f"Quiero el 0427 de la {rifa.codigo}").json())
    nuevo = _ingresar(cliente, laura.correo)  # entra desde otro dispositivo
    for r in (
        preguntar(cliente, viejo, conv, "hola"),
        confirmar(cliente, viejo, accion),
        cliente.get(f"/asistente/conversaciones/{conv}", headers=cabeceras(viejo)),
    ):
        assert r.status_code == 401 and r.json()["error"]["codigo"] == "SESION_REEMPLAZADA"
    assert _reservas(db) == 0
    assert confirmar(cliente, nuevo, accion).status_code == 200  # con la sesión vigente sí


# ---- Ninguna cifra de reglas escrita a mano ------------------------------------------------------------------------


def test_los_textos_de_reglas_siguen_a_los_parametros(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    borrador = crear_rifa(db, rifador, estado="borrador")
    fila = db.get(Rifa, borrador.id)
    fila.parametros_congelados = None  # un borrador aún no ha pagado: usa los vigentes
    db.commit()
    en_venta = crear_rifa(db, rifador)
    _param(db, "premio_minimo_pb", 3500)
    _param(db, "edad_minima", 21)
    p = cliente.get("/asistente/presentacion?app=rifadores", headers=cabeceras(token_r)).json()
    assert p["inicio"][0] == "Explícame la regla del 35 %"
    conv = conversar(cliente, token_r, "rifadores", {"rifa_codigo": borrador.codigo})
    m = preguntar(cliente, token_r, conv, "Explícame la regla").json()
    calc = bloques(m, "calculo")[0]
    assert calc["titulo"] == "Regla del 35 %"
    assert m["texto"].startswith("El premio debe valer al menos el 35 % del total emitido.")
    conv2 = conversar(cliente, token_r, "rifadores", {"rifa_codigo": en_venta.codigo})
    g = bloques(preguntar(cliente, token_r, conv2, "Hazme un guion").json(), "guion")[0]
    assert "mayores de 21" in g["tramos"][-1]["dices"]
    _, token = crear_usuario(db, nombres="Caro", apellidos="Gómez")
    t = bloques(preguntar(cliente, token, conversar(cliente, token), "Busco motos").json(), "tarjeta_rifa")[0]
    assert t["juego_responsable"] == "Juega con responsabilidad · +21 · Aplican condiciones"


_CIFRAS_DE_REGLAS = re.compile(
    r"\d+ ?%|\+\d{2}\b|mayores de \d+|\d+ (?:minutos|horas|días|dias|meses|años|MB)\b|\d+:\d{2} minutos"
)


def test_no_hay_cifras_de_reglas_escritas_a_mano_en_el_codigo() -> None:
    """Revisa cada texto literal del módulo (sin docstrings): ningún porcentaje, edad, plazo ni tope fijo."""
    carpeta = Path(asistente.__file__).parent
    hallazgos = []
    for archivo in sorted(carpeta.glob("*.py")):
        arbol = ast.parse(archivo.read_text(encoding="utf-8"))
        docstrings = {
            id(n.body[0].value)
            for n in ast.walk(arbol)
            if isinstance(n, (ast.Module, ast.FunctionDef, ast.ClassDef))
            and n.body
            and isinstance(n.body[0], ast.Expr)
            and isinstance(n.body[0].value, ast.Constant)
        }
        for nodo in ast.walk(arbol):
            es_texto = isinstance(nodo, ast.Constant) and isinstance(nodo.value, str) and id(nodo) not in docstrings
            # registro.py declara los parámetros (su descripción dice el valor): es la fuente, no un texto de reglas.
            if es_texto and archivo.name != "registro.py" and _CIFRAS_DE_REGLAS.search(nodo.value):
                hallazgos.append(f"{archivo.name}:{nodo.lineno}: {nodo.value[:60]}")
    assert hallazgos == []


@pytest.mark.parametrize("clave", ["reserva_minutos", "edad_minima", "premio_minimo_pb", "max_numeros_por_compra"])
def test_los_parametros_que_usa_existen(db, clave) -> None:
    assert db.execute(text("SELECT 1 FROM parametros WHERE clave = :c"), {"c": clave}).scalar() == 1
