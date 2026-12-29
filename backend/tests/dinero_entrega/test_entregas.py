"""Entrega del premio: verificación del ganador (sus tres salidas y en persona), coordinación, acta, corrección,
plazo vencido, pausa y permisos (C12–C14, R16, A8)."""

from datetime import timedelta

from sqlalchemy import select

from app.core import proveedores, reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.dinero_entrega import entregas
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import Entrega, VerificacionGanador
from tests.dinero_entrega import ayudas as a
from tests.fabricas import crear_usuario


def _listo(cliente, db, **k):
    esc = a.escenario(cliente, db, vendidos_extra=k.pop("vendidos_extra", 10))
    a.sortear(cliente, db, esc)
    return esc, a.boleto_ganador(cliente, esc)


def test_aviso_al_ganador_con_sus_tres_pasos(cliente, db):
    esc, _ = _listo(cliente, db)
    buzon = cliente.get("/ensayo/buzon", params={"destino": esc.laura.u.correo, "canal": "correo"}, headers=esc.laura.h)
    assert buzon.status_code == 200, buzon.text
    avisos = [m for m in buzon.json() if "Ganaste" in m["asunto"]]
    assert len(avisos) == 1
    cuerpo = avisos[0]["cuerpo"]
    assert (
        "1. Verifica tu identidad" in cuerpo
        and "3. Firma la declaración jurada" in cuerpo
        and "no tiene costo" in cuerpo
    )


def test_verificacion_rechazada_y_reintento(cliente, db):
    esc, boleto = _listo(cliente, db)
    r = a.verificar(cliente, esc, boleto, "rechazada", motivo_codigo="respaldo_borroso")
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["variante"] == "rechazado" and p["pasos"]["identidad"] == "rechazado"
    assert p["verificacion"]["rechazo"]["foto_a_repetir"] == "cedula_reverso"
    assert "borrosa" in p["verificacion"]["rechazo"]["motivo"]
    # Segundo rechazo: «una persona del equipo de Clover te escribe».
    r = a.verificar(cliente, esc, boleto, "no_coincide")
    assert r.json()["verificacion"]["rechazo"]["motivo_codigo"] == "cedula_no_coincide"
    assert r.json()["verificacion"]["rechazo"]["contacto_persona"] is True
    r = a.verificar(cliente, esc, boleto, "aprobada")
    assert r.json()["pasos"]["identidad"] == "hecho"
    # Ya verificada: no se envía de nuevo.
    r = a.verificar(cliente, esc, boleto, "aprobada")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "VERIFICACION_NO_DISPONIBLE"
    # Nunca se guardan imágenes, solo referencias; y la API no las devuelve.
    filas = db.scalars(select(VerificacionGanador)).all()
    assert len(filas) == 3 and all(f.selfie_ref == "selfie.jpg" for f in filas)
    assert "selfie.jpg" not in cliente.get(f"/premios/{boleto}", headers=esc.laura.h).text


def test_tras_un_rechazo_basta_con_la_foto_que_fallo(cliente, db):
    esc, boleto = _listo(cliente, db)
    # La primera vez hacen falta las tres.
    r = a.verificar(cliente, esc, boleto, selfie_ref=None)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["faltan"] == ["selfie"]
    r = a.verificar(cliente, esc, boleto, "rechazada", motivo_codigo="respaldo_borroso")
    assert r.json()["verificacion"]["rechazo"]["fotos_a_repetir"] == ["cedula_reverso"]
    # Sin la que falló no se puede; con ella, las demás salen del envío anterior.
    solo = {"cedula_frente_ref": None, "selfie_ref": None}
    r = a.verificar(cliente, esc, boleto, **solo, cedula_reverso_ref=None)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["faltan"] == ["respaldo de la cédula"]
    r = a.verificar(cliente, esc, boleto, **solo, cedula_reverso_ref="reverso-2.jpg")
    assert r.status_code == 200 and r.json()["pasos"]["identidad"] == "hecho"
    ultima = db.scalars(select(VerificacionGanador).order_by(VerificacionGanador.intento.desc())).first()
    assert (ultima.cedula_frente_ref, ultima.cedula_reverso_ref, ultima.selfie_ref) == (
        "frente.jpg",
        "reverso-2.jpg",
        "selfie.jpg",
    )


def test_si_la_cedula_no_coincide_se_repiten_sus_dos_lados(cliente, db):
    esc, boleto = _listo(cliente, db)
    r = a.verificar(cliente, esc, boleto, "no_coincide")
    assert r.json()["verificacion"]["rechazo"]["fotos_a_repetir"] == ["cedula_frente", "cedula_reverso"]


def test_revision_manual_la_decide_el_panel(cliente, db):
    esc, boleto = _listo(cliente, db)
    r = a.verificar(cliente, esc, boleto, "en_revision")
    assert r.json()["pasos"]["identidad"] == "en_revision" and r.json()["variante"] == "revision"
    det = cliente.get(f"/admin/entregas/{esc.rifa.codigo}", headers=esc.eq.andrea.h).json()
    assert det["acciones"]["decidir_verificacion"] is True
    # Finanzas no decide perfiles.
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/verificacion/decision",
        headers=esc.eq.camila.h,
        json={"decision": "aprobar"},
    )
    assert r.status_code == 403
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/verificacion/decision",
        headers=esc.eq.andrea.h,
        json={"decision": "rechazar", "motivo_codigo": "selfie_no_coincide"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["ganador_datos"]["verificacion"]["resultado"] == "rechazada"
    a.verificar(cliente, esc, boleto, "en_revision")
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/verificacion/decision",
        headers=esc.eq.andrea.h,
        json={"decision": "aprobar"},
    )
    assert r.status_code == 200
    assert r.json()["ganador_datos"]["verificado"]["modalidad"] == "manual"
    assert cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()["pasos"]["identidad"] == "hecho"


def test_sin_biometria_se_verifica_en_persona(cliente, db):
    esc, boleto = _listo(cliente, db)
    r = cliente.post(f"/premios/{boleto}/verificacion", headers=esc.laura.h, json={"biometria_autorizada": False})
    assert r.status_code == 200, r.text
    assert r.json()["verificacion"]["modalidad"] == "en_persona"
    assert a.proponer(cliente, esc).status_code == 200
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    a.ir_a(reloj.ahora() + timedelta(days=2))
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.con_codigo(cliente, esc)
    )
    assert r.status_code == 422 and "cédula original" in " ".join(r.json()["error"]["detalles"]["faltan"])
    r = cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta",
        headers=esc.rifador.h,
        json=a.con_codigo(cliente, esc, cedula_vista_en_persona=True),
    )
    assert r.status_code == 200, r.text


def test_propuesta_valida_fechas_y_datos(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    r = a.proponer(cliente, esc, dias=-1, lugar="Cali", telefono="123", quien_entrega="")
    assert r.status_code == 422
    campos = {c["campo"]: c["mensaje"] for c in r.json()["error"]["detalles"]["campos"]}
    assert campos["fecha"] == "Elige una fecha a partir de hoy."
    assert campos["lugar"] == "Escribe la dirección completa, con ciudad."
    assert campos["telefono"] == "Escribe un teléfono de 10 cifras."
    assert campos["quien_entrega"] == "Escribe quién va a entregar el premio."
    r = a.proponer(cliente, esc, dias=40)
    assert r.status_code == 422
    assert r.json()["error"]["detalles"]["campos"][0]["mensaje"].startswith("La fecha debe ser antes del")
    assert a.proponer(cliente, esc).status_code == 200
    # Contrapropuesta: solo franjas fijas y desde mañana.
    hoy = reloj.hoy_bogota().isoformat()
    r = cliente.post(
        f"/premios/{boleto}/entrega/contrapropuesta", headers=esc.laura.h, json={"fecha": hoy, "franja": "09:00-12:00"}
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FECHA_INVALIDA"
    manana = (reloj.hoy_bogota() + timedelta(days=1)).isoformat()
    r = cliente.post(
        f"/premios/{boleto}/entrega/contrapropuesta",
        headers=esc.laura.h,
        json={"fecha": manana, "franja": "07:00-08:00"},
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FRANJA_INVALIDA"


def test_acta_incompleta_lista_lo_que_falta(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    r = cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json={})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ACTA_INCOMPLETA"
    faltan = r.json()["error"]["detalles"]["faltan"]
    assert "Agrega la foto del premio entregado." in faltan
    assert "Agrega la tarjeta de propiedad o el trámite de matrícula." in faltan  # el premio es una moto
    assert "Falta la firma de quien entrega." in faltan and "Falta la firma de quien recibe." in faltan
    assert "Marca la casilla de la declaración jurada." in faltan
    assert "Escribe el código de verificación que te da el ganador." in faltan  # A-18
    assert r.json()["error"]["mensaje"] == "Te faltan 6 datos para registrar la entrega."


def test_correccion_del_acta_y_cierre_sin_declaracion(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    boleto = a.boleto_ganador(cliente, esc)
    a.verificar(cliente, esc, boleto)
    a.proponer(cliente, esc, dias=0)
    cliente.post(f"/premios/{boleto}/entrega/aceptacion", headers=esc.laura.h, json={})
    assert (
        cliente.post(
            f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.con_codigo(cliente, esc)
        ).status_code
        == 200
    )
    cola = cliente.get("/admin/entregas", headers=esc.eq.andrea.h).json()
    assert cola["items"][0]["estado"] == "falta_declaracion"
    r = cliente.post(f"/admin/entregas/{esc.rifa.codigo}/cierre", headers=esc.eq.andrea.h, json={"revisado": True})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "FALTA_DECLARACION"
    # El rifador sube la declaración firmada en papel; el panel pide corrección del acta.
    assert (
        cliente.put(
            f"/rifador/rifas/{esc.rifa.codigo}/entrega/declaracion-ganador",
            headers=esc.rifador.h,
            json={"archivo_ref": "declaracion-papel.pdf"},
        ).status_code
        == 200
    )
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/correccion",
        headers=esc.eq.andrea.h,
        json={"motivo_codigo": "foto_sin_serial", "motivo_detalle": "La foto no deja ver el serial del motor"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "correccion_pedida" and "fecha límite no cambia" in r.json()["mensaje"]
    vista = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert vista["subestado"] == "con_observaciones" and vista["puede_registrar_acta"] is True
    assert vista["correccion"]["motivo"] == "La foto no muestra el premio o su serial"
    # La segunda acta (corrección) no vuelve a pedir el código: ya se validó al entregar.
    assert (
        cliente.post(f"/rifador/rifas/{esc.rifa.codigo}/entrega/acta", headers=esc.rifador.h, json=a.ACTA).status_code
        == 200
    )
    assert len(db.scalars(select(entregas.Acta)).all()) == 2
    assert a.cerrar_entrega(cliente, esc)["estado"] == "cerrada"
    # En el perfil público del rifador: cuándo y en qué ciudad. Nunca la dirección ni quién ganó.
    codigo = cliente.get("/rifas/" + esc.rifa.codigo).json()["rifador"]["id"]
    r = cliente.get(f"/rifadores/{codigo}/entregas")
    assert r.status_code == 200, r.text
    entrega = r.json()["items"][0]
    assert entrega["ciudad"] == "Cali" and entrega["entregada_en"] and entrega["entregas"][0]["ciudad"] == "Cali"
    assert "Calle" not in r.text


def test_plazo_vencido_y_caso_de_incumplimiento(cliente, db):
    """El plazo del rifador (`plazo_entrega_dias`) corre desde que el ganador reclama; vencido, A8 la marca."""
    esc, boleto = _listo(cliente, db)
    assert a.verificar(cliente, esc, boleto).status_code == 200
    a.ir_a(reloj.ahora() + timedelta(days=31))
    assert entregas.trabajo_vencer_entregas(db) == 1
    assert entregas.trabajo_vencer_entregas(db) == 0  # idempotente
    p = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert p["variante"] != "vencido" and p["estado_premio"]["codigo"] == "pendiente_por_reclamar"
    cola = cliente.get("/admin/entregas?vencidas=true", headers=esc.eq.andrea.h).json()
    assert cola["total"] == 1 and cola["items"][0]["estado"] == "vencida" and cola["resumen"]["vencidas"] == 1
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/incumplimiento",
        headers=esc.eq.andrea.h,
        json={"motivo_codigo": "entrega_vencida", "motivo_detalle": "El rifador no subió el acta a tiempo"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["incumplimiento"]["motivo_codigo"] == "entrega_vencida"


def test_pausa_por_la_interfaz_entregas(cliente, db):
    esc, boleto = _listo(cliente, db)
    impl = proveedores.obtener("entregas")
    assert not proveedores.es_sustituto("entregas")
    assert impl.pausar(db, esc.rifa.codigo, "Corrección del resultado en curso (A6)", esc.eq.daniel.u.id) is True
    db.commit()
    assert impl.estado(db, esc.rifa.codigo) == "identidad_pendiente"
    r = a.verificar(cliente, esc, boleto)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "ENTREGA_PAUSADA"
    r = cliente.post(
        f"/admin/entregas/{esc.rifa.codigo}/reanudacion",
        headers=esc.eq.andrea.h,
        json={"motivo": "Corrección rechazada, sigue igual"},
    )
    assert r.status_code == 200 and r.json()["pausada"] is False
    assert a.verificar(cliente, esc, boleto).status_code == 200


def test_solo_el_titular_ve_su_premio(cliente, db):
    esc, boleto = _listo(cliente, db)
    _, otro = crear_usuario(db, nombres="Pedro", apellidos="Paz")
    r = cliente.get(f"/premios/{boleto}", headers=a.cabeceras(otro))
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "PREMIO_NO_ENCONTRADO"
    otro_rifador = a.Persona(*a.crear_rifador(db))
    r = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=otro_rifador.h)
    assert r.status_code == 404
    # Moderación no ve entregas; finanzas sí las ve pero no las cierra.
    mod = a.Persona(*crear_usuario(db, ("moderacion",), "Mo", "De"))
    assert cliente.get("/admin/entregas", headers=mod.h).status_code == 403
    assert cliente.get("/admin/entregas", headers=esc.eq.camila.h).status_code == 200
    assert (
        cliente.post(
            f"/admin/entregas/{esc.rifa.codigo}/cierre", headers=esc.eq.camila.h, json={"revisado": True}
        ).status_code
        == 403
    )


def test_una_sola_entrega_activa_por_rifa(cliente, db):
    esc, _ = _listo(cliente, db)
    rifa = db.get(a.Rifa, esc.rifa.id)
    for _ in range(3):
        entregas.asegurar_entrega(db, rifa)
    db.commit()
    assert len(db.scalars(select(Entrega)).all()) == 1


def test_correccion_del_resultado_cambia_la_entrega_de_ganador(cliente, db):
    esc, boleto = _listo(cliente, db)  # gana Laura (0427); Carlos tiene del 0000 al 0009
    assert a.verificar(cliente, esc, boleto).status_code == 200
    sid = db.scalar(select(entregas.Sorteo.id).where(entregas.Sorteo.rifa_id == esc.rifa.id))
    fuentes = [
        {
            "fuente": f,
            "nombre_fuente": f"Fuente {f}",
            "numero_premio_mayor": "5005",
            "serie": "117",
            "evidencia_ref": f"fe-de-erratas-{f}.png",
        }
        for f in (1, 2)
    ]
    r = cliente.post(
        f"/admin/sorteos/{sid}/correccion",
        headers=esc.eq.julian.h,
        json={
            "motivo_codigo": "fe_de_erratas",
            "motivo_detalle": "La lotería publicó una fe de erratas.",
            "fuentes": fuentes,
        },
    )
    assert r.status_code in (200, 201), r.text
    r = cliente.post(
        f"/admin/sorteos/{sid}/correccion/aprobacion",
        headers=esc.eq.valentina.h,
        json={"nota": "Revisé la fe de erratas.", "reviso_evidencias": True},
    )
    assert r.status_code == 200, r.text
    db.expire_all()
    activas = db.scalars(select(Entrega).where(Entrega.estado != "anulada")).all()
    assert len(activas) == 1 and activas[0].ganador_id != esc.laura.u.id
    anulada = db.scalar(select(Entrega).where(Entrega.estado == "anulada"))
    assert anulada is not None and anulada.ganador_id == esc.laura.u.id
    assert cliente.get("/premios", headers=esc.laura.h).json() == []


def test_identidad_del_ganador_se_purga_a_los_seis_meses(cliente, db):
    esc = a.escenario(cliente, db, vendidos_extra=10)
    a.sortear(cliente, db, esc)
    a.hasta_acta(cliente, db, esc)
    a.cerrar_entrega(cliente, esc)
    assert entregas.trabajo_purgar_identidad(db) == 0  # todavía no
    a.ir_a(reloj.ahora() + timedelta(days=181))
    assert entregas.trabajo_purgar_identidad(db) == 1
    db.expire_all()
    v = db.scalar(select(VerificacionGanador))
    assert v.selfie_ref is None and v.cedula_frente_ref is None and v.referencia_proveedor is None
    assert v.datos_purgados_en is not None and v.resultado == "aprobada"
    assert entregas.trabajo_purgar_identidad(db) == 0


def _contrapropuesta(cliente, esc, boleto, dias=3, **extra):
    fecha = (reloj.hoy_bogota() + timedelta(days=dias)).isoformat()
    return cliente.post(
        f"/premios/{boleto}/entrega/contrapropuesta",
        headers=esc.laura.h,
        json={"fecha": fecha, "franja": "09:00-12:00", **extra},
    )


def test_con_un_solo_error_la_propuesta_dice_cual(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    r = a.proponer(cliente, esc, fecha="2099-01-01")
    assert r.status_code == 422 and r.json()["error"]["mensaje"].startswith("La fecha debe ser antes del ")
    r = a.proponer(cliente, esc, fecha="2099-01-01", telefono="300")
    assert r.json()["error"]["mensaje"] == "Revisa 2 datos para enviar la propuesta."


def _aceptar_rifador(cliente, esc, **datos):
    return cliente.post(
        f"/rifador/rifas/{esc.rifa.codigo}/entrega/aceptacion", headers=esc.rifador.h, json=datos or None
    )


def test_quien_gana_propone_la_fecha_primero_y_el_rifador_acepta(cliente, db):
    esc, boleto = _listo(cliente, db)
    # Sin identidad verificada todavía no.
    r = _contrapropuesta(cliente, esc, boleto)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "COORDINACION_NO_DISPONIBLE"
    a.verificar(cliente, esc, boleto)
    assert cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()["puede_proponer"] is True
    r = _contrapropuesta(cliente, esc, boleto, direccion="Carrera 1 # 2-3, Cali")
    assert r.status_code == 200, r.text
    assert r.json()["puede_proponer"] is False
    # Repetirla no manda otra.
    r = _contrapropuesta(cliente, esc, boleto)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PROPUESTA_ENVIADA"
    # El rifador todavía no ha dicho quién entrega: al aceptar lo dice. La dirección ya la dio quien ganó.
    vista = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert vista["faltan_para_aceptar"] == ["quien_entrega", "telefono"]
    r = _aceptar_rifador(cliente, esc)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "PROPUESTA_INVALIDA"
    assert {c["campo"] for c in r.json()["error"]["detalles"]["campos"]} == {"quien_entrega", "telefono"}
    r = _aceptar_rifador(
        cliente, esc, lugar="Calle 10 # 5-20, Cali", quien_entrega="Andrés Gómez", telefono="3001234567"
    )
    assert r.status_code == 200, r.text
    db.expire_all()
    e = db.scalar(select(Entrega))
    assert e.estado == "agendada" and e.propuesta_lugar == "Calle 10 # 5-20, Cali"
    assert e.telefono_entrega == "3001234567" and e.direccion_ganador == "Carrera 1 # 2-3, Cali"
    r = _contrapropuesta(cliente, esc, boleto)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "COORDINACION_NO_DISPONIBLE"


def test_el_rifador_contesta_con_otra_fecha_a_la_de_quien_gana(cliente, db):
    esc, boleto = _listo(cliente, db)
    a.verificar(cliente, esc, boleto)
    assert _contrapropuesta(cliente, esc, boleto).status_code == 200
    assert a.proponer(cliente, esc, dias=5).status_code == 200
    # Quien ganó puede volver a proponer, y ahora el rifador acepta sin repetir sus datos (cuerpo vacío, como antes).
    assert _contrapropuesta(cliente, esc, boleto, dias=6).status_code == 200
    r = _aceptar_rifador(cliente, esc)
    assert r.status_code == 200, r.text
    db.expire_all()
    e = db.scalar(select(Entrega))
    assert e.estado == "agendada" and e.propuesta_fecha == reloj.hoy_bogota() + timedelta(days=6)


def test_cada_plazo_del_premio_tiene_su_nombre(cliente, db):
    esc, boleto = _listo(cliente, db)
    antes = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert antes["vence_reclamo"] == antes["plazo"] and antes["vence_entrega"] is None
    a.verificar(cliente, esc, boleto)
    despues = cliente.get(f"/premios/{boleto}", headers=esc.laura.h).json()
    assert despues["vence_reclamo"] == antes["vence_reclamo"]
    db.expire_all()
    assert despues["vence_entrega"] == iso(db.scalar(select(Entrega)).vence_en)
    assert despues["vence_entrega"] < despues["vence_reclamo"]


def test_el_incumplimiento_abre_un_caso_en_reclamos_una_sola_vez(cliente, db):
    esc, _ = _listo(cliente, db)
    url = f"/admin/entregas/{esc.rifa.codigo}/incumplimiento"
    cuerpo = {"motivo_codigo": "entrega_vencida", "motivo_detalle": "No subió el acta a tiempo."}
    assert cliente.post(url, headers=esc.eq.camila.h, json=cuerpo).status_code == 403
    r = cliente.post(url, headers=esc.eq.andrea.h, json=cuerpo)
    assert r.status_code == 200, r.text
    caso = r.json()["incumplimiento"]["caso"]
    ficha = cliente.get(f"/admin/casos/{caso}", headers=esc.eq.andrea.h)
    assert ficha.status_code == 200, ficha.text
    assert esc.rifa.codigo in ficha.text and "No subió el acta a tiempo." in ficha.text
    antes = cliente.get("/admin/casos?pestana=soporte", headers=esc.eq.andrea.h).json()["total"]
    r = cliente.post(url, headers=esc.eq.andrea.h, json=cuerpo)
    assert r.status_code == 200 and r.json()["incumplimiento"]["caso"] == caso and caso in r.json()["mensaje"]
    assert cliente.get("/admin/casos?pestana=soporte", headers=esc.eq.andrea.h).json()["total"] == antes
    eventos_ = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "entrega.incumplimiento")).all()
    assert len(eventos_) == 1 and eventos_[0].datos["caso"] == caso


def test_escribirle_al_rifador_desde_la_entrega(cliente, db):
    esc, _ = _listo(cliente, db)
    url = f"/admin/entregas/{esc.rifa.codigo}/mensajes"
    texto = "Cuéntanos cuándo entregas el premio."
    for quien in (esc.eq.camila, esc.eq.fiscal, esc.rifador):
        assert cliente.post(url, headers=quien.h, json={"texto": texto}).status_code == 403
    for malo, codigo in (("   ", "MENSAJE_VACIO"), ("x" * 2001, "TEXTO_MUY_LARGO")):
        r = cliente.post(url, headers=esc.eq.andrea.h, json={"texto": malo})
        assert r.status_code == 422 and r.json()["error"]["codigo"] == codigo, r.text
    r = cliente.post(url, headers=esc.eq.andrea.h, json={"texto": f"  {texto} "})
    assert r.status_code == 201, r.text
    assert [m["texto"] for m in r.json()["mensajes"]] == [texto]
    assert any(texto in str(p) for p in (r.json()["mensajes"], r.json().get("historial")))
    r = cliente.post(url, headers=esc.eq.andrea.h, json={"texto": texto})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MENSAJE_REPETIDO"
    vista = cliente.get(f"/rifador/rifas/{esc.rifa.codigo}/entrega", headers=esc.rifador.h).json()
    assert [m["texto"] for m in vista["mensajes_de_clover"]] == [texto]
    assert "Gómez" not in str(vista["mensajes_de_clover"])
    assert texto in cliente.get("/avisos?app=rifadores", headers=esc.rifador.h).text
    assert texto not in cliente.get("/avisos", headers=esc.laura.h).text
