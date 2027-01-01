"""Descubrir según el gusto: qué aprende, qué no mira, cómo se explica, cómo se borra y cómo lo ve el panel."""

import runpy
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import func, select, text

from app.core import reloj
from app.core.analisis import SIMULADO
from app.core.config import obtener_settings
from app.modulos.catalogo.modelos import Parametro
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifas import garantias
from app.modulos.rifas.modelos import PremioRifa, RevisionRifa
from app.modulos.social_contenido import gustos, orden, reconocimiento
from app.modulos.social_contenido.modelos import (
    GustoPersona,
    ListaDescubrir,
    PropuestaGusto,
    PulsoRifa,
    Seguimiento,
    SenalGusto,
    VideoPremio,
)
from app.modulos.social_contenido.videos import metricas
from tests.fabricas import (
    CARRO,
    CELULAR,
    cabeceras,
    crear_admin,
    crear_combo,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    vender,
)
from tests.social_contenido.ayudas import (
    datos_video,
    enviar_video,
    moderador,
    rifa_en_venta,
    subir_archivo,
    video_directo,
)


def _video(db: Any, categoria: str = "Motos", dias: int = 60, rifador: Any = None, **k: Any) -> Any:
    rifador = rifador or crear_rifador(db)[0]
    rifa = rifa_en_venta(db, rifador, categoria=categoria, con_numeros=False, **k)
    rifa.cierre_ventas_en = reloj.ahora() + timedelta(days=dias)
    db.commit()
    return video_directo(db, rifa, publicado_en=reloj.ahora() - timedelta(days=5))


def _feed(cliente: Any, token: str | None, extra: str = "") -> list[dict[str, Any]]:
    r = cliente.get(f"/descubrir{extra}", headers=cabeceras(token) if token else {})
    assert r.status_code == 200, r.text
    return r.json()["items"]


def test_aprende_de_lo_que_guarda_lo_explica_y_se_borra(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    visto = _video(db, "Motos")
    moto, celular = _video(db, "Motos"), _video(db, "Celulares")
    assert cliente.put(f"/videos/{visto.codigo}/guardado", headers=h).status_code == 200
    for _ in range(3):
        cliente.post(f"/videos/{visto.codigo}/vistas", headers=h, json={"segundos": 30})
    items = _feed(cliente, token)
    # La que ya vio también sale, después de las nuevas.
    assert [i["codigo"] for i in items] == [moto.codigo, celular.codigo, visto.codigo]
    assert items[0]["por_que"][0] == "Porque te gustan las motos"
    g = cliente.get("/cuenta/gustos", headers=h).json()
    assert g["categorias"][0]["motivo"] == "Viste 1 video hasta el final y guardaste 1"
    # Insistir no suma: una señal por video y tipo.
    n = select(func.count()).select_from(SenalGusto).where(SenalGusto.usuario_id == laura.id)
    assert db.scalar(n) == 2
    vacio = cliente.delete("/cuenta/gustos", headers=h).json()
    assert vacio["categorias"] == [] and vacio["hay_aprendido"] is False and db.scalar(n) == 0


def test_con_aprender_apagado_no_guarda_senales(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    assert cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False}).json()["aprender"] is False
    cliente.put(f"/videos/{_video(db).codigo}/guardado", headers=h)
    assert db.scalar(select(func.count()).select_from(SenalGusto)) == 0


def test_no_mostrarme_y_no_me_interesa(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _video(db, "Motos")
    celular = _video(db, "Celulares")
    r = cliente.put("/cuenta/gustos/categorias/motos", headers=h, json={"ajuste": "nunca"})
    assert r.status_code == 200 and r.json()["categorias"][0]["nivel"] == "nunca"
    assert [i["codigo"] for i in _feed(cliente, token)] == [celular.codigo]
    cliente.put(f"/videos/{celular.codigo}/no-me-interesa", headers=h)
    assert _feed(cliente, token) == []


def test_no_usa_cuanto_gasta(db) -> None:
    """Uno o cien boletos dejan la misma señal, y el pulso cuenta personas."""
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, cantidad=100)
    poco, _ = crear_usuario(db)
    mucho, _ = crear_usuario(db)
    for u, monto in ((poco, 80_000), (mucho, 8_000_000), (mucho, 8_000_000)):
        gustos.al_pagar(
            db,
            {
                "tipo": "compra_boletos",
                "hacia": "aprobado",
                "pagador_id": str(u.id),
                "rifa_id": str(rifa.id),
                "monto": monto,
            },
        )
    db.commit()
    fuerzas = dict(
        db.execute(select(SenalGusto.usuario_id, func.sum(SenalGusto.fuerza)).group_by(SenalGusto.usuario_id)).all()
    )
    assert fuerzas[poco.id] == fuerzas[mucho.id]
    vender(db, rifa, [1], poco)
    vender(db, rifa, list(range(2, 40)), mucho)
    db.commit()
    assert gustos.tomar_pulso(db) == 1
    assert db.scalar(select(PulsoRifa.personas)) == 2


def test_solo_sale_lo_que_puede_comprar_donde_esta(cliente, db) -> None:
    _, token = crear_usuario(db, municipio="05001")
    cerca = _video(db, lugar=("municipio", ["05001"]))
    _video(db, lugar=("municipio", ["76001"]))
    assert [i["codigo"] for i in _feed(cliente, token)] == [cerca.codigo]


def test_un_combo_entra_en_la_categoria_de_cada_premio(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    combo = crear_combo(db, rifador, [CARRO, CELULAR], cantidad=1000, con_numeros=False)
    video = video_directo(db, combo, publicado_en=reloj.ahora() - timedelta(days=5))
    laura, token = crear_usuario(db)
    laura.intereses = ["celulares"]
    db.commit()
    [item] = _feed(cliente, token)
    assert item["codigo"] == video.codigo and item["por_que"][0] == "Porque te gustan los celulares"
    # De un combo cuenta solo la parte que vio: la primera mitad es del carro.
    reconocimiento.analizar(db, video)
    db.commit()
    cliente.post(f"/videos/{video.codigo}/vistas", headers=cabeceras(token), json={"segundos": 15})
    assert set(db.scalars(select(SenalGusto.categoria).where(SenalGusto.usuario_id == laura.id))) == {
        gustos.premios.codigos_categoria(db)[CARRO["categoria"].lower()]
    }


def test_menos_de_85_por_ciento_lo_confirma_una_persona(cliente, db) -> None:
    video = _video(db)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == video.rifa_id))
    from app.core.analisis import PremioVisto

    SIMULADO.fijar(video.codigo, premios=(PremioVisto(str(premio.id), 2, 20, 8400),))
    assert reconocimiento.reconocer_pendientes(db) == 1
    assert db.execute(select(VideoPremio.estado, VideoPremio.seguridad_pb)).one() == ("por_confirmar", 8400)
    _, t = moderador(db)
    url = f"/admin/videos/{video.codigo}/premios"
    assert cliente.get(url, headers=cabeceras(t)).status_code == 200
    partes = {"premios": [{"premio_id": str(premio.id), "aparece": True, "desde": 2, "hasta": 20}]}
    r = cliente.put(url, headers=cabeceras(t), json=partes)
    assert r.status_code == 200, r.text
    db.expire_all()
    assert db.scalar(select(VideoPremio.estado)) == "confirmado"
    partes["premios"][0]["hasta"] = 900
    assert cliente.put(url, headers=cabeceras(t), json=partes).status_code == 422


def test_no_salen_mas_de_dos_seguidos_del_mismo_rifador(cliente, db) -> None:
    uno, _ = crear_rifador(db)
    otro, _ = crear_rifador(db, nombre_titular="Motos Norte S.A.S.")
    for _ in range(4):
        _video(db, dias=5, rifador=uno)
    for _ in range(2):
        _video(db, dias=80, rifador=otro)
    quienes = [i["rifador"]["codigo"] for i in _feed(cliente, None, "?limite=10")]
    assert len(quienes) == 6
    assert all(len(set(quienes[i : i + 3])) > 1 for i in range(len(quienes) - 2))


def test_sin_sesion_la_lista_se_comparte_y_no_guarda_a_nadie(cliente, db) -> None:
    v = _video(db)
    for _ in range(3):
        assert [i["codigo"] for i in _feed(cliente, None)] == [v.codigo]
    assert db.scalar(select(func.count()).select_from(ListaDescubrir)) == 1
    assert db.scalar(select(func.count()).select_from(GustoPersona)) == 0


def test_los_pesos_los_cambian_dos_personas(cliente, db) -> None:
    _, ta = crear_admin(db)
    _, tb = crear_admin(db, "Julián", "Torres")
    base = {"motivo_codigo": "comite_producto", "motivo_detalle": "Lo decidió el comité del lunes."}
    pesos = {"gusto": 30, "cierra_pronto": 15, "interesa": 15, "nueva": 15, "siguiendo": 10, "variedad": 15}
    mal = cliente.post("/admin/descubrir/pesos", headers=cabeceras(ta), json={**base, **pesos, "gusto": 40})
    assert mal.status_code == 422 and mal.json()["error"]["codigo"] == "PESOS_NO_SUMAN_100"
    r = cliente.post("/admin/descubrir/pesos", headers=cabeceras(ta), json={**base, **pesos})
    assert r.status_code < 300, r.text
    ap = r.json()["aprobacion"]
    r = cliente.post(f"/admin/aprobaciones/{ap}/aprobacion", headers=cabeceras(tb), json={})
    assert r.status_code == 200, r.text
    panel = cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()
    assert {p["clave"]: p["valor"] for p in panel["pesos"]} == pesos


def test_persona_de_ejemplo_en_el_panel(cliente, db) -> None:
    moto = _video(db, "Motos")
    _video(db, "Celulares")
    _, t = crear_admin(db)
    r = cliente.post("/admin/descubrir/ejemplo", headers=cabeceras(t), json={"categorias": ["motos"]})
    assert r.status_code == 200, r.text
    assert r.json()["videos"][0]["codigo"] == moto.codigo
    assert r.json()["videos"][0]["partes"]["gusto"] == pytest.approx(22.12, abs=0.01)


@pytest.mark.parametrize("nivel", ["verificada", "cinco_garantias"])
def test_el_sello_por_lote_dice_lo_mismo_que_el_de_la_rifa(db, nivel) -> None:
    rifador, _ = crear_rifador(db)
    rifas = [crear_rifa(db, rifador, estado=e, nivel=nivel) for e in ("borrador", "en_revision", "en_venta")]
    rifas.append(crear_rifa(db, rifador, estado="en_venta", nivel=nivel))
    quien = crear_admin(db)[0].id
    db.add(
        RevisionRifa(
            rifa_id=rifas[-1].id, nivel=nivel, revisada_por=quien, revisada_en=reloj.ahora(), comprobaciones=[]
        )
    )
    if nivel == "cinco_garantias":
        for poliza in ("PZ-1", None):
            completa = crear_rifa(db, rifador, estado="en_venta", nivel=nivel)
            completa.numero_autorizacion, completa.derechos_pagados = f"Res. {len(rifas)}", 1000
            completa.poliza_numero = poliza
            rifas.append(completa)
    db.commit()
    assert garantias.resumenes(db, rifas) == {r.id: garantias.sello(db, r)["resumen"] for r in rifas}


# ---- «No me interesa»: por qué, y deshacerlo ---------------------------------------------------------------------


def _ruta(v: Any) -> str:
    return f"/videos/{v.codigo}/no-me-interesa"


def test_deshacer_no_me_interesa(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    v = _video(db)
    assert cliente.put(_ruta(v), headers=h).json()["descartado"] is True
    assert _feed(cliente, token) == [] and db.scalar(select(func.count()).select_from(SenalGusto)) == 1
    for _ in range(2):
        r = cliente.delete(_ruta(v), headers=h)
        assert r.status_code == 200 and r.json()["descartado"] is False
    assert [i["codigo"] for i in _feed(cliente, token)] == [v.codigo]
    assert db.scalar(select(func.count()).select_from(SenalGusto)) == 0  # ya no baja su categoría
    assert cliente.delete(_ruta(v)).status_code == 401
    assert cliente.delete("/videos/VD-99999/no-me-interesa", headers=h).status_code == 404


def test_por_el_precio_bajan_las_de_ese_precio_o_mas_y_no_la_categoria(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    cara = _video(db, "Motos", precio=20_000)
    otra_cara = _video(db, "Motos", dias=4, precio=30_000)  # cierra pronto: antes iba de primera
    barata = _video(db, "Motos", dias=60, precio=5_000)
    codigos = lambda: [i["codigo"] for i in _feed(cliente, token)]  # noqa: E731
    assert codigos()[0] == otra_cara.codigo
    r = cliente.put(_ruta(cara), headers=h, params={"motivo": "precio"}).json()
    assert r["motivo"] == "precio" and "boletos de este precio" in r["mensaje"]
    items = {i["codigo"]: i["puntaje_partes"]["cierra_pronto"] for i in _feed(cliente, token)}
    assert items[otra_cara.codigo] < 10 and set(items) == {otra_cara.codigo, barata.codigo}  # baja, no desaparece
    assert db.scalar(select(func.count()).select_from(SenalGusto)) == 0
    g = cliente.get("/cuenta/gustos", headers=h).json()
    assert g["mostramos_menos"] == [{"motivo": "precio", "texto": "Rifas con boletos de $ 20.000 o más"}]
    assert g["hay_aprendido"] is True
    cliente.delete(_ruta(cara), headers=h)
    assert cliente.get("/cuenta/gustos", headers=h).json()["mostramos_menos"] == []


def test_por_ser_combo_bajan_los_combos(cliente, db, monkeypatch) -> None:
    monkeypatch.setattr(orden, "CASI", 0)  # solo los puntos: quedan cerca y aquí no se prueba la suerte
    u, token = crear_usuario(db)
    h = cabeceras(token)
    videos = []
    for _ in range(2):
        combo = crear_combo(db, crear_rifador(db)[0], [CARRO, CELULAR], estado="en_venta", con_numeros=False)
        combo.cierre_ventas_en = reloj.ahora() + timedelta(days=4)
        db.commit()
        videos.append(video_directo(db, combo, publicado_en=reloj.ahora() - timedelta(days=5)))
    una = _video(db, "Motos", dias=20)
    assert [i["codigo"] for i in _feed(cliente, token)][-1] == una.codigo
    assert cliente.put(_ruta(videos[0]), headers=h, params={"motivo": "combo"}).json()["motivo"] == "combo"
    assert [i["codigo"] for i in _feed(cliente, token)] == [una.codigo, videos[1].codigo]
    r = cliente.put(_ruta(una), headers=h, params={"motivo": "combo"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_NO_APLICA"
    assert cliente.put(_ruta(una), headers=h, params={"motivo": "suerte"}).status_code == 422
    # Borrar lo aprendido olvida el porqué; el video sigue sin salir.
    cliente.delete("/cuenta/gustos", headers=h)
    assert gustos.de(db, u).sin_combos is False
    assert videos[0].codigo not in [i["codigo"] for i in _feed(cliente, token)]


def test_con_aprender_apagado_no_se_guarda_el_porque(cliente, db) -> None:
    u, token = crear_usuario(db)
    h = cabeceras(token)
    v = _video(db, precio=20_000)
    cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False})
    r = cliente.put(_ruta(v), headers=h, params={"motivo": "precio"}).json()
    assert r["motivo"] is None and r["mensaje"] == "Listo. Ya no te mostramos este video."
    assert gustos.de(db, u).precio_desde is None and _feed(cliente, token) == []


def test_el_rifador_dice_que_premios_salen_y_lo_ve_quien_revisa(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    combo = crear_combo(db, rifador, [CARRO, CELULAR], cantidad=1000)
    carro, celular = db.scalars(select(PremioRifa).where(PremioRifa.rifa_id == combo.id).order_by(PremioRifa.orden))
    _, t = moderador(db)

    def dice(codigo: str) -> list[bool | None]:
        r = cliente.get(f"/admin/videos/{codigo}/premios", headers=cabeceras(t))
        assert r.status_code == 200, r.text
        return [p["dice_el_rifador"] for p in r.json()["premios"]]

    assert dice(enviar_video(cliente, token, combo, premios=[str(carro.id)])["codigo"]) == [True, False]
    assert dice(enviar_video(cliente, token, combo, premios=[])["codigo"]) == [False, False]
    assert dice(enviar_video(cliente, token, combo)["codigo"]) == [None, None]
    # Decirlo no lo da por reconocido.
    assert db.scalar(select(func.count()).select_from(VideoPremio).where(VideoPremio.estado == "confirmado")) == 0

    otra = crear_combo(db, rifador, [CARRO, CELULAR], cantidad=1000)
    ref = subir_archivo(cliente, token)
    r = cliente.post(
        "/rifador/videos", headers=cabeceras(token), json=datos_video(otra, ref, premios=[str(celular.id)])
    )
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "PREMIO_NO_ENCONTRADO"


# ---- Pasar rápido ----------------------------------------------------------------------------------------------


def _pasar(cliente: Any, h: dict[str, str], video: Any, segundos: int = 1, salida: str | None = "deslizo") -> Any:
    r = cliente.post(f"/videos/{video.codigo}/vistas", headers=h, json={"segundos": segundos, "salida": salida})
    assert r.status_code == 200, r.text
    return r.json()


def _puntos(db: Any, usuario: Any, categoria: str = "motos") -> float:
    fila = gustos.fila_de(db, usuario.id, crear=True)
    gustos.recalcular(db, fila)
    db.commit()
    return fila.aprendido.get(categoria, 0.0)


def test_varias_vistas_en_una_peticion_valen_lo_mismo(cliente, db) -> None:
    laura, una = crear_usuario(db)
    pedro, todas = crear_usuario(db)
    motos = [_video(db, "Motos") for _ in range(6)]
    lista = [(v, 1, "deslizo") for v in motos[:3]] + [(v, 20, "otra") for v in motos[3:5]]
    for v, segundos, salida in lista:
        _pasar(cliente, cabeceras(una), v, segundos, salida)
    cuerpo = [{"codigo": v.codigo, "segundos": s, "salida": salida} for v, s, salida in lista]
    cuerpo.insert(1, {"codigo": "VD-NO-EXISTE", "segundos": 9})
    r = cliente.post("/videos/vistas", headers=cabeceras(todas), json={"vistas": cuerpo})
    assert r.status_code == 200 and r.json() == {"registradas": 5, "propuesta": None}
    assert _puntos(db, pedro) == pytest.approx(_puntos(db, laura), abs=0.01)
    # La propuesta llega igual con el tercero que ve bien, y repetir no cuenta dos veces.
    tercero = [{"codigo": motos[5].codigo, "segundos": 20, "salida": "otra"}]
    r = cliente.post("/videos/vistas", headers=cabeceras(todas), json={"vistas": tercero}).json()
    assert r["registradas"] == 1 and (r["propuesta"] is None or r["propuesta"]["categoria"] == "motos")
    assert cliente.post("/videos/vistas", headers=cabeceras(todas), json={"vistas": tercero}).json()["registradas"] == 0
    assert cliente.post("/videos/vistas", json={"vistas": tercero}).status_code == 401
    assert cliente.post("/videos/vistas", headers=cabeceras(todas), json={"vistas": tercero * 21}).status_code == 422


def test_pasar_rapido_baja_un_poco_el_tema(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    motos = [_video(db, "Motos") for _ in range(6)]
    for v in motos[:3]:
        _pasar(cliente, h, v)
    assert _puntos(db, laura) == pytest.approx(-3, abs=0.01)
    # Por mucho que pase, no resta más de la mitad de lo que suma haberla elegido.
    for v in motos[3:]:
        _pasar(cliente, h, v)
    assert _puntos(db, laura) == pytest.approx(-gustos.TOPE_RAPIDO, abs=0.01)
    laura.intereses = ["motos"]
    db.commit()
    g = cliente.get("/cuenta/gustos", headers=h).json()["categorias"][0]
    assert g["codigo"] == "motos" and g["nivel"] == "algo" and g["motivo"] == "Lo elegiste tú"


def test_verlo_bien_despues_corrige_haberlo_pasado(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    v = _video(db, "Motos")
    _pasar(cliente, h, v)
    assert cliente.get("/cuenta/gustos", headers=h).json()["hay_aprendido"] is True
    _pasar(cliente, h, v, 30, "otra")
    assert _puntos(db, laura) == pytest.approx(3, abs=0.01)
    # Y al revés no: ya lo vio entero, pasarlo rápido otro día no borra eso.
    _pasar(cliente, h, v)
    assert _puntos(db, laura) == pytest.approx(3, abs=0.01)


@pytest.mark.parametrize(("segundos", "salida"), [(1, "otra"), (1, None), (3, "deslizo"), (20, "deslizo")])
def test_solo_es_rechazo_si_paso_al_siguiente_en_menos_de_tres_segundos(cliente, db, segundos, salida) -> None:
    laura, token = crear_usuario(db)
    _pasar(cliente, cabeceras(token), _video(db, "Motos"), segundos, salida)
    assert _puntos(db, laura) >= 0


def test_de_un_combo_solo_baja_el_premio_que_alcanzo_a_salir(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    combo = crear_combo(db, rifador, [CARRO, CELULAR], cantidad=1000, con_numeros=False)
    video = video_directo(db, combo, publicado_en=reloj.ahora() - timedelta(days=5))
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    _pasar(cliente, h, video)  # no se sabe cuál salió: se reparte
    assert (_puntos(db, laura, "carros"), _puntos(db, laura, "celulares")) == pytest.approx((-0.5, -0.5), abs=0.01)
    reconocimiento.reconocer_pendientes(db)
    ana, t2 = crear_usuario(db)
    _pasar(cliente, cabeceras(t2), video)  # primero sale el carro
    assert (_puntos(db, ana, "carros"), _puntos(db, ana, "celulares")) == pytest.approx((-1, 0), abs=0.01)


def test_saltar_a_un_premio_cuenta_solo_para_ese(cliente, db) -> None:
    combo = crear_combo(db, crear_rifador(db)[0], [CARRO, CELULAR], cantidad=1000, con_numeros=False)
    video = video_directo(db, combo, publicado_en=reloj.ahora() - timedelta(days=5))
    reconocimiento.reconocer_pendientes(db)
    [item] = _feed(cliente, None)
    celular = item["premios_en_video"][-1]
    laura, token = crear_usuario(db)
    cuerpo = {"segundos": celular["hasta"], "salida": "otra", "premio_id": celular["premio_id"]}
    r = cliente.post(f"/videos/{video.codigo}/vistas", headers=cabeceras(token), json=cuerpo)
    assert r.status_code == 200, r.text
    assert _puntos(db, laura, "celulares") > 0 and _puntos(db, laura, "carros") == 0


def test_lo_que_se_paso_rapido_no_cuenta_como_vista(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    v = _video(db, "Motos")
    assert _pasar(cliente, h, v)["vistas"] == 0
    assert metricas(db, [v.id])[v.id]["vistas"] == 0
    _, ta = crear_admin(db)
    dias = cliente.get("/admin/descubrir", headers=cabeceras(ta)).json()["ultimos_7_dias"]
    assert dias["vistas"] == 0 and dias["pasados_rapido"] == 1
    assert _pasar(cliente, h, v, 25, "otra")["vistas"] == 1
    assert metricas(db, [v.id])[v.id]["vistas"] == 1


def test_explica_que_pasa_rapido_esos_videos(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    for v in [_video(db, "Motos") for _ in range(2)]:
        _pasar(cliente, h, v)
    cliente.put("/cuenta/gustos/categorias/motos", headers=h, json={"ajuste": "menos"})
    assert cliente.get("/cuenta/gustos", headers=h).json()["categorias"][0]["motivo"] == "Pasas rápido estos videos"


# ---- Rifadores que sigue ---------------------------------------------------------------------------------------


def _seguir(db: Any, quien: Any, a: Any) -> None:
    db.add(Seguimiento(seguidor_id=quien.id, seguido_id=a.id))
    db.commit()


def test_entre_dos_iguales_sale_primero_la_del_rifador_que_sigue(cliente, db) -> None:
    laura, token = crear_usuario(db)
    seguido, _ = crear_rifador(db)
    suyos = [_video(db, "Motos", rifador=seguido).codigo for _ in range(3)]
    for _ in range(3):
        _video(db, "Motos")
    assert all(i["puntaje_partes"]["siguiendo"] == 0 for i in _feed(cliente, token))
    _seguir(db, laura, seguido)
    salen = [i["codigo"] in suyos for i in _feed(cliente, token)]
    assert salen[:3] == [True, True, False]  # primero, y nunca más de dos seguidos


def test_seguir_cuenta_aunque_no_quiera_que_aprenda(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    seguido, _ = crear_rifador(db)
    v = _video(db, "Motos", rifador=seguido)
    _seguir(db, laura, seguido)
    g = cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False}).json()
    assert "Los rifadores que sigues" in g["usamos"] and "a quién sigues" in g["aprender_texto"]
    assert cliente.get("/descubrir", headers=h).json()["items"][0]["puntaje_partes"]["siguiendo"] == 10
    razones = cliente.get(f"/videos/{v.codigo}/por-que", headers=h).json()
    assert razones["razones"][0].startswith("Sigues a ") and "sigues (10)" in razones["regla"]


def test_una_lista_guardada_con_cinco_pesos_se_sigue_leyendo(cliente, db) -> None:
    """Las que quedaron de antes de actualizar el servidor traen cinco números, en el orden de entonces."""
    laura, token = crear_usuario(db)
    videos = [_video(db, "Motos") for _ in range(2)]
    pag = cliente.get("/descubrir?limite=1", headers=cabeceras(token)).json()
    lista = db.scalar(select(ListaDescubrir).where(ListaDescubrir.usuario_id == laura.id))
    lista.videos = [{**v, "p": [22.0, 0.0, 0.0, 15.0, 10.0]} for v in lista.videos]
    db.commit()
    r = cliente.get(f"/descubrir?limite=1&cursor={pag['siguiente_cursor']}", headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["items"][0]["codigo"] in {v.codigo for v in videos}
    assert r.json()["items"][0]["puntaje_partes"] == {
        "gusto": 22, "cierra_pronto": 0, "interesa": 0, "nueva": 15, "siguiendo": 0, "variedad": 10,
    }  # fmt: skip


def test_el_panel_viejo_puede_pedir_los_pesos_sin_el_sexto(cliente, db) -> None:
    _, ta = crear_admin(db)
    base = {"motivo_codigo": "comite_producto", "motivo_detalle": "Lo decidió el comité del lunes."}
    pesos = {"gusto": 30, "cierra_pronto": 15, "interesa": 15, "nueva": 15, "variedad": 15}
    r = cliente.post("/admin/descubrir/pesos", headers=cabeceras(ta), json={**base, **pesos})
    assert r.status_code == 202, r.text


@pytest.mark.parametrize(
    ("antes", "despues"),
    [((35, 20, 20, 15, 10), (35, 15, 15, 15, 10, 10)), ((40, 20, 15, 15, 10), (40, 20, 15, 15, 0, 10))],
)
def test_la_migracion_respeta_los_pesos_que_cambio_el_equipo(db, antes, despues) -> None:
    archivo = next(Path("alembic/versions").glob("0061_*.py"))
    modulo = runpy.run_path(str(archivo))
    claves = ("gusto", "cierra_pronto", "interesa", "nueva", "variedad")
    for c, v in zip(claves, antes, strict=True):
        db.get(Parametro, f"soc_feed_peso_{c}").valor = v
    db.delete(db.get(Parametro, "soc_feed_peso_siguiendo"))
    db.flush()
    db.execute(text(modulo["SUBIR"]))
    db.execute(text(modulo["AGREGAR"]))
    db.expire_all()
    salen = [db.get(Parametro, orden.CLAVES_PESO[c]).valor for c in orden.PARTES]
    assert tuple(salen) == despues and sum(salen) == 100
    db.rollback()


# ---- Sin cuenta: variedad según lo que eligió ------------------------------------------------------------------


def test_sin_cuenta_lo_elegido_sale_mas_pero_no_todo_junto(cliente, db) -> None:
    for i in range(12):
        _video(db, "Motos", dias=40 + i)
    for i in range(6):
        _video(db, "Celulares", dias=40 + i)
    items = _feed(cliente, None, "?intereses=motos&limite=20")
    motos = [i["rifa"]["categoria"].lower() == "motos" for i in items]
    assert len(items) == 18 and items[0]["por_que"][0] == "Porque te gustan las motos"
    assert sum(motos[:10]) == 9 and motos.index(False) == 9  # sobre todo motos, y uno de cada diez distinto
    assert db.scalar(select(func.count()).select_from(GustoPersona)) == 0


def test_sin_cuenta_cada_grupo_de_intereses_tiene_su_lista(cliente, db) -> None:
    moto, celular = _video(db, "Motos"), _video(db, "Celulares")
    assert _feed(cliente, None, "?intereses=motos")[0]["codigo"] == moto.codigo
    assert _feed(cliente, None, "?intereses=celulares")[0]["codigo"] == celular.codigo
    # El orden y las mayúsculas no hacen otra lista, y lo que no existe se ignora.
    _feed(cliente, None, "?intereses=celulares&intereses=motos")
    _feed(cliente, None, "?intereses=Motos&intereses=celulares&intereses=no-existe")
    assert db.scalar(select(func.count()).select_from(ListaDescubrir)) == 3
    muchos = "&".join(f"intereses=x{i}" for i in range(11))
    assert cliente.get(f"/descubrir?{muchos}").status_code == 422


def test_con_cuenta_los_intereses_de_la_consulta_no_cuentan(cliente, db) -> None:
    laura, token = crear_usuario(db)
    laura.intereses = ["motos"]
    db.commit()
    moto = _video(db, "Motos")
    _video(db, "Celulares")
    assert _feed(cliente, token, "?intereses=celulares")[0]["codigo"] == moto.codigo


# ---- «Has visto varias motos, ¿quieres ver más?» ---------------------------------------------------------------


def _ver(cliente: Any, h: dict[str, str], videos: list[Any], segundos: int = 20) -> list[Any]:
    return [
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": segundos}).json()["propuesta"]
        for v in videos
    ]


def test_a_la_tercera_moto_propone_ver_mas(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    motos = [_video(db, "Motos") for _ in range(5)]
    salen = _ver(cliente, h, [motos[0], motos[0], motos[1], motos[2], motos[3]])
    assert salen == [
        None,
        None,
        None,
        {"categoria": "motos", "nombre": "Motos", "texto": "Has visto varias motos, ¿quieres ver más?"},
        None,  # una sola vez al día
    ]
    r = cliente.post("/cuenta/gustos/propuestas/motos", headers=h, json={"respuesta": "si"})
    assert r.status_code == 200 and r.json()["mensaje"] == "Listo. Te mostraremos más motos."
    db.refresh(laura)
    assert gustos.elegidas(db, laura.intereses) == {"motos"}
    cliente.post("/cuenta/gustos/propuestas/motos", headers=h, json={"respuesta": "si"})
    assert db.scalar(select(func.count()).select_from(PropuestaGusto)) == 1


def test_decir_que_no_no_castiga_ni_se_repite_en_90_dias(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    motos = [_video(db, "Motos") for _ in range(8)]
    assert _ver(cliente, h, motos[:3])[-1]
    antes = _puntos(db, laura)
    cliente.post("/cuenta/gustos/propuestas/motos", headers=h, json={"respuesta": "no"})
    assert _puntos(db, laura) == pytest.approx(antes, abs=0.01)
    assert _dias_despues(cliente, db, h, laura, motos[3], 89) is None
    assert _dias_despues(cliente, db, h, laura, motos[4], 91)["categoria"] == "motos"


def test_si_no_responde_vuelve_a_preguntar_a_los_14_dias(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    motos = [_video(db, "Motos") for _ in range(8)]
    assert _ver(cliente, h, motos[:3])[-1]
    cliente.post("/cuenta/gustos/propuestas/motos", headers=h, json={"respuesta": "ignorada"})
    assert _dias_despues(cliente, db, h, laura, motos[3], 13) is None
    assert _dias_despues(cliente, db, h, laura, motos[4], 15)["categoria"] == "motos"


def _dias_despues(cliente: Any, db: Any, h: dict[str, str], quien: Any, video: Any, dias: int) -> Any:
    """Como si la propuesta hubiera sido hace `dias`, y las vistas, de ahora."""
    fila = db.scalar(select(PropuestaGusto).where(PropuestaGusto.usuario_id == quien.id))
    fila.propuesta_en = reloj.ahora() - timedelta(days=dias)
    db.commit()
    return _ver(cliente, h, [video])[0]


def test_no_propone_lo_que_ya_eligio_ni_con_aprender_apagado_ni_lo_visto_a_medias(cliente, db) -> None:
    motos = [_video(db, "Motos") for _ in range(4)]
    eligio, t1 = crear_usuario(db)
    eligio.intereses = ["motos"]
    db.commit()
    assert not any(_ver(cliente, cabeceras(t1), motos))
    _, t2 = crear_usuario(db)
    cliente.put("/cuenta/gustos/categorias/motos", headers=cabeceras(t2), json={"ajuste": "menos"})
    assert not any(_ver(cliente, cabeceras(t2), motos))
    _, t3 = crear_usuario(db)
    cliente.patch("/cuenta/gustos", headers=cabeceras(t3), json={"aprender": False})
    assert not any(_ver(cliente, cabeceras(t3), motos))
    _, t4 = crear_usuario(db)
    assert not any(_ver(cliente, cabeceras(t4), motos, segundos=8))


def test_no_propone_si_no_quedan_mas_por_ver(cliente, db) -> None:
    _, token = crear_usuario(db)
    assert not any(_ver(cliente, cabeceras(token), [_video(db, "Motos") for _ in range(3)]))


def test_cada_categoria_tiene_su_frase(db) -> None:
    from app.modulos.catalogo import servicio as catalogo

    for c in catalogo.categorias(db, solo_usables=False):
        assert c.codigo in gustos.VARIOS, f"Falta cómo se dice «varios» de {c.nombre}"


def test_borrar_lo_aprendido_olvida_las_propuestas(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    motos = [_video(db, "Motos") for _ in range(4)]
    assert _ver(cliente, h, motos[:3])[-1]
    cliente.delete("/cuenta/gustos", headers=h)
    assert db.scalar(select(func.count()).select_from(PropuestaGusto)) == 0


def test_si_piden_demasiadas_listas_sale_la_general_y_descubrir_no_se_cierra(cliente, db, monkeypatch) -> None:
    for _ in range(3):
        _video(db, "Motos")
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 1)
    primera = cliente.get("/descubrir?intereses=motos&limite=1").json()
    assert primera["items"][0]["puntaje_partes"]["gusto"] > 0
    otra = cliente.get("/descubrir?intereses=motos&limite=1")
    assert otra.status_code == 200 and otra.json()["items"][0]["puntaje_partes"]["gusto"] == 0
    # Quien ya empezó sigue bajando su misma lista.
    for pag in (primera, otra.json()):
        codigos = [pag["items"][0]["codigo"]]
        while pag["hay_mas"]:
            pag = cliente.get(f"/descubrir?intereses=motos&limite=1&cursor={pag['siguiente_cursor']}").json()
            codigos += [i["codigo"] for i in pag["items"]]
        assert len(codigos) == len(set(codigos)) == 3


# ---- Bajar hasta el fondo --------------------------------------------------------------------------------------


def test_al_bajar_hasta_el_fondo_nada_se_repite_ni_falta(cliente, db) -> None:
    """Lo distinto de cada parte se busca desde donde va la lista, no otra vez desde el comienzo."""
    laura, _ = crear_usuario(db)
    laura.intereses = ["motos"]
    motos = [_video(db, "Motos", dias=60) for _ in range(22)]
    seguido, _ = crear_rifador(db)
    celulares = [_video(db, "Celulares", rifador=seguido) for _ in range(4)]
    for v in celulares:  # nuevos y de quien sigue: ganan a las motos y salen desde la primera parte
        v.publicado_en = reloj.ahora()
    _seguir(db, laura, seguido)
    todos = {v.id for v in [*motos, *celulares]}
    gusto = gustos.de(db, laura)
    condiciones = orden.condiciones_de(laura, LugarPersona(), True)
    salieron, corte, apartados = [], None, None
    while True:
        filas, corte, apartados = orden.ordenar(
            db, gusto, condiciones, reloj.ahora(), corte, apartados, maximo=10, visor_id=laura.id
        )
        salieron += [f.video_id for f in filas]
        if corte is None:
            break
    assert len(salieron) == len(set(salieron))
    assert set(salieron) == todos


def test_mientras_baja_usa_lo_que_acaba_de_aprender_y_no_repite(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    motos = {_video(db, "Motos").codigo for _ in range(6)}
    todos = motos | {_video(db, "Celulares").codigo for _ in range(6)}
    pag = cliente.get("/descubrir?limite=4", headers=h).json()
    salieron = [i["codigo"] for i in pag["items"]]
    # Sin haber elegido nada, ve completas las motos que le salieron y pasa lo demás.
    vistas = [
        {"codigo": c, "segundos": 25 if c in motos else 1, "salida": "otra" if c in motos else "deslizo"}
        for c in salieron
    ]
    assert motos & set(salieron)
    assert cliente.post("/videos/vistas", headers=h, json={"vistas": vistas}).status_code == 200
    faltan = motos - set(salieron)
    pag = cliente.get(f"/descubrir?limite=4&cursor={pag['siguiente_cursor']}", headers=h).json()
    segunda = [i["codigo"] for i in pag["items"]]
    assert segunda[0] in faltan and pag["items"][0]["puntaje_partes"]["gusto"] > 0
    salieron += segunda
    while pag["hay_mas"]:
        pag = cliente.get(f"/descubrir?limite=4&cursor={pag['siguiente_cursor']}", headers=h).json()
        salieron += [i["codigo"] for i in pag["items"]]
    assert sorted(salieron) == sorted(todos)  # todos, cada uno una vez


def test_entre_casi_iguales_cada_persona_ve_primero_uno_distinto_y_nadie_gana_puntos(cliente, db) -> None:
    videos = {_video(db, "Motos").codigo for _ in range(8)}
    pronto = _video(db, "Motos", dias=3).codigo
    primeros, segundos = set(), set()
    for _ in range(8):
        _, token = crear_usuario(db)
        items = _feed(cliente, token)
        assert {i["codigo"] for i in items} == videos | {pronto}
        primeros.add(items[0]["codigo"])
        segundos.add(items[1]["codigo"])
        assert all(i["puntaje"] == round(sum(i["puntaje_partes"].values()), 2) for i in items)
    assert primeros == {pronto}  # una diferencia de verdad no se sortea
    assert len(segundos) >= 3
