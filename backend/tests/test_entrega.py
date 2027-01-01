"""Cómo salen los archivos: por pedazos, con enlace firmado cuando el almacén los da, y qué guarda la red de entrega."""

import re
from fnmatch import fnmatchcase
from pathlib import Path

import pytest
import yaml
from sqlalchemy import func, select

from app.core import cookie_sesion
from app.modulos.archivos import almacen as almacenes
from app.modulos.archivos import servicio
from app.modulos.auditoria.modelos import EventoAuditoria
from tests.fabricas import crear_admin, crear_rifador
from tests.social_contenido.ayudas import MP4, subir_archivo

RAIZ = Path(__file__).resolve().parents[2]


@pytest.fixture
def video(cliente, db, tmp_path, monkeypatch):
    monkeypatch.setattr(almacenes, "CARPETA_ALMACEN", tmp_path / "almacen")
    _, token = crear_rifador(db)
    ref = subir_archivo(cliente, token, MP4, "video_premio")
    admin = crear_admin(db)[1]
    return f"/archivos/{ref}/contenido", {"Authorization": f"Bearer {admin}"}


def _consultas(db) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).where(EventoAuditoria.accion == "archivo.consultado"))


def test_el_panel_pide_solo_el_pedazo_y_la_consulta_se_anota_una_vez(cliente, db, video):
    url, yo = video
    r = cliente.get(url, headers={**yo, "Range": "bytes=0-9"})
    assert r.status_code == 206 and r.content == MP4[:10]
    assert r.headers["content-range"] == f"bytes 0-9/{len(MP4)}" and r.headers["accept-ranges"] == "bytes"
    assert r.headers["cache-control"] == "private, no-store" and r.headers["content-disposition"]
    assert cliente.get(url, headers={**yo, "Range": "bytes=10-"}).content == MP4[10:]
    assert cliente.get(url, headers={**yo, "Range": "bytes=-4"}).content == MP4[-4:]
    assert _consultas(db) == 1
    assert cliente.get(url, headers={**yo, "Range": f"bytes={len(MP4)}-"}).status_code == 416
    otro = {**yo, "Range": "bytes=2-4", "If-Range": '"otro"'}
    assert cliente.get(url, headers=otro).content == MP4  # lo que tenía a medias era de otro archivo
    assert cliente.get(url, headers=yo).content == MP4 and _consultas(db) == 2


def test_con_s3_da_un_enlace_corto_con_el_mismo_permiso_y_la_misma_nota(cliente, db, video, monkeypatch):
    url, yo = video
    assert cliente.get(url, params={"enlace": True}, headers=yo).content == MP4  # en disco no hay enlaces
    antes = _consultas(db)

    class ConEnlaces(almacenes.AlmacenLocal):
        def url_firmada(self, ruta: str, segundos: int) -> str:
            return f"https://balde.test/{ruta}?vence={segundos}"

    monkeypatch.setattr(servicio, "almacen_actual", lambda: ConEnlaces(almacenes.CARPETA_ALMACEN))
    r = cliente.get(url, params={"enlace": True}, headers=yo, follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"].endswith(".mp4?vence=900")
    assert r.headers["cache-control"] == "private, no-store" and _consultas(db) == antes + 1
    _, ajeno = crear_rifador(db)
    r = cliente.get(url, params={"enlace": True}, headers={"Authorization": f"Bearer {ajeno}"}, follow_redirects=False)
    assert r.status_code == 404


class _Plantilla(yaml.SafeLoader):
    pass


_Plantilla.add_multi_constructor("!", lambda carga, _sufijo, nodo: getattr(nodo, "value", None))


def _recursos() -> dict:
    texto = (RAIZ / "infra/aws/plantillas/30-entrada.yaml").read_text(encoding="utf-8")
    return yaml.load(texto, _Plantilla)["Resources"]  # noqa: S506 - hereda de SafeLoader


def test_la_red_separa_lo_de_cada_sesion_y_comparte_lo_publico():
    recursos = _recursos()
    politica = recursos["CopiaMedios"]["Properties"]["CachePolicyConfig"]
    llave = politica["ParametersInCacheKeyAndForwardedToOrigin"]
    assert set(llave["CookiesConfig"]["Cookies"]) == {f"__Host-{c}" for c in cookie_sesion.COOKIES.values()}
    assert {cookie_sesion.CABECERA, "Authorization"} <= set(llave["HeadersConfig"]["Headers"])
    # Sin la cabecera se quita la cookie: si no, cada persona con sesión tendría su propia copia de cada foto.
    codigo = recursos["CookieSoloSiSePide"]["Properties"]["FunctionCode"]
    assert f"headers['{cookie_sesion.CABECERA.lower()}']" in codigo and "r.cookies = {}" in codigo
    for regla in recursos["Distribucion"]["Properties"]["DistributionConfig"]["CacheBehaviors"]:
        if regla["CachePolicyId"] == "CopiaMedios":
            [funcion] = regla["FunctionAssociations"]
            assert funcion["EventType"] == "viewer-request" and "CookieSoloSiSePide" in funcion["FunctionARN"]


def test_la_red_de_entrega_solo_guarda_fotos_y_videos_y_ninguna_pagina(app_rutas):
    recursos = _recursos()
    reglas = recursos["Distribucion"]["Properties"]["DistributionConfig"]["CacheBehaviors"]
    patrones = [r["PathPattern"] for r in reglas if r["CachePolicyId"] == "CopiaMedios"]
    assert patrones

    def cae(ruta: str) -> bool:
        return any(fnmatchcase(ruta, p) for p in patrones)

    ejemplo = [re.sub(r"\{[^}]+\}", "X", r) for r in app_rutas]
    assert {r for r in ejemplo if cae(r)} == {
        "/rifas/X/portada",
        "/rifas/X/fotos/X",
        "/rifas/X/premios/X/fotos/X",
        "/rifas/X/video",
        "/rifas/X/video/portada",
        "/videos/X/contenido",
        "/videos/X/portada",
    }
    for web in ("compradores-web", "rifadores-web", "panel"):
        app = RAIZ / "apps" / web / "src/app"
        for f in [*app.rglob("page.tsx"), *app.rglob("route.ts")]:
            partes = [p for p in f.parent.relative_to(app).parts if not p.startswith("(")]
            ruta = "/" + "/".join("X" if p.startswith("[") else p for p in partes)
            assert not cae(ruta), f"{web}: {ruta}"


def test_lo_que_es_igual_para_todos_en_el_en_vivo_se_comparte_y_no_lleva_sesion():
    recursos = _recursos()
    reglas = recursos["Distribucion"]["Properties"]["DistributionConfig"]["CacheBehaviors"]
    patrones = [r["PathPattern"] for r in reglas if r["CachePolicyId"] == "CopiaPulso"]
    for cual in ("pulso", "publico"):
        for ruta in (f"/rifas/RF-00001/en-vivo/{cual}", f"/api-clover/rifas/RF-00001/en-vivo/{cual}"):
            assert any(fnmatchcase(ruta, p) for p in patrones), ruta
    for propia in ("", "/mio", "/presencia", "/comentarios", "/me-gusta"):
        assert not any(fnmatchcase(f"/rifas/RF-00001/en-vivo{propia}", p) for p in patrones)
    llave = recursos["CopiaPulso"]["Properties"]["CachePolicyConfig"]["ParametersInCacheKeyAndForwardedToOrigin"]
    assert llave["CookiesConfig"]["CookieBehavior"] == "none" and "Authorization" not in str(llave)


def test_quien_mira_el_en_vivo_puede_ir_a_copias_aparte_de_las_de_comprar(cliente):
    recursos = _recursos()
    regla = recursos["ReglaVivo"]["Properties"]
    assert regla["Priority"] < recursos["ReglaApi"]["Properties"]["Priority"]
    [patron] = [c["PathPatternConfig"]["Values"] for c in regla["Conditions"] if c["Field"] == "path-pattern"]
    rutas = {re.sub(r"\{[^}]+\}", "X", r) for r in cliente.get("/openapi.json").json()["paths"]}
    aparte = {r for r in rutas if any(fnmatchcase(r, p) for p in patron)}
    # Lo del rifador (latido, terminar) y lo del panel (cortar) no comparten copia con la multitud, ni nada de dinero.
    assert aparte == {r for r in rutas if r == "/rifas/X/en-vivo" or r.startswith("/rifas/X/en-vivo/")}
    assert {f"/rifas/X/en-vivo/{x}" for x in ("presencia", "pulso", "publico", "comentarios", "me-gusta")} <= aparte
    # De fábrica todo sigue en la API de siempre: la regla solo manda a la otra cuando una persona la enciende.
    texto = (RAIZ / "infra/aws/plantillas/30-entrada.yaml").read_text(encoding="utf-8")
    todo = yaml.load(texto, _Plantilla)  # noqa: S506 - hereda de SafeLoader
    assert todo["Parameters"]["VivoAparte"]["Default"] == "no"
    texto = (RAIZ / "infra/aws/plantillas/50-servicios.yaml").read_text(encoding="utf-8")
    servicios = yaml.load(texto, _Plantilla)  # noqa: S506 - hereda de SafeLoader
    assert servicios["Parameters"]["CopiasVivo"]["Default"] == 0
    vivo = servicios["Resources"]["ServicioVivo"]
    assert vivo["Condition"] == "ConVivo"
    assert vivo["Properties"]["TaskDefinition"] == servicios["Resources"]["ServicioApi"]["Properties"]["TaskDefinition"]


@pytest.fixture
def app_rutas(cliente) -> list[str]:
    return [r for r, m in cliente.get("/openapi.json").json()["paths"].items() if "get" in m]
