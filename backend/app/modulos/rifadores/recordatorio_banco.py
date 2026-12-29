"""R5 · «Lo hago después»: el enlace para registrar la cuenta y subir el certificado bancario, y su recordatorio.

    pedir(db, usuario) -> dict                 # manda el enlace ya y agenda el siguiente recordatorio
    trabajo_recordar(db) -> int                # los que ya tocan

El enlace lleva a «Cuenta bancaria» y pide ingresar: no es una llave. Se recuerda cada `banco_recordatorio_dias` hasta
`banco_recordatorio_maximo` veces, o hasta que registre la cuenta (`servicio.guardar_cuenta` lo apaga).
"""

from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto
from app.core.proveedores import obtener as obtener_interfaz
from app.modulos.acceso.confirmaciones import tapar
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador

ENTRE_PEDIDOS = timedelta(hours=1)  # tocar el botón varias veces no manda varios correos


def _dias(db: Session) -> timedelta:
    return timedelta(days=int(catalogo.parametro(db, "banco_recordatorio_dias", 3)))


def _avisar(db: Session, perfil: PerfilRifador) -> None:
    obtener_interfaz("avisos").avisar(
        db,
        perfil.usuario_id,
        "cuenta",
        "Falta tu cuenta bancaria",
        "Ten a mano el certificado de tu banco y regístrala. La necesitas para recibir los pagos de tus rifas.",
        app="rifadores",
        enlace=("mi_banco", {}),
        asunto="Registra tu cuenta bancaria en Clover",
    )


def _tiene_cuenta(db: Session, perfil: PerfilRifador) -> bool:
    return (
        db.scalar(
            select(CuentaBancaria.id).where(
                CuentaBancaria.rifador_id == perfil.usuario_id, CuentaBancaria.activa.is_(True)
            )
        )
        is not None
    )


def pedir(db: Session, usuario: Usuario) -> dict[str, Any]:
    from app.modulos.rifadores.servicio import perfil_de

    perfil = perfil_de(db, usuario.id, bloquear=True)
    if _tiene_cuenta(db, perfil):
        raise Conflicto("CUENTA_YA_REGISTRADA", "Ya registraste tu cuenta bancaria.")
    ahora, dias = reloj.ahora(), _dias(db)
    recien = perfil.banco_recordar_en is not None and perfil.banco_recordar_en - dias > ahora - ENTRE_PEDIDOS
    if not recien:
        _avisar(db, perfil)
        perfil.banco_recordar_en, perfil.banco_recordatorios = ahora + dias, 0
        auditoria.registrar(db, "rifador.recordatorio_banco_pedido", "rifador", usuario.id, usuario, {})
    db.commit()
    return {
        "enviado_a": tapar(usuario.correo) if usuario.correo else None,
        "proximo_en": reloj.en_zona(perfil.banco_recordar_en),
        "texto": "Te enviamos el enlace para registrarla cuando tengas el certificado."
        if usuario.correo
        else "Te lo recordamos en Clover.",
    }


def trabajo_recordar(db: Session) -> int:
    hechos = 0
    maximo = int(catalogo.parametro(db, "banco_recordatorio_maximo", 3))
    while True:
        perfil = db.scalar(
            select(PerfilRifador)
            .where(PerfilRifador.banco_recordar_en <= reloj.ahora())
            .order_by(PerfilRifador.banco_recordar_en)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if perfil is None:
            return hechos
        if _tiene_cuenta(db, perfil):
            perfil.banco_recordar_en = None
        else:
            _avisar(db, perfil)
            perfil.banco_recordatorios += 1
            seguir = perfil.banco_recordatorios < maximo
            perfil.banco_recordar_en = reloj.ahora() + _dias(db) if seguir else None
            hechos += 1
        db.commit()
