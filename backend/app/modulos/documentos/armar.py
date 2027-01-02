"""De la base al documento: arma los datos que piden los PDF de `app/documentos/`.

    rifa(db, r) -> datos.Rifa                      sirve a todos los documentos
    boleto(db, r, b, huella) -> datos.Boleto       el boleto de quien lo compró
    numero(db, r, n) -> «0427»                     con los ceros del tamaño de la rifa

Aquí no hay permisos ni commit: quien llama ya comprobó que la persona puede ver ese documento.
"""

import uuid
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.config import ModoOperador, obtener_settings
from app.core.errores import ErrorClover
from app.documentos import datos
from app.modulos.acceso.modelos import TipoDocumento, Usuario
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.boletos.numeros import codigo_publico
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.servicio import Parametros
from app.modulos.jugadores import municipios
from app.modulos.jugadores.modelos import Municipio, UbicacionCompra
from app.modulos.pagos.modelos import MedioPago, Pago
from app.modulos.rifadores.modelos import PerfilRifador, TipoPersona
from app.modulos.rifas import garantias, lugares, premios
from app.modulos.rifas.modelos import Rifa

MEDIO = {
    MedioPago.PSE: "PSE",
    MedioPago.TARJETA: "Tarjeta",
    MedioPago.NEQUI: "Nequi",
    MedioPago.DAVIPLATA: "Daviplata",
    MedioPago.BRE_B: "Llave Bre-B",
    MedioPago.BANCOLOMBIA: "Bancolombia",
}
DOCUMENTO = {
    TipoDocumento.CC: "C.C.",
    TipoDocumento.CE: "C.E.",
    TipoDocumento.PPT: "PPT",
    TipoDocumento.PASAPORTE: "Pasaporte",
}
SIN_DATO = "Sin registrar"
ESTADO_BOLETO = {EstadoBoleto.ANULADO: "Anulado"}


def dia(v: datetime | None) -> date | None:
    return v.astimezone(reloj.ZONA_NEGOCIO).date() if v else None


def terminado(tipo: str | None, numero: str | None) -> str:
    """«C.C. •••• 4821»: el documento completo solo sale en lo que se le entrega a la autoridad."""
    if not numero:
        return SIN_DATO
    return f"{DOCUMENTO.get(tipo or '', 'Documento')} •••• {numero[-4:]}"


def documento(tipo: str | None, numero: str | None) -> str:
    """El documento completo: solo en lo que firma su dueño o se le entrega a la autoridad."""
    return f"{DOCUMENTO.get(tipo or '', 'Documento')} {numero}" if numero else SIN_DATO


def reglas(db: Session, r: Rifa) -> Parametros:
    """Las reglas congeladas de la rifa o, si todavía es un borrador, las vigentes."""
    return (
        catalogo.parametros_desde_dict(r.parametros_congelados) if r.parametros_congelados else catalogo.parametros(db)
    )


def numero(db: Session, r: Rifa, n: int) -> str:
    return catalogo.formato_numero(reglas(db, r), r.cantidad_boletos or 0, n)


def usa_loteria(db: Session, r: Rifa) -> bool:
    """Con lotería o con número al azar (lo elige el rifador; vive en `transparencia` si ese módulo está activo)."""
    from app.core import modulos

    if "transparencia" in modulos.nombres_activos():
        from app.modulos.transparencia import sellado

        return sellado.tipo_sorteo(db, r) == "loteria"
    return True


def rifador(db: Session, usuario_id: uuid.UUID, *, completo: bool = False) -> tuple[str, str, str]:
    """(nombre o razón social, «NIT» o «C.C.», número). El de una persona sale terminado en…, salvo `completo`."""
    perfil = db.get(PerfilRifador, usuario_id)
    persona = db.get(Usuario, usuario_id)
    quien = perfil.nombre_titular if perfil else (persona.nombre_publico if persona else SIN_DATO)
    if perfil is not None and perfil.tipo_persona == TipoPersona.JURIDICA:
        return quien, "NIT", perfil.nit or SIN_DATO
    tipo = persona.tipo_documento if persona else None
    crudo = (perfil.documento_numero if perfil else None) or (persona.numero_documento if persona else None)
    rotulo = DOCUMENTO.get(tipo or TipoDocumento.CC, "Documento")
    return quien, rotulo, (crudo if completo else f"•••• {crudo[-4:]}") if crudo else SIN_DATO


def rifa(db: Session, r: Rifa, *, completo: bool = False) -> datos.Rifa:
    """`completo`: con el documento entero de quien rifa a su nombre (solo para la autoridad)."""
    if not (r.cantidad_boletos and r.precio_boleto and r.fecha_sorteo):
        raise ErrorClover(
            "RIFA_INCOMPLETA", "Faltan boletos, precio o fecha del sorteo para armar este documento.", 409
        )
    params = reglas(db, r)
    perfil = db.get(PerfilRifador, r.rifador_id)
    persona = db.get(Usuario, r.rifador_id)
    juridica = perfil is not None and perfil.tipo_persona == TipoPersona.JURIDICA
    quien, rotulo, nro = rifador(db, r.rifador_id, completo=completo)
    lista = premios.de_rifa(db, r.id)
    codigos = premios.codigos_categoria(db)
    regla = catalogo.regla_para(params, r.cantidad_boletos)
    con_loteria = bool(r.loteria_codigo) and usa_loteria(db, r)
    loteria = catalogo.loteria(db, r.loteria_codigo).nombre if con_loteria and r.loteria_codigo else None
    con_serie = any(p["fuente"] == "serie" for p in regla["partes"])
    return datos.Rifa(
        codigo=r.codigo,
        nombre=r.nombre_premio or r.codigo,
        rifador=quien,
        nit=nro,
        rotulo_documento=rotulo,
        domicilio=(perfil.ciudad if perfil else None) or (persona.ciudad if persona else None) or SIN_DATO,
        representante=(perfil.representante_nombre if juridica and perfil else None) or "",
        precio=r.precio_boleto,
        boletos=r.cantidad_boletos,
        premios=[
            datos.Premio(
                p.nombre or f"Premio {p.orden}",
                p.valor or 0,
                premios.detalle_corto(p, codigos.get((p.categoria or "").lower())) or "",
            )
            for p in lista
        ]
        or [datos.Premio(r.nombre_premio or r.codigo, r.valor_premio or 0)],
        sorteo=r.fecha_sorteo,
        cierre=r.cierre_ventas_en or r.fecha_sorteo,
        cifras=catalogo.cifras_para(params, r.cantidad_boletos),
        loteria=loteria,
        regla=f"Cuentan {catalogo.descripcion_regla(regla)} de la {loteria}." if loteria and con_serie else None,
        # Nunca se afirma una autorización que la rifa no tiene, aunque el campo traiga algo.
        autorizacion=None if garantias.es_verificada(r) else r.numero_autorizacion,
        autorizacion_fecha=dia(r.autorizada_en),
        autorizacion_de_muestra=obtener_settings().modo_operador == ModoOperador.SIMULADO,
        lugar=lugares.bloque(db, r)["texto"],
        moneda=r.moneda,
        autoriza=(lugares.autoridad(db, r) or {}).get("nombre"),
        compra_minima=r.compra_minima if (r.compra_minima or 1) > 1 else None,
        entrega_dias=max([catalogo.dias_de_entrega(db, p.categoria) for p in lista] or [30]),
        publicada=dia(r.publicada_en),
        respaldo=_respaldo(db, r),
    )


def _respaldo(db: Session, r: Rifa) -> str | None:
    """«RC-00142» solo si Clover ya lo emitió. Con póliza de una aseguradora no se nombra el respaldo."""
    b = proveedores.obtener("respaldos").bloque(db, r)
    return b["codigo"] if b is not None and b["tipo"] == "respaldo" and b["vigente"] else None


def lugar_de_compra(db: Session, b: Boleto) -> str:
    if b.reserva_id is None:
        return SIN_DATO
    codigo = db.scalar(
        select(UbicacionCompra.municipio)
        .where(UbicacionCompra.reserva_id == b.reserva_id, UbicacionCompra.municipio.is_not(None))
        .order_by(UbicacionCompra.registrada_en.desc())
        .limit(1)
    )
    m = db.get(Municipio, codigo) if codigo else None
    return f"{municipios.nombre_propio(m.nombre)} ({m.codigo})" if m else SIN_DATO


def boleto(db: Session, r: Rifa, b: Boleto, huella: str) -> datos.Boleto:
    pago = db.get(Pago, b.pago_id) if b.pago_id else None
    titular = db.get(Usuario, b.titular_id)
    return datos.Boleto(
        numero=numero(db, r, b.numero),
        codigo=codigo_publico(b.codigo_verificacion),
        titular=b.titular_nombre,
        documento=terminado(titular.tipo_documento, titular.numero_documento) if titular else SIN_DATO,
        valor=b.precio_pagado,
        comprado=b.emitido_en,
        medio=MEDIO.get(pago.medio, pago.medio) if pago else SIN_DATO,
        referencia=pago.referencia if pago else SIN_DATO,
        lugar=lugar_de_compra(db, b),
        huella=huella,
        estado=ESTADO_BOLETO.get(b.estado, "Pagado"),
    )
