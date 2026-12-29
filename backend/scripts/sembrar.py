"""Siembra los datos de ejemplo de Clover (diseno/encargo/LEEME.md y las notas de las apps).

Uso (desde backend/):
    .venv\\Scripts\\python -m scripts.sembrar              # siembra si la base está vacía
    .venv\\Scripts\\python -m scripts.sembrar --reiniciar  # BORRA TODO y vuelve a sembrar (solo local/ensayo)

Qué deja:
- Equipo del panel: Andrea Gómez, Julián Torres, Camila Ríos, Valentina Ortiz (administradores) y
  fiscal.01 (fiscalizador, solo lectura). Entran con código al correo (buzón simulado).
- Rifadores verificados: Motos del Valle S.A.S. (12 rifas, 12 premios entregados), Celulares del Eje
  S.A.S. y Electro Hogar Cali S.A.S.
- Rifas en venta: RF-00142 «Moto Yamaha MT-03 2027» (640 de 1.000 vendidos), RF-00151 «iPhone 17 Pro»,
  RF-00183 «Portátil 14 pulgadas» y RF-00184 «Lavadora 20 kg», en todo el país y sin compra mínima.
  RF-00185 «Audífonos inalámbricos» (compra mínima de 5 boletos), RF-00186 «Casco y chaqueta para moto» (solo en
  Valle del Cauca) y RF-00187 «Nevera 300 litros» (solo en Santiago de Cali). Todas son «Verificada por Clover», como
  en los ejemplos de las apps, menos RF-00186: esa tiene las 5 garantías, para ver ese camino.
- Un combo, «Verificada por Clover»: RF-00188 «Combo: nevera, televisor y celular», 3 premios por $ 10.200.000 para
  una sola persona, en 1.000 boletos de $ 20.000.
- Compradora Laura Restrepo («laura.r», C.C. terminada en 4821) con su boleto 0427 de la moto.

Las fechas son las de la historia de las pantallas (hoy = 30/11/2026). Todo es ficticio.
"""

import argparse
import sys
import uuid
import zlib
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import modelos  # noqa: F401
from app.core import migraciones, modulos, reloj
from app.core.config import obtener_settings
from app.core.db import nueva_sesion
from app.core.seguridad import codigo_alfanumerico
from app.core.semilla_catalogo import sembrar_todo
from app.modulos.acceso.modelos import Rol, Usuario, UsuarioRol
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import niveles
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
from app.modulos.rifas import garantias, premios, reglas
from app.modulos.rifas.modelos import (
    EstadoRifa,
    EvidenciaRifa,
    HistorialEstadoRifa,
    ModoPoliza,
    PremioRifa,
    Rifa,
    RifaLugar,
)
from scripts import muestras
from scripts.semilla_equipo import sembrar_equipo

Z = reloj.ZONA_NEGOCIO


def _bog(d: str, h: str = "10:00") -> datetime:
    return datetime.combine(date.fromisoformat(d), time.fromisoformat(h), tzinfo=Z)


def _usuario(
    db: Session,
    correo: str,
    nombres: str,
    apellidos: str,
    roles: list[str],
    documento: str | None = None,
    alias: str | None = None,
    celular: str | None = None,
    desde: str = "2025-03-01",
) -> Usuario:
    instante = _bog(desde)
    u = Usuario(
        correo=correo,
        correo_confirmado_en=instante,
        celular=celular,
        celular_confirmado_en=instante if celular else None,
        nombres=nombres,
        apellidos=apellidos,
        alias=alias,
        tipo_documento="cc" if documento else None,
        numero_documento=documento,
        mayor_de_edad_declarado_en=instante,
        terminos_aceptados_en=instante,
        datos_autorizados_en=instante,
        creado_en=instante,
    )
    u.roles = [UsuarioRol(rol=r) for r in roles]
    db.add(u)
    db.flush()
    return u


def _rifador(
    db: Session,
    correo: str,
    titular: str,
    nit: str,
    representante: str,
    ciudad: str,
    realizadas: int,
    entregados: int,
    ultimos4: str,
    desde: str,
) -> Usuario:
    u = _usuario(
        db,
        correo,
        representante.split()[0],
        " ".join(representante.split()[1:]),
        [Rol.RIFADOR],
        documento=f"10{zlib.crc32(correo.encode()) % 10**8:08d}",
        desde=desde,
    )
    db.add(
        PerfilRifador(
            usuario_id=u.id,
            tipo_persona=TipoPersona.JURIDICA,
            nombre_titular=titular,
            nit=nit,
            representante_nombre=representante,
            documento_numero=u.numero_documento or "",
            certificado_camara_ref="certificado-camara.pdf",
            ciudad=ciudad,
            estado_verificacion=EstadoVerificacion.APROBADA,
            verificado_en=_bog(desde, "10:42"),
            rifas_realizadas=realizadas,
            premios_entregados=entregados,
            creado_en=_bog(desde),
        )
    )
    db.flush()
    db.add(
        VerificacionIdentidad(
            rifador_id=u.id,
            proveedor="simulado",
            referencia_proveedor=f"SIM-{codigo_alfanumerico(10)}",
            biometria_autorizada=True,
            resultado="aprobada",
            estado=EstadoVerificacion.APROBADA,
            enviada_en=_bog(desde, "10:15"),
            resuelta_en=_bog(desde, "10:42"),
        )
    )
    db.add(
        CuentaBancaria(
            rifador_id=u.id,
            banco="Banco Ejemplo",
            tipo="corriente",
            ultimos4=ultimos4,
            boveda_ref=boveda.guardar(db, u.id, f"00000000{ultimos4}"),
            titular=titular,
            certificacion_ref="certificacion-bancaria.pdf",
            confirmada=True,
        )
    )
    db.flush()
    return u


def _titular(db: Session, rifador: Usuario) -> str:
    """El nombre que lleva la factura del premio: el del perfil, persona o empresa."""
    perfil = db.get(PerfilRifador, rifador.id)
    return perfil.nombre_titular if perfil else f"{rifador.nombres} {rifador.apellidos}"


def _rifa(
    db: Session,
    codigo: str,
    rifador: Usuario,
    nombre: str,
    categoria: str,
    descripcion: str,
    premio: int,
    cantidad: int,
    precio: int,
    loteria: str,
    sorteo: str,
    creada: str,
    historial: list[tuple[str, str, str | None]],
    admin: Usuario,
    compra_minima: int = 1,
    lugar: tuple[str, list[str]] = ("pais", []),
    nivel: str = niveles.NivelGarantias.VERIFICADA,
) -> Rifa:
    """Una rifa de un premio, en venta. En «Verificada por Clover» no hay póliza, operador ni pago previo."""
    con_operador = nivel == niveles.NivelGarantias.CINCO_GARANTIAS
    if not con_operador:
        historial = [h for h in historial if h[0] not in ("radicada", "autorizada")]
    params = niveles.params_de_nivel(catalogo.parametros(db), nivel)
    lot = catalogo.loteria(db, loteria)
    sorteo_en = datetime.combine(date.fromisoformat(sorteo), lot.hora_sorteo, tzinfo=Z)
    previo = reglas.pago_previo(params, cantidad, precio, premio)
    r = Rifa(
        codigo=codigo,
        rifador_id=rifador.id,
        estado=EstadoRifa.EN_VENTA,
        modo_operador="simulado" if con_operador else "sin_operador",
        nivel_garantias=nivel,
        nombre_premio=nombre,
        categoria=categoria,
        descripcion=descripcion,
        valor_premio=premio,
        cantidad_boletos=cantidad,
        precio_boleto=precio,
        compra_minima=compra_minima,
        tipo_lugar=lugar[0],
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=catalogo.cierre_de_ventas(db, params, sorteo_en.date()),
        parametros_congelados=params.como_dict(),
        creada_en=_bog(creada, "09:30"),
    )
    if con_operador:
        r.poliza_modo = ModoPoliza.ALIADA
        r.poliza_aseguradora = "Aseguradora aliada"
        r.poliza_numero = "000000"
        r.poliza_valor_asegurado = premio
        r.poliza_vigente_hasta = (sorteo_en + timedelta(days=30 * params.poliza_meses_despues_sorteo + 2)).date()
        r.radicado = f"RAD-2026-{codigo[-5:]}"
        r.numero_autorizacion = "Res. 0000 de 2026"
    for hacia, cuando, _motivo in historial:
        instante = _bog(cuando, "10:00")
        if hacia == "en_revision" and r.enviada_en is None:
            r.enviada_en = instante
        if hacia == "autorizada":
            r.autorizada_en = instante
        if hacia == "en_venta":
            r.publicada_en = instante
    db.add(r)
    db.flush()
    db.add_all([RifaLugar(rifa_id=r.id, codigo=c) for c in lugar[1]])
    anterior = "borrador"
    for hacia, cuando, motivo in historial:
        actor = admin.id if hacia in ("aprobada", "devuelta", "radicada") else rifador.id
        db.add(
            HistorialEstadoRifa(
                rifa_id=r.id,
                desde=anterior,
                hacia=hacia,
                actor_id=actor,
                motivo=motivo,
                ocurrido_en=_bog(cuando, "10:00"),
            )
        )
        anterior = hacia
    fotos = [("foto", f"{codigo.lower()}-foto-{i}.jpg", {}) for i in range(1, 6)]
    for i, (tipo, ref, datos) in enumerate(
        [
            *fotos,
            ("video", f"{codigo.lower()}-video.mp4", {"duracion_s": 42}),
            (
                "factura",
                muestras.documento(db, rifador, "factura", r, f"A nombre de {_titular(db, rifador)}"),
                {"numero": "000000", "a_nombre_de": _titular(db, rifador), "valor": premio},
            ),
            ("serial", "serial.jpg", {"serial": "00000000000000000"}),
            ("propiedad", muestras.documento(db, rifador, "propiedad", r), {}),
        ]
    ):
        db.add(EvidenciaRifa(rifa_id=r.id, tipo=tipo, archivo_ref=ref, datos=datos, orden=i))
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) "
            "SELECT :r, g, 'disponible' FROM generate_series(0, :n - 1) g"
        ),
        {"r": r.id, "n": cantidad},
    )
    if not con_operador:
        _revisada(db, r, admin, next(_bog(cuando, "10:00") for hacia, cuando, _ in historial if hacia == "aprobada"))
        return r
    r.poliza_documento_ref = muestras.documento(db, rifador, "poliza", r)
    if r.autorizada_en is not None:
        muestras.resolucion(db, r, admin)
    assert r.enviada_en is not None
    muestras.pago_previo(db, r, previo, r.enviada_en, "000000")
    return r


def _revisada(db: Session, r: Rifa, admin: Usuario, cuando: datetime) -> None:
    """Lo que comprobó la persona que aprobó una rifa verificada, y sus premios aprobados."""
    db.flush()
    hechas = [
        {
            "clave": x.clave,
            "confirmado": True,
            "nota": "Comparado con el precio de dos tiendas en línea." if x.base.exige_nota else None,
        }
        for x in garantias.puntos(db, r)
    ]
    garantias.registrar_revision(db, r, admin, hechas).revisada_en = cuando
    for p in premios.de_rifa(db, r.id):
        premios.aprobar(p, admin)
        p.revisado_en = cuando


def _combo(
    db: Session,
    codigo: str,
    rifador: Usuario,
    titular: str,
    lista: list[dict[str, Any]],
    cantidad: int,
    precio: int,
    loteria: str,
    sorteo: str,
    creada: str,
    historial: list[tuple[str, str]],
    admin: Usuario,
) -> Rifa:
    """Un combo «Verificada por Clover»: varios premios para una sola persona, cada uno con su factura y su serial. Sin
    póliza, autorización ni pago previo, que en ese nivel no existen."""
    params = niveles.params_de_nivel(catalogo.parametros(db), "verificada")
    lot = catalogo.loteria(db, loteria)
    sorteo_en = datetime.combine(date.fromisoformat(sorteo), lot.hora_sorteo, tzinfo=Z)
    fechas = {hacia: _bog(cuando) for hacia, cuando in historial}
    r = Rifa(
        codigo=codigo,
        rifador_id=rifador.id,
        estado=EstadoRifa.EN_VENTA,
        modo_operador="sin_operador",
        nivel_garantias="verificada",
        es_combo=True,
        quien_paga_gastos="ganador",
        cantidad_boletos=cantidad,
        precio_boleto=precio,
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=catalogo.cierre_de_ventas(db, params, sorteo_en.date()),
        parametros_congelados=params.como_dict(),
        creada_en=_bog(creada, "09:30"),
        enviada_en=fechas["en_revision"],
        publicada_en=fechas["en_venta"],
    )
    db.add(r)
    db.flush()
    for i, p in enumerate(lista, start=1):
        premio = PremioRifa(
            id=uuid.uuid4(),
            rifa_id=r.id,
            orden=i,
            nombre=p["nombre"],
            categoria=p["categoria"],
            descripcion=p["descripcion"],
            valor=p["valor"],
            datos={"nuevo": True},
        )
        db.add(premio)
        db.flush()
        papeles = [
            *(("foto", f"{codigo.lower()}-premio-{i}-foto-{n}.jpg", {}) for n in range(1, 4)),
            (
                "factura",
                muestras.documento(db, rifador, "factura", r, p["nombre"]),
                {"a_nombre_de": titular, "valor": p["valor"]},
            ),
            ("serial", f"serial-premio-{i}.jpg", {"serial": p["serial"]}),
        ]
        for n, (tipo, ref, datos) in enumerate(papeles):
            db.add(
                EvidenciaRifa(
                    rifa_id=r.id,
                    premio_id=premio.id,
                    tipo=tipo,
                    archivo_ref=ref,
                    datos=datos,
                    orden=n,
                    creada_en=r.creada_en,
                )
            )
    premios.sincronizar(db, r)
    _revisada(db, r, admin, fechas["aprobada"])
    anterior = "borrador"
    for hacia, cuando in historial:
        db.add(
            HistorialEstadoRifa(
                rifa_id=r.id,
                desde=anterior,
                hacia=hacia,
                actor_id=admin.id if hacia == "aprobada" else rifador.id,
                ocurrido_en=_bog(cuando),
            )
        )
        anterior = hacia
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) "
            "SELECT :r, g, 'disponible' FROM generate_series(0, :n - 1) g"
        ),
        {"r": r.id, "n": cantidad},
    )
    return r


def _vender(
    db: Session,
    rifa: Rifa,
    numeros: list[int],
    comprador: Usuario,
    cuando: datetime,
    codigo: str | None = None,
) -> None:
    prefijo = "" if obtener_settings().es_produccion else "ENSAYO-"
    for n in numeros:
        db.execute(
            text("UPDATE numeros_rifa SET estado = 'vendido' WHERE rifa_id = :r AND numero = :n"),
            {"r": rifa.id, "n": n},
        )
        db.add(
            Boleto(
                rifa_id=rifa.id,
                numero=n,
                titular_id=comprador.id,
                titular_nombre=f"{comprador.nombres} {comprador.apellidos}",
                titular_nombre_publico=comprador.nombre_publico,
                precio_pagado=rifa.precio_boleto or 0,
                codigo_verificacion=codigo or f"{prefijo}CLV-{n:04d}-{codigo_alfanumerico(4)}",
                estado=EstadoBoleto.VIGENTE,
                emitido_en=cuando,
            )
        )
    db.flush()


def _vender_relleno(
    db: Session,
    rifa: Rifa,
    cantidad: int,
    compradores: list[Usuario],
    excepto: set[int],
    desde: datetime,
    hasta: datetime,
) -> None:
    libres = [n for n in range(rifa.cantidad_boletos or 0) if n not in excepto]
    # Reparto determinista: números salteados para que la cuadrícula se vea poblada en todos los bloques.
    paso = max(len(libres) // cantidad, 1)
    elegidos = libres[::paso][:cantidad]
    if len(elegidos) < cantidad:
        elegidos += [n for n in libres if n not in set(elegidos)][: cantidad - len(elegidos)]
    lapso = (hasta - desde) / max(len(elegidos), 1)
    for i, n in enumerate(sorted(elegidos)):
        _vender(db, rifa, [n], compradores[i % len(compradores)], desde + lapso * i)


def sembrar(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(Rifa)):
        print("La base ya tiene rifas. Usa --reiniciar para empezar de cero.")
        ejemplo = db.scalar(select(Rifa.nivel_garantias).where(Rifa.codigo == "RF-00142"))
        if ejemplo not in (None, niveles.NivelGarantias.VERIFICADA):
            # Sembrada antes de los dos niveles: sus rifas de ejemplo tienen un pago previo y derechos que no van.
            print(
                "OJO: es una base de ejemplo vieja. RF-00142 y otras salen con derechos que no pagan: usa --reiniciar."
            )
        return

    # Equipo del panel (panel/COMUN.md §5)
    andrea = _usuario(db, "andrea.gomez@clover.example", "Andrea", "Gómez", [Rol.ADMINISTRADOR])
    _usuario(db, "julian.torres@clover.example", "Julián", "Torres", [Rol.ADMINISTRADOR])
    _usuario(db, "camila.rios@clover.example", "Camila", "Ríos", [Rol.ADMINISTRADOR])
    _usuario(db, "valentina.ortiz@clover.example", "Valentina", "Ortiz", [Rol.ADMINISTRADOR])
    _usuario(db, "fiscal.01@autoridad.example", "Fiscal", "Uno", [Rol.FISCALIZADOR])

    motos = _rifador(
        db,
        "andres.gomez@ejemplo.com",
        "Motos del Valle S.A.S.",
        "900000000-0",
        "Andrés Gómez",
        "Cali",
        12,
        12,
        "4321",
        "2025-03-03",
    )
    celulares = _rifador(
        db,
        "ventas@celularesdeleje.example",
        "Celulares del Eje S.A.S.",
        "900111222-3",
        "Mónica Arango",
        "Pereira",
        4,
        4,
        "1188",
        "2025-08-12",
    )
    electro = _rifador(
        db,
        "ventas@electrohogarcali.example",
        "Electro Hogar Cali S.A.S.",
        "900333444-5",
        "Jorge Valencia",
        "Cali",
        6,
        6,
        "7744",
        "2025-06-20",
    )

    laura = _usuario(
        db,
        "laura@ejemplo.com",
        "Laura",
        "Restrepo",
        [Rol.COMPRADOR],
        documento="1000004821",
        alias="laura.r",
        celular="+573000000000",
        desde="2026-09-14",
    )
    relleno = [
        _usuario(db, "andres.m@ejemplo.com", "Andrés", "Muñoz", [Rol.COMPRADOR], "1000100745", "andres.m"),
        _usuario(db, "pao.v@ejemplo.com", "Paola", "Vargas", [Rol.COMPRADOR], "1000100318", "pao.v"),
        _usuario(db, "juanca88@ejemplo.com", "Juan Carlos", "Pineda", [Rol.COMPRADOR], "1000100552", "juanca88"),
        _usuario(db, "diana.s@ejemplo.com", "Diana", "Salazar", [Rol.COMPRADOR], "1000100631", "diana.s"),
        _usuario(db, "karen.h@ejemplo.com", "Karen", "Hoyos", [Rol.COMPRADOR], "1000100877", "karen.h"),
    ]

    # RF-00142 · Moto Yamaha MT-03 2027 (rifa/COMUN.md: línea de tiempo de R13)
    moto = _rifa(
        db,
        "RF-00142",
        motos,
        "Moto Yamaha MT-03 2027",
        "Motos",
        "Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre de Motos del Valle "
        "S.A.S. y garantía de fábrica. La entregamos en nuestra sede de Cali.",
        32_000_000,
        1000,
        80_000,
        "medellin",
        "2027-01-15",
        "2026-11-10",
        [
            ("en_revision", "2026-11-10", None),
            ("devuelta", "2026-11-12", "Pedimos la factura legible."),
            ("en_revision", "2026-11-12", "Subiste la factura de nuevo."),
            ("aprobada", "2026-11-13", None),
            ("radicada", "2026-11-14", None),
            ("autorizada", "2026-11-20", None),
            ("en_venta", "2026-11-21", None),
        ],
        andrea,
    )
    _vender(
        db,
        moto,
        [427],
        laura,
        _bog("2026-11-30", "09:12"),
        codigo=("" if obtener_settings().es_produccion else "ENSAYO-") + "CLV-0427-7KQ2",
    )
    _vender_relleno(db, moto, 639, relleno, {427}, _bog("2026-11-21", "08:00"), _bog("2026-11-30", "10:00"))

    iphone = _rifa(
        db,
        "RF-00151",
        celulares,
        "iPhone 17 Pro",
        "Celulares",
        "iPhone 17 Pro de 256 GB, nuevo y sellado, con factura a nombre de Celulares del Eje S.A.S.",
        7_500_000,
        100,
        150_000,
        "manizales",
        "2026-12-02",
        "2026-10-20",
        [
            ("en_revision", "2026-10-20", None),
            ("aprobada", "2026-10-22", None),
            ("radicada", "2026-10-23", None),
            ("autorizada", "2026-10-29", None),
            ("en_venta", "2026-10-30", None),
        ],
        andrea,
    )
    _vender(db, iphone, [37], laura, _bog("2026-11-18", "19:40"))
    _vender_relleno(db, iphone, 87, relleno, {37}, _bog("2026-10-30", "08:00"), _bog("2026-11-29", "20:00"))

    portatil = _rifa(
        db,
        "RF-00183",
        celulares,
        "Portátil 14 pulgadas",
        "Computadores y tecnología",
        "Portátil de 14 pulgadas, 16 GB de memoria y 512 GB de disco, nuevo con factura.",
        4_200_000,
        100,
        50_000,
        "manizales",
        "2026-12-23",
        "2026-11-09",
        [
            ("en_revision", "2026-11-09", None),
            ("aprobada", "2026-11-11", None),
            ("radicada", "2026-11-12", None),
            ("autorizada", "2026-11-17", None),
            ("en_venta", "2026-11-18", None),
        ],
        andrea,
    )
    _vender_relleno(db, portatil, 41, relleno, set(), _bog("2026-11-18", "08:00"), _bog("2026-11-30", "09:00"))

    lavadora = _rifa(
        db,
        "RF-00184",
        electro,
        "Lavadora 20 kg",
        "Electrodomésticos",
        "Lavadora de carga superior de 20 kg, nueva, con factura y garantía de fábrica.",
        2_400_000,
        100,
        45_000,
        "bogota",
        "2027-01-07",
        "2026-11-16",
        [
            ("en_revision", "2026-11-16", None),
            ("aprobada", "2026-11-18", None),
            ("radicada", "2026-11-19", None),
            ("autorizada", "2026-11-24", None),
            ("en_venta", "2026-11-25", None),
        ],
        andrea,
    )
    _vender_relleno(db, lavadora, 23, relleno, set(), _bog("2026-11-25", "08:00"), _bog("2026-11-30", "09:30"))

    en_venta_desde_el_27 = [
        ("en_revision", "2026-11-17", None),
        ("aprobada", "2026-11-19", None),
        ("radicada", "2026-11-20", None),
        ("autorizada", "2026-11-26", None),
        ("en_venta", "2026-11-27", None),
    ]
    audifonos = _rifa(
        db,
        "RF-00185",
        celulares,
        "Audífonos inalámbricos",
        "Celulares",
        "Audífonos inalámbricos con cancelación de ruido, nuevos y sellados, con factura.",
        900_000,
        1000,
        2_000,
        "manizales",
        "2027-01-20",
        "2026-11-17",
        en_venta_desde_el_27,
        andrea,
        compra_minima=5,
    )
    _vender_relleno(db, audifonos, 185, relleno, set(), _bog("2026-11-27", "10:00"), _bog("2026-11-30", "09:40"))
    casco = _rifa(
        db,
        "RF-00186",
        motos,
        "Casco y chaqueta para moto",
        "Motos",
        "Casco integral certificado y chaqueta con protecciones, nuevos, con factura.",
        1_800_000,
        1000,
        4_000,
        "medellin",
        "2027-01-22",
        "2026-11-17",
        en_venta_desde_el_27,
        andrea,
        lugar=("departamento", ["76"]),
        nivel=niveles.NivelGarantias.CINCO_GARANTIAS,
    )
    _vender_relleno(db, casco, 120, relleno, set(), _bog("2026-11-27", "10:00"), _bog("2026-11-30", "09:45"))
    nevera = _rifa(
        db,
        "RF-00187",
        electro,
        "Nevera 300 litros",
        "Electrodomésticos",
        "Nevera no frost de 300 litros, nueva, con factura y garantía de fábrica. Se entrega en Cali.",
        2_100_000,
        100,
        40_000,
        "bogota",
        "2027-01-21",
        "2026-11-17",
        en_venta_desde_el_27,
        andrea,
        lugar=("municipio", ["76001"]),
    )
    _vender_relleno(db, nevera, 18, relleno, set(), _bog("2026-11-27", "10:00"), _bog("2026-11-30", "09:50"))
    combo = _combo(
        db,
        "RF-00188",
        electro,
        "Electro Hogar Cali S.A.S.",
        [
            {
                "nombre": "Nevera no frost de 400 litros",
                "categoria": "Electrodomésticos",
                "descripcion": "Nevera no frost de 400 litros, nueva, con factura y garantía de fábrica.",
                "valor": 3_200_000,
                "serial": "NEV-400-000188",
            },
            {
                "nombre": "Televisor de 65 pulgadas",
                "categoria": "Computadores y tecnología",
                "descripcion": "Televisor 4K de 65 pulgadas, nuevo y sellado, con factura.",
                "valor": 2_900_000,
                "serial": "TV-65-000188",
            },
            {
                "nombre": "Celular de 256 GB",
                "categoria": "Celulares",
                "descripcion": "Celular de 256 GB, nuevo y sellado, con factura.",
                "valor": 4_100_000,
                "serial": "CEL-256-000188",
            },
        ],
        1000,
        20_000,
        "medellin",
        "2027-01-29",
        "2026-10-28",
        [("en_revision", "2026-10-29"), ("aprobada", "2026-11-03"), ("en_venta", "2026-11-24")],
        andrea,
    )
    _vender_relleno(db, combo, 210, relleno, set(), _bog("2026-11-24", "11:00"), _bog("2026-11-30", "09:55"))

    # Recaudo en custodia de lo vendido (un asiento por rifa, para que el libro cuadre con los boletos)
    for r in (moto, iphone, portatil, lavadora, audifonos, casco, nevera, combo):
        total = db.scalar(select(func.coalesce(func.sum(Boleto.precio_pagado), 0)).where(Boleto.rifa_id == r.id))
        pagos.asentar(
            db,
            f"Ventas de {r.codigo} (semilla)",
            [("pasarela_por_cobrar", int(total), 0), ("custodia_compradores", 0, int(total))],
            rifa_id=r.id,
        )

    auditoria.registrar(
        db,
        "semilla.cargada",
        "sistema",
        None,
        None,
        {"rifas": ["RF-00142", "RF-00151", "RF-00183", "RF-00184", "RF-00185", "RF-00186", "RF-00187", "RF-00188"]},
    )
    sembrar_equipo(db)
    db.commit()
    vendidos = db.scalar(select(func.count()).select_from(Boleto).where(Boleto.rifa_id == moto.id))
    print("Semilla cargada.")
    print(f"  Motos del Valle S.A.S. · RF-00142 Moto Yamaha MT-03 2027 · {vendidos} de 1.000 vendidos")
    print(
        "  Laura Restrepo (laura@ejemplo.com) · boleto 0427 ·",
        ("" if obtener_settings().es_produccion else "ENSAYO-") + "CLV-0427-7KQ2",
    )
    print("  Panel: agomez y jtorres (operaciones), crios (finanzas), smejia (moderación), vortiz (cumplimiento),")
    print("         dcardenas (superadministrador), fiscal.01 (fiscalización).")
    print("         Contraseñas de ensayo: credenciales-ensayo.example.env")


def reiniciar() -> None:
    url = obtener_settings().database_url
    modulos.verificar_base(url)
    migraciones.reiniciar(url)
    with nueva_sesion() as db:
        sembrar_todo(db)


def _imprimir(texto: str) -> None:
    """Imprime sin caerse por la codificación de la consola (cp1252 en Windows): lo que no cabe sale como «?»."""
    codificacion = getattr(sys.stdout, "encoding", None) or "utf-8"
    print(texto.encode(codificacion, errors="replace").decode(codificacion, errors="replace"))


def sembrar_extensiones(db: Session) -> None:
    """Datos de ejemplo de los módulos de extensión activos (cada uno idempotente y aditivo)."""
    for m in modulos.activos():
        if m.sembrar_ensayo is not None:
            for linea in m.sembrar_ensayo(db) or []:
                _imprimir(f"[{m.nombre}] {linea}")
            db.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Siembra los datos de ejemplo de Clover.")
    parser.add_argument("--reiniciar", action="store_true", help="Borra toda la base y vuelve a sembrar.")
    parser.add_argument(
        "--equipo", action="store_true", help="Solo crea o ajusta el equipo del panel (roles y contraseñas). Aditivo."
    )
    parser.add_argument(
        "--pendientes",
        action="store_true",
        help="Solo completa los casos pendientes del panel (2 por cola). Aditivo: no toca lo demás.",
    )
    args = parser.parse_args()
    s = obtener_settings()
    if s.es_produccion:
        print("La semilla de ejemplo no se carga en producción.")
        sys.exit(1)
    if args.equipo or args.pendientes:
        with nueva_sesion() as db:
            catalogo.cargar_reloj(db)
            if args.equipo:
                listos = sembrar_equipo(db)
                db.commit()
                print("Equipo del panel listo:", ", ".join(listos))
            if args.pendientes:
                from scripts.sembrar_pendientes import sembrar_pendientes

                for linea in sembrar_pendientes(db):
                    print(linea)
        return
    if args.reiniciar:
        print(f"Reiniciando la base del entorno «{s.entorno.value}»…")
        reiniciar()
    with nueva_sesion() as db:
        catalogo.cargar_reloj(db)
        sembrar(db)
        from scripts.sembrar_pendientes import sembrar_pendientes

        for linea in sembrar_pendientes(db):
            print(linea)
        sembrar_extensiones(db)


if __name__ == "__main__":
    main()
