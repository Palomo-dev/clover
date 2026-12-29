"""Ejemplo de desarrollo: un caso de cada pestaña de «Juego responsable». Idempotente y aditiva.

Usa personas propias (`control.N@ejemplo.com`) para no frenarle la compra a las demás cuentas de ejemplo.
"""

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.juego_responsable import comun, servicio
from app.modulos.juego_responsable.modelos import (
    Autoexclusion,
    CompraFrenada,
    EstadoExclusion,
    EstadoIntento,
    Origen,
    PedidoExclusion,
    Periodo,
    Plazo,
)
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.rifas.modelos import EstadoRifa, Rifa

PERSONAS = [
    ("Paula", "Rincón"),
    ("Esteban", "Mora"),
    ("Lucía", "Beltrán"),
    ("Óscar", "Pineda"),
    ("Daniela", "Suárez"),
    ("Hugo", "Cárdenas"),
    ("Marcela", "Ruiz"),
    ("Iván", "Torres"),
    ("Natalia", "Gil"),
    ("Camilo", "Vargas"),
]


def _personas(db: Session) -> list[Usuario]:
    antes = reloj.ahora() - timedelta(days=420)
    gente = []
    for i, (nombres, apellidos) in enumerate(PERSONAS, start=1):
        u = Usuario(
            correo=f"control.{i}@ejemplo.com",
            correo_confirmado_en=antes,
            celular=f"+5730099900{i:02d}",
            nombres=nombres,
            apellidos=apellidos,
            tipo_documento="cc",
            numero_documento=f"10009{i:02d}48{i:02d}",
            mayor_de_edad_declarado_en=antes,
            terminos_aceptados_en=antes,
            datos_autorizados_en=antes,
            creado_en=antes,
        )
        u.roles = [UsuarioRol(rol=Rol.COMPRADOR)]
        db.add(u)
        gente.append(u)
    db.commit()
    return gente


def _registro(db: Session, u: Usuario) -> None:
    """El registro de jugador, sin el que nadie compra."""
    db.add(
        DatosJugador(
            usuario_id=u.id,
            tipo_documento=u.tipo_documento,
            numero_documento=u.numero_documento,
            primer_nombre=(u.nombres or "").upper(),
            primer_apellido=(u.apellidos or "").upper(),
            genero="femenino",
            fecha_nacimiento=date(1994, 5, 17),
            nacimiento_municipio="05001",
            expedicion_fecha=date(2012, 6, 1),
            expedicion_municipio="05001",
            correo=u.correo,
            celular=u.celular,
            municipio="05001",
            origenes={},
            confirmado_en=reloj.ahora(),
        )
    )
    db.commit()


def _cobro_tarde(db: Session, u: Usuario) -> bool:
    """Pagó, activó la autoexclusión y la pasarela confirmó después."""
    from app.modulos.boletos import servicio as boletos
    from app.modulos.pagos import servicio as pagos

    _registro(db, u)
    rifas = select(Rifa).where(Rifa.estado == EstadoRifa.EN_VENTA, Rifa.moneda == "COP").order_by(Rifa.codigo)
    for rifa in db.scalars(rifas).all():
        try:
            r = boletos.reservar(db, rifa.codigo, [], 1, u)
            referencia = boletos.pagar_reserva(db, r["id"], u, "nequi")["referencia"]
            db.commit()
        except Exception:  # esa rifa no se vende donde está la persona o ya cerró: la siguiente
            db.rollback()
            continue
        servicio.aplicar(db, u, Plazo.SEIS_MESES, Origen.APP)
        db.commit()
        cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, referencia), "aprobado")
        pagos.procesar_notificacion(db, cuerpo, firma)
        db.commit()
        return True
    return False


def ensayo(db: Session) -> list[str]:
    from app.modulos.respaldo.semilla import hace

    if db.scalar(select(Autoexclusion.id).limit(1)) is not None:
        return ["Las autoexclusiones de ejemplo ya existen."]
    equipo = db.scalar(select(Usuario).where(Usuario.usuario_panel == "vortiz"))
    if equipo is None:
        return []
    paula, esteban, lucia, oscar, daniela, hugo, marcela, ivan, natalia, camilo = _personas(db)

    # Límites y pausas
    with hace(days=20):
        servicio.poner_limite(db, daniela, Periodo.MES, 500_000)
        servicio.poner_limite(db, daniela, Periodo.SEMANA, 200_000)
        servicio.poner_limite(db, paula, Periodo.MES, 300_000)
    servicio.poner_limite(db, natalia, Periodo.DIA, 100_000)
    servicio.tomar_pausa(db, daniela, 168, Origen.APP)
    for dias, u, motivo, monto in (
        (9, daniela, "limite", 240_000),
        (3, daniela, "limite", 80_000),
        (1, paula, "pausa", 50_000),
    ):
        db.add(
            CompraFrenada(
                usuario_id=u.id,
                motivo=motivo,
                monto=monto,
                moneda="COP",
                creada_en=reloj.ahora() - timedelta(days=dias),
            )
        )

    # Autoexclusiones: con cobro tarde, por un año, sin fecha y aplicada por soporte
    tarde = _cobro_tarde(db, paula)
    with hace(days=26):
        servicio.aplicar(db, esteban, Plazo.UN_ANO, Origen.WEB)
        servicio.aplicar(db, lucia, Plazo.SIN_FECHA, Origen.SOPORTE, equipo)
        db.commit()

    # Una persona cumplió su plazo y pidió volver
    with hace(days=200):
        ex = servicio.aplicar(db, oscar, Plazo.SEIS_MESES, Origen.APP)
        db.commit()
    pedido = reloj.ahora() - timedelta(days=3)
    ex.estado = EstadoExclusion.VOLVIENDO
    ex.regreso_pedido_en = pedido
    ex.regreso_desde = pedido + timedelta(days=7)
    ex.regreso_hasta = pedido + timedelta(days=14)
    ex.regreso_periodo, ex.regreso_limite, ex.regreso_moneda = Periodo.MES, 50_000, "COP"

    # Un pedido por correo, sin comprobar
    ahora = reloj.ahora()
    cuanto = timedelta(days=int(comun.parametro(db, "juego_pausa_pedido_dias")))
    recibido = ahora - timedelta(hours=18)
    db.add(
        PedidoExclusion(
            usuario_id=hugo.id,
            canal="correo",
            mensaje="Quiero que me cierren la cuenta para no gastar más.",
            desde_la_cuenta=True,
            recibido_por=equipo.id,
            recibido_en=recibido,
            vence_en=recibido + cuanto,
        )
    )
    servicio.pausa_mientras_se_comprueba(db, hugo, Origen.SOPORTE, cuanto)

    # Otras cuentas: la misma cédula en el registro y el mismo celular
    de_esteban, de_lucia = (servicio.autoexclusion_de(db, u) for u in (esteban, lucia))
    assert de_esteban is not None and de_lucia is not None
    with hace(days=5):
        servicio._anotar_intento(db, de_esteban, marcela.id, "documento", EstadoIntento.FRENADO)
    with hace(days=2):
        servicio._anotar_intento(db, de_lucia, ivan.id, "celular", EstadoIntento.POR_REVISAR)
        servicio._anotar_intento(db, de_esteban, camilo.id, "celular", EstadoIntento.POR_REVISAR)
    db.commit()
    return [
        f"{4 if tarde else 3} autoexclusiones{' (1 con cobro tarde)' if tarde else ''}, 1 pedido y 3 cuentas repetidas."
    ]
