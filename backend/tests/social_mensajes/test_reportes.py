"""Reportar (C29) y la cola de A14: agrupación, contexto congelado, panel solo dentro del reporte y con bitácora."""

from typing import Any

from sqlalchemy import select

from app.modulos.acceso.modelos import Rol
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.social_mensajes.modelos import Caso, Reporte
from tests.fabricas import crear_fiscalizador
from tests.social_mensajes.ayudas import abrir, comprador, enviar, equipo, escenario_rifa, escuchar, h, subir_foto


def _chat_con_estafa(cliente: Any, db: Any) -> dict[str, Any]:
    laura, t_laura = comprador(db, "laura.r")
    juan, t_juan = comprador(db, "juanca88", "Juan Carlos", "Pineda")
    conv = abrir(cliente, t_juan, usuario_id=str(laura.id))
    for t in ("Hola, vi que sigues la rifa de la Yamaha MT-03.", "Tengo 5 boletos que ya no voy a usar."):
        enviar(cliente, t_juan, conv["id"], t)
    enviar(cliente, t_laura, conv["id"], "¿Y cómo sería?")
    malo = enviar(cliente, t_juan, conv["id"], "Consígname a Nequi al 3001234512 y te paso el nombre.").json()
    return {"laura": laura, "t_laura": t_laura, "juan": juan, "t_juan": t_juan, "conv": conv, "malo": malo}


def _reportar(cliente: Any, token: str, **k: Any) -> Any:
    return cliente.post("/reportes", json=k, headers=h(token))


def test_reportar_un_mensaje_congela_el_contexto(cliente: Any, db: Any) -> None:
    e = _chat_con_estafa(cliente, db)
    captura = subir_foto(cliente, e["t_laura"], "evidencia_reporte")
    with escuchar("reporte.creado") as creados:
        r = _reportar(
            cliente,
            e["t_laura"],
            objeto_tipo="mensaje",
            objeto_id=e["malo"]["id"],
            motivo_codigo="pago_por_fuera",
            detalle="Me ofreció boletos más baratos",
            evidencias=[captura],
        )
    assert r.status_code == 201, r.text
    rep = r.json()
    assert rep["codigo"].startswith("RP-") and rep["ya_reportado"] is False and rep["titulo"] == "Recibimos tu reporte"
    assert creados[0]["reportado_id"] == str(e["juan"].id) and creados[0]["riesgo"] == "alto"
    fila = db.scalar(select(Reporte).where(Reporte.codigo == rep["codigo"]))
    mensajes = fila.contexto["mensajes"]
    assert len(mensajes) == 4 and mensajes[-1]["reportado"] is True
    assert mensajes[-1]["original"].endswith("3001234512 y te paso el nombre.")  # copia con el original, en el servidor
    # «Ya reportado»
    estado = cliente.get(
        "/reportes/estado", params={"objeto_tipo": "mensaje", "objeto_id": e["malo"]["id"]}, headers=h(e["t_laura"])
    ).json()
    assert estado["ya_reportado"] is True and estado["codigo"] == rep["codigo"]
    otra = _reportar(
        cliente,
        e["t_laura"],
        objeto_tipo="mensaje",
        objeto_id=e["malo"]["id"],
        motivo_codigo="estafa",
        detalle="Más datos",
    )
    assert otra.json()["ya_reportado"] is True and otra.json()["codigo"] == rep["codigo"]
    assert db.scalar(select(Caso)).codigo == rep["codigo"]


def test_no_se_reporta_lo_que_no_se_ve_ni_lo_propio(cliente: Any, db: Any) -> None:
    e = _chat_con_estafa(cliente, db)
    _intruso, t_intruso = comprador(db, "intruso")
    r = _reportar(cliente, t_intruso, objeto_tipo="mensaje", objeto_id=e["malo"]["id"], motivo_codigo="estafa")
    assert r.status_code == 404
    r = _reportar(cliente, e["t_juan"], objeto_tipo="mensaje", objeto_id=e["malo"]["id"], motivo_codigo="estafa")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "REPORTE_PROPIO"
    # Integrado social_contenido, «video» ya es reportable (un video que no existe → 404); un tipo que nadie
    # registra sigue siendo TIPO_NO_REPORTABLE (ajuste de la integradora).
    r = _reportar(cliente, e["t_laura"], objeto_tipo="video", objeto_id="VD-1", motivo_codigo="estafa")
    assert r.status_code == 404
    r = _reportar(cliente, e["t_laura"], objeto_tipo="boleto", objeto_id="BO-1", motivo_codigo="estafa")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "TIPO_NO_REPORTABLE"
    r = _reportar(
        cliente, e["t_laura"], objeto_tipo="mensaje", objeto_id=e["malo"]["id"], motivo_codigo="compras_por_fuera"
    )
    assert r.status_code == 422  # ese motivo es solo de grupos
    r = _reportar(cliente, e["t_laura"], objeto_tipo="perfil", objeto_id=e["juan"].codigo, motivo_codigo="suplantacion")
    assert r.status_code == 201


def test_varios_reportantes_se_agrupan_y_suben_el_riesgo(cliente: Any, db: Any) -> None:
    e = escenario_rifa(db)
    g = cliente.post("/grupos", json={"nombre": "Rifas Eje Cafetero"}, headers=h(e["t_laura"])).json()
    personas = [comprador(db, a) for a in ("pao.v", "diana.s", "karen.h")]
    cod = g["enlace"]["codigo"]
    for u, t in personas:
        cliente.post(f"/grupos/{g['id']}/union", json={"enlace": cod}, headers=h(t))
        r = cliente.post(f"/grupos/{g['id']}/solicitudes/{u.id}/aceptacion", headers=h(e["t_laura"]))
        assert r.status_code == 200, r.text
    codigos = []
    for _, t in personas:
        r = _reportar(cliente, t, objeto_tipo="grupo", objeto_id=g["id"], motivo_codigo="spam", salir_del_grupo=True)
        assert r.status_code == 201, r.text
        assert r.json()["salio_del_grupo"] is True
        codigos.append(r.json()["codigo"])
    caso = db.scalar(select(Caso))
    assert caso.codigo == codigos[0] and caso.riesgo == "alto"  # spam es bajo, pero 3 personas lo suben
    assert db.scalar(select(Caso).where(Caso.codigo != caso.codigo)) is None


def test_cola_y_detalle_del_panel_enmascarados_y_con_bitacora(cliente: Any, db: Any) -> None:
    e = _chat_con_estafa(cliente, db)
    rep = _reportar(
        cliente, e["t_laura"], objeto_tipo="mensaje", objeto_id=e["malo"]["id"], motivo_codigo="pago_por_fuera"
    ).json()
    andrea, t_andrea = equipo(db, Rol.OPERACIONES, "Andrea", "Gómez")
    cola = cliente.get("/admin/reportes", headers=h(t_andrea)).json()
    assert cola["total"] == 1 and cola["resumen"]["riesgo"]["alto"] == 1
    fila = cola["items"][0]
    assert fila["reportado"] == "juanca88" and fila["motivo"]["texto"] and fila["reportes"] == 1
    d = cliente.get(f"/admin/reportes/{rep['codigo']}", headers=h(t_andrea)).json()
    assert d["reportado"]["nombre_real"] == "Juan Carlos Pineda"
    hilo = d["contexto"]["mensajes"]
    malo = hilo[-1]
    assert malo["reportado"] is True and malo["dato_bloqueado"] is True
    assert "3001234512" not in str(d) and "3•• ••• ••12" in malo["texto"]
    assert "original" not in malo
    assert d["quienes_reportaron"][0]["reportante"]["nombre"] == "laura.r"
    eventos = list(db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "moderacion.reporte_consultado")))
    assert len(eventos) == 1 and eventos[0].actor_id == andrea.id
    completa = cliente.get(f"/admin/reportes/{rep['codigo']}/conversacion", headers=h(t_andrea)).json()
    assert len(completa["mensajes"]) == 4 and "3001234512" not in str(completa)
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "moderacion.conversacion_consultada"))


def test_permisos_del_panel(cliente: Any, db: Any) -> None:
    e = _chat_con_estafa(cliente, db)
    rep = _reportar(
        cliente, e["t_laura"], objeto_tipo="mensaje", objeto_id=e["malo"]["id"], motivo_codigo="estafa"
    ).json()
    _, t_fin = equipo(db, Rol.FINANZAS, "Camila", "Ríos")
    _, t_fis = crear_fiscalizador(db)
    _, t_mod = equipo(db, Rol.MODERACION, "Santiago", "Mejía")
    assert cliente.get("/admin/reportes", headers=h(t_fin)).status_code == 403
    assert cliente.get(f"/admin/reportes/{rep['codigo']}", headers=h(t_fin)).status_code == 403
    # Un comprador no entra al panel.
    assert cliente.get("/admin/reportes", headers=h(e["t_laura"])).status_code == 403
    # El fiscalizador lee y no decide.
    assert cliente.get("/admin/reportes", headers=h(t_fis)).status_code == 200
    r = cliente.post(
        f"/admin/reportes/{rep['codigo']}/descarte",
        json={"motivo_codigo": "no_incumple", "motivo_detalle": "No hay falta"},
        headers=h(t_fis),
    )
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    # Moderación descarta con motivo.
    r = cliente.post(
        f"/admin/reportes/{rep['codigo']}/descarte", json={"motivo_codigo": "no_incumple"}, headers=h(t_mod)
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    r = cliente.post(
        f"/admin/reportes/{rep['codigo']}/descarte",
        json={"motivo_codigo": "no_incumple", "motivo_detalle": "Revisé y no hay falta"},
        headers=h(t_mod),
    )
    assert r.status_code == 200 and r.json()["estado"] == "descartado" and r.json()["reportantes_avisados"] == 1
    r = cliente.post(
        f"/admin/reportes/{rep['codigo']}/descarte",
        json={"motivo_codigo": "no_incumple", "motivo_detalle": "Revisé y no hay falta"},
        headers=h(t_mod),
    )
    assert r.status_code == 409


def test_tomar_y_pasar_a_reclamos(cliente: Any, db: Any) -> None:
    e = _chat_con_estafa(cliente, db)
    rep = _reportar(
        cliente, e["t_laura"], objeto_tipo="conversacion", objeto_id=e["conv"]["id"], motivo_codigo="estafa"
    ).json()
    andrea, t_andrea = equipo(db, Rol.OPERACIONES, "Andrea", "Gómez")
    assert cliente.post(f"/admin/reportes/{rep['codigo']}/toma", headers=h(t_andrea)).json()["responsable_id"] == str(
        andrea.id
    )
    with escuchar("reporte.pasado_a_reclamos") as pasados:
        r = cliente.post(f"/admin/reportes/{rep['codigo']}/reclamo", headers=h(t_andrea))
    assert r.status_code == 200 and pasados[0]["reportado_id"] == str(e["juan"].id)
    assert cliente.post(f"/admin/reportes/{rep['codigo']}/reclamo", headers=h(t_andrea)).status_code == 409
    assert cliente.delete(f"/admin/reportes/{rep['codigo']}/toma", headers=h(t_andrea)).json()["responsable_id"] is None
