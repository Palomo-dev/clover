"""Para qué sirve el premio, según lo que se dice: con eso Descubrir junta una moto de trabajo y un taladro."""

from pathlib import Path

import numpy as np
import pytest

from app.modulos.social_contenido.escucha import temas


@pytest.mark.parametrize(
    ("frase", "tema"),
    [
        ("Con esta moto puede salir a hacer domicilios.", "trabajar"),
        ("Un juego de ollas nuevo para la cocina.", "casa"),
        ("Trae dos controles para jugar con los amigos.", "jugar"),
        ("Incluye tiquetes y hotel por cuatro noches.", "viajar"),
        ("El regalo perfecto para el día de la madre.", "regalar"),
        ("La rifa juega con la Lotería de Medellín.", None),  # del sorteo, no de jugar
        ("Jugar con responsabilidad es lo primero.", None),
        ("Cada boleto vale veinte mil pesos.", None),
        ("Un regalo para su negocio.", None),  # nombra dos: que decida el sentido
    ],
)
def test_lo_que_se_dice_con_todas_sus_letras(frase: str, tema: str | None) -> None:
    assert temas.dicho(frase) == tema


def test_dice_el_tema_con_sus_segundos_y_no_mas_de_dos() -> None:
    frases = [
        (0, "Hola, hoy les muestro el premio de la semana."),
        (4, "Con esta moto puede salir a hacer domicilios."),
        (9, "Le sirve para trabajar todos los días."),
        (14, "Y los domingos se va de paseo con la familia."),
        (20, "También es un regalo de cumpleaños muy bonito."),
    ]
    hallados = temas.de_frases(frases)
    assert hallados[0].codigo == "trabajar" and hallados[0].segundos == (4, 9)
    assert len(hallados) == temas.CUANTOS
    assert temas.de_frases([(0, "Hola."), (3, "Ya casi.")]) == []


def test_acierta_con_frases_que_no_estudio() -> None:
    renglones = (Path(__file__).parents[2] / "scripts/frases_temas.txt").read_text(encoding="utf-8").splitlines()
    examen = [r[1:].split("|", 1) for r in renglones if r.startswith("*")]
    # Una de cada tres: con todas tarda el triple y dice lo mismo.
    letras = dict(zip("THJVR", temas.CODIGOS, strict=True))
    dijo = [(letras.get(c), [t.codigo for t in temas.de_frases([(0, f)])]) for c, f in examen[::3]]
    con = [(bueno, t[0]) for bueno, t in dijo if t]
    assert np.mean([a == b for a, b in con]) >= 0.9
    assert np.mean([bueno in t for bueno, t in dijo if bueno]) >= 0.7


def test_no_hay_temas_delicados() -> None:
    assert set(temas.CODIGOS) == {"trabajar", "casa", "jugar", "viajar", "regalar"}
