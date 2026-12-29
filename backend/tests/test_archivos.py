"""Archivos: subida con tipo real y tope de tamaño, almacén que no se deja escapar, quién ve qué, borrado
y el contrato `validar_referencia`.

El almacén de estas pruebas vive en una carpeta temporal que se borra al terminar cada prueba.
"""

import hashlib
import io
import os
import re
import shutil
import struct
import tempfile
import zlib
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path

import pytest
from sqlalchemy import select

from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.archivos import almacen as almacen_mod
from app.modulos.archivos import servicio, tipos
from app.modulos.archivos.almacen import AlmacenLocal, AlmacenNoConfigurado, RutaAlmacenInvalida
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa
from tests.fabricas import cabeceras, crear_fiscalizador, crear_rifa, crear_rifador, crear_usuario
from tests.social_contenido.ayudas import video_directo

# --- Archivos mínimos válidos ------------------------------------------------------------------------------


def _png_1x1() -> bytes:
    def trozo(tipo: bytes, datos: bytes) -> bytes:
        return struct.pack(">I", len(datos)) + tipo + datos + struct.pack(">I", zlib.crc32(tipo + datos))

    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + trozo(b"IHDR", ihdr)
        + trozo(b"IDAT", zlib.compress(b"\x00\xff\x00\x00"))
        + trozo(b"IEND", b"")
    )


PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
JPG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
PNG = _png_1x1()
MP4 = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2" + b"\x00\x00\x00\x08free"
MOV = b"\x00\x00\x00\x14ftypqt  \x00\x00\x02\x00qt  " + b"\x00\x00\x00\x08wide"
WEBP = b"RIFF\x1a\x00\x00\x00WEBPVP8L\x0d\x00\x00\x00\x2f\x00\x00\x00\x10\x07\x10\x11\x11\x88\x88\xfe\x07\x00"
HEIC = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic"
TEXTO = b"esto no es una foto, es texto plano\n"


@pytest.fixture(autouse=True)
def almacen_temporal(monkeypatch) -> Iterator[Path]:
    carpeta = Path(tempfile.mkdtemp(prefix="clover-almacen-prueba-"))
    base = carpeta / "almacen"
    monkeypatch.setattr(almacen_mod, "CARPETA_ALMACEN", base)
    yield base
    shutil.rmtree(carpeta, ignore_errors=True)
    assert not carpeta.exists()


def _subir(cliente, token, contenido: bytes, proposito: str = "evidencia", nombre: str = "factura.pdf", **k):
    tipo_cliente = k.pop("tipo_cliente", "application/octet-stream")
    return cliente.post(
        "/archivos",
        headers=cabeceras(token),
        data={"proposito": proposito},
        files={"archivo": (nombre, contenido, tipo_cliente)},
        **k,
    )


def _guardados(base: Path) -> list[Path]:
    """Los originales: de cada foto pública hay además tres tamaños en WebP (test_fotos.py)."""
    return [p for p in base.rglob("*") if p.is_file() and "-" not in p.stem] if base.exists() else []


# --- Subida -----------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("contenido", "proposito", "nombre", "tipo", "extension"),
    [
        (PDF, "evidencia", "factura-moto.pdf", "application/pdf", "pdf"),
        (JPG, "foto_premio", "moto-frente.jpg", "image/jpeg", "jpg"),
        (PNG, "certificado_camara", "certificado.png", "image/png", "png"),
        (MP4, "video_premio", "video.mp4", "video/mp4", "mp4"),
        (MOV, "video_premio", "video.mov", "video/quicktime", "mov"),
        (WEBP, "foto_perfil", "yo.webp", "image/webp", "webp"),
    ],
)
def test_sube_y_descarga_con_tipo_real(cliente, db, almacen_temporal, contenido, proposito, nombre, tipo, extension):
    usuario, token = crear_rifador(db)
    r = _subir(cliente, token, contenido, proposito, nombre)
    assert r.status_code == 201, r.text
    cuerpo = r.json()
    assert re.fullmatch(r"ARC-[A-Z0-9]{12}", cuerpo["referencia"])
    assert cuerpo["proposito"] == proposito
    assert cuerpo["nombre"] == nombre
    assert cuerpo["tipo_contenido"] == tipo
    assert cuerpo["tamano"] == len(contenido)
    assert cuerpo["sha256"] == hashlib.sha256(contenido).hexdigest()
    assert cuerpo["creado_en"].endswith("-05:00")
    assert cuerpo["url_contenido"] == f"/archivos/{cuerpo['referencia']}/contenido"
    assert "ruta_interna" not in r.text

    guardados = _guardados(almacen_temporal)
    assert len(guardados) == 1
    relativo = guardados[0].relative_to(almacen_temporal).as_posix()
    assert re.fullmatch(rf"\d{{4}}/\d{{2}}/\d{{2}}/[0-9a-f]{{32}}\.{extension}", relativo)
    assert guardados[0].read_bytes() == contenido
    fila = db.scalar(select(Archivo).where(Archivo.referencia == cuerpo["referencia"]))
    assert fila.ruta_interna == relativo and fila.propietario_id == usuario.id and fila.sensible is False

    d = cliente.get(cuerpo["url_contenido"], headers=cabeceras(token))
    assert d.status_code == 200
    assert d.content == contenido
    assert d.headers["content-type"].startswith(tipo)
    assert d.headers["x-content-type-options"] == "nosniff"
    assert d.headers["content-disposition"].startswith("attachment;")
    assert f".{extension}" in d.headers["content-disposition"]

    m = cliente.get(f"/archivos/{cuerpo['referencia']}", headers=cabeceras(token))
    assert m.status_code == 200 and m.json() == cuerpo


def test_tipo_falso_por_extension_o_content_type(cliente, db, almacen_temporal):
    _, token = crear_usuario(db)
    # Un .jpg que en realidad es texto.
    r = _subir(cliente, token, TEXTO, "foto_premio", "moto.jpg", tipo_cliente="image/jpeg")
    assert r.status_code == 415, r.text
    assert r.json()["error"]["codigo"] == "TIPO_NO_PERMITIDO"
    assert r.json()["error"]["detalles"]["permitidos"] == ["JPG", "PNG", "WEBP"]
    # Un MP4 que el cliente dice que es foto.
    r = _subir(cliente, token, MP4, "foto_premio", "foto.jpg", tipo_cliente="image/jpeg")
    assert r.status_code == 415
    # Un PDF real, pero identidad solo acepta JPG o PNG.
    r = _subir(cliente, token, PDF, "identidad", "cedula.pdf")
    assert r.status_code == 415
    assert "JPG o PNG" in r.json()["error"]["mensaje"]
    # HEIC empieza con «ftyp» pero no es video.
    r = _subir(cliente, token, HEIC, "video_premio", "video.mp4")
    assert r.status_code == 415
    assert _guardados(almacen_temporal) == []
    assert db.scalar(select(Archivo)) is None


def test_demasiado_grande_corta_sin_guardar(cliente, db, almacen_temporal, monkeypatch):
    _, token = crear_usuario(db)
    reducido = replace(tipos.LIMITES_POR_PROPOSITO["evidencia"], tamano_maximo=1024)
    monkeypatch.setitem(tipos.LIMITES_POR_PROPOSITO, "evidencia", reducido)
    grande = PDF + b"0" * 2048
    r = _subir(cliente, token, grande)
    assert r.status_code == 413, r.text
    assert r.json()["error"]["codigo"] == "ARCHIVO_DEMASIADO_GRANDE"
    assert r.json()["error"]["detalles"]["tamano_maximo"] == 1024
    # Justo en el límite sí entra.
    assert _subir(cliente, token, PDF + b"0" * (1024 - len(PDF))).status_code == 201

    # Con el propósito DESPUÉS del archivo, el corte usa el mayor de los límites y luego el del propósito.
    cuerpo_multipart = (
        b"--limite\r\n"
        b'Content-Disposition: form-data; name="archivo"; filename="f.pdf"\r\n'
        b"Content-Type: application/pdf\r\n\r\n" + grande + b"\r\n"
        b"--limite\r\n"
        b'Content-Disposition: form-data; name="proposito"\r\n\r\nevidencia\r\n'
        b"--limite--\r\n"
    )
    r = cliente.post(
        "/archivos",
        headers={**cabeceras(token), "Content-Type": "multipart/form-data; boundary=limite"},
        content=cuerpo_multipart,
    )
    assert r.status_code == 413, r.text
    assert len(_guardados(almacen_temporal)) == 1


def test_tope_global_del_cuerpo(cliente, db, almacen_temporal, monkeypatch):
    """Si todos los límites son pequeños, el cuerpo se corta mientras se lee, sin esperar al propósito."""
    _, token = crear_usuario(db)
    pequenos = {p: replace(lim, tamano_maximo=512) for p, lim in tipos.LIMITES_POR_PROPOSITO.items()}
    monkeypatch.setattr(tipos, "LIMITES_POR_PROPOSITO", pequenos)
    r = _subir(cliente, token, PDF + b"0" * 200_000)
    assert r.status_code == 413
    assert _guardados(almacen_temporal) == []


def test_errores_de_formulario(cliente, db):
    _, token = crear_usuario(db)
    r = _subir(cliente, token, PDF, proposito="factura_de_la_luz")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "PROPOSITO_INVALIDO"
    r = cliente.post("/archivos", headers=cabeceras(token), data={"proposito": "evidencia"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DATOS_INVALIDOS"
    r = cliente.post("/archivos", headers=cabeceras(token), json={"proposito": "evidencia"})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "DATOS_INVALIDOS"
    r = _subir(cliente, token, b"")
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "ARCHIVO_VACIO"
    sin_sesion = cliente.post("/archivos", data={"proposito": "evidencia"}, files={"archivo": ("a.pdf", PDF)})
    assert sin_sesion.status_code == 401


def test_limite_de_consultas_en_la_subida(cliente, db, monkeypatch):
    _, token = crear_usuario(db)
    monkeypatch.setattr(obtener_settings(), "limite_consultas_minuto", 2)
    assert _subir(cliente, token, PDF).status_code == 201
    assert _subir(cliente, token, PDF).status_code == 201
    r = _subir(cliente, token, PDF)
    assert r.status_code == 429 and r.json()["error"]["codigo"] == "DEMASIADAS_CONSULTAS"


# --- El almacén no se deja escapar -------------------------------------------------------------------------


def test_nombre_con_ruta_se_guarda_con_nombre_del_servidor(cliente, db, almacen_temporal):
    _, token = crear_usuario(db)
    r = _subir(cliente, token, PDF, nombre="../../etc/passwd")
    assert r.status_code == 201, r.text
    assert r.json()["nombre"] == "passwd"
    r2 = _subir(cliente, token, PDF, nombre="..\\..\\Windows\\win.ini")
    assert r2.json()["nombre"] == "win.ini"
    guardados = _guardados(almacen_temporal)
    assert len(guardados) == 2
    for g in guardados:
        assert g.resolve().is_relative_to(almacen_temporal.resolve())
        assert re.fullmatch(r"[0-9a-f]{32}\.pdf", g.name)
    padre = almacen_temporal.parent
    assert {p.name for p in padre.iterdir()} == {"almacen"}  # nada se escribió al lado
    # La descarga usa el nombre limpio y la extensión real.
    d = cliente.get(r.json()["url_contenido"], headers=cabeceras(token))
    assert 'filename="passwd.pdf"' in d.headers["content-disposition"]


@pytest.mark.parametrize(
    "ruta",
    [
        "../../etc/passwd",
        "../almacen-vecino/secreto.pdf",
        "/etc/passwd",
        "C:/Windows/win.ini",
        "C:\\Windows\\win.ini",
        "2026/12/01/../../../../fuera.pdf",
        "2026\\12\\01\\" + "a" * 32 + ".pdf",
        "2026/12/01/" + "a" * 32 + ".exe",
        "2026/12/01/" + "a" * 32 + ".pdf\x00.jpg",
        "",
    ],
)
def test_abrir_con_ruta_manipulada_falla(almacen_temporal, ruta):
    local = AlmacenLocal(almacen_temporal)
    local.guardar(PDF, "pdf")
    with pytest.raises(RutaAlmacenInvalida):
        local.abrir(ruta)
    with pytest.raises(RutaAlmacenInvalida):
        local.borrar(ruta)


def test_abrir_por_enlace_hacia_afuera_falla(almacen_temporal):
    local = AlmacenLocal(almacen_temporal)
    ruta = local.guardar(PDF, "pdf")
    afuera = almacen_temporal.parent / "secreto.pdf"
    afuera.write_bytes(b"%PDF-secreto")
    enlace = almacen_temporal / (ruta.rsplit("/", 1)[0] + "/" + "b" * 32 + ".pdf")
    try:
        os.symlink(afuera, enlace)
    except (OSError, NotImplementedError):
        pytest.skip("Este sistema no deja crear enlaces simbólicos sin permisos de administrador.")
    with pytest.raises(RutaAlmacenInvalida):
        local.abrir(enlace.relative_to(almacen_temporal).as_posix())


def test_guardar_rechaza_extension_que_no_es_nuestra(almacen_temporal):
    with pytest.raises(RutaAlmacenInvalida):
        AlmacenLocal(almacen_temporal).guardar(b"x", "../../exe")
    with pytest.raises(RutaAlmacenInvalida):
        AlmacenLocal(almacen_temporal).guardar(b"x", "html")


def test_en_produccion_no_hay_almacen(monkeypatch):
    alm = AlmacenNoConfigurado()
    with pytest.raises(ErrorClover) as e:
        alm.guardar(PDF, "pdf")
    assert e.value.codigo == "ALMACEN_NO_CONFIGURADO" and e.value.estado_http == 503
    with pytest.raises(ErrorClover):
        alm.abrir("2026/12/01/" + "a" * 32 + ".pdf")
    monkeypatch.setattr(type(obtener_settings()), "es_produccion", property(lambda self: True))
    assert isinstance(almacen_mod.almacen_actual(), AlmacenNoConfigurado)


# --- Quién ve qué -------------------------------------------------------------------------------------------


def test_otro_usuario_no_ve_ni_descarga_ni_borra(cliente, db):
    _, token = crear_rifador(db)
    _, ajeno = crear_usuario(db, nombres="Pedro", apellidos="Ruiz")
    _, fiscal = crear_fiscalizador(db)
    _, solo_lectura = crear_usuario(db, (Rol.FISCALIZACION,))
    ref = _subir(cliente, token, PDF).json()["referencia"]
    for t in (ajeno, fiscal, solo_lectura):
        for ruta in (f"/archivos/{ref}", f"/archivos/{ref}/contenido"):
            r = cliente.get(ruta, headers=cabeceras(t))
            assert r.status_code == 404, ruta
            assert r.json()["error"]["codigo"] == "NO_ENCONTRADO"
        assert cliente.delete(f"/archivos/{ref}", headers=cabeceras(t)).status_code == 404
    # Igual que una referencia que no existe.
    assert cliente.get("/archivos/ARC-NOEXISTE0000", headers=cabeceras(ajeno)).status_code == 404
    assert cliente.get(f"/archivos/{ref}").status_code == 401


def test_panel_ve_evidencia_pero_identidad_solo_con_el_rol(cliente, db):
    _, token = crear_rifador(db)
    _, moderacion = crear_usuario(db, (Rol.MODERACION,), "Mónica", "Mora")
    cumplimiento_u, cumplimiento = crear_usuario(db, (Rol.CUMPLIMIENTO,), "Carlos", "Cruz")
    _, finanzas = crear_usuario(db, (Rol.FINANZAS,), "Fabio", "Fino")

    evidencia = _subir(cliente, token, PDF).json()["referencia"]
    for t in (moderacion, cumplimiento, finanzas):
        assert cliente.get(f"/archivos/{evidencia}", headers=cabeceras(t)).status_code == 200
    d = cliente.get(f"/archivos/{evidencia}/contenido", headers=cabeceras(moderacion))
    assert d.status_code == 200 and d.content == PDF

    identidad = _subir(cliente, token, JPG, "identidad", "cedula-frente.jpg").json()["referencia"]
    fila = db.scalar(select(Archivo).where(Archivo.referencia == identidad))
    assert fila.sensible is True
    for t in (moderacion, finanzas):
        assert cliente.get(f"/archivos/{identidad}", headers=cabeceras(t)).status_code == 404
        assert cliente.get(f"/archivos/{identidad}/contenido", headers=cabeceras(t)).status_code == 404
    assert cliente.get(f"/archivos/{identidad}/contenido", headers=cabeceras(cumplimiento)).content == JPG
    assert cliente.get(f"/archivos/{identidad}", headers=cabeceras(token)).status_code == 200

    # Bitácora: la descarga del panel queda registrada; el nombre de la identidad nunca.
    db.expire_all()
    eventos = db.scalars(select(EventoAuditoria).where(EventoAuditoria.entidad == "archivo")).all()
    consultas = [e for e in eventos if e.accion == "archivo.consultado"]
    assert {(e.entidad_id, e.actor_id) for e in consultas} >= {(identidad, cumplimiento_u.id)}
    subida_identidad = next(e for e in eventos if e.accion == "archivo.subido" and e.entidad_id == identidad)
    assert "nombre" not in subida_identidad.datos
    assert "cedula" not in str(subida_identidad.datos)
    subida_evidencia = next(e for e in eventos if e.accion == "archivo.subido" and e.entidad_id == evidencia)
    assert subida_evidencia.datos["nombre"] == "factura.pdf"


# --- Borrar -------------------------------------------------------------------------------------------------


def test_borrar_archivo_propio(cliente, db, almacen_temporal):
    _, token = crear_usuario(db)
    ref = _subir(cliente, token, PDF).json()["referencia"]
    assert len(_guardados(almacen_temporal)) == 1
    assert cliente.delete(f"/archivos/{ref}", headers=cabeceras(token)).status_code == 204
    assert _guardados(almacen_temporal) == []
    assert cliente.get(f"/archivos/{ref}", headers=cabeceras(token)).status_code == 404
    assert cliente.delete(f"/archivos/{ref}", headers=cabeceras(token)).status_code == 404
    fila = db.scalar(select(Archivo).where(Archivo.referencia == ref))
    assert fila.eliminado_en is not None
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "archivo.eliminado")) is not None


def test_no_se_borra_si_ya_esta_en_una_rifa_enviada(cliente, db, almacen_temporal):
    rifador, token = crear_rifador(db)
    ref_enviada = _subir(cliente, token, PDF).json()["referencia"]
    ref_borrador = _subir(cliente, token, PDF).json()["referencia"]
    ref_poliza = _subir(cliente, token, PDF, "poliza", "poliza.pdf").json()["referencia"]
    enviada = crear_rifa(db, rifador, estado=EstadoRifa.EN_REVISION)
    enviada.poliza_documento_ref = ref_poliza
    borrador = crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR)
    db.add(EvidenciaRifa(rifa_id=enviada.id, tipo="factura", archivo_ref=ref_enviada, datos={}, orden=9))
    db.add(EvidenciaRifa(rifa_id=borrador.id, tipo="factura", archivo_ref=ref_borrador, datos={}, orden=9))
    db.commit()

    for ref in (ref_enviada, ref_poliza):
        r = cliente.delete(f"/archivos/{ref}", headers=cabeceras(token))
        assert r.status_code == 409, r.text
        assert r.json()["error"]["codigo"] == "ARCHIVO_EN_USO"
        assert cliente.get(f"/archivos/{ref}/contenido", headers=cabeceras(token)).status_code == 200
    assert cliente.delete(f"/archivos/{ref_borrador}", headers=cabeceras(token)).status_code == 204
    assert len(_guardados(almacen_temporal)) == 2


# --- Contrato validar_referencia ------------------------------------------------------------------------------


def test_validar_referencia(cliente, db):
    dueno, token = crear_rifador(db)
    otro, _ = crear_usuario(db, nombres="Pedro", apellidos="Ruiz")
    ref = _subir(cliente, token, PDF, "certificado_camara", "camara.pdf").json()["referencia"]

    archivo = servicio.validar_referencia(db, ref, dueno.id, {"certificado_camara"})
    assert archivo is not None and archivo.referencia == ref
    with pytest.raises(ErrorClover) as ajena:
        servicio.validar_referencia(db, ref, otro.id, {"certificado_camara"})
    assert ajena.value.codigo == "ARCHIVO_INVALIDO" and ajena.value.estado_http == 422
    with pytest.raises(ErrorClover) as otro_proposito:
        servicio.validar_referencia(db, ref, dueno.id, ["certificacion_bancaria", "evidencia"])
    assert otro_proposito.value.codigo == "ARCHIVO_INVALIDO"
    with pytest.raises(ErrorClover):
        servicio.validar_referencia(db, "ARC-NOEXISTE0000", dueno.id, {"certificado_camara"})
    # Texto libre de la primera ronda: aceptado fuera de producción.
    assert servicio.validar_referencia(db, "certificado-camara.pdf", dueno.id, {"certificado_camara"}) is None
    assert servicio.validar_referencia(db, None, dueno.id, {"certificado_camara"}) is None

    assert cliente.delete(f"/archivos/{ref}", headers=cabeceras(token)).status_code == 204
    db.expire_all()
    with pytest.raises(ErrorClover) as eliminada:
        servicio.validar_referencia(db, ref, dueno.id, {"certificado_camara"})
    assert eliminada.value.codigo == "ARCHIVO_INVALIDO"


def test_abrir_publico_sin_permisos_pero_nunca_lo_sensible(cliente, db, almacen_temporal):
    """Contrato `abrir_publico` (pedido 1 de social_contenido): quien llama ya decidió que es público."""
    _, token = crear_rifador(db)
    foto = _subir(cliente, token, PNG, "foto_perfil", "yo.png").json()["referencia"]
    identidad = _subir(cliente, token, JPG, "identidad", "cedula.jpg").json()["referencia"]

    archivo, flujo = servicio.abrir_publico(db, foto)
    with flujo:
        assert flujo.read() == PNG
    assert archivo.proposito == "foto_perfil"
    archivo, flujo = servicio.abrir_publico(db, foto, {"foto_perfil", "evidencia"})
    flujo.close()
    for ref, propositos in ((foto, {"evidencia"}), (identidad, None), (identidad, {"identidad"})):
        with pytest.raises(ErrorClover) as e:
            servicio.abrir_publico(db, ref, propositos)
        assert e.value.estado_http == 404
    with pytest.raises(ErrorClover):
        servicio.abrir_publico(db, "ARC-NOEXISTE0000")
    # Sin bitácora de consulta: no hay usuario que la haga.
    assert not db.scalars(select(EventoAuditoria).where(EventoAuditoria.accion == "archivo.consultado")).all()
    assert cliente.delete(f"/archivos/{foto}", headers=cabeceras(token)).status_code == 204
    db.expire_all()
    with pytest.raises(ErrorClover):
        servicio.abrir_publico(db, foto)


# --- La autoridad: solo la factura y la póliza del premio ------------------------------------------------------


def test_fiscalizacion_abre_solo_factura_y_poliza_y_queda_en_la_bitacora(cliente, db):
    rifador, token = crear_rifador(db)
    fiscal, t_fiscal = crear_fiscalizador(db)
    rifa = crear_rifa(db, rifador, estado="en_venta")
    factura = _subir(cliente, token, PDF).json()["referencia"]
    foto = _subir(cliente, token, JPG, "foto_premio", "moto.jpg").json()["referencia"]
    poliza = _subir(cliente, token, PDF, "poliza", "poliza.pdf").json()["referencia"]
    suelta = _subir(cliente, token, PDF).json()["referencia"]
    evidencia = db.scalar(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura")
    )
    evidencia.archivo_ref = factura
    db.scalar(
        select(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "foto").limit(1)
    ).archivo_ref = foto
    rifa.poliza_documento_ref = poliza
    db.commit()
    h = cabeceras(t_fiscal)
    for ref in (factura, poliza):
        r = cliente.get(f"/archivos/{ref}/contenido", headers=h)
        assert r.status_code == 200 and r.content == PDF, r.text
    for ref in (foto, suelta):
        assert cliente.get(f"/archivos/{ref}/contenido", headers=h).status_code == 404
    db.expire_all()
    vistas = db.scalars(
        select(EventoAuditoria)
        .where(EventoAuditoria.accion == "fiscalizacion.consulta", EventoAuditoria.actor_id == fiscal.id)
        .order_by(EventoAuditoria.id)
    ).all()
    assert [(e.entidad_id, e.datos["consulta"], e.datos["archivo"]) for e in vistas] == [
        (rifa.codigo, "factura", factura),
        (rifa.codigo, "poliza", poliza),
    ]
    # Una rifa que todavía no llega a la autoridad tampoco muestra su factura.
    db.get(Rifa, rifa.id).estado = "borrador"
    db.commit()
    assert cliente.get(f"/archivos/{factura}/contenido", headers=h).status_code == 404


# --- El cupo de cada persona --------------------------------------------------------------------------------


def _cupo(db, mb: int) -> None:
    db.get(Parametro, "archivos_cupo_mb").valor = mb
    db.commit()


def test_cada_persona_tiene_su_cupo_y_lo_borrado_lo_libera(cliente, db, almacen_temporal):
    _cupo(db, 1)
    casi = PDF + b"\0" * (600 * 1024)
    _, ana = crear_usuario(db)
    _, luis = crear_usuario(db)
    primera = _subir(cliente, ana, casi)
    assert primera.status_code == 201
    r = _subir(cliente, ana, casi)
    assert (r.status_code, r.json()["error"]["codigo"]) == (409, "CUPO_DE_ARCHIVOS_LLENO")
    assert "1 MB" in r.json()["error"]["mensaje"]
    assert len(_guardados(almacen_temporal)) == 1  # lo que no cupo no se queda guardado
    assert _subir(cliente, luis, casi).status_code == 201  # el de otra persona no cuenta
    assert cliente.delete(f"/archivos/{primera.json()['referencia']}", headers=cabeceras(ana)).status_code == 204
    assert _subir(cliente, ana, casi).status_code == 201


def test_dos_subidas_a_la_vez_no_se_pasan_del_cupo(cliente, db):
    _cupo(db, 1)
    persona, _ = crear_usuario(db)
    persona_id = persona.id
    casi = PDF + b"\0" * (600 * 1024)

    def subir(_: int) -> str:
        with nueva_sesion() as otra:
            try:
                servicio.subir(otra, otra.get(Usuario, persona_id), "evidencia", "a.pdf", io.BytesIO(casi), len(casi))
            except ErrorClover as e:
                return e.codigo
        return "ok"

    with ThreadPoolExecutor(4) as hilos:
        assert sorted(hilos.map(subir, range(4))) == ["CUPO_DE_ARCHIVOS_LLENO"] * 3 + ["ok"]


def test_el_equipo_de_clover_no_tiene_cupo(cliente, db):
    _cupo(db, 0)
    _, token = crear_usuario(db, (Rol.OPERACIONES,))
    assert _subir(cliente, token, PDF, "evidencia_resultado").status_code == 201


def test_no_se_borra_un_certificado_ni_un_video_que_se_esta_usando(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    certificado = _subir(cliente, token, PDF, "certificado_camara").json()["referencia"]
    db.get(PerfilRifador, rifador.id).certificado_camara_ref = certificado
    db.commit()
    video = video_directo(db, rifa)
    video.archivo_ref = _subir(cliente, token, MP4, "video_contenido", "v.mp4").json()["referencia"]
    db.commit()
    for ref in (certificado, video.archivo_ref):
        r = cliente.delete(f"/archivos/{ref}", headers=cabeceras(token))
        assert (r.status_code, r.json()["error"]["codigo"]) == (409, "ARCHIVO_EN_USO")
