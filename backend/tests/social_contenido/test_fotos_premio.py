"""El video se compara con las fotos del premio que ya aprobó una persona."""

import io
from typing import Any

import cv2
import numpy as np
import pytest
from sqlalchemy import delete, select

from app.core import reloj
from app.modulos.catalogo.modelos import Parametro
from app.modulos.rifas.modelos import EstadoPremio, EvidenciaRifa, PremioRifa, TipoEvidencia
from app.modulos.social_contenido import contenido, correcciones
from app.modulos.social_contenido.modelos import VideoPremio
from app.modulos.social_contenido.vision import catalogo, fotos_premio, modelo, reconocer
from app.modulos.social_contenido.vision.cuadros import Cuadro
from tests.fabricas import cabeceras, crear_rifador
from tests.social_contenido.ayudas import moderador, rifa_en_venta, subir_archivo, video_directo
from tests.social_contenido.test_vision_contenido import _vio

SEGUNDOS = np.arange(12) * 2.5 + 1.25


def _filas(*parecidos: float) -> np.ndarray:
    """Una foto por parecido con `EJE`, todas de largo 1."""
    p = np.array(parecidos, np.float32)
    e = np.zeros((len(p), modelo.LARGO), np.float32)
    e[:, 0], e[:, 1] = p, np.sqrt(1 - p**2)
    return e


EJE = _filas(1.0)


def test_dice_que_es_el_premio_y_en_que_segundos_sale() -> None:
    video = _filas(*[0.45] * 3, *[0.8] * 5, *[0.45] * 4)
    desde, hasta, seguridad = fotos_premio.comparar(video, SEGUNDOS, 30, {"a": EJE})["a"]
    assert (desde, hasta) == (8, 20) and seguridad == 9800


def test_si_no_se_parece_no_dice_nada_y_con_poco_parecido_no_alcanza() -> None:
    assert fotos_premio.comparar(_filas(*[0.5] * 12), SEGUNDOS, 30, {"a": EJE}) == {}
    poco = fotos_premio.comparar(_filas(*[0.45] * 9, *[0.64] * 3), SEGUNDOS, 30, {"a": EJE})
    assert 6500 < poco["a"][2] < 8000


def test_una_sola_foto_parecida_no_basta() -> None:
    """Un afiche del premio que pasa un momento no es un video del premio."""
    assert fotos_premio.comparar(_filas(0.95, *[0.45] * 11), SEGUNDOS, 30, {"a": EJE}).get("a", (0, 0, 0))[2] < 6500


def test_dos_premios_que_se_ven_iguales_no_se_separan_pero_los_demas_si() -> None:
    otro = np.zeros((1, modelo.LARGO), np.float32)
    otro[0, 2] = 1
    video = np.concatenate([_filas(*[0.9] * 6), np.repeat(otro, 6, axis=0)])
    salida = fotos_premio.comparar(video, SEGUNDOS, 30, {"a": EJE, "b": _filas(0.95), "c": otro})
    assert set(salida) == {"c"} and salida["c"][:2] == (15, 30)


def test_la_nota_sube_con_el_parecido_y_nunca_es_total() -> None:
    notas = [fotos_premio._pb(x) for x in np.arange(0.3, 1.0, 0.01)]
    assert notas == sorted(notas) and notas[0] == 0 and notas[-1] == 9800


def test_mostrar_la_foto_un_momento_no_basta() -> None:
    """Dos de doce fotos idénticas a la aprobada daban 98 %."""
    dos = fotos_premio.comparar(_filas(*[0.99] * 2, *[0.6] * 10), SEGUNDOS, 30, {"a": EJE})
    assert 0 < dos["a"][2] <= 8000
    # Si en el resto del video sale otra cosa de su clase, tampoco basta con la tercera parte.
    cuatro, algo = _filas(*[0.9] * 4, *[0.45] * 8), np.ones(12, bool)
    assert fotos_premio.comparar(cuatro, SEGUNDOS, 30, {"a": EJE}, {"a": algo})["a"][2] <= 8000
    assert fotos_premio.comparar(cuatro, SEGUNDOS, 30, {"a": EJE})["a"][2] >= 9000


# ---- Con los números de las 2.228 fotos del examen fijo ----------------------------------------------------------


class Ensayo:
    """Videos de doce fotos del examen fijo. El producto sale en 3 a 8; en las demás, cosas de otras categorías."""

    def __init__(self) -> None:
        fijo = correcciones._fijo()
        self.e, self.categoria = fijo.fotos, fijo.categoria
        self.fotos = {c: np.flatnonzero(fijo.producto == c) for c in np.unique(fijo.producto)}
        self.de = {c: str(fijo.categoria[x[0]]) for c, x in self.fotos.items()}
        self.azar = np.random.default_rng(7)

    def video(
        self, cuantas: int, otro: bool, veces: int | None = None
    ) -> tuple[reconocer.Premio, np.ndarray, np.ndarray]:
        """El premio, sus fotos aprobadas y el video. `otro`: sale otro producto de la misma categoría."""
        parejas = [(a, b) for a in self.fotos for b in self.fotos if (a != b) == otro and self.de[a] == self.de[b]]
        premio, sale = parejas[self.azar.integers(len(parejas))]
        suyas = self.fotos[premio]
        aprobadas = self.de_la_rifa = self.azar.choice(suyas, min(cuantas, len(suyas) // 2), replace=False)
        veces = veces or int(self.azar.integers(3, 9))
        desde = self.azar.integers(0, 13 - veces)
        video = self.azar.choice(np.flatnonzero(self.categoria != self.de[premio]), 12)
        video[desde : desde + veces] = self.azar.choice(np.setdiff1d(self.fotos[sale], aprobadas), veces)
        codigo = catalogo.visibles()[premio].codigo
        return reconocer.Premio("p", self.de[premio], codigo), self.e[aprobadas], self.e[video]

    def mirar(self, monkeypatch: Any, premio: reconocer.Premio, aprobadas: np.ndarray, e: np.ndarray) -> Any:
        """Lo mismo que hace el trabajo, sin letreros. Mirando de cerca siempre cree ver el premio: lo peor posible."""
        monkeypatch.setattr(reconocer, "_letreros", lambda *_: ([], "", []))
        monkeypatch.setattr(reconocer, "_formato", lambda *_: reconocer.Hallazgo("otro", 0))
        monkeypatch.setattr(modelo, "convertir", lambda fotos: np.repeat(aprobadas[:1], len(fotos), axis=0))
        cuadros = [Cuadro(float(s), np.zeros((10, 10, 3), np.uint8)) for s in SEGUNDOS]
        visto = reconocer.mirar(cuadros, 30, [premio], e)
        visto.fotos = contenido.parecidas(e, SEGUNDOS, 30, {"p": aprobadas}, [premio], visto.contrario)
        # Así decidía antes de comparar con fotos y de mirar de cerca.
        antes = reconocer._partes(modelo.productos(e), SEGUNDOS, 30, [premio]).get("p", (0, 0, 0))[2]
        v = {"seguras": {"p": contenido._sin_dudas(visto, "p", 0)}, "fotos": visto.fotos}
        return antes, contenido._segura(v, "p", False, 0), contenido._segura(v, "p", True, 0)


@pytest.fixture(scope="module")
def ensayo() -> Ensayo:
    return Ensayo()


@pytest.mark.parametrize("cuantas", [1, 6])
def test_otro_producto_de_la_categoria_no_pasa_por_parecerse(monkeypatch, ensayo, cuantas) -> None:
    """Con la nota más alta de las dos pasaban 22 de cada 100 con una foto aprobada y 47 con seis."""
    notas = np.array([ensayo.mirar(monkeypatch, *ensayo.video(cuantas, otro=True)) for _ in range(300)])
    antes, apagado, encendido = (notas >= 9000).mean(axis=0)
    assert encendido <= 0.02 and apagado <= 0.02 and antes <= 0.12
    suyas = np.array([ensayo.mirar(monkeypatch, *ensayo.video(cuantas, otro=False)) for _ in range(300)])
    antes, apagado, encendido = (suyas >= 9000).mean(axis=0)
    assert encendido >= apagado >= antes - 0.02 and encendido >= 0.93


@pytest.mark.parametrize("veces", [1, 2])
def test_verlo_un_solo_momento_no_basta(monkeypatch, ensayo, veces) -> None:
    """Con una sola foto de doce quedaba seguro casi siempre. Dos seguidas son el mismo momento."""
    notas = np.array([ensayo.mirar(monkeypatch, *ensayo.video(1, False, veces)) for _ in range(400)])
    antes, apagado, encendido = (notas >= 8500).mean(axis=0)
    assert antes > 0.7 and apagado <= 0.05 and encendido <= 0.05


class EnsayoEnSegundos(Ensayo):
    """Lo mismo, con el trabajo completo y el tiempo de verdad. El premio se ve `dura` segundos seguidos y lo agarra al
    menos una de las doce fotos. Un cartel es siempre la misma foto; un premio, una distinta cada vez."""

    def segundo_a_segundo(self, monkeypatch: Any, largo: int, dura: float, cartel: bool) -> tuple[int, int, int, int]:
        """Seguridad antes de los dos momentos, apagado y encendido, y cuántas fotos de más miró."""
        premio, aprobadas, _ = self.video(1, False, 1)
        sale = next(c for c in self.fotos if catalogo.visibles()[c].codigo == premio.producto)
        suyas = np.setdiff1d(self.fotos[sale], self.de_la_rifa)
        fondo = np.flatnonzero(self.categoria != self.de[sale])
        doce = (np.arange(12) + 0.5) * largo / 12
        while True:
            empieza = self.azar.uniform(0, largo - dura)
            if ((doce >= empieza) & (doce < empieza + dura)).any():
                break
        la_misma = self.azar.choice(suyas)

        def en(segundos: Any) -> list[Cuadro]:
            return [
                Cuadro(float(s), np.full((10, 10, 3), round(s * 1000), np.int32), i) for i, s in enumerate(segundos)
            ]

        def convertir(fotos: Any) -> np.ndarray:
            filas = []
            for f in fotos:
                if len(f) < 10:  # un pedazo: mirando de cerca siempre cree ver el premio
                    filas.append(aprobadas[0])
                elif empieza <= f[0, 0, 0] / 1000 < empieza + dura:
                    filas.append(self.e[la_misma if cartel else self.azar.choice(suyas)])
                else:
                    filas.append(self.e[self.azar.choice(fondo)])
            return np.stack(filas)

        de_mas: list[float] = []
        monkeypatch.setattr(reconocer, "_letreros", lambda *_: ([], "", []))
        monkeypatch.setattr(reconocer, "_formato", lambda *_: reconocer.Hallazgo("otro", 0))
        monkeypatch.setattr(contenido.cuidado, "mirar", lambda *_: None)
        monkeypatch.setattr(contenido.qr, "ajeno", lambda *_: False)
        monkeypatch.setattr(contenido.voz, "escuchar", lambda *_: None)
        monkeypatch.setattr(contenido.cuadros, "leer", lambda *_: en((np.arange(36) + 0.5) * largo / 36))
        monkeypatch.setattr(contenido.cuadros, "en", lambda _, s: de_mas.extend(s) or en(s), raising=False)
        monkeypatch.setattr(modelo, "convertir", convertir)
        m = contenido._mirar(io.BytesIO(b"\0\0\0\x18ftypmp42"), largo, [premio])
        m.visto.fotos = contenido.parecidas(m.e, m.segundos_e, largo, {"p": aprobadas}, [premio], m.visto.contrario)
        antes = reconocer._partes(modelo.productos(m.e), np.array(m.segundos_e), largo, [premio])
        v = {"seguras": {"p": contenido._sin_dudas(m.visto, "p", 0)}, "fotos": m.visto.fotos}
        return (
            antes.get("p", (0, 0, 0))[2],
            contenido._segura(v, "p", False, 0),
            contenido._segura(v, "p", True, 0),
            len(de_mas),
        )


@pytest.fixture(scope="module")
def en_segundos() -> EnsayoEnSegundos:
    return EnsayoEnSegundos()


@pytest.mark.parametrize("largo", [15, 30, 60])
def test_un_premio_que_se_ve_cinco_segundos_queda_seguro_y_un_cartel_no(monkeypatch, en_segundos, largo) -> None:
    """Contando fotos y no segundos, un premio visible ocho segundos de sesenta siempre iba a una persona. De los
    premios se cuentan los que el reconocedor ya daba por seguros: los demás van a una persona por otra razón."""
    premio = np.array([en_segundos.segundo_a_segundo(monkeypatch, largo, 5, False) for _ in range(250)])
    cartel = np.array([en_segundos.segundo_a_segundo(monkeypatch, largo, 1, True) for _ in range(250)])
    assert (premio[premio[:, 0] >= 9000][:, 1:3] >= 9000).mean(axis=0).min() >= 0.9
    assert (premio[:, 1] <= premio[:, 0]).all()  # durar varios segundos no sube la nota
    assert (cartel[:, 1:3] >= 9000).mean(axis=0).max() <= 0.03
    assert max(premio[:, 3].max(), cartel[:, 3].max()) <= 6


def test_apagado_nunca_esta_mas_seguro_que_antes(monkeypatch, ensayo) -> None:
    """Ni el parecido ni mirar de cerca dan por seguro algo que el reconocedor solo no daba."""
    for otro in (True, False):
        for declarado in (True, False):
            for _ in range(60):
                premio, aprobadas, e = ensayo.video(6, otro)
                premio = premio if declarado else reconocer.Premio("p", premio.categoria, None)
                antes, apagado, _ = ensayo.mirar(monkeypatch, premio, aprobadas, e)
                assert apagado <= antes


def _con_foto(cliente: Any, db: Any, aprobado: bool = True) -> tuple[Any, Any]:
    rifador, token = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, nombre="Guitarra de concierto", categoria="Otros")
    premio = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    premio.estado = EstadoPremio.APROBADO if aprobado else EstadoPremio.POR_REVISAR
    png = cv2.imencode(".png", np.full((80, 60, 3), 120, np.uint8))[1].tobytes()
    ref = subir_archivo(cliente, token, png, proposito="foto_premio", nombre="guitarra.png")
    db.execute(delete(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == TipoEvidencia.FOTO))
    db.add(
        EvidenciaRifa(
            rifa_id=rifa.id,
            premio_id=premio.id,
            tipo=TipoEvidencia.FOTO,
            archivo_ref=ref,
            orden=0,
            creada_en=reloj.ahora(),
        )
    )
    db.commit()
    return video_directo(db, rifa), premio


def _ve(monkeypatch: Any, parecido: float) -> None:
    monkeypatch.setattr(modelo, "convertir", lambda fotos: np.repeat(EJE, len(fotos), axis=0))
    _vio(monkeypatch, e=_filas(*[parecido] * 12), segundos_e=tuple(SEGUNDOS))


def _encender(db: Any) -> None:
    db.get(Parametro, "soc_revisor_usa_fotos_aprobadas").valor = True
    db.commit()


def _parte(db: Any, video: Any) -> Any:
    db.expire_all()
    return db.scalar(select(VideoPremio).where(VideoPremio.video_id == video.id))


def test_reconoce_un_premio_que_no_esta_en_el_catalogo(cliente, db, monkeypatch) -> None:
    _encender(db)
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.8)
    assert contenido.reconocer_videos(db) == 1
    p = _parte(db, video)
    assert (p.desde, p.hasta, p.seguridad_pb, p.estado) == (0, 30, 9800, "reconocido")
    assert contenido.para_el_semaforo(db, video).premios[0].seguridad_pb == 9800
    # Apagarlo también vale para lo que ya se miró.
    db.get(Parametro, "soc_revisor_usa_fotos_aprobadas").valor = False
    db.commit()
    assert contenido.para_el_semaforo(db, video).premios[0].seguridad_pb == 0


def test_la_ficha_dice_lo_mismo_que_el_semaforo(cliente, db, monkeypatch) -> None:
    """Al apagar el interruptor el semáforo bajaba a cero y la ficha seguía en «reconocido» con 98 %."""
    _encender(db)
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.8)
    contenido.reconocer_videos(db)
    _, t = moderador(db)

    def ficha() -> tuple[int, str, int]:
        db.expire_all()
        panel = cliente.get(f"/admin/videos/{video.codigo}/premios", headers=cabeceras(t)).json()
        (p,) = panel["premios"]
        assert p["seguridad_pb"] == contenido.para_el_semaforo(db, video).premios[0].seguridad_pb
        return p["seguridad_pb"], p["estado"], panel["faltan"]

    assert ficha() == (9800, "reconocido", 0)
    db.get(Parametro, "soc_revisor_usa_fotos_aprobadas").valor = False
    db.commit()
    assert ficha() == (0, "por_confirmar", 1)
    # Lo que ya confirmó una persona no cambia con el interruptor.
    _parte(db, video).estado = "confirmado"
    db.commit()
    assert ficha()[1:] == ("confirmado", 0)


def test_de_fabrica_el_parecido_solo_se_le_cuenta_a_quien_revisa(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.8)
    assert contenido.reconocer_videos(db) == 1
    p = _parte(db, video)
    assert (p.desde, p.hasta, p.seguridad_pb, p.estado) == (0, 30, 0, "por_confirmar")
    visto = contenido.para_el_semaforo(db, video)
    assert visto.premios_medidos is False and visto.detalles["premio"] == "Se parece a sus fotos aprobadas."


def test_si_el_video_muestra_otra_cosa_lo_confirma_una_persona(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.5)
    contenido.reconocer_videos(db)
    assert _parte(db, video).estado == "por_confirmar"


def test_las_fotos_que_nadie_ha_aprobado_no_cuentan(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db, aprobado=False)
    _ve(monkeypatch, 0.9)
    contenido.reconocer_videos(db)
    assert _parte(db, video).estado == "por_confirmar"


def test_si_la_foto_ya_no_esta_el_video_se_mira_igual(cliente, db, monkeypatch) -> None:
    video, _ = _con_foto(cliente, db)
    _ve(monkeypatch, 0.9)

    def perdida(_: Any) -> Any:
        raise FileNotFoundError

    monkeypatch.setattr(contenido.archivos, "abrir", perdida)
    assert contenido.reconocer_videos(db) == 1
    assert _parte(db, video).estado == "por_confirmar"
