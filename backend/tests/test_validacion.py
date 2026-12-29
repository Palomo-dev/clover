"""Los 422 DATOS_INVALIDOS salen en el idioma de la persona, nombran el campo y dicen qué se espera."""

import re
from datetime import date, datetime
from typing import Annotated, Any, Literal, get_args

import pytest
from pydantic import AnyHttpUrl, AwareDatetime, BaseModel, ConfigDict, Field, ValidationError, field_validator
from pydantic_core import PydanticCustomError
from pydantic_core.core_schema import ErrorType

from app.core import validacion
from tests.fabricas import cabeceras, crear_usuario

INGLES = re.compile(
    r"\b(should|must|input|valid|string|field|required|value|least|most|characters?|expected|unable|error|greater|"
    r"less|than|or|the|is)\b",
    re.IGNORECASE,
)
CONTEXTO = {
    "gt": 0, "ge": 1, "lt": 5, "le": 100_000, "multiple_of": 50, "min_length": 8, "max_length": 1, "max_digits": 4,
    "decimal_places": 2, "whole_digits": 3, "expected": "'si' or 'no'", "pattern": r"^\d{6}$", "field_type": "List",
    "error": ValueError("Input should be a string"),
}  # fmt: skip


def test_ningun_tipo_de_error_sale_en_ingles() -> None:
    contextos = [CONTEXTO, {}, {"reason": "An email address must have an @-sign."}]
    for tipo in [*get_args(ErrorType), "un_tipo_que_no_existe"]:
        for ctx in contextos:
            error = {"type": tipo, "loc": ("body", "datos", "contrasena"), "msg": "Input should be valid", "ctx": ctx}
            texto = validacion.explicar(error)
            assert not INGLES.search(texto.replace("(true o false)", "")), (tipo, texto)
            assert "{" not in texto and texto.endswith("."), (tipo, texto)
            assert texto.startswith("«Contraseña»: ") or tipo == "json_invalid", (tipo, texto)
            for idioma in ("en", "pt"):
                otro = validacion.explicar(error, idioma)
                assert "{" not in otro and "Contraseña" not in otro and otro != "Input should be valid", tipo


class _Muestra(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contrasena: str = Field(default="12345678", min_length=8, max_length=10)
    codigo_verificacion: str = Field(default="123456", pattern=r"^\d{6}$")
    canal: Literal["correo", "celular"] = "correo"
    numeros: list[int] = Field(default=[1], min_length=1, max_length=2)
    precio: int = Field(default=1, ge=1, le=100_000)
    fecha_nacimiento: date = date(2000, 1, 1)
    elegir_en: AwareDatetime | None = None
    cuando: datetime | None = None
    acepta: bool = True
    enlace: AnyHttpUrl | None = None
    nota: Annotated[str, Field(max_length=5)] | None = None
    propio: int = 0

    @field_validator("propio")
    @classmethod
    def _propio(cls, v: int) -> int:
        if v == 1:
            raise ValueError("Elige al menos un número.")
        if v == 2:
            datetime.fromisoformat("no es una fecha")
        if v == 3:
            raise PydanticCustomError("raro", "Something odd happened")
        return v


CASOS: list[tuple[dict[str, Any], str]] = [
    ({"contrasena": "123"}, "«Contraseña»: escribe mínimo 8 caracteres."),
    ({"contrasena": "1" * 11}, "«Contraseña»: escribe máximo 10 caracteres."),
    ({"contrasena": 5}, "«Contraseña»: escribe un texto."),
    ({"codigo_verificacion": "12a"}, "«Código verificación»: escribe 6 cifras, sin espacios."),
    ({"canal": "fax"}, "«Canal»: elige una de estas opciones: correo, celular."),
    ({"numeros": []}, "«Números»: agrega mínimo 1."),
    ({"numeros": [1, 2, 3]}, "«Números»: agrega máximo 2."),
    ({"numeros": ["x"]}, "«Números»: escribe un número entero, sin decimales."),
    ({"numeros": "x"}, "«Números»: envía una lista."),
    ({"precio": 0}, "«Precio»: debe ser 1 o más."),
    ({"precio": 200_000}, "«Precio»: debe ser 100.000 o menos."),
    ({"precio": 1.5}, "«Precio»: escribe un número entero, sin decimales."),
    ({"fecha_nacimiento": "ayer"}, "«Fecha nacimiento»: escribe una fecha válida, como 2026-12-31."),
    ({"elegir_en": "2026-12-31T10:00:00"}, "«Elegir en»: revisa la zona horaria: la hora de Colombia termina en"),
    ({"cuando": "x"}, "«Cuando»: escribe una fecha con hora"),
    ({"acepta": "tal vez"}, "«Acepta»: responde sí o no (true o false)."),
    ({"enlace": "clover"}, "«Enlace»: escribe un enlace completo"),
    ({"otro": 1}, "«Otro»: este dato no se usa aquí."),
    ({"propio": 1}, "Elige al menos un número."),
    ({"propio": 2}, "«Propio»: revisa este dato: no es válido."),
    ({"propio": 3}, "«Propio»: revisa este dato: no es válido."),
]


def test_lo_que_dice_cada_error_de_verdad() -> None:
    for datos, espera in CASOS:
        with pytest.raises(ValidationError) as e:
            _Muestra(**datos)
        [campo] = validacion.campos(e.value.errors())
        assert campo["problema"].startswith(espera), campo
        assert campo["campo"].split(".")[0] == next(iter(datos))


def test_en_la_api_y_en_los_tres_idiomas(cliente, db) -> None:
    _, token = crear_usuario(db)
    h = cabeceras(token)

    def campos(**k: Any) -> dict[str, str]:
        r = cliente.request(**k)
        assert r.status_code == 422 and r.json()["error"]["codigo"] == "DATOS_INVALIDOS", r.text
        assert "should" not in r.text or "en" in k["headers"].get("Accept-Language", "")
        return {c["campo"]: c["problema"] for c in r.json()["error"]["detalles"]["campos"]}

    malo = {"method": "GET", "url": "/rifas", "params": {"precio_min": -1, "orden": "suerte"}}
    es = campos(**malo, headers=h)
    assert es["precio_min"] == "«Precio mínimo»: debe ser 0 o más."
    assert es["orden"].startswith("«Orden»: elige una de estas opciones: sorteo_cercano, precio")
    assert campos(**malo, headers={**h, "Accept-Language": "en"})["precio_min"] == "It must be 0 or more."
    assert campos(**malo, headers={**h, "Accept-Language": "pt"})["precio_min"] == "Deve ser 0 ou mais."
    roto = {
        "method": "POST",
        "url": "/acceso/codigos",
        "content": "{mal",
        "headers": {"Content-Type": "application/json"},
    }
    assert campos(**roto) == {"": "No pudimos leer los datos: el JSON no está bien escrito."}
    assert campos(method="POST", url="/acceso/codigos", json={}, headers={})
