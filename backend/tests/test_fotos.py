"""Las fotos que ve la gente: tres tamaños livianos, sin los datos de la cámara y sin bajarlas dos veces."""

import io

import pytest
from PIL import Image

from app.modulos.archivos import almacen as almacenes
from app.modulos.archivos import fotos
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, TipoEvidencia
from tests.fabricas import NEVERA, TELEVISOR, cabeceras, crear_admin, crear_combo, crear_rifador
from tests.social_contenido.ayudas import subir_archivo

PRODUCTOS = [NEVERA, TELEVISOR]


@pytest.fixture(autouse=True)
def almacen(tmp_path, monkeypatch):
    monkeypatch.setattr(almacenes, "CARPETA_ALMACEN", tmp_path / "almacen")
    return tmp_path / "almacen"


def foto(ancho: int = 2400, alto: int = 1800, orientacion: int = 1, tono: int = 40) -> bytes:
    """Una foto como la de un celular: con el lugar donde se tomó."""
    img = Image.linear_gradient("L").resize((ancho, alto)).convert("RGB")
    img.paste((tono, 160, 90), (0, 0, ancho // 2, alto // 2))
    exif = Image.Exif()
    exif[0x0110], exif[0x0112] = "Telefono de prueba", orientacion
    exif.get_ifd(0x8825)[2] = (6.0, 14.0, 39.0)
    f = io.BytesIO()
    img.save(f, format="JPEG", quality=92, exif=exif)
    return f.getvalue()


@pytest.fixture
def combo(cliente, db, almacen):
    rifador, token = crear_rifador(db)
    rifa = crear_combo(db, rifador, PRODUCTOS)
    originales = {}
    for i, p in enumerate(premios.de_rifa(db, rifa.id), start=1):
        originales[i] = foto(orientacion=6 if i == 2 else 1, tono=40 * i)
        ref = subir_archivo(cliente, token, originales[i], "foto_premio", "premio.png")
        db.add(EvidenciaRifa(rifa_id=rifa.id, premio_id=p.id, tipo=TipoEvidencia.FOTO, archivo_ref=ref, orden=9))
    db.commit()
    return rifa, originales


def _abrir(r) -> Image.Image:
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "image/webp"
    return Image.open(io.BytesIO(r.content))


def test_el_equipo_ve_la_portada_aunque_no_se_haya_publicado(cliente, db, combo):
    rifa, _ = combo
    _, t_admin = crear_admin(db)
    _, t_rifador = crear_rifador(db)
    rifa.estado = EstadoRifa.EN_REVISION
    db.commit()
    ruta = f"/admin/rifas/{rifa.codigo}/portada"
    r = cliente.get(ruta, params={"ancho": 320}, headers=cabeceras(t_admin))
    assert _abrir(r).width == 320 and "private" in r.headers["cache-control"]
    assert cliente.get(f"/rifas/{rifa.codigo}/fotos/1").status_code == 404
    assert cliente.get(ruta, headers=cabeceras(t_rifador)).status_code == 403
    assert cliente.get(ruta).status_code == 401


def test_cada_tamano_pesa_menos_y_no_dice_donde_se_tomo(cliente, combo):
    rifa, originales = combo
    url = f"/rifas/{rifa.codigo}/premios/1/fotos/1"
    # La original dice dónde se tomó: sin ancho sale la grande, nunca ella.
    sin_ancho = cliente.get(url)
    assert _abrir(sin_ancho).width == 1600 and b"Telefono de prueba" not in sin_ancho.content
    pesos = []
    for ancho in (320, 800, 1600):
        r = cliente.get(url, params={"ancho": ancho})
        img = _abrir(r)
        assert img.size == (ancho, ancho * 3 // 4)
        assert not img.getexif() and b"Telefono de prueba" not in r.content
        pesos.append(len(r.content))
    assert pesos == sorted(pesos) and pesos[-1] < len(originales[1])
    assert _abrir(cliente.get(f"/rifas/{rifa.codigo}/portada", params={"ancho": 320})).width == 320
    assert cliente.get(url, params={"ancho": 500}).status_code == 422


def test_la_foto_de_lado_sale_derecha(cliente, combo):
    rifa, _ = combo
    img = _abrir(cliente.get(f"/rifas/{rifa.codigo}/premios/2/fotos/1", params={"ancho": 320}))
    assert img.width == 320 and img.height > img.width


def test_quedan_listas_al_subirla_y_no_se_vuelven_a_hacer(cliente, combo, monkeypatch):
    rifa, _ = combo

    def no(*_a):
        raise AssertionError("ya estaba hecha")

    monkeypatch.setattr(fotos, "_hacer", no)
    assert cliente.get(f"/rifas/{rifa.codigo}/premios/1/fotos/1", params={"ancho": 800}).status_code == 200


def test_las_de_antes_se_hacen_la_primera_vez(cliente, combo, almacen, monkeypatch):
    rifa, _ = combo
    for f in almacen.rglob("*-800.webp"):
        f.unlink()
    veces = []
    hacer = fotos._hacer
    monkeypatch.setattr(fotos, "_hacer", lambda *a: veces.append(1) or hacer(*a))
    url = f"/rifas/{rifa.codigo}/premios/1/fotos/1"
    primera, segunda = (cliente.get(url, params={"ancho": 800}) for _ in range(2))
    assert veces == [1] and primera.content == segunda.content


def test_si_no_cambio_no_se_vuelve_a_bajar(cliente, combo, monkeypatch):
    rifa, _ = combo
    url = f"/rifas/{rifa.codigo}/premios/1/fotos/1"
    chica, original = cliente.get(url, params={"ancho": 320}), cliente.get(url)
    assert "s-maxage=600" in chica.headers["cache-control"]
    assert chica.headers["etag"] != original.headers["etag"]
    monkeypatch.setattr(fotos, "almacen_actual", lambda: pytest.fail("no hace falta abrir el almacén"))
    r = cliente.get(url, params={"ancho": 320}, headers={"If-None-Match": chica.headers["etag"]})
    assert r.status_code == 304 and r.content == b"" and r.headers["etag"] == chica.headers["etag"]


def test_si_la_foto_no_se_puede_abrir_va_la_original(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_combo(db, rifador, PRODUCTOS)
    danada = b"\x89PNG\r\n\x1a\n" + b"esto no es una foto" * 5
    ref = subir_archivo(cliente, token, danada, "foto_premio", "premio.png")
    p = premios.de_rifa(db, rifa.id)[0]
    db.add(EvidenciaRifa(rifa_id=rifa.id, premio_id=p.id, tipo=TipoEvidencia.FOTO, archivo_ref=ref, orden=9))
    db.commit()
    r = cliente.get(f"/rifas/{rifa.codigo}/premios/1/fotos/1", params={"ancho": 320})
    assert r.status_code == 200 and r.content == danada


def test_una_foto_danada_que_dice_donde_se_tomo_no_sale(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = crear_combo(db, rifador, PRODUCTOS)
    ref = subir_archivo(cliente, token, foto()[:3000], "foto_premio", "premio.jpg")
    p = premios.de_rifa(db, rifa.id)[0]
    db.add(EvidenciaRifa(rifa_id=rifa.id, premio_id=p.id, tipo=TipoEvidencia.FOTO, archivo_ref=ref, orden=9))
    db.commit()
    assert cliente.get(f"/rifas/{rifa.codigo}/premios/1/fotos/1", params={"ancho": 320}).status_code == 404


def test_al_borrar_la_foto_se_van_sus_tamanos(cliente, db, almacen):
    _rifador, token = crear_rifador(db)
    ref = subir_archivo(cliente, token, foto(), "foto_premio", "premio.png")
    assert len(list(almacen.rglob("*.webp"))) == 3
    assert cliente.delete(f"/archivos/{ref}", headers={"Authorization": f"Bearer {token}"}).status_code == 204
    assert not [f for f in almacen.rglob("*") if f.is_file()]


def test_la_tarjeta_del_combo_trae_la_foto_de_cada_producto(cliente, combo):
    rifa, _ = combo
    esperadas = [f"/rifas/{rifa.codigo}/premios/{n}/fotos/1" for n in (1, 2)]
    tarjeta = next(r for r in cliente.get("/rifas").json()["items"] if r["codigo"] == rifa.codigo)
    assert [p["portada_url"] for p in tarjeta["premios"]] == esperadas
    assert [p["portada_url"] for p in cliente.get(f"/rifas/{rifa.codigo}").json()["premios"]] == esperadas


def test_el_rifador_ve_su_foto_liviana_antes_de_publicar(cliente, db, almacen):
    _, token = crear_rifador(db)
    _, ajeno = crear_rifador(db)
    original = foto()
    ref = subir_archivo(cliente, token, original, "foto_premio", "premio.png")
    url, h = f"/archivos/{ref}/contenido", cabeceras(token)
    chica = cliente.get(url, params={"ancho": 320}, headers=h)
    assert _abrir(chica).width == 320 and chica.headers["cache-control"].startswith("private")
    assert cliente.get(url, headers=h).content == original
    assert cliente.get(url, params={"ancho": 320}, headers=cabeceras(ajeno)).status_code == 404
    assert cliente.get(url, params={"ancho": 320}).status_code == 401
    repetida = cliente.get(url, params={"ancho": 320}, headers={**h, "If-None-Match": chica.headers["etag"]})
    assert repetida.status_code == 304
