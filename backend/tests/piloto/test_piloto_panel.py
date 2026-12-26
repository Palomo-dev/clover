"""Invitar y retirar desde el panel (permiso y bitácora) y por comando; autorización de datos del titular."""

from sqlalchemy import select

from app.modulos.acceso import panel
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.piloto import cli, textos
from app.modulos.piloto import servicio as piloto
from app.modulos.piloto.modelos import PilConsentimiento, PilInvitado
from tests.fabricas import cabeceras, crear_fiscalizador, crear_usuario
from tests.piloto.conftest import consentir


def test_invitar_listar_y_retirar_con_permiso_y_bitacora(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t_admin = crear_usuario(db, roles=(Rol.ADMINISTRADOR,))
    h = cabeceras(t_admin)
    r = cliente.post("/admin/piloto/invitados", json={"correo": " Ana@Correo.COM ", "nota": "Familia"}, headers=h)
    assert r.status_code == 201, r.text
    assert r.json()["correo"] == "ana@correo.com" and r.json()["consentimiento_vigente"] is False
    # Invitar dos veces no duplica.
    assert cliente.post("/admin/piloto/invitados", json={"correo": "ana@correo.com"}, headers=h).status_code == 201
    lista = cliente.get("/admin/piloto/invitados", headers=h).json()
    assert [i["correo"] for i in lista] == ["ana@correo.com"] and lista[0]["nota"] == "Familia"

    assert (
        cliente.post("/admin/piloto/invitados/retiro", json={"correo": "ana@correo.com"}, headers=h).status_code == 200
    )
    assert cliente.get("/admin/piloto/invitados", headers=h).json() == []
    assert len(cliente.get("/admin/piloto/invitados?retirados=true", headers=h).json()) == 1
    otra = cliente.post("/admin/piloto/invitados/retiro", json={"correo": "ana@correo.com"}, headers=h)
    assert otra.status_code == 404 and otra.json()["error"]["codigo"] == "INVITADO_NO_ENCONTRADO"

    eventos = db.scalars(
        select(EventoAuditoria).where(EventoAuditoria.accion.like("piloto.%")).order_by(EventoAuditoria.id)
    ).all()
    assert [e.accion for e in eventos] == ["piloto.invitado", "piloto.retirado"]
    assert all(e.datos["correo"] == "a***@c***.com" for e in eventos)  # sin el correo en claro


def test_permisos_del_panel(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t_comprador = crear_usuario(db)
    _, t_fiscal = crear_fiscalizador(db)
    cuerpo = {"correo": "ana@correo.com"}
    assert cliente.post("/admin/piloto/invitados", json=cuerpo, headers=cabeceras(t_comprador)).status_code == 403
    assert cliente.get("/admin/piloto/invitados", headers=cabeceras(t_comprador)).status_code == 403
    assert cliente.get("/admin/piloto/invitados").status_code == 401
    # El fiscalizador ve, pero no invita.
    assert cliente.get("/admin/piloto/invitados", headers=cabeceras(t_fiscal)).status_code == 200
    assert cliente.post("/admin/piloto/invitados", json=cuerpo, headers=cabeceras(t_fiscal)).status_code == 403
    assert cliente.get("/admin/piloto/envios", headers=cabeceras(t_fiscal)).status_code == 200


def test_comando_invitar_listar_y_retirar(db, capsys) -> None:  # type: ignore[no-untyped-def]
    cli.invitar("Carla@Correo.com", "Amiga")
    cli.invitar("carla@correo.com", None)
    cli.listar(False)
    cli.retirar("carla@correo.com")
    salida = capsys.readouterr().out
    assert "Invitado: carla@correo.com" in salida and "Ya estaba invitado" in salida
    assert "1 invitado(s)." in salida and "Retirado del piloto: carla@correo.com" in salida
    db.expire_all()
    assert db.scalar(select(PilInvitado.retirado_en)) is not None


def test_comando_crear_admin_lo_deja_en_el_equipo(db) -> None:  # type: ignore[no-untyped-def]
    cli.crear_admin("dueno@clover.test", "Dueño", "Clover")
    cli.crear_admin("dueno@clover.test", "Dueño", "Clover")  # idempotente
    db.expire_all()
    assert piloto.es_equipo(db, "dueno@clover.test") and piloto.es_invitado(db, "dueno@clover.test")


def test_comando_contrasena_deja_entrar_al_panel_y_no_la_muestra(db, monkeypatch, capsys) -> None:  # type: ignore[no-untyped-def]
    clave = "una-clave-de-prueba-larga"
    monkeypatch.setattr("getpass.getpass", lambda *_: clave)
    cli.crear_admin("dueno@clover.test", "Dueño", "Clover")
    monkeypatch.setattr("sys.argv", ["cli", "contrasena", "--correo", "dueno@clover.test", "--usuario-panel", "Dueno"])
    cli.main()
    db.expire_all()
    u = db.scalar(select(Usuario).where(Usuario.correo == "dueno@clover.test"))
    assert u.usuario_panel == "dueno" and panel.verificar_contrasena(u.contrasena_huella, clave)
    assert clave not in capsys.readouterr().out


def test_texto_de_autorizacion_marcado_pendiente_de_abogado(cliente) -> None:  # type: ignore[no-untyped-def]
    r = cliente.get("/piloto/consentimiento").json()
    assert r["pendiente_de_abogado"] is True and r["version"] == textos.VERSION_CONSENTIMIENTO
    assert "PENDIENTE DE ABOGADO" in r["texto"] and "pendiente de abogado" in r["titulo"]


def test_aceptar_registra_version_fecha_y_canal_y_responde_igual_para_cualquiera(cliente, db) -> None:  # type: ignore[no-untyped-def]
    piloto.invitar(db, "ana@correo.com", None)
    db.commit()
    a = consentir(cliente, "ana@correo.com")
    b = consentir(cliente, "nadie@correo.com")
    assert a.json() == b.json() == {"registrado": True, "version": textos.VERSION_CONSENTIMIENTO}
    consentir(cliente, "ana@correo.com")  # repetir no duplica
    filas = db.scalars(select(PilConsentimiento).where(PilConsentimiento.correo == "ana@correo.com")).all()
    assert len(filas) == 1 and filas[0].canal == "web_compradores" and filas[0].aceptado_en is not None
    vieja = cliente.post(
        "/piloto/consentimientos", json={"correo": "ana@correo.com", "version": "v0", "canal": "web_compradores"}
    )
    assert vieja.status_code == 409 and vieja.json()["error"]["codigo"] == "VERSION_DESACTUALIZADA"
    mala = cliente.post(
        "/piloto/consentimientos",
        json={"correo": "ana@correo.com", "version": textos.VERSION_CONSENTIMIENTO, "canal": "fax"},
    )
    assert mala.status_code == 422


def test_el_titular_consulta_y_retira_su_autorizacion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _u, token = crear_usuario(db, correo="ana@correo.com")
    consentir(cliente, "ana@correo.com")
    mias = cliente.get("/cuenta/consentimientos", headers=cabeceras(token)).json()
    assert len(mias) == 1 and mias[0]["vigente"] is True and mias[0]["canal"] == "web_compradores"
    r = cliente.post("/cuenta/consentimientos/retiro", headers=cabeceras(token))
    assert r.status_code == 200 and r.json()["retirados"] == 1
    # Se cerraron sus sesiones.
    assert cliente.get("/cuenta/consentimientos", headers=cabeceras(token)).status_code == 401
    db.expire_all()
    assert piloto.consentimiento_vigente(db, "ana@correo.com") is None
    # El equipo lo puede consultar (correo en el cuerpo, no en la ruta).
    _, t_admin = crear_usuario(db, roles=(Rol.ADMINISTRADOR,))
    c = cliente.post(
        "/admin/piloto/consentimientos/consulta", json={"correo": "ana@correo.com"}, headers=cabeceras(t_admin)
    ).json()
    assert len(c) == 1 and c[0]["vigente"] is False and c[0]["retirado_en"] is not None
    assert db.scalar(select(EventoAuditoria.accion).where(EventoAuditoria.accion == "piloto.consentimiento_retirado"))
