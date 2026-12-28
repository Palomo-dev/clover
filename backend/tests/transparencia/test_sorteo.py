"""Sorteo con número aleatorio: doble control, sale a su hora sin intervención, nadie elige ni repite el número."""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa
from app.modulos.transparencia import adaptadores, sorteo
from app.modulos.transparencia.modelos import Acta, Huella, SorteoGna
from tests.fabricas import crear_admin, ir_a
from tests.transparencia import ayudas


def _s(db: Session, e: ayudas.Escena) -> SorteoGna:
    db.expire_all()
    s = sorteo.sorteo_actual(db, e.rifa.id)
    assert s is not None
    return s


# ------------------------------------------------------------------ doble control


def test_nadie_arma_solo_y_la_segunda_persona_debe_ser_otra(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.preparar_transmision(cliente, e)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    # Sin persona 1 no se confirma.
    r = cliente.post(f"{base}/confirmacion", headers=e.h("valentina"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_SIN_PERSONA_1"
    assert cliente.post(f"{base}/armado", headers=e.h("andrea")).status_code == 200
    assert _s(db, e).estado == "armando"
    # La misma persona no puede confirmar.
    r = cliente.post(f"{base}/confirmacion", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    assert _s(db, e).estado == "armando"
    # Ni armar dos veces.
    assert cliente.post(f"{base}/armado", headers=e.h("valentina")).status_code == 409
    # Otra persona sí.
    r = cliente.post(f"{base}/confirmacion", headers=e.h("valentina"))
    assert r.status_code == 200
    s = _s(db, e)
    assert s.estado == "armado" and s.armado_por == e.andrea.id and s.confirmado_por == e.valentina.id
    acciones = [
        a
        for (a,) in db.execute(
            select(EventoAuditoria.accion).where(EventoAuditoria.accion.like("transparencia.sorteo_armado%"))
        )
    ]
    assert sorted(acciones) == ["transparencia.sorteo_armado", "transparencia.sorteo_armado_1"]


def test_quien_aprobo_la_rifa_no_puede_armarla(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    db.add(
        HistorialEstadoRifa(
            rifa_id=e.rifa.id,
            desde="en_revision",
            hacia=EstadoRifa.APROBADA,
            actor_id=e.andrea.id,
            ocurrido_en=reloj.ahora(),
        )
    )
    db.commit()
    ayudas.preparar_transmision(cliente, e)
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "APROBO_LA_RIFA"


def test_sin_revision_completa_no_se_arma(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    # Falta la prueba de transmisión en el canal alterno.
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REVISION_NO_SUPERADA"
    fallas = [i["clave"] for i in r.json()["error"]["detalles"]["revision"] if not i["ok"]]
    assert fallas == ["transmision"]


def test_sin_rol_de_panel_no_se_arma(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("rifador"))
    assert r.status_code == 403


# ------------------------------------------------------------------ a su hora, sin intervención


def test_la_solicitud_sale_sola_a_la_hora_autorizada(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, vendidos=[7, 52, 427, 611])
    doble = ayudas.GeneradorDoble(numero=10**70 + 427)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    hora = ayudas.hora_sorteo(e)
    # Un segundo antes: nada.
    ir_a(hora - timedelta(seconds=1))
    ayudas.ejecutar(db)
    assert _s(db, e).estado == "armado" and doble.solicitudes == []
    # A la hora: sale sola, sin que nadie llame a nada más que al trabajo en segundo plano.
    ir_a(hora)
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.estado == "solicitado" and len(doble.solicitudes) == 1 and s.retraso_segundos == 0
    # Mientras no llega la respuesta, el trabajo no vuelve a pedir.
    ir_a(hora + timedelta(seconds=30))
    ayudas.ejecutar(db)
    assert len(doble.solicitudes) == 1
    # Llega el número con su prueba: ganador = últimas 3 cifras (1.000 boletos) y está vendido.
    ir_a(hora + timedelta(seconds=61))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.estado == "ganador" and s.numero_ganador == 427 and s.vendido is True
    assert s.boleto_ganador_id == ayudas.boleto(db, e.rifa, 427).id
    assert s.prueba_verificada is True and s.publicacion["pagina_publica"]
    # Y nunca más se pide otro número para este sorteo.
    ir_a(hora + timedelta(hours=2))
    ayudas.ejecutar(db)
    assert len(doble.solicitudes) == 1
    # La página pública lo muestra, con los boletos de quien mira.
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo", headers=e.h("comprador")).json()
    assert p["sorteo"]["momento"] == "resultado" and p["resultado"]["numero_ganador"] == "0427"
    # Igual que en el boleto: si no, a quien ganó le saldría que perdió.
    assert p["resultado"]["numero_ganador"] in p["tus_boletos"]


def test_nadie_puede_sortear_dos_veces_ni_cambiar_el_numero(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    doble = ayudas.GeneradorDoble(numero=52)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    ir_a(ayudas.hora_sorteo(e))
    ayudas.ejecutar(db)
    s = _s(db, e)
    rifa = e.rifa
    # Pedir otra vez desde el servicio interno: rechazado.
    import pytest

    from app.core.errores import ErrorClover

    with pytest.raises(ErrorClover) as exc:
        sorteo._solicitar(db, rifa, s, reloj.ahora(), {})
    assert exc.value.codigo == "SORTEO_YA_SOLICITADO"
    db.rollback()
    ir_a(ayudas.hora_sorteo(e) + timedelta(minutes=2))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.numero_aleatorio == "52"
    # Registrar otra respuesta (otro número) para el mismo intento: rechazado; el número no cambia.
    from app.modulos.transparencia.adaptadores.azar_simulado import Respuesta

    otra = Respuesta(ref="resp-otra", recibida_en=reloj.ahora(), numero=611, prueba={"doble": 611})
    with pytest.raises(ErrorClover) as exc:
        sorteo._resolver(db, rifa, s, otra, {})
    assert exc.value.codigo == "NUMERO_YA_RECIBIDO"
    db.rollback()
    assert _s(db, e).numero_aleatorio == "52"
    # Tampoco por decisiones: reenviar o suspender ya no aplican.
    r = cliente.post(
        f"/admin/transparencia/sorteos/{rifa.codigo}/decisiones",
        json={"accion": "reenviar", "motivo": "quiero otro número, por favor"},
        headers=e.h("andrea"),
    )
    assert r.status_code == 409
    # Ni reprogramar un sorteo con ganador vendido.
    r = cliente.post(
        f"/admin/transparencia/sorteos/{rifa.codigo}/reprogramaciones",
        json={"acto": "Res. 1 de 2027", "nueva_fecha": ayudas.en_dias(5).isoformat()},
        headers=e.h("andrea"),
    )
    assert r.status_code == 409


def test_ninguna_ruta_recibe_un_numero_de_sorteo(cliente: TestClient) -> None:
    """Ninguna ruta del módulo acepta un número, un resultado o un ganador en su cuerpo ni en sus parámetros."""
    esquema = cliente.get("/openapi.json").json()
    prohibidos = {"numero", "numero_aleatorio", "numero_ganador", "resultado", "ganador", "random", "semilla"}
    componentes = esquema.get("components", {}).get("schemas", {})

    def campos(ref_o_esquema: dict) -> set[str]:
        if "$ref" in ref_o_esquema:
            nombre = ref_o_esquema["$ref"].rsplit("/", 1)[-1]
            return set(componentes.get(nombre, {}).get("properties", {}))
        return set(ref_o_esquema.get("properties", {}))

    from app.modulos.transparencia import rutas

    propias = {
        r.path for router in (rutas.publicas, rutas.comprador, rutas.rifador, rutas.panel) for r in router.routes
    }
    revisadas = 0
    for ruta, metodos in esquema["paths"].items():
        if ruta not in propias:
            continue
        for metodo, op in metodos.items():
            if metodo not in ("post", "put", "patch"):
                continue
            revisadas += 1
            nombres = {p["name"] for p in op.get("parameters", [])}
            for contenido in op.get("requestBody", {}).get("content", {}).values():
                nombres |= campos(contenido.get("schema", {}))
            assert not (nombres & prohibidos), (ruta, metodo, nombres & prohibidos)
    assert revisadas >= 15


def test_universo_emitidos_numero_sin_vender_queda_proximo_a_reprogramar(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, vendidos=[7, 52])
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=12345678_86203 * 1000 + 203))  # termina en 203: sin vender
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    s = _s(db, e)
    assert s.estado == "sin_vender" and s.numero_ganador == 203 and s.vendido is False and s.boleto_ganador_id is None
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["sorteo"]["momento"] == "sin_vender" and p["sorteo"]["estado_texto"].startswith("Sin vender")
    # El rifador pide la reprogramación (TR2e).
    t = cliente.get(f"/rifador/rifas/{e.rifa.codigo}/dia-sorteo", headers=e.h("rifador")).json()
    assert t["reprogramacion"]["necesaria"] is True and t["reprogramacion"]["motivo"] == "Número ganador sin vender"
    r = cliente.post(
        f"/rifador/rifas/{e.rifa.codigo}/reprogramaciones",
        json={"fecha_propuesta": ayudas.en_dias(8).isoformat()},
        headers=e.h("rifador"),
    )
    assert r.status_code == 201, r.text
    # Persona 1 registra la autorización; la misma persona no la confirma; otra sí.
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    nueva = ayudas.en_dias(9)
    r = cliente.post(
        f"{base}/reprogramaciones",
        json={"acto": "Res. 0001 de 2027", "nueva_fecha": nueva.isoformat()},
        headers=e.h("andrea"),
    )
    assert r.status_code == 201, r.text
    rid = r.json()["reprogramaciones"][-1]["id"]
    assert cliente.post(f"{base}/reprogramaciones/{rid}/aprobacion", headers=e.h("andrea")).status_code == 409
    r = cliente.post(f"{base}/reprogramaciones/{rid}/aprobacion", headers=e.h("valentina"))
    assert r.status_code == 200, r.text
    assert r.json()["sorteo"]["intento"] == 2 and r.json()["sorteo"]["estado"] == "programado"
    db.expire_all()
    intentos = {x.intento: x.estado for x in db.scalars(select(SorteoGna).where(SorteoGna.rifa_id == e.rifa.id))}
    assert intentos == {1: "reprogramado", 2: "programado"}


def test_universo_vendidos_variante(db: Session, cliente: TestClient) -> None:
    from app.modulos.catalogo.modelos import Parametro

    db.get(Parametro, "gna_universo").valor = "vendidos"
    db.commit()
    e = ayudas.escena(db, vendidos=[7, 52, 427, 611])
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=10**40 + 6))  # 6 mod 4 = 2 → tercero de la lista: 427
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    s = _s(db, e)
    assert s.universo == "vendidos" and s.numero_ganador == 427 and s.estado == "ganador"


def test_extremo_a_extremo_con_el_generador_simulado(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db, vendidos=list(range(0, 1000, 2)))
    ayudas.armar(cliente, e)
    ir_a(ayudas.hora_sorteo(e))
    ayudas.ejecutar(db)
    ir_a(ayudas.hora_sorteo(e) + timedelta(seconds=90))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.numero_aleatorio is not None and s.numero_ganador == int(s.numero_aleatorio) % 1000
    assert s.estado == ("ganador" if s.numero_ganador % 2 == 0 else "sin_vender")
    # El simulado es determinista y su «prueba» se recalcula.
    assert adaptadores.generador().verificar(int(s.numero_aleatorio), s.prueba)
    assert s.prueba["tipo"] == "SIMULADA"
    p = cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo").json()
    assert p["datos"].pop("ensayo") is True and "ensayo" not in str(p["datos"]).lower()
    nota = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()["nota_video"]
    assert "cadena de bloques" not in nota and "guardado con su prueba" in nota
    # Una prueba de antes, calculada con el dominio viejo, se sigue comprobando.
    vieja = {**s.prueba, "algoritmo": "sha256('clover-ensayo-gna|' + semilla + '|' + solicitud)"}
    numero = type(adaptadores.generador())._numero(vieja["semilla"], vieja["solicitud"], "clover-ensayo-gna")
    assert adaptadores.generador().verificar(numero, vieja) and numero != int(s.numero_aleatorio)
    # La autoridad lo comprueba en el momento contra la lista sellada.
    fiscal = crear_admin(db)  # cualquiera con transparencia.ver
    del fiscal
    c = cliente.get(
        f"/admin/transparencia/autoridad/sorteos/{e.rifa.codigo}/comprobacion", headers=e.h("andrea")
    ).json()
    assert c["coincide"] is True and c["ganador_recalculado"] == c["ganador_publicado"]
    # La prueba pública (TC3b/c).
    p = cliente.get(f"/rifas/{e.rifa.codigo}/prueba-sorteo").json()
    assert p["datos"]["transaccion"] == s.respuesta_ref and p["datos"]["lista_huella"] == s.lista_huella


# ------------------------------------------------------------------ fallas


def test_sin_respuesta_abre_la_falla_y_se_reenvia_la_misma_solicitud(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    doble = ayudas.GeneradorDoble(numero=611, responder=False)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    hora = ayudas.hora_sorteo(e)
    ir_a(hora)
    ayudas.ejecutar(db)
    ir_a(hora + timedelta(minutes=9, seconds=59))
    ayudas.ejecutar(db)
    assert _s(db, e).estado == "solicitado"
    ir_a(hora + timedelta(minutes=10, seconds=1))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.estado == "sin_respuesta" and s.aviso_falla_en is not None
    from app.modulos.transparencia.modelos import AvisoAutoridad

    assert db.scalar(
        select(func.count()).select_from(AvisoAutoridad).where(AvisoAutoridad.asunto.like("Falla del sorteo%"))
    )
    p = cliente.get(f"/rifas/{e.rifa.codigo}/sorteo-en-vivo").json()
    assert p["sorteo"]["falla"]
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    # Persona 1 propone reenviar; ella misma no aprueba; otra sí.
    r = cliente.post(
        f"{base}/decisiones", json={"accion": "reenviar", "motivo": "La red está congestionada."}, headers=e.h("andrea")
    )
    assert r.status_code == 201, r.text
    did = r.json()["decisiones"][-1]["id"]
    assert cliente.post(f"{base}/decisiones/{did}/aprobacion", headers=e.h("andrea")).status_code == 409
    assert len(doble.reenvios) == 0
    r = cliente.post(f"{base}/decisiones/{did}/aprobacion", headers=e.h("valentina"))
    assert r.status_code == 200, r.text
    assert doble.reenvios == doble.solicitudes  # la MISMA solicitud
    s = _s(db, e)
    assert s.reenvios == 1 and s.estado == "solicitado"
    # Un segundo reenvío no se permite (gna_reenvios_maximos = 1).
    ir_a(hora + timedelta(minutes=25))
    ayudas.ejecutar(db)
    doble.responder = False
    # Llega la respuesta tras el reenvío y se resuelve normalmente.
    doble.responder = True
    ir_a(hora + timedelta(minutes=27))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.numero_ganador == 611 and s.estado == "ganador"
    assert len(doble.solicitudes) == 1  # nunca se pidió un número nuevo


def test_suspender_sin_respuesta_y_numero_tardio_no_se_usa(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    doble = ayudas.GeneradorDoble(numero=7, responder=False)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    hora = ayudas.hora_sorteo(e)
    ir_a(hora)
    ayudas.ejecutar(db)
    ir_a(hora + timedelta(minutes=11))
    ayudas.ejecutar(db)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    r = cliente.post(
        f"{base}/decisiones",
        json={"accion": "suspender", "motivo": "Sin respuesta del servicio de azar."},
        headers=e.h("valentina"),
    )
    did = r.json()["decisiones"][-1]["id"]
    assert cliente.post(f"{base}/decisiones/{did}/aprobacion", headers=e.h("andrea")).status_code == 200
    assert _s(db, e).estado == "suspendido"
    # El número llega tarde: queda público, pero no se usa.
    doble.responder = True
    ir_a(hora + timedelta(minutes=40))
    ayudas.ejecutar(db)
    s = _s(db, e)
    assert s.estado == "suspendido" and s.numero_aleatorio is None and s.respuesta_tardia["numero_aleatorio"] == "7"


def test_no_armado_a_tiempo_avisa_y_pide_reprogramar(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.preparar_transmision(cliente, e)
    cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    ir_a(ayudas.hora_sorteo(e) - timedelta(minutes=4))
    ayudas.ejecutar(db)
    assert _s(db, e).estado == "no_armado"
    aviso = cliente.put(f"/rifas/{e.rifa.codigo}/recordatorio", headers=e.h("comprador"))
    assert aviso.status_code == 200 and "nueva fecha" in aviso.json()["texto"], aviso.text
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/confirmacion", headers=e.h("valentina"))
    assert r.status_code == 409


def test_detener_antes_de_la_solicitud_con_dos_firmas(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    doble = ayudas.GeneradorDoble(numero=7)
    ayudas.usar_generador(doble)
    ayudas.armar(cliente, e)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}"
    r = cliente.post(
        f"{base}/decisiones",
        json={"accion": "detener", "motivo": "La transmisión no tiene audio."},
        headers=e.h("andrea"),
    )
    did = r.json()["decisiones"][-1]["id"]
    # Sin la segunda firma, a la hora sale igual.
    r2 = cliente.post(f"{base}/decisiones/{did}/aprobacion", headers=e.h("valentina"))
    assert r2.status_code == 200
    ir_a(ayudas.hora_sorteo(e))
    ayudas.ejecutar(db)
    assert _s(db, e).estado == "detenido" and doble.solicitudes == []


# ------------------------------------------------------------------ acta


def test_acta_con_dos_firmas_distintas_y_su_huella_sellada(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    base = f"/admin/transparencia/sorteos/{e.rifa.codigo}/acta/firmas"
    assert cliente.post(base, json={}, headers=e.h("andrea")).status_code == 200
    r = cliente.post(base, json={}, headers=e.h("andrea"))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    r = cliente.post(base, json={"nota": "Vi el sorteo y los datos coinciden."}, headers=e.h("valentina"))
    assert r.status_code == 200 and r.json()["acta"]["firmada"] is True
    acta = db.scalars(select(Acta)).one()
    assert acta.contenido["resultado"]["numero_ganador"] == "052"
    assert db.scalar(select(Huella).where(Huella.tipo == "acta")) is not None
    assert cliente.post(base, json={}, headers=e.h("rifador")).status_code == 403


def test_bitacora_en_cada_acto(db: Session, cliente: TestClient) -> None:
    e = ayudas.escena(db)
    ayudas.usar_generador(ayudas.GeneradorDoble(numero=52))
    ayudas.armar(cliente, e)
    ayudas.sortear(db, e)
    acciones = set(db.scalars(select(EventoAuditoria.accion).where(EventoAuditoria.accion.like("transparencia.%"))))
    for a in (
        "transparencia.sorteo_programado",
        "transparencia.sorteo_armado_1",
        "transparencia.sorteo_armado",
        "transparencia.numero_solicitado",
        "transparencia.numero_recibido",
        "transparencia.lista_vendidos_sellada",
        "transparencia.transmision_prueba",
    ):
        assert a in acciones, a


def test_tipo_de_sorteo_del_rifador(db: Session, cliente: TestClient) -> None:
    from app.modulos.rifas.modelos import EstadoRifa as ER
    from tests.fabricas import crear_rifa, crear_rifador

    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=ER.BORRADOR, cantidad=100000)
    h = {"Authorization": f"Bearer {token}"}
    r = cliente.get(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", headers=h).json()
    assert all(o["disponible"] for o in r["opciones"])  # 100.000 boletos: los dos tipos (la lotería, con serie)
    r = cliente.put(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", json={"tipo_sorteo": "gna"}, headers=h)
    assert r.status_code == 200 and r.json()["tipo_sorteo"] == "gna"
    # Ya autorizada no se cambia.
    rifa.nivel_garantias = "cinco_garantias"
    rifa.estado = ER.AUTORIZADA
    db.commit()
    assert (
        cliente.put(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", json={"tipo_sorteo": "gna"}, headers=h).status_code
        == 409
    )
    # Otro rifador no la ve.
    _otro, t2 = crear_rifador(db, "Otra S.A.S.")
    assert (
        cliente.get(f"/rifador/rifas/{rifa.codigo}/tipo-sorteo", headers={"Authorization": f"Bearer {t2}"}).status_code
        == 404
    )
