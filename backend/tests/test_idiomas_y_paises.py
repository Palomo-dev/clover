"""Idiomas y países: qué idioma sale en cada petición, catálogos y errores traducidos, países y textos legales."""

import ast
import importlib.util
import re
from datetime import date
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core import idiomas
from app.core.semilla_catalogo import sembrar_nucleo
from app.core.traducciones.errores import ARMADOS, ERRORES, FRAGMENTOS, POR_CODIGO
from app.documentos import legales
from app.documentos.legales_traducidos import AVISO, TRADUCIDOS
from app.modulos.acceso.modelos import Usuario
from app.modulos.internacional import textos
from app.modulos.internacional.modelos import AceptacionLegal, TextoLegal
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, en_bogota, ir_a

EN = {"Accept-Language": "en-US,en;q=0.9,es;q=0.5"}
PT = {"Accept-Language": "pt-BR"}


# ---- Qué idioma ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("cabecera", "idioma"),
    [
        (None, "es"),
        ("", "es"),
        ("en", "en"),
        ("pt-BR,pt;q=0.9", "pt"),
        ("fr,en;q=0.4,pt;q=0.8", "pt"),
        ("de,fr", "es"),
        ("en;q=0,pt;q=nada", "es"),
        ("*", "es"),
        (";;;,=," * 500, "es"),
    ],
)
def test_negociar(cabecera, idioma):
    assert idiomas.negociar(cabecera) == idioma


def test_la_preferencia_guardada_manda_sobre_la_cabecera(cliente, db):
    _u, token = crear_usuario(db)
    h = cabeceras(token)
    falta = "/rifas/RF-99999"
    assert cliente.get(falta, headers=h).json()["error"]["mensaje"] == "No encontramos esa rifa."
    r = cliente.get(falta, headers={**h, **EN})
    assert r.json()["error"] == {
        "codigo": "RIFA_NO_ENCONTRADA",
        "mensaje": "We couldn't find that raffle.",
        "detalles": {},
    }
    assert r.headers["content-language"] == "en" and "Accept-Language" in r.headers["vary"]

    r = cliente.patch("/usuarios/yo", headers=h, json={"idioma": "pt"})
    assert r.status_code == 200 and (r.json()["idioma"], r.json()["pais"]) == ("pt", "CO")
    assert cliente.get("/usuarios/yo", headers=h).json()["idioma"] == "pt"
    assert cliente.get(falta, headers={**h, **EN}).json()["error"]["mensaje"] == "Não encontramos essa rifa."
    # Quitarla vuelve a dejar la decisión al teléfono.
    cliente.patch("/usuarios/yo", headers=h, json={"idioma": None})
    assert cliente.get(falta, headers={**h, **EN}).json()["error"]["mensaje"] == "We couldn't find that raffle."


def test_idioma_y_pais_son_distintos_y_solo_colombia_esta_activa(cliente, db):
    _, token = crear_usuario(db)
    h = cabeceras(token)
    r = cliente.patch("/usuarios/yo", headers=h, json={"idioma": "en", "pais": "co"})
    assert (r.json()["idioma"], r.json()["pais"]) == ("en", "CO")
    for pais in ("BR", "ZZ"):
        r = cliente.patch("/usuarios/yo", headers=h, json={"pais": pais})
        assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAIS_NO_DISPONIBLE"
        assert r.json()["error"]["mensaje"] == "Clover isn't available in that country yet."
        assert r.json()["error"]["detalles"]["disponibles"] == ["CO"]
    r = cliente.patch("/usuarios/yo", headers=h, json={"idioma": "fr"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "IDIOMA_NO_DISPONIBLE"


def test_errores_de_datos_y_sin_sesion_tambien_salen_traducidos(cliente):
    r = cliente.get("/usuarios/yo", headers=EN)
    assert r.status_code == 401 and r.json()["error"]["mensaje"] == "Sign in again to continue."
    r = cliente.post("/acceso/codigos", headers=PT, json={})
    assert r.json()["error"]["codigo"] == "DATOS_INVALIDOS" and r.json()["error"]["mensaje"].startswith("Confira")
    r = cliente.get("/no-existe", headers=PT)
    assert r.json()["error"]["mensaje"] == "Não encontramos o que você procura."


def test_lo_que_no_esta_traducido_sale_en_espanol(cliente):
    assert idiomas.mensaje("Una frase nueva que nadie tradujo.", "en", "OTRO") == (
        "Una frase nueva que nadie tradujo.",
        "es",
    )
    assert idiomas.nombre("Categoría recién creada", "pt") == "Categoría recién creada"


def test_los_montos_dicen_su_moneda():
    es = "En esta rifa la compra mínima es de 5 boletos ($ 10.000). Llevas 2: elige 3 más."
    assert idiomas.mensaje(es, "es")[0] == es
    assert "($ 10.000 COP)" in idiomas.mensaje(es, "en")[0]
    assert "($ 10.000 COP)" in idiomas.mensaje(es, "pt")[0]


def test_numeros_que_ya_no_estan_disponibles(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100)
    url = f"/rifas/{rifa.codigo}/reservas"
    assert cliente.post(url, json={"numeros": [4, 5]}).status_code == 201
    r = cliente.post(url, json={"numeros": [4, 6]}, headers=EN)
    m = r.json()["error"]["mensaje"]
    assert m.startswith("Someone else reserved") and "Do you want to reserve only" in m, m


# ---- Las traducciones no se desactualizan ---------------------------------------------------------------------


def _textos_del_codigo() -> set[str]:
    salida: set[str] = set()
    for archivo in (Path(__file__).parents[1] / "app").rglob("*.py"):
        if "traducciones" in archivo.parts:
            continue
        for n in ast.walk(ast.parse(archivo.read_text("utf-8"))):
            if isinstance(n, ast.Constant) and isinstance(n.value, str):
                salida.add(n.value)
            elif isinstance(n, ast.JoinedStr):
                salida.add("".join(v.value if isinstance(v, ast.Constant) else "{}" for v in n.values))
    return salida


def test_cada_traduccion_corresponde_a_un_mensaje_que_existe():
    sobran = sorted(set(ERRORES) - _textos_del_codigo())
    assert not sobran, f"Estos mensajes cambiaron en el código: actualiza app/core/traducciones/errores.py: {sobran}"


def test_cada_traduccion_usa_los_mismos_datos():
    for es, traducidos in (ERRORES | ARMADOS).items():
        esperados = {str(i) for i in range(es.count("{}"))}
        for t in traducidos:
            assert t.strip() and set(re.findall(r"\{(\d)\}", t)) == esperados, (es, t)


def test_nunca_se_traduce_como_legal_ni_autorizada():
    todos = [t for d in (ERRORES, ARMADOS, FRAGMENTOS, POR_CODIGO) for par in d.values() for t in par]
    assert not [t for t in todos if re.search(r"\b(legal raffle|officially|rehearsal|oficial)\b", t, re.I)]


# ---- Catálogos --------------------------------------------------------------------------------------------------


def test_catalogos_traducidos_con_codigos_iguales(cliente):
    es = cliente.get("/categorias/catalogo").json()
    en = cliente.get("/categorias/catalogo", headers=EN)
    assert en.headers["content-language"] == "en"
    en = en.json()
    assert [c["codigo"] for c in es["categorias"]] == [c["codigo"] for c in en["categorias"]]
    assert [g["codigo"] for g in es["grupos"]] == [g["codigo"] for g in en["grupos"]]
    nombres = {c["codigo"]: c for c in en["categorias"]}
    assert (nombres["motos"]["nombre"], nombres["celulares"]["grupo_nombre"]) == ("Motorcycles", "Tech")
    assert "Eletrodomésticos" in cliente.get("/categorias", headers=PT).json()
    assert {x["dia"] for x in cliente.get("/loterias", headers=EN).json()} <= {
        idiomas.nombre(d, "en") for d in ("lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos")
    }
    festivos = cliente.get("/calendario/festivos", params={"anio": 2030}, headers=EN).json()
    assert {"fecha": "2030-12-25", "nombre": "Christmas Day"} in festivos
    assert not [f for f in festivos if f["nombre"] in ("Navidad", "Año Nuevo")]


def test_lista_y_ficha_traducen_la_categoria_y_filtran_por_ella(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    [es] = cliente.get("/rifas", params={"todas": True}).json()["items"]
    [en] = cliente.get(
        "/rifas", params={"todas": True, "categoria": idiomas.nombre(es["categoria"], "en")}, headers=EN
    ).json()["items"]
    assert en["categoria"] == idiomas.nombre(es["categoria"], "en") != es["categoria"]
    assert en["categoria_codigo"] == es["categoria_codigo"] and en["moneda"] == es["moneda"] == "COP"
    assert en["nombre"] == es["nombre"]  # lo que escribió el rifador no se traduce
    ficha = cliente.get(f"/rifas/{rifa.codigo}", headers=EN).json()
    assert ficha["categoria"] == en["categoria"] and ficha["moneda"] == "COP"
    r = cliente.get("/rifas", params={"todas": True, "categorias": en["categoria"]}, headers=EN)
    assert r.json()["total"] == 1


def test_intereses_por_nombre_traducido(cliente, db):
    _, token = crear_usuario(db)
    r = cliente.patch("/usuarios/yo", headers=cabeceras(token), json={"intereses": ["Motorcycles", "Tech"]})
    assert r.json()["intereses"] == ["motos", "tecnologia"], r.text


def test_reserva_dice_la_moneda(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, cantidad=100)
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", json={"numeros": [1]}).json()
    assert r["moneda"] == "COP"
    d = cliente.get(f"/reservas/{r['id']}", headers={"X-Token-Reserva": r["token_reserva"]}).json()
    assert d["moneda"] == d["compra"]["moneda"] == "COP"


# ---- Países --------------------------------------------------------------------------------------------------------


def test_paises_e_idiomas(cliente):
    p = {x["codigo"]: x for x in cliente.get("/paises", headers=EN).json()}
    assert [c for c, x in p.items() if x["activo"]] == ["CO"]
    co = p["CO"]
    assert (co["moneda"], co["moneda_decimales"], co["zona_horaria"], co["idioma_legal"]) == (
        "COP",
        0,
        "America/Bogota",
        "es",
    )
    assert p["BR"]["nombre"] == "Brazil"
    assert (co["linea_ayuda"], p["BR"]["linea_ayuda"], p["MX"]["linea_ayuda"]) == ("106", "188", "800 911 2000")
    assert [i["codigo"] for i in cliente.get("/idiomas").json()] == ["es", "en", "pt"]
    e = cliente.get("/entorno").json()
    assert (e["pais"], e["moneda"], e["idiomas"]) == ("CO", "COP", ["es", "en", "pt"])


def test_la_autoridad_solo_sale_en_el_panel(cliente, db):
    r = cliente.get("/paises")
    assert "Coljuegos" not in r.text and not [x for x in r.json() if "autoridad" in x]
    _, comprador = crear_usuario(db)
    assert cliente.get("/admin/configuracion/paises").status_code == 401
    assert cliente.get("/admin/configuracion/paises", headers=cabeceras(comprador)).status_code == 403
    _, admin = crear_admin(db)
    p = {
        x["codigo"]: x["autoridad"] for x in cliente.get("/admin/configuracion/paises", headers=cabeceras(admin)).json()
    }
    assert p["CO"] == "Coljuegos" and p["BR"] is None


def test_un_pais_sin_autoridad_no_se_activa(db):
    with pytest.raises(IntegrityError, match="activo_con_autoridad"):
        db.execute(text("UPDATE paises SET activo = true WHERE codigo = 'BR'"))
    db.rollback()


# ---- Textos legales ----------------------------------------------------------------------------------------------


def test_texto_legal_por_idioma(cliente):
    es = cliente.get("/textos-legales/terminos").json()
    assert es["vale"] is True and es["aviso"] is None and es["version"] == legales.VERSION.isoformat()
    for h, titulo in ((EN, "Terms and conditions"), (PT, "Termos e condições")):
        t = cliente.get("/textos-legales/terminos", headers=h).json()
        assert t["titulo"] == titulo and t["vale"] is False and "Spanish" in t["aviso"] + "Spanish" * (h is PT)
        assert t["revision"] == "por_revisar" and len(t["puntos"]) == len(es["puntos"])
        assert t["huella"] != es["huella"]
    r = cliente.get("/textos-legales/terminos", params={"idioma": "es"}, headers=EN).json()
    assert r["idioma"] == "es" and r["revision_texto"] == "Por revisar por abogado"
    assert cliente.get("/textos-legales/terminos", params={"pais": "BR"}).status_code == 404
    assert cliente.get("/textos-legales/terminos", params={"version": "1999-01-01"}).status_code == 404


def test_las_traducciones_legales_tienen_los_mismos_puntos():
    assert set(TRADUCIDOS) == set(AVISO) == {"en", "pt"}
    for traducidos in TRADUCIDOS.values():
        assert set(traducidos) == set(legales.TEXTOS)
        for clave, (_, corto, puntos) in traducidos.items():
            assert len(corto) == len(legales.TEXTOS[clave][1]) and len(puntos) == len(legales.TEXTOS[clave][2])


def test_si_cambia_un_texto_legal_sube_la_version():
    """Hay personas que aceptaron la versión publicada: el texto de una versión no se edita."""
    from app.modulos.internacional.textos import filas_base

    publicadas = {
        "2026-12-01": {
            "terminos": "77342d6912b2c77c",
            "terminos-rifadores": "cface0a8d9b6638c",
            "politica-datos": "67568315df25ad98",
        },
        "2026-12-26": {
            "terminos": "878b792cc8ae56ca",
            "terminos-rifadores": "feefda4f7ba5dbd8",
            "politica-datos": "67568315df25ad98",
        },
        "2026-12-28": {
            "terminos": "878b792cc8ae56ca",
            "terminos-rifadores": "feefda4f7ba5dbd8",
            "politica-datos": "b2a052d01315f3ac",
        },
    }
    actuales = {f["clave"]: f["huella"][:16] for f in filas_base() if f["idioma"] == "es"}
    assert publicadas.get(legales.VERSION.isoformat()) == actuales, (
        "Cambió un texto legal: sube `VERSION` en app/documentos/legales.py y agrega aquí sus huellas."
    )


DATOS = {
    "nombres": "Ana",
    "apellidos": "Ruiz",
    "tipo_documento": "cc",
    "numero_documento": "1020304050",
    "mayor_de_edad": True,
    "acepta_terminos": True,
    "autoriza_datos": True,
}


def test_queda_que_version_acepto_cada_persona(cliente, db):
    u, token = crear_usuario(db, datos_completos=False)
    h = {**cabeceras(token), **EN}
    assert cliente.put("/usuarios/yo/datos", headers=h, json=DATOS).status_code == 200
    r = cliente.get("/usuarios/yo/textos-legales", headers=h).json()
    assert {(a["clave"], a["idioma"], a["version"]) for a in r["aceptados"]} == {
        ("terminos", "en", legales.VERSION.isoformat()),
        ("politica-datos", "en", legales.VERSION.isoformat()),
    }
    assert r["pendientes"] == [] and all(a["aceptado_en"] for a in r["aceptados"])
    # Repetir el paso no duplica ni cambia la fecha.
    cliente.put("/usuarios/yo/datos", headers=h, json=DATOS)
    assert len(db.scalars(select(AceptacionLegal).where(AceptacionLegal.usuario_id == u.id)).all()) == 2


def test_aceptar_una_version_nueva(cliente, db):
    _u, token = crear_usuario(db)
    h = cabeceras(token)
    url = "/usuarios/yo/textos-legales"
    # Quien aceptó antes de que se guardara la versión la tiene pendiente: no se inventa.
    assert [p["clave"] for p in cliente.get(url, headers=h).json()["pendientes"]] == ["terminos", "politica-datos"]
    r = cliente.post(url, headers=h, json={"clave": "terminos", "version": "2020-01-01"})
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "TEXTO_CON_OTRA_VERSION"
    cuerpo = {"clave": "terminos", "version": r.json()["error"]["detalles"]["version"]}
    primera = cliente.post(url, headers=h, json=cuerpo)
    assert primera.status_code == 201, primera.text
    assert cliente.post(url, headers=h, json=cuerpo).json() == primera.json()
    assert [p["clave"] for p in cliente.get(url, headers=h).json()["pendientes"]] == ["politica-datos"]
    assert cliente.get(url).status_code == 401


def test_el_catalogo_base_deja_los_textos_obligatorios(db):
    """Sin los datos de ejemplo: es lo que corre `scripts.migrar` en producción."""
    db.execute(text("DELETE FROM textos_legales"))
    sembrar_nucleo(db)
    db.commit()
    hay = set(db.execute(select(TextoLegal.clave, TextoLegal.idioma).where(TextoLegal.pais == "CO")).tuples())
    assert {(c, "es") for c in (*textos.DE_COMPRADORES, *textos.DE_RIFADORES)} <= hay


def test_la_migracion_sola_deja_los_textos_obligatorios(db):
    """Una base que solo se migró, sin semilla, tiene que dejar registrarse."""
    ruta = Path(__file__).parents[1] / "alembic" / "versions" / "0033_textos_legales_de_base.py"
    espec = importlib.util.spec_from_file_location("m0033", ruta)
    modulo = importlib.util.module_from_spec(espec)
    espec.loader.exec_module(modulo)
    db.execute(text("DELETE FROM textos_legales"))
    with Operations.context(MigrationContext.configure(db.connection())):
        modulo.upgrade()
        modulo.upgrade()  # repetirla no duplica
    db.commit()
    hay = [tuple(f) for f in db.execute(select(TextoLegal.clave, TextoLegal.idioma).where(TextoLegal.pais == "CO"))]
    assert len(hay) == len(set(hay)) == len(textos.filas_base())
    assert {(c, "es") for c in (*textos.DE_COMPRADORES, *textos.DE_RIFADORES)} <= set(hay)


def test_antes_de_la_primera_fecha_vale_la_primera_version(cliente, db):
    """El reloj de ensayo puede estar antes de `vigente_desde`: el registro no puede fallar por eso."""
    ir_a(en_bogota(date(2025, 3, 3), "10:15"))
    _, token = crear_usuario(db, datos_completos=False)
    assert cliente.put("/usuarios/yo/datos", headers=cabeceras(token), json=DATOS).status_code == 200
    r = cliente.get("/usuarios/yo/textos-legales", headers=cabeceras(token)).json()
    assert len(r["aceptados"]) == 2 and r["pendientes"] == []


def test_una_traduccion_atrasada_no_pasa_por_la_vigente(cliente, db):
    es = db.scalar(select(TextoLegal).where(TextoLegal.clave == "terminos", TextoLegal.idioma == "es"))
    nueva = TextoLegal(
        clave="terminos",
        pais="CO",
        idioma="es",
        version="prueba-2",
        titulo=es.titulo,
        contenido=es.contenido,
        huella="0" * 64,
        revision="por_revisar",
        vigente_desde=es.vigente_desde,
    )
    db.add(nueva)
    db.commit()
    try:
        t = cliente.get("/textos-legales/terminos", headers=EN).json()
        assert (t["idioma"], t["version"], t["vale"]) == ("es", "prueba-2", True)
    finally:
        db.delete(nueva)
        db.commit()


def test_la_cuenta_eliminada_conserva_la_prueba_y_pierde_la_preferencia(cliente, db):
    u, token = crear_usuario(db, datos_completos=False)
    h = cabeceras(token)
    cliente.put("/usuarios/yo/datos", headers=h, json=DATOS)
    cliente.patch("/usuarios/yo", headers=h, json={"idioma": "en"})
    assert cliente.delete("/usuarios/yo", headers=h).status_code in (200, 204)
    db.expire_all()
    assert db.get(Usuario, u.id).idioma is None
    assert len(db.scalars(select(AceptacionLegal).where(AceptacionLegal.usuario_id == u.id)).all()) == 2


# ---- «Avísame cuando abran» ----------------------------------------------------------------------------------


def test_avisame_cuando_abran_se_guarda_una_vez_se_quita_y_se_cuenta(cliente, db):
    from app.modulos.avisos.negocio import cuenta_eliminada

    personas = [crear_usuario(db) for _ in range(3)]
    base = "/usuarios/yo/avisos-de-paises"
    assert cliente.get(base).status_code == 401 and cliente.put(f"{base}/BR").status_code == 401
    for _u, token in personas:
        for codigo in ("br", "BR"):  # dos toques: una sola vez
            assert cliente.put(f"{base}/{codigo}", headers=cabeceras(token)).json() == {"paises": ["BR"]}
    h = cabeceras(personas[0][1])
    assert cliente.put(f"{base}/MX", headers=h).json() == {"paises": ["BR", "MX"]}
    for _ in range(2):
        assert cliente.delete(f"{base}/BR", headers=h).json() == {"paises": ["MX"]}
    assert cliente.get(base, headers=h).json() == {"paises": ["MX"]}
    r = cliente.put(f"{base}/CO", headers=h)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PAIS_YA_ACTIVO"
    r = cliente.put(f"{base}/ZZ", headers=h)
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "PAIS_NO_ENCONTRADO"

    _, admin = crear_admin(db)
    cuantos = lambda: {  # noqa: E731
        x["codigo"]: x["interesados"]
        for x in cliente.get("/admin/configuracion/paises", headers=cabeceras(admin)).json()
    }
    assert cuantos() == {"CO": 0, "BR": 2, "MX": 1, "EC": 0, "PE": 0, "US": 0}
    assert all("interesados" not in x for x in cliente.get("/paises").json())
    cuenta_eliminada(db, {"usuario_id": str(personas[1][0].id)})
    db.commit()
    assert cuantos()["BR"] == 1


def test_cuando_el_pais_abre_le_llega_una_vez_a_quien_lo_pidio(cliente, db):
    from app.core import eventos
    from app.modulos.internacional.modelos import Pais
    from tests.avisos.ayudas import mover, titulos

    (ana, token), (beto, _t) = crear_usuario(db), crear_usuario(db)
    cliente.put("/usuarios/yo/avisos-de-paises/BR", headers=cabeceras(token))
    cambio = {"seccion": "pais", "objeto": "BR"}
    eventos.publicar(db, "configuracion.cambio_aplicado", cambio)  # cambió algo, pero sigue cerrado
    db.commit()
    mover(db)
    assert not titulos(db, ana, "pais_abierto")
    brasil = db.get(Pais, "BR")
    brasil.autoridad, brasil.activo = "Autoridad de ejemplo", True
    try:
        for _ in range(2):
            eventos.publicar(db, "configuracion.cambio_aplicado", cambio)
            db.commit()
            mover(db)
        assert titulos(db, ana, "pais_abierto") == ["Clover ya está en Brasil"]
        assert not titulos(db, beto, "pais_abierto")
    finally:
        brasil.autoridad, brasil.activo = None, False  # es del catálogo: queda como estaba
        db.commit()
