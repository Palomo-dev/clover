"""Integración de social_contenido con el núcleo (la agrega la integradora al integrar el módulo, 01/12/2026).

- `relaciones` y `preguntas` cumplen la interfaz de `app/core/proveedores.py` (métodos y firmas) y dejan de ser el
  sustituto.
- Los objetivos de reporte `video`, `pregunta` y `perfil` se encuentran con `proveedores.objetivo_reporte`.
- La ficha C2 y el inicio R6/R22 cuentan las preguntas reales (pedido 2).
- El trabajo `retirar_videos_sin_venta` queda registrado con los demás (pedido 8).
"""

import inspect

from app import trabajos
from app.core import proveedores
from app.modulos.social_contenido.modelos import EstadoVideo
from app.modulos.social_contenido.preguntas import PreguntasClover
from app.modulos.social_contenido.relaciones import RelacionesClover
from tests.fabricas import cabeceras, crear_rifador, crear_usuario, sesion_para
from tests.social_contenido.ayudas import rifa_en_venta, video_directo


def _firma(fn) -> list[str]:  # type: ignore[no-untyped-def]
    return [p for p in inspect.signature(fn).parameters if p != "self"]


def _metodos(protocolo: type) -> set[str]:
    return {n for n, v in vars(protocolo).items() if callable(v) and not n.startswith("_")}


def test_relaciones_y_preguntas_cumplen_la_interfaz_y_reemplazan_al_sustituto(cliente) -> None:  # type: ignore[no-untyped-def]
    for nombre, protocolo, clase in (
        ("relaciones", proveedores.Relaciones, RelacionesClover),
        ("preguntas", proveedores.Preguntas, PreguntasClover),
    ):
        impl = proveedores.obtener(nombre)
        assert isinstance(impl, clase) and not proveedores.es_sustituto(nombre), nombre
        assert impl is not proveedores._SUSTITUTOS[nombre]
        for metodo in _metodos(protocolo):
            assert _firma(getattr(impl, metodo)) == _firma(getattr(protocolo, metodo)), (nombre, metodo)


def test_objetivos_de_reporte_registrados(cliente, db) -> None:  # type: ignore[no-untyped-def]
    assert {"video", "pregunta", "perfil"} <= set(proveedores.tipos_reportables())
    rifador, _ = crear_rifador(db)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    v = video_directo(db, rifa)
    objetivo = proveedores.objetivo_reporte("video")
    assert objetivo is not None
    descrito = objetivo.describir(db, v.codigo)
    assert descrito is not None and descrito["dueno_id"] == str(rifador.id)
    assert objetivo.ocultar(db, v.codigo, "Reportes de los compradores", None) is True
    db.commit()
    db.refresh(v)
    assert v.estado == EstadoVideo.RETIRADO
    assert proveedores.objetivo_reporte("pregunta").describir(db, "PR-99999") is None  # type: ignore[union-attr]


def test_ficha_c2_e_inicio_del_rifador_cuentan_las_preguntas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    rifador, _ = crear_rifador(db)
    t_rif = sesion_para(db, rifador)
    rifa = rifa_en_venta(db, rifador, con_numeros=False)
    _, t_andres = crear_usuario(db, nombres="Andrés", apellidos="Mejía")
    assert cliente.get(f"/rifas/{rifa.codigo}").json()["preguntas"] == 0
    assert cliente.get("/rifador/inicio", headers=cabeceras(t_rif)).json()["preguntas_sin_responder"] == 0
    r = cliente.post(
        f"/rifas/{rifa.codigo}/preguntas",
        headers=cabeceras(t_andres),
        json={"texto": "¿La moto se entrega matriculada o hay que pagar la matrícula aparte?"},
    )
    assert r.status_code == 201, r.text
    assert cliente.get(f"/rifas/{rifa.codigo}").json()["preguntas"] == 1
    assert cliente.get("/rifador/inicio", headers=cabeceras(t_rif)).json()["preguntas_sin_responder"] == 1
    cliente.put(
        f"/rifador/preguntas/{r.json()['codigo']}/respuesta",
        headers=cabeceras(t_rif),
        json={"texto": "Se entrega con matrícula y SOAT del primer año pagados."},
    )
    assert cliente.get("/rifador/inicio", headers=cabeceras(t_rif)).json()["preguntas_sin_responder"] == 0
    assert cliente.get(f"/rifas/{rifa.codigo}").json()["preguntas"] == 1


def test_el_trabajo_de_retiro_queda_registrado(cliente) -> None:  # type: ignore[no-untyped-def]
    assert "social_contenido.retirar_videos_sin_venta" in trabajos._TRABAJOS
