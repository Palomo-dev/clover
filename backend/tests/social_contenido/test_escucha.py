"""Pasar la voz a texto y encontrar lo que no se puede decir. El sonido de estas pruebas es sintético."""

import shutil
import subprocess

import imageio_ffmpeg
import numpy as np
import pytest

from app.modulos.social_contenido.conversion import VideoNoSirve
from app.modulos.social_contenido.escucha import dicho, sentido, subtitulos, voz
from app.modulos.social_contenido.escucha.voz import Palabra


def _tipos(frase: str) -> set[str]:
    return {h.tipo for h in dicho.en_texto(frase)}


def _dichas(texto: str, cada: float = 0.4) -> list[Palabra]:
    return [Palabra(w, i * cada, 0.99) for i, w in enumerate(texto.split())]


def test_subtitulos_cortos_parejos_y_sin_repetir_segundo() -> None:
    larga = "esta moto es modelo dos mil veintiséis tiene los papeles al día y se la entregamos en su casa en Cali"
    lineas = subtitulos.armar(_dichas(f"Hola. Sí. {larga}. Compra ya y ganas seguro."))
    assert " ".join(x.texto for x in lineas) == f"Hola. Sí. {larga}. Compra ya y ganas seguro."
    assert all(len(x.texto) <= subtitulos.LARGO + 12 for x in lineas) and min(len(x.texto) for x in lineas[1:]) > 20
    tiempos = [x.tiempo for x in lineas]
    assert tiempos == sorted(set(tiempos)) and tiempos[0] == "00:00"
    assert [h.tipo for x in lineas for h in x.hallados] == ["promesa"]


@pytest.mark.parametrize(
    "frase",
    [
        "Compra tu boleto y ganas seguro",
        "Ganas sí o sí",
        "Te garantizo que te llevas la moto",
        "Aquí todos ganan",
        "Con diez boletos es imposible perder",
        "Ya eres ganador, solo falta que pagues",
        "Aqui si gánas segúro",
    ],
)
def test_nota_una_promesa(frase: str) -> None:
    assert _tipos(frase) == {"promesa"}


@pytest.mark.parametrize("frase", ["Últimos boletos, corran", "Quedan muy poquitos números", "Se están acabando"])
def test_nota_que_apura(frase: str) -> None:
    assert _tipos(frase) == {"escasez"}


@pytest.mark.parametrize(
    "frase",
    [
        "Escríbeme al tres cero cero, uno dos tres, cuarenta y cinco, sesenta y siete",
        "Escríbeme al 300 123 45 67",
        "Mándame un mensaje al WhatsApp",
        "Me puedes pagar por Nequi",
    ],
)
def test_nota_un_contacto_por_fuera(frase: str) -> None:
    assert "contacto" in _tipos(frase)


@pytest.mark.parametrize(
    "frase",
    [
        "La moto lleva seguro obligatorio y todos los papeles al día",
        "El boleto vale veinte mil pesos y el sorteo es el treinta y uno de enero de dos mil veintisiete",
        "Puedes ganar una moto y un casco",
        "Si ganas, te llamamos y te entregamos en tu ciudad",
        "El sorteo es con los últimos cuatro números de la lotería",
        "La consola trae garantía de un año",
    ],
)
def test_lo_normal_no_se_marca(frase: str) -> None:
    assert _tipos(frase) == set()


def test_nota_una_amenaza() -> None:
    assert _tipos("Al que no pague lo voy a matar") == {"odio"}


def test_entiende_lo_que_quiere_decir_aunque_no_use_las_palabras() -> None:
    assert sentido.que_dice("Vaya haciéndole campo a esa moto en el garaje porque ya es de usted") == "promesa"
    assert sentido.que_dice("Le muestro el motor y las llantas, todo original") == "nada"
    assert sentido.que_dice("la moto") == "nada"  # dos palabras no alcanzan para saber


def test_la_frase_que_promete_sale_con_su_segundo_y_su_lugar() -> None:
    palabras = _dichas("Hola, esta es la moto. Vaya buscando dónde parquear porque el viernes la estrena usted.")
    [h] = dicho.en_voz(palabras)
    assert (h.tipo, h.desde, h.segundo) == ("promesa", 5, 2)
    renglones = dicho.renglones(palabras, [h])
    assert [[t["hallazgo"] for t in r["trozos"]] for r in renglones] == [[None], ["promesa"]]
    assert " ".join(t["texto"].strip() for r in renglones for t in r["trozos"]) == " ".join(p.texto for p in palabras)


def test_marca_solo_las_palabras_que_prometen() -> None:
    palabras = _dichas("Compra hoy y ganas seguro mi gente")
    [renglon] = dicho.renglones(palabras, dicho.en_voz(palabras))
    assert [(t["texto"], t["hallazgo"]) for t in renglon["trozos"]] == [
        ("Compra hoy y ", None),
        ("ganas seguro", "promesa"),
        (" mi gente", None),
    ]


def test_un_letrero_que_se_queda_sale_una_sola_vez() -> None:
    assert dicho.letreros([(1, "GANAS SEGURO"), (2, "Ganas seguro"), (5, "Moto 2026")]) == [
        {"inicio": 1, "fin": 2, "texto": "GANAS SEGURO", "hallazgo": "promesa"},
        {"inicio": 5, "fin": 5, "texto": "Moto 2026", "hallazgo": None},
    ]


def test_entre_menos_se_entiende_menos_se_le_cree() -> None:
    notas = [dicho.confianza(c) for c in (1000, 5000, 7500, 9000, 9900)]
    assert notas == sorted(notas) and notas[0] < 9500 <= notas[-1]
    assert dicho.confianza(None) is None


def test_en_silencio_o_con_solo_ruido_no_inventa_palabras() -> None:
    assert voz.oir(np.zeros(voz.FRECUENCIA * 3, np.float32)) == voz.Oido()
    ruido = np.random.default_rng(1).normal(0, 0.1, voz.FRECUENCIA * 4).astype(np.float32)
    oido = voz.oir(ruido)
    assert oido.con_sonido and not oido.habla and oido.claro_pb is None


def test_quita_lo_que_inventa_en_una_pausa_y_deja_lo_que_si_se_dijo(monkeypatch) -> None:
    onda = np.random.default_rng(1).normal(0, 0.1, voz.FRECUENCIA * 6).astype(np.float32)
    onda[voz.FRECUENCIA * 2 : voz.FRECUENCIA * 4] = 0
    dichas = [Palabra("SOAT", 1, 0.9), Palabra("CIPIÓN.", 2.5, 0.7), Palabra("Ayer", 2.6, 0.9), Palabra("Y", 2.8, 0.9)]
    monkeypatch.setattr(voz, "_palabras", lambda probabilidades, desde: dichas)
    assert [p.texto for p in voz.oir(onda).palabras] == ["SOAT", "Ayer", "Y"]


def test_corta_el_sonido_largo_donde_hay_silencio() -> None:
    onda = np.random.default_rng(1).normal(0, 0.1, voz.FRECUENCIA * 50).astype(np.float32)
    onda[voz.FRECUENCIA * 15 : voz.FRECUENCIA * 16] = 0
    tramos = voz._tramos(onda)
    assert 15 <= tramos[0][1] / voz.FRECUENCIA <= 16
    assert [a for a, _ in tramos[1:]] == [b for _, b in tramos[:-1]] and tramos[-1][1] == len(onda)
    assert all(b - a <= voz.TRAMO * voz.FRECUENCIA for a, b in tramos)


def test_saca_el_sonido_de_un_video_y_acepta_uno_mudo(tmp_path) -> None:
    def armar(nombre: str, *sonido: str):
        ruta = tmp_path / nombre
        orden = [imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "lavfi", "-i", "color=gray:s=64x64:d=1"]
        subprocess.run([*orden, *sonido, "-c:v", "libx264", "-pix_fmt", "yuv420p", str(ruta)], check=True)  # noqa: S603
        return ruta

    con = armar("con.mp4", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest")
    onda = voz.sonido(con)
    assert abs(len(onda) / voz.FRECUENCIA - 1) < 0.1 and np.abs(onda).max() > 0.05
    assert len(voz.sonido(armar("mudo.mp4"))) == 0
    (tmp_path / "roto.mp4").write_bytes(b"no es un video")
    with pytest.raises(VideoNoSirve):
        voz.sonido(tmp_path / "roto.mp4")
    shutil.rmtree(tmp_path)
