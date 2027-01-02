"""«Tu control» se pide al abrir la app: con mucha gente entrando a la vez, cada consulta cuenta. Se lee junto, y lo que
muestra tiene que ser lo mismo que mira la compra, cuenta por cuenta."""

from datetime import timedelta

import pytest
from sqlalchemy import event, func, select

from app.core import reloj
from app.core.db import motor
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.internacional.modelos import Pais
from app.modulos.juego_responsable import comun, servicio, trabajos, vistas
from app.modulos.juego_responsable.modelos import EstadoIntento, IntentoCuenta, Periodo, PreguntaLimite
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona, comprar
from tests.juego_responsable.ayudas import CONTROL, activar, bien, control, limite, mundo, reservar

PARA_RESPONDER = 8


def _consultas(cliente, p) -> int:
    van = []

    def contar(*a):
        van.append(a[2])

    event.listen(motor(), "before_cursor_execute", contar)
    try:
        control(cliente, p)
    finally:
        event.remove(motor(), "before_cursor_execute", contar)
    return len(van)


def _paso_a_paso(db, usuario):
    """La misma respuesta con las reglas que usa la compra (`medir`, `bloqueo`), una consulta por dato."""
    ex = servicio.autoexclusion_de(db, usuario)
    pausa = servicio.pausa_de(db, usuario.id) if ex is None else None
    moneda, ahora = servicio.moneda_de(db, usuario), reloj.ahora()
    medidas = servicio.medir(db, usuario.id, moneda)
    gastado = {p.value: servicio.pagado(db, usuario.id, moneda, comun.medianoche(comun.inicio_de(p))) for p in Periodo}
    boletos, rifas = vistas._cuantos(db, usuario.id, moneda, comun.medianoche(comun.inicio_de(Periodo.MES)))
    pregunta = None if ex or pausa or medidas else servicio.pregunta_pendiente(db, usuario.id)
    return {
        "estado": "autoexclusion" if ex else "pausa" if pausa else "libre",
        "moneda": moneda,
        "gastado": gastado,
        "ultimo_mes": servicio.pagado(db, usuario.id, moneda, ahora - timedelta(days=30)),
        "en_reserva": servicio.reservado(db, usuario.id, moneda),
        "mes": {"boletos": boletos, "rifas": rifas},
        "limites": [
            {
                "periodo": m.limite.periodo,
                "moneda": m.limite.moneda,
                "valor": m.limite.valor,
                "lleva": m.lleva,
                "en_reserva": m.reservado,
                "queda": m.queda,
                "porcentaje": min(100, m.lleva * 100 // m.limite.valor),
                "renueva_en": comun.iso(m.renueva),
                "renueva_texto": f"Se renueva {comun.cuando_se_renueva(m.limite.periodo, m.renueva)}",
                "desde": comun.iso(m.limite.desde),
                "obligatorio_hasta": comun.iso(m.limite.obligatorio_hasta),
                "cambio": vistas._cambio(servicio.cambio_vigente(db, m.limite)),
            }
            for m in medidas
        ],
        "falta_en_esta_moneda": not medidas and bool(servicio.limites(db, usuario.id)),
        "pausa": vistas._pausa(pausa),
        "autoexclusion": vistas.autoexclusion(ex, usuario.id),
        "opciones": vistas._opciones(db, usuario.pais, pausa),
        "preguntar_limite": {"gastado": gastado["mes"]} if pregunta else None,
        "linea_ayuda": str(comun.parametro(db, "juego_linea_ayuda", usuario.pais)),
        "por_sortear": db.scalar(
            select(func.count()).where(Boleto.titular_id == usuario.id, Boleto.estado == EstadoBoleto.VIGENTE)
        ),
    }


def _otra_moneda(db, m, precio=250):
    r = f.crear_rifa(db, m.rifador.u, precio=precio)
    r.moneda = db.get(Pais, "MX").moneda
    db.commit()
    return r


def _libre(cliente, db, m):
    return None


def _preguntada(cliente, db, m):
    db.add(PreguntaLimite(usuario_id=m.laura.u.id, mes=comun.inicio_de(Periodo.MES), creada_en=reloj.ahora()))
    db.commit()


def _con_limites(cliente, db, m):
    for periodo, valor in (("mes", 2_000_000), ("semana", 900_000), ("dia", 500_000)):
        bien(limite(cliente, m.laura, periodo, valor))
    bien(limite(cliente, m.laura, "semana", 1_500_000))  # en espera
    bien(cliente.delete(f"{CONTROL}/limites/mes", headers=m.laura.h))  # quitarlo, en espera
    return 3


def _cambio_vencido(cliente, db, m):
    bien(limite(cliente, m.laura, "mes", 900_000))
    bien(limite(cliente, m.laura, "mes", 1_500_000))
    f.ir_a(reloj.ahora() + timedelta(days=15))


def _en_pausa(cliente, db, m):
    bien(limite(cliente, m.laura, "mes", 900_000))
    bien(cliente.post(f"{CONTROL}/pausa", headers=m.laura.h, json={"horas": 168}))


def _autoexcluida_y_en_pausa(cliente, db, m):
    _en_pausa(cliente, db, m)
    activar(cliente, m.laura)


def _volviendo(cliente, db, m):
    activar(cliente, m.laura)
    f.ir_a(f.en_bogota(reloj.hoy_bogota() + timedelta(days=190), "09:00"))
    assert trabajos.cumplir_plazos(db) == 1
    bien(cliente.post(f"{CONTROL}/regreso/codigo", headers=m.laura.h))
    cuerpo = {"periodo": "mes", "limite": 50_000, "codigo": f.ultimo_codigo(cliente, m.laura.u.correo)}
    bien(cliente.post(f"{CONTROL}/regreso", headers=m.laura.h, json=cuerpo))


def _de_vuelta_con_limite(cliente, db, m):
    _volviendo(cliente, db, m)
    f.ir_a(reloj.ahora() + timedelta(days=7, minutes=5))
    bien(cliente.post(f"{CONTROL}/regreso/confirmacion", headers=m.laura.h))


def _otra_cuenta_de_una_autoexcluida(cliente, db, m):
    otra = Persona(*f.crear_usuario(db))
    activar(cliente, otra)
    suya = servicio.autoexclusion_de(db, otra.u)
    db.add(
        IntentoCuenta(
            autoexclusion_id=suya.id,
            cuenta_id=m.laura.u.id,
            coincide="celular",
            estado=EstadoIntento.MISMA_PERSONA,
            creado_en=reloj.ahora(),
        )
    )
    db.commit()


def _en_otro_pais(cliente, db, m):
    bien(limite(cliente, m.laura, "mes", 900_000))
    m.laura.u.pais = "MX"
    db.commit()


CASOS = {
    _libre: "libre",
    _preguntada: "libre",
    _con_limites: "libre",
    _cambio_vencido: "libre",
    _de_vuelta_con_limite: "libre",
    _en_otro_pais: "libre",
    _en_pausa: "pausa",
    _autoexcluida_y_en_pausa: "autoexclusion",
    _volviendo: "autoexclusion",
    _otra_cuenta_de_una_autoexcluida: "autoexclusion",
}


@pytest.fixture
def con_compras(cliente, db):
    """Una compra de hace 20 días (otro mes), una del mes, otra de hoy con un boleto devuelto, una en otra moneda y una
    reserva viva."""
    f.ir_a(f.en_bogota(reloj.hoy_bogota().replace(year=2027, month=1, day=24), "10:00"))
    m = mundo(db)
    comprar(cliente, db, m.rifa, m.laura, [1])
    f.ir_a(f.en_bogota(reloj.hoy_bogota().replace(month=2, day=3), "10:00"))
    comprar(cliente, db, f.crear_rifa(db, m.rifador.u, precio=50_000), m.laura, [2, 3])
    f.ir_a(f.en_bogota(reloj.hoy_bogota().replace(day=10), "10:00"))
    nueva = f.crear_rifa(db, m.rifador.u, precio=30_000)
    comprar(cliente, db, nueva, m.laura, [4, 5, 6])
    devuelto = db.scalar(select(Boleto).where(Boleto.titular_id == m.laura.u.id, Boleto.numero == 6))
    devuelto.estado = EstadoBoleto.ANULADO
    db.commit()
    comprar(cliente, db, _otra_moneda(db, m), m.laura, [7])
    m.rifa = nueva
    return m


@pytest.mark.parametrize("caso", CASOS, ids=lambda c: c.__name__.strip("_"))
def test_dice_lo_mismo_que_mira_la_compra_y_en_pocas_consultas(cliente, db, con_compras, monkeypatch, caso):
    m = con_compras
    if caso not in (_con_limites, _de_vuelta_con_limite):
        bien(reservar(cliente, m.rifa, m.laura, [8]))
    cuantos = caso(cliente, db, m)
    if caso is _con_limites:
        bien(reservar(cliente, m.rifa, m.laura, [8]))
    db.expire_all()
    quieto = reloj.ahora()
    monkeypatch.setattr(reloj, "ahora", lambda: quieto)
    visto = control(cliente, m.laura)
    assert visto == _paso_a_paso(db, m.laura.u)
    assert visto["estado"] == CASOS[caso]
    if cuantos:
        assert len(visto["limites"]) == cuantos and sum(x["cambio"] is not None for x in visto["limites"]) == 2
    if caso is _libre:  # que las cuentas no estén comparando ceros
        assert visto["gastado"] == {"dia": 60_000, "semana": 60_000, "mes": 160_000}
        assert visto["ultimo_mes"] == 240_000 and visto["en_reserva"] == 30_000
        assert visto["mes"] == {"boletos": 4, "rifas": 2} and visto["por_sortear"] == 6
    assert (visto["preguntar_limite"] is not None) is (caso is _preguntada)
    assert visto["falta_en_esta_moneda"] is (caso is _en_otro_pais)
    assert _consultas(cliente, m.laura) <= PARA_RESPONDER
