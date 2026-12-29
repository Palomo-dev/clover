"""La factura en la rifa, en el semáforo y en el asistente, con el lector de verdad."""

import pytest

from app.modulos.archivos.modelos import Archivo
from app.modulos.identidad import papel
from app.modulos.revision_automatica import motor
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EvidenciaRifa
from tests.asistente.conftest import bloques, confirmar, conversar, preguntar
from tests.fabricas import NEVERA, TELEVISOR, cabeceras, crear_combo, crear_rifa, crear_rifador
from tests.identidad import papeles as f

pytestmark = pytest.mark.usefixtures("de_verdad")
VIN = "9FKRH0710T2000123"


@pytest.fixture(autouse=True)
def _olvidar(_limpio) -> None:
    papel.olvidar()


def _subir(cliente, h, contenido: bytes) -> str:
    archivo = {"archivo": ("factura.pdf", contenido, "application/pdf")}
    r = cliente.post("/archivos", headers=h, data={"proposito": "evidencia"}, files=archivo)
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def _rifador(db):
    rifador, token = crear_rifador(db)
    db.get(PerfilRifador, rifador.id).nit = "900123456-8"
    return rifador, token


@pytest.fixture
def armada(cliente, db):
    rifador, token = _rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    db.query(EvidenciaRifa).filter(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo != "foto").delete()
    db.commit()
    return rifa, token, cabeceras(token)


def _guardar(cliente, h, rifa, tipo: str, ref: str, **datos):
    cuerpo = {"tipo": tipo, "archivo_ref": ref, "datos": datos}
    return cliente.post(f"/rifador/rifas/{rifa.codigo}/evidencias", headers=h, json=cuerpo)


def _estados(lectura) -> dict[str, str]:
    return {r["clave"]: r["estado"] for r in lectura["revisiones"]}


def _chequeo(db, rifa):
    from app.modulos.rifadores import requisitos
    from app.modulos.rifas import premios, servicio

    db.expire_all()
    evs = servicio.evidencias(db, rifa.id)
    ctx = premios.contexto(db, rifa, servicio.params_rifa(db, rifa), requisitos.perfil(db, rifa.rifador_id), evs)
    return {c["clave"]: c for c in premios.chequear(ctx, premios.de_rifa(db, rifa.id)[0])}


def test_se_lee_al_subirla_y_se_guarda_con_la_rifa(cliente, db, armada) -> None:
    rifa, _, h = armada
    ref = _subir(cliente, h, f.factura())
    url = f"/rifador/rifas/{rifa.codigo}/factura/lectura"
    leida = cliente.post(url, headers=h, json={"archivo_ref": ref, "serial": VIN}).json()["lectura"]
    assert leida["numero"] == "FE-1234" and leida["total"] == 32_000_000 and leida["serial"] == VIN
    assert set(_estados(leida).values()) == {"coincide"} and leida["enlace_dian"].endswith(f.CUFE)
    assert "con" not in leida

    guardada = _guardar(cliente, h, rifa, "factura", ref)
    assert guardada.status_code == 201, guardada.text
    assert "serial" not in _estados(guardada.json()["lectura"])  # todavía no lo escribe
    assert _guardar(cliente, h, rifa, "serial", "s.jpg", vin=VIN[:-1] + "9").status_code == 201
    c = _chequeo(db, rifa)
    assert c["factura"]["dato"] == "Factura a nombre de Motos del Valle S.A.S." and not c["factura"]["por_confirmar"]
    assert c["factura_serial"]["cumple"] is False
    assert _guardar(cliente, h, rifa, "serial", "s.jpg", vin=VIN).status_code == 201
    assert _chequeo(db, rifa)["factura_serial"]["cumple"] is True


def test_de_otra_empresa_no_pasa(cliente, db, armada) -> None:
    rifa, _, h = armada
    ref = _subir(cliente, h, f.factura("COMERCIALIZADORA AJENA LTDA", "NIT: 811222333-4"))
    r = _guardar(cliente, h, rifa, "factura", ref)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "FACTURA_A_NOMBRE_DE_OTRO"
    assert not db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id, tipo="factura").count()


def test_lo_que_no_es_una_factura_se_borra(cliente, db, armada) -> None:
    rifa, _, h = armada
    ref = _subir(cliente, h, f.banco())
    r = _guardar(cliente, h, rifa, "factura", ref)
    assert r.status_code == 422 and r.json()["error"]["detalles"]["motivo"] == "otro_documento"
    db.expire_all()
    assert db.query(Archivo).filter_by(referencia=ref).one().eliminado_en is not None


def test_otro_valor_se_dice_y_lo_decide_una_persona(cliente, db, armada) -> None:
    rifa, _, h = armada
    r = _guardar(cliente, h, rifa, "factura", _subir(cliente, h, f.factura(total=30_500_000)))
    assert r.status_code == 201 and _estados(r.json()["lectura"])["valor"] == "no_coincide"
    c = _chequeo(db, rifa)["factura_valor"]
    assert c["cumple"] is False and c["dato"] == "Dice $ 30.500.000" and c["falta"] is None


def test_sin_leer_no_dice_que_esta_a_su_nombre(cliente, db, armada) -> None:
    rifa, _, h = armada
    assert _guardar(cliente, h, rifa, "factura", "f.pdf").status_code == 201  # un nombre de muestra: nada que abrir
    c = _chequeo(db, rifa)["factura"]
    assert c["por_confirmar"] is True and c["dato"] == "Sin leer: confirma a nombre de quién está"


def test_el_semaforo_vuelve_a_comparar_si_cambio_el_premio(cliente, db, armada) -> None:
    rifa, _, h = armada
    _guardar(cliente, h, rifa, "factura", _subir(cliente, h, f.factura()))
    db.expire_all()
    factura = db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id, tipo="factura").one()
    from app.modulos.rifas import facturas, premios

    premio = premios.de_rifa(db, rifa.id)[0]
    assert facturas.al_dia(db, rifa, premio, factura, "") is False
    rifa.valor_premio = 20_000_000
    db.commit()
    premio = premios.de_rifa(db, rifa.id)[0]
    assert facturas.al_dia(db, rifa, premio, factura, "") is True
    assert facturas.estados(factura)["valor"]["estado"] == "no_coincide"
    assert motor.facturas is facturas


def test_en_un_combo_cada_factura_es_de_su_premio(cliente, db) -> None:
    rifador, token = _rifador(db)
    rifa = crear_combo(db, rifador, [NEVERA, TELEVISOR], estado="borrador")
    h = cabeceras(token)
    from app.modulos.rifas import premios

    comprado = premios.de_rifa(db, rifa.id)[0]
    ref = _subir(cliente, h, f.factura(producto=comprado.nombre.upper(), serial=None, total=comprado.valor))
    cuerpo = {"tipo": "factura", "archivo_ref": ref}
    url = f"/rifador/rifas/{rifa.codigo}"
    sin_premio = cliente.post(f"{url}/factura/lectura", headers=h, json={"archivo_ref": ref})
    assert sin_premio.status_code == 422 and sin_premio.json()["error"]["codigo"] == "PREMIO_REQUERIDO"
    r = cliente.post(f"{url}/premios/{comprado.id}/evidencias", headers=h, json=cuerpo)
    assert r.status_code == 201, r.text
    assert set(_estados(r.json()["lectura"]).values()) == {"coincide"}


def test_el_asistente_muestra_lo_leido(cliente, db, armada) -> None:
    rifa, token, h = armada
    ref = _subir(cliente, h, f.factura(total=30_500_000))
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Lee mi factura", [ref]).json()
    [det] = bloques(m, "datos_detectados")
    filas = {x["etiqueta"]: x for x in det["filas"]}
    assert det["extraccion"] == "leida" and filas["A nombre de"]["estado"] == "coincide"
    assert filas["Valor con IVA"]["valor"] == "$ 30.500.000" and filas["Valor con IVA"]["estado"] == "revisar"
    assert confirmar(cliente, token, det["accion_id"]).status_code == 200
    db.expire_all()
    ev = db.query(EvidenciaRifa).filter_by(rifa_id=rifa.id, tipo="factura").one()
    assert ev.archivo_ref == ref and ev.lectura["total"] == 30_500_000


def test_el_asistente_dice_por_que_no_sirve(cliente, db, armada) -> None:
    rifa, token, h = armada
    ref = _subir(cliente, h, f.banco())
    conv = conversar(cliente, token, "rifadores", {"rifa_codigo": rifa.codigo})
    m = preguntar(cliente, token, conv, "Lee mi factura", [ref]).json()
    assert m["texto"].startswith("Ese documento no es una factura") and not bloques(m, "datos_detectados")
