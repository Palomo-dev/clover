"""Listas de motivos del módulo: apagar y volver a encender un área."""

from typing import Any

APAGAR = "revision_apagar"
ENCENDER = "revision_encender"


def _lista(lista: str, filas: list[tuple[str, str]]) -> list[dict[str, Any]]:
    return [
        {
            "lista": lista,
            "codigo": c,
            "texto": t,
            "minimo_detalle": 20,
            "detalle_opcional": False,
            "orden": i,
            "activo": True,
        }
        for i, (c, t) in enumerate(filas)
    ]


MOTIVOS: list[dict[str, Any]] = [
    *_lista(
        APAGAR,
        [
            ("deja_pasar_errores", "Está dejando pasar errores"),
            ("frena_de_mas", "Está frenando cosas que están bien"),
            ("cambio_de_reglas", "Van a cambiar las reglas"),
            ("mantenimiento", "Mantenimiento del análisis"),
            ("otro", "Otro"),
        ],
    ),
    *_lista(
        ENCENDER,
        [
            ("minimos_corregidos", "Se corrigieron los mínimos"),
            ("reglas_corregidas", "Se corrigieron las reglas"),
            ("coincide_con_el_equipo", "Ya coincide con lo que decide el equipo"),
            ("mantenimiento_terminado", "Terminó el mantenimiento"),
            ("otro", "Otro"),
        ],
    ),
]
