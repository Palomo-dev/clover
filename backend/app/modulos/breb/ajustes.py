"""Quién cobra cada medio, la llave de Clover y los tiempos. Todo queda en la bitácora.

Cambiar la llave a donde llega la plata pide otra persona (`breb.llave`) y, mientras tanto, sigue la anterior."""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.breb import bancos, cobros, comun
from app.modulos.breb.modelos import BrebLlave, EstadoLlave
from app.modulos.pagos import pasarela
from app.modulos.pagos.modelos import MedioPago
from app.modulos.soporte_control import escritura_nucleo

ACCION_LLAVE = "breb.llave"
_UNA = "llave"  # solo hay un pedido de cambio a la vez
_MEDIOS = ("tarjeta", "pse", "bancolombia", "nequi", "daviplata")
LIMITES = {"espera_minutos": (5, 60), "gracia_minutos": (0, 120)}
_LLAVE = re.compile(r"@[A-Za-z0-9._\-]{3,40}|\d{5,15}|[^@\s]{1,40}@[^@\s]+\.[A-Za-z]{2,}")


# ---- la llave ----------------------------------------------------------------------------------------------------


def leer_qr(contenido: bytes) -> str:
    """Lo que trae el QR que da el banco, tal cual."""
    import zxingcpp

    from app.modulos.identidad import imagen

    foto = imagen.abrir(contenido)
    leidos = {b.text.strip() for b in zxingcpp.read_barcodes(foto) if b.valid and "QR" in str(b.format).upper()}
    if len(leidos) != 1:
        raise ErrorClover("QR_SIN_LEER", "No pudimos leer el QR. Sube la imagen que da el banco, completa.", 422)
    return _qr_valido(leidos.pop())


def _qr_valido(texto: str) -> str:
    if not 10 <= len(texto) <= 1000 or not texto.isprintable():
        raise ErrorClover("QR_SIN_LEER", "Ese QR no parece de un banco.", 422)
    return texto


def nombra_la_llave(qr: str | None, llave: str) -> bool | None:
    """Ayuda a quien aprueba: un QR que no nombra la llave puede ser de otra cuenta. No se sabe con seguridad."""
    return None if qr is None else cobros.normal(llave).lstrip("@") in cobros.normal(qr)


def pedir_llave(
    db: Session, actor: Usuario, datos: dict[str, Any], codigo: str | None, detalle: str | None
) -> Aprobacion:
    return aprobaciones.pedir(db, actor, ACCION_LLAVE, _UNA, codigo, detalle, datos)


def validar_llave(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
    formato = bancos.exigir(str(datos.get("banco") or ""))
    llave = "".join(str(datos.get("llave") or "").split())
    titular = comun.una_linea(str(datos.get("titular") or ""), 120)
    final = str(datos.get("cuenta_final") or "").strip() or None
    qr = str(datos.get("qr") or "").strip() or None
    if not _LLAVE.fullmatch(llave):
        raise ErrorClover("DATOS_INVALIDOS", "Esa llave no parece completa.", 422, detalles={"campo": "llave"})
    if len(titular) < 3:
        raise ErrorClover("DATOS_INVALIDOS", "Escribe a nombre de quién está.", 422, detalles={"campo": "titular"})
    if final and not re.fullmatch(r"\d{4}", final):
        mensaje = "Escribe los últimos 4 números de la cuenta."
        raise ErrorClover("DATOS_INVALIDOS", mensaje, 422, detalles={"campo": "cuenta_final"})
    antes = cobros.llave_activa(db)
    return {
        "llave": llave,
        "titular": titular,
        "banco": formato.clave,
        "cuenta_final": final,
        "qr": _qr_valido(qr) if qr else None,
        "qr_nombra_la_llave": nombra_la_llave(qr, llave),
        "antes": antes.llave if antes else None,
    }


def al_aprobar_llave(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    ahora = reloj.ahora()
    vieja = db.scalar(select(BrebLlave).where(BrebLlave.estado == EstadoLlave.ACTIVA).with_for_update())
    if vieja is not None:
        vieja.estado, vieja.retirada_en = EstadoLlave.RETIRADA, ahora
        db.flush()
    d = ap.datos
    nueva = BrebLlave(
        llave=d["llave"],
        titular=d["titular"],
        banco=d["banco"],
        cuenta_final=d["cuenta_final"],
        qr_texto=d["qr"],
        estado=EstadoLlave.ACTIVA,
        propuesta_por=ap.pedida_por,
        propuesta_en=ap.pedida_en,
        aprobada_por=actor.id,
        aprobada_en=ahora,
    )
    db.add(nueva)
    db.flush()
    cambio = {"antes": vieja.llave if vieja else None, "ahora": nueva.llave}
    auditoria.registrar(db, "breb.llave_cambiada", "breb_llave", nueva.id, actor, cambio)
    return {"llave": nueva.llave}


# ---- quién cobra y cuánto se espera --------------------------------------------------------------------------------


def _quienes(medio: str) -> list[pasarela.Pasarela]:
    return [p for p in pasarela.activas() if p.medios is None or medio in p.medios]


def _partes(db: Session, medio: str) -> dict[str, int]:
    """De cada 100 pagos, cuántos a cada una: lo del panel o, sin él, lo de la configuración."""
    from app.core.config import obtener_settings
    from app.modulos.pagos.servicio import reparto_de

    quienes = [p.nombre for p in _quienes(medio)]
    suyo = reparto_de(db, medio) or {}
    if not any(suyo.get(n, 0) for n in quienes):
        suyo = pasarela.pesos(obtener_settings().pasarela)
    pesos = {n: suyo.get(n, 0) for n in quienes}
    total = sum(pesos.values())
    if not total:
        return pesos
    partes = {n: p * 100 // total for n, p in pesos.items()}
    partes[max(partes, key=lambda n: pesos[n])] += 100 - sum(partes.values())
    return partes


def _nombre(clave: str) -> str:
    return {"mercadopago": "Mercado Pago", "wompi": "Wompi"}.get(clave, clave.capitalize())


def _nombre_medio(medio: str) -> str:
    return {"tarjeta": "Tarjeta", "pse": "PSE", "nequi": "Nequi", "daviplata": "Daviplata"}.get(medio, "Bancolombia")


def _texto(partes: dict[str, int]) -> str:
    con = {n: p for n, p in partes.items() if p}
    if not con:
        return "Nadie lo cobra"
    if len(con) == 1:
        return f"Solo {_nombre(next(iter(con)))}"
    return " · ".join(f"{_nombre(n)} {p} %" for n, p in con.items())


def _pedido(db: Session) -> Aprobacion | None:
    return db.scalar(
        select(Aprobacion).where(Aprobacion.accion == ACCION_LLAVE, Aprobacion.estado == EstadoAprobacion.PENDIENTE)
    )


def ver(db: Session, lector: Usuario) -> dict[str, Any]:
    llave, pedido = cobros.llave_activa(db), _pedido(db)
    propio = comun.parametro(db, "pagos_reparto") or {}
    return {
        "reparto": [
            {
                "medio": m,
                "nombre": _nombre_medio(m),
                "partes": [{"pasarela": n, "nombre": _nombre(n), "porcentaje": p} for n, p in _partes(db, m).items()],
                "texto": _texto(_partes(db, m)),
                "de_la_configuracion": m not in propio,
            }
            for m in _MEDIOS
        ],
        "llave_activa": bool(comun.parametro(db, "breb_activo")),
        "se_ofrece": cobros.se_ofrece(db, 100_000),
        "falta": cobros.que_falta(db),
        "bancolombia_activo": bool(comun.parametro(db, "bancolombia_activo")),
        "llave": {
            "llave": llave.llave,
            "titular": llave.titular,
            "banco": {"clave": llave.banco, "nombre": bancos.nombre(llave.banco)},
            "cuenta_final": llave.cuenta_final,
            "qr": llave.qr_texto,
            "qr_nombra_la_llave": nombra_la_llave(llave.qr_texto, llave.llave),
            "desde": llave.aprobada_en,
            "aprobada_por": comun.quien(db, llave.aprobada_por),
        }
        if llave
        else None,
        "cambio_de_llave": aprobaciones.salida(db, pedido, lector) if pedido else None,
        "espera_minutos": int(comun.parametro(db, "breb_espera_minutos")),
        "gracia_minutos": int(comun.parametro(db, "breb_gracia_minutos")),
        "limites": {k: {"minimo": a, "maximo": b} for k, (a, b) in LIMITES.items()},
        "bancos": bancos.lista(),
    }


def _reparto_valido(pedido: dict[str, dict[str, int] | None], actual: dict[str, Any]) -> dict[str, Any]:
    """Cada medio: 100 entre las que lo cobran. None: vuelve a mandar la configuración."""
    nuevo = dict(actual)
    for medio, partes in pedido.items():
        if medio not in _MEDIOS:
            raise ErrorClover("REPARTO_INVALIDO", "Ese medio no se reparte.", 422, detalles={"medio": medio})
        if partes is None:
            nuevo.pop(medio, None)
            continue
        pueden = {p.nombre for p in _quienes(medio)}
        if set(partes) - pueden or any(not 0 <= p <= 100 for p in partes.values()) or sum(partes.values()) != 100:
            raise ErrorClover(
                "REPARTO_INVALIDO",
                f"En {_nombre_medio(medio)} las partes deben sumar 100, solo entre quienes lo cobran.",
                422,
                detalles={"medio": medio, "pasarelas": sorted(pueden)},
            )
        nuevo[medio] = partes
    return nuevo


def guardar(db: Session, actor: Usuario, datos: dict[str, Any]) -> None:
    """`datos`: solo lo que cambia. Vale para los pagos nuevos."""
    cambios: dict[str, Any] = {}
    if datos.get("reparto"):
        cambios["pagos_reparto"] = _reparto_valido(datos["reparto"], comun.parametro(db, "pagos_reparto") or {})
    for campo, (minimo, maximo) in LIMITES.items():
        if (valor := datos.get(campo)) is not None:
            if not minimo <= valor <= maximo:
                raise ErrorClover(
                    "TIEMPO_INVALIDO", f"Escoge entre {minimo} y {maximo} minutos.", 422, detalles={"campo": campo}
                )
            cambios[f"breb_{campo}"] = valor
    if (prender := datos.get("llave_activa")) is not None:
        falta = cobros.que_falta(db) if prender else []
        if falta:
            raise Conflicto(
                "BREB_SIN_LISTO", f"Todavía no se puede prender. {' '.join(falta)}", detalles={"falta": falta}
            )
        cambios["breb_activo"] = prender
    if (banco := datos.get("bancolombia_activo")) is not None:
        if banco and not _quienes(MedioPago.BANCOLOMBIA):
            raise Conflicto("MEDIO_SIN_PASARELA", "Ninguna de las pasarelas conectadas cobra por Bancolombia.")
        cambios["bancolombia_activo"] = banco
    for clave, valor in cambios.items():
        antes, ahora = escritura_nucleo.cambiar_parametro(db, clave, valor)
        if antes != ahora:
            auditoria.registrar(
                db, "configuracion.cambiada", "parametro", clave, actor, {"antes": antes, "ahora": ahora}
            )
    db.commit()
