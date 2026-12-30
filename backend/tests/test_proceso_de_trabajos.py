"""Los trabajos automáticos en su propio proceso: corren, avisan que están vivos, siguen el reloj y se apagan bien."""

import ast
import asyncio
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
from datetime import timedelta
from pathlib import Path

import pytest
import yaml

from app import trabajos
from app.core import reloj
from app.main import app as _app  # noqa: F401  (registra los trabajos de todos los módulos)
from app.modulos.catalogo.modelos import RelojEnsayo

BACKEND = Path(__file__).resolve().parents[1]
PLANTILLAS = BACKEND.parent / "infra" / "aws" / "plantillas"
RAPIDO = "liberar_reservas_vencidas"


@pytest.fixture
def solo(monkeypatch):
    """Deja únicamente los trabajos que ponga la prueba."""
    monkeypatch.setattr(trabajos, "_TRABAJOS", {})
    return trabajos.registrar_trabajo


def _servir(que, tmp_path: Path, **k) -> Path:  # type: ignore[no-untyped-def]
    """Corre `que()` con el proceso andando y lo apaga como lo apaga el servidor."""
    latido = tmp_path / "latido"

    async def todo() -> None:
        parar = asyncio.Event()
        tarea = asyncio.create_task(
            trabajos.servir(parar, **{"intervalo": 1, "intervalo_rapido": 0.1, "latido": latido, **k})
        )
        try:
            await asyncio.to_thread(que)
        finally:
            parar.set()
            await asyncio.wait_for(tarea, 10)

    asyncio.run(todo())
    return latido


def _hasta(condicion, segundos: float = 10) -> bool:  # type: ignore[no-untyped-def]
    limite = time.monotonic() + segundos
    while time.monotonic() < limite:
        if condicion():
            return True
        time.sleep(0.03)
    return False


def test_corre_los_trabajos_y_deja_su_latido(solo, tmp_path) -> None:
    veces: list[int] = []
    solo(RAPIDO, lambda db: veces.append(1) or 0)
    assert _servir(lambda: _hasta(lambda: len(veces) >= 2), tmp_path).exists()
    assert len(veces) >= 2


def test_sigue_el_reloj_de_ensayo_que_cambian_desde_la_api(db, solo, tmp_path) -> None:
    visto: list[timedelta] = []
    solo(RAPIDO, lambda _: visto.append(reloj.desplazamiento()) or 0)

    def adelantar() -> None:
        db.merge(RelojEnsayo(id=1, desplazamiento_segundos=7200, actualizado_en=reloj.ahora()))
        db.commit()
        assert _hasta(lambda: timedelta(hours=2) in visto)

    try:
        _servir(adelantar, tmp_path)
    finally:
        reloj.fijar_desplazamiento(timedelta(0))


def test_si_un_carril_se_queda_pegado_deja_de_dar_latido(solo, tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(trabajos, "ATRASO_SEGUNDOS", 0.5)
    soltar, latido = threading.Event(), tmp_path / "latido"
    solo(RAPIDO, lambda _: int(soltar.wait(15)))

    def mirar() -> None:
        try:
            time.sleep(1.2)
            antes = latido.stat().st_mtime_ns
            time.sleep(0.6)
            assert latido.stat().st_mtime_ns == antes
        finally:
            soltar.set()

    _servir(mirar, tmp_path)


def test_al_apagar_espera_la_tanda_que_esta_a_medias(solo, tmp_path) -> None:
    empezo, termino = threading.Event(), threading.Event()

    def trabajo(_) -> int:  # type: ignore[no-untyped-def]
        empezo.set()
        time.sleep(0.5)
        termino.set()
        return 0

    solo(RAPIDO, trabajo)
    _servir(lambda: empezo.wait(10), tmp_path)
    assert termino.is_set()


def _entorno() -> dict[str, str]:
    from app.core.config import obtener_settings

    return {
        **os.environ,
        "CLOVER_DATABASE_URL": obtener_settings().database_url,
        "PYTHONIOENCODING": "utf-8",
        "CLOVER_TRABAJOS_INTERVALO_SEGUNDOS": "0",
    }


def test_a_mano_corre_todos_los_trabajos() -> None:
    r = subprocess.run(
        [sys.executable, "-m", "app.trabajos"], cwd=BACKEND, env=_entorno(), capture_output=True, timeout=120
    )
    assert r.returncode == 0, r.stderr.decode("utf-8", "replace")[-800:]
    hechos = ast.literal_eval(r.stdout.decode("utf-8").strip().splitlines()[-1])
    assert set(hechos) == set(trabajos._TRABAJOS)


@pytest.mark.skipif(
    sys.platform == "win32", reason="Windows no manda SIGTERM: esto corre en Linux, como en el servidor"
)
def test_el_proceso_se_apaga_bien_con_sigterm() -> None:
    p = subprocess.Popen(
        [sys.executable, "-m", "app.modulos.piloto.arranque", "trabajos"],
        cwd=BACKEND,
        env={**_entorno(), "CLOVER_LOG_JSON": "true", "CLOVER_LOG_NIVEL": "INFO"},  # las pruebas corren en silencio
        stdout=subprocess.PIPE,
        text=True,
    )
    assert p.stdout is not None
    limite = threading.Timer(60, p.kill)  # si nunca avisa que está al día, la prueba falla: no espera para siempre
    limite.start()
    try:
        # Con el intervalo en 0 (apagados en la API) aquí corren igual.
        assert any("trabajos_al_dia" in renglon for renglon in p.stdout)
        p.send_signal(signal.SIGTERM)
        assert p.wait(30) == 0
    finally:
        limite.cancel()
        p.kill()


# ---- AWS --------------------------------------------------------------------------------------------------------


class _Cargador(yaml.SafeLoader):
    pass


_Cargador.add_multi_constructor(
    "!",
    lambda c, marca, n: {
        marca: c.construct_scalar(n)
        if isinstance(n, yaml.ScalarNode)
        else c.construct_sequence(n, deep=True)
        if isinstance(n, yaml.SequenceNode)
        else c.construct_mapping(n, deep=True)
    },
)


def _plantilla(nombre: str):  # type: ignore[no-untyped-def]
    return yaml.load((PLANTILLAS / nombre).read_text("utf-8"), Loader=_Cargador)  # noqa: S506 (es nuestra)


def test_en_aws_la_api_no_corre_trabajos_y_el_otro_proceso_si() -> None:
    tareas = _plantilla("40-tarea-api.yaml")["Resources"]
    api, aparte = (tareas[t]["Properties"]["ContainerDefinitions"][0] for t in ("Tarea", "TareaTrabajos"))
    assert {"Name": "CLOVER_TRABAJOS_INTERVALO_SEGUNDOS", "Value": "0"} in api["Environment"]
    assert aparte["Command"] == ["python", "-m", "app.modulos.piloto.arranque", "trabajos"]
    # Los mismos ajustes y secretos: si uno se agrega en un lado y se olvida en el otro, aquí se nota.
    assert aparte["Environment"] == api["Environment"]
    assert aparte["Secrets"] == api["Secrets"]
    assert aparte["Image"] == api["Image"]
    assert "PortMappings" not in aparte

    servicio = _plantilla("50-servicios.yaml")["Resources"]["ServicioTrabajos"]["Properties"]
    assert servicio["DesiredCount"] == 1
    assert "LoadBalancers" not in servicio


def test_en_aws_se_pueden_conectar_los_sms_y_los_avisos() -> None:
    """Cada ajuste de `avisos` que tiene el servidor existe en la tarea; si no, allá quedarían apagados sin decirlo."""
    from app.modulos.avisos.proveedores import ConfigCelular

    [api] = _plantilla("40-tarea-api.yaml")["Resources"]["Tarea"]["Properties"]["ContainerDefinitions"]
    tiene = set(re.findall(r"CLOVER_[A-Z_]+", str(api["Environment"]) + str(api["Secrets"])))
    pide = {"CLOVER_PUSH", "CLOVER_SMS"} | {f"CLOVER_{n.upper()}" for n in ConfigCelular.model_fields}
    assert pide <= tiene, pide - tiene


def test_en_aws_la_api_no_usa_la_capacidad_que_amazon_puede_pedir_de_vuelta() -> None:
    servicios = _plantilla("50-servicios.yaml")["Resources"]
    baratos = {n for n, r in servicios.items() if "CapacityProviderStrategy" in r["Properties"]}
    assert baratos == {"ServicioTrabajos", "ServicioCompradores", "ServicioRifadores", "ServicioPanel"}
    assert servicios["ServicioApi"]["Properties"]["LaunchType"] == "FARGATE"
    cluster = _plantilla("20-base.yaml")["Resources"]["Cluster"]["Properties"]
    assert set(cluster["CapacityProviders"]) == {"FARGATE", "FARGATE_SPOT"}


def test_el_cortafuegos_frena_por_direccion_y_la_entrada_lo_usa() -> None:
    reglas = json.loads((PLANTILLAS.parent / "cortafuegos.json").read_text(encoding="utf-8"))
    topes = {r["Name"]: r["Statement"]["RateBasedStatement"]["Limit"] for r in reglas["Rules"] if "Action" in r}
    assert reglas["Scope"] == "CLOUDFRONT" and topes == {"ingreso-por-ip": 300, "todo-por-ip": 6000}
    entrada = _plantilla("30-entrada.yaml")
    assert entrada["Resources"]["Distribucion"]["Properties"]["DistributionConfig"]["WebACLId"] == {
        "Ref": "CortafuegosArn"
    }
    assert "CortafuegosArn" in entrada["Parameters"]


def test_el_despliegue_entrega_las_dos_tareas() -> None:
    pasos = (BACKEND.parent / "infra" / "aws" / "github" / "desplegar.yml").read_text("utf-8")
    assert re.search(r'"TareaApi=\$TAREA" "TareaTrabajos=\$TAREA_TRABAJOS"', pasos)


def test_el_despliegue_no_vuelve_a_compilar_lo_que_no_cambio() -> None:
    pasos = (BACKEND.parent / "infra" / "aws" / "github" / "desplegar.yml").read_text("utf-8")
    huella, compila = pasos.index("huella="), pasos.index("docker build")
    assert huella < pasos.index("put-image") < compila
    # Todo lo que copia la imagen de una web entra en su huella.
    for parte in ("HEAD:backend", "HEAD:apps/$IMAGEN", "HEAD:packages", "HEAD:package-lock.json", "web/Dockerfile"):
        assert parte in pasos[:compila]
    assert "$DOMINIO" in pasos[huella:compila]  # las direcciones quedan escritas al compilar
