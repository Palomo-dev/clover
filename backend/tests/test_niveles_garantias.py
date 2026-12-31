"""Los dos niveles de garantías (decisión del usuario, 23/12/2026; docs-ui/DIRECCION-2026.md §8 bis).

La regla: el sistema NUNCA afirma una garantía que esa rifa no tiene. Aquí se prueba el camino completo de una rifa
«Verificada por Clover» por HTTP, que conviven los dos niveles, y un barrido de TODO lo que sale del backend (respuestas
de cada ruta GET del contrato, respuestas del recorrido y correos) buscando las palabras prohibidas.
"""

import re
from datetime import date, timedelta
from typing import Any

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core import reloj
from app.core.config import ModoOperador, obtener_settings
from app.modulos.catalogo import niveles
from app.modulos.catalogo import servicio as catalogo
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import garantias, reglas
from app.modulos.rifas.modelos import RevisionRifa, Rifa
from tests.dinero_entrega import ayudas as a
from tests.fabricas import (
    COMPROBACIONES_OK,
    cabeceras,
    crear_admin,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    firmar_respaldo,
    ir_a,
)

PROHIBIDAS = re.compile(r"\b(legal(es|mente|idad)?|autorizad[ao]s?|oficial(es|mente)?|coljuegos)\b", re.I)
# En estas llaves viajan códigos de máquina («autorizada» es la clave de la tercera garantía), no textos.
LLAVES_DE_MAQUINA = {"clave", "tipo", "codigo", "estado", "paso", "accion", "permiso", "permisos", "ruta"}
NO_APLICA = {"autorizada", "poliza_vigente", "derechos_pagados"}


@pytest.fixture(autouse=True)
def _hoy(cliente) -> None:  # type: ignore[no-untyped-def]
    ir_a(en_bogota(date(2026, 11, 10), "10:00"))


def _crear(cliente, h: dict[str, str], **premio: Any) -> str:  # type: ignore[no-untyped-def]
    codigo = cliente.post("/rifador/rifas", headers=h).json()["codigo"]
    url = f"/rifador/rifas/{codigo}"
    datos = {
        "nombre": "Bicicleta de montaña rin 29",
        "categoria": "Bicicletas y deporte",
        "descripcion": "Bicicleta nueva, con factura a nombre del rifador. La entregamos en Cali.",
        "valor": 1_200_000,
        "fotos": ["f1.jpg", "f2.jpg", "f3.jpg", "f4.jpg", "f5.jpg"],
        **premio,
    }
    pasos = [
        cliente.put(f"{url}/premio", headers=h, json=datos),
        cliente.put(f"{url}/numeros", headers=h, json={"cantidad": 100, "precio": 20_000}),
        cliente.put(f"{url}/sorteo", headers=h, json={"loteria": "medellin", "fecha": "2027-01-15"}),
        *(
            cliente.post(f"{url}/evidencias", headers=h, json=e)
            for e in (
                {
                    "tipo": "factura",
                    "archivo_ref": "factura.pdf",
                    "datos": {"numero_factura": "FE-1", "a_nombre_de": "Motos del Valle S.A.S."},
                },
                {"tipo": "serial", "archivo_ref": "serial.jpg", "datos": {"serial": "ABC123456"}},
                {"tipo": "propiedad", "archivo_ref": "propiedad.pdf"},
            )
        ),
    ]
    for p in pasos:
        assert p.status_code in (200, 201), p.text
    return codigo


def _enviar(cliente, h, codigo: str):  # type: ignore[no-untyped-def]
    return cliente.post(
        f"/rifador/rifas/{codigo}/envio", headers=h, json={"confirma_veracidad": True, "acepta_reglamento": True}
    )


def _aprobar(cliente, h, codigo: str, comprobaciones: Any = COMPROBACIONES_OK):  # type: ignore[no-untyped-def]
    return cliente.post(
        f"/admin/rifas/{codigo}/decision", headers=h, json={"decision": "aprobar", "comprobaciones": comprobaciones}
    )


def _codigo_error(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["codigo"]


# ---- La plataforma -------------------------------------------------------------------------------------------


@pytest.mark.nivel("verificada")
def test_la_plataforma_arranca_en_verificada(cliente, db) -> None:  # type: ignore[no-untyped-def]
    from app.modulos.catalogo.parametros_base import PARAMETROS_BASE

    base = {p["clave"]: p for p in PARAMETROS_BASE}
    assert base["nivel_garantias_defecto"]["valor"] == "verificada"
    e = cliente.get("/entorno").json()
    assert e["nivel_garantias_defecto"] == "verificada" and e["hay_operador"] is True


def test_sin_operador_ninguna_rifa_puede_pedir_cinco_garantias(cliente, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    """Aunque el parámetro diga «cinco_garantias», sin operador rige «verificada»: afirmar menos, nunca más."""
    monkeypatch.setattr(obtener_settings(), "modo_operador", ModoOperador.SIN_OPERADOR)
    assert cliente.get("/entorno").json()["nivel_garantias_defecto"] == "verificada"
    assert "operador" in (niveles.validar_defecto("cinco_garantias") or "")
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="borrador")
    with pytest.raises(Exception) as e:
        garantias.fijar_nivel(db, rifa, niveles.NivelGarantias.CINCO_GARANTIAS)
    assert e.value.codigo == "SIN_OPERADOR"  # type: ignore[attr-defined]


def test_cambiar_el_nivel_por_defecto_pide_dos_personas_y_un_valor_valido(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, t1 = crear_usuario(db, ("superadministrador",), "Daniel", "Cárdenas")
    _, t2 = crear_usuario(db, ("superadministrador",), "Valentina", "Ortiz")

    def pedir(valor: str):  # type: ignore[no-untyped-def]
        return cliente.post(
            "/admin/aprobaciones",
            headers=cabeceras(t1),
            json={
                "accion": "configuracion.cambiar_parametro",
                "objeto_id": "nivel_garantias_defecto",
                "motivo_codigo": "otro",
                "motivo_detalle": "Todavía no hay contrato con un operador.",
                "datos": {"valor": valor},
            },
        )

    assert pedir("diez_garantias").status_code == 422
    r = pedir("verificada")
    assert r.status_code == 201, r.text
    ident = r.json()["codigo"]
    mismo = cliente.post(f"/admin/aprobaciones/{ident}/aprobacion", headers=cabeceras(t1), json={})
    assert mismo.status_code in (403, 409)
    assert niveles.nivel_defecto(db) == "cinco_garantias"
    assert cliente.post(f"/admin/aprobaciones/{ident}/aprobacion", headers=cabeceras(t2), json={}).status_code == 200
    db.expire_all()
    assert niveles.nivel_defecto(db) == "verificada"


# ---- El camino del primer nivel ------------------------------------------------------------------------------


@pytest.mark.nivel("verificada")
def test_recorrido_de_una_rifa_verificada_de_borrador_a_en_venta(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _, token = crear_rifador(db)
    _, t_admin = crear_admin(db)
    h, ha = cabeceras(token), cabeceras(t_admin)
    codigo = _crear(cliente, h)
    url = f"/rifador/rifas/{codigo}"

    d = cliente.get(url, headers=h).json()
    assert d["nivel_garantias"] == "verificada" and d["nivel_nombre"] == "Verificada por Clover"
    assert d["faltantes"] == [] and [p["clave"] for p in d["pasos"]] == [
        "premio",
        "numeros",
        "sorteo",
        "evidencias",
        "resumen",
    ]
    assert d["poliza"]["aplica"] is False
    assert d["acciones"]["puede_enviar"] is True and d["acciones"]["puede_pagar"] is False
    assert _codigo_error(cliente.put(f"{url}/poliza", headers=h, json={"modo": "aliada"})) == "POLIZA_NO_APLICA"

    res = cliente.get(f"{url}/resumen", headers=h).json()
    assert res["requiere_pago"] is False and res["puede_enviar"] is True and res["puede_pagar"] is False
    assert res["pago_previo"]["total"] == 0
    assert {f["concepto"]: (f["monto"], f["momento"]) for f in res["pago_previo"]["filas"]} == {
        "comision": (160_000, "al_liquidar"),
        "pasarela": (58_000, "al_liquidar"),
    }
    pago = cliente.post(
        f"{url}/pago-previo", headers=h, json={"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True}
    )
    assert pago.status_code == 409 and _codigo_error(pago) == "PAGO_PREVIO_NO_APLICA"

    sin_casillas = cliente.post(
        f"{url}/envio", headers=h, json={"confirma_veracidad": True, "acepta_reglamento": False}
    )
    assert _codigo_error(sin_casillas) == "CASILLAS_SIN_MARCAR"
    r = _enviar(cliente, h, codigo)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["estado"] == "en_revision" and d["numero_autorizacion"] is None and d["pago_previo"] is None
    assert [x["titulo"] for x in d["linea_tiempo"]] == ["Enviada", "En revisión", "Aprobada por Clover", "En venta"]
    assert d["sello"]["resumen"] == "En revisión por Clover"  # todavía no se ha comprobado el premio
    assert _codigo_error(_enviar(cliente, h, codigo)) == "RIFA_YA_ENVIADA"
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo))
    assert rifa.nivel_garantias == "verificada" and rifa.modo_operador == "sin_operador"
    assert rifa.derechos_pagados is None and rifa.parametros_congelados["derechos_explotacion_pb"] == 0

    # A4 · la cola la muestra con su nivel; aprobar exige decir qué se comprobó.
    cola = cliente.get("/admin/rifas", params={"nivel": "verificada"}, headers=ha).json()
    assert [(i["codigo"], i["nivel_garantias"]) for i in cola["items"]] == [(codigo, "verificada")]
    panel = cliente.get(f"/admin/rifas/{codigo}", headers=ha).json()
    assert {c["clave"] for c in panel["chequeo"]} == {
        "premio_minimo",
        "max_rifas_mes",
        "fecha_sorteo",
        "factura",
        "rifador",
    }
    pedidas = {c["clave"]: c for c in panel["comprobaciones"]}
    assert pedidas["premio_factura"]["evidencias"] == ["factura.pdf"] and pedidas["premio_valor"]["exige_nota"]
    for malas in (None, [], COMPROBACIONES_OK[:-1], [{**c, "nota": None} for c in COMPROBACIONES_OK]):
        r = _aprobar(cliente, ha, codigo, malas)
        assert r.status_code == 422 and _codigo_error(r) == "COMPROBACIONES_INCOMPLETAS", malas
    r = _aprobar(cliente, ha, codigo)
    assert r.status_code == 200, r.text
    panel = cliente.get(f"/admin/rifas/{codigo}", headers=ha).json()
    assert panel["revision"]["revisada_por"] == "Andrea Gómez"
    assert {c["clave"]: c["evidencias"] for c in panel["revision"]["comprobaciones"]}["premio_serial"] == ["serial.jpg"]
    ev = db.scalar(text("SELECT datos FROM eventos_auditoria WHERE accion = 'rifa.aprobada' ORDER BY id DESC LIMIT 1"))
    assert ev["nivel_garantias"] == "verificada" and len(ev["comprobaciones"]) == len(COMPROBACIONES_OK)

    # No entra en la cola del operador ni se puede radicar.
    assert cliente.get("/admin/tramites", headers=ha).json()["total"] == 0
    assert _codigo_error(cliente.post(f"/admin/rifas/{codigo}/radicacion", headers=ha)) == "SIN_OPERADOR"

    d = cliente.get(url, headers=h).json()
    assert d["estado_visible"] == "Aprobada" and d["acciones"]["puede_publicar"] is True
    assert _codigo_error(cliente.post(f"{url}/publicacion", headers=h)) == "RESPALDO_SIN_FIRMAR"
    firmar_respaldo(cliente, h, codigo)
    r = cliente.post(f"{url}/publicacion", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "en_venta", r.text
    assert db.scalars(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id)).all() == []

    # Lo que ve el comprador.
    tarjeta = cliente.get("/rifas").json()["items"][0]
    assert (tarjeta["sello"], tarjeta["nivel_garantias"], tarjeta["numero_autorizacion"]) == (
        "Verificada por Clover",
        "verificada",
        None,
    )
    ficha = cliente.get(f"/rifas/{codigo}").json()
    assert ficha["sello"]["completo"] is False and "no tiene todavía" in ficha["sello"]["aviso"]
    c3 = cliente.get(f"/rifas/{codigo}/garantias").json()
    estados = {f["clave"]: f["estado"] for f in c3["filas"]}
    # El respaldo de Clover ocupa el puesto de la póliza: siguen siendo cinco, y ese ya no queda vacío.
    assert len(estados) == 5 and {k for k, v in estados.items() if v == "no_aplica"} == NO_APLICA - {"poliza_vigente"}
    entrega = next(f for f in c3["filas"] if f["clave"] == "poliza_vigente")
    assert entrega["titulo"] == "Entrega respaldada" and entrega["dato"] == f"Respaldo {codigo.replace('RF-', 'RC-')}"
    aut = next(f for f in c3["filas"] if f["clave"] == "autorizada")
    assert aut["descripcion"] == "Esta rifa no tiene todavía autorización de operador."
    assert aut["dato"] is None and aut["comprobante"] == [] and aut["cumple"] is False
    premio = next(f for f in c3["filas"] if f["clave"] == "premio_verificado")
    assert {"etiqueta": "Revisado por", "valor": "Equipo de Clover"} in premio["comprobante"]
    assert "Andrea" not in str(c3)  # el nombre de quien revisó es del panel, no del público


@pytest.mark.nivel("verificada")
def test_nadie_aprueba_su_propia_rifa(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Quien monta la rifa puede ser del equipo (el dueño hará las primeras): la aprueba otra persona."""
    from app.modulos.acceso.modelos import UsuarioRol

    rifador, token = crear_rifador(db)
    codigo = _crear(cliente, cabeceras(token))
    assert _enviar(cliente, cabeceras(token), codigo).status_code == 200
    db.add(UsuarioRol(usuario_id=rifador.id, rol="superadministrador"))
    db.commit()
    r = _aprobar(cliente, cabeceras(token), codigo)
    assert r.status_code == 409 and _codigo_error(r) == "SEPARACION_DE_FUNCIONES"
    assert db.scalar(select(RevisionRifa)) is None


@pytest.mark.nivel("verificada")
@pytest.mark.parametrize(
    "descripcion",
    [
        "Rifa legal en todo el país.",
        "Sorteo autorizado y con todas las de la ley.",
        "Autorizada por Coljuegos.",
        "Tiene la Resolución N.º 1234 de 2026.",
    ],
)
def test_el_rifador_no_puede_afirmar_lo_que_su_rifa_no_tiene(cliente, db, descripcion) -> None:  # type: ignore[no-untyped-def]
    _, token = crear_rifador(db)
    h = cabeceras(token)
    codigo = _crear(cliente, h, descripcion=descripcion)
    r = _enviar(cliente, h, codigo)
    assert r.status_code == 422
    assert {f["codigo"] for f in r.json()["error"]["detalles"]["faltantes"]} == {"TEXTO_AFIRMA_DE_MAS"}


def test_palabras_comunes_no_se_bloquean() -> None:
    for sirve in ("Camiseta oficial del Nacional", "Moto con papeles legales al día", "Distribuidor autorizado Yamaha"):
        assert garantias.afirma_de_mas(sirve) is None, sirve


# ---- Conviven los dos niveles --------------------------------------------------------------------------------


def test_el_nivel_se_fija_al_enviar_y_no_cambia_con_la_plataforma(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, token = crear_rifador(db)
    verificada = crear_rifa(db, rifador, nivel="verificada", nombre="Bicicleta")
    cinco = crear_rifa(db, rifador, nombre="Moto")
    borrador = crear_rifa(db, rifador, estado="borrador", nombre="Nevera")
    por_codigo = {i["codigo"]: i for i in cliente.get("/rifas").json()["items"]}
    assert por_codigo[verificada.codigo]["sello"] == "Verificada por Clover"
    assert por_codigo[cinco.codigo]["sello"] == "5 garantías · Res. 0000 de 2026"
    assert cliente.get(f"/rifas/{cinco.codigo}").json()["sello"]["aviso"] is None
    for defecto in ("verificada", "cinco_garantias"):
        db.execute(
            text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = 'nivel_garantias_defecto'"),
            {"v": f'"{defecto}"'},
        )
        db.commit()
        mias = {
            i["codigo"]: i["nivel_garantias"]
            for i in cliente.get("/rifador/rifas", headers=cabeceras(token)).json()["items"]
        }
        assert mias == {
            verificada.codigo: "verificada",
            cinco.codigo: "cinco_garantias",
            borrador.codigo: defecto,  # el borrador sigue a la plataforma hasta que se envía
        }


def test_cinco_garantias_no_se_salta_la_autorizacion(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, token = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado="aprobada")
    r = cliente.post(f"/rifador/rifas/{rifa.codigo}/publicacion", headers=cabeceras(token))
    assert r.status_code == 409 and _codigo_error(r) == "TRANSICION_NO_PERMITIDA"
    otra = crear_rifa(db, rifador, estado="borrador")
    assert _codigo_error(_enviar(cliente, cabeceras(token), otra.codigo)) == "PAGO_PREVIO_REQUERIDO"


@pytest.mark.parametrize(
    "campo,valor",
    [
        ("numero_autorizacion", "Res. 0000 de 2026"),
        ("poliza_numero", "000000"),
        ("derechos_pagados", 0),
        ("modo_operador", "simulado"),
        ("nivel_garantias", None),
    ],
)
def test_la_base_impide_los_datos_de_relleno(db, campo, valor) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, nivel="verificada")
    setattr(rifa, campo, valor)
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


def test_sello_sin_revision_registrada_no_dice_verificada(db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, nivel="verificada")
    db.execute(text("DELETE FROM revisiones_rifa"))
    assert garantias.sello(db, rifa)["resumen"] == "En revisión por Clover"
    cancelada = crear_rifa(db, rifador, estado="cancelada")
    assert (
        next(f for f in garantias.sello(db, cancelada)["filas"] if f["clave"] == "premio_verificado")["cumple"] is False
    )


# ---- Cuentas -------------------------------------------------------------------------------------------------


def test_cuentas_de_los_dos_niveles(cliente, db) -> None:  # type: ignore[no-untyped-def]
    params = catalogo.parametros(db)
    v = reglas.simular(niveles.params_de_nivel(params, "verificada"), 1000, 80_000, 32_000_000)
    assert v["pago_previo"] == {"derechos": 0, "comision": 0, "poliza": 0, "total": 0}
    todo = v["escenarios"][0]
    assert (todo["comision_descontada"], todo["desembolso"], todo["pagado_por_adelantado"]) == (
        6_400_000,
        71_280_000,
        0,
    )
    assert todo["te_quedan"] == 71_280_000 and todo["ganancia_estimada"] == 39_280_000

    def simular(**k: Any) -> dict[str, Any]:
        return cliente.post(
            "/simulaciones", json={"cantidad": 1000, "precio": 80_000, "valor_premio": 32_000_000, **k}
        ).json()

    s = simular(nivel_garantias="verificada")
    assert [c["concepto"] for c in s["conceptos"]] == ["comision", "pasarela", "premio_minimo"]
    assert {c["chip"] for c in s["conceptos"]} == {"Regla de Clover"} and s["escenarios"][0]["desembolso"] == 71_280_000
    c = simular()  # por omisión, el nivel de la plataforma (aquí, con operador)
    assert c["nivel_garantias"] == "cinco_garantias" and c["pago_previo"]["total"] == 18_240_000
    assert c["escenarios"][0]["desembolso"] == 77_680_000 and c["escenarios"][0]["comision_descontada"] == 0


def test_el_premio_minimo_es_uno_solo_para_todas_las_rifas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Decisión del usuario, 26/12/2026: 30 %, sin importar el nivel."""

    def cumple(nivel: str, premio: int) -> dict[str, Any]:
        cuerpo = {"cantidad": 1000, "precio": 80_000, "valor_premio": premio, "nivel_garantias": nivel}
        return cliente.post("/simulaciones", params={"parcial": True}, json={**cuerpo, "parcial": True}).json()

    params = catalogo.parametros(db)
    v, c = (niveles.params_de_nivel(params, n) for n in ("verificada", "cinco_garantias"))
    assert (v.premio_minimo_pb, c.premio_minimo_pb) == (3000, 3000)
    for p in (v, c):
        justo = reglas.regla_40(p, 1000, 80_000, 24_000_000)
        assert justo.cumple and justo.premio_minimo == 24_000_000
        assert not reglas.regla_40(p, 1000, 80_000, 23_999_999).cumple
    for nivel in ("verificada", "cinco_garantias"):
        assert "30 %" in str(cumple(nivel, 24_000_000)) and "40 %" not in str(cumple(nivel, 24_000_000))


@pytest.mark.nivel("verificada")
def test_las_reglas_del_primer_nivel_se_cambian_por_separado(cliente, db) -> None:  # type: ignore[no-untyped-def]
    antes = cliente.get("/loterias/medellin/fechas").json()[0]["fecha"]
    db.execute(text("UPDATE parametros SET valor = '7' WHERE clave = 'verificada_dias_minimos_sorteo'"))
    db.commit()
    assert cliente.get("/loterias/medellin/fechas").json()[0]["fecha"] < antes
    try:
        assert catalogo.parametros(db).dias_minimos_sorteo == 30  # la del otro nivel no se mueve
    finally:
        db.execute(text("UPDATE parametros SET valor = '30' WHERE clave = 'verificada_dias_minimos_sorteo'"))
        db.commit()


# ---- Barrido de textos ---------------------------------------------------------------------------------------


def _textos(valor: Any, llave: str = ""):  # type: ignore[no-untyped-def]
    if isinstance(valor, dict):
        for k, v in valor.items():
            yield from _textos(v, k)
    elif isinstance(valor, list):
        for v in valor:
            yield from _textos(v, llave)
    elif isinstance(valor, str):
        yield llave, valor


# El cargo de una persona en su empresa: no dice nada de la rifa.
CARGO = re.compile(r"representante legal", re.I)
# Tampoco lo es el nombre de la página de donde Clover lee el número ganador, y solo lo ve el equipo en el panel.
FUENTE = re.compile(r"Página oficial de la Lotería de \w+")


def _es_la_fuente(origen: str, texto: str) -> bool:
    return "/admin/sorteos" in origen and FUENTE.fullmatch(texto) is not None


def _hallazgos(origen: str, cuerpo: Any) -> list[str]:
    return [
        f"{origen} · {llave}: {t[:140]}"
        for llave, t in _textos(cuerpo)
        if PROHIBIDAS.search(CARGO.sub("", t))
        and not (llave in LLAVES_DE_MAQUINA and re.fullmatch(r"[a-z0-9_.]+", t))
        and not _es_la_fuente(origen, t)
    ]


# Rutas que no hablan de una rifa o cuyo tema ES la norma (parámetros con su fuente, permisos, listas de motivos,
# configuración A11 y la vista de la autoridad A12), y las que transmiten sin fin.
FUERA_DEL_BARRIDO = (
    "/parametros",
    "/admin/motivos",
    "/admin/permisos",
    "/admin/configuracion",
    "/admin/fiscalizacion",
    "/fiscalizacion/",
    "/piloto/consentimiento",
    "/ensayo/",
    "/eventos",
    "/tiempo-real",
)


class Grabadora:
    """Envuelve al cliente y guarda cada respuesta JSON, para revisar también las del recorrido (POST, PUT)."""

    def __init__(self, cliente) -> None:  # type: ignore[no-untyped-def]
        self.cliente = cliente
        self.vistas: list[tuple[str, Any]] = []
        original = cliente.request

        def request(metodo: str, url: Any, *args: Any, **k: Any):  # type: ignore[no-untyped-def]
            r = original(metodo, url, *args, **k)
            if "json" in r.headers.get("content-type", "") and not any(f in str(url) for f in FUERA_DEL_BARRIDO):
                self.vistas.append((f"{metodo} {url} [{r.status_code}]", r.json()))
            return r

        cliente.request = request

    def hallazgos(self) -> list[str]:
        return sorted({h for origen, cuerpo in self.vistas for h in _hallazgos(origen, cuerpo)})


# El barrido completo son miles de llamadas: se reparte en partes independientes que juntas cubren TODAS las rutas.
PARTES_DEL_BARRIDO = 6


def _rutas_del_barrido(cliente) -> list[str]:  # type: ignore[no-untyped-def]
    rutas = cliente.app.openapi()["paths"].items()
    return [r for r, ops in rutas if "get" in ops and not any(f in r for f in FUERA_DEL_BARRIDO)]


def _barrer_gets(  # type: ignore[no-untyped-def]
    cliente, quienes: dict[str, dict[str, str]], valores: dict[str, str], parte: int
) -> int:
    """Llama las rutas GET de su parte con cada sesión. Una ruta nueva entra sola en el barrido."""
    bien = 0
    for ruta in _rutas_del_barrido(cliente)[parte::PARTES_DEL_BARRIDO]:
        url = "/verificador/" + valores["verificacion"] if ruta == "/verificador/{codigo}" else ruta
        for nombre, valor in valores.items():
            url = url.replace("{" + nombre + "}", valor)
        if "{" in url:
            url = re.sub(r"\{[^}]+\}", valores["codigo"], url)
        for h in quienes.values():
            bien += cliente.get(url, headers=h).status_code == 200
    return bien


@pytest.mark.nivel("verificada")
@pytest.mark.parametrize("parte", range(PARTES_DEL_BARRIDO))
def test_ningun_texto_de_una_rifa_verificada_afirma_de_mas(cliente, db, parte) -> None:  # type: ignore[no-untyped-def]
    """De borrador a desembolsada: cada respuesta del recorrido, cada ruta GET en cada etapa y cada correo."""
    grabadora = Grabadora(cliente)
    eq = a.equipo(db)
    rifador = a.Persona(*crear_rifador(db))
    laura = a.Persona(*crear_usuario(db, nombres="Laura", apellidos="Restrepo", documento="1000004821"))
    codigo = _crear(cliente, rifador.h)
    quienes = {"rifador": rifador.h, "compradora": laura.h, "panel": eq.daniel.h, "finanzas": eq.camila.h, "nadie": {}}
    valores = {"codigo": codigo, "verificacion": "CLV-0000-XXXX", "numero": "27"}

    def barrer(etapa: str) -> None:
        assert _barrer_gets(cliente, quienes, valores, parte) > 5, etapa

    barrer("borrador")
    assert _enviar(cliente, rifador.h, codigo).status_code == 200
    barrer("en revisión")
    r = cliente.post(
        f"/admin/rifas/{codigo}/decision",
        headers=eq.andrea.h,
        json={"decision": "devolver", "motivo_codigo": "otro", "motivo_detalle": "La foto del serial está borrosa."},
    )
    assert r.status_code == 200, r.text
    barrer("con observaciones")
    assert cliente.post(f"/rifador/rifas/{codigo}/reenvio", headers=rifador.h).status_code == 200
    assert _aprobar(cliente, eq.andrea.h, codigo).status_code == 200
    barrer("aprobada")
    firmar_respaldo(cliente, rifador.h, codigo)
    assert cliente.post(f"/rifador/rifas/{codigo}/publicacion", headers=rifador.h).status_code == 200
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == codigo))
    pago = a.comprar(cliente, db, rifa, laura, [27])
    grupo = cliente.get("/boletos", headers=laura.h).json()
    boleto = db.execute(text("SELECT id, codigo_verificacion FROM boletos")).one()
    valores |= {"boleto_id": str(boleto.id), "verificacion": boleto.codigo_verificacion, "referencia": pago.referencia}
    assert grupo and cliente.get(f"/boletos/{boleto.id}", headers=laura.h).json()["sello"]["nivel"] == "verificada"
    v = cliente.get(f"/verificador/{boleto.codigo_verificacion}").json()
    assert v["autorizacion"] is None and v["nivel_garantias"] == "verificada"
    assert v["historial"][0]["titulo"] == "Revisada y aprobada por Clover"
    barrer("en venta")

    esc = a.Escenario(eq, rifa, rifador, laura, pago)
    sorteo = a.sortear(cliente, db, esc, numero="5427")
    valores["sorteo_id"] = str(sorteo["id"])
    barrer("sorteada")
    a.hasta_acta(cliente, db, esc)
    barrer("entregada")
    a.cerrar_entrega(cliente, esc)
    liq = a.liquidar(cliente, esc)
    assert liq["desembolso"] == 20_000 - 580 - 1_600 and liq["comision_descontada"] == 1_600
    assert {p["clave"] for p in liq["porcentajes"]} == {"pasarela_pb", "comision_plataforma_pb"}
    barrer("liquidada")
    a.libro_cuadra(db)
    assert db.scalars(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id)).all() == []

    correos = [dict(f) for f in db.execute(text("SELECT asunto, cuerpo FROM buzon_simulado")).mappings()]
    assert correos, "el recorrido debió avisar algo"
    hallazgos = grabadora.hallazgos() + _hallazgos("correo", correos)
    assert hallazgos == [], "\n" + "\n".join(hallazgos)
    dicho = " ".join(t for _, cuerpo in grabadora.vistas for _, t in _textos(cuerpo))
    assert "Res. 0000" not in dicho and "no tiene todavía autorización de operador" in dicho


def test_el_barrido_si_encuentra_las_palabras(cliente, db) -> None:  # type: ignore[no-untyped-def]
    """Que el barrido pase no sirve si no detecta nada: con una rifa de cinco garantías debe encontrar «Autorizada»."""
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    grabadora = Grabadora(cliente)
    cliente.get(f"/rifas/{rifa.codigo}/garantias")
    assert any("Autorizada" in h for h in grabadora.hallazgos())


def test_fechas_del_sello(db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, nivel="verificada")
    premio = garantias.sello(db, rifa)["filas"][1]
    assert premio["evidencia"]["fecha"] is not None
    assert abs(premio["evidencia"]["fecha"] - reloj.ahora()) < timedelta(minutes=5)


def test_despues_del_sorteo_se_conserva_el_sello_con_que_se_vendio(db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    vendida = crear_rifa(db, rifador, nivel="verificada", estado="premio_entregado")
    en_venta = crear_rifa(db, rifador, nivel="verificada", estado="en_venta")
    vendida.publicada_en = en_venta.publicada_en = reloj.ahora()
    p = db.get(PerfilRifador, rifador.id)
    p.verificado_en = reloj.ahora() - timedelta(days=5)
    p.estado_verificacion = "en_revision_manual"  # la perdió después de vender
    db.flush()
    assert garantias.sello(db, vendida)["resumen"] == "Verificada por Clover"
    assert garantias.resumenes(db, [vendida, en_venta]) == {
        vendida.id: "Verificada por Clover",
        en_venta.id: garantias.sello(db, en_venta)["resumen"],
    }
    assert garantias.sello(db, en_venta)["resumen"] == "En revisión por Clover"
    # Si la verificación llegó después de publicar, no se afirma que la tenía al vender.
    p.verificado_en = reloj.ahora() + timedelta(days=1)
    db.flush()
    assert garantias.sello(db, vendida)["resumen"] == "En revisión por Clover"
