"""Fábricas para preparar datos directamente en la base (sin pasar por la API).

Sirven para que las pruebas de un módulo no dependan de los recorridos de otro: por ejemplo, las de
boletos parten de una rifa ya «en venta» y las de sorteos, de boletos ya vendidos.
"""

import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.seguridad import codigo_alfanumerico, huella, token_opaco
from app.modulos.acceso.modelos import Rol, Sesion, Usuario, UsuarioRol
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoNumero
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.rifadores.modelos import CuentaBancaria, EstadoVerificacion, PerfilRifador, TipoPersona
from app.modulos.rifas import reglas
from app.modulos.rifas.modelos import EstadoRifa, ModoPoliza, Rifa

_contador = {"n": 0}


def _n() -> int:
    _contador["n"] += 1
    return _contador["n"]


def cabeceras(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def sesion_para(db: Session, usuario: Usuario) -> str:
    token = token_opaco()
    db.add(Sesion(usuario_id=usuario.id, token_huella=huella(token), expira_en=reloj.ahora() + timedelta(days=400)))
    db.commit()
    return token


def crear_usuario(
    db: Session,
    roles: tuple[str, ...] = (Rol.COMPRADOR,),
    nombres: str | None = "Laura",
    apellidos: str | None = "Restrepo",
    correo: str | None = None,
    documento: str | None = None,
    datos_completos: bool = True,
) -> tuple[Usuario, str]:
    n = _n()
    u = Usuario(
        correo=correo or f"usuario{n}-{uuid.uuid4().hex[:6]}@ejemplo.com",
        nombres=nombres if datos_completos else None,
        apellidos=apellidos if datos_completos else None,
    )
    if datos_completos:
        ahora = reloj.ahora()
        u.tipo_documento = "cc"
        u.numero_documento = documento or f"10000{n:05d}"
        u.mayor_de_edad_declarado_en = ahora
        u.terminos_aceptados_en = ahora
        u.datos_autorizados_en = ahora
    u.roles = [UsuarioRol(rol=r) for r in roles]
    db.add(u)
    db.flush()
    if datos_completos and Rol.COMPRADOR in roles:
        registrar_jugador(db, u)
    db.commit()
    return u, sesion_para(db, u)


def registrar_jugador(db: Session, u: Usuario, **cambios: Any) -> DatosJugador:
    """Registro de jugador completo (Coljuegos §3.3.2.1) con los datos de la cuenta; Medellín por omisión."""
    from app.modulos.jugadores.modelos import DatosJugador

    partes_n = (u.nombres or "Laura").split(" ", 1)
    partes_a = (u.apellidos or "Restrepo").split(" ", 1)
    datos = {
        "tipo_documento": u.tipo_documento or "cc",
        "numero_documento": u.numero_documento or f"10000{_n():05d}",
        "primer_nombre": partes_n[0].upper(),
        "segundo_nombre": partes_n[1].upper() if len(partes_n) > 1 else None,
        "primer_apellido": partes_a[0].upper(),
        "segundo_apellido": partes_a[1].upper() if len(partes_a) > 1 else None,
        "genero": "femenino",
        "fecha_nacimiento": date(1994, 5, 17),
        "nacimiento_municipio": "05001",
        "expedicion_fecha": date(2012, 6, 1),
        "expedicion_municipio": "05001",
        "correo": u.correo or f"jugador{_n()}@ejemplo.com",
        "celular": f"+57300{_n():07d}",
        "municipio": "05001",
        "origenes": {},
        "confirmado_en": reloj.ahora(),
        **cambios,
    }
    d = DatosJugador(usuario_id=u.id, **datos)
    db.add(d)
    db.flush()
    return d


def crear_admin(db: Session, nombres: str = "Andrea", apellidos: str = "Gómez") -> tuple[Usuario, str]:
    return crear_usuario(db, (Rol.ADMINISTRADOR,), nombres, apellidos)


def crear_fiscalizador(db: Session) -> tuple[Usuario, str]:
    return crear_usuario(db, (Rol.FISCALIZADOR,), "Fiscal", "Uno")


def crear_rifador(
    db: Session,
    nombre_titular: str = "Motos del Valle S.A.S.",
    verificado: bool = True,
    con_cuenta: bool = True,
) -> tuple[Usuario, str]:
    u, token = crear_usuario(db, (Rol.RIFADOR,), "Andrés", "Gómez")
    perfil = PerfilRifador(
        usuario_id=u.id,
        tipo_persona=TipoPersona.JURIDICA,
        nombre_titular=nombre_titular,
        nit=f"900{_n():06d}-0",
        representante_nombre="Andrés Gómez",
        documento_numero="1000000000",
        ciudad="Cali",
        estado_verificacion=EstadoVerificacion.APROBADA if verificado else EstadoVerificacion.SIN_ENVIAR,
        verificado_en=reloj.ahora() if verificado else None,
    )
    db.add(perfil)
    db.flush()
    if con_cuenta:
        db.add(
            CuentaBancaria(
                rifador_id=u.id,
                banco="Banco Ejemplo",
                tipo="corriente",
                ultimos4="4321",
                boveda_ref=f"BOV-SIM-{codigo_alfanumerico(8)}",
                titular=nombre_titular,
                certificacion_ref="certificacion-bancaria.pdf",
                confirmada=True,
            )
        )
    db.commit()
    return u, token


def proxima_fecha(dia_semana: int, minimo_dias: int = 31) -> date:
    d = reloj.hoy_bogota() + timedelta(days=minimo_dias)
    return d + timedelta(days=(dia_semana - d.weekday()) % 7)


def crear_rifa(
    db: Session,
    rifador: Usuario,
    estado: str = EstadoRifa.EN_VENTA,
    cantidad: int = 1000,
    precio: int = 80_000,
    valor_premio: int = 32_000_000,
    loteria: str = "medellin",
    fecha_sorteo: date | None = None,
    nombre: str = "Moto Yamaha MT-03 2027",
    categoria: str = "Motos",
    con_numeros: bool | None = None,
) -> Rifa:
    """Crea una rifa completa en el estado pedido, con pagos previos y, si está en venta o después,
    su tabla de números."""
    params = catalogo.parametros(db)
    lot = catalogo.loteria(db, loteria)
    fecha = fecha_sorteo or proxima_fecha(lot.dia_semana)
    sorteo_en = reloj.en_bogota(fecha, lot.hora_sorteo)
    previo = reglas.pago_previo(params, cantidad, precio, valor_premio)
    ahora = reloj.ahora()
    r = Rifa(
        rifador_id=rifador.id,
        estado=estado,
        modo_operador="simulado",
        nombre_premio=nombre,
        categoria=categoria,
        descripcion=f"{nombre}, nuevo, con factura a nombre del rifador.",
        valor_premio=valor_premio,
        cantidad_boletos=cantidad,
        precio_boleto=precio,
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=sorteo_en - timedelta(hours=params.cierre_ventas_horas_antes),
        poliza_modo=ModoPoliza.ALIADA,
        poliza_aseguradora="Aseguradora aliada",
        poliza_numero="000000",
        poliza_valor_asegurado=valor_premio,
        poliza_vigente_hasta=(sorteo_en + timedelta(days=125)).date(),
        parametros_congelados=params.como_dict(),
    )
    if estado != EstadoRifa.BORRADOR:
        r.derechos_pagados = previo.derechos
        r.comision_pagada = previo.comision
        r.poliza_pagada = previo.poliza
        r.comprobante_derechos = "000000"
        r.enviada_en = ahora
    if estado in (
        EstadoRifa.AUTORIZADA,
        EstadoRifa.EN_VENTA,
        EstadoRifa.VENTAS_CERRADAS,
        EstadoRifa.SORTEADA,
        EstadoRifa.GANADOR_NO_VENDIDO,
    ):
        r.radicado = "RAD-SIM-PRUEBA"
        r.numero_autorizacion = "Res. 0000 de 2026"
        r.autorizada_en = ahora
    if estado in (
        EstadoRifa.EN_VENTA,
        EstadoRifa.VENTAS_CERRADAS,
        EstadoRifa.SORTEADA,
        EstadoRifa.GANADOR_NO_VENDIDO,
    ):
        r.publicada_en = ahora
    db.add(r)
    db.flush()
    crear_evidencias(db, r)
    if con_numeros is None:
        con_numeros = r.publicada_en is not None
    if con_numeros:
        poblar_numeros(db, r)
    db.commit()
    return r


def poblar_numeros(db: Session, rifa: Rifa) -> None:
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) "
            "SELECT :r, g, 'disponible' FROM generate_series(0, :n - 1) g ON CONFLICT DO NOTHING"
        ),
        {"r": rifa.id, "n": rifa.cantidad_boletos},
    )


def vender(db: Session, rifa: Rifa, numeros: list[int], comprador: Usuario) -> list[Boleto]:
    """Marca números como vendidos y emite sus boletos, sin pasar por reserva ni pasarela."""
    salida = []
    for numero in numeros:
        db.execute(
            text("UPDATE numeros_rifa SET estado = :e WHERE rifa_id = :r AND numero = :n"),
            {"e": EstadoNumero.VENDIDO.value, "r": rifa.id, "n": numero},
        )
        b = Boleto(
            rifa_id=rifa.id,
            numero=numero,
            titular_id=comprador.id,
            titular_nombre=f"{comprador.nombres} {comprador.apellidos}",
            titular_nombre_publico=comprador.nombre_publico,
            precio_pagado=rifa.precio_boleto or 0,
            codigo_verificacion=f"ENSAYO-CLV-{numero:04d}-{codigo_alfanumerico(4)}",
            estado=EstadoBoleto.VIGENTE,
            emitido_en=reloj.ahora(),
        )
        db.add(b)
        salida.append(b)
    db.commit()
    return salida


def vender_masivo(db: Session, rifa: Rifa, cantidad: int, comprador: Usuario, excepto: set[int] | None = None) -> int:
    """Vende los primeros `cantidad` números (salvo `excepto`) en una sola sentencia."""
    excepto = excepto or set()
    numeros = [n for n in range(rifa.cantidad_boletos or 0) if n not in excepto][:cantidad]
    db.execute(
        text("UPDATE numeros_rifa SET estado = 'vendido' WHERE rifa_id = :r AND numero = ANY(:ns)"),
        {"r": rifa.id, "ns": numeros},
    )
    db.execute(
        text(
            "INSERT INTO boletos (id, rifa_id, numero, titular_id, titular_nombre, titular_nombre_publico, "
            "precio_pagado, codigo_verificacion, estado, emitido_en) "
            "SELECT gen_random_uuid(), :r, n, :t, :nombre, :pub, :precio, "
            "'ENSAYO-CLV-' || lpad(n::text, 4, '0') || '-' || substr(md5(random()::text), 1, 4), 'vigente', now() "
            "FROM unnest(CAST(:ns AS integer[])) n"
        ),
        {
            "r": rifa.id,
            "t": comprador.id,
            "nombre": f"{comprador.nombres} {comprador.apellidos}",
            "pub": comprador.nombre_publico,
            "precio": rifa.precio_boleto,
            "ns": numeros,
        },
    )
    db.commit()
    return len(numeros)


def ir_a(instante: datetime) -> None:
    """Adelanta el reloj del sistema hasta `instante` (solo en pruebas)."""
    reloj.fijar_desplazamiento(timedelta(0))
    reloj.fijar_desplazamiento(instante - reloj.ahora())


def en_bogota(d: date, h: str) -> datetime:
    return reloj.en_bogota(d, time.fromisoformat(h))


def datos(**k: Any) -> dict[str, Any]:
    return k


def crear_evidencias(db: Session, rifa: Rifa) -> None:
    """Fotos, factura a nombre del titular, serial y prueba de propiedad: lo que A4 exige para aprobar."""
    from app.modulos.rifadores.modelos import PerfilRifador
    from app.modulos.rifas.modelos import EvidenciaRifa

    perfil = db.get(PerfilRifador, rifa.rifador_id)
    titular = perfil.nombre_titular if perfil else "Motos del Valle S.A.S."
    piezas = [("foto", f"foto-{i}.jpg", {}) for i in range(1, 4)] + [
        ("factura", "factura.pdf", {"numero": "000000", "a_nombre_de": titular, "valor": rifa.valor_premio}),
        ("serial", "serial.jpg", {"serial": "00000000000000000"}),
        ("propiedad", "propiedad.pdf", {}),
    ]
    for orden, (tipo, ref, datos) in enumerate(piezas):
        db.add(EvidenciaRifa(rifa_id=rifa.id, tipo=tipo, archivo_ref=ref, datos=datos, orden=orden))
    db.flush()
