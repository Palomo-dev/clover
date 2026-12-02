"""Datos de ensayo del módulo (idempotente y aditivo; lo llama `scripts.sembrar` después de la semilla del núcleo).

- La rifa del diseño para el número aleatorio: RF-00231 «Yamaha Tracer 9 GT 2027», de Motos del Valle S.A.S., con
  100.000 boletos a $ 2.000 y premio de $ 82.000.000, ventas cerradas y sorteo mañana a las 20:00. Laura tiene el
  00427. Lista de vendidos sellada y prueba del canal alterno hecha: Andrea Gómez y Valentina Ortiz pueden armarla.
- Las huellas de los boletos que ya existen (la MT-03 con lotería) las toma el trabajo de sellos solo.
"""

from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa, ModoPoliza, Rifa
from app.modulos.sorteos.modelos import ReporteVentas
from app.modulos.transparencia import sellado, sorteo, transmision
from app.modulos.transparencia.modelos import ConfigSorteo

CODIGO = "RF-00231"
VENDIDOS = 1_500


def ensayo(db: Session) -> list[str]:
    if db.scalar(select(Rifa).where(Rifa.codigo == CODIGO)) is not None:
        return [f"{CODIGO} ya existe: nada que sembrar."]
    perfil = db.scalar(select(PerfilRifador).where(PerfilRifador.nombre_titular == "Motos del Valle S.A.S."))
    laura = db.scalar(select(Usuario).where(Usuario.nombres == "Laura").limit(1))
    if perfil is None or laura is None:
        return ["Falta la semilla del núcleo (Motos del Valle y Laura): no se sembró la rifa con número aleatorio."]
    ahora = reloj.ahora()
    manana = (ahora + timedelta(days=1)).date()
    sorteo_en = datetime.combine(manana, time(20, 0), tzinfo=reloj.ZONA_NEGOCIO)
    cierre = sorteo_en - timedelta(days=1)
    rifa = Rifa(
        codigo=CODIGO,
        rifador_id=perfil.usuario_id,
        estado=EstadoRifa.VENTAS_CERRADAS,
        modo_operador="simulado",
        nombre_premio="Yamaha Tracer 9 GT 2027",
        categoria="Motos",
        descripcion="Yamaha Tracer 9 GT 2027, 0 kilómetros, con factura a nombre de Motos del Valle S.A.S.",
        valor_premio=82_000_000,
        cantidad_boletos=100_000,
        precio_boleto=2_000,
        loteria_codigo=None,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=cierre,
        poliza_modo=ModoPoliza.ALIADA,
        poliza_aseguradora="Aseguradora aliada",
        poliza_numero="000000",
        poliza_valor_asegurado=82_000_000,
        poliza_vigente_hasta=(sorteo_en + timedelta(days=125)).date(),
        radicado="RAD-SIM-00231",
        numero_autorizacion="Res. 0000 de 2026",
        autorizada_en=ahora - timedelta(days=40),
        enviada_en=ahora - timedelta(days=45),
        publicada_en=ahora - timedelta(days=39),
        ventas_cerradas_en=min(cierre, ahora),
    )
    db.add(rifa)
    db.flush()
    db.add(ConfigSorteo(rifa_id=rifa.id, tipo_sorteo="gna", actualizado_en=ahora))
    numeros = [427, *[n for n in range(31000, 31000 + VENDIDOS * 7, 7) if n != 427][: VENDIDOS - 1]]
    for n in numeros:
        db.add(
            Boleto(
                rifa_id=rifa.id,
                numero=n,
                titular_id=laura.id,
                titular_nombre=f"{laura.nombres} {laura.apellidos}",
                titular_nombre_publico=laura.nombre_publico,
                precio_pagado=2_000,
                codigo_verificacion=f"ENSAYO-CLV-{n:05d}-T231",
                estado=EstadoBoleto.VIGENTE,
                emitido_en=ahora - timedelta(days=10),
            )
        )
    db.flush()
    db.add(
        ReporteVentas(
            rifa_id=rifa.id,
            emitidos=100_000,
            vendidos=len(numeros),
            no_vendidos=100_000 - len(numeros),
            anulados=0,
            recaudo=len(numeros) * 2_000,
            radicado_operador="RAD-SIM-BOL-00231",
            generado_en=rifa.ventas_cerradas_en,
        )
    )
    db.flush()
    lista = sellado.sellar_lista_vendidos(db, rifa)
    s = sorteo.asegurar_sorteo(db, rifa)
    if s is not None:
        tx = transmision.asegurar(db, s)
        tx.prueba = {
            "items": [{"clave": k, "que": v, "ok": True} for k, v in transmision.LISTA_PRUEBA.items()],
            "hecha": True,
            "notas": "Prueba de ensayo sembrada.",
            "hecha_en": ahora.isoformat(),
            "hecha_hora": ahora.strftime("%H:%M"),
            "hecha_por": None,
            "canal": "alterno (de prueba, nadie lo ve; queda grabado)",
        }
    db.commit()
    return [
        f"{CODIGO} Yamaha Tracer 9 GT 2027 · número aleatorio · {len(numeros)} de 100.000 vendidos · "
        f"sorteo {sorteo_en:%d/%m/%Y %H:%M} · lista sellada {lista.vendidos} · Laura tiene el 00427",
        "Armado: Andrea Gómez y Valentina Ortiz (desde 12 horas antes hasta 5 minutos antes de la hora).",
    ]
