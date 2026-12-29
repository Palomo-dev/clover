"""Las señales de video reales (Mux) de una transmisión: crearlas, saber si llega video y guardar la grabación.

- Se crean a mano desde el panel; mirar una pantalla nunca crea nada en Mux.
- Si llega o no video lo dicen los avisos firmados de Mux, y cada pasada del trabajo lo confirma preguntando.
- Al terminar, el trabajo cierra las señales, espera el archivo, lo baja para sacar su huella de verdad y la sella.
  Sin archivo no hay huella: se dice que no quedó grabación.

En `trn_transmisiones.proveedor_datos`: {"principal": {...}, "alterna": {...}, "aire": [desde, hasta], "cerradas"}.
"""

import copy
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import adaptadores, comun
from app.modulos.transparencia.adaptadores import ErrorAdaptador, RechazoAdaptador
from app.modulos.transparencia.adaptadores.transmision_mux import (
    SERVIDOR,
    config_mux,
    firma_valida,
    url_archivo,
    url_vivo,
)
from app.modulos.transparencia.modelos import EstadoSenal, EstadoTransmision, SorteoGna, Transmision

log = structlog.get_logger("clover.transparencia")

SENALES = ("principal", "alterna")
ESPERA_ARCHIVO = timedelta(hours=6)  # Mux todavía está armando el archivo
ESPERA_APARECER = timedelta(minutes=15)  # no hay ninguna grabación de esa hora


def es_real(tx: Transmision) -> bool:
    return tx.proveedor == "mux"


def creadas(tx: Transmision) -> bool:
    d = tx.proveedor_datos or {}
    return all(s in d and d[s].get("estado") != "disabled" for s in SENALES)


def sin_probar(tx: Transmision) -> list[str]:
    """Las señales por las que nunca ha llegado video."""
    d = tx.proveedor_datos or {}
    return [s for s in SENALES if not (d.get(s) or {}).get("vista_en")]


def recibe(tx: Transmision, senal: str) -> bool:
    return bool(((tx.proveedor_datos or {}).get(senal) or {}).get("recibe"))


def video(tx: Transmision) -> str | None:
    """Lo que ve la gente: la señal que está al aire, y solo mientras la transmisión está en vivo."""
    s = (tx.proveedor_datos or {}).get(tx.senal_activa)
    return url_vivo(s["ver"]) if s and tx.estado == EstadoTransmision.EN_VIVO else None


def destinos(tx: Transmision) -> list[dict[str, Any]]:
    """Una red sin su clave no recibe nada: queda «sin_conectar» y no cuenta para el mínimo de redes."""
    redes = config_mux().redes
    return [
        {**d, "estado": "sin_conectar"} if d["tipo"] == "red" and d["clave"] not in redes else d for d in tx.destinos
    ]


# ============================================================== panel


_RECHAZOS = {
    "plan": "El plan de la cuenta de Mux no incluye video en vivo. Cambia el plan en Mux y vuelve aquí.",
    "llaves": "Mux no reconoce las llaves de Clover. Revísalas en la cuenta de Mux.",
    "otra": "Mux no aceptó el pedido. Revisa la cuenta de Mux.",
}


def _no_disponible(e: Exception) -> ErrorClover:
    log.warning("mux_fallo", motivo=str(e))
    if isinstance(e, RechazoAdaptador):  # repetir no sirve: se dice qué revisar
        return ErrorClover("VIDEO_RECHAZADO", _RECHAZOS[e.causa], 409)
    return ErrorClover("VIDEO_NO_DISPONIBLE", "El servicio de video no respondió. Inténtalo de nuevo.", 503)


def _exigir_real(tx: Transmision) -> None:
    if not es_real(tx):
        raise ErrorClover("TRANSMISION_SIN_CONECTAR", "El servicio de video en vivo no está conectado.", 409)


def crear(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    from app.modulos.transparencia import transmision

    rifa, s, tx = transmision._exigir(db, codigo)
    _exigir_real(tx)
    if tx.estado != EstadoTransmision.PROGRAMADA:
        raise ErrorClover("TRANSMISION_YA_EMPEZO", "Las señales se crean antes de salir al aire.", 409)
    if creadas(tx):
        raise ErrorClover("SENALES_YA_CREADAS", "Las dos señales ya están creadas.", 409)
    for senal in SENALES:
        datos = copy.deepcopy(tx.proveedor_datos or {})
        if senal in datos and datos[senal].get("estado") != "disabled":
            continue
        try:
            nueva = adaptadores.transmisor().crear_senal(str(tx.id), senal)
        except ErrorAdaptador as e:
            db.commit()  # la otra señal, si ya se creó, no se pierde
            raise _no_disponible(e) from e
        datos[senal] = {**nueva, "estado": "idle", "recibe": False, "vista_en": None, "aviso_en": None}
        tx.proveedor_datos = datos
        db.flush()
    tx.destinos = destinos(tx)
    transmision._evento(db, tx, "senales_creadas", "Señales principal y alterna creadas", actor)
    auditoria.registrar(db, "transparencia.senales_creadas", "rifa", rifa.codigo, actor, {"intento": s.intento})
    db.commit()
    return transmision.vista_panel(db, rifa)


def claves(db: Session, codigo: str, actor: Usuario) -> dict[str, Any]:
    """Lo que se copia en el programa que transmite. Quien tenga una clave puede salir al aire: queda anotado."""
    from app.modulos.transparencia import transmision

    rifa, s, tx = transmision._exigir(db, codigo)
    _exigir_real(tx)
    if not creadas(tx) or tx.estado == EstadoTransmision.FINALIZADA:
        raise ErrorClover("SENALES_SIN_CREAR", "Primero crea las señales de esta transmisión.", 409)
    ids = {senal: tx.proveedor_datos[senal]["id"] for senal in SENALES}  # type: ignore[index]
    auditoria.registrar(db, "transparencia.claves_vistas", "rifa", rifa.codigo, actor, {"intento": s.intento})
    db.commit()
    try:
        return {k: {"servidor": SERVIDOR, "clave": adaptadores.transmisor().clave(i)} for k, i in ids.items()}
    except ErrorAdaptador as e:
        raise _no_disponible(e) from e


def vista(tx: Transmision) -> dict[str, Any]:
    d = tx.proveedor_datos or {}

    def una(senal: str) -> dict[str, Any]:
        s = d.get(senal)
        via = "Sin crear" if not s else "Llega video" if s["recibe"] else "Sin video"
        return {"via": via, "mbps": None, "calidad": None, "recibe": bool(s and s["recibe"])}

    return {**{k: una(k) for k in SENALES}, "desfase_audio_video_ms": None, "retraso_publico_s": None}


def conexion(tx: Transmision) -> dict[str, Any] | None:
    if not es_real(tx):
        return None
    return {
        "creadas": creadas(tx),
        "sin_probar": sin_probar(tx),
        "minutos_maximo": 5 if any((tx.proveedor_datos or {}).get(s, {}).get("gratis") for s in SENALES) else None,
        "redes_sin_conectar": [x["clave"] for x in destinos(tx) if x.get("estado") == "sin_conectar"],
    }


# ============================================================== ¿llega video?


def anotar(db: Session, tx: Transmision, senal: str, llega: bool, **otros: Any) -> None:
    """Guarda si llega video. Al aire, además, la señal cae o vuelve. Sin commit."""
    from app.modulos.transparencia import transmision

    datos = copy.deepcopy(tx.proveedor_datos or {})
    s = datos[senal]
    s.update(recibe=llega, **otros)
    if llega and not s["vista_en"]:
        s["vista_en"] = comun.iso(reloj.ahora())
    tx.proveedor_datos = datos
    if tx.estado != EstadoTransmision.EN_VIVO:
        return
    caida = getattr(tx, senal) == EstadoSenal.CAIDA
    if llega == caida:
        transmision.reportar_senal(db, tx, senal, "ok" if llega else "caida")


def al_salir(db: Session, tx: Transmision) -> None:
    """Recién al aire: la hora de verdad (para hallar la grabación) y las señales por las que no llega nada."""
    datos = copy.deepcopy(tx.proveedor_datos or {})
    datos["aire"] = [datetime.now(UTC).isoformat(), None]
    tx.proveedor_datos = datos
    tx.destinos = destinos(tx)
    for senal in SENALES:
        if senal in datos:
            anotar(db, tx, senal, datos[senal]["recibe"])


def consultar(db: Session) -> dict[uuid.UUID, dict[str, dict[str, Any]]]:
    """Le pregunta a Mux por las señales de los sorteos próximos y en vivo, sin tener la base bloqueada."""
    filas = db.execute(
        select(Transmision.id, Transmision.proveedor_datos)
        .join(SorteoGna, SorteoGna.id == Transmision.sorteo_id)
        .where(
            Transmision.proveedor == "mux",
            Transmision.estado != EstadoTransmision.FINALIZADA,
            SorteoGna.programado_para > reloj.ahora() - timedelta(days=1),
        )
    ).all()
    db.commit()
    salida: dict[uuid.UUID, dict[str, dict[str, Any]]] = {}
    for tx_id, datos in filas:
        for senal in SENALES:
            if not datos or senal not in datos or datos[senal]["estado"] == "disabled":
                continue
            try:
                visto = adaptadores.transmisor().senal(datos[senal]["id"])
            except ErrorAdaptador as e:
                log.warning("mux_fallo", motivo=str(e))
                continue
            salida.setdefault(tx_id, {})[senal] = {**visto, "id": datos[senal]["id"], "antes": datos[senal]["aviso_en"]}
    return salida


def aplicar(db: Session, tx: Transmision, visto: dict[str, dict[str, Any]]) -> None:
    """Lo que respondió Mux. Si mientras tanto llegó un aviso, manda el aviso, que es más nuevo. Sin commit."""
    for senal, v in visto.items():
        s = (tx.proveedor_datos or {}).get(senal)
        if not s or s["id"] != v["id"] or s["aviso_en"] != v["antes"]:
            continue
        # Mux sigue diciendo «active» mientras espera a que vuelva el programa que se cayó.
        llega = v["estado"] == "active" and not s.get("cortada")
        anotar(db, tx, senal, llega, estado=v["estado"])
        if senal == "principal" and tx.estado == EstadoTransmision.EN_VIVO:
            como = {"broadcasting": "al_aire", "errored": "caida"}
            tx.destinos = [
                {**d, "estado": como.get(v["redes"][d["clave"]], "lista")} if d["clave"] in v["redes"] else d
                for d in tx.destinos
            ]


EFECTOS: dict[str, tuple[bool | None, bool, str | None]] = {
    # tipo: (¿llega video?, ¿cortada?, estado en Mux)
    "video.live_stream.connected": (None, False, None),  # entró el programa; todavía no hay video
    "video.live_stream.recording": (True, False, None),
    "video.live_stream.active": (True, False, "active"),
    "video.live_stream.disconnected": (False, True, None),
    "video.live_stream.idle": (False, False, "idle"),
    "video.live_stream.disabled": (False, False, "disabled"),
}


def recibir(db: Session, cuerpo: bytes, firma: str) -> str:
    """Un aviso de Mux. Se puede repetir o llegar en desorden: uno más viejo que el último no cambia nada."""
    secreto = config_mux().mux_secreto_avisos.get_secret_value()
    if not secreto:
        raise ErrorClover("AVISOS_SIN_CONFIGURAR", "Los avisos de video no están configurados.", 503)
    if not firma_valida(cuerpo, firma, secreto):
        raise ErrorClover("FIRMA_INVALIDA", "El aviso no viene firmado por Mux.", 401)
    try:
        aviso = json.loads(cuerpo)
        efecto = EFECTOS.get(aviso["type"])
        en = datetime.fromisoformat(aviso["created_at"])
        id_senal = aviso["data"]["id"]
        ref, _, senal = (aviso["data"].get("passthrough") or "").partition(":")
        tx_id = uuid.UUID(ref)
    except (ValueError, KeyError, TypeError, AttributeError):
        return "ignorado"
    if efecto is None or senal not in SENALES or en.tzinfo is None:
        return "ignorado"
    tx = db.scalar(select(Transmision).where(Transmision.id == tx_id).with_for_update())
    s = (tx.proveedor_datos or {}).get(senal) if tx else None
    if tx is None or not s or s["id"] != id_senal or tx.estado == EstadoTransmision.FINALIZADA:
        return "ignorado"
    if s["aviso_en"] and en <= datetime.fromisoformat(s["aviso_en"]):
        return "repetido"
    llega, cortada, estado = efecto
    cambios = {"cortada": cortada, "aviso_en": en.isoformat(), **({"estado": estado} if estado else {})}
    anotar(db, tx, senal, s["recibe"] if llega is None else llega, **cambios)
    db.commit()
    return "aplicado"


# ============================================================== grabación


def al_terminar(tx: Transmision) -> dict[str, Any]:
    """La grabación queda en camino; el trabajo `guardar_grabaciones` la completa."""
    datos = copy.deepcopy(tx.proveedor_datos or {})
    datos["aire"] = [(datos.get("aire") or [None])[0], datetime.now(UTC).isoformat()]
    tx.proveedor_datos = datos
    return {"estado": "procesando", "duracion_segundos": None, "huella": None}


def _tramo(a: dict[str, Any]) -> tuple[datetime, datetime]:
    empieza = [datetime.fromisoformat(r["started_at"]) for r in a.get("recording_times") or [] if r.get("started_at")]
    desde = min(empieza) if empieza else datetime.fromtimestamp(int(a["created_at"]), UTC)
    return desde, desde + timedelta(seconds=float(a.get("duration") or 0))


def _buscar(datos: dict[str, Any]) -> tuple[list[dict[str, Any]], bool]:
    """Los archivos listos de lo que salió al aire, el que más cubre primero, y si falta alguno por terminar."""
    aire_desde, aire_hasta = (datetime.fromisoformat(x) for x in datos["aire"])
    listos, faltan = [], False
    for senal in SENALES:
        for a in adaptadores.transmisor().grabaciones(datos[senal]["id"]) if senal in datos else []:
            if a.get("status") == "errored":
                continue
            if a.get("status") != "ready" or a.get("is_live"):
                faltan = True  # todavía no se sabe cuánto dura
                continue
            desde, hasta = _tramo(a)
            al_aire = (min(hasta, aire_hasta) - max(desde, aire_desde)).total_seconds()
            if al_aire <= 0:
                continue  # es de una prueba
            archivo = next(
                (f for f in (a.get("static_renditions") or {}).get("files") or [] if f["ext"] == "mp4"), None
            )
            if archivo is None or archivo.get("status") == "preparing":
                faltan = True
            elif archivo.get("status") == "ready":
                ver = a["playback_ids"][0]["id"]
                listos.append(
                    {
                        "senal": senal,
                        "ref": a["id"],
                        "enlace": url_archivo(ver, archivo["name"]),
                        "duracion_segundos": round(float(a["duration"])),
                        "al_aire": al_aire,
                    }
                )
    listos.sort(key=lambda x: -x["al_aire"])
    return listos, faltan


def guardar_grabaciones(db: Session) -> int:
    """Trabajo: cierra las señales de lo que terminó y guarda la grabación con la huella del archivo."""
    ids = list(
        db.scalars(
            select(Transmision.id).where(
                Transmision.proveedor == "mux",
                Transmision.estado == EstadoTransmision.FINALIZADA,
                Transmision.grabacion["estado"].as_string() == "procesando",
            )
        )
    )
    hechas = 0
    for tx_id in ids:
        try:
            hechas += _guardar(db, tx_id)
        except ErrorAdaptador as e:
            db.rollback()
            log.warning("mux_fallo", motivo=str(e), transmision=str(tx_id))
    return hechas


def _guardar(db: Session, tx_id: uuid.UUID) -> int:
    tx = db.get_one(Transmision, tx_id)
    datos = copy.deepcopy(tx.proveedor_datos or {})
    if not datos.get("cerradas"):
        db.commit()  # nada queda bloqueado mientras Mux responde
        for senal in SENALES:
            if senal in datos:
                adaptadores.transmisor().cerrar(datos[senal]["id"])
        tx.proveedor_datos = {**datos, "cerradas": True}
    db.commit()
    lleva = datetime.now(UTC) - datetime.fromisoformat(datos["aire"][1])
    archivos, faltan = _buscar(datos)
    if lleva < (ESPERA_ARCHIVO if faltan else ESPERA_APARECER) and (faltan or not archivos) and _tiene(datos):
        return 0
    for a in archivos:
        del a["al_aire"]
        a["huella"], a["bytes"] = adaptadores.transmisor().huella(a["enlace"])
    _cerrar_grabacion(db, tx_id, archivos)
    return 1


def _tiene(datos: dict[str, Any]) -> bool:
    return any(s in datos for s in SENALES)


def _cerrar_grabacion(db: Session, tx_id: uuid.UUID, archivos: list[dict[str, Any]]) -> None:
    from app.modulos.transparencia import transmision

    tx = db.scalar(
        select(Transmision).where(Transmision.id == tx_id).with_for_update().execution_options(populate_existing=True)
    )
    if tx is None or (tx.grabacion or {}).get("estado") != "procesando":
        db.rollback()
        return
    s, rifa = db.get_one(SorteoGna, tx.sorteo_id), db.get_one(Rifa, tx.rifa_id)
    if not archivos:
        tx.grabacion = {**(tx.grabacion or {}), "estado": "sin_grabacion", "guardada_hasta": None}
        transmision._evento(db, tx, "sin_grabacion", "No quedó grabación: no llegó video mientras estuvo al aire")
        auditoria.registrar(db, "transparencia.sin_grabacion", "rifa", rifa.codigo, None, {"intento": s.intento})
        db.commit()
        return
    primera = archivos[0]
    tx.grabacion = {
        **(tx.grabacion or {}),
        "estado": "lista",
        **{k: primera[k] for k in ("duracion_segundos", "huella", "ref", "enlace")},
        "archivos": archivos,
    }
    transmision.sellar_grabacion(db, rifa, s, tx)
    transmision._evento(db, tx, "grabacion_guardada", "Grabación guardada con su huella")
    auditoria.registrar(
        db,
        "transparencia.grabacion_guardada",
        "rifa",
        rifa.codigo,
        None,
        {"intento": s.intento, "huellas": [a["huella"] for a in archivos]},
    )
    db.commit()
