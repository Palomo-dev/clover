"""Las rifas realizadas y los premios entregados se cuentan igual en la ficha, el perfil y la revisión; y quien se
acaba de registrar como rifador puede crear un grupo."""

from app.modulos.rifadores import cifras
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import cabeceras, crear_rifa, crear_rifador, crear_usuario


def test_la_ficha_y_el_perfil_cuentan_las_rifas_de_verdad(cliente, db) -> None:
    rifador, token = crear_rifador(db)
    perfil = db.get(PerfilRifador, rifador.id)
    perfil.rifas_realizadas = perfil.premios_entregados = 0
    db.commit()
    en_venta = crear_rifa(db, rifador)
    crear_rifa(db, rifador, estado=EstadoRifa.SORTEADA)
    crear_rifa(db, rifador, estado=EstadoRifa.LIQUIDADA)

    assert (cifras.realizadas(db, perfil), cifras.entregados(db, perfil)) == (2, 1)
    h = cabeceras(token)
    vistas = [
        cliente.get(f"/rifas/{en_venta.codigo}").json()["rifador"],
        cliente.get("/rifador/perfil", headers=h).json(),
        cliente.get("/rifador/perfil-publico", headers=h).json(),
    ]
    assert [(v["rifas_realizadas"], v["premios_entregados"]) for v in vistas] == [(2, 1)] * 3
    assert cliente.get("/rifador/historial", headers=h).json()["total"] == 2


def test_la_ficha_dice_cuantas_personas_siguen_al_rifador(cliente, db) -> None:
    rifador, t_rifador = crear_rifador(db)
    rifa = crear_rifa(db, rifador)
    seguidores = lambda: cliente.get(f"/rifas/{rifa.codigo}").json()["rifador"]["seguidores"]  # noqa: E731
    assert seguidores() == 0
    for _ in range(2):
        _, token = crear_usuario(db)
        assert cliente.put(f"/seguimientos/{rifador.codigo}", headers=cabeceras(token)).status_code < 300
    assert seguidores() == 2
    # Lo mismo que ve él en su perfil.
    assert cliente.get("/rifador/perfil-publico", headers=cabeceras(t_rifador)).json()["seguidores"] == 2
    assert cliente.delete(f"/seguimientos/{rifador.codigo}", headers=cabeceras(token)).status_code < 300
    assert seguidores() == 1


def test_solo_se_publica_lo_que_se_puede_abrir(cliente, db) -> None:
    """La cifra y la lista dicen lo mismo: lo que el rifador hizo antes de Clover no se cuenta."""
    rifador, _ = crear_rifador(db)
    perfil = db.get(PerfilRifador, rifador.id)
    perfil.rifas_realizadas = perfil.premios_entregados = 5
    db.commit()
    crear_rifa(db, rifador, estado=EstadoRifa.SORTEADA)
    crear_rifa(db, rifador, estado=EstadoRifa.PREMIO_ENTREGADO)
    assert (cifras.realizadas(db, perfil), cifras.entregados(db, perfil)) == (2, 1)
    assert len(cliente.get(f"/rifadores/{rifador.codigo}/entregas").json()["items"]) == 1


def test_recien_registrado_puede_crear_un_grupo(cliente, db) -> None:
    _, token = crear_usuario(db, datos_completos=False)
    h = cabeceras(token)
    datos = {
        "tipo_persona": "natural",
        "nombre_completo": "Laura Restrepo",
        "numero_cedula": "1144556677",
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    assert cliente.post("/rifador/registro", headers=h, json=datos).status_code == 201
    r = cliente.post("/grupos", headers=h, json={"nombre": "Motos y rutas", "descripcion": "Paseos."})
    assert r.status_code == 201, r.text
