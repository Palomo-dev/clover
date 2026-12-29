"""Los casos que llegaron antes de encender el semáforo también tienen color, y se ve en las listas."""

from typing import Any

import pytest
from sqlalchemy import delete, func, select

from app.core import reloj
from app.modulos.revision_automatica import motor
from app.modulos.revision_automatica.modelos import Accion, Area, Color, Revision
from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador, VerificacionIdentidad
from app.modulos.social_contenido.modelos import EstadoVideo
from tests.fabricas import cabeceras, crear_admin, crear_rifador
from tests.revision_automatica.test_revision import bien, poner, ultima
from tests.social_contenido.ayudas import escenario, moderador, rifa_en_venta, video_directo


def _verificacion(db: Any, estado: str = EstadoVerificacion.EN_REVISION_MANUAL) -> VerificacionIdentidad:
    rifador, _ = crear_rifador(db)
    db.get(PerfilRifador, rifador.id).estado_verificacion = estado
    v = VerificacionIdentidad(
        rifador_id=rifador.id,
        proveedor="propio",
        referencia_proveedor="VIEJA",
        biometria_autorizada=True,
        resultado="revision_manual",
        estado=estado,
        enviada_en=reloj.ahora(),
    )
    db.add(v)
    db.commit()
    return v


def _cuantas(db: Any) -> int:
    return db.scalar(select(func.count()).select_from(Revision)) or 0


def test_una_identidad_vieja_recibe_su_color_y_nunca_pasa_sola(cliente, db) -> None:
    v = _verificacion(db)
    decidida = _verificacion(db, EstadoVerificacion.APROBADA)
    assert motor.poner_al_dia(db) == 1
    r = ultima(db, Area.IDENTIDAD, v.id)
    assert (r.color, r.accion) == (Color.AMARILLO, Accion.A_UNA_PERSONA)
    por_clave = {c["clave"]: c["detalle"] for c in r.condiciones}
    assert por_clave["rostro"] == "No quedó guardado cuando la envió: compara las fotos."
    assert motor.ultima(db, Area.IDENTIDAD, str(decidida.id)) is None
    assert motor.poner_al_dia(db) == 0  # una sola vez
    _, t = crear_admin(db)
    [fila] = cliente.get("/admin/verificaciones", headers=cabeceras(t)).json()["items"]
    assert fila["revision_automatica"]["color"] == "amarillo"


def test_los_videos_viejos_tambien_y_el_publicado_sigue_publicado(cliente, db) -> None:
    rifador, _, _ = escenario(db)
    esperando = video_directo(db, rifa_en_venta(db, rifador), EstadoVideo.EN_REVISION)
    publicado = video_directo(db, rifa_en_venta(db, rifador))
    retirado = video_directo(db, rifa_en_venta(db, rifador), EstadoVideo.RETIRADO)
    poner(db, rev_videos_modo="observacion")
    assert motor.poner_al_dia(db) == 2
    motor.procesar(db)
    assert ultima(db, Area.VIDEOS, esperando.id).color is not None
    r = ultima(db, Area.VIDEOS, publicado.id)
    assert r.color is not None and r.accion == Accion.SOLO_ANOTADA
    db.refresh(publicado)
    assert publicado.estado == EstadoVideo.PUBLICADO
    assert motor.ultima(db, Area.VIDEOS, str(retirado.id)) is None
    assert motor.poner_al_dia(db) == 0
    _, t = moderador(db)
    filas = bien(cliente.get("/admin/videos?pestana=todos", headers=cabeceras(t)))["items"]
    colores = {f["codigo"]: f["revision_automatica"] and f["revision_automatica"]["color"] for f in filas}
    assert colores[publicado.codigo] == r.color and colores[retirado.codigo] is None


def test_un_video_descartado_por_haberse_publicado_antes_se_vuelve_a_mirar(db) -> None:
    rifador, _, _ = escenario(db)
    video = video_directo(db, rifa_en_venta(db, rifador))
    motor.encolar(db, Area.VIDEOS, str(video.id), video.codigo, None, rifador.id)
    db.commit()
    motor.procesar(db)
    assert db.scalar(select(Revision.accion)) == Accion.DESCARTADA
    assert motor.poner_al_dia(db) == 1
    motor.procesar(db)
    assert ultima(db, Area.VIDEOS, video.id).color is not None and motor.poner_al_dia(db) == 0


@pytest.mark.parametrize("area", ["identidad", "videos"])
def test_con_el_area_apagada_no_se_llena_nada(db, area) -> None:
    rifador, _, _ = escenario(db)
    video_directo(db, rifa_en_venta(db, rifador), EstadoVideo.EN_REVISION)
    _verificacion(db)
    poner(db, **{f"rev_{area}_modo": "apagada"})
    motor.poner_al_dia(db)
    assert db.scalar(select(func.count()).select_from(Revision).where(Revision.area == area)) == 0
    assert _cuantas(db) == 1


def test_las_listas_piden_los_colores_de_una_vez(db) -> None:
    from app.core import proveedores

    uno, dos = _verificacion(db), _verificacion(db)
    motor.poner_al_dia(db)
    db.execute(delete(Revision).where(Revision.objeto_id == str(dos.id)))
    db.commit()
    varios = proveedores.obtener("revision_automatica").de_varios(db, "identidad", [str(uno.id), str(dos.id)])
    assert set(varios) == {str(uno.id)} and varios[str(uno.id)]["color"] == "amarillo"
