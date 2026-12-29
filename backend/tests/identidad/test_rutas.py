"""Las rutas y los tres flujos que usan el lector y el rostro: registro, entrega del premio y alta de rifadores."""

import pytest
from sqlalchemy import select, text

from app.core.errores import SinPermiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos.modelos import Archivo
from app.modulos.dinero_entrega import entregas
from app.modulos.dinero_entrega.modelos import Entrega
from app.modulos.identidad import fotos, rostro, vida
from app.modulos.identidad.modelos import PruebaVida
from app.modulos.rifadores.modelos import VerificacionIdentidad
from tests.dinero_entrega import ayudas as premios
from tests.fabricas import cabeceras, crear_usuario
from tests.identidad import fabrica as f
from tests.identidad.test_lectura import CHICA, _foto, _papel

pytestmark = pytest.mark.usefixtures("de_verdad")


def subir(cliente, h: dict[str, str], foto: bytes, proposito: str = "identidad") -> str:  # type: ignore[no-untyped-def]
    r = cliente.post(
        "/archivos", data={"proposito": proposito}, files={"archivo": ("f.jpg", foto, "image/jpeg")}, headers=h
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def vigente(db, ref: str) -> bool:  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.scalar(select(Archivo).where(Archivo.referencia == ref)).eliminado_en is None


def empezar(cliente, h) -> dict:  # type: ignore[no-untyped-def]
    r = cliente.post("/identidad/rostro", json={"biometria_autorizada": True}, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def paso(cliente, h, prueba: dict, foto: bytes, cual: str | None = None):  # type: ignore[no-untyped-def]
    ref = subir(cliente, h, foto)
    cuerpo = {"paso": cual or prueba["siguiente"], "archivo": ref}
    return cliente.post(f"/identidad/rostro/{prueba['id']}/pasos", json=cuerpo, headers=h), ref


def prueba_completa(cliente, h) -> str:  # type: ignore[no-untyped-def]
    p = empezar(cliente, h)
    while p["siguiente"]:
        r, _ = paso(cliente, h, p, f.selfie(p["siguiente"]))
        assert r.status_code == 200, r.text
        p = r.json()
    assert p["estado"] == "completa" and p["selfie_ref"]
    return p["selfie_ref"]


# ---- Un lado de la cédula ----------------------------------------


def test_revisar_un_lado_apenas_se_toma(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t = crear_usuario(db)
    h = cabeceras(t)
    buena = subir(cliente, h, _foto("digital_frente"))
    r = cliente.post("/identidad/documento/lado", json={"archivo": buena, "lado": "frente"}, headers=h)
    assert r.status_code == 200 and r.json()["sirve"] is True and vigente(db, buena)
    mala = subir(cliente, h, _papel("Factura de venta", "Total $ 45.000", "Gracias por su compra"))
    r = cliente.post("/identidad/documento/lado", json={"archivo": mala, "lado": "frente"}, headers=h)
    e = r.json()["error"]
    assert r.status_code == 422 and e["codigo"] == "DOCUMENTO_NO_SIRVE"
    assert e["detalles"] == {"motivo": "no_es_cedula", "lado": "frente", "titulo": "No vemos una cédula"}
    assert not vigente(db, mala)  # la foto que no sirve no se queda guardada
    nota = db.execute(text("SELECT datos::text FROM eventos_auditoria WHERE accion='identidad.documento_no_sirvio'"))
    assert "no_es_cedula" in nota.scalar_one()
    # La foto de otra persona no se puede revisar.
    _, otra = crear_usuario(db)
    r = cliente.post("/identidad/documento/lado", json={"archivo": buena, "lado": "frente"}, headers=cabeceras(otra))
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_INVALIDO"


def test_el_registro_lee_la_cedula_de_verdad(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t = crear_usuario(db, datos_completos=False)
    h = cabeceras(t)
    fotos = [subir(cliente, h, _foto(f"amarilla_{x}"), "documento_registro") for x in ("frente", "respaldo")]
    r = cliente.post("/cuenta/jugador/lecturas", json={"archivos": fotos}, headers=h)
    assert r.status_code == 201, r.text
    campos = {c["campo"]: c for c in r.json()["campos"]}
    assert campos["numero_documento"]["valor"] == "1017234567"
    assert campos["numero_documento"]["fuente"] == "codigo_barras"
    assert campos["tipo_documento"]["valor"] == "cc"
    assert campos["expedicion_municipio"]["valor"] == "05266"
    assert campos["vencimiento_documento"]["valor"] is None  # la de ciudadanía no lo pide
    # Solo el frente no alcanza: se pide el otro lado y no se inventa nada.
    solo = subir(cliente, h, _foto("amarilla_frente"), "documento_registro")
    r = cliente.post("/cuenta/jugador/lecturas", json={"archivos": [solo]}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["motivo"] == "falta_respaldo"
    assert not vigente(db, solo)


# ---- Prueba de vida ----------------------------------------


def test_prueba_de_vida_paso_a_paso(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t = crear_usuario(db)
    h = cabeceras(t)
    r = cliente.post("/identidad/rostro", json={"biometria_autorizada": False}, headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "BIOMETRIA_SIN_AUTORIZAR"
    p = empezar(cliente, h)
    assert p["pasos"][0] == p["siguiente"] == "frente"
    assert sorted(p["pasos"]) == ["cerca", "derecha", "frente", "izquierda"]

    def falla(foto: bytes, motivo: str) -> None:
        r, ref = paso(cliente, h, p, foto)
        assert r.status_code == 422, r.text
        d = r.json()["error"]["detalles"]
        assert (r.json()["error"]["codigo"], d["motivo"], d["reinicia"]) == ("ROSTRO_NO_SIRVE", motivo, False)
        assert not vigente(db, ref)

    falla(_foto("digital_respaldo"), "sin_rostro")
    falla(f.selfie("izquierda"), "no_de_frente")
    falla(f.selfie(luz=0.12), "oscura")
    falla(f.selfie(grande=0.2), "lejos")
    falla(f.selfie(dos=True), "varias_personas")
    r, frente = paso(cliente, h, p, f.selfie())
    assert r.status_code == 200, r.text
    p = r.json()
    otros = {"izquierda": "derecha", "derecha": "izquierda", "cerca": "frente"}
    motivos = {"cerca": "falta_acercarse"}
    while p["siguiente"]:
        cual = p["siguiente"]
        falla(f.selfie(otros[cual]), motivos.get(cual, "otro_lado"))
        if cual != "cerca":
            falla(f.selfie("frente"), "falta_girar")
        r, ref = paso(cliente, h, p, f.selfie(cual))
        assert r.status_code == 200, r.text
        assert not vigente(db, ref)  # solo se conserva la de frente
        p = r.json()
    assert p["estado"] == "completa" and p["selfie_ref"] == frente and vigente(db, frente)
    r, _ = paso(cliente, h, p, f.selfie(), "frente")
    assert r.status_code == 409


def test_cambiar_de_persona_reinicia_y_nadie_usa_la_prueba_de_otro(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _, t = crear_usuario(db)
    h = cabeceras(t)
    p = empezar(cliente, h)
    _, ajeno = crear_usuario(db)
    assert paso(cliente, cabeceras(ajeno), p, f.selfie())[0].status_code == 404
    r, _ = paso(cliente, h, p, f.selfie("cerca"), "cerca")
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PASO_EQUIVOCADO"
    r, frente = paso(cliente, h, p, f.selfie())
    monkeypatch.setattr(rostro, "semejanza", lambda *_: 0.05)
    p = r.json()
    r, _ = paso(cliente, h, p, f.selfie(p["siguiente"]))
    d = r.json()["error"]["detalles"]
    assert r.status_code == 422 and d["motivo"] == "otra_persona" and d["reinicia"] is True
    assert not vigente(db, frente)


def test_la_prueba_vence_y_empezar_otra_cierra_la_anterior(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t = crear_usuario(db)
    h = cabeceras(t)
    primera = empezar(cliente, h)
    segunda = empezar(cliente, h)
    r, _ = paso(cliente, h, primera, f.selfie())
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "PRUEBA_CERRADA"
    r, frente = paso(cliente, h, segunda, f.selfie())
    db.execute(text("UPDATE ide_pruebas_vida SET vence_en = now() - interval '9 days', creado_en = creado_en"))
    db.commit()
    assert vida.trabajo_vencer(db) == 1
    assert not vigente(db, frente)
    assert {x.estado for x in db.scalars(select(PruebaVida))} == {"vencida"}


# ---- La persona que ganó ----------------------------------------


def _ganador(cliente, db):  # type: ignore[no-untyped-def]
    esc = premios.escenario(cliente, db, vendidos_extra=10)
    premios.sortear(cliente, db, esc)
    return esc, premios.boleto_ganador(cliente, esc)


def _enviar(cliente, h, boleto: str, persona: f.Persona, selfie: str | None):  # type: ignore[no-untyped-def]
    fotos = [f.tomar(g(persona), **CHICA) for g in (f.digital_frente, f.digital_respaldo)]
    refs = [subir(cliente, h, x) for x in fotos]
    return cliente.post(
        f"/premios/{boleto}/verificacion",
        headers=h,
        json={
            "cedula_frente_ref": refs[0],
            "cedula_reverso_ref": refs[1],
            "selfie_ref": selfie or subir(cliente, h, f.selfie()),
            "biometria_autorizada": True,
        },
    )


def _ultima(db):  # type: ignore[no-untyped-def]
    return db.execute(
        text("SELECT resultado, motivo_codigo, documento_ultimos4 FROM de_verificaciones_ganador ORDER BY intento DESC")
    ).first()


def test_quien_gano_con_su_cedula_y_su_rostro(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = _ganador(cliente, db)
    h = esc.laura.h
    suya = f.Persona(numero=esc.laura.u.numero_documento, apellidos=("RESTREPO", "GIL"), nombres=("LAURA", ""))
    # La cédula de otra persona no sirve, aunque sea buena.
    assert _enviar(cliente, h, boleto, f.Persona(), None).status_code == 200
    assert _ultima(db)[:2] == ("rechazada", "cedula_no_coincide")
    # Una selfie cualquiera, sin la prueba de vida, tampoco.
    assert _enviar(cliente, h, boleto, suya, None).status_code == 200
    assert _ultima(db)[:2] == ("rechazada", "prueba_de_vida")
    # Otro rostro.
    monkeypatch.setattr(rostro, "en_vivo", lambda *_: 0.95)
    selfie = prueba_completa(cliente, h)
    parecido = rostro.semejanza
    monkeypatch.setattr(rostro, "semejanza", lambda *_: 0.1)
    assert _enviar(cliente, h, boleto, suya, selfie).status_code == 200
    assert _ultima(db)[:2] == ("rechazada", "selfie_no_coincide")
    # Todo cuadra.
    monkeypatch.setattr(rostro, "semejanza", parecido)
    r = _enviar(cliente, h, boleto, suya, prueba_completa(cliente, h))
    assert r.status_code == 200, r.text
    assert _ultima(db) == ("aprobada", None, suya.numero[-4:])


def test_lo_dudoso_lo_mira_una_persona(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    esc, boleto = _ganador(cliente, db)
    h = esc.laura.h
    suya = f.Persona(numero=esc.laura.u.numero_documento)
    monkeypatch.setattr(rostro, "en_vivo", lambda *_: 0.95)
    selfie = prueba_completa(cliente, h)
    monkeypatch.setattr(rostro, "semejanza", lambda *_: 0.33)
    assert _enviar(cliente, h, boleto, suya, selfie).status_code == 200
    assert _ultima(db)[0] == "en_revision"


# ---- Alta de rifadores ----------------------------------------


@pytest.mark.parametrize(("vivo", "estado"), [(0.95, "aprobada"), (0.02, "en_revision_manual")])
def test_alta_de_rifadores(cliente, db, monkeypatch, vivo: float, estado: str) -> None:  # type: ignore[no-untyped-def]
    from tests.test_rifadores import datos_natural, ingresar_rifadores

    quien = f.Persona(numero="1020304050", apellidos=("GOMEZ", "RUIZ"), nombres=("ANDRES", ""), sexo="M")
    h = ingresar_rifadores(cliente, "andres.gomez@ejemplo.com")
    assert cliente.post("/rifador/registro", headers=h, json=datos_natural()).status_code == 201
    monkeypatch.setattr(rostro, "en_vivo", lambda *_: vivo)
    selfie = prueba_completa(cliente, h)
    refs = [subir(cliente, h, f.tomar(g(quien), **CHICA)) for g in (f.digital_frente, f.digital_respaldo)]
    cuerpo = {
        "cedula_frente_ref": refs[0],
        "cedula_reverso_ref": refs[1],
        "selfie_ref": selfie,
        "biometria_autorizada": True,
    }
    r = cliente.post("/rifador/verificacion", headers=h, json=cuerpo)
    assert r.status_code == 201, r.text
    assert r.json()["estado"] == estado


# ---- Las fotos en el panel ----------------------------------------


def _panel(db, correo: str, rol: str):  # type: ignore[no-untyped-def]
    u, token = crear_usuario(db, (rol,), correo=correo)
    return u, {"Authorization": f"Bearer {token}"}


def _alta_dudosa(cliente, db, monkeypatch):  # type: ignore[no-untyped-def]
    test_alta_de_rifadores(cliente, db, monkeypatch, 0.02, "en_revision_manual")
    return db.scalar(select(VerificacionIdentidad))


def test_quien_revisa_un_perfil_ve_las_fotos_de_verdad(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    v = _alta_dudosa(cliente, db, monkeypatch)
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    d = cliente.get(f"/admin/verificaciones/{v.id}", headers=h).json()
    assert [(x["codigo"], x["estado"]) for x in d["imagenes"]] == [
        ("cedula_frente", "disponible"),
        ("cedula_reverso", "disponible"),
        ("selfie", "disponible"),
    ]
    assert {x["clave"] for x in d["revision_automatica"]["puntajes"]} >= {"rostro", "vida", "documento"}
    r = cliente.get(f"/archivos/{d['imagenes'][0]['referencia']}/contenido", headers=h)
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/")
    assert db.scalar(text("SELECT count(*) FROM eventos_auditoria WHERE accion = 'archivo.consultado'")) == 1
    # Quien no decide perfiles no recibe con qué abrirlas, y quien las subió ya no las puede borrar.
    _, otro = _panel(db, "finanzas@clover.test", "finanzas")
    ajeno = cliente.get(f"/admin/verificaciones/{v.id}", headers=otro)
    assert ajeno.status_code == 403 or all(x["referencia"] is None for x in ajeno.json()["imagenes"])
    assert cliente.get(f"/archivos/{v.selfie_ref}/contenido", headers=otro).status_code == 404
    assert fotos.en_uso(db, v.selfie_ref)
    # Pasadas dos horas la prueba de vida se limpia, pero la selfie enviada se queda.
    db.execute(text("UPDATE ide_pruebas_vida SET completada_en = completada_en - interval '3 hours'"))
    db.commit()
    vida.trabajo_vencer(db)
    assert vigente(db, v.selfie_ref)


def test_nadie_ve_en_el_panel_sus_propias_fotos(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    v = _alta_dudosa(cliente, db, monkeypatch)
    lector, _ = _panel(db, "revisa@clover.test", "operaciones")
    assert {x["estado"] for x in fotos.para_revisar(db, lector, {lector.id}, v, None)} == {"reservada"}


def test_las_fotos_del_alta_se_borran_a_los_90_dias(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    v = _alta_dudosa(cliente, db, monkeypatch)
    refs = [v.cedula_frente_ref, v.cedula_reverso_ref, v.selfie_ref]
    lector, _ = _panel(db, "revisa@clover.test", "operaciones")
    assert fotos.trabajo_borrar(db) == 0
    db.execute(text("UPDATE verificaciones_identidad SET enviada_en = enviada_en - interval '91 days'"))
    db.execute(text("UPDATE archivos SET creado_en = creado_en - interval '91 days'"))
    db.commit()
    assert fotos.trabajo_borrar(db) == 0  # sin decidir, quien la revisa todavía las necesita
    db.execute(text("UPDATE verificaciones_identidad SET estado = 'aprobada'"))
    db.commit()
    assert fotos.trabajo_borrar(db) == 4
    db.expire_all()
    assert not any(vigente(db, x) for x in refs)
    assert {x["estado"] for x in fotos.para_revisar(db, lector, set(), v, v.fotos_borradas_en)} == {"borrada"}
    assert fotos.trabajo_borrar(db) == 0


def test_quien_revisa_al_ganador_ve_sus_fotos(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    test_lo_dudoso_lo_mira_una_persona(cliente, db, monkeypatch)
    codigo = db.scalar(text("SELECT r.codigo FROM rifas r JOIN de_entregas e ON e.rifa_id = r.id"))
    _, h = _panel(db, "revisa@clover.test", "operaciones")
    d = cliente.get(f"/admin/entregas/{codigo}", headers=h).json()
    fotos_ = d["ganador_datos"]["imagenes"]
    assert [x["estado"] for x in fotos_] == ["disponible"] * 3
    assert d["acciones"]["decidir_verificacion"] is True
    assert cliente.get(f"/archivos/{fotos_[2]['referencia']}/contenido", headers=h).status_code == 200
    # Ni quien ganó, si trabaja en Clover, decide lo suyo.
    lector = db.scalar(select(Usuario).join(Entrega, Entrega.ganador_id == Usuario.id))
    with pytest.raises(SinPermiso):
        entregas.decidir_verificacion(db, lector, codigo, {"decision": "aprobar"})
