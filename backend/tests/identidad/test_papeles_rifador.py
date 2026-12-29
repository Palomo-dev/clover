"""El alta del rifador y su cuenta bancaria con el lector de verdad: lo que no cuadra se dice junto al campo."""

from itertools import count

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Parametro
from app.modulos.identidad import papel
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, RenovacionCertificado
from app.modulos.rifadores.servicio import digito_verificacion
from tests.fabricas import cabeceras, crear_admin, crear_rifador, crear_usuario, registrar_cuenta
from tests.identidad import papeles as f

pytestmark = pytest.mark.usefixtures("de_verdad")
NIT, CC, CUENTA = "900123456-8", "1000004821", "12345678901"
_bases = count(901700100)


def _nit() -> str:
    base = str(next(_bases))
    return f"{base}-{digito_verificacion(base)}"


@pytest.fixture(autouse=True)
def _papeles(_limpio, db) -> None:
    """Los bancos de los papeles inventados, en vez de la lista real; y sin recordar lecturas de otra prueba."""
    papel.olvidar()
    db.get(Parametro, "cuenta_bancos").valor = ["Banco Ejemplo", "Banco de Ejemplo Dos", "Cooperativa de Ejemplo"]
    db.commit()


def _subir(cliente, h, contenido: bytes, proposito: str) -> str:
    archivo = {"archivo": ("papel.pdf", contenido, "application/pdf")}
    r = cliente.post("/archivos", headers=h, data={"proposito": proposito}, files=archivo)
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def _borrado(db, ref: str) -> bool:
    db.expire_all()
    return db.scalar(select(Archivo).where(Archivo.referencia == ref)).eliminado_en is not None


def _error(r, codigo: str, campo: str) -> str:
    assert r.status_code == 422, r.text
    e = r.json()["error"]
    assert (e["codigo"], e["detalles"]["campo"]) == (codigo, campo)
    return e["mensaje"]


# ---- Certificado de Cámara en el registro ----


def _registro(cliente, h, contenido: bytes, **cambios: str):
    ref = _subir(cliente, h, contenido, "certificado_camara")
    cuerpo = {
        "tipo_persona": "juridica",
        "razon_social": "Motos del Valle SAS",
        "nit": NIT,
        "representante_nombre": "Laura María Restrepo Gómez",
        "representante_cedula": CC,
        "certificado_camara_ref": ref,
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
        **cambios,
    }
    return cliente.post("/rifador/registro", headers=h, json=cuerpo), ref


def test_registro_lee_el_certificado(cliente, db) -> None:
    u, t = crear_usuario(db, ())
    h, hoy = cabeceras(t), reloj.hoy_bogota()
    bueno = f.camara(fecha=hoy)

    r, ref = _registro(cliente, h, f.banco(fecha=hoy))
    assert "Cámara de Comercio" in _error(r, "CERTIFICADO_NO_SIRVE", "certificado_camara_ref")
    assert _borrado(db, ref)
    r, ref = _registro(cliente, h, bueno, nit="901555444-7")
    assert "900123456" in _error(r, "NIT_NO_COINCIDE", "nit")
    assert not _borrado(db, ref)  # el papel sirve: lo que está mal es lo escrito
    assert "MOTOS DEL VALLE" in _error(
        _registro(cliente, h, bueno, razon_social="Otra Empresa SAS")[0], "RAZON_SOCIAL_NO_COINCIDE", "razon_social"
    )
    _error(
        _registro(cliente, h, bueno, representante_cedula="71000222")[0],
        "REPRESENTANTE_NO_COINCIDE",
        "representante_cedula",
    )
    assert db.get(PerfilRifador, u.id) is None

    r, _ = _registro(cliente, h, bueno)
    assert r.status_code == 201, r.text
    db.expire_all()
    assert {x["estado"] for x in db.get(PerfilRifador, u.id).certificado_lectura} == {"coincide"}
    fallas = db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "rifador.certificado_no_sirvio")).all()
    assert [x.datos["motivo"] for x in fallas] == ["otro_documento"]


def test_registro_no_acepta_un_nombre_de_archivo(cliente, db) -> None:
    _, t = crear_usuario(db, ())
    r, _ = _registro(
        cliente, cabeceras(t), f.camara(fecha=reloj.hoy_bogota()), certificado_camara_ref="cualquiera.pdf", nit=_nit()
    )
    _error(r, "ARCHIVO_INVALIDO", "certificado_camara_ref")


# ---- Cuenta bancaria ----


@pytest.fixture
def empresa(db):
    u, t = crear_rifador(db, con_cuenta=False)
    perfil = db.get(PerfilRifador, u.id)
    perfil.nit, perfil.documento_numero = _nit(), CC
    perfil.representante_nombre = "Laura María Restrepo Gómez"
    db.commit()
    return u, cabeceras(t), perfil.nit


def _de_empresa(nit: str, **cambios) -> bytes:
    datos = {"titular": "MOTOS DEL VALLE S.A.S.", "documento": f"NIT {nit}", "fecha": reloj.hoy_bogota()}
    return f.banco(**{**datos, **cambios})


def _cuenta(ref: str, **cambios: str) -> dict[str, str]:
    numero = cambios.get("numero", CUENTA)
    base = {"banco": "Banco Ejemplo", "tipo": "ahorros", "numero": numero, "numero_confirmacion": numero}
    return {**base, "certificacion_ref": ref, **cambios}


def test_leer_la_certificacion_apenas_se_sube(cliente, db, empresa) -> None:
    _, h, nit = empresa
    ruta = "/rifador/cuenta-bancaria/certificacion"
    ref = _subir(cliente, h, _de_empresa(nit), "certificacion_bancaria")
    r = cliente.post(ruta, headers=h, json={"certificacion_ref": ref})
    assert r.status_code == 200, r.text
    assert r.json() == {
        "leida": True,
        "banco": "Banco Ejemplo",
        "tipo": "ahorros",
        "numero": CUENTA,
        "expedida": reloj.hoy_bogota().isoformat(),
    }
    ajena = _subir(cliente, h, f.banco(fecha=reloj.hoy_bogota()), "certificacion_bancaria")
    r = cliente.post(ruta, headers=h, json={"certificacion_ref": ajena})
    _error(r, "TITULAR_NO_COINCIDE", "certificacion_ref")
    mala = _subir(cliente, h, f.camara(), "certificacion_bancaria")
    _error(cliente.post(ruta, headers=h, json={"certificacion_ref": mala}), "CERTIFICADO_NO_SIRVE", "certificacion_ref")
    assert _borrado(db, mala)


def test_guardar_la_cuenta_compara_cada_dato(cliente, db, empresa) -> None:
    u, h, nit = empresa
    ref = _subir(cliente, h, _de_empresa(nit), "certificacion_bancaria")
    mensaje = _error(
        registrar_cuenta(cliente, h, _cuenta(ref, numero="99988877766")), "NUMERO_NO_COINCIDE_CERTIFICACION", "numero"
    )
    assert "8901" in mensaje and CUENTA not in mensaje
    _error(registrar_cuenta(cliente, h, _cuenta(ref, tipo="corriente")), "TIPO_NO_COINCIDE", "tipo")
    _error(registrar_cuenta(cliente, h, _cuenta(ref, banco="Cooperativa de Ejemplo")), "BANCO_NO_COINCIDE", "banco")
    r = registrar_cuenta(cliente, h, _cuenta(ref))
    assert r.status_code == 200, r.text
    db.expire_all()
    c = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == u.id, CuentaBancaria.activa))
    assert {x["estado"] for x in c.certificacion_lectura} == {"coincide"}
    assert CUENTA not in str(c.certificacion_lectura)
    _, ta = crear_admin(db)
    fila = cliente.get(f"/admin/cuentas-bancarias/{c.id}", headers=cabeceras(ta)).json()
    assert len(fila["lectura"]) == 5


def test_renovar_el_certificado_tambien_se_lee(cliente, db, empresa) -> None:
    u, h, nit = empresa
    url, hoy = "/rifador/documentos/certificado", reloj.hoy_bogota()
    otro = _subir(cliente, h, f.camara(nit="901555444-1", fecha=hoy), "certificado_camara")
    _error(cliente.post(url, headers=h, json={"archivo_ref": otro}), "NIT_NO_COINCIDE", "nit")
    ref = _subir(cliente, h, f.camara(nit=nit, fecha=hoy), "certificado_camara")
    r = cliente.post(url, headers=h, json={"archivo_ref": ref})
    assert r.status_code in (200, 201), r.text
    assert len(db.scalar(select(RenovacionCertificado).where(RenovacionCertificado.rifador_id == u.id)).lectura) == 4
