"""Revisión automática: colores, observación, lo que pasa solo, lo que nunca pasa solo, la muestra y el interruptor."""

import json
from datetime import date, time, timedelta
from typing import Any

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core import reloj
from app.core.analisis import SIMULADO
from app.modulos.acceso.modelos import Rol
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Parametro
from app.modulos.revision_automatica import motor, servicio
from app.modulos.revision_automatica.modelos import Accion, Area, Color, Modo, Muestra, Revision
from app.modulos.rifadores.modelos import CuentaBancaria
from app.modulos.rifas.modelos import EstadoPremio, EstadoRifa, EvidenciaRifa, PremioRifa
from app.modulos.social_contenido.modelos import EstadoVideo, Video
from tests.fabricas import (
    COMPROBACIONES_OK,
    cabeceras,
    crear_admin,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    ir_a,
    poner_fotos_a_la_verificacion,
)
from tests.social_contenido.ayudas import enviar_video, escenario, moderador, rifa_en_venta, video_directo
from tests.test_rifadores import registrar_juridica, verificar

R = "/admin/revision-automatica"
TEXTO = "Revisamos con el equipo y el área volvió a coincidir."


def poner(db: Any, **valores: Any) -> None:
    for clave, valor in valores.items():
        db.get(Parametro, clave).valor = valor
    db.commit()


def bien(r: Any) -> Any:
    assert r.status_code < 300, r.text
    return r.json()


def error(r: Any, estado: int, codigo: str) -> dict[str, Any]:
    assert r.status_code == estado, r.text
    assert r.json()["error"]["codigo"] == codigo, r.text
    return r.json()["error"]


def en_revision(db: Any, rifador: Any, **k: Any) -> Any:
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.EN_REVISION, **k)
    motor.al_cambiar_rifa(db, {"rifa_id": rifa.id, "hacia": EstadoRifa.EN_REVISION})
    db.commit()
    return rifa


def ultima(db: Any, area: Area, objeto_id: Any) -> Revision:
    db.expire_all()
    r = motor.ultima(db, area, str(objeto_id))
    assert r is not None
    return r


def con_papeles(db: Any, rifa: Any) -> None:
    """Los de la fábrica traen un serial en ceros, que no se puede comparar.

    `crear_rifa` ya puso los papeles: crearlos otra vez dejaba dos seriales y a veces se corregía el que no se mira.
    """
    q = select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "serial")
    db.scalars(q).one().datos = {"serial": "9FKRH0751K0123456"}
    db.commit()


def claves(r: Revision) -> dict[str, str]:
    return {c["clave"]: c["color"] for c in r.condiciones if c["color"] != Color.VERDE}


# ---- Identidad -------------------------------------------------------------------------------------------------


@pytest.mark.revision_de_fabrica
def test_en_observacion_la_identidad_la_ve_una_persona_y_se_compara(cliente, db) -> None:
    poner(db, rev_identidad_modo="observacion")
    h = registrar_juridica(cliente)
    assert verificar(cliente, h).json()["estado"] == "en_revision_manual"
    _, t = crear_admin(db)
    [fila] = cliente.get("/admin/verificaciones", headers=cabeceras(t)).json()["items"]
    assert fila["revision_automatica"]["en_observacion"] is True
    assert [x["clave"] for x in fila["revision_automatica"]["razones"]] == ["empresa_nueva"]
    poner_fotos_a_la_verificacion(db)
    aprobar = {"decision": "aprobar", "confirma_revision": True}
    bien(cliente.post(f"/admin/verificaciones/{fila['id']}/decision", headers=cabeceras(t), json=aprobar))
    r = ultima(db, Area.IDENTIDAD, fila["id"])
    assert (r.accion, r.decision_persona) == (Accion.SOLO_ANOTADA, "aprobo")
    assert r.version_reglas.startswith("2026.12-")


def test_identidad_encendida_pasa_sola_y_queda_en_la_bitacora_sin_datos_de_la_cara(cliente, db) -> None:
    assert verificar(cliente, registrar_juridica(cliente)).json()["estado"] == "aprobada"
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "revision.aprobada_sola"))
    assert ev.datos["version_reglas"] and ev.datos["razones"] == []
    assert "rostro_pb" not in json.dumps(ev.datos) and "1985" not in json.dumps(ev.datos)


def test_un_rojo_de_identidad_no_se_rechaza_solo_y_aprobarlo_pide_explicacion(cliente, db) -> None:
    h = registrar_juridica(cliente)
    verificar(cliente, h, escenario="rechazada")
    _, t = crear_admin(db)
    [fila] = cliente.get("/admin/verificaciones", headers=cabeceras(t)).json()["items"]
    r = ultima(db, Area.IDENTIDAD, fila["id"])
    assert (r.color, r.accion) == (Color.ROJO, Accion.FRENADA)
    url = f"/admin/verificaciones/{fila['id']}/decision"
    poner_fotos_a_la_verificacion(db)
    corta = cliente.post(url, headers=cabeceras(t), json={"decision": "aprobar", "confirma_revision": True})
    assert corta.status_code == 422
    nota = "Lo llamamos por video y es la misma persona de la cédula."
    bien(cliente.post(url, headers=cabeceras(t), json={"decision": "aprobar", "confirma_revision": True, "nota": nota}))


def test_apagada_no_revisa_nada(cliente, db) -> None:
    poner(db, rev_identidad_modo="apagada")
    assert verificar(cliente, registrar_juridica(cliente)).json()["estado"] == "en_revision_manual"
    assert db.scalar(select(Revision)) is None


# ---- Papeles y rifas -------------------------------------------------------------------------------------------


def test_papeles_claros_pasan_solos_y_la_rifa_queda_lista_pero_no_se_aprueba(cliente, db) -> None:
    poner(db, rev_papeles_modo="encendida", rev_rifas_modo="encendida")
    rifador, _ = crear_rifador(db)
    rifa_en_venta(db, rifador).publicada_en = reloj.ahora()
    rifa = en_revision(db, rifador, nivel="verificada")
    con_papeles(db, rifa)
    assert motor.procesar(db) == 2
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    p, r = ultima(db, Area.PAPELES, premio.id), ultima(db, Area.RIFAS, rifa.id)
    assert claves(p) == {} and p.accion == Accion.APROBADA_SOLA and premio.estado == EstadoPremio.APROBADO
    assert claves(r) == {} and r.accion == Accion.LISTA_PARA_APROBAR
    db.refresh(rifa)
    assert rifa.estado == EstadoRifa.EN_REVISION


@pytest.mark.nivel("verificada")
def test_un_combo_enviado_por_la_api_se_revisa_y_se_compara_con_el_equipo(cliente, db) -> None:
    poner(db, rev_papeles_modo="observacion", rev_rifas_modo="observacion")
    from tests.test_combos import CELULAR, NEVERA, armar, comprobaciones, enviar

    ir_a(reloj.en_bogota(date(2026, 11, 10), time(10)))
    _, t = crear_rifador(db)
    codigo, ids = armar(cliente, cabeceras(t), [NEVERA, CELULAR])
    bien(enviar(cliente, cabeceras(t), codigo))
    assert motor.procesar(db) == 3
    _, ta = crear_admin(db)
    d = bien(cliente.get(f"/admin/rifas/{codigo}", headers=cabeceras(ta)))
    assert set(d["revision_automatica"]["premios"]) == set(ids)
    for i in ids:
        url = f"/admin/rifas/{codigo}/premios/{i}/aprobacion"
        cuerpo = {"comprobaciones": comprobaciones(db, codigo, i)}
        assert cliente.post(url, headers=cabeceras(ta), json=cuerpo).status_code < 300
    cuerpo = {"decision": "aprobar", "comprobaciones": comprobaciones(db, codigo)}
    r = cliente.post(f"/admin/rifas/{codigo}/decision", headers=cabeceras(ta), json=cuerpo)
    assert r.status_code == 200, r.text
    db.expire_all()
    decisiones = db.execute(select(Revision.area, Revision.accion, Revision.decision_persona)).all()
    assert sorted(decisiones) == [("papeles", "solo_anotada", "aprobo")] * 2 + [("rifas", "solo_anotada", "aprobo")]


def test_la_base_no_deja_aprobar_sola_una_rifa(db) -> None:
    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador)
    r = ultima(db, Area.RIFAS, rifa.id)
    r.accion, r.color = Accion.APROBADA_SOLA, Color.VERDE
    with pytest.raises(IntegrityError):
        db.commit()


def test_cuenta_de_otro_textos_y_cuenta_repetida(cliente, db) -> None:
    poner(db, rev_rifas_modo="encendida")
    a, _ = crear_rifador(db)
    b, _ = crear_rifador(db, nombre_titular="Motos Norte S.A.S.")
    cuentas = {c.rifador_id: c for c in db.scalars(select(CuentaBancaria))}
    cuentas[a.id].huella_numero = cuentas[b.id].huella_numero = "la-misma"
    cuentas[a.id].titular = "Otra Persona"
    rifa = crear_rifa(db, a, estado=EstadoRifa.EN_REVISION, nivel="verificada")
    rifa.descripcion = "Escríbeme al 300 123 4567"
    motor.al_cambiar_rifa(db, {"rifa_id": rifa.id, "hacia": EstadoRifa.EN_REVISION})
    db.commit()
    motor.procesar(db)
    r = ultima(db, Area.RIFAS, rifa.id)
    assert r.accion == Accion.FRENADA
    assert claves(r)["cuenta_propia"] == claves(r)["cuenta_unica"] == "rojo"
    assert claves(r)["textos"] == "amarillo" and claves(r)["primera_rifa"] == "amarillo"
    todo = json.dumps(r.condiciones, ensure_ascii=False)
    assert "300 123" not in todo and "Otra Persona" not in todo
    _, t = crear_admin(db)
    detalle = bien(cliente.get(f"/admin/rifas/{rifa.codigo}", headers=cabeceras(t)))
    assert detalle["revision_automatica"]["color"] == "rojo" and detalle["revision_automatica"]["premios"]
    con_papeles(db, rifa)
    error(
        cliente.post(f"/admin/rifas/{rifa.codigo}/decision", headers=cabeceras(t), json={"decision": "aprobar"}),
        422,
        "REVISION_FRENADA",
    )
    si = {"decision": "aprobar", "motivo_detalle": "El rifador cambió la cuenta y ya está a su nombre."}
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/decision", headers=cabeceras(t), json=si)
    assert r.json().get("error", {}).get("codigo") != "REVISION_FRENADA"  # sigue con lo demás que se exige


def test_aprobar_la_rifa_con_un_papel_frenado_tambien_pide_explicacion(cliente, db) -> None:
    poner(db, rev_papeles_modo="encendida")  # las rifas siguen en observación
    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador, nivel="verificada")
    con_papeles(db, rifa)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    motor.procesar(db)
    r = ultima(db, Area.PAPELES, premio.id)
    r.accion, r.color = Accion.FRENADA, Color.ROJO
    r.condiciones = [{**r.condiciones[0], "color": "rojo", "detalle": "Ese serial ya está en otra rifa."}]
    premio.estado = EstadoPremio.POR_REVISAR
    db.commit()
    _, t = crear_admin(db)
    url = f"/admin/rifas/{rifa.codigo}/decision"
    error(cliente.post(url, headers=cabeceras(t), json={"decision": "aprobar"}), 422, "REVISION_FRENADA")


def test_la_explicacion_de_una_rifa_frenada_queda_en_la_bitacora(cliente, db) -> None:
    poner(db, rev_papeles_modo="encendida")
    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador, nivel="verificada")
    con_papeles(db, rifa)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    motor.procesar(db)
    r = ultima(db, Area.PAPELES, premio.id)
    r.accion, r.color = Accion.FRENADA, Color.ROJO
    r.condiciones = [{**r.condiciones[0], "color": "rojo", "detalle": "Ese serial ya está en otra rifa."}]
    premio.estado = EstadoPremio.POR_REVISAR
    db.commit()
    _, t = crear_admin(db)
    por_que = "La otra rifa se canceló y este serial quedó libre."
    si = {"decision": "aprobar", "motivo_detalle": f"  {por_que} ", "comprobaciones": COMPROBACIONES_OK}
    bien(cliente.post(f"/admin/rifas/{rifa.codigo}/decision", headers=cabeceras(t), json=si))
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifa.aprobada"))
    assert ev.datos["explicacion"] == por_que


def test_un_papel_dudoso_lo_ve_una_persona(db) -> None:
    poner(db, rev_papeles_modo="encendida")
    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador)
    con_papeles(db, rifa)
    SIMULADO.fijar("factura.pdf", legible_pb=6000)
    motor.procesar(db)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    r = ultima(db, Area.PAPELES, premio.id)
    assert r.accion == Accion.A_UNA_PERSONA and claves(r) == {"legible": "amarillo"}
    [medida] = [c for c in r.condiciones if c["clave"] == "legible"]
    assert (medida["valor_pb"], medida["minimo_pb"]) == (6000, 8500)
    assert premio.estado == EstadoPremio.POR_REVISAR


# ---- Videos ----------------------------------------------------------------------------------------------------


def _con_video(cliente: Any, db: Any) -> tuple[Any, str, Any, Video]:
    """Un rifador que ya publicó un video manda otro."""
    rifador, token, rifa = escenario(db)
    video_directo(db, rifa_en_venta(db, rifador), publicado_en=reloj.ahora() - timedelta(days=9))
    codigo = enviar_video(cliente, token, rifa)["codigo"]
    return rifador, token, rifa, db.scalar(select(Video).where(Video.codigo == codigo))


def test_video_verde_se_publica_solo_y_en_observacion_no(cliente, db) -> None:
    poner(db, rev_videos_modo="observacion")
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert claves(r) == {} and r.accion == Accion.SOLO_ANOTADA
    assert db.get(Video, video.id).estado == EstadoVideo.EN_REVISION

    poner(db, rev_videos_modo="encendida")
    motor.encolar(db, Area.VIDEOS, str(video.id), video.codigo, None, video.rifador_id)
    db.commit()
    motor.procesar(db)
    assert ultima(db, Area.VIDEOS, video.id).accion == Accion.APROBADA_SOLA
    db.expire_all()
    assert db.get(Video, video.id).estado == EstadoVideo.PUBLICADO


@pytest.mark.parametrize(
    ("cambio", "color", "clave"),
    [
        ({"solo_adultos_pb": 9000}, Color.AMARILLO, "adultos"),
        ({"transcripcion": "llámame al 300 123 45 67"}, Color.AMARILLO, "contacto_dicho"),
        ({"sin_violencia_pb": 5000}, Color.ROJO, "violencia"),
        ({"sin_violencia_pb": 9000}, Color.AMARILLO, "violencia"),
        ({"premios": ()}, Color.AMARILLO, "premio"),
    ],
)
def test_lo_que_no_esta_claro_en_un_video_no_se_publica(cliente, db, cambio, color, clave) -> None:
    poner(db, rev_videos_modo="encendida")
    *_, video = _con_video(cliente, db)
    SIMULADO.fijar(video.codigo, **cambio)
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert r.color == color and clave in claves(r)
    assert db.get(Video, video.id).estado == EstadoVideo.EN_REVISION


def test_si_el_analisis_falla_va_a_una_persona_y_se_reintenta(cliente, db) -> None:
    poner(db, rev_videos_modo="encendida")
    *_, video = _con_video(cliente, db)
    SIMULADO.caido = True
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert r.accion == Accion.A_UNA_PERSONA and claves(r) == {"analisis": "amarillo"} and r.reintentar_en
    _, t = moderador(db)
    assert bien(cliente.get(f"{R}/areas/videos", headers=cabeceras(t)))["estado"] == "sin_respuesta"
    SIMULADO.caido = False
    assert bien(cliente.post(f"{R}/areas/videos/reintento", headers=cabeceras(t)))["adelantados"] == 1
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    assert r.accion == Accion.APROBADA_SOLA and r.intentos == 2


# ---- La muestra ------------------------------------------------------------------------------------------------


def _publicado_solo(cliente: Any, db: Any) -> Video:
    poner(db, rev_videos_modo="encendida")
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    assert ultima(db, Area.VIDEOS, video.id).accion == Accion.APROBADA_SOLA
    return video


def test_la_muestra_se_elige_a_las_seis_y_un_error_baja_el_video(cliente, db) -> None:
    video = _publicado_solo(cliente, db)
    manana = reloj.hoy_bogota() + timedelta(days=1)
    ir_a(reloj.en_bogota(manana, time(5, 30)))
    assert servicio.elegir_muestra(db) == 0
    ir_a(reloj.en_bogota(manana, time(6, 5)))
    assert servicio.elegir_muestra(db) == 1
    assert servicio.elegir_muestra(db) == 0  # una vez al día

    _, t = moderador(db)
    [m] = bien(cliente.get(f"{R}/muestra?estado=pendiente", headers=cabeceras(t)))["items"]
    url = f"{R}/muestra/{m['revision']}/respuesta"
    error(cliente.post(url, headers=cabeceras(t), json={"de_acuerdo": False}), 422, "CONDICION_REQUERIDA")
    no = {"de_acuerdo": False, "condicion": "adultos", "explicacion": "En el segundo doce sale un niño."}
    assert "dejó de verse" in bien(cliente.post(url, headers=cabeceras(t), json=no))["mensaje"]
    error(cliente.post(url, headers=cabeceras(t), json=no), 409, "MUESTRA_YA_RESPONDIDA")
    db.expire_all()
    assert db.get(Video, video.id).estado == EstadoVideo.EN_REVISION
    # Quien lo marcó no lo vuelve a aprobar: lo confirma otra persona.
    error(cliente.post(f"/admin/videos/{video.codigo}/aprobacion", headers=cabeceras(t), json={}), 409, "MISMA_PERSONA")


def test_tres_errores_en_un_dia_apagan_el_area(cliente, db) -> None:
    poner(db, rev_videos_modo="encendida", rev_muestra_errores=1)
    *_, video = _con_video(cliente, db)
    motor.procesar(db)
    r = ultima(db, Area.VIDEOS, video.id)
    db.add(Muestra(revision_id=r.id, area=Area.VIDEOS, origen="azar", elegida_en=reloj.ahora()))
    db.commit()
    _, t = moderador(db)
    no = {"de_acuerdo": False, "condicion": "otra", "explicacion": "Muestra una moto que no es la de la rifa."}
    s = bien(cliente.post(f"{R}/muestra/{r.codigo}/respuesta", headers=cabeceras(t), json=no))
    assert s["area_apagada"] is True
    area = bien(cliente.get(f"{R}/areas/videos", headers=cabeceras(t)))
    assert area["modo"] == "apagada" and area["ultimo_cambio"]["por"] == "Se apagó sola"


# ---- El interruptor y el panel ---------------------------------------------------------------------------------


def test_apagar_es_inmediato_y_encender_lo_aprueban_dos(cliente, db) -> None:
    _, ta = crear_admin(db)
    _, tb = crear_admin(db, "Julián", "Torres")
    url = f"{R}/areas/identidad"
    corta = {"motivo_codigo": "deja_pasar_errores", "explicacion": "corta"}
    assert cliente.post(f"{url}/apagado", headers=cabeceras(ta), json=corta).status_code == 422
    si = {"motivo_codigo": "deja_pasar_errores", "explicacion": TEXTO}
    assert bien(cliente.post(f"{url}/apagado", headers=cabeceras(ta), json=si))["modo"] == "apagada"
    error(cliente.post(f"{url}/apagado", headers=cabeceras(ta), json=si), 409, "AREA_YA_APAGADA")
    pide = {"motivo_codigo": "reglas_corregidas", "explicacion": TEXTO}
    ap = bien(cliente.post(f"{url}/encendido", headers=cabeceras(ta), json=pide))["aprobacion"]
    propia = cliente.post(f"/admin/aprobaciones/{ap}/aprobacion", headers=cabeceras(ta), json={})
    assert propia.status_code in (403, 409)
    area = bien(cliente.get(url, headers=cabeceras(ta)))
    assert area["modo"] == "apagada" and area["pedido_encender"] == ap
    bien(cliente.post(f"/admin/aprobaciones/{ap}/aprobacion", headers=cabeceras(tb), json={}))
    area = bien(cliente.get(url, headers=cabeceras(ta)))
    assert area["modo"] == "encendida" and area["ultimo_cambio"]["aprobado_por"] == "Julián Torres"
    encendida, apagada = area["cambios"][0], area["cambios"][1]
    assert encendida["por"] == area["ultimo_cambio"]["por"] and encendida["aprobado_por"] == "Julián Torres"
    assert encendida["por"] != encendida["aprobado_por"]
    assert apagada["por"] == encendida["por"] and apagada["aprobado_por"] is None


def test_resumen_casos_simulacion_y_permisos(cliente, db) -> None:
    video = _publicado_solo(cliente, db)
    _, t = moderador(db)
    h = cabeceras(t)
    s = bien(cliente.get(R, headers=h))
    assert (s["resueltas_por_el_sistema"], s["total"], s["porcentaje_pb"]) == (1, 1, 10_000)
    [fila] = bien(cliente.get(f"{R}/casos?area=videos&color=verde", headers=h))["items"]
    assert fila["objeto"] == video.codigo
    caso = bien(cliente.get(f"{R}/casos/{fila['codigo']}", headers=h))
    assert caso["condiciones"] and caso["version_reglas"]
    sim = f"{R}/areas/videos/simulacion"
    r = bien(cliente.get(f"{sim}?clave=rev_videos_voz_pb&valor=9500", headers=h))
    assert (r["revisadas"], r["mas_a_una_persona"], r["menos_a_una_persona"]) == (1, 1, 0)
    error(cliente.get(f"{sim}?clave=rev_videos_modo&valor=1", headers=h), 422, "PARAMETRO_NO_SIMULABLE")
    _, comprador = crear_usuario(db)
    _, finanzas = crear_usuario(db, (Rol.FINANZAS,), "Ana", "Ruiz")
    for otro in (comprador, finanzas):
        assert cliente.get(R, headers=cabeceras(otro)).status_code == 403
    encender = {"motivo_codigo": "reglas_corregidas", "explicacion": TEXTO}
    assert cliente.post(f"{R}/areas/videos/encendido", headers=h, json=encender).status_code == 403


@pytest.mark.revision_de_fabrica
def test_nacen_encendidas(db) -> None:
    """Decisión del usuario, 28/12/2026. Una rifa en verde solo queda lista: la sigue aprobando una persona."""
    modos = db.scalars(text("SELECT valor #>> '{}' FROM parametros WHERE clave LIKE 'rev\\_%\\_modo'")).all()
    assert len(modos) == len(Area) and set(modos) == {str(Modo.ENCENDIDA)}


@pytest.mark.parametrize("cambio", [{"en_internet": True}, {"entorno": "produccion"}])
def test_sin_proveedor_real_nada_pasa_solo_fuera_del_computador(cliente, db, monkeypatch, cambio) -> None:
    """El análisis simulado dice que todo está bien: con gente de verdad mirando, eso sería aprobar a ciegas."""
    from app.core import analisis as modulo

    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador)
    con_papeles(db, rifa)
    fuera = modulo.obtener_settings().model_copy(update=cambio)
    monkeypatch.setattr(modulo, "obtener_settings", lambda: fuera)
    motor.procesar(db)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    r = ultima(db, Area.PAPELES, premio.id)
    assert (r.color, r.accion) == (Color.AMARILLO, Accion.A_UNA_PERSONA)
    assert claves(r) == {"legible": "amarillo", "autentico": "amarillo"} and r.reintentar_en is None
    assert premio.estado == EstadoPremio.POR_REVISAR


def test_dice_que_nada_esta_mal_y_que_falta_mirar(db, monkeypatch) -> None:
    """Duda del usuario, 30/12/2026: «hay papeles que debe ver una persona» parecía un problema."""
    from app.core import analisis as modulo

    def razones(area: Area, objeto: Any) -> dict[str, tuple[str, str]]:
        return {c["clave"]: (c["color"], c["detalle"]) for c in ultima(db, area, objeto).condiciones}

    def revisar() -> None:
        motor.encolar(db, Area.PAPELES, str(premio.id), rifa.codigo, None, rifador.id)
        db.commit()
        motor.procesar(db)
        motor.encolar(db, Area.RIFAS, str(rifa.id), rifa.codigo, None, rifador.id)
        db.commit()
        motor.procesar(db)
        db.expire_all()

    rifador, _ = crear_rifador(db)
    rifa = en_revision(db, rifador)
    con_papeles(db, rifa)
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    fuera = modulo.obtener_settings().model_copy(update={"en_internet": True})
    monkeypatch.setattr(modulo, "obtener_settings", lambda: fuera)
    factura = db.scalar(
        select(EvidenciaRifa).where(EvidenciaRifa.premio_id == premio.id, EvidenciaRifa.tipo == "factura")
    )
    factura.lectura = {"revisiones": [{"clave": "comprador", "estado": "coincide"}]}
    revisar()
    papeles = razones(Area.PAPELES, premio.id)
    # Clover ya leyó la factura: decir que no sabe si se lee sería falso.
    assert papeles["legible"] == ("verde", "Clover leyó sus datos.")
    # Si es auténtica lo sigue diciendo una persona, siempre.
    color, detalle = papeles["autentico"]
    assert color == "amarillo" and detalle.startswith("Los datos coinciden; falta que una persona")
    color, detalle = razones(Area.RIFAS, rifa.id)["papeles"]
    assert color == "amarillo" and detalle.startswith("Nada está mal")

    # Con un dato que sí hay que mirar, no se dice que todo coincide.
    factura = db.get(EvidenciaRifa, factura.id)
    factura.datos = {**(factura.datos or {}), "valor": premio.valor + 1}
    factura.lectura = {**factura.lectura, "total": premio.valor + 1}
    revisar()
    papeles = razones(Area.PAPELES, premio.id)
    assert papeles["factura_valor"][0] == "amarillo" and "coinciden" not in papeles["autentico"][1]
    assert razones(Area.RIFAS, rifa.id)["papeles"][1].startswith("Hay papeles por revisar")


@pytest.mark.revision_de_fabrica
def test_la_semilla_de_ensayo_se_puede_repetir(db) -> None:
    from app.modulos.revision_automatica import semilla
    from app.modulos.social_contenido import semilla as social

    rifador, _ = crear_rifador(db)
    rifa_en_venta(db, rifador)
    crear_rifa(db, rifador, estado=EstadoRifa.EN_REVISION)
    assert "Premios reconocidos en 1 videos" in " ".join(social.ensayo(db))
    [linea] = semilla.ensayo(db)
    assert linea.startswith("Revisión automática encendida") and "3 casos" in linea
    assert "0 casos" in semilla.ensayo(db)[0]
    assert db.get(Parametro, "rev_identidad_modo").valor == "encendida"
