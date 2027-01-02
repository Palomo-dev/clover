"""Qué producto, marca y tipo de contenido tiene cada video, y cómo afina eso los intereses de la persona."""

import io
from types import SimpleNamespace
from typing import Any

import cv2
import numpy as np
import pytest
from sqlalchemy import delete, func, select, update

from app.core import reloj
from app.core.analisis import AnalisisEnCurso
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import PremioRifa
from app.modulos.social_contenido import contenido, gustos
from app.modulos.social_contenido.escucha import voz
from app.modulos.social_contenido.modelos import EstadoVideo, PremioDetalle, Video, VideoContenido, VideoPremio
from app.modulos.social_contenido.vision import catalogo, cuadros, modelo, reconocer
from app.modulos.social_contenido.vision.cuadros import Cuadro, VideoNoAbre
from app.modulos.social_contenido.vision.cuidado import Cuidado
from app.modulos.social_contenido.vision.reconocer import Hallazgo, Premio, Visto
from tests.fabricas import CARRO, CELULAR, cabeceras, crear_combo, crear_rifador, crear_usuario
from tests.social_contenido.ayudas import moderador, video_directo
from tests.social_contenido.test_gustos import _feed, _video


def _premio(db: Any, video: Any) -> PremioRifa:
    return db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == video.rifa_id).order_by(PremioRifa.orden))


def _nombrar(db: Any, video: Any, nombre: str) -> Any:
    premio = _premio(db, video)
    premio.nombre, premio.descripcion = nombre, None
    db.commit()
    return video


SANO = Cuidado(9900, 9900, (), (), ())


def _vio(monkeypatch: Any, **k: Any) -> None:
    """El reconocedor responde `k` para el primer premio: producto, marca, partes, formato, otros. También lo que se
    oye (`dicho`: palabras una por segundo) y si es sano (`cuidado`)."""

    def mirar(flujo: Any, duracion: int, premios: list[Premio], *_: Any) -> contenido.Mirado:
        v = Visto(12)
        uno = premios[0].id
        if k.get("producto"):
            v.productos[uno] = Hallazgo(*k["producto"], (1, 2))
        if k.get("marca"):
            v.marcas[uno] = Hallazgo(*k["marca"])
        v.partes = {uno: k["parte"]} if k.get("parte") else {}
        v.formato = Hallazgo(*k.get("formato", ("otro", 0)))
        if k.get("de_cerca"):
            v.de_cerca.add(uno)
        if k.get("un_momento"):
            v.un_momento.add(uno)
        if k.get("contrario"):
            v.contrario[uno] = Hallazgo(*k["contrario"])
        v.otros = [Hallazgo(*x) for x in k.get("otros", ())]
        v.letreros = k.get("letreros", "")
        v.pantalla = k.get("pantalla", [])
        palabras = [voz.Palabra(w, float(i), k.get("claro", 0.99)) for i, w in enumerate(k.get("dicho", "").split())]
        oido = None if k.get("sin_oir") else voz.Oido(tuple(palabras), bool(palabras))
        extra = {n: k[n] for n in ("codigos", "fotos", "e", "segundos_e") if n in k}
        return contenido.Mirado(v, k.get("cuidado", SANO), tuple(range(12)), oido, **extra)

    monkeypatch.setattr(contenido, "_mirar", mirar)
    monkeypatch.setattr(contenido, "_abrir", lambda db, video: io.BytesIO())


# ---- El modelo ---------------------------------------------------------------------------------------------------


def test_las_frases_guardadas_son_las_del_catalogo() -> None:
    assert modelo.al_dia(), "Corre: python -m scripts.armar_frases_vision"


def test_en_una_pared_no_inventa_un_producto() -> None:
    pared = np.full((480, 270, 3), (150, 170, 180), np.uint8)
    fotos = [Cuadro(float(i), pared) for i in range(3)]
    v = reconocer.mirar(fotos, 3, [Premio("a", "motos"), Premio("b", "carros")])
    assert all(h.seguridad_pb < 5000 for h in v.productos.values()) and v.marcas == {} and v.partes == {}
    assert v.otros == []


def _foto_de(monkeypatch: Any, *frases: str) -> list[Cuadro]:
    """Fotos que el modelo ve justo como esas frases: así se prueban las cuentas sin fotos de nadie."""
    e, lugar = modelo._frases()
    filas = np.stack([e[lugar[f]] for f in frases])
    nada = e[lugar[catalogo.NADA[0]]]
    # De cerca no se ve nada más: los pedazos llegan más pequeños que la foto.
    monkeypatch.setattr(
        modelo, "convertir", lambda fotos: filas if len(fotos[0]) == 96 else np.stack([nada] * len(fotos))
    )
    negra = np.zeros((96, 54, 3), np.uint8)
    return [Cuadro(i + 0.5, negra) for i in range(len(frases))]


def test_dice_en_que_segundos_sale_cada_premio_del_combo(monkeypatch) -> None:
    moto = catalogo.PRODUCTO["moto-deportiva"].frases[0]
    iphone = catalogo.PRODUCTO["celular-iphone"].frases[0]
    fotos = _foto_de(monkeypatch, moto, moto, moto, iphone, iphone, iphone)
    v = reconocer.mirar(fotos, 6, [Premio("m", "motos"), Premio("c", "celulares")])
    assert v.partes["m"][:2] == (0, 3) and v.partes["c"][:2] == (3, 6)
    assert v.productos["m"].codigo == "moto-deportiva" and v.productos["c"].codigo == "celular-iphone"
    # Dos celulares iguales no se separan solos.
    assert reconocer.mirar(fotos, 6, [Premio("a", "celulares"), Premio("b", "celulares")]).partes == {}


def _con_pequeno(monkeypatch: Any, donde: dict[int, str]) -> list[Cuadro]:
    """Seis fotos donde entera no se ve nada. En las de `donde`, el pedazo de abajo a la derecha sí muestra algo."""
    e, lugar = modelo._frases()
    nada = e[lugar[catalogo.NADA[0]]]

    def convertir(fotos: list[Any]) -> np.ndarray:
        return np.stack([e[lugar[donde[int(f[-1, -1, 0])]]] if f[-1, -1, 1] and len(f) < 90 else nada for f in fotos])

    monkeypatch.setattr(modelo, "convertir", convertir)
    fotos = [np.zeros((100, 60, 3), np.uint8) for _ in range(6)]
    for i in donde:
        fotos[i][-1, -1] = (i, 1, 0)
    return [Cuadro(i + 0.5, f) for i, f in enumerate(fotos)]


def test_un_premio_pequeno_se_busca_por_pedazos(monkeypatch) -> None:
    moto = catalogo.PRODUCTO["moto-deportiva"].frases[0]
    fotos = _con_pequeno(monkeypatch, {1: moto, 2: moto, 3: moto})
    v = reconocer.mirar(fotos, 6, [Premio("m", "motos")])
    assert v.productos["m"].codigo == "moto-deportiva" and v.productos["m"].segundos == (1, 2, 3)
    assert v.partes["m"][:2] == (1, 4)


def test_un_pedazo_de_una_sola_foto_no_basta(monkeypatch) -> None:
    moto, scooter = (catalogo.PRODUCTO[x].frases[0] for x in ("moto-deportiva", "moto-scooter"))
    assert reconocer.mirar(_con_pequeno(monkeypatch, {1: moto}), 6, [Premio("m", "motos")]).productos == {}
    v = reconocer.mirar(_con_pequeno(monkeypatch, {1: moto, 4: scooter}), 6, [Premio("m", "motos")])
    assert v.productos == {} and v.partes == {}


def test_lo_que_no_es_de_la_rifa_queda_solo_para_el_equipo(monkeypatch) -> None:
    moto = catalogo.PRODUCTO["moto-deportiva"].frases[0]
    nevera = catalogo.PRODUCTO["nevera"].frases[0]
    v = reconocer.mirar(_foto_de(monkeypatch, moto, moto, nevera, nevera), 4, [Premio("m", "motos")])
    assert v.productos["m"].codigo == "moto-deportiva" and [h.codigo for h in v.otros] == ["nevera"]


def test_lee_la_marca_escrita_y_con_una_sola_vez_no_basta() -> None:
    premios = [Premio("m", "motos")]
    assert reconocer._marcas([("nueva yamaha 2026", 0.1), ("yamaha", 0.1), ("", 0)], premios)["m"].seguridad_pb == 9000
    assert reconocer._marcas([("yamaha", 0.1), ("", 0)], premios)["m"].seguridad_pb == 6000
    assert reconocer._marcas([("samsung", 0.1), ("samsung", 0.1)], premios) == {}


def test_saca_fotos_de_un_video_de_verdad_y_rechaza_lo_que_no_es(tmp_path) -> None:
    ruta = tmp_path / "v.mp4"
    v = cv2.VideoWriter(str(ruta), cv2.VideoWriter_fourcc(*"mp4v"), 10, (64, 96))
    for i in range(40):
        v.write(np.full((96, 64, 3), 255 if i >= 20 else 0, np.uint8))
    v.release()
    with open(ruta, "rb") as f:
        fotos = cuadros.sacar(f, 4)
    assert [round(c.segundo, 1) for c in fotos] == [0.5, 1.5, 2.5, 3.5]
    assert [c.foto.mean() > 128 for c in fotos] == [False, False, True, True]
    # Una lista que manda a leer otra dirección no es un video.
    for malo in (b"#EXTM3U\nhttp://ejemplo.test/x.ts\n", b"", ruta.read_bytes()[:200]):
        with pytest.raises(VideoNoAbre):
            cuadros.sacar(io.BytesIO(malo))


def test_pasar_el_video_de_corrido_da_las_mismas_fotos_que_saltar(tmp_path, monkeypatch) -> None:
    ruta = tmp_path / "v.mp4"
    v = cv2.VideoWriter(str(ruta), cv2.VideoWriter_fourcc(*"mp4v"), 30, (64, 96))
    for i in range(200):
        foto = np.zeros((96, 64, 3), np.uint8)
        foto[:, : 1 + i * 63 // 200] = (i, 255 - i, i // 2)
        v.write(foto)
    v.release()
    de_corrido = cuadros.leer(ruta, 36, nitida=True)
    monkeypatch.setattr(cuadros, "SALTO", 0)
    saltando = cuadros.leer(ruta, 36, nitida=True)
    assert len(de_corrido) == 36 and [c.segundo for c in de_corrido] == [c.segundo for c in saltando]
    assert all(np.array_equal(a.foto, b.foto) for a, b in zip(de_corrido, saltando, strict=True))


def test_de_cada_momento_se_queda_con_la_foto_mas_nitida(tmp_path) -> None:
    ruta = tmp_path / "v.mp4"
    v = cv2.VideoWriter(str(ruta), cv2.VideoWriter_fourcc(*"mp4v"), 30, (320, 480))
    nitida = np.zeros((480, 320, 3), np.uint8)
    nitida[:, ::16] = 255
    borrosa = cv2.GaussianBlur(nitida, (0, 0), 9)
    for i in range(120):
        v.write(nitida if i % 30 >= 20 else borrosa)  # la del medio de cada segundo sale movida
    v.release()
    fotos = cuadros.leer(ruta, 4, nitida=True)
    assert [round(c.segundo, 2) for c in fotos] == [0.77, 1.77, 2.77, 3.77]
    assert all(c.foto.std() > 40 for c in fotos)


def _como_antes(ruta: Any, cuantos: int, seguido: bool) -> list[Cuadro]:
    """La cuenta de antes de buscar la foto más nítida, copiada tal cual."""
    video = cv2.VideoCapture(str(ruta), cv2.CAP_FFMPEG)
    total, por_segundo = video.get(cv2.CAP_PROP_FRAME_COUNT), video.get(cv2.CAP_PROP_FPS)
    salida, va = [], 0
    for i in range(cuantos):
        segundo = (i + 0.5) * total / por_segundo / cuantos
        lugar = int(segundo * por_segundo + 0.5)
        while seguido and va <= lugar:
            seguido = video.grab()
            va += 1
        if seguido:
            bien, foto = video.retrieve()
        else:
            video.set(cv2.CAP_PROP_POS_MSEC, segundo * 1000)
            bien, foto = video.read()
        if bien and foto is not None:
            salida.append(Cuadro(segundo, cuadros.reducir(foto, cuadros.LADO), i))
    video.release()
    return salida


@pytest.mark.parametrize("seguido", [True, False])
@pytest.mark.parametrize(("por_segundo", "fotos"), [(30, 311), (24, 200), (29.97, 97)])
def test_apagado_escoge_los_mismos_cuadros_de_siempre(tmp_path, monkeypatch, seguido, por_segundo, fotos) -> None:
    """Un video movido con carteles cortos: la foto más nítida se iría a los carteles."""
    ruta, azar = tmp_path / "v.mp4", np.random.default_rng(3)
    v = cv2.VideoWriter(str(ruta), cv2.VideoWriter_fourcc(*"mp4v"), por_segundo, (160, 240))
    fondo = cv2.GaussianBlur(azar.integers(0, 255, (240, 400, 3), np.uint8), (0, 0), 6)
    for i in range(fotos):
        foto = fondo[:, i % 240 : i % 240 + 160].copy()
        if i % 40 < 9:
            cv2.putText(foto, "GANA YA", (5, 120), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (255, 255, 255), 3)
        v.write(foto)
    v.release()
    if not seguido:
        monkeypatch.setattr(cuadros, "SALTO", 0)
    for cuantos in (cuadros.CUANTOS, cuadros.PARA_CUIDAR):  # las del producto y las de las caras
        antes, ahora = _como_antes(ruta, cuantos, seguido), cuadros.leer(ruta, cuantos)
        assert [(c.segundo, c.lugar) for c in ahora] == [(c.segundo, c.lugar) for c in antes]
        assert all(np.array_equal(a.foto, b.foto) for a, b in zip(ahora, antes, strict=True))
    if fotos / cuadros.PARA_CUIDAR >= 3:  # en uno más corto no hay otras dos fotos para escoger
        nitidas = cuadros.leer(ruta, cuadros.PARA_CUIDAR, nitida=True)
        assert [c.segundo for c in nitidas] != [c.segundo for c in ahora]  # encendido sí cambia


def test_abre_el_video_en_los_segundos_que_le_piden(tmp_path) -> None:
    ruta = tmp_path / "v.mp4"
    v = cv2.VideoWriter(str(ruta), cv2.VideoWriter_fourcc(*"mp4v"), 30, (160, 240))
    for i in range(240):
        v.write(np.full((240, 160, 3), i, np.uint8))
    v.release()
    fotos = cuadros.en(ruta, [6.5, 2.0, 99.0])  # el que no existe no sale
    assert [c.segundo for c in fotos] == [2.0, 6.5]
    assert [abs(c.foto.mean() - x) < 4 for c, x in zip(fotos, (60, 195), strict=True)] == [True, True]
    (tmp_path / "malo.mp4").write_bytes(b"no es un video")
    assert cuadros.en(tmp_path / "malo.mp4", [1.0]) == []


@pytest.mark.parametrize("encendido", [False, True])
def test_la_foto_nitida_solo_se_busca_si_esta_encendida(db, monkeypatch, encendido) -> None:
    assert db.get(Parametro, "soc_revisor_foto_nitida").valor is False
    db.get(Parametro, "soc_revisor_foto_nitida").valor = encendido
    _video(db, "Motos")
    pedidas = []

    def leer(ruta: Any, cuantos: int, nitida: bool = False) -> Any:
        pedidas.append(nitida)
        raise VideoNoAbre("prueba")

    monkeypatch.setattr(contenido, "_abrir", lambda *_: io.BytesIO(b"\0\0\0\x18ftypmp42"))
    monkeypatch.setattr(cuadros, "leer", leer)
    contenido.reconocer_videos(db)
    assert pedidas == [encendido]


# ---- Lo que queda guardado ---------------------------------------------------------------------------------------


def test_lo_declarado_se_lee_sin_mirar_el_video_y_se_corrige_si_cambia(db) -> None:
    v = _nombrar(db, _video(db, "Motos"), "Yamaha NMAX 2026")
    assert contenido.declarar_pendientes(db) == 1 and contenido.declarar_pendientes(db) == 0
    fila = db.scalar(select(PremioDetalle))
    assert (fila.producto, fila.marca, fila.producto_origen) == ("moto-scooter", "yamaha", "declarado")
    _nombrar(db, v, "Honda XR150")
    assert contenido.declarar_pendientes(db) == 1
    db.refresh(fila)
    assert (fila.producto, fila.marca) == ("moto-todoterreno", "honda")


def test_reconoce_lo_que_el_rifador_no_escribio(db, monkeypatch) -> None:
    v = _nombrar(db, _video(db, "Motos"), "La moto de tus sueños")
    _vio(monkeypatch, producto=("moto-deportiva", 9200), marca=("yamaha", 9000), formato=("persona_explica", 9100))
    assert contenido.reconocer_videos(db) == 1 and contenido.reconocer_videos(db) == 0
    fila = db.scalar(select(PremioDetalle))
    assert (fila.producto, fila.producto_origen, fila.marca, fila.marca_origen) == (
        "moto-deportiva",
        "reconocido",
        "yamaha",
        "reconocido",
    )
    assert db.get(VideoContenido, v.id).formato == "persona_explica"


def test_con_poca_seguridad_no_se_usa_y_queda_por_confirmar(cliente, db, monkeypatch) -> None:
    v = _nombrar(db, _video(db, "Motos"), "La moto de tus sueños")
    _vio(monkeypatch, producto=("moto-deportiva", 7000), formato=("persona_explica", 6000))
    contenido.reconocer_videos(db)
    fila = db.scalar(select(PremioDetalle))
    assert fila.producto is None and fila.sugerido["producto"] == "moto-deportiva"
    assert db.get(VideoContenido, v.id).formato is None
    _, t = moderador(db)
    p = cliente.get(f"/admin/videos/{v.codigo}/premios", headers=cabeceras(t)).json()
    assert p["premios"][0]["sugerido"] == {
        "producto": "moto-deportiva",
        "producto_nombre": "Moto deportiva",
        "seguridad_pb": 7000,
        "contradice": False,
    }


def test_si_el_video_contradice_lo_declarado_manda_lo_declarado_y_se_avisa(db, monkeypatch) -> None:
    _nombrar(db, _video(db, "Motos"), "Yamaha NMAX 2026")
    _vio(monkeypatch, producto=("moto-deportiva", 9500))
    contenido.reconocer_videos(db)
    fila = db.scalar(select(PremioDetalle))
    assert (fila.producto, fila.producto_origen) == ("moto-scooter", "declarado")
    assert fila.sugerido["producto"] == "moto-deportiva" and fila.sugerido["contradice"] is True


def test_lo_que_dijo_una_persona_no_se_vuelve_a_tocar(cliente, db, monkeypatch) -> None:
    v = _nombrar(db, _video(db, "Motos"), "La moto de tus sueños")
    premio = _premio(db, v)
    _, t = moderador(db)
    url = f"/admin/videos/{v.codigo}/premios"
    uno = {"premio_id": str(premio.id), "desde": 0, "hasta": 10, "producto": "moto-urbana", "marca": "bajaj"}
    r = cliente.put(url, headers=cabeceras(t), json={"premios": [uno], "formato": "prueba_en_uso"})
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["premios"][0]["producto_nombre"] == "Moto urbana" and p["premios"][0]["producto_origen"] == "persona"
    assert p["contenido"]["formato"] == "prueba_en_uso" and p["faltan"] == 0
    assert {x["codigo"] for x in p["premios"][0]["productos"]} == {x.codigo for x in catalogo.productos_de("motos")}
    _vio(monkeypatch, producto=("moto-deportiva", 9900), marca=("yamaha", 9900), formato=("persona_explica", 9900))
    contenido.reconocer_videos(db)
    _nombrar(db, v, "Yamaha NMAX")
    contenido.declarar_pendientes(db)
    fila = db.scalar(select(PremioDetalle))
    db.refresh(fila)
    assert (fila.producto, fila.marca) == ("moto-urbana", "bajaj")
    assert db.get(VideoContenido, v.id).formato == "prueba_en_uso"
    # Un producto de otra categoría no entra.
    malo = {**uno, "producto": "nevera"}
    r = cliente.put(url, headers=cabeceras(t), json={"premios": [malo]})
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "PRODUCTO_INVALIDO"


def test_los_segundos_que_vio_reemplazan_lo_que_no_habia_visto_nadie(cliente, db, monkeypatch) -> None:
    rifador, _ = crear_rifador(db)
    combo = crear_combo(db, rifador, [CARRO, CELULAR], cantidad=1000, con_numeros=False)
    video_directo(db, combo)
    _vio(monkeypatch, producto=("carro-suv", 9200), parte=(0, 12, 9400))
    contenido.reconocer_videos(db)
    filas = db.execute(
        select(VideoPremio.estado, VideoPremio.desde, VideoPremio.hasta)
        .join(PremioRifa, PremioRifa.id == VideoPremio.premio_id)
        .order_by(PremioRifa.orden)
    ).all()
    assert [tuple(f) for f in filas] == [("reconocido", 0, 12), ("por_confirmar", None, None)]
    # Descubrir dice en qué segundo sale cada premio, solo de los que se sabe.
    carro = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == combo.id, PremioRifa.orden == 1))
    sale = [{"premio_id": str(carro.id), "desde": 0, "hasta": 12}]
    assert [i["premios_en_video"] for i in _feed(cliente, None)] == [sale]


def test_si_el_video_no_abre_se_intenta_tres_veces_y_no_estorba(cliente, db) -> None:
    v = _video(db, "Motos")
    assert contenido.reconocer_videos(db) == 0
    fila = db.get(VideoContenido, v.id)
    assert (fila.estado, fila.intentos) == ("fallo", 1)
    assert contenido.reconocer_videos(db) == 0 and fila.intentos == 1  # no insiste enseguida
    for n in (2, 3, 3):
        db.refresh(fila)
        fila.analizado_en = fila.analizado_en - contenido.ESPERA * 2
        db.commit()
        contenido.reconocer_videos(db)
        db.refresh(fila)
        assert fila.intentos == n
    assert [i["codigo"] for i in _feed(cliente, None)] == [v.codigo]


# ---- Los intereses -----------------------------------------------------------------------------------------------


def _aprende(cliente: Any, db: Any, h: dict[str, str], nombre: str, cuantos: int, segundos: int = 30) -> None:
    for _ in range(cuantos):
        v = _nombrar(db, _video(db, "Motos"), nombre)
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": segundos})
    contenido.declarar_pendientes(db)


def test_entre_motos_sale_primero_el_tipo_y_la_marca_que_mas_ve(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _aprende(cliente, db, h, "Yamaha R15", 3)
    deportiva = _nombrar(db, _video(db, "Motos", dias=70), "Kawasaki Ninja 300")
    marca = _nombrar(db, _video(db, "Motos", dias=70), "Yamaha NMAX")
    otra = _nombrar(db, _video(db, "Motos", dias=70), "Honda XR150")
    contenido.declarar_pendientes(db)
    items = _feed(cliente, token)[:3]
    assert [i["codigo"] for i in items] == [deportiva.codigo, marca.codigo, otra.codigo]
    puntos = [i["puntaje_partes"]["gusto"] for i in items]
    assert puntos[0] > puntos[1] > puntos[2] > 0
    assert items[0]["por_que"][0] == "Porque te gustan las motos deportivas"
    assert items[1]["por_que"][0] == "Porque ves videos de Yamaha"
    assert items[2]["por_que"][0] == "Porque te gustan las motos"
    g = cliente.get("/cuenta/gustos", headers=h).json()
    assert g["categorias"][0]["detalles"] == [
        {"tipo": "producto", "codigo": "moto-deportiva", "nombre": "Moto deportiva"},
        {"tipo": "marca", "codigo": "yamaha", "nombre": "Yamaha"},
    ]
    assert "Qué productos, marcas y tipos de video ves, y cómo se ven" in g["usamos"]


def test_con_dos_videos_todavia_no_saca_conclusiones(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)
    _aprende(cliente, db, h, "Yamaha R15", 2)
    assert cliente.get("/cuenta/gustos", headers=h).json()["categorias"][0]["detalles"] == []


def test_pasar_rapido_un_producto_lo_baja_pero_no_borra_la_categoria(cliente, db) -> None:
    laura, token = crear_usuario(db)
    laura.intereses = ["motos"]
    db.commit()
    h = cabeceras(token)
    for _ in range(4):
        v = _nombrar(db, _video(db, "Motos"), "Yamaha NMAX")
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": 1, "salida": "deslizo"})
    scooter = _nombrar(db, _video(db, "Motos"), "Vespa Primavera")
    trocha = _nombrar(db, _video(db, "Motos"), "Honda XR150")
    contenido.declarar_pendientes(db)
    items = _feed(cliente, token)
    assert [i["codigo"] for i in items[:2]] == [trocha.codigo, scooter.codigo]
    assert 0 < items[1]["puntaje_partes"]["gusto"] < items[0]["puntaje_partes"]["gusto"]


def test_quitar_un_producto_borrar_y_apagar(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    _aprende(cliente, db, h, "Yamaha R15", 3)
    r = cliente.delete("/cuenta/gustos/detalles/producto/moto-deportiva", headers=h)
    assert r.status_code == 200, r.text
    assert [d["codigo"] for d in r.json()["categorias"][0]["detalles"]] == ["yamaha"]
    fila = gustos.fila_de(db, laura.id, crear=True)
    gustos.recalcular(db, fila)
    db.commit()
    assert "moto-deportiva" not in fila.detalle.get("producto", {})
    assert cliente.delete("/cuenta/gustos/detalles/producto/no-existe", headers=h).status_code == 404
    cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False})
    nueva = _nombrar(db, _video(db, "Motos"), "Yamaha R15")
    contenido.declarar_pendientes(db)
    assert next(i for i in _feed(cliente, token) if i["codigo"] == nueva.codigo)["puntaje_partes"]["gusto"] == 0
    cliente.delete("/cuenta/gustos", headers=h)
    db.refresh(fila)
    assert fila.detalle == {} and fila.detalle_fuera == []


def test_el_tipo_de_video_que_le_gusta_desempata(cliente, db) -> None:
    laura, token = crear_usuario(db)
    laura.intereses = ["motos"]
    h = cabeceras(token)

    def con(formato: str, video: Any) -> Any:
        db.add(VideoContenido(video_id=video.id, estado="listo", formato=formato, version=modelo.VERSION, visto={}))
        db.commit()
        return video

    for _ in range(3):
        v = con("persona_explica", _video(db, "Celulares"))
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": 30})
    explica = con("persona_explica", _video(db, "Motos"))
    cerca = con("producto_de_cerca", _video(db, "Motos"))
    items = _feed(cliente, token)[:2]
    assert [i["codigo"] for i in items] == [explica.codigo, cerca.codigo]
    assert cliente.get("/cuenta/gustos", headers=h).json()["contenidos"] == [
        {"tipo": "formato", "codigo": "persona_explica", "nombre": "Una persona explica"}
    ]
    assert db.scalar(select(func.count()).select_from(VideoContenido)) == 5


def test_un_video_que_rompe_el_reconocedor_no_deja_sin_mirar_a_los_demas(db, monkeypatch) -> None:
    _video(db, "Motos"), _video(db, "Motos")
    _vio(monkeypatch, producto=("moto-deportiva", 9200))
    bien, veces = contenido._mirar, []

    def mirar(*a: Any) -> contenido.Mirado:
        veces.append(1)
        if len(veces) == 1:
            raise RuntimeError("raro")
        return bien(*a)

    monkeypatch.setattr(contenido, "_mirar", mirar)
    assert contenido.reconocer_videos(db) == 1
    estados = db.scalars(select(VideoContenido.estado).order_by(VideoContenido.estado)).all()
    assert estados == ["fallo", "listo"]


def test_el_tipo_de_video_se_guarda_sin_mandar_premios(cliente, db) -> None:
    v = _video(db, "Motos")
    _, t = moderador(db)
    url = f"/admin/videos/{v.codigo}/premios"
    antes = cliente.get(url, headers=cabeceras(t)).json()
    r = cliente.put(url, headers=cabeceras(t), json={"formato": "prueba_en_uso"})
    assert r.status_code == 200, r.text
    assert r.json()["contenido"]["formato"] == "prueba_en_uso"
    # Nadie confirmó cuándo sale el premio: eso queda como estaba.
    cuando = [(x["estado"], x["desde"], x["hasta"]) for x in antes["premios"]]
    assert [(x["estado"], x["desde"], x["hasta"]) for x in r.json()["premios"]] == cuando
    vacio = cliente.put(url, headers=cabeceras(t), json={"premios": []})
    assert vacio.status_code == 422 and vacio.json()["error"]["codigo"] == "NADA_QUE_GUARDAR"


def test_un_televisor_en_tecnologia_se_reconoce_se_corrige_y_se_puede_quitar(cliente, db, monkeypatch) -> None:
    v = _nombrar(db, _video(db, "Computadores y tecnología"), "Televisor de 65 pulgadas")
    premio = _premio(db, v)
    assert contenido.declarar_pendientes(db) >= 1
    assert db.get(PremioDetalle, premio.id).producto == "televisor"
    # Se mira con lo que es, no con los computadores.
    assert [(p.categoria, p.producto) for p in contenido._esperados(db, v.rifa_id)] == [
        ("electrodomesticos", "televisor")
    ]
    _, t = moderador(db)
    url = f"/admin/videos/{v.codigo}/premios"
    p = cliente.get(url, headers=cabeceras(t)).json()["premios"][0]
    assert "televisor" in {x["codigo"] for x in p["productos"]}
    assert "challenger" in {x["codigo"] for x in p["marcas"]}
    parte = {"premio_id": str(premio.id), "desde": 0, "hasta": 9, "producto": "televisor", "marca": "challenger"}
    r = cliente.put(url, headers=cabeceras(t), json={"premios": [parte]})
    assert r.status_code == 200, r.text
    fila = SimpleNamespace(aprender=True, detalle={"producto": {"televisor": 2}, "marca": {"challenger": 1}})
    for categoria in ("computadores-y-tecnologia", "electrodomesticos"):
        assert [x["codigo"] for x in gustos._detalles(fila, categoria)] == ["televisor", "challenger"]
    assert gustos._detalles(fila, "celulares") == []


# ---- En qué orden se miran, y los de una versión anterior --------------------------------------------------------


def _orden(monkeypatch: Any, hora: int = 12) -> list[str]:
    """Lo que se mira, en orden. Ningún video abre: aquí solo importa cuál sigue."""
    ahora = reloj.ahora().astimezone(reloj.ZONA_NEGOCIO).replace(hour=hora)
    monkeypatch.setattr(reloj, "ahora", lambda: ahora)
    vistos: list[str] = []

    def abrir(_: Any, video: Any) -> Any:
        vistos.append(video.codigo)
        raise VideoNoAbre("prueba")

    monkeypatch.setattr(contenido, "_abrir", abrir)
    return vistos


def _ya_mirado(db: Any, video: Any, version: int = modelo.VERSION - 1) -> Any:
    visto: dict[str, Any] = {"hallados": [], "leidos": [], "menor": [], "desnudo": [], "arma": []}
    db.add(VideoContenido(video_id=video.id, estado="listo", version=version, visto=visto, formato="persona_explica"))
    db.commit()
    return video


def test_lo_que_espera_a_una_persona_va_primero_y_lo_viejo_de_ultimo(db, monkeypatch) -> None:
    viejo = _ya_mirado(db, _video(db, "Motos"))
    nuevo = _video(db, "Motos")
    espera = _video(db, "Motos")
    espera.estado = EstadoVideo.EN_REVISION
    db.commit()
    vistos = _orden(monkeypatch, hora=3)
    contenido.reconocer_videos(db)
    assert vistos == [espera.codigo, nuevo.codigo, viejo.codigo]


def test_el_que_llega_mientras_se_mira_otro_pasa_adelante_de_los_viejos(db, monkeypatch) -> None:
    viejos = [_ya_mirado(db, _video(db, "Motos")) for _ in range(3)]
    llega = _ya_mirado(db, _video(db, "Motos"), version=modelo.VERSION)
    vistos = _orden(monkeypatch, hora=3)
    abrir = contenido._abrir

    def y_llega(sesion: Any, video: Any) -> Any:
        if not vistos:
            db.execute(delete(VideoContenido).where(VideoContenido.video_id == llega.id))
            db.execute(update(Video).where(Video.id == llega.id).values(estado=EstadoVideo.EN_REVISION))
            db.commit()
        return abrir(sesion, video)

    monkeypatch.setattr(contenido, "_abrir", y_llega)
    contenido.reconocer_videos(db)
    assert vistos[1] == llega.codigo and set(vistos) == {v.codigo for v in [*viejos, llega]}


def test_de_dia_los_publicados_con_la_version_anterior_no_se_vuelven_a_mirar(db, monkeypatch) -> None:
    viejo = _ya_mirado(db, _video(db, "Motos"))
    vistos = _orden(monkeypatch)
    assert contenido.reconocer_videos(db) == 0 and vistos == []
    contenido.para_el_semaforo(db, viejo)  # lo que vio la otra versión sigue valiendo
    # En revisión sí se mira ya: lo que decide es lo de hoy.
    viejo.estado = EstadoVideo.EN_REVISION
    db.commit()
    with pytest.raises(AnalisisEnCurso):
        contenido.para_el_semaforo(db, viejo)
    contenido.reconocer_videos(db)
    assert vistos == [viejo.codigo]


def test_si_de_noche_no_abre_lo_que_ya_se_sabia_se_queda(db, monkeypatch) -> None:
    viejo = _ya_mirado(db, _video(db, "Motos"))
    vistos = _orden(monkeypatch, hora=3)
    contenido.reconocer_videos(db)
    contenido.reconocer_videos(db)
    db.expire_all()
    fila = db.get(VideoContenido, viejo.id)
    assert vistos == [viejo.codigo] and (fila.estado, fila.formato) == ("listo", "persona_explica")


def test_lo_que_solo_se_vio_de_cerca_se_sugiere_y_no_se_anota_solo(db, monkeypatch) -> None:
    v = _nombrar(db, _video(db, "Motos"), "La moto de tus sueños")
    _vio(monkeypatch, producto=("moto-deportiva", 9500), de_cerca=True)
    contenido.reconocer_videos(db)
    fila = db.scalar(select(PremioDetalle).where(PremioDetalle.premio_id == _premio(db, v).id))
    assert fila.producto is None and fila.sugerido["producto"] == "moto-deportiva"
