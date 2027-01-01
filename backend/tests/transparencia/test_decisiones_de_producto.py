"""Decisiones de producto del 25/12/2026: 100.000 boletos, hora del sorteo, grabación, rifas verificadas y avisos a la
autoridad."""

from datetime import date, time, timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.aprobaciones.configuracion import validar_valor
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.transparencia import adaptadores, autoridad, comun, informes, sellado, transmision
from app.modulos.transparencia.modelos import AvisoAutoridad, Reprogramacion, SorteoGna, Transmision
from tests import fabricas
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, ir_a
from tests.test_sorteos import _sesion_larga
from tests.transparencia import ayudas

CORREO = "avisos@autoridad.test"


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)


def _poner(db: Session, clave: str, valor: Any) -> None:
    db.get(Parametro, clave).valor = valor
    db.commit()


def _borrador(db: Session, cantidad: int = 1000) -> tuple[Rifa, dict[str, str]]:
    rifador, token = crear_rifador(db)
    return crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, cantidad=cantidad), cabeceras(token)


def _tipo(cliente: TestClient, rifa: Rifa, h: dict[str, str], tipo: str) -> dict[str, Any]:
    r = cliente.put(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", json={"tipo_sorteo": tipo}, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def _sin_vender(db: Session, cliente: TestClient, e: ayudas.Escena) -> None:
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=10**60 + 203))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)


def _en(dias: int, hora: str = "20:00") -> str:
    return ayudas.en_dias(dias, time.fromisoformat(hora)).isoformat()


def _avisos(db: Session) -> list[AvisoAutoridad]:
    db.expire_all()
    return list(db.scalars(select(AvisoAutoridad).order_by(AvisoAutoridad.creado_en)))


def _correos_a(db: Session, destino: str) -> list[str]:
    return list(db.scalars(select(MensajeSimulado.asunto).where(MensajeSimulado.destino == destino)))


# ---- 1. 100.000 boletos con los dos tipos ----------------------------------------------------------------


def test_100000_boletos_se_pueden_sortear_con_loteria_y_serie(db: Session, cliente: TestClient) -> None:
    from tests.test_sorteos import _equipo, _sortear

    rifa, h = _borrador(db, 100_000)
    ayudas.activar()
    _tipo(cliente, rifa, h, "gna")
    vista = _tipo(cliente, rifa, h, "loteria")
    loteria = next(o for o in vista["opciones"] if o["tipo"] == "loteria")
    assert vista["tipo_sorteo"] == "loteria" and loteria["disponible"] and loteria["motivo_no_disponible"] is None
    assert "la última cifra de la serie y las 4 últimas cifras del número del premio mayor" in loteria["puntos"][0]
    assert "75427" in loteria["puntos"][1]

    # Y hasta el ganador, con la lista de vendidos sellada: serie 117, número 5427 → 75427.
    e = ayudas.escena(db, tipo="loteria", cantidad=100_000, vendidos=[75427, 5427], cerrar=False)
    publica = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert "de la serie" in str(publica)
    final = _sortear(cliente, e.rifa, _equipo(db), "5427")
    assert final["numero_ganador"] == "75427" and final["resultado"] == "ganador_vendido"


def test_100000_boletos_se_pueden_sortear_con_numero_aleatorio(db: Session, cliente: TestClient) -> None:
    rifa, h = _borrador(db, 100_000)
    ayudas.activar()
    assert _tipo(cliente, rifa, h, "gna")["tipo_sorteo"] == "gna"

    e = ayudas.escena(db, cantidad=100_000, vendidos=[75427, 5427])
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=10**50 + 75427))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["resultado"]["numero_ganador"] == "75427" and p["resultado"]["vendido"] is True


# ---- 2. Hora del sorteo ----------------------------------------------------------------------------------


def test_la_hora_del_sorteo_va_de_8_a_22_y_por_omision_a_las_20(db: Session, cliente: TestClient) -> None:
    rifa, h = _borrador(db)
    ayudas.activar()
    gna = next(o for o in _tipo(cliente, rifa, h, "gna")["opciones"] if o["tipo"] == "gna")
    assert (gna["hora_desde"], gna["hora_hasta"], gna["hora_por_omision"]) == ("08:00", "22:00", "20:00")
    fecha = (reloj.en_zona(reloj.ahora()).date() + timedelta(days=60)).isoformat()
    url = f"/rifador/rifas/{rifa.codigo}/sorteo"
    for hora in ("07:59", "22:01"):
        r = cliente.put(url, json={"fecha": fecha, "hora": hora}, headers=h)
        error = r.json()["error"]
        assert r.status_code == 422 and error["codigo"] == "HORA_FUERA_DE_FRANJA", r.text
        assert "entre las 08:00 y las 22:00, hora de Colombia" in error["mensaje"]
    for hora in ("08:00", "22:00"):
        assert cliente.put(url, json={"fecha": fecha, "hora": hora}, headers=h).status_code == 200

    otra, h2 = _borrador(db)
    _tipo(cliente, otra, h2, "gna")
    assert cliente.put(f"/rifador/rifas/{otra.codigo}/sorteo", json={"fecha": fecha}, headers=h2).status_code == 200
    db.refresh(otra)
    assert reloj.en_zona(otra.fecha_sorteo).strftime("%H:%M") == "20:00"

    # El panel la cambia y rige de una vez.
    _poner(db, "gna_hora_hasta", "21:00")
    assert cliente.put(url, json={"fecha": fecha, "hora": "21:30"}, headers=h).status_code == 422


def test_el_panel_no_deja_cruzar_la_franja_y_el_correo_puede_quedar_vacio(db: Session) -> None:
    desde, omision = db.get(Parametro, "gna_hora_desde"), db.get(Parametro, "gna_hora_omision")
    assert validar_valor(desde, "09:00") == "09:00"
    for param, valor in ((desde, "21:00"), (omision, "23:00"), (desde, "9 am")):
        with pytest.raises(ErrorClover) as exc:
            validar_valor(param, valor)
        assert exc.value.codigo == "VALOR_INVALIDO"
    correo = db.get(Parametro, "correo_autoridad")
    assert validar_valor(correo, f" {CORREO} ") == CORREO and validar_valor(correo, "") == ""
    with pytest.raises(ErrorClover):
        validar_valor(correo, "la autoridad")


# ---- 4 y 6. Grabación y cortes ---------------------------------------------------------------------------


def test_la_grabacion_dice_hasta_cuando_se_guarda_y_los_cortes_van_por_senal(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    ir_a(ayudas.hora_sorteo(e) - timedelta(minutes=5))
    transmision.vigilar(db)
    tx = db.scalars(select(Transmision)).one()
    for senal, estado in (
        ("principal", "caida"),
        ("principal", "ok"),
        ("principal", "caida"),
        ("principal", "ok"),
        ("alterna", "caida"),
        ("alterna", "ok"),
    ):
        transmision.reportar_senal(db, tx, senal, estado)
    db.commit()
    ayudas.sortear(db, e)
    base = f"/admin/transparencia/transmisiones/{e.rifa.codigo}"
    g = cliente.post(f"{base}/fin", headers=e.h("andrea")).json()["grabacion"]
    dia = reloj.en_zona(e.rifa.fecha_sorteo).date()
    hasta = comun.sumar_meses(dia, 24)
    assert (hasta.year, hasta.month) == (dia.year + 2, dia.month)
    texto = f"Guardada hasta el {hasta:%d/%m/%Y}"
    assert g["guardada_hasta"] == hasta.isoformat() and g["guardada_hasta_texto"] == texto

    # Cambiar el plazo no mueve una grabación que ya se guardó.
    _poner(db, "grabacion_meses_guardada", 6)
    rep = cliente.get(f"/admin/transparencia/autoridad/transmisiones/{e.rifa.codigo}", headers=e.h("andrea")).json()
    assert rep["grabacion"]["guardada_hasta"] == hasta.isoformat()
    assert rep["cortes"] == {"principal": 2, "alterna": 1, "total": 3}
    publica = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()["transmision"]["grabacion"]
    assert publica["guardada_hasta_texto"] == texto and "ref" not in publica

    db.expire_all()
    (fila,) = informes.transmisiones(db, [e.rifa], None, None)
    assert (fila["cortes"], fila["cortes_principal"], fila["cortes_alterna"]) == (3, 2, 1)
    assert fila["grabacion"] == texto and fila["personas"] is None


def test_sumar_meses_cuida_el_fin_de_mes() -> None:
    assert comun.sumar_meses(date(2028, 2, 29), 24) == date(2030, 2, 28)
    assert comun.sumar_meses(date(2026, 12, 31), 2) == date(2027, 2, 28)


# ---- 5. Reprogramar: verificada y autorizada -------------------------------------------------------------


def test_verificada_se_reprograma_con_motivo_y_responsable_sin_autoridad(db: Session, cliente: TestClient) -> None:
    _poner(db, "correo_autoridad", CORREO)
    e = ayudas.escena(db, vendidos=[7, 52], nivel="verificada")
    _sin_vender(db, cliente, e)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    vista = cliente.get(base, headers=e.h("andrea")).json()
    assert vista["reglas_reprogramacion"]["acto"] == "no_aplica" and vista["reglas_reprogramacion"]["personas"] == 1
    assert vista["avisos_autoridad"] is None and vista["publicacion"]["autoridad"] is None
    for ruta in ("sorteo-en-vivo", "prueba-sorteo"):
        assert "nueva fecha a la autoridad" not in cliente.get(f"/rifas/{e.rifa.codigo}/{ruta}").text, ruta
    dia = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/dia-sorteo", headers=e.h("rifador"))
    assert "autoridad" not in dia.text

    def pedir(**cuerpo: Any) -> Any:
        return cliente.post(f"{base}/reprogramaciones", json=cuerpo, headers=e.h("andrea"))

    assert pedir(nueva_fecha=_en(5)).json()["error"]["codigo"] == "MOTIVO_CORTO"
    con_acto = pedir(nueva_fecha=_en(5), motivo="El número salió sin vender", acto="Res. 1 de 2027")
    assert con_acto.status_code == 422 and con_acto.json()["error"]["codigo"] == "ACTO_NO_APLICA"
    r = pedir(nueva_fecha=_en(5), motivo="El número salió sin vender")
    assert r.status_code == 201, r.text
    assert r.json()["sorteo"]["intento"] == 2 and r.json()["sorteo"]["estado"] == "programado"
    rep = r.json()["reprogramaciones"][-1]
    assert rep["estado"] == "aprobada" and rep["acto"] is None and rep["motivo"] == "El número salió sin vender"
    assert rep["registrada"]["nombre"].startswith("Andrea") and rep["aprobada"] is None

    ev = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "transparencia.sorteo_reprogramado")).one()
    assert ev.actor_id == e.andrea.id and ev.datos["responsable"] == str(e.andrea.id)
    assert ev.datos["motivo"] == "El número salió sin vender"
    # El intento nuevo se arma entre dos, como todos; y a la autoridad no le llegó nada.
    assert _avisos(db) == [] and _correos_a(db, CORREO) == []


def test_autorizada_sigue_pidiendo_acto_dos_personas_y_avisa(db: Session, cliente: TestClient) -> None:
    _poner(db, "correo_autoridad", CORREO)
    e = ayudas.escena(db, vendidos=[7, 52])
    _sin_vender(db, cliente, e)
    assert _correos_a(db, CORREO) == [f"Resultado del sorteo: {e.rifa.codigo}"]
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    sin_acto = cliente.post(
        f"{base}/reprogramaciones",
        json={"nueva_fecha": _en(5), "motivo": "El número salió sin vender"},
        headers=e.h("andrea"),
    )
    assert sin_acto.status_code == 422 and sin_acto.json()["error"]["codigo"] == "ACTO_REQUERIDO"
    r = cliente.post(
        f"{base}/reprogramaciones", json={"nueva_fecha": _en(5), "acto": "Res. 1 de 2027"}, headers=e.h("andrea")
    )
    assert r.status_code == 201 and r.json()["sorteo"]["intento"] == 1, "falta la segunda persona"
    assert r.json()["publicacion"]["autoridad"] is not None
    rid = r.json()["reprogramaciones"][-1]["id"]
    ok = cliente.post(f"{base}/reprogramaciones/{rid}/aprobacion", headers=e.h("valentina"))
    assert ok.status_code == 200 and ok.json()["sorteo"]["intento"] == 2
    assert db.scalars(select(Reprogramacion)).one().aprobada_por == e.valentina.id


def test_reprogramar_fuera_de_la_franja_da_un_error_claro(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, vendidos=[7])
    _sin_vender(db, cliente, e)
    fuera = _en(5, "23:00")
    rifador = cliente.post(
        f"/rifador/rifas/{e.rifa.codigo}/reprogramaciones", json={"fecha_propuesta": fuera}, headers=e.h("rifador")
    )
    panel = cliente.post(
        f"/admin/transparencia/sorteos/{e.rifa.codigo}/reprogramaciones",
        json={"nueva_fecha": fuera, "acto": "Res. 1 de 2027"},
        headers=e.h("andrea"),
    )
    for r in (rifador, panel):
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "HORA_FUERA_DE_FRANJA", r.text
    # Una fecha sin zona se toma como hora de Colombia.
    r = cliente.post(
        f"/admin/transparencia/sorteos/{e.rifa.codigo}/reprogramaciones",
        json={"nueva_fecha": _en(5, "21:00").removesuffix("-05:00"), "acto": "Res. 1 de 2027"},
        headers=e.h("andrea"),
    )
    assert r.status_code == 201 and "T21:00:00-05:00" in r.json()["reprogramaciones"][-1]["nueva_fecha"]


# ---- 7. Correo de la autoridad ---------------------------------------------------------------------------


def test_sin_correo_el_aviso_queda_pendiente_y_sale_al_configurarlo(db: Session, cliente: TestClient) -> None:
    assert comun.parametro(db, "correo_autoridad") == ""
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    (aviso,) = _avisos(db)
    assert aviso.enviado_en is None and aviso.intentos == 0
    url = "/admin/transparencia/avisos-autoridad"
    vista = cliente.get(url, headers=e.h("andrea")).json()
    assert vista["pendientes"] == 1 and vista["correo_configurado"] is False and "Falta el correo" in vista["mensaje"]
    assert vista["avisos"][0]["rifa"] == e.rifa.codigo and vista["avisos"][0]["estado"] == "pendiente"
    ficha = cliente.get(f"/admin/transparencia/sorteos/{e.rifa.codigo}", headers=e.h("andrea")).json()
    assert ficha["avisos_autoridad"]["pendientes"] == 1 and ficha["publicacion"]["autoridad"] is None
    assert autoridad.enviar_pendientes(db) == 0  # sin correo no se manda a ninguna parte
    assert cliente.get(url, headers=e.h("rifador")).status_code == 403

    _poner(db, "correo_autoridad", CORREO)
    assert autoridad.enviar_pendientes(db) == 1 and autoridad.enviar_pendientes(db) == 0
    assert _correos_a(db, CORREO) == [f"Resultado del sorteo: {e.rifa.codigo}"]
    ficha = cliente.get(f"/admin/transparencia/sorteos/{e.rifa.codigo}", headers=e.h("andrea")).json()
    assert ficha["avisos_autoridad"]["pendientes"] == 0 and ficha["publicacion"]["autoridad"] is not None
    assert cliente.get(f"{url}?solo_pendientes=true", headers=e.h("andrea")).json()["avisos"] == []


def test_si_el_correo_falla_el_aviso_no_se_pierde(db: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    _poner(db, "correo_autoridad", CORREO)
    e = ayudas.escena(db)

    def falla(*_: Any, **__: Any) -> None:
        raise RuntimeError("el proveedor no contesta")

    with monkeypatch.context() as m:
        m.setattr(autoridad, "notificador", lambda: SimpleNamespace(enviar=falla))
        autoridad.avisar(db, e.rifa, "Falla del sorteo", "texto")
        db.commit()
    (aviso,) = _avisos(db)
    assert aviso.enviado_en is None and aviso.intentos == 1
    assert autoridad.enviar_pendientes(db) == 1 and _correos_a(db, CORREO) == ["Falla del sorteo"]


def test_un_lote_demorado_solo_de_verificadas_no_va_a_la_autoridad(db: Session) -> None:
    ayudas.escena(db, tipo="loteria", cerrar=False, nivel="verificada")
    adaptadores.sellador().fallar(10)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    ir_a(reloj.ahora() + timedelta(hours=25))
    assert sellado.avisar_demoras(db) == 1 and _avisos(db) == []


# ---- 8. En producción todavía no hay generador ------------------------------------------------------------


@pytest.mark.parametrize("elegido", ["simulado", "chainlink_vrf"])
def test_en_produccion_el_numero_aleatorio_no_esta_disponible(
    db: Session, cliente: TestClient, monkeypatch: pytest.MonkeyPatch, elegido: str
) -> None:
    rifa, h = _borrador(db)
    ayudas.activar()
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", elegido)
    monkeypatch.setattr(adaptadores, "_es_produccion", lambda: True)
    vista = cliente.get(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", headers=h).json()
    gna = next(o for o in vista["opciones"] if o["tipo"] == "gna")
    assert gna["disponible"] is False and "falta conectar el generador" in gna["motivo_no_disponible"]
    assert next(o for o in vista["opciones"] if o["tipo"] == "loteria")["disponible"] is True
    r = cliente.put(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", json={"tipo_sorteo": "gna"}, headers=h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "GNA_NO_DISPONIBLE"
    assert "Por ahora sortea con una lotería" in r.json()["error"]["mensaje"]
    with pytest.raises(ErrorClover) as exc:
        adaptadores.exigir_generador()
    assert exc.value.codigo == "GENERADOR_NO_DISPONIBLE" and exc.value.estado_http == 503
    assert db.scalars(select(SorteoGna)).all() == []
