"""Pausa y autoexclusión: frenan toda compra, nadie las acorta, y lo que ya era de la persona sigue siendo suyo."""

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.core import reloj
from app.modulos.boletos.modelos import Boleto, NumeroRifa
from app.modulos.dinero_entrega.modelos import Devolucion
from app.modulos.juego_responsable import servicio, trabajos
from app.modulos.juego_responsable.modelos import Autoexclusion, EstadoExclusion, IntentoCuenta
from app.modulos.pagos import servicio as pagos
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona, comprar
from tests.juego_responsable.ayudas import CONTROL, activar, avanzar, bien, control, error, limite, mundo, reservar


def _pausar(cliente, p, horas=24):
    return cliente.post(f"{CONTROL}/pausa", headers=p.h, json={"horas": horas})


def _avisos(cliente, p) -> list[str]:
    return [a["titulo"] for a in bien(cliente.get("/avisos", headers=p.h))["items"]]


# ---- pausa -------------------------------------------------------------------------------------------------------


def test_en_pausa_no_compra_y_se_sueltan_sus_reservas(cliente, db):
    m = mundo(db)
    bien(reservar(cliente, m.rifa, m.laura, [1, 2]))
    c = bien(_pausar(cliente, m.laura))
    assert c["estado"] == "pausa" and c["en_reserva"] == 0
    db.expire_all()
    assert {db.get(NumeroRifa, (m.rifa.id, n)).estado for n in (1, 2)} == {"disponible"}
    e = error(reservar(cliente, m.rifa, m.laura, [3]), 403, "CUENTA_EN_PAUSA")
    assert e["detalles"]["hasta"] == c["pausa"]["hasta"]
    lista = bien(cliente.get("/rifas", headers=m.laura.h))
    assert lista["items"] == [] and lista["oculto"]["motivo"] == "pausa"
    assert bien(cliente.get("/rifas"))["oculto"] is None
    ficha = bien(cliente.get(f"/rifas/{m.rifa.codigo}", headers=m.laura.h))
    assert ficha["oculto"]["motivo"] == "pausa"
    assert "Tu pausa ya empezó" in _avisos(cliente, m.laura)


def test_la_pausa_se_alarga_hasta_90_dias_y_termina_sola(cliente, db):
    m = mundo(db)
    error(_pausar(cliente, m.laura, 5), 422, "PAUSA_INVALIDA")
    bien(_pausar(cliente, m.laura, 720))
    bien(_pausar(cliente, m.laura, 720))
    c = bien(_pausar(cliente, m.laura, 720))
    assert c["opciones"]["pausas"] == []
    error(_pausar(cliente, m.laura, 24), 409, "PAUSA_MAXIMA")
    avanzar(days=90, minutes=1)
    bien(reservar(cliente, m.rifa, m.laura, [1])) if m.rifa.cierre_ventas_en > reloj.ahora() else None
    assert control(cliente, m.laura)["estado"] == "libre"
    assert trabajos.terminar_pausas(db) == 1 and trabajos.terminar_pausas(db) == 0
    assert "Tu pausa terminó" in _avisos(cliente, m.laura)


def test_un_pago_que_ya_iba_no_se_pierde_por_la_pausa(cliente, db):
    m = mundo(db)
    r = bien(reservar(cliente, m.rifa, m.laura, [7]))
    ref = bien(cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=m.laura.h))["referencia"]
    bien(_pausar(cliente, m.laura))
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, ref), "aprobado")
    bien(cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma}))
    assert db.scalar(select(Boleto).where(Boleto.titular_id == m.laura.u.id)) is not None


# ---- autoexclusión -----------------------------------------------------------------------------------------------


def test_activarla_cierra_la_compra_y_deja_los_boletos(cliente, db):
    m = mundo(db)
    comprar(cliente, db, m.rifa, m.laura, [1])
    bien(reservar(cliente, m.rifa, m.laura, [2, 3]))
    bien(limite(cliente, m.laura, "mes", 500_000))
    bien(limite(cliente, m.laura, "mes", 900_000))
    c = activar(cliente, m.laura)
    ex = c["autoexclusion"]
    assert c["estado"] == "autoexclusion" and ex["codigo"].startswith("CLV-AE-") and c["por_sortear"] == 1
    assert c["limites"][0]["cambio"] is None and ex["puede_pedir_volver"] is False
    error(reservar(cliente, m.rifa, m.laura, [4]), 403, "CUENTA_AUTOEXCLUIDA")
    error(_pausar(cliente, m.laura), 409, "CUENTA_AUTOEXCLUIDA")
    assert bien(cliente.get("/rifas", headers=m.laura.h))["oculto"]["motivo"] == "autoexclusion"
    assert bien(cliente.get("/descubrir", headers=m.laura.h))["items"] == []
    # La rifa de su boleto sí la puede leer; las demás no.
    bien(cliente.get(f"/rifas/{m.rifa.codigo}", headers=m.laura.h))
    otra = f.crear_rifa(db, m.rifador.u)
    error(cliente.get(f"/rifas/{otra.codigo}", headers=m.laura.h), 403, "RIFAS_OCULTAS")
    bien(cliente.get("/boletos", headers=m.laura.h))
    assert "Tu autoexclusión quedó activa" in _avisos(cliente, m.laura)


def test_pide_codigo_y_es_para_ese_plazo(cliente, db):
    m = mundo(db)
    bien(cliente.post(f"{CONTROL}/autoexclusion/codigo", headers=m.laura.h, json={"plazo": "6_meses"}))
    codigo = f.ultimo_codigo(cliente, m.laura.u.correo)
    otro = {"plazo": "1_ano", "codigo": codigo}
    error(cliente.post(f"{CONTROL}/autoexclusion", headers=m.laura.h, json=otro), 409, "CODIGO_DE_OTROS_DATOS")
    malo = {"plazo": "6_meses", "codigo": "000000" if codigo != "000000" else "111111"}
    error(cliente.post(f"{CONTROL}/autoexclusion", headers=m.laura.h, json=malo), 400, "CODIGO_INCORRECTO")
    assert control(cliente, m.laura)["estado"] == "libre"


def test_solo_se_alarga(cliente, db):
    m = mundo(db)
    activar(cliente, m.laura, "1_ano")
    codigo_de = {"plazo": "6_meses"}
    bien(cliente.post(f"{CONTROL}/autoexclusion/codigo", headers=m.laura.h, json=codigo_de))
    cuerpo = {**codigo_de, "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
    error(cliente.post(f"{CONTROL}/autoexclusion", headers=m.laura.h, json=cuerpo), 409, "AUTOEXCLUSION_NO_SE_ACORTA")
    avanzar(minutes=2)
    assert activar(cliente, m.laura, "sin_fecha")["autoexclusion"]["hasta"] is None
    assert len(db.scalars(select(Autoexclusion)).all()) == 1


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE jue_autoexclusiones SET minimo_hasta = minimo_hasta - interval '1 day', fin = fin - interval '1 day'",
        "UPDATE jue_autoexclusiones SET estado = 'terminada', terminada_en = now()",
        "UPDATE jue_autoexclusiones SET documento_huella = 'x'",
        "DELETE FROM jue_autoexclusiones",
    ],
)
def test_ni_la_base_deja_acortarla(cliente, db, sql):
    m = mundo(db)
    activar(cliente, m.laura)
    with pytest.raises(DBAPIError):
        db.execute(text(sql))
    db.rollback()


def test_la_base_tampoco_deja_acortar_una_pausa(cliente, db):
    m = mundo(db)
    bien(_pausar(cliente, m.laura, 168))
    with pytest.raises(DBAPIError):
        db.execute(text("UPDATE jue_pausas SET fin = fin - interval '1 hour'"))
    db.rollback()


def test_el_cobro_que_llega_tarde_se_devuelve(cliente, db):
    m = mundo(db)
    r = bien(reservar(cliente, m.rifa, m.laura, [9]))
    ref = bien(cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=m.laura.h))["referencia"]
    activar(cliente, m.laura)
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, ref), "aprobado")
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    db.expire_all()
    pago = pagos.obtener_pago(db, ref)
    assert pago.estado == "por_devolver" and "autoexclusión" not in (pago.motivo or "")
    assert db.scalar(select(Boleto).where(Boleto.titular_id == m.laura.u.id)) is None
    assert db.scalar(select(Devolucion).where(Devolucion.clave == f"pago:{ref}")) is not None
    assert trabajos.buscar_cobros_tarde(db) == 0


def test_la_misma_cedula_no_abre_otra_cuenta(cliente, db):
    m = mundo(db)
    activar(cliente, m.laura)
    nueva = Persona(*f.crear_usuario(db, datos_completos=False))
    datos = {
        "nombres": "Laura",
        "apellidos": "Restrepo",
        "tipo_documento": "cc",
        "numero_documento": m.laura.u.numero_documento,
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    e = error(cliente.put("/usuarios/yo/datos", headers=nueva.h, json=datos), 409, "DOCUMENTO_YA_REGISTRADO")
    assert "xclus" not in e["mensaje"]
    i = db.scalar(select(IntentoCuenta))
    assert (i.coincide, i.estado, i.cuenta_id) == ("documento", "frenado", nueva.u.id)
    assert "Alguien usó tu cédula para registrarse" in _avisos(cliente, m.laura)
    assert _avisos(cliente, nueva) == []


def test_volver_espera_y_trae_un_limite_obligatorio(cliente, db):
    m = mundo(db)
    activar(cliente, m.laura)
    error(cliente.post(f"{CONTROL}/regreso/codigo", headers=m.laura.h), 409, "AUTOEXCLUSION_VIGENTE")
    avanzar(days=190)
    f.ir_a(f.en_bogota(reloj.hoy_bogota(), "09:00"))
    assert trabajos.cumplir_plazos(db) == 1
    c = control(cliente, m.laura)
    assert c["estado"] == "autoexclusion" and c["autoexclusion"]["puede_pedir_volver"]
    assert "Se cumplieron los 6 meses" in _avisos(cliente, m.laura)

    def pedir():
        bien(cliente.post(f"{CONTROL}/regreso/codigo", headers=m.laura.h))
        cuerpo = {"periodo": "mes", "limite": 50_000, "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
        return bien(cliente.post(f"{CONTROL}/regreso", headers=m.laura.h, json=cuerpo))

    assert pedir()["autoexclusion"]["regreso"]["limite"] == 50_000
    error(cliente.post(f"{CONTROL}/regreso/confirmacion", headers=m.laura.h), 409, "TODAVIA_EN_ESPERA")
    # No responde: sigue activa y puede pedirlo otra vez.
    avanzar(days=7, minutes=5)
    assert trabajos.cumplir_plazos(db) == 1
    assert "¿Todavía quieres volver?" in _avisos(cliente, m.laura)
    avanzar(days=8)
    assert trabajos.cumplir_plazos(db) == 1
    db.expire_all()
    assert db.scalar(select(Autoexclusion)).estado == EstadoExclusion.ACTIVA
    pedir()
    avanzar(days=7, minutes=5)
    c = bien(cliente.post(f"{CONTROL}/regreso/confirmacion", headers=m.laura.h))
    assert c["estado"] == "libre" and c["limites"][0]["valor"] == 50_000 and c["limites"][0]["obligatorio_hasta"]
    error(cliente.delete(f"{CONTROL}/limites/mes", headers=m.laura.h), 409, "LIMITE_OBLIGATORIO")
    error(limite(cliente, m.laura, "mes", 90_000), 409, "LIMITE_OBLIGATORIO")
    assert bien(limite(cliente, m.laura, "mes", 30_000))["resultado"] == "bajado"
    avanzar(days=95)
    bien(cliente.delete(f"{CONTROL}/limites/mes", headers=m.laura.h))


def test_se_puede_seguir_sin_comprar(cliente, db):
    m = mundo(db)
    activar(cliente, m.laura)
    avanzar(days=190)
    bien(cliente.post(f"{CONTROL}/regreso/codigo", headers=m.laura.h))
    cuerpo = {"limite": 50_000, "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
    bien(cliente.post(f"{CONTROL}/regreso", headers=m.laura.h, json=cuerpo))
    c = bien(cliente.delete(f"{CONTROL}/regreso", headers=m.laura.h))
    assert c["estado"] == "autoexclusion" and c["autoexclusion"]["regreso"] is None


def test_calla_promociones_pero_no_resultados(cliente, db):
    m = mundo(db)
    assert servicio.silencia(db, m.laura.u, "rifa_de_interes") is False
    activar(cliente, m.laura)
    callados = {t: servicio.silencia(db, m.laura.u, t) for t in ("rifa_de_interes", "grupo", "premio", "resultado")}
    assert callados == {"rifa_de_interes": True, "grupo": True, "premio": False, "resultado": False}
    assert servicio.silencia(db, m.laura.u, "mensaje") is False
    assert servicio.silencia(db, m.laura.u, "mensaje", de_grupo=True) is True


def test_si_algo_nuestro_falla_queda_en_pausa(cliente, db, monkeypatch):
    m = mundo(db)

    def falla(*a, **k):
        raise DBAPIError("x", {}, Exception("se cayó"))

    monkeypatch.setattr(servicio, "aplicar", falla)
    bien(cliente.post(f"{CONTROL}/autoexclusion/codigo", headers=m.laura.h, json={"plazo": "6_meses"}))
    cuerpo = {"plazo": "6_meses", "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
    error(cliente.post(f"{CONTROL}/autoexclusion", headers=m.laura.h, json=cuerpo), 503, "AUTOEXCLUSION_FALLO")
    assert control(cliente, m.laura)["estado"] == "pausa"
