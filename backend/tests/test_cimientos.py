"""Cimientos: entorno, parámetros, reglas de dinero, bitácora y máquinas de estados."""

import base64

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.dinero import formato_pb, formato_pesos, porcentaje
from app.core.errores import TransicionNoPermitida
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import MAQUINA_BOLETO, MAQUINA_RESERVA
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos.modelos import MAQUINA_PAGO
from app.modulos.rifas import reglas
from app.modulos.rifas.modelos import MAQUINA_RIFA, EstadoRifa


def test_entorno_expone_la_banda_de_ensayo(cliente):
    r = cliente.get("/entorno")
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["entorno"] == "ensayo"
    assert cuerpo["banda"] == {"visible": True, "texto": "Entorno de ensayo · Ninguna compra es real"}
    assert cuerpo["modo_operador"] == "simulado"


def test_parametros_traen_su_fuente(cliente):
    r = cliente.get("/parametros")
    assert r.status_code == 200
    por_clave = {p["clave"]: p for p in r.json()["parametros"]}
    assert por_clave["derechos_explotacion_pb"]["fuente"] == "ley"
    assert por_clave["derechos_explotacion_pb"]["texto"] == "14 %"
    assert por_clave["premio_minimo_pb"]["valor"] == 3000
    assert por_clave["comision_plataforma_pb"]["fuente"] == "supuesto"
    assert por_clave["pasarela_pb"]["texto"] == "2,9 %"
    assert all(p["fuente"] in ("ley", "supuesto") for p in r.json()["parametros"])
    tamanos = {t["cantidad"]: t for t in r.json()["tamanos_rifa"]}
    assert set(tamanos) == {100, 1000, 10_000, 100_000}
    assert tamanos[1000]["estado"] == "habilitado" and tamanos[1000]["fuente"] == "ley"
    assert tamanos[100_000]["estado"] == "por_validar" and tamanos[100_000]["fuente"] == "supuesto"
    assert tamanos[100_000]["disponible_para_crear"] is True  # en ensayo se puede
    assert (tamanos[100]["primer_numero"], tamanos[100]["ultimo_numero"]) == ("0000", "0099")
    assert (tamanos[100_000]["primer_numero"], tamanos[100_000]["ultimo_numero"]) == ("00000", "99999")


def test_dinero_es_entero_y_redondea_al_peso():
    assert porcentaje(80_000_000, 1400) == 11_200_000
    assert porcentaje(72_000_000, 290) == 2_088_000
    assert porcentaje(1, 5000) == 1  # mitades hacia arriba
    with pytest.raises(TypeError):
        porcentaje(80_000_000.0, 1400)  # type: ignore[arg-type]
    assert formato_pesos(18_240_000) == "$ 18.240.000"
    assert formato_pb(290) == "2,9 %"


def test_cuentas_del_ejemplo_de_la_moto(db):
    """Moto Yamaha MT-03 2027: premio $ 32.000.000, 1.000 boletos a $ 80.000 → pago previo $ 18.240.000."""
    params = catalogo.parametros(db)
    previo = reglas.pago_previo(params, 1000, 80_000, 32_000_000)
    assert (previo.derechos, previo.comision, previo.poliza) == (11_200_000, 6_400_000, 640_000)
    assert previo.total == 18_240_000

    sim = reglas.simular(params, 1000, 80_000, 32_000_000)
    todo, parcial = sim["escenarios"]
    assert todo["desembolso"] == 77_680_000 and todo["te_quedan"] == 59_440_000
    assert todo["ganancia_estimada"] == 27_440_000
    assert parcial["boletos_vendidos"] == 600
    assert parcial["devolucion_derechos"] == 4_480_000 and parcial["devolucion_comision"] == 2_560_000
    assert parcial["desembolso"] == 53_648_000 and parcial["te_quedan"] == 35_408_000

    cierre = reglas.liquidar(params, 80_000, 900, 32_000_000, 11_200_000, 6_400_000, 640_000)
    assert cierre.costo_pasarela == 2_088_000
    assert cierre.devolucion_derechos == 1_120_000 and cierre.devolucion_comision == 640_000
    assert cierre.desembolso == 71_672_000


def test_regla_del_premio_minimo(db):
    params = catalogo.parametros(db)
    ok = reglas.regla_40(params, 1000, 80_000, 24_000_000)
    assert ok.cumple and ok.premio_minimo == 24_000_000 and ok.precio_maximo == 80_000
    malo = reglas.regla_40(params, 1000, 120_000, 32_000_000)
    assert not malo.cumple and malo.premio_minimo == 36_000_000
    assert malo.mensaje() == (
        "Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. "
        "Baja el precio o la cantidad de boletos."
    )
    assert len(reglas.simular(params, 1000, 120_000, 32_000_000)["escenarios"]) == 2  # las cuentas salen igual
    assert reglas.regla_40(params, 10_000, 80_000, 32_000_000).premio_minimo == 240_000_000


def test_cifras_ganadoras_por_tamano(db):
    params = catalogo.parametros(db)
    assert catalogo.cifras_para(params, 100) == 2
    assert catalogo.cifras_para(params, 1000) == 3
    assert catalogo.cifras_para(params, 10_000) == 4
    assert catalogo.cifras_para(params, 100_000) == 5
    with pytest.raises(Exception, match=r"100, 1\.000"):
        catalogo.cifras_para(params, 500)


@pytest.mark.parametrize(
    ("cantidad", "numero", "serie", "ganador", "texto"),
    [
        (100, "5427", "117", 27, "0027"),
        (1000, "5427", "117", 427, "0427"),
        (10_000, "5427", "117", 5427, "5427"),
        (100_000, "5427", "117", 75427, "75427"),
        (100_000, "0003", "450", 3, "00003"),  # serie terminada en 0: ganador 00003
        (100_000, "9999", "009", 99999, "99999"),
    ],
)
def test_numero_ganador_segun_el_tamano(db, cantidad, numero, serie, ganador, texto):
    params = catalogo.parametros(db)
    regla = catalogo.regla_para(params, cantidad)
    assert catalogo.numero_ganador(regla, numero, serie) == ganador
    assert catalogo.formato_numero(params, cantidad, ganador) == texto


def test_resultado_incompleto_se_rechaza(db):
    regla = catalogo.regla_para(catalogo.parametros(db), 100_000)
    with pytest.raises(Exception, match="serie"):
        catalogo.numero_ganador(regla, "5427", "17")
    with pytest.raises(Exception, match="4 cifras"):
        catalogo.numero_ganador(regla, "427", "117")


def test_tamanos_por_validar_solo_fuera_de_produccion(db, monkeypatch):
    from app.core import config

    assert catalogo.tamano_para_crear(db, 100_000).estado == "por_validar"
    prod = config.Settings(
        entorno="produccion",
        modo_operador="aliado",
        pasarela_secreto="x" * 32,
        secreto_app="y" * 32,
        banco_secreto="z" * 32,
        boveda_claves="uno:" + base64.b64encode(b"1" * 32).decode(),
    )
    monkeypatch.setattr(catalogo, "obtener_settings", lambda: prod)
    with pytest.raises(Exception, match=r"100, 1\.000 o|100, 1\.000, 10\.000"):
        catalogo.tamano_para_crear(db, 100_000)
    assert catalogo.tamano_para_crear(db, 10_000).cantidad == 10_000


def test_rifa_de_100000_numeros_se_crea_y_reserva_rapido(db):
    """Almacenamiento denso (una fila por número): crear 100.000 filas y reservar por clave primaria."""
    import time

    from sqlalchemy import text as sql

    from tests.fabricas import crear_rifa, crear_rifador

    rifador, _ = crear_rifador(db)
    inicio = time.perf_counter()
    rifa = crear_rifa(db, rifador, cantidad=100_000, precio=5_000, valor_premio=200_000_000)
    creacion = time.perf_counter() - inicio
    assert db.scalar(sql("SELECT count(*) FROM numeros_rifa WHERE rifa_id = :r"), {"r": rifa.id}) == 100_000
    inicio = time.perf_counter()
    tomados = db.execute(
        sql(
            "UPDATE numeros_rifa SET estado = 'vendido' WHERE rifa_id = :r AND numero = ANY(:ns) "
            "AND estado = 'disponible' RETURNING numero"
        ),
        {"r": rifa.id, "ns": [75427, 3, 99999]},
    ).all()
    reserva = time.perf_counter() - inicio
    db.rollback()
    assert len(tomados) == 3
    # Referencia medida en el equipo del usuario: ver docs/ENTREGA-backend.md. Margen amplio por Docker en Windows.
    assert creacion < 60 and reserva < 2, (creacion, reserva)


def test_maquinas_de_estados_rechazan_transiciones_no_permitidas():
    MAQUINA_RIFA.validar(EstadoRifa.BORRADOR, EstadoRifa.EN_REVISION)
    with pytest.raises(TransicionNoPermitida):
        MAQUINA_RIFA.validar(EstadoRifa.BORRADOR, EstadoRifa.EN_VENTA)
    with pytest.raises(TransicionNoPermitida):
        MAQUINA_RIFA.validar(EstadoRifa.LIQUIDADA, EstadoRifa.EN_VENTA)
    with pytest.raises(TransicionNoPermitida):
        MAQUINA_RESERVA.validar("vencida", "pagada")
    with pytest.raises(TransicionNoPermitida):
        MAQUINA_PAGO.validar("rechazado", "aprobado")
    with pytest.raises(TransicionNoPermitida):
        MAQUINA_BOLETO.validar("anulado", "vigente")


def test_bitacora_solo_agrega_y_encadena(db):
    auditoria.registrar(db, "prueba.uno", "prueba", "1", None, {"a": 1})
    auditoria.registrar(db, "prueba.dos", "prueba", "2", None, {"b": 2})
    db.commit()
    assert auditoria.verificar_cadena(db)["integra"] is True
    with pytest.raises(DBAPIError, match="solo admite agregar"):
        db.execute(text("UPDATE eventos_auditoria SET accion = 'alterada'"))
    db.rollback()
    with pytest.raises(DBAPIError, match="solo admite agregar"):
        db.execute(text("DELETE FROM eventos_auditoria"))
    db.rollback()


def test_error_con_formato_unico(cliente):
    r = cliente.get("/no-existe")
    assert r.status_code == 404
    assert r.json() == {
        "error": {"codigo": "NO_ENCONTRADO", "mensaje": "No encontramos lo que buscas.", "detalles": {}}
    }
    r = cliente.post("/acceso/codigos", json={"canal": "fax"})
    assert r.status_code == 422
    assert r.json()["error"]["codigo"] == "DATOS_INVALIDOS"


def test_fechas_validas_a_mas_de_30_dias(cliente, db):
    from datetime import date, timedelta

    from app.core import reloj

    r = cliente.get("/loterias/medellin/fechas")
    assert r.status_code == 200
    fechas = [date.fromisoformat(f["fecha"]) for f in r.json()]
    hoy = reloj.hoy_bogota()
    # Viernes; si es festivo, el día hábil al que se corre.
    assert all(date.fromisoformat(f["en_vez_de"] or f["fecha"]).weekday() == 4 for f in r.json())
    assert fechas[0] > hoy + timedelta(days=30)
    assert fechas[0] - timedelta(days=11) <= hoy + timedelta(days=30)
