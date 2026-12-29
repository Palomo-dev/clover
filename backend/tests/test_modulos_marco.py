"""Marco de módulos de extensión (docs/backend-modulos.md): eventos, proveedores, convenciones y bases reservadas.

Las pruebas de convenciones revisan TODOS los módulos activos: en la sesión de un módulo revisan el suyo; en la
suite de la integradora, los integrados.
"""

import base64
import uuid

import pytest
from sqlalchemy import text

from app.core import eventos, modulos, proveedores
from app.core.db import Base
from app.modulos.acceso.permisos_base import FILAS_PERMISOS
from app.modulos.archivos import tipos
from app.modulos.catalogo.motivos_base import MOTIVOS_BASE
from app.modulos.catalogo.parametros_base import PARAMETROS_BASE
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa
from tests import fabricas

# ---- Eventos -------------------------------------------------------------------------------------------------


def test_un_suscriptor_que_falla_no_rompe_a_quien_publica_ni_a_los_demas(db) -> None:  # type: ignore[no-untyped-def]
    recibidos: list[dict] = []

    def falla(sesion, datos) -> None:  # type: ignore[no-untyped-def]
        sesion.execute(text("INSERT INTO festivos (fecha, nombre) VALUES ('2099-01-02', 'no debe quedar')"))
        raise RuntimeError("error del módulo")

    def anota(sesion, datos) -> None:  # type: ignore[no-untyped-def]
        recibidos.append(datos)

    eventos.suscribir("prueba.marco", falla)
    eventos.suscribir("prueba.marco", anota)
    try:
        assert eventos.publicar(db, "prueba.marco", {"x": 1}) == 1
        db.commit()
    finally:
        eventos._suscriptores.pop("prueba.marco", None)
    assert recibidos == [{"x": 1}]
    assert db.scalar(text("SELECT count(*) FROM festivos WHERE fecha = '2099-01-02'")) == 0


def test_cambiar_estado_de_una_rifa_publica_el_evento(db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = fabricas.crear_rifador(db)
    rifa = fabricas.crear_rifa(db, rifador)
    db.commit()
    vistos: list[dict] = []
    eventos.suscribir("rifa.estado_cambiado", lambda _db, d: vistos.append(d))
    try:
        ciclo.cambiar_estado(db, rifa, EstadoRifa.VENTAS_CERRADAS, None, "prueba")
    finally:
        eventos._suscriptores.pop("rifa.estado_cambiado", None)
    assert vistos and vistos[0]["rifa_codigo"] == rifa.codigo
    assert (vistos[0]["desde"], vistos[0]["hacia"]) == ("en_venta", "ventas_cerradas")


# ---- Proveedores ---------------------------------------------------------------------------------------------


def test_sin_dueno_los_proveedores_responden_con_su_sustituto(db) -> None:  # type: ignore[no-untyped-def]
    """Los sustitutos se prueban SIEMPRE (directo); con dueño activo, `obtener` devuelve al dueño y no al sustituto."""
    a, b = uuid.uuid4(), uuid.uuid4()
    s = proveedores._SUSTITUTOS
    assert s["relaciones"].puede_escribir(db, a, b) is True
    assert s["relaciones"].esta_bloqueado(db, a, b) is False
    assert s["sanciones"].vigente(db, a) is None
    assert s["riesgo_rifas"].sugerencia(db, "RF-00001") is None
    assert s["entregas"].pausar(db, "RF-00001", "x", None) is False
    assert s["mensajeria"].contexto(db, "c1") == []
    assert s["bloqueos_cuenta"].cuenta_bloqueada(db, a) is False
    assert s["preguntas"].contar(db, a) == 0
    assert s["preguntas"].pendientes_rifador(db, a) is None
    with pytest.raises(Exception) as sin_preguntas:
        s["preguntas"].responder_automatico(db, "PR-00001", "hola")
    assert getattr(sin_preguntas.value, "codigo", "") == "MODULO_NO_DISPONIBLE"
    with pytest.raises(Exception) as e:
        s["mensajeria"].enviar_automatico(db, "c1", "hola", a, "Respuesta automática")
    assert getattr(e.value, "codigo", "") == "MODULO_NO_DISPONIBLE"
    for nombre, sustituto in s.items():
        if proveedores.es_sustituto(nombre):
            assert proveedores.obtener(nombre) is sustituto
        else:
            assert proveedores.obtener(nombre) is not sustituto, nombre


def test_no_se_registra_una_interfaz_que_no_existe() -> None:
    with pytest.raises(ValueError):
        proveedores.registrar("inventada", object())


# ---- Archivos ------------------------------------------------------------------------------------------------


def test_un_modulo_puede_agregar_un_proposito_de_archivo_y_sale_en_el_contrato(app) -> None:  # type: ignore[no-untyped-def]
    nombre = "prueba_marco"
    try:
        tipos.registrar_proposito(nombre, tipos.FOTOS)
        assert tipos.LIMITES_POR_PROPOSITO[nombre] is tipos.FOTOS
        app.openapi_schema = None  # FastAPI guarda el esquema la primera vez: se rearma con el propósito nuevo
        esquema = app.openapi()["paths"]["/archivos"]["post"]["requestBody"]["content"]["multipart/form-data"]
        assert nombre in esquema["schema"]["properties"]["proposito"]["enum"]
        with pytest.raises(ValueError):
            tipos.registrar_proposito("identidad", tipos.FOTOS)  # del núcleo: no se redefine
        # Otro módulo no puede redefinirlo con un límite distinto (antes ganaba el último sin aviso)…
        with pytest.raises(ValueError, match="ya está registrado con otro límite"):
            tipos.registrar_proposito(nombre, tipos.VIDEO)
        assert tipos.LIMITES_POR_PROPOSITO[nombre] is tipos.FOTOS
        # …pero registrarlo otra vez igual (idempotente, p. ej. `al_iniciar` dos veces) sí se puede.
        tipos.registrar_proposito(nombre, tipos.LimiteArchivo(tipos.FOTOS.tipos, tipos.FOTOS.tamano_maximo))
    finally:
        tipos.LIMITES_POR_PROPOSITO.pop(nombre, None)
        if nombre in tipos.NOMBRES_PROPOSITOS:
            tipos.NOMBRES_PROPOSITOS.remove(nombre)
        app.openapi_schema = None


# ---- Bases reservadas ----------------------------------------------------------------------------------------


def test_con_un_modulo_en_construccion_no_se_tocan_las_bases_de_la_integradora(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    # Con los seis módulos integrados (01/12/2026) se simula que «asistente» todavía está en construcción.
    integrados = [n for n in modulos.integrados() if n != "asistente"]
    monkeypatch.setattr(modulos, "integrados", lambda: list(integrados))
    monkeypatch.setattr(modulos, "nombres_activos", lambda: [*integrados, "asistente"])
    for base in ("clover", "clover_test", "clover_recorrido"):
        with pytest.raises(RuntimeError):
            modulos.verificar_base(f"postgresql+psycopg://u:p@127.0.0.1:55432/{base}")
    modulos.verificar_base("postgresql+psycopg://u:p@127.0.0.1:55432/clover_test_asistente")


# ---- Convenciones de los módulos activos ---------------------------------------------------------------------


def test_las_tablas_de_cada_modulo_llevan_su_prefijo() -> None:
    for m in modulos.activos():
        prefijo = modulos.PLAZAS[m.nombre].prefijo_tablas
        for mapper in Base.registry.mappers:
            if mapper.class_.__module__.startswith(f"app.modulos.{m.nombre}."):
                assert mapper.local_table.name.startswith(prefijo), (m.nombre, mapper.local_table.name)


def _rutas_planas(rutas, prefijo: str = ""):  # type: ignore[no-untyped-def]
    """(método, ruta) de cada operación. FastAPI 0.16x guarda los routers incluidos sin aplanar (`_IncludedRouter`):
    sin bajar a `original_router`, `app.routes` solo trae /docs y /openapi.json y la prueba no veía nada."""
    for ruta in rutas:
        incluido = getattr(ruta, "original_router", None)
        if incluido is not None:
            yield from _rutas_planas(incluido.routes, prefijo + (ruta.include_context.prefix or ""))
            continue
        for metodo in getattr(ruta, "methods", None) or []:
            yield metodo, prefijo + ruta.path


def test_ninguna_ruta_se_declara_dos_veces(app) -> None:  # type: ignore[no-untyped-def]
    vistas: set[tuple[str, str]] = set()
    for clave in _rutas_planas(app.routes):
        assert clave not in vistas, f"Ruta repetida: {clave}"
        vistas.add(clave)
    assert len(vistas) > 200  # la API entera, no solo la documentación


def test_permisos_motivos_y_parametros_de_los_modulos_son_nuevos_y_con_fuente() -> None:
    permisos_nucleo = {f["permiso"] for f in FILAS_PERMISOS}
    listas_nucleo = {m["lista"] for m in MOTIVOS_BASE}
    claves_nucleo = {p["clave"] for p in PARAMETROS_BASE}
    for m in modulos.activos():
        for rol, lista in m.permisos.items():
            assert set(lista).isdisjoint(permisos_nucleo), (m.nombre, rol, set(lista) & permisos_nucleo)
        for motivo in m.motivos:
            assert motivo["lista"] not in listas_nucleo, (m.nombre, motivo["lista"])
        for p in m.parametros:
            assert p["clave"] not in claves_nucleo, (m.nombre, p["clave"])
            assert p.get("fuente") in ("ley", "supuesto"), (m.nombre, p["clave"])


# ---- Producción: sin herramientas de ensayo -------------------------------------------------------------------


def test_en_produccion_no_existe_nada_bajo_ensayo(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from fastapi.testclient import TestClient

    from app.core import config
    from app.main import crear_app

    monkeypatch.setenv("CLOVER_ENTORNO", "produccion")
    monkeypatch.setenv("CLOVER_MODO_OPERADOR", "aliado")
    monkeypatch.setenv("CLOVER_PASARELA_SECRETO", "secreto-de-prueba-produccion")
    monkeypatch.setenv("CLOVER_SECRETO_APP", "otro-secreto-de-prueba-produccion")
    monkeypatch.setenv("CLOVER_BANCO_SECRETO", "secreto-del-banco-de-prueba-produccion")
    monkeypatch.setenv("CLOVER_BOVEDA_CLAVES", "uno:" + base64.b64encode(b"1" * 32).decode())
    monkeypatch.setenv("CLOVER_TRN_SELLADOR", "opentimestamps")  # con el sello simulado no arranca
    config.obtener_settings.cache_clear()
    try:
        app = crear_app()
        assert not [r for r in app.openapi()["paths"] if r.startswith("/ensayo")]
        c = TestClient(app)
        for metodo, ruta in [
            ("GET", "/ensayo/buzon?destino=a@b.c"),
            ("GET", "/ensayo/reloj"),
            ("PUT", "/ensayo/reloj"),
            ("POST", "/ensayo/pasarela/PG-X/resultado"),
            ("POST", "/ensayo/operador/RF-00001/respuesta"),
        ]:
            r = c.request(metodo, ruta, json={})
            assert r.status_code == 404, (ruta, r.status_code)
            assert r.json()["error"]["codigo"] == "NO_ENCONTRADO"
        assert c.get("/entorno").json()["es_ensayo"] is False
    finally:
        monkeypatch.undo()
        config.obtener_settings.cache_clear()
