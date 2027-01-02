"""Boletos: números (C4), reservas (C4–C6, C8), pago de la compra (C6), boletos nominativos (C7, C9,
C10) y verificador público (C15).

Contrato público (además de `numeros.py`):
    al_aprobar(db, pago) -> "boletos_emitidos"    manejador del pago «compra_boletos» (no hace commit);
                                                    lanza PagoNoAplicable si la reserva ya no aplica
    al_rechazar(db, pago) -> "reserva_sigue_activa" | "numeros_liberados"   (no hace commit)
    conteos_de_rifas(db, rifas) -> {rifa_id: Conteos}  conteos con caché validada por huella (C1, C2)
    exigir_compra_minima(db, rifa, elegidos)        lanza COMPRA_MINIMA si no llega al mínimo de la rifa (no escribe)
    ocupados_de(db, codigo, pedidos, usuario)       de los números pedidos, los que no están libres
    validar_compra(db, rifa, usuario)               lo que la reserva con sesión exige antes de apartar números
                                                    (rifa en venta y sin cierre, quién compra, sanción y bloqueo);
                                                    lo usa la compra guiada del asistente (no escribe)
Ambos quedan registrados en `pagos` al importar este módulo.

Garantía de no doble venta: reservar es UN `UPDATE numeros_rifa ... WHERE estado = 'disponible'` dentro
de la transacción que crea la reserva; si no se tomaron todos los números pedidos, se deshace todo. Antes se
toman los candados de los números pedidos en orden, para que dos compras grandes que se cruzan no se bloqueen
entre sí.
Las demás funciones de escritura hacen commit al terminar.
"""

import random
import re
import threading
import uuid
import zlib
from collections import Counter, OrderedDict
from collections.abc import Iterable
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import Integer, and_, any_, func, literal, or_, select, text, update
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.config import obtener_settings
from app.core.dinero import MONEDA, formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.paginacion import Paginacion
from app.core.seguridad import codigo_alfanumerico, comparar, huella, token_opaco
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos import apartados, numeros
from app.modulos.boletos.modelos import (
    MAQUINA_BOLETO,
    MAQUINA_RESERVA,
    Boleto,
    EstadoBoleto,
    EstadoNumero,
    EstadoReserva,
    NumeroRifa,
    Reserva,
)
from app.modulos.boletos.numeros import PREFIJO_ENSAYO, codigo_publico
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo import ventas
from app.modulos.catalogo.modelos import Loteria
from app.modulos.jugadores import lugar as lugar_persona
from app.modulos.pagos import codigo as codigo_pago
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, MedioPago, Pago, TipoPago
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifadores.requisitos import perfil as perfil_rifador
from app.modulos.rifas import azar, ciclo, garantias, lugares, premios, reglas
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, Rifa, TipoSorteo
from app.modulos.sorteos import fechas
from app.modulos.sorteos.modelos import CambioFechaSorteo, EstadoSorteo, ResultadoSorteo, Sorteo

# Con el pago empezado, los números siguen apartados este tiempo aunque se acaben los minutos de la reserva: un banco
# (PSE) puede tardar en responder. Si responde después, el dinero se devuelve.
ESPERA_DEL_PAGO = timedelta(minutes=20)

BRE_B, BANCOLOMBIA = MedioPago.BRE_B.value, MedioPago.BANCOLOMBIA.value

LINEA_RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones"
_RE_CODIGO = re.compile(r"^(ENSAYO-)?CLV-\d{4,9}-[A-Z0-9]{4}$")

# La rifa es visible para comprar o seguir desde que sale a la venta.
ESTADOS_VISIBLES = {
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
    EstadoRifa.GANADOR_NO_VENDIDO,
    EstadoRifa.SORTEADA,
    EstadoRifa.PREMIO_ENTREGADO,
    EstadoRifa.LIQUIDADA,
}
ESTADOS_SORTEO_PENDIENTE = {EstadoRifa.VENTAS_CERRADAS, EstadoRifa.GANADOR_NO_VENDIDO}
ESTADOS_SORTEADA = {EstadoRifa.SORTEADA, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA}

TEXTO_ESTADO_NUMERO = {
    EstadoNumero.DISPONIBLE: "Disponible",
    EstadoNumero.RESERVADO: "Reservado",
    EstadoNumero.VENDIDO: "Vendido",
}

# C6 · Hoja inferior «Elige cómo pagar». Qué medios se aceptan lo dice el parámetro `medios_pago`.
MEDIOS_PAGO = {
    "pse": ("PSE", "Débito desde tu cuenta bancaria"),
    "tarjeta": ("Tarjeta débito o crédito", "Pagas con los datos de tu tarjeta"),
    "nequi": ("Nequi", "Apruebas el pago en la app de Nequi"),
    "daviplata": ("Daviplata", "Te llega un código por mensaje de texto"),
    BRE_B: ("Llave Bre-B", "Transfieres desde tu banco"),
    BANCOLOMBIA: ("Bancolombia", "Apruebas en la página del banco"),
}
# El orden de la hoja cuando se ofrece alguno de los que se prenden en el panel (diseño del 02/01/2027).
_ORDEN_MEDIOS = ("nequi", BRE_B, BANCOLOMBIA, "daviplata", "pse", "tarjeta")
_TOPES_BANCOLOMBIA = (1_000, 30_000_000)  # los del botón en Mercado Pago

TIPO_DOCUMENTO_CORTO = {"cc": "C.C.", "ce": "C.E.", "ppt": "PPT", "pasaporte": "Pasaporte"}


# ---- Formatos -----------------------------------------------------------------------------------


def anular_boleto(db: Session, boleto_id: uuid.UUID, motivo: str, actor: Any | None = None) -> Boleto:
    """VIGENTE, GANADOR o NO_GANADOR → ANULADO (contracargo, devolución pagada, boleto sin pago). Idempotente.

    El número sigue «vendido» (no se revende) y el boleto anulado no participa ni gana. No hace commit.
    """
    boleto = db.get(Boleto, boleto_id, with_for_update=True)
    if boleto is None:
        raise NoEncontrado("No encontramos ese boleto.", "BOLETO_NO_ENCONTRADO")
    if boleto.estado == EstadoBoleto.ANULADO:
        return boleto
    desde = boleto.estado
    MAQUINA_BOLETO.validar(desde, EstadoBoleto.ANULADO)
    boleto.estado = EstadoBoleto.ANULADO
    boleto.anulado_en = reloj.ahora()
    auditoria.registrar(
        db,
        "boleto.anulado",
        "boleto",
        boleto.id,
        actor,
        {"desde": str(desde), "motivo": motivo, "numero": boleto.numero},
    )
    db.flush()
    return boleto


def _bog(dt: datetime | None) -> datetime | None:
    return dt.astimezone(reloj.ZONA_NEGOCIO) if dt is not None else None


def _fecha(dt: datetime | None) -> str | None:
    return f"{_bog(dt):%d/%m/%Y}" if dt is not None else None


def _fecha_hora(dt: datetime | None) -> str | None:
    return f"{_bog(dt):%d/%m/%Y · %H:%M}" if dt is not None else None


def _miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _f(n: int, rifa: Rifa) -> str:
    """«0427»: ceros a la izquierda según el tamaño de la rifa (contrato `numeros.formato_numero`)."""
    return numeros.formato_numero(n, rifa.cantidad_boletos)


def _ancho(rifa: Rifa) -> int:
    """Cifras con que se muestra un número de esta rifa (0427 → 4; 75427 → 5)."""
    return len(_f(max((rifa.cantidad_boletos or 1) - 1, 0), rifa))


def _rifador_codigo(db: Session, rifador_id: uuid.UUID) -> str | None:
    """Código público y estable del rifador: el código de su usuario («US-100214»)."""
    return db.scalar(select(Usuario.codigo).where(Usuario.id == rifador_id))


def _vencer_reservas(db: Session, rifa: Rifa) -> None:
    """Vence las reservas cuyo plazo pasó (contrato de números) y confirma solo si hubo alguna: una consulta
    menos en las lecturas de disponibilidad, que son las más frecuentes."""
    if numeros.liberar_reservas_vencidas(db, rifa.id):
        db.commit()


def _fecha_estado(db: Session, rifa_id: uuid.UUID, estado: str) -> datetime | None:
    """Cuándo llegó la rifa a ese estado (historial de estados), para las líneas de tiempo."""
    return _bog(
        db.scalar(
            select(func.max(HistorialEstadoRifa.ocurrido_en)).where(
                HistorialEstadoRifa.rifa_id == rifa_id, HistorialEstadoRifa.hacia == estado
            )
        )
    )


def _enumerar(textos: list[str]) -> str:
    """«0427», «0427 y 0428», «0427, 0428 y 0431»."""
    if len(textos) <= 1:
        return "".join(textos)
    return f"{', '.join(textos[:-1])} y {textos[-1]}"


EN_LISTA = 10  # números que se nombran en un texto; los demás se cuentan («y 88 más»)


def _enumerar_corto(textos: list[str]) -> str:
    if len(textos) <= EN_LISTA:
        return _enumerar(textos)
    return f"{', '.join(textos[:EN_LISTA])} y {len(textos) - EN_LISTA} más"


def _segundos_hasta(instante: datetime) -> int:
    return max(0, int((instante - reloj.ahora()).total_seconds()))


def _mm_ss(segundos: int) -> str:
    return f"{segundos // 60:02d}:{segundos % 60:02d}"


def _plural(n: int, singular: str, plural: str) -> str:
    return f"{_miles(n)} {singular if n == 1 else plural}"


# ---- Lecturas comunes ---------------------------------------------------------------------------


def _loteria(db: Session, rifa: Rifa) -> Loteria | None:
    return db.get(Loteria, rifa.loteria_codigo) if rifa.loteria_codigo else None


def _nombre_sorteo(db: Session, rifa: Rifa) -> str | None:
    """La lotería o «Número aleatorio»."""
    lot = _loteria(db, rifa)
    return azar.nombre_sorteo(rifa, lot.nombre if lot else None)


def _fecha_del_sorteo(db: Session, rifa: Rifa) -> datetime | None:
    """La de la rifa; con número aleatorio y el sorteo reprogramado, la nueva."""
    if azar.es_gna(rifa) and rifa.estado in ESTADOS_SORTEO_PENDIENTE:
        nueva = db.scalar(
            select(Sorteo.fecha_sorteo).where(Sorteo.rifa_id == rifa.id, Sorteo.estado == EstadoSorteo.PROGRAMADO)
        )
        return nueva or rifa.fecha_sorteo
    return rifa.fecha_sorteo


def _perfil_y_codigo(db: Session, rifador_id: uuid.UUID) -> tuple[PerfilRifador | None, str | None]:
    fila = db.execute(
        select(PerfilRifador, Usuario.codigo)
        .join(Usuario, Usuario.id == PerfilRifador.usuario_id)
        .where(PerfilRifador.usuario_id == rifador_id)
    ).first()
    return (fila[0], fila[1]) if fila else (None, _rifador_codigo(db, rifador_id))


@dataclass
class _DatosDeRifa:
    """Lo que `_resumen_rifa` lee aparte de la rifa. `_datos_de_rifas` lo trae para muchas en pocas consultas."""

    perfil: PerfilRifador | None
    codigo_rifador: str | None
    loteria: Loteria | None
    sello: str
    premios: list[dict[str, Any]]
    cambio: CambioFechaSorteo | None


def _datos_de_rifa(db: Session, rifa: Rifa) -> _DatosDeRifa:
    perfil, codigo = _perfil_y_codigo(db, rifa.rifador_id)
    sello = ciclo.sello_garantias(db, rifa)["resumen"]
    return _DatosDeRifa(
        perfil,
        codigo,
        _loteria(db, rifa),
        sello,
        premios.breves_de(db, rifa),
        fechas.cambios(db, [rifa.id]).get(rifa.id),
    )


def _datos_de_rifas(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, _DatosDeRifa]:
    quienes = {r.rifador_id for r in rifas}
    perfiles = {p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(quienes)))}
    codigos = dict(db.execute(select(Usuario.id, Usuario.codigo).where(Usuario.id.in_(quienes))).all())
    loterias = {x.codigo: x for x in db.scalars(select(Loteria))}
    sellos = garantias.resumenes(db, rifas)
    de_combo = premios.de_combos(db, rifas)
    categorias = premios.codigos_categoria(db) if any(de_combo.values()) else {}
    portadas = premios.portadas_de_combos(db, rifas, de_combo)
    cambios = fechas.cambios(db, [r.id for r in rifas])
    return {
        r.id: _DatosDeRifa(
            perfiles.get(r.rifador_id),
            codigos.get(r.rifador_id),
            loterias.get(r.loteria_codigo or ""),
            sellos[r.id],
            premios.breves(de_combo[r.id], categorias, r.moneda, portadas),
            cambios.get(r.id),
        )
        for r in rifas
    }


def _resumen_rifa(db: Session, rifa: Rifa, datos: _DatosDeRifa | None = None) -> dict[str, Any]:
    datos = datos or _datos_de_rifa(db, rifa)
    nombre = azar.nombre_sorteo(rifa, datos.loteria.nombre if datos.loteria else None)
    fecha_sorteo = _fecha_del_sorteo(db, rifa)
    p = datos.perfil
    partes = []
    if rifa.precio_boleto:
        partes.append(formato_pesos(rifa.precio_boleto, rifa.moneda))
    if rifa.cantidad_boletos:
        partes.append(_plural(rifa.cantidad_boletos, "boleto", "boletos"))
    if fecha_sorteo:
        partes.append(f"Sorteo {_fecha(fecha_sorteo)}")
    if nombre:
        partes.append(nombre)
    return {
        "codigo": rifa.codigo,
        "nombre": rifa.nombre_premio,
        "rifador": p.nombre_titular if p else None,
        "rifador_verificado": bool(p and p.verificado),
        "estado": rifa.estado,
        "precio_boleto": rifa.precio_boleto,
        "precio_texto": formato_pesos(rifa.precio_boleto, rifa.moneda) if rifa.precio_boleto else None,
        "cantidad_boletos": rifa.cantidad_boletos,
        "valor_premio": rifa.valor_premio,
        "tipo_sorteo": rifa.tipo_sorteo,
        "loteria": nombre,
        "loteria_corta": nombre.removeprefix("Lotería de ") if nombre else None,
        "fecha_sorteo": _bog(fecha_sorteo),
        "sorteo_texto": _fecha_hora(fecha_sorteo),
        "cierre_ventas_en": _bog(rifa.cierre_ventas_en),
        "cierre_texto": _fecha_hora(rifa.cierre_ventas_en),
        "numero_autorizacion": rifa.numero_autorizacion,
        "nivel_garantias": rifa.nivel_garantias,
        "sello_compacto": datos.sello,
        "linea": " · ".join(partes),
        "rifador_id": datos.codigo_rifador,
        "es_combo": rifa.es_combo,
        "premios": datos.premios,
        "cambio_fecha": fechas.para_publico(rifa, datos.cambio, fecha_sorteo),
    }


def _titulo_entrega(rifa: Rifa) -> str:
    return "Entrega de los premios" if rifa.es_combo else "Entrega del premio"


def _sorteo_texto(db: Session, rifa: Rifa) -> str | None:
    fecha, nombre = _fecha_del_sorteo(db, rifa), _nombre_sorteo(db, rifa)
    if fecha is None:
        return None
    return f"{_fecha_hora(fecha)} · {nombre}" if nombre else _fecha_hora(fecha)


def _rifa_visible(db: Session, codigo: str) -> Rifa:
    rifa = ciclo.obtener(db, codigo)
    if rifa.estado not in ESTADOS_VISIBLES:
        raise NoEncontrado("No encontramos esa rifa.", "RIFA_NO_ENCONTRADA")
    return rifa


def _sorteo_confirmado(db: Session, rifa_id: uuid.UUID) -> Sorteo | None:
    return db.scalar(
        select(Sorteo)
        .where(Sorteo.rifa_id == rifa_id, Sorteo.estado == EstadoSorteo.CONFIRMADO)
        .order_by(Sorteo.intento.desc())
        .limit(1)
    )


def _sorteos_confirmados(db: Session, ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, Sorteo]:
    q = (
        select(Sorteo)
        .distinct(Sorteo.rifa_id)
        .where(Sorteo.rifa_id.in_(list(ids)), Sorteo.estado == EstadoSorteo.CONFIRMADO)
        .order_by(Sorteo.rifa_id, Sorteo.intento.desc())
    )
    return {s.rifa_id: s for s in db.scalars(q)}


def _validar_venta(rifa: Rifa) -> None:
    if rifa.estado != EstadoRifa.EN_VENTA:
        raise Conflicto("RIFA_NO_EN_VENTA", "Esta rifa no está en venta.")
    if rifa.cierre_ventas_en is not None and reloj.ahora() >= rifa.cierre_ventas_en:
        raise Conflicto(
            "VENTAS_CERRADAS",
            f"Las ventas de esta rifa cerraron el {_fecha_hora(rifa.cierre_ventas_en)}.",
        )


def _validar_comprador(rifa: Rifa, usuario: Usuario) -> None:
    if usuario.tiene_rol(Rol.ADMINISTRADOR, Rol.FISCALIZADOR):
        raise SinPermiso("Las cuentas del panel no pueden comprar boletos.")
    if rifa.rifador_id == usuario.id:
        raise ErrorClover("RIFADOR_NO_COMPRA", "No puedes comprar boletos de tu propia rifa.", 403)


def validar_compra(db: Session, rifa: Rifa, usuario: Usuario, monto: int = 0) -> None:
    """Contrato público: los controles que `reservar` aplica a quien compra con sesión, en el mismo orden. No escribe.

    Rifa en venta y antes del cierre (A-01), cuentas del panel y el rifador de la rifa no compran, y una cuenta
    suspendida (A15) o bloqueada (A9) tampoco, ni quien está en pausa o con autoexclusión (`monto`: lo que iba a
    gastar, para contar el intento). El registro del jugador (A-05) y la ubicación (A-08) los exige
    `jugadores.servicio` al pagar y en las rutas. Pedido 6 del asistente (integración, 01/12/2026).
    """
    ventas.exigir_abiertas(db)
    _validar_venta(rifa)
    _validar_comprador(rifa, usuario)
    acceso.exigir_sin_suspension(db, usuario)  # A15: suspendido no compra (expulsado ni siquiera tiene sesión)
    proveedores.obtener("juego_responsable").exigir_puede_comprar(db, usuario, monto)  # pausa y autoexclusión


# ---- C4 · Números -------------------------------------------------------------------------------

MAX_RANGO = 1000  # números por consulta de rango (contrato de la API, no regla de negocio)
BLOQUES = 100  # la disponibilidad se resume en 100 bloques (mínimo 100 números por bloque)


def _tamano_bloque(cantidad: int) -> int:
    return max(100, cantidad // BLOQUES)


def _mios(
    db: Session,
    rifa: Rifa,
    usuario: Usuario | None,
    token_reserva: str | None,
    rango: tuple[int, int] | None = None,
) -> dict[int, str | None]:
    """Mis números en esta rifa: los comprados (None) y los apartados sin pagar (el id de su reserva).

    Lo apartado sale de `reservas.numeros` (pocas filas, índice por rifa) y no de `numeros_rifa`: una reserva
    activa tiene apartados todos sus números, por sesión o por su token. Quien llama vence antes las reservas
    cuyo plazo pasó. Lo comprado es del titular del boleto.
    """
    salida: dict[int, str | None] = {}
    if usuario is not None:
        comprados = select(Boleto.numero).where(
            Boleto.titular_id == usuario.id, Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO
        )
        if rango is not None:
            comprados = comprados.where(Boleto.numero.between(*rango))
        salida = dict.fromkeys(db.scalars(comprados))
    filtros: list[Any] = []
    if usuario is not None:
        filtros.append(Reserva.usuario_id == usuario.id)
    if token_reserva:
        filtros.append(Reserva.token_huella == huella(token_reserva))
    if not filtros:
        return salida
    for reserva_id, lista in db.execute(
        select(Reserva.id, Reserva.numeros).where(
            Reserva.rifa_id == rifa.id,
            Reserva.estado == EstadoReserva.ACTIVA,
            Reserva.expira_en > reloj.ahora(),
            or_(*filtros),
        )
    ):
        salida.update({n: str(reserva_id) for n in lista if rango is None or rango[0] <= n <= rango[1]})
    return salida


def _cercanos(db: Session, rifa: Rifa, referencia: int, excluir: list[int], cuantos: int = 3) -> list[int]:
    """Los disponibles más cercanos a `referencia`: dos recorridos cortos por la llave (rifa, número),
    uno hacia abajo y otro hacia arriba, sin ordenar la rifa entera (sirve igual con 100.000)."""
    base = select(NumeroRifa.numero).where(
        NumeroRifa.rifa_id == rifa.id,
        NumeroRifa.estado == EstadoNumero.DISPONIBLE,
        NumeroRifa.numero.notin_(excluir or [-1]),
    )
    abajo = list(
        db.scalars(base.where(NumeroRifa.numero < referencia).order_by(NumeroRifa.numero.desc()).limit(cuantos))
    )
    arriba = list(db.scalars(base.where(NumeroRifa.numero > referencia).order_by(NumeroRifa.numero).limit(cuantos)))
    candidatos = sorted(abajo + arriba, key=lambda n: (abs(n - referencia), n))
    return sorted(candidatos[:cuantos])


def _ventas_abiertas(rifa: Rifa) -> bool:
    return rifa.estado == EstadoRifa.EN_VENTA and (
        rifa.cierre_ventas_en is None or reloj.ahora() < rifa.cierre_ventas_en
    )


def _estado_texto(estado: str, mio: bool) -> str:
    return "Tuyo" if mio else TEXTO_ESTADO_NUMERO.get(estado, estado)


def _fuera_de_rango(rifa: Rifa, detalles: dict[str, Any] | None = None) -> ErrorClover:
    ultimo = (rifa.cantidad_boletos or 0) - 1
    return ErrorClover(
        "NUMERO_FUERA_DE_RANGO", f"Esta rifa va de {_f(0, rifa)} a {_f(ultimo, rifa)}.", 422, detalles=detalles
    )


MAX_BLOQUES = 1000  # bloques por consulta de /numeros (contrato de la API)


# ---- Resúmenes de disponibilidad con caché validada en la base ---------------------------------------
#
# Contar 100.000 filas por consulta cuesta ~100 ms. Los números de una rifa solo cambian por reservas (crear,
# vencer, cancelar, pagar) y por boletos (emitir, anular): la «huella» (reservas creadas, reservas resueltas,
# boletos no anulados) se lee con dos consultas por índice y, si no cambió, el resumen guardado sigue siendo
# exacto. Cada proceso tiene su caché, pero la validez la decide la base: sirve igual con varias réplicas.
# Un cambio hecho a mano en `numeros_rifa` sin pasar por reservas ni boletos no cambia la huella.

_CACHE_MAX = 256
_cache: OrderedDict[tuple[Any, ...], tuple[tuple[int, int, int], Any]] = OrderedDict()
_cache_candado = threading.Lock()


def _huella(db: Session, rifa: Rifa) -> tuple[int, int, int]:
    creadas, resueltas = db.execute(
        select(func.count(), func.count().filter(Reserva.estado != EstadoReserva.ACTIVA)).where(
            Reserva.rifa_id == rifa.id
        )
    ).one()
    boletos = db.scalar(
        select(func.count()).select_from(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.estado != EstadoBoleto.ANULADO)
    )
    return int(creadas), int(resueltas), int(boletos or 0)


def _en_cache(clave: tuple[Any, ...], huella: tuple[int, int, int], calcular: Any) -> Any:
    with _cache_candado:
        guardado = _cache.get(clave)
        if guardado is not None and guardado[0] == huella:
            _cache.move_to_end(clave)
            return guardado[1]
    valor = calcular()
    with _cache_candado:
        _cache[clave] = (huella, valor)
        _cache.move_to_end(clave)
        while len(_cache) > _CACHE_MAX:
            _cache.popitem(last=False)
    return valor


def _conteos(db: Session, rifa: Rifa, huella: tuple[int, int, int]) -> numeros.Conteos:
    return _en_cache(
        (rifa.id, "conteos"),
        huella,
        lambda: numeros.conteos(db, rifa.id, rifa.cantidad_boletos or 0, vencer=False),
    )


def conteos_de_rifas(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, numeros.Conteos]:
    """Contrato público (lo usa el catálogo C1 y C2): conteos de varias rifas con la caché validada por huella.

    Tres consultas en total (huellas de reservas, de boletos y, solo para las rifas cuya huella cambió, los
    conteos agrupados). No vence reservas: quien llama decide si hacerlo antes.
    """
    if not rifas:
        return {}
    ids = [r.id for r in rifas]
    reservas = {
        rid: (int(c), int(r))
        for rid, c, r in db.execute(
            select(Reserva.rifa_id, func.count(), func.count().filter(Reserva.estado != EstadoReserva.ACTIVA))
            .where(Reserva.rifa_id.in_(ids))
            .group_by(Reserva.rifa_id)
        )
    }
    boletos = dict(
        db.execute(
            select(Boleto.rifa_id, func.count())
            .where(Boleto.rifa_id.in_(ids), Boleto.estado != EstadoBoleto.ANULADO)
            .group_by(Boleto.rifa_id)
        ).all()
    )
    salida: dict[uuid.UUID, numeros.Conteos] = {}
    faltan: dict[uuid.UUID, tuple[Rifa, tuple[int, int, int]]] = {}
    for r in rifas:
        huella = (*reservas.get(r.id, (0, 0)), int(boletos.get(r.id, 0)))
        with _cache_candado:
            guardado = _cache.get((r.id, "conteos"))
        if guardado is not None and guardado[0] == huella:
            salida[r.id] = guardado[1]
        else:
            faltan[r.id] = (r, huella)
    if faltan:
        filas: dict[uuid.UUID, dict[str, int]] = {}
        for rid, estado, n in db.execute(
            select(NumeroRifa.rifa_id, NumeroRifa.estado, func.count())
            .where(NumeroRifa.rifa_id.in_(list(faltan)))
            .group_by(NumeroRifa.rifa_id, NumeroRifa.estado)
        ):
            filas.setdefault(rid, {})[estado] = int(n)
        for rid, (r, huella) in faltan.items():
            cantidad = r.cantidad_boletos or 0
            f = filas.get(rid)
            c = (
                numeros.Conteos(
                    cantidad,
                    f.get(EstadoNumero.DISPONIBLE, 0),
                    f.get(EstadoNumero.RESERVADO, 0),
                    huella[2],  # sin los devueltos, como en `numeros.conteos`
                )
                if f
                else numeros.Conteos(cantidad, cantidad, 0, 0)
            )
            _en_cache((rid, "conteos"), huella, lambda c=c: c)
            salida[rid] = c
    return salida


def _version(rifa: Rifa, huella: tuple[int, int, int]) -> int:
    """Entero que cambia cuando cambia algo de los números de la rifa (reservas, boletos) o su estado de
    venta. Se compara por igualdad (no es creciente); es el ETag de /conteos."""
    clave = f"{rifa.id}:{rifa.estado}:{int(_ventas_abiertas(rifa))}:{huella[0]}:{huella[1]}:{huella[2]}"
    return zlib.crc32(clave.encode())


def _conteos_dict(c: numeros.Conteos) -> dict[str, int]:
    return {
        "emitidos": c.emitidos,
        "disponibles": c.disponibles,
        "reservados": c.reservados,
        "vendidos": c.vendidos,
        "porcentaje_vendido": c.porcentaje_vendido,
    }


def numeros_de_rifa(
    db: Session,
    codigo: str,
    usuario: Usuario | None = None,
    token_reserva: str | None = None,
    desde: int | None = None,
    hasta: int | None = None,
    tamano_bloque: int | None = None,
) -> dict[str, Any]:
    """Resumen de disponibilidad: conteos y bloques. El estado número a número va por rango.

    Sin `desde`/`hasta`: 100 bloques de la rifa entera (como en la primera ronda). Con ellos, los bloques
    cubren solo ese rango (bajar de nivel: 100.000 → bloque de 1.000 → bloques de 100 o de 10).
    """
    params = catalogo.parametros(db)
    rifa = _rifa_visible(db, codigo)
    cantidad = rifa.cantidad_boletos or 0
    if (desde is None) != (hasta is None):
        raise ErrorClover("RANGO_INCOMPLETO", "Indica desde y hasta para bajar de nivel.", 422)
    completo = desde is None
    if completo:
        ini, fin = 0, max(cantidad - 1, 0)
        tam = tamano_bloque or _tamano_bloque(cantidad)
    else:
        assert desde is not None and hasta is not None
        if desde < 0 or hasta >= cantidad or desde > hasta:
            raise _fuera_de_rango(rifa, {"desde": desde, "hasta": hasta})
        ini, fin = desde, hasta
        tam = tamano_bloque or max(1, -(-(fin - ini + 1) // BLOQUES))
    total_bloques = -(-(fin - ini + 1) // tam) if cantidad else 0
    if total_bloques > MAX_BLOQUES:
        raise ErrorClover(
            "BLOQUES_DEMASIADOS",
            f"Pide como máximo {_miles(MAX_BLOQUES)} bloques: usa un tamaño de bloque mayor.",
            422,
            detalles={"maximo": MAX_BLOQUES},
        )

    _vencer_reservas(db, rifa)  # antes de contar
    huella = _huella(db, rifa)

    def _por_bloque() -> dict[int, dict[str, int]]:
        # División entera de PostgreSQL (`/` entre enteros): `func.div` pasaba por numeric y costaba el doble.
        indice = ((NumeroRifa.numero - ini) // tam).label("bloque")
        consulta = select(
            indice,
            *(func.count().filter(NumeroRifa.estado == e) for e in EstadoNumero),
        ).where(NumeroRifa.rifa_id == rifa.id)
        if not completo:
            consulta = consulta.where(NumeroRifa.numero.between(ini, fin))
        # Una fila por bloque (agrupar solo por el entero es más barato que por bloque y estado).
        return {
            int(b): {e: int(n) for e, n in zip(EstadoNumero, cuentas, strict=True)}
            for b, *cuentas in db.execute(consulta.group_by(text("1")))
        }

    por_bloque: dict[int, dict[str, int]] = _en_cache((rifa.id, "bloques", ini, fin, tam), huella, _por_bloque)
    if completo:
        # La rifa entera: los conteos salen de los mismos bloques (una sola lectura de la tabla).
        suma = {e: sum(cuenta.get(e, 0) for cuenta in por_bloque.values()) for e in EstadoNumero}
        c = (
            numeros.Conteos(cantidad, suma[EstadoNumero.DISPONIBLE], suma[EstadoNumero.RESERVADO], huella[2])
            if por_bloque
            else numeros.Conteos(cantidad, cantidad, 0, 0)
        )
    else:
        c = _conteos(db, rifa, huella)
    bloques = []
    for b in range(total_bloques):
        b_desde, b_hasta = ini + b * tam, min(ini + b * tam + tam - 1, fin)
        cuenta = por_bloque.get(b, {})
        libres = cuenta.get(EstadoNumero.DISPONIBLE, 0)
        bloques.append(
            {
                "desde": b_desde,
                "hasta": b_hasta,
                "rango": f"{_f(b_desde, rifa)}–{_f(b_hasta, rifa)}",
                "disponibles": libres,
                "reservados": cuenta.get(EstadoNumero.RESERVADO, 0),
                "vendidos": cuenta.get(EstadoNumero.VENDIDO, 0),
                "texto": _plural(libres, "disponible", "disponibles") if libres else "Sin disponibles",
            }
        )

    return {
        "rifa": _resumen_rifa(db, rifa),
        "ventas_abiertas": _ventas_abiertas(rifa),
        "rango": f"{_f(0, rifa)} a {_f(max(cantidad - 1, 0), rifa)}",
        "conteos": _conteos_dict(c),
        "disponibles_texto": _plural(c.disponibles, "disponible", "disponibles"),
        "tamano_bloque": tam,
        "bloques": bloques,
        "bloque_sugerido": next((b for b in bloques if b["disponibles"]), None),
        "mios": sorted(_mios(db, rifa, usuario, token_reserva)),
        "max_numeros_por_compra": _maximo_por_compra(params, rifa),
        "compra_minima": rifa.compra_minima,
        "compra_minima_vigente": reglas.compra_minima_vigente(rifa.compra_minima, c.disponibles),
        "pago_minimo": rifa.compra_minima * (rifa.precio_boleto or 0),
        "max_rango": MAX_RANGO,
        "reserva_minutos": params.reserva_minutos,
        "desde": ini,
        "hasta": fin,
    }


# ---- C2 y C4 · Disponibilidad en vivo -------------------------------------------------------------


def conteos_en_vivo(db: Session, codigo: str) -> dict[str, Any]:
    """Conteos livianos y su `version` (ETag). Vence antes las reservas cuyo plazo pasó."""
    rifa = _rifa_visible(db, codigo)
    en_venta = rifa.estado == EstadoRifa.EN_VENTA
    if en_venta:
        _vencer_reservas(db, rifa)
    huella = _huella(db, rifa)
    c = _conteos(db, rifa, huella)
    return {
        "rifa_codigo": rifa.codigo,
        "estado": rifa.estado,
        "ventas_abiertas": _ventas_abiertas(rifa),
        **_conteos_dict(c),
        "en_vivo": f"En vivo · {_miles(c.reservados)} en reserva ahora" if en_venta else None,
        "disponibles_texto": _plural(c.disponibles, "disponible", "disponibles"),
        "version": _version(rifa, huella),
        "actualizado_en": _bog(reloj.ahora()),
    }


# ---- C4 · Elegir al azar (sin reservar) -----------------------------------------------------------

_azar = random.SystemRandom()


def _maximo_por_compra(params: catalogo.Parametros, rifa: Rifa) -> int:
    """El tope vigente; nunca menos que la compra mínima con que se publicó la rifa."""
    return max(params.max_numeros_por_compra, rifa.compra_minima)


def _error_maximo(maximo: int) -> ErrorClover:
    return ErrorClover(
        "LIMITE_NUMEROS", f"Puedes elegir hasta {maximo} números por compra.", 422, detalles={"maximo": maximo}
    )


def _apartar(db: Session, rifa: Rifa, candidatos: list[int]) -> set[int]:
    """Toma los candados de los candidatos libres, saltando los que otra compra tiene en la mano."""
    return set(
        db.scalars(
            select(NumeroRifa.numero)
            .where(
                NumeroRifa.rifa_id == rifa.id,
                NumeroRifa.numero == any_(literal(candidatos, ARRAY(Integer))),
                NumeroRifa.estado == EstadoNumero.DISPONIBLE,
            )
            .order_by(NumeroRifa.numero)
            .with_for_update(skip_locked=True)
        )
    )


def _sortear_libres(db: Session, rifa: Rifa, cantidad: int, vetados: set[int], apartar: bool = False) -> list[int]:
    """Hasta `cantidad` números libres, uniformes entre los libres. Con `apartar`, quedan con candado.

    Muestreo por rechazo: se sortean candidatos en la aplicación y una consulta por llave dice cuáles están libres (no
    trae la lista de la rifa). Si la rifa está casi agotada, cae a `ORDER BY random()` sobre los libres, que entonces
    son pocos.
    """
    total = rifa.cantidad_boletos or 0
    elegidos: list[int] = []
    for _ in range(3):
        faltan = cantidad - len(elegidos)
        if faltan <= 0:
            break
        ocupados = vetados | set(elegidos)
        pool = total - len(ocupados)
        if pool <= 0:
            break
        k = min(pool, max(faltan * 8, 32))
        candidatos: list[int] = []
        vistos: set[int] = set()
        while len(candidatos) < k:
            n = _azar.randrange(total)
            if n not in ocupados and n not in vistos:
                vistos.add(n)
                candidatos.append(n)
        libres = _libres_entre(db, rifa, candidatos)
        sorteados = [n for n in candidatos if n in libres][:faltan]
        elegidos += sorted(_apartar(db, rifa, sorteados)) if apartar and sorteados else sorteados
    if len(elegidos) < cantidad:
        ocupados_lista = list(vetados | set(elegidos)) or [-1]
        consulta = (
            select(NumeroRifa.numero)
            .where(
                NumeroRifa.rifa_id == rifa.id,
                NumeroRifa.estado == EstadoNumero.DISPONIBLE,
                NumeroRifa.numero.notin_(ocupados_lista),
            )
            .order_by(func.random())
            .limit(cantidad - len(elegidos))
        )
        elegidos += list(db.scalars(consulta.with_for_update(skip_locked=True) if apartar else consulta))
    return sorted(elegidos)


def _libres_entre(db: Session, rifa: Rifa, candidatos: list[int]) -> set[int]:
    if not candidatos:
        return set()
    return set(
        db.scalars(
            select(NumeroRifa.numero).where(
                NumeroRifa.rifa_id == rifa.id,
                NumeroRifa.numero == any_(literal(candidatos, ARRAY(Integer))),
                NumeroRifa.estado == EstadoNumero.DISPONIBLE,
            )
        )
    )


def numeros_al_azar(db: Session, codigo: str, cantidad: int, excluir: list[int] | None = None) -> dict[str, Any]:
    """C4 · «Elegir al azar»: `cantidad` números libres, uniformes entre los libres. NO los reserva."""
    params = catalogo.parametros(db)
    rifa = _rifa_visible(db, codigo)
    _validar_venta(rifa)
    maximo = _maximo_por_compra(params, rifa)
    if cantidad < 1 or cantidad > maximo:
        raise _error_maximo(maximo)
    total = rifa.cantidad_boletos or 0
    vetados = {n for n in (excluir or []) if 0 <= n < total}
    _vencer_reservas(db, rifa)
    elegidos = _sortear_libres(db, rifa, cantidad, vetados)
    mensaje = None
    if not elegidos:
        mensaje = "No quedan números disponibles en esta rifa."
    elif len(elegidos) < cantidad:
        mensaje = f"Solo quedan {_plural(len(elegidos), 'número disponible', 'números disponibles')}."
    return {
        "rifa_codigo": rifa.codigo,
        "cantidad": len(elegidos),
        "numeros": elegidos,
        "numeros_texto": [_f(n, rifa) for n in elegidos],
        "reservados": False,
        "mensaje": mensaje,
    }


def numeros_en_rango(
    db: Session,
    codigo: str,
    desde: int,
    hasta: int,
    usuario: Usuario | None = None,
    token_reserva: str | None = None,
) -> dict[str, Any]:
    """C4 · cuadrícula: el estado de cada número de un rango (hasta MAX_RANGO por consulta)."""
    rifa = _rifa_visible(db, codigo)
    cantidad = rifa.cantidad_boletos or 0
    if desde < 0 or hasta >= cantidad or desde > hasta:
        raise _fuera_de_rango(rifa, {"desde": desde, "hasta": hasta})
    if hasta - desde + 1 > MAX_RANGO:
        raise ErrorClover(
            "RANGO_DEMASIADO_GRANDE",
            f"Pide como máximo {_miles(MAX_RANGO)} números por consulta.",
            422,
            detalles={"maximo": MAX_RANGO},
        )
    _vencer_reservas(db, rifa)
    mios = _mios(db, rifa, usuario, token_reserva, (desde, hasta))
    filas = db.execute(
        select(NumeroRifa.numero, NumeroRifa.estado)
        .where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero.between(desde, hasta))
        .order_by(NumeroRifa.numero)
    ).all()
    return {
        "desde": desde,
        "hasta": hasta,
        "rango": f"{_f(desde, rifa)}–{_f(hasta, rifa)}",
        "numeros": [
            {
                "numero": n,
                "texto": _f(n, rifa),
                "estado": estado,
                "estado_texto": _estado_texto(estado, n in mios),
                "tuyo": n in mios,
                "reserva_id": mios.get(n),
            }
            for n, estado in filas
        ],
    }


def buscar_numero(
    db: Session, codigo: str, numero: int, usuario: Usuario | None = None, token_reserva: str | None = None
) -> dict[str, Any]:
    """C4 · buscador: estado de un número y, si no está libre, hasta 3 cercanos disponibles."""
    params = catalogo.parametros(db)
    rifa = _rifa_visible(db, codigo)
    cantidad = rifa.cantidad_boletos or 0
    if numero < 0 or numero >= cantidad:
        raise _fuera_de_rango(rifa)
    _vencer_reservas(db, rifa)
    estado = str(
        db.scalar(select(NumeroRifa.estado).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero == numero))
        or EstadoNumero.DISPONIBLE
    )
    mios = _mios(db, rifa, usuario, token_reserva, (numero, numero))
    mio, sin_pagar = numero in mios, mios.get(numero)
    texto = _f(numero, rifa)
    cercanos: list[int] = []
    if sin_pagar:
        mensaje = f"El {texto} está guardado para ti. Falta pagarlo."
    elif mio:
        mensaje = f"{texto} · Ya es tuyo"
    elif estado == EstadoNumero.DISPONIBLE:
        mensaje = f"{texto} · Disponible"
    else:
        cercanos = _cercanos(db, rifa, numero, [numero])
        if estado == EstadoNumero.VENDIDO:
            mensaje = f"{texto} ya se vendió."
        else:
            mensaje = (
                f"El {texto} está reservado. Si no se paga en {params.reserva_minutos} minutos, "
                "vuelve a estar disponible."
            )
        if cercanos:
            mensaje += " Cercanos disponibles:"
    tam = _tamano_bloque(cantidad)
    return {
        "numero": numero,
        "texto": texto,
        "estado": estado,
        "estado_texto": _estado_texto(estado, mio),
        "tuyo": mio,
        "reserva_id": sin_pagar,
        "mensaje": mensaje,
        "cercanos_disponibles": cercanos,
        "cercanos_texto": [_f(n, rifa) for n in cercanos],
        "bloque_desde": (numero // tam) * tam,
    }


def ocupados_de(db: Session, codigo: str, pedidos: list[int], usuario: Usuario | None = None) -> list[dict[str, Any]]:
    """De los pedidos, los que no están libres (hasta EN_LISTA), como los devuelve `buscar_numero`. Una consulta para
    todos: con 100 números no se busca uno por uno."""
    rifa = _rifa_visible(db, codigo)
    _vencer_reservas(db, rifa)
    ocupados = sorted(set(pedidos) - _libres_entre(db, rifa, pedidos))
    return [buscar_numero(db, codigo, n, usuario) for n in ocupados[:EN_LISTA]]


# ---- C4 · Reservar ------------------------------------------------------------------------------


def _error_no_disponibles(db: Session, rifa: Rifa, pedidos: list[int], tomados: set[int]) -> ErrorClover:
    """Arma el error NUMEROS_NO_DISPONIBLES (se llama después del rollback)."""
    estados = dict(
        db.execute(
            select(NumeroRifa.numero, NumeroRifa.estado).where(
                NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero.in_(pedidos)
            )
        ).all()
    )
    faltan = sorted(n for n in pedidos if n not in tomados and estados.get(n) != EstadoNumero.DISPONIBLE)
    if not faltan:  # se liberaron entre el intento y esta consulta
        faltan = sorted(n for n in pedidos if n not in tomados)
    libres_de_tu_seleccion = sorted(n for n in pedidos if estados.get(n) == EstadoNumero.DISPONIBLE)
    referencia = faltan[0]
    cercanos = _cercanos(db, rifa, referencia, pedidos)
    textos_cercanos = [_f(n, rifa) for n in cercanos]
    if len(pedidos) == 1:
        if estados.get(referencia) == EstadoNumero.VENDIDO:
            mensaje = f"El {_f(referencia, rifa)} ya se vendió."
        else:
            mensaje = f"El {_f(referencia, rifa)} lo reservó otra persona."
        if cercanos:
            mensaje += f" Cercanos disponibles: {_enumerar(textos_cercanos)}."
    elif not libres_de_tu_seleccion:
        mensaje = "Tus números ya no están disponibles. Elige otros."
    elif len(libres_de_tu_seleccion) < _minima_vigente(db, rifa):
        if len(faltan) == 1:
            ya_no = f"El {_f(faltan[0], rifa)} lo reservó otra persona mientras elegías."
        else:
            ya_no = f"Los números {_enumerar_corto([_f(n, rifa) for n in faltan])} ya no están disponibles."
        mensaje = f"{ya_no} Elige otros: la compra mínima es de {rifa.compra_minima} boletos."
    elif len(libres_de_tu_seleccion) > EN_LISTA:
        mensaje = (
            f"{_plural(len(faltan), 'número ya no está disponible', 'números ya no están disponibles')}: "
            f"{_enumerar_corto([_f(n, rifa) for n in faltan])}. ¿Quieres reservar los otros "
            f"{len(libres_de_tu_seleccion)}?"
        )
    elif len(faltan) == 1:
        mensaje = (
            f"El {_f(faltan[0], rifa)} lo reservó otra persona mientras elegías. "
            f"¿Quieres reservar solo {_enumerar(['el ' + _f(n, rifa) for n in libres_de_tu_seleccion])}?"
        )
    else:
        mensaje = (
            f"Los números {_enumerar_corto([_f(n, rifa) for n in faltan])} ya no están disponibles. "
            f"¿Quieres reservar solo {_enumerar(['el ' + _f(n, rifa) for n in libres_de_tu_seleccion])}?"
        )
    return Conflicto(
        "NUMEROS_NO_DISPONIBLES",
        mensaje,
        detalles={
            "no_disponibles": faltan,
            "estados": {_f(n, rifa): str(estados.get(n, EstadoNumero.RESERVADO)) for n in faltan},
            "disponibles_de_tu_seleccion": libres_de_tu_seleccion,
            "cercanos_disponibles": cercanos,
        },
    )


def _exigir_libres(db: Session, rifa: Rifa, pedidos: list[int], usuario: Usuario | None) -> None:
    """Si alguno ya es de otra persona, se dice de una vez, sin candados ni reservas a medias: cuando muchos quieren el
    mismo número, casi todos terminan aquí. No decide quién se lo queda: eso lo hace el UPDATE de `reservar`. Un número
    apartado por la misma persona, o con la reserva ya vencida, sigue por el camino completo."""
    if not pedidos:
        return
    de_otro = and_(Reserva.estado == EstadoReserva.ACTIVA, Reserva.expira_en > reloj.ahora())
    if usuario is not None:
        de_otro = and_(de_otro, Reserva.usuario_id.is_distinct_from(usuario.id))
    ajenos = set(
        db.scalars(
            select(NumeroRifa.numero)
            .outerjoin(Reserva, Reserva.id == NumeroRifa.reserva_id)
            .where(
                NumeroRifa.rifa_id == rifa.id,
                NumeroRifa.numero == any_(literal(pedidos, ARRAY(Integer))),
                NumeroRifa.estado != EstadoNumero.DISPONIBLE,
                or_(NumeroRifa.estado != EstadoNumero.RESERVADO, de_otro),
            )
        )
    )
    if ajenos:
        raise _error_no_disponibles(db, rifa, pedidos, set(pedidos) - ajenos)


def _error_pocos_libres(cercanos: list[int]) -> Conflicto:
    return Conflicto(
        "NUMEROS_NO_DISPONIBLES",
        "No quedan suficientes números disponibles en esta rifa.",
        detalles={"no_disponibles": [], "cercanos_disponibles": cercanos},
    )


def _disponibles(db: Session, rifa: Rifa) -> int:
    return (
        db.scalar(
            select(func.count()).where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.estado == EstadoNumero.DISPONIBLE)
        )
        or 0
    )


def _minima_vigente(db: Session, rifa: Rifa) -> int:
    if rifa.compra_minima <= 1:
        return 1
    return reglas.compra_minima_vigente(rifa.compra_minima, _disponibles(db, rifa))


def exigir_compra_minima(db: Session, rifa: Rifa, elegidos: int) -> None:
    """La compra mínima de la rifa. Si quedan menos boletos que el mínimo, se puede comprar lo que queda."""
    if elegidos >= rifa.compra_minima:
        return
    disponibles = _disponibles(db, rifa)
    if elegidos >= reglas.compra_minima_vigente(rifa.compra_minima, disponibles):
        return
    pago = rifa.compra_minima * (rifa.precio_boleto or 0)
    raise ErrorClover(
        "COMPRA_MINIMA",
        f"En esta rifa la compra mínima es de {rifa.compra_minima} boletos ({formato_pesos(pago, rifa.moneda)}). "
        f"Llevas {elegidos}: elige {rifa.compra_minima - elegidos} más.",
        422,
        detalles={
            "minimo": rifa.compra_minima,
            "elegidos": elegidos,
            "disponibles": disponibles,
            "pago_minimo": pago,
        },
    )


def reservar(
    db: Session,
    codigo: str,
    pedidos: list[int],
    al_azar: int,
    usuario: Usuario | None,
    ubicacion: dict[str, Any] | None = None,
    direccion: str | None = None,
) -> dict[str, Any]:
    """C4. `ubicacion`: la del dispositivo, si vino; decide si la rifa se vende donde está la persona (si no vino, el
    municipio de su registro)."""
    params = catalogo.parametros(db)
    rifa = ciclo.obtener(db, codigo)
    if usuario is not None:
        validar_compra(db, rifa, usuario, (rifa.precio_boleto or 0) * (len(pedidos or []) + int(al_azar or 0)))
    else:
        ventas.exigir_abiertas(db)
        _validar_venta(rifa)
    lugares.exigir(db, rifa, lugar_persona.de_compra(db, usuario, ubicacion))

    pedidos = list(pedidos or [])
    al_azar = int(al_azar or 0)
    total = len(pedidos) + al_azar
    if total < 1:
        raise ErrorClover("SIN_NUMEROS", "Elige al menos un número.", 422)
    maximo = _maximo_por_compra(params, rifa)
    if total > maximo and usuario is not None:
        raise _error_maximo(maximo)
    sin_sesion = min(maximo, apartados.maximo_sin_sesion(params, rifa))
    if usuario is None and total > sin_sesion:
        raise ErrorClover(
            "LIMITE_NUMEROS",
            f"Sin ingresar puedes apartar hasta {sin_sesion} números. Ingresa a tu cuenta para elegir más.",
            422,
            detalles={"maximo": sin_sesion, "ingresar": True},
        )
    huella_dir = apartados.huella_direccion(direccion) if usuario is None and direccion else None
    ultimo = (rifa.cantidad_boletos or 0) - 1
    fuera = [n for n in pedidos if n < 0 or n > ultimo]
    if fuera:
        raise ErrorClover(
            "NUMERO_FUERA_DE_RANGO",
            f"Esta rifa va de {_f(0, rifa)} a {_f(ultimo, rifa)}.",
            422,
            detalles={"fuera_de_rango": fuera},
        )
    repetidos = sorted(n for n, veces in Counter(pedidos).items() if veces > 1)
    if repetidos:
        raise ErrorClover(
            "NUMEROS_REPETIDOS",
            f"Elegiste el {_enumerar_corto([_f(n, rifa) for n in repetidos])} más de una vez.",
            422,
            detalles={"repetidos": repetidos},
        )

    _exigir_libres(db, rifa, pedidos, usuario)

    # Primero se liberan las reservas vencidas de esta rifa, en su propia transacción: así sus números
    # cuentan como disponibles y el candado de la bitácora no queda tomado mientras se reserva.
    _vencer_reservas(db, rifa)

    try:
        control = proveedores.obtener("juego_responsable")
        if usuario is not None:
            # Una compra a la vez por persona: dos celulares no pasan juntos el límite de gasto.
            control.tomar_turno(db, usuario.id)
        try:
            apartados.exigir_cupo(db, params, rifa, total, maximo, usuario.id if usuario else None, huella_dir)
        except Conflicto:
            if _disponibles(db, rifa) < al_azar:  # ni soltando los suyos alcanzaría
                raise _error_pocos_libres([]) from None
            raise
        # Candado compartido sobre la rifa: un cierre de ventas simultáneo espera a que esta reserva
        # termine (y entonces la ve y la cierra), y aquí se lee el estado vigente.
        rifa = db.scalar(
            select(Rifa).where(Rifa.id == rifa.id).with_for_update(read=True).execution_options(populate_existing=True)
        )
        assert rifa is not None
        _validar_venta(rifa)
        exigir_compra_minima(db, rifa, total)
        if usuario is not None:
            control.exigir_puede_comprar(db, usuario)  # otra vez, ya con el turno
            control.exigir_limite(db, usuario, rifa.precio_boleto or 0, total, rifa.moneda, _minima_vigente(db, rifa))

        if len(pedidos) > 1:
            # En orden: dos compras con números en común esperan una a la otra, nunca las dos a la vez.
            db.execute(
                select(NumeroRifa.numero)
                .where(
                    NumeroRifa.rifa_id == rifa.id,
                    NumeroRifa.numero == any_(literal(pedidos, ARRAY(Integer))),
                    NumeroRifa.estado == EstadoNumero.DISPONIBLE,
                )
                .order_by(NumeroRifa.numero)
                .with_for_update()
            ).all()
        elegidos: list[int] = []
        if al_azar:
            elegidos = _sortear_libres(db, rifa, al_azar, set(pedidos), apartar=True)
            if len(elegidos) < al_azar:
                raise _error_pocos_libres(elegidos)
        todos = sorted(pedidos + elegidos)

        ahora = reloj.ahora()
        token = token_opaco() if usuario is None else None
        precio = rifa.precio_boleto or 0
        reserva = Reserva(
            id=uuid.uuid4(),
            rifa_id=rifa.id,
            usuario_id=usuario.id if usuario else None,
            token_huella=huella(token) if token else None,
            direccion_huella=huella_dir,
            estado=EstadoReserva.ACTIVA,
            numeros=todos,
            precio_unitario=precio,
            monto_total=precio * len(todos),
            expira_en=ahora + timedelta(minutes=params.reserva_minutos),
            creada_en=ahora,
        )
        db.add(reserva)
        db.flush()

        # El paso que garantiza que un número no se vende dos veces.
        tomados = set(
            db.scalars(
                update(NumeroRifa)
                .where(
                    NumeroRifa.rifa_id == rifa.id,
                    NumeroRifa.numero == any_(literal(todos, ARRAY(Integer))),
                    NumeroRifa.estado == EstadoNumero.DISPONIBLE,
                )
                .values(estado=EstadoNumero.RESERVADO, reserva_id=reserva.id)
                .returning(NumeroRifa.numero)
            )
        )
        if tomados != set(todos):
            db.rollback()
            raise _error_no_disponibles(db, rifa, todos, tomados)

        auditoria.registrar(
            db,
            "reserva.creada",
            "reserva",
            reserva.id,
            usuario,
            {"rifa": rifa.codigo, "numeros": todos, "anonima": usuario is None},
            actor_rol="comprador_sin_sesion" if usuario is None else None,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return {
        "id": str(reserva.id),
        "estado": reserva.estado,
        "rifa_codigo": rifa.codigo,
        "numeros": todos,
        "numeros_texto": [_f(n, rifa) for n in todos],
        "cantidad": len(todos),
        "precio_unitario": precio,
        "total": reserva.monto_total,
        "moneda": rifa.moneda,
        "total_texto": formato_pesos(reserva.monto_total, rifa.moneda),
        "expira_en": _bog(reserva.expira_en),
        "segundos_restantes": _segundos_hasta(reserva.expira_en),
        "token_reserva": token,
        "siguiente_paso": "C5" if usuario is None else "C6",
        "creada_en": _bog(reserva.creada_en),
    }


# ---- Reservas: dueño, detalle, asociación y cancelación -----------------------------------------


def _es_dueno(reserva: Reserva, usuario: Usuario | None, token: str | None) -> bool:
    if usuario is not None and reserva.usuario_id == usuario.id:
        return True
    return bool(token and reserva.token_huella and comparar(huella(token), reserva.token_huella))


def _bloquear_reserva(db: Session, reserva_id: uuid.UUID | None) -> Reserva | None:
    """La reserva bloqueada, con su rifa bloqueada ANTES (compartido: otras compras no esperan).

    El cierre de ventas y la cancelación toman la rifa y después sus reservas. Quien tome la reserva primero y luego
    escriba algo de la rifa (un boleto, un pago, el libro) queda esperando al cierre mientras el cierre lo espera."""
    rifa_id = db.scalar(select(Reserva.rifa_id).where(Reserva.id == reserva_id))
    if rifa_id is None:
        return None
    frescos = {"populate_existing": True}
    db.scalar(select(Rifa).where(Rifa.id == rifa_id).with_for_update(read=True).execution_options(**frescos))
    return db.scalar(select(Reserva).where(Reserva.id == reserva_id).with_for_update().execution_options(**frescos))


def _reserva_del_dueno(
    db: Session,
    reserva_id: uuid.UUID,
    usuario: Usuario | None,
    token: str | None,
    bloquear: bool = False,
) -> Reserva:
    reserva = (
        _bloquear_reserva(db, reserva_id) if bloquear else db.scalar(select(Reserva).where(Reserva.id == reserva_id))
    )
    if reserva is None or not _es_dueno(reserva, usuario, token):
        raise NoEncontrado("No encontramos esa reserva.", "RESERVA_NO_ENCONTRADA")
    return reserva


def _vigente(reserva: Reserva) -> bool:
    return reserva.estado == EstadoReserva.ACTIVA and reserva.expira_en > reloj.ahora()


def _cerrar_reserva(db: Session, reserva: Reserva, hacia: EstadoReserva, motivo: str, actor: Usuario | None) -> None:
    """La reserva pasa a vencida o cancelada y sus números vuelven a estar disponibles. Sin commit."""
    MAQUINA_RESERVA.validar(reserva.estado, hacia)
    reserva.estado = hacia
    reserva.resuelta_en = reloj.ahora()
    db.execute(
        update(NumeroRifa)
        .where(NumeroRifa.reserva_id == reserva.id, NumeroRifa.estado == EstadoNumero.RESERVADO)
        .values(estado=EstadoNumero.DISPONIBLE, reserva_id=None)
    )
    auditoria.registrar(
        db,
        f"reserva.{hacia}",
        "reserva",
        reserva.id,
        actor,
        {"rifa_id": str(reserva.rifa_id), "numeros": reserva.numeros, "motivo": motivo},
    )
    db.flush()


def soltar_reservas_de(db: Session, usuario_id: uuid.UUID, tambien_pagando: bool) -> int:
    """Cancela las reservas activas de una persona y devuelve cuántos números quedaron libres. Las que esperan a la
    pasarela solo con `tambien_pagando`: si ese cobro llega, se devuelve. Sin commit."""
    suyas = select(Reserva.rifa_id).where(Reserva.usuario_id == usuario_id, Reserva.estado == EstadoReserva.ACTIVA)
    db.execute(select(Rifa.id).where(Rifa.id.in_(suyas)).order_by(Rifa.id).with_for_update(read=True)).all()
    filas = db.scalars(
        select(Reserva)
        .where(Reserva.usuario_id == usuario_id, Reserva.estado == EstadoReserva.ACTIVA)
        .order_by(Reserva.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    libres = 0
    for reserva in list(filas):
        pagando = db.scalar(
            select(Pago.id).where(Pago.reserva_id == reserva.id, Pago.estado == EstadoPago.PENDIENTE).limit(1)
        )
        if pagando is not None and not tambien_pagando:
            continue
        _cerrar_reserva(db, reserva, EstadoReserva.CANCELADA, "cancelada_por_el_comprador", None)
        libres += len(reserva.numeros)
    return libres


def _numeros_con_estado(db: Session, reserva: Reserva) -> list[dict[str, Any]]:
    rifa = db.get(Rifa, reserva.rifa_id)
    assert rifa is not None
    filas = {
        n: (estado, rid)
        for n, estado, rid in db.execute(
            select(NumeroRifa.numero, NumeroRifa.estado, NumeroRifa.reserva_id).where(
                NumeroRifa.rifa_id == reserva.rifa_id, NumeroRifa.numero.in_(reserva.numeros)
            )
        )
    }
    salida = []
    for n in sorted(reserva.numeros):
        estado, rid = filas.get(n, (EstadoNumero.DISPONIBLE, None))
        tuyo = rid == reserva.id and estado != EstadoNumero.DISPONIBLE
        salida.append(
            {
                "numero": n,
                "texto": _f(n, rifa),
                "estado": str(estado),
                "estado_texto": "Tuyo" if tuyo else TEXTO_ESTADO_NUMERO.get(estado, str(estado)),
                "tuyo": tuyo,
            }
        )
    return salida


def _titular_texto(usuario: Usuario) -> str:
    """«Laura Restrepo · C.C. terminada en 4821» (solo los últimos 4 dígitos)."""
    nombre = f"{usuario.nombres or ''} {usuario.apellidos or ''}".strip()
    if usuario.numero_documento:
        tipo = TIPO_DOCUMENTO_CORTO.get(usuario.tipo_documento or "", "Documento")
        return f"{nombre} · {tipo} {usuario.documento_enmascarado}"
    return nombre


def _resumen_compra(db: Session, reserva: Reserva, rifa: Rifa, usuario: Usuario | None) -> dict[str, Any]:
    resumen = _resumen_rifa(db, rifa)
    titular = None
    if usuario is not None and usuario.datos_completos:
        quien = "El boleto queda" if len(reserva.numeros) == 1 else "Los boletos quedan"
        titular = f"{quien} a nombre de {_titular_texto(usuario)}."
    return {
        "rifa": resumen["nombre"],
        "rifador": resumen["rifador"],
        "sorteo_texto": resumen["sorteo_texto"],
        "loteria": resumen["loteria"],
        "numeros": [_f(n, rifa) for n in sorted(reserva.numeros)],
        "precio_unitario": reserva.precio_unitario,
        "precio_texto": formato_pesos(reserva.precio_unitario, rifa.moneda),
        "cantidad": len(reserva.numeros),
        "total": reserva.monto_total,
        "moneda": rifa.moneda,
        "total_texto": formato_pesos(reserva.monto_total, rifa.moneda),
        "titular_texto": titular,
        "boton": f"Pagar {formato_pesos(reserva.monto_total, rifa.moneda)}",
    }


def _ultimo_pago(db: Session, reserva_id: uuid.UUID) -> Pago | None:
    return db.scalar(
        select(Pago).where(Pago.reserva_id == reserva_id).order_by(Pago.creado_en.desc(), Pago.id).limit(1)
    )


def _bancolombia_se_ofrece(db: Session, monto: int) -> bool:
    minimo, maximo = _TOPES_BANCOLOMBIA
    return bool(
        minimo <= monto <= maximo
        and catalogo.parametro(db, "bancolombia_activo", False)
        and any(p.medios is None or BANCOLOMBIA in p.medios for p in pagos.pasarela.activas())
    )


def _medios_del_panel(db: Session, monto: int) -> list[str]:
    """Los que Finanzas prende y apaga, y que además pueden cobrar ese valor ahora."""
    salida = [BRE_B] if proveedores.obtener("transferencias").se_ofrece(db, monto) else []
    return [*salida, BANCOLOMBIA] if _bancolombia_se_ofrece(db, monto) else salida


def _medios_pago(db: Session, monto: int, moneda: str) -> list[dict[str, str]]:
    salida = []
    claves = pagos.pasarela.medios_que_se_cobran(catalogo.parametros(db).medios_pago)
    extras = [m for m in _medios_del_panel(db, monto) if m not in claves] if moneda == MONEDA else []
    if extras:
        claves = sorted([*claves, *extras], key=lambda m: _ORDEN_MEDIOS.index(m) if m in _ORDEN_MEDIOS else 99)
    for clave in claves:
        nombre, descripcion = MEDIOS_PAGO.get(clave, (clave.upper(), ""))
        salida.append({"clave": clave, "nombre": nombre, "descripcion": descripcion})
    return salida


def _detalle(db: Session, reserva: Reserva, usuario: Usuario | None) -> dict[str, Any]:
    rifa = db.get(Rifa, reserva.rifa_id)
    assert rifa is not None
    restantes = _segundos_hasta(reserva.expira_en) if reserva.estado == EstadoReserva.ACTIVA else 0
    pago = _ultimo_pago(db, reserva.id)
    titular = usuario if usuario is not None and reserva.usuario_id == usuario.id else None
    return {
        "id": str(reserva.id),
        "estado": reserva.estado,
        "vigente": _vigente(reserva),
        "rifa": _resumen_rifa(db, rifa),
        "numeros": _numeros_con_estado(db, reserva),
        "precio_unitario": reserva.precio_unitario,
        "cantidad": len(reserva.numeros),
        "total": reserva.monto_total,
        "moneda": rifa.moneda,
        "total_texto": formato_pesos(reserva.monto_total, rifa.moneda),
        "expira_en": _bog(reserva.expira_en),
        "segundos_restantes": restantes,
        "temporizador_texto": _mm_ss(restantes),
        "con_dueno": reserva.usuario_id is not None,
        "compra": _resumen_compra(db, reserva, rifa, titular),
        "medios_pago": _medios_pago(db, reserva.monto_total, rifa.moneda),
        "pago": (
            {
                "referencia": pago.referencia,
                "estado": pago.estado,
                "medio": pago.medio,
                "monto": pago.monto,
                "creado_en": _bog(pago.creado_en),
            }
            if pago
            else None
        ),
        "creada_en": _bog(reserva.creada_en),
    }


def _vencer_si_toca(db: Session, reserva_id: uuid.UUID) -> None:
    rifa_id = db.scalar(select(Reserva.rifa_id).where(Reserva.id == reserva_id))
    if rifa_id is not None:
        numeros.liberar_reservas_vencidas(db, rifa_id)
        db.commit()


def detalle_reserva(db: Session, reserva_id: uuid.UUID, usuario: Usuario | None, token: str | None) -> dict[str, Any]:
    _reserva_del_dueno(db, reserva_id, usuario, token)  # 404 antes de escribir nada
    _vencer_si_toca(db, reserva_id)
    reserva = _reserva_del_dueno(db, reserva_id, usuario, token)
    db.refresh(reserva)
    return _detalle(db, reserva, usuario)


def asociar_reserva(db: Session, reserva_id: uuid.UUID, usuario: Usuario, token: str | None) -> dict[str, Any]:
    """C5 → C6: la reserva hecha sin sesión pasa a la cuenta que acaba de ingresar."""
    if not token:
        raise ErrorClover("TOKEN_RESERVA_REQUERIDO", "Falta el código de la reserva (cabecera X-Token-Reserva).", 400)
    control = proveedores.obtener("juego_responsable")
    control.tomar_turno(db, usuario.id)
    reserva = _bloquear_reserva(db, reserva_id)
    if (
        reserva is None
        or not reserva.token_huella
        or not comparar(huella(token), reserva.token_huella)
        or (reserva.usuario_id is not None and reserva.usuario_id != usuario.id)
    ):
        raise NoEncontrado("No encontramos esa reserva.", "RESERVA_NO_ENCONTRADA")
    rifa = db.get(Rifa, reserva.rifa_id)
    assert rifa is not None
    _validar_comprador(rifa, usuario)
    acceso.exigir_sin_suspension(db, usuario)  # la reserva hecha sin sesión tampoco pasa a una cuenta suspendida
    if not _vigente(reserva):
        raise Conflicto("RESERVA_VENCIDA", "Tu reserva venció. Vuelve a elegir tus números.")
    control.exigir_puede_comprar(db, usuario, reserva.monto_total)
    control.exigir_limite(
        db, usuario, reserva.precio_unitario, len(reserva.numeros), rifa.moneda, _minima_vigente(db, rifa), reserva.id
    )
    params = catalogo.parametros(db)
    if reserva.usuario_id is None:
        apartados.exigir_cupo(db, params, rifa, len(reserva.numeros), _maximo_por_compra(params, rifa), usuario.id)
    reserva.usuario_id = usuario.id
    reserva.direccion_huella = None
    reserva.token_huella = None  # el token sirve una sola vez: desde aquí manda la sesión
    auditoria.registrar(db, "reserva.asociada", "reserva", reserva.id, usuario, {"rifa": rifa.codigo})
    db.commit()
    return _detalle(db, reserva, usuario)


def cancelar_reserva(db: Session, reserva_id: uuid.UUID, usuario: Usuario | None, token: str | None) -> dict[str, Any]:
    _reserva_del_dueno(db, reserva_id, usuario, token)
    codigo_pago.dejar(db, _ultimo_pago(db, reserva_id))
    _dejar_transferencia(db, _ultimo_pago(db, reserva_id), aunque_aviso=True)
    reserva = _reserva_del_dueno(db, reserva_id, usuario, token, bloquear=True)
    if reserva.estado != EstadoReserva.ACTIVA:
        raise Conflicto("RESERVA_NO_ACTIVA", "Esta reserva ya no está activa.")
    _cerrar_reserva(db, reserva, EstadoReserva.CANCELADA, "cancelada_por_el_comprador", usuario)
    db.commit()
    return _detalle(db, reserva, usuario)


# ---- C6 · Pagar ---------------------------------------------------------------------------------


def formulario_de_pago(db: Session, reserva_id: uuid.UUID, usuario: Usuario, medio: str) -> dict[str, Any]:
    _reserva_del_dueno(db, reserva_id, usuario, None)
    hoja = pagos.formulario(db, medio, usuario, reserva_id)
    return {"dentro": True, "pasarela": hoja[0], **asdict(hoja[1])} if hoja else {"dentro": False}


def _dejar_transferencia(db: Session, pago: Pago | None, aunque_aviso: bool = False) -> None:
    if pago is not None and pago.medio == BRE_B:
        proveedores.obtener("transferencias").dejar(db, pago, aunque_aviso)


def _exigir_medio(db: Session, reserva: Reserva, medio: str, medios_pago: list[str]) -> None:
    rifa = db.get(Rifa, reserva.rifa_id)
    if medio in (BRE_B, BANCOLOMBIA) and (rifa is None or rifa.moneda != MONEDA):
        raise _medio_invalido(medios_pago)  # los dos son de bancos de Colombia
    if medio == BRE_B:
        return  # por qué no se puede lo dice quien la abre: apagada, o sin valores libres en este momento
    if medio == BANCOLOMBIA and _bancolombia_se_ofrece(db, reserva.monto_total):
        return
    if medio not in medios_pago:
        raise _medio_invalido(medios_pago)


def _medio_invalido(medios_pago: list[str]) -> ErrorClover:
    nombres = [MEDIOS_PAGO.get(m, (m, ""))[0] for m in medios_pago]
    return ErrorClover(
        "MEDIO_DE_PAGO_INVALIDO",
        f"Elige un medio de pago: {_enumerar(nombres).replace(' y ', ' o ')}.",
        422,
    )


def pagar_reserva(
    db: Session,
    reserva_id: uuid.UUID,
    usuario: Usuario,
    medio: str,
    ubicacion: dict[str, Any] | None = None,
    cobro: dict[str, Any] | None = None,
) -> dict[str, Any]:
    params = catalogo.parametros(db)
    if medio not in {*params.medios_pago, BRE_B, BANCOLOMBIA}:
        raise _medio_invalido(params.medios_pago)
    datos = None
    if cobro:
        datos = pagos.DatosDeCobro(
            **{k: cobro[k] for k in ("token", "cuotas", "celular", "banco", "persona")}, ip=cobro.get("ip")
        )
        pagos.exigir_datos(medio, datos)
    _exigir_medio(db, _reserva_del_dueno(db, reserva_id, usuario, None), medio, params.medios_pago)
    codigo_pago.dejar(db, _ultimo_pago(db, reserva_id))  # cerró la hoja del código y eligió otra vez
    transferencias = proveedores.obtener("transferencias")
    previo = _ultimo_pago(db, reserva_id)
    sigue = medio == BRE_B and previo is not None and transferencias.en_curso(db, previo)
    if not sigue:
        _dejar_transferencia(db, previo)
    control = proveedores.obtener("juego_responsable")
    control.tomar_turno(db, usuario.id)
    reserva = _reserva_del_dueno(db, reserva_id, usuario, None, bloquear=True)
    rifa = db.get(Rifa, reserva.rifa_id)
    assert rifa is not None
    _validar_comprador(rifa, usuario)
    control.exigir_puede_comprar(db, usuario, reserva.monto_total)
    # Bloqueo de A9 y sanción de A15 (suspensión o expulsión): la sesión ya cierra lo grave; esto cubre otros caminos
    # y la suspensión, que no cierra la sesión pero sí impide comprar.
    acceso.exigir_sin_suspension(db, usuario)
    if not usuario.datos_completos:
        raise ErrorClover(
            "DATOS_INCOMPLETOS",
            "Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento.",
            422,
            detalles={"pantalla": "C5", "paso": 3},
        )
    from app.modulos.jugadores import servicio as jugadores

    registrado = jugadores.exigir_para_comprar(db, usuario)  # Coljuegos 2025 §3.3.2.1
    if not _vigente(reserva):
        raise Conflicto("RESERVA_VENCIDA", "Tu reserva venció. Vuelve a elegir tus números.")
    _validar_venta(rifa)
    # Otra vez al pagar: la reserva pudo hacerse sin sesión, o la persona pudo moverse.
    lugares.exigir(db, rifa, lugar_persona.de_compra(db, usuario, ubicacion, reserva.id))
    en_curso = db.scalar(
        select(Pago).where(Pago.reserva_id == reserva.id, Pago.estado == EstadoPago.PENDIENTE).limit(1)
    )
    if en_curso is not None and medio == BRE_B and transferencias.en_curso(db, en_curso):
        return _pago_iniciado(db, en_curso, rifa, _resumen_compra(db, reserva, rifa, usuario), "")
    if en_curso is not None:
        raise Conflicto(
            "PAGO_EN_CURSO",
            "Ya hay un pago en curso para esta reserva. Espera su resultado.",
            detalles={"referencia": en_curso.referencia, "url_pasarela": pagos.abrir(db, en_curso)},
        )
    ventas.exigir_abiertas(db)  # después de lo anterior: un pago que ya empezó termina
    # El límite pudo cambiar, o la persona pudo comprar en otro celular, mientras elegía el medio de pago.
    control.exigir_limite(db, usuario, reserva.precio_unitario, len(reserva.numeros), rifa.moneda, 1, reserva.id)
    resumen = _resumen_compra(db, reserva, rifa, usuario)  # antes de `crear_pago`, que toma la bitácora de todos
    detalle = {
        "numeros": sorted(reserva.numeros),
        "rifa": rifa.codigo,
        **({} if registrado else {"sin_registro_jugador": True}),
    }
    if medio == BRE_B:
        pago = transferencias.abrir(db, reserva, usuario, rifa.cierre_ventas_en, detalle)
        db.commit()
        return _pago_iniciado(db, pago, rifa, resumen, "")
    pago = pagos.crear_pago(
        db,
        tipo=TipoPago.COMPRA_BOLETOS,
        monto=reserva.monto_total,
        medio=medio,
        pagador=usuario,
        rifa_id=rifa.id,
        reserva_id=reserva.id,
        detalle={
            **detalle,
            **({"adentro": True, "acepto_terminos_en": reloj.ahora().isoformat()} if cobro else {}),
        },
        con_pasarela=cobro["pasarela"] if cobro else None,
    )
    # Reintentar no alarga sin fin: nunca más que los minutos de la reserva y lo que se le da a un pago.
    tope = reserva.creada_en + timedelta(minutes=params.reserva_minutos) + ESPERA_DEL_PAGO
    reserva.expira_en = max(reserva.expira_en, min(reloj.ahora() + ESPERA_DEL_PAGO, tope))
    db.commit()
    if datos:
        pagos.cobrar(db, pago, datos, usuario)
        db.refresh(pago)
    return _pago_iniciado(db, pago, rifa, resumen, pagos.abrir(db, pago))


def _pago_iniciado(db: Session, pago: Pago, rifa: Rifa, resumen: dict[str, Any], url: str) -> dict[str, Any]:
    return {
        "referencia": pago.referencia,
        "monto": pago.monto,
        "moneda": rifa.moneda,
        "estado": pago.estado,
        "medio": pago.medio,
        "url_pasarela": url,
        "resumen": resumen,
        "transferencia": _transferencia(db, pago),
    }


def _transferencia(db: Session, pago: Pago | None) -> dict[str, Any] | None:
    if pago is None or pago.medio != BRE_B:
        return None
    return proveedores.obtener("transferencias").bloque(db, pago)


def entregar_codigo(db: Session, reserva_id: uuid.UUID, usuario: Usuario, codigo: str) -> dict[str, Any]:
    """Daviplata: el código que escribió la persona. Responde cómo quedó la compra."""
    _reserva_del_dueno(db, reserva_id, usuario, None)
    codigo_pago.revisar(db, _ultimo_pago(db, reserva_id), codigo)
    return resultado_reserva(db, reserva_id, usuario, None)


def pedir_otro_codigo(db: Session, reserva_id: uuid.UUID, usuario: Usuario) -> None:
    _reserva_del_dueno(db, reserva_id, usuario, None)
    codigo_pago.pedir_otro(db, _ultimo_pago(db, reserva_id))


# ---- Manejador del pago «compra_boletos» ---------------------------------------------------------


def _codigos_verificacion(db: Session, rifa: Rifa, numeros_compra: list[int]) -> dict[int, str]:
    """Un código por número, sin repetir ninguno ya emitido, con una consulta por vuelta para toda la compra."""
    prefijo = "" if obtener_settings().es_produccion else PREFIJO_ENSAYO
    codigos: dict[int, str] = {}
    faltan = list(numeros_compra)
    for _ in range(8):
        nuevos = {n: f"{prefijo}CLV-{_f(n, rifa)}-{codigo_alfanumerico(4)}" for n in faltan}
        usados = set(
            db.scalars(select(Boleto.codigo_verificacion).where(Boleto.codigo_verificacion.in_(nuevos.values())))
        )
        codigos |= {n: c for n, c in nuevos.items() if c not in usados}
        faltan = [n for n in faltan if n not in codigos]
        if not faltan:
            return codigos
    raise ErrorClover("CODIGO_NO_GENERADO", "No pudimos generar el código del boleto.", 500)


def al_aprobar(db: Session, pago: Pago) -> str:
    """Pago aprobado: reserva → pagada, números → vendidos y un boleto nominativo por número."""
    control = proveedores.obtener("juego_responsable")
    control.tomar_turno(db, pago.pagador_id)
    quien = db.get(Usuario, pago.pagador_id)
    if quien is not None and control.cobro_tarde(db, quien):
        # El motivo lo lee Finanzas: no dice que es por una autoexclusión.
        raise pagos.PagoNoAplicable("La cuenta ya no podía comprar cuando llegó el cobro.")
    reserva = _bloquear_reserva(db, pago.reserva_id)
    if reserva is None:
        raise pagos.PagoNoAplicable("El pago no tiene una reserva asociada.")
    ahora = reloj.ahora()
    tarde = pago.medio == BRE_B and reserva.estado == EstadoReserva.VENCIDA
    if reserva.estado != EstadoReserva.ACTIVA and not tarde:
        raise pagos.PagoNoAplicable(f"La reserva ya estaba {reserva.estado} cuando llegó el pago.")
    if reserva.expira_en <= ahora and pago.medio != BRE_B:  # una transferencia tarde sirve si siguen libres
        raise pagos.PagoNoAplicable("La reserva venció antes de que se aprobara el pago.")
    rifa = db.get(Rifa, reserva.rifa_id)
    if rifa is None or rifa.estado != EstadoRifa.EN_VENTA:
        raise pagos.PagoNoAplicable("La rifa ya no está en venta.")
    if rifa.cierre_ventas_en is not None and ahora >= rifa.cierre_ventas_en:
        raise pagos.PagoNoAplicable("Las ventas de la rifa ya cerraron.")
    if pago.monto + pago.aporte != reserva.monto_total:
        raise pagos.PagoNoAplicable("El monto pagado no coincide con el de la reserva.")
    titular = db.get(Usuario, pago.pagador_id)
    if titular is None or reserva.usuario_id != titular.id or not titular.datos_completos:
        raise pagos.PagoNoAplicable("La reserva no está a nombre de quien pagó.")

    if tarde:
        _retomar(db, reserva, rifa, titular)
    MAQUINA_RESERVA.validar(reserva.estado, EstadoReserva.PAGADA)
    vendidos = set(
        db.scalars(
            update(NumeroRifa)
            .where(NumeroRifa.reserva_id == reserva.id, NumeroRifa.estado == EstadoNumero.RESERVADO)
            .values(estado=EstadoNumero.VENDIDO)
            .returning(NumeroRifa.numero)
        )
    )
    if vendidos != set(reserva.numeros):
        raise pagos.PagoNoAplicable("Algunos números de la reserva ya no estaban apartados.")

    nombre = f"{titular.nombres} {titular.apellidos}".strip()
    por_numero = _codigos_verificacion(db, rifa, sorted(reserva.numeros))
    codigos = list(por_numero.values())
    for n, codigo in sorted(por_numero.items()):
        db.add(
            Boleto(
                rifa_id=rifa.id,
                numero=n,
                titular_id=titular.id,
                titular_nombre=nombre[:170],
                titular_nombre_publico=titular.nombre_publico[:90],
                pago_id=pago.id,
                reserva_id=reserva.id,
                precio_pagado=reserva.precio_unitario,
                codigo_verificacion=codigo,
                estado=EstadoBoleto.VIGENTE,
                emitido_en=ahora,
            )
        )
    reserva.estado = EstadoReserva.PAGADA
    reserva.resuelta_en = ahora
    try:
        db.flush()
    except IntegrityError as e:  # el índice único de boletos vigentes es la segunda defensa
        raise pagos.PagoNoAplicable("Uno de los números ya tenía un boleto emitido.") from e

    pagos.asentar(
        db,
        f"Compra de boletos {pago.referencia} · {rifa.codigo}",
        [
            ("pasarela_por_cobrar", pago.monto, 0),
            ("pasarela_costos", pago.aporte, 0),  # lo que puso Clover: al rifador le llega el precio completo
            ("custodia_compradores", 0, reserva.monto_total),
        ],
        rifa_id=rifa.id,
        pago_id=pago.id,
    )
    auditoria.registrar(
        db,
        "reserva.pagada",
        "reserva",
        reserva.id,
        None,
        {"rifa": rifa.codigo, "pago": pago.referencia, "numeros": sorted(reserva.numeros)},
    )
    auditoria.registrar(
        db,
        "boletos.emitidos",
        "rifa",
        rifa.codigo,
        None,
        {"pago": pago.referencia, "numeros": sorted(reserva.numeros), "codigos": codigos},
    )
    return "boletos_emitidos"


def _retomar(db: Session, reserva: Reserva, rifa: Rifa, titular: Usuario) -> None:
    """La transferencia llegó cuando la reserva ya había vencido: se vuelven a apartar sus números, todos o ninguno. Si
    alguno ya es de otra persona, o la compra pasa el límite que ella se puso, el dinero se devuelve."""
    try:
        proveedores.obtener("juego_responsable").exigir_limite(
            db, titular, reserva.precio_unitario, len(reserva.numeros), rifa.moneda, 1, reserva.id
        )
    except ErrorClover as e:
        raise pagos.PagoNoAplicable("La transferencia llegó tarde y la compra ya no se podía hacer.") from e
    # En orden: dos que llegan tarde a la vez por los mismos números no se traban.
    libres = db.scalars(
        select(NumeroRifa.numero)
        .where(
            NumeroRifa.rifa_id == rifa.id,
            NumeroRifa.numero.in_(reserva.numeros),
            NumeroRifa.estado == EstadoNumero.DISPONIBLE,
        )
        .order_by(NumeroRifa.numero)
        .with_for_update()
    ).all()
    if set(libres) != set(reserva.numeros):
        raise pagos.PagoNoAplicable("La transferencia llegó tarde y los números ya no estaban libres.")
    db.execute(
        update(NumeroRifa)
        .where(NumeroRifa.rifa_id == rifa.id, NumeroRifa.numero.in_(libres))
        .values(estado=EstadoNumero.RESERVADO, reserva_id=reserva.id)
    )
    MAQUINA_RESERVA.validar(reserva.estado, EstadoReserva.ACTIVA)
    reserva.estado = EstadoReserva.ACTIVA


def _puede_reintentar(db: Session, reserva: Reserva, pago: Pago) -> bool:
    """Con el pago rechazado, ¿esta persona todavía podría pagar esta reserva? El límite de gasto se mira al pagar."""
    rifa, quien = db.get(Rifa, reserva.rifa_id), db.get(Usuario, pago.pagador_id)
    if rifa is None or quien is None or reserva.usuario_id != quien.id or not _vigente(reserva):
        return False
    try:
        _validar_venta(rifa)
        acceso.exigir_sin_suspension(db, quien)
        proveedores.obtener("juego_responsable").exigir_puede_comprar(db, quien)  # pausa y autoexclusión
    except ErrorClover:
        return False
    return True


def _sin_intento(pago: Pago) -> bool:
    """No se abrió, o la persona lo dejó antes de aprobarlo: no es un pago rechazado."""
    return bool((pago.detalle or {}).keys() & {"sin_abrir", "dejado"})


def al_rechazar(db: Session, pago: Pago) -> str:
    """Pago rechazado (C8 variante A): la reserva sigue hasta su vencimiento, para pagarla con otro medio. Los números
    quedan libres si ya no se puede volver a pagar, o si la pasarela cobró otro valor: ahí el pago llega sin estar
    rechazado y esta compra no sigue."""
    if _sin_intento(pago):
        return "sin_cambios"
    proveedores.obtener("juego_responsable").tomar_turno(db, pago.pagador_id)
    reserva = _bloquear_reserva(db, pago.reserva_id)
    if reserva is None or reserva.estado != EstadoReserva.ACTIVA:
        return "sin_cambios"
    if pago.estado == EstadoPago.RECHAZADO and _puede_reintentar(db, reserva, pago):
        return "reserva_sigue_activa"
    _cerrar_reserva(db, reserva, EstadoReserva.CANCELADA, "pago_rechazado", None)
    return "numeros_liberados"


pagos.registrar_manejador(TipoPago.COMPRA_BOLETOS, al_aprobar, al_rechazar)


# ---- C7 · Talón del boleto ----------------------------------------------------------------------


def _talon(db: Session, boleto: Boleto, rifa: Rifa) -> dict[str, Any]:
    nombre = _nombre_sorteo(db, rifa)
    codigo = codigo_publico(boleto.codigo_verificacion)
    return {
        "id": str(boleto.id),
        "rifa_codigo": rifa.codigo,
        "rifa": rifa.nombre_premio,
        "etiqueta": "BOLETO DIGITAL",
        "datos": [
            {"rotulo": "SORTEO", "valor": _fecha_hora(_fecha_del_sorteo(db, rifa)) or "—"},
            {
                "rotulo": "CÓMO SALE" if azar.es_gna(rifa) else "LOTERÍA",
                "valor": nombre.removeprefix("Lotería de ") if nombre else "—",
            },
            {"rotulo": "VALOR", "valor": formato_pesos(boleto.precio_pagado, rifa.moneda)},
            {"rotulo": "TITULAR", "valor": boleto.titular_nombre_publico},
        ],
        "linea_responsable": LINEA_RESPONSABLE,
        "numero": boleto.numero,
        "numero_texto": _f(boleto.numero, rifa),
        "codigo_verificacion": codigo,
        "qr_contenido": f"{obtener_settings().url_verificador}/{codigo}",
        "estado": boleto.estado,
        "codigo_corto": codigo,
        "comprado_en": _bog(boleto.emitido_en),
        "valor": boleto.precio_pagado,
        "titular": boleto.titular_nombre_publico,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
    }


# ---- C7 / C8 · Resultado de la compra -----------------------------------------------------------


def resultado_reserva(db: Session, reserva_id: uuid.UUID, usuario: Usuario | None, token: str | None) -> dict[str, Any]:
    esta = _reserva_del_dueno(db, reserva_id, usuario, token)
    pago = _ultimo_pago(db, reserva_id)
    if pago is not None:
        pagos.preguntar_ya(db, pago)  # antes de vencerla: pudo pagar en el último segundo
        if not _vigente(esta):
            codigo_pago.dejar(db, pago)
    _vencer_si_toca(db, reserva_id)
    reserva = _reserva_del_dueno(db, reserva_id, usuario, token)
    db.refresh(reserva)
    rifa = db.get(Rifa, reserva.rifa_id)
    assert rifa is not None
    pago = _ultimo_pago(db, reserva.id)
    suya = _transferencia(db, pago)
    base: dict[str, Any] = {"reserva_id": str(reserva.id), "rifa_codigo": rifa.codigo, "transferencia": suya}
    ensayo = not obtener_settings().es_produccion

    if reserva.estado == EstadoReserva.PAGADA:
        boletos = list(db.scalars(select(Boleto).where(Boleto.reserva_id == reserva.id).order_by(Boleto.numero)))
        textos = [_f(b.numero, rifa) for b in boletos]
        lot = _loteria(db, rifa)
        con = "número aleatorio" if azar.es_gna(rifa) else f"la {lot.nombre if lot else 'lotería'}"
        sorteo = f"El sorteo es el {_fecha(rifa.fecha_sorteo)} con {con}."
        if len(boletos) == 1:
            texto = f"Tu boleto {textos[0]} ya está a tu nombre. {sorteo}"
        else:
            texto = f"Tus {len(boletos)} boletos ya están a tu nombre: {_enumerar_corto(textos)}. {sorteo}"
        pie = ""
        if pago is not None:
            medio = MEDIOS_PAGO.get(pago.medio, (pago.medio.upper(), ""))[0]
            cuando = _fecha(pago.resuelto_en or pago.creado_en)
            pie = f"Pagaste {formato_pesos(pago.monto, rifa.moneda)} con {medio} el {cuando}."
        if ensayo:
            pie = f"{pie} No se hizo ningún cobro.".strip()
        titulo = "Compra confirmada"
        return {
            **base,
            "tipo": "boletos_emitidos",
            "titulo": titulo,
            "textos": [texto],
            "confirmacion": {"titulo": titulo, "texto": texto, "pie": pie},
            "boletos": [_talon(db, b, rifa) for b in boletos],
            "referencia_intento": pago.referencia if pago else None,
            "accion": "Ver mis boletos",
        }

    if reserva.estado == EstadoReserva.ACTIVA:
        if pago is not None and pago.estado == EstadoPago.PENDIENTE:
            return {
                **base,
                "tipo": "confirmando_pago",
                "titulo": suya["titulo"] if suya else "Estamos confirmando tu pago",
                "textos": suya["textos"]
                if suya
                else [
                    "Puede tardar unos minutos. Tus números siguen reservados mientras tanto. "
                    "Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos."
                ],
                "numeros": _numeros_con_estado(db, reserva),
                "referencia_intento": pago.referencia,
                "url_banco": pagos.url_pasarela(pago) if pagos.es_adentro(pago) else None,
                "pide_codigo": codigo_pago.espera(pago),
            }
        if pago is not None and pago.estado == EstadoPago.RECHAZADO and not _sin_intento(pago):
            siguen = "Tu número sigue apartado" if len(reserva.numeros) == 1 else "Tus números siguen apartados"
            return {
                **base,
                "tipo": "pago_fallido",
                "titulo": "El pago no se completó",
                "textos": [
                    "La pasarela de pagos rechazó el pago. No se hizo ningún cobro.",
                    f"{siguen} por {_mm_ss(_segundos_hasta(reserva.expira_en))}. Puedes intentarlo otra vez.",
                ],
                "numeros": _numeros_con_estado(db, reserva),
                "referencia_intento": pago.referencia,
                "referencia_texto": f"Referencia del intento: {pago.referencia} · {_fecha(pago.creado_en)}",
                "cobro_texto": "No se hizo ningún cobro.",
                "reclamo": "¿Ves un cobro en tu cuenta? Abre un reclamo",
                "accion": "Intentar de nuevo",
            }
        return {
            **base,
            "tipo": "reserva_activa",
            "titulo": "Tu reserva sigue activa",
            "textos": [
                f"Tienes {_mm_ss(_segundos_hasta(reserva.expira_en))} para pagar. "
                "Si no pagas antes, tus números vuelven a estar disponibles."
            ],
            "numeros": _numeros_con_estado(db, reserva),
            "accion": "Pagar",
        }

    # C8: la reserva terminó sin boletos.
    params = catalogo.parametros(db)
    numeros_actuales = _numeros_con_estado(db, reserva)
    ocupados = [n["texto"] for n in numeros_actuales if n["estado"] != EstadoNumero.DISPONIBLE]
    aviso = None
    if len(ocupados) == 1:
        aviso = f"El {ocupados[0]} ya no está disponible. Puedes elegir otro."
    elif ocupados:
        aviso = f"Los números {_enumerar_corto(ocupados)} ya no están disponibles. Puedes elegir otros."

    hubo_cobro = pago is not None and pago.estado in (EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO)
    # Sin respuesta de la pasarela no se puede decir que no hubo cobro.
    sin_respuesta = pago is not None and pago.estado == EstadoPago.PENDIENTE
    if hubo_cobro and pago is not None:
        cobro_texto = (
            f"La pasarela aprobó tu pago cuando la reserva ya había terminado. "
            f"Te devolvemos {formato_pesos(pago.monto, rifa.moneda)} completos."
        )
    elif sin_respuesta:
        cobro_texto = "Si llega a hacerse el cobro, te devolvemos todo."
    else:
        cobro_texto = "No se hizo ningún cobro."
    rechazado = pago is not None and pago.estado == EstadoPago.RECHAZADO
    if rechazado:
        tipo, titulo = "pago_fallido", "El pago no se completó"
        textos = [
            "La pasarela de pagos rechazó el pago. No se hizo ningún cobro.",
            "Tus números quedaron libres. Si quieres, puedes volver a elegirlos.",
        ]
    elif reserva.estado == EstadoReserva.VENCIDA:
        tipo, titulo = "reserva_vencida", "Tu reserva venció"
        inicio = (
            "El tiempo se acabó antes de que se confirmara el pago."
            if hubo_cobro or sin_respuesta
            else f"Pasaron los {params.reserva_minutos} minutos y no recibimos el pago."
        )
        textos = [f"{inicio} {cobro_texto}", "Tus números quedaron libres para otras personas."]
    else:
        tipo, titulo = "reserva_cancelada", "Cancelaste tu reserva"
        textos = [cobro_texto, "Tus números quedaron libres para otras personas."]

    if suya and not rechazado:
        titulo, textos = suya["titulo"], suya["textos"]
    return {
        **base,
        "tipo": tipo,
        "titulo": titulo,
        "textos": textos,
        "numeros": numeros_actuales,
        "aviso_numeros": aviso,
        "referencia_intento": pago.referencia if pago else None,
        "referencia_texto": (f"Referencia del intento: {pago.referencia} · {_fecha(pago.creado_en)}" if pago else None),
        "hubo_cobro": hubo_cobro,
        "cobro_texto": cobro_texto,
        "reclamo": (
            "¿Ves un cobro en tu cuenta? Abre un reclamo" if (rechazado or hubo_cobro or sin_respuesta) else None
        ),
        "accion": "Volver a elegir",
    }


# ---- C9 · Mis boletos ---------------------------------------------------------------------------


def _cuenta_regresiva(fecha_sorteo: datetime | None, hay_resultado: bool) -> tuple[int | None, str | None]:
    if fecha_sorteo is None or hay_resultado:
        return None, None
    segundos = int((fecha_sorteo - reloj.ahora()).total_seconds())
    if segundos <= 0:
        return 0, "Confirmando el resultado"
    dias = segundos // 86_400
    if dias >= 1:
        return segundos, "Falta 1 día" if dias == 1 else f"Faltan {dias} días"
    horas, resto = divmod(segundos, 3600)
    return segundos, f"Faltan {horas:02d}:{resto // 60:02d}:{resto % 60:02d}"


def _es_ganador(boleto: Boleto, sorteo: Sorteo | None) -> bool:
    if boleto.estado == EstadoBoleto.GANADOR:
        return True
    return bool(
        sorteo is not None
        and sorteo.resultado == ResultadoSorteo.GANADOR_VENDIDO
        and (sorteo.boleto_ganador_id == boleto.id or sorteo.numero_ganador == boleto.numero)
        and boleto.estado != EstadoBoleto.ANULADO
    )


def _estado_comprador(rifa: Rifa, boletos: list[Boleto], sorteo: Sorteo | None) -> tuple[str, str]:
    if rifa.estado == EstadoRifa.EN_VENTA:
        return "en_venta", "En venta"
    if rifa.estado in ESTADOS_SORTEO_PENDIENTE:
        return "sorteo_pendiente", "Sorteo pendiente"
    if rifa.estado in ESTADOS_SORTEADA:
        if any(_es_ganador(b, sorteo) for b in boletos):
            return "ganador", "Ganador"
        return "no_ganador", "No ganador"
    return "otro", garantias.estado_visible(rifa)


def _progreso(rifa: Rifa, vendidos: int) -> dict[str, Any]:
    emitidos = rifa.cantidad_boletos or 0
    texto = f"{_miles(vendidos)} de {_miles(emitidos)} vendidos"
    if rifa.estado != EstadoRifa.EN_VENTA:
        texto = f"Ventas cerradas · {texto}"
    return {
        "vendidos": vendidos,
        "emitidos": emitidos,
        "porcentaje": (vendidos * 100) // emitidos if emitidos else 0,
        "texto": texto,
    }


def _texto_resultado(rifa: Rifa, sorteo: Sorteo | None, ganador_mio: Boleto | None) -> str | None:
    if sorteo is None or sorteo.numero_ganador is None:
        return None
    if ganador_mio is not None:
        return f"Ganaste con el {_f(ganador_mio.numero, rifa)}."
    return f"Ganó el {_f(sorteo.numero_ganador, rifa)}"


SECCIONES = ("requiere_accion", "proximos", "realizados")


_COLUMNAS_DE_LA_LISTA = (
    Boleto.id,
    Boleto.rifa_id,
    Boleto.numero,
    Boleto.codigo_verificacion,
    Boleto.emitido_en,
    Boleto.precio_pagado,
    Boleto.titular_nombre,
    Boleto.estado,
)


def mis_boletos(db: Session, usuario: Usuario, filtro: str = "todos", pag: Paginacion | None = None) -> dict[str, Any]:
    """C9: un item por rifa, ordenados por sección (requiere tu acción → próximos → realizados).

    Respuesta con la paginación uniforme (`items`, `total`, `pagina`, `por_pagina`, `paginas`) más el
    resumen de la pantalla. Cada item dice su `seccion`.
    """
    pag = pag or Paginacion(1, 20)
    # Solo las columnas que salen: una persona puede tener miles de boletos.
    boletos: list[Any] = list(
        db.execute(
            select(*_COLUMNAS_DE_LA_LISTA)
            .where(Boleto.titular_id == usuario.id, Boleto.estado != EstadoBoleto.ANULADO)
            .order_by(Boleto.numero)
        )
    )
    por_rifa: dict[uuid.UUID, list[Any]] = {}
    for b in boletos:
        por_rifa.setdefault(b.rifa_id, []).append(b)

    # Primera pasada (liviana): estado, sección y orden de cada rifa.
    filas: list[tuple[int, float, Rifa, list[Any], Sorteo | None, str, str]] = []
    rifas = {r.id: r for r in db.scalars(select(Rifa).where(Rifa.id.in_(list(por_rifa))))}
    sorteos = _sorteos_confirmados(db, por_rifa)
    for rifa_id, suyos in por_rifa.items():
        rifa = rifas[rifa_id]
        sorteo = sorteos.get(rifa_id)
        clave, texto = _estado_comprador(rifa, suyos, sorteo)
        if clave == "ganador" and rifa.estado == EstadoRifa.SORTEADA:
            seccion = "requiere_accion"
        elif clave in ("en_venta", "sorteo_pendiente"):
            seccion = "proximos"
        else:
            seccion = "realizados"
        if filtro == "por_sortear" and seccion != "proximos":
            continue
        if filtro == "sorteados" and seccion == "proximos":
            continue
        marca = (rifa.fecha_sorteo or reloj.ahora()).timestamp()
        orden = marca if seccion == "proximos" else -marca  # próximos: el más cercano primero
        filas.append((SECCIONES.index(seccion), orden, rifa, suyos, sorteo, clave, texto))
    filas.sort(key=lambda f: (f[0], f[1]))

    # Segunda pasada: solo la página pedida.
    pagina = pag.cortar(filas)
    visibles = pagina.items
    vendidos_por_rifa = numeros.ventas(db, [f[2].id for f in visibles])
    datos = _datos_de_rifas(db, [f[2] for f in visibles])
    items = []
    for seccion_i, _, rifa, suyos, sorteo, clave, texto in visibles:
        ganador = next((b for b in suyos if _es_ganador(b, sorteo)), None)
        segundos, cuenta = _cuenta_regresiva(_fecha_del_sorteo(db, rifa), sorteo is not None)
        activo = clave in ("en_venta", "sorteo_pendiente")
        vendidos = vendidos_por_rifa.get(rifa.id, (0, 0))[0]
        items.append(
            {
                "seccion": SECCIONES[seccion_i],
                "rifa": _resumen_rifa(db, rifa, datos[rifa.id]),
                "estado": clave,
                "estado_texto": texto,
                "sorteo_texto": f"Sorteo {_sorteo_texto(db, rifa)}" if rifa.fecha_sorteo else None,
                "segundos_para_sorteo": segundos if activo else None,
                "cuenta_regresiva": cuenta if activo else None,
                "progreso": _progreso(rifa, vendidos) if activo else None,
                "resultado_texto": (
                    _texto_resultado(rifa, sorteo, ganador) if clave in ("ganador", "no_ganador") else None
                ),
                "boletos": [
                    {
                        "id": str(b.id),
                        "numero": b.numero,
                        "numero_texto": _f(b.numero, rifa),
                        "ganador": b is ganador,
                        "codigo_verificacion": codigo_publico(b.codigo_verificacion),
                        "codigo_corto": codigo_publico(b.codigo_verificacion),
                        "comprado_en": _bog(b.emitido_en),
                        "precio_pagado": b.precio_pagado,
                        "titular": b.titular_nombre,
                        "estado": EstadoBoleto.GANADOR if b is ganador else b.estado,
                    }
                    for b in suyos
                ],
                "accion": "Reclamar mi premio" if SECCIONES[seccion_i] == "requiere_accion" else None,
            }
        )

    mensaje = None
    if por_rifa and not filas:
        mensaje = (
            "No tienes boletos por sortear."
            if filtro == "por_sortear"
            else "Todavía no se ha sorteado ninguna de tus rifas."
        )
    return {
        "items": items,
        "total": pagina.total,
        "pagina": pagina.pagina,
        "por_pagina": pagina.por_pagina,
        "paginas": pagina.paginas,
        "resumen": f"{_plural(len(por_rifa), 'rifa', 'rifas')} · {_plural(len(boletos), 'boleto', 'boletos')}",
        "filtro": filtro,
        "vacio": not boletos,
        "mensaje_filtro": mensaje,
    }


# ---- C10 · Detalle de boleto --------------------------------------------------------------------


def _regla(db: Session, rifa: Rifa) -> tuple[int, dict[str, Any]]:
    """Cifras y regla de sorteo de la rifa: las congeladas al pagar o, si no están, las vigentes."""
    cantidad = rifa.cantidad_boletos or 0
    if rifa.parametros_congelados:
        congelados = catalogo.parametros_desde_dict(rifa.parametros_congelados)
        if cantidad in congelados.tamanos_rifa:
            return catalogo.cifras_para(congelados, cantidad), catalogo.regla_para(congelados, cantidad)
    vigentes = catalogo.parametros(db)
    return catalogo.cifras_para(vigentes, cantidad), catalogo.regla_para(vigentes, cantidad)


def _texto_premio_mayor(sorteo: Sorteo) -> str:
    if sorteo.tipo == TipoSorteo.GNA:
        return f"El número aleatorio terminó en {str(sorteo.numero_ganador or 0).rjust(sorteo.cifras, '0')}"
    partes = [f"Premio mayor {sorteo.numero_premio_mayor}"]
    if sorteo.serie:
        partes.append(f"serie {sorteo.serie}")
    return ", ".join(partes)


def detalle_boleto(db: Session, boleto_id: uuid.UUID, usuario: Usuario) -> dict[str, Any]:
    boleto = db.get(Boleto, boleto_id)
    if boleto is None or boleto.titular_id != usuario.id:
        raise NoEncontrado("No encontramos ese boleto.", "BOLETO_NO_ENCONTRADO")
    rifa = db.get(Rifa, boleto.rifa_id)
    assert rifa is not None
    lot = _loteria(db, rifa)
    p = perfil_rifador(db, rifa.rifador_id)
    rifador = p.nombre_titular if p else "el rifador"
    sorteo = _sorteo_confirmado(db, rifa.id)
    suyos = list(
        db.scalars(
            select(Boleto)
            .where(
                Boleto.rifa_id == rifa.id,
                Boleto.titular_id == usuario.id,
                Boleto.estado != EstadoBoleto.ANULADO,
            )
            .order_by(Boleto.numero)
        )
    )
    es_ganador = _es_ganador(boleto, sorteo)
    if boleto.estado == EstadoBoleto.ANULADO:
        clave, texto = "anulado", "Anulado"
    elif rifa.estado in ESTADOS_SORTEADA:
        clave, texto = ("ganador", "Ganador") if es_ganador else ("no_ganador", "No ganador")
    else:
        clave, texto = _estado_comprador(rifa, [boleto], sorteo)
    segundos, cuenta = _cuenta_regresiva(_fecha_del_sorteo(db, rifa), sorteo is not None)
    activo = clave in ("en_venta", "sorteo_pendiente")
    vendidos = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]
    emitidos = rifa.cantidad_boletos or 0
    cifras, regla = _regla(db, rifa)
    sorteo_texto = _sorteo_texto(db, rifa)
    loteria_nombre = lot.nombre if lot else "lotería"

    resultado_texto = None
    if sorteo is not None and sorteo.numero_ganador is not None:
        resultado_texto = (
            f"Ganaste con el {_f(boleto.numero, rifa)}."
            if es_ganador
            else f"Ganó el {_f(sorteo.numero_ganador, rifa)}."
        )

    # Línea de tiempo de cinco pasos (C10).
    en_venta = rifa.estado == EstadoRifa.EN_VENTA
    sorteada = rifa.estado in ESTADOS_SORTEADA
    entregado = rifa.estado in (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
    progreso = _progreso(rifa, vendidos)
    if en_venta:
        cierre = {
            "estado": "actual",
            "texto": f"Ventas abiertas hasta el {_fecha_hora(rifa.cierre_ventas_en)}.",
            "progreso": progreso,
        }
    elif vendidos >= emitidos:
        cierre = {"estado": "hecho", "texto": f"Se vendieron los {_miles(emitidos)} boletos.", "progreso": None}
    else:
        cierre = {
            "estado": "hecho",
            "texto": f"Se vendieron {_miles(vendidos)} de {_miles(emitidos)} boletos.",
            "progreso": None,
        }
    if sorteada and sorteo is not None:
        resultado_paso = {
            "estado": "hecho",
            "texto": f"{_texto_premio_mayor(sorteo)}. Ganó el {_f(sorteo.numero_ganador or 0, rifa)}.",
        }
    elif rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
        resultado_paso = {"estado": "actual", "texto": "El número ganador no se vendió: se sortea de nuevo."}
    else:
        resultado_paso = {
            "estado": "pendiente",
            "texto": "Lo publicamos aquí apenas llegue el número con su prueba."
            if azar.es_gna(rifa)
            else "Lo publicamos aquí cuando lo confirmemos en dos fuentes distintas.",
        }
    if entregado:
        entrega = {"estado": "hecho", "texto": "Entregado a la persona ganadora."}
    elif sorteada:
        entrega = {
            "estado": "actual",
            "texto": ("Reclama tus premios." if rifa.es_combo else "Reclama tu premio.")
            if es_ganador
            else "En coordinación.",
        }
    else:
        entrega = {"estado": "pendiente", "texto": f"La coordina {rifador} con la persona ganadora."}
    fechas = _fechas_linea(db, rifa, sorteo)
    linea = [
        {
            "clave": "compra",
            "titulo": "Compra",
            "texto": f"Compraste el {_f(boleto.numero, rifa)} el {_fecha(boleto.emitido_en)}.",
            "estado": "hecho",
            "fecha": _bog(boleto.emitido_en),
        },
        {"clave": "cierre_ventas", "titulo": "Cierre de ventas", **cierre, "fecha": fechas["cierre_ventas"]},
        {
            "clave": "sorteo",
            "titulo": "Sorteo",
            "texto": f"{sorteo_texto}." if sorteo_texto else "Por definir.",
            "estado": "hecho" if sorteada else ("pendiente" if en_venta else "actual"),
            "fecha": fechas["sorteo"],
        },
        {"clave": "resultado", "titulo": "Resultado", **resultado_paso, "fecha": fechas["resultado"]},
        {"clave": "entrega", "titulo": _titulo_entrega(rifa), **entrega, "fecha": fechas["entrega"]},
    ]

    rango = f"{_f(0, rifa)} a {_f(emitidos - 1, rifa)}" if emitidos else ""
    primera = (
        f"El ganador sale de las últimas cifras del premio mayor de la {loteria_nombre} "
        f"del {_fecha(rifa.fecha_sorteo)}."
    )
    partes = regla.get("partes") or []
    if azar.es_gna(rifa):
        primera = f"El ganador sale de un número aleatorio que se pide el {_fecha(rifa.fecha_sorteo)}. Nadie lo elige."
        segunda = (
            f"Esta rifa tiene {_miles(emitidos)} boletos ({rango}), así que cuentan las {cifras} últimas cifras. Si el "
            f"número termina en {_f(boleto.numero, rifa)[-cifras:]}, ganas."
        )
    elif len(partes) == 1 and partes[0].get("fuente") == "numero":
        final = _f(boleto.numero, rifa)[-cifras:]
        segunda = (
            f"Esta rifa tiene {_miles(emitidos)} boletos ({rango}), así que cuentan las {cifras} últimas "
            f"cifras. Si el premio mayor termina en {final}, ganas."
        )
    else:  # reglas compuestas (p. ej. serie + número en rifas de 100.000)
        segunda = (
            f"Esta rifa tiene {_miles(emitidos)} boletos ({rango}), así que cuentan "
            f"{catalogo.descripcion_regla(regla)}."
        )
    como = [primera, segunda]
    acciones = ["Verificar"]
    if clave == "ganador" and rifa.estado == EstadoRifa.SORTEADA:
        acciones.insert(0, "Reclamar mi premio")
    if clave in ("ganador", "no_ganador"):
        acciones.append("Ver resultado")

    return {
        "talon": _talon(db, boleto, rifa),
        "estado": {
            "clave": clave,
            "texto": texto,
            "cuenta_regresiva": cuenta if activo else None,
            "segundos_para_sorteo": segundos if activo else None,
            "sorteo_texto": f"Sorteo {sorteo_texto}" if sorteo_texto else None,
            "resultado_texto": resultado_texto,
        },
        "tus_numeros": [
            {
                "numero": b.numero,
                "texto": _f(b.numero, rifa),
                "estado": EstadoNumero.VENDIDO,
                "estado_texto": "Tuyo",
                "tuyo": True,
            }
            for b in suyos
        ],
        "datos_compra": [
            {"rotulo": "Titular", "valor": _titular_texto(usuario)},
            {"rotulo": "Comprado el", "valor": _fecha(boleto.emitido_en) or ""},
            {"rotulo": "Pagaste", "valor": formato_pesos(boleto.precio_pagado, rifa.moneda)},
        ],
        "titular_texto": _titular_texto(usuario),
        "como_se_elige": como,
        "cifras": cifras,
        "linea_tiempo": linea,
        "datos_rifa": [
            {"rotulo": "Rifador", "valor": rifador},
            {
                "rotulo": f"Los {len(premios.de_rifa(db, rifa.id))} premios" if rifa.es_combo else "Premio",
                "valor": formato_pesos(rifa.valor_premio or 0, rifa.moneda),
            },
            {"rotulo": "Boletos", "valor": _miles(emitidos)},
            {"rotulo": "Precio del boleto", "valor": formato_pesos(rifa.precio_boleto or 0, rifa.moneda)},
            {"rotulo": "Garantías", "valor": garantias.SELLO_VERIFICADA}
            if garantias.es_verificada(rifa)
            else {"rotulo": "Autorización", "valor": rifa.numero_autorizacion or "—"},
        ],
        "rifador_verificado": bool(p and p.verificado),
        "nivel_garantias": rifa.nivel_garantias,
        "sello": ciclo.sello_garantias(db, rifa),
        "acciones": acciones,
        "ayuda_verificar": "Cualquiera puede comprobar este boleto con el QR o el código, sin cuenta.",
        "comprado_en": _bog(boleto.emitido_en),
        "valor": boleto.precio_pagado,
        "rifador_id": _rifador_codigo(db, rifa.rifador_id),
    }


# ---- C15 · Verificador público ------------------------------------------------------------------


def _fechas_linea(db: Session, rifa: Rifa, sorteo: Sorteo | None) -> dict[str, datetime | None]:
    """Fecha ISO de cada paso de las líneas de tiempo (C10, C15). None si aún no hay fecha."""
    entregado = rifa.estado in (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
    return {
        "autorizada": _bog(rifa.autorizada_en),
        "en_venta": _bog(rifa.publicada_en),
        "cierre_ventas": _bog(rifa.ventas_cerradas_en or rifa.cierre_ventas_en),
        "sorteo": _bog(sorteo.fecha_sorteo if sorteo is not None else rifa.fecha_sorteo),
        "resultado": _bog(sorteo.confirmado_en) if sorteo is not None else None,
        "entrega": _fecha_estado(db, rifa.id, EstadoRifa.PREMIO_ENTREGADO) if entregado else None,
    }


def _historial_rifa(db: Session, rifa: Rifa, sorteo: Sorteo | None) -> list[dict[str, Any]]:
    vendidos = numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0]
    emitidos = rifa.cantidad_boletos or 0
    en_venta = rifa.estado == EstadoRifa.EN_VENTA
    sorteada = rifa.estado in ESTADOS_SORTEADA
    entregado = rifa.estado in (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
    if garantias.es_verificada(rifa):
        revision = garantias.ultima_revision(db, rifa.id)
        revisada_en = revision.revisada_en if revision else None
        primero = {
            "clave": "aprobada",
            "titulo": "Revisada y aprobada por Clover",
            "texto": " · ".join(t for t in (_fecha(revisada_en), "Rifador y premio verificados") if t),
            "estado": "hecho",
            "fecha": _bog(revisada_en),
        }
    else:
        primero = {
            "clave": "autorizada",
            "titulo": "Rifa autorizada",
            "texto": " · ".join(t for t in (_fecha(rifa.autorizada_en), rifa.numero_autorizacion) if t),
            "estado": "hecho",
            "fecha": _bog(rifa.autorizada_en),
        }
    if sorteada and sorteo is not None:
        resultado = {
            "estado": "hecho",
            "texto": f"{_texto_premio_mayor(sorteo)} · ganó el {_f(sorteo.numero_ganador or 0, rifa)}",
        }
    elif rifa.estado == EstadoRifa.GANADOR_NO_VENDIDO:
        resultado = {"estado": "actual", "texto": "El número ganador no se vendió: se sortea de nuevo"}
    else:
        resultado = {"estado": "pendiente", "texto": "Se publica aquí después del sorteo"}
    if entregado:
        entrega = {"estado": "hecho", "texto": "Entregado"}
    elif sorteada:
        entrega = {"estado": "actual", "texto": "En coordinación"}
    else:
        entrega = {"estado": "pendiente", "texto": "Pendiente"}
    fechas = _fechas_linea(db, rifa, sorteo)
    return [
        primero,
        {
            "clave": "en_venta",
            "titulo": "En venta",
            "texto": f"Desde el {_fecha(rifa.publicada_en)} · {_miles(vendidos)} de {_miles(emitidos)} vendidos",
            "estado": "hecho",  # salió a la venta: ese paso ya pasó, aunque siga vendiendo
            "en_curso": en_venta,
            "fecha": fechas["en_venta"],
        },
        {
            "clave": "cierre_ventas",
            "titulo": "Cierre de ventas",
            "texto": _fecha_hora(rifa.ventas_cerradas_en or rifa.cierre_ventas_en) or "",
            "estado": "pendiente" if en_venta else "hecho",
            "fecha": fechas["cierre_ventas"],
        },
        {
            "clave": "sorteo",
            "titulo": "Sorteo",
            "texto": _sorteo_texto(db, rifa) or "",
            "estado": "hecho" if sorteada else ("pendiente" if en_venta else "actual"),
            "fecha": fechas["sorteo"],
        },
        {"clave": "resultado", "titulo": "Resultado", **resultado, "fecha": fechas["resultado"]},
        {"clave": "entrega", "titulo": _titulo_entrega(rifa), **entrega, "fecha": fechas["entrega"]},
    ]


def _estado_rifa_publico(rifa: Rifa, sorteo: Sorteo | None) -> str:
    if rifa.estado == EstadoRifa.EN_VENTA:
        return "En venta"
    if rifa.estado in ESTADOS_SORTEO_PENDIENTE:
        return "Sorteo pendiente"
    if rifa.estado == EstadoRifa.SORTEADA:
        fecha = sorteo.fecha_sorteo if sorteo is not None else rifa.fecha_sorteo
        return f"Sorteada el {_fecha(fecha)}"
    return garantias.estado_visible(rifa)


def _datos_verificador(db: Session, rifa: Rifa, boleto: Boleto, sorteo: Sorteo | None) -> dict[str, Any]:
    """C15 · campos aditivos de la segunda ronda: la app arma la pantalla sin leer textos."""
    cifras, regla = _regla(db, rifa)
    gna = azar.es_gna(rifa)
    resultado = None
    if sorteo is not None and (sorteo.numero_premio_mayor is not None or gna):
        resultado = {
            "numero_premio_mayor": sorteo.numero_premio_mayor,
            "serie": sorteo.serie,
            "numero_ganador": sorteo.numero_ganador,
            "numero_ganador_texto": _f(sorteo.numero_ganador, rifa) if sorteo.numero_ganador is not None else None,
            "confirmado_en": _bog(sorteo.confirmado_en),
        }
    return {
        "codigo_corto": codigo_publico(boleto.codigo_verificacion),
        "rifa_codigo": rifa.codigo,
        "cantidad_boletos": rifa.cantidad_boletos,
        "vendidos": numeros.ventas(db, [rifa.id]).get(rifa.id, (0, 0))[0],
        "cierre_ventas_en": _bog(rifa.cierre_ventas_en),
        "fecha_sorteo": _bog(sorteo.fecha_sorteo if sorteo is not None else rifa.fecha_sorteo),
        "tipo_sorteo": rifa.tipo_sorteo,
        "loteria": _nombre_sorteo(db, rifa),
        "regla": f"las {cifras} últimas cifras del número aleatorio" if gna else catalogo.descripcion_regla(regla),
        "cifras": cifras,
        "ancho_numero": _ancho(rifa),
        "usa_serie": not gna and any(p.get("fuente") == "serie" for p in regla.get("partes", [])),
        "resultado_sorteo": resultado,
        "comprado_en": _bog(boleto.emitido_en),
        "rifador_id": _rifador_codigo(db, rifa.rifador_id),
    }


def verificar(db: Session, codigo: str) -> dict[str, Any]:
    codigo = (codigo or "").strip().upper()
    if not _RE_CODIGO.match(codigo):
        raise ErrorClover("CODIGO_INVALIDO", "Escribe el código completo: CLV-0000-XXXX.", 422)
    candidatos = [codigo]
    if not codigo.startswith(PREFIJO_ENSAYO) and not obtener_settings().es_produccion:
        candidatos.append(PREFIJO_ENSAYO + codigo)  # en ensayo se puede escribir sin el prefijo
    boleto = db.scalar(select(Boleto).where(Boleto.codigo_verificacion.in_(candidatos)).limit(1))
    rifa = db.get(Rifa, boleto.rifa_id) if boleto is not None else None
    if boleto is None or rifa is None or rifa.estado not in ESTADOS_VISIBLES:
        raise ErrorClover(
            "CODIGO_NO_ENCONTRADO",
            "No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o "
            "números. Si lo copiaste de un mensaje, compáralo con el talón del boleto.",
            404,
            detalles={
                "titulo": "No encontramos ese código",
                "aviso": "Si alguien te vendió un boleto por fuera de la app de Clover, no es válido.",
            },
        )
    sorteo = _sorteo_confirmado(db, rifa.id)
    p = perfil_rifador(db, rifa.rifador_id)
    ahora = reloj.ahora()
    anulado = boleto.estado == EstadoBoleto.ANULADO
    if anulado:
        estado_boleto, estado_texto = "anulado", "Anulado"
    elif rifa.estado in ESTADOS_SORTEADA:
        estado_boleto, estado_texto = (
            ("ganador", "Ganador") if _es_ganador(boleto, sorteo) else ("no_ganador", "No ganador")
        )
    else:
        estado_boleto, estado_texto = "vigente", "Participa en el sorteo"
    sello = ciclo.sello_garantias(db, rifa)
    salida: dict[str, Any] = {
        "resultado": "anulado" if anulado else "valido",
        "titulo": "Boleto anulado" if anulado else "Boleto válido",
        "codigo": codigo_publico(boleto.codigo_verificacion),
        "consultado_en": _bog(ahora),
        "consultado_texto": f"Consultado el {_fecha_hora(ahora)}",
        "rifa": rifa.nombre_premio,
        "es_combo": rifa.es_combo,
        "premios": premios.breves_de(db, rifa),
        "numero": boleto.numero,
        "numero_texto": _f(boleto.numero, rifa),
        "titular": None if anulado else boleto.titular_nombre_publico,
        "estado_boleto": estado_boleto,
        "estado_boleto_texto": estado_texto,
        "estado_rifa": rifa.estado,
        "estado_rifa_texto": _estado_rifa_publico(rifa, sorteo),
        "sorteo_texto": _sorteo_texto(db, rifa),
        "rifador": p.nombre_titular if p else None,
        "rifador_verificado": bool(p and p.verificado),
        "autorizacion": rifa.numero_autorizacion,
        "nivel_garantias": rifa.nivel_garantias,
        "sello": sello,
        "historial": _historial_rifa(db, rifa, sorteo),
        **_datos_verificador(db, rifa, boleto, sorteo),
    }
    if anulado:
        salida.update(
            {
                "anulado_en": _bog(boleto.anulado_en),
                "anulado_texto": _fecha(boleto.anulado_en),
                "motivo_anulacion": boleto.motivo_anulacion,
                "texto": "Este boleto ya no participa en el sorteo. Ese número no se vuelve a vender.",
            }
        )
    return salida
