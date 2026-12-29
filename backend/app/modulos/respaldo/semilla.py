"""Ejemplo de desarrollo: un respaldo en cada estado, con el mismo recorrido que hace la API. Idempotente y aditiva.

RF-00188  activo (el combo de Electro Hogar)      RF-00195  en uso: falta hablar con el rifador
RF-00189  falta la firma                          RF-00196  en uso: la compra espera a la segunda persona
RF-00190  firmado, se activa al publicar          RF-00197  compra aprobada, con entrega agendada
RF-00191  pasa el tope y pidió hablar             RF-00198  lo entregó Clover y el rifador le debe al fondo
RF-00192  pasa el tope, con póliza por revisar    RF-00199  anulado: la rifa se canceló
RF-00193  por vencer                              RF-00194  cerrado: el rifador entregó

Con las dos que el rifador entregó se ven los pagos: RF-00182 fue el primero de Electro Hogar y lo aprobó una persona;
el de RF-00194 está todo en verde y sale solo a las 6:00 p. m. del día hábil que toca.
"""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.catalogo import niveles
from app.modulos.catalogo import servicio as catalogo
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifadores import boveda
from app.modulos.rifadores.modelos import (
    CuentaBancaria,
    EstadoVerificacion,
    PerfilRifador,
    TipoPersona,
)
from app.modulos.rifas import ciclo
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, HistorialEstadoRifa, Rifa

MOROSO = "Distribuciones Aurora S.A.S."
SORTEADAS = {EstadoRifa.SORTEADA}


@contextmanager
def hace(**tiempo: float) -> Iterator[None]:
    """Lo de adentro pasa en el pasado, para que las fechas y los plazos queden de verdad."""
    antes = reloj.desplazamiento()
    reloj.fijar_desplazamiento(antes - timedelta(**tiempo))
    try:
        yield
    finally:
        reloj.fijar_desplazamiento(antes)


def _persona(db: Session, correo: str) -> Usuario | None:
    return db.scalar(select(Usuario).where(Usuario.correo == correo))


def _rifador(db: Session, titular: str) -> Usuario | None:
    return db.scalar(
        select(Usuario)
        .join(PerfilRifador, PerfilRifador.usuario_id == Usuario.id)
        .where(PerfilRifador.nombre_titular == titular)
    )


def _moroso(db: Session, base: Usuario) -> Usuario:
    from app.modulos.acceso.modelos import Rol, UsuarioRol

    ya = _rifador(db, MOROSO)
    if ya is not None:
        return ya
    ahora = reloj.ahora() - timedelta(days=200)
    u = Usuario(
        correo="ventas@aurora.example",
        nombres="Hernán",
        apellidos="Duque",
        tipo_documento="cc",
        numero_documento="1000100999",
        mayor_de_edad_declarado_en=ahora,
        terminos_aceptados_en=ahora,
        datos_autorizados_en=ahora,
        creado_en=ahora,
    )
    u.roles = [UsuarioRol(rol=Rol.RIFADOR)]
    db.add(u)
    db.flush()
    db.add(
        PerfilRifador(
            usuario_id=u.id,
            tipo_persona=TipoPersona.JURIDICA,
            nombre_titular=MOROSO,
            nit="900777888-1",
            representante_nombre="Hernán Duque",
            documento_numero="1000100999",
            certificado_camara_ref="certificado-camara.pdf",
            ciudad="Medellín",
            estado_verificacion=EstadoVerificacion.APROBADA,
            verificado_en=ahora,
            creado_en=ahora,
        )
    )
    db.flush()
    db.add(
        CuentaBancaria(
            rifador_id=u.id,
            banco="Banco Ejemplo",
            tipo="corriente",
            ultimos4="9012",
            boveda_ref=boveda.guardar(db, u.id, "000000009012"),
            titular=MOROSO,
            certificacion_ref="certificacion-bancaria.pdf",
            confirmada=True,
            creada_en=ahora,
        )
    )
    db.flush()
    return u


def _revisar(db: Session, r: Rifa, cuando: datetime) -> None:
    """Lo que comprobó quien la aprobó. Sin esto el sello no puede decir «Verificada por Clover»."""
    from app.modulos.rifas import garantias

    quien = _persona(db, "andrea.gomez@clover.example") or _persona(db, "daniel.cardenas@clover.example")
    if quien is None:
        return
    hechas = [
        {
            "clave": x.clave,
            "confirmado": True,
            "nota": "Comparado con el precio de dos tiendas en línea." if x.base.exige_nota else None,
        }
        for x in garantias.puntos(db, r)
    ]
    garantias.registrar_revision(db, r, quien, hechas).revisada_en = cuando


def _papeles(db: Session, r: Rifa, rifador: Usuario) -> None:
    """La factura a nombre del rifador y el serial: sin ellos el equipo no la habría aprobado."""
    from scripts import muestras

    perfil = db.get(PerfilRifador, rifador.id)
    titular = perfil.nombre_titular if perfil else f"{rifador.nombres} {rifador.apellidos}"
    factura = muestras.documento(db, rifador, "factura", r, f"A nombre de {titular}")
    datos = {"a_nombre_de": titular, "valor": r.valor_premio}
    db.add(EvidenciaRifa(rifa_id=r.id, tipo="factura", archivo_ref=factura, datos=datos, orden=0))
    db.add(
        EvidenciaRifa(
            rifa_id=r.id, tipo="serial", archivo_ref="serial.jpg", datos={"serial": f"SER-{r.codigo[-5:]}"}, orden=1
        )
    )
    db.flush()


def rifa(
    db: Session,
    codigo: str,
    rifador: Usuario,
    nombre: str,
    categoria: str,
    valor: int,
    estado: EstadoRifa,
    sorteo_en: datetime | None = None,
    precio: int = 50_000,
    vendidos: int = 0,
    ganador: Usuario | None = None,
) -> Rifa:
    """Una rifa «Verificada por Clover» de 100 boletos, con sus ventas en el libro y, si se sorteó, con ganador."""
    from app.modulos.pagos import servicio as pagos
    from app.modulos.sorteos import servicio as sorteos
    from app.modulos.sorteos.modelos import EstadoSorteo, ReporteVentas, ResultadoSorteo, Sorteo

    params = niveles.params_de_nivel(catalogo.parametros(db), "verificada")
    lot = catalogo.loteria(db, "medellin")
    ahora = reloj.ahora()
    if sorteo_en is None:
        dia = reloj.hoy_bogota() + timedelta(days=35)
        dia += timedelta(days=(lot.dia_semana - dia.weekday()) % 7)
        sorteo_en = reloj.en_bogota(dia, lot.hora_sorteo)
    publicada = estado not in (EstadoRifa.APROBADA, EstadoRifa.EN_REVISION)
    inicio = min(ahora, sorteo_en) - timedelta(days=30 if publicada else 0)
    while ciclo.cupo_mes(db, rifador.id, inicio - timedelta(days=4), "verificada").restantes == 0:  # máximo 2 al mes
        inicio -= timedelta(days=31)
    r = Rifa(
        codigo=codigo,
        rifador_id=rifador.id,
        estado=estado,
        modo_operador="sin_operador",
        nivel_garantias="verificada",
        nombre_premio=nombre,
        categoria=categoria,
        descripcion=f"{nombre}, nuevo y con factura. Ejemplo de desarrollo.",
        valor_premio=valor,
        cantidad_boletos=100,
        precio_boleto=precio,
        loteria_codigo="medellin",
        fecha_sorteo=sorteo_en,
        cierre_ventas_en=catalogo.cierre_de_ventas(db, params, sorteo_en.date()),
        parametros_congelados=params.como_dict(),
        creada_en=inicio - timedelta(days=5),
        enviada_en=inicio - timedelta(days=4),
        publicada_en=inicio if publicada else None,
    )
    db.add(r)
    db.flush()
    _papeles(db, r, rifador)
    if estado != EstadoRifa.EN_REVISION:
        _revisar(db, r, inicio - timedelta(days=3))
    anterior = "borrador"
    pasos = ["en_revision", "aprobada", *(["en_venta"] if publicada else [])]
    if estado not in (EstadoRifa.APROBADA, EstadoRifa.EN_VENTA):
        pasos += ["ventas_cerradas"] if estado in SORTEADAS else []
        pasos.append(str(estado))
    for i, hacia in enumerate(pasos):
        cuando = inicio - timedelta(days=4) + timedelta(days=i)
        db.add(HistorialEstadoRifa(rifa_id=r.id, desde=anterior, hacia=hacia, actor_id=rifador.id, ocurrido_en=cuando))
        anterior = hacia
    if not publicada:
        return r
    db.execute(
        text(
            "INSERT INTO numeros_rifa (rifa_id, numero, estado) SELECT :r, g, "
            "CASE WHEN g < :v THEN 'vendido' ELSE 'disponible' END FROM generate_series(0, 99) g"
        ),
        {"r": r.id, "v": vendidos},
    )
    gente = [
        *([ganador] if ganador else []),
        *db.scalars(select(Usuario).where(Usuario.numero_documento.like("1000100%"), Usuario.id != rifador.id)),
    ]
    boletos = []
    pagados = [
        Pago(
            id=uuid.uuid4(),
            referencia=f"PG-SEM{codigo[-5:]}{n:02d}",
            tipo=TipoPago.COMPRA_BOLETOS,
            estado=EstadoPago.APROBADO,
            monto=precio,
            medio="tarjeta",
            pagador_id=(ganador if ganador is not None and n == 27 else gente[(n + 1) % len(gente)]).id,
            rifa_id=r.id,
            pasarela="simulada",
            referencia_pasarela=f"SIM-SEM{codigo[-5:]}{n:02d}",
            creado_en=inicio + timedelta(hours=n + 1),
            resuelto_en=inicio + timedelta(hours=n + 1),
        )
        for n in range(vendidos)
    ]
    db.add_all(pagados)
    db.flush()
    for n in range(vendidos):
        titular = ganador if ganador is not None and n == 27 else gente[(n + 1) % len(gente)]
        assert titular is not None
        boletos.append(
            Boleto(
                rifa_id=r.id,
                numero=n,
                titular_id=titular.id,
                titular_nombre=f"{titular.nombres} {titular.apellidos}",
                titular_nombre_publico=titular.nombre_publico,
                precio_pagado=precio,
                codigo_verificacion=f"ENSAYO-CLV-{n:04d}-R{codigo[-3:]}",
                estado=EstadoBoleto.VIGENTE,
                pago_id=pagados[n].id,
                emitido_en=inicio + timedelta(hours=n + 1),
            )
        )
    db.add_all(boletos)
    db.flush()
    recaudo = vendidos * precio
    if recaudo:
        pagos.asentar(
            db,
            f"Ventas de {codigo} (semilla)",
            [("pasarela_por_cobrar", recaudo, 0), ("custodia_compradores", 0, recaudo)],
            rifa_id=r.id,
        )
    if estado not in SORTEADAS:
        return r
    r.ventas_cerradas_en = r.cierre_ventas_en
    db.add(
        ReporteVentas(
            rifa_id=r.id,
            emitidos=100,
            vendidos=vendidos,
            no_vendidos=100 - vendidos,
            anulados=0,
            recaudo=recaudo,
            radicado_operador=None,
            generado_en=r.cierre_ventas_en,
        )
    )
    quien = _persona(db, "daniel.cardenas@clover.example")
    db.add(
        Sorteo(
            rifa_id=r.id,
            intento=1,
            loteria_codigo="medellin",
            fecha_sorteo=sorteo_en,
            cifras=2,
            regla=catalogo.regla_para(params, 100),
            estado=EstadoSorteo.CONFIRMADO,
            numero_premio_mayor="5427",
            serie="117",
            numero_ganador=27,
            resultado=ResultadoSorteo.GANADOR_VENDIDO,
            boleto_ganador_id=boletos[27].id,
            confirmado_por=quien.id if quien else None,
            confirmado_en=sorteo_en + timedelta(minutes=41),
        )
    )
    db.flush()
    sorteos.resolver_boletos(db, r.id, boletos[27].id)  # como al confirmar: uno gana y los demás no
    return r


def _firmar(db: Session, r: Rifa) -> Any:
    from app.modulos.respaldo import comun, servicio

    x = servicio.asegurar(db, r)
    perfil = db.get(PerfilRifador, r.rifador_id)
    x.compromiso_texto = servicio.texto_compromiso(db, r, x)
    x.compromiso_huella, x.compromiso_version = servicio.huella(x.compromiso_texto), comun.VERSION_COMPROMISO
    x.firmado_en, x.firmado_por = reloj.ahora(), r.rifador_id
    x.firmante_nombre = (perfil.representante_nombre or perfil.nombre_titular) if perfil else None
    servicio.registrar(db, x, servicio.R.FIRMADO, db.get(Usuario, r.rifador_id))
    return x


def _activar(db: Session, r: Rifa) -> None:
    from app.modulos.respaldo import servicio

    _firmar(db, r)
    servicio.activar(db, r, db.get(Usuario, r.rifador_id))


def _verificada(db: Session, r: Rifa, ganador: Usuario) -> Any:
    """La entrega de una rifa sorteada, con la identidad de quien ganó aprobada: desde aquí corre el plazo."""
    from app.modulos.dinero_entrega import entregas

    e = entregas.asegurar_entrega(db, r)
    assert e is not None
    db.commit()
    entregas.enviar_verificacion(
        db,
        ganador,
        e.boleto_id,
        {
            "cedula_frente_ref": "frente.jpg",
            "cedula_reverso_ref": "reverso.jpg",
            "selfie_ref": "selfie.jpg",
            "biometria_autorizada": True,
            "escenario": "aprobada",
        },
    )
    db.refresh(e)
    return e


def _sorteada(db: Session, codigo: str, rifador: Usuario, ganador: Usuario, dias: int, **k: Any) -> tuple[Rifa, Any]:
    """Sorteada hace `dias` días, con respaldo activo desde antes. Quien ganó verificó su identidad al otro día."""
    sorteo = reloj.ahora() - timedelta(days=dias)
    with hace(days=dias + 30):
        r = rifa(db, codigo, rifador, estado=EstadoRifa.SORTEADA, sorteo_en=sorteo, ganador=ganador, **k)
        _activar(db, r)
        db.commit()
    with hace(days=dias - 1):
        e = _verificada(db, r, ganador)
    return r, e


def _entregada(db: Session, r: Rifa, e: Any, ganador: Usuario, operaciones: Usuario, antes: int = 0) -> None:
    """El rifador entregó: propuesta, aceptación, declaración, acta con el código y revisión del equipo."""
    from app.modulos.dinero_entrega import entregas

    rifador = db.get(Usuario, r.rifador_id)
    assert rifador is not None
    with hace(days=6 + antes):
        fecha = reloj.hoy_bogota() + timedelta(days=2)
        entregas.proponer_rifador(
            db,
            rifador,
            r.codigo,
            {
                "fecha": fecha,
                "franja": "09:00-12:00",
                "lugar": "Calle 10 # 5-20, Cali",
                "quien_entrega": "Jorge Valencia",
                "telefono": "3000000000",
            },
        )
        entregas.aceptar_ganador(db, ganador, e.boleto_id, {"direccion": "Carrera 1 # 2-3, Cali"})
        entregas.subir_declaracion_ganador(db, ganador, e.boleto_id, "declaracion.pdf")
    with hace(days=3 + antes):
        clave = entregas.generar_codigo(db, ganador, e.boleto_id)["codigo"]
        entregas.registrar_acta(
            db,
            rifador,
            r.codigo,
            {
                "serial": "LAV-20-000194",
                "foto_premio_ref": "foto-premio.jpg",
                "tarjeta_propiedad_ref": None,
                "firma_entrega_ref": "firma-entrega.png",
                "firma_recibe_ref": "firma-recibe.png",
                "declaracion_rifador_aceptada": True,
                "autoriza_fotos": True,
                "codigo_verificacion": clave,
            },
        )
    with hace(days=2 + antes):
        puntos = ("acta_nombre_boleto", "acta_firmas", "declaracion_firmada", "fecha_entrega", "serial_factura")
        entregas.cerrar(db, operaciones, r.codigo, True, dict.fromkeys(puntos, True))


def _liquidar(db: Session, r: Rifa, finanzas: Usuario) -> None:
    """Liquidada y conciliada contra el corte de ese día: solo falta pagarle al rifador."""
    from app.modulos.dinero_entrega import conciliacion
    from app.modulos.sorteos import servicio as sorteos

    sorteos.liquidar(db, r.codigo, finanzas)
    conciliacion.leer_corte(db, None)
    db.commit()
    conciliacion.conciliar(db, finanzas, r.codigo)


def _pagar(db: Session, r: Rifa, pide: Usuario, aprueba: Usuario) -> None:
    from app.modulos.dinero_entrega import desembolsos
    from app.modulos.dinero_entrega.modelos import Desembolso

    desembolsos.asegurar(db, r)
    db.commit()
    d = db.scalar(select(Desembolso).where(Desembolso.rifa_id == r.id))
    assert d is not None
    if d.estado == "por_pedir":
        desembolsos.pedir(db, pide, r.codigo)
    desembolsos.aprobar(db, aprueba, r.codigo, {"revisado": True})
    db.refresh(d)
    desembolsos.aplicar_aviso_banco(db, {"referencia": d.referencia_banco, "resultado": "pagada", "valor": d.valor})
    db.commit()


def _aporte(db: Session, pide: Usuario, aprueba: Usuario) -> None:
    from app.modulos.aprobaciones import servicio as aprobaciones
    from app.modulos.respaldo import fondo

    if fondo.saldo(db) >= 20_000_000:
        return
    datos = {"valor": 20_000_000, "referencia": "TRF-SEMILLA-RESPALDO"}
    ap = aprobaciones.pedir(db, pide, fondo.ACCION_APORTE, "fondo", "aporte_inicial", "Primer aporte al fondo.", datos)
    aprobaciones.aprobar(db, aprueba, str(ap.id), "Semilla de desarrollo")


def ensayo(db: Session) -> list[str]:
    from app.modulos.dinero_entrega import desembolsos_automaticos, entregas
    from app.modulos.respaldo import casos, servicio

    if db.scalar(select(Rifa.id).where(Rifa.codigo == "RF-00199")) is not None:
        return ["Los respaldos de ejemplo ya existen."]
    motos, electro = _rifador(db, "Motos del Valle S.A.S."), _rifador(db, "Electro Hogar Cali S.A.S.")
    laura = _persona(db, "laura@ejemplo.com")
    andrea, camila, valentina, daniel = (
        _persona(db, f"{x}@clover.example")
        for x in ("andrea.gomez", "camila.rios", "valentina.ortiz", "daniel.cardenas")
    )
    if not (motos and electro and laura and andrea and camila and valentina and daniel):
        return ["Falta la semilla del núcleo: no se sembraron respaldos."]
    aurora = _moroso(db, electro)

    combo = db.scalar(select(Rifa).where(Rifa.codigo == "RF-00188"))
    if combo is not None and servicio.de_rifa(db, combo.id) is None:
        with hace(days=20):
            _activar(db, combo)
    aprobada = EstadoRifa.APROBADA
    servicio.asegurar(db, rifa(db, "RF-00189", motos, "Casco integral", "Motos", 900_000, aprobada, precio=20_000))
    _firmar(db, rifa(db, "RF-00190", motos, "Chaqueta para moto", "Motos", 1_200_000, aprobada, precio=25_000))
    cara = rifa(db, "RF-00191", motos, "Moto de alto cilindraje", "Motos", 68_000_000, aprobada, precio=1_200_000)
    servicio.asegurar(db, cara)
    con_poliza = rifa(db, "RF-00192", motos, "Cuatrimoto", "Motos", 60_000_000, aprobada, precio=1_000_000)
    x = servicio.asegurar(db, con_poliza)
    db.commit()
    servicio.pedir_tope(db, motos, cara.codigo)
    assert con_poliza.fecha_sorteo is not None
    servicio.subir_poliza(
        db,
        motos,
        con_poliza.codigo,
        {
            "aseguradora": "Aseguradora de ejemplo",
            "numero": "000000",
            "valor_asegurado": 60_000_000,
            "vigente_hasta": (con_poliza.fecha_sorteo + timedelta(days=200)).date(),
            "documento_ref": "poliza-ejemplo.pdf",
        },
    )
    with hace(days=12):
        cancelada = rifa(
            db, "RF-00199", electro, "Horno", "Electrodomésticos", 800_000, EstadoRifa.CANCELADA, precio=20_000
        )
        x = _firmar(db, cancelada)
        servicio.registrar(db, x, servicio.R.ACTIVO)
        x.activado_en = reloj.ahora()
        servicio.registrar(db, x, servicio.R.ANULADO, andrea, {"motivo": "rifa_cancelada"})
        db.commit()

    linea = {"categoria": "Electrodomésticos", "vendidos": 60}
    _sorteada(db, "RF-00193", electro, laura, 28, nombre="Aire acondicionado", valor=2_600_000, **linea)
    r, e = _sorteada(db, "RF-00194", electro, laura, 15, nombre="Lavadora de 18 kg", valor=1_900_000, **linea)
    _entregada(db, r, e, laura, andrea)
    primera, e = _sorteada(
        db, "RF-00182", electro, laura, 24, nombre="Freidora de aire", valor=600_000, precio=15_000, **linea
    )
    _entregada(db, primera, e, laura, andrea, antes=8)
    cuenta = db.scalar(select(CuentaBancaria).where(CuentaBancaria.rifador_id == electro.id))
    if cuenta is not None:
        cuenta.creada_en = min(cuenta.creada_en, reloj.ahora() - timedelta(days=120))
    with hace(days=7):
        _liquidar(db, primera, camila)
        _pagar(db, primera, camila, daniel)
    _liquidar(db, r, camila)
    desembolsos_automaticos.programar_pendientes(db)

    pedido = {"motivo": "no_entregado", "detalle": "No contesta desde hace una semana.", "direccion": "Calle 1 # 2-3"}
    marcadas = {"mismo_o_equivalente": True, "rifador_no_entrego": True}
    _aporte(db, camila, valentina)
    for codigo, nombre, valor, vendidos in (
        ("RF-00195", "Televisor de 50 pulgadas", 1_800_000, 70),
        ("RF-00196", "Nevera de 250 litros", 2_200_000, 80),
        ("RF-00197", "Computador portátil", 3_400_000, 60),
        ("RF-00198", "Estufa y campana", 2_900_000, 40),
    ):
        _, e = _sorteada(
            db, codigo, aurora, laura, 45, nombre=nombre, valor=valor, vendidos=vendidos, categoria="Electrodomésticos"
        )
        with hace(days=5):
            caso = casos.pedir(db, laura, e.boleto_id, e.premio_id, pedido)["caso"]["codigo"]
        if codigo == "RF-00195":
            continue
        with hace(days=4):
            casos.llamar(db, andrea, caso, "no_va_a_entregar", "Dice que no tiene con qué comprarlo.")
            cotizacion = {
                "proveedor": "Almacén de ejemplo",
                "descripcion": f"{nombre}, igual al anunciado",
                "valor": valor - 100_000,
                "mismo_premio": True,
                "archivo_ref": "cotizacion.pdf",
            }
            casos.cotizar(db, andrea, caso, cotizacion)
            casos.aprobar_compra(db, andrea, caso, marcadas)
        if codigo == "RF-00196":
            continue
        with hace(days=3):
            casos.aprobar_compra(db, camila, caso, marcadas)
            casos.agendar(db, andrea, caso, reloj.hoy_bogota() + timedelta(days=5), "08:00-12:00")
        if codigo == "RF-00198":
            with hace(days=1):
                entregas.subir_declaracion_ganador(db, laura, e.boleto_id, "declaracion.pdf")
                acta = {"acta_ref": "acta-clover.pdf", "foto_ref": "foto-entrega.jpg", "serial": "EST-000198"}
                casos.entregar(db, andrea, caso, {**acta, "lugar": "Calle 1 # 2-3"})
    servicio.vigilar(db)
    db.commit()
    return [
        "Respaldos de ejemplo: RC-00188 a RC-00199, uno por cada estado (falta firmar, firmado, tope, póliza, activo, "
        "por vencer, en uso, por aprobar, comprado, entregado por Clover, cerrado y anulado).",
        f"{MOROSO} (ventas@aurora.example) no entregó 4 premios: está frenado y le debe al fondo.",
    ]
