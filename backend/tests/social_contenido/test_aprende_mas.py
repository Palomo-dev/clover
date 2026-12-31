"""Cómo se ve lo que le gusta a cada persona, los letreros cortos, los códigos QR y los videos copiados."""

import io
from typing import Any

import cv2
import numpy as np
import pytest
from sqlalchemy import select

from app.core.config import obtener_settings
from app.modulos.revision_automatica import reglas
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_contenido import contenido, gustos, orden
from app.modulos.social_contenido.modelos import SenalGusto, VideoContenido
from app.modulos.social_contenido.vision import copias, modelo, qr, reconocer
from app.modulos.social_contenido.vision.cuadros import Cuadro
from tests.fabricas import cabeceras, crear_rifador, crear_usuario
from tests.social_contenido.ayudas import rifa_en_venta
from tests.social_contenido.test_gustos import _feed, _video
from tests.social_contenido.test_vision_contenido import _vio

azar = np.random.default_rng(5)
ROJA, AZUL = azar.normal(size=modelo.LARGO), azar.normal(size=modelo.LARGO)


def _se_ve(db: Any, video: Any, como: np.ndarray) -> Any:
    """Los videos de la misma categoría se parecen todos algo; `como` es lo que los separa."""
    e = (np.ones(modelo.LARGO) * 2 + como)[None].astype(np.float32)
    fila = VideoContenido(video_id=video.id, estado="listo", version=modelo.VERSION, visto={})
    fila.vector = copias.empacar(e)
    db.add(fila)
    db.commit()
    return video


def _senales(db: Any, usuario: Any) -> dict[str, float]:
    db.expire_all()
    q = select(SenalGusto.tipo, SenalGusto.fuerza).where(SenalGusto.usuario_id == usuario.id)
    return dict(db.execute(q).all())


def test_entre_motos_sale_primero_la_que_se_ve_como_las_que_le_gustan(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    for n in range(3):
        v = _se_ve(db, _video(db, "Motos"), ROJA)
        cliente.put(f"/videos/{v.codigo}/guardado", headers=h)
        cliente.post(f"/videos/{v.codigo}/vistas", headers=h, json={"segundos": 30})
        if n == 1:  # con dos todavía no se sabe
            gustos.recalcular(db, gustos.fila_de(db, laura.id, crear=True))
            db.commit()
            assert gustos.de(db, laura).parecido == {}
    # Las azules se publican después: sin mirar cómo se ven, saldrían primero.
    rojas = {_se_ve(db, _video(db, "Motos"), ROJA).codigo for _ in range(2)}
    azules = {_se_ve(db, _video(db, "Motos"), AZUL).codigo for _ in range(3)}
    items = _feed(cliente, token)
    assert {i["codigo"] for i in items[:2]} == rojas and {i["codigo"] for i in items[2:5]} == azules
    tope = orden.pesos(db)["gusto"]
    assert all(0 < i["puntaje_partes"]["gusto"] <= tope for i in items)
    assert items[0]["puntaje_partes"]["gusto"] > items[2]["puntaje_partes"]["gusto"]
    # Apagado no se usa; borrado, se olvida.
    cliente.patch("/cuenta/gustos", headers=h, json={"aprender": False})
    db.expire_all()
    assert gustos.de(db, laura).parecido == {} and gustos.fila_de(db, laura.id).parecido
    cliente.delete("/cuenta/gustos", headers=h)
    db.expire_all()
    assert gustos.fila_de(db, laura.id).parecido == {}


def test_abrir_y_apartar_tambien_dicen_que_le_gusta(cliente, db) -> None:
    laura, token = crear_usuario(db)
    h = cabeceras(token)
    rifa = rifa_en_venta(db, crear_rifador(db)[0], categoria="Motos")
    for _ in range(3):
        assert cliente.get(f"/rifas/{rifa.codigo}", headers=h).status_code == 200
    assert _senales(db, laura) == {"rifa": 1.5}
    r = cliente.post(f"/rifas/{rifa.codigo}/reservas", headers=h, json={"numeros": [3, 4]})
    assert r.status_code == 201, r.text
    assert _senales(db, laura) == {"rifa": 1.5, "reserva": 2.5}
    g = cliente.get("/cuenta/gustos", headers=h).json()
    assert g["categorias"][0]["motivo"] == "Apartaste números en 1 rifa y abriste 1 rifa"
    # Si compra, la compra reemplaza lo de apartar.
    pago = {"tipo": "compra_boletos", "hacia": "aprobado", "pagador_id": str(laura.id), "rifa_id": str(rifa.id)}
    gustos.al_pagar(db, pago)
    db.commit()
    assert _senales(db, laura) == {"rifa": 1.5, "compra": 5.0}


def test_abrir_no_cuenta_en_la_suya_ni_apagado_ni_sin_cuenta(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    rifa = db.get(Rifa, _video(db, "Motos", rifador=rifador).rifa_id)
    _, suyo = crear_usuario(db)
    cliente.patch("/cuenta/gustos", headers=cabeceras(suyo), json={"aprender": False})
    for h in (cabeceras(token), cabeceras(suyo), {}):
        assert cliente.get(f"/rifas/{rifa.codigo}", headers=h).status_code == 200
    assert db.scalar(select(SenalGusto.tipo)) is None


# ---- El revisor --------------------------------------------------------------------------------------------------


def _dibujo(semilla: int) -> np.ndarray:
    r = np.random.default_rng(semilla)
    foto = np.full((640, 480, 3), 230, np.uint8)
    for _ in range(60):
        a, b = r.integers(0, 440, 2), r.integers(10, 70, 2)
        cv2.rectangle(foto, [int(x) for x in a], [int(x) for x in a + b], [int(x) for x in r.integers(0, 255, 3)], -1)
    return foto


def _copia(foto: np.ndarray) -> np.ndarray:
    """Recortada, volteada, con otro tamaño, un letrero encima y mal comprimida."""
    c = cv2.resize(foto[40:600, 30:450], (540, 720))[:, ::-1].copy()
    cv2.putText(c, "RIFA", (60, 90), cv2.FONT_HERSHEY_SIMPLEX, 2.5, (0, 0, 255), 6)
    return cv2.imdecode(cv2.imencode(".jpg", c, [cv2.IMWRITE_JPEG_QUALITY, 45])[1], cv2.IMREAD_COLOR)


def test_la_misma_foto_aunque_la_cambien() -> None:
    assert copias.la_misma_foto(_copia(_dibujo(1)), _dibujo(1))
    assert not copias.la_misma_foto(_dibujo(1), _dibujo(2))
    assert not copias.la_misma_foto(np.zeros((300, 300, 3), np.uint8), _dibujo(1))


def test_empacar_guarda_hacia_donde_apunta() -> None:
    e = azar.normal(size=(12, modelo.LARGO)).astype(np.float32)
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    datos = copias.empacar(e)
    assert len(datos) == 12 * modelo.LARGO
    assert ((copias.abrir(datos, modelo.LARGO) * e).sum(axis=1) > 0.999).all()
    assert copias.parejas(e, -e) == []
    assert sorted(copias.parejas(e, e[::-1])) == [(i, 11 - i) for i, _ in sorted(copias.parejas(e, e[::-1]))]


def _numeros(cuantas: int) -> np.ndarray:
    e = np.random.default_rng(9).normal(size=(cuantas, modelo.LARGO)).astype(np.float32)
    return e / np.linalg.norm(e, axis=1, keepdims=True)


@pytest.mark.parametrize(
    ("mismo_rifador", "otras_fotos", "copiado"), [(False, False, True), (True, False, False), (False, True, False)]
)
def test_avisa_si_ya_lo_subio_otro_rifador(db, monkeypatch, mismo_rifador, otras_fotos, copiado) -> None:
    dibujos = [_dibujo(i) for i in range(12)]
    uno, _ = crear_rifador(db)
    primero = _video(db, "Motos", rifador=uno)
    _vio(monkeypatch, fotos=tuple(dibujos), e=_numeros(12))
    contenido.reconocer_videos(db)
    segundo = _video(db, "Motos", **({"rifador": uno} if mismo_rifador else {}))
    segundo.recibido_en = primero.recibido_en.replace(year=primero.recibido_en.year + 1)
    db.commit()
    mias = tuple(_dibujo(100 + i) for i in range(12)) if otras_fotos else tuple(_copia(d) for d in dibujos)
    _vio(monkeypatch, fotos=mias, e=_numeros(12))
    monkeypatch.setattr(contenido.cuadros, "sacar", lambda f, n: [Cuadro(i, d, i) for i, d in enumerate(dibujos)])
    monkeypatch.setattr(contenido, "_del_producto", lambda fotos: list(range(len(fotos))))
    contenido.reconocer_videos(db)
    db.expire_all()
    visto = db.get(VideoContenido, segundo.id).visto
    assert visto["copia"] == (primero.codigo if copiado else None)
    assert db.get(VideoContenido, primero.id).visto["copia"] is None
    detalles = contenido.para_el_semaforo(db, segundo).detalles
    assert detalles.get("copiado") == (f"Se ve igual al video {primero.codigo}, de otro rifador." if copiado else None)


def _con_qr(dice: str) -> np.ndarray:
    codigo = cv2.QRCodeEncoder.create().encode(dice)
    foto = np.full((960, 540, 3), 180, np.uint8)
    foto[300:560, 140:400] = cv2.cvtColor(cv2.resize(codigo, (260, 260), interpolation=cv2.INTER_NEAREST), 8)
    return foto


def test_ve_un_codigo_qr_que_no_es_de_clover() -> None:
    suyo = obtener_settings().url_publica
    assert qr.ajeno(_con_qr("https://wa.me/573001112233")) and qr.ajeno(_con_qr("300 111 2233"))
    assert not qr.ajeno(_con_qr(f"{suyo}/r/RF-00142"))
    assert qr.ajeno(_con_qr(f"{suyo}.otro.co/r/RF-00142"))  # se hace pasar por Clover
    assert not qr.ajeno(_dibujo(3))


def test_el_codigo_qr_y_la_copia_llegan_a_quien_revisa(db, monkeypatch) -> None:
    video = _video(db, "Motos")
    _vio(monkeypatch, codigos=(4, 6))
    contenido.reconocer_videos(db)
    visto = contenido.para_el_semaforo(db, video)
    assert visto.detalles["contacto_dicho"] == "Muestra un código QR en 0:04 y 0:06."
    minimos = {k: 8500 for k in ("rev_videos_premio_pb", "rev_videos_voz_pb", "rev_videos_promesas_pb")}
    minimos |= {k: 9000 for k in ("rev_videos_adultos_pb", "rev_videos_violencia_pb")} | {"rev_videos_reportes": 3}
    rifa = db.get(Rifa, video.rifa_id)
    salen = {c["clave"]: c["color"] for c in reglas.video(db, rifa, rifa.rifador_id, [], visto, False, 0, minimos)}
    assert salen["contacto_dicho"] == "amarillo" and salen["copiado"] == "verde"


def test_lee_un_letrero_que_dura_dos_segundos(monkeypatch) -> None:
    """Un video de un minuto: las 6 fotos de siempre caen cada 10 segundos y el teléfono sale entre el 13 y el 15."""
    leidas = []

    def letreros(foto: Any) -> list[Any]:
        leidas.append(foto)
        que = "Llama al 300 111 2233" if foto[0, 0, 0] == 255 else "RIFA"
        return [type("R", (), {"texto": que, "seguridad": 95, "x1": 0, "x2": 100, "alto": 20})()]

    monkeypatch.setattr(reconocer.lector, "letreros", letreros)

    def cuadro(i: int) -> Cuadro:
        segundo = (i + 0.5) * 60 / 36
        foto = np.zeros((320, 200, 3), np.uint8)
        if 13 <= segundo < 15:
            foto[:40, :120] = 255
        return Cuadro(segundo, foto, i)

    todos = [cuadro(i) for i in range(36)]
    letras, escrito, pantalla = reconocer._letreros(todos[1::3], todos, 60)
    assert len(letras) == 6 and all(dice == "rifa" for dice, _ in letras)
    assert "300 111 2233" in escrito and any(s in (13, 14) for s, dice in pantalla if "300" in dice)
    # Las fotos que no cambiaron no se vuelven a leer: la primera, 6 de siempre, la del letrero y la de cuando
    # se quita.
    assert len(leidas) == 9


def test_la_marca_que_se_oye_confirma_la_que_se_lee() -> None:
    moto = [reconocer.Premio("1", "motos")]
    assert reconocer._marcas([("yamaha", 0.1)], moto)["1"].seguridad_pb == 6000
    assert reconocer._marcas([("yamaha", 0.1), ("esta yamaha es suya", 0.0)], moto)["1"].seguridad_pb == 9000


def test_un_video_sin_abrir_no_deja_sin_mirar(db, monkeypatch) -> None:
    """Si el archivo del otro ya no está, se sigue sin comparar."""
    uno, _ = crear_rifador(db)
    primero = _video(db, "Motos", rifador=uno)
    _vio(monkeypatch, fotos=(_dibujo(1),) * 12, e=_numeros(12))
    contenido.reconocer_videos(db)
    segundo = _video(db, "Motos")
    segundo.recibido_en = primero.recibido_en.replace(year=primero.recibido_en.year + 1)
    db.commit()
    monkeypatch.setattr(contenido, "_abrir", lambda db, video: io.BytesIO(b"nada"))
    assert contenido.reconocer_videos(db) == 1
    db.expire_all()
    assert db.get(VideoContenido, segundo.id).visto["copia"] is None
