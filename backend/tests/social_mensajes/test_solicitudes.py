"""Solicitudes de mensaje, con el proveedor `relaciones` real: aceptar, rechazar, bloquear y lo que no se revela."""

from typing import Any

import pytest

from tests.social_mensajes.ayudas import abrir, comprador, enviar, escuchar, fijar_parametro, h, subir_foto

pytestmark = pytest.mark.relaciones_reales


def _solicitud(cliente: Any, db: Any) -> dict[str, Any]:
    """Laura (recibe solo de quien sigue, como viene por defecto) y Andrés, que le escribe sin que ella lo siga."""
    laura, t_laura = comprador(db, "laura.r")
    andres, t_andres = comprador(db, "andres.m", "Andrés", "Mejía")
    conv = abrir(cliente, t_andres, usuario_id=str(laura.id))
    assert conv["solicitud"]["estado"] == "pendiente" and conv["solicitud"]["soy_quien_recibe"] is False
    r = enviar(cliente, t_andres, conv["id"], "Hola, vamos por la misma moto")
    assert r.status_code == 201, r.text
    return {"laura": laura, "t_laura": t_laura, "andres": andres, "t_andres": t_andres, "id": conv["id"]}


def test_llega_aparte_y_sin_sonar_como_un_mensaje(cliente: Any, db: Any) -> None:
    with escuchar("mensaje.recibido") as recibidos, escuchar("mensaje.solicitud_recibida") as avisos:
        e = _solicitud(cliente, db)
    assert recibidos == []
    assert len(avisos) == 1 and avisos[0]["para_id"] == str(e["laura"].id) and avisos[0]["de_id"] == str(e["andres"].id)
    assert "texto" not in avisos[0]
    # No está en la bandeja, en los no leídos ni en las novedades de quien la recibe.
    assert cliente.get("/mensajes/bandeja", headers=h(e["t_laura"])).json()["items"] == []
    contador = cliente.get("/mensajes/contador", headers=h(e["t_laura"])).json()
    assert contador["solicitudes"] == 1 and contador["conversaciones_con_no_leidos"] == 0
    assert cliente.get("/mensajes/novedades?despues=0", headers=h(e["t_laura"])).json()["items"] == []
    lista = cliente.get("/mensajes/solicitudes", headers=h(e["t_laura"])).json()
    assert lista["total"] == 1 and lista["items"][0]["de"]["nombre"] == "andres.m"
    assert lista["items"][0]["mensaje"]["texto"] == "Hola, vamos por la misma moto"
    assert lista["items"][0]["aviso"] == "No sabe que lo leíste hasta que aceptes."
    # Quien la mandó sí la ve en su bandeja, como pendiente, y no en «Solicitudes».
    fila = cliente.get("/mensajes/bandeja", headers=h(e["t_andres"])).json()["items"][0]
    assert fila["solicitud"]["estado"] == "pendiente"
    assert cliente.get("/mensajes/solicitudes", headers=h(e["t_andres"])).json()["items"] == []


def test_mientras_no_acepte_solo_cabe_un_mensaje_sin_fotos(cliente: Any, db: Any) -> None:
    e = _solicitud(cliente, db)
    r = enviar(cliente, e["t_andres"], e["id"], "¿Me lees?")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SOLICITUD_PENDIENTE"
    _tercero, t_tercero = comprador(db, "pablo.c")
    conv = abrir(cliente, t_tercero, usuario_id=str(e["laura"].id))
    foto = subir_foto(cliente, t_tercero)
    r = enviar(cliente, t_tercero, conv["id"], "Mira", adjuntos=[foto])
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "SOLICITUD_SIN_FOTOS"
    # Sin ningún mensaje todavía, a Laura no le aparece.
    assert cliente.get("/mensajes/solicitudes", headers=h(e["t_laura"])).json()["total"] == 1
    # El filtro de contacto también corre en una solicitud.
    r = enviar(cliente, t_tercero, conv["id"], "Escríbeme al 3001234567")
    assert r.status_code == 201 and "[teléfono oculto]" in r.json()["texto"]


def test_no_se_sabe_que_la_leyo_hasta_que_acepta(cliente: Any, db: Any) -> None:
    e = _solicitud(cliente, db)
    cliente.get(f"/conversaciones/{e['id']}/mensajes", headers=h(e["t_laura"]))
    cliente.post(f"/conversaciones/{e['id']}/lectura", json={}, headers=h(e["t_laura"]))
    visto = cliente.get(f"/conversaciones/{e['id']}/mensajes", headers=h(e["t_andres"])).json()
    assert visto["visto_hasta"] == 0
    with escuchar("mensaje.solicitud_aceptada") as avisos:
        r = cliente.post(f"/mensajes/solicitudes/{e['id']}/aceptacion", headers=h(e["t_laura"]))
        assert r.status_code == 200 and r.json()["solicitud"]["estado"] == "aceptada"
        cliente.post(f"/mensajes/solicitudes/{e['id']}/aceptacion", headers=h(e["t_laura"]))
    assert len(avisos) == 1
    assert cliente.get(f"/conversaciones/{e['id']}/mensajes", headers=h(e["t_andres"])).json()["visto_hasta"] > 0
    assert len(cliente.get("/mensajes/bandeja", headers=h(e["t_laura"])).json()["items"]) == 1
    with escuchar("mensaje.recibido") as recibidos:
        assert enviar(cliente, e["t_andres"], e["id"], "Gracias").status_code == 201
        assert enviar(cliente, e["t_laura"], e["id"], "Hola").status_code == 201
    assert len(recibidos) == 2


def test_rechazar_y_bloquear_no_se_notan(cliente: Any, db: Any) -> None:
    e = _solicitud(cliente, db)
    assert cliente.post(f"/mensajes/solicitudes/{e['id']}/rechazo", headers=h(e["t_laura"])).status_code == 204
    assert cliente.get("/mensajes/solicitudes", headers=h(e["t_laura"])).json()["total"] == 0

    def como_la_ve_quien_la_mando() -> tuple[Any, ...]:
        d = cliente.get(f"/conversaciones/{e['id']}", headers=h(e["t_andres"])).json()
        r = enviar(cliente, e["t_andres"], e["id"], "¿Hola?")
        return d["solicitud"]["estado"], d["razon"], r.status_code, r.json()["error"]["codigo"]

    esperado = ("pendiente", "solicitud_pendiente", 409, "SOLICITUD_PENDIENTE")
    assert como_la_ve_quien_la_mando() == esperado
    r = cliente.post(f"/mensajes/solicitudes/{e['id']}/bloqueo", headers=h(e["t_laura"]))
    assert r.status_code == 200 and r.json()["mensaje"] == "Bloqueaste a andres.m."
    assert como_la_ve_quien_la_mando() == esperado
    bloqueos = cliente.get("/cuenta/bloqueos", headers=h(e["t_laura"])).json()["items"]
    assert [b["nombre"] for b in bloqueos] == ["andres.m"]
    # Desbloquear no revive la solicitud.
    cliente.delete(f"/bloqueos/{e['andres'].codigo}", headers=h(e["t_laura"]))
    assert cliente.get("/mensajes/solicitudes", headers=h(e["t_laura"])).json()["total"] == 0


def test_solo_decide_quien_la_recibe(cliente: Any, db: Any) -> None:
    e = _solicitud(cliente, db)
    _, t_otro = comprador(db, "pablo.c")
    for accion in ("aceptacion", "rechazo", "bloqueo"):
        url = f"/mensajes/solicitudes/{e['id']}/{accion}"
        assert cliente.post(url).status_code == 401
        assert cliente.post(url, headers=h(e["t_andres"])).status_code == 404
        assert cliente.post(url, headers=h(t_otro)).status_code == 404
    assert cliente.get("/mensajes/solicitudes").status_code == 401


def test_contestar_o_seguir_es_aceptar(cliente: Any, db: Any) -> None:
    e = _solicitud(cliente, db)
    assert enviar(cliente, e["t_laura"], e["id"], "Hola").status_code == 201
    assert (
        cliente.get(f"/conversaciones/{e['id']}", headers=h(e["t_andres"])).json()["solicitud"]["estado"] == "aceptada"
    )
    pablo, t_pablo = comprador(db, "pablo.c")
    conv = abrir(cliente, t_pablo, usuario_id=str(e["laura"].id))
    enviar(cliente, t_pablo, conv["id"], "Buenas")
    cliente.put(f"/seguimientos/{pablo.codigo}", headers=h(e["t_laura"]))
    assert cliente.get(f"/conversaciones/{conv['id']}", headers=h(t_pablo)).json()["solicitud"]["estado"] == "aceptada"


def test_directo_nadie_y_limite_diario(cliente: Any, db: Any) -> None:
    laura, t_laura = comprador(db, "laura.r")
    _, t_andres = comprador(db, "andres.m")
    # «Nadie» no admite ni solicitudes.
    cliente.put("/cuenta/privacidad", headers=h(t_laura), json={"quien_escribe": "nadie"})
    r = cliente.post("/conversaciones", json={"usuario_id": str(laura.id)}, headers=h(t_andres))
    assert r.status_code == 403
    # «Todos»: directo, sin solicitud.
    cliente.put("/cuenta/privacidad", headers=h(t_laura), json={"quien_escribe": "todos"})
    assert abrir(cliente, t_andres, usuario_id=str(laura.id))["solicitud"] is None
    fijar_parametro(db, "solicitudes_mensaje_por_dia", 1)
    a, _ = comprador(db, "caro.g")
    b, _ = comprador(db, "pablo.c")
    abrir(cliente, t_andres, usuario_id=str(a.id))
    r = cliente.post("/conversaciones", json={"usuario_id": str(b.id)}, headers=h(t_andres))
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_SOLICITUDES"


def test_chat_directo_con_foto_rifa_silencio_y_archivo(cliente: Any, db: Any) -> None:
    """Lo que ya existía y las pantallas usan: abrir, foto, rifa, silenciar y archivar."""
    from tests.social_mensajes.ayudas import escenario_rifa

    e = escenario_rifa(db)
    andres, t_andres = comprador(db, "andres.m")
    cliente.put(f"/seguimientos/{e['laura'].codigo}", headers=h(t_andres))
    conv = abrir(cliente, e["t_laura"], usuario_id=str(andres.id))
    foto = subir_foto(cliente, e["t_laura"])
    assert enviar(cliente, e["t_laura"], conv["id"], "", adjuntos=[foto]).status_code == 201
    assert enviar(cliente, e["t_laura"], conv["id"], "", rifa_codigo=e["rifa"].codigo).status_code == 201
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(t_andres)).status_code == 200
    _, t_otro = comprador(db, "pablo.c")
    assert cliente.get(f"/mensajes/adjuntos/{foto}", headers=h(t_otro)).status_code == 404
    url = f"/conversaciones/{conv['id']}/ajustes"
    r = cliente.patch(url, json={"silenciada": True, "archivada": True}, headers=h(t_andres))
    assert r.status_code == 200 and r.json()["silenciada"] is True and r.json()["archivada"] is True
    assert cliente.get("/mensajes/bandeja", headers=h(t_andres)).json()["items"] == []
    assert len(cliente.get("/mensajes/bandeja?archivadas=true", headers=h(t_andres)).json()["items"]) == 1
    assert cliente.patch(url, json={"en_perfil": True}, headers=h(t_andres)).status_code == 422
