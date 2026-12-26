"""Reclamos del comprador (C16), soporte del rifador (R18) y su atención en A9: hilo, estados y plazos."""

from datetime import date, datetime

from sqlalchemy import select

from app.core import reloj
from app.modulos.acceso.notificador import notificador  # noqa: F401  (el buzón simulado recibe los avisos)
from app.modulos.soporte_control.modelos import SopCaso
from tests.fabricas import cabeceras, crear_rifa, crear_rifador
from tests.soporte_control.ayudas import (
    RECLAMO,
    codigo_error,
    comprador,
    el_viernes_04_12_2026,
    equipo,
    eventos_bitacora,
)


def _fecha(valor: str) -> datetime:
    return datetime.fromisoformat(valor).astimezone(reloj.ZONA_NEGOCIO)


# ---- Plazos con días hábiles --------------------------------------------------------------------------


def test_los_plazos_saltan_fines_de_semana_y_festivos(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Viernes 04/12/2026: el 08/12 (Inmaculada) y el 25/12 (Navidad) son festivos; sábados y domingos no cuentan."""
    _, h = comprador(db)
    el_viernes_04_12_2026("10:00")
    r = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h)
    assert r.status_code == 201, r.text
    antes_de = _fecha(r.json()["respuesta_antes_de"])
    # 15 días hábiles: 7, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 28 y 29 de diciembre.
    assert antes_de.date() == date(2026, 12, 29)
    assert antes_de.strftime("%H:%M") == "10:00"
    caso = db.scalar(select(SopCaso))
    vence = caso.vence_en.astimezone(reloj.ZONA_NEGOCIO)
    # Plazo interno de 2 días hábiles: lunes 7 y miércoles 9 (el martes 8 es festivo).
    assert vence.date() == date(2026, 12, 9)
    assert vence.date().weekday() < 5


def test_un_reclamo_del_sabado_empieza_a_contar_el_lunes(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = comprador(db)
    from tests.fabricas import en_bogota, ir_a

    ir_a(en_bogota(date(2026, 12, 5), "09:00"))  # sábado
    r = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h)
    caso = db.scalar(select(SopCaso))
    # Lunes 7 (1), martes 8 festivo, miércoles 9 (2).
    assert caso.vence_en.astimezone(reloj.ZONA_NEGOCIO).date() == date(2026, 12, 9)
    assert _fecha(r.json()["respuesta_antes_de"]).date() == date(2026, 12, 29)


# ---- C16 · el comprador abre y sigue su reclamo --------------------------------------------------------


def test_comprador_abre_un_reclamo_y_lo_ve_con_su_hilo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    u, h = comprador(db)
    tipos = cliente.get("/cuenta/reclamos/tipos", headers=h).json()
    assert [t["texto"] for t in tipos["tipos"]][:2] == ["Pago o cobro", "Mi boleto"]
    assert tipos["plazo_dias_habiles"] == 15
    r = cliente.post("/cuenta/reclamos", json={**RECLAMO, "rifa_codigo": rifa.codigo, "referencia": "PG-1"}, headers=h)
    assert r.status_code == 201, r.text
    cuerpo = r.json()
    assert cuerpo["numero"].startswith(f"REC-{reloj.hoy_bogota().year}-")
    assert cuerpo["estado"] == "abierto" and cuerpo["abierto"] is True
    assert cuerpo["rifa"]["codigo"] == rifa.codigo
    assert cuerpo["mensajes"][0]["texto"].startswith("Pagué $ 150.000")
    lista = cliente.get("/cuenta/reclamos", headers=h).json()
    assert lista["total"] == 1 and lista["items"][0]["numero"] == cuerpo["numero"]
    assert eventos_bitacora(db, "reclamo.abierto")[0].actor_id == u.id


def test_validaciones_del_formulario_de_reclamo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = comprador(db)
    r = cliente.post("/cuenta/reclamos", json={"tipo": "", "descripcion": "x" * 30}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "TIPO_RECLAMO_REQUERIDO"
    r = cliente.post("/cuenta/reclamos", json={"tipo": "pago", "descripcion": "muy corto"}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "DESCRIPCION_CORTA"
    assert r.json()["error"]["detalles"]["minimo"] == 20
    r = cliente.post("/cuenta/reclamos", json={**RECLAMO, "adjuntos": ["a", "b", "c", "d"]}, headers=h)
    assert r.status_code == 422 and codigo_error(r) == "DEMASIADOS_ADJUNTOS"
    r = cliente.post("/cuenta/reclamos", json={**RECLAMO, "tipo": "liquidacion"}, headers=h)
    assert r.status_code == 422  # «liquidación» es del rifador


def test_captura_de_pantalla_al_abrir_el_reclamo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from tests.social_mensajes.ayudas import subir_foto

    _, h = comprador(db)
    _, otra = comprador(db, nombre="Pao")
    token = h["Authorization"].removeprefix("Bearer ")
    captura = subir_foto(cliente, token, "adjunto_reclamo")
    r = cliente.post("/cuenta/reclamos", json={**RECLAMO, "adjuntos": [captura]}, headers=h)
    assert r.status_code == 201, r.text
    detalle = cliente.get(f"/cuenta/reclamos/{r.json()['numero']}", headers=h)
    assert captura in detalle.text
    r = cliente.post("/cuenta/reclamos", json={**RECLAMO, "adjuntos": [captura]}, headers=otra)
    assert r.status_code in (403, 404, 422)  # la captura de otra persona no sirve


def test_nadie_ve_el_reclamo_de_otro(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h1 = comprador(db)
    _, h2 = comprador(db, nombre="Pao")
    numero = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h1).json()["numero"]
    r = cliente.get(f"/cuenta/reclamos/{numero}", headers=h2)
    assert r.status_code == 404 and codigo_error(r) == "CASO_NO_ENCONTRADO"
    assert cliente.get("/cuenta/reclamos", headers=h2).json()["total"] == 0


def test_rifador_escribe_a_soporte_y_el_comprador_no_puede_usar_esa_ruta(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from tests.fabricas import cabeceras, sesion_para

    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    h = cabeceras(sesion_para(db, rifador))
    r = cliente.post(
        "/rifador/soporte",
        json={
            "tipo": "liquidacion",
            "descripcion": "La liquidación no me cuadra con lo vendido.",
            "rifa_codigo": rifa.codigo,
        },
        headers=h,
    )
    assert r.status_code == 201, r.text
    assert r.json()["numero"].startswith("SP-")
    caso = db.scalar(select(SopCaso))
    assert caso.area == "finanzas"
    _, hc = comprador(db)
    r = cliente.post("/rifador/soporte", json=RECLAMO, headers=hc)
    assert r.status_code == 403 and codigo_error(r) == "SOLO_RIFADORES"
    # un rifador no relaciona rifas ajenas
    otro, _ = crear_rifador(db, "Otra S.A.S.")
    ajena = crear_rifa(db, otro)
    r = cliente.post(
        "/rifador/soporte", json={"tipo": "rifa", "descripcion": "x" * 25, "rifa_codigo": ajena.codigo}, headers=h
    )
    assert r.status_code == 404


# ---- A9 · el equipo atiende el caso ---------------------------------------------------------------------


def test_recorrido_del_caso_en_a9_y_lo_que_ve_el_usuario(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, h = comprador(db)
    _, hop = equipo(db, "operaciones")
    numero = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h).json()["numero"]
    codigo = db.scalar(select(SopCaso.codigo))
    cola = cliente.get("/admin/casos?pestana=soporte", headers=hop).json()
    assert cola["total"] == 1 and cola["items"][0]["codigo"] == codigo
    assert cliente.get("/admin/casos/resumen", headers=hop).json()["soporte"] == 1

    r = cliente.post(f"/admin/casos/{codigo}/asignacion", json={}, headers=hop)
    assert r.status_code == 200 and r.json()["estado"] == "en_tramite"
    assert r.json()["responsable"]["nombre"] == "Andrea Gómez"
    assert cliente.get("/admin/casos?pestana=soporte&mios=true", headers=hop).json()["total"] == 1

    # Nota interna: el usuario no la ve.
    cliente.post(
        f"/admin/casos/{codigo}/mensajes",
        json={"texto": "Revisar el corte de la pasarela", "interno": True},
        headers=hop,
    )
    r = cliente.post(
        f"/admin/casos/{codigo}/mensajes",
        json={"texto": "¿Nos envías el comprobante del banco?", "esperar_usuario": True},
        headers=hop,
    )
    assert r.json()["estado"] == "esperando_usuario"
    visto = cliente.get(f"/cuenta/reclamos/{numero}", headers=h).json()
    textos = [m["texto"] for m in visto["mensajes"]]
    assert "Revisar el corte de la pasarela" not in textos
    assert visto["mensajes"][-1]["autor"] == "Equipo de soporte de Clover"
    assert visto["estado_texto"] == "Esperando tu respuesta"

    # El usuario responde: vuelve a «en trámite».
    r = cliente.post(f"/cuenta/reclamos/{numero}/mensajes", json={"texto": "Adjunto el comprobante."}, headers=h)
    assert r.status_code == 201 and r.json()["estado"] == "en_tramite"

    # Escalar con motivo.
    r = cliente.post(
        f"/admin/casos/{codigo}/escalamiento",
        json={"area": "finanzas", "motivo_codigo": "requiere_finanzas", "motivo_detalle": "Hay que devolver el dinero"},
        headers=hop,
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado_texto"] == "Esperando a Finanzas"

    # Resolver con acción exige respuesta.
    r = cliente.post(f"/admin/casos/{codigo}/resolucion", json={"resultado": "accion_tomada"}, headers=hop)
    assert r.status_code == 422 and codigo_error(r) == "RESPUESTA_REQUERIDA"
    respuesta = "Hola. Ya emitimos tu boleto N.º 0093; lo ves en Boletos. Gracias por avisarnos."
    r = cliente.post(
        f"/admin/casos/{codigo}/resolucion",
        json={"resultado": "accion_tomada", "accion": "emitir_boleto", "respuesta": respuesta},
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "resuelto"
    visto = cliente.get(f"/cuenta/reclamos/{numero}", headers=h).json()
    assert visto["estado"] == "resuelto" and visto["respuesta_final"] == respuesta
    acciones = [h["accion"] for h in r.json()["historial"]]
    assert "Tomó el caso" in acciones and "Resolvió el caso" in acciones and "Abrió el caso" in acciones
    assert eventos_bitacora(db, "caso.resuelto")
    # Cerrado: ni el usuario ni el equipo pueden seguir escribiendo.
    r = cliente.post(f"/cuenta/reclamos/{numero}/mensajes", json={"texto": "¿Y ahora?"}, headers=h)
    assert r.status_code == 409 and codigo_error(r) == "CASO_CERRADO"
    assert cliente.get("/admin/casos?pestana=soporte&segmento=cerrados", headers=hop).json()["total"] == 1
    assert u is not None


def test_cerrar_sin_accion_pide_motivo_de_la_lista(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = comprador(db)
    _, hop = equipo(db, "operaciones")
    cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h)
    codigo = db.scalar(select(SopCaso.codigo))
    r = cliente.post(f"/admin/casos/{codigo}/resolucion", json={"resultado": "sin_accion"}, headers=hop)
    assert r.status_code == 422 and codigo_error(r) == "MOTIVO_REQUERIDO"
    r = cliente.post(
        f"/admin/casos/{codigo}/resolucion",
        json={"resultado": "sin_accion", "motivo_codigo": "otro", "motivo_detalle": "corto"},
        headers=hop,
    )
    assert r.status_code == 422  # «otro» pide 20 caracteres
    r = cliente.post(
        f"/admin/casos/{codigo}/resolucion",
        json={"resultado": "sin_accion", "motivo_codigo": "duplicado", "motivo_detalle": "Es el mismo de CS-000001"},
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "cerrado_sin_accion"
    ev = eventos_bitacora(db, "caso.cerrado_sin_accion")[0]
    assert ev.datos["motivo_codigo"] == "duplicado"


def test_el_usuario_cierra_su_reclamo(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = comprador(db)
    numero = cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h).json()["numero"]
    r = cliente.post(f"/cuenta/reclamos/{numero}/cierre", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "retirado" and r.json()["abierto"] is False
    r = cliente.post(f"/cuenta/reclamos/{numero}/cierre", headers=h)
    assert r.status_code == 409


def test_permisos_de_a9_por_rol(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, h = comprador(db)
    cliente.post("/cuenta/reclamos", json=RECLAMO, headers=h)
    codigo = db.scalar(select(SopCaso.codigo))
    _, hfin = equipo(db, "finanzas", "Camila", "Ríos")
    _, hmod = equipo(db, "moderacion", "Santiago", "Mejía")
    _, hcum = equipo(db, "cumplimiento", "Valentina", "Ortiz")
    # Finanzas y moderación ven, pero no resuelven.
    assert cliente.get(f"/admin/casos/{codigo}", headers=hfin).status_code == 200
    r = cliente.post(f"/admin/casos/{codigo}/asignacion", json={}, headers=hmod)
    assert r.status_code == 403 and codigo_error(r) == "SIN_PERMISO"
    # Cumplimiento sí resuelve.
    assert cliente.post(f"/admin/casos/{codigo}/asignacion", json={}, headers=hcum).status_code == 200
    # Reasignar a alguien sin permiso de resolver: 422.
    r = cliente.post(f"/admin/casos/{codigo}/asignacion", json={"responsable": "US-0"}, headers=hcum)
    assert r.status_code == 404
    # Un comprador no entra al panel.
    assert cliente.get("/admin/casos", headers=h).status_code == 403


def test_caso_abierto_desde_el_panel(cliente, db) -> None:  # type: ignore[no-untyped-def]
    u, _ = comprador(db)
    _, hop = equipo(db, "operaciones")
    r = cliente.post(
        "/admin/casos",
        json={
            "tipo": "pago",
            "descripcion": "Pago aprobado por la pasarela sin boleto emitido.",
            "usuario_codigo": u.codigo,
            "motivo_codigo": "pago_sin_boleto",
            "motivo_detalle": "Corte del 04/12",
        },
        headers=hop,
    )
    assert r.status_code == 201, r.text
    assert r.json()["perfil"] == "panel" and r.json()["estado"] == "en_tramite"
    assert r.json()["numero_publico"] == r.json()["codigo"]
    assert r.json()["usuario"]["codigo"] == u.codigo
    # El documento del usuario sale enmascarado: nunca el número completo.
    assert r.json()["usuario"]["documento"].startswith("terminada en ")
    assert u.numero_documento not in r.text


# ---- Reclamos resueltos en el perfil del rifador -------------------------------------------------------


def test_reclamos_resueltos_en_el_perfil(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Cuentan los de quien compró que dependen de quien rifa: ni pagos, ni su propio soporte, ni los retirados."""
    persona, _ = comprador(db)
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)

    def perfiles() -> list:  # type: ignore[type-arg]
        propio = cliente.get("/rifador/perfil-publico", headers=cabeceras(token))
        publico = cliente.get(f"/rifadores/{rifador.codigo}/perfil")
        assert propio.status_code == publico.status_code == 200, (propio.text, publico.text)
        return [propio.json()["reclamos_resueltos"], publico.json()["reclamos_resueltos"]]

    assert perfiles() == [None, None]
    ahora = reloj.ahora()
    casos = [
        ("comprador", "entrega", "resuelto"),
        ("comprador", "rifa", "cerrado_sin_accion"),
        ("comprador", "sorteo", "abierto"),
        ("comprador", "rifa", "retirado"),
        ("comprador", "pago", "abierto"),
        ("rifador", "rifa", "abierto"),
    ]
    for i, (perfil, tipo, estado) in enumerate(casos):
        db.add(
            SopCaso(
                numero_publico=f"REC-PRUEBA-{i}",
                perfil=perfil,
                tipo=tipo,
                asunto="Asunto",
                descripcion="Descripción",
                usuario_id=persona.id,
                rifa_id=rifa.id,
                canal="app",
                estado=estado,
                recibido_en=ahora,
                vence_en=ahora,
                respuesta_antes_de=ahora,
                actualizado_en=ahora,
            )
        )
    db.commit()
    assert perfiles() == [{"cuantos": 2, "total": 3, "texto": "2 de 3 resueltos"}] * 2
