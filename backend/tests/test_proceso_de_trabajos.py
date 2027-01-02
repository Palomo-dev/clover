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


def test_en_aws_wompi_toma_sus_llaves_de_un_secreto_que_ya_existe() -> None:
    """La cuenta no deja crear otro secreto. Las dos tareas cobran y preguntan con las mismas llaves."""
    plantilla = _plantilla("40-tarea-api.yaml")
    assert plantilla["Parameters"]["UsaWompi"]["Default"] == "no"
    campos = ("llave_publica", "llave_privada", "secreto_eventos", "secreto_integridad")
    leeme = (PLANTILLAS.parent / "LEEME.md").read_text("utf-8")
    assert all(f"`wompi_{c}`" in leeme for c in campos)
    for tarea in ("Tarea", "TareaTrabajos"):
        [c] = plantilla["Resources"][tarea]["Properties"]["ContainerDefinitions"]
        suyos = [s["If"][1] for s in c["Secrets"] if "If" in s and s["If"][0] == "ConWompi"]
        de_donde = {s["Name"]: str(s["ValueFrom"]) for s in suyos}
        assert set(de_donde) == {f"CLOVER_WOMPI_{x.upper()}" for x in campos}
        for x in campos:
            donde = de_donde[f"CLOVER_WOMPI_{x.upper()}"]
            assert "clover-secreto-mensajes" in donde and f":wompi_{x}::" in donde


def test_en_aws_mercado_pago_se_enciende_solo_o_con_wompi() -> None:
    plantilla = _plantilla("40-tarea-api.yaml")
    assert plantilla["Parameters"]["UsaMercadoPago"]["Default"] == "no"
    campos = ("llave_publica", "llave_privada", "secreto_avisos")
    leeme = (PLANTILLAS.parent / "LEEME.md").read_text("utf-8")
    assert all(f"`mercadopago_{c}`" in leeme for c in campos)

    def vale(x: dict | str, prendidas: set[str]) -> str:
        while isinstance(x, dict):
            condicion, si, no = x["If"]
            x = si if condicion in prendidas else no
        return x

    for tarea in ("Tarea", "TareaTrabajos"):
        [c] = plantilla["Resources"][tarea]["Properties"]["ContainerDefinitions"]
        [cual] = [e["Value"] for e in c["Environment"] if e.get("Name") == "CLOVER_PASARELA"]
        assert vale(cual, set()) == "simulada"
        assert vale(cual, {"ConWompi"}) == "wompi"
        assert vale(cual, {"ConMercadoPago"}) == "mercadopago"
        assert vale(cual, {"ConMercadoPago", "ConWompi"}) == "mercadopago:3,wompi:1"
        suyos = [s["If"][1] for s in c["Secrets"] if "If" in s and s["If"][0] == "ConMercadoPago"]
        de_donde = {s["Name"]: str(s["ValueFrom"]) for s in suyos}
        assert set(de_donde) == {f"CLOVER_MERCADOPAGO_{x.upper()}" for x in campos}
        for x in campos:
            donde = de_donde[f"CLOVER_MERCADOPAGO_{x.upper()}"]
            assert "clover-secreto-mensajes" in donde and f":mercadopago_{x}::" in donde


def test_en_aws_se_puede_conectar_el_en_vivo_propio_y_viene_apagado() -> None:
    from app.modulos.en_vivo.estudio import ConfigSala, ConfigVideo

    plantilla = _plantilla("40-tarea-api.yaml")
    [api] = plantilla["Resources"]["Tarea"]["Properties"]["ContainerDefinitions"]
    tiene = set(re.findall(r"CLOVER_[A-Z_]+", str(api["Environment"]) + str(api["Secrets"])))
    pide = {f"CLOVER_{n.upper()}" for c in (ConfigSala, ConfigVideo) for n in c.model_fields}
    variables = (PLANTILLAS.parents[1] / "env" / "VARIABLES.md").read_text("utf-8")
    assert all(f"`{n}`" in variables for n in pide)
    # Ceder es solo de la copia de ensayo (70-ensayo.yaml): en la API de verdad no va.
    assert pide - tiene == {"CLOVER_VIDEO_CEDE"}
    assert plantilla["Parameters"]["UsaVideoPropio"]["Default"] == "no"
    assert plantilla["Parameters"]["VideoPrincipal"]["Default"] == "mux"
    assert _plantilla("30-entrada.yaml")["Parameters"]["Sala"]["Default"] == "no"

    video = _plantilla("60-video.yaml")
    assert video["Parameters"]["Encender"]["Default"] == "no"
    servicios = {n: r["Properties"] for n, r in video["Resources"].items() if r["Type"] == "AWS::ECS::Service"}
    assert set(servicios) == {"ServicioSala", "ServicioMezcla", "ServicioEmpaque"}
    for s in servicios.values():
        assert s["DesiredCount"]["If"][0] == "Prendido" and s["DesiredCount"]["If"][2] == 0
        assert s["DeploymentConfiguration"]["MaximumPercent"] == 100  # nunca dos a la vez
        assert s["LaunchType"] == "FARGATE"
    # Una alarma tambien se cobra, y avisaria de algo que esta apagado a proposito.
    alarmas = [r for r in video["Resources"].values() if r["Type"] == "AWS::CloudWatch::Alarm"]
    assert alarmas and all(a["Condition"] == "Prendido" for a in alarmas)
    # Cada contenedor de mezcla toma un solo pedido: con uno adentro, lo que queda no alcanza para otro.
    for procesador, m in video["Mappings"]["Mezcla"].items():
        nucleos, costo = int(procesador) / 1024, float(m["Costo"])
        assert costo <= nucleos and nucleos * 0.8 - costo < costo


def test_del_en_vivo_propio_solo_el_video_de_las_camaras_entra_de_internet() -> None:
    recursos = _plantilla("60-video.yaml")["Resources"]
    abiertos = {
        (n, r["IpProtocol"], r["FromPort"], r["ToPort"])
        for n, g in recursos.items()
        for r in g["Properties"].get("SecurityGroupIngress", [])
        if "SourceSecurityGroupId" not in r
    }
    assert abiertos == {("GrupoSala", "udp", 7882, 7882), ("GrupoSala", "tcp", 7881, 7881)}
    # Crear salas y mezclas no sale por el balanceador.
    regla = _plantilla("30-entrada.yaml")["Resources"]["ReglaSala"]["Properties"]["Conditions"]
    assert regla[1]["PathPatternConfig"]["Values"] == ["/rtc", "/rtc/*"]
    # Las llaves van solo como secreto, y de un secreto que ya existe: la cuenta no deja crear otro.
    texto = (PLANTILLAS / "60-video.yaml").read_text("utf-8")
    assert "AWS::SecretsManager" not in texto
    for r in recursos.values():
        for c in r["Properties"].get("ContainerDefinitions", []):
            claro = {e["Name"] for e in c.get("Environment", [])}
            assert not {n for n in claro if re.search("LLAVE|SECRET|API_KEY", n)}


def test_lo_que_una_plantilla_le_pide_a_otra_existe() -> None:
    textos = {p.name: p.read_text("utf-8") for p in PLANTILLAS.glob("*.yaml")}
    salen = {n for t in textos.values() for n in re.findall(r"Export: \{ Name: ([\w-]+) \}", t)}
    for nombre, t in textos.items():
        pide = set(re.findall(r"!ImportValue ([\w-]+)", t))
        assert pide <= salen, (nombre, pide - salen)


def test_la_imagen_del_empaque_no_frena_el_despliegue_si_no_se_usa() -> None:
    for flujo in (".github/workflows/desplegar.yml", "infra/aws/github/desplegar.yml"):
        pasos = (BACKEND.parent / flujo).read_text("utf-8")
        assert pasos.index('"$CON_EMPAQUE" != si') < pasos.index("aws ecr describe-images")
        assert "HEAD:video/empaque" in pasos[: pasos.index("docker build")]
    cuenta = _plantilla("10-cuenta.yaml")["Resources"]
    assert cuenta["RepoEmpaque"]["Properties"]["RepositoryName"] == "clover/empaque"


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
    assert reglas["Scope"] == "CLOUDFRONT"
    assert topes == {"ingreso-por-ip": 300, "todo-por-ip": 6000, "lo-que-reparte-la-red-por-ip": 60_000}
    entrada = _plantilla("30-entrada.yaml")
    assert entrada["Resources"]["Distribucion"]["Properties"]["DistributionConfig"]["WebACLId"] == {
        "Ref": "CortafuegosArn"
    }
    assert "CortafuegosArn" in entrada["Parameters"]


def _frenos(ruta: str) -> dict[str, int]:
    """Qué reglas por dirección cuentan esta ruta, como las lee el cortafuegos, y su tope en 5 minutos."""

    def casa(s: dict) -> bool:
        if "NotStatement" in s:
            return not casa(s["NotStatement"]["Statement"])
        if "RegexMatchStatement" in s:
            return re.search(s["RegexMatchStatement"]["RegexString"], ruta) is not None
        assert s["ByteMatchStatement"]["PositionalConstraint"] == "CONTAINS"
        return s["ByteMatchStatement"]["SearchString"] in ruta.lower()

    reglas = json.loads((PLANTILLAS.parent / "cortafuegos.json").read_text(encoding="utf-8"))["Rules"]
    por_ip = {r["Name"]: r["Statement"]["RateBasedStatement"] for r in reglas if "Action" in r}
    return {n: s["Limit"] for n, s in por_ip.items() if "ScopeDownStatement" not in s or casa(s["ScopeDownStatement"])}


def test_mirar_un_en_vivo_desde_la_misma_direccion_no_impide_comprar() -> None:
    """Cuarenta personas en la misma red piden el pulso 6.000 veces en 5 minutos: eso no le quita cupo a la compra."""
    compra = _frenos("/rifas/RF-00001/reservas")
    assert compra == {"todo-por-ip": 6000}
    assert "ingreso-por-ip" in _frenos("/acceso/codigo") and "todo-por-ip" in _frenos("/acceso/codigo")
    reglas = _plantilla("30-entrada.yaml")["Resources"]["Distribucion"]["Properties"]["DistributionConfig"]
    guardadas = [r["PathPattern"].replace("*/en-vivo", "/rifas/*/en-vivo") for r in reglas["CacheBehaviors"]]
    guardadas += ["/rifas/*/premios/*/fotos/*", "/rifas/*/video/portada"]  # caen en los mismos patrones
    for ruta in (g.replace("*", "RF-00001") for g in guardadas):
        frenos = _frenos(ruta)
        assert not frenos.keys() & compra.keys(), ruta
        [tope] = frenos.values()  # con tope propio: nada queda sin contar
        # 300 personas detrás de la misma dirección, pidiendo el pulso cada 2 segundos.
        assert tope >= 300 * 150
    # Lo que no se guarda en la red sigue en la regla de siempre, también si imita el final de una ruta guardada.
    for ruta in (
        "/rifas/X/en-vivo",
        "/rifas/X/en-vivo/presencia",
        "/rifas/X/en-vivo/mio",
        "/reservas/X/pagos",
        "/rifas",
        "/acceso/codigo/en-vivo/pulso",
        "/rifas/X/fotos",
        "/videos/X/vista",
    ):
        assert _frenos(ruta).get("todo-por-ip") == 6000, ruta


def test_las_conexiones_de_la_api_caben_en_la_base() -> None:
    """Dos copias de la API en `db.t4g.micro` (unas 80 conexiones) y lo que usa el proceso de trabajos."""
    from app.core import db

    parametros = _plantilla("50-servicios.yaml")["Parameters"]["MaximoApi"]
    assert parametros["Default"] * db.POR_COPIA <= 70
    grupos = (db.motor(), db.motor_aparte(), db.motor_en_vivo())
    assert sum(m.pool.size() + m.pool._max_overflow for m in grupos) == db.POR_COPIA
    assert f"hasta {db.POR_COPIA} conexiones" in parametros["Description"]
    assert f"hasta {db.POR_COPIA} conexiones" in (PLANTILLAS.parent / "LEEME.md").read_text("utf-8")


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
