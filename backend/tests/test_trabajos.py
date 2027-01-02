"""Los carriles de trabajos: lo que espera una persona no queda detrás de lo largo, y nada corre dos veces a la vez."""

import asyncio
import threading
import time

import pytest
from sqlalchemy import select, text

from app import trabajos
from app.core.db import motor
from app.main import app as _app  # noqa: F401  (registra los trabajos de todos los módulos)
from app.modulos.acceso.modelos import DispositivoPush, MensajeSimulado
from app.modulos.avisos import servicio
from app.modulos.avisos.enlaces import enlace
from tests.fabricas import crear_usuario

SELLOS = "transparencia.transparencia_sellos"
CELULAR = "avisos.avisos_celular"


@pytest.fixture
def poner(monkeypatch):
    """Cambia la función de un trabajo mientras dura la prueba."""
    monkeypatch.setattr(trabajos, "_TRABAJOS", dict(trabajos._TRABAJOS))
    return lambda nombre, funcion: trabajos.registrar_trabajo(nombre, funcion)


def _hasta(condicion, segundos: float = 15) -> bool:  # type: ignore[no-untyped-def]
    limite = time.monotonic() + segundos
    while time.monotonic() < limite:
        if condicion():
            return True
        time.sleep(0.05)
    return False


def _con_ciclo(que, **k) -> None:  # type: ignore[no-untyped-def]
    """Corre `que()` en otro hilo con el ciclo andando, y lo apaga."""

    async def todo() -> None:
        tarea = asyncio.create_task(trabajos.ciclo(**{"intervalo": 1, "intervalo_rapido": 0.2, **k}))
        try:
            await asyncio.to_thread(que)
        finally:
            tarea.cancel()
            with pytest.raises(asyncio.CancelledError):
                await tarea

    asyncio.run(todo())


def _aviso_urgente(db):  # type: ignore[no-untyped-def]
    u, _ = crear_usuario(db)
    db.add(DispositivoPush(usuario_id=u.id, token=f"tel-{u.id}", plataforma="android"))
    servicio.avisar(db, u.id, "compra_aprobada", "Ya son tuyos", "Tus boletos", clave="x", enlace=enlace("boletos"))
    db.commit()

    def llego() -> bool:
        db.rollback()
        q = select(MensajeSimulado.id).where(MensajeSimulado.canal == "push", MensajeSimulado.destino == f"tel-{u.id}")
        return db.scalar(q) is not None

    return llego


def test_cada_trabajo_tiene_un_solo_carril_y_todos_existen() -> None:
    nombres = [n for carril in trabajos.CARRILES.values() for n in carril]
    assert len(nombres) == len(set(nombres))
    assert set(nombres) <= set(trabajos._TRABAJOS), set(nombres) - set(trabajos._TRABAJOS)
    repartidos = [n for c in trabajos.CARRILES for n in trabajos.del_carril(c)]
    assert sorted(repartidos) == sorted(trabajos._TRABAJOS)
    assert SELLOS not in {n for c in trabajos.RAPIDOS for n in trabajos.CARRILES[c]}


def test_vigilar_los_en_vivos_no_espera_a_nadie() -> None:
    """Es lo que vuelve a prender un video caído e insiste en un corte que falló."""
    carril = next(c for c, nombres in trabajos.CARRILES.items() if "en_vivo.vigilar_en_vivos" in nombres)
    assert carril in trabajos.RAPIDOS and trabajos.CARRILES[carril] == ("en_vivo.vigilar_en_vivos",)


def test_un_aviso_urgente_llega_mientras_corre_un_trabajo_largo(db, poner) -> None:
    empezo, soltar = threading.Event(), threading.Event()

    def largo(_db) -> int:  # type: ignore[no-untyped-def]
        empezo.set()
        soltar.wait(30)
        return 1

    poner(SELLOS, largo)
    poner("social_contenido.aprender_gustos", largo)  # y otro del carril de fondo
    llego = _aviso_urgente(db)

    def mirar() -> None:
        try:
            assert empezo.wait(10)
            assert _hasta(llego) and not soltar.is_set()
        finally:
            soltar.set()

    _con_ciclo(mirar)


def test_dos_instancias_no_corren_el_mismo_trabajo_a_la_vez(db, poner) -> None:
    corriendo, choques, vueltas, saltos = threading.Semaphore(1), [], [], []

    def solo_uno(sesion) -> int:  # type: ignore[no-untyped-def]
        if not corriendo.acquire(blocking=False):
            choques.append(1)
            return 0
        sesion.execute(text("select 1"))
        sesion.commit()  # el candado sigue después de un commit
        time.sleep(0.15)
        corriendo.release()
        vueltas.append(threading.current_thread().name)
        return 1

    poner(CELULAR, solo_uno)
    listos = threading.Barrier(2)

    def instancia() -> None:
        listos.wait()
        hasta = time.monotonic() + 20
        while len(vueltas) < 8 and time.monotonic() < hasta:  # la que llega tarde salta: cuántas veces, es azar
            if trabajos.ejecutar_carril("avisos")[0][CELULAR] is None:
                saltos.append(1)

    hilos = [threading.Thread(target=instancia) for _ in range(2)]
    [h.start() for h in hilos]
    [h.join() for h in hilos]
    assert not choques and len(vueltas) >= 8
    assert saltos  # sí se cruzaron: si no, la prueba no diría nada


def test_si_otra_instancia_lo_tiene_se_salta_y_despues_vuelve_a_correr(db, poner) -> None:
    poner(CELULAR, lambda _db: 7)
    with motor().connect() as otra:
        llave = {"e": trabajos._ESPACIO_CANDADO, "n": CELULAR}
        assert otra.scalar(text("select pg_try_advisory_lock(:e, hashtext(:n))"), llave)
        assert trabajos.ejecutar_carril("avisos")[0][CELULAR] is None
        otra.scalar(text("select pg_advisory_unlock(:e, hashtext(:n))"), llave)
    assert trabajos.ejecutar_carril("avisos")[0][CELULAR] == 7
    candados = text(  # pg_locks trae los de todas las bases
        "select count(*) from pg_locks where locktype = 'advisory' and granted"
        " and database = (select oid from pg_database where datname = current_database())"
    )
    assert db.scalar(candados) == 0


def test_el_que_falla_queda_registrado_y_no_frena_a_los_demas(db, poner, monkeypatch) -> None:
    registrados: list[str] = []
    monkeypatch.setattr(trabajos.log, "exception", lambda _e, **k: registrados.append(k["trabajo"]))

    def falla(sesion) -> int:  # type: ignore[no-untyped-def]
        sesion.execute(text("select 1 / 0"))
        return 1

    def se_corta(sesion) -> int:  # type: ignore[no-untyped-def]
        sesion.execute(text("select pg_terminate_backend(pg_backend_pid())"))
        return 1

    poner("avisos.avisos_programados", falla)
    poner("avisos.avisos_repartir", se_corta)
    llego = _aviso_urgente(db)
    hechos, _ = trabajos.ejecutar_carril("avisos")
    assert hechos["avisos.avisos_programados"] == hechos["avisos.avisos_repartir"] == -1
    assert hechos[CELULAR] == 1 and llego()
    assert registrados == ["avisos.avisos_programados", "avisos.avisos_repartir"]
    # Ninguno se quedó con el candado: se vuelven a intentar.
    poner("avisos.avisos_programados", lambda _db: 1)
    poner("avisos.avisos_repartir", lambda _db: 1)
    hechos, _ = trabajos.ejecutar_carril("avisos")
    assert hechos["avisos.avisos_programados"] == hechos["avisos.avisos_repartir"] == 1


def test_un_trabajo_largo_cede_el_turno_y_se_detiene_al_apagar(db, poner, monkeypatch) -> None:
    monkeypatch.setattr(trabajos, "TURNO_SEGUNDOS", 0.3)
    tandas: list[float] = []

    def por_tandas(_db) -> int:  # type: ignore[no-untyped-def]
        while True:
            tandas.append(time.monotonic())
            time.sleep(0.05)
            if not trabajos.sigue():
                return len(tandas)

    poner(SELLOS, por_tandas)
    hechos, quedo = trabajos.ejecutar_carril("sellado")
    assert quedo and 1 < hechos[SELLOS] < 10
    monkeypatch.setattr(trabajos, "TURNO_SEGUNDOS", 60)
    antes = len(tandas)
    empezo = time.monotonic()
    _con_ciclo(lambda: _hasta(lambda: len(tandas) > antes + 1))
    assert time.monotonic() - empezo < 20  # apagar no espera el minuto del turno
    assert trabajos.sigue() is True  # fuera de un carril no hay turno


def test_el_sellado_de_verdad_guarda_lo_que_alcanzo_en_su_turno(db, monkeypatch) -> None:
    from app.modulos.transparencia.modelos import Huella
    from tests.fabricas import crear_rifa, crear_rifador, vender

    rifa = crear_rifa(db, crear_rifador(db)[0])
    vender(db, rifa, list(range(60)), crear_usuario(db)[0])
    db.query(Huella).delete()
    db.commit()
    monkeypatch.setattr(trabajos, "TURNO_SEGUNDOS", 0)
    vueltas = 0
    quedo = True
    while quedo and vueltas < 100:
        _, quedo = trabajos.ejecutar_carril("sellado")
        vueltas += 1
        db.rollback()
    assert vueltas > 3 and db.query(Huella).filter(Huella.hash_pdf.is_not(None)).count() == 60
