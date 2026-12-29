r"""Hace ganar a una cuenta para ensayar el reclamo completo (cédula, rostro, coordinación y entrega).

    .venv\Scripts\python -m scripts.ensayar_ganador --correo persona@ejemplo.com [--rifa RF-00185]

Toma una rifa en venta en la que la cuenta ya tenga boletos, adelanta su sorteo a hoy y lo juega con los pasos de
verdad: cierre de ventas, resultado capturado por dos personas distintas y confirmado por una tercera. No existe en
producción.
"""

import argparse
import sys
from datetime import timedelta

from sqlalchemy import func, select

from app import modelos  # noqa: F401
from app.core import reloj
from app.core.config import Entorno, obtener_settings
from app.core.db import nueva_sesion
from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.boletos.modelos import Boleto
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, Rifa, TipoSorteo
from app.modulos.sorteos import servicio


class NoSePuede(Exception):
    pass


def ganar(db, correo: str, codigo: str | None = None) -> dict[str, str]:
    if obtener_settings().entorno == Entorno.PRODUCCION:
        raise NoSePuede("Esto no existe en producción.")
    persona = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == correo.strip().lower()))
    if persona is None:
        raise NoSePuede(f"No hay ninguna cuenta con {correo}.")
    consulta = (
        select(Rifa, func.min(Boleto.numero))
        .join(Boleto, Boleto.rifa_id == Rifa.id)
        .where(
            Boleto.titular_id == persona.id, Rifa.estado == EstadoRifa.EN_VENTA, Rifa.tipo_sorteo == TipoSorteo.LOTERIA
        )
        .group_by(Rifa.id)
        .order_by(Rifa.es_combo, Rifa.fecha_sorteo)
    )
    if codigo:
        consulta = consulta.where(Rifa.codigo == codigo)
    fila = db.execute(consulta).first()
    if fila is None:
        raise NoSePuede(f"{correo} no tiene boletos en una rifa en venta. Compra uno en la app y vuelve a intentar.")
    rifa, numero = fila
    # Quien aprobó la rifa no puede jugarla.
    equipo = list(
        db.scalars(
            select(Usuario)
            .join(UsuarioRol, UsuarioRol.usuario_id == Usuario.id)
            .where(
                UsuarioRol.rol.in_((Rol.SUPERADMINISTRADOR, Rol.ADMINISTRADOR, Rol.OPERACIONES)),
                Usuario.activo,
                Usuario.id.not_in(ciclo.quien_aprobo(db, rifa.id)),
            )
            .distinct()
        )
    )
    if len(equipo) < 3:
        raise NoSePuede("Hacen falta tres personas del equipo que no hayan aprobado la rifa.")
    ahora = reloj.ahora()
    rifa.cierre_ventas_en, rifa.fecha_sorteo = ahora - timedelta(minutes=45), ahora - timedelta(minutes=30)
    nombre, codigo_rifa, cifras = rifa.nombre_premio, rifa.codigo, len(str(rifa.cantidad_boletos - 1))
    db.commit()
    ids = [u.id for u in equipo]
    sorteo_id = servicio.cerrar_ventas(db, codigo_rifa, equipo[-1])["sorteo_id"]
    mayor = str(numero).zfill(cifras).rjust(4, "5")
    for fuente in (1, 2):
        servicio.capturar_resultado(
            db,
            sorteo_id,
            {
                "fuente": fuente,
                "nombre_fuente": ("Sitio de la lotería", "Acta del sorteo")[fuente - 1],
                "numero_premio_mayor": mayor,
                "serie": "117",
                "evidencia_ref": f"evidencia-{fuente}.png",
            },
            db.get(Usuario, ids[-fuente]),
        )
    salida = servicio.confirmar_resultado(db, sorteo_id, db.get(Usuario, ids[0]))
    return {"rifa": codigo_rifa, "premio": nombre, "numero": str(numero).zfill(cifras), "mensaje": salida["mensaje"]}


def main() -> int:
    p = argparse.ArgumentParser(description="Hace ganar a una cuenta para ensayar el reclamo.")
    p.add_argument("--correo", required=True)
    p.add_argument("--rifa")
    a = p.parse_args()
    with nueva_sesion() as db:
        try:
            r = ganar(db, a.correo, a.rifa)
        except NoSePuede as e:
            print(e)
            return 1
    print(f"Ganó el {r['numero']} de {r['rifa']}: {r['premio']}. {r['mensaje']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
