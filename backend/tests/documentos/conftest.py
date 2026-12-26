"""Lo escrito en la hoja: las fuentes van recortadas y un PDF ya hecho no se deja leer como texto."""

from typing import Any

import pytest


@pytest.fixture
def textos(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    from reportlab.pdfgen.textobject import PDFTextObject

    salida: list[str] = []
    original = PDFTextObject._formatText

    def espia(yo: Any, texto: Any, *a: Any, **k: Any) -> Any:
        salida.append(str(texto))
        return original(yo, texto, *a, **k)

    monkeypatch.setattr(PDFTextObject, "_formatText", espia)
    return salida
