"""Las migraciones de los combos (0022, `dinero_entrega_0003` y 0023) suben y bajan con datos.

Corre en una base propia que se crea y se borra aquí: bajar una migración en la base de las demás pruebas dejaría
conexiones abiertas con el esquema viejo.
"""

import uuid
from collections.abc import Iterator
from datetime import timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session

from alembic import command
from app.core import migraciones, reloj
from app.core.config import obtener_settings
from app.core.semilla_catalogo import sembrar_todo
from app.modulos.dinero_entrega.modelos import Entrega
from app.modulos.rifas.modelos import Rifa
from tests import fabricas as f
from tests.fabricas import APARTAMENTO, CELULAR, NEVERA


@pytest.fixture
def base() -> Iterator[tuple[str, Engine]]:
    url = make_url(obtener_settings().database_url_pruebas)
    propia = url.set(database=f"{url.database}_migracion")
    servidor = create_engine(url, isolation_level="AUTOCOMMIT")
    with servidor.connect() as con:
        con.execute(text(f'DROP DATABASE IF EXISTS "{propia.database}" WITH (FORCE)'))
        con.execute(text(f'CREATE DATABASE "{propia.database}"'))
    texto = propia.render_as_string(hide_password=False)
    motor = create_engine(propia)
    try:
        migraciones.subir(texto)
        yield texto, motor
    finally:
        motor.dispose()
        with servidor.connect() as con:
            con.execute(text(f'DROP DATABASE IF EXISTS "{propia.database}" WITH (FORCE)'))
        servidor.dispose()


def _entregas(db: Session, rifa: Rifa, estados: list[str]) -> None:
    """Una entrega por premio, sin su sorteo ni su boleto (no hacen falta para probar la migración)."""
    ids = db.execute(text("SELECT id FROM premios_rifa WHERE rifa_id = :r ORDER BY orden"), {"r": rifa.id}).scalars()
    ganador, _ = f.crear_usuario(db)
    ahora = reloj.ahora()
    db.execute(text("SET LOCAL session_replication_role = replica"))
    for orden, (premio, estado) in enumerate(zip(ids, estados, strict=True), start=1):
        db.add(
            Entrega(
                rifa_id=rifa.id,
                premio_id=premio,
                orden=orden,
                sorteo_id=uuid.uuid4(),
                boleto_id=uuid.uuid4(),
                ganador_id=ganador.id,
                rifador_id=rifa.rifador_id,
                estado=estado,
                confirmado_en=ahora,
                plazo_reclamo=ahora + timedelta(days=365),
                vence_en=ahora + timedelta(days=30),
                creada_en=ahora,
                actualizada_en=ahora,
            )
        )
    db.commit()


def test_bajar_y_subir_con_rifas_de_uno_y_de_varios_premios(base) -> None:
    url, motor = base
    with Session(motor, autoflush=False, expire_on_commit=False) as db:
        sembrar_todo(db)
        rifador, _ = f.crear_rifador(db)
        sola = f.crear_rifa(db, rifador, con_numeros=False)
        devuelta = f.crear_rifa(db, rifador, estado="devuelta")
        combo = f.crear_combo(db, rifador, [APARTAMENTO, NEVERA, CELULAR], con_numeros=False)
        _entregas(db, combo, ["cerrada", "agendada", "acta_por_revisar"])
        _entregas(db, sola, ["por_coordinar"])
        suma = combo.valor_premio

    cfg = migraciones.configuracion(url)
    command.downgrade(cfg, "0021")
    with motor.connect() as con:
        assert con.scalar(text("SELECT to_regclass('premios_rifa')")) is None
        assert con.scalar(text("SELECT valor_premio FROM rifas WHERE id = :r"), {"r": combo.id}) == suma
        # Las 3 × 3 fotos y los 3 + 2 + 2 papeles siguen en la rifa; los de vivienda, como prueba de propiedad.
        tipos = dict(
            con.execute(
                text("SELECT tipo, count(*) FROM evidencias_rifa WHERE rifa_id = :r GROUP BY tipo"), {"r": combo.id}
            ).all()
        )
        assert tipos == {"foto": 9, "propiedad": 3, "factura": 2, "serial": 2}
        portada = con.scalar(
            text("SELECT archivo_ref FROM evidencias_rifa WHERE rifa_id = :r AND tipo = 'foto' ORDER BY orden LIMIT 1"),
            {"r": combo.id},
        )
        assert portada == "f1-1.jpg"
        # Queda activa la menos avanzada: el pago al rifador no se libera antes de tiempo.
        assert con.execute(
            text("SELECT estado FROM de_entregas WHERE rifa_id = :r AND estado <> 'anulada'"), {"r": combo.id}
        ).scalars().all() == ["agendada"]
        assert (
            con.scalar(text("SELECT valor ->> 'boletos' FROM parametros WHERE clave = 'sop_regla_compra_masiva'"))
            == "30"
        )
        assert con.scalar(text("SELECT count(*) FROM parametros WHERE clave LIKE 'combo\\_%'")) == 0

    command.upgrade(cfg, "heads")
    with Session(motor) as db:
        sembrar_todo(db)
        db.commit()
        filas = {
            r.rifa_id: r
            for r in db.execute(text("SELECT rifa_id, orden, nombre, valor, estado FROM premios_rifa")).all()
        }
        assert set(filas) == {sola.id, devuelta.id, combo.id}, "cada rifa queda con un premio"
        assert (filas[sola.id].nombre, filas[sola.id].valor, filas[sola.id].estado) == (
            "Moto Yamaha MT-03 2027",
            32_000_000,
            "aprobado",
        )
        assert filas[devuelta.id].estado == "devuelto" and filas[combo.id].valor == suma
        assert db.scalar(text("SELECT bool_or(es_combo) FROM rifas")) is False
        sueltas = text("SELECT count(*) FROM evidencias_rifa WHERE premio_id IS NULL AND tipo <> 'video'")
        assert db.scalar(sueltas) == 0
        assert db.scalar(text("SELECT count(*) FROM de_entregas WHERE premio_id IS NULL AND estado <> 'anulada'")) == 0
        assert db.scalar(text("SELECT count(*) FROM parametros WHERE clave LIKE 'combo\\_%'")) == 3
        masiva = db.scalar(text("SELECT valor FROM parametros WHERE clave = 'sop_regla_compra_masiva'"))
        assert masiva["boletos"] == 100 and masiva["compras"] == 2


def test_subir_respeta_un_umbral_que_ya_cambiaron(base) -> None:
    url, motor = base
    with Session(motor) as db:
        sembrar_todo(db)
        db.commit()
    cfg = migraciones.configuracion(url)
    command.downgrade(cfg, "0021")
    propio = '{"boletos": 45, "ventana_minutos": 20}'
    with motor.begin() as con:
        con.execute(
            text("UPDATE parametros SET valor = CAST(:v AS jsonb) WHERE clave = 'sop_regla_compra_masiva'"),
            {"v": propio},
        )
    command.upgrade(cfg, "heads")
    with motor.connect() as con:
        valor = con.scalar(text("SELECT valor FROM parametros WHERE clave = 'sop_regla_compra_masiva'"))
        assert valor["boletos"] == 45 and valor["ventana_minutos"] == 20
