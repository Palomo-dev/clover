"""Ejemplo de desarrollo: un regalo de cada caso, con el mismo recorrido que hace la API. Idempotente y aditiva.

RG-00142-1  cumplido por dos personas          RG-00142-3  en dinero, para dentro de dos días
RG-00142-2  una persona en cada paso:          RG-00142-4  cancelado por el rifador
            sin datos (Laura), por entregar,   RG-00184-1  no dejó sus datos: pasó a un suplente
            por confirmar, recibido, prueba    RG-00185-1  atrasado: Celulares del Eje queda frenado
            que no coincide y no le llegó
"""

from contextlib import AbstractContextManager
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.regalos import entrega, servicio
from app.modulos.regalos.lector import Lectura, de_ejemplo, simulado
from app.modulos.regalos.modelos import Ganador, Ronda
from app.modulos.rifas.modelos import EstadoRifa, Rifa

BONO = {"tipo": "bono", "acepta": True, "foto_ref": None, "vence_bono": None, "clave_cliente": None}


def _hace(**tiempo: float) -> AbstractContextManager[None]:
    from app.modulos.respaldo.semilla import hace

    return hace(**tiempo)


def _programar(db: Session, rifa: Rifa, **datos: Any) -> Ronda:
    rifador = db.get(Usuario, rifa.rifador_id)
    assert rifador is not None
    completo = {**BONO, "nombre": None, "ahora_mismo": False, "elegir_en": None, **datos}
    return servicio.programar(db, rifador, rifa.codigo, completo)


def _elegido(db: Session, rifa: Rifa, dias: int, **datos: Any) -> tuple[Ronda, list[Ganador]]:
    with _hace(days=dias, minutes=5):
        r = _programar(db, rifa, ahora_mismo=True, **datos)
    with _hace(days=dias):
        servicio.trabajo_elegir(db)
    db.refresh(r)
    return r, list(db.scalars(select(Ganador).where(Ganador.ronda_id == r.id).order_by(Ganador.orden)))


def _datos(db: Session, r: Ronda, g: Ganador) -> Usuario:
    persona = db.get(Usuario, g.usuario_id)
    assert persona is not None
    entrega.dejar_datos(db, persona, r.codigo, {"autoriza": True, "correo": persona.correo or "correo@ejemplo.com"})
    return persona


def _prueba(db: Session, r: Ronda, g: Ganador, ref: str, lectura: Lectura | None = None) -> None:
    rifador = db.get(Usuario, r.rifador_id)
    assert rifador is not None
    if lectura is not None:
        simulado.fijar(ref, lectura)
    try:
        with de_ejemplo():
            entrega.subir_prueba(db, rifador, r.codigo, g.id, ref, False)
    finally:
        if lectura is not None:
            simulado.fijar(ref, None)


def ensayo(db: Session) -> list[str]:
    if db.scalar(select(Ronda.id).limit(1)) is not None:
        return ["Los regalos de ejemplo ya existen."]
    rifas = {
        x.codigo: x
        for x in db.scalars(
            select(Rifa).where(
                Rifa.codigo.in_(["RF-00142", "RF-00184", "RF-00185"]), Rifa.estado == EstadoRifa.EN_VENTA
            )
        )
    }
    if len(rifas) < 3:
        return ["Falta la semilla del núcleo: no se sembraron regalos."]
    moto, lavadora, audifonos = rifas["RF-00142"], rifas["RF-00184"], rifas["RF-00185"]
    motos = db.get(Usuario, moto.rifador_id)
    assert motos is not None

    # Atrasado: dejó sus datos y nunca le llegó. Los plazos pasan solos, día por día.
    r, ganan = _elegido(db, audifonos, 9, nombre="Recarga", descripcion="Tienda de ejemplo", valor=50_000, cantidad=1)
    with _hace(days=9):
        _datos(db, r, ganan[0])
    # Nadie dejó datos en 7 días: pasa a quien sigue en la lista.
    producto = {"tipo": "producto", "nombre": "Plancha", "descripcion": "Plancha de vapor", "valor": 120_000}
    _elegido(db, lavadora, 8, cantidad=1, **producto)
    for dia in (5, 4, 3, 2, 1, 0):
        with _hace(days=dia):
            entrega.vigilar(db)

    r, ganan = _elegido(
        db, moto, 20, nombre="Bono de bienvenida", descripcion="Motos del Valle", valor=100_000, cantidad=2
    )
    for i, g in enumerate(ganan):
        with _hace(days=19):
            persona = _datos(db, r, g)
        with _hace(days=18):
            _prueba(db, r, g, f"bono-bienvenida-{i}.jpg")
        with _hace(days=17):
            entrega.confirmar(db, persona, r.codigo, "Me llegó rapidísimo. Gracias.", True)

    cuantos = len(servicio.compradores(db, moto, reloj.ahora())[0])
    r, ganan = _elegido(
        db, moto, 3, nombre="Regalo del viernes", descripcion="Motos del Valle", valor=100_000, cantidad=min(cuantos, 6)
    )
    ganan.sort(key=lambda g: g.alias != "laura.r")  # Laura es quien todavía no deja sus datos
    with _hace(days=1):
        personas = [_datos(db, r, g) for g in ganan[1:]]
        for i, g in enumerate(ganan[2:]):
            corta = Lectura(9_400, 10_000, reloj.ahora()) if i == 2 else None
            _prueba(db, r, g, f"bono-viernes-{i}.jpg", corta)
    if len(ganan) >= 4:
        entrega.confirmar(db, personas[2], r.codigo, None, False)
    if len(ganan) >= 6:
        quinta, ganador = personas[4], ganan[5]
        with _hace(hours=20):
            entrega.no_llego(db, quinta, r.codigo, "no_veo", "Reviso el correo y no aparece.", None)
            entrega.responder(db, motos, r.codigo, ganador.id, "Lo envié al correo que dejaste. Te mando la prueba.")
            _prueba(db, r, ganador, "bono-viernes-reenvio.jpg")
        entrega.no_llego(db, quinta, r.codigo, "no_veo", "Sigue sin llegar.", None)

    _programar(
        db,
        moto,
        tipo="dinero",
        nombre="Regalo de enero",
        descripcion=None,
        valor=150_000,
        cantidad=3,
        elegir_en=reloj.ahora() + timedelta(days=2),
    )
    cancelado = _programar(
        db,
        moto,
        nombre="Regalo repetido",
        descripcion="Motos del Valle",
        valor=100_000,
        cantidad=1,
        elegir_en=reloj.ahora() + timedelta(days=3),
    )
    servicio.cancelar_propia(db, motos, cancelado.codigo)
    return [
        "Regalos de ejemplo: 4 en RF-00142 (cumplido, uno con cada paso, programado y cancelado), 1 en RF-00184 con "
        "suplente y 1 atrasado en RF-00185, que frena a Celulares del Eje S.A.S.",
    ]
