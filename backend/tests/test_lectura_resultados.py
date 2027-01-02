"""El resultado leído solo, las dudas y el cambio de fecha (aprobado el 30/12/2026)."""

from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select, text

from app.core import reloj
from app.core.config import obtener_settings
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos import difusiones
from app.modulos.avisos.modelos import Aviso
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import FuenteLoteria, Loteria
from app.modulos.rifas.modelos import HistorialEstadoRifa, Rifa
from app.modulos.social_mensajes.modelos import Mensaje
from app.modulos.sorteos import cambio_fecha, fuentes, lectura, servicio
from app.modulos.sorteos.modelos import CapturaResultado, LecturaResultado, Sorteo
from app.modulos.transparencia import sellado
from tests import fabricas
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, en_bogota, ir_a, vender
from tests.test_sorteos import _sesion_larga

PAGINAS = Path(__file__).parent / "paginas_loteria"
VIERNES, SABADO = date(2027, 1, 15), date(2027, 1, 16)
FESTIVO, SIGUIENTE = date(2027, 1, 1), date(2027, 1, 2)  # Año Nuevo cae viernes: Medellín juega el sábado
MOTIVO = "El viernes 1 es festivo y la Lotería de Medellín juega el sábado"


@pytest.fixture(autouse=True)
def _reloj_y_sesiones(monkeypatch, cliente):
    # Con `cliente` primero: al arrancar, la API vuelve el reloj a la hora de verdad.
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)
    ir_a(en_bogota(date(2026, 12, 28), "10:00"))


class Paginas:
    """Lo que dice cada página en la prueba: un `Leido`, o una falla."""

    def __init__(self) -> None:
        self.dicen: dict[fuentes.Fuente, fuentes.Leido | Exception] = {}
        self.pedidas = 0

    def poner(self, fuente: int, numero="4667", serie="223", fecha=VIERNES, sorteo="4867", loteria="medellin"):
        f = fuentes.de(loteria, fuente)
        self.dicen[f] = fuentes.Leido(fecha, numero, serie, sorteo, f"{numero} {serie}")

    def bajar(self, fuente, _dia=None):
        self.pedidas += 1
        dice = self.dicen.get(fuente, fuentes.NoResponde("La página no abrió."))
        if isinstance(dice, Exception):
            raise dice
        return dice.texto.encode()

    def entender(self, fuente, _copia):
        return self.dicen[fuente]


@pytest.fixture
def paginas(monkeypatch, db):
    p = Paginas()
    monkeypatch.setattr(fuentes, "bajar", p.bajar)
    monkeypatch.setattr(fuentes, "entender", p.entender)
    monkeypatch.setattr(obtener_settings(), "lector_resultados", "propio")
    db.execute(text("UPDATE fuentes_loteria SET habilitada = (loteria_codigo = 'medellin')"))
    db.commit()
    return p


def _rifa(db, fecha=VIERNES, nivel="verificada", estado="en_venta", numero=67):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=estado, cantidad=100, fecha_sorteo=fecha, nivel=nivel)
    laura, _ = crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821")
    vender(db, rifa, [numero], laura)
    return rifa, laura


def _jugada(db, fecha=VIERNES, **k):
    """La rifa cerró ventas y la lotería ya jugó."""
    rifa, laura = _rifa(db, fecha, **k)
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    assert servicio.cerrar_ventas_vencidas(db) == 1
    ir_a(rifa.fecha_sorteo + timedelta(minutes=20))
    return rifa, laura, db.scalar(select(Sorteo).where(Sorteo.rifa_id == rifa.id))


def _titulos(db, usuario) -> list[str]:
    difusiones.repartir(db)
    return list(db.scalars(select(Aviso.titulo).where(Aviso.usuario_id == usuario.id)))


def _decidir(cliente, sorteo, token, **cuerpo):
    return cliente.post(f"/admin/sorteos/{sorteo.id}/decision", headers=cabeceras(token), json=cuerpo)


def _escrito(numero="4667", serie="223", **k):
    return {
        "nombre_fuente": "Acta del sorteo",
        "numero_premio_mayor": numero,
        "serie": serie,
        "evidencia_ref": "https://loteria.example/acta",
        **k,
    }


# ---- entender cada página ----------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("archivo", "loteria", "fuente", "esperado"),
    [
        ("medellin.json", "medellin", 1, (date(2026, 12, 26), "4667", "223", "4867", date(2027, 1, 2))),
        ("boyaca.html", "boyaca", 1, (date(2026, 12, 26), "3996", "243", "4656", None)),
        ("manizales.html", "manizales", 1, (date(2026, 12, 23), "7704", "140", "4987", None)),
        ("tolima.html", "tolima", 1, (date(2026, 12, 28), "1015", "004", "4202", None)),
        ("huila.html", "huila", 1, (date(2026, 12, 29), "8312", "080", "4788", None)),
        ("jer.html", "bogota", 1, (date(2026, 12, 24), "5142", "078", None, None)),
    ],
)
def test_entiende_las_paginas_de_verdad(archivo, loteria, fuente, esperado):
    ir_a(en_bogota(date(2026, 12, 30), "10:00"))
    leido = fuentes.entender(fuentes.de(loteria, fuente), (PAGINAS / archivo).read_bytes())
    assert (leido.fecha, leido.numero, leido.serie, leido.sorteo, leido.proximo) == esperado


@pytest.mark.parametrize(
    ("loteria", "esperado"),
    [
        ("tolima", (date(2026, 12, 28), "1015", "004")),
        ("huila", (date(2026, 12, 29), "8312", "080")),
        ("manizales", (date(2026, 12, 30), "8716", "311")),
        ("bogota", (date(2026, 12, 24), "5142", "078")),
        ("medellin", (date(2026, 12, 26), "4667", "223")),
        ("boyaca", (date(2026, 12, 26), "3996", "243")),
    ],
)
def test_las_dos_redes_de_apuestas_traen_las_seis(loteria, esperado):
    ir_a(en_bogota(date(2026, 12, 31), "10:00"))
    una, otra = fuentes.de(loteria, 2), fuentes.de(loteria, 1) if loteria == "bogota" else fuentes.RESERVA[loteria]
    assert (una.nombre, otra.nombre) == ("GanaGana", "JER")
    for fuente, archivo in ((una, "ganagana.html"), (otra, "jer.html")):
        pagina = (PAGINAS / archivo).read_bytes()
        leido = fuentes.entender(fuente, pagina)
        assert (leido.fecha, leido.numero, leido.serie) == esperado
        with pytest.raises(fuentes.NoSeEntiende):  # dos filas de la misma: no escoge
            fuentes.entender(fuente, pagina + pagina)


def test_todas_las_loterias_leen_dos_paginas_distintas(db):
    for loteria in db.scalars(select(Loteria).where(Loteria.habilitada)):
        suyas = [fuentes.de(loteria.codigo, n) for n in (1, 2)]
        assert all(suyas) and suyas[0].pagina != suyas[1].pagina, loteria.codigo
        assert all(db.get(FuenteLoteria, (loteria.codigo, n)).habilitada for n in (1, 2)), loteria.codigo


def test_tolima_no_se_cree_una_fecha_mal_escrita():
    ir_a(en_bogota(date(2026, 12, 30), "10:00"))
    pagina = (PAGINAS / "tolima.html").read_text(encoding="utf-8")
    for mala in ("LUNES 28 de DIC. de 2025", "MARTES 28 de DIC. de 2026", "LUNES 28 de XYZ. de 2026"):
        with pytest.raises(fuentes.NoSeEntiende):
            fuentes.entender(fuentes.de("tolima", 1), pagina.replace("LUNES 28 de DIC. de 2026", mala).encode())


def test_tolima_y_huila_juegan_lunes_y_martes(cliente, db):
    ir_a(en_bogota(date(2026, 11, 20), "10:00"))
    lunes = cliente.get("/loterias/tolima/fechas", params={"hasta": "2027-01-20"}).json()
    # El lunes 11 de enero es festivo (Reyes): juega el martes 12.
    assert next(f for f in lunes if f["en_vez_de"] == "2027-01-11")["fecha"] == "2027-01-12"
    martes = cliente.get("/loterias/huila/fechas", params={"hasta": "2027-01-20"}).json()
    assert {date.fromisoformat(f["fecha"]).weekday() for f in martes} == {1}
    # La del Huila juega el día anterior si el martes es festivo: no hay regla que lo diga, y no se inventa otra.
    festivo = date(2027, 7, 20)
    assert catalogo.dia_de_juego(db.get(Loteria, "huila"), festivo, {festivo}) is None


@pytest.mark.parametrize("loteria", list(fuentes.FUENTES))
@pytest.mark.parametrize("pagina", [b"", b"<html><p>En mantenimiento</p></html>", b"{}", b'{"last_result": null}'])
def test_si_la_pagina_cambia_no_adivina(loteria, pagina):
    for fuente in (1, 2):
        with pytest.raises(fuentes.NoSeEntiende):
            fuentes.entender(fuentes.de(loteria, fuente), pagina)


def test_un_resultado_del_futuro_no_se_cree():
    ir_a(en_bogota(date(2026, 12, 20), "10:00"))
    with pytest.raises(fuentes.NoSeEntiende):
        fuentes.entender(fuentes.de("medellin", 1), (PAGINAS / "medellin.json").read_bytes())


def test_una_pagina_que_no_abre_o_no_deja_entrar():
    def cae(*_a):
        raise TimeoutError

    from app.modulos.acceso.notificador_correo import Respuesta

    f = fuentes.de("medellin", 1)
    with pytest.raises(fuentes.NoResponde):
        fuentes.bajar(f, transporte=cae)
    with pytest.raises(fuentes.NoResponde, match="no deja entrar"):
        fuentes.bajar(f, transporte=lambda *_a: Respuesta(403, b"", {}))


def test_la_reserva_de_bogota_se_pide_con_el_dia():
    from app.modulos.acceso.notificador_correo import Respuesta

    ir_a(en_bogota(date(2026, 12, 25), "06:00"))
    pedidas = []

    def baja(_metodo, url, *_a):
        pedidas.append(url)
        return Respuesta(200, (PAGINAS / "susuerte_bogota.html").read_bytes(), {})

    f = fuentes.RESERVA["bogota"]
    leido = fuentes.entender(f, fuentes.bajar(f, date(2026, 12, 24), baja))
    assert pedidas == ["https://servicios.susuerte.com/resultados?loteria=25&fecha=2026-12-24"]
    assert (leido.fecha, leido.numero, leido.serie) == (date(2026, 12, 24), "5142", "078")
    with pytest.raises(fuentes.NoSeEntiende):
        fuentes.entender(f, b"|Resultados del|jueves 24 de diciembre de 2026|No se encontraron resultados|")


# ---- confirma solo -----------------------------------------------------------------------------------------------


def test_con_las_dos_fuentes_iguales_clover_confirma_y_avisa(cliente, db, paginas):
    _, t = crear_admin(db)
    rifa, laura, sorteo = _jugada(db)
    paginas.poner(1)
    paginas.poner(2)
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.confirmado_como, sorteo.duda, sorteo.confirmado_por) == (
        "confirmado",
        "clover",
        None,
        None,
    )
    d = cliente.get(f"/admin/sorteos/{sorteo.id}", headers=cabeceras(t)).json()
    assert [c["origen"] for c in d["capturas"]] == ["clover", "clover"]
    assert d["boleto_ganador"]["titular_nombre_publico"] == "Laura R."
    # Se enteran quien ganó, quien rifa y el canal de la rifa.
    assert any("anaste" in x for x in _titulos(db, laura))
    assert db.scalar(select(func.count()).select_from(Aviso).where(Aviso.usuario_id == rifa.rifador_id))
    assert db.scalar(select(Mensaje.id).where(Mensaje.datos["evento"].astext == "sorteo_confirmado"))
    # La copia de la página queda guardada y se puede ver.
    c = cliente.get(f"/admin/sorteos/lecturas/{d['capturas'][0]['lectura_id']}", headers=cabeceras(t)).json()
    assert c["pagina"] == "4667 223" and len(c["sha256"]) == 64
    # La gente lee quién lo confirmó, sin nombres.
    assert cliente.get(f"/rifas/{rifa.codigo}/resultado").json()["confirmado_por"] == servicio.CONFIRMADO_POR_CLOVER


def _dice(paginas, fuente, numero="4667", serie="223", fecha=VIERNES):
    paginas.dicen[fuente] = fuentes.Leido(fecha, numero, serie, None, f"{numero} {serie}")


@pytest.mark.parametrize("falla", [1, 2])
def test_si_una_pagina_falla_entra_la_de_reserva(db, paginas, falla):
    _, _, sorteo = _jugada(db)
    paginas.poner(3 - falla)
    paginas.poner(falla, "1111", fecha=VIERNES - timedelta(days=7))  # abre, pero sigue con el de la semana pasada
    _dice(paginas, fuentes.RESERVA["medellin"])
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.estado == "programado"  # primero se le da tiempo
    ir_a(sorteo.fecha_sorteo + timedelta(hours=2, minutes=5))
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.confirmado_como) == ("confirmado", "clover")
    assert {c.nombre_fuente for c in servicio.capturas_de(db, sorteo.id).values()} == {
        fuentes.de("medellin", 3 - falla).nombre,
        "JER",
    }


def test_la_reserva_no_confirma_dos_veces(db, paginas):
    _, _, sorteo = _jugada(db)
    _dice(paginas, fuentes.RESERVA["medellin"])  # las otras dos no abren
    ir_a(en_bogota(SABADO, "07:01"))
    for _ in range(3):
        lectura.leer_resultados(db)
        ir_a(reloj.ahora() + timedelta(hours=1))
    db.expire_all()
    assert (sorteo.estado, sorteo.duda) == ("programado", "una_fuente")


def test_la_reserva_tampoco_se_impone(db, paginas):
    _, _, sorteo = _jugada(db)
    paginas.poner(1)
    _dice(paginas, fuentes.RESERVA["medellin"], "4668")
    ir_a(sorteo.fecha_sorteo + timedelta(hours=3))
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.duda) == ("programado", "no_coinciden")


def test_no_lee_a_cada_rato_ni_lo_apagado(db, paginas, monkeypatch):
    lectura.leer_resultados(db)
    assert paginas.pedidas == 2  # una vez al día, aunque no haya sorteos
    lectura.leer_resultados(db)
    assert paginas.pedidas == 2
    monkeypatch.setattr(obtener_settings(), "lector_resultados", "apagado")
    reloj.fijar_desplazamiento(reloj.ahora() - datetime.now(reloj.ahora().tzinfo) + timedelta(days=3))
    lectura.leer_resultados(db)
    assert paginas.pedidas == 2


def test_antes_de_la_hora_no_se_decide_nada(cliente, db, paginas):
    _, t = crear_admin(db)
    rifa, _, sorteo = _jugada(db)
    ir_a(rifa.fecha_sorteo - timedelta(minutes=5))
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.duda is None and sorteo.estado == "programado"
    assert _decidir(cliente, sorteo, t, fuente=1, revise=True).status_code == 409


# ---- las dudas ---------------------------------------------------------------------------------------------------


def test_fuentes_distintas_paran_y_una_persona_decide(cliente, db, paginas):
    _, t = crear_admin(db)
    rifa, laura, sorteo = _jugada(db)
    paginas.poner(1, "4667")
    paginas.poner(2, "4697")
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.duda) == ("programado", "no_coinciden")
    assert _titulos(db, laura) == []  # nadie recibe avisos todavía
    d = cliente.get(f"/admin/sorteos/{sorteo.id}", headers=cabeceras(t)).json()["lectura"]
    assert [(o["boleto"], o["titular"]) for o in d["opciones"]] == [("0067", "Laura R."), ("0097", None)]
    assert d["decidir_antes"].endswith("T12:00:00-05:00")
    lista = cliente.get("/admin/sorteos", headers=cabeceras(t)).json()["items"]
    fila = next(x for x in lista if x["id"] == str(sorteo.id))
    assert fila["decidir_antes"] == d["decidir_antes"]  # la cola también dice hasta cuándo
    assert _decidir(cliente, sorteo, t, fuente=1).json()["error"]["codigo"] == "FALTA_REVISAR"
    r = _decidir(cliente, sorteo, t, fuente=1, revise=True)
    assert r.status_code == 200, r.text
    assert r.json()["confirmado_como"] == "una_persona" and r.json()["numero_premio_mayor"] == "4667"
    resultado = cliente.get(f"/rifas/{rifa.codigo}/resultado").json()
    assert resultado["confirmado_por"] == servicio.CONFIRMADO_POR_UNA_PERSONA
    assert len(resultado["fuentes"]) == 1  # solo la que dice el número confirmado
    assert any("anaste" in x for x in _titulos(db, laura))


def test_si_las_fuentes_se_corrigen_se_confirma_solo(db, paginas):
    _, _, sorteo = _jugada(db)
    paginas.poner(1, "4667")
    paginas.poner(2, "4697")
    lectura.leer_resultados(db)
    paginas.poner(2, "4667")
    reloj.fijar_desplazamiento(reloj.ahora() - datetime.now(reloj.ahora().tzinfo) + timedelta(minutes=30))
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.confirmado_como) == ("confirmado", "clover")


def test_quien_aprobo_la_rifa_no_decide(cliente, db, paginas):
    andrea, t = crear_admin(db)
    rifa, _, sorteo = _jugada(db)
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=andrea.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()
    paginas.poner(1, "4667")
    paginas.poner(2, "4697")
    lectura.leer_resultados(db)
    assert _decidir(cliente, sorteo, t, fuente=1, revise=True).status_code == 403


def test_una_sola_fuente_espera_hasta_las_siete_y_pide_lo_que_ve_la_persona(cliente, db, paginas):
    _, t = crear_admin(db)
    _, _, sorteo = _jugada(db)
    paginas.poner(1)
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.duda is None  # la otra todavía puede responder
    ir_a(en_bogota(SABADO, "07:01"))
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.duda == "una_fuente"
    assert _decidir(cliente, sorteo, t, fuente=1, revise=True).json()["error"]["codigo"] == "FALTA_LA_OTRA_FUENTE"
    r = _decidir(cliente, sorteo, t, escrito=_escrito())
    assert r.status_code == 200, r.text
    assert (r.json()["estado"], r.json()["confirmado_como"]) == ("confirmado", "una_persona")


def test_sin_lectura_una_persona_escribe_y_otra_confirma(cliente, db, paginas):
    _, t1 = crear_admin(db, "Julián", "Torres")
    _, t2 = crear_admin(db, "Daniel", "Cárdenas")
    _, laura, sorteo = _jugada(db)
    ir_a(en_bogota(SABADO, "07:01"))
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.duda == "sin_lectura"
    r = _decidir(cliente, sorteo, t1, escrito=_escrito())
    assert r.json()["duda"] == "por_confirmar" and r.json()["estado"] == "programado"
    assert _decidir(cliente, sorteo, t1, fuente=3, revise=True).status_code == 403  # no se confirma a sí misma
    assert _titulos(db, laura) == []
    r = _decidir(cliente, sorteo, t2, fuente=3, revise=True)
    assert r.status_code == 200, r.text
    assert r.json()["confirmado_como"] == "personas"


def test_una_lectura_nunca_pisa_lo_que_escribio_una_persona(cliente, db, paginas):
    _, t = crear_admin(db)
    _, _, sorteo = _jugada(db)
    ir_a(en_bogota(SABADO, "07:01"))
    lectura.leer_resultados(db)
    assert _decidir(cliente, sorteo, t, escrito=_escrito("1111")).status_code == 200
    paginas.poner(1)
    paginas.poner(2)
    reloj.fijar_desplazamiento(reloj.ahora() - datetime.now(reloj.ahora().tzinfo) + timedelta(hours=7))
    lectura.leer_resultados(db)
    db.expire_all()
    # Las dos páginas llegaron después y dicen otra cosa: no se confirma solo.
    assert (sorteo.estado, sorteo.duda) == ("programado", "por_confirmar")
    escrita = db.get(CapturaResultado, db.scalar(select(CapturaResultado.id).where(CapturaResultado.fuente == 3)))
    assert escrita.numero_premio_mayor == "1111"


def test_la_loteria_jugo_otro_dia(cliente, db, paginas):
    _, t = crear_admin(db)
    rifa, laura, sorteo = _jugada(db)
    ir_a(en_bogota(SABADO, "23:30"))
    paginas.poner(1, fecha=SABADO)
    paginas.poner(2, fecha=SABADO)
    lectura.leer_resultados(db)
    db.expire_all()
    assert (sorteo.estado, sorteo.duda) == ("programado", "otro_dia")
    d = cliente.get(f"/admin/sorteos/{sorteo.id}", headers=cabeceras(t)).json()
    assert d["lectura"]["jugo_el"] == "2027-01-16"
    assert _decidir(cliente, sorteo, t, fuente=1).json()["error"]["codigo"] == "FALTA_ACEPTAR_LA_FECHA"
    r = _decidir(cliente, sorteo, t, fuente=1, pasar_fecha=True, motivo="corto")
    assert r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = _decidir(cliente, sorteo, t, fuente=1, pasar_fecha=True, motivo="La lotería jugó el sábado 16")
    assert r.status_code == 200, r.text
    db.expire_all()
    assert rifa.fecha_sorteo == en_bogota(SABADO, "23:00") and sorteo.estado == "confirmado"
    titulos = _titulos(db, laura)
    assert "Tu sorteo se jugó el sábado 16 de enero" in titulos and any("anaste" in x for x in titulos)


def test_no_es_este_sorteo(cliente, db, paginas):
    _, t = crear_admin(db)
    _, _, sorteo = _jugada(db)
    ir_a(en_bogota(SABADO, "23:30"))
    paginas.poner(1, fecha=SABADO)
    paginas.poner(2, fecha=SABADO)
    lectura.leer_resultados(db)
    r = cliente.post(f"/admin/sorteos/{sorteo.id}/lectura/descarte", headers=cabeceras(t))
    assert r.status_code == 200, r.text
    assert r.json()["capturas"] == [] and r.json()["duda"] == "sin_lectura"
    lectura.leer_resultados(db)
    db.expire_all()
    assert sorteo.duda == "sin_lectura"  # la misma lectura no vuelve


def test_volver_a_leer(cliente, db, paginas):
    _, t = crear_admin(db)
    _, _, sorteo = _jugada(db)
    paginas.poner(1)
    paginas.poner(2)
    r = cliente.post(f"/admin/sorteos/{sorteo.id}/lectura", headers=cabeceras(t))
    assert r.status_code == 200 and r.json()["estado"] == "confirmado"


def test_sin_permiso_para_leer_lo_dice(cliente, db, paginas):
    _, t = crear_admin(db)
    _, _, sorteo = _jugada(db)
    db.execute(text("UPDATE fuentes_loteria SET habilitada = false"))
    db.commit()
    r = cliente.post(f"/admin/sorteos/{sorteo.id}/lectura", headers=cabeceras(t))
    assert r.json()["error"]["codigo"] == "SIN_FUENTES_PARA_LEER"


def test_la_duda_le_llega_por_correo_solo_a_quien_puede_decidir(db, paginas):
    aprobo, _ = crear_admin(db)
    puede, _ = crear_admin(db, "Daniel", "Cárdenas")
    aprobo.contrasena_huella = puede.contrasena_huella = "x"  # del equipo: con contraseña del panel
    rifa, _, _ = _jugada(db)
    db.add(
        HistorialEstadoRifa(
            rifa_id=rifa.id, desde="en_revision", hacia="aprobada", actor_id=aprobo.id, ocurrido_en=reloj.ahora()
        )
    )
    db.commit()
    paginas.poner(1, "4667")
    paginas.poner(2, "4697")
    lectura.leer_resultados(db)
    lectura.leer_resultados(db)
    q = select(MensajeSimulado.destino).where(MensajeSimulado.asunto == "Un sorteo te necesita")
    assert db.scalars(q).all() == [puede.correo]


# ---- festivos y cambio de fecha ----------------------------------------------------------------------------------


def test_las_fechas_para_elegir_ya_salen_corridas(cliente, db):
    ir_a(en_bogota(date(2026, 11, 20), "10:00"))
    fechas = cliente.get("/loterias/medellin/fechas", params={"hasta": "2027-01-10"}).json()
    corrida = next(f for f in fechas if f["en_vez_de"] == "2027-01-01")
    assert corrida["fecha"] == "2027-01-02" and corrida["festivo"]
    with pytest.raises(Exception, match="es festivo"):
        catalogo.validar_fecha_sorteo(db, "medellin", FESTIVO)
    assert catalogo.validar_fecha_sorteo(db, "medellin", SIGUIENTE).fecha == SIGUIENTE
    # Boyacá juega los sábados y no sabemos qué hace en festivo: no se le inventa un día.
    db.get(Loteria, "boyaca")
    assert catalogo.dia_de_juego(db.get(Loteria, "boyaca"), date(2027, 5, 1), {date(2027, 5, 1)}) is None


def test_avisa_del_festivo_una_vez_y_una_persona_cambia_la_fecha(cliente, db):
    _, t = crear_admin(db)
    rifa, laura = _rifa(db, FESTIVO)
    assert cambio_fecha.avisar_festivos(db) == 1 and cambio_fecha.avisar_festivos(db) == 0
    fila = cliente.get("/admin/sorteos/proximos", headers=cabeceras(t)).json()["items"][0]
    assert (fila["rifa_codigo"], fila["cambia_de_dia"]) == (rifa.codigo, True)
    d = cliente.get(f"/admin/sorteos/proximos/{rifa.codigo}", headers=cabeceras(t)).json()
    p = d["fecha"]["propuesta"]
    assert p["despues"].startswith("2027-01-02T23:00") and p["motivo"] == MOTIVO
    assert d["fecha"]["compradores"] == 1 and d["fecha"]["puedes_cambiar"] is True
    cierre = rifa.cierre_ventas_en
    sello = sellado.contenido_sustituto(db, _boleto(db, rifa), rifa)["sorteo"]

    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/fecha-sorteo",
        headers=cabeceras(t),
        json={"fecha": "2027-01-02", "motivo": MOTIVO, "enlace": "https://loteriademedellin.com.co/"},
    )
    assert r.status_code == 200, r.text
    db.expire_all()
    assert rifa.fecha_sorteo == en_bogota(SIGUIENTE, "23:00") and rifa.cierre_ventas_en == cierre
    assert r.json()["fecha"]["propuesta"] is None and r.json()["fecha"]["cambios"][0]["motivo"] == MOTIVO
    assert [h["que"] for h in r.json()["historial"]] == [
        "cambió la fecha del 01/01 al 02/01",
        "avisó que el 01/01 es festivo",
    ]
    # Compradores (con su boleto), rifador, canal, página de la rifa y boleto.
    assert _titulos(db, laura) == ["Tu sorteo pasa al sábado 2 de enero"]
    cuerpo = db.scalar(select(Aviso.detalle).where(Aviso.usuario_id == laura.id))
    assert MOTIVO in cuerpo and "Tu boleto 0067 sigue valiendo." in cuerpo
    rifador = db.scalars(select(Aviso.titulo).where(Aviso.usuario_id == rifa.rifador_id)).all()
    assert "El sorteo de tu rifa pasa al sábado 2 de enero" in rifador
    assert db.scalar(select(Mensaje.id).where(Mensaje.datos["evento"].astext == "sorteo_nueva_fecha"))
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()["sorteo"]
    assert ficha["fecha_sorteo"].startswith("2027-01-02") and ficha["cambio_fecha"]["antes"].startswith("2027-01-01")
    d = cliente.get(f"/admin/sorteos/proximos/{rifa.codigo}", headers=cabeceras(t)).json()
    assert d["fecha"]["cambios"][0]["avisos"] == {"avisados": 1, "terminado": True}
    # La huella del boleto ya vendido no cambia.
    assert sellado.contenido_sustituto(db, _boleto(db, rifa), rifa)["sorteo"] == sello
    # Y el sorteo se programa con el día nuevo.
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    servicio.cerrar_ventas_vencidas(db)
    assert db.scalar(select(Sorteo.fecha_sorteo).where(Sorteo.rifa_id == rifa.id)) == en_bogota(SIGUIENTE, "23:00")


def _boleto(db, rifa: Rifa):
    from app.modulos.boletos.modelos import Boleto

    return db.scalar(select(Boleto).where(Boleto.rifa_id == rifa.id))


def test_la_fecha_esta_bien(cliente, db):
    _, t = crear_admin(db)
    rifa, laura = _rifa(db, FESTIVO)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/fecha-sorteo/sin-cambio", headers=cabeceras(t))
    assert r.status_code == 200 and r.json()["cambia_de_dia"] is False
    assert _titulos(db, laura) == [] and cambio_fecha.avisar_festivos(db) == 0


@pytest.mark.parametrize(
    ("cuerpo", "codigo"),
    [
        ({"fecha": "2027-01-01"}, "FECHA_IGUAL"),
        ({"fecha": "2026-12-20"}, "FECHA_ANTES_DEL_CIERRE"),
        ({"fecha": "2027-06-01"}, "FECHA_MUY_LEJOS"),
        ({"motivo": "festivo"}, "MOTIVO_REQUERIDO"),
        ({"enlace": "javascript:alert(1)"}, "ENLACE_INVALIDO"),
    ],
)
def test_lo_que_no_se_acepta_al_cambiar(cliente, db, cuerpo, codigo):
    _, t = crear_admin(db)
    rifa, _ = _rifa(db, FESTIVO)
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/fecha-sorteo",
        headers=cabeceras(t),
        json={"fecha": "2027-01-02", "motivo": MOTIVO, **cuerpo},
    )
    assert (r.status_code, r.json()["error"]["codigo"]) == (422, codigo)


def test_sin_permiso_no_se_cambia(cliente, db):
    from app.modulos.acceso.modelos import Rol

    _, t = crear_usuario(db, (Rol.MODERACION,), "Rita", "Uno")
    rifa, _ = _rifa(db, FESTIVO)
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/fecha-sorteo", headers=cabeceras(t), json={"fecha": "2027-01-02", "motivo": MOTIVO}
    )
    assert r.status_code == 403


def test_con_autorizacion_lleva_acto_y_dos_firmas(cliente, db):
    _, t1 = crear_admin(db, "Julián", "Torres")
    _, t2 = crear_admin(db, "Daniel", "Cárdenas")
    rifa, laura = _rifa(db, FESTIVO, nivel="cinco_garantias")
    url = f"/admin/rifas/{rifa.codigo}/fecha-sorteo"
    cuerpo = {"fecha": "2027-01-02", "motivo": MOTIVO}
    assert cliente.post(url, headers=cabeceras(t1), json=cuerpo).json()["error"]["codigo"] == "CAMBIO_CON_DOS_FIRMAS"
    assert cliente.post(f"{url}/pedido", headers=cabeceras(t1), json=cuerpo).json()["error"]["codigo"] == (
        "ACTO_REQUERIDO"
    )
    r = cliente.post(f"{url}/pedido", headers=cabeceras(t1), json={**cuerpo, "acto": "Acto 0412 de 2026"})
    assert r.status_code == 201, r.text
    pendiente = r.json()["fecha"]["pendiente"]
    assert r.json()["espera_firma"] is True and pendiente["datos"]["acto"] == "Acto 0412 de 2026"
    # Quien firma de segundo también sabe qué días juega la lotería: el panel le avisa si ese día no.
    assert pendiente["datos"]["despues"][:10] in r.json()["fecha"]["dias_de_juego"]
    assert _titulos(db, laura) == []
    ruta = f"/admin/aprobaciones/{pendiente['codigo']}/aprobacion"
    assert cliente.post(ruta, headers=cabeceras(t1), json={}).status_code == 409  # no firma dos veces
    r = cliente.post(ruta, headers=cabeceras(t2), json={})
    assert r.status_code == 200, r.text
    db.expire_all()
    assert rifa.fecha_sorteo == en_bogota(SIGUIENTE, "23:00")
    assert _titulos(db, laura) == ["Tu sorteo pasa al sábado 2 de enero"]
    ap = db.scalar(select(Aprobacion).where(Aprobacion.codigo == pendiente["codigo"]))
    assert ap.estado == "aprobada"
    assert db.scalar(select(EventoAuditoria.id).where(EventoAuditoria.accion == "sorteo.fecha_cambiada"))


# ---- configuración -----------------------------------------------------------------------------------------------


def test_configuracion_muestra_fuentes_y_festivos(cliente, db):
    _, t = crear_admin(db)
    db.get(FuenteLoteria, ("medellin", 1)).proximo_sorteo = SIGUIENTE
    db.commit()
    _rifa(db, FESTIVO)
    d = cliente.get("/admin/configuracion", headers=cabeceras(t)).json()
    por = {x["codigo"]: x for x in d["loterias"]}
    assert [f["lee_sola"] for f in por["medellin"]["fuentes"]] == [True, True]
    assert [f["nombre"] for f in por["bogota"]["fuentes"]] == ["JER", "GanaGana"]
    assert por["medellin"]["proximo_sorteo"]["fecha"] == "2027-01-02"
    assert por["medellin"]["proximo_sorteo"]["en_vez_de"] == "2027-01-01"
    f = d["festivos_loterias"][0]
    assert (f["festivo"], f["loteria_codigo"], f["juega_el"]) == ("2027-01-01", "medellin", "2027-01-02")
    assert (f["lo_anuncia"], f["rifas_por_mover"]) == (True, 1)
    boyaca = next(x for x in d["festivos_loterias"] if x["loteria_codigo"] == "boyaca")
    assert boyaca["juega_el"] is None


def test_el_permiso_de_leer_se_enciende_con_doble_aprobacion(cliente, db):
    _, t1 = crear_admin(db)
    _, t2 = crear_admin(db, "Daniel", "Cárdenas")

    def pedir(objeto, cambio):
        return cliente.post(
            "/admin/configuracion/cambios",
            headers=cabeceras(t1),
            json={
                "seccion": "loteria",
                "objeto": objeto,
                "cambio": cambio,
                "motivo_codigo": "otro",
                "motivo_detalle": "Llegó el permiso por escrito de la página",
            },
        )

    db.execute(text("UPDATE fuentes_loteria SET habilitada = false WHERE loteria_codigo = 'bogota'"))
    db.commit()
    r = pedir("bogota", {"lee_segunda": True})
    assert r.status_code == 201, r.text
    assert db.get(FuenteLoteria, ("bogota", 2)).habilitada is False
    r = cliente.post(f"/admin/aprobaciones/{r.json()['codigo']}/aprobacion", headers=cabeceras(t2), json={})
    assert r.status_code == 200, r.text
    db.expire_all()
    assert db.get(FuenteLoteria, ("bogota", 2)).habilitada is True


def test_las_lecturas_repetidas_no_se_guardan_dos_veces(db, paginas):
    paginas.poner(1, fecha=date(2026, 12, 26))
    assert lectura.leer(db, "medellin", 1) and lectura.leer(db, "medellin", 1)
    assert db.scalar(select(func.count()).select_from(LecturaResultado)) == 1
    paginas.poner(1, "9999", fecha=date(2026, 12, 26))
    lectura.leer(db, "medellin", 1)
    assert db.scalar(select(func.count()).select_from(LecturaResultado)) == 2  # la página corrigió: quedan las dos
