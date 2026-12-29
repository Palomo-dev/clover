"""Un aviso interno que falla se guarda y se intenta de nuevo, cada vez con más espera; su efecto queda una sola vez."""

from datetime import timedelta
from itertools import pairwise

import pytest
from sqlalchemy import func, select, text

from app.core import eventos, reloj
from app.core.eventos import ESPERAS, EventoFallido
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos import negocio
from app.modulos.avisos.modelos import Aviso
from app.modulos.boletos import servicio as boletos
from app.modulos.dinero_entrega import devoluciones
from app.modulos.dinero_entrega.modelos import Devolucion
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import Pago
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.sorteos import servicio as sorteos
from tests.fabricas import crear_rifa, crear_rifador, crear_usuario, ir_a

NOMBRE = "prueba.reintento"


@pytest.fixture
def fragil(monkeypatch):
    """Un suscriptor que escribe y después falla las veces que se le diga."""
    estado = {"faltan": 1, "intentos": 0}

    def _fragil(db, datos):
        estado["intentos"] += 1
        db.execute(text("INSERT INTO festivos (fecha, nombre) VALUES ('2099-01-02', :n)"), {"n": datos["x"]})
        if estado["faltan"] > 0:
            estado["faltan"] -= 1
            raise RuntimeError("documento 1020304050")  # el mensaje de un error puede traer datos de alguien

    monkeypatch.setitem(eventos._suscriptores, NOMBRE, [_fragil])
    yield estado


@pytest.fixture(autouse=True)
def _sin_rastro(db):
    yield
    db.rollback()
    db.execute(text("DELETE FROM festivos WHERE fecha = '2099-01-02'"))
    db.commit()


def _efectos(db) -> int:
    return db.scalar(text("SELECT count(*) FROM festivos WHERE fecha = '2099-01-02'"))


def _pasar(**cuanto) -> None:
    ir_a(reloj.ahora() + timedelta(**cuanto))


def test_se_guarda_y_se_aplica_una_sola_vez(db, fragil):
    assert eventos.publicar(db, NOMBRE, {"x": "uno"}) == 0
    db.commit()
    fila = db.scalar(select(EventoFallido))
    assert (fila.evento, fila.datos, fila.estado, fila.intentos) == (NOMBRE, {"x": "uno"}, "pendiente", 1)
    assert "1020304050" not in fila.error and "RuntimeError" in fila.error
    assert _efectos(db) == 0

    assert eventos.reintentar(db) == 0 and fragil["intentos"] == 1  # todavía no le toca
    _pasar(minutes=2)
    assert eventos.reintentar(db) == 1
    assert _efectos(db) == 1 and db.scalar(select(func.count()).select_from(EventoFallido)) == 0
    _pasar(days=2)
    assert eventos.reintentar(db) == 0 and _efectos(db) == 1


def test_cada_vez_espera_mas_y_al_final_queda_para_una_persona(db, fragil):
    fragil["faltan"] = 100
    eventos.publicar(db, NOMBRE, {"x": "uno"})
    db.commit()
    esperas = []
    for _ in ESPERAS:
        db.expire_all()
        fila = db.scalar(select(EventoFallido))
        esperas.append(fila.proximo_en - reloj.ahora())
        ir_a(fila.proximo_en + timedelta(seconds=1))
        eventos.reintentar(db)
    assert all(b > a * 2 for a, b in pairwise(esperas)), esperas
    db.expire_all()
    fila = db.scalar(select(EventoFallido))
    assert fila.estado == "agotado" and fragil["intentos"] == len(ESPERAS) + 1 and _efectos(db) == 0
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "aviso_interno.agotado")) is not None
    _pasar(days=30)
    eventos.reintentar(db)
    assert fragil["intentos"] == len(ESPERAS) + 1


def test_uno_que_falla_no_frena_a_los_demas_pendientes(db, fragil, monkeypatch):
    fragil["faltan"] = 2
    eventos.publicar(db, NOMBRE, {"x": "uno"})
    monkeypatch.setitem(eventos._suscriptores, "prueba.quitado", [lambda d, x: 1 / 0])
    eventos.publicar(db, "prueba.quitado", {})
    db.commit()
    eventos._suscriptores["prueba.quitado"].clear()  # en la versión nueva ya nadie lo escucha con ese nombre
    _pasar(minutes=2)
    eventos.reintentar(db)
    db.expire_all()
    estados = dict(db.execute(select(EventoFallido.evento, EventoFallido.estado)).all())
    assert estados == {NOMBRE: "pendiente", "prueba.quitado": "agotado"}


def test_si_quien_publica_se_devuelve_no_queda_nada(db, fragil):
    eventos.publicar(db, NOMBRE, {"x": "uno"})
    db.rollback()
    assert db.scalar(select(func.count()).select_from(EventoFallido)) == 0


# ---- Con los de verdad ---------------------------------------------------------------------------------------------


def _comprar(db, rifa, persona, numeros: list[int]) -> str:
    reserva = boletos.reservar(db, rifa.codigo, numeros, 0, persona)
    referencia = boletos.pagar_reserva(db, reserva["id"], persona, "nequi")["referencia"]
    monto = db.scalar(select(Pago.monto).where(Pago.referencia == referencia))
    aviso = {"evento_id": f"ev-{referencia}", "referencia": referencia, "resultado": "aprobado", "monto": monto}
    assert pagos.aplicar_resultado(db, aviso)["estado_pago"] == "aprobado"
    return referencia


def _venta(db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    laura, _ = crear_usuario(db)
    _comprar(db, rifa, laura, [427, 428])
    return rifa, laura


def test_la_devolucion_de_una_rifa_cancelada_no_se_pierde(db, app, monkeypatch):
    rifa, _ = _venta(db)
    abrir, fallas = devoluciones.para_rifa_cancelada, [1]

    def _abrir(*a, **k):
        if fallas:
            fallas.pop()
            raise RuntimeError("la base se demoró")
        return abrir(*a, **k)

    monkeypatch.setattr(devoluciones, "para_rifa_cancelada", _abrir)
    ciclo.cambiar_estado(db, ciclo.obtener(db, rifa.codigo, bloquear=True), EstadoRifa.CANCELADA, None, "prueba")
    db.commit()
    assert db.scalar(select(func.count()).select_from(Devolucion)) == 0
    _pasar(minutes=2)
    assert eventos.reintentar(db) == 1
    assert [d.valor for d in db.scalars(select(Devolucion))] == [160_000]


def test_un_aviso_que_ya_no_es_cierto_no_sale(db, app, monkeypatch):
    """Falla «Corrige tu rifa»; cuando le toca otra vez, la rifa ya volvió a revisión."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="en_revision")
    monkeypatch.setattr(negocio, "premio", lambda r: 1 / 0)
    ciclo.cambiar_estado(db, rifa, EstadoRifa.DEVUELTA, None, "prueba")
    db.commit()
    assert db.scalar(select(EventoFallido.suscriptor)).endswith("rifa_cambiada")
    monkeypatch.undo()
    ciclo.cambiar_estado(db, rifa, EstadoRifa.EN_REVISION, None, "prueba")
    db.commit()
    _pasar(minutes=2)
    assert eventos.reintentar(db) == 1
    assert not [a.titulo for a in db.scalars(select(Aviso)) if a.titulo.startswith("Corrige")]


def test_repetir_cualquiera_no_duplica_nada(db, app, monkeypatch):
    """Una rifa de principio a fin con todos los módulos escuchando. Tras cada paso se repite cada aviso interno a cada
    uno de los que lo escuchan, y ninguna tabla crece."""
    vistos: list[tuple[str, dict]] = []
    repetidos: set[str] = set()
    crecieron: dict[str, dict[str, int]] = {}
    publicar = eventos.publicar

    def _publicar(sesion, nombre, datos):
        vistos.append((nombre, datos))
        return publicar(sesion, nombre, datos)

    monkeypatch.setattr(eventos, "publicar", _publicar)
    tablas = db.scalars(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).all()
    cuenta = text(" UNION ALL ".join(f"SELECT '{t}', count(*) FROM \"{t}\"" for t in tablas))  # noqa: S608

    def repetir_lo_nuevo() -> None:
        db.commit()
        assert db.scalar(select(func.count()).select_from(EventoFallido)) == 0
        lote, antes = list(vistos), dict(db.execute(cuenta).all())
        vistos.clear()
        for nombre, datos in lote:
            for funcion in eventos.suscriptores(nombre):
                eventos.repetir(db, funcion, datos)
                db.commit()
                repetidos.add(eventos.quien(funcion))
                ahora = dict(db.execute(cuenta).all())
                if de_mas := {t: n - antes[t] for t, n in ahora.items() if n != antes[t]}:
                    crecieron[f"{nombre}:{datos.get('hacia')}:{eventos.quien(funcion)}"] = de_mas
                antes = ahora
        vistos.clear()

    def pasar_a(estado: EstadoRifa) -> None:
        ciclo.cambiar_estado(db, ciclo.obtener(db, rifa.codigo, bloquear=True), estado, None, "prueba")
        repetir_lo_nuevo()

    monkeypatch.setattr(ciclo, "validar_transicion", lambda *a: None)
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="devuelta", con_numeros=True)
    for estado in (EstadoRifa.EN_REVISION, EstadoRifa.APROBADA, EstadoRifa.AUTORIZADA, EstadoRifa.EN_VENTA):
        pasar_a(estado)
    laura, _ = crear_usuario(db)
    _comprar(db, rifa, laura, [427, 428])
    repetir_lo_nuevo()
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    sorteos.cerrar_ventas(db, rifa.codigo, None)
    repetir_lo_nuevo()
    pasar_a(EstadoRifa.CANCELADA)
    assert crecieron == {}
    assert len(repetidos) >= 12, repetidos


def test_los_que_escuchan_un_aviso_se_distinguen_por_su_nombre(app):
    """El fallo se guarda con el nombre de la función: dos iguales en el mismo aviso repetirían la que no es."""
    for nombre, funciones in eventos._suscriptores.items():
        quienes = [eventos.quien(f) for f in funciones]
        assert len(set(quienes)) == len(quienes), nombre
        assert not any("<lambda>" in q or "<locals>" in q for q in quienes), quienes
