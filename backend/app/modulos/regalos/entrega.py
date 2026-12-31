"""De «te salió el regalo» a «me llegó»: datos, prueba, confirmación, plazos y freno.

La plata y el regalo van directo del rifador a la persona. Clover guarda los datos de entrega solo para eso y los borra
a los 30 días; el rifador los ve únicamente mientras debe entregar, y queda en la bitácora que los abrió.
"""

import re
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.dinero import formato_pesos
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.seguridad import huella
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.regalos import comun, lector, servicio
from app.modulos.regalos.comun import iso, parametro
from app.modulos.regalos.modelos import (
    GANADOR_FINAL,
    MAQUINA_GANADOR,
    EstadoGanador,
    EstadoPrueba,
    FrenoRegalo,
    Ganador,
    InformacionReclamo,
    Prueba,
    Ronda,
    TipoRegalo,
)
from app.modulos.rifadores.modelos import CuentaBancaria
from app.modulos.rifadores.servicio import huella_de_cuenta

G = EstadoGanador
RELOJ_ADELANTADO = timedelta(minutes=15)
PROPOSITO_PRUEBA, PROPOSITO_RECLAMO = lector.PROPOSITO, "reclamo_regalo"
MOTIVOS_NO_LLEGO = {
    "no_veo": "No veo la plata o el regalo",
    "llego_menos": "Llegó menos",
    "datos_mal": "Los datos quedaron mal",
    "otra": "Otra cosa",
}


# ---- Buscar y cambiar ----------------------------------------


def bloquear(db: Session, codigo: str, ganador_id: uuid.UUID) -> tuple[Ronda, Ganador]:
    """Siempre primero la ronda y luego la persona: así dos cambios a la vez no se traban."""
    r = servicio.por_codigo(db, codigo, bloquear=True)
    g = db.scalar(
        select(Ganador)
        .where(Ganador.id == ganador_id, Ganador.ronda_id == r.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if g is None:
        raise NoEncontrado("No encontramos a esa persona en este regalo.", "GANADOR_NO_ENCONTRADO")
    return r, g


def del_ganador(db: Session, usuario: Usuario, codigo: str) -> tuple[Ronda, Ganador]:
    r = servicio.por_codigo(db, codigo)
    id_ = db.scalar(select(Ganador.id).where(Ganador.ronda_id == r.id, Ganador.usuario_id == usuario.id))
    if id_ is None:
        raise NoEncontrado("Este regalo no te salió a ti.", "GANADOR_NO_ENCONTRADO")
    return bloquear(db, codigo, id_)


def del_rifador(db: Session, rifador: Usuario, codigo: str, ganador_id: uuid.UUID) -> tuple[Ronda, Ganador]:
    servicio.propia(db, rifador, codigo)
    return bloquear(db, codigo, ganador_id)


def cambiar(db: Session, r: Ronda, g: Ganador, hacia: EstadoGanador, actor: Any, datos: dict[str, Any] | None = None):
    desde = g.estado
    MAQUINA_GANADOR.validar(desde, hacia)
    g.estado = hacia
    _anunciar(db, r, g, f"entrega_{hacia}", actor, {"desde": desde, **(datos or {})})
    db.flush()


def _anunciar(db: Session, r: Ronda, g: Ganador, que: str, actor: Any = None, datos: dict[str, Any] | None = None):
    base = {"ganador_id": str(g.id), "usuario_id": str(g.usuario_id), "puesto": g.puesto, **(datos or {})}
    servicio.anunciar(db, r, que, actor, base)


def a_persona(db: Session, r: Ronda, g: Ganador, motivo: str) -> None:
    g.persona_motivo, g.persona_desde = motivo, reloj.ahora()
    g.persona_vence_en = g.persona_desde + timedelta(days=int(parametro(db, "regalo_dias_persona")))
    _anunciar(db, r, g, "a_una_persona", None, {"motivo": motivo, "vence": iso(g.persona_vence_en)})


def sin_persona(g: Ganador) -> None:
    g.persona_motivo = g.persona_desde = g.persona_vence_en = None


def cerrar(db: Session, r: Ronda, g: Ganador, quien: str, actor: Any, datos: dict[str, Any] | None = None) -> None:
    cambiar(db, r, g, G.CUMPLIDO, actor, {"quien": quien, **(datos or {})})
    _al_final(db, g, quien)
    sin_persona(g)
    ultima = select(Prueba.mostrar_en_canal).where(Prueba.ganador_id == g.id).order_by(Prueba.subida_en.desc())
    if db.scalar(ultima.limit(1)):
        una = comun.que_es(r.tipo, 1, r.valor, r.descripcion)
        _anunciar(db, r, g, "entrega_para_mostrar", actor, {"alias": g.alias, "regalo_de_uno": una, "quien": quien})
    servicio.recalcular(db, r)


def _al_final(db: Session, g: Ganador, quien: str) -> None:
    g.cerrado_en, g.cerrado_por = reloj.ahora(), quien
    if g.datos is not None:
        g.datos_borrar_en = g.cerrado_en + timedelta(days=int(parametro(db, "regalo_dias_borrar_datos")))


# ---- La persona deja sus datos ----------------------------------------


def _mal(campo: str, mensaje: str) -> ErrorClover:
    return ErrorClover("REGALO_DATOS", mensaje, 422, detalles={"campo": campo})


def _texto(datos: dict[str, Any], campo: str, minimo: int, mensaje: str) -> str:
    t = " ".join(str(datos.get(campo) or "").split())
    if len(t) < minimo:
        raise _mal(campo, mensaje)
    return t


def _limpiar_datos(tipo: str, datos: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """(lo que ve el rifador, cómo se muestra tapado en el resto de Clover)."""
    if tipo == TipoRegalo.BONO:
        correo = _texto(datos, "correo", 6, "Escribe tu correo.")
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", correo):
            raise _mal("correo", "Revisa el correo: le falta algo.")
        usuario, dominio = correo.split("@")
        return {"correo": correo}, f"Correo {usuario[0]}***@{dominio}"
    if tipo == TipoRegalo.PRODUCTO:
        limpio = {
            "direccion": _texto(datos, "direccion", 8, "Escribe la dirección completa."),
            "ciudad": _texto(datos, "ciudad", 3, "Elige la ciudad."),
        }
        if datos.get("talla"):
            limpio["talla"] = _texto(datos, "talla", 1, "Elige la talla.")
        return limpio, f"Envío a {limpio['ciudad']}"
    medio = datos.get("medio")
    titular = _texto(datos, "titular", 5, "Escribe el nombre de quien es la cuenta.")
    if medio in ("nequi", "daviplata"):
        numero = re.sub(r"\D", "", str(datos.get("numero") or ""))
        if len(numero) != 10 or numero[0] != "3":
            falta = f" Te faltan {10 - len(numero)}." if len(numero) < 10 else ""
            raise _mal("numero", f"Son 10 números y empieza por 3.{falta}")
        nombre = {"nequi": "Nequi", "daviplata": "Daviplata"}[medio]
        return {"medio": medio, "numero": numero, "titular": titular}, f"{nombre} terminado en {numero[-2:]}"
    if medio == "llave":
        llave = _texto(datos, "llave", 4, "Escribe tu llave Bre-B.")
        return {"medio": medio, "llave": llave, "titular": titular}, f"Llave {llave[:2]}***"
    if medio == "cuenta":
        numero = re.sub(r"\D", "", str(datos.get("numero") or ""))
        if not 6 <= len(numero) <= 20:
            raise _mal("numero", "Revisa el número de la cuenta.")
        banco = _texto(datos, "banco", 3, "Elige el banco.")
        if datos.get("tipo_cuenta") not in ("ahorros", "corriente"):
            raise _mal("tipo_cuenta", "Elige ahorros o corriente.")
        documento = re.sub(r"[\s.\-]", "", str(datos.get("documento") or "")).upper()
        if not re.fullmatch(r"[A-Z0-9]{5,15}", documento):
            raise _mal("documento", "Escribe el número de documento del titular. El banco lo pide.")
        limpio = {"medio": medio, "banco": banco, "tipo_cuenta": datos["tipo_cuenta"], "numero": numero}
        limpio["documento"] = documento
        return {**limpio, "titular": titular}, f"{banco} terminado en {numero[-4:]}"
    raise _mal("medio", "Elige Nequi, Daviplata, llave o cuenta.")


def dejar_datos(db: Session, usuario: Usuario, codigo: str, datos: dict[str, Any]) -> Ganador:
    r, g = del_ganador(db, usuario, codigo)
    if g.estado not in (G.POR_DATOS, G.POR_ENTREGAR, G.ATRASADO):
        raise Conflicto("REGALO_DATOS_CERRADOS", "Ya no se pueden cambiar tus datos.", detalles={"estado": g.estado})
    if g.estado == G.POR_DATOS and reloj.ahora() > g.datos_vence_en:
        raise Conflicto("REGALO_DATOS_VENCIDOS", "Pasó el plazo para dejar tus datos. Elegimos a otra persona.")
    if datos.get("autoriza") is not True:
        raise _mal("autoriza", "Autoriza que el rifador use estos datos solo para entregarte el regalo.")
    limpio, tapado = _limpiar_datos(r.tipo, datos)
    if "numero" in limpio:
        nombre_banco = limpio.get("banco") or str(limpio["medio"])
        misma = db.scalar(
            select(CuentaBancaria.id).where(
                CuentaBancaria.rifador_id == r.rifador_id,
                CuentaBancaria.huella_numero == huella_de_cuenta(nombre_banco, limpio["numero"]),
            )
        )
        if misma is not None:
            raise _mal("numero", "Esa cuenta es de quien hace la rifa. Escribe una cuenta tuya.")
    primera = g.estado == G.POR_DATOS
    g.datos, g.datos_tapados, g.datos_en = limpio, tapado, reloj.ahora()
    if primera:
        g.entrega_vence_en = comun.fin_del_dia(g.datos_en, int(parametro(db, "regalo_dias_entrega")))
        cambiar(db, r, g, G.POR_ENTREGAR, usuario, {"entrega_hasta": iso(g.entrega_vence_en)})
    else:
        _anunciar(db, r, g, "datos_cambiados", usuario)
    db.commit()
    return g


def ver_datos(db: Session, rifador: Usuario, codigo: str, ganador_id: uuid.UUID) -> dict[str, Any]:
    """El rifador los ve mientras debe entregar. Cada vez queda en la bitácora, sin los datos."""
    r, g = del_rifador(db, rifador, codigo, ganador_id)
    if g.datos is None or g.estado not in (G.POR_ENTREGAR, G.ATRASADO, G.EN_REVISION):
        raise Conflicto(
            "REGALO_SIN_DATOS",
            f"{g.alias} no ha dejado sus datos." if g.estado == G.POR_DATOS else "Estos datos ya no se muestran.",
            detalles={"estado": g.estado},
        )
    auditoria.registrar(db, "regalo.datos_vistos", "regalo", r.codigo, rifador, {"ganador_id": str(g.id)})
    db.commit()
    return {
        "alias": g.alias,
        "que": comun.que_es(r.tipo, 1, r.valor, r.descripcion),
        "datos": g.datos,
        "nota": "Úsalos solo para este regalo. Los borramos 30 días después.",
    }


# ---- El rifador sube la prueba ----------------------------------------


def _leer(db: Session, r: Ronda, g: Ganador, rifador: Usuario, ref: str) -> tuple[dict[str, Any] | None, list, str]:  # type: ignore[type-arg]
    ref = (ref or "").strip()
    if not ref:
        raise ErrorClover("PRUEBA_REQUERIDA", "Sube una foto, un video o el comprobante.", 422)
    archivo = archivos.validar_referencia(db, ref, rifador.id, {PROPOSITO_PRUEBA})
    marca = archivo.sha256 if archivo is not None else huella(ref)
    con_valor = r.tipo != TipoRegalo.PRODUCTO
    esperado = lector.Esperado(r.tipo, r.valor if con_valor else None, g.datos_tapados, g.datos)
    leida = lector.lector().leer(db, ref, archivo, esperado)
    minimo = int(parametro(db, "regalo_legible_minimo_pb"))
    # El mismo pago recortado o vuelto a capturar es otro archivo, pero trae la misma referencia.
    misma = [Prueba.huella_archivo == marca]
    if leida is not None and leida.referencia:
        misma.append(Prueba.lectura["referencia"].astext == leida.referencia)
    repetida = db.scalar(select(Prueba.id).where(or_(*misma), Prueba.ganador_id != g.id).limit(1))
    chequeos: list[dict[str, Any]] = []

    def anotar(codigo: str, texto: str, cumplido: bool, si_no: str) -> None:
        chequeos.append({"codigo": codigo, "texto": texto if cumplido else si_no, "cumplido": cumplido})

    anotar(
        "legible",
        "Se puede leer",
        leida is not None and leida.legible_pb >= minimo,
        "Los videos los mira una persona de Clover"
        if lector.es_video(archivo)
        else "No pudimos leer la prueba"
        if leida is None
        else "Se lee con dificultad",
    )
    if leida is not None and leida.sin_terminar:
        anotar("hecha", "", False, "El envío todavía no está hecho")
    if con_valor:
        valor = leida.valor if leida else None
        dice = f"Leímos {formato_pesos(valor)}" if valor is not None else "No vemos el valor"
        anotar(
            "valor",
            f"Dice {formato_pesos(r.valor)}",
            valor == r.valor,
            f"{dice} y el regalo es de {formato_pesos(r.valor)}",
        )
    # En un bono no: el correo o el código pueden no salir en la imagen que manda el rifador.
    if r.tipo != TipoRegalo.BONO and g.datos_tapados:
        anotar(
            "destino",
            f"Llegó a {g.datos_tapados}" if r.tipo == TipoRegalo.DINERO else g.datos_tapados,
            leida is not None and leida.destino == g.datos_tapados,
            f"No vemos que haya llegado a {g.datos_tapados}"
            if r.tipo == TipoRegalo.DINERO
            else f"No vemos el {g.datos_tapados.lower()[:5]}{g.datos_tapados[5:]}",
        )
    # El comprobante puede traer solo el día: se compara por día, en hora de Colombia.
    dia = leida.cuando if leida else None
    # Un pago no puede tener una hora que todavía no llega. El margen es por si el reloj del banco va adelantado.
    futura = leida is not None and leida.fecha is not None and leida.fecha > reloj.ahora() + RELOJ_ADELANTADO
    anotar(
        "fecha",
        "Es de después de la elección",
        dia is not None and not futura and dia >= reloj.en_zona(g.elegido_en).date(),
        "No vemos la fecha"
        if dia is None
        else "Tiene una hora que todavía no ha llegado"
        if futura
        else "La fecha no es posterior a la elección",
    )
    anotar("no_repetida", "No se usó en otro regalo", repetida is None, "Esta prueba ya se usó en otro regalo")
    lectura = None
    if leida is not None:
        lectura = {
            "legible_pb": leida.legible_pb,
            "valor": leida.valor,
            "fecha": iso(leida.fecha),
            "destino": leida.destino,
            "dia": leida.cuando.isoformat() if leida.cuando else None,
            "referencia": leida.referencia,
        }
    return lectura, chequeos, marca


def _leer_antes(db: Session, rifador: Usuario, ref: str) -> None:
    """Leer una foto toma un par de segundos: se hace antes de bloquear el regalo, y después ya está leída."""
    archivo = archivos.validar_referencia(db, (ref or "").strip(), rifador.id, {PROPOSITO_PRUEBA})
    lector.lector().leer(db, (ref or "").strip(), archivo, lector.Esperado("", None, None, None))
    db.commit()


_POR_PROBAR = (G.POR_ENTREGAR, G.ATRASADO, G.EN_REVISION)


def _exigir_por_probar(g: Ganador) -> None:
    if g.estado not in _POR_PROBAR:
        texto = "Primero debe dejar sus datos." if g.estado == G.POR_DATOS else "Este regalo ya tiene su prueba."
        raise Conflicto("REGALO_PRUEBA_NO_TOCA", texto, detalles={"estado": g.estado})
    if g.persona_motivo == "no_llego":
        raise Conflicto("REGALO_EN_CLOVER", "Una persona de Clover está resolviendo este regalo.")


def leer_prueba(db: Session, rifador: Usuario, codigo: str, ganador_id: uuid.UUID, ref: str) -> dict[str, Any]:
    """Lo que el sistema lee, antes de guardar: así el rifador puede subir otra."""
    _leer_antes(db, rifador, ref)
    r, g = del_rifador(db, rifador, codigo, ganador_id)
    _exigir_por_probar(g)
    lectura, chequeos, _ = _leer(db, r, g, rifador, ref)
    return {"coincide": all(c["cumplido"] for c in chequeos), "lectura": lectura, "chequeos": chequeos}


def subir_prueba(
    db: Session, rifador: Usuario, codigo: str, ganador_id: uuid.UUID, ref: str, mostrar: bool = False
) -> Prueba:
    _leer_antes(db, rifador, ref)
    r, g = del_rifador(db, rifador, codigo, ganador_id)
    _exigir_por_probar(g)
    lectura, chequeos, marca = _leer(db, r, g, rifador, ref)
    coincide = all(c["cumplido"] for c in chequeos)
    ahora = reloj.ahora()
    p = Prueba(
        id=uuid.uuid4(),
        ganador_id=g.id,
        archivo_ref=ref.strip(),
        huella_archivo=marca,
        lectura=lectura,
        chequeos=chequeos,
        estado=EstadoPrueba.COINCIDE if coincide else EstadoPrueba.A_PERSONA,
        mostrar_en_canal=mostrar,
        subida_en=ahora,
    )
    db.add(p)
    if g.a_tiempo is None:  # cuenta la primera prueba, no el arreglo
        g.a_tiempo = g.atrasado_en is None and g.entrega_vence_en is not None and ahora <= g.entrega_vence_en
    if coincide:
        enviado(db, r, g, rifador)
    else:
        mal = [c["codigo"] for c in chequeos if not c["cumplido"]]
        if g.estado != G.EN_REVISION:
            cambiar(db, r, g, G.EN_REVISION, rifador, {"motivo": "prueba", "fallan": mal})
        g.arreglo_vence_en = None
        a_persona(db, r, g, "prueba_repetida" if "no_repetida" in mal else "prueba_no_coincide")
    db.commit()
    return p


def enviado(db: Session, r: Ronda, g: Ganador, actor: Any) -> None:
    g.enviado_en = reloj.ahora()
    g.confirmar_vence_en = comun.fin_del_dia(g.enviado_en, int(parametro(db, "regalo_dias_confirmar")))
    g.arreglo_vence_en = g.ultimo_plazo_en = None
    sin_persona(g)
    cambiar(db, r, g, G.ENVIADO, actor, {"confirmar_hasta": iso(g.confirmar_vence_en)})


def responder(db: Session, rifador: Usuario, codigo: str, ganador_id: uuid.UUID, texto: str) -> Ganador:
    """La versión del rifador cuando la persona dice que no le llegó."""
    r, g = del_rifador(db, rifador, codigo, ganador_id)
    if g.estado != G.EN_REVISION:
        raise Conflicto("REGALO_SIN_RECLAMO", "Este regalo no está por aclarar.", detalles={"estado": g.estado})
    limpio = (texto or "").strip()
    if len(limpio) < 10:
        raise ErrorClover("EXPLICACION_REQUERIDA", "Cuenta qué pasó con al menos 10 caracteres.", 422)
    g.respuesta_rifador, g.respuesta_en = limpio[:500], reloj.ahora()
    _anunciar(db, r, g, "respuesta_del_rifador", rifador)
    db.commit()
    return g


# ---- La persona confirma o dice que no llegó ----------------------------------------


def confirmar(db: Session, usuario: Usuario, codigo: str, mensaje: str | None, mostrar: bool) -> Ganador:
    r, g = del_ganador(db, usuario, codigo)
    if g.estado == G.CUMPLIDO:
        return g  # tocar dos veces no cambia nada
    if g.estado not in (G.ENVIADO, G.EN_REVISION, G.ATRASADO) or g.datos is None:
        raise Conflicto("REGALO_SIN_ENVIAR", "Todavía no te lo han enviado.", detalles={"estado": g.estado})
    if g.a_tiempo is None:
        g.a_tiempo = g.atrasado_en is None
    g.agradecimiento = (mensaje or "").strip()[:200] or None
    g.agradecimiento_publico = bool(mostrar and g.agradecimiento)
    cerrar(db, r, g, "ganador", usuario)
    db.commit()
    return g


def no_llego(db: Session, usuario: Usuario, codigo: str, motivo: str, detalle: str | None, ref: str | None) -> Ganador:
    """Desde `enviado` abre el reclamo. Si ya está abierto, lo que mande se agrega a ese mismo."""
    r, g = del_ganador(db, usuario, codigo)
    if _reclamo_abierto(g):
        if ((detalle or "").strip() or None, ref) == (g.reclamo_detalle, g.reclamo_ref):
            return g  # tocar dos veces no cambia nada
        _agregar(db, r, g, usuario, detalle, ref)
        db.commit()
        return g
    if g.estado != G.ENVIADO:
        raise Conflicto("REGALO_SIN_ENVIAR", "Solo puedes avisar cuando ya lo enviaron.", detalles={"estado": g.estado})
    if motivo not in MOTIVOS_NO_LLEGO:
        raise ErrorClover("MOTIVO_INVALIDO", "Elige qué pasó.", 422, detalles={"opciones": list(MOTIVOS_NO_LLEGO)})
    limpio = (detalle or "").strip()
    if motivo == "otra" and len(limpio) < 10:
        raise ErrorClover("MOTIVO_REQUERIDO", "Cuéntanos qué pasó con al menos 10 caracteres.", 422)
    if len(limpio) > 200:
        raise ErrorClover("DETALLE_LARGO", "Escribe máximo 200 caracteres.", 422)
    archivos.validar_referencia(db, ref, usuario.id, {PROPOSITO_RECLAMO})
    ahora = reloj.ahora()
    g.reclamos += 1
    g.reclamo_motivo, g.reclamo_detalle, g.reclamo_ref, g.reclamo_en = motivo, limpio or None, ref, ahora
    g.respuesta_rifador = g.respuesta_en = g.confirmar_vence_en = None
    g.arreglo_vence_en = ahora + timedelta(days=int(parametro(db, "regalo_dias_arreglo")))
    cambiar(db, r, g, G.EN_REVISION, usuario, {"motivo": motivo, "arreglar_hasta": iso(g.arreglo_vence_en)})
    if g.reclamos > 1:  # ya se intentó arreglar: no se le da otra vuelta
        a_persona(db, r, g, "no_llego")
    db.commit()
    return g


def _reclamo_abierto(g: Ganador) -> bool:
    return g.estado == G.EN_REVISION and g.reclamo_en is not None


def informacion(db: Session, g: Ganador) -> list[InformacionReclamo]:
    q = select(InformacionReclamo).where(InformacionReclamo.ganador_id == g.id)
    return list(db.scalars(q.order_by(InformacionReclamo.agregada_en, InformacionReclamo.id)))


def informacion_quedan(db: Session, g: Ganador) -> int:
    """Cuántas veces más puede agregar información a este reclamo. 0: no hay reclamo abierto o ya usó todas."""
    if not _reclamo_abierto(g):
        return 0
    usadas = db.scalar(
        select(func.count())
        .select_from(InformacionReclamo)
        .where(InformacionReclamo.ganador_id == g.id, InformacionReclamo.reclamo == g.reclamos)
    )
    return max(0, int(parametro(db, "regalo_informacion_maximo")) - int(usadas or 0))


def agregar_informacion(db: Session, usuario: Usuario, codigo: str, texto: str | None, ref: str | None) -> Ganador:
    """Algo más sobre un regalo que ya está en revisión: lo ven el rifador y la persona de Clover."""
    r, g = del_ganador(db, usuario, codigo)
    if not _reclamo_abierto(g):
        raise Conflicto("REGALO_SIN_RECLAMO", "Este regalo no está por aclarar.", detalles={"estado": g.estado})
    _agregar(db, r, g, usuario, texto, ref)
    db.commit()
    return g


def _agregar(db: Session, r: Ronda, g: Ganador, usuario: Usuario, texto: str | None, ref: str | None) -> None:
    limpio, ref = (texto or "").strip() or None, (ref or "").strip() or None
    if limpio is None and ref is None:
        raise ErrorClover("INFORMACION_REQUERIDA", "Escribe algo o agrega una foto.", 422)
    if limpio is not None and len(limpio) > 500:
        raise ErrorClover("DETALLE_LARGO", "Escribe máximo 500 caracteres.", 422)
    ultima = next(iter(informacion(db, g)[-1:]), None)
    if ultima is not None and (ultima.reclamo, ultima.texto, ultima.archivo_ref) == (g.reclamos, limpio, ref):
        return  # el mismo envío repetido no gasta otra
    if informacion_quedan(db, g) == 0:
        maximo = int(parametro(db, "regalo_informacion_maximo"))
        raise Conflicto(
            "INFORMACION_LIMITE",
            f"Ya agregaste información {maximo} veces. Con eso resolvemos tu caso.",
            detalles={"maximo": maximo},
        )
    archivos.validar_referencia(db, ref, usuario.id, {PROPOSITO_RECLAMO})
    i = InformacionReclamo(
        id=uuid.uuid4(),
        ganador_id=g.id,
        reclamo=g.reclamos,
        texto=limpio,
        archivo_ref=ref,
        agregada_en=reloj.ahora(),
    )
    db.add(i)
    db.flush()
    _anunciar(db, r, g, "informacion_agregada", usuario, {"informacion_id": str(i.id), "con_archivo": ref is not None})


# ---- Plazos: el trabajo diario ----------------------------------------


def vigilar(db: Session) -> int:
    """Recuerda, vence, frena, cierra y borra datos. Se puede correr las veces que sea."""
    ahora = reloj.ahora()
    vivos = (
        select(Ganador.id, Ronda.codigo)
        .join(Ronda, Ronda.id == Ganador.ronda_id)
        .where(
            or_(
                Ganador.estado.not_in(list(GANADOR_FINAL)),
                Ganador.datos.is_not(None) & (Ganador.datos_borrar_en <= ahora),
            )
        )
        .order_by(Ganador.elegido_en)
    )
    filas = db.execute(vivos).all()
    db.commit()
    hechos = 0
    for id_, codigo in filas:
        r, g = bloquear(db, codigo, id_)
        hechos += _al_dia(db, r, g)
        db.commit()
    return hechos


def _al_dia(db: Session, r: Ronda, g: Ganador) -> bool:
    ahora = reloj.ahora()
    if g.estado in GANADOR_FINAL:
        if g.datos is None or g.datos_borrar_en is None or g.datos_borrar_en > ahora:
            return False
        g.datos, g.datos_borrados_en = None, ahora
        auditoria.registrar(db, "regalo.datos_borrados", "regalo", r.codigo, None, {"ganador_id": str(g.id)})
        return True
    if g.estado == G.POR_DATOS:
        return _sin_datos(db, r, g)
    if g.estado == G.POR_ENTREGAR and g.entrega_vence_en is not None and ahora > g.entrega_vence_en:
        g.atrasado_en, g.a_tiempo = ahora, False
        cambiar(db, r, g, G.ATRASADO, None, {"vencio": iso(g.entrega_vence_en)})
        frenar(db, r, g)
        return _recordar_atraso(db, r, g) or True
    if g.estado == G.POR_ENTREGAR and _toca_recordar(
        db, g.entrega_vence_en, g.datos_en, g.entrega_recordada_para, "regalo_aviso_entrega_dias_antes"
    ):
        g.entrega_recordada_para = g.entrega_vence_en
        _anunciar(db, r, g, "plazo_de_entrega_cerca", None, {"hasta": iso(g.entrega_vence_en)})
        return True
    if g.estado == G.ATRASADO:
        return _recordar_atraso(db, r, g)
    if g.estado == G.ENVIADO and g.confirmar_vence_en is not None and ahora > g.confirmar_vence_en:
        cerrar(db, r, g, "sistema", None, {"motivo": "no_respondio"})
        return True
    if g.estado == G.ENVIADO and _toca_recordar(
        db, g.confirmar_vence_en, g.enviado_en, g.confirmar_recordado_para, "regalo_aviso_confirmar_dias_antes"
    ):
        g.confirmar_recordado_para = g.confirmar_vence_en
        _anunciar(db, r, g, "recordar_confirmar", None, {"hasta": iso(g.confirmar_vence_en)})
        return True
    if (
        g.estado == G.EN_REVISION
        and g.persona_desde is None
        and g.arreglo_vence_en is not None
        and ahora > g.arreglo_vence_en
    ):
        a_persona(db, r, g, "no_llego")
        return True
    return False


def _toca_recordar(
    db: Session, vence: datetime | None, desde: datetime | None, recordado: datetime | None, clave: str
) -> bool:
    """El plazo se acerca y no se ha recordado. Si el plazo entero es así de corto, no: se acaba de avisar."""
    if vence is None or recordado == vence:
        return False
    empieza = vence - timedelta(days=int(parametro(db, clave)))
    return reloj.ahora() >= empieza and (desde is None or desde < empieza)


def _sin_datos(db: Session, r: Ronda, g: Ganador) -> bool:
    ahora = reloj.ahora()
    if ahora > g.datos_vence_en:
        cambiar(db, r, g, G.VENCIDO, None, {"motivo": "sin_datos"})
        _al_final(db, g, "sistema")
        puesto = servicio.siguiente_puesto(r)
        if puesto is not None:
            servicio.nuevo_ganador(db, r, puesto, en_lugar_de=g)
        servicio.recalcular(db, r)
        return True
    dias = [int(x) for x in parametro(db, "regalo_recordar_datos_dias")]
    pasados = sum(1 for d in dias if ahora >= g.elegido_en + timedelta(days=d))
    if 1 + pasados > g.avisos_datos:
        g.avisos_datos = 1 + pasados
        _anunciar(db, r, g, "recordar_datos", None, {"aviso": g.avisos_datos, "hasta": iso(g.datos_vence_en)})
        return True
    return False


def _recordar_atraso(db: Session, r: Ronda, g: Ganador) -> bool:
    """Un recordatorio al día, tres en total; después lo ve una persona."""
    assert g.atrasado_en is not None
    ahora, dias = reloj.ahora(), int(parametro(db, "regalo_dias_atraso_persona"))
    if g.ultimo_plazo_en is not None:
        if ahora <= g.ultimo_plazo_en or g.persona_desde is not None:
            return False
        a_persona(db, r, g, "ultimo_plazo_vencido")
        return True
    van = (ahora - g.atrasado_en).days
    if van >= dias:
        if g.persona_desde is not None:
            return False
        a_persona(db, r, g, "atrasado")
        return True
    if van + 1 > g.recordatorios:
        g.recordatorios, g.recordado_en = van + 1, ahora
        _anunciar(db, r, g, "recordar_entrega", None, {"aviso": g.recordatorios, "de": dias})
        return True
    return False


# ---- Freno ----------------------------------------


def frenar(db: Session, r: Ronda, g: Ganador) -> None:
    if db.scalar(select(FrenoRegalo.id).where(FrenoRegalo.ganador_id == g.id)) is not None:
        return
    db.add(FrenoRegalo(id=uuid.uuid4(), ganador_id=g.id, rifador_id=r.rifador_id, desde=reloj.ahora()))
    _anunciar(db, r, g, "freno_puesto")


def frenos_de(db: Session, rifador_id: uuid.UUID) -> list[tuple[FrenoRegalo, Ganador, Ronda]]:
    filas = db.execute(
        select(FrenoRegalo, Ganador, Ronda)
        .join(Ganador, Ganador.id == FrenoRegalo.ganador_id)
        .join(Ronda, Ronda.id == Ganador.ronda_id)
        .where(FrenoRegalo.rifador_id == rifador_id, FrenoRegalo.levantado_en.is_(None))
        .order_by(FrenoRegalo.desde)
    ).all()
    return [(f, g, r) for f, g, r in filas]


def freno(db: Session, rifador_id: uuid.UUID) -> dict[str, str] | None:
    """Para `proveedores.registrar_freno`: no crea ni publica rifas, ni programa más regalos."""
    puestos = frenos_de(db, rifador_id)
    if not puestos:
        return None
    _, g, r = puestos[0]
    if g.estado == G.CUMPLIDO:
        mensaje = f"Entregaste tarde el regalo {r.codigo}. Una persona de Clover revisa si ya puedes crear otra vez."
    else:
        mensaje = (
            f"Te falta entregarle a {g.alias} el regalo {r.codigo}. Mientras tanto no puedes crear regalos ni rifas."
        )
    return {"codigo": "REGALO_ATRASADO", "mensaje": mensaje}


# ---- Para el perfil del rifador ----------------------------------------


def resumen(db: Session, rifador_id: uuid.UUID) -> dict[str, Any] | None:
    """«Regalos cumplidos 5 de 5 a tiempo». Cuentan los que ya se debieron entregar. None: no ha hecho ninguno."""
    filas = db.execute(
        select(Ganador.estado, Ganador.a_tiempo)
        .join(Ronda, Ronda.id == Ganador.ronda_id)
        .where(Ronda.rifador_id == rifador_id, Ganador.estado.in_([G.CUMPLIDO, G.ATRASADO]))
    ).all()
    if not filas:
        return None
    a_tiempo = sum(1 for e, bien in filas if e == G.CUMPLIDO and bien)
    return {"cumplidos": a_tiempo, "total": len(filas), "texto": f"{a_tiempo} de {len(filas)} a tiempo"}


class ImplementacionRegalos:
    """Interfaz `regalos` (core/proveedores)."""

    def resumen(self, db: Session, rifador_id: uuid.UUID) -> dict[str, Any] | None:
        return resumen(db, rifador_id)

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        return bool(
            db.scalar(
                select(
                    or_(
                        exists().where(Prueba.archivo_ref == referencia),
                        exists().where(Ganador.reclamo_ref == referencia),
                        exists().where(InformacionReclamo.archivo_ref == referencia),
                        exists().where(Ronda.foto_ref == referencia),
                    )
                )
            )
        )

    def ve_foto(self, db: Session, usuario: Usuario, referencia: str) -> bool:
        """La foto de un regalo la ve quien puede ver ese regalo."""
        from app.modulos.regalos import vistas

        return (
            db.scalar(select(Ronda.id).where(Ronda.foto_ref == referencia, vistas.los_ve(usuario)).limit(1)) is not None
        )


def publicar_mensaje(db: Session, r: Ronda, g: Ganador, texto: str, actor: Any) -> None:
    """Mensaje de Clover al rifador: el envío lo hace el módulo de avisos."""
    _anunciar(db, r, g, "mensaje_de_clover", actor)
    eventos.publicar(
        db,
        "regalo.mensaje_al_rifador",
        {
            "regalo": r.codigo,
            "rifa_codigo": servicio.rifa_de(db, r).codigo,
            "rifador_id": str(r.rifador_id),
            "ganador_id": str(g.id),
            "texto": texto,
        },
    )
