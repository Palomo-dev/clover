"""El en vivo con cien mil personas: la muestra, el pulso único, lo personal aparte y los topes que cuidan la compra."""

import asyncio
import random
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import event, func, insert, select

from app.core import db as nucleo_db
from app.core import reloj
from app.core.config import obtener_settings
from app.core.db import motor, nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.en_vivo import multitud, servicio, trabajos, vistas
from app.modulos.en_vivo.modelos import Callado, Comentario, Medida, MeGusta, Presencia, Recordatorio
from app.modulos.en_vivo.multitud import AVISOS, CADA, Muestra, cae
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona, comprar
from tests.en_vivo.test_en_vivo import (  # noqa: F401  (las fijaciones se usan por nombre)
    al_aire,
    bien,
    comentar,
    laura,
    mio,
    pub,
    pulso,
    rifa,
    rifador,
    uno,
    video,
)
from tests.regalos.ayudas import error

AHORA = reloj.ahora()


@pytest.fixture(autouse=True)
def _sin_recuerdos():
    vistas._paginas.olvidar()
    vistas._de_quien.olvidar()
    multitud._abiertos.olvidar()
    multitud._llegada.__init__()
    yield


def avisar(cliente, rifa, sesion: uuid.UUID) -> None:  # noqa: F811
    bien(cliente.post(f"{pub(rifa)}/presencia", json={"sesion": str(sesion)}))


def gente(n: int, semilla: int = 1) -> list[uuid.UUID]:
    azar = random.Random(semilla)
    return [uuid.UUID(int=azar.getrandbits(128)) for _ in range(n)]


def llenar(db, ev, sesiones, peso: int = 1, hace: int = 0) -> None:
    filas = [
        {"en_vivo_id": ev.id, "sesion": s, "ultima_en": reloj.ahora() - timedelta(seconds=hace), "peso": peso}
        for s in sesiones
    ]
    for i in range(0, len(filas), 5_000):
        db.execute(insert(Presencia), filas[i : i + 5_000])
    db.commit()


# ---- la muestra --------------------------------------------------------------------------------------------------


def test_con_poca_gente_todos_avisan():
    for n in (0, 1, 40, 3_000):
        assert Muestra().siguiente(n, 0, AHORA).uno_de == 1
    assert all(cae(s, 1) for s in gente(200))


@pytest.mark.parametrize("n", [3_001, 10_000, 47_000, 100_000, 1_000_000])
def test_nunca_llegan_mas_de_cien_avisos_por_segundo(n):
    m = Muestra().siguiente(n, 0, AHORA)
    assert n / m.uno_de / CADA <= AVISOS
    assert m.siguiente(int(n * 1.1), 0, AHORA) == m  # unos pocos más no la mueven


def test_la_cuenta_por_muestra_se_parece_a_la_verdad_y_sube_sin_saltar():
    """Al subir N, los que siguen avisando son parte de los que ya avisaban: se cuenta de una vez con el nuevo."""
    todos = gente(100_000)
    for n in (3, 42):
        assert abs(sum(cae(s, n) for s in todos) * n - 100_000) < 6_000
    assert {s for s in todos if cae(s, 42)} < {s for s in todos if cae(s, 3)}


def test_si_entran_todos_a_la_vez_la_muestra_sube_por_lo_que_llega():
    assert Muestra().siguiente(0, 1_650, AHORA).uno_de == 21


def test_al_bajar_se_sigue_contando_con_la_de_antes_hasta_que_todos_se_enteren():
    m = Muestra(42, 42, AHORA)
    assert m.siguiente(500, 0, AHORA + timedelta(seconds=30)) == m  # apenas empezaban a llegar
    luego = AHORA + timedelta(seconds=61)
    baja = m.siguiente(500, 0, luego)
    assert (baja.uno_de, baja.cuenta_con(luego), baja.cuenta_con(luego + timedelta(seconds=61))) == (1, 42, 1)
    # Si vuelve a subir mientras tanto, no se pierde con cuál se estaba contando.
    assert baja.siguiente(10_000, 0, luego).cuenta_con(luego) == 42


def test_el_pulso_dice_cuantos_deben_avisar_y_cuenta_avisos_por_n(cliente, db, video, rifador, rifa):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    avisar(cliente, rifa, gente(1)[0])
    p = pulso(cliente, rifa)
    assert (p["conectados"], p["presencia"], p["cada_ms"]) == (1, {"uno_de": 1}, 2_000)
    llenar(db, ev, gente(12_000, 2))
    p = pulso(cliente, rifa)
    n = p["presencia"]["uno_de"]
    assert p["conectados"] == 12_001 and n == 6 and p["cada_ms"] == 3_000
    # De ahí en adelante solo se guarda al que cae en la muestra, aunque la app vieja avise siempre.
    dentro, fuera = uuid.UUID(int=5), uuid.UUID(int=(1 << 128) - 5)
    avisar(cliente, rifa, dentro)
    avisar(cliente, rifa, fuera)
    db.expire_all()
    assert db.get(Presencia, (ev.id, dentro)).peso == n and db.get(Presencia, (ev.id, fuera)) is None
    p = pulso(cliente, rifa)
    assert p["conectados"] % n == 0 and abs(p["conectados"] - 12_000) < 1_500
    trabajos.vigilar(db)
    assert uno(db).pico == p["conectados"]


def test_cuantas_personas_lo_abrieron_suma_lo_que_representa_cada_aviso(cliente, db, video, rifador, rifa):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    llenar(db, ev, gente(40, 3), hace=600)
    llenar(db, ev, gente(10, 4), peso=5, hace=600)
    assert multitud.personas(db, ev) == 90
    avisar(cliente, rifa, gente(10, 4)[0])  # ya con N = 1: ahora se sabe que es una sola
    assert multitud.personas(db, ev) == 86
    fin = bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))["ultimo"]["cifras"]
    assert (fin["personas"], fin["pico"]) == (86, 1)


def test_con_muchos_recordatorios_empieza_por_muestra(cliente, db, video, rifador, rifa, laura, monkeypatch):  # noqa: F811
    monkeypatch.setattr(multitud, "CABEN", 2)
    monkeypatch.setattr(multitud, "HOLGADO", 1)
    para = (reloj.ahora() + timedelta(hours=2)).isoformat()
    bien(cliente.put(f"{mio(rifa)}/programado", headers=rifador.h, json={"para": para}))
    for p in (laura, *(Persona(*f.crear_usuario(db)) for _ in range(3))):
        db.add(Recordatorio(en_vivo_id=uno(db).id, usuario_id=p.u.id, en=reloj.ahora()))
    db.commit()
    al_aire(cliente, rifa, rifador)
    assert pulso(cliente, rifa)["presencia"]["uno_de"] == 4
    f.ir_a(reloj.ahora() + timedelta(seconds=61))
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    assert pulso(cliente, rifa)["presencia"]["uno_de"] == 1  # no llegaron tantos


def test_un_aviso_despues_de_cerrar_no_se_guarda(cliente, db, video, rifador, rifa):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    avisar(cliente, rifa, gente(1)[0])
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    r = cliente.post(f"{pub(rifa)}/presencia", json={"sesion": str(gente(1, 9)[0])})
    error(r, 409, "EN_VIVO_CERRADO")
    assert db.scalars(select(Presencia)).all() == []
    r = cliente.post("/rifas/RF-NOEXISTE/en-vivo/presencia", json={"sesion": str(uuid.uuid4())})
    error(r, 404, "RIFA_NO_ENCONTRADA")


def test_desde_una_sola_direccion_no_se_infla_la_cuenta(cliente, db, video, rifador, rifa, monkeypatch):  # noqa: F811
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 60)
    monkeypatch.setattr(multitud, "_direcciones", multitud.Ritmo(60))
    al_aire(cliente, rifa, rifador)
    db.merge(Medida(en_vivo_id=uno(db).id, uno_de=42, antes=42, desde=reloj.ahora()))
    db.commit()
    r = [cliente.post(f"{pub(rifa)}/presencia", json={"sesion": str(uuid.UUID(int=i))}) for i in range(20)]
    assert [x.status_code for x in r] == [204] * 15 + [429] * 5


# ---- el pulso ----------------------------------------------------------------------------------------------------


def test_mientras_uno_arma_el_pulso_los_demas_reciben_el_anterior(cliente, db, video, rifador, rifa, monkeypatch):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    viejo = pulso(cliente, rifa)
    armados, seguir = [], threading.Event()
    de_verdad = vistas.contenido_del_pulso

    def lento(*a):
        armados.append(1)
        seguir.wait(10)
        return de_verdad(*a)

    monkeypatch.setattr(vistas, "contenido_del_pulso", lento)
    vistas._pulsos[uno(db).id] = vistas._Pulso(time.monotonic() - 1, 0, viejo)

    def pedir(_):
        with nueva_sesion() as otra:
            return vistas.pulso(otra, rifa.codigo)

    with ThreadPoolExecutor(6) as hilos:
        primero = hilos.submit(pedir, 0)
        while not armados:
            time.sleep(0.01)
        assert all(p["estado"] == "en_vivo" for p in hilos.map(pedir, range(20)))
        assert len(armados) == 1 and not primero.done()
        seguir.set()
    assert primero.result()["en_vivo"]


def _pulso_crudo(cliente, rifa) -> dict:  # noqa: F811
    """Con lo que esta copia de la API tenga en memoria."""
    return bien(cliente.get(f"{pub(rifa)}/pulso"))


def _textos(p: dict) -> list[str]:
    return [c["texto"] for c in p["comentarios"]]


def test_lo_que_quitan_mientras_se_arma_el_pulso_no_se_le_entrega_a_nadie(
    cliente,
    db,
    video,  # noqa: F811
    rifador,  # noqa: F811
    rifa,  # noqa: F811
    laura,  # noqa: F811
    monkeypatch,
):
    """Esa respuesta la guarda la red y la ve toda la gente: no basta con no dejarla en la memoria."""
    al_aire(cliente, rifa, rifador)
    c = bien(comentar(cliente, rifa, laura, "una grosería"))["id"]
    bien(comentar(cliente, rifa, laura, "¿Tiene papeles?"))
    de_verdad, veces = vistas.contenido_del_pulso, []

    def interrumpido(db, ev, *a):
        salida = de_verdad(db, ev, *a)
        veces.append(_textos(salida))
        if len(veces) == 1:
            with nueva_sesion() as otra:
                servicio.quitar(otra, otra.get_one(type(ev), ev.id), rifador.u, c)
        return salida

    monkeypatch.setattr(vistas, "contenido_del_pulso", interrumpido)
    vistas._pulsos.clear()
    assert _textos(_pulso_crudo(cliente, rifa)) == ["¿Tiene papeles?"]
    assert "una grosería" in veces[0]  # sí estaba cuando se empezó a armar
    assert _textos(_pulso_crudo(cliente, rifa)) == ["¿Tiene papeles?"]


@pytest.mark.parametrize("como", ["quitar", "callar", "panel"])
def test_lo_que_se_quita_en_una_copia_no_reaparece_desde_otra(cliente, db, video, rifador, rifa, laura, como):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    c = bien(comentar(cliente, rifa, laura, "una grosería"))["id"]
    assert _textos(pulso(cliente, rifa)) == ["una grosería"]
    de_la_otra = {k: v._replace(hasta=time.monotonic() + 60) for k, v in vistas._pulsos.items()}
    if como == "quitar":
        bien(cliente.delete(f"{pub(rifa)}/comentarios/{c}", headers=rifador.h))
    elif como == "callar":
        bien(cliente.post(f"{mio(rifa)}/comentarios/{c}/callar", headers=rifador.h))
    else:
        quien = Persona(*f.crear_usuario(db, roles=("administrador",)))
        bien(cliente.delete(f"/admin/en-vivos/{uno(db).id}/comentarios/{c}", headers=quien.h))
    vistas._pulsos.update(de_la_otra)  # lo que otra copia de la API todavía tiene en su memoria
    assert _textos(_pulso_crudo(cliente, rifa)) == []


def test_el_comentario_que_iba_en_camino_al_callar_no_se_ve(cliente, db, video, rifador, rifa, laura, monkeypatch):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    c = bien(comentar(cliente, rifa, laura, "una grosería"))["id"]
    revisar = servicio._bloqueado

    def en_medio(db, *quienes):
        with nueva_sesion() as otra:  # ya pasó la revisión y todavía no se guarda: justo ahí la callan
            servicio.callar(otra, rifador.u, rifa.codigo, c)
        return revisar(db, *quienes)

    monkeypatch.setattr(servicio, "_bloqueado", en_medio)
    error(comentar(cliente, rifa, laura, "otra grosería"), 403, "NO_PUEDES_COMENTAR")
    assert (
        _textos(pulso(cliente, rifa)) == []
        and len(bien(cliente.get(f"{mio(rifa)}/comentarios", headers=rifador.h))) == 0
    )


def test_lo_de_una_persona_callada_no_sale_aunque_haya_quedado_guardado(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    """Una copia anterior de la API todavía lo puede guardar."""
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    bien(comentar(cliente, rifa, rifador, "Hola"))
    _muchos(db, ev, laura.u.id, 1)
    db.add(Callado(en_vivo_id=ev.id, usuario_id=laura.u.id, en=reloj.ahora()))
    db.commit()
    assert _textos(pulso(cliente, rifa)) == ["Hola"]


def test_fijar_se_ve_en_el_pulso_siguiente(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    c = bien(comentar(cliente, rifa, laura, "¿Tiene papeles?"))["id"]
    pulso(cliente, rifa)
    bien(cliente.put(f"{mio(rifa)}/fijado", headers=rifador.h, json={"comentario_id": c}))
    assert bien(cliente.get(f"{pub(rifa)}/pulso"))["fijado"] == c  # sin esperar a que venza el anterior


# ---- lo personal aparte ------------------------------------------------------------------------------------------


def test_la_pagina_de_todos_es_la_misma_y_lo_de_cada_quien_va_aparte(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ruta = f"{pub(rifa)}/publico"
    r = cliente.get(ruta, headers=laura.h)
    assert r.headers["cache-control"] == "public, max-age=5" and r.json() == cliente.get(ruta).json()
    datos = r.json()
    ficha = datos.pop("ficha")
    completa = bien(cliente.get(pub(rifa)))
    assert "mio" not in datos and datos == {k: v for k, v in completa.items() if k != "mio"}
    assert ficha == bien(cliente.get(f"/rifas/{rifa.codigo}"))
    bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h))
    suyo = bien(cliente.get(f"{pub(rifa)}/mio", headers=laura.h))
    assert suyo == {**bien(cliente.get(pub(rifa), headers=laura.h))["mio"], "oculta": False} and suyo["me_gusta"]
    assert cliente.get(f"{pub(rifa)}/mio").status_code == 401


def test_con_mucha_gente_lo_de_cada_quien_cuesta_poco(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    """Lo piden todos los que entran con cuenta: lo que gaste de más se lo quita a la compra."""

    def pedir() -> tuple[dict, list[str]]:
        van: list[str] = []

        def contar(_c, _cur, sentencia, *_):
            van.append(sentencia)

        event.listen(motor(), "before_cursor_execute", contar)
        try:
            return bien(cliente.get(f"{pub(rifa)}/mio", headers=laura.h)), van
        finally:
            event.remove(motor(), "before_cursor_execute", contar)

    al_aire(cliente, rifa, rifador)
    pocos, con_pocos = pedir()
    assert any("soc_gustos_senales" in s for s in con_pocos)  # como al abrir la ficha: Descubrir aprende
    ev = uno(db)
    db.merge(Medida(en_vivo_id=ev.id, uno_de=42, antes=42, me_gusta=0))
    db.commit()
    multitud._abiertos.olvidar()
    vistas._de_quien.olvidar()
    assert pedir()[0] == pocos
    muchos, con_muchos = pedir()
    assert muchos == pocos and not any(s.startswith(("INSERT", "UPDATE")) for s in con_muchos)
    assert len(con_muchos) <= 8, con_muchos
    # Lo que cambia se ve de una vez, aunque lo de la rifa se recuerde un momento.
    bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h))
    assert pedir()[0]["me_gusta"]


# ---- comentarios y me gusta --------------------------------------------------------------------------------------


def _muchos(db, ev, autor, n: int) -> None:
    filas = [{"en_vivo_id": ev.id, "autor_id": autor, "texto": f"c{i}", "en": reloj.ahora()} for i in range(n)]
    db.execute(insert(Comentario), filas)
    db.commit()


def test_entre_muchos_comentarios_siempre_sale_lo_que_importa(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    fijada = bien(comentar(cliente, rifa, laura, "la fijada"))["id"]
    pregunta = bien(comentar(cliente, rifa, laura, "¿Tiene papeles?"))["id"]
    bien(cliente.put(f"{mio(rifa)}/fijado", headers=rifador.h, json={"comentario_id": fijada}))
    _muchos(db, ev, laura.u.id, 80)
    bien(comentar(cliente, rifa, rifador, "Sí, a tu nombre", responde_a=pregunta))
    _muchos(db, ev, laura.u.id, 80)
    salen = pulso(cliente, rifa)["comentarios"]
    assert len(salen) == 50 and [c["id"] for c in salen] == sorted(c["id"] for c in salen)
    assert [c["texto"] for c in salen[:3]] == ["la fijada", "¿Tiene papeles?", "Sí, a tu nombre"]
    assert salen[-1]["texto"] == "c79"
    # Al minuto ya no tapa a los demás; el fijado sigue.
    f.ir_a(reloj.ahora() + timedelta(seconds=61))
    assert [c["texto"] for c in pulso(cliente, rifa)["comentarios"][:2]] == ["la fijada", "c31"]
    # Y los que no salieron siguen guardados para el rifador.
    vistos, antes = [], None
    while hoja := bien(
        cliente.get(f"{mio(rifa)}/comentarios", headers=rifador.h, params={"antes": antes} if antes else {})
    ):
        vistos, antes = [*hoja, *vistos], hoja[0]["id"]
    assert len(vistos) == 163 and vistos[0]["texto"] == "la fijada"


def test_con_demasiados_comentarios_se_pide_esperar_y_el_rifador_siempre_puede(
    cliente,
    db,
    video,  # noqa: F811
    rifador,  # noqa: F811
    rifa,  # noqa: F811
    laura,  # noqa: F811
    monkeypatch,
):
    monkeypatch.setattr(multitud, "COMENTARIOS_SEGUNDO", 2)
    monkeypatch.setattr(multitud, "_comentarios", multitud.Ritmo(30))
    al_aire(cliente, rifa, rifador)
    bien(comentar(cliente, rifa, laura, "uno"))
    bien(comentar(cliente, rifa, laura, "dos"))
    r = comentar(cliente, rifa, laura, "tres")
    error(r, 429, "MUCHOS_COMENTARIOS")
    assert r.json()["error"]["mensaje"] == "Hay mucha gente comentando. Inténtalo en unos segundos."
    bien(comentar(cliente, rifa, rifador, "Ya les respondo"))


def test_una_sola_cuenta_no_gasta_el_cupo_de_todos(cliente, db, video, rifador, rifa, laura, monkeypatch):  # noqa: F811
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 1_000)
    monkeypatch.setattr(multitud, "COMENTARIOS_SEGUNDO", 25)
    monkeypatch.setattr(multitud, "_comentarios", multitud.Ritmo(60))
    al_aire(cliente, rifa, rifador)
    codigos = [comentar(cliente, rifa, laura, f"c{i}").status_code for i in range(40)]
    assert codigos == [201] * 20 + [429] * 20
    error(comentar(cliente, rifa, laura, "otro"), 429, "DEMASIADAS_CONSULTAS")
    bien(comentar(cliente, rifa, Persona(*f.crear_usuario(db)), "¿Tiene papeles?"))


def test_los_me_gusta_se_guardan_juntos_y_nadie_cuenta_dos_veces(cliente, db, video, rifador, rifa):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    gente_ = [f.crear_usuario(db)[0].id for _ in range(12)]
    db.commit()
    with ThreadPoolExecutor(12) as hilos:
        list(hilos.map(lambda u: multitud.dar_me_gusta(ev.id, u), gente_ * 3))
    assert db.scalar(select(func.count()).where(MeGusta.en_vivo_id == ev.id)) == 12
    assert pulso(cliente, rifa)["me_gusta"] == 12
    # Si el conteo se descuadra (una copia vieja de la API guardó alguno), el trabajo lo confirma.
    db.get(Medida, ev.id, populate_existing=True).me_gusta = 3
    db.commit()
    trabajos.vigilar(db)
    assert pulso(cliente, rifa)["me_gusta"] == 12


def test_el_me_gusta_no_pregunta_cada_vez_cual_en_vivo_esta_al_aire(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    avisar(cliente, rifa, gente(1)[0])
    pide: list[str] = []

    def antes(_con, _cur, sql, *_):
        pide.append(sql)

    event.listen(motor(), "before_cursor_execute", antes)
    try:
        assert bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h)) == {"me_gusta": 1}
    finally:
        event.remove(motor(), "before_cursor_execute", antes)
    assert not [x for x in pide if "FROM rifas" in x]
    # Si ese terminó y ya salió otro con la misma rifa, el me gusta va para el nuevo.
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    error(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h), 409, "EN_VIVO_CERRADO")
    al_aire(cliente, rifa, rifador)
    assert bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h)) == {"me_gusta": 1}


def test_comentar_no_pregunta_dos_veces_lo_mismo(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    pide: list[str] = []

    def antes(_con, _cur, sql, *_):
        pide.append(sql)

    event.listen(motor(), "before_cursor_execute", antes)
    try:
        bien(cliente.post(f"{pub(rifa)}/comentarios", json={"texto": "¡Hola!"}, headers=laura.h))
    finally:
        event.remove(motor(), "before_cursor_execute", antes)
    assert len([x for x in pide if "FROM rifas" in x or "FROM viv_en_vivos" in x]) == 1
    assert len([x for x in pide if "viv_callados" in x]) == 1


def test_los_me_gusta_a_medias_no_detienen_el_trabajo_que_cuida_el_en_vivo(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    avisar(cliente, rifa, gente(1)[0])
    with nueva_sesion() as otra:
        otra.add(MeGusta(en_vivo_id=ev.id, usuario_id=laura.u.id, en=reloj.ahora()))
        otra.flush()
        trabajos.vigilar(db)
        assert uno(db).pico == 1


def test_lo_que_llega_mientras_se_guarda_sale_en_la_tanda_siguiente():
    tandas, seguir = [], threading.Event()

    def guardar(van):
        tandas.append(len(van))
        if len(tandas) == 1:
            seguir.wait(10)
        if "malo" in van:
            raise ValueError("no")
        return [x.upper() for x in van]

    t = multitud.Tanda(guardar)
    with ThreadPoolExecutor(8) as hilos:
        primero = hilos.submit(t.sumar, "a")
        while not tandas:
            time.sleep(0.01)
        demas = [hilos.submit(t.sumar, x) for x in "bcdefg"]
        while len(t._cola) < 6:
            time.sleep(0.01)
        seguir.set()
        assert [p.result() for p in (primero, *demas)] == list("ABCDEFG") and tandas == [1, 6]
    with pytest.raises(ValueError):
        t.sumar("malo")
    assert t.sumar("z") == "Z"  # una tanda que falla no daña la que sigue


# ---- la compra va primero ----------------------------------------------------------------------------------------


@pytest.fixture
def pocos_turnos(cliente, monkeypatch):
    """Una API con 8 turnos en la base, para llenarla con poca gente."""
    monkeypatch.setattr(nucleo_db, "TURNOS", 8)
    monkeypatch.setattr(nucleo_db, "ESPERA_TURNO", 1.5)
    nucleo_db._filas.clear()
    yield
    nucleo_db._filas.clear()


def test_con_el_en_vivo_lleno_se_puede_comprar(
    cliente,
    db,
    video,  # noqa: F811
    rifador,  # noqa: F811
    rifa,  # noqa: F811
    laura,  # noqa: F811
    monkeypatch,
    pocos_turnos,
):
    """Mucha gente abre la página, pide el pulso y comenta, y nada de eso termina. La compra entra igual."""
    al_aire(cliente, rifa, rifador)
    vistas._pulsos.clear()
    seguir, adentro = threading.Event(), []
    armar, guardar = vistas.contenido_del_pulso, servicio.comentar

    def lento(hacer, *a):
        adentro.append(hacer)
        seguir.wait(30)
        return hacer(*a)

    monkeypatch.setattr(vistas, "contenido_del_pulso", lambda *a: lento(armar, *a))
    monkeypatch.setattr(servicio, "comentar", lambda *a: lento(guardar, *a))
    monkeypatch.setattr(multitud, "ESPERA_MIRAR", 30, raising=False)
    otra = Persona(*f.crear_usuario(db))
    with ThreadPoolExecutor(20) as hilos:
        mirando = [hilos.submit(cliente.get, f"{pub(rifa)}/{cual}") for cual in ("pulso", "publico") * 5]
        comentando = [hilos.submit(comentar, cliente, rifa, otra, f"c{i}") for i in range(10)]
        try:
            limite = time.monotonic() + 10
            while not (armar in adentro and guardar in adentro) and time.monotonic() < limite:
                time.sleep(0.02)
            time.sleep(0.5)
            pago = comprar(cliente, db, rifa, laura, [7])
        finally:
            seguir.set()
        assert pago.estado == "aprobado"
        assert all(x.result().status_code == 200 for x in mirando)
        assert {x.result().status_code for x in comentando} <= {201, 429}


def test_lo_que_es_igual_para_todos_sale_aunque_la_compra_tenga_todos_los_turnos(
    cliente,
    db,
    video,  # noqa: F811
    rifador,  # noqa: F811
    rifa,  # noqa: F811
    monkeypatch,
):
    al_aire(cliente, rifa, rifador)
    vistas._pulsos.clear()
    monkeypatch.setattr(nucleo_db, "TURNOS", 0)
    monkeypatch.setattr(nucleo_db, "ESPERA_TURNO", 0.1)
    nucleo_db._filas.clear()
    try:
        assert bien(cliente.get(f"{pub(rifa)}/pulso"))["en_vivo"]
        primera = bien(cliente.get(f"{pub(rifa)}/publico"))
        # La segunda sale de la memoria, sin pedir nada a la base.
        monkeypatch.setattr(nucleo_db, "nueva_sesion", None)
        monkeypatch.setattr(multitud, "nueva_sesion", None)
        assert bien(cliente.get(f"{pub(rifa)}/publico")) == primera
    finally:
        nucleo_db._filas.clear()


def test_lo_del_en_vivo_no_usa_las_conexiones_de_los_limites(cliente, db, video, rifador, rifa, laura):  # noqa: F811
    """Al apartar un boleto se cuenta por esas cinco conexiones: el en vivo lleva las suyas."""
    al_aire(cliente, rifa, rifador)
    salidas: list[int] = []

    def sale(*_a):
        salidas.append(1)

    event.listen(nucleo_db.motor_aparte(), "checkout", sale)
    try:
        avisar(cliente, rifa, gente(1)[0])
        bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h))
        llenar(db, uno(db), gente(4_000, 7))
        assert pulso(cliente, rifa)["presencia"]["uno_de"] > 1  # cambió la muestra: también eso se anota
        bien(cliente.get(f"{pub(rifa)}/publico"))
        assert salidas == []
    finally:
        event.remove(nucleo_db.motor_aparte(), "checkout", sale)


def test_los_avisos_que_no_caben_tambien_dicen_cuanta_gente_hay(cliente, db, video, rifador, rifa, monkeypatch):  # noqa: F811
    """Si la API se ahoga, los avisos no alcanzan a guardarse. Eso no es menos gente: si bajara N, avisarían todos y se
    ahogaría más (medido con cien mil: N pasaba de 42 a 1)."""
    al_aire(cliente, rifa, rifador)
    hace = reloj.ahora() - timedelta(minutes=5)
    db.merge(Medida(en_vivo_id=uno(db).id, uno_de=42, antes=42, desde=hace))
    db.commit()
    multitud._abiertos.olvidar()
    de_la_muestra = uuid.UUID(int=5)
    avisar(cliente, rifa, de_la_muestra)
    monkeypatch.setattr(multitud, "ESPERA", 0.01)
    monkeypatch.setattr(multitud, "_con_cuenta", multitud.Lugares(0))  # no cabe nadie más
    multitud._llegada.__init__()
    for _ in range(90):
        error(cliente.post(f"{pub(rifa)}/presencia", json={"sesion": str(de_la_muestra)}), 429, "MUCHA_GENTE")
    _, n = multitud._llegada._van[uno(db).id]
    assert n == 90
    multitud._llegada._van[uno(db).id] = (time.monotonic() - 1.01, n)  # todos en un segundo
    assert pulso(cliente, rifa)["presencia"]["uno_de"] == 42
    # Con varias copias de la API, a esta le llegan pocos: mientras haya quien no cabe, tampoco baja.
    vistas._pulsos.clear()
    multitud._llegada._van[uno(db).id] = (time.monotonic() - 10, 90)
    assert pulso(cliente, rifa)["presencia"]["uno_de"] == 42
    vistas._pulsos.clear()
    multitud._llegada._van[uno(db).id] = (time.monotonic() - 10, 90)
    multitud._llegada._no_cupo[uno(db).id] -= 61
    assert pulso(cliente, rifa)["presencia"]["uno_de"] < 42


def test_el_proceso_de_los_trabajos_no_baja_la_muestra(cliente, db, video, rifador, rifa):  # noqa: F811
    """A él no le llegan los avisos ni sabe cuántos se rechazaron: que cuente pocos no dice que se hayan ido."""
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    ev.estudio = {**ev.estudio, "propio": {"id": "p1"}}
    db.merge(Medida(en_vivo_id=ev.id, uno_de=42, antes=42, desde=reloj.ahora() - timedelta(minutes=5)))
    db.commit()
    multitud._llegada.__init__()
    assert trabajos.pulsos(db) == 1 and video.pulsos[-1]["presencia"]["uno_de"] == 42
    assert multitud.uno_de(db, ev.id) == 42
    llenar(db, ev, [s for s in gente(300_000, 7) if cae(s, 42)][:5_000])  # subirla sí puede: eso sí lo ve en la base
    assert trabajos.pulsos(db) == 1 and video.pulsos[-1]["presencia"]["uno_de"] > 42
    db.merge(Medida(en_vivo_id=ev.id, uno_de=42, antes=42, desde=reloj.ahora() - timedelta(minutes=5)))
    db.query(Presencia).delete()
    db.commit()
    vistas._pulsos.clear()
    assert pulso(cliente, rifa)["presencia"]["uno_de"] < 42  # la API, que sí los ve, la baja


def test_quien_no_cae_en_la_muestra_recibe_respuesta_aunque_este_lleno(cliente, db, video, rifador, rifa, monkeypatch):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    db.merge(Medida(en_vivo_id=uno(db).id, uno_de=42, antes=42, desde=reloj.ahora()))
    db.commit()
    multitud._abiertos.olvidar()
    avisar(cliente, rifa, uuid.UUID(int=5))  # ya se sabe cuál está al aire
    monkeypatch.setattr(multitud, "ESPERA", 0.01)
    monkeypatch.setattr(multitud, "_con_cuenta", multitud.Lugares(0))
    multitud._llegada.__init__()
    avisar(cliente, rifa, uuid.UUID(int=(1 << 128) - 5))
    assert multitud._llegada._van == {}


def _sabido_hace(rifa, hace: float, uno_de: int | None = None) -> None:  # noqa: F811
    """Lo que esta copia recuerda del en vivo, como si lo hubiera leído hace `hace` segundos."""
    (clave,) = [k for k in multitud._abiertos._listo if k == rifa.codigo]
    _, (ev_id, n) = multitud._abiertos._listo[clave]
    multitud._abiertos._listo[clave] = (time.monotonic() - hace, (ev_id, uno_de or n))


def _que_no_caen(n: int, uno_de: int) -> list[uuid.UUID]:
    return [s for s in gente(n * 3) if not cae(s, uno_de)][:n]


def test_si_la_gente_se_fue_una_copia_no_se_queda_con_la_muestra_vieja(cliente, db, video, rifador, rifa):  # noqa: F811
    """Eran 42.000 y quedan 50. Otra copia ya bajó N a 1; esta recuerda 42 y a ninguno de los 50 le toca esa muestra."""
    al_aire(cliente, rifa, rifador)
    avisar(cliente, rifa, _que_no_caen(1, 42)[0])
    _sabido_hace(rifa, multitud.SABIDO + 1, uno_de=42)
    for s in _que_no_caen(50, 42):
        avisar(cliente, rifa, s)
    vistas._pulsos.clear()
    assert pulso(cliente, rifa)["conectados"] == 50


def test_lo_viejo_lo_vuelve_a_mirar_uno_solo_y_los_demas_no_esperan(
    cliente,
    db,
    video,  # noqa: F811
    rifador,  # noqa: F811
    rifa,  # noqa: F811
    monkeypatch,
):
    al_aire(cliente, rifa, rifador)
    sesiones = _que_no_caen(12, 42)
    avisar(cliente, rifa, sesiones[0])
    _sabido_hace(rifa, multitud.SABIDO + 1, uno_de=42)
    mira, seguir, miradas, real = threading.Event(), threading.Event(), [], multitud._abierto

    def despacio(codigo: str) -> tuple[uuid.UUID, int]:
        miradas.append(codigo)
        mira.set()
        assert seguir.wait(20)
        return real(codigo)

    monkeypatch.setattr(multitud, "_abierto", despacio)
    with ThreadPoolExecutor(max_workers=12) as hilos:
        primero = hilos.submit(avisar, cliente, rifa, sesiones[0])
        try:
            assert mira.wait(20)
            for x in [hilos.submit(avisar, cliente, rifa, s) for s in sesiones[1:]]:
                x.result(timeout=10)  # responden aunque el primero siga mirando
            assert len(miradas) == 1 and not primero.done()
        finally:
            seguir.set()
        primero.result(timeout=10)


def test_a_quien_mira_uno_que_ya_termino_se_le_dice(cliente, db, video, rifador, rifa):  # noqa: F811
    """Lo cerró otra copia: aquí se recuerda al aire, y a quien no cae en la muestra se le respondía que todo bien."""
    al_aire(cliente, rifa, rifador)
    sesiones = _que_no_caen(3, 42)
    avisar(cliente, rifa, sesiones[0])
    recuerda = dict(multitud._abiertos._listo)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    multitud._abiertos._listo.update(recuerda)
    _sabido_hace(rifa, multitud.SABIDO + 1, uno_de=42)
    for s in sesiones:
        error(cliente.post(f"{pub(rifa)}/presencia", json={"sesion": str(s)}), 409, "EN_VIVO_CERRADO")


def test_si_no_hay_lugar_para_volver_a_mirar_se_sigue_con_lo_sabido(cliente, db, video, rifador, rifa, monkeypatch):  # noqa: F811
    al_aire(cliente, rifa, rifador)
    s = _que_no_caen(1, 42)[0]
    avisar(cliente, rifa, s)
    _sabido_hace(rifa, multitud.SABIDO + 1, uno_de=42)
    monkeypatch.setattr(multitud, "ESPERA", 0.01)
    with monkeypatch.context() as m:
        m.setattr(multitud, "_con_cuenta", multitud.Lugares(0))
        avisar(cliente, rifa, s)
    assert multitud._abiertos.lo_ultimo(rifa.codigo)[0][1] == 42
    avisar(cliente, rifa, s)  # ya hay lugar: el que sigue sí lo vuelve a mirar
    assert multitud._abiertos.lo_ultimo(rifa.codigo)[0][1] == 1


def test_lo_que_se_hace_con_cuenta_en_el_en_vivo_tiene_pocos_lugares(monkeypatch):
    monkeypatch.setattr(multitud, "ESPERA", 0.05)

    async def correr() -> int:
        dentro = [multitud.lugar() for _ in range(multitud.A_LA_VEZ)]
        for d in dentro:
            await anext(d)
        with pytest.raises(ErrorClover) as e:
            await anext(multitud.lugar_para_comentar())
        await dentro[0].aclose()
        await anext(multitud.lugar_para_comentar())
        return e.value.estado_http

    assert asyncio.run(correr()) == 429
    assert multitud.A_LA_VEZ <= nucleo_db.TURNOS // 3
