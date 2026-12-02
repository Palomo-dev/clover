"""Controles de compra de la compra guiada (C31): los MISMOS que la compra normal, nunca un atajo (Coljuegos 2025).

Se aplican dos veces: al proponer el resumen (para no ofrecer lo que no se puede comprar) y otra vez al confirmar (el
estado pudo cambiar en esos minutos). Cada control llama la pieza del núcleo que hace cumplir la regla en la compra
normal, así que si el núcleo cambia la regla (A-01, A-04, A-05…), el asistente la sigue sin tocar este archivo:

- A-01 cierre de ventas (y rifa en venta), quién puede comprar (rifador de la misma rifa, cuentas del panel),
  sanciones de A15 y bloqueo de A9 → `boletos.servicio.validar_compra`, contrato público que también usa `reservar`
  (lo agregó la integradora, pedido 6; antes se llamaban `_validar_venta` y `_validar_comprador`, privadas, y la
  suspensión solo se notaba al confirmar, con la propuesta ya cancelada).
- Datos de la cuenta para el boleto nominativo → mismo error que `pagar_reserva` (`DATOS_INCOMPLETOS`).
- A-04 edad con la fecha de nacimiento y el parámetro `edad_minima` → `jugadores.servicio.edad`.
- A-05 registro completo y al día antes de comprar → `jugadores.servicio.exigir_para_comprar`.
- A-08 ubicación → `jugadores.servicio.validar_ubicacion` / `registrar_ubicacion` (en `servicio.confirmar_accion`).
- A-03 la reserva la crea `boletos.servicio.reservar`, con su `reserva_minutos`; el asistente no fija plazos propios.
- A-06 sesión única → todas las rutas usan `usuario_actual`, que responde `401 SESION_REEMPLAZADA`.
"""

from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos import servicio as boletos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores import servicio as jugadores
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.rifas.modelos import Rifa

# Errores que se resuelven completando el registro del jugador (pantalla del núcleo).
REGISTRO = {"DATOS_JUGADOR_INCOMPLETOS", "DATOS_JUGADOR_POR_ACTUALIZAR", "DOCUMENTO_VENCIDO"}


def _edad(db: Session, usuario: Usuario) -> None:
    datos = db.get(DatosJugador, usuario.id)
    if datos is None or datos.fecha_nacimiento is None:
        return  # sin fecha no hay registro: lo frena exigir_para_comprar
    minima = int(catalogo.parametros(db).edad_minima)
    if jugadores.edad(datos.fecha_nacimiento, reloj.hoy_bogota()) < minima:
        raise ErrorClover(
            "MENOR_DE_EDAD",
            f"Para jugar en Clover debes tener {minima} años o más.",
            422,
            detalles={"edad_minima": minima},
        )


def exigir(db: Session, usuario: Usuario, rifa: Rifa) -> None:
    """Lanza el mismo `ErrorClover` que daría la compra normal. No escribe nada."""
    boletos.validar_compra(db, rifa, usuario)  # A-01, quién compra, A15 y A9: lo mismo que `boletos.servicio.reservar`
    if not usuario.datos_completos:
        raise ErrorClover(
            "DATOS_INCOMPLETOS",
            "Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento.",
            422,
            detalles={"pantalla": "C5", "paso": 3},
        )
    _edad(db, usuario)
    jugadores.exigir_para_comprar(db, usuario)
