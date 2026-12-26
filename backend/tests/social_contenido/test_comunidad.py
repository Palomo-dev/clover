"""Lo social que las pantallas aprobadas esperan: amigos, listas, perfil por lo que cada quien muestra, comunidad,
búsqueda, portada pública y entregas con fecha y ciudad."""

from typing import Any

import pytest

from app.core import proveedores
from app.modulos.acceso.modelos import Rol
from app.modulos.jugadores import municipios
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import cabeceras as h
from tests.fabricas import crear_rifador, crear_usuario, sesion_para, vender
from tests.social_contenido.ayudas import PNG, rifa_en_venta, subir_archivo
from tests.social_contenido.ayudas import crear_usuario_con_alias as persona
from tests.social_mensajes.ayudas import escuchar, fijar_parametro


def _abrir_perfil(cliente: Any, token: str, **privacidad: Any) -> dict[str, Any]:
    assert cliente.get("/cuenta/perfil-social", headers=h(token)).status_code == 200
    if privacidad:
        r = cliente.put("/cuenta/privacidad", headers=h(token), json=privacidad)
        assert r.status_code == 200, r.text
    return cliente.get("/cuenta/perfil-social", headers=h(token)).json()


def _seguir(cliente: Any, token: str, codigo: str) -> dict[str, Any]:
    r = cliente.put(f"/seguimientos/{codigo}", headers=h(token))
    assert r.status_code == 200, r.text
    return r.json()


def test_el_alias_automatico_no_sale_del_nombre(cliente, db) -> None:
    laura, t = crear_usuario(db, nombres="Laura", apellidos="Restrepo")
    mio = _abrir_perfil(cliente, t)
    assert mio["alias"] == f"comprador.{laura.codigo[-4:]}"
    assert "laura" not in mio["alias"] and "restrepo" not in mio["alias"]


def test_el_alias_es_uno_solo_en_la_cuenta_y_en_el_perfil(cliente, db) -> None:
    laura, t = persona(db, nombres="Laura", apellidos="Restrepo")
    _abrir_perfil(cliente, t)
    assert cliente.patch("/usuarios/yo", headers=h(t), json={"alias": "lau_88"}).status_code == 200
    assert _abrir_perfil(cliente, t)["alias"] == "lau_88"
    cliente.patch("/cuenta/perfil-social", headers=h(t), json={"alias": "lau.99"})
    db.refresh(laura)
    assert laura.alias == "lau.99"
    # Uno ocupado no reemplaza el del perfil.
    _, t2 = persona(db, nombres="Andrés", apellidos="Mejía")
    _abrir_perfil(cliente, t2)
    cliente.patch("/usuarios/yo", headers=h(t2), json={"alias": "lau.99"})
    assert _abrir_perfil(cliente, t2)["alias"] == "andres.m"


def test_amigos_son_los_que_se_siguen_los_dos(cliente, db) -> None:
    laura, t_laura = persona(db)
    andres, t_andres = persona(db, nombres="Andrés", apellidos="Mejía")
    rifador, _ = crear_rifador(db)
    with escuchar("amistad.creada") as amistades:
        assert _seguir(cliente, t_laura, andres.codigo)["es_amigo"] is False
        assert amistades == []
        assert _seguir(cliente, t_andres, laura.codigo)["es_amigo"] is True
        _seguir(cliente, t_andres, laura.codigo)  # repetir no vuelve a avisar
    assert amistades == [{"usuario_id": str(laura.id), "amigo_id": str(andres.id)}]
    _seguir(cliente, t_laura, rifador.codigo)
    mios = cliente.get("/cuenta/amigos", headers=h(t_laura)).json()
    assert mios["total"] == 1
    uno = mios["items"][0]
    assert (uno["id"], uno["nombre"], uno["tipo"], uno["es_amigo"]) == (str(andres.id), "andres.m", "comprador", True)
    cifras = _abrir_perfil(cliente, t_laura)["cifras"]
    assert (cifras["amigos"], cifras["rifadores"], cifras["seguidores"]) == (1, 1, 1)
    perfil = cliente.get("/compradores/laura.r", headers=h(t_andres)).json()
    assert perfil["es_amigo"] is True and perfil["me_sigue"] is True and perfil["lo_sigo"] is True
    # Deja de seguir: ya no son amigos. Sin sesión no hay lista.
    cliente.delete(f"/seguimientos/{laura.codigo}", headers=h(t_andres))
    assert cliente.get("/cuenta/amigos", headers=h(t_laura)).json()["items"] == []
    assert cliente.get("/cuenta/amigos").status_code == 401


def test_seguidores_y_seguidos_con_cantidad_tipo_y_te_siguen(cliente, db) -> None:
    laura, t_laura = persona(db)
    andres, t_andres = persona(db, nombres="Andrés", apellidos="Mejía")
    _pablo, t_pablo = persona(db, nombres="Pablo", apellidos="Castro")
    rifador, _ = crear_rifador(db)
    for t in (t_andres, t_pablo):
        _seguir(cliente, t, laura.codigo)
    _seguir(cliente, t_laura, andres.codigo)
    _seguir(cliente, t_laura, rifador.codigo)
    todos = cliente.get(f"/usuarios/{laura.codigo}/seguidores", headers=h(t_laura)).json()
    assert todos["total"] == 2
    faltan = cliente.get(f"/usuarios/{laura.codigo}/seguidores?sin_seguir=true", headers=h(t_laura)).json()
    assert [(i["nombre"], i["lo_sigo"], i["me_sigue"]) for i in faltan["items"]] == [("pablo.c", False, True)]
    url = f"/usuarios/{laura.codigo}/seguidos"
    rifadores = cliente.get(url + "?tipo=rifador", headers=h(t_laura)).json()
    assert [(i["id"], i["tipo"]) for i in rifadores["items"]] == [(str(rifador.id), "rifador")]
    assert cliente.get(url + "?tipo=comprador", headers=h(t_laura)).json()["total"] == 1
    assert cliente.get(url + "?tipo=otro", headers=h(t_laura)).status_code == 422
    # Quién me sigue es solo mío; a quién sigo, si lo muestro.
    assert cliente.get(f"/usuarios/{laura.codigo}/seguidores", headers=h(t_andres)).status_code == 403
    assert cliente.get(url, headers=h(t_andres)).status_code == 403


def test_no_se_sigue_a_una_cuenta_del_panel_y_hay_tope_diario(cliente, db) -> None:
    _, t = persona(db)
    moderador, _ = crear_usuario(db, (Rol.MODERACION,), "Santiago", "Mejía")
    assert cliente.put(f"/seguimientos/{moderador.codigo}", headers=h(t)).status_code == 404
    assert cliente.get(f"/compradores/{moderador.codigo}", headers=h(t)).status_code == 404
    a, _ = persona(db, nombres="Andrés", apellidos="Mejía")
    b, _ = persona(db, nombres="Pablo", apellidos="Castro")
    fijar_parametro(db, "soc_seguimientos_por_dia", 1)
    _seguir(cliente, t, a.codigo)
    _seguir(cliente, t, a.codigo)  # repetir no gasta cupo
    r = cliente.put(f"/seguimientos/{b.codigo}", headers=h(t))
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADOS_SEGUIMIENTOS"


def test_bloqueados_con_fecha(cliente, db) -> None:
    _, t = persona(db)
    pablo, _ = persona(db, nombres="Pablo", apellidos="Castro")
    cliente.put(f"/bloqueos/{pablo.codigo}", headers=h(t))
    fila = cliente.get("/cuenta/bloqueos", headers=h(t)).json()["items"][0]
    assert fila["bloqueado_en"] and fila["desde_texto"].startswith("Desde el ") and fila["id"] == str(pablo.id)


def test_ciudad_grupos_y_rifas_solo_si_los_muestra_y_solo_a_compradores(cliente, db) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)
    otra = rifa_en_venta(db, rifador)
    laura, t_laura = persona(db)
    andres, t_andres = persona(db, nombres="Andrés", apellidos="Mejía")
    laura.ciudad = "Medellín"
    db.commit()
    vender(db, rifa, [7, 8, 9], laura)
    vender(db, otra, [11], laura)
    vender(db, rifa, [20], andres)
    _abrir_perfil(cliente, t_laura)
    url = "/compradores/laura.r"
    cerrado = cliente.get(url, headers=h(t_andres)).json()
    assert cerrado["ciudad"] is None and cerrado["rifas"] is None and cerrado["grupos"] is None
    assert cerrado["en_comun"] is None
    _abrir_perfil(cliente, t_laura, mostrar_ciudad=True, mostrar_rifas=True, mostrar_grupos=True)
    abierto = cliente.get(url, headers=h(t_andres)).json()
    assert abierto["ciudad"] == "Medellín" and abierto["grupos"] == {"cantidad": 0, "items": []}
    assert abierto["rifas"]["cantidad"] == 2 and abierto["rifas"]["en_comun"] == 1
    assert {i["codigo"]: i["tu_tambien"] for i in abierto["rifas"]["items"]} == {rifa.codigo: True, otra.codigo: False}
    assert abierto["en_comun"]["texto"] == "Tienen en común 1 rifa"
    # Ni números, ni cuántos boletos, ni cuánto pagó, ni datos personales.
    texto = str(abierto)
    for dato in ("numero", "boletos", "precio", "Restrepo", laura.correo):
        assert dato not in texto, dato
    # Sin sesión y para un rifador, esos tres datos no salen.
    for cabecera in ({}, h(t_rif)):
        visto = cliente.get(url, headers=cabecera).json()
        assert visto["ciudad"] is None and visto["rifas"] is None and visto["grupos"] is None
    # «Ver cómo te ven» sí los enseña.
    previa = cliente.get("/cuenta/perfil-social/vista-publica", headers=h(t_laura))
    assert previa.status_code == 200 and previa.json()["ciudad"] == "Medellín"
    # Bloqueada, no ve nada.
    cliente.put(f"/bloqueos/{andres.codigo}", headers=h(t_laura))
    assert cliente.get(url, headers=h(t_andres)).status_code == 404


@pytest.mark.parametrize("ciudad", ["Calle 10 # 43-20", "3001234567", "yo@ejemplo.com"])
def test_la_ciudad_con_una_direccion_o_un_contacto_no_se_publica(cliente, db, ciudad: str) -> None:
    laura, t_laura = persona(db)
    _, t_andres = persona(db, nombres="Andrés", apellidos="Mejía")
    laura.ciudad = ciudad
    db.commit()
    _abrir_perfil(cliente, t_laura, mostrar_ciudad=True)
    assert cliente.get("/compradores/laura.r", headers=h(t_andres)).json()["ciudad"] is None


def test_comunidad_solo_sugiere_a_quien_se_deja_ver(cliente, db) -> None:
    rifador, t_rif = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)
    laura, t_laura = persona(db)
    laura.intereses = ["motos"]
    gente = {}
    for nombre, muestra in (
        ("Andrés", {"mostrar_rifas": True}),
        ("Pablo", {}),
        ("Camila", {"mostrar_intereses": True}),
        ("Diego", {"mostrar_siguiendo": True}),
        ("Sofía", {"mostrar_rifas": True}),
        ("Tomás", {"mostrar_rifas": True}),
    ):
        u, t = persona(db, nombres=nombre, apellidos="Castro")
        u.intereses = ["motos"]
        db.commit()
        _abrir_perfil(cliente, t, **muestra)
        gente[nombre] = (u, t)
    for n, quien in enumerate([laura, *(gente[x][0] for x in ("Andrés", "Pablo", "Sofía", "Tomás"))]):
        vender(db, rifa, [n + 1], quien)
    _seguir(cliente, t_laura, rifador.codigo)
    _seguir(cliente, gente["Diego"][1], rifador.codigo)
    cliente.put(f"/bloqueos/{laura.codigo}", headers=h(gente["Sofía"][1]))  # Sofía me bloqueó
    _seguir(cliente, t_laura, gente["Tomás"][0].codigo)  # a Tomás ya lo sigo
    r = cliente.get("/comunidad", headers=h(t_laura))
    assert r.status_code == 200, r.text
    datos = r.json()
    razones = {p["nombre"]: p["razones"][0]["tipo"] for p in datos["personas"]}
    assert razones == {"andres.c": "rifa", "diego.c": "seguidos", "camila.c": "intereses"}
    assert datos["personas"][0]["nombre"] == "andres.c" and datos["personas"][0]["rifa"]["codigo"] == rifa.codigo
    # La razón nunca dice algo que la persona no muestra.
    assert [x["tipo"] for x in datos["personas"][0]["razones"]] == ["rifa"]
    assert datos["compartir"]["url"] == "/compradores/laura.r"
    # Permisos: sin sesión, un rifador y quien no declaró su mayoría de edad.
    assert cliente.get("/comunidad").status_code == 401
    assert cliente.get("/comunidad", headers=h(t_rif)).status_code == 403
    laura.mayor_de_edad_declarado_en = None
    db.commit()
    r = cliente.get("/comunidad", headers=h(t_laura))
    assert r.status_code == 403 and r.json()["error"]["codigo"] == "MAYOR_DE_EDAD_REQUERIDO"


def test_buscar_un_alias(cliente, db) -> None:
    laura, t_laura = persona(db)
    _, t_andres = persona(db, nombres="Andrés", apellidos="Mejía")
    sin_alias, t_sin = crear_usuario(db, nombres="Andrea", apellidos="Gil")
    for t in (t_laura, t_andres, t_sin):
        _abrir_perfil(cliente, t)

    def buscar(q: str) -> list[str]:
        r = cliente.get("/comunidad/busqueda", params={"q": q}, headers=h(t_laura))
        assert r.status_code == 200, r.text
        return [p["nombre"] for p in r.json()["personas"]]

    assert buscar("andr") == ["andres.m"]
    assert buscar("@Andres.M") == ["andres.m"]
    assert buscar("Mejía") == [] and buscar("%%%") == [] and buscar("___") == []
    assert buscar("laura") == []  # no me encuentro a mí
    # Un alias automático no se puede recorrer: solo completo.
    completo = f"comprador.{sin_alias.codigo[-4:]}"
    assert buscar("comprador") == [] and buscar(completo) == [completo]
    r = cliente.get("/comunidad/busqueda?q=an", headers=h(t_laura))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "BUSQUEDA_CORTA"
    cliente.put(f"/bloqueos/{laura.codigo}", headers=h(t_andres))
    assert buscar("andres") == []
    assert cliente.get("/comunidad/busqueda?q=andres").status_code == 401


def test_portada_publica_solo_de_rifas_publicadas(cliente, db) -> None:
    from app.modulos.rifas.modelos import EvidenciaRifa
    from app.modulos.rifas.modelos import PremioRifa as Premio

    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador)
    db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id, tipo="foto").delete()  # las de la fábrica no tienen archivo
    db.commit()
    assert cliente.get(f"/rifas/{rifa.codigo}/portada").status_code == 404  # no tiene foto
    ref = subir_archivo(cliente, t_rif, PNG, proposito="foto_premio", nombre="moto.png")
    premio = db.query(Premio).filter_by(rifa_id=rifa.id).order_by(Premio.orden).first()
    db.add(
        EvidenciaRifa(rifa_id=rifa.id, premio_id=premio.id if premio else None, tipo="foto", archivo_ref=ref, orden=1)
    )
    db.commit()
    r = cliente.get(f"/rifas/{rifa.codigo}/portada")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png" and r.content == PNG
    ficha = cliente.get(f"/rifadores/{rifador.codigo}/rifas").json()["items"][0]
    assert ficha["foto_url"] == f"/rifas/{rifa.codigo}/portada" and ficha["categoria"]
    rifa.estado = EstadoRifa.BORRADOR
    db.commit()
    assert cliente.get(f"/rifas/{rifa.codigo}/portada").status_code == 404


def test_entregas_del_rifador_con_fecha_y_ciudad(cliente, db, monkeypatch) -> None:
    from datetime import UTC, datetime

    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)
    rifa.estado = EstadoRifa.PREMIO_ENTREGADO
    db.commit()

    class Entregas:
        def entregadas(self, db: Any, ids: list[Any]) -> dict[Any, list[dict[str, Any]]]:
            return {
                rifa.id: [
                    {
                        "orden": 1,
                        "premio": "Moto",
                        "entregada_en": datetime(2026, 12, 3, 15, tzinfo=UTC),
                        "ciudad": "Cali",
                    }
                ]
            }

    monkeypatch.setitem(proveedores._registrados, "entregas", Entregas())
    r = cliente.get(f"/rifadores/{rifador.codigo}/entregas")
    assert r.status_code == 200, r.text
    uno = r.json()["items"][0]
    assert uno["entregada_texto"] == "03/12/2026" and uno["ciudad"] == "Cali"
    assert uno["entregas"][0]["nombre_premio"] == "Moto"
    assert uno["categoria"] and "acta" not in str(uno["entregas"])


def test_de_una_direccion_solo_sale_el_municipio(db) -> None:
    assert municipios.ciudad_en(db, "Calle 10 # 43-20, Medellín, Antioquia") == "Medellín"
    for sin_ciudad in ("Calle 10 # 43-20", "Barrio El Prado", "", None):
        assert municipios.ciudad_en(db, sin_ciudad) is None


def test_no_se_anuncia_una_foto_que_no_se_puede_abrir(cliente, db) -> None:
    """La ficha y el catálogo anunciaban la foto de RF-00142 y su ruta daba 404."""
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador)  # las fotos de la fábrica son nombres sin archivo
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()
    assert ficha["fotos"] == [] and ficha["fotos_url"] == []
    (tarjeta,) = [t for t in cliente.get("/rifas").json()["items"] if t["codigo"] == rifa.codigo]
    assert tarjeta["portada"] is None and tarjeta["portada_url"] is None
    del_rifador = cliente.get(f"/rifadores/{rifador.codigo}/rifas").json()["items"][0]
    assert del_rifador["foto_url"] is None
    assert cliente.get(f"/rifas/{rifa.codigo}/portada").status_code == 404


def test_cada_foto_de_la_rifa_y_de_cada_premio_tiene_su_ruta(cliente, db) -> None:
    from app.modulos.rifas.modelos import EvidenciaRifa
    from app.modulos.rifas.modelos import PremioRifa as Premio
    from tests.fabricas import NEVERA, TELEVISOR, crear_combo

    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = crear_combo(db, rifador, [NEVERA, TELEVISOR])
    lista = db.query(Premio).filter_by(rifa_id=rifa.id).order_by(Premio.orden).all()
    imagen = {}
    for premio in lista:
        fotos = db.query(EvidenciaRifa).filter_by(premio_id=premio.id, tipo="foto").order_by(EvidenciaRifa.orden).all()
        for n, foto in enumerate(fotos[1:], start=1):  # la primera se queda sin archivo: se salta
            cuerpo = PNG + f"{premio.orden}-{n}".encode()
            foto.archivo_ref = subir_archivo(cliente, t_rif, cuerpo, proposito="foto_premio", nombre="f.png")
            imagen[premio.orden, n] = cuerpo
    db.commit()
    ficha = cliente.get(f"/rifas/{rifa.codigo}").json()
    assert len(ficha["fotos"]) == len(ficha["fotos_url"]) == 4
    for premio in ficha["premios"]:
        orden = premio["orden"]
        assert premio["portada_url"] == premio["fotos_url"][0] and len(premio["fotos_url"]) == 2
        for n, url in enumerate(premio["fotos_url"], start=1):
            r = cliente.get(url)  # sin sesión
            assert r.status_code == 200 and r.content == imagen[orden, n]
    assert [cliente.get(u).content for u in ficha["fotos_url"]] == [imagen[k] for k in sorted(imagen)]
    base = f"/rifas/{rifa.codigo}"
    assert cliente.get(f"{base}/portada").content == imagen[1, 1]
    for mala in ("fotos/0", "fotos/5", "premios/1/fotos/3", "premios/9/fotos/1"):
        r = cliente.get(f"{base}/{mala}")
        assert r.status_code == 404 and r.json()["error"]["codigo"] == "FOTO_NO_ENCONTRADA", mala
    rifa.estado = EstadoRifa.BORRADOR
    db.commit()
    assert cliente.get(ficha["fotos_url"][0]).status_code == 404
