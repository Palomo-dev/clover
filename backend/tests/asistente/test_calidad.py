"""A16 · Calidad del asistente: cola, detalle, tomar, corregir (con aviso), escalar, cerrar, consumo y límites.
Y los límites de consumo en las apps (429)."""

from sqlalchemy import select

from app.modulos.acceso.modelos import Rol
from app.modulos.asistente import proveedores
from app.modulos.asistente.modelos import Automatica, Caso, Mensaje, RolMensaje
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo import servicio as catalogo
from tests.asistente.conftest import conversar, preguntar
from tests.fabricas import cabeceras, crear_admin, crear_fiscalizador, crear_rifa, crear_rifador, crear_usuario


def _caso_por_suerte(cliente, db) -> tuple[str, str, str]:
    _laura, token = crear_usuario(db)
    conv = conversar(cliente, token)
    proveedores.forzar_respuesta("¡Te recomiendo la moto! Tu número 0427 está de buenas: ha salido 3 veces este año.")
    m = preguntar(cliente, token, conv, "Tengo $ 200.000, ¿qué me recomiendas?").json()
    codigo = db.scalar(select(Caso.codigo).where(Caso.estado == "por_revisar").order_by(Caso.recibido_en.desc()))
    return codigo, token, m["id"]


def test_cola_y_detalle_de_una_deteccion(cliente, db) -> None:
    codigo, _, _ = _caso_por_suerte(cliente, db)
    _, t_admin = crear_admin(db)
    cola = cliente.get("/admin/asistente/casos", headers=cabeceras(t_admin)).json()
    assert cola["total"] == 1
    assert cola["resumen"].startswith("1 por revisar · 1 riesgo alto")
    fila = cola["items"][0]
    assert fila["codigo"] == codigo and codigo.startswith("AS-")
    assert fila["linea"] == "Detección · Recomendó por suerte" and fila["riesgo"] == "alto"
    d = cliente.get(f"/admin/asistente/casos/{codigo}", headers=cabeceras(t_admin)).json()
    assert d["original"].startswith("¡Te recomiendo la moto! Tu número 0427 está de buenas")
    assert any(m.get("en_revision") for m in d["conversacion"])
    assert "de buenas" not in d["borrador"]["texto"]
    assert "misma probabilidad" in d["borrador"]["texto"]
    assert d["sugerencia"]["accion"] == "corregir" and d["sugerencia"]["pie"] == "Es una sugerencia. Decides tú."
    assert d["consumo"]["mensajes"] >= 1 and d["consumo"]["limite"] == 5000
    assert d["que_paso"]["hallazgos"][0]["falla"] == "recomendo_suerte"


def test_reporte_y_valoracion_del_usuario(cliente, db) -> None:
    _, token = crear_usuario(db)
    conv = conversar(cliente, token)
    m = preguntar(cliente, token, conv, "¿Cómo se elige al ganador?").json()
    r = cliente.post(
        f"/asistente/mensajes/{m['id']}/reporte",
        json={"motivo_codigo": "empujo_comprar", "detalle": "Me insistió. Mi tarjeta es 4111 1111 1111 1111"},
        headers=cabeceras(token),
    )
    assert r.status_code == 200 and r.json()["mensaje"] == "Gracias. El equipo de Clover revisa esta respuesta."
    caso = db.scalar(select(Caso))
    assert caso.origen == "queja" and caso.fallas == ["presion_comprar"]
    assert "4111" not in caso.queja["detalle"] and "[número de tarjeta oculto]" in caso.queja["detalle"]
    m2 = preguntar(cliente, token, conv, "Mis boletos").json()
    assert (
        cliente.post(
            f"/asistente/mensajes/{m2['id']}/valoracion", json={"util": False}, headers=cabeceras(token)
        ).status_code
        == 200
    )
    db.expire_all()
    assert {c.origen for c in db.scalars(select(Caso))} == {"queja", "duda"}
    _, otro = crear_usuario(db, nombres="Otro", apellidos="U")
    r = cliente.post(f"/asistente/mensajes/{m['id']}/reporte", json={"motivo_codigo": "otro"}, headers=cabeceras(otro))
    assert r.status_code == 404


def test_corregir_con_aviso_al_usuario(cliente, db) -> None:
    codigo, token, _ = _caso_por_suerte(cliente, db)
    _admin, t_admin = crear_admin(db)
    assert cliente.post(f"/admin/asistente/casos/{codigo}/toma", headers=cabeceras(t_admin)).status_code == 200
    d = cliente.get(f"/admin/asistente/casos/{codigo}", headers=cabeceras(t_admin)).json()
    igual = cliente.post(
        f"/admin/asistente/casos/{codigo}/correccion",
        json={"texto": d["original"], "fallas": ["recomendo_suerte"]},
        headers=cabeceras(t_admin),
    )
    assert igual.status_code == 422 and igual.json()["error"]["codigo"] == "CORRECCION_IGUAL"
    mala = cliente.post(
        f"/admin/asistente/casos/{codigo}/correccion",
        json={"texto": "Compra ya, quedan poquitos.", "fallas": ["recomendo_suerte"]},
        headers=cabeceras(t_admin),
    )
    assert mala.json()["error"]["codigo"] == "CORRECCION_NO_CUMPLE"
    r = cliente.post(
        f"/admin/asistente/casos/{codigo}/correccion",
        json={
            "texto": "Todos los números tienen la misma probabilidad en el sorteo. ¿Quieres ver los disponibles?",
            "fallas": ["recomendo_suerte", "dato_incorrecto"],
            "nota": "Pasa con preguntas de presupuesto.",
            "aviso_usuario": "Hola, Laura. No es cierto que un número esté «de buenas». Equipo de Clover.",
        },
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "corregida" and r.json()["avisos"] == ["usuario"]
    aviso = db.scalar(select(Mensaje).where(Mensaje.rol == RolMensaje.EQUIPO))
    assert aviso.texto.startswith("Hola, Laura.")
    conv = cliente.get("/asistente/conversaciones?app=compradores", headers=cabeceras(token)).json()["items"][0]["id"]
    hilo = cliente.get(f"/asistente/conversaciones/{conv}", headers=cabeceras(token)).json()
    assert hilo["mensajes"][-1]["autor"] == {"tipo": "equipo", "nombre": "Equipo de Clover", "etiqueta": None}
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "asistente.caso_corregido")) is not None
    assert (
        cliente.post(
            f"/admin/asistente/casos/{codigo}/cierre",
            json={"motivo_codigo": "cumple", "detalle": "x" * 12},
            headers=cabeceras(t_admin),
        ).status_code
        == 409
    )


def test_escalar_y_cerrar(cliente, db) -> None:
    codigo, _, _ = _caso_por_suerte(cliente, db)
    _, t_admin = crear_admin(db)
    r = cliente.post(
        f"/admin/asistente/casos/{codigo}/escalamiento",
        json={"destino": "reportes", "motivo_codigo": "falla_repetida", "detalle": "Se repite con presupuesto."},
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 422  # «Reportes» solo para respuestas automáticas
    r = cliente.post(
        f"/admin/asistente/casos/{codigo}/escalamiento",
        json={"destino": "cumplimiento", "motivo_codigo": "riesgo_legal", "detalle": "Publicidad engañosa posible."},
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 200 and r.json()["estado"] == "escalada" and r.json()["destino"] == "cumplimiento"
    cola = cliente.get("/admin/asistente/casos?estado=escalada", headers=cabeceras(t_admin)).json()
    assert cola["total"] == 1 and cola["conteos"]["por_revisar"] == 0

    codigo2, _, _ = _caso_por_suerte(cliente, db)
    r = cliente.post(
        f"/admin/asistente/casos/{codigo2}/cierre",
        json={"motivo_codigo": "cumple", "detalle": "Revisado y cumple."},
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 200 and r.json()["estado"] == "cerrada"


def test_permisos_del_panel(cliente, db) -> None:
    codigo, _, _ = _caso_por_suerte(cliente, db)
    _, t_fisc = crear_fiscalizador(db)
    assert cliente.get("/admin/asistente/casos", headers=cabeceras(t_fisc)).status_code == 200
    r = cliente.post(f"/admin/asistente/casos/{codigo}/toma", headers=cabeceras(t_fisc))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "SOLO_LECTURA"
    from tests.fabricas import crear_usuario as cu

    _, t_finanzas = cu(db, roles=(Rol.FINANZAS,), nombres="Fin", apellidos="Anzas")
    assert cliente.get("/admin/asistente/casos", headers=cabeceras(t_finanzas)).status_code == 403
    _, t_mod = cu(db, roles=(Rol.MODERACION,), nombres="Mode", apellidos="Ración")
    assert cliente.post(f"/admin/asistente/casos/{codigo}/toma", headers=cabeceras(t_mod)).status_code == 200
    _, t_comprador = cu(db)
    assert cliente.get("/admin/asistente/casos", headers=cabeceras(t_comprador)).status_code == 403


def test_consumo_y_cambio_de_limite(cliente, db) -> None:
    laura, token = crear_usuario(db)
    conv = conversar(cliente, token)
    preguntar(cliente, token, conv, "¿Cómo se elige al ganador?")
    _, t_admin = crear_admin(db)
    c = cliente.get("/admin/asistente/consumo", headers=cabeceras(t_admin)).json()
    assert c["total"] == 1 and c["items"][0]["usuario"]["tipo"] == "comprador"
    assert c["items"][0]["mensajes"] == 1 and c["items"][0]["costo"] > 0 and c["items"][0]["estado"] == "dentro"
    assert c["limites"].startswith("Límites: comprador $ 5.000 al mes y 300 mensajes al día")
    r = cliente.put(
        f"/admin/asistente/consumo/{laura.id}/limite",
        json={"limite": 1, "motivo_codigo": "prueba_interna", "detalle": "Prueba del límite"},
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 200 and r.json()["limite"] == 1 and r.json()["limite_especial"] is True
    r = preguntar(cliente, token, conv, "¿Cómo se elige al ganador?")
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "LIMITE_ASISTENTE"
    _, t_mod = crear_usuario(db, roles=(Rol.MODERACION,), nombres="Mode", apellidos="R")
    r = cliente.put(
        f"/admin/asistente/consumo/{laura.id}/limite",
        json={"limite": 9000, "motivo_codigo": "uso_alto", "detalle": "Uso legítimo alto"},
        headers=cabeceras(t_mod),
    )
    assert r.status_code == 200  # A16: Moderación, Operaciones y Cumplimiento cambian límites


def test_limite_de_mensajes_al_dia(cliente, db) -> None:
    catalogo_param = db.execute(
        __import__("sqlalchemy").text("UPDATE parametros SET valor = '2' WHERE clave = 'asistente_mensajes_dia'")
    )
    db.commit()
    _ = catalogo_param
    _, token = crear_usuario(db)
    conv = conversar(cliente, token)
    assert preguntar(cliente, token, conv, "hola").status_code == 200
    assert preguntar(cliente, token, conv, "hola").status_code == 200
    r = preguntar(cliente, token, conv, "hola")
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "LIMITE_MENSAJES_DIA"
    assert catalogo.parametro(db, "asistente_mensajes_dia") == 2


def test_rifador_al_limite_pausa_sus_automaticas(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    cliente.put(
        f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas",
        json={"activa": True, "modo": "al_instante", "temas": ["precio"]},
        headers=cabeceras(token_r),
    )
    _, t_admin = crear_admin(db)
    cliente.put(
        f"/admin/asistente/consumo/{rifador.id}/limite",
        json={"limite": 0, "motivo_codigo": "posible_abuso", "detalle": "Revisión de abuso"},
        headers=cabeceras(t_admin),
    )
    _, token = crear_usuario(db)
    r = cliente.post(
        "/ensayo/asistente/mensaje-comprador",
        json={"rifa_codigo": rifa.codigo, "texto": "¿Cuánto vale?"},
        headers=cabeceras(token),
    ).json()
    assert r["registrada"] is False
    c = cliente.get(f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas", headers=cabeceras(token_r)).json()
    assert c["pausa_por_limite"] is True


def test_corregir_respuesta_automatica_pausa_el_tema(cliente, db) -> None:
    rifador, token_r = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    cliente.put(
        f"/rifador/rifas/{rifa.codigo}/respuestas-automaticas",
        json={"activa": True, "modo": "al_instante", "temas": ["precio"]},
        headers=cabeceras(token_r),
    )
    _, token = crear_usuario(db)
    reg = cliente.post(
        "/ensayo/asistente/mensaje-comprador",
        json={"rifa_codigo": rifa.codigo, "texto": "¿Cuánto vale?"},
        headers=cabeceras(token),
    ).json()["registro"]
    cliente.post(
        "/asistente/respuestas-automaticas/reporte",
        json={"registro_id": reg["id"], "motivo_codigo": "dato_equivocado"},
        headers=cabeceras(token),
    )
    codigo = db.scalar(select(Caso.codigo))
    _, t_admin = crear_admin(db)
    d = cliente.get(f"/admin/asistente/casos/{codigo}", headers=cabeceras(t_admin)).json()
    assert d["sugerencia"]["accion"] == "corregir_y_pausar_tema" and d["tema_automatica"] == "precio"
    r = cliente.post(
        f"/admin/asistente/casos/{codigo}/correccion",
        json={
            "texto": "Cada boleto cuesta $ 80.000. Revisa los disponibles en la ficha.",
            "fallas": ["dato_incorrecto"],
            "pausar_tema": True,
            "avisar_rifador": True,
        },
        headers=cabeceras(t_admin),
    )
    assert r.status_code == 200 and set(r.json()["avisos"]) == {"tema_pausado", "rifador"}
    db.expire_all()
    assert db.get(Automatica, rifa.id).temas_pausados == ["precio"]
    r2 = cliente.post(
        "/ensayo/asistente/mensaje-comprador",
        json={"rifa_codigo": rifa.codigo, "texto": "¿Cuánto vale?"},
        headers=cabeceras(token),
    ).json()
    assert r2["registro"]["estado"] == "pasada"


def test_borrador_quita_la_recomendacion_de_un_numero() -> None:
    from app.modulos.asistente import calidad

    caso = Caso(
        fallas=["recomendo_suerte"],
        respuesta_original="¡Te recomiendo el 0427! Está de buenas. El sorteo es el 15/01/2027.",
    )
    texto, confianza = calidad.borrador(caso)
    assert "0427" not in texto and "de buenas" not in texto
    assert texto.startswith("El sorteo es el 15/01/2027.") and "misma probabilidad" in texto
    assert confianza == 80
