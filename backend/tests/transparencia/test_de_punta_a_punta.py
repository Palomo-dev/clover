"""De punta a punta, por la API: comprar → huella en la misma transacción → lote y sello → cierre y lista sellada →
sorteo → resultado en todas partes → prueba. Una vez con lotería y una con número aleatorio, más la reprogramación y
la cancelación."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.avisos import difusiones
from app.modulos.avisos.modelos import Aviso
from app.modulos.boletos.modelos import Boleto
from app.modulos.dinero_entrega.modelos import Entrega
from app.modulos.pagos import servicio as pagos
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos.modelos import Sorteo
from app.modulos.transparencia import sellado
from app.modulos.transparencia.modelos import Huella, ListaVendidos, SorteoGna, TipoHuella
from tests import fabricas
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, ir_a, proxima_fecha
from tests.test_sorteos import _capturar, _confirmar, _sesion_larga
from tests.transparencia import ayudas


@pytest.fixture(autouse=True)
def _sesiones_largas(monkeypatch):
    monkeypatch.setattr(fabricas, "sesion_para", _sesion_larga)


def _comprar(cliente, db, rifa, token, numeros):
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": numeros}, headers=cabeceras(token))
    assert r.status_code == 201, r.text
    p = cliente.post(f"/reservas/{r.json()['id']}/pagos", json={"medio": "pse"}, headers=cabeceras(token))
    assert p.status_code == 201, p.text
    db.expire_all()
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, p.json()["referencia"]), "aprobado")
    a = cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    assert a.status_code == 200 and a.json()["efecto"] == "boletos_emitidos", a.text
    db.expire_all()


def _escena(cliente, db, tipo: str) -> ayudas.Escena:
    """Rifa en venta y dos compras pagadas por la pasarela simulada: Laura (0052 y 0427) y Pedro (0611)."""
    ayudas.activar()
    rifador, tr = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.EN_VENTA, cantidad=1000)
    if tipo == "gna":
        rifa.tipo_sorteo, rifa.loteria_codigo = "gna", None
        db.commit()
    laura, tl = crear_usuario(db, (Rol.COMPRADOR,), "Laura", "Restrepo")
    _pedro, tp = crear_usuario(db, (Rol.COMPRADOR,), "Pedro", "Suárez")
    _comprar(cliente, db, rifa, tl, [52, 427])
    _comprar(cliente, db, rifa, tp, [611])
    andrea, ta = crear_admin(db, "Andrea", "Gómez")
    valentina, tv = crear_admin(db, "Valentina", "Ortiz")
    boletos = list(db.scalars(select(Boleto).where(Boleto.rifa_id == rifa.id).order_by(Boleto.numero)))
    return ayudas.Escena(rifa, rifador, tr, laura, tl, andrea, ta, valentina, tv, boletos)


def _huellas_y_sello(cliente, db, e: ayudas.Escena) -> None:
    """La huella quedó con el pago y sin PDF; después, el trabajo arma el lote, lo sella y saca los PDF."""
    huellas = list(db.scalars(select(Huella).where(Huella.tipo == TipoHuella.BOLETO)))
    assert {h.boleto_id for h in huellas} == {b.id for b in e.boletos}
    assert all(h.hash_pdf is None for h in huellas), "el pago nunca arma el PDF"
    ayudas.sellar_todo(db)
    sellado.emitir_pdf_pendientes(db)
    db.commit()
    db.expire_all()
    assert all(h.hash_pdf for h in db.scalars(select(Huella).where(Huella.tipo == TipoHuella.BOLETO)))
    b = e.boletos[1]
    v = cliente.get(f"/verificador/{b.codigo_verificacion}/sello")
    assert v.status_code == 200, v.text
    assert v.json()["resultado"] == "valido_sellado", v.text


def _cerrar(cliente, db, e: ayudas.Escena) -> Sorteo:
    db.refresh(e.rifa)
    ir_a(e.rifa.cierre_ventas_en + timedelta(minutes=1))
    r = cliente.post(f"/admin/rifas/{e.rifa.codigo}/cierre-ventas", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    db.expire_all()
    lista = db.scalar(select(ListaVendidos).where(ListaVendidos.rifa_id == e.rifa.id))
    assert lista is not None and lista.vendidos == 3
    publica = cliente.get(f"/rifas/{e.rifa.codigo}/lista-vendidos.json")
    assert publica.status_code == 200 and publica.json()["vendidos"] == ["052", "427", "611"], publica.text
    return db.scalars(select(Sorteo).where(Sorteo.rifa_id == e.rifa.id)).one()


def _comprobar_ganador(cliente, db, e: ayudas.Escena) -> None:
    """Gana el 427 de Laura: boletos, rifa, entrega del premio y avisos quedan listos, una sola vez."""
    db.expire_all()
    assert db.get(Rifa, e.rifa.id).estado == EstadoRifa.SORTEADA
    estados = {b.numero: b.estado for b in db.scalars(select(Boleto).where(Boleto.rifa_id == e.rifa.id))}
    assert estados == {52: "no_ganador", 427: "ganador", 611: "no_ganador"}
    assert db.scalar(select(func.count()).select_from(Entrega).where(Entrega.rifa_id == e.rifa.id)) == 1
    difusiones.repartir(db)
    difusiones.repartir(db)
    assert db.scalar(select(func.count()).select_from(Aviso).where(Aviso.tipo == "resultado")) == 1  # Pedro
    del_ganador = select(func.count()).select_from(Aviso).where(Aviso.titulo.contains("anaste"))
    assert db.scalar(del_ganador) == 1  # Laura


def test_con_loteria(cliente, db):
    e = _escena(cliente, db, "loteria")
    _huellas_y_sello(cliente, db, e)
    s = _cerrar(cliente, db, e)
    assert (s.tipo, s.loteria_codigo, s.intento) == ("loteria", "medellin", 1)
    assert db.scalar(select(func.count()).select_from(SorteoGna)) == 0
    # El resultado lo capturan dos personas en dos fuentes y lo confirma una tercera.
    _daniel, td = crear_admin(db, "Daniel", "Cárdenas")
    ir_a(s.fecha_sorteo + timedelta(minutes=30))
    assert _capturar(cliente, str(s.id), e.andrea_token, 1).status_code == 200
    assert _capturar(cliente, str(s.id), e.valentina_token, 2).status_code == 200
    r = _confirmar(cliente, str(s.id), td)
    assert r.status_code == 200, r.text
    _comprobar_ganador(cliente, db, e)
    # La página pública, el resultado, el verificador y el acta cuentan lo mismo.
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo")
    assert p.status_code == 200 and p.json()["tipo_sorteo"] == "loteria" and "427" in p.text, p.text
    publico = cliente.get(f"/rifas/{e.rifa.codigo}/resultado", headers=e.h("comprador")).json()
    assert publico["loteria"] == "Lotería de Medellín" and publico["tipo_sorteo"] == "loteria"
    v = cliente.get(f"/verificador/{e.boletos[1].codigo_verificacion}").json()
    assert v["estado_boleto"] == "ganador" and v["loteria"] == "Lotería de Medellín"


def test_con_numero_aleatorio(cliente, db):
    e = _escena(cliente, db, "gna")
    ficha = cliente.get(f"/rifas/{e.rifa.codigo}").json()
    assert ficha["sorteo"]["tipo_sorteo"] == "gna" and ficha["sorteo"]["loteria"] is None
    assert "número aleatorio" in ficha["sorteo"]["como_se_elige"]
    _huellas_y_sello(cliente, db, e)
    s = _cerrar(cliente, db, e)
    assert (s.tipo, s.loteria_codigo, s.intento, s.regla) == ("gna", None, 1, None)
    # Nadie lo captura ni lo confirma a mano, y no sale como tarea de A6.
    a6 = cliente.get(f"/admin/sorteos/{s.id}", headers=e.h("andrea"))
    assert a6.status_code == 200, a6.text
    assert a6.json()["loteria"] == "Número aleatorio" and a6.json()["separacion"]["puedes_capturar"] is False
    ir_a(s.fecha_sorteo + timedelta(seconds=1))
    r = _capturar(cliente, str(s.id), e.andrea_token, 1)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_SIN_CAPTURA", r.text
    ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=98_765_432_427))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    _comprobar_ganador(cliente, db, e)
    db.expire_all()
    s = db.get(Sorteo, s.id)
    g = db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id)).one()
    assert (s.estado, s.resultado, s.numero_ganador) == ("confirmado", "ganador_vendido", 427)
    assert s.transaccion == g.respuesta_ref and s.confirmado_por is None and s.numero_premio_mayor is None
    assert s.boleto_ganador_id == g.boleto_ganador_id
    # Correr otra vez el trabajo no cambia nada.
    ayudas.ejecutar(db)
    _comprobar_ganador(cliente, db, e)
    # Lo que ve cada quien.
    r = cliente.get(f"/rifas/{e.rifa.codigo}/resultado", headers=e.h("comprador")).json()
    assert r["tipo_sorteo"] == "gna" and r["loteria"] == "Número aleatorio" and r["transaccion"] == s.transaccion
    assert "dos fuentes" not in r["confirmado_por"] and "0427" in r["mensaje"], r
    p = cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo")
    assert p.status_code == 200 and s.transaccion in p.text and "427" in p.text, p.text
    v = cliente.get(f"/verificador/{e.boletos[1].codigo_verificacion}").json()
    assert v["estado_boleto"] == "ganador" and v["loteria"] == "Número aleatorio"
    assert v["resultado_sorteo"]["numero_ganador"] == 427
    detalle = cliente.get(f"/boletos/{e.boletos[1].id}", headers=e.h("comprador"))
    assert detalle.status_code == 200 and "lotería" not in detalle.text.lower(), detalle.text
    rif = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/sorteo", headers=e.h("rifador"))
    assert rif.status_code == 200, rif.text
    pdf = cliente.get(f"/boletos/{e.boletos[1].id}/comprobante.pdf", headers=e.h("comprador"))
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"


def _sin_vender(cliente, db) -> ayudas.Escena:
    e = _escena(cliente, db, "gna")
    _cerrar(cliente, db, e)
    ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=5_000_203))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    db.expire_all()
    assert e.rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO
    s = db.scalars(select(Sorteo).where(Sorteo.rifa_id == e.rifa.id)).one()
    assert (s.resultado, s.numero_ganador, s.boleto_ganador_id) == ("ganador_no_vendido", 203, None)
    assert all(b.estado == "vigente" for b in e.boletos), "los boletos siguen participando"
    return e


def test_sin_vender_se_reprograma_y_el_segundo_intento_gana(cliente, db):
    e = _sin_vender(cliente, db)
    # Sortear de nuevo con lotería no aplica: la nueva fecha se registra en el sorteo, con dos personas.
    r = cliente.post(
        f"/admin/rifas/{e.rifa.codigo}/ganador-no-vendido/resolucion",
        json={"opcion": "sortear_de_nuevo"},
        headers=e.h("andrea"),
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SE_REPROGRAMA_EN_TRANSPARENCIA", r.text
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    nueva = ayudas.en_dias(9)
    r = cliente.post(
        f"{base}/reprogramaciones",
        json={"acto": "Res. 0001 de 2027", "nueva_fecha": nueva.isoformat()},
        headers=e.h("andrea"),
    )
    assert r.status_code == 201, r.text
    rid = r.json()["reprogramaciones"][-1]["id"]
    assert cliente.post(f"{base}/reprogramaciones/{rid}/aprobacion", headers=e.h("valentina")).status_code == 200
    db.expire_all()
    s2 = db.scalars(select(Sorteo).where(Sorteo.rifa_id == e.rifa.id, Sorteo.intento == 2)).one()
    assert (s2.tipo, s2.estado, s2.fecha_sorteo) == ("gna", "programado", nueva)
    # Quien compró ve la fecha nueva; la huella de su boleto no cambia.
    d = cliente.get(f"/boletos/{e.boletos[1].id}", headers=e.h("comprador")).json()
    assert f"{reloj.en_zona(nueva):%d/%m/%Y}" in str(d)
    h = db.scalar(select(Huella).where(Huella.boleto_id == e.boletos[1].id))
    assert h.contenido == sellado.contenido_sustituto(db, e.boletos[1], e.rifa)
    ir_a(nueva - timedelta(hours=2))
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=7_000_427))
    ayudas.armar(cliente, e)
    ir_a(nueva)
    ayudas.ejecutar(db)
    ir_a(nueva + timedelta(minutes=2))
    ayudas.ejecutar(db)
    db.expire_all()
    assert e.rifa.estado == EstadoRifa.SORTEADA
    assert db.get(Sorteo, s2.id).numero_ganador == 427
    assert db.scalar(select(func.count()).select_from(Entrega).where(Entrega.rifa_id == e.rifa.id)) == 1


def test_sin_vender_y_se_devuelve_el_dinero_cancela_el_sorteo(cliente, db):
    e = _sin_vender(cliente, db)
    r = cliente.post(
        f"/admin/rifas/{e.rifa.codigo}/ganador-no-vendido/resolucion",
        json={"opcion": "devolver_a_compradores", "nota": "La autoridad no dio otra fecha."},
        headers=e.h("andrea"),
    )
    assert r.status_code == 200, r.text
    db.expire_all()
    assert e.rifa.estado == EstadoRifa.CANCELADA
    g = db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id)).one()
    assert g.estado == "cancelado" and g.numero_ganador == 203  # el número que salió no se borra
    r = cliente.post(
        f"/admin/transparencia/sorteos/{e.rifa.codigo}/reprogramaciones",
        json={"acto": "Res. 0001 de 2027", "nueva_fecha": ayudas.en_dias(9).isoformat()},
        headers=e.h("andrea"),
    )
    assert r.status_code == 409, r.text


def test_rifa_cancelada_antes_del_sorteo_nunca_pide_un_numero(cliente, db):
    from app.modulos.rifas import ciclo

    e = _escena(cliente, db, "gna")
    _cerrar(cliente, db, e)
    ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    doble = ayudas.GeneradorDoble(numero=427)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    ciclo.cambiar_estado(db, ciclo.obtener(db, e.rifa.codigo, bloquear=True), EstadoRifa.CANCELADA, e.andrea, "prueba")
    db.commit()
    ayudas.sortear(db, e)
    assert doble.solicitudes == []
    g = db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id)).one()
    assert g.estado == "cancelado" and g.numero_aleatorio is None


def test_boleto_anulado_despues_del_cierre_no_gana(cliente, db):
    e = _escena(cliente, db, "gna")
    _cerrar(cliente, db, e)
    b = db.get(Boleto, e.boletos[1].id)
    b.estado, b.anulado_en, b.motivo_anulacion = "anulado", reloj.ahora(), "Contracargo"
    db.commit()
    ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=9_000_427))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    db.expire_all()
    g = db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id)).one()
    assert g.estado == "sin_vender" and e.rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO


def test_no_armado_mueve_el_mismo_sorteo_a_la_nueva_fecha(cliente, db):
    e = _escena(cliente, db, "gna")
    s = _cerrar(cliente, db, e)
    ir_a(e.rifa.fecha_sorteo)
    ayudas.ejecutar(db)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    nueva = ayudas.en_dias(9)
    r = cliente.post(
        f"{base}/reprogramaciones",
        json={"acto": "Res. 0002 de 2027", "nueva_fecha": nueva.isoformat()},
        headers=e.h("andrea"),
    )
    rid = r.json()["reprogramaciones"][-1]["id"]
    assert cliente.post(f"{base}/reprogramaciones/{rid}/aprobacion", headers=e.h("valentina")).status_code == 200
    db.expire_all()
    unico = db.scalars(select(Sorteo).where(Sorteo.rifa_id == e.rifa.id)).one()
    assert (unico.id, unico.intento, unico.fecha_sorteo, unico.estado) == (s.id, 2, nueva, "programado")


def test_el_rifador_elige_numero_aleatorio_con_su_fecha_y_hora(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, cantidad=1000)
    h, base = cabeceras(token), f"/rifador/rifas/{rifa.codigo}"
    r = cliente.put(f"{base}/sorteo", json={"fecha": str(proxima_fecha(4)), "hora": "21:30"}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "HORA_DE_LA_LOTERIA", r.text
    assert cliente.put(f"{base}/tipo-sorteo", json={"tipo_sorteo": "gna"}, headers=h).status_code == 200
    d = cliente.get(base, headers=h).json()
    assert d["sorteo"]["tipo_sorteo"] == "gna" and d["sorteo"]["loteria"] is None
    assert d["sorteo"]["fecha_sorteo"] is None, "al cambiar de tipo se vuelve a elegir la fecha"
    r = cliente.put(f"{base}/sorteo", json={"loteria": "medellin"}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "SORTEO_SIN_LOTERIA", r.text
    r = cliente.put(f"{base}/sorteo", json={"fecha": str(reloj.hoy_bogota() + timedelta(days=2))}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FECHA_SORTEO_MUY_CERCANA", r.text
    fecha = proxima_fecha(2)  # un miércoles: no tiene que ser el día de ninguna lotería
    r = cliente.put(f"{base}/sorteo", json={"fecha": str(fecha), "hora": "21:30"}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["sorteo"]["fecha_sorteo"].startswith(f"{fecha}T21:30") and "FALTA_LOTERIA" not in r.text
    db.refresh(rifa)
    assert rifa.cierre_ventas_en < rifa.fecha_sorteo
    # Volver a lotería borra la fecha.
    assert cliente.put(f"{base}/tipo-sorteo", json={"tipo_sorteo": "loteria"}, headers=h).status_code == 200
    db.refresh(rifa)
    assert (rifa.tipo_sorteo, rifa.fecha_sorteo) == ("loteria", None)


def test_en_produccion_un_generador_simulado_no_vale(cliente, db, monkeypatch):
    from app.modulos.transparencia import adaptadores, sorteo

    e = _escena(cliente, db, "gna")
    assert sorteo.gna_disponible(db) is True
    monkeypatch.setattr(adaptadores, "_es_produccion", lambda: True)
    assert sorteo.gna_disponible(db) is False
    with pytest.raises(RuntimeError, match="CLOVER_TRN_SELLADOR"):
        adaptadores.comprobar_produccion()
    _cerrar(cliente, db, e)
    ir_a(e.rifa.fecha_sorteo - timedelta(hours=3))
    ayudas.preparar_transmision(cliente, e)
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REVISION_NO_SUPERADA", r.text
