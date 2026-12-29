"""La compra guiada cumple las reglas del 24/12/2026: compra mínima y lugar de venta."""

from sqlalchemy import func, select

from app.modulos.asistente.modelos import Accion, EstadoAccion
from app.modulos.boletos.modelos import Reserva
from tests.asistente.conftest import bloques, conversar, preguntar
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario

MEDELLIN = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 12}
BOGOTA = {"latitud": 4.6493, "longitud": -74.0617, "precision_m": 12}


def _resumen(cliente, token, texto="Quiero un boleto de la moto. ¿Está libre el 0427?"):
    m = preguntar(cliente, token, conversar(cliente, token), texto).json()
    return m, bloques(m, "resumen_compra")


def _confirmar(cliente, token, accion_id, ubicacion=None):
    cuerpo = {"confirmo": True, **({"ubicacion": ubicacion} if ubicacion else {})}
    return cliente.post(f"/asistente/acciones/{accion_id}/confirmacion", json=cuerpo, headers=cabeceras(token))


def test_no_propone_menos_de_la_compra_minima(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    crear_rifa(db, rifador, precio=2_000, valor_premio=1_000_000, compra_minima=5)
    _, token = crear_usuario(db)
    m, resumen = _resumen(cliente, token)
    assert resumen == [] and "compra mínima es de 5 boletos" in m["texto"]
    assert db.scalar(select(func.count()).select_from(Reserva)) == 0


def test_dice_donde_se_vende_y_comprueba_el_lugar_al_confirmar(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    crear_rifa(db, rifador, lugar=("departamento", ["05"]))
    _, token = crear_usuario(db)
    _, [resumen] = _resumen(cliente, token)
    filas = {f["etiqueta"]: f["valor"] for f in resumen["filas"]}
    assert filas["Solo se vende en"] == "Antioquia"
    r = _confirmar(cliente, token, resumen["accion_id"], BOGOTA)
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "FUERA_DEL_LUGAR_DE_VENTA"
    # La propuesta sigue viva: con la ubicación correcta se confirma.
    assert db.scalar(select(Accion.estado)) == EstadoAccion.PENDIENTE
    r = _confirmar(cliente, token, resumen["accion_id"], MEDELLIN)
    assert r.status_code == 200 and r.json()["reserva"]["numeros_texto"] == ["0427"], r.text


def test_no_recomienda_rifas_que_no_se_venden_donde_vive(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    crear_rifa(db, rifador, lugar=("departamento", ["05"]))
    _, de_bogota = crear_usuario(db, municipio="11001")
    _, de_medellin = crear_usuario(db)
    pregunta = "¿Qué rifas de motos hay?"
    assert bloques(preguntar(cliente, de_bogota, conversar(cliente, de_bogota), pregunta).json(), "tarjeta_rifa") == []
    [t] = bloques(preguntar(cliente, de_medellin, conversar(cliente, de_medellin), pregunta).json(), "tarjeta_rifa")
    assert t["compra_minima"] == 1 and t["lugar"]["texto"] == "Antioquia" and t["puede_comprar_aqui"] is True


# ---- «Quiero 1 boleto…» y «¿Por qué no puedo comprar…?» -----------------------------------------------------------


def _audifonos(db, **k):
    return crear_rifa(db, crear_rifador(db)[0], nombre="Audífonos Sony", precio=2_000, valor_premio=1_000_000, **k)


def test_quiero_un_boleto_explica_el_minimo_con_total_y_numeros_libres(cliente, db) -> None:
    rifa = _audifonos(db, compra_minima=5)
    _, token = crear_usuario(db)
    m, [resumen] = _resumen(cliente, token, "Quiero 1 boleto de los audifonos")
    assert m["texto"] == "«Audífonos Sony» se compra desde 5 boletos. Son $ 10.000 en total. Estos 5 están libres:"
    assert len(set(resumen["numeros_texto"])) == 5 and resumen["total"] == 10_000
    # Mostrar no reserva: hace falta el botón.
    assert db.scalar(select(func.count()).select_from(Reserva)) == 0
    assert db.scalar(select(Accion.estado)) == EstadoAccion.PENDIENTE
    r = _confirmar(cliente, token, resumen["accion_id"], MEDELLIN)
    assert r.status_code == 200 and r.json()["reserva"]["numeros_texto"] == sorted(resumen["numeros_texto"]), r.text
    assert rifa.codigo == resumen["rifa_codigo"]


def test_quiero_varios_boletos_y_la_rifa_de_la_conversacion(cliente, db) -> None:
    _audifonos(db)
    _, token = crear_usuario(db)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, "Dame 3 boletos de los audífonos").json()
    assert m["texto"] == "«Audífonos Sony»: $ 6.000 en total. Estos 3 están libres:"
    m = preguntar(cliente, token, conv, "Mejor quiero un boleto").json()
    assert m["texto"].endswith("Este está libre:") and len(bloques(m, "resumen_compra")[0]["numeros_texto"]) == 1
    m = preguntar(cliente, token, conversar(cliente, token), "Quiero 2 boletos de la lancha").json()
    assert "No encontré esa rifa" in m["texto"] and not bloques(m, "resumen_compra")


def test_por_que_no_puedo_comprar_explica_donde_se_vende(cliente, db) -> None:
    _audifonos(db, lugar=("municipio", ["76001"]))
    _, token = crear_usuario(db)
    for pregunta in ("¿Por qué no puedo comprar los audífonos?", "Quiero 1 boleto de los audífonos"):
        m = preguntar(cliente, token, conversar(cliente, token), pregunta).json()
        assert "solo se vende en Santiago de Cali" in m["texto"] and "vives en Medellín" in m["texto"], m["texto"]
        [b] = bloques(m, "lugar_de_venta")
        assert b["puede_comprar_aqui"] is False and b["lugar"]["codigos"] == ["76001"]
        assert b["tu_lugar"]["municipio_nombre"] == "Medellín" and not bloques(m, "resumen_compra")
        assert [a["destino"] for a in b["acciones"]] == ["rifa", "rifas_aqui"]


def test_por_que_no_puedo_si_es_por_otra_cosa_o_si_puede(cliente, db) -> None:
    rifa = _audifonos(db, compra_minima=5)
    _, token = crear_usuario(db)
    pregunta = f"¿Por qué no me deja comprar la {rifa.codigo}?"
    m = preguntar(cliente, token, conversar(cliente, token), pregunta).json()
    assert m["texto"].startswith("Sí puedes comprar «Audífonos Sony». Se compra desde 5 boletos: $ 10.000 en total.")
    dueno = cabeceras_de_rifador(db, rifa)
    m = preguntar(cliente, dueno, conversar(cliente, dueno), pregunta).json()
    assert "Sí puedes" not in m["texto"] and not bloques(m, "resumen_compra")
    m = preguntar(cliente, token, conversar(cliente, token), "¿Cuál es la compra mínima de los audífonos?").json()
    assert "desde 5 boletos: $ 10.000" in m["texto"]
    for texto in (m["texto"],):
        assert "ganar" not in texto and "suerte" not in texto


def cabeceras_de_rifador(db, rifa) -> str:
    from app.modulos.acceso.modelos import Usuario
    from tests.fabricas import sesion_para

    return sesion_para(db, db.get(Usuario, rifa.rifador_id))
