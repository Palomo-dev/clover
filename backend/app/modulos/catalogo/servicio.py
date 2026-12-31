"""Contrato público del catálogo.

parametros(db) -> Parametros                       # valores vigentes, tipados
parametro(db, clave, defecto?) -> Any               # un parámetro por clave (los de los módulos de extensión)
listar_parametros(db) -> list[Parametro]           # con fuente y referencia (GET /parametros)
loteria(db, codigo) -> Loteria                      # NoEncontrado si no existe o no está habilitada
fechas_validas(db, codigo, desde, hasta) -> list[FechaSorteo]
validar_fecha_sorteo(db, codigo, fecha_hora) -> FechaSorteo   # ErrorClover si no es válida
cifras_para(params, cantidad_boletos) -> int
tamanos(db) -> list[TamanoRifa]                       # catálogo configurable de tamaños
tamano_para_crear(db, cantidad) -> TamanoRifa         # valida que el tamaño se pueda usar en este entorno
regla_para(params, cantidad) -> dict                  # regla de sorteo de ese tamaño
numero_ganador(regla, numero_premio_mayor, serie) -> int
formato_numero(params, cantidad, n) -> str            # «0427», «0027», «05427»
festivos(db, desde, hasta) -> set[date]              # calculados (cualquier año) y los de la tabla
cierre_de_ventas(db, params, dia_sorteo) -> datetime  # día hábil anterior al sorteo, a la hora del parámetro
cargar_reloj(db) / fijar_reloj(db, delta, actor)    # reloj de ensayo
"""

from copy import deepcopy
from dataclasses import MISSING, dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Numeric, Text, cast, func, select
from sqlalchemy.orm import Session

from app.core import recuerdo, reloj
from app.core.config import obtener_settings
from app.core.errores import ErrorClover, NoEncontrado
from app.core.idiomas import nombre_en_espanol
from app.core.memoria import Memoria
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import festivos as calendario
from app.modulos.catalogo.modelos import (
    CategoriaPremio,
    Festivo,
    Loteria,
    Parametro,
    ReglaFestivo,
    RelojEnsayo,
    TamanoRifa,
)


@dataclass(frozen=True)
class Parametros:
    derechos_explotacion_pb: int
    premio_minimo_pb: int
    max_rifas_mes: int
    dias_minimos_sorteo: int
    poliza_meses_despues_sorteo: int
    comision_plataforma_pb: int
    comision_se_ajusta_a_lo_vendido: bool
    derechos_se_ajustan_a_lo_vendido: bool
    poliza_prima_pb: int
    pasarela_pb: int
    simulador_escenario_parcial_pb: int
    regla_ganador_no_vendido: str
    reserva_minutos: int
    max_numeros_por_compra: int
    edad_minima: int
    devolver_si_no_se_autoriza: bool
    categorias_premio: list[str]
    medios_pago: list[str]
    ancho_minimo_numero: int = 4
    umbral_doble_aprobacion: int = 20_000_000
    plazo_entrega_dias: int = 30
    plazo_entrega_vivienda_dias: int = 90
    plazo_reclamo_premio_dias: int = 365
    cierre_ventas_regla: str = "dia_habil_anterior"
    cierre_ventas_hora: str = "23:00"
    # Compra mínima optativo de cada rifa: hasta dónde puede obligar (en pesos y en boletos).
    compra_minima_tope_pesos: int = 100_000
    compra_minima_tope_boletos: int = 100
    # Combos: varios premios en una rifa (todos para la misma persona).
    combo_minimo_premios: int = 2
    combo_maximo_premios: int = 5
    combo_tope_sin_poliza: int = 50_000_000
    vigencia_tradicion_dias: int = 30
    vigencia_avaluo_meses: int = 12
    impuesto_premio_pb: int = 2000
    prorroga_vivienda_dias: int = 15
    verificacion_dias_habiles: int = 2
    verificacion_videollamada_dias_habiles: int = 3
    verificacion_hora_limite: str = "18:00"
    # Nivel «Verificada por Clover» (ver catalogo/niveles.py): reglas propias y comisión descontada al liquidar.
    verificada_max_rifas_mes: int = 2
    verificada_dias_minimos_sorteo: int = 30
    # Que nadie aparte una rifa entera sin pagar (boletos/apartados.py).
    apartados_max_persona: int = 100
    apartados_max_sin_sesion: int = 20
    apartados_max_direccion_pb: int = 1000
    compras_por_minuto_cuenta: int = 10
    compras_por_minuto_direccion: int = 60
    comision_al_liquidar: bool = False  # no es un parámetro editable: lo pone `niveles.params_de_nivel`
    # Del catálogo `tamanos_rifa` (no de la tabla de parámetros): cantidad -> cifras y cantidad -> regla.
    tamanos_rifa: dict[int, int] = field(default_factory=dict)
    reglas_sorteo: dict[int, dict[str, Any]] = field(default_factory=dict)

    def como_dict(self) -> dict[str, Any]:
        d = dict(self.__dict__)
        d["tamanos_rifa"] = {str(k): v for k, v in self.tamanos_rifa.items()}
        d["reglas_sorteo"] = {str(k): v for k, v in self.reglas_sorteo.items()}
        return d


_CAMPOS_DE_CATALOGO = {"tamanos_rifa", "reglas_sorteo"}


def _regla_simple(cifras: int) -> dict[str, Any]:
    return {"partes": [{"fuente": "numero", "ultimas": cifras}]}


_SUMA = func.sum(cast(func.hashtextextended(Parametro.clave + "=" + cast(Parametro.valor, Text), 0), Numeric))
_HUELLA = select(_SUMA)
_TODOS = select(Parametro.clave, Parametro.valor, _SUMA.over())
_por_huella: Memoria[tuple[Any, dict[str, Any]]] = Memoria(4)


def _parametros(db: Session) -> dict[str, Any]:
    """Los valores vigentes por clave. Leerlos y armarlos todos en cada petición costaba más que lo que se pedía: la
    base solo dice si siguen iguales (una huella de lo que hay, no una hora) y se usan los ya armados. Un cambio en el
    panel se ve en la petición siguiente, en todas las copias del servidor. No se tocan: `parametro` da una copia."""

    def armar() -> tuple[Any, dict[str, Any]]:
        filas = db.execute(_TODOS).all()
        return (filas[0][2] if filas else None), {clave: valor for clave, valor, _ in filas}

    def leer() -> dict[str, Any]:
        huella = db.scalar(_HUELLA)
        leida, valores = _por_huella.dar(huella, armar)
        if leida != huella:  # alguien los cambió entre las dos lecturas: sirven ahora, pero no con esa huella
            _por_huella.olvidar()
        return valores

    valores = recuerdo.una_vez(db, "parametros", leer)
    sin_guardar = {p.clave: p.valor for p in (*db.new, *db.dirty) if isinstance(p, Parametro)}
    return {**valores, **sin_guardar} if sin_guardar else valores


def parametros(db: Session) -> Parametros:
    filas = _parametros(db)
    datos: dict[str, Any] = {}
    for nombre, campo in Parametros.__dataclass_fields__.items():
        if nombre in _CAMPOS_DE_CATALOGO:
            continue
        if nombre not in filas:
            if campo.default is not MISSING:
                continue
            raise ErrorClover("PARAMETRO_FALTANTE", f"Falta el parámetro «{nombre}» en la configuración.", 500)
        datos[nombre] = deepcopy(filas[nombre])
    catalogo_tamanos = tamanos(db)
    datos["tamanos_rifa"] = {t.cantidad: t.cifras for t in catalogo_tamanos}
    datos["reglas_sorteo"] = {t.cantidad: t.regla for t in catalogo_tamanos}
    return Parametros(**datos)


def parametros_desde_dict(d: dict[str, Any]) -> Parametros:
    """Reconstruye los parámetros congelados en una rifa (tolera congelados de antes del catálogo)."""
    conocidos = set(Parametros.__dataclass_fields__)
    datos = {k: v for k, v in d.items() if k in conocidos}
    datos["tamanos_rifa"] = {int(k): int(v) for k, v in (datos.get("tamanos_rifa") or {}).items()}
    reglas = {int(k): v for k, v in (datos.get("reglas_sorteo") or {}).items()}
    for cantidad, cifras in datos["tamanos_rifa"].items():
        reglas.setdefault(cantidad, _regla_simple(cifras))
    datos["reglas_sorteo"] = reglas
    return Parametros(**datos)


_SIN_DEFECTO: Any = object()


def parametro(db: Session, clave: str, defecto: Any = _SIN_DEFECTO) -> Any:
    """Valor vigente de UN parámetro por su clave (los módulos de extensión leen así los suyos).

    Sin `defecto`, falta el parámetro → 500 PARAMETRO_FALTANTE (se siembra con el módulo; ver docs/backend-modulos.md).
    """
    filas = _parametros(db)
    if clave not in filas:
        if defecto is _SIN_DEFECTO:
            raise ErrorClover("PARAMETRO_FALTANTE", f"Falta el parámetro «{clave}» en la configuración.", 500)
        return defecto
    return deepcopy(filas[clave])


def listar_parametros(db: Session) -> list[Parametro]:
    return list(db.scalars(select(Parametro).order_by(Parametro.fuente, Parametro.clave)))


def _miles(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def cifras_para(params: Parametros, cantidad_boletos: int) -> int:
    if cantidad_boletos not in params.tamanos_rifa:
        opciones = ", ".join(_miles(t) for t in sorted(params.tamanos_rifa))
        raise ErrorClover("TAMANO_NO_PERMITIDO", f"Las rifas pueden tener {opciones} boletos.", 422)
    return params.tamanos_rifa[cantidad_boletos]


def regla_para(params: Parametros, cantidad_boletos: int) -> dict[str, Any]:
    cifras = cifras_para(params, cantidad_boletos)
    return params.reglas_sorteo.get(cantidad_boletos) or _regla_simple(cifras)


# ---- Catálogo de tamaños ---------------------------------------------------------------------------


def tamanos(db: Session) -> list[TamanoRifa]:
    leidos = recuerdo.una_vez(db, "tamanos", lambda: list(db.scalars(select(TamanoRifa).order_by(TamanoRifa.cantidad))))
    return list(leidos)


def _usable(t: TamanoRifa) -> bool:
    return t.estado == "habilitado" or obtener_settings().permite_herramientas_de_ensayo


def tamanos_disponibles(db: Session) -> list[TamanoRifa]:
    """Los que se pueden usar para crear rifas en este entorno."""
    return [t for t in tamanos(db) if _usable(t)]


def tamano_para_crear(db: Session, cantidad: int) -> TamanoRifa:
    """En local y ensayo se aceptan tamaños «por validar»; en producción solo los «habilitado»."""
    t = db.get(TamanoRifa, cantidad)
    if t is None or not _usable(t):
        disponibles = tamanos_disponibles(db)
        opciones = ", ".join(_miles(x.cantidad) for x in disponibles)
        raise ErrorClover(
            "TAMANO_NO_PERMITIDO",
            f"Las rifas pueden tener {opciones} boletos.",
            422,
            detalles={"permitidos": [x.cantidad for x in disponibles]},
        )
    return t


def numero_ganador(regla: dict[str, Any], numero_premio_mayor: str, serie: str) -> int:
    """Arma el número ganador con la regla del tamaño. Número de 4 cifras y serie de 3, en texto.

    100 → últimas 2 del número; 1.000 → últimas 3; 10.000 → las 4;
    100.000 (por validar) → última cifra de la serie + las 4 del número: serie 117, número 5427 → 75427.
    """
    if not (numero_premio_mayor.isdigit() and len(numero_premio_mayor) == 4):
        raise ErrorClover("RESULTADO_INVALIDO", "El número del premio mayor tiene 4 cifras.", 422)
    if not (serie.isdigit() and len(serie) == 3):
        raise ErrorClover("RESULTADO_INVALIDO", "La serie del premio mayor tiene 3 cifras.", 422)
    fuentes = {"numero": numero_premio_mayor, "serie": serie}
    cifras = ""
    for parte in regla["partes"]:
        texto = fuentes[parte["fuente"]]
        ultimas = int(parte["ultimas"])
        if ultimas > len(texto):
            raise ErrorClover("REGLA_INVALIDA", "La regla pide más cifras de las que trae el resultado.", 500)
        cifras += texto[-ultimas:]
    return int(cifras)


def descripcion_regla(regla: dict[str, Any]) -> str:
    """«las 3 últimas cifras del número del premio mayor»."""
    nombres = {"numero": "del número", "serie": "de la serie"}
    trozos = []
    for p in regla["partes"]:
        cuantas = "la última cifra" if p["ultimas"] == 1 else f"las {p['ultimas']} últimas cifras"
        trozos.append(f"{cuantas} {nombres[p['fuente']]}")
    return " y ".join(trozos) + " del premio mayor"


def formato_numero(params: Parametros, cantidad_boletos: int, n: int) -> str:
    """Ceros a la izquierda según las cifras del tamaño, nunca menos que `ancho_minimo_numero`."""
    cifras = params.tamanos_rifa.get(cantidad_boletos, len(str(max(cantidad_boletos - 1, 0))))
    return str(n).rjust(max(cifras, params.ancho_minimo_numero), "0")


# ---- Loterías -----------------------------------------------------------------------------------


def todas_las_loterias(db: Session) -> dict[str, Loteria]:
    """Por código, también las que ya no están habilitadas (una rifa vieja puede tenerla)."""
    return dict(recuerdo.una_vez(db, "loterias", lambda: {x.codigo: x for x in db.scalars(select(Loteria))}))


def listar_loterias(db: Session) -> list[Loteria]:
    return list(db.scalars(select(Loteria).where(Loteria.habilitada.is_(True)).order_by(Loteria.dia_semana)))


def loteria(db: Session, codigo: str) -> Loteria:
    lot = db.get(Loteria, codigo)
    if lot is None or not lot.habilitada:
        raise NoEncontrado("Esa lotería no está habilitada.", "LOTERIA_NO_HABILITADA")
    return lot


@dataclass(frozen=True)
class FechaSorteo:
    loteria: str
    fecha: date
    sorteo_en: datetime
    cierre_ventas_en: datetime
    # Si ese día no es el de siempre: el que era, y qué festivo lo movió.
    en_vez_de: date | None = None
    festivo: str | None = None


# Semana Santa junta como mucho cuatro días sin trabajo; quince cubren cualquier puente y un decreto encima.
DIAS_ATRAS_CIERRE = 15


def primera_fecha_posible(params: Parametros, hoy: date) -> date:
    """«A más de 30 días»: el día 31 después de hoy es el primero válido (10/11/2026 → 11/12/2026)."""
    return hoy + timedelta(days=params.dias_minimos_sorteo + 1)


def exigir_anticipacion(fecha: date, params: Parametros) -> None:
    primera = primera_fecha_posible(params, reloj.hoy_bogota())
    if fecha < primera:
        raise ErrorClover(
            "FECHA_SORTEO_MUY_CERCANA",
            f"La fecha del sorteo debe estar a más de {params.dias_minimos_sorteo} días de hoy. "
            f"La primera posible es el {primera:%d/%m/%Y}.",
            detalles={"primera_fecha_posible": primera.isoformat()},
        )


def cierre_de_ventas(db: Session, params: Parametros, dia_sorteo: date, libres: set[date] | None = None) -> datetime:
    """Las ventas cierran el día hábil anterior al sorteo, a la hora `cierre_ventas_hora` de Colombia. Los hábiles van
    de lunes a viernes, sin festivos. `libres`: festivos ya leídos (listas de fechas sin una consulta por fecha)."""
    if libres is None:
        libres = festivos(db, dia_sorteo - timedelta(days=DIAS_ATRAS_CIERRE), dia_sorteo)
    dia = dia_sorteo - timedelta(days=1)
    while dia.weekday() >= 5 or dia in libres:
        dia -= timedelta(days=1)
    return reloj.en_bogota(dia, time.fromisoformat(params.cierre_ventas_hora))


def dia_de_juego(lot: Loteria, dia: date, libres: set[date]) -> date | None:
    """El día en que juega de verdad el sorteo que tocaba en `dia`. Si es festivo y la lotería tiene regla, el siguiente
    día que no sea domingo ni festivo (el sábado sí cuenta). None: es festivo y no sabemos qué hace esa lotería."""
    if dia not in libres:
        return dia
    if lot.regla_festivo != ReglaFestivo.SIGUIENTE_HABIL:
        return None
    while dia in libres or dia.weekday() == 6:
        dia += timedelta(days=1)
    return dia


def _fecha_sorteo(
    db: Session, lot: Loteria, params: Parametros, dia: date, libres: set[date] | None = None
) -> FechaSorteo:
    """`dia`: el de siempre. Si es festivo sale ya con el que juega la lotería."""
    if libres is None:
        libres = festivos(db, dia - timedelta(days=DIAS_ATRAS_CIERRE), dia + timedelta(days=DIAS_ATRAS_CIERRE))
    juega = dia_de_juego(lot, dia, libres) or dia
    movida = juega != dia
    return FechaSorteo(
        loteria=lot.codigo,
        fecha=juega,
        sorteo_en=reloj.en_bogota(juega, lot.hora_sorteo),
        cierre_ventas_en=cierre_de_ventas(db, params, juega, libres),
        en_vez_de=dia if movida else None,
        festivo=nombre_festivo(db, dia) if movida else None,
    )


def fechas_validas(
    db: Session,
    codigo: str,
    desde: date | None = None,
    hasta: date | None = None,
    params: Parametros | None = None,
) -> list[FechaSorteo]:
    """`params`: los del nivel de la rifa (`niveles.parametros_vigentes`); sin él, los generales."""
    params = params or parametros(db)
    lot = loteria(db, codigo)
    hoy = reloj.hoy_bogota()
    inicio = max(desde or hoy, primera_fecha_posible(params, hoy))
    fin = hasta or (inicio + timedelta(days=92))
    if (fin - inicio).days > 400:
        fin = inicio + timedelta(days=400)
    # Desde una semana antes: el que tocaba antes de `inicio` puede haberse corrido hasta adentro.
    dia = inicio + timedelta(days=(lot.dia_semana - inicio.weekday()) % 7 - 7)
    libres = festivos(db, dia - timedelta(days=DIAS_ATRAS_CIERRE), fin + timedelta(days=DIAS_ATRAS_CIERRE))
    salida = []
    while dia <= fin:
        f = _fecha_sorteo(db, lot, params, dia, libres)
        if inicio <= f.fecha <= fin:
            salida.append(f)
        dia += timedelta(days=7)
    return salida


def validar_fecha_sorteo(db: Session, codigo: str, fecha: date, params: Parametros | None = None) -> FechaSorteo:
    """Valida que la fecha sea día de sorteo de esa lotería y esté a más de N días de hoy (N según el nivel)."""
    params = params or parametros(db)
    lot = loteria(db, codigo)
    # El sorteo que tocaba ese día o el último antes: por un festivo pudo correrse hasta `fecha`.
    normal = fecha - timedelta(days=(fecha.weekday() - lot.dia_semana) % 7)
    f = _fecha_sorteo(db, lot, params, normal)
    if f.fecha != fecha:
        if normal == fecha:
            raise ErrorClover(
                "FECHA_SORTEO_FESTIVO",
                f"El {normal:%d/%m/%Y} es festivo: la {lot.nombre} juega el {f.fecha:%d/%m/%Y}. Elige esa fecha.",
                detalles={"loteria": lot.codigo, "juega_el": f.fecha.isoformat()},
            )
        dias = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"]
        raise ErrorClover(
            "FECHA_SORTEO_INVALIDA",
            f"La {lot.nombre} juega los {dias[lot.dia_semana]}. Elige otra fecha.",
            detalles={"loteria": lot.codigo},
        )
    exigir_anticipacion(fecha, params)
    return f


def siguiente_sorteo(db: Session, codigo: str, despues_de: datetime) -> FechaSorteo:
    """Siguiente fecha de la misma lotería (para «se sortea de nuevo»), sin la regla de los 30 días. Si es festivo, ya
    con el día en que juega."""
    params = parametros(db)
    lot = loteria(db, codigo)
    dia = despues_de.astimezone(reloj.ZONA_NEGOCIO).date() + timedelta(days=1)
    dia += timedelta(days=(lot.dia_semana - dia.weekday()) % 7)
    return _fecha_sorteo(db, lot, params, dia)


def proximo_sorteo(db: Session, lot: Loteria) -> FechaSorteo:
    """El que sigue desde este momento, ya con el día en que juega si es festivo."""
    ahora, params = reloj.ahora(), parametros(db)
    # Desde una semana atrás: el de esta semana pudo correrse y todavía no jugar.
    dia = ahora.astimezone(reloj.ZONA_NEGOCIO).date() - timedelta(days=7)
    dia += timedelta(days=(lot.dia_semana - dia.weekday()) % 7)
    while (f := _fecha_sorteo(db, lot, params, dia)).sorteo_en <= ahora:
        dia += timedelta(days=7)
    return f


def pagina_de_resultados(db: Session, codigo: str | None) -> str | None:
    """Dónde publica la lotería sus resultados, si el equipo ya escribió la dirección (A11)."""
    lot = db.get(Loteria, codigo) if codigo else None
    return lot.resultados_url if lot else None


# ---- Reloj de ensayo ----------------------------------------------------------------------------


def cargar_reloj(db: Session) -> timedelta:
    if not obtener_settings().permite_herramientas_de_ensayo:
        reloj.fijar_desplazamiento(timedelta(0))
        return timedelta(0)
    fila = db.get(RelojEnsayo, 1)
    delta = timedelta(seconds=fila.desplazamiento_segundos if fila else 0)
    reloj.fijar_desplazamiento(delta)
    return delta


def fijar_reloj(db: Session, delta: timedelta, actor: Any) -> timedelta:
    if not obtener_settings().permite_herramientas_de_ensayo:
        raise ErrorClover("SOLO_EN_ENSAYO", "El reloj solo se puede adelantar en local o ensayo.", 403)
    if delta < timedelta(0):
        raise ErrorClover("RELOJ_HACIA_ATRAS", "El reloj de ensayo solo se adelanta (o vuelve a cero).")
    fila = db.get(RelojEnsayo, 1)
    if fila is None:
        fila = RelojEnsayo(id=1, desplazamiento_segundos=0)
        db.add(fila)
    anterior = fila.desplazamiento_segundos
    fila.desplazamiento_segundos = int(delta.total_seconds())
    fila.actualizado_en = datetime.now(reloj.ZONA_NEGOCIO)
    reloj.fijar_desplazamiento(delta)
    auditoria.registrar(
        db,
        "reloj.ajustado",
        "reloj_ensayo",
        "1",
        actor,
        {"desplazamiento_anterior_s": anterior, "desplazamiento_nuevo_s": fila.desplazamiento_segundos},
    )
    db.commit()
    return delta


# ---- Categorías (lista única) y días hábiles (segunda ronda) ------------------------------------------


def todas_las_categorias(db: Session) -> list[CategoriaPremio]:
    leidas = recuerdo.una_vez(
        db, "categorias", lambda: list(db.scalars(select(CategoriaPremio).order_by(CategoriaPremio.orden)))
    )
    return list(leidas)


def categorias(db: Session, solo_usables: bool = True) -> list[CategoriaPremio]:
    """Categorías de premio. `solo_usables`: las habilitadas, y en local/ensayo también las «por validar»."""
    filas = todas_las_categorias(db)
    if not solo_usables:
        return filas
    ensayo = obtener_settings().permite_herramientas_de_ensayo
    return [c for c in filas if c.estado == "habilitada" or ensayo]


def categoria(db: Session, valor: str, para_crear: bool = True) -> CategoriaPremio:
    """Busca por código («computadores-y-tecnologia») o por nombre («Computadores y tecnología»), en
    cualquiera de nuestros idiomas."""
    valor_n = nombre_en_espanol((valor or "").strip())
    fila = db.get(CategoriaPremio, valor_n.lower()) or db.scalar(
        select(CategoriaPremio).where(CategoriaPremio.nombre.ilike(valor_n))
    )
    if fila is None or (para_crear and fila not in categorias(db)):
        opciones = ", ".join(c.nombre for c in categorias(db))
        raise ErrorClover(
            "CATEGORIA_NO_PERMITIDA",
            f"Elige una categoría de la lista: {opciones}.",
            422,
            detalles={"permitidas": [c.codigo for c in categorias(db)]},
        )
    return fila


CATEGORIA_VIVIENDA = "vivienda"


def dias_de_entrega(db: Session, categoria_premio: str | None) -> int:
    """Días que tiene el rifador para entregarlo desde que se verifica a quien ganó. La vivienda lleva más (escritura y
    registro). `categoria_premio`: el nombre o el código, como la guarda la rifa."""
    params = parametros(db)
    valor = (categoria_premio or "").strip().lower()
    vivienda = db.get(CategoriaPremio, CATEGORIA_VIVIENDA)
    if valor and valor in {CATEGORIA_VIVIENDA, vivienda.nombre.lower() if vivienda else CATEGORIA_VIVIENDA}:
        return params.plazo_entrega_vivienda_dias
    return params.plazo_entrega_dias


def categorias_de_grupo(db: Session, grupo: str) -> list[CategoriaPremio]:
    return [c for c in categorias(db, solo_usables=False) if c.grupo == grupo]


def festivos(db: Session, desde: date, hasta: date) -> set[date]:
    """Los que manda la ley, calculados para cualquier año, más los que se agreguen a la tabla (un día cívico)."""
    de_tabla = db.scalars(select(Festivo.fecha).where(Festivo.fecha >= desde, Festivo.fecha <= hasta))
    return calendario.entre(desde, hasta) | set(de_tabla)


def festivos_con_nombre(db: Session, anio: int) -> list[tuple[date, str]]:
    filas = db.scalars(select(Festivo).where(Festivo.fecha >= date(anio, 1, 1), Festivo.fecha <= date(anio, 12, 31)))
    return sorted(({f.fecha: f.nombre for f in filas} | calendario.festivos_de(anio)).items())


def nombre_festivo(db: Session, dia: date) -> str | None:
    return calendario.festivos_de(dia.year).get(dia) or db.scalar(select(Festivo.nombre).where(Festivo.fecha == dia))


def es_habil(db: Session, dia: date) -> bool:
    return dia.weekday() < 5 and dia not in festivos(db, dia, dia)


def sumar_dias_habiles(db: Session, desde: datetime, dias: int, hora: str | None = None) -> datetime:
    """`dias` días hábiles (lunes a viernes, sin festivos) después de `desde`, a la `hora` dada."""
    inicio = desde.astimezone(reloj.ZONA_NEGOCIO)
    libres = festivos(db, inicio.date(), inicio.date() + timedelta(days=dias * 3 + 15))
    dia = inicio.date()
    contados = 0
    while contados < dias:
        dia += timedelta(days=1)
        if dia.weekday() < 5 and dia not in libres:
            contados += 1
    hh, mm = (int(x) for x in (hora or inicio.strftime("%H:%M")).split(":"))
    return datetime.combine(dia, datetime.min.time().replace(hour=hh, minute=mm), tzinfo=reloj.ZONA_NEGOCIO)
