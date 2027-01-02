"""La comparación con el extracto del banco: lo que dijo el correo contra lo que de verdad entró.

Una persona sube el archivo que baja del banco (CSV o Excel). De él solo se guardan las entradas de plata: día, valor,
comprobante y nombre. Cada madrugada, a las 02:00, y al subirlo se mira día por día:

    está en el correo y en el extracto      cuadra
    está en el correo y no en el extracto   se frena el boleto (no juega), se avisa y se busca otra noche
    está en el extracto y no en el correo   queda «por identificar»: un archivo no confirma ningún pago por su cuenta

Solo se juzgan los días completos que cubre un extracto. Aclarar una diferencia la hace una persona, con motivo.
"""

import csv
import io
import uuid
import zipfile
from collections import Counter
from collections.abc import Iterator
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.breb import bancos, cobros, comun, transferencias
from app.modulos.breb.lector import revision
from app.modulos.breb.modelos import (
    BrebExtracto,
    BrebLlave,
    BrebMovimiento,
    BrebNoche,
    BrebTransferencia,
    EstadoTransferencia,
)

TOPE = 5 * 1024 * 1024
_TOPE_ABIERTO = 60 * 1024 * 1024  # un Excel es un zip: cuánto puede crecer al abrirse
_TOPE_FILAS = 50_000
_MAS_DIAS = 62
_TARDANZA = timedelta(days=3)  # en fin de semana, el banco lo puede anotar el día hábil siguiente
_HORA = time(2, 0)
T = EstadoTransferencia


class _Entrada:
    def __init__(self, dia: date, valor: int, comprobante: str | None, nombre: str | None) -> None:
        self.dia, self.valor, self.comprobante, self.nombre = dia, valor, comprobante, nombre


def _mal(mensaje: str, **detalles: Any) -> ErrorClover:
    return ErrorClover("EXTRACTO_INVALIDO", mensaje, 422, detalles=detalles or None)


# ---- leer el archivo ---------------------------------------------------------------------------------------------


def _filas(contenido: bytes, formato: bancos.Extracto) -> Iterator[list[Any]]:
    if len(contenido) > TOPE:
        raise _mal("El archivo pesa más de 5 MB. Baja el extracto de menos días.")
    if contenido[:4] == b"PK\x03\x04":
        yield from _filas_excel(contenido)
        return
    try:
        texto = contenido.decode(formato.codificacion)
    except UnicodeDecodeError as e:
        raise _mal("No pudimos leer el archivo. Súbelo como lo entrega el banco, en CSV o Excel.") from e
    if "\x00" in texto:
        raise _mal("No pudimos leer el archivo. Súbelo como lo entrega el banco, en CSV o Excel.")
    yield from csv.reader(io.StringIO(texto), delimiter=formato.separador)


def _filas_excel(contenido: bytes) -> Iterator[list[Any]]:
    from openpyxl import load_workbook

    try:
        with zipfile.ZipFile(io.BytesIO(contenido)) as z:
            if sum(i.file_size for i in z.infolist()) > _TOPE_ABIERTO:
                raise _mal("El archivo es demasiado grande. Baja el extracto de menos días.")
        libro = load_workbook(io.BytesIO(contenido), read_only=True, data_only=True)
        hoja = libro.worksheets[0]
        filas = [list(f) for f in hoja.iter_rows(values_only=True, max_row=_TOPE_FILAS + 2)]
        libro.close()
    except ErrorClover:
        raise
    except Exception as e:  # un archivo dañado falla de muchas formas
        raise _mal("No pudimos abrir el Excel. Bájalo otra vez del banco.") from e
    yield from filas


def _titulo(x: Any) -> str:
    return " ".join(str(x if x is not None else "").split()).casefold()


def _dia(x: Any, formatos: tuple[str, ...]) -> date | None:
    if isinstance(x, datetime):
        return x.date()
    if isinstance(x, date):
        return x
    for f in formatos:
        try:
            return datetime.strptime(str(x).strip(), f).date()
        except ValueError:
            continue
    return None


def _valor(x: Any) -> int | None:
    """Pesos que entraron. 0: una salida, o algo con centavos (intereses): no es una transferencia nuestra."""
    if isinstance(x, bool):
        return None
    if isinstance(x, (int, float)):
        return int(x) if x > 0 and x == int(x) else 0
    texto = str(x or "").strip()
    if not texto or texto.startswith(("-", "(")):
        return 0
    valor = bancos.pesos(texto)
    if valor is not None:
        return valor
    return 0 if any(c.isdigit() for c in texto) and not any(c.isalpha() for c in texto) else None


def leer(contenido: bytes, formato: bancos.Extracto) -> list[_Entrada]:
    columnas: dict[str, int] | None = None
    quiero = {"fecha": formato.fecha, "valor": formato.valor}
    opcionales = {"comprobante": formato.comprobante, "nombre": formato.nombre}
    salida: list[_Entrada] = []
    try:
        for n, fila in enumerate(_filas(contenido, formato), start=1):
            if n > _TOPE_FILAS:
                raise _mal("El extracto tiene demasiadas filas. Baja menos días.")
            if columnas is None:
                titulos = [_titulo(x) for x in fila]
                if all(_titulo(t) in titulos for t in quiero.values()):
                    todas = {**quiero, **{k: t for k, t in opcionales.items() if t}}
                    columnas = {k: titulos.index(_titulo(t)) for k, t in todas.items() if _titulo(t) in titulos}
                continue
            celdas = {k: (fila[i] if i < len(fila) else None) for k, i in columnas.items()}
            dia = _dia(celdas["fecha"], formato.formatos_fecha)
            if dia is None:
                if _titulo(celdas["fecha"]) and _titulo(celdas["valor"]):
                    raise _mal(f"No entendemos la fecha de la fila {n}.", fila=n)
                continue  # totales y renglones en blanco
            valor = _valor(celdas["valor"])
            if valor is None:
                raise _mal(f"No entendemos el valor de la fila {n}.", fila=n)
            if valor:
                comprobante = comun.una_linea(str(celdas.get("comprobante") or ""), 64) or None
                nombre = comun.una_linea(str(celdas.get("nombre") or ""), 120) or None
                salida.append(_Entrada(dia, valor, comprobante, nombre))
    except csv.Error as e:
        raise _mal("No pudimos leer el archivo. Súbelo como lo entrega el banco, en CSV o Excel.") from e
    if columnas is None:
        raise _mal(
            "El archivo no tiene las columnas que usa ese banco.",
            columnas=[t for t in (*quiero.values(), *opcionales.values()) if t],
        )
    return salida


# ---- subirlo ------------------------------------------------------------------------------------------------------


def subir(db: Session, actor: Usuario, contenido: bytes, desde: date, hasta: date) -> dict[str, Any]:
    llave = cobros.llave_activa(db)
    if llave is None:
        raise Conflicto("SIN_LLAVE", "Primero pon la llave de Clover.")
    formato = bancos.exigir(llave.banco).extracto
    if formato is None:
        raise ErrorClover(
            "BANCO_SIN_FORMATO",
            "Todavía no sabemos leer el extracto de ese banco. Hace falta uno de verdad para enseñarle a Clover.",
            422,
        )
    if desde > hasta or (hasta - desde).days > _MAS_DIAS:
        raise _mal(f"Escoge máximo {_MAS_DIAS} días seguidos.", campo="desde")
    if hasta >= reloj.hoy_bogota():
        raise _mal("Sube solo días que ya terminaron: el de hoy todavía cambia.", campo="hasta")
    entradas = leer(contenido, formato)
    if any(not desde <= e.dia <= hasta for e in entradas):
        raise _mal("El archivo trae días distintos a los que escribiste. Revisa las fechas.", campo="desde")
    extracto = BrebExtracto(
        id=uuid.uuid4(),
        llave_id=llave.id,
        banco=llave.banco,
        desde=desde,
        hasta=hasta,
        huella=comun.huella(contenido.hex()),
        movimientos=len(entradas),
        subido_por=actor.id,
        subido_en=reloj.ahora(),
    )
    db.add(extracto)
    db.flush()
    nuevas = _guardar(db, llave, extracto, entradas)
    auditoria.registrar(
        db,
        "breb.extracto_subido",
        "breb_extracto",
        extracto.id,
        actor,
        {"desde": desde.isoformat(), "hasta": hasta.isoformat(), "entradas": len(entradas), "nuevas": nuevas},
    )
    db.commit()
    dias = [desde + timedelta(days=i) for i in range((hasta - desde).days + 1)]
    comparar(db, dias)
    return {
        "id": str(extracto.id),
        "desde": desde,
        "hasta": hasta,
        "entradas": len(entradas),
        "nuevas": nuevas,
        "no_aparecen": _no_aparecen(db, desde, hasta),
    }


def _guardar(db: Session, llave: BrebLlave, extracto: BrebExtracto, entradas: list[_Entrada]) -> int:
    """Subir otra vez los mismos días no los cuenta dos veces. Dos entradas idénticas del mismo día sí son dos."""
    ya = set(
        db.scalars(
            select(BrebMovimiento.huella).where(
                BrebMovimiento.llave_id == llave.id, BrebMovimiento.dia.between(extracto.desde, extracto.hasta)
            )
        )
    )
    vistas: Counter[str] = Counter()
    nuevas = 0
    for e in entradas:
        base = f"{e.dia}|{e.valor}|{e.comprobante or ''}|{comun.una_linea(e.nombre or '', 120).casefold()}"
        vistas[base] += 1
        huella = comun.huella(base, str(vistas[base]))
        if huella in ya:
            continue
        db.add(
            BrebMovimiento(
                id=uuid.uuid4(),
                extracto_id=extracto.id,
                llave_id=llave.id,
                dia=e.dia,
                valor=e.valor,
                comprobante=e.comprobante,
                nombre=e.nombre,
                huella=huella,
            )
        )
        nuevas += 1
    db.flush()
    return nuevas


def _no_aparecen(db: Session, desde: date, hasta: date) -> int:
    return (
        db.scalar(
            select(func.count()).where(
                BrebTransferencia.no_aparece_desde.is_not(None),
                BrebTransferencia.aclarada_por.is_(None),
                BrebTransferencia.hora >= _inicio(desde),
                BrebTransferencia.hora < _inicio(hasta + timedelta(days=1)),
            )
        )
        or 0
    )


def _inicio(dia: date) -> datetime:
    return reloj.en_bogota(dia, time(0, 0))


# ---- comparar -----------------------------------------------------------------------------------------------------


def _cubierto(db: Session, dia: date) -> bool:
    q = select(BrebExtracto.id).where(BrebExtracto.desde <= dia, BrebExtracto.hasta >= dia).limit(1)
    return db.scalar(q) is not None


def comparar(db: Session, dias: list[date]) -> int:
    """Cuántas diferencias nuevas. Hace commit."""
    dias = sorted(d for d in dias if _cubierto(db, d))
    if not dias:
        db.commit()
        return 0
    _casar(db, dias[0], dias[-1])
    nuevas = []
    for dia in dias:
        nuevas += _las_que_faltan(db, dia)
    _las_que_sobran(db, dias[0], dias[-1])
    if nuevas:
        total = sum(int(t.valor or 0) for t in nuevas)
        comun.avisar_finanzas(
            db,
            "Transferencias que no aparecen en el extracto",
            [
                f"{len(nuevas)} transferencias por {comun.pesos(total)} no están en el extracto del banco.",
                "Sus boletos quedaron frenados: no juegan hasta que se aclare.",
            ],
        )
    db.commit()
    return len(nuevas)


def _casar(db: Session, desde: date, hasta: date) -> None:
    """Cada entrada del extracto con su transferencia: por comprobante y valor; sin comprobante, por valor y día."""
    sueltos = db.scalars(
        select(BrebMovimiento)
        .where(
            BrebMovimiento.transferencia_id.is_(None),
            BrebMovimiento.dia.between(desde, hasta + _TARDANZA),
        )
        .order_by(BrebMovimiento.dia, BrebMovimiento.id)
        .with_for_update()
    ).all()
    for m in sueltos:
        base = select(BrebTransferencia).where(
            BrebTransferencia.confiable.is_(True),
            BrebTransferencia.en_extracto_en.is_(None),
            BrebTransferencia.valor == m.valor,
        )
        antes, despues = _inicio(m.dia - _TARDANZA), _inicio(m.dia + timedelta(days=1))
        if m.comprobante:
            base = base.where(BrebTransferencia.comprobante == m.comprobante)
        else:
            base = base.where(BrebTransferencia.hora >= antes, BrebTransferencia.hora < despues)
        t = db.scalar(base.order_by(BrebTransferencia.hora.desc()).limit(1).with_for_update())
        if t is None:
            continue
        m.transferencia_id, t.en_extracto_en = t.id, reloj.ahora()
        if t.no_aparece_desde is not None:
            _soltar(db, t, None)
        db.flush()


def _las_que_faltan(db: Session, dia: date) -> list[BrebTransferencia]:
    faltan = db.scalars(
        select(BrebTransferencia)
        .where(
            BrebTransferencia.confiable.is_(True),
            BrebTransferencia.origen == "correo",
            BrebTransferencia.en_extracto_en.is_(None),
            BrebTransferencia.no_aparece_desde.is_(None),
            BrebTransferencia.aclarada_por.is_(None),
            BrebTransferencia.hora >= _inicio(dia),
            BrebTransferencia.hora < _inicio(dia + timedelta(days=1)),
        )
        .with_for_update()
    ).all()
    for t in faltan:
        t.no_aparece_desde = reloj.ahora()
        frenados = 0
        if t.estado == T.CONFIRMADA and t.pago_id:
            hecho = db.execute(
                update(Boleto)
                .where(Boleto.pago_id == t.pago_id, Boleto.frenado_en.is_(None))
                .values(frenado_en=reloj.ahora())
            )
            frenados = int(getattr(hecho, "rowcount", 0))
        datos = {"valor": t.valor, "boletos_frenados": frenados}
        auditoria.registrar(db, "breb.no_aparece", "breb_transferencia", t.id, None, datos)
    return list(faltan)


def _las_que_sobran(db: Session, desde: date, hasta: date) -> None:
    sobran = db.scalars(
        select(BrebMovimiento)
        .where(BrebMovimiento.transferencia_id.is_(None), BrebMovimiento.dia.between(desde, hasta))
        .order_by(BrebMovimiento.dia, BrebMovimiento.id)
    ).all()
    for m in sobran:
        extracto = db.get(BrebExtracto, m.extracto_id)
        t = BrebTransferencia(
            id=uuid.uuid4(),
            origen="extracto",
            estado=T.POR_IDENTIFICAR,
            confiable=True,
            banco=extracto.banco if extracto else None,
            llave_id=m.llave_id,
            valor=m.valor,
            hora=reloj.en_bogota(m.dia, time(12, 0)),  # el extracto solo dice el día
            leida_en=reloj.ahora(),
            comprobante=m.comprobante,
            nombre=m.nombre,
            en_extracto_en=reloj.ahora(),
            revisiones=[revision("firma", None, "Salió del extracto, no de un correo")],
        )
        punto = db.begin_nested()
        try:
            db.add(t)
            db.flush()
            punto.commit()
        except IntegrityError:  # el correo de ese comprobante dijo otro valor: esa ya quedó frenada
            punto.rollback()
            comun.log.warning("extracto_con_otro_valor", movimiento=str(m.id))
            continue
        m.transferencia_id = t.id
        transferencias.sin_dueno(db, t, "Está en el extracto, pero no llegó un correo del banco.")


def _soltar(db: Session, t: BrebTransferencia, actor: Usuario | None) -> None:
    """Se aclaró: el boleto vuelve a jugar."""
    t.no_aparece_desde = None
    if t.pago_id:
        db.execute(update(Boleto).where(Boleto.pago_id == t.pago_id).values(frenado_en=None))
    accion = "breb.encontrada" if actor else "breb.aparecio"
    auditoria.registrar(db, accion, "breb_transferencia", t.id, actor, {"valor": t.valor, "motivo": t.motivo})


def encontrada(db: Session, actor: Usuario, ident: str, codigo: str | None, detalle: str | None) -> None:
    from app.modulos.catalogo import motivos

    motivo = motivos.validar(db, "breb_encontrada", codigo, detalle)
    t = transferencias.obtener(db, ident, bloquear=True)
    if t.no_aparece_desde is None:
        raise Conflicto("SIN_DIFERENCIA", "Esa transferencia no tiene ninguna diferencia por aclarar.")
    t.aclarada_por = actor.id
    t.motivo = comun.una_linea(f"{motivo.texto} {detalle or ''}", 300)
    _soltar(db, t, actor)
    db.commit()


def cada_noche(db: Session) -> int:
    """Trabajo: a las 02:00 compara los últimos días. Si falta el extracto de ayer, lo pide."""
    ahora = reloj.ahora_bogota()
    ayer = ahora.date() - timedelta(days=1)
    if ahora.time() < _HORA or db.get(BrebNoche, ayer) is not None:
        db.commit()
        return 0
    hubo = db.scalar(
        select(BrebTransferencia.id)
        .where(
            BrebTransferencia.confiable.is_(True),
            BrebTransferencia.hora >= _inicio(ayer),
            BrebTransferencia.hora < _inicio(ahora.date()),
        )
        .limit(1)
    )
    diferencias = comparar(db, [ayer - timedelta(days=i) for i in range(7)])
    sin_extracto = not _cubierto(db, ayer)
    db.add(BrebNoche(dia=ayer, comparada_en=reloj.ahora(), sin_extracto=sin_extracto))
    if sin_extracto and hubo is not None:
        comun.avisar_finanzas(
            db,
            "Falta subir el extracto del banco",
            [f"Ayer, {ayer:%d/%m/%Y}, llegaron transferencias a la llave y todavía no se han comparado."],
        )
    db.commit()
    return diferencias
