"""Las contraseñas del archivo de ejemplo son públicas: se tiene que notar que son inventadas."""

from scripts.semilla_equipo import ARCHIVO_CREDENCIALES, EQUIPO, leer_credenciales


def test_las_contrasenas_del_ejemplo_se_ven_inventadas(monkeypatch) -> None:
    for usuario, *_ in EQUIPO:
        monkeypatch.delenv(f"CLOVER_ENSAYO_{usuario.upper().replace('.', '_')}", raising=False)
    claves = leer_credenciales(ARCHIVO_CREDENCIALES)
    assert set(claves) == {usuario for usuario, *_ in EQUIPO}
    assert len(set(claves.values())) == len(claves)
    assert all("inventada" in c for c in claves.values())
