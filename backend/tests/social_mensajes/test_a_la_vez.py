"""Dos peticiones de verdad al mismo tiempo: lo que se crea «si falta» queda una sola vez y nadie recibe un 500."""

import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from sqlalchemy import func, select

from app.core.db import nueva_sesion
from app.modulos.social_mensajes import canal, reportes, servicio
from app.modulos.social_mensajes.modelos import Caso, Conversacion, Mensaje, Participante, Reporte
from tests.social_mensajes import ayudas as a


@pytest.fixture
def al_tiempo(monkeypatch) -> Callable[..., list[Any]]:  # type: ignore[no-untyped-def]
    """Corre las funciones en hilos y las junta justo antes de insertar, cuando ambas ya vieron que «no existe»."""

    def correr(*funciones: Callable[[], Any]) -> list[Any]:
        barrera = threading.Barrier(len(funciones))
        real = servicio.crear_o_leer

        def junto(*args: Any) -> Any:
            barrera.wait(timeout=20)
            return real(*args)

        monkeypatch.setattr(servicio, "crear_o_leer", junto)
        with ThreadPoolExecutor(len(funciones)) as ex:
            salidas = [t.result(timeout=60) for t in [ex.submit(f) for f in funciones]]
        monkeypatch.setattr(servicio, "crear_o_leer", real)
        return salidas

    return correr


def _cuantos(db, consulta) -> int:  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.scalar(select(func.count()).select_from(consulta.subquery()))


def test_la_bandeja_y_los_archivados_crean_un_solo_canal(cliente, db, al_tiempo) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario_rifa(db)
    canales = select(Conversacion).where(Conversacion.tipo == "canal", Conversacion.rifa_id == esc["rifa"].id)
    assert _cuantos(db, canales) == 0
    pedir = [
        lambda: cliente.get("/mensajes/bandeja", headers=a.h(esc["t_laura"])),
        lambda: cliente.get("/mensajes/bandeja?archivadas=true", headers=a.h(esc["t_laura"])),
    ]
    respuestas = al_tiempo(*pedir)
    assert [r.status_code for r in respuestas] == [200, 200], [r.text for r in respuestas]
    assert _cuantos(db, canales) == 1


def test_varias_bandejas_con_varios_canales_no_se_traban(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from tests import fabricas as f

    esc = a.escenario_rifa(db)
    rifas = [esc["rifa"]]
    for _ in range(3):
        otra = f.crear_rifa(db, esc["rifador"], cantidad=100)
        f.vender(db, otra, [1], esc["laura"])
        rifas.append(otra)
    with ThreadPoolExecutor(8) as ex:
        codigos = list(
            ex.map(lambda t: cliente.get("/mensajes/bandeja", headers=a.h(t)).status_code, [esc["t_laura"]] * 8)
        )
    assert codigos == [200] * 8
    assert _cuantos(db, select(Conversacion).where(Conversacion.rifa_id.in_([r.id for r in rifas]))) == 4


def test_abrir_el_mismo_chat_desde_dos_lados(cliente, db, al_tiempo) -> None:  # type: ignore[no-untyped-def]
    laura, t_laura = a.comprador(db, "laura.r")
    juan, t_juan = a.comprador(db, "juan.p", "Juan", "Pérez")

    def abrir(token: str, otra: Any) -> Callable[[], Any]:
        return lambda: cliente.post("/conversaciones", headers=a.h(token), json={"usuario_id": str(otra)})

    uno, dos = al_tiempo(abrir(t_laura, juan.id), abrir(t_juan, laura.id))
    assert uno.status_code < 300 and dos.status_code < 300, (uno.text, dos.text)
    assert uno.json()["id"] == dos.json()["id"]
    assert _cuantos(db, select(Participante)) == 2


def test_marcar_leido_el_canal_dos_veces(cliente, db, al_tiempo) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario_rifa(db)
    conv = canal.asegurar_canal(db, esc["rifa"])
    db.commit()
    url = f"/conversaciones/{conv.id}/lectura"
    leer = lambda: cliente.post(url, headers=a.h(esc["t_laura"]), json={})  # noqa: E731
    assert [r.status_code for r in al_tiempo(leer, leer)] == [200, 200]
    assert _cuantos(db, select(Participante).where(Participante.conversacion_id == conv.id)) == 1


def test_el_mismo_mensaje_enviado_dos_veces_sale_una(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t_laura = a.comprador(db, "laura.r")
    juan, _ = a.comprador(db, "juan.p", "Juan", "Pérez")
    conv = a.abrir(cliente, t_laura, usuario_id=str(juan.id))
    with ThreadPoolExecutor(6) as ex:
        rs = list(ex.map(lambda _: a.enviar(cliente, t_laura, conv["id"], "Hola", id_cliente="x-1"), range(6)))
    assert all(r.status_code < 300 for r in rs), [r.text for r in rs]
    assert _cuantos(db, select(Mensaje).where(Mensaje.id_cliente == "x-1")) == 1


def test_dos_reportes_del_mismo_objetivo_quedan_en_un_caso(cliente, db) -> None:  # type: ignore[no-untyped-def]
    malo, _ = a.comprador(db, "malo.m", "Mario", "Malo")
    tokens = [a.comprador(db, f"quien.{i}", f"Quien{i}", "Reporta")[1] for i in range(5)]
    cuerpo = {"objeto_tipo": "perfil", "objeto_id": malo.codigo, "motivo_codigo": "suplantacion"}
    with ThreadPoolExecutor(5) as ex:
        rs = list(ex.map(lambda t: cliente.post("/reportes", headers=a.h(t), json=cuerpo), tokens))
    assert all(r.status_code < 300 for r in rs), [r.text for r in rs]
    assert _cuantos(db, select(Caso)) == 1 and _cuantos(db, select(Reporte)) == 5


def test_dos_casos_de_clover_sobre_lo_mismo(db, al_tiempo) -> None:  # type: ignore[no-untyped-def]
    def abrir() -> str:
        with nueva_sesion() as s:
            caso = reportes.caso_de_sistema(s, "grupo", "g-1", None, "otro", "Prueba")
            s.commit()
            return caso.codigo

    uno, dos = al_tiempo(abrir, abrir)
    assert uno == dos
