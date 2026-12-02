"""Servicio de rifas: la rifa por pasos (R7 a R12), pago previo (R12), estado de la revisión (R13),
revisión del panel (A4), radicación ante el operador (A5) y publicación (R13 «Publicar rifa»).
El catálogo público (C1 a C3) está en `catalogo_publico.py`; el simulador (R8) es `simular`.

Al importarse registra el manejador de pagos «pago_previo_rifa» (`pagos.registrar_manejador`).

Segunda ronda: `descartar` (borrador → cancelada), `enlace_rifa` (R14, con `URL_PUBLICA_RIFAS`), categoría
de la lista única (`catalogo.categoria`, se guarda el nombre) y archivos validados con
`archivos.validar_referencia` (fotos, video, evidencias y póliza propia).

Reglas de edición:
- En «borrador» se edita todo (salvo mientras haya un pago previo pendiente).
- En «devuelta» (Con observaciones) solo se corrigen evidencias, descripción, fotos y video, y los datos
  de una póliza propia. Valor, cantidad, precio, lotería y fecha quedan como se pagaron.
- En los demás estados no se edita.

Las funciones de escritura hacen commit al final; las de lectura no escriben.
"""

import json
import unicodedata
import uuid
from dataclasses import asdict, dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import formato_pb, formato_pesos, porcentaje
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.paginacion import Paginacion
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.aprobaciones.servicio import registrar_accion
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import numeros as boletos_numeros
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio, Loteria, TamanoRifa
from app.modulos.catalogo.servicio import Parametros
from app.modulos.operador import servicio as operador
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifadores import requisitos
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import ciclo, reglas
from app.modulos.rifas.modelos import (
    ESTADO_VISIBLE_RIFADOR,
    MAQUINA_RIFA,
    EstadoRifa,
    EvidenciaRifa,
    HistorialEstadoRifa,
    ModoPoliza,
    Rifa,
    TipoEvidencia,
)

E = EstadoRifa

# Límites de R7 (supuesto de pantalla, no regla legal): fotos del premio.
FOTOS_MINIMO = 3
FOTOS_MAXIMO = 8
# Marcadores de la aseguradora aliada (no se nombran marcas reales; el número llega al integrarla).
ASEGURADORA_ALIADA = "Aseguradora aliada"
TIPO_POLIZA_ALIADA = "Póliza de cumplimiento para la entrega del premio"
NUMERO_POLIZA_ALIADA = "000000"
# Ejemplo de resultado para explicar el sorteo (R9 y C2): premio mayor 5427, serie 117.
EJEMPLO_PREMIO_MAYOR = "5427"
EJEMPLO_SERIE = "117"

# Enlace público de una rifa (R14 «Comparte tu rifa»). Marcador de ensayo: el integrador lo pasa a Settings.
URL_PUBLICA_RIFAS = "https://ensayo.clover.example"

NOTA_PORCENTAJES = "Porcentajes de ejemplo. Los valores finales los confirma Clover."
TEXTO_CORRECCION = (
    "En una corrección solo puedes cambiar las evidencias, la descripción, las fotos y los datos de tu "
    "póliza propia. El valor del premio, los boletos, el precio, la lotería y la fecha quedan como los "
    "pagaste. No tienes que pagar de nuevo."
)
TEXTO_PAGO_PENDIENTE = (
    "Tu banco aún no confirma el pago. Te avisamos apenas llegue. Tu rifa sigue guardada como borrador."
)
TEXTO_PAGO_RECHAZADO = "Tu pago no se aprobó. No se hizo ningún cobro. Intenta de nuevo o usa otro medio de pago."
JUEGO_RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones"

MESES = (
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
)  # fmt: skip
DIAS_PLURAL = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos")
DIAS = ("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
TEXTO_TAMANO_POR_VALIDAR = "Este tamaño está por validar con el operador y el abogado."

PASOS = (
    ("premio", "Premio"),
    ("numeros", "Números y precio"),
    ("sorteo", "Sorteo"),
    ("evidencias", "Evidencias"),
    ("poliza", "Póliza"),
    ("resumen", "Resumen"),
)
TIPOS_DOCUMENTO = (TipoEvidencia.FACTURA, TipoEvidencia.SERIAL, TipoEvidencia.PROPIEDAD)


# ---- Formatos ---------------------------------------------------------------------------------------


def miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def bogota(dt: datetime | None) -> datetime | None:
    return dt.astimezone(reloj.ZONA_NEGOCIO) if dt else None


def fecha_txt(v: date | datetime) -> str:
    if isinstance(v, datetime):
        v = v.astimezone(reloj.ZONA_NEGOCIO).date()
    return f"{v:%d/%m/%Y}"


def hora_txt(dt: datetime) -> str:
    return f"{dt.astimezone(reloj.ZONA_NEGOCIO):%H:%M}"


def fecha_hora_txt(dt: datetime) -> str:
    return f"{fecha_txt(dt)} · {hora_txt(dt)}"


def _normalizar(texto: str) -> str:
    """Para comparar nombres: sin tildes, sin mayúsculas, solo letras y números."""
    sin_tildes = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in sin_tildes.casefold() if c.isalnum())


def _sumar_meses(d: date, meses: int) -> date:
    total = d.month - 1 + meses
    anio, mes = d.year + total // 12, total % 12 + 1
    for dia in (d.day, 30, 29, 28):
        try:
            return date(anio, mes, dia)
        except ValueError:
            continue
    raise ValueError("fecha inválida")  # pragma: no cover


def _plural(n: int, singular: str, plural: str) -> str:
    return singular if n == 1 else plural


# ---- Parámetros y fuentes ------------------------------------------------------------------------


def fuentes(db: Session) -> dict[str, str]:
    """Fuente («ley» o «supuesto») de cada parámetro, desde la tabla de parámetros."""
    return {p.clave: p.fuente for p in catalogo.listar_parametros(db)}


def chip(fuente: str) -> str:
    return "Regla legal" if fuente == "ley" else "Supuesto"


def params_rifa(db: Session, rifa: Rifa) -> Parametros:
    """Los congelados al pagar, o los vigentes si la rifa aún no paga."""
    if rifa.parametros_congelados:
        return catalogo.parametros_desde_dict(rifa.parametros_congelados)
    return catalogo.parametros(db)


def _num(params: Parametros, cantidad: int, n: int) -> str:
    return f"N.º {catalogo.formato_numero(params, cantidad, n)}"


def _regla_sorteo(params: Parametros, cantidad: int | None) -> dict[str, Any] | None:
    if cantidad is None or cantidad not in params.tamanos_rifa:
        return None
    return catalogo.regla_para(params, cantidad)


def _mayuscula(texto: str) -> str:
    return f"{texto[0].upper()}{texto[1:]}" if texto else texto


def texto_ganador_corto(params: Parametros, cantidad: int | None) -> str | None:
    """R12 · «Las 3 últimas cifras del número del premio mayor» (sale de la regla del tamaño)."""
    regla = _regla_sorteo(params, cantidad)
    return _mayuscula(catalogo.descripcion_regla(regla)) if regla else None


def texto_como_se_elige(params: Parametros, cantidad: int | None, loteria: str | None, fecha: str | None) -> str:
    """R9 · «El ganador es el boleto que coincide con las 3 últimas cifras del número del premio mayor de la
    Lotería de Medellín del 15/01/2027.»"""
    if loteria is None:
        de = "de la lotería que elijas"
    elif fecha is None:
        de = f"de la {loteria} en la fecha que elijas"
    else:
        de = f"de la {loteria} del {fecha}"
    regla = _regla_sorteo(params, cantidad)
    if regla is None:
        return f"El ganador es el boleto que coincide con las últimas cifras del premio mayor {de}."
    return f"El ganador es el boleto que coincide con {catalogo.descripcion_regla(regla)} {de}."


def _usa_serie(regla: dict[str, Any]) -> bool:
    return any(p.get("fuente") == "serie" for p in regla.get("partes", []))


def texto_ejemplo(params: Parametros, cantidad: int | None) -> str | None:
    """«Si el premio mayor es 5427, gana el boleto N.º 0427.» Armado con `numero_ganador`."""
    regla = _regla_sorteo(params, cantidad)
    if regla is None or cantidad is None:
        return None
    ganador = catalogo.numero_ganador(regla, EJEMPLO_PREMIO_MAYOR, EJEMPLO_SERIE)
    premio = f"{EJEMPLO_PREMIO_MAYOR} con serie {EJEMPLO_SERIE}" if _usa_serie(regla) else EJEMPLO_PREMIO_MAYOR
    return f"Si el premio mayor es {premio}, gana el boleto {_num(params, cantidad, ganador)}."


def texto_regla_no_vendido(params: Parametros, loteria: str | None, siguiente: datetime | None) -> str:
    if params.regla_ganador_no_vendido == "sortear_de_nuevo":
        base = "Si ese boleto no se vendió, el premio se sortea de nuevo entre los boletos vendidos"
        if loteria and siguiente:
            return f"{base} con el siguiente sorteo de la {loteria}, el {fecha_txt(siguiente)}."
        if loteria:
            return f"{base} con el siguiente sorteo de la {loteria}."
        return f"{base} con el siguiente sorteo de la misma lotería."
    return f"Si ese boleto no se vendió, se aplica la regla «{params.regla_ganador_no_vendido}» del reglamento."


def _juega(lot: Loteria) -> str:
    return f"Juega los {DIAS_PLURAL[lot.dia_semana]} · {lot.hora_sorteo:%H:%M}"


def loteria_salida(lot: Loteria | None) -> dict[str, Any] | None:
    if lot is None:
        return None
    return {"codigo": lot.codigo, "nombre": lot.nombre, "juega": _juega(lot)}


# ---- Consultas básicas ------------------------------------------------------------------------------


def rifa_del_rifador(db: Session, codigo: str, rifador: Usuario, bloquear: bool = False) -> Rifa:
    """La rifa, solo si es de quien pregunta (a otra persona le responde 404)."""
    rifa = ciclo.obtener(db, codigo, bloquear)
    if rifa.rifador_id != rifador.id:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def evidencias(db: Session, rifa_id: uuid.UUID) -> list[EvidenciaRifa]:
    return list(
        db.scalars(
            select(EvidenciaRifa)
            .where(EvidenciaRifa.rifa_id == rifa_id)
            .order_by(EvidenciaRifa.tipo, EvidenciaRifa.orden, EvidenciaRifa.creada_en)
        )
    )


def _de_tipo(evs: list[EvidenciaRifa], tipo: str) -> list[EvidenciaRifa]:
    return [e for e in evs if e.tipo == tipo]


def _evidencia_salida(e: EvidenciaRifa) -> dict[str, Any]:
    return {
        "id": str(e.id),
        "tipo": e.tipo,
        "archivo_ref": e.archivo_ref,
        "datos": e.datos or {},
        "orden": e.orden,
        "creada_en": bogota(e.creada_en),
    }


def pagos_previos(db: Session, rifa_id: uuid.UUID) -> list[Pago]:
    return list(
        db.scalars(
            select(Pago)
            .where(Pago.rifa_id == rifa_id, Pago.tipo == TipoPago.PAGO_PREVIO_RIFA)
            .order_by(Pago.creado_en.desc(), Pago.id)
        )
    )


def _pago_por_referencia(db: Session, referencia: str | None) -> Pago | None:
    if not referencia:
        return None
    return db.scalar(select(Pago).where(Pago.referencia == referencia))


def _pago_pendiente(db: Session, rifa: Rifa) -> Pago | None:
    pago = _pago_por_referencia(db, rifa.pago_previo_referencia)
    return pago if pago is not None and pago.estado == EstadoPago.PENDIENTE else None


def _loteria(db: Session, codigo: str | None) -> Loteria | None:
    return db.get(Loteria, codigo) if codigo else None


def _siguiente_sorteo(db: Session, rifa: Rifa) -> datetime | None:
    if not rifa.loteria_codigo or not rifa.fecha_sorteo:
        return None
    try:
        return catalogo.siguiente_sorteo(db, rifa.loteria_codigo, rifa.fecha_sorteo).sorteo_en
    except ErrorClover:
        return None


# ---- Bloques de la rifa ----------------------------------------------------------------------------


def enlace_rifa(codigo: str) -> str:
    """R14 · Enlace para compartir: «https://ensayo.clover.example/r/RF-00200»."""
    return f"{URL_PUBLICA_RIFAS}/r/{codigo}"


def codigo_categoria(db: Session, nombre: str | None) -> str | None:
    """Código estable de la categoría guardada por nombre (las rifas viejas pueden no tenerlo)."""
    if not nombre:
        return None
    return db.scalar(select(CategoriaPremio.codigo).where(CategoriaPremio.nombre.ilike(nombre)))


def bloque_premio(rifa: Rifa, evs: list[EvidenciaRifa], db: Session | None = None) -> dict[str, Any]:
    fotos = [e.archivo_ref for e in _de_tipo(evs, TipoEvidencia.FOTO)]
    video = next((e.archivo_ref for e in _de_tipo(evs, TipoEvidencia.VIDEO)), None)
    return {
        "nombre": rifa.nombre_premio,
        "categoria": rifa.categoria,
        "categoria_codigo": codigo_categoria(db, rifa.categoria) if db is not None else None,
        "descripcion": rifa.descripcion,
        "valor": rifa.valor_premio,
        "fotos": fotos,
        "portada": fotos[0] if fotos else None,
        "video": video,
    }


def regla_40_salida(params: Parametros, cantidad: int, precio: int, valor: int) -> dict[str, Any]:
    r = reglas.regla_40(params, cantidad, precio, valor)
    if r.cumple:
        estado = (
            "Cumple. Tu premio está justo en el mínimo."
            if r.valor_premio == r.premio_minimo
            else f"Cumple la regla del {formato_pb(params.premio_minimo_pb)}."
        )
    else:
        estado = f"No cumple. Faltan {formato_pesos(r.premio_minimo - r.valor_premio)} de valor de premio."
    return {**asdict(r), "mensaje": r.mensaje(), "estado": estado}


def _numeracion(params: Parametros, cantidad: int) -> str:
    return f"{_num(params, cantidad, 0)} a {_num(params, cantidad, cantidad - 1)}"


def _ayuda_tamano(params: Parametros, cantidad: int) -> str:
    """R8 · «Boletos del N.º 0000 al N.º 0999. Gana el que coincida con las 3 últimas cifras del número del
    premio mayor.» Rango y regla salen del catálogo de tamaños."""
    rango = f"Boletos del {_num(params, cantidad, 0)} al {_num(params, cantidad, cantidad - 1)}."
    regla = _regla_sorteo(params, cantidad)
    if regla:
        return f"{rango} Gana el que coincida con {catalogo.descripcion_regla(regla)}."
    return rango


def aviso_tamano(db: Session, cantidad: int | None) -> tuple[bool, str | None]:
    """Un tamaño «por validar» (p. ej. 100.000) se puede usar en ensayo, con aviso."""
    t = db.get(TamanoRifa, cantidad) if cantidad else None
    if t is not None and t.estado == "por_validar":
        return True, TEXTO_TAMANO_POR_VALIDAR
    return False, None


def _ayuda_precio(params: Parametros, cantidad: int, valor: int) -> str:
    maximo = reglas.regla_40(params, cantidad, 1, valor).precio_maximo
    return (
        f"En pesos, sin centavos. Con {miles(cantidad)} boletos, el precio máximo para tu premio es "
        f"{formato_pesos(maximo)}."
    )


def bloque_numeros(db: Session, rifa: Rifa, params: Parametros) -> dict[str, Any]:
    cantidad, precio, valor = rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio
    conocida = cantidad is not None and cantidad in params.tamanos_rifa
    por_validar, aviso = aviso_tamano(db, cantidad)
    return {
        "tamano_por_validar": por_validar,
        "aviso_tamano": aviso,
        "cantidad": cantidad,
        "precio": precio,
        "total_emitido": rifa.total_emitido,
        "numeracion": _numeracion(params, cantidad) if conocida else None,
        "ayuda": _ayuda_tamano(params, cantidad) if conocida else None,
        "ayuda_precio": _ayuda_precio(params, cantidad, valor) if conocida and valor else None,
        "regla_40": regla_40_salida(params, cantidad, precio, valor) if cantidad and precio and valor else None,
    }


def bloque_sorteo(db: Session, rifa: Rifa, params: Parametros) -> dict[str, Any]:
    lot = _loteria(db, rifa.loteria_codigo)
    nombre = lot.nombre if lot else None
    fecha = rifa.fecha_sorteo
    siguiente = _siguiente_sorteo(db, rifa)
    cantidad = rifa.cantidad_boletos
    return {
        "loteria": loteria_salida(lot),
        "fecha_sorteo": bogota(fecha),
        "fecha_texto": f"{DIAS[bogota(fecha).weekday()]} {fecha_hora_txt(fecha)}" if fecha else None,
        "cierre_ventas_en": bogota(rifa.cierre_ventas_en),
        "cierre_texto": fecha_hora_txt(rifa.cierre_ventas_en) if rifa.cierre_ventas_en else None,
        "ganador": texto_ganador_corto(params, cantidad),
        "como_se_elige": texto_como_se_elige(params, cantidad, nombre, fecha_txt(fecha) if fecha else None),
        "ejemplo": texto_ejemplo(params, cantidad),
        "rango": f"Tus boletos van del {_num(params, cantidad, 0)} al {_num(params, cantidad, cantidad - 1)}."
        if cantidad in params.tamanos_rifa
        else None,
        "regla_no_vendido": texto_regla_no_vendido(params, nombre, siguiente),
        "siguiente_sorteo": bogota(siguiente),
    }


def vigencia_minima(rifa: Rifa, params: Parametros) -> date | None:
    if rifa.fecha_sorteo is None:
        return None
    return _sumar_meses(bogota(rifa.fecha_sorteo).date(), params.poliza_meses_despues_sorteo)


def bloque_poliza(rifa: Rifa, params: Parametros) -> dict[str, Any]:
    minima = vigencia_minima(rifa, params)
    req = []
    if rifa.valor_premio:
        req.append(f"Debe cubrir al menos el valor del premio: {formato_pesos(rifa.valor_premio)}.")
    if minima:
        meses = params.poliza_meses_despues_sorteo
        req.append(
            f"Debe estar vigente hasta el {fecha_txt(minima)}, {meses} "
            f"{_plural(meses, 'mes', 'meses')} después del sorteo."
        )
    aliada = rifa.poliza_modo == ModoPoliza.ALIADA
    prima = porcentaje(rifa.valor_premio, params.poliza_prima_pb) if aliada and rifa.valor_premio else None
    texto = None
    if rifa.poliza_modo and rifa.poliza_valor_asegurado and rifa.poliza_vigente_hasta:
        texto = f"Cubre {formato_pesos(rifa.poliza_valor_asegurado)} hasta el {fecha_txt(rifa.poliza_vigente_hasta)}"
    return {
        "modo": rifa.poliza_modo,
        "aseguradora": rifa.poliza_aseguradora,
        "numero": rifa.poliza_numero,
        "valor_asegurado": rifa.poliza_valor_asegurado,
        "vigente_hasta": rifa.poliza_vigente_hasta,
        "documento_ref": rifa.poliza_documento_ref,
        "tipo": TIPO_POLIZA_ALIADA if aliada else ("Póliza propia" if rifa.poliza_modo else None),
        "prima": prima if aliada else (0 if rifa.poliza_modo else None),
        "prima_texto": f"{formato_pb(params.poliza_prima_pb)} del valor del premio"
        if aliada
        else ("Póliza propia · No la pagas en Clover" if rifa.poliza_modo else None),
        "vigencia_minima": minima,
        "requisitos": req,
        "texto": texto,
    }


def _actualizar_poliza_aliada(rifa: Rifa, params: Parametros) -> None:
    """La cotización de la aliada sigue al premio y a la fecha del sorteo."""
    if rifa.poliza_modo != ModoPoliza.ALIADA:
        return
    rifa.poliza_aseguradora = ASEGURADORA_ALIADA
    rifa.poliza_valor_asegurado = rifa.valor_premio
    rifa.poliza_vigente_hasta = vigencia_minima(rifa, params)


# ---- Faltantes y pasos ------------------------------------------------------------------------------


@dataclass(frozen=True)
class FaltanteRifa:
    paso: str
    campo: str
    codigo: str
    mensaje: str


def texto_factura_a_nombre_de_otro(titular: str) -> str:
    punto = "" if titular.endswith(".") else "."
    return (
        "La factura está a nombre de otra persona o empresa. "
        f"El premio debe estar facturado a nombre de {titular}{punto}"
    )


def _factura_de_otro(factura: EvidenciaRifa | None, perfil: PerfilRifador | None) -> bool:
    if factura is None or perfil is None:
        return False
    a_nombre = str((factura.datos or {}).get("a_nombre_de") or "").strip()
    return bool(a_nombre) and _normalizar(a_nombre) != _normalizar(perfil.nombre_titular)


def calcular_faltantes(
    db: Session, rifa: Rifa, params: Parametros, evs: list[EvidenciaRifa], validar_fecha: bool = True
) -> list[FaltanteRifa]:
    f: list[FaltanteRifa] = []

    def falta(paso: str, campo: str, codigo: str, mensaje: str) -> None:
        f.append(FaltanteRifa(paso, campo, codigo, mensaje))

    # R7 · Premio
    if not rifa.nombre_premio:
        falta("premio", "nombre", "FALTA_NOMBRE_PREMIO", "Escribe el nombre del premio.")
    if not rifa.categoria:
        falta("premio", "categoria", "FALTA_CATEGORIA", "Elige una categoría.")
    if not rifa.descripcion:
        falta("premio", "descripcion", "FALTA_DESCRIPCION", "Escribe una descripción del premio.")
    if rifa.valor_premio is None:
        falta("premio", "valor", "FALTA_VALOR_PREMIO", "Escribe el valor del premio.")
    fotos = len(_de_tipo(evs, TipoEvidencia.FOTO))
    if fotos < FOTOS_MINIMO:
        falta("premio", "fotos", "FALTAN_FOTOS", f"Sube al menos {FOTOS_MINIMO} fotos del premio. Llevas {fotos}.")

    # R8 · Números y precio
    if rifa.cantidad_boletos is None:
        falta("numeros", "cantidad", "FALTA_CANTIDAD", "Elige la cantidad de boletos.")
    if rifa.precio_boleto is None:
        falta("numeros", "precio", "FALTA_PRECIO", "Escribe el precio del boleto.")
    if rifa.cantidad_boletos and rifa.precio_boleto and rifa.valor_premio:
        r40 = reglas.regla_40(params, rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio)
        if not r40.cumple:
            falta("numeros", "precio", "REGLA_40_INCUMPLIDA", r40.mensaje() or "")

    # R9 · Sorteo
    if not rifa.loteria_codigo:
        falta("sorteo", "loteria", "FALTA_LOTERIA", "Elige una lotería.")
    if rifa.fecha_sorteo is None:
        falta("sorteo", "fecha", "FALTA_FECHA_SORTEO", "Elige la fecha del sorteo.")
    elif validar_fecha and rifa.loteria_codigo:
        try:
            catalogo.validar_fecha_sorteo(db, rifa.loteria_codigo, bogota(rifa.fecha_sorteo).date())
        except NoEncontrado:
            falta("sorteo", "loteria", "LOTERIA_NO_HABILITADA", "Esa lotería ya no está habilitada. Elige otra.")
        except ErrorClover:
            falta(
                "sorteo",
                "fecha",
                "FECHA_SORTEO_YA_NO_VALIDA",
                f"La fecha del sorteo ya está a {params.dias_minimos_sorteo} días o menos. Elige otra.",
            )

    # R10 · Evidencias
    facturas = _de_tipo(evs, TipoEvidencia.FACTURA)
    if not facturas:
        falta("evidencias", "factura", "FALTA_FACTURA", "Sube la factura de compra.")
    else:
        perfil = requisitos.perfil(db, rifa.rifador_id)
        if _factura_de_otro(facturas[0], perfil):
            assert perfil is not None
            falta(
                "evidencias",
                "factura",
                "FACTURA_A_NOMBRE_DE_OTRO",
                texto_factura_a_nombre_de_otro(perfil.nombre_titular),
            )
    if not _de_tipo(evs, TipoEvidencia.SERIAL):
        falta("evidencias", "serial", "FALTA_SERIAL", "Escribe el serial del premio y sube su foto.")
    if not _de_tipo(evs, TipoEvidencia.PROPIEDAD):
        falta("evidencias", "propiedad", "FALTA_PROPIEDAD", "Sube la prueba de propiedad.")

    # R11 · Póliza
    if rifa.poliza_modo is None:
        falta("poliza", "modo", "FALTA_POLIZA", "Elige cómo vas a asegurar el premio.")
    elif rifa.poliza_modo == ModoPoliza.PROPIA:
        for error in _errores_poliza_propia(rifa, params):
            falta("poliza", error[0], error[1], error[2])
    return f


def _errores_poliza_propia(rifa: Rifa, params: Parametros) -> list[tuple[str, str, str]]:
    errores = []
    if not rifa.poliza_documento_ref:
        errores.append(("documento_ref", "FALTA_POLIZA_PDF", "Sube la póliza en PDF."))
    if not rifa.poliza_aseguradora:
        errores.append(("aseguradora", "FALTA_ASEGURADORA", "Escribe el nombre de la aseguradora."))
    if not rifa.poliza_numero:
        errores.append(("numero", "FALTA_NUMERO_POLIZA", "Escribe el número de póliza."))
    if rifa.poliza_valor_asegurado is None:
        errores.append(("valor_asegurado", "FALTA_VALOR_ASEGURADO", "Escribe el valor asegurado."))
    elif rifa.valor_premio and rifa.poliza_valor_asegurado < rifa.valor_premio:
        errores.append(
            (
                "valor_asegurado",
                "POLIZA_NO_CUBRE_PREMIO",
                f"La póliza cubre {formato_pesos(rifa.poliza_valor_asegurado)}. Debe cubrir al menos "
                f"{formato_pesos(rifa.valor_premio)}, el valor del premio.",
            )
        )
    minima = vigencia_minima(rifa, params)
    if rifa.poliza_vigente_hasta is None:
        errores.append(("vigente_hasta", "FALTA_VIGENCIA", "Escribe hasta cuándo está vigente la póliza."))
    elif minima and rifa.poliza_vigente_hasta < minima:
        errores.append(
            (
                "vigente_hasta",
                "POLIZA_VENCE_ANTES",
                f"La póliza vence el {fecha_txt(rifa.poliza_vigente_hasta)}. Debe estar vigente al menos "
                f"hasta el {fecha_txt(minima)}.",
            )
        )
    return errores


def _pasos(rifa: Rifa, faltantes: list[FaltanteRifa]) -> list[dict[str, Any]]:
    con_faltas = {x.paso for x in faltantes}
    salida = []
    for i, (clave, nombre) in enumerate(PASOS, start=1):
        completo = rifa.estado != E.BORRADOR if clave == "resumen" else clave not in con_faltas
        salida.append({"numero": i, "clave": clave, "nombre": nombre, "completo": completo})
    return salida


def _evidencias_listas(evs: list[EvidenciaRifa]) -> str:
    listas = sum(1 for t in TIPOS_DOCUMENTO if _de_tipo(evs, t))
    return f"{listas} de {len(TIPOS_DOCUMENTO)} {_plural(listas, 'lista', 'listas')}"


# ---- Cupo, pago previo, línea de tiempo ---------------------------------------------------------------


def cupo_info(db: Session, rifador_id: uuid.UUID) -> dict[str, Any]:
    c = ciclo.cupo_mes(db, rifador_id)
    mes = MESES[int(c.mes[5:7]) - 1]
    if c.restantes > 0:
        texto = f"Al enviarla, usas {c.usadas + 1} de tus {c.maximo} rifas de {mes}."
    else:
        texto = texto_sin_cupo(c.usadas, mes, c.proximo_mes_desde)
    return {
        "mes": c.mes,
        "nombre_mes": mes,
        "usadas": c.usadas,
        "maximo": c.maximo,
        "restantes": c.restantes,
        "proximo_mes_desde": c.proximo_mes_desde,
        "texto": texto,
    }


def texto_sin_cupo(usadas: int, mes: str, desde: date) -> str:
    return f"Ya creaste {usadas} rifas en {mes}. Podrás crear otra desde el {fecha_txt(desde)}."


def pago_previo_info(db: Session, rifa: Rifa) -> dict[str, Any] | None:
    lista = pagos_previos(db, rifa.id)
    pago = _pago_por_referencia(db, rifa.pago_previo_referencia) or (lista[0] if lista else None)
    if pago is None and rifa.derechos_pagados is None:
        return None
    aviso = None
    if pago is not None:
        if pago.estado == EstadoPago.PENDIENTE:
            aviso = TEXTO_PAGO_PENDIENTE
        elif pago.estado == EstadoPago.RECHAZADO and rifa.estado == E.BORRADOR:
            aviso = TEXTO_PAGO_RECHAZADO
        elif pago.estado == EstadoPago.POR_DEVOLVER:
            monto = int((pago.detalle or {}).get("monto_por_devolver") or pago.monto)
            aviso = f"Te devolvemos {formato_pesos(monto)}. {pago.motivo or ''}".strip()
        elif pago.estado == EstadoPago.APROBADO and pago.resuelto_en:
            aviso = f"Pagaste {formato_pesos(pago.monto)} el {fecha_txt(pago.resuelto_en)}"
    detalle = (pago.detalle if pago else None) or {}
    pagado = rifa.derechos_pagados is not None
    return {
        "referencia": pago.referencia if pago else None,
        "estado": pago.estado if pago else None,
        "medio": pago.medio if pago else None,
        "monto": pago.monto if pago else None,
        "derechos": rifa.derechos_pagados if pagado else detalle.get("derechos"),
        "comision": rifa.comision_pagada if pagado else detalle.get("comision"),
        "poliza": rifa.poliza_pagada if pagado else detalle.get("poliza"),
        "comprobante_derechos": rifa.comprobante_derechos,
        "pagado_en": bogota(pago.resuelto_en) if pago and pago.estado != EstadoPago.PENDIENTE else None,
        "aviso": aviso,
    }


_TITULOS_HITO = {
    E.RADICADA: "Radicada ante el operador",
    E.AUTORIZADA: "Autorizada",
    E.EN_VENTA: "En venta",
    E.VENTAS_CERRADAS: "Ventas cerradas",
    E.GANADOR_NO_VENDIDO: "Ventas cerradas",
    E.SORTEADA: "Sorteada",
    E.PREMIO_ENTREGADO: "Premio entregado",
    E.LIQUIDADA: "Liquidada",
    E.RECHAZADA: "Rechazada",
    E.CANCELADA: "Cancelada",
}


def linea_tiempo(rifa: Rifa, hist: list[HistorialEstadoRifa]) -> list[dict[str, Any]]:
    """R13 · Hechos, el paso actual («Ahora»), desvíos pasados y lo que falta."""
    if rifa.estado in (E.BORRADOR, E.CANCELADA) and not any(h.hacia == E.EN_REVISION for h in hist):
        return []
    hitos: list[dict[str, Any]] = []
    envios = 0
    ultima_revision: datetime | None = None
    for h in hist:
        if h.hacia == E.EN_REVISION:
            envios += 1
            ultima_revision = h.ocurrido_en
            primera = envios == 1
            hitos.append(
                {
                    "clave": "enviada" if primera else "corregida",
                    "titulo": "Enviada" if primera else "Corregida",
                    "estado": "hecho",
                    "fecha": bogota(h.ocurrido_en),
                    "detalle": None,
                }
            )
        elif h.hacia == E.DEVUELTA:
            hitos.append(
                {
                    "clave": "con_observaciones",
                    "titulo": "Con observaciones",
                    "estado": "desvio",
                    "fecha": bogota(h.ocurrido_en),
                    "detalle": h.motivo,
                }
            )
        elif h.hacia in _TITULOS_HITO:
            hitos.append(
                {
                    "clave": str(h.hacia),
                    "titulo": _TITULOS_HITO[E(h.hacia)],
                    "estado": "hecho",
                    "fecha": bogota(h.ocurrido_en),
                    "detalle": None,
                }
            )
    if rifa.estado in (E.EN_REVISION, E.APROBADA):
        hitos.append(
            {
                "clave": "en_revision",
                "titulo": "En revisión",
                "estado": "actual",
                "fecha": bogota(ultima_revision),
                "detalle": "Revisamos tu corrección. Te avisamos aquí y por correo."
                if envios > 1
                else "Revisamos el premio, las evidencias, la póliza y tu pago. Si falta algo, te avisamos aquí "
                "y por correo.",
            }
        )
    elif hitos:
        actual = hitos[-1]
        actual["estado"] = "actual"
        if rifa.estado == E.DEVUELTA:
            actual["detalle"] = rifa.observaciones or actual["detalle"]
        elif rifa.estado == E.RADICADA:
            actual["detalle"] = "Clover radicó tu rifa ante el operador. Esperamos su respuesta."
        elif rifa.estado == E.AUTORIZADA:
            actual["detalle"] = "El operador autorizó tu rifa. Ya puedes publicarla."
    if rifa.estado in (E.EN_REVISION, E.APROBADA, E.DEVUELTA, E.RADICADA, E.AUTORIZADA):
        hechos = {h["clave"] for h in hitos}
        cierre = f"hasta el {fecha_hora_txt(rifa.cierre_ventas_en)}" if rifa.cierre_ventas_en else ""
        pendientes = (
            ("radicada", "Radicada ante el operador", "Clover presenta tu rifa al operador para que la autorice."),
            ("autorizada", "Autorizada", "Recibes el número de resolución."),
            ("en_venta", "En venta", f"Desde que la publiques {cierre}".strip() + "."),
        )
        for clave, titulo, detalle in pendientes:
            if clave not in hechos:
                hitos.append(
                    {"clave": clave, "titulo": titulo, "estado": "pendiente", "fecha": None, "detalle": detalle}
                )
    return hitos


# ---- Detalle para el rifador -------------------------------------------------------------------------


def detalle(db: Session, rifa: Rifa) -> dict[str, Any]:
    params = params_rifa(db, rifa)
    evs = evidencias(db, rifa.id)
    faltan = calcular_faltantes(db, rifa, params, evs, validar_fecha=rifa.estado == E.BORRADOR)
    pendiente = _pago_pendiente(db, rifa) is not None
    ahora = reloj.ahora()
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "estado_visible": ESTADO_VISIBLE_RIFADOR.get(rifa.estado, rifa.estado),
        "modo_operador": rifa.modo_operador,
        "creada_en": bogota(rifa.creada_en),
        "actualizada_en": bogota(rifa.actualizada_en),
        "enviada_en": bogota(rifa.enviada_en),
        "publicada_en": bogota(rifa.publicada_en),
        "premio": bloque_premio(rifa, evs, db),
        "numeros": bloque_numeros(db, rifa, params),
        "sorteo": bloque_sorteo(db, rifa, params),
        "evidencias": [_evidencia_salida(e) for e in evs if e.tipo in TIPOS_DOCUMENTO],
        "evidencias_listas": _evidencias_listas(evs),
        "poliza": bloque_poliza(rifa, params),
        "pasos": _pasos(rifa, faltan),
        "faltantes": [asdict(x) for x in faltan],
        "pago_previo": pago_previo_info(db, rifa),
        "observaciones": rifa.observaciones,
        "que_corregir": {
            "titulo": "Qué corregir",
            "texto": rifa.observaciones,
            "nota": "Lo demás está bien. No tienes que pagar de nuevo.",
        }
        if rifa.estado == E.DEVUELTA and rifa.observaciones
        else None,
        "radicado": rifa.radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "autorizada_en": bogota(rifa.autorizada_en),
        "linea_tiempo": linea_tiempo(rifa, ciclo.historial(db, rifa.id)),
        "sello": ciclo.sello_garantias(db, rifa),
        "cupo": cupo_info(db, rifa.rifador_id),
        "acciones": {
            "puede_editar": rifa.estado in (E.BORRADOR, E.DEVUELTA) and not pendiente,
            "puede_pagar": rifa.estado == E.BORRADOR and not faltan and not pendiente,
            "puede_reenviar": rifa.estado == E.DEVUELTA,
            "puede_publicar": rifa.estado == E.AUTORIZADA
            and rifa.cierre_ventas_en is not None
            and rifa.cierre_ventas_en > ahora,
        },
        "enlace": enlace_rifa(rifa.codigo),
        "puede_descartar": _descartable(rifa) and not pendiente,
    }


def mis_rifas(db: Session, rifador: Usuario, pag: Paginacion, incluir_canceladas: bool = False) -> dict[str, Any]:
    """«Mis rifas», paginado. Las canceladas (borradores descartados) solo con `incluir_canceladas`."""
    q = select(Rifa).where(Rifa.rifador_id == rifador.id)
    if not incluir_canceladas:
        q = q.where(Rifa.estado != E.CANCELADA)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    filas = list(
        db.scalars(q.order_by(Rifa.actualizada_en.desc(), Rifa.codigo).offset(pag.desde).limit(pag.por_pagina))
    )
    vendidos = boletos_numeros.ventas(db, [r.id for r in filas])
    items = [
        {
            "codigo": r.codigo,
            "nombre": r.nombre_premio,
            "estado": r.estado,
            "estado_visible": ESTADO_VISIBLE_RIFADOR.get(r.estado, r.estado),
            "fecha_sorteo": bogota(r.fecha_sorteo),
            "cantidad_boletos": r.cantidad_boletos,
            "vendidos": vendidos.get(r.id, (0, 0))[0],
            "actualizada_en": bogota(r.actualizada_en),
        }
        for r in filas
    ]
    return pag.armar(items, total).model_dump()


# ---- Crear y editar --------------------------------------------------------------------------------


def crear_borrador(db: Session, rifador: Usuario) -> Rifa:
    """R7 · Una rifa nueva en borrador. Se puede preparar sin verificación (R4)."""
    acceso.exigir_sin_suspension(db, rifador)  # A15: suspendido no crea rifas
    if requisitos.perfil(db, rifador.id) is None:
        raise Conflicto("SIN_PERFIL_RIFADOR", "Crea tu cuenta de rifador antes de crear una rifa.")
    ahora = reloj.ahora()
    rifa = Rifa(
        rifador_id=rifador.id,
        estado=E.BORRADOR,
        modo_operador=operador.modo_actual(),
        creada_en=ahora,
        actualizada_en=ahora,
    )
    db.add(rifa)
    db.flush()
    db.add(HistorialEstadoRifa(rifa_id=rifa.id, desde=None, hacia=E.BORRADOR, actor_id=rifador.id, ocurrido_en=ahora))
    db.refresh(rifa)
    auditoria.registrar(db, "rifa.creada", "rifa", rifa.codigo, rifador, {"modo_operador": rifa.modo_operador})
    db.commit()
    return rifa


def _descartable(rifa: Rifa) -> bool:
    """Un borrador, o una rifa con observaciones que nunca se pagó, se puede descartar."""
    return rifa.estado == E.BORRADOR or (rifa.estado == E.DEVUELTA and rifa.derechos_pagados is None)


def descartar(db: Session, rifa: Rifa, actor: Usuario) -> Rifa:
    """R7 a R12 «Descartar»: el borrador pasa a «cancelada» (queda en el historial y la bitácora; no se borra).
    Con un pago previo pendiente, o en cualquier otro estado, no se puede."""
    if not _descartable(rifa):
        visible = ESTADO_VISIBLE_RIFADOR.get(rifa.estado, rifa.estado)
        raise Conflicto(
            "RIFA_NO_DESCARTABLE",
            f"Tu rifa está «{visible}» y ya no se puede descartar. Solo se descartan los borradores.",
            detalles={"estado": rifa.estado},
        )
    if _pago_pendiente(db, rifa) is not None:
        raise Conflicto("PAGO_PREVIO_PENDIENTE", TEXTO_PAGO_PENDIENTE)
    ciclo.cambiar_estado(db, rifa, E.CANCELADA, actor, "Borrador descartado por el rifador")
    db.commit()
    return rifa


def _exigir_editable(db: Session, rifa: Rifa, bloqueable: bool) -> None:
    """`bloqueable`: el cambio toca algo que en una corrección queda fijo (valor, números, sorteo...)."""
    if rifa.estado == E.BORRADOR:
        if _pago_pendiente(db, rifa) is not None:
            raise Conflicto("PAGO_PREVIO_PENDIENTE", TEXTO_PAGO_PENDIENTE)
        return
    if rifa.estado == E.DEVUELTA:
        if bloqueable:
            raise Conflicto("BLOQUEADO_EN_CORRECCION", TEXTO_CORRECCION)
        return
    visible = ESTADO_VISIBLE_RIFADOR.get(rifa.estado, rifa.estado)
    raise Conflicto(
        "RIFA_NO_EDITABLE",
        f"Tu rifa está «{visible}» y ya no se puede editar.",
        detalles={"estado": rifa.estado},
    )


def _limpio(v: Any) -> Any:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def _paso_incompleto(errores: list[tuple[str, str]]) -> None:
    if errores:
        raise ErrorClover(
            "PASO_INCOMPLETO",
            errores[0][1],
            422,
            detalles={"campos": [{"campo": c, "mensaje": m} for c, m in errores]},
        )


def _tocar(rifa: Rifa) -> None:
    rifa.actualizada_en = reloj.ahora()


def guardar_premio(db: Session, rifa: Rifa, datos: dict[str, Any], parcial: bool = False) -> Rifa:
    """R7. `datos` trae solo los campos enviados. Las fotos y el video se guardan como evidencias."""
    params = catalogo.parametros(db)
    datos = {k: _limpio(v) for k, v in datos.items()}
    if datos.get("categoria") is not None:
        # Lista única (GET /categorias/catalogo): acepta código o nombre; se guarda el NOMBRE.
        datos["categoria"] = catalogo.categoria(db, datos["categoria"]).nombre
    actual = {"nombre": rifa.nombre_premio, "categoria": rifa.categoria, "valor": rifa.valor_premio}
    bloqueable = any(k in datos and datos[k] != actual[k] for k in actual)
    _exigir_editable(db, rifa, bloqueable)
    if datos.get("valor") is not None and datos["valor"] <= 0:
        raise ErrorClover("VALOR_PREMIO_INVALIDO", "El valor del premio debe ser mayor que $ 0.", 422)
    fotos = datos.get("fotos")
    if fotos is not None:
        fotos = [f.strip() for f in fotos if isinstance(f, str) and f.strip()]
        if len(fotos) > FOTOS_MAXIMO:
            raise ErrorClover("DEMASIADAS_FOTOS", f"Puedes subir hasta {FOTOS_MAXIMO} fotos.", 422)
        if any(len(f) > 160 for f in fotos):
            raise ErrorClover("FOTO_INVALIDA", "La referencia de una foto es demasiado larga.", 422)
        for ref in fotos:
            archivos.validar_referencia(db, ref, rifa.rifador_id, {PropositoArchivo.FOTO_PREMIO})
    if datos.get("video"):
        archivos.validar_referencia(db, datos["video"], rifa.rifador_id, {PropositoArchivo.VIDEO_PREMIO})

    evs = evidencias(db, rifa.id)
    if not parcial:
        nuevo = {**actual, "descripcion": rifa.descripcion, **datos}
        n_fotos = len(fotos) if fotos is not None else len(_de_tipo(evs, TipoEvidencia.FOTO))
        errores = []
        if not nuevo.get("nombre"):
            errores.append(("nombre", "Escribe el nombre del premio."))
        if not nuevo.get("categoria"):
            errores.append(("categoria", "Elige una categoría."))
        if not nuevo.get("descripcion"):
            errores.append(("descripcion", "Escribe una descripción del premio."))
        if nuevo.get("valor") is None:
            errores.append(("valor", "Escribe el valor del premio."))
        if n_fotos < FOTOS_MINIMO:
            errores.append(("fotos", f"Sube al menos {FOTOS_MINIMO} fotos del premio. Llevas {n_fotos}."))
        _paso_incompleto(errores)

    if "nombre" in datos:
        rifa.nombre_premio = datos["nombre"]
    if "categoria" in datos:
        rifa.categoria = datos["categoria"]
    if "descripcion" in datos:
        rifa.descripcion = datos["descripcion"]
    if "valor" in datos:
        rifa.valor_premio = datos["valor"]
        _actualizar_poliza_aliada(rifa, params)
    if fotos is not None:
        for e in _de_tipo(evs, TipoEvidencia.FOTO):
            db.delete(e)
        for i, ref in enumerate(fotos):
            db.add(EvidenciaRifa(rifa_id=rifa.id, tipo=TipoEvidencia.FOTO, archivo_ref=ref, orden=i))
    if "video" in datos:
        for e in _de_tipo(evs, TipoEvidencia.VIDEO):
            db.delete(e)
        if datos["video"]:
            db.add(EvidenciaRifa(rifa_id=rifa.id, tipo=TipoEvidencia.VIDEO, archivo_ref=datos["video"], orden=0))
    _tocar(rifa)
    db.commit()
    return rifa


def _validar_tamano(db: Session, params: Parametros, cantidad: int) -> None:
    catalogo.tamano_para_crear(db, cantidad)
    if cantidad not in params.tamanos_rifa:  # pragma: no cover (el catálogo y los parámetros coinciden)
        catalogo.cifras_para(params, cantidad)


def error_regla_40(params: Parametros, cantidad: int, precio: int, valor: int) -> ErrorClover:
    r = reglas.regla_40(params, cantidad, precio, valor)
    return ErrorClover(
        "REGLA_40_INCUMPLIDA",
        r.mensaje() or "",
        422,
        detalles={
            "total_emitido": r.total_emitido,
            "premio_minimo": r.premio_minimo,
            "valor_premio": r.valor_premio,
            "precio_maximo": r.precio_maximo,
        },
    )


def guardar_numeros(db: Session, rifa: Rifa, datos: dict[str, Any], parcial: bool = False) -> Rifa:
    """R8. Fuera de `parcial`, la combinación debe cumplir la regla del 40 %."""
    params = catalogo.parametros(db)
    bloqueable = any(
        k in datos and datos[k] != v for k, v in (("cantidad", rifa.cantidad_boletos), ("precio", rifa.precio_boleto))
    )
    _exigir_editable(db, rifa, bloqueable)
    if datos.get("cantidad") is not None:
        _validar_tamano(db, params, datos["cantidad"])
    if datos.get("precio") is not None and datos["precio"] <= 0:
        raise ErrorClover("PRECIO_INVALIDO", "El precio debe ser mayor que $ 0.", 422)
    cantidad = datos.get("cantidad", rifa.cantidad_boletos)
    precio = datos.get("precio", rifa.precio_boleto)
    if not parcial:
        errores = []
        if cantidad is None:
            errores.append(("cantidad", "Elige la cantidad de boletos."))
        if precio is None:
            errores.append(("precio", "Escribe el precio del boleto."))
        if rifa.valor_premio is None:
            errores.append(("valor", "Escribe primero el valor del premio en el paso 1."))
        _paso_incompleto(errores)
        if not reglas.regla_40(params, cantidad, precio, rifa.valor_premio).cumple:
            raise error_regla_40(params, cantidad, precio, rifa.valor_premio)
    if "cantidad" in datos:
        rifa.cantidad_boletos = datos["cantidad"]
    if "precio" in datos:
        rifa.precio_boleto = datos["precio"]
    _tocar(rifa)
    db.commit()
    return rifa


def guardar_sorteo(db: Session, rifa: Rifa, datos: dict[str, Any], parcial: bool = False) -> Rifa:
    """R9. Solo fechas válidas: día de la lotería y a más de N días de hoy. Cambiar de lotería borra la
    fecha si no llega una nueva."""
    params = catalogo.parametros(db)
    datos = {k: _limpio(v) for k, v in datos.items()}
    fecha_actual = bogota(rifa.fecha_sorteo).date() if rifa.fecha_sorteo else None
    bloqueable = ("loteria" in datos and datos["loteria"] != rifa.loteria_codigo) or (
        "fecha" in datos and datos["fecha"] != fecha_actual
    )
    _exigir_editable(db, rifa, bloqueable)
    codigo = datos.get("loteria", rifa.loteria_codigo)
    cambia_loteria = "loteria" in datos and datos["loteria"] != rifa.loteria_codigo
    fecha = datos.get("fecha", None if cambia_loteria else fecha_actual)
    if not parcial:
        errores = []
        if not codigo:
            errores.append(("loteria", "Elige una lotería."))
        if fecha is None:
            errores.append(("fecha", "Elige la fecha del sorteo."))
        _paso_incompleto(errores)
    if codigo:
        catalogo.loteria(db, codigo)
    elif fecha is not None:
        _paso_incompleto([("loteria", "Elige una lotería.")])
    fs = None
    if codigo and fecha is not None and (bloqueable or (not parcial and rifa.estado == E.BORRADOR)):
        try:
            fs = catalogo.validar_fecha_sorteo(db, codigo, fecha)
        except NoEncontrado:
            raise
        except ErrorClover as e:
            raise ErrorClover(e.codigo, e.mensaje, 422, e.detalles) from e
    rifa.loteria_codigo = codigo
    if fs is not None:
        rifa.fecha_sorteo = fs.sorteo_en
        rifa.cierre_ventas_en = fs.cierre_ventas_en
    elif fecha is None:
        rifa.fecha_sorteo = None
        rifa.cierre_ventas_en = None
    _actualizar_poliza_aliada(rifa, params)
    _tocar(rifa)
    db.commit()
    return rifa


def _validar_datos_evidencia(tipo: str, datos: dict[str, Any], rifa: Rifa, perfil: PerfilRifador | None) -> None:
    if len(json.dumps(datos, default=str)) > 2000:
        raise ErrorClover("DATOS_EVIDENCIA_LARGOS", "Los datos del documento son demasiado largos.", 422)
    if tipo == TipoEvidencia.FACTURA:
        a_nombre = str(datos.get("a_nombre_de") or "").strip()
        if perfil is not None and a_nombre and _normalizar(a_nombre) != _normalizar(perfil.nombre_titular):
            raise ErrorClover("FACTURA_A_NOMBRE_DE_OTRO", texto_factura_a_nombre_de_otro(perfil.nombre_titular), 422)
    elif tipo == TipoEvidencia.SERIAL:
        vin = str(datos.get("vin") or "").strip()
        identificador = vin or any(str(datos.get(k) or "").strip() for k in ("serial", "imei", "numero_serie"))
        if not identificador:
            raise ErrorClover("FALTA_SERIAL", "Escribe el número de serie del premio.", 422)
        if vin and len(vin) != 17:
            raise ErrorClover("VIN_INVALIDO", f"El número de chasis tiene 17 caracteres. Llevas {len(vin)}.", 422)


def agregar_evidencia(db: Session, rifa: Rifa, tipo: str, archivo_ref: str, datos: dict[str, Any]) -> EvidenciaRifa:
    """R10. Una evidencia por tipo: subir otra reemplaza la anterior («Cambiar»)."""
    _exigir_editable(db, rifa, bloqueable=False)
    archivos.validar_referencia(db, archivo_ref.strip(), rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
    _validar_datos_evidencia(tipo, datos, rifa, requisitos.perfil(db, rifa.rifador_id))
    for e in _de_tipo(evidencias(db, rifa.id), tipo):
        db.delete(e)
    ev = EvidenciaRifa(rifa_id=rifa.id, tipo=tipo, archivo_ref=archivo_ref.strip(), datos=datos, orden=0)
    db.add(ev)
    _tocar(rifa)
    db.commit()
    db.refresh(ev)
    return ev


def quitar_evidencia(db: Session, rifa: Rifa, evidencia_id: uuid.UUID) -> None:
    ev = db.get(EvidenciaRifa, evidencia_id)
    if ev is None or ev.rifa_id != rifa.id:
        raise NoEncontrado("No encontramos ese documento.", "EVIDENCIA_NO_ENCONTRADA")
    _exigir_editable(db, rifa, bloqueable=False)
    db.delete(ev)
    _tocar(rifa)
    db.commit()


def guardar_poliza(db: Session, rifa: Rifa, datos: dict[str, Any], parcial: bool = False) -> Rifa:
    """R11. Aliada: se cotiza con la prima de los parámetros. Propia: debe cubrir el premio y estar vigente
    hasta N meses después del sorteo."""
    params = catalogo.parametros(db)
    datos = {k: _limpio(v) for k, v in datos.items()}
    modo = datos["modo"]
    if rifa.estado == E.DEVUELTA:
        # En corrección solo se ajustan los datos de una póliza propia; la aliada ya se pagó.
        bloqueable = modo != rifa.poliza_modo or (
            modo == ModoPoliza.ALIADA and any(datos.get(k) for k in datos if k != "modo")
        )
    else:
        bloqueable = True
    _exigir_editable(db, rifa, bloqueable)
    if rifa.estado == E.DEVUELTA and modo == ModoPoliza.ALIADA:
        return rifa  # sin cambios: la póliza aliada ya se pagó
    if datos.get("valor_asegurado") is not None and datos["valor_asegurado"] <= 0:
        raise ErrorClover("VALOR_ASEGURADO_INVALIDO", "El valor asegurado debe ser mayor que $ 0.", 422)

    if modo == ModoPoliza.ALIADA:
        if not parcial and (rifa.valor_premio is None or rifa.fecha_sorteo is None):
            raise ErrorClover(
                "POLIZA_SIN_DATOS",
                "Para cotizar la póliza, completa el valor del premio (paso 1) y la fecha del sorteo (paso 3).",
                422,
            )
        rifa.poliza_modo = ModoPoliza.ALIADA
        rifa.poliza_numero = None
        rifa.poliza_documento_ref = None
        _actualizar_poliza_aliada(rifa, params)
    else:
        campos = ("aseguradora", "numero", "valor_asegurado", "vigente_hasta", "documento_ref")
        if rifa.poliza_modo != ModoPoliza.PROPIA:
            rifa.poliza_aseguradora = rifa.poliza_numero = rifa.poliza_documento_ref = None
            rifa.poliza_valor_asegurado = None
            rifa.poliza_vigente_hasta = None
        if datos.get("documento_ref"):
            archivos.validar_referencia(db, datos["documento_ref"], rifa.rifador_id, {PropositoArchivo.POLIZA})
        rifa.poliza_modo = ModoPoliza.PROPIA
        for campo in campos:
            if campo in datos:
                setattr(rifa, f"poliza_{campo}", datos[campo])
        errores = _errores_poliza_propia(rifa, params)
        de_valor = [e for e in errores if e[1] in ("POLIZA_NO_CUBRE_PREMIO", "POLIZA_VENCE_ANTES")]
        if de_valor:
            db.rollback()
            raise ErrorClover(de_valor[0][1], de_valor[0][2], 422, detalles={"campo": de_valor[0][0]})
        if not parcial and errores:
            db.rollback()
            _paso_incompleto([(c, m) for c, _, m in errores])
    _tocar(rifa)
    db.commit()
    return rifa


# ---- R12 · Resumen y pago previo -------------------------------------------------------------------


def _filas_pago(params: Parametros, rifa_o_valores: tuple[int, int, int, str | None], fts: dict[str, str]) -> dict:
    cantidad, precio, valor, modo = rifa_o_valores
    total = cantidad * precio
    aliada = modo != ModoPoliza.PROPIA
    previo = reglas.pago_previo(params, cantidad, precio, valor, aliada)
    filas = [
        {
            "concepto": "derechos",
            "titulo": "Derechos de explotación",
            "base": f"{formato_pb(params.derechos_explotacion_pb)} de {formato_pesos(total)}",
            "monto": previo.derechos,
            "fuente": fts.get("derechos_explotacion_pb", "ley"),
            "chip": chip(fts.get("derechos_explotacion_pb", "ley")),
        },
        {
            "concepto": "comision",
            "titulo": "Comisión Clover",
            "base": f"{formato_pb(params.comision_plataforma_pb)} de {formato_pesos(total)}",
            "monto": previo.comision,
            "fuente": fts.get("comision_plataforma_pb", "supuesto"),
            "chip": chip(fts.get("comision_plataforma_pb", "supuesto")),
        },
        {
            "concepto": "poliza",
            "titulo": "Póliza",
            "base": f"{formato_pb(params.poliza_prima_pb)} de {formato_pesos(valor)}, aseguradora aliada"
            if aliada
            else "Póliza propia · No la pagas en Clover",
            "monto": previo.poliza,
            "fuente": fts.get("poliza_prima_pb", "supuesto"),
            "chip": chip(fts.get("poliza_prima_pb", "supuesto")),
        },
    ]
    notas = [
        "Al cerrar las ventas, ajustamos derechos y comisión a lo que vendas y te devolvemos la diferencia. "
        "La póliza no se devuelve."
    ]
    if params.devolver_si_no_se_autoriza:
        notas.append("Si la rifa no se autoriza, te devolvemos los derechos y la comisión.")
    notas.append(NOTA_PORCENTAJES)
    return {"filas": filas, "total": previo.total, "notas": notas}


def resumen(db: Session, rifa: Rifa) -> dict[str, Any]:
    params = params_rifa(db, rifa)
    evs = evidencias(db, rifa.id)
    faltan = calcular_faltantes(db, rifa, params, evs, validar_fecha=rifa.estado == E.BORRADOR)
    req = requisitos.requisitos_para_enviar(db, rifa.rifador_id)
    cupo = cupo_info(db, rifa.rifador_id)
    pendiente = _pago_pendiente(db, rifa)
    pago_bloque = None
    if rifa.cantidad_boletos and rifa.precio_boleto and rifa.valor_premio:
        pago_bloque = _filas_pago(
            params, (rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio, rifa.poliza_modo), fuentes(db)
        )
    motivo = None
    if rifa.estado != E.BORRADOR:
        motivo = "Esta rifa ya está pagada. No tienes que pagar de nuevo."
    elif pendiente is not None:
        motivo = TEXTO_PAGO_PENDIENTE
    elif faltan:
        motivo = faltan[0].mensaje
    elif req:
        motivo = req[0].mensaje
    elif rifa.enviada_en is None and cupo["restantes"] <= 0:
        motivo = cupo["texto"]
    info = pago_previo_info(db, rifa)
    return {
        "codigo": rifa.codigo,
        "premio": bloque_premio(rifa, evs, db),
        "numeros": bloque_numeros(db, rifa, params),
        "sorteo": bloque_sorteo(db, rifa, params),
        "evidencias_listas": _evidencias_listas(evs),
        "poliza": bloque_poliza(rifa, params),
        "pago_previo": pago_bloque,
        "faltantes": [asdict(x) for x in faltan],
        "requisitos_rifador": [{"paso": "rifador", "campo": "", "codigo": r.codigo, "mensaje": r.mensaje} for r in req],
        "cupo": cupo,
        "medios_pago": params.medios_pago,
        "puede_pagar": motivo is None,
        "motivo_no_puede": motivo,
        "aviso_pago": info["aviso"] if info else None,
    }


def iniciar_pago_previo(
    db: Session, rifa: Rifa, medio: str, confirma_veracidad: bool, acepta_reglamento: bool, actor: Usuario
) -> tuple[Pago, reglas.PagoPrevio]:
    """R12 «Pagar y enviar a revisión»: valida todo y crea el cobro en la pasarela."""
    acceso.exigir_sin_suspension(db, actor)  # A15: suspendido no envía rifas
    if rifa.estado != E.BORRADOR:
        if rifa.derechos_pagados is not None:
            raise Conflicto("PAGO_PREVIO_YA_HECHO", "Esta rifa ya está pagada. No tienes que pagar de nuevo.")
        MAQUINA_RIFA.validar(rifa.estado, E.EN_REVISION)
    if _pago_pendiente(db, rifa) is not None:
        raise Conflicto("PAGO_PREVIO_PENDIENTE", TEXTO_PAGO_PENDIENTE)
    if not (confirma_veracidad and acepta_reglamento):
        raise ErrorClover("CASILLAS_SIN_MARCAR", "Marca las dos casillas para seguir.", 422)
    params = catalogo.parametros(db)
    if medio not in params.medios_pago:
        raise ErrorClover(
            "MEDIO_PAGO_INVALIDO", "Elige un medio de pago de la lista.", 422, detalles={"medios": params.medios_pago}
        )
    faltan = calcular_faltantes(db, rifa, params, evidencias(db, rifa.id))
    if faltan:
        de_fecha = next((x for x in faltan if x.codigo == "FECHA_SORTEO_YA_NO_VALIDA"), None)
        primero = de_fecha or faltan[0]
        raise ErrorClover(
            "FECHA_SORTEO_YA_NO_VALIDA" if de_fecha else "RIFA_INCOMPLETA",
            primero.mensaje,
            422,
            detalles={"faltantes": [asdict(x) for x in faltan]},
        )
    req = requisitos.requisitos_para_enviar(db, rifa.rifador_id)
    if req:
        raise Conflicto(
            req[0].codigo,
            req[0].mensaje,
            detalles={"requisitos": [{"codigo": r.codigo, "mensaje": r.mensaje} for r in req]},
        )
    if rifa.enviada_en is None:
        cupo = cupo_info(db, rifa.rifador_id)
        if cupo["restantes"] <= 0:
            raise Conflicto(
                "SIN_CUPO_MES",
                cupo["texto"],
                detalles={
                    "proximo_mes_desde": cupo["proximo_mes_desde"].isoformat(),
                    "ayuda": f"Podrás enviarla desde el {fecha_txt(cupo['proximo_mes_desde'])}.",
                },
            )
    assert rifa.cantidad_boletos and rifa.precio_boleto and rifa.valor_premio
    previo = reglas.pago_previo(
        params, rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio, rifa.poliza_modo == ModoPoliza.ALIADA
    )
    pago = pagos.crear_pago(
        db,
        TipoPago.PAGO_PREVIO_RIFA,
        previo.total,
        medio,
        actor,
        rifa_id=rifa.id,
        detalle={"derechos": previo.derechos, "comision": previo.comision, "poliza": previo.poliza},
    )
    rifa.pago_previo_referencia = pago.referencia
    _tocar(rifa)
    db.commit()
    return pago, previo


def _al_aprobar_pago_previo(db: Session, pago: Pago) -> str:
    """Pago previo aprobado: congela parámetros, guarda lo pagado, envía a revisión y asienta."""
    rifa = db.scalar(select(Rifa).where(Rifa.id == pago.rifa_id).with_for_update())
    if rifa is None or rifa.estado != E.BORRADOR or rifa.pago_previo_referencia != pago.referencia:
        raise pagos.PagoNoAplicable("La rifa ya no espera este pago.")
    params = catalogo.parametros(db)
    if rifa.enviada_en is None:
        cupo = cupo_info(db, rifa.rifador_id)
        if cupo["restantes"] <= 0:
            raise pagos.PagoNoAplicable(cupo["texto"])
    if calcular_faltantes(db, rifa, params, evidencias(db, rifa.id)):
        raise pagos.PagoNoAplicable(
            "Tu rifa ya no cumple todo lo necesario para enviarla. Te devolvemos el dinero; revísala y paga de nuevo."
        )
    assert rifa.cantidad_boletos and rifa.precio_boleto and rifa.valor_premio
    aliada = rifa.poliza_modo == ModoPoliza.ALIADA
    previo = reglas.pago_previo(params, rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio, aliada)
    if previo.total != pago.monto:
        raise pagos.PagoNoAplicable(
            "Los valores de la rifa cambiaron después de crear el pago. Te devolvemos el dinero; paga de nuevo."
        )
    ahora = reloj.ahora()
    rifa.parametros_congelados = params.como_dict()
    rifa.derechos_pagados = previo.derechos
    rifa.comision_pagada = previo.comision
    rifa.poliza_pagada = previo.poliza
    rifa.comprobante_derechos = f"DER-{pago.referencia.removeprefix('PG-')}"
    if aliada:
        _actualizar_poliza_aliada(rifa, params)
        rifa.poliza_numero = NUMERO_POLIZA_ALIADA
    if rifa.enviada_en is None:
        rifa.enviada_en = ahora
    actor = db.get(Usuario, pago.pagador_id)
    ciclo.cambiar_estado(db, rifa, E.EN_REVISION, actor, "Pago previo aprobado", {"pago": pago.referencia})
    pagos.asentar(
        db,
        f"Pago previo de la rifa {rifa.codigo} ({pago.referencia})",
        [
            ("pasarela_por_cobrar", previo.total, 0),
            ("derechos_por_pagar_operador", 0, previo.derechos),
            ("comision_cobrada_anticipada", 0, previo.comision),
            ("poliza_por_pagar_aseguradora", 0, previo.poliza),
        ],
        rifa_id=rifa.id,
        pago_id=pago.id,
    )
    return "rifa_en_revision"


def _al_rechazar_pago_previo(db: Session, pago: Pago) -> str:
    rifa = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
    if rifa is not None and rifa.estado == E.BORRADOR and rifa.pago_previo_referencia == pago.referencia:
        rifa.pago_previo_referencia = None
        _tocar(rifa)
    return "rifa_sigue_en_borrador"


pagos.registrar_manejador(TipoPago.PAGO_PREVIO_RIFA, _al_aprobar_pago_previo, _al_rechazar_pago_previo)


# ---- R10/R13 · Reenvío y publicación ---------------------------------------------------------------


def reenviar(db: Session, rifa: Rifa, actor: Usuario) -> Rifa:
    """Con observaciones → en revisión, sin pagar de nuevo."""
    MAQUINA_RIFA.validar(rifa.estado, E.EN_REVISION)
    acceso.exigir_sin_suspension(db, actor)  # A15: suspendido no envía rifas
    if rifa.estado != E.DEVUELTA:
        raise Conflicto("NO_HAY_OBSERVACIONES", "Esta rifa no tiene observaciones por corregir.")
    params = params_rifa(db, rifa)
    faltan = calcular_faltantes(db, rifa, params, evidencias(db, rifa.id), validar_fecha=False)
    if faltan:
        raise ErrorClover(
            "RIFA_INCOMPLETA", faltan[0].mensaje, 422, detalles={"faltantes": [asdict(x) for x in faltan]}
        )
    ciclo.cambiar_estado(db, rifa, E.EN_REVISION, actor, "Corrección enviada")
    rifa.observaciones = None
    db.commit()
    return rifa


def publicar(db: Session, rifa: Rifa, actor: Usuario) -> Rifa:
    """R13 «Publicar rifa»: autorizada → en venta. Crea la tabla de números."""
    MAQUINA_RIFA.validar(rifa.estado, E.EN_VENTA)
    acceso.exigir_sin_suspension(db, actor)  # A15: suspendido no publica rifas
    ahora = reloj.ahora()
    if rifa.cierre_ventas_en is None or rifa.cierre_ventas_en <= ahora:
        raise Conflicto("CIERRE_VENTAS_PASADO", "Ya pasó el cierre de ventas de esta rifa. No se puede publicar.")
    boletos_numeros.inicializar_numeros(db, rifa)
    rifa.publicada_en = ahora
    ciclo.cambiar_estado(db, rifa, E.EN_VENTA, actor, "Publicada por el rifador")
    db.commit()
    return rifa


# ---- Simulador (R8) ---------------------------------------------------------------------------------


def simular(db: Session, cantidad: int, precio: int, valor_premio: int, poliza: str) -> dict[str, Any]:
    params = catalogo.parametros(db)
    _validar_tamano(db, params, cantidad)
    aliada = poliza == ModoPoliza.ALIADA
    sim = reglas.simular(params, cantidad, precio, valor_premio, aliada)
    fts = fuentes(db)
    previo = sim["pago_previo"]
    pasarela = fts.get("pasarela_pb", "supuesto")
    conceptos = [
        {
            "concepto": "derechos",
            "titulo": "Derechos de explotación",
            "porcentaje_pb": params.derechos_explotacion_pb,
            "porcentaje_texto": f"{formato_pb(params.derechos_explotacion_pb)} del total emitido",
            "monto": previo["derechos"],
            "fuente": fts.get("derechos_explotacion_pb", "ley"),
            "chip": chip(fts.get("derechos_explotacion_pb", "ley")),
        },
        {
            "concepto": "comision",
            "titulo": "Comisión Clover",
            "porcentaje_pb": params.comision_plataforma_pb,
            "porcentaje_texto": f"{formato_pb(params.comision_plataforma_pb)} del total emitido",
            "monto": previo["comision"],
            "fuente": fts.get("comision_plataforma_pb", "supuesto"),
            "chip": chip(fts.get("comision_plataforma_pb", "supuesto")),
        },
        {
            "concepto": "poliza",
            "titulo": "Póliza",
            "porcentaje_pb": params.poliza_prima_pb if aliada else None,
            "porcentaje_texto": f"{formato_pb(params.poliza_prima_pb)} del valor del premio, con la aseguradora aliada"
            if aliada
            else "Póliza propia · No la pagas en Clover",
            "monto": previo["poliza"],
            "fuente": fts.get("poliza_prima_pb", "supuesto"),
            "chip": chip(fts.get("poliza_prima_pb", "supuesto")),
        },
        {
            "concepto": "pasarela",
            "titulo": "Pasarela de pagos",
            "porcentaje_pb": params.pasarela_pb,
            "porcentaje_texto": f"{formato_pb(params.pasarela_pb)} de lo vendido",
            "monto": None,
            "fuente": pasarela,
            "chip": chip(pasarela),
        },
        {
            "concepto": "premio_minimo",
            "titulo": "Premio mínimo",
            "porcentaje_pb": params.premio_minimo_pb,
            "porcentaje_texto": f"{formato_pb(params.premio_minimo_pb)} del total emitido",
            "monto": sim["regla_40"]["premio_minimo"],
            "fuente": fts.get("premio_minimo_pb", "ley"),
            "chip": chip(fts.get("premio_minimo_pb", "ley")),
        },
    ]
    parcial = formato_pb(params.simulador_escenario_parcial_pb)
    titulos = {"todo": "Si vendes todo", "parcial": f"Si vendes el {parcial}"}
    escenarios = [{**e, "titulo": titulos.get(e["nombre"], e["nombre"])} for e in sim["escenarios"]]
    cumple = sim["regla_40"]["cumple"]
    por_validar, aviso = aviso_tamano(db, cantidad)
    return {
        "tamano_por_validar": por_validar,
        "aviso_tamano": aviso,
        "regla_40": regla_40_salida(params, cantidad, precio, valor_premio),
        "pago_previo": previo,
        "conceptos": conceptos,
        "escenarios": escenarios,
        "numeracion": _numeracion(params, cantidad),
        "ayuda": _ayuda_tamano(params, cantidad),
        "ayuda_precio": _ayuda_precio(params, cantidad, valor_premio),
        "cuentas_ocultas": None
        if cumple
        else f"Las cuentas aparecen cuando la rifa cumpla la regla del {formato_pb(params.premio_minimo_pb)}.",
        "nota": NOTA_PORCENTAJES,
    }


# ---- Panel · A4 Revisión de rifas --------------------------------------------------------------------


def _porcentaje_premio(rifa: Rifa) -> str | None:
    total = rifa.total_emitido
    if not total or not rifa.valor_premio:
        return None
    por_mil = (rifa.valor_premio * 1000 + total // 2) // total
    return formato_pb(por_mil * 10)


def chequeo_reglas(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    """A4 · Lo calcula el sistema con los datos de la rifa. No es una sugerencia: es la regla."""
    instante = rifa.enviada_en or reloj.ahora()
    c = ciclo.cupo_mes(db, rifa.rifador_id, instante)
    return _chequeo(
        rifa,
        params_rifa(db, rifa),
        evidencias(db, rifa.id),
        requisitos.perfil(db, rifa.rifador_id),
        c.usadas,
        c.mes,
        _pago_por_referencia(db, rifa.pago_previo_referencia),
        instante,
    )


def chequeos_lote(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, list[dict[str, Any]]]:
    """El mismo chequeo de `chequeo_reglas` para varias rifas, con un número fijo de consultas (listas A4/A5)."""
    if not rifas:
        return {}
    ids = [r.id for r in rifas]
    rifadores = {r.rifador_id for r in rifas}
    evs: dict[uuid.UUID, list[EvidenciaRifa]] = {i: [] for i in ids}
    for e in db.scalars(
        select(EvidenciaRifa)
        .where(EvidenciaRifa.rifa_id.in_(ids))
        .order_by(EvidenciaRifa.tipo, EvidenciaRifa.orden, EvidenciaRifa.creada_en)
    ):
        evs[e.rifa_id].append(e)
    perfiles = {
        p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(rifadores)))
    }
    refs = {r.pago_previo_referencia for r in rifas if r.pago_previo_referencia}
    pagos_ref = {p.referencia: p for p in db.scalars(select(Pago).where(Pago.referencia.in_(refs)))} if refs else {}
    mes_local = func.to_char(func.timezone(str(reloj.ZONA_NEGOCIO), Rifa.enviada_en), "YYYY-MM")
    por_mes = {
        (rid, mes): int(n)
        for rid, mes, n in db.execute(
            select(Rifa.rifador_id, mes_local, func.count())
            .where(Rifa.rifador_id.in_(rifadores), Rifa.enviada_en.is_not(None))
            .group_by(Rifa.rifador_id, mes_local)
        )
    }
    vigentes: Parametros | None = None
    ahora = reloj.ahora()
    salida: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for r in rifas:
        if r.parametros_congelados:
            params = catalogo.parametros_desde_dict(r.parametros_congelados)
        else:
            vigentes = vigentes or catalogo.parametros(db)
            params = vigentes
        instante = r.enviada_en or ahora
        mes = f"{instante.astimezone(reloj.ZONA_NEGOCIO):%Y-%m}"
        salida[r.id] = _chequeo(
            r,
            params,
            evs[r.id],
            perfiles.get(r.rifador_id),
            por_mes.get((r.rifador_id, mes), 0),
            mes,
            pagos_ref.get(r.pago_previo_referencia or ""),
            instante,
        )
    return salida


def _chequeo(
    rifa: Rifa,
    params: Parametros,
    evs: list[EvidenciaRifa],
    perfil: PerfilRifador | None,
    usadas_en_mes: int,
    mes_envio: str,
    pago: Pago | None,
    instante: datetime,
) -> list[dict[str, Any]]:
    salida = []

    # 1. Premio de al menos el 40 %
    total = rifa.total_emitido
    if total and rifa.valor_premio:
        r40 = reglas.regla_40(params, rifa.cantidad_boletos or 0, rifa.precio_boleto or 0, rifa.valor_premio)
        dato = (
            f"{formato_pesos(rifa.valor_premio)} de {formato_pesos(total)} = {_porcentaje_premio(rifa)} · "
            f"mínimo {formato_pesos(r40.premio_minimo)}"
        )
        cumple = r40.cumple
    else:
        dato, cumple = "Faltan datos del premio o de los boletos", False
    salida.append(
        {
            "clave": "premio_minimo",
            "regla": f"Premio de al menos el {formato_pb(params.premio_minimo_pb)} del total emitido",
            "dato": dato,
            "cumple": cumple,
        }
    )

    # 2. Máximo de rifas al mes
    usadas = usadas_en_mes + (0 if rifa.enviada_en else 1)
    mes = MESES[int(mes_envio[5:7]) - 1]
    salida.append(
        {
            "clave": "max_rifas_mes",
            "regla": f"Máximo {params.max_rifas_mes} rifas al mes por rifador",
            "dato": f"{usadas} en {mes} de {mes_envio[:4]}",
            "cumple": usadas <= params.max_rifas_mes,
        }
    )

    # 3. Sorteo a más de N días del envío
    if rifa.fecha_sorteo:
        base = bogota(instante).date()
        sorteo = bogota(rifa.fecha_sorteo).date()
        dias = (sorteo - base).days
        dato, cumple = f"{fecha_txt(base)} → {fecha_txt(sorteo)} = {dias} días", dias > params.dias_minimos_sorteo
    else:
        dato, cumple = "Sin fecha de sorteo", False
    salida.append(
        {
            "clave": "fecha_sorteo",
            "regla": f"Sorteo a más de {params.dias_minimos_sorteo} días del envío",
            "dato": dato,
            "cumple": cumple,
        }
    )

    # 4. Póliza por el valor del premio y con la vigencia exigida
    minima = vigencia_minima(rifa, params)
    if rifa.poliza_valor_asegurado is not None and rifa.valor_premio:
        cubre = rifa.poliza_valor_asegurado >= rifa.valor_premio
        vigente = minima is None or (rifa.poliza_vigente_hasta is not None and rifa.poliza_vigente_hasta >= minima)
        hasta = f" hasta el {fecha_txt(rifa.poliza_vigente_hasta)}" if rifa.poliza_vigente_hasta else ""
        dato = f"{formato_pesos(rifa.poliza_valor_asegurado)}{hasta} · premio {formato_pesos(rifa.valor_premio)}"
        cumple = cubre and vigente
    else:
        dato, cumple = "Sin póliza", False
    salida.append({"clave": "poliza", "regla": "Póliza por el valor del premio", "dato": dato, "cumple": cumple})

    # 5. Factura a nombre del rifador
    factura = next(iter(_de_tipo(evs, TipoEvidencia.FACTURA)), None)
    if factura is None:
        dato, cumple = "Sin factura", False
    else:
        d = factura.datos or {}
        a_nombre = d.get("a_nombre_de") or (perfil.nombre_titular if perfil else "—")
        numero = d.get("numero_factura")
        dato = f"Factura {'N.º ' + str(numero) + ' ' if numero else ''}a nombre de {a_nombre}"
        cumple = not _factura_de_otro(factura, perfil)
    salida.append(
        {"clave": "factura", "regla": "Premio nuevo con factura a nombre del rifador", "dato": dato, "cumple": cumple}
    )

    # 6. Derechos pagados por adelantado
    pagados = rifa.derechos_pagados is not None and pago is not None and pago.estado == EstadoPago.APROBADO
    dato = (
        f"{formato_pesos(rifa.derechos_pagados or 0)} · {rifa.comprobante_derechos} · {pago.referencia if pago else ''}"
        if rifa.derechos_pagados is not None
        else "Sin pago"
    )
    salida.append(
        {
            "clave": "derechos",
            "regla": f"Derechos del {formato_pb(params.derechos_explotacion_pb)} pagados por adelantado",
            "dato": dato.strip(" ·"),
            "cumple": pagados,
        }
    )
    return salida


def _resumen_chequeo(chequeo: list[dict[str, Any]]) -> str:
    return f"{sum(1 for c in chequeo if c['cumple'])} de {len(chequeo)} cumplen"


# Plazos de las colas del panel (supuestos de pantalla, no reglas legales; panel/g1.md A4 y A5):
PLAZO_REVISION_HORAS = 72  # A4: revisar una rifa desde que llega a revisión
PLAZO_RADICAR_DIAS_HABILES = 2  # A5: radicar desde la aprobación
PLAZO_RESPUESTA_OPERADOR_DIAS_HABILES = 15  # A5: el operador responde desde el radicado
HORA_LIMITE_TRAMITE = "18:00"  # A5: los plazos en días hábiles vencen a esta hora
# Riesgo de A4 derivado de las reglas que fallan (supuesto: el panel lo deriva igual; BRECHAS §0.8).
RIESGO_ALTO_DESDE = 2
ORDEN_RIESGO = {"alto": 0, "medio": 1, "bajo": 2}


def riesgo_por_reglas(fallan: int) -> str:
    """«alto» con 2 o más reglas que fallan, «medio» con 1 y «bajo» con 0 (supuesto)."""
    return "alto" if fallan >= RIESGO_ALTO_DESDE else "medio" if fallan == 1 else "bajo"


def sumar_habiles(desde: datetime, dias: int, hora: str | None, libres: set[date]) -> datetime:
    """Igual a `catalogo.sumar_dias_habiles`, con los festivos ya leídos (para listas sin N+1)."""
    inicio = desde.astimezone(reloj.ZONA_NEGOCIO)
    dia = inicio.date()
    contados = 0
    while contados < dias:
        dia += timedelta(days=1)
        if dia.weekday() < 5 and dia not in libres:
            contados += 1
    hh, mm = (int(x) for x in (hora or inicio.strftime("%H:%M")).split(":"))
    return datetime.combine(dia, time(hh, mm), tzinfo=reloj.ZONA_NEGOCIO)


def habiles_entre(desde: datetime, hasta: datetime, libres: set[date]) -> int:
    """Días hábiles completos que pasaron después de `desde` hasta `hasta` (el día de inicio no cuenta)."""
    d0 = desde.astimezone(reloj.ZONA_NEGOCIO).date()
    d1 = hasta.astimezone(reloj.ZONA_NEGOCIO).date()
    n = 0
    dia = d0
    while dia < d1:
        dia += timedelta(days=1)
        if dia.weekday() < 5 and dia not in libres:
            n += 1
    return n


def festivos_para(db: Session, desde: datetime | None, dias: int) -> set[date]:
    if desde is None:
        return set()
    d = desde.astimezone(reloj.ZONA_NEGOCIO).date()
    fin = max(d, reloj.hoy_bogota()) + timedelta(days=dias * 3 + 15)
    return catalogo.festivos(db, d, fin)


def llegadas(db: Session, ids: list[uuid.UUID], estados: tuple[str, ...]) -> dict[tuple[uuid.UUID, str], datetime]:
    """Última vez que cada rifa llegó a cada estado (historial), en una consulta."""
    if not ids:
        return {}
    filas = db.execute(
        select(HistorialEstadoRifa.rifa_id, HistorialEstadoRifa.hacia, func.max(HistorialEstadoRifa.ocurrido_en))
        .where(HistorialEstadoRifa.rifa_id.in_(ids), HistorialEstadoRifa.hacia.in_(estados))
        .group_by(HistorialEstadoRifa.rifa_id, HistorialEstadoRifa.hacia)
    )
    return {(rid, hacia): cuando for rid, hacia, cuando in filas}


def _vence_panel(rifa: Rifa, llegada: dict[tuple[uuid.UUID, str], datetime], libres: set[date]) -> datetime | None:
    if rifa.estado == E.EN_REVISION:
        desde = llegada.get((rifa.id, E.EN_REVISION)) or rifa.enviada_en
        return bogota(desde + timedelta(hours=PLAZO_REVISION_HORAS)) if desde else None
    if rifa.estado == E.APROBADA:
        desde = llegada.get((rifa.id, E.APROBADA))
        return sumar_habiles(desde, PLAZO_RADICAR_DIAS_HABILES, HORA_LIMITE_TRAMITE, libres) if desde else None
    return None


def _filtro_texto(q: str | None) -> Any:
    if not q or not q.strip():
        return None
    patron = f"%{q.strip()}%"
    return (
        Rifa.codigo.ilike(patron)
        | Rifa.nombre_premio.ilike(patron)
        | Rifa.radicado.ilike(patron)
        | PerfilRifador.nombre_titular.ilike(patron)
    )


def _filtro_loteria(db: Session, loteria: str | None) -> Any:
    if not loteria or not loteria.strip():
        return None
    valor = loteria.strip()
    codigos = [
        lot.codigo
        for lot in db.scalars(select(Loteria))
        if lot.codigo == valor or _normalizar(lot.nombre) == _normalizar(valor)
    ]
    return Rifa.loteria_codigo.in_(codigos)


def listar_panel(
    db: Session,
    estado: str | None,
    pag: Paginacion,
    q: str | None = None,
    loteria: str | None = None,
    riesgo: str | None = None,
    orden: str | None = None,
) -> dict[str, Any]:
    """A4 · Cola de rifas. `riesgo` y `orden=riesgo_y_vencimiento` se calculan con el chequeo (no están en la
    base): en ese caso se leen todas las rifas del filtro y se pagina en memoria (colas del panel, cortas)."""
    q_base = select(Rifa).outerjoin(PerfilRifador, PerfilRifador.usuario_id == Rifa.rifador_id)
    if estado:
        q_base = q_base.where(Rifa.estado == estado)
    for f in (_filtro_texto(q), _filtro_loteria(db, loteria)):
        if f is not None:
            q_base = q_base.where(f)
    orden_sql = (Rifa.enviada_en.asc().nulls_last(), Rifa.creada_en, Rifa.codigo)
    en_memoria = bool(riesgo) or orden == "riesgo_y_vencimiento"
    if en_memoria:
        filas = list(db.scalars(q_base.order_by(*orden_sql)))
        total = len(filas)
    else:
        total = db.scalar(select(func.count()).select_from(q_base.subquery())) or 0
        filas = list(db.scalars(q_base.order_by(*orden_sql).offset(pag.desde).limit(pag.por_pagina)))
    chequeos = chequeos_lote(db, filas)
    usuarios = {
        u.id: u.codigo for u in db.scalars(select(Usuario).where(Usuario.id.in_({r.rifador_id for r in filas})))
    }
    titulares = {
        p.usuario_id: p.nombre_titular
        for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_({r.rifador_id for r in filas})))
    }
    lots = {lot.codigo: lot.nombre for lot in db.scalars(select(Loteria))}
    vendidos = boletos_numeros.ventas(db, [r.id for r in filas])
    llegada = llegadas(db, [r.id for r in filas], (E.EN_REVISION, E.APROBADA))
    primera = min((v for (_, h), v in llegada.items() if h == E.APROBADA), default=None)
    libres = festivos_para(db, primera, PLAZO_RADICAR_DIAS_HABILES)
    items = []
    for r in filas:
        chequeo = chequeos[r.id]
        fallan = [c["clave"] for c in chequeo if not c["cumple"]]
        items.append(
            {
                "codigo": r.codigo,
                "nombre": r.nombre_premio,
                "estado": r.estado,
                "rifador": titulares.get(r.rifador_id, ""),
                "valor_premio": r.valor_premio,
                "total_emitido": r.total_emitido,
                "porcentaje_premio": _porcentaje_premio(r),
                "loteria": lots.get(r.loteria_codigo or ""),
                "fecha_sorteo": bogota(r.fecha_sorteo),
                "enviada_en": bogota(r.enviada_en),
                "reglas": _resumen_chequeo(chequeo),
                "rifador_codigo": usuarios.get(r.rifador_id),
                "loteria_codigo": r.loteria_codigo,
                "reglas_que_fallan": fallan,
                "vendidos": vendidos.get(r.id, (0, 0))[0],
                "riesgo": riesgo_por_reglas(len(fallan)),
                "vence": _vence_panel(r, llegada, libres),
                "responsable": None,
                "modo_operador": r.modo_operador,
            }
        )
    if en_memoria:
        if riesgo:
            items = [i for i in items if i["riesgo"] == riesgo]
        if orden == "riesgo_y_vencimiento":
            lejano = datetime.max.replace(tzinfo=reloj.ZONA_NEGOCIO)
            items.sort(key=lambda i: (ORDEN_RIESGO[i["riesgo"]], i["vence"] or lejano))
        return pag.cortar(items).model_dump()
    return pag.armar(items, total).model_dump()


def detalle_panel(db: Session, rifa: Rifa) -> dict[str, Any]:
    params = params_rifa(db, rifa)
    evs = evidencias(db, rifa.id)
    perfil = requisitos.perfil(db, rifa.rifador_id)
    hist = ciclo.historial(db, rifa.id)
    actores = {h.actor_id for h in hist if h.actor_id}
    nombres = {
        u.id: f"{u.nombres or ''} {u.apellidos or ''}".strip() or u.codigo
        for u in db.scalars(select(Usuario).where(Usuario.id.in_(actores)))
    }
    usuario_rifador = db.get(Usuario, rifa.rifador_id)
    chequeo = chequeo_reglas(db, rifa)
    rifador = None
    if perfil is not None:
        c = ciclo.cupo_mes(db, rifa.rifador_id, rifa.enviada_en)
        rifador = {
            "codigo_usuario": usuario_rifador.codigo if usuario_rifador else None,
            "nombre": perfil.nombre_titular,
            "tipo_persona": perfil.tipo_persona,
            "nit": perfil.nit,
            "ciudad": perfil.ciudad,
            "verificado": perfil.verificado,
            "verificado_en": bogota(perfil.verificado_en),
            "rifas_realizadas": perfil.rifas_realizadas,
            "rifas_en_el_mes": c.usadas,
        }
    tramites = db.scalars(
        select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id).order_by(TramiteOperador.creado_en)
    )
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "modo_operador": rifa.modo_operador,
        "premio": bloque_premio(rifa, evs, db),
        "numeros": bloque_numeros(db, rifa, params),
        "sorteo": bloque_sorteo(db, rifa, params),
        "evidencias": [_evidencia_salida(e) for e in evs],
        "poliza": bloque_poliza(rifa, params),
        "pagos_previos": [
            {
                "referencia": p.referencia,
                "estado": p.estado,
                "medio": p.medio,
                "monto": p.monto,
                "detalle": p.detalle or {},
                "motivo": p.motivo,
                "creado_en": bogota(p.creado_en),
                "resuelto_en": bogota(p.resuelto_en),
            }
            for p in pagos_previos(db, rifa.id)
        ],
        "derechos_pagados": rifa.derechos_pagados,
        "comision_pagada": rifa.comision_pagada,
        "poliza_pagada": rifa.poliza_pagada,
        "comprobante_derechos": rifa.comprobante_derechos,
        "rifador": rifador,
        "chequeo": chequeo,
        "chequeo_resumen": _resumen_chequeo(chequeo),
        # Sugerencia del asistente (nunca decide). null mientras el módulo «asistente» no esté integrado.
        "sugerencia": proveedores.obtener("riesgo_rifas").sugerencia(db, rifa.codigo),
        "observaciones": rifa.observaciones,
        "radicado": rifa.radicado,
        "numero_autorizacion": rifa.numero_autorizacion,
        "autorizada_en": bogota(rifa.autorizada_en),
        "historial": [
            {
                "desde": h.desde,
                "hacia": h.hacia,
                "actor": nombres.get(h.actor_id) if h.actor_id else "Sistema",
                "motivo": h.motivo,
                "ocurrido_en": bogota(h.ocurrido_en),
            }
            for h in reversed(hist)
        ],
        "tramites": [
            {
                "tipo": t.tipo,
                "modo": t.modo,
                "estado": t.estado,
                "radicado": t.radicado,
                "numero_autorizacion": t.numero_autorizacion,
                "mensaje": t.mensaje,
                "creado_en": bogota(t.creado_en),
            }
            for t in tramites
        ],
    }


def _rechazar(
    db: Session,
    rifa: Rifa,
    motivo: str,
    observaciones: str | None,
    actor: Any,
    datos: dict[str, Any] | None = None,
) -> int | None:
    """Rifa rechazada (panel u operador). Si aplica, marca el pago previo por devolver (derechos + comisión;
    la póliza no se devuelve) y lo asienta."""
    rifa.observaciones = observaciones or motivo
    ciclo.cambiar_estado(db, rifa, E.RECHAZADA, actor, motivo, {"observaciones": rifa.observaciones, **(datos or {})})
    params = params_rifa(db, rifa)
    if not params.devolver_si_no_se_autoriza or rifa.derechos_pagados is None:
        return None
    pago = _pago_por_referencia(db, rifa.pago_previo_referencia)
    if pago is None or pago.estado != EstadoPago.APROBADO:
        return None
    derechos, comision = rifa.derechos_pagados or 0, rifa.comision_pagada or 0
    monto = derechos + comision
    if monto <= 0:
        return None
    pagos.marcar_por_devolver(db, pago, monto, motivo, actor)
    pagos.asentar(
        db,
        f"Rifa {rifa.codigo} no autorizada: se devuelven derechos y comisión",
        [
            ("derechos_por_pagar_operador", derechos, 0),
            ("comision_cobrada_anticipada", comision, 0),
            ("devoluciones_por_pagar", 0, monto),
        ],
        rifa_id=rifa.id,
        pago_id=pago.id,
    )
    return monto


LISTA_DEVOLVER = "devolver_rifa"
LISTA_RECHAZO = "rechazo_rifa"
CODIGO_MOTIVO_LIBRE = "otro"  # motivo de texto libre de la primera ronda


def quien_rechazo(db: Session, rifa_id: uuid.UUID) -> uuid.UUID | None:
    """Quien rechazó la rifa la última vez (para la separación de funciones de la reapertura)."""
    return db.scalar(
        select(HistorialEstadoRifa.actor_id)
        .where(HistorialEstadoRifa.rifa_id == rifa_id, HistorialEstadoRifa.hacia == E.RECHAZADA)
        .order_by(HistorialEstadoRifa.id.desc())
        .limit(1)
    )


def _reabierta(db: Session, rifa_id: uuid.UUID) -> bool:
    return (
        db.scalar(
            select(func.count())
            .select_from(HistorialEstadoRifa)
            .where(
                HistorialEstadoRifa.rifa_id == rifa_id,
                HistorialEstadoRifa.desde == E.RECHAZADA,
                HistorialEstadoRifa.hacia == E.EN_REVISION,
            )
        )
        or 0
    ) > 0


def _motivos_decision(
    db: Session,
    decision: str,
    motivo: str | None,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
    codigos: list[str] | None,
) -> tuple[str | None, list[str], str | None]:
    """Devuelve (texto del motivo para el historial, códigos, detalle). Con los campos estructurados se
    valida contra la lista; con solo `motivo` (texto, primera ronda) se acepta como antes con código «otro»."""
    estructurado = motivo_codigo is not None or motivo_detalle is not None or bool(codigos)
    if decision == "aprobar":
        return motivo, [], motivo_detalle
    if not estructurado:
        if not motivo:
            raise ErrorClover("MOTIVO_OBLIGATORIO", "Escribe el motivo. El rifador lo ve.", 422)
        return motivo, [CODIGO_MOTIVO_LIBRE], None
    lista = LISTA_DEVOLVER if decision == "devolver" else LISTA_RECHAZO
    pedidos = list(codigos or []) if decision == "devolver" else []
    if motivo_codigo and motivo_codigo not in pedidos:
        pedidos.insert(0, motivo_codigo)
    if not pedidos:
        pedidos = [""]  # MOTIVO_REQUERIDO
    if decision == "rechazar" and len(pedidos) > 1:
        raise ErrorClover(
            "UN_SOLO_MOTIVO", "Para rechazar elige un solo motivo de la lista.", 422, detalles={"lista": lista}
        )
    elegidos = [catalogo_motivos.validar(db, lista, c, motivo_detalle) for c in pedidos]
    texto = motivo or "; ".join(m.texto for m in elegidos)
    return texto, [m.codigo for m in elegidos], (motivo_detalle or "").strip()


def decidir(
    db: Session,
    codigo: str,
    decision: str,
    motivo: str | None,
    observaciones: str | None,
    actor: Usuario,
    *,
    motivo_codigo: str | None = None,
    motivo_detalle: str | None = None,
    motivos: list[str] | None = None,
) -> dict[str, Any]:
    """A4 · Aprobar, devolver (con observaciones) o rechazar.

    Motivo estructurado: devolver con `motivos` (uno o más códigos de `devolver_rifa`) o `motivo_codigo`, y
    `motivo_detalle` (el mensaje para el rifador); rechazar con `motivo_codigo` de `rechazo_rifa` y
    `motivo_detalle`. Solo `motivo` (texto) sigue valiendo como en la primera ronda (código «otro»)."""
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    motivo = _limpio(motivo)
    observaciones = _limpio(observaciones)
    hacia = {"aprobar": E.APROBADA, "devolver": E.DEVUELTA, "rechazar": E.RECHAZADA}[decision]
    MAQUINA_RIFA.validar(rifa.estado, hacia)
    texto, codigos, detalle = _motivos_decision(db, decision, motivo, motivo_codigo, motivo_detalle, motivos)
    if _reabierta(db, rifa.id) and quien_rechazo(db, rifa.id) == actor.id:
        raise Conflicto(
            "SEPARACION_DE_FUNCIONES",
            "Tú rechazaste esta rifa: la revisión reabierta la decide otra persona del equipo.",
            detalles={"paso": "decidir"},
        )
    datos_motivo = {"motivo_codigos": codigos, "motivo_detalle": detalle} if codigos else {}
    devolucion = None
    if decision == "aprobar":
        fallan = [c for c in chequeo_reglas(db, rifa) if not c["cumple"]]
        if fallan:
            perfil = requisitos.perfil(db, rifa.rifador_id)
            quien = perfil.nombre_titular if perfil else "el rifador"
            n = len(fallan)
            raise Conflicto(
                "REGLAS_NO_CUMPLIDAS",
                f"No puedes aprobar: {n} {_plural(n, 'regla no se cumple', 'reglas no se cumplen')}. "
                f"Devuélvela para que {quien} {_plural(n, 'la corrija', 'las corrija')} o recházala.",
                detalles={"reglas": [c["clave"] for c in fallan]},
            )
        ciclo.cambiar_estado(db, rifa, E.APROBADA, actor, texto or "Revisión aprobada")
        mensaje = "Rifa aprobada. Queda en la bitácora."
    elif decision == "devolver":
        rifa.observaciones = observaciones or detalle or texto
        ciclo.cambiar_estado(db, rifa, E.DEVUELTA, actor, texto, {"observaciones": rifa.observaciones, **datos_motivo})
        mensaje = "Rifa devuelta. Queda en la bitácora."
    else:
        devolucion = _rechazar(db, rifa, texto or "", observaciones or detalle or None, actor, datos_motivo)
        mensaje = "Rifa rechazada. Queda en la bitácora."
    db.commit()
    return {
        "codigo": rifa.codigo,
        "estado": rifa.estado,
        "mensaje": mensaje,
        "devolucion": devolucion,
        "motivo_codigos": codigos,
    }


# ---- Panel · A4 Reapertura con doble aprobación («rifa.reabrir») -----------------------------------

ACCION_REABRIR = "rifa.reabrir"


def _separacion_reapertura(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    if paso not in ("pedir", "aprobar"):
        return None
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == ap.objeto_id.upper()))
    if rifa is not None and quien_rechazo(db, rifa.id) == actor.id:
        return (
            "Tú rechazaste esta rifa: otra persona del equipo pide y aprueba la reapertura."
            if paso == "pedir"
            else "Tú rechazaste esta rifa: la segunda aprobación la da otra persona del equipo."
        )
    return None


def _validar_reapertura(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, objeto_id)
    if rifa.estado != E.RECHAZADA:
        raise Conflicto(
            "RIFA_NO_RECHAZADA",
            "Solo se reabre una rifa rechazada.",
            detalles={"estado": rifa.estado, "codigo": rifa.codigo},
        )
    return {"rifa_codigo": rifa.codigo, "estado_anterior": rifa.estado, "nombre": rifa.nombre_premio}


def _al_aprobar_reapertura(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    rifa = ciclo.obtener(db, ap.objeto_id, bloquear=True)
    if rifa.estado != E.RECHAZADA:
        raise Conflicto(
            "RIFA_NO_RECHAZADA",
            "La rifa ya no está rechazada. Rechaza este pedido.",
            detalles={"estado": rifa.estado, "codigo": rifa.codigo},
        )
    ciclo.cambiar_estado(
        db,
        rifa,
        E.EN_REVISION,
        actor,
        f"Reabierta con doble aprobación ({ap.codigo})",
        {"aprobacion": ap.codigo, "pedida_por": str(ap.pedida_por), "motivo_codigo": ap.motivo_codigo},
    )
    devolucion_anulada = 0
    pago = _pago_por_referencia(db, rifa.pago_previo_referencia)
    if pago is not None and pago.estado == EstadoPago.POR_DEVOLVER:
        derechos, comision = rifa.derechos_pagados or 0, rifa.comision_pagada or 0
        devolucion_anulada = pagos.anular_devolucion(db, pago, f"Rifa reabierta ({ap.codigo})", actor)
        if derechos + comision > 0:
            pagos.asentar(
                db,
                f"Rifa {rifa.codigo} reabierta: se anula la devolución de derechos y comisión",
                [
                    ("devoluciones_por_pagar", derechos + comision, 0),
                    ("derechos_por_pagar_operador", 0, derechos),
                    ("comision_cobrada_anticipada", 0, comision),
                ],
                rifa_id=rifa.id,
                pago_id=pago.id,
            )
    return {"rifa_codigo": rifa.codigo, "estado": str(rifa.estado), "devolucion_anulada": devolucion_anulada}


registrar_accion(
    ACCION_REABRIR,
    "rifa",
    "rifas.reabrir",
    "rifas.reabrir",
    _al_aprobar_reapertura,
    _validar_reapertura,
    _separacion_reapertura,
    lista_motivos="reabrir_rifa",
    lista_rechazo="rechazo_reapertura",
    titulo="Reabrir una rifa rechazada",
)


def aprobacion_pendiente(db: Session, codigo: str) -> Aprobacion:
    """La reapertura pendiente de una rifa (para los atajos `/reapertura/aprobacion` y `/rechazo`)."""
    ap = db.scalar(
        select(Aprobacion).where(
            Aprobacion.accion == ACCION_REABRIR,
            Aprobacion.objeto_id == codigo.upper(),
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
    )
    if ap is None:
        raise NoEncontrado("Esta rifa no tiene una reapertura pendiente.", "APROBACION_NO_ENCONTRADA")
    return ap


# ---- Panel · A5 Autorizaciones -------------------------------------------------------------------------


def radicar(db: Session, codigo: str, actor: Usuario, radicacion: dict[str, Any] | None = None) -> dict[str, Any]:
    """A5 · Aprobada → radicada ante el operador del modo grabado en la rifa (ver `tramites.radicar`)."""
    from app.modulos.rifas import tramites

    return tramites.radicar(db, codigo, actor, radicacion)
