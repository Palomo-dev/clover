"""La copia de ensayo en Amazon: su plantilla, su flujo de GitHub y el guion que prepara su base.

El guion corre de verdad, en una base aparte del mismo servidor de las pruebas (`<la de pruebas>_ensayo`), que se crea y
se borra aquí.
"""

import json
import os
import re
import subprocess
import sys
from collections.abc import Iterator
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
import yaml
from sqlalchemy import create_engine, func, make_url, select, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.core.config import obtener_settings
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Rol, TipoSesion, Usuario
from app.modulos.acceso.panel import verificar_contrasena
from app.modulos.acceso.servicio import sesion_por_token
from app.modulos.archivos.modelos import Archivo
from app.modulos.boletos.modelos import Boleto
from app.modulos.en_vivo import servicio as en_vivo
from app.modulos.jugadores.servicio import exigir_para_comprar
from app.modulos.piloto import servicio as piloto
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, Rifa, TipoEvidencia
from scripts import preparar_ensayo as guion
from tests.test_proceso_de_trabajos import PLANTILLAS, _plantilla

BACKEND = Path(__file__).resolve().parents[1]
CORREO = "alguien+x@buzon-de-pruebas.co"
CORREOS = {
    "rifador": CORREO,
    "comprador": "alguien+comprador@buzon-de-pruebas.co",
    "panel1": "alguien+panel1@buzon-de-pruebas.co",
    "panel2": "alguien+panel2@buzon-de-pruebas.co",
}


# ---- la plantilla ------------------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def copia() -> dict[str, Any]:
    return dict(_plantilla("70-ensayo.yaml"))


def _de(plantilla: dict[str, Any], tipo: str) -> dict[str, Any]:
    return {n: r["Properties"] for n, r in plantilla["Resources"].items() if r["Type"] == f"AWS::{tipo}"}


def _ajustes(tarea: dict[str, Any]) -> dict[str, Any]:
    [c] = tarea["ContainerDefinitions"]
    return {e["Name"]: e["Value"] for e in c["Environment"]}


def _secretos(tarea: dict[str, Any]) -> set[str]:
    return set(re.findall(r"'Name': '(\w+)'", str(tarea["ContainerDefinitions"][0]["Secrets"])))


def test_apagada_no_corre_nada_y_prendida_nada_va_bajo_demanda(copia) -> None:
    assert copia["Parameters"]["Encender"]["Default"] == "no"
    servicios = _de(copia, "ECS::Service")
    assert {s["ServiceName"] for s in servicios.values()} == {
        f"ensayo-{x}" for x in ("api", "trabajos", "compradores", "rifadores", "panel")
    }
    for s in servicios.values():
        assert s["DesiredCount"] == {"If": ["Prendida", 1, 0]}
        assert s["CapacityProviderStrategy"] == [{"CapacityProvider": "FARGATE_SPOT", "Weight": 1}]
        assert "LaunchType" not in s
        assert s["DeploymentConfiguration"]["MaximumPercent"] == 100  # nunca dos: doblaría las conexiones
    # ECS no crea un servicio si su destino no cuelga todavía del balanceador.
    for n, r in copia["Resources"].items():
        if r["Type"] == "AWS::ECS::Service" and "LoadBalancers" in r["Properties"]:
            assert r["DependsOn"] == n.replace("Servicio", "Regla")


def _nombres(plantilla: dict[str, Any]) -> set[str]:
    """Los nombres que no se pueden repetir en la cuenta."""
    salida = set()
    for r in plantilla["Resources"].values():
        p = r["Properties"]
        claves = ("Name", "ServiceName", "Family", "LogGroupName", "AlarmName", "RoleName")
        salida |= {(r["Type"], p[k]) for k in claves if isinstance(p.get(k), str)}
        for dentro in ("ResponseHeadersPolicyConfig", "CachePolicyConfig"):
            if dentro in p:
                salida.add((r["Type"], p[dentro]["Name"]))
    return salida


def test_no_repite_nombres_ni_prioridades_de_produccion_y_se_puede_borrar(copia) -> None:
    for otra in sorted(PLANTILLAS.glob("*.yaml")):
        if otra.name != "70-ensayo.yaml":
            assert not _nombres(copia) & _nombres(_plantilla(otra.name)), otra.name
    reglas = _de(copia, "ElasticLoadBalancingV2::ListenerRule")
    de_verdad = _de(_plantilla("30-entrada.yaml"), "ElasticLoadBalancingV2::ListenerRule")
    mias = [r["Priority"] for r in reglas.values()]
    assert len(set(mias)) == len(mias) == 4 and min(mias) >= 100 > max(r["Priority"] for r in de_verdad.values())
    for r in reglas.values():
        [condicion] = r["Conditions"]
        assert condicion["Field"] == "host-header" and "${DominioProduccion}" not in str(condicion)
        assert r["ListenerArn"] == {"Ref": "EscuchaArn"}
    assert all(len(d["Name"]) <= 32 for d in _de(copia, "ElasticLoadBalancingV2::TargetGroup").values())
    # Nada queda guardado al borrar la pila, y no exporta nada que otra pila pueda amarrar.
    assert not any("DeletionPolicy" in r for r in copia["Resources"].values())
    assert "Export" not in str(copia["Outputs"])
    # La cuenta no deja crear secretos, y lo compartido no se declara aquí.
    tipos = {r["Type"] for r in copia["Resources"].values()}
    assert not {t for t in tipos if re.search("SecretsManager|RDS|S3|IAM|LoadBalancer$|Listener$|VpcOrigin", t)}


def test_la_descripcion_y_lo_demas_van_sin_tildes() -> None:
    """CloudFormation cambia por «?» lo que no sea ASCII."""
    (PLANTILLAS / "70-ensayo.yaml").read_text("ascii")


def test_la_entrada_de_la_copia_es_la_de_produccion_mas_noindex(copia) -> None:
    otra = _plantilla("30-entrada.yaml")
    cabeceras, suyas = (
        deepcopy(p["Resources"]["Cabeceras"]["Properties"]["ResponseHeadersPolicyConfig"]) for p in (copia, otra)
    )
    noindex = cabeceras["CustomHeadersConfig"]["Items"].pop()
    assert noindex == {"Header": "X-Robots-Tag", "Value": "noindex", "Override": True}
    assert cabeceras.pop("Name") != suyas.pop("Name") and cabeceras == suyas
    funcion, suya = (p["Resources"]["CookieSoloSiSePide"]["Properties"]["FunctionCode"] for p in (copia, otra))
    assert funcion == suya

    red, suya = (p["Resources"]["Distribucion"]["Properties"]["DistributionConfig"] for p in (copia, otra))
    politicas = {"Ref": "CopiaEstaticosId"}, {"Ref": "CopiaMediosId"}, {"Ref": "CopiaPulsoId"}
    assert {str(c["CachePolicyId"]) for c in red["CacheBehaviors"]} == {str(p) for p in politicas}
    assert json.loads(json.dumps(red["CacheBehaviors"]).replace('Id"}', '"}')) == suya["CacheBehaviors"]
    normal = {k: v for k, v in suya["DefaultCacheBehavior"].items() if k != "FunctionAssociations"}  # quita el www
    assert red["DefaultCacheBehavior"] == normal
    for igual in ("HttpVersion", "ViewerCertificate", "WebACLId", "Enabled"):
        assert red[igual] == suya[igual]
    assert len(red["Aliases"]) == 4 and "Produccion" not in str(red["Aliases"])


def test_la_api_y_los_trabajos_de_la_copia_no_tocan_lo_de_verdad(copia) -> None:
    tareas = _de(copia, "ECS::TaskDefinition")
    api, trabajos = tareas["TareaApi"], tareas["TareaTrabajos"]
    ajustes = _ajustes(api)
    assert ajustes == _ajustes(trabajos) and _secretos(api) == _secretos(trabajos)
    assert {
        "CLOVER_ENTORNO": "ensayo",
        "CLOVER_BD_NOMBRE": "clover_ensayo",
        "CLOVER_BD_MITAD": "true",
        "CLOVER_S3_PREFIJO": "clover/ensayo/",
        "CLOVER_PILOTO_CERRADO": "true",
        "CLOVER_SMS": "simulado",
        "CLOVER_PUSH": "simulado",
        "CLOVER_ASISTENTE_PROVEEDOR": "simulado",
        "CLOVER_PASARELA": "simulada",
        "CLOVER_TRN_SELLADOR": "simulado",
        "CLOVER_VIDEO_CEDE": "true",
        "CLOVER_MIGRAR_AL_ARRANCAR": "false",
    }.items() <= ajustes.items()
    # Lo que tenga producción y aquí falte, falta a propósito.
    suya = _plantilla("40-tarea-api.yaml")["Resources"]["Tarea"]["Properties"]
    assert set(_ajustes(suya)) - set(ajustes) == {
        "CLOVER_SES_TEMA_AVISOS",
        *(f"CLOVER_INFOBIP_{x}" for x in ("URL", "REMITENTE")),
        *(f"CLOVER_TWILIO_{x}" for x in ("CUENTA", "LLAVE", "REMITENTE")),
    }
    assert set(ajustes) - set(_ajustes(suya)) == {"CLOVER_BD_MITAD", "CLOVER_VIDEO_CEDE", "CLOVER_LECTOR_RESULTADOS"}
    assert _secretos(api) < _secretos(suya)
    assert not [n for n in ajustes if re.search("LLAVE|SECRET|TOKEN|CLAVE", n)]
    for t in tareas.values():
        assert t["ContainerDefinitions"][0]["LogConfiguration"]["Options"]["awslogs-group"] == "/clover/ensayo"
    for web in ("TareaCompradores", "TareaRifadores", "TareaPanel"):
        assert ":ensayo-${Etiqueta}" in tareas[web]["ContainerDefinitions"][0]["Image"]["Sub"]
    interno = copia["Resources"]["NombreApi"]["Properties"]["Name"]
    assert _ajustes(tareas["TareaPanel"])["CLOVER_API_URL"] == f"http://{interno}.clover.interno:8000"


def test_con_la_mitad_de_las_conexiones_caben_las_dos() -> None:
    def cuenta(**ambiente: str) -> tuple[int, int]:
        r = subprocess.run(
            [sys.executable, "-c", "from app.core import db; print(db.POR_COPIA, db.TURNOS)"],
            cwd=BACKEND,
            env={**os.environ, **ambiente},
            capture_output=True,
            text=True,
            check=True,
        )
        por_copia, turnos = r.stdout.split()
        return int(por_copia), int(turnos)

    (de_verdad, _), (mitad, turnos) = cuenta(CLOVER_BD_MITAD=""), cuenta(CLOVER_BD_MITAD="true")
    assert mitad <= de_verdad // 2 and turnos > 0
    assert mitad < guion.CONEXIONES and 2 * de_verdad <= 70 and de_verdad + guion.CONEXIONES <= 70


# ---- el flujo de GitHub ------------------------------------------------------------------------------------------


def test_el_flujo_solo_construye_las_imagenes_de_la_copia(copia) -> None:
    flujos = BACKEND.parent / ".github" / "workflows"
    texto, desplegar = ((flujos / n).read_text("utf-8") for n in ("ensayo.yml", "desplegar.yml"))
    flujo = yaml.safe_load(texto)
    assert set(flujo[True]) == {"workflow_dispatch"}  # `on` en YAML es True
    [trabajo] = flujo["jobs"].values()
    assert trabajo["environment"] == "produccion" and trabajo["permissions"]["id-token"] == "write"
    assert trabajo["strategy"]["matrix"]["imagen"] == ["api", "compradores-web", "rifadores-web", "panel", "empaque"]
    assert not re.search(r"cloudformation|aws ecs|put-image|secrets\.|igual-", texto)
    assert "ensayo-$COMMIT" in texto and "DOMINIO: ensayo.${{ vars.DOMINIO }}" in texto
    interno = copia["Resources"]["NombreApi"]["Properties"]["Name"]
    assert f"API_INTERNA=http://{interno}.clover.interno:8000" in texto
    # Las mismas acciones de «Desplegar», fijas por su huella.
    usa = set(re.findall(r"uses: (\S+)", texto))
    assert usa and usa <= set(re.findall(r"uses: (\S+)", desplegar))
    imagen = (PLANTILLAS.parent / "web" / "Dockerfile").read_text("utf-8")
    assert "ARG API_INTERNA=http://api.clover.interno:8000\n" in imagen and "CLOVER_API_INTERNA=$API_INTERNA" in imagen


# ---- el guion ----------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("nombre", ["clover", "clover_ensayo_2", "ensayo", "clover_ensayo;x", "postgres", "_ensayo"])
def test_el_guion_solo_trabaja_en_una_base_de_ensayo(nombre, monkeypatch) -> None:
    def no(*_: Any, **__: Any) -> None:
        raise AssertionError("no debía llegar al servidor")

    monkeypatch.setattr("sqlalchemy.create_engine", no)
    url = f"postgresql+psycopg://clover:x@127.0.0.1:1/{nombre}"
    for accion in (guion.exigir_ensayo, guion.crear_base, guion._comprobar_adentro):
        with pytest.raises(SystemExit, match="termine en «_ensayo»"):
            accion(url)


def test_el_guion_no_corre_en_produccion(monkeypatch) -> None:
    monkeypatch.setattr("app.core.config.obtener_settings", lambda: SimpleNamespace(es_produccion=True))
    with pytest.raises(SystemExit, match="produccion"):
        guion.exigir_ensayo("postgresql+psycopg://clover:x@127.0.0.1:1/clover_ensayo")


def test_los_correos_salen_de_la_variable_y_cada_cuenta_lleva_el_suyo() -> None:
    assert guion.leer_correos({"CLOVER_PREPARA_CORREO_RIFADOR": " Alguien+X@Buzon-de-pruebas.co "}) == CORREOS
    otro = {"CLOVER_PREPARA_CORREO_RIFADOR": CORREO, "CLOVER_PREPARA_CORREO_COMPRADOR": "otra@buzon.co"}
    assert guion.leer_correos(otro)["comprador"] == "otra@buzon.co"
    for malo in (
        {},
        {**otro, "CLOVER_PREPARA_CORREO_PANEL1": CORREO},
        {"CLOVER_PREPARA_CORREO_RIFADOR": "a@ejemplo.com"},
    ):
        with pytest.raises(SystemExit):
            guion.leer_correos(malo)


def test_lo_cerrado_solo_lo_abre_la_llave_de_quien_lo_pidio(tmp_path, capsys) -> None:
    for cual in ("a", "b"):
        (tmp_path / cual).mkdir()
        guion.hacer_llave(tmp_path / cual)
    publica = (tmp_path / "a" / "publica.txt").read_text()
    with pytest.raises(SystemExit, match="privada"):
        guion.leer_llave(guion.base64.b64encode((tmp_path / "a" / "privada.pem").read_bytes()).decode())
    with pytest.raises(SystemExit, match="no es una llave"):
        guion.leer_llave("")
    linea = guion.cerrar(guion.leer_llave(publica), {"sesiones": {"rifador": "tok-1", "../x": "no"}})
    assert "tok-1" not in linea and linea.isascii()
    with pytest.raises(SystemExit, match="otra llave"):
        guion.abrir(tmp_path / "b", linea)
    guion.abrir(tmp_path / "a", f"2027-01-01T00:00:00 {linea}\n")
    assert (tmp_path / "a" / "rifador.sesion").read_text() == "tok-1"
    assert sorted(f.name for f in (tmp_path / "a").iterdir()) == ["privada.pem", "publica.txt", "rifador.sesion"]
    assert "tok-1" not in capsys.readouterr().out
    with pytest.raises(SystemExit, match="fuera del repositorio"):
        guion._carpeta(str(BACKEND / "llaves"))


@pytest.fixture(scope="module")
def ensayo(tmp_path_factory) -> Iterator[SimpleNamespace]:
    """Corre el guion en otro proceso, como en la tarea de ECS, contra una base que se borra al final."""
    url = make_url(obtener_settings().database_url)
    url = url.set(database=f"{url.database}_ensayo")
    carpeta = tmp_path_factory.mktemp("ensayo")
    guion.hacer_llave(carpeta)
    ambiente = {
        **os.environ,
        "PYTHONIOENCODING": "utf-8",
        "CLOVER_DATABASE_URL": url.render_as_string(hide_password=False),
        "CLOVER_ALMACEN": "local",
        "CLOVER_ALMACEN_CARPETA": str(carpeta / "almacen"),
        "CLOVER_PREPARA_LLAVE": (carpeta / "publica.txt").read_text(),
        "CLOVER_PREPARA_CORREO_RIFADOR": CORREO,
    }
    servidor = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT", poolclass=NullPool)

    def borrar() -> None:
        with servidor.connect() as con:
            con.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))

    def correr(*opciones: str, **cambios: str) -> SimpleNamespace:
        r = subprocess.run(  # noqa: S603 (nuestro guion)
            [sys.executable, "-m", "scripts.preparar_ensayo", *opciones],
            cwd=BACKEND,
            env={**ambiente, **cambios},
            capture_output=True,
            encoding="utf-8",
            timeout=300,
        )
        todo = r.stdout + r.stderr
        sobres = re.findall(r"SOBRE:\S+", todo)
        datos = (
            guion.descifrar(guion.RSA.import_key((carpeta / "privada.pem").read_text()), sobres[-1]) if sobres else {}
        )
        # Lo que queda en los registros no le sirve a nadie, ni dice de quién es el correo.
        for valor in [CORREO, *datos.get("claves", {}).values(), *datos.get("sesiones", {}).values()]:
            assert valor not in todo
        return SimpleNamespace(salio=r.returncode, todo=todo, datos=datos)

    motor = create_engine(url, poolclass=NullPool)
    borrar()
    try:
        antes = correr("--sesiones")
        yield SimpleNamespace(correr=correr, motor=motor, servidor=servidor, base=url.database, antes=antes)
    finally:
        borrar()
        servidor.dispose()


def test_el_guion_deja_todo_listo_y_se_puede_repetir(ensayo, monkeypatch) -> None:
    assert ensayo.antes.salio != 0 and "No se pudo entrar" in ensayo.antes.todo  # todavía no había base
    primera = ensayo.correr()
    assert primera.salio == 0, primera.todo[-2000:]
    with ensayo.servidor.connect() as con:
        tope = con.scalar(text("SELECT datconnlimit FROM pg_database WHERE datname = :n"), {"n": ensayo.base})
    assert tope == guion.CONEXIONES

    with Session(ensayo.motor) as db:
        gente = {u.correo: u for u in db.scalars(select(Usuario))}
        assert set(gente) == set(CORREOS.values())  # nadie más: a nadie más se le puede escribir
        rifador, compradora = gente[CORREOS["rifador"]], gente[CORREOS["comprador"]]
        rifa = db.scalars(select(Rifa)).one()
        assert rifa.codigo == guion.RIFA and rifa.estado == EstadoRifa.EN_VENTA and rifa.rifador_id == rifador.id
        assert en_vivo.por_que_no(db, rifador, rifa) is None
        assert exigir_para_comprar(db, rifador) and exigir_para_comprar(db, compradora)
        assert {r.rol for r in rifador.roles} == {Rol.RIFADOR, Rol.COMPRADOR}
        assert db.scalar(select(func.count()).where(Boleto.titular_id == compradora.id)) == 3
        # Las fotos y el video son archivos de verdad, no nombres.
        tipos = (TipoEvidencia.FOTO, TipoEvidencia.VIDEO)
        refs = db.scalars(select(EvidenciaRifa.archivo_ref).where(EvidenciaRifa.tipo.in_(tipos))).all()
        hay = set(db.scalars(select(Archivo.referencia)))
        assert len(refs) == 4 and set(refs) <= hay
        # Con la lista cerrada, el correo solo sale para ellos.
        cerrado = piloto.config_correo().model_copy(update={"piloto_cerrado": True})
        monkeypatch.setattr(piloto, "config_correo", lambda: cerrado)
        assert not piloto.puede_recibir(db, "nadie@buzon-de-pruebas.co", codigo=True)[0]
        for correo in CORREOS.values():
            assert piloto.puede_recibir(db, correo, codigo=True)[0], correo
        panel = [gente[CORREOS[q]] for q in guion.PANEL]
        assert all(permisos.tiene_acceso_panel(u) for u in panel)
        for u in panel:
            assert verificar_contrasena(u.contrasena_huella, primera.datos["claves"][u.usuario_panel])

    sesiones = ensayo.correr("--sesiones")
    assert sesiones.salio == 0, sesiones.todo[-2000:]
    with Session(ensayo.motor) as db:
        quienes = {c: sesion_por_token(db, t)[0] for c, t in sesiones.datos["sesiones"].items()}
        assert {c: u.correo for c, u in quienes.items()} == {c: CORREOS[q] for c, q in guion.SESION_DE.items()}
        assert quienes["panel"].id != quienes["revisor"].id  # cortar y levantar son dos personas
        tipos = set(db.scalars(text("SELECT DISTINCT tipo FROM sesiones")))
        assert tipos == {TipoSesion.APP.value, TipoSesion.PANEL.value}

    # Otra vez: no repite nada y da contraseñas nuevas. Con otro correo no adivina.
    segunda = ensayo.correr()
    assert segunda.salio == 0 and segunda.datos["claves"] != primera.datos["claves"]
    otro = ensayo.correr(CLOVER_PREPARA_CORREO_RIFADOR="otra@buzon-de-pruebas.co")
    assert otro.salio != 0 and "--reiniciar" in otro.todo
    with Session(ensayo.motor) as db:
        assert db.scalar(select(func.count()).select_from(Rifa)) == 1
        assert db.scalar(select(func.count()).select_from(Usuario)) == 4


def test_reiniciar_la_deja_como_nueva_y_vaciar_no_deja_nada(ensayo) -> None:
    assert ensayo.correr().salio == 0
    with ensayo.motor.begin() as con:
        con.execute(text("UPDATE usuarios SET nombres = 'Cambiada'"))
    r = ensayo.correr("--reiniciar")
    assert r.salio == 0, r.todo[-2000:]
    with Session(ensayo.motor) as db:
        assert "Cambiada" not in set(db.scalars(select(Usuario.nombres)))
        assert db.scalar(text("SELECT count(*) FROM sesiones")) == 0
    assert ensayo.correr("--vaciar", CLOVER_PREPARA_LLAVE="", CLOVER_PREPARA_CORREO_RIFADOR="").salio == 0
    with ensayo.motor.connect() as con:
        assert con.scalar(text("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")) == 0
