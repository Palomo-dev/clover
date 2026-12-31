"""C19, C21, C22, C23: privacidad por defecto, bloqueos, seguidores y la interfaz `relaciones` para social_mensajes."""

from typing import Any

from sqlalchemy import select

from app.core import proveedores
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido.modelos import PerfilSocial, Seguimiento
from app.modulos.social_contenido.relaciones import RelacionesClover
from app.modulos.sorteos.modelos import Sorteo
from tests import fabricas
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, vender
from tests.social_contenido.ayudas import PNG, rifa_en_venta, subir_archivo, video_directo
from tests.social_contenido.ayudas import crear_usuario_con_alias as crear_usuario


def _perfil(cliente, token):  # type: ignore[no-untyped-def]
    r = cliente.get("/cuenta/perfil-social", headers=cabeceras(token))
    assert r.status_code == 200, r.text
    return r.json()


def test_perfil_del_comprador_es_privado_por_defecto(cliente, db) -> None:
    laura, t_laura = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    mio = _perfil(cliente, t_laura)
    assert mio["alias"] == "laura.r"
    assert mio["privacidad"]["mostrar_foto"] is False
    assert mio["privacidad"]["mostrar_intereses"] is False
    assert mio["privacidad"]["mostrar_siguiendo"] is False
    assert mio["privacidad"]["mostrar_premios"] is False
    assert mio["privacidad"]["quien_escribe"] == "seguidos"
    laura.intereses = ["motos"]
    db.commit()
    otro = cliente.get("/compradores/laura.r", headers=cabeceras(t_andres)).json()
    assert otro["alias"] == "laura.r"
    assert otro["foto_url"] is None and otro["intereses"] is None and otro["siguiendo"] is None
    assert otro["premios"] is None
    assert otro["nota_privacidad"] == "laura.r eligió mostrar solo su alias."
    assert otro["puede_escribirle"] is False
    assert otro["texto_no_escribe"] == "laura.r solo recibe mensajes de personas que sigue."
    # Nunca datos personales.
    texto = str(otro)
    for dato in ("Restrepo", laura.correo, "10000"):
        assert dato not in texto


def test_lo_que_activa_en_privacidad_se_muestra(cliente, db) -> None:
    laura, t_laura = crear_usuario(db)
    laura.intereses = ["motos", "hogar"]
    db.commit()
    rifador, _ = crear_rifador(db)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    cliente.put(f"/seguimientos/{rifador.codigo}", headers=cabeceras(t_laura))
    foto = subir_archivo(cliente, t_laura, PNG, proposito="foto_perfil", nombre="yo.png")
    assert (
        cliente.patch("/cuenta/perfil-social", headers=cabeceras(t_laura), json={"foto_ref": foto}).status_code == 200
    )
    # Con la foto subida pero sin permiso, otro no la ve.
    assert cliente.get(f"/perfiles/{laura.codigo}/foto", headers=cabeceras(t_andres)).status_code == 404
    assert cliente.get(f"/perfiles/{laura.codigo}/foto", headers=cabeceras(t_laura)).status_code == 200
    r = cliente.put(
        "/cuenta/privacidad",
        headers=cabeceras(t_laura),
        json={"mostrar_foto": True, "mostrar_intereses": True, "mostrar_siguiendo": True, "quien_escribe": "todos"},
    )
    assert r.status_code == 200 and r.json()["mensaje"] == "Guardamos tus cambios."
    otro = cliente.get("/compradores/laura.r", headers=cabeceras(t_andres)).json()
    assert otro["foto_url"].startswith(f"/perfiles/{laura.codigo}/foto?v=")
    assert [i["nombre"] for i in otro["intereses"]] == ["Motos", "Hogar"]
    assert otro["siguiendo"]["cantidad"] == 1
    assert otro["nota_privacidad"] == "laura.r eligió mostrar solo su alias, su foto, sus intereses y a quién sigue."
    assert otro["puede_escribirle"] is True
    assert cliente.get(f"/perfiles/{laura.codigo}/foto", headers=cabeceras(t_andres)).status_code == 200
    seguidos = cliente.get(f"/usuarios/{laura.codigo}/seguidos", headers=cabeceras(t_andres)).json()
    assert [s["nombre"] for s in seguidos["items"]] == ["Motos del Valle S.A.S."]
    assert (
        cliente.put("/cuenta/privacidad", headers=cabeceras(t_laura), json={"quien_escribe": "amigos"}).status_code
        == 422
    )


def test_alias_valido_y_unico(cliente, db) -> None:
    _, t1 = crear_usuario(db)
    _, t2 = crear_usuario(db, nombres="Laura", apellidos="Ruiz")
    assert _perfil(cliente, t1)["alias"] == "laura.r"
    assert _perfil(cliente, t2)["alias"] == "laura.r.2"  # derivado sin chocar
    r = cliente.patch("/cuenta/perfil-social", headers=cabeceras(t2), json={"alias": "Laura.R"})
    assert r.status_code == 409 and r.json()["error"]["mensaje"] == "Ese alias ya existe. Prueba con otro."
    for malo in ("ab", "   ", "x" * 21, "<script>", "lau@ruiz", "Лаура"):
        r = cliente.patch("/cuenta/perfil-social", headers=cabeceras(t2), json={"alias": malo})
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "ALIAS_INVALIDO", malo
    r = cliente.patch("/cuenta/perfil-social", headers=cabeceras(t2), json={"alias": "lau_ruiz.88"})
    assert r.status_code == 200 and r.json()["alias"] == "lau_ruiz.88" and r.json()["mensaje"] == "Guardamos tu perfil."
    # Como un nombre: espacios, mayúsculas, tildes y ñ. Y sigue siendo único sin mirar mayúsculas.
    r = cliente.patch("/cuenta/perfil-social", headers=cabeceras(t2), json={"alias": "  Laura   Núñez "})
    assert r.status_code == 200 and r.json()["alias"] == "Laura Núñez"
    assert cliente.get("/compradores/laura núñez", headers=cabeceras(t1)).json()["alias"] == "Laura Núñez"
    r = cliente.patch("/cuenta/perfil-social", headers=cabeceras(t1), json={"alias": "LAURA NÚÑEZ"})
    assert r.status_code == 409
    # Foto de otro propósito o ajena: no.
    _, t3 = crear_usuario(db)
    ajena = subir_archivo(cliente, t3, PNG, proposito="foto_perfil", nombre="a.png")
    assert cliente.patch("/cuenta/perfil-social", headers=cabeceras(t2), json={"foto_ref": ajena}).status_code == 422


def test_bloqueo_en_las_dos_direcciones(cliente, db) -> None:
    laura, t_laura = crear_usuario(db)
    pablo, t_pablo = crear_usuario(db, nombres="Pablo", apellidos="Castro")
    _perfil(cliente, t_pablo)
    cliente.put(f"/seguimientos/{pablo.codigo}", headers=cabeceras(t_laura))
    cliente.put(f"/seguimientos/{laura.codigo}", headers=cabeceras(t_pablo))
    r = cliente.put(f"/bloqueos/{pablo.codigo}", headers=cabeceras(t_laura))
    assert r.status_code == 200 and r.json()["mensaje"] == "Bloqueaste a pablo.c."
    # Se cortan los seguimientos en las dos direcciones.
    assert db.scalar(select(Seguimiento).where(Seguimiento.seguido_id.in_([laura.id, pablo.id]))) is None
    _perfil(cliente, t_laura)
    # El bloqueado no ve el perfil, no lo sigue, no ve su foto ni sus seguidos.
    r = cliente.get("/compradores/laura.r", headers=cabeceras(t_pablo))
    assert r.status_code == 404 and r.json()["error"]["mensaje"] == "Este perfil ya no está disponible."
    assert cliente.put(f"/seguimientos/{laura.codigo}", headers=cabeceras(t_pablo)).status_code == 404
    assert cliente.get(f"/perfiles/{laura.codigo}/foto", headers=cabeceras(t_pablo)).status_code == 404
    # Quien bloqueó ve la cabecera mínima con «Desbloquear».
    visto = cliente.get("/compradores/pablo.c", headers=cabeceras(t_laura)).json()
    assert visto["bloqueado_por_mi"] is True and "Bloqueaste a pablo.c" in visto["texto_bloqueo"]
    assert "intereses" not in visto
    # Tampoco puede seguir quien bloqueó (hay que desbloquear primero).
    assert cliente.put(f"/seguimientos/{pablo.codigo}", headers=cabeceras(t_laura)).status_code == 404
    lista = cliente.get("/cuenta/bloqueos", headers=cabeceras(t_laura)).json()
    assert lista["titulo"] == "Bloqueados · 1" and lista["items"][0]["nombre"] == "pablo.c"
    assert cliente.put(f"/bloqueos/{pablo.codigo}", headers=cabeceras(t_laura)).status_code == 200  # idempotente
    r = cliente.delete(f"/bloqueos/{pablo.codigo}", headers=cabeceras(t_laura))
    assert r.json()["mensaje"] == "Desbloqueaste a pablo.c."
    assert cliente.get("/compradores/laura.r", headers=cabeceras(t_pablo)).status_code == 200
    assert cliente.get("/cuenta/bloqueos", headers=cabeceras(t_laura)).json()["vacio"] == "No has bloqueado a nadie."


def test_no_se_bloquea_a_si_mismo_ni_al_equipo(cliente, db) -> None:
    yo, t = crear_usuario(db)
    admin, _ = crear_usuario(db, ("moderacion",), "Santiago", "Mejía")
    assert cliente.put(f"/bloqueos/{yo.codigo}", headers=cabeceras(t)).status_code == 422
    assert cliente.put(f"/bloqueos/{admin.codigo}", headers=cabeceras(t)).status_code == 422
    assert cliente.put("/bloqueos/US-999999", headers=cabeceras(t)).status_code == 404


def test_interfaz_relaciones_para_social_mensajes(cliente, db) -> None:
    impl = proveedores.obtener("relaciones")
    assert isinstance(impl, RelacionesClover) and not proveedores.es_sustituto("relaciones")
    laura, t_laura = crear_usuario(db)
    andres, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    rifador, t_rif = crear_rifador(db)
    # Por defecto: compradores solo reciben de quien siguen; rifadores de todos.
    assert impl.puede_escribir(db, andres.id, laura.id) is False
    assert impl.puede_escribir(db, laura.id, rifador.id) is True
    cliente.put(f"/seguimientos/{andres.codigo}", headers=cabeceras(t_laura))
    db.expire_all()
    assert impl.sigue_a(db, laura.id, andres.id) is True
    assert impl.puede_escribir(db, andres.id, laura.id) is True
    cliente.put("/cuenta/privacidad", headers=cabeceras(t_laura), json={"quien_escribe": "nadie"})
    db.expire_all()
    assert impl.puede_escribir(db, andres.id, laura.id) is False
    cliente.put("/cuenta/privacidad", headers=cabeceras(t_laura), json={"quien_escribe": "todos"})
    db.expire_all()
    assert impl.puede_escribir(db, andres.id, laura.id) is True
    # El rifador bloquea a Laura: ninguno de los dos le escribe al otro.
    cliente.put(f"/bloqueos/{laura.codigo}", headers=cabeceras(t_rif))
    db.expire_all()
    assert impl.esta_bloqueado(db, laura.id, rifador.id) and impl.esta_bloqueado(db, rifador.id, laura.id)
    assert impl.puede_escribir(db, laura.id, rifador.id) is False
    assert impl.puede_escribir(db, rifador.id, laura.id) is False
    assert impl.puede_escribir(db, laura.id, laura.id) is False
    # Suspensión: sustituto (nadie) y un proveedor de sanciones de prueba.
    assert impl.usuario_suspendido(db, rifador.id) is False

    class SancionesPrueba:
        def vigente(self, db: Any, usuario: Any) -> dict[str, Any] | None:
            return {"tipo": "suspension", "hasta": None, "motivo": "prueba"} if usuario == rifador.id else None

    anterior = proveedores._registrados.get("sanciones")  # con social_mensajes integrado, el real: se devuelve
    proveedores.registrar("sanciones", SancionesPrueba())
    try:
        assert impl.usuario_suspendido(db, rifador.id) is True
        assert impl.usuario_suspendido(db, laura.id) is False
        perfil = cliente.get(f"/rifadores/{rifador.codigo}/perfil").json()
        assert perfil["suspendido"] is True and perfil["aviso_suspension"].startswith("Este perfil está en revisión")
    finally:
        proveedores._registrados.pop("sanciones", None)
        if anterior is not None:
            proveedores.registrar("sanciones", anterior)
    _ = t_andres


def test_perfil_del_rifador_con_seguidores_rifas_videos_y_entregas(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    _, t_laura = crear_usuario(db)
    activa = rifa_en_venta(db, rifador, con_numeros=False)
    pasada = crear_rifa(db, rifador, estado=EstadoRifa.SORTEADA, cantidad=100)
    entregada = crear_rifa(db, rifador, estado=EstadoRifa.SORTEADA, cantidad=100, nombre="Moto Honda CB 190R 2026")
    for r, n in ((pasada, 18), (entregada, 42)):
        db.add(
            Sorteo(
                rifa_id=r.id,
                intento=1,
                loteria_codigo="medellin",
                fecha_sorteo=r.fecha_sorteo,
                cifras=2,
                numero_ganador=n,
            )
        )
    entregada.estado = EstadoRifa.PREMIO_ENTREGADO
    db.commit()
    v = video_directo(db, activa)
    p = cliente.get(f"/rifadores/{rifador.codigo}/perfil", headers=cabeceras(t_laura)).json()
    assert p["nombre_publico"] == "Motos del Valle S.A.S." and p["verificado"] is True
    assert p["insignia"]["activa"] is True and "no puede agregarla ni quitarla" in p["insignia"]["texto_ayuda"]
    assert p["seguidores"] == 0 and p["lo_sigo"] is False and p["puede_escribirle"] is True
    seguir = cliente.put(f"/seguimientos/{rifador.codigo}", headers=cabeceras(t_laura)).json()
    assert seguir["seguidores"] == 1 and seguir["mensaje"] == "Ahora sigues a Motos del Valle S.A.S."
    assert cliente.put(f"/seguimientos/{rifador.codigo}", headers=cabeceras(t_laura)).json()["mensaje"] is None
    p = cliente.get(f"/rifadores/{rifador.codigo}/perfil", headers=cabeceras(t_laura)).json()
    assert p["seguidores"] == 1 and p["lo_sigo"] is True and p["conteos"] == {"activas": 1, "pasadas": 2}
    activas = cliente.get(f"/rifadores/{rifador.codigo}/rifas").json()
    assert [r["codigo"] for r in activas["items"]] == [activa.codigo] and activas["linea_responsable"]
    pasadas = cliente.get(f"/rifadores/{rifador.codigo}/rifas?tipo=pasadas").json()["items"]
    resultados = {r["codigo"]: r["resultado_texto"] for r in pasadas}
    assert resultados == {pasada.codigo: "Ganó el 0018", entregada.codigo: "Ganó el 0042"}
    entregas = cliente.get(f"/rifadores/{rifador.codigo}/entregas").json()
    assert [e["boleto_ganador"] for e in entregas["items"]] == ["0042"]
    assert entregas["nota"] == "Mostramos el número ganador, no el nombre de quien ganó."
    videos = cliente.get(f"/rifadores/{rifador.codigo}/videos").json()
    assert [x["codigo"] for x in videos["items"]] == [v.codigo] and videos["items"][0]["vistas_texto"] == "0 vistas"
    # Dejar de seguir y seguidores: la lista solo la ve el dueño.
    from tests.fabricas import sesion_para

    t_rif = sesion_para(db, rifador)
    lista = cliente.get(f"/usuarios/{rifador.codigo}/seguidores", headers=cabeceras(t_rif)).json()
    assert [x["nombre"] for x in lista["items"]] == ["laura.r"]
    r = cliente.get(f"/usuarios/{rifador.codigo}/seguidores", headers=cabeceras(t_laura))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "LISTA_PRIVADA"
    assert cliente.delete(f"/seguimientos/{rifador.codigo}", headers=cabeceras(t_laura)).json()["seguidores"] == 0


def test_rifador_que_me_bloqueo_no_es_visible_y_el_que_bloquee_si_con_cabecera(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    laura, t_laura = crear_usuario(db)
    from tests.fabricas import sesion_para

    t_rif = sesion_para(db, rifador)
    cliente.put(f"/bloqueos/{laura.codigo}", headers=cabeceras(t_rif))
    assert cliente.get(f"/rifadores/{rifador.codigo}/perfil", headers=cabeceras(laura_t := t_laura)).status_code == 404
    assert cliente.get(f"/rifadores/{rifador.codigo}/videos", headers=cabeceras(laura_t)).status_code == 404
    cliente.delete(f"/bloqueos/{laura.codigo}", headers=cabeceras(t_rif))
    cliente.put(f"/bloqueos/{rifador.codigo}", headers=cabeceras(t_laura))
    p = cliente.get(f"/rifadores/{rifador.codigo}/perfil", headers=cabeceras(t_laura)).json()
    assert p["bloqueado_por_mi"] is True and p["nota"] == "Sus rifas siguen visibles en el catálogo."


def test_premios_ganados_solo_si_los_autoriza(cliente, db) -> None:
    laura, t_laura = crear_usuario(db)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.SORTEADA, cantidad=100, nombre="Nevera Samsung 400 L")
    vender(db, rifa, [58], laura)
    db.execute(Boleto.__table__.update().values(estado=EstadoBoleto.GANADOR))
    db.commit()
    mio = _perfil(cliente, t_laura)
    assert mio["premios"]["visible"] is False and mio["premios"]["items"][0]["numero"] == "0058"
    assert "boleto_id" in mio["premios"]["items"][0]
    assert cliente.get("/compradores/laura.r", headers=cabeceras(t_andres)).json()["premios"] is None
    cliente.put("/cuenta/privacidad", headers=cabeceras(t_laura), json={"mostrar_premios": True})
    premios = cliente.get("/compradores/laura.r", headers=cabeceras(t_andres)).json()["premios"]
    assert premios[0]["nombre_premio"] == "Nevera Samsung 400 L"
    assert "boleto_id" not in premios[0] and "valor" not in str(premios[0]).lower()


def test_ver_como_te_ven_y_cuenta_no_disponible(cliente, db) -> None:
    laura, t_laura = crear_usuario(db)
    vista = cliente.get("/cuenta/perfil-social/vista-publica", headers=cabeceras(t_laura)).json()
    assert vista["franja"] == "Así te ven otros compradores" and vista["alias"] == "laura.r"
    laura.activo = False
    db.commit()
    assert cliente.get("/compradores/laura.r").status_code == 404
    assert db.scalar(select(PerfilSocial.alias)) == "laura.r"


def test_quien_nunca_abrio_su_perfil_tambien_se_puede_ver(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """En los chats sale como «comprador.0040»: al tocarlo se crea su perfil. Con dos iguales, no se adivina."""
    nueva, _ = fabricas.crear_usuario(db)
    nueva.alias, nueva.codigo = None, "US-790040"
    db.commit()
    _, token = fabricas.crear_usuario(db)
    h = cabeceras(token)
    assert cliente.get("/compradores/comprador.0040").status_code == 404  # sin sesión, no
    v = cliente.get("/compradores/comprador.0040", headers=h)
    assert v.status_code == 200, v.text
    assert v.json()["alias"] == "comprador.0040" and v.json()["premios"] is None
    for codigo in ("US-770041", "US-780041"):
        otra, _ = fabricas.crear_usuario(db)
        otra.alias, otra.codigo = None, codigo
    db.commit()
    assert cliente.get("/compradores/comprador.0041", headers=h).status_code == 404
    assert cliente.get("/compradores/comprador.9999", headers=h).status_code == 404


def test_iniciales_del_alias() -> None:
    from app.modulos.social_contenido.perfiles import iniciales

    casos = {"andres.m": "AM", "comprador.0040": "CO", "laura_restrepo": "LR", "sofi": "SO", "ñ": "Ñ", "99": "99"}
    assert {a: iniciales(a) for a in casos} == casos
