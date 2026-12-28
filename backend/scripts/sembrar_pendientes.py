"""Casos pendientes para que el panel pueda decidir en vivo (ensayo).

    .venv\\Scripts\\python -m scripts.sembrar --pendientes

Completa hasta 2 casos por cola, sin tocar lo demás (es aditivo y se puede correr las veces que quieras):
- A3 · verificaciones en revisión manual
- A4 · rifas por revisar (en revisión, completas y con el pago previo hecho)
- A5 · rifas por radicar (aprobadas)
- A6 · sorteos por capturar (ventas cerradas, sorteo ya jugado, sin capturas)
- A6 · sorteos por confirmar (las dos fuentes ya capturadas y coinciden)

Cada rifa pendiente es de un rifador nuevo y verificado (para no gastar el cupo mensual de otros).
Quien aprobó las rifas de A5 y A6 es Andrea Gómez (agomez): por la separación de funciones, ella no podrá
capturar ni confirmar esos sorteos.
"""

import random
from datetime import datetime, timedelta

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.seguridad import codigo_alfanumerico
from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos import servicio as pagos
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import (
    CuentaBancaria,
    EstadoVerificacion,
    PerfilRifador,
    TipoPersona,
    VerificacionIdentidad,
)
from app.modulos.rifas import reglas
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, HistorialEstadoRifa, ModoPoliza, Rifa
from app.modulos.sorteos.modelos import CapturaResultado, EstadoSorteo, ReporteVentas, Sorteo
from scripts import muestras

POR_COLA = 2
_azar = random.Random()

# nombre, categoría, valor del premio, boletos, precio, lotería (todas cumplen el premio mínimo)
PREMIOS = [
    ("Bicicleta Trek Marlin 5", "Bicicletas y deporte", 3_500_000, 100, 60_000, "boyaca"),
    ("Televisor Samsung Neo QLED 65 pulgadas", "Electrodomésticos", 8_900_000, 100, 200_000, "medellin"),
    ("Portátil HP Pavilion 15", "Computadores y tecnología", 3_900_000, 100, 90_000, "manizales"),
    ("Generador eléctrico Honda EU22i", "Herramientas", 7_200_000, 100, 150_000, "bogota"),
    ("Lavadora Whirlpool 20 kg", "Electrodomésticos", 2_600_000, 100, 50_000, "bogota"),
    ("Gafas Meta Quest 3", "Videojuegos", 3_100_000, 100, 70_000, "medellin"),
    ("Silla gamer Secretlab Titan", "Videojuegos", 2_400_000, 100, 55_000, "manizales"),
    ("Licuadora Oster Pro 1200", "Electrodomésticos", 900_000, 100, 20_000, "boyaca"),
]
EMPRESAS = ["Tecno Pereira", "Hogar Bogotá", "Gamer Store Bogotá", "Electro Andes", "Ciclo Centro", "Casa Norte"]


def _dv(nit9: str) -> int:
    pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]
    r = sum(int(c) * pesos[i] for i, c in enumerate(reversed(nit9))) % 11
    return r if r in (0, 1) else 11 - r


def _andrea(db: Session) -> Usuario | None:
    return db.scalar(select(Usuario).where(Usuario.correo == "andrea.gomez@clover.example"))


def _persona(db: Session, correo: str, nombres: str, apellidos: str, roles: list[str]) -> Usuario:
    ahora = reloj.ahora()
    u = Usuario(
        correo=correo,
        nombres=nombres,
        apellidos=apellidos,
        tipo_documento="cc",
        numero_documento=f"7{_azar.randint(10**8, 10**9 - 1)}",
        mayor_de_edad_declarado_en=ahora,
        terminos_aceptados_en=ahora,
        datos_autorizados_en=ahora,
    )
    u.roles = [UsuarioRol(rol=r) for r in roles]
    db.add(u)
    db.flush()
    return u


def _rifador_verificado(db: Session) -> Usuario:
    marca = codigo_alfanumerico(4)
    empresa = f"{_azar.choice(EMPRESAS)} {marca} S.A.S."
    u = _persona(db, f"rifador.{marca.lower()}@ejemplo.com", "Responsable", f"Empresa {marca}", [Rol.RIFADOR])
    nit9 = f"9{_azar.randint(10**7, 10**8 - 1)}"
    ahora = reloj.ahora()
    db.add(
        PerfilRifador(
            usuario_id=u.id,
            tipo_persona=TipoPersona.JURIDICA,
            nombre_titular=empresa,
            nit=f"{nit9}-{_dv(nit9)}",
            representante_nombre=f"Responsable Empresa {marca}",
            documento_numero=u.numero_documento or "",
            certificado_camara_ref="certificado-camara.pdf",
            ciudad="Bogotá",
            estado_verificacion=EstadoVerificacion.APROBADA,
            verificado_en=ahora,
        )
    )
    db.flush()
    ultimos4 = f"{_azar.randint(0, 9999):04d}"
    db.add(
        CuentaBancaria(
            rifador_id=u.id,
            banco="Banco Ejemplo",
            tipo="corriente",
            ultimos4=ultimos4,
            boveda_ref=boveda.guardar(db, u.id, f"00000000{ultimos4}"),
            titular=empresa,
            certificacion_ref="certificacion-bancaria.pdf",
            confirmada=True,
        )
    )
    db.flush()
    return u


def _rifa(db: Session, estado: str, sorteo_en: datetime | None = None) -> Rifa:
    """Rifa completa de un rifador nuevo, en el estado pedido, con pago previo y evidencias."""
    params = catalogo.parametros(db)
    nombre, categoria, premio, cantidad, precio, loteria = _azar.choice(PREMIOS)
    rifador = _rifador_verificado(db)
    lot = catalogo.loteria(db, loteria)
    if sorteo_en is None:
        fecha = catalogo.fechas_validas(db, loteria)[1].fecha
        sorteo_en = reloj.en_bogota(fecha, lot.hora_sorteo)
    previo = reglas.pago_previo(params, cantidad, precio, premio)
    ahora = reloj.ahora()
    # Una rifa que ya cerró ventas se envió con el tiempo que pide la regla; las demás llegaron hoy.
    cerrada = estado == EstadoRifa.VENTAS_CERRADAS
    enviada = sorteo_en - timedelta(days=50) if cerrada else ahora - timedelta(hours=5)
    entre_pasos = timedelta(days=3) if cerrada else timedelta(minutes=1)
    andrea = _andrea(db)
    r = Rifa(
        rifador_id=rifador.id,
        estado=estado,
        modo_operador="simulado",
        nivel_garantias="cinco_garantias",
        nombre_premio=nombre,
        categoria=categoria,
        descripcion=f"{nombre}, nuevo, con factura a nombre del rifador.",
        valor_premio=premio,
        cantidad_boletos=cantidad,
        precio_boleto=precio,
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=catalogo.cierre_de_ventas(db, params, sorteo_en.date()),
        poliza_modo=ModoPoliza.ALIADA,
        poliza_aseguradora="Aseguradora aliada",
        poliza_numero="000000",
        poliza_valor_asegurado=premio,
        poliza_vigente_hasta=(sorteo_en + timedelta(days=30 * params.poliza_meses_despues_sorteo + 2)).date(),
        parametros_congelados=params.como_dict(),
        enviada_en=enviada,
    )
    db.add(r)
    db.flush()
    pasos = ["en_revision"]
    if estado in (EstadoRifa.APROBADA, EstadoRifa.VENTAS_CERRADAS):
        pasos.append("aprobada")
    if estado == EstadoRifa.VENTAS_CERRADAS:
        r.radicado, r.numero_autorizacion, r.autorizada_en = (
            f"RAD-SIM-{codigo_alfanumerico(8)}",
            "Res. 0000 de 2026",
            enviada + 3 * entre_pasos,
        )
        r.publicada_en = enviada + 4 * entre_pasos
        r.ventas_cerradas_en = r.cierre_ventas_en
        pasos += ["radicada", "autorizada", "en_venta", "ventas_cerradas"]
    anterior = "borrador"
    for i, hacia in enumerate(pasos):
        actor = andrea.id if (andrea and hacia in ("aprobada", "radicada")) else rifador.id
        db.add(
            HistorialEstadoRifa(
                rifa_id=r.id,
                desde=anterior,
                hacia=hacia,
                actor_id=actor,
                ocurrido_en=r.cierre_ventas_en if hacia == "ventas_cerradas" else enviada + i * entre_pasos,
            )
        )
        anterior = hacia
    perfil = db.get(PerfilRifador, rifador.id)
    titular = perfil.nombre_titular if perfil else f"{rifador.nombres} {rifador.apellidos}"
    for orden, (tipo, ref, datos) in enumerate(
        [("foto", f"foto-{i}.jpg", {}) for i in range(1, 4)]
        + [
            (
                "factura",
                muestras.documento(db, rifador, "factura", r, f"A nombre de {titular}"),
                {"numero": codigo_alfanumerico(6), "a_nombre_de": titular, "valor": premio},
            ),
            ("serial", "serial.jpg", {"serial": codigo_alfanumerico(12)}),
            ("propiedad", muestras.documento(db, rifador, "propiedad", r), {}),
        ]
    ):
        db.add(EvidenciaRifa(rifa_id=r.id, tipo=tipo, archivo_ref=ref, datos=datos, orden=orden))
    r.poliza_documento_ref = muestras.documento(db, rifador, "poliza", r)
    if r.numero_autorizacion:
        muestras.resolucion(db, r, andrea or rifador)
    muestras.pago_previo(db, r, previo, enviada, codigo_alfanumerico(6))
    return r


def _ultimo_sorteo_jugado(db: Session, loteria: str) -> datetime:
    lot = catalogo.loteria(db, loteria)
    dia = reloj.hoy_bogota() - timedelta(days=1)
    while dia.weekday() != lot.dia_semana:
        dia -= timedelta(days=1)
    return reloj.en_bogota(dia, lot.hora_sorteo)


def _sorteo_jugado(db: Session, con_capturas: bool) -> Rifa:
    loteria = _azar.choice(["medellin", "bogota", "boyaca", "manizales"])
    sorteo_en = _ultimo_sorteo_jugado(db, loteria)
    r = _rifa(db, EstadoRifa.VENTAS_CERRADAS, sorteo_en=sorteo_en)
    r.loteria_codigo = loteria
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) SELECT :r, g, 'disponible' "
            "FROM generate_series(0, :n - 1) g ON CONFLICT DO NOTHING"
        ),
        {"r": r.id, "n": r.cantidad_boletos},
    )
    compradores = [
        _persona(db, f"comprador.{codigo_alfanumerico(5).lower()}@ejemplo.com", n, a, [Rol.COMPRADOR])
        for n, a in (("Diana", "Salazar"), ("Paola", "Vargas"), ("Karen", "Hoyos"))
    ]
    vendidos = sorted(_azar.sample(range(r.cantidad_boletos or 100), 30))
    for i, n in enumerate(vendidos):
        c = compradores[i % len(compradores)]
        db.execute(
            text("UPDATE numeros_rifa SET estado = 'vendido' WHERE rifa_id = :r AND numero = :n"), {"r": r.id, "n": n}
        )
        db.add(
            Boleto(
                rifa_id=r.id,
                numero=n,
                titular_id=c.id,
                titular_nombre=f"{c.nombres} {c.apellidos}",
                titular_nombre_publico=c.nombre_publico,
                precio_pagado=r.precio_boleto or 0,
                codigo_verificacion=f"ENSAYO-CLV-{n:04d}-{codigo_alfanumerico(4)}",
                estado=EstadoBoleto.VIGENTE,
                emitido_en=sorteo_en - timedelta(days=5),
            )
        )
    recaudo = len(vendidos) * (r.precio_boleto or 0)
    pagos.asentar(
        db,
        f"Ventas de {r.codigo} (pendientes)",
        [("pasarela_por_cobrar", recaudo, 0), ("custodia_compradores", 0, recaudo)],
        rifa_id=r.id,
    )
    db.add(
        ReporteVentas(
            rifa_id=r.id,
            emitidos=r.cantidad_boletos or 0,
            vendidos=len(vendidos),
            no_vendidos=(r.cantidad_boletos or 0) - len(vendidos),
            anulados=0,
            recaudo=recaudo,
            radicado_operador=f"RAD-SIM-{codigo_alfanumerico(8)}",
            generado_en=r.cierre_ventas_en,
        )
    )
    params = catalogo.parametros_desde_dict(r.parametros_congelados or {})
    s = Sorteo(
        rifa_id=r.id,
        intento=1,
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cifras=catalogo.cifras_para(params, r.cantidad_boletos or 100),
        regla=catalogo.regla_para(params, r.cantidad_boletos or 100),
        estado=EstadoSorteo.PROGRAMADO,
    )
    db.add(s)
    db.flush()
    if con_capturas:
        julian = db.scalar(select(Usuario).where(Usuario.correo == "julian.torres@clover.example"))
        valentina = db.scalar(select(Usuario).where(Usuario.correo == "valentina.ortiz@clover.example"))
        numero = f"{_azar.choice(vendidos):04d}"[-2:]  # que gane un número vendido
        premio_mayor = f"{_azar.randint(10, 99)}{numero}"
        serie = f"{_azar.randint(0, 999):03d}"
        for fuente, quien, nombre in (
            (1, julian, "Sitio oficial de la lotería"),
            (2, valentina, "Boletín de resultados"),
        ):
            if quien is not None:
                db.add(
                    CapturaResultado(
                        sorteo_id=s.id,
                        fuente=fuente,
                        nombre_fuente=nombre,
                        numero_premio_mayor=premio_mayor,
                        serie=serie,
                        evidencia_ref=f"evidencia-fuente-{fuente}.pdf",
                        capturado_por=quien.id,
                        capturado_en=sorteo_en + timedelta(minutes=30 + fuente),
                    )
                )
    db.flush()
    return r


def _verificacion_manual(db: Session) -> PerfilRifador:
    marca = codigo_alfanumerico(4)
    u = _persona(
        db,
        f"verificacion.{marca.lower()}@ejemplo.com",
        _azar.choice(["Juan Pablo", "Mónica", "Felipe"]),
        _azar.choice(["Rincón", "Arango", "Mesa"]),
        [Rol.RIFADOR],
    )
    params = catalogo.parametros(db)
    enviada = reloj.ahora() - timedelta(hours=3)
    perfil = PerfilRifador(
        usuario_id=u.id,
        tipo_persona=TipoPersona.NATURAL,
        nombre_titular=f"{u.nombres} {u.apellidos}",
        documento_numero=u.numero_documento or "",
        ciudad="Medellín",
        estado_verificacion=EstadoVerificacion.EN_REVISION_MANUAL,
    )
    db.add(perfil)
    db.flush()
    db.add(
        VerificacionIdentidad(
            rifador_id=u.id,
            proveedor="simulado",
            referencia_proveedor=f"SIM-{codigo_alfanumerico(10)}",
            biometria_autorizada=True,
            resultado="revision_manual",
            estado=EstadoVerificacion.EN_REVISION_MANUAL,
            enviada_en=enviada,
            respuesta_estimada_en=catalogo.sumar_dias_habiles(
                db, enviada, params.verificacion_dias_habiles, params.verificacion_hora_limite
            ),
        )
    )
    db.flush()
    return perfil


def _contar(db: Session) -> dict[str, int]:
    capturas = (
        select(CapturaResultado.sorteo_id, func.count().label("n")).group_by(CapturaResultado.sorteo_id).subquery()
    )
    programados = (
        select(func.count())
        .select_from(Sorteo)
        .outerjoin(capturas, capturas.c.sorteo_id == Sorteo.id)
        .where(Sorteo.estado == EstadoSorteo.PROGRAMADO, Sorteo.fecha_sorteo <= reloj.ahora())
    )
    return {
        "A3 · verificaciones en revisión manual": db.scalar(
            select(func.count())
            .select_from(PerfilRifador)
            .where(PerfilRifador.estado_verificacion == EstadoVerificacion.EN_REVISION_MANUAL)
        )
        or 0,
        "A4 · rifas por revisar": db.scalar(
            select(func.count()).select_from(Rifa).where(Rifa.estado == EstadoRifa.EN_REVISION)
        )
        or 0,
        "A5 · rifas por radicar": db.scalar(
            select(func.count()).select_from(Rifa).where(Rifa.estado == EstadoRifa.APROBADA)
        )
        or 0,
        "A6 · sorteos por capturar": db.scalar(programados.where(func.coalesce(capturas.c.n, 0) == 0)) or 0,
        "A6 · sorteos por confirmar": db.scalar(programados.where(capturas.c.n == 2)) or 0,
    }


def sembrar_pendientes(db: Session) -> list[str]:
    antes = _contar(db)
    creadores = {
        "A3 · verificaciones en revisión manual": _verificacion_manual,
        "A4 · rifas por revisar": lambda d: _rifa(d, EstadoRifa.EN_REVISION),
        "A5 · rifas por radicar": lambda d: _rifa(d, EstadoRifa.APROBADA),
        "A6 · sorteos por capturar": lambda d: _sorteo_jugado(d, con_capturas=False),
        "A6 · sorteos por confirmar": lambda d: _sorteo_jugado(d, con_capturas=True),
    }
    creados: dict[str, list[str]] = {}
    for cola, crear in creadores.items():
        for _ in range(max(POR_COLA - antes[cola], 0)):
            hecho = crear(db)
            creados.setdefault(cola, []).append(getattr(hecho, "codigo", None) or str(getattr(hecho, "usuario_id", "")))
    auditoria.registrar(db, "semilla.pendientes", "sistema", None, None, {k: v for k, v in creados.items()})
    db.commit()
    despues = _contar(db)
    lineas = ["Pendientes del panel (2 por cola como mínimo):"]
    for cola in creadores:
        nuevos = creados.get(cola, [])
        lineas.append(f"  {cola}: {despues[cola]}" + (f"  (nuevos: {', '.join(nuevos)})" if nuevos else ""))
    return lineas
