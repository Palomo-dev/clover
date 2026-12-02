"""Datos de ejemplo de ensayo para A9 (aditivos e idempotentes): reclamos de compradores y de rifadores, un bloqueo
en un chat simulado y las alertas que salgan de las reglas sobre la base sembrada. Nunca bloquea a nadie."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.boletos.modelos import Boleto
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import casos, reglas
from app.modulos.soporte_control.modelos import PerfilCaso, SopCaso


def ensayo(db: Session) -> list[str]:
    if (db.scalar(select(func.count()).select_from(SopCaso)) or 0) > 0:
        return ["soporte_control: ya había casos; no se sembró nada nuevo"]
    lineas: list[str] = []
    boleto = db.scalar(select(Boleto).order_by(Boleto.emitido_en).limit(1))
    comprador = db.get(Usuario, boleto.titular_id) if boleto else None
    rifa = db.get(Rifa, boleto.rifa_id) if boleto else None
    if comprador is not None and rifa is not None:
        for tipo, texto in (
            ("entrega", f"Quiero saber cuándo y cómo me entregan el premio de {rifa.nombre_premio}, por favor."),
            ("pago", "Pagué un boleto, el banco me descontó y en la app me sale que la reserva se venció."),
        ):
            caso = casos.abrir_desde_app(
                db, comprador, PerfilCaso.COMPRADOR, {"tipo": tipo, "descripcion": texto, "rifa_codigo": rifa.codigo}
            )
            lineas.append(f"soporte_control: reclamo {caso.numero_publico} ({caso.codigo}) de {comprador.codigo}")
        rifador = db.get(Usuario, rifa.rifador_id)
        if rifador is not None:
            caso = casos.abrir_desde_app(
                db,
                rifador,
                PerfilCaso.RIFADOR,
                {
                    "tipo": "liquidacion",
                    "descripcion": "La liquidación de mi rifa no me cuadra con lo que vendí. ¿Me ayudan a revisarla?",
                    "rifa_codigo": rifa.codigo,
                },
            )
            lineas.append(f"soporte_control: caso {caso.numero_publico} ({caso.codigo}) del rifador")
            reglas.al_contacto_bloqueado(
                db,
                {
                    "emisor_id": str(rifador.id),
                    "receptor_id": str(comprador.id),
                    "rifa_codigo": rifa.codigo,
                    "tipo": "enlace_pago",
                    "extracto": "El transporte a domicilio vale $ 60.000, págalo aquí: [enlace de pago bloqueado]",
                    "conversacion_ref": "CONV-ENSAYO-1",
                    "mensaje_ref": "MSG-ENSAYO-1",
                },
            )
            lineas.append("soporte_control: un bloqueo en chat simulado (enlace de pago)")
    nuevas = reglas.evaluar(db)
    db.commit()
    lineas.append(f"soporte_control: reglas de fraude: {sum(nuevas.values())} alertas nuevas {nuevas}")
    equipo = db.scalar(select(func.count()).select_from(UsuarioRol).where(UsuarioRol.rol == Rol.SUPERADMINISTRADOR))
    lineas.append(f"soporte_control: superadministradores en la base: {equipo} (A11 necesita dos para aprobar)")
    return lineas
