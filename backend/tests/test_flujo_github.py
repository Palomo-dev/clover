"""El flujo de GitHub corre toda la suite, repartida, y no despliega nada."""

import re
from pathlib import Path

from scripts.repartir_pruebas import repartir

BACKEND = Path(__file__).resolve().parents[1]
FLUJO = (BACKEND.parent / ".github" / "workflows" / "backend.yml").read_text(encoding="utf-8")


def test_entre_todas_las_partes_corre_cada_archivo_una_vez() -> None:
    partes = repartir(8)
    juntos = [a for p in partes for a in p]
    todos = {f.relative_to(BACKEND).as_posix() for f in (BACKEND / "tests").rglob("test_*.py")}
    assert len(juntos) == len(set(juntos)) and set(juntos) == todos and all(partes)
    assert "parte: [1, 2, 3, 4, 5, 6, 7, 8]" in FLUJO and "repartir_pruebas ${{ matrix.parte }} 8" in FLUJO


def test_el_flujo_revisa_cada_solicitud_y_no_despliega_ni_usa_secretos() -> None:
    assert "pull_request:" in FLUJO and "pull_request_target" not in FLUJO
    assert "postgres:16" in FLUJO and "ruff check app tests scripts" in FLUJO
    assert "secrets." not in FLUJO and FLUJO.count("permissions:") == 1 and "contents: read" in FLUJO
    assert not re.search(r"docker push|aws |deploy|railway|vercel", FLUJO)
    # Las acciones de otros van fijas por su huella, no por una etiqueta que se puede mover.
    assert all(re.fullmatch(r"[\w/-]+@[0-9a-f]{40}", u) for u in re.findall(r"uses: (\S+)", FLUJO))
