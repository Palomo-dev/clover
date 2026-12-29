"""Lo que faltó al recorrer las webs y el panel con clics: el alias de quien ganó, el estado real de la rifa, las cifras
del extracto, el pedido de confirmar un sorteo y los textos sueltos."""

import io
from datetime import timedelta
from typing import Any

from openpyxl import load_workbook

from app.core import reloj
from app.main import _preparar
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.internacional import textos as legales
from app.modulos.rifas import lugares
from app.modulos.social_contenido.modelos import EstadoVideo
from tests.dinero_entrega import ayudas as a
from tests.dinero_entrega import test_devoluciones as devoluciones
from tests.documentos.ayudas import EXCEL, baja, falla
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario, ir_a
from tests.regalos import ayudas as regalos
from tests.social_contenido import ayudas as videos
from tests.soporte_control.ayudas import equipo_que_entra, eventos_bitacora


def _json(cliente: Any, ruta: str, h: dict[str, str]) -> Any:
    r = cliente.get(ruta, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


# ---- Quien rifa ve el alias ------------------------------------------------------------------------------------------


def test_quien_rifa_ve_el_alias_hasta_que_se_verifica(cliente, db) -> None:
    esc = a.escenario(cliente, db, vendidos_extra=5)
    laura = db.get(Usuario, esc.laura.u.id)
    laura.alias = "laura.r"
    db.commit()
    base = f"/rifador/rifas/{esc.rifa.codigo}"
    ventas = cliente.get(f"{base}/ventas/recientes", headers=esc.rifador.h)
    assert "Laura" not in ventas.text and "laura.r" in ventas.text
    a.sortear(cliente, db, esc)
    r = cliente.get(f"{base}/sorteo", headers=esc.rifador.h)
    assert "Laura" not in r.text
    s = r.json()
    assert s["ganador"]["nombre_publico"] == s["ganador_entrega"]["nombre_publico"] == "laura.r"
    assert s["resultado"]["ganador_nombre_publico"] == "laura.r" and s["ganador_entrega"]["nombre_completo"] is None
    entrega = cliente.get(f"{base}/entrega", headers=esc.rifador.h)
    assert entrega.status_code == 200 and "Laura" not in entrega.text

    assert a.verificar(cliente, esc, a.boleto_ganador(cliente, esc)).status_code == 200
    s = _json(cliente, f"{base}/sorteo", esc.rifador.h)
    assert s["ganador_entrega"]["nombre_completo"] == "Laura Restrepo"
    assert s["ganador"]["nombre_publico"] == "Laura R."


def test_las_ventas_traen_el_estado_real(cliente, db) -> None:
    esc = a.escenario(cliente, db, vendidos_extra=5)
    ruta = f"/rifador/rifas/{esc.rifa.codigo}/ventas"
    assert _json(cliente, ruta, esc.rifador.h)["estado"] == "en_venta"
    a.sortear(cliente, db, esc)
    v = _json(cliente, ruta, esc.rifador.h)
    assert (v["estado"], v["estado_visible"]) == ("sorteada", "Sorteada")


def test_ganador_no_vendido_no_dice_ventas_cerradas(cliente, db) -> None:
    esc = a.escenario(cliente, db, vendidos_extra=5)
    devoluciones._regla(db, esc.rifa.id, "decide_panel")
    a.sortear(cliente, db, esc, numero="5888")
    v = _json(cliente, f"/rifador/rifas/{esc.rifa.codigo}/ventas", esc.rifador.h)
    assert (v["estado"], v["estado_visible"]) == ("ganador_no_vendido", "Ganador no vendido")


# ---- Extracto --------------------------------------------------------------------------------------------------------


def test_el_extracto_dice_lo_mismo_en_la_api_y_en_excel(cliente, db) -> None:
    esc = a.escenario(cliente, db, vendidos_extra=9)  # 10 boletos de $ 80.000
    datos = _json(cliente, "/rifador/extracto", esc.rifador.h)
    cifras = {x["texto"]: x["valor"] for x in datos["resumen"]}
    assert cifras["Vendido"] == cifras["Ventas guardadas"] == 800_000 and cifras["Te transferimos"] == 0
    neto = cifras["Te queda después de comisión y pasarela"]
    assert 0 < neto < 800_000
    assert [(x["codigo"], x["guardadas"], x["te_queda"]) for x in datos["por_rifa"]] == [
        (esc.rifa.codigo, 800_000, neto)
    ]
    libro = load_workbook(io.BytesIO(baja(cliente, "/rifador/extracto.xlsx", esc.rifador.h, EXCEL)))
    celdas = [c for hoja in libro for fila in hoja.iter_rows(values_only=True) for c in fila if c is not None]
    for x in datos["resumen"]:
        assert x["texto"] in celdas and x["valor_texto"] in celdas, x["texto"]
    assert "Guardado en Clover" not in celdas


def test_extracto_sin_movimientos_y_permisos(cliente, db) -> None:
    _, token = crear_rifador(db)
    vacio = _json(cliente, "/rifador/extracto", cabeceras(token))
    assert vacio["movimientos"] == [] and {x["valor"] for x in vacio["resumen"]} == {0}
    falla(cliente, "/rifador/extracto?desde=2026-12-10&hasta=2026-12-01", 422, "RANGO_INVALIDO", cabeceras(token))
    _, laura = crear_usuario(db)
    falla(cliente, "/rifador/extracto", 403, "SIN_PERMISO", cabeceras(laura))


# ---- Pedir que confirmen un sorteo ----------------------------------------------------------------------------------


def _capturado(cliente, db, fuentes: int = 2) -> tuple[a.Escenario, str]:
    esc = a.escenario(cliente, db, vendidos_extra=3)
    ir_a(esc.rifa.cierre_ventas_en)
    r = cliente.post(f"/admin/rifas/{esc.rifa.codigo}/cierre-ventas", headers=esc.eq.julian.h)
    ir_a(esc.rifa.fecha_sorteo + timedelta(minutes=41))
    ruta = f"/admin/sorteos/{r.json()['sorteo_id']}"
    for fuente, quien in ((1, esc.eq.julian), (2, esc.eq.valentina))[:fuentes]:
        _capturar(cliente, ruta, fuente, quien)
    return esc, ruta


def _capturar(cliente, ruta: str, fuente: int, quien: a.Persona) -> None:
    cuerpo = {
        "fuente": fuente,
        "nombre_fuente": f"Fuente {fuente}",
        "numero_premio_mayor": "5427",
        "serie": "117",
        "evidencia_ref": f"evidencia-{fuente}.png",
    }
    assert cliente.post(f"{ruta}/capturas", headers=quien.h, json=cuerpo).status_code == 200


def test_pedirle_a_alguien_que_confirme_el_sorteo(cliente, db) -> None:
    esc, ruta = _capturado(cliente, db, fuentes=1)
    paula, _ = equipo_que_entra(db, Rol.SUPERADMINISTRADOR, "Paula", "Rincón")
    pedidos = f"{ruta}/pedidos-confirmacion"

    def pedir(quien, responsable, **k):
        return cliente.post(pedidos, headers=quien.h, json={"responsable": str(responsable), **k})

    r = pedir(esc.eq.julian, paula.id)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "SORTEO_SIN_COMPARAR"
    _capturar(cliente, ruta, 2, esc.eq.valentina)
    # Quien capturó no puede confirmar, aunque se lo pidan.
    for u in (esc.eq.julian.u, esc.eq.valentina.u):
        u.contrasena_huella = "huella-de-prueba"
    db.commit()
    r = pedir(esc.eq.julian, esc.eq.valentina.u.id)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "NO_PUEDE_CONFIRMAR"
    for quien in (esc.eq.camila, esc.eq.fiscal, esc.rifador, esc.laura):
        assert pedir(quien, paula.id).status_code == 403

    r = pedir(esc.eq.julian, paula.id, nota="Hoy, por favor")
    assert r.status_code == 200, r.text
    d = r.json()
    assert "Paula" in d["mensaje"] and "correo" in d["mensaje"]
    assert str(d["pedido_confirmacion"]["responsable"]["id"]) == str(paula.id)
    assert str(paula.id) in {str(p["id"]) for p in d["pueden_confirmar"]}
    assert [e.datos["nota"] for e in eventos_bitacora(db, "sorteo.confirmacion_pedida")] == ["Hoy, por favor"]
    r = pedir(esc.eq.julian, paula.id)
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "CONFIRMACION_YA_PEDIDA"
    # Pedirlo no confirma nada, y otra persona con permiso puede hacerlo antes.
    assert cliente.post(f"{ruta}/confirmacion", headers=esc.eq.daniel.h).status_code == 200


# ---- Regalos, mensajes, textos y lugares ---------------------------------------------------------------------------


def test_el_nombre_que_puso_clover_sigue_la_fecha(cliente, db) -> None:
    esc = regalos.escenario(db)
    propio = regalos.bien(regalos.programar(cliente, esc), 201)
    solo = regalos.bien(regalos.programar(cliente, esc, nombre=None), 201)
    assert solo["programado_en"]
    nueva = reloj.ahora() + timedelta(days=5)
    for ronda, nombre in ((propio, "Regalo del viernes"), (solo, f"Regalo del {nueva:%d/%m}")):
        r = cliente.put(f"/rifador/regalos/{ronda['codigo']}/fecha", headers=esc.rifador.h, json={
            "elegir_en": nueva.isoformat()})  # fmt: skip
        assert regalos.bien(r)["nombre"] == nombre


def test_quien_solo_rifa_no_acepta_los_terminos_de_compradores(cliente, db) -> None:
    rifador, _ = crear_rifador(db)
    laura, _ = crear_usuario(db)

    def faltan(u: Usuario) -> set[str]:
        return {t.clave for t in legales.pendientes(db, u, "es")}

    assert "terminos" in faltan(laura) and "terminos-rifadores" not in faltan(laura)
    assert "terminos-rifadores" in faltan(rifador) and "politica-datos" in faltan(rifador)
    assert ("terminos" in faltan(rifador)) is rifador.tiene_rol(Rol.COMPRADOR)


def test_el_lugar_no_deja_dos_puntos_seguidos(cliente, db) -> None:
    assert lugares.en_frase("Bogotá, D. C.") == "Bogotá, D. C" and lugares.en_frase("Cali") == "Cali"
    rifador, _ = crear_rifador(db)
    rifa = crear_rifa(db, rifador, lugar=("municipio", ["11001"]))
    r = cliente.get(f"/rifas/{rifa.codigo}")
    assert r.status_code == 200 and "D. C.." not in r.text and "D. C." in r.text


def test_preparar_deja_armadas_las_rutas(app) -> None:
    _preparar(app)  # y se puede repetir
    _preparar(app)


# ---- Panel -----------------------------------------------------------------------------------------------------------


def test_un_video_retirado_dice_cuando_y_por_que(cliente, db) -> None:
    _, _, rifa = videos.escenario(db)
    v = videos.video_directo(db, rifa)
    _, t = videos.moderador(db)
    motivo = {"motivo_codigo": "reportes_compradores", "motivo_detalle": "Tres reportes por promesas de ganar."}
    assert cliente.post(f"/admin/videos/{v.codigo}/retiro", headers=cabeceras(t), json=motivo).status_code == 200
    d = _json(cliente, f"/admin/videos/{v.codigo}", cabeceras(t))
    assert d["estado"] == EstadoVideo.RETIRADO and d["decision"]["tipo"] == "retirado"
    assert d["retiro"]["en"] and d["retiro"]["por"] and d["publicacion"]["en"]


def test_el_chequeo_del_video_dice_sello_o_autorizacion(cliente, db) -> None:
    for nivel, clave, titulo in (
        ("verificada", "sello", "El sello coincide"),
        ("cinco_garantias", "autorizacion", "La autorización coincide"),
    ):
        _, token, rifa = videos.escenario(db, nivel=nivel)
        v = videos.enviar_video(cliente, token, rifa)
        _, t = videos.moderador(db)
        d = _json(cliente, f"/admin/videos/{v['codigo']}", cabeceras(t))
        titulos = {c["clave"]: c["titulo"] for c in d["chequeos"]}
        assert titulos[clave] == titulo
        assert not {"sello", "autorizacion"} - {clave} & set(titulos)
