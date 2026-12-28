"""Renovar el certificado de Cámara de Comercio: lo manda la empresa, lo revisa una persona y sirve el anterior."""

import pytest
from sqlalchemy import select

from app.modulos.acceso.modelos import Rol, UsuarioRol
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos.modelos import Aviso
from app.modulos.rifadores.modelos import PerfilRifador, TipoPersona
from tests.fabricas import cabeceras, crear_admin, crear_rifador, crear_usuario, sesion_para

URL = "/rifador/documentos/certificado"
PANEL = "/admin/certificados"
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"


@pytest.fixture
def empresa(db):
    u, t = crear_rifador(db)
    db.get(PerfilRifador, u.id).certificado_camara_ref = "certificado-camara.pdf"
    db.commit()
    return u, cabeceras(t)


def _error(r) -> str:
    return r.json()["error"]["codigo"]


def _subir(cliente, h, proposito: str = "certificado_camara") -> str:
    r = cliente.post(
        "/archivos", headers=h, data={"proposito": proposito}, files={"archivo": ("nuevo.pdf", PDF, "application/pdf")}
    )
    assert r.status_code == 201, r.text
    return r.json()["referencia"]


def _enviar(cliente, h, ref: str | None = None):
    return cliente.post(URL, headers=h, json={"archivo_ref": ref or _subir(cliente, h)})


def _mio(cliente, h) -> dict:
    items = cliente.get("/rifador/documentos", headers=h).json()["items"]
    return next(d for d in items if d["tipo"] == "certificado_camara")


def test_el_anterior_sirve_hasta_que_se_aprueba_el_nuevo(cliente, db, empresa):
    u, h = empresa
    ref = _subir(cliente, h)
    r = _enviar(cliente, h, ref)
    assert r.status_code == 201, r.text
    mio = _mio(cliente, h)
    assert mio["estado"] == "verificado" and mio["renovacion"]["estado"] == "en_revision"
    r = _enviar(cliente, h)
    assert r.status_code == 409 and _error(r) == "CERTIFICADO_EN_REVISION"

    _, t = crear_admin(db)
    ha = cabeceras(t)
    [c] = cliente.get(PANEL, headers=ha).json()["items"]
    assert c["nit"] and c["certificado_url"] == f"/archivos/{ref}/contenido" and c["certificado_actual_url"] is None
    assert cliente.get(c["certificado_url"], headers=ha).status_code == 200
    r = cliente.post(f"{PANEL}/{c['id']}/decision", headers=ha, json={"decision": "aprobar"})
    assert r.status_code == 200 and r.json()["certificado"]["estado"] == "aprobada", r.text
    assert _mio(cliente, h)["renovacion"] is None
    db.expire_all()
    assert db.get(PerfilRifador, u.id).certificado_camara_ref == ref
    evento = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifador.certificado_aprobado"))
    assert evento.datos["reemplaza"] == "certificado-camara.pdf"
    aviso = db.scalar(select(Aviso).where(Aviso.usuario_id == u.id, Aviso.titulo == "Aprobamos tu certificado nuevo"))
    assert aviso.app == "rifadores"
    r = cliente.post(f"{PANEL}/{c['id']}/decision", headers=ha, json={"decision": "aprobar"})
    assert r.status_code == 409 and _error(r) == "CASO_YA_RESUELTO"
    assert _error(_enviar(cliente, h, ref)) == "CERTIFICADO_REPETIDO"


def test_devuelto_dice_por_que_y_deja_mandar_otro(cliente, db, empresa):
    u, h = empresa
    assert _enviar(cliente, h).status_code == 201
    _, t = crear_admin(db)
    ha = cabeceras(t)
    [c] = cliente.get(PANEL, headers=ha).json()["items"]
    url = f"{PANEL}/{c['id']}/decision"
    assert cliente.post(url, headers=ha, json={"decision": "devolver"}).status_code == 422
    r = cliente.post(url, headers=ha, json={"decision": "devolver", "motivo_codigo": "ilegible"})
    assert r.status_code == 200, r.text
    mio = _mio(cliente, h)
    assert mio["estado"] == "verificado"
    assert mio["renovacion"]["estado"] == "devuelta"
    assert mio["renovacion"]["motivo"] == "El certificado no se lee completo."
    db.expire_all()
    assert db.get(PerfilRifador, u.id).certificado_camara_ref == "certificado-camara.pdf"
    assert _enviar(cliente, h).status_code == 201
    assert cliente.get(PANEL, headers=ha).json()["total"] == 1
    assert cliente.get(f"{PANEL}?estado=todas", headers=ha).json()["total"] == 2


def test_quien_puede_mandarlo_y_con_que_archivo(cliente, db, empresa):
    u, h = empresa
    assert _error(_enviar(cliente, h, "nuevo.pdf")) == "ARCHIVO_INVALIDO"
    _, otro = crear_rifador(db, nombre_titular="Otra S.A.S.")
    assert _enviar(cliente, h, _subir(cliente, cabeceras(otro))).status_code in (404, 422)
    assert _enviar(cliente, h, _subir(cliente, h, "certificacion_bancaria")).status_code == 422
    db.get(PerfilRifador, u.id).tipo_persona = TipoPersona.NATURAL
    db.commit()
    assert _error(_enviar(cliente, h)) == "CERTIFICADO_SOLO_EMPRESAS"
    _, sin_verificar = crear_rifador(db, nombre_titular="Nueva S.A.S.", verificado=False)
    assert _error(_enviar(cliente, cabeceras(sin_verificar))) == "PERFIL_SIN_VERIFICAR"


def test_nadie_revisa_el_suyo_ni_sin_permiso(cliente, db, empresa):
    u, h = empresa
    assert _enviar(cliente, h).status_code == 201
    _, admin = crear_admin(db)
    [c] = cliente.get(PANEL, headers=cabeceras(admin)).json()["items"]
    url = f"{PANEL}/{c['id']}/decision"
    _, t = crear_usuario(db, (Rol.FINANZAS,))
    assert cliente.post(url, headers=cabeceras(t), json={"decision": "aprobar"}).status_code == 403
    assert cliente.get(PANEL, headers=h).status_code == 403
    db.add(UsuarioRol(usuario_id=u.id, rol=Rol.CUMPLIMIENTO))
    db.commit()
    assert cliente.post(url, headers=cabeceras(sesion_para(db, u)), json={"decision": "aprobar"}).status_code == 403
