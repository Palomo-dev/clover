"""Fábricas para preparar datos directamente en la base (sin pasar por la API).

Sirven para que las pruebas de un módulo no dependan de los recorridos de otro: por ejemplo, las de
boletos parten de una rifa ya «en venta» y las de sorteos, de boletos ya vendidos.
"""

import re
import uuid
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.seguridad import codigo_alfanumerico, huella, token_opaco
from app.modulos.acceso.modelos import Rol, Sesion, Usuario, UsuarioRol
from app.modulos.archivos.modelos import Archivo
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoNumero
from app.modulos.catalogo import festivos as calendario
from app.modulos.catalogo import niveles
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.rifadores.modelos import (
    CuentaBancaria,
    EstadoVerificacion,
    PerfilRifador,
    TipoPersona,
    VerificacionIdentidad,
)
from app.modulos.rifas import garantias, reglas
from app.modulos.rifas.modelos import EstadoRifa, ModoPoliza, Rifa, RifaLugar

_contador = {"n": 0}


def _n() -> int:
    _contador["n"] += 1
    return _contador["n"]


def cabeceras(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def sesion_para(db: Session, usuario: Usuario) -> str:
    token = token_opaco()
    db.add(Sesion(usuario_id=usuario.id, token_huella=huella(token), expira_en=reloj.ahora() + timedelta(days=500)))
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
    municipio: str | None = "05001",
) -> tuple[Usuario, str]:
    """`municipio`: el de su registro de jugador; None, sin registro (no se sabe dónde vive)."""
    n = _n()
    u = Usuario(
        correo=correo or f"usuario{n}-{uuid.uuid4().hex[:6]}@ejemplo.com",
        nombres=nombres if datos_completos else None,
        apellidos=apellidos if datos_completos else None,
        correo_confirmado_en=reloj.ahora(),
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
    if datos_completos and municipio and Rol.COMPRADOR in roles:
        registrar_jugador(db, u, municipio=municipio)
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


def fotos_identidad(db: Session, usuario_id: uuid.UUID) -> dict[str, str]:
    """Las tres fotos de una verificación, ya subidas por esa persona."""
    refs = {}
    for c in ("cedula_frente", "cedula_reverso", "selfie"):
        ref = f"ARC-{codigo_alfanumerico(12)}"
        db.add(
            Archivo(
                referencia=ref,
                propietario_id=usuario_id,
                proposito="identidad",
                nombre_original=f"{c}.jpg",
                tipo_contenido="image/jpeg",
                tamano=1024,
                sha256=huella(ref),
                ruta_interna=f"pruebas/{ref}.jpg",
                sensible=True,
            )
        )
        refs[f"{c}_ref"] = ref
    db.flush()
    return refs


def poner_fotos_a_la_verificacion(db: Session) -> None:
    """La única verificación de la base, como si sus fotos se hubieran subido de verdad y no fueran un texto."""
    v = db.scalars(select(VerificacionIdentidad)).one()
    for campo, ref in fotos_identidad(db, v.rifador_id).items():
        setattr(v, campo, ref)
    db.commit()


def ultimo_codigo(cliente: Any, destino: str, canal: str = "correo") -> str:
    """El código más reciente que le llegó a ese contacto (buzón simulado)."""
    for m in cliente.get("/ensayo/buzon", params={"destino": destino, "canal": canal}).json():
        if hallado := re.search(r"\b(\d{6})\b", m["cuerpo"]):
            return hallado.group(1)
    raise AssertionError(f"No llegó ningún código a {destino}")


def registrar_cuenta(cliente: Any, h: dict[str, str], cuerpo: dict[str, Any]) -> Any:
    """R5 completo: revisa la cuenta, pide el código, lo lee y guarda. Si la revisión falla, devuelve esa respuesta."""
    r = cliente.post("/rifador/cuenta-bancaria/codigo", headers=h, json=cuerpo)
    if r.status_code != 201:
        return r
    correo = cliente.get("/usuarios/yo", headers=h).json()["correo"]
    return cliente.put("/rifador/cuenta-bancaria", headers=h, json={**cuerpo, "codigo": ultimo_codigo(cliente, correo)})


def proxima_fecha(dia_semana: int, minimo_dias: int = 31) -> date:
    """El próximo día de esa lotería que no sea festivo: el de un festivo lo corre `catalogo`."""
    d = reloj.hoy_bogota() + timedelta(days=minimo_dias)
    d += timedelta(days=(dia_semana - d.weekday()) % 7)
    while d in calendario.entre(d, d):
        d += timedelta(days=7)
    return d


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
    nivel: str = NivelGarantias.CINCO_GARANTIAS,
    compra_minima: int = 1,
    lugar: tuple[str, list[str]] = ("pais", []),
) -> Rifa:
    """Crea una rifa completa en el estado pedido y, si está en venta o después, su tabla de números. Con
    `cinco_garantias` lleva pagos previos, póliza y autorización; con `verificada`, la revisión del equipo."""
    params = niveles.params_de_nivel(catalogo.parametros(db), nivel)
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
        compra_minima=compra_minima,
        tipo_lugar=lugar[0],
        loteria_codigo=loteria,
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=catalogo.cierre_de_ventas(db, params, fecha),
        poliza_modo=ModoPoliza.ALIADA,
        poliza_aseguradora="Aseguradora aliada",
        poliza_numero="000000",
        poliza_valor_asegurado=valor_premio,
        poliza_vigente_hasta=(sorteo_en + timedelta(days=125)).date(),
        parametros_congelados=params.como_dict(),
    )
    if estado != EstadoRifa.BORRADOR:
        r.nivel_garantias = nivel
    if nivel == NivelGarantias.VERIFICADA:
        r.modo_operador = "sin_operador"
        r.poliza_modo = r.poliza_aseguradora = r.poliza_numero = None
        r.poliza_valor_asegurado = r.poliza_vigente_hasta = None
        if estado != EstadoRifa.BORRADOR:
            r.enviada_en = ahora
    elif estado != EstadoRifa.BORRADOR:
        r.derechos_pagados = previo.derechos
        r.comision_pagada = previo.comision
        r.poliza_pagada = previo.poliza
        r.comprobante_derechos = "000000"
        r.enviada_en = ahora
    if nivel != NivelGarantias.VERIFICADA and estado in (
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
    db.add_all([RifaLugar(rifa_id=r.id, codigo=c) for c in lugar[1]])
    crear_evidencias(db, r)
    if nivel == NivelGarantias.VERIFICADA and estado not in (
        EstadoRifa.BORRADOR,
        EstadoRifa.EN_REVISION,
        EstadoRifa.DEVUELTA,
        EstadoRifa.RECHAZADA,
    ):
        revisar(db, r)
    if con_numeros is None:
        con_numeros = r.publicada_en is not None
    if con_numeros:
        poblar_numeros(db, r)
    db.commit()
    return r


COMPROBACIONES_OK = [
    {"clave": c.clave, "confirmado": True, "nota": "Comparado en dos tiendas en línea." if c.exige_nota else None}
    for c in garantias.COMPROBACIONES
]


def revisar(db: Session, rifa: Rifa) -> None:
    """La revisión del equipo que respalda una rifa «Verificada por Clover»."""
    admin, _ = crear_usuario(db, (Rol.OPERACIONES,), "Julián", "Torres")
    garantias.registrar_revision(db, rifa, admin, COMPROBACIONES_OK)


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


# ---- Combos: varios premios para una sola persona ----------------------------------------------------------------

NEVERA = {
    "nombre": "Nevera Haceb 400 L",
    "categoria": "Electrodomésticos",
    "valor": 3_200_000,
    "serial": {"serial": "NEV4001122"},
}
TELEVISOR = {
    "nombre": 'Televisor Samsung 65"',
    "categoria": "Computadores y tecnología",
    "valor": 2_900_000,
    "serial": {"serial": "TV65889911"},
}
CELULAR = {
    "nombre": "iPhone 17",
    "categoria": "Celulares",
    "valor": 4_100_000,
    "serial": {"imei": "356789104512346"},
}
CARRO = {
    "nombre": "Renault Kwid 2027",
    "categoria": "Carros",
    "valor": 62_000_000,
    "serial": {"vin": "93YRBB00XTJ123456"},
}
APARTAMENTO = {
    "nombre": "Apartamento de 48 m²",
    "categoria": "Vivienda",
    "valor": 180_000_000,
    "datos": {
        "area_m2": 48,
        "habitaciones": 2,
        "barrio": "Valle del Lili",
        "ciudad": "Cali",
        "matricula_inmobiliaria": "370-998877",
        "sin_deudas": True,
    },
}


def papeles_de(premio: dict[str, Any], titular: str = "Motos del Valle S.A.S.") -> list[dict[str, Any]]:
    """Los papeles que un combo le pide a ese premio, todos al día."""
    hoy = reloj.hoy_bogota()
    if premio["categoria"] == "Vivienda":
        return [
            {
                "tipo": "tradicion",
                "archivo_ref": "tradicion.pdf",
                "datos": {
                    "fecha": (hoy - timedelta(days=5)).isoformat(),
                    "a_nombre_de": titular,
                    "sin_limitaciones": True,
                },
            },
            {
                "tipo": "avaluo",
                "archivo_ref": "avaluo.pdf",
                "datos": {
                    "fecha": (hoy - timedelta(days=60)).isoformat(),
                    "valor": premio["valor"],
                    "registro_avaluador": "AVAL-1000",
                },
            },
            {
                "tipo": "paz_y_salvo",
                "archivo_ref": "paz-y-salvo.pdf",
                "datos": {
                    "cubre": ["administracion", "predial"],
                    "vigente_hasta": (hoy + timedelta(days=60)).isoformat(),
                },
            },
        ]
    return [
        {
            "tipo": "factura",
            "archivo_ref": f"factura-{premio['nombre'][:4]}.pdf",
            "datos": {"numero_factura": "FE-1", "a_nombre_de": titular, "valor": premio["valor"]},
        },
        {"tipo": "serial", "archivo_ref": f"serial-{premio['nombre'][:4]}.jpg", "datos": dict(premio["serial"])},
    ]


def crear_combo(db: Session, rifador: Usuario, lista: list[dict[str, Any]], **k: Any) -> Rifa:
    """Una rifa con todos esos premios, ya en el estado pedido (por defecto en venta), con sus papeles."""
    from sqlalchemy import delete, select

    from app.modulos.rifas import premios
    from app.modulos.rifas.modelos import EvidenciaRifa, PremioRifa, estado_premio_de

    total = sum(p["valor"] for p in lista)
    k.setdefault("precio", max(total // 400, 1_000) // 1_000 * 1_000 or 1_000)
    rifa = crear_rifa(db, rifador, valor_premio=total, categoria=lista[0]["categoria"], **k)
    viejo = db.scalar(select(PremioRifa).where(PremioRifa.rifa_id == rifa.id))
    db.execute(delete(EvidenciaRifa).where(EvidenciaRifa.rifa_id == rifa.id))
    db.delete(viejo)
    rifa.es_combo = True
    rifa.quien_paga_gastos = "ganador"
    db.flush()
    for i, p in enumerate(lista, start=1):
        fila = PremioRifa(
            id=uuid.uuid4(),
            rifa_id=rifa.id,
            orden=i,
            nombre=p["nombre"],
            categoria=p["categoria"],
            valor=p["valor"],
            datos=p.get("datos", {}),
            estado=estado_premio_de(rifa),
        )
        db.add(fila)
        db.flush()
        for n in range(1, 4):
            db.add(EvidenciaRifa(rifa_id=rifa.id, premio_id=fila.id, tipo="foto", archivo_ref=f"f{i}-{n}.jpg", orden=n))
        for papel in papeles_de(p):
            db.add(EvidenciaRifa(rifa_id=rifa.id, premio_id=fila.id, orden=0, **papel))
    premios.sincronizar(db, rifa)
    db.commit()
    return rifa


def respaldar(db: Session, rifa: Rifa) -> str:
    """Pone el respaldo de entrega (firmado y activo) a una rifa ya publicada por la fábrica. Devuelve su código RC-…"""
    from app.modulos.respaldo import comun as comun_respaldo
    from app.modulos.respaldo import servicio as respaldos
    from app.modulos.respaldo.modelos import EstadoRespaldo

    if garantias.nivel_de(db, rifa) != NivelGarantias.VERIFICADA:
        rifa.poliza_modo = ModoPoliza.RESPALDO
        rifa.poliza_aseguradora = rifa.poliza_numero = None
        rifa.poliza_valor_asegurado = rifa.poliza_vigente_hasta = None
    r = respaldos.asegurar(db, rifa)
    texto = respaldos.texto_compromiso(db, rifa, r)
    r.compromiso_texto, r.compromiso_huella = texto, respaldos.huella(texto)
    r.compromiso_version = comun_respaldo.VERSION_COMPROMISO
    r.firmado_en, r.firmado_por, r.firmante_nombre = reloj.ahora(), rifa.rifador_id, "Andrés Gómez"
    respaldos.registrar(db, r, EstadoRespaldo.FIRMADO)
    respaldos.activar(db, rifa, None)
    codigo = r.codigo
    db.commit()
    return codigo


def clave_de_firma() -> str:
    """El código de 4 dígitos del último «firma tu compromiso», del buzón de ensayo."""
    import re

    from sqlalchemy import select

    from app.core.db import nueva_sesion
    from app.modulos.acceso.modelos import MensajeSimulado

    with nueva_sesion() as db:
        cuerpo = db.scalar(
            select(MensajeSimulado.cuerpo)
            .where(MensajeSimulado.cuerpo.contains("firmar el respaldo"))
            .order_by(MensajeSimulado.creado_en.desc())
            .limit(1)
        )
    clave = re.search(r" es (\d{4})\.", cuerpo or "")
    assert clave is not None
    return clave.group(1)


def firmar_respaldo(cliente: Any, h: dict[str, str], codigo: str) -> None:
    """Firma el compromiso por la API, con el código de 4 dígitos que llega al correo de ensayo."""
    url = f"/rifador/rifas/{codigo}/respaldo"
    r = cliente.post(f"{url}/codigo", headers=h)
    assert r.status_code == 200, r.text
    r = cliente.post(f"{url}/firma", headers=h, json={"codigo": clave_de_firma(), "acepta": True})
    assert r.status_code == 200, r.text
