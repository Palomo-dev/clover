"""Sanciones (A14, A15): el efecto real de cada una, la expulsión que no rige sin segunda aprobación, apelaciones
y separación de funciones."""

from datetime import timedelta
from typing import Any

from sqlalchemy import select

from app.core import proveedores, reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.social_mensajes.modelos import Intento
from tests.fabricas import ir_a
from tests.social_mensajes.ayudas import abrir, comprador, enviar, equipo, h

DETALLE = "Ofreciste boletos por fuera de Clover y pediste el pago a un teléfono."


def _escena(cliente: Any, db: Any) -> dict[str, Any]:
    laura, t_laura = comprador(db, "laura.r")
    juan, t_juan = comprador(db, "juanca88", "Juan Carlos", "Pineda")
    conv = abrir(cliente, t_juan, usuario_id=str(laura.id))
    malo = enviar(cliente, t_juan, conv["id"], "Consígname a Nequi al 3001234512").json()
    rep = cliente.post(
        "/reportes",
        json={"objeto_tipo": "mensaje", "objeto_id": malo["id"], "motivo_codigo": "pago_por_fuera"},
        headers=h(t_laura),
    ).json()
    andrea, t_andrea = equipo(db, Rol.OPERACIONES, "Andrea", "Gómez")
    santiago, t_santiago = equipo(db, Rol.MODERACION, "Santiago", "Mejía")
    return {
        "laura": laura,
        "t_laura": t_laura,
        "juan": juan,
        "t_juan": t_juan,
        "conv": conv,
        "malo": malo,
        "rep": rep,
        "andrea": andrea,
        "t_andrea": t_andrea,
        "santiago": santiago,
        "t_santiago": t_santiago,
    }


def _sancionar(
    cliente: Any, e: dict[str, Any], tipo: str, dias: int | None = None, token: str | None = None, **k: Any
) -> Any:
    return cliente.post(
        f"/admin/reportes/{e['rep']['codigo']}/sancion",
        json={"tipo": tipo, "dias": dias, "motivo_codigo": "estafa", "detalle_usuario": DETALLE, **k},
        headers=h(token or e["t_andrea"]),
    )


def test_advertencia_no_cambia_lo_que_puede_hacer(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    r = _sancionar(cliente, e, "advertencia", ocultar_mensajes=False)
    assert r.status_code == 200, r.text
    assert r.json()["sancion"]["tipo"] == "advertencia" and r.json()["estado"] == "sancionado"
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "sigo escribiendo").status_code == 201
    assert proveedores.obtener("sanciones").vigente(db, e["juan"].id)["tipo"] == "advertencia"
    mias = cliente.get("/cuenta/sanciones", headers=h(e["t_juan"])).json()
    assert mias["vigente"]["puede_escribir"] is True and mias["items"][0]["puede_apelar"] is True


def test_suspension_impide_escribir_crear_y_entrar_pero_deja_leer(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    r = _sancionar(cliente, e, "suspension", 7)
    assert r.status_code == 200, r.text
    assert r.json()["mensajes_ocultos"] == 1  # «Ocultar los mensajes reportados»
    hasta = r.json()["sancion"]["hasta"]
    # Ya no escribe ni publica, ni crea o entra a grupos.
    r = enviar(cliente, e["t_juan"], e["conv"]["id"], "hola")
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_SUSPENDIDA"
    assert r.json()["error"]["detalles"]["hasta"]
    assert (
        cliente.post("/grupos", json={"nombre": "Mi grupo nuevo"}, headers=h(e["t_juan"])).json()["error"]["codigo"]
        == "CUENTA_SUSPENDIDA"
    )
    otro, _t_otro = comprador(db, "otro")
    assert cliente.post("/conversaciones", json={"usuario_id": str(otro.id)}, headers=h(e["t_juan"])).status_code == 403
    # El intento queda contado para A15.
    assert db.scalar(select(Intento).where(Intento.usuario_id == e["juan"].id, Intento.tipo == "bloqueado_por_sancion"))
    # Sí lee, y la conversación dice por qué no puede escribir.
    det = cliente.get(f"/conversaciones/{e['conv']['id']}", headers=h(e["t_juan"])).json()
    assert det["puede_escribir"] is False and det["razon"] == "suspendido"
    items = cliente.get(f"/conversaciones/{e['conv']['id']}/mensajes", headers=h(e["t_laura"])).json()["items"]
    assert items[-1]["estado"] == "oculto" and items[-1]["texto"] == "Mensaje oculto por moderación."
    # El proveedor del núcleo lo dice (para compras y rifas).
    assert proveedores.obtener("sanciones").vigente(db, e["juan"].id)["tipo"] == "suspension"
    # Al vencer, vuelve a escribir (sin trabajos en segundo plano).
    ir_a(reloj.ahora() + timedelta(days=8))
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "volví").status_code == 201
    assert proveedores.obtener("sanciones").vigente(db, e["juan"].id) is None
    assert hasta


def test_duracion_y_motivo_validados(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    r = _sancionar(cliente, e, "suspension", 10)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DURACION_INVALIDA"
    r = cliente.post(
        f"/admin/reportes/{e['rep']['codigo']}/sancion",
        json={"tipo": "advertencia", "motivo_codigo": "inventado", "detalle_usuario": DETALLE},
        headers=h(e["t_andrea"]),
    )
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "MOTIVO_DESCONOCIDO"


def test_expulsion_no_rige_sin_segunda_aprobacion(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    r = _sancionar(cliente, e, "expulsion")
    assert r.status_code == 200, r.text
    s = r.json()["sancion"]
    assert s["estado"] == "por_aprobar" and s["falta_segunda_aprobacion"] is True
    # Suspensión preventiva: no escribe, pero NO está expulsado: lee y sus mensajes se ven.
    r = enviar(cliente, e["t_juan"], e["conv"]["id"], "hola")
    assert r.status_code == 403 and r.json()["error"]["detalles"]["preventiva"] is True
    assert cliente.get(f"/conversaciones/{e['conv']['id']}/mensajes", headers=h(e["t_juan"])).status_code == 200
    assert proveedores.obtener("sanciones").vigente(db, e["juan"].id)["preventiva"] is True
    # Quien la pidió no da la segunda aprobación.
    r = cliente.post(f"/admin/sanciones/{s['codigo']}/segunda-aprobacion", json={}, headers=h(e["t_andrea"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "MISMA_PERSONA"
    # Finanzas no tiene el permiso.
    _, t_fin = equipo(db, Rol.FINANZAS, "Camila", "Ríos")
    assert (
        cliente.post(f"/admin/sanciones/{s['codigo']}/segunda-aprobacion", json={}, headers=h(t_fin)).status_code == 403
    )
    # En A15 aparece como pendiente, con el bloque de doble aprobación.
    pend = cliente.get("/admin/sanciones?pestana=pendientes", headers=h(e["t_santiago"])).json()
    assert pend["items"][0]["codigo"] == s["codigo"] and pend["items"][0]["estado"] == "aprobacion_1_de_2"
    det = cliente.get(f"/admin/sanciones/{s['codigo']}", headers=h(e["t_andrea"])).json()
    assert det["doble_aprobacion"]["vence_en"]  # hasta cuándo se puede aprobar
    assert (
        det["doble_aprobacion"]["puedes_aprobar"] is False and "primera aprobación" in det["doble_aprobacion"]["razon"]
    )
    assert (
        cliente.get(f"/admin/sanciones/{s['codigo']}", headers=h(e["t_santiago"])).json()["doble_aprobacion"][
            "puedes_aprobar"
        ]
        is True
    )
    # Otra persona confirma: ahora sí rige.
    r = cliente.post(
        f"/admin/sanciones/{s['codigo']}/segunda-aprobacion",
        json={"nota": "Revisé el caso"},
        headers=h(e["t_santiago"]),
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "vigente"
    r = cliente.get(f"/conversaciones/{e['conv']['id']}/mensajes", headers=h(e["t_juan"]))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "CUENTA_EXPULSADA"
    assert cliente.get("/mensajes/bandeja", headers=h(e["t_juan"])).status_code == 403
    # Sus mensajes quedan ocultos para todos.
    items = cliente.get(f"/conversaciones/{e['conv']['id']}/mensajes", headers=h(e["t_laura"])).json()["items"]
    assert all(i["estado"] == "oculto" for i in items if i["autor"]["id"] == str(e["juan"].id))
    # Puede ver su sanción y apelarla.
    mias = cliente.get("/cuenta/sanciones", headers=h(e["t_juan"])).json()
    assert mias["vigente"]["tipo"] == "expulsion" and mias["items"][0]["puede_apelar"] is True


def test_expulsion_rechazada_devuelve_la_cuenta(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "expulsion", ocultar_mensajes=False).json()["sancion"]
    r = cliente.post(
        f"/admin/sanciones/{s['codigo']}/rechazo",
        json={
            "motivo_codigo": "corresponde_suspension",
            "motivo_detalle": "Es la primera falta: basta una suspensión.",
        },
        headers=h(e["t_santiago"]),
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "rechazada"
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "puedo escribir de nuevo").status_code == 201
    assert proveedores.obtener("sanciones").vigente(db, e["juan"].id) is None
    assert cliente.get("/cuenta/sanciones", headers=h(e["t_juan"])).json()["items"] == []


def test_expulsion_pone_sus_grupos_en_revision(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    g = cliente.post(
        "/grupos", json={"nombre": "Cupos baratos", "invitar": [str(e["laura"].id)]}, headers=h(e["t_juan"])
    ).json()
    cliente.post(f"/grupos/{g['id']}/union", json={}, headers=h(e["t_laura"]))
    s = _sancionar(cliente, e, "expulsion").json()["sancion"]
    cliente.post(f"/admin/sanciones/{s['codigo']}/segunda-aprobacion", json={}, headers=h(e["t_santiago"]))
    det = cliente.get(f"/conversaciones/{g['id']}", headers=h(e["t_laura"])).json()
    assert det["estado"] == "en_revision" and det["razon"] == "grupo_en_revision"
    r = enviar(cliente, e["t_laura"], g["id"], "hola")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "GRUPO_EN_REVISION"
    cola = cliente.get("/admin/reportes?tipo=grupo", headers=h(e["t_andrea"])).json()
    assert cola["total"] == 1 and cola["items"][0]["objeto_id"] == g["id"]


def test_apelacion_unica_en_plazo_y_separacion_de_funciones(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "suspension", 30).json()["sancion"]
    texto = "No estaba vendiendo nada, solo quería coordinar con amigos. Ya entendí la regla."
    r = cliente.post(f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": "corto"}, headers=h(e["t_juan"]))
    assert r.status_code == 422
    r = cliente.post(f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": texto}, headers=h(e["t_juan"]))
    assert r.status_code == 201, r.text
    ap = r.json()["codigo"]
    r = cliente.post(f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": texto}, headers=h(e["t_juan"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "YA_APELASTE"
    # Nadie apela la sanción de otro.
    assert (
        cliente.post(
            f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": texto}, headers=h(e["t_laura"])
        ).status_code
        == 404
    )
    # Quien la puso no resuelve su apelación.
    cuerpo = {"motivo_codigo": "reincidencia", "respuesta": "Revisamos tu apelación y se mantiene."}
    r = cliente.post(f"/admin/apelaciones/{ap}/confirmacion", json=cuerpo, headers=h(e["t_andrea"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    det = cliente.get(f"/admin/sanciones/{ap}", headers=h(e["t_santiago"])).json()
    assert det["apelacion"]["texto"].startswith("No estaba vendiendo") and det["sancion"]["codigo"] == s["codigo"]
    # Otra persona la cambia por una advertencia: deja de estar suspendido.
    r = cliente.post(
        f"/admin/apelaciones/{ap}/cambio",
        json={
            "nueva_sancion": "advertencia",
            "motivo_codigo": "desproporcionada",
            "respuesta": "La cambiamos por una advertencia.",
        },
        headers=h(e["t_santiago"]),
    )
    assert r.status_code == 200, r.text
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "gracias").status_code == 201
    mias = cliente.get("/cuenta/sanciones", headers=h(e["t_juan"])).json()
    assert mias["vigente"]["tipo"] == "advertencia"


def test_plazo_para_apelar(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "suspension", 90).json()["sancion"]
    ir_a(reloj.ahora() + timedelta(days=16))
    r = cliente.post(
        f"/cuenta/sanciones/{s['codigo']}/apelacion",
        json={"texto": "Quiero apelar esta sanción, por favor."},
        headers=h(e["t_juan"]),
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PLAZO_APELACION_VENCIDO"


def test_levantar_suspension_y_levantar_expulsion_con_doble_aprobacion(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "suspension", 30).json()["sancion"]
    cuerpo = {"motivo_codigo": "error_moderacion", "respuesta": "Fue un error nuestro. Ya puedes escribir."}
    r = cliente.post(f"/admin/sanciones/{s['codigo']}/levantamiento", json=cuerpo, headers=h(e["t_andrea"]))
    assert r.status_code == 409  # quien la puso no la levanta
    r = cliente.post(f"/admin/sanciones/{s['codigo']}/levantamiento", json=cuerpo, headers=h(e["t_santiago"]))
    assert r.status_code == 200 and r.json()["estado"] == "levantada"
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "libre").status_code == 201
    # Expulsión: se levanta solo con doble aprobación, y quien decidió no participa.
    laura2, t_cumpl = equipo(db, Rol.CUMPLIMIENTO, "Valentina", "Ortiz")
    _, t_daniel = equipo(db, Rol.SUPERADMINISTRADOR, "Daniel", "Cárdenas")
    rep2 = cliente.post(
        "/reportes",
        json={"objeto_tipo": "perfil", "objeto_id": e["juan"].codigo, "motivo_codigo": "suplantacion"},
        headers=h(e["t_laura"]),
    ).json()
    ex = cliente.post(
        f"/admin/reportes/{rep2['codigo']}/sancion",
        json={
            "tipo": "expulsion",
            "motivo_codigo": "suplantacion",
            "detalle_usuario": "Te hiciste pasar por otra persona.",
        },
        headers=h(e["t_andrea"]),
    ).json()["sancion"]
    cliente.post(f"/admin/sanciones/{ex['codigo']}/segunda-aprobacion", json={}, headers=h(e["t_santiago"]))
    cuerpo = {"motivo_codigo": "identidad_aclarada", "respuesta": "Confirmamos tu identidad. Recuperas tu cuenta."}
    r = cliente.post(f"/admin/sanciones/{ex['codigo']}/levantamiento", json=cuerpo, headers=h(t_cumpl))
    assert r.status_code == 200 and r.json()["falta_segunda_aprobacion"] is True
    assert cliente.get("/mensajes/bandeja", headers=h(e["t_juan"])).status_code == 403  # sigue expulsado
    # Santiago dio la segunda aprobación de la expulsión: no aprueba su levantamiento.
    r = cliente.post(f"/admin/sanciones/{ex['codigo']}/segunda-aprobacion", json={}, headers=h(e["t_santiago"]))
    assert r.status_code == 409
    r = cliente.post(f"/admin/sanciones/{ex['codigo']}/segunda-aprobacion", json={}, headers=h(t_daniel))
    assert r.status_code == 200, r.text and r.json()["estado"] == "levantada"
    assert cliente.get("/mensajes/bandeja", headers=h(e["t_juan"])).status_code == 200
    assert laura2


def test_pestanas_de_a15(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    s = _sancionar(cliente, e, "suspension", 7).json()["sancion"]
    susp = cliente.get("/admin/sanciones?pestana=suspendidos", headers=h(e["t_santiago"])).json()
    assert [f["codigo"] for f in susp["items"]] == [s["codigo"]] and susp["resumen"]["suspendidos"] == 1
    assert cliente.get("/admin/sanciones?pestana=inventada", headers=h(e["t_santiago"])).status_code == 422


def test_nadie_decide_sobre_su_propia_sancion(cliente: Any, db: Any) -> None:
    """Alguien del equipo que también usa la app no levanta, apela ni aprueba lo suyo."""
    e = _escena(cliente, db)
    # Santiago (moderación) chatea con Laura y lo reportan; Andrea lo suspende.
    conv = abrir(cliente, e["t_santiago"], usuario_id=str(e["laura"].id))
    malo = enviar(cliente, e["t_santiago"], conv["id"], "escríbeme al 3001234567").json()
    rep = cliente.post(
        "/reportes",
        json={"objeto_tipo": "mensaje", "objeto_id": malo["id"], "motivo_codigo": "datos_contacto"},
        headers=h(e["t_laura"]),
    ).json()
    # Él no puede decidir su propio reporte.
    r = cliente.post(
        f"/admin/reportes/{rep['codigo']}/descarte",
        json={"motivo_codigo": "no_incumple", "motivo_detalle": "No hay ninguna falta aquí."},
        headers=h(e["t_santiago"]),
    )
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "DECISION_PROPIA"
    s = cliente.post(
        f"/admin/reportes/{rep['codigo']}/sancion",
        json={"tipo": "suspension", "dias": 7, "motivo_codigo": "datos_contacto", "detalle_usuario": DETALLE},
        headers=h(e["t_andrea"]),
    ).json()["sancion"]
    cuerpo = {"motivo_codigo": "error_moderacion", "respuesta": "Me la levanto yo mismo, por favor."}
    r = cliente.post(f"/admin/sanciones/{s['codigo']}/levantamiento", json=cuerpo, headers=h(e["t_santiago"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"
    texto = "No estaba haciendo nada malo, solo compartí mi número una vez."
    ap = cliente.post(f"/cuenta/sanciones/{s['codigo']}/apelacion", json={"texto": texto}, headers=h(e["t_santiago"]))
    assert ap.status_code == 201
    r = cliente.post(f"/admin/apelaciones/{ap.json()['codigo']}/levantamiento", json=cuerpo, headers=h(e["t_santiago"]))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SEPARACION_DE_FUNCIONES"


def test_un_reporte_no_se_sanciona_dos_veces(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    assert _sancionar(cliente, e, "expulsion").status_code == 200
    r = _sancionar(cliente, e, "suspension", 7, token=e["t_santiago"])
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "REPORTE_RESUELTO"


def test_la_suspension_preventiva_tiene_tope(cliente: Any, db: Any) -> None:
    e = _escena(cliente, db)
    assert _sancionar(cliente, e, "expulsion", ocultar_mensajes=False).status_code == 200
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "hola").status_code == 403
    ir_a(reloj.ahora() + timedelta(hours=73))  # nadie dio la segunda aprobación en 72 h
    assert enviar(cliente, e["t_juan"], e["conv"]["id"], "hola de nuevo").status_code == 201
