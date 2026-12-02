"""Declaración del módulo: tablas con su prefijo, rutas que no chocan, parámetros con fuente, adaptadores reales
declarados y apagados por defecto."""

import pytest
from fastapi.testclient import TestClient

from app.core.errores import ErrorClover
from app.modulos.transparencia import adaptadores, registro
from app.modulos.transparencia.comun import PARAMETROS


def test_tablas_con_prefijo_y_tipos_estandar() -> None:
    from sqlalchemy.dialects import postgresql

    from app.core.db import Base

    tablas = [t for n, t in Base.metadata.tables.items() if n.startswith("trn_")]
    assert len(tablas) == 14
    for t in tablas:
        for c in t.columns:
            assert not isinstance(c.type, (postgresql.JSONB, postgresql.ARRAY)), (t.name, c.name)


def test_rutas_propias_no_redefinen_las_del_nucleo(app) -> None:  # type: ignore[no-untyped-def]
    vistas: dict[tuple[str, str], int] = {}
    for ruta in app.routes:
        for metodo in getattr(ruta, "methods", set()) or set():
            clave = (metodo, ruta.path)
            vistas[clave] = vistas.get(clave, 0) + 1
    repetidas = [k for k, n in vistas.items() if n > 1 and k[0] != "HEAD"]
    assert repetidas == []


def test_parametros_con_fuente_y_referencia() -> None:
    claves = {p["clave"] for p in PARAMETROS}
    assert len(claves) == len(PARAMETROS)
    for p in PARAMETROS:
        assert p["fuente"] in ("ley", "supuesto") and p["referencia"] and p["descripcion"]
    universo = next(p for p in PARAMETROS if p["clave"] == "gna_universo")
    assert universo["valor"] == "emitidos" and universo["fuente"] == "ley"


def test_permisos_nuevos_solo_del_modulo() -> None:
    for permisos in registro.PERMISOS.values():
        assert all(p.startswith("transparencia.") for p in permisos)


def test_adaptadores_por_defecto_son_los_simulados(monkeypatch: pytest.MonkeyPatch) -> None:
    for var in ("CLOVER_TRN_SELLADOR", "CLOVER_TRN_GENERADOR", "CLOVER_TRN_TRANSMISION"):
        monkeypatch.delenv(var, raising=False)
    assert adaptadores.sellador().nombre == "simulado"
    assert adaptadores.generador().nombre == "simulado"
    assert adaptadores.transmisor().nombre == "simulada"


def test_los_reales_de_fases_3_y_4_estan_declarados_y_sin_implementar(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOVER_TRN_GENERADOR", "chainlink_vrf")
    monkeypatch.setenv("CLOVER_TRN_TRANSMISION", "mux")
    with pytest.raises(ErrorClover) as e1:
        adaptadores.generador().solicitar("x", {})
    assert e1.value.codigo == "ADAPTADOR_NO_IMPLEMENTADO" and e1.value.estado_http == 501
    with pytest.raises(ErrorClover) as e2:
        adaptadores.transmisor().audiencia("x", None, None, 0)
    assert e2.value.codigo == "ADAPTADOR_NO_IMPLEMENTADO"


def test_ensayo_simular_solo_con_permiso(db, cliente: TestClient) -> None:  # type: ignore[no-untyped-def]
    from tests.fabricas import cabeceras, crear_admin

    _a, token = crear_admin(db)
    r = cliente.post("/admin/transparencia/ensayo/simular", json={"pieza": "gna"}, headers=cabeceras(token))
    assert r.status_code == 200
    assert cliente.post("/admin/transparencia/ensayo/simular", json={"pieza": "gna"}).status_code == 401
