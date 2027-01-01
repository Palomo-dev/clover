"""Los premios de una rifa: uno, o de 2 a 5 en un combo que gana entero una sola persona.

Aquí está lo que se lee y se calcula (sin commit ni permisos); lo que cambia algo está en `combos.py`:

    de_rifa(db, rifa_id) / lote(db, ids)          los premios en orden (el 1 es la portada)
    tipo_de(codigo_categoria)                     vivienda | vehiculo | articulo: de ahí salen los papeles
    papeles(tipo, combo, subidos)                 qué documentos pide cada premio
    chequear(ctx, premio)                         cada regla con su dato y si cumple (A4 «Revisión por premio»)
    faltantes(ctx, premio)                        lo que no deja enviar la rifa
    sincronizar(db, rifa)                         lleva la suma, el nombre y la portada a `rifas`
    gastos(...)                                   impuesto, escritura y traspasos: cuánto es y quién lo paga
    publicos(db, rifa)                            lo que ve quien compra (nunca la matrícula inmobiliaria)

Una rifa de un solo premio conserva los papeles de siempre (factura, serial y prueba de propiedad). Si es una vivienda
y el rifador sube alguno de los suyos (tradición, avalúo o paz y salvo), se revisa con esos tres.
"""

import re
import unicodedata
import uuid
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session, defer

from app.core import reloj
from app.core.dinero import en_su_moneda, formato_pb, formato_pesos, porcentaje
from app.core.errores import Conflicto
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.servicio import Parametros
from app.modulos.identidad.serial import Clase
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas import facturas, reglas
from app.modulos.rifas.modelos import (
    EstadoPremio,
    EstadoRifa,
    EvidenciaRifa,
    PremioRifa,
    QuienPagaGastos,
    Rifa,
    TipoEvidencia,
)

T = TipoEvidencia
FOTOS_MINIMO = 3
FOTOS_MAXIMO = 8
LARGO_CHASIS = 17
CLAVES_SERIAL = ("vin", "serial", "imei", "numero_serie")

VIVIENDA, VEHICULO, ARTICULO = "vivienda", "vehiculo", "articulo"
_VEHICULOS = {"motos": "moto", "carros": "carro"}
_SINGULAR = {**_VEHICULOS, "celulares": "celular"}
_VIVIENDAS = {"apartamento", "apartaestudio", "casa", "finca", "lote", "cabaña"}

NOMBRE_PAPEL = {
    T.FACTURA: "Factura de compra",
    T.SERIAL: "Serial",
    T.PROPIEDAD: "Prueba de propiedad",
    T.TRADICION: "Certificado de tradición",
    T.AVALUO: "Avalúo comercial",
    T.PAZ_Y_SALVO: "Paz y salvo",
}
DOCUMENTOS = tuple(NOMBRE_PAPEL)
DE_COMPRA = (T.FACTURA, T.SERIAL, T.PROPIEDAD)
DE_VIVIENDA = (T.TRADICION, T.AVALUO, T.PAZ_Y_SALVO)
# Con qué se compra un premio que no cumple: nunca se acepta el nombre de otra persona, una hipoteca ni un serial
# repetido.
ACEPTABLES = ("tradicion_vigente", "avaluo_vigente", "avaluador", "paz_y_salvo", "factura_valor", "factura_serial")
NOTA_IMPUESTO = "El porcentaje es una referencia. Confírmalo con tu contador."
INCLUYE = {"matricula": "matrícula", "soat": "SOAT", "impuesto_rodamiento": "impuesto de rodamiento"}
DATOS_PUBLICOS = ("area_m2", "habitaciones", "barrio", "ciudad", "color", "nuevo", "incluye")
_EN_DINERO = re.compile(r"\b(dinero|efectivo)\b", re.I)


# ---- Textos ----------------------------------------------------------------------------------------------------


def unir(partes: Iterable[str]) -> str:
    """«apartamento, carro y moto»; «moto e iPhone»."""
    lista = [p for p in partes if p]
    if len(lista) < 2:
        return "".join(lista)
    ultimo = lista[-1]
    y = "e" if re.match(r"(i|hi(?!e))", normalizar(ultimo)) else "y"
    return f"{', '.join(lista[:-1])} {y} {ultimo}"


def normalizar(texto: str) -> str:
    """Para comparar nombres y seriales: sin tildes, sin mayúsculas, solo letras y números."""
    return "".join(c for c in unicodedata.normalize("NFKD", texto).casefold() if c.isalnum())


def fecha_txt(d: date | datetime) -> str:
    if isinstance(d, datetime):
        d = d.astimezone(reloj.ZONA_NEGOCIO).date()
    return f"{d:%d/%m/%Y}"


def leer_fecha(valor: Any) -> date | None:
    """La fecha de un documento: «2026-11-20» o «20/11/2026»."""
    texto = str(valor or "").strip()
    for formato in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(texto[:10], formato).date()
        except ValueError:
            continue
    return None


def es_dinero(nombre: str | None) -> bool:
    return bool(nombre and _EN_DINERO.search(nombre))


# ---- Lecturas --------------------------------------------------------------------------------------------------


def de_rifa(db: Session, rifa_id: uuid.UUID) -> list[PremioRifa]:
    return list(db.scalars(select(PremioRifa).where(PremioRifa.rifa_id == rifa_id).order_by(PremioRifa.orden)))


def lote(db: Session, ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, list[PremioRifa]]:
    """Los premios de varias rifas en una consulta."""
    ids = list(ids)
    salida: dict[uuid.UUID, list[PremioRifa]] = {i: [] for i in ids}
    if ids:
        for p in db.scalars(select(PremioRifa).where(PremioRifa.rifa_id.in_(ids)).order_by(PremioRifa.orden)):
            salida[p.rifa_id].append(p)
    return salida


def de_combos(db: Session, rifas: Iterable[Rifa]) -> dict[uuid.UUID, list[PremioRifa]]:
    """Como `lote`, pero solo consulta las que son combo (las demás quedan con lista vacía)."""
    rifas = list(rifas)
    con = lote(db, [r.id for r in rifas if r.es_combo])
    return {r.id: con.get(r.id, []) for r in rifas}


def codigos_categoria(db: Session) -> dict[str, str]:
    """Nombre (en minúsculas) o código → código. La rifa guarda el nombre de la categoría."""
    filas = [(c.codigo, c.nombre) for c in catalogo.todas_las_categorias(db)]
    return {n.lower(): c for c, n in filas} | {c: c for c, _ in filas}


def tipo_de(codigo_categoria: str | None) -> str:
    if codigo_categoria == catalogo.CATEGORIA_VIVIENDA:
        return VIVIENDA
    return VEHICULO if codigo_categoria in _VEHICULOS else ARTICULO


def clase_de_serial(codigo_categoria: str | None) -> Clase:
    if codigo_categoria == "celulares":
        return "imei"
    return "vin" if codigo_categoria in _VEHICULOS else "serial"


def en_categorias(nombres: Iterable[str]) -> Any:
    """Condición SQL: la rifa tiene algún premio de esas categorías. Un combo sale en todas las que tenga."""
    return (
        select(PremioRifa.id)
        .where(PremioRifa.rifa_id == Rifa.id, func.lower(PremioRifa.categoria).in_([n.lower() for n in nombres]))
        .exists()
    )


# ---- Nombre, detalle y suma ------------------------------------------------------------------------------------


_COMBO = "combo"
_RELLENO = {_COMBO, "de", "del", "con", "para", "el", "la", "los", "las", "un", "una", "tu"}


def nombre_corto(premio: PremioRifa, codigo: str | None) -> str:
    """Una palabra para el nombre del combo: «apartamento», «carro», «nevera». De «Combo para el hogar», «hogar»."""
    palabras = [p for p in re.split(r"[\s,:]+", (premio.nombre or "").lower()) if p]
    if palabras and palabras[0] == _COMBO:
        palabras = [p for p in palabras if p not in _RELLENO]
    primera = palabras[0] if palabras else ""
    if codigo in _SINGULAR:
        return _SINGULAR[codigo]
    if codigo == catalogo.CATEGORIA_VIVIENDA:
        return primera if primera in _VIVIENDAS else "vivienda"
    return primera or "premio"


def nombre_del_combo(premios: list[PremioRifa], codigos: dict[str, str]) -> str:
    """«Combo: apartamento, carro y moto». Lo arma el sistema; quien rifa lo puede cambiar."""
    con_nombre = [p for p in premios if p.nombre]
    if not con_nombre:
        return "Combo"
    if len(con_nombre) == 1 and re.match(rf"{_COMBO}\b", con_nombre[0].nombre or "", re.IGNORECASE):
        return con_nombre[0].nombre or "Combo"  # una rifa que ya se llamaba «Combo para el hogar»
    texto = f"Combo: {unir(nombre_corto(p, codigos.get((p.categoria or '').lower())) for p in con_nombre)}"
    return texto if len(texto) <= 60 else f"Combo de {len(con_nombre)} premios"


def suma(premios: list[PremioRifa]) -> int:
    return sum(p.valor or 0 for p in premios)


def sincronizar(db: Session, rifa: Rifa) -> list[PremioRifa]:
    """Lleva a `rifas` lo que se muestra del combo entero: la suma, la categoría de la portada y el nombre. No hace
    commit. En una rifa de un solo premio lo hace el modelo, al revés: manda la rifa."""
    db.flush()
    premios = de_rifa(db, rifa.id)
    if rifa.es_combo and premios:
        rifa.valor_premio = suma(premios) or None
        rifa.categoria = premios[0].categoria
        if rifa.nombre_automatico:
            rifa.nombre_premio = nombre_del_combo(premios, codigos_categoria(db))
    return premios


def seguir_a_la_rifa(db: Session, rifa: Rifa, actor: Any | None = None) -> None:
    """Lo que le pasa a cada premio cuando la rifa cambia de estado (lo llama `ciclo.cambiar_estado`).

    - Vuelve a revisión: los devueltos quedan por revisar; los aprobados no se vuelven a revisar.
    - Se aprueba: todos quedan aprobados, cada uno con la fecha en que se revisó.
    - Se devuelve sin decir cuál premio (lo pide el operador, o la corrección es de toda la rifa): se abren los que
      falten
      por aprobar o, si no falta ninguno, todos."""
    if rifa.estado not in (EstadoRifa.EN_REVISION, EstadoRifa.APROBADA, EstadoRifa.DEVUELTA):
        return
    todos = de_rifa(db, rifa.id)
    if rifa.estado == EstadoRifa.EN_REVISION:
        for p in todos:
            if p.estado == EstadoPremio.DEVUELTO:
                p.estado = EstadoPremio.POR_REVISAR
                p.motivos, p.observacion = [], None
    elif rifa.estado == EstadoRifa.APROBADA:
        for p in todos:
            if p.estado != EstadoPremio.APROBADO or p.revisado_en is None:
                aprobar(p, actor)
    elif not any(p.estado == EstadoPremio.DEVUELTO for p in todos):
        for p in [x for x in todos if x.estado == EstadoPremio.POR_REVISAR] or todos:
            p.estado = EstadoPremio.DEVUELTO
            p.observacion = rifa.observaciones


def aprobar(premio: PremioRifa, actor: Any | None, comprobaciones: list[dict[str, Any]] | None = None) -> None:
    premio.estado = EstadoPremio.APROBADO
    premio.revisado_en = reloj.ahora()
    premio.revisado_por = getattr(actor, "id", None)
    premio.motivos, premio.observacion = [], None
    if comprobaciones is not None:
        premio.comprobaciones = comprobaciones


def detalle_corto(premio: PremioRifa, codigo: str | None) -> str | None:
    """La línea debajo del nombre: «48 m² · 2 habitaciones» o «Nuevo, con matrícula y SOAT»."""
    d = premio.datos or {}
    if tipo_de(codigo) == VIVIENDA:
        partes = []
        if d.get("area_m2"):
            partes.append(f"{d['area_m2']} m²")
        if d.get("habitaciones"):
            n = int(d["habitaciones"])
            partes.append(f"{n} {'habitación' if n == 1 else 'habitaciones'}")
        return " · ".join(partes) or None
    if not d:
        return None
    nuevo = "Nueva" if codigo == "motos" else "Nuevo"
    con = [INCLUYE[i] for i in ("matricula", "soat") if i in (d.get("incluye") or [])]
    if con:
        return f"{nuevo}, con {unir(con)}"
    return f"{nuevo}, {d['color']}" if d.get("color") else nuevo


def texto_suma(premios: list[PremioRifa], moneda: str | None = None) -> str:
    return f"{len(premios)} {'premio' if len(premios) == 1 else 'premios'} por {formato_pesos(suma(premios), moneda)}"


# ---- Papeles y reglas de cada premio ---------------------------------------------------------------------------


def papeles(tipo: str, combo: bool, subidos: Iterable[str]) -> tuple[TipoEvidencia, ...]:
    """Qué documentos pide un premio. `subidos`: los tipos que ya tiene (deciden en una vivienda sola)."""
    if tipo == VIVIENDA and (combo or set(subidos) & set(DE_VIVIENDA)):
        return DE_VIVIENDA
    return (T.FACTURA, T.SERIAL) if combo else DE_COMPRA


@dataclass(frozen=True)
class Contexto:
    """Lo que hace falta para revisar los premios de una rifa sin consultar uno por uno."""

    params: Parametros
    perfil: PerfilRifador | None
    codigos: dict[str, str]
    evidencias: list[EvidenciaRifa]
    combo: bool
    repetidos: dict[str, str] = field(default_factory=dict)  # serial normalizado → dónde más está
    moneda: str = "COP"

    def codigo(self, premio: PremioRifa) -> str | None:
        return self.codigos.get((premio.categoria or "").lower())

    def tipo(self, premio: PremioRifa) -> str:
        return tipo_de(self.codigo(premio))

    def papeles(self, premio: PremioRifa) -> tuple[TipoEvidencia, ...]:
        subidos = [e.tipo for e in self.evidencias if e.premio_id == premio.id]
        return papeles(self.tipo(premio), self.combo, subidos)

    def de(self, premio: PremioRifa, tipo: str) -> list[EvidenciaRifa]:
        return [e for e in self.evidencias if e.premio_id == premio.id and e.tipo == tipo]

    def papel(self, premio: PremioRifa, tipo: str) -> EvidenciaRifa | None:
        return next(iter(self.de(premio, tipo)), None)


def serial_de(ev: EvidenciaRifa | None) -> str:
    """El identificador que se escribió, normalizado. Vacío si es un marcador (todo el mismo carácter)."""
    datos = (ev.datos or {}) if ev is not None else {}
    crudo = next((str(datos[k]) for k in CLAVES_SERIAL if str(datos.get(k) or "").strip()), "")
    limpio = normalizar(crudo)
    return limpio if len(set(limpio)) > 1 else ""


def seriales_repetidos(
    db: Session, rifas: list[Rifa], evs: dict[uuid.UUID, list[EvidenciaRifa]]
) -> dict[uuid.UUID, dict[str, str]]:
    """Por rifa: sus seriales que ya están en otra que no se canceló ni se rechazó, o dos veces en ella misma."""
    propios: dict[uuid.UUID, list[str]] = {
        r.id: [serial_de(e) for e in evs[r.id] if e.tipo == T.SERIAL and serial_de(e)] for r in rifas
    }
    salida = {r.id: {s: r.codigo for s in propios[r.id] if propios[r.id].count(s) > 1} for r in rifas}
    todos = {s for lista in propios.values() for s in lista}
    if not todos:
        return salida
    columnas = [
        func.lower(func.regexp_replace(EvidenciaRifa.datos[k].astext, "[^A-Za-z0-9]", "", "g")) for k in CLAVES_SERIAL
    ]
    filas = db.execute(
        select(EvidenciaRifa, Rifa.id, Rifa.codigo)
        .join(Rifa, Rifa.id == EvidenciaRifa.rifa_id)
        .where(
            EvidenciaRifa.tipo == T.SERIAL,
            Rifa.estado.not_in((EstadoRifa.BORRADOR, EstadoRifa.CANCELADA, EstadoRifa.RECHAZADA)),
            or_(*(c.in_(list(todos)) for c in columnas)),
        )
    ).all()
    for r in rifas:
        for e, rifa_id, codigo in filas:
            if rifa_id != r.id and serial_de(e) in propios[r.id]:
                salida[r.id].setdefault(serial_de(e), codigo)
    return salida


def apartar_seriales(db: Session, evs: list[EvidenciaRifa]) -> None:
    """Dos rifas con el mismo serial enviadas a la vez pasan de una en una: la segunda ya ve la primera."""
    for serial in sorted({serial_de(e) for e in evs if e.tipo == T.SERIAL and serial_de(e)}):
        db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:s, 0))"), {"s": f"serial:{serial}"})


def contexto(
    db: Session, rifa: Rifa, params: Parametros, perfil: PerfilRifador | None, evs: list[EvidenciaRifa]
) -> Contexto:
    repetidos = seriales_repetidos(db, [rifa], {rifa.id: evs})[rifa.id]
    return Contexto(params, perfil, codigos_categoria(db), evs, rifa.es_combo, repetidos, rifa.moneda)


def _chequeo(
    clave: str,
    papel: str | None,
    regla: str,
    dato: str,
    cumple: bool,
    falta: tuple[str, str] | None = None,
    por_confirmar: bool = False,
) -> dict[str, Any]:
    """`falta`: (código, mensaje) si no cumplirla impide enviar. Sin él, la rifa llega a revisión y decide una
    persona. `por_confirmar`: nada dice que no cumpla, pero el papel no se alcanzó a leer: lo mira una persona."""
    return {
        "clave": clave,
        "papel": papel,
        "regla": regla,
        "dato": dato,
        "cumple": cumple,
        "aceptada": False,
        "aceptable": clave in ACEPTABLES and not cumple,
        "falta": falta if not cumple else None,
        "por_confirmar": por_confirmar,
    }


def _a_nombre(ev: EvidenciaRifa, perfil: PerfilRifador | None) -> tuple[str, bool]:
    a_nombre = str((ev.datos or {}).get("a_nombre_de") or "").strip()
    titular = perfil.nombre_titular if perfil else ""
    if not a_nombre:
        return titular or "—", True
    return a_nombre, not titular or normalizar(a_nombre) == normalizar(titular)


def factura_a_nombre(ev: EvidenciaRifa, perfil: PerfilRifador | None) -> tuple[str, bool, bool]:
    """(qué dice, cumple, por confirmar). Solo «está a nombre de» si se leyó en la factura."""
    leido = facturas.estados(ev).get("comprador")
    if leido is not None and leido["estado"] == "no_coincide":
        return f"Dice que la compró {leido['dice']}", False, False
    nombre, propia = _a_nombre(ev, perfil)
    if not propia:
        return f"Factura a nombre de {nombre}", False, False
    if leido is not None and leido["estado"] == "coincide":
        return f"Factura a nombre de {perfil.nombre_titular if perfil else nombre}", True, False
    return "Sin leer: confirma a nombre de quién está", True, True


def _dia_subida(ev: EvidenciaRifa) -> date:
    return (ev.creada_en or reloj.ahora()).astimezone(reloj.ZONA_NEGOCIO).date()


def _meses_antes(d: date, meses: int) -> date:
    total = d.year * 12 + d.month - 1 - meses
    anio, mes = divmod(total, 12)
    for dia in (d.day, 30, 29, 28):
        try:
            return date(anio, mes + 1, dia)
        except ValueError:
            continue
    raise ValueError("fecha inválida")  # pragma: no cover


@en_su_moneda
def _chequeo_vivienda(ctx: Contexto, p: PremioRifa) -> list[dict[str, Any]]:
    filas = []
    titular = ctx.perfil.nombre_titular if ctx.perfil else "el rifador"
    ev = ctx.papel(p, T.TRADICION)
    dias = ctx.params.vigencia_tradicion_dias
    if ev is None:
        falta = ("FALTA_TRADICION", "Sube el certificado de tradición.")
        filas.append(_chequeo("tradicion", T.TRADICION, "Certificado de tradición", "No está", False, falta))
    else:
        d = ev.datos or {}
        fecha = leer_fecha(d.get("fecha"))
        nombre, propio = _a_nombre(ev, ctx.perfil)
        filas.append(
            _chequeo(
                "tradicion_titular",
                T.TRADICION,
                "Está a nombre del rifador",
                f"Certificado de tradición a nombre de {nombre}",
                propio,
                ("TRADICION_A_NOMBRE_DE_OTRO", f"El inmueble debe estar a nombre de {titular}."),
            )
        )
        filas.append(
            _chequeo(
                "tradicion_vigente",
                T.TRADICION,
                f"Certificado de tradición de los últimos {dias} días",
                f"Es del {fecha_txt(fecha)}" if fecha else "Sin fecha",
                fecha is not None and _dia_subida(ev) - fecha <= timedelta(days=dias),
            )
        )
        limpia = d.get("sin_limitaciones") is not False
        declara = "El rifador declara que no tiene" if d.get("sin_limitaciones") else "Míralo en el certificado"
        filas.append(
            _chequeo(
                "tradicion_limpia",
                T.TRADICION,
                "Sin hipoteca, embargo ni otra limitación",
                declara if limpia else "Tiene una limitación",
                limpia,
                ("INMUEBLE_CON_LIMITACIONES", "Un inmueble con hipoteca, embargo u otra limitación no se puede rifar."),
            )
        )
    ev = ctx.papel(p, T.AVALUO)
    meses = ctx.params.vigencia_avaluo_meses
    if ev is None:
        falta = ("FALTA_AVALUO", "Sube el avalúo comercial.")
        filas.append(_chequeo("avaluo", T.AVALUO, "Avalúo comercial", "No está", False, falta))
    else:
        d = ev.datos or {}
        fecha = leer_fecha(d.get("fecha"))
        valor = d.get("valor")
        antiguo = meses == 12
        filas.append(
            _chequeo(
                "avaluo_vigente",
                T.AVALUO,
                "Avalúo comercial del último año" if antiguo else f"Avalúo de los últimos {meses} meses",
                f"Es del {fecha_txt(fecha)}" if fecha else "Sin fecha",
                fecha is not None and fecha >= _meses_antes(_dia_subida(ev), meses),
            )
        )
        filas.append(
            _chequeo(
                "avaluo_valor",
                T.AVALUO,
                "El valor declarado es el del avalúo",
                f"Dice {formato_pesos(valor)}" if isinstance(valor, int) else "Sin valor",
                isinstance(valor, int) and valor == p.valor,
                (
                    "AVALUO_NO_COINCIDE",
                    f"El avalúo dice {formato_pesos(valor)} y escribiste {formato_pesos(p.valor or 0)}. "
                    "Deben ser iguales."
                    if isinstance(valor, int)
                    else "Escribe el valor que dice el avalúo.",
                ),
            )
        )
        registro = str(d.get("registro_avaluador") or "").strip()
        filas.append(
            _chequeo(
                "avaluador",
                T.AVALUO,
                "El avaluador está inscrito",
                f"Registro {registro}" if registro else "Sin número de registro",
                bool(registro),
            )
        )
    evs = ctx.de(p, T.PAZ_Y_SALVO)
    if not evs:
        falta = ("FALTA_PAZ_Y_SALVO", "Falta el paz y salvo de administración y del impuesto predial.")
        filas.append(_chequeo("paz_y_salvo", T.PAZ_Y_SALVO, "Paz y salvo", "No está", False, falta))
    else:
        cubre = {c for e in evs for c in (e.datos or {}).get("cubre") or ["administracion", "predial"]}
        exige = {"predial"} if (p.datos or {}).get("sin_administracion") else {"administracion", "predial"}
        vence = [f for f in (leer_fecha((e.datos or {}).get("vigente_hasta")) for e in evs) if f]
        vigente = all(f >= _dia_subida(e) for e in evs if (f := leer_fecha((e.datos or {}).get("vigente_hasta"))))
        no_esta = {"administracion": "administración", "predial": "predial"}
        faltan = unir(no_esta[c] for c in sorted(exige - cubre))
        filas.append(
            _chequeo(
                "paz_y_salvo",
                T.PAZ_Y_SALVO,
                "Paz y salvo de administración y predial" if len(exige) == 2 else "Paz y salvo del predial",
                f"Falta el de {faltan}" if faltan else (f"Hasta el {fecha_txt(min(vence))}" if vence else "Están"),
                not faltan and vigente,
            )
        )
    return filas


def _chequeo_leido(ev: EvidenciaRifa) -> list[dict[str, Any]]:
    """El premio y el serial, solo si la factura se leyó."""
    filas, leidos = [], facturas.estados(ev)
    if producto := leidos.get("producto"):
        sin_ver = producto["estado"] != "coincide"
        dato = "No vimos el nombre del premio: compáralo" if sin_ver else "Es el mismo premio"
        filas.append(_chequeo("factura_producto", T.FACTURA, "El premio sale en la factura", dato, True, None, sin_ver))
    if serial := leidos.get("serial"):
        dato = {"coincide": "Es el mismo", "sin_leer": "No se lee bien: compáralo"}.get(serial["estado"], "Es otro")
        filas.append(
            _chequeo(
                "factura_serial",
                T.FACTURA,
                "El serial es el de la factura",
                dato,
                serial["estado"] != "no_coincide",
                None,
                serial["estado"] == "sin_leer",
            )
        )
    return filas


@en_su_moneda
def _chequeo_comprado(ctx: Contexto, p: PremioRifa) -> list[dict[str, Any]]:
    filas = []
    vehiculo = ctx.tipo(p) == VEHICULO
    titular = ctx.perfil.nombre_titular if ctx.perfil else "el rifador"
    ev = ctx.papel(p, T.FACTURA)
    if ev is None:
        falta = ("FALTA_FACTURA", "Sube la factura de compra.")
        filas.append(_chequeo("factura", T.FACTURA, "Factura a nombre del rifador", "Sin factura", False, falta))
    else:
        dato, propia, por_confirmar = factura_a_nombre(ev, ctx.perfil)
        filas.append(
            _chequeo(
                "factura",
                T.FACTURA,
                "Factura a nombre del rifador",
                dato,
                propia,
                ("FACTURA_A_NOMBRE_DE_OTRO", facturas.de_otro(titular)),
                por_confirmar,
            )
        )
        filas += _chequeo_leido(ev)
        valor = (ev.lectura or {}).get("total") or (ev.datos or {}).get("valor")
        if isinstance(valor, int):
            filas.append(
                _chequeo(
                    "factura_valor",
                    T.FACTURA,
                    "El valor declarado es el de la factura",
                    f"Dice {formato_pesos(valor)}",
                    valor == p.valor,
                )
            )
    ev = ctx.papel(p, T.SERIAL)
    regla = "Número de chasis con su foto" if vehiculo else "Serial con su foto"
    if ev is None:
        mensaje = "Escribe el número de chasis y sube su foto." if vehiculo else "Escribe el serial y sube su foto."
        falta = ("FALTA_SERIAL", mensaje)
        filas.append(_chequeo("serial", T.SERIAL, regla, "No está", False, falta))
    else:
        datos = ev.datos or {}
        escrito = next((str(datos[k]) for k in CLAVES_SERIAL if str(datos.get(k) or "").strip()), "")
        filas.append(_chequeo("serial", T.SERIAL, regla, escrito or "Sin número", bool(escrito)))
        otra = ctx.repetidos.get(serial_de(ev))
        filas.append(
            _chequeo(
                "serial_unico",
                T.SERIAL,
                "El serial no está en otra rifa",
                f"También está en {otra}" if otra else "No sale en otra rifa",
                otra is None,
                ("SERIAL_REPETIDO", "Ese serial ya está en otro premio. Revisa el número."),
            )
        )
    if T.PROPIEDAD in ctx.papeles(p):
        hay = ctx.papel(p, T.PROPIEDAD) is not None
        falta = ("FALTA_PROPIEDAD", "Sube la prueba de propiedad.")
        filas.append(
            _chequeo(
                "propiedad",
                T.PROPIEDAD,
                "Prueba de propiedad del rifador",
                "Está" if hay else "No está",
                hay,
                falta,
            )
        )
    return filas


def chequear(ctx: Contexto, premio: PremioRifa) -> list[dict[str, Any]]:
    """Cada regla de este premio, con el dato que la prueba. Una aceptada con doble aprobación cuenta como cumplida
    mientras el papel sea el mismo que se aceptó."""
    filas = _chequeo_vivienda(ctx, premio) if T.TRADICION in ctx.papeles(premio) else _chequeo_comprado(ctx, premio)
    n = len(ctx.de(premio, T.FOTO))
    filas.append(
        _chequeo(
            "fotos",
            T.FOTO,
            f"Al menos {FOTOS_MINIMO} fotos",
            f"{n} {'foto' if n == 1 else 'fotos'}",
            n >= FOTOS_MINIMO,
            ("FALTAN_FOTOS", f"Agrega al menos {FOTOS_MINIMO} fotos. Llevas {n}."),
        )
    )
    for fila in filas:
        if not fila["cumple"] and any(
            a["regla"] == fila["clave"] and a["evidencias"] == ids_de_papel(ctx, premio, fila["papel"])
            for a in premio.aceptaciones or []
        ):
            fila.update(cumple=True, aceptada=True, aceptable=False, falta=None)
    return filas


def ids_de_papel(ctx: Contexto, premio: PremioRifa, papel: str) -> list[str]:
    return sorted(str(e.id) for e in ctx.de(premio, papel))


@dataclass(frozen=True)
class Falta:
    paso: str
    campo: str
    codigo: str
    mensaje: str


def ya_aprobado(premio: PremioRifa) -> Conflicto:
    return Conflicto(
        "PREMIO_YA_APROBADO",
        "Este premio ya se aprobó y no se vuelve a revisar. Corrige solo el que te devolvimos.",
        detalles={"premio_id": str(premio.id)},
    )


def faltantes(ctx: Contexto, premio: PremioRifa, solo_papeles: bool = False) -> list[Falta]:
    """Lo que no deja enviar la rifa por este premio. Un papel vencido no está aquí: lo decide quien revisa."""
    salida: list[Falta] = []
    if solo_papeles:
        return [
            Falta("evidencias", c["papel"], *c["falta"])
            for c in chequear(ctx, premio)
            if c["falta"] and c["papel"] != T.FOTO
        ]
    if not premio.nombre:
        salida.append(Falta("premio", "nombre", "FALTA_NOMBRE_PREMIO", "Escribe el nombre del premio."))
    if not premio.categoria:
        salida.append(Falta("premio", "categoria", "FALTA_CATEGORIA", "Elige una categoría."))
    if premio.valor is None:
        salida.append(Falta("premio", "valor", "FALTA_VALOR_PREMIO", "Escribe el valor del premio."))
    d = premio.datos or {}
    if ctx.combo and ctx.tipo(premio) == VIVIENDA:
        for campo, mensaje in (
            ("area_m2", "Escribe el área en metros cuadrados."),
            ("barrio", "Escribe el barrio."),
            ("ciudad", "Escribe la ciudad."),
            ("matricula_inmobiliaria", "Escribe la matrícula inmobiliaria."),
        ):
            if not d.get(campo):
                salida.append(Falta("premio", campo, "FALTA_DATO_VIVIENDA", mensaje))
        if not d.get("sin_deudas"):
            mensaje = "Confirma que no tiene hipoteca, embargos ni deudas de administración."
            salida.append(Falta("premio", "sin_deudas", "FALTA_DECLARAR_SIN_DEUDAS", mensaje))
    for fila in chequear(ctx, premio):
        if fila["falta"]:
            codigo, mensaje = fila["falta"]
            paso = "premio" if fila["papel"] == T.FOTO else "evidencias"
            salida.append(Falta(paso, "fotos" if paso == "premio" else fila["papel"], codigo, mensaje))
    return salida


def papeles_listos(ctx: Contexto, premio: PremioRifa) -> tuple[int, int]:
    """«2 de 3»: cuántos de los documentos que pide ya están."""
    pide = ctx.papeles(premio)
    return sum(1 for t in pide if ctx.papel(premio, t) is not None), len(pide)


# ---- Gastos e impuesto -----------------------------------------------------------------------------------------


def gastos(
    params: Parametros,
    premios: list[PremioRifa],
    codigos: dict[str, str],
    quien: str | None,
    moneda: str | None = None,
) -> dict[str, Any]:
    """Impuesto, escritura y traspasos: cuánto es lo que se puede calcular y quién lo paga."""
    por_tipo: dict[str, list[str]] = {VIVIENDA: [], VEHICULO: [], ARTICULO: []}
    for p in premios:
        codigo = codigos.get((p.categoria or "").lower())
        por_tipo[tipo_de(codigo)].append(nombre_corto(p, codigo))
    total = suma(premios)
    impuesto = porcentaje(total, params.impuesto_premio_pb)
    filas: list[dict[str, Any]] = [
        {
            "clave": "impuesto",
            "titulo": "Impuesto por el premio",
            "detalle": f"{formato_pb(params.impuesto_premio_pb)} de {formato_pesos(total, moneda)}",
            "monto": impuesto,
        }
    ]
    conceptos = ["impuesto del premio"]
    if por_tipo[VEHICULO]:
        de = f"Del premio: {unir(por_tipo[VEHICULO])}"
        filas.append({"clave": "traspasos", "titulo": "Traspasos y matrículas", "detalle": de, "monto": None})
        conceptos.insert(0, "traspasos")
    if por_tipo[VIVIENDA]:
        de = f"Del premio: {unir(por_tipo[VIVIENDA])}"
        filas.insert(1, {"clave": "escritura", "titulo": "Escritura y registro", "detalle": de, "monto": None})
        conceptos = ["escritura", "registro", *conceptos]
    texto = None
    if quien == QuienPagaGastos.RIFADOR:
        texto = f"Los paga el rifador: {unir(conceptos)}."
    elif quien == QuienPagaGastos.GANADOR:
        texto = f"Los paga quien gane: {unir(conceptos)}. Son unos {formato_pesos(impuesto, moneda)} solo de impuesto."
    return {
        "quien_paga": quien,
        "impuesto_pb": params.impuesto_premio_pb,
        "impuesto": impuesto,
        "filas": filas,
        "texto": texto,
        "nota": NOTA_IMPUESTO,
    }


@en_su_moneda
def arreglos(params: Parametros, rifa: Rifa, maximo_premios: bool) -> list[dict[str, Any]]:
    """Cómo hacer que la rifa cumpla el mínimo en premios: bajar el precio, sumar un premio o vender menos boletos."""
    if not (rifa.cantidad_boletos and rifa.precio_boleto and rifa.valor_premio):
        return []
    r = reglas.regla_40(params, rifa.cantidad_boletos, rifa.precio_boleto, rifa.valor_premio)
    if r.cumple:
        return []
    falta = r.premio_minimo - r.valor_premio
    salida = []
    if r.precio_maximo > 0:
        salida.append(
            {
                "clave": "bajar_precio",
                "texto": f"Baja el boleto a {formato_pesos(r.precio_maximo)} o menos.",
                "valor": r.precio_maximo,
            }
        )
    if not maximo_premios:
        salida.append(
            {
                "clave": "agregar_premio",
                "texto": f"Agrega un premio de {formato_pesos(falta)} o más.",
                "valor": falta,
            }
        )
    menores = [
        c
        for c in sorted(params.tamanos_rifa, reverse=True)
        if c < rifa.cantidad_boletos and reglas.regla_40(params, c, rifa.precio_boleto, rifa.valor_premio).cumple
    ]
    if menores:
        cuantos = f"{menores[0]:,}".replace(",", ".")
        salida.append({"clave": "menos_boletos", "texto": f"Vende {cuantos} boletos.", "valor": menores[0]})
    return salida


# ---- Lo que ve quien compra ------------------------------------------------------------------------------------


def fotos_de(evs: list[EvidenciaRifa], premio_id: uuid.UUID) -> list[str]:
    fotos = [e for e in evs if e.premio_id == premio_id and e.tipo == T.FOTO]
    return [e.archivo_ref for e in sorted(fotos, key=lambda e: e.orden)]


def fotos_en_orden(premios: list[PremioRifa], evs: list[EvidenciaRifa]) -> list[str]:
    """Todas las fotos de la rifa: primero las de la portada."""
    return [ref for p in premios for ref in fotos_de(evs, p.id)]


def fotos_que_existen(db: Session, referencias: list[str]) -> set[str]:
    """Las que son un archivo que se puede abrir. A quien compra solo se le anuncian esas."""
    if not referencias:
        return set()
    return set(
        db.scalars(
            select(Archivo.referencia).where(
                Archivo.referencia.in_(referencias),
                Archivo.proposito == PropositoArchivo.FOTO_PREMIO,
                Archivo.eliminado_en.is_(None),
                Archivo.sensible.is_(False),
            )
        )
    )


def fotos_publicas(db: Session, premios: list[PremioRifa], evs: list[EvidenciaRifa]) -> dict[uuid.UUID, list[str]]:
    """{premio: sus fotos que existen}, en el orden en que se muestran."""
    existen = fotos_que_existen(db, fotos_en_orden(premios, evs))
    return {p.id: [ref for ref in fotos_de(evs, p.id) if ref in existen] for p in premios}


def portadas_de_combos(
    db: Session, rifas: Iterable[Rifa], de_combo: dict[uuid.UUID, list[PremioRifa]]
) -> dict[uuid.UUID, str]:
    """{premio: ruta de su primera foto} en los combos que ya son públicos. Una sola consulta para toda la lista."""
    from app.modulos.rifas.catalogo_publico import ESTADOS_PUBLICOS

    codigos = {r.id: r.codigo for r in rifas if de_combo.get(r.id) and r.estado in ESTADOS_PUBLICOS}
    if not codigos:
        return {}
    evs = list(
        db.scalars(
            select(EvidenciaRifa)
            .where(EvidenciaRifa.rifa_id.in_(codigos), EvidenciaRifa.tipo == T.FOTO)
            .options(defer(EvidenciaRifa.datos), defer(EvidenciaRifa.lectura))
        )
    )
    lista = [p for rifa_id in codigos for p in de_combo[rifa_id]]
    fotos = fotos_publicas(db, lista, evs)
    return {p.id: f"/rifas/{codigos[p.rifa_id]}/premios/{p.orden}/fotos/1" for p in lista if fotos[p.id]}


def breves(
    premios: list[PremioRifa],
    codigos: dict[str, str],
    moneda: str | None = None,
    portadas: dict[uuid.UUID, str] | None = None,
) -> list[dict[str, Any]]:
    """La lista corta del boleto, el pago, las tarjetas y el resultado. `portadas`: las de `portadas_de_combos`."""
    salida = []
    for p in premios:
        codigo = codigos.get((p.categoria or "").lower())
        salida.append(
            {
                "id": str(p.id),
                "orden": p.orden,
                "nombre": p.nombre,
                "detalle": detalle_corto(p, codigo),
                "categoria": p.categoria,
                "categoria_codigo": codigo,
                "valor": p.valor,
                "valor_texto": formato_pesos(p.valor, moneda) if p.valor else None,
                "portada_url": (portadas or {}).get(p.id),
            }
        )
    return salida


def breves_de(db: Session, rifa: Rifa) -> list[dict[str, Any]]:
    """Los premios de un combo; vacía si la rifa tiene uno solo (sus datos ya están en la rifa)."""
    if not rifa.es_combo:
        return []
    lista = de_rifa(db, rifa.id)
    return breves(lista, codigos_categoria(db), rifa.moneda, portadas_de_combos(db, [rifa], {rifa.id: lista}))


_PAPELES_PUBLICOS = {
    VIVIENDA: ["Certificado de tradición", "Avalúo comercial", "Paz y salvo"],
    VEHICULO: ["Factura", "Número de chasis"],
    ARTICULO: ["Factura", "Serial"],
}


def publicos(db: Session, rifa: Rifa, premios: list[PremioRifa], evs: list[EvidenciaRifa]) -> list[dict[str, Any]]:
    """Cada premio con sus fotos, sus papeles revisados y su plazo de entrega."""
    codigos = codigos_categoria(db)
    fotos_de_cada = fotos_publicas(db, premios, evs)
    salida = []
    for breve, p in zip(breves(premios, codigos, rifa.moneda), premios, strict=True):
        tipo = tipo_de(breve["categoria_codigo"])
        dias = catalogo.dias_de_entrega(db, p.categoria)
        revisado = p.estado == EstadoPremio.APROBADO
        fotos = fotos_de_cada[p.id]
        urls = [f"/rifas/{rifa.codigo}/premios/{p.orden}/fotos/{n}" for n in range(1, len(fotos) + 1)]
        salida.append(
            {
                **breve,
                "tipo": tipo,
                "descripcion": p.descripcion,
                "datos": {k: v for k, v in (p.datos or {}).items() if k in DATOS_PUBLICOS and v is not None},
                "fotos": fotos,
                "portada": fotos[0] if fotos else None,
                "fotos_url": urls,
                "portada_url": urls[0] if urls else None,
                "revisado": revisado,
                "papeles_revisados": _PAPELES_PUBLICOS[tipo] if revisado else [],
                "entrega_dias": dias,
                "entrega_texto": f"{dias} días, porque hay que hacer escritura y registro"
                if tipo == VIVIENDA
                else f"{dias} días",
            }
        )
    return salida


def texto_entrega(db: Session, premios: list[PremioRifa]) -> str:
    """«Carro y moto, en 30 días. Apartamento, en 90 días: hay que hacer escritura y registro.»"""
    codigos = codigos_categoria(db)
    por_dias: dict[int, list[str]] = {}
    con_vivienda: set[int] = set()
    for p in premios:
        codigo = codigos.get((p.categoria or "").lower())
        dias = catalogo.dias_de_entrega(db, p.categoria)
        por_dias.setdefault(dias, []).append(nombre_corto(p, codigo))
        if tipo_de(codigo) == VIVIENDA:
            con_vivienda.add(dias)
    frases = []
    for dias, nombres in sorted(por_dias.items()):
        cola = ": hay que hacer escritura y registro" if dias in con_vivienda and len(por_dias) > 1 else ""
        junto = unir(nombres)
        frases.append(f"{junto[0].upper()}{junto[1:]}, en {dias} días{cola}.")
    return " ".join(frases)
