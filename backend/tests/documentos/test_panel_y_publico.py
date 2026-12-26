"""Lo del panel (con bitácora) y lo que cualquiera puede bajar."""

import pytest
from sqlalchemy import select

from app.core import modulos
from app.modulos.aprobaciones.modelos import Aprobacion
from tests.dinero_entrega import ayudas as dinero
from tests.documentos.ayudas import (
    EXCEL,
    baja,
    con_transparencia,
    falla,
    leer,
    lista,
    todo_lo_disponible,
)
from tests.fabricas import cabeceras, crear_admin, crear_fiscalizador, crear_rifa, crear_rifador
from tests.soporte_control.ayudas import equipo, eventos_bitacora


def test_reporte_previo_para_la_autoridad(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    base = f"/admin/rifas/{esc.rifa.codigo}/reporte-previo-autoridad"
    falla(cliente, f"{base}.pdf", 404, "VENTAS_SIN_CERRAR", esc.eq.andrea.h)
    dinero.sortear(cliente, db, esc)
    leer(textos)
    baja(cliente, f"{base}.pdf", esc.eq.andrea.h)
    t = leer(textos)
    assert "Laura Restrepo" in t and "•••• 4821" in t and "1000004821" not in t and "confidencial" in t
    baja(cliente, f"{base}.xlsx", esc.eq.fiscal.h, EXCEL)
    hechos = eventos_bitacora(db, "documento.descargado")
    assert [(e.entidad_id, e.datos) for e in hechos] == [
        (esc.rifa.codigo, {"documento": "reporte_previo_autoridad", "formato": "pdf"}),
        (esc.rifa.codigo, {"documento": "reporte_previo_autoridad", "formato": "xlsx"}),
    ]
    # Finanzas no ve los sorteos; quien rifa y quien compra, menos.
    for h in (esc.eq.camila.h, esc.rifador.h, esc.laura.h):
        assert cliente.get(f"{base}.pdf", headers=h).status_code == 403
    assert cliente.get(f"{base}.pdf").status_code == 401
    assert len(eventos_bitacora(db, "documento.descargado")) == 2


def test_solicitud_y_derechos(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=10)
    base = f"/admin/rifas/{esc.rifa.codigo}"
    docs = lista(cliente, f"{base}/documentos", esc.eq.daniel.h)
    entrega = {"acta_entrega", "declaracion"}
    assert set(docs) == {"solicitud_autorizacion", "derechos", "reporte_previo_autoridad", "partidas"} | entrega
    assert not docs["acta_entrega"]["disponible"] and docs["partidas"]["disponible"]
    todo_lo_disponible(cliente, docs, esc.eq.daniel.h)
    assert set(lista(cliente, f"{base}/documentos", esc.eq.camila.h)) == {"derechos", "partidas"} | entrega

    leer(textos)
    baja(cliente, f"{base}/solicitud-autorizacion.pdf", esc.eq.andrea.h)
    t = leer(textos)
    assert "Factura de compra" in t and "Reglamento" in t and "mínimo 40 %" in t and "$ 11.200.000" in t
    baja(cliente, f"{base}/derechos.pdf", esc.eq.camila.h)
    t = leer(textos)
    assert "$ 11.200.000" in t and "Pendiente de giro" in t and "Ajuste al cierre" not in t
    falla(cliente, f"{base}/solicitud-autorizacion.pdf", 403, "SIN_PERMISO", esc.rifador.h)

    dinero.sortear(cliente, db, esc)
    dinero.liquidar(cliente, esc)
    leer(textos)
    baja(cliente, f"{base}/derechos.pdf", esc.eq.camila.h)
    t = leer(textos)
    assert "Ajuste al cierre" in t and "$ 11.076.800" in t  # 14 % de 1.000 boletos menos 14 % de 11
    assert {e.datos["documento"] for e in eventos_bitacora(db, "documento.descargado")} >= {
        "solicitud_autorizacion",
        "derechos",
    }


def test_la_verificada_no_tiene_tramite(cliente, db):
    u, _ = crear_rifador(db)
    rifa = crear_rifa(db, u, nivel="verificada")
    _, admin = crear_admin(db)
    _, fiscal = crear_fiscalizador(db)
    base = f"/admin/rifas/{rifa.codigo}"
    assert set(lista(cliente, f"{base}/documentos", cabeceras(admin))) == {
        "reporte_previo_autoridad",
        "acta_entrega",
        "declaracion",
        "partidas",
    }
    falla(cliente, f"{base}/solicitud-autorizacion.pdf", 404, "RIFA_SIN_TRAMITE", cabeceras(admin))
    falla(cliente, f"{base}/derechos.pdf", 404, "RIFA_SIN_TRAMITE", cabeceras(admin))
    # La autoridad ve rifas radicadas: esta para ella no existe.
    falla(cliente, f"{base}/documentos", 404, "RIFA_NO_ENCONTRADA", cabeceras(fiscal))


def test_acta_de_una_decision_de_dos_personas(cliente, db, textos):
    esc = dinero.escenario(cliente, db, vendidos_extra=400)
    dinero.sortear(cliente, db, esc)
    dinero.hasta_acta(cliente, db, esc)
    dinero.cerrar_entrega(cliente, esc)
    dinero.liquidar(cliente, esc)
    base = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    cliente.post(f"{base}/solicitud", headers=esc.eq.andrea.h)
    aprueba = {
        "revisado": True,
        "motivo_codigo": "entrega_cerrada_conciliado",
        "motivo_detalle": "Todo revisado sin hallazgos",
    }
    r = cliente.post(f"{base}/aprobacion", headers=esc.eq.camila.h, json=aprueba)
    assert r.status_code == 200, r.text
    codigo = r.json()["doble"]["aprobacion"]
    ruta = f"/admin/aprobaciones/{codigo}/acta.pdf"
    falla(cliente, ruta, 409, "DECISION_SIN_APROBAR", esc.eq.camila.h)
    falla(cliente, "/admin/aprobaciones/DA-999999/acta.pdf", 404, "APROBACION_NO_ENCONTRADA", esc.eq.camila.h)
    r = cliente.post(f"/admin/aprobaciones/{codigo}/aprobacion", headers=esc.eq.daniel.h, json={"nota": "De acuerdo"})
    assert r.status_code == 200, r.text
    leer(textos)
    baja(cliente, ruta, esc.eq.camila.h)
    t = leer(textos)
    assert codigo in t and "Camila Ríos" in t and "Daniel Cárdenas" in t and "Todo revisado sin hallazgos" in t
    assert cliente.get(ruta, headers=esc.laura.h).status_code == 403
    assert db.scalar(select(Aprobacion.estado).where(Aprobacion.codigo == codigo)) == "aprobada"


def test_documentos_publicos(cliente, db, textos):
    u, _ = crear_rifador(db)
    rifa = crear_rifa(db, u)
    docs = lista(cliente, f"/rifas/{rifa.codigo}/documentos")
    assert docs["reglamento"]["disponible"] and not docs["acta_resultado"]["disponible"]
    assert ("lista_vendidos" in docs) == con_transparencia()
    todo_lo_disponible(cliente, docs)
    falla(cliente, f"/rifas/{rifa.codigo}/acta-resultado.pdf", 404, "RESULTADO_SIN_CONFIRMAR")
    borrador = crear_rifa(db, u, estado="en_revision", nombre="Otra moto")
    for ruta in ("documentos", "reglamento.pdf", "acta-resultado.pdf"):
        falla(cliente, f"/rifas/{borrador.codigo}/{ruta}", 404, "RIFA_NO_ENCONTRADA")


@pytest.mark.parametrize("cual", ["terminos", "terminos-rifadores", "politica-datos"])
def test_textos_legales(cliente, cual):
    baja(cliente, f"/legales/{cual}.pdf")
    assert cliente.get("/legales/otra-cosa.pdf").status_code == 422


def test_quien_rifa_a_su_nombre(cliente, db, textos):
    """Quien rifa a su nombre: su documento sale terminado en…; completo solo ante la autoridad."""
    from app.modulos.rifadores.modelos import PerfilRifador, TipoPersona

    u, _ = crear_rifador(db, "Andrés Gómez")
    perfil = db.get(PerfilRifador, u.id)
    perfil.tipo_persona, perfil.nit, perfil.representante_nombre = TipoPersona.NATURAL, None, None
    perfil.documento_numero = "1000007766"
    db.commit()
    rifa = crear_rifa(db, u)
    leer(textos)
    baja(cliente, f"/rifas/{rifa.codigo}/reglamento.pdf")
    t = leer(textos)
    assert "•••• 7766" in t and "1000007766" not in t
    _, op = equipo(db, "operaciones")
    baja(cliente, f"/admin/rifas/{rifa.codigo}/solicitud-autorizacion.pdf", op)
    assert "1000007766" in leer(textos)


def test_el_modulo_esta_integrado(cliente):
    assert "documentos" in modulos.nombres_activos()
    rutas = cliente.get("/openapi.json").json()["paths"]
    assert "/pagos/{referencia}/comprobante.pdf" in rutas
    assert ("/rifas/{codigo}/prueba-sorteo.{formato}" in rutas) == con_transparencia()
    contenido = rutas["/pagos/{referencia}/comprobante.pdf"]["get"]["responses"]["200"]["content"]
    assert list(contenido) == ["application/pdf"]
