"""Registro del jugador (Coljuegos 2025 §3.3.2.1): datos con su origen, lectura del documento, actualización cada
12 meses, exigencia antes de la primera compra y ubicación de cada compra.

Contrato para otros paquetes:
    exigir_para_comprar(db, usuario)                    # 422/409 si faltan datos o están por actualizar
    validar_ubicacion(db, ubicacion)                    # 422 si es obligatoria y no vino
    registrar_ubicacion(db, etapa, reserva_id, pago_id, usuario_id, ubicacion)   # no hace commit
    trabajo_purgar_lecturas(db) -> int                  # fotos y lecturas vencidas
"""

import re
import uuid
from datetime import date, datetime, timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.config import obtener_settings
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.acceso.servicio import normalizar_destino
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.almacen import almacen_actual
from app.modulos.archivos.modelos import Archivo, PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.identidad.lados import anotar_rechazo
from app.modulos.jugadores import lector as lectores
from app.modulos.jugadores import municipios
from app.modulos.jugadores.modelos import DatosJugador, Genero, LecturaDocumento, OrigenDato, UbicacionCompra

REFERENCIA_LEY = "Requerimientos técnicos Coljuegos 2025, 3.3.2.1"
CAMPOS = (
    "tipo_documento",
    "numero_documento",
    "primer_nombre",
    "segundo_nombre",
    "primer_apellido",
    "segundo_apellido",
    "genero",
    "fecha_nacimiento",
    "nacimiento_municipio",
    "nacimiento_pais",
    "expedicion_fecha",
    "expedicion_municipio",
    "expedicion_pais",
    "vencimiento_documento",
    "correo",
    "celular",
    "municipio",
    "direccion",
    "expuesta_politicamente",
)
OPCIONALES = {
    "segundo_nombre",
    "segundo_apellido",
    "vencimiento_documento",
    "nacimiento_pais",
    "expedicion_pais",
    "nacimiento_municipio",
    "expedicion_municipio",
    "direccion",
    "expuesta_politicamente",
}
CON_VENCIMIENTO = {"ce", "ppt"}
_FECHAS = {"fecha_nacimiento", "expedicion_fecha", "vencimiento_documento"}
_NOMBRE = re.compile(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' .-]{1,60}$")


def _parametro(db: Session, clave: str, defecto: Any) -> Any:
    return catalogo.parametro(db, clave, defecto)


def _sumar_meses(d: datetime, meses: int) -> datetime:
    mes = d.month - 1 + meses
    anio, mes = d.year + mes // 12, mes % 12 + 1
    dias = [31, 29 if anio % 4 == 0 and (anio % 100 or anio % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return d.replace(year=anio, month=mes, day=min(d.day, dias[mes - 1]))


def edad(nacimiento: date, hoy: date) -> int:
    return hoy.year - nacimiento.year - ((hoy.month, hoy.day) < (nacimiento.month, nacimiento.day))


def _error_menor(edad_minima: int) -> ErrorClover:
    return ErrorClover(
        "MENOR_DE_EDAD",
        f"Para jugar en Clover debes tener {edad_minima} años o más. No podemos registrar a menores de edad.",
        422,
        detalles={"edad_minima": edad_minima},
    )


# ---- Salida --------------------------------------------------------------------------------------------------


def _faltantes(d: DatosJugador | None) -> list[str]:
    if d is None:
        return [c for c in CAMPOS if c not in OPCIONALES] + ["lugar_nacimiento", "lugar_expedicion"]
    faltan = [c for c in CAMPOS if c not in OPCIONALES and not getattr(d, c)]
    if not (d.nacimiento_municipio or d.nacimiento_pais):
        faltan.append("lugar_nacimiento")
    if not (d.expedicion_municipio or d.expedicion_pais):
        faltan.append("lugar_expedicion")
    if d.tipo_documento in CON_VENCIMIENTO and not d.vencimiento_documento:
        faltan.append("vencimiento_documento")
    return faltan


def _ultimos4(numero: str | None) -> str | None:
    return f"•••• {numero[-4:]}" if numero else None


def salida(db: Session, usuario: Usuario) -> dict[str, Any]:
    d = db.get(DatosJugador, usuario.id)
    meses = int(_parametro(db, "jugador_actualizacion_meses", 12))
    vence = _sumar_meses(d.confirmado_en, meses) if d else None
    ahora = reloj.ahora()
    datos: dict[str, Any] | None = None
    if d is not None:
        datos = {c: getattr(d, c) for c in CAMPOS}
        datos["numero_documento"] = _ultimos4(d.numero_documento)  # el número completo no vuelve a salir
        for c in ("nacimiento_municipio", "expedicion_municipio", "municipio"):
            codigo = getattr(d, c)
            if codigo:
                m = municipios.obtener(db, codigo)
                datos[f"{c}_nombre"] = f"{m.nombre}, {m.departamento}"
    faltan = _faltantes(d)
    por_actualizar = bool(vence and ahora >= vence)
    return {
        "registrado": d is not None and not faltan,
        "datos": datos,
        "origenes": (d.origenes if d else {}),
        "faltan": faltan,
        "confirmado_en": reloj.en_zona(d.confirmado_en) if d else None,
        "vence_actualizacion": reloj.en_zona(vence) if vence else None,
        "requiere_actualizacion": por_actualizar,
        "dias_para_actualizar": max((vence - ahora).days, 0) if vence else None,
        "correo_cuenta": usuario.correo,
        "puede_comprar": d is not None and not faltan and not por_actualizar,
    }


# ---- Lectura del documento -----------------------------------------------------------------------------------


def _foto_del_documento(db: Session, usuario: Usuario, referencia: str) -> bytes:
    archivo = archivos.validar_referencia(db, referencia, usuario.id, {PropositoArchivo.DOCUMENTO_REGISTRO})
    if archivo is None:
        raise ErrorClover("ARCHIVOS_INVALIDOS", "Sube las fotos del documento antes de leerlas.", 422)
    _, contenido = archivos.abrir_contenido(db, usuario, referencia)
    with contenido:
        return contenido.read()


def leer_documento(db: Session, usuario: Usuario, referencias: list[str]) -> dict[str, Any]:
    if not 1 <= len(referencias) <= 2:
        raise ErrorClover("ARCHIVOS_INVALIDOS", "Manda una o dos fotos del documento (frente y reverso).", 422)
    imagenes = [_foto_del_documento(db, usuario, ref) for ref in referencias]
    lector = lectores.lector_actual()
    hoy = reloj.hoy_bogota()
    db.commit()
    try:
        campos = lector.leer(imagenes, hoy)
    except ErrorClover as e:
        anotar_rechazo(db, usuario, e)
        _borrar_fotos(db, referencias)
        db.commit()
        raise
    edad_minima = int(_parametro(db, "edad_minima", 18))
    nacimiento = next((c.valor for c in campos if c.campo == "fecha_nacimiento" and c.valor), None)
    menor = bool(nacimiento and edad(date.fromisoformat(nacimiento), hoy) < edad_minima)
    retencion = int(_parametro(db, "documento_imagen_retencion_minutos", 30))
    lectura = LecturaDocumento(
        usuario_id=usuario.id,
        lector=lector.nombre,
        archivos=list(referencias),
        campos=None
        if menor
        else {c.campo: {"valor": c.valor, "confianza": c.confianza, "fuente": c.fuente} for c in campos},
        menor_de_edad=menor,
        borrar_en=reloj.ahora() + timedelta(minutes=retencion),
    )
    db.add(lectura)
    db.flush()
    auditoria.registrar(
        db,
        "jugador.documento_leido",
        "usuario",
        usuario.id,
        usuario,
        {
            "lector": lector.nombre,
            "fotos": len(referencias),
            "menor_de_edad": menor,
            "leidos": sum(1 for c in campos if c.valor),
        },
    )
    if menor:
        _purgar(db, lectura)  # de un menor no se guarda nada
        db.commit()
        raise _error_menor(edad_minima)
    db.commit()
    return {
        "id": str(lectura.id),
        "lector": lector.nombre,
        "campos": [{"campo": c.campo, "valor": c.valor, "confianza": c.confianza, "fuente": c.fuente} for c in campos],
        "se_borra_en": reloj.en_zona(lectura.borrar_en),
        "nota": "Revisa cada dato. Nada queda guardado hasta que confirmes.",
    }


def _purgar(db: Session, lectura: LecturaDocumento) -> None:
    """Borra las fotos (contenido y registro) y lo leído. No hace commit."""
    if lectura.purgada_en is not None:
        return
    _borrar_fotos(db, lectura.archivos)
    lectura.campos = None
    lectura.purgada_en = reloj.ahora()


def _borrar_fotos(db: Session, referencias: list[str]) -> None:
    almacen = almacen_actual()
    for ref in referencias:
        archivo = db.scalar(select(Archivo).where(Archivo.referencia == ref, Archivo.eliminado_en.is_(None)))
        if archivo is None:
            continue
        archivo.eliminado_en = reloj.ahora()
        try:
            almacen.borrar(archivo.ruta_interna)
        except Exception:  # un huérfano en el almacén es mejor que conservar el registro
            structlog.get_logger("clover.jugadores").warning("foto_no_borrada", referencia=ref)


def _purgar_sin_leer(db: Session) -> int:
    """Fotos que se subieron y nunca se leyeron (la persona cerró la app): también se borran."""
    minutos = int(_parametro(db, "documento_imagen_retencion_minutos", 30))
    olvidadas = db.scalars(
        select(Archivo.referencia)
        .where(
            Archivo.proposito == PropositoArchivo.DOCUMENTO_REGISTRO,
            Archivo.eliminado_en.is_(None),
            Archivo.creado_en <= reloj.ahora() - timedelta(minutes=2 * minutos),
        )
        .limit(100)
    ).all()
    if olvidadas:
        _borrar_fotos(db, list(olvidadas))
        db.commit()
    return len(olvidadas)


def trabajo_purgar_lecturas(db: Session) -> int:
    vencidas = db.scalars(
        select(LecturaDocumento)
        .where(LecturaDocumento.purgada_en.is_(None), LecturaDocumento.borrar_en <= reloj.ahora())
        .with_for_update(skip_locked=True)
        .limit(100)
    ).all()
    for lectura in vencidas:
        _purgar(db, lectura)
    if vencidas:
        db.commit()
    return len(vencidas) + _purgar_sin_leer(db)


# ---- Guardar y confirmar -------------------------------------------------------------------------------------


def _valor(campo: str, crudo: Any) -> Any:
    if crudo is None or (isinstance(crudo, str) and not crudo.strip()):
        return None
    if campo in _FECHAS:
        try:
            return crudo if isinstance(crudo, date) else date.fromisoformat(str(crudo))
        except ValueError as e:
            raise _campo_invalido(campo, "Usa una fecha válida (AAAA-MM-DD).") from e
    if campo == "expuesta_politicamente":
        return bool(crudo)
    texto = str(crudo).strip()
    if campo == "direccion":
        texto = " ".join(texto.split())
        if len(texto) < 5:
            raise _campo_invalido(campo, "Escribe la dirección completa donde vives.")
        return texto
    if campo in {"primer_nombre", "segundo_nombre", "primer_apellido", "segundo_apellido"}:
        if not _NOMBRE.match(texto):
            raise _campo_invalido(campo, "Escríbelo como aparece en tu documento (solo letras).")
        return " ".join(texto.upper().split())
    if campo in {"nacimiento_pais", "expedicion_pais"}:
        return " ".join(texto.upper().split())[:60]
    return texto


def _campo_invalido(campo: str, mensaje: str) -> ErrorClover:
    return ErrorClover("DATO_INVALIDO", mensaje, 422, detalles={"campo": campo})


def guardar(db: Session, usuario: Usuario, cuerpo: dict[str, Any]) -> dict[str, Any]:
    """Guarda lo que la persona confirma. `cuerpo`: los campos, `lectura_id` opcional y `confirmados` (campos que
    Clover propuso y la persona aceptó, p. ej. el municipio de su ubicación)."""
    hoy = reloj.hoy_bogota()
    ahora = reloj.ahora()
    previo = db.get(DatosJugador, usuario.id, with_for_update=True)
    nuevos = {c: _valor(c, cuerpo.get(c)) for c in CAMPOS if c in cuerpo}
    if "correo" not in nuevos:
        nuevos["correo"] = (previo.correo if previo else None) or usuario.correo
    if nuevos.get("celular"):
        nuevos["celular"] = normalizar_destino("celular", nuevos["celular"])
    if nuevos.get("correo"):
        nuevos["correo"] = normalizar_destino("correo", nuevos["correo"])
    datos = {c: getattr(previo, c) if previo else None for c in CAMPOS}
    datos.update(nuevos)
    # La mayoría de edad va primero: a un menor no se le pide nada más (§3.3.2.1 p. 33).
    edad_minima = int(_parametro(db, "edad_minima", 18))
    if datos["fecha_nacimiento"] and edad(datos["fecha_nacimiento"], hoy) < edad_minima:
        raise _error_menor(edad_minima)

    tipo = datos["tipo_documento"]
    if tipo not in ("cc", "ce", "ppt", "pasaporte"):
        raise _campo_invalido("tipo_documento", "Elige el tipo de documento: cc, ce, ppt o pasaporte.")
    numero = re.sub(r"[\s.]", "", datos["numero_documento"] or "")
    if (tipo == "cc" and not re.fullmatch(r"\d{3,10}", numero)) or not re.fullmatch(r"[A-Za-z0-9]{3,20}", numero):
        raise _campo_invalido("numero_documento", "Revisa el número del documento.")
    datos["numero_documento"] = numero.upper()
    if datos["genero"] not in {g.value for g in Genero}:
        raise _campo_invalido("genero", "Elige: femenino, masculino u otro.")
    if datos["fecha_nacimiento"] and datos["fecha_nacimiento"] > hoy:
        raise _campo_invalido("fecha_nacimiento", "La fecha de nacimiento no puede ser futura.")
    exp = datos["expedicion_fecha"]
    if exp and (exp > hoy or (datos["fecha_nacimiento"] and exp < datos["fecha_nacimiento"])):
        raise _campo_invalido("expedicion_fecha", "La fecha de expedición no cuadra con la de nacimiento o es futura.")
    if tipo in CON_VENCIMIENTO:
        if not datos["vencimiento_documento"]:
            raise _campo_invalido("vencimiento_documento", "Escribe la fecha de vencimiento de tu documento.")
        if datos["vencimiento_documento"] < hoy:
            raise ErrorClover("DOCUMENTO_VENCIDO", "Tu documento está vencido. Renuévalo para jugar.", 422)
    else:
        datos["vencimiento_documento"] = None
    for lugar in ("nacimiento", "expedicion"):
        mun, pais = datos[f"{lugar}_municipio"], datos[f"{lugar}_pais"]
        if mun and not municipios.existe(db, mun):
            raise _campo_invalido(f"{lugar}_municipio", "Elige el municipio de la lista (código DANE).")
        if mun and pais and pais not in ("COLOMBIA",):
            raise _campo_invalido(f"{lugar}_pais", "Di el municipio o el país, no los dos.")
        if pais == "COLOMBIA" and not mun:
            raise _campo_invalido(f"{lugar}_municipio", "Si fue en Colombia, elige el municipio.")
        if pais == "COLOMBIA":
            datos[f"{lugar}_pais"] = None
    if not municipios.existe(db, datos["municipio"]):
        raise _campo_invalido("municipio", "Elige el municipio donde vives de la lista (código DANE).")
    for c in ("primer_nombre", "primer_apellido", "correo", "celular", "fecha_nacimiento", "expedicion_fecha"):
        if not datos[c]:
            raise ErrorClover("DATO_REQUERIDO", "Falta un dato obligatorio del registro.", 422, detalles={"campo": c})
    if not (datos["nacimiento_municipio"] or datos["nacimiento_pais"]):
        raise ErrorClover("DATO_REQUERIDO", "Di dónde naciste.", 422, detalles={"campo": "lugar_nacimiento"})
    if not (datos["expedicion_municipio"] or datos["expedicion_pais"]):
        raise ErrorClover(
            "DATO_REQUERIDO", "Di dónde se expidió tu documento.", 422, detalles={"campo": "lugar_expedicion"}
        )

    # Origen de cada campo: «documento» solo si coincide con lo que leyó el lector (verificado aquí, no lo dice el
    # cliente); «confirmado» si Clover lo propuso (correo de la cuenta, municipio de la ubicación); si no, «manual».
    leido: dict[str, Any] = {}
    if cuerpo.get("lectura_id"):
        lectura = db.get(LecturaDocumento, uuid.UUID(str(cuerpo["lectura_id"])))
        if lectura is None or lectura.usuario_id != usuario.id or lectura.campos is None:
            raise NoEncontrado("Esa lectura ya no está. Vuelve a tomar las fotos.", "LECTURA_NO_ENCONTRADA")
        leido = lectura.campos
    else:
        lectura = None
    confirmados = set(cuerpo.get("confirmados") or [])
    origenes = dict(previo.origenes) if previo else {}
    for c in CAMPOS:
        valor = datos[c]
        antes = getattr(previo, c) if previo else None
        if previo is not None and c not in nuevos and valor == antes:
            continue  # se conserva el origen que tenía
        lect = leido.get(c) or {}
        if lect.get("valor") is not None and str(lect["valor"]).upper() == str(valor or "").upper():
            origenes[c] = {"origen": OrigenDato.DOCUMENTO, "fuente": lect.get("fuente")}
        elif c == "correo" and valor and valor == usuario.correo:
            origenes[c] = {"origen": OrigenDato.CONFIRMADO, "fuente": "cuenta"}
        elif c in confirmados:
            origenes[c] = {"origen": OrigenDato.CONFIRMADO, "fuente": "propuesta"}
        elif valor is not None:
            origenes[c] = {"origen": OrigenDato.MANUAL, "fuente": None}
        else:
            origenes.pop(c, None)

    _sincronizar_cuenta(db, usuario, datos)
    if previo is None:
        previo = DatosJugador(usuario_id=usuario.id, origenes={}, confirmado_en=ahora, **datos)
        db.add(previo)
    else:
        for c in CAMPOS:
            setattr(previo, c, datos[c])
    previo.origenes = origenes
    previo.confirmado_en = ahora
    try:
        db.flush()
    except IntegrityError as e:
        db.rollback()
        proveedores.obtener("juego_responsable").documento_en_otra_cuenta(
            db, usuario, datos["tipo_documento"], datos["numero_documento"]
        )
        raise Conflicto("DOCUMENTO_EN_USO", "Ese documento ya está registrado en otra cuenta.") from e
    proveedores.obtener("juego_responsable").al_guardar_documento(db, usuario)
    auditoria.registrar(
        db,
        "jugador.datos_confirmados",
        "usuario",
        usuario.id,
        usuario,
        {"campos": sorted(nuevos), "origenes": {c: o["origen"] for c, o in origenes.items()}},
    )
    if lectura is not None:
        _purgar(db, lectura)  # confirmados los datos, las fotos y lo leído sobran
    db.commit()
    return salida(db, usuario)


def _sincronizar_cuenta(db: Session, usuario: Usuario, datos: dict[str, Any]) -> None:
    """El boleto nominativo usa nombres y documento de la cuenta: quedan iguales a los del registro.

    El celular no se copia: nadie ha probado que sea suyo. Queda como dato de contacto y pasa a la cuenta cuando lo
    confirme con un código (C16)."""
    distinto = usuario.numero_documento and (
        usuario.numero_documento != datos["numero_documento"] or usuario.tipo_documento != datos["tipo_documento"]
    )
    if distinto and db.scalar(select(Boleto.id).where(Boleto.titular_id == usuario.id).limit(1)):
        raise Conflicto(
            "DOCUMENTO_DISTINTO",
            "Tus boletos están a nombre de otro documento. Escríbenos para cambiarlo.",
            detalles={"documento_actual": _ultimos4(usuario.numero_documento)},
        )
    usuario.nombres = " ".join(x for x in (datos["primer_nombre"], datos["segundo_nombre"]) if x).title()[:80]
    usuario.apellidos = " ".join(x for x in (datos["primer_apellido"], datos["segundo_apellido"]) if x).title()[:80]
    usuario.tipo_documento = datos["tipo_documento"]
    usuario.numero_documento = datos["numero_documento"]
    if usuario.mayor_de_edad_declarado_en is None:
        usuario.mayor_de_edad_declarado_en = reloj.ahora()


def confirmar_vigentes(db: Session, usuario: Usuario) -> dict[str, Any]:
    """«Mis datos siguen iguales»: renueva la confirmación de los 12 meses sin cambiar nada."""
    d = db.get(DatosJugador, usuario.id, with_for_update=True)
    if d is None or _faltantes(d):
        raise ErrorClover(
            "DATOS_JUGADOR_INCOMPLETOS",
            "Completa tu registro antes de confirmarlo.",
            422,
            detalles={"faltan": _faltantes(d)},
        )
    if d.vencimiento_documento and d.vencimiento_documento < reloj.hoy_bogota():
        raise ErrorClover("DOCUMENTO_VENCIDO", "Tu documento está vencido. Actualiza tus datos.", 422)
    d.confirmado_en = reloj.ahora()
    auditoria.registrar(db, "jugador.datos_reconfirmados", "usuario", usuario.id, usuario, {})
    db.commit()
    return salida(db, usuario)


def exigir_para_comprar(db: Session, usuario: Usuario) -> bool:
    """§3.3.2.1: registro completo antes de comprar y actualizado en los últimos 12 meses.

    Devuelve si la persona está registrada. Con `CLOVER_REGISTRO_JUGADOR_EXIGIDO=false` (solo ensayo) no bloquea:
    devuelve False y quien llama deja la marca en el pago."""
    if not _parametro(db, "registro_jugador_antes_de_comprar", True):
        return True
    d = db.get(DatosJugador, usuario.id)
    faltan = _faltantes(d)
    if not obtener_settings().registro_jugador_exigido:
        return not faltan
    if faltan:
        raise ErrorClover(
            "DATOS_JUGADOR_INCOMPLETOS",
            "Antes de tu primera compra completa tu registro de jugador. Puedes escanear tu documento.",
            422,
            detalles={"faltan": faltan, "pantalla": "registro_jugador"},
        )
    s = salida(db, usuario)
    if s["requiere_actualizacion"]:
        raise Conflicto(
            "DATOS_JUGADOR_POR_ACTUALIZAR",
            "Han pasado 12 meses desde que confirmaste tus datos. Revísalos para seguir comprando.",
            detalles={"vence_actualizacion": s["vence_actualizacion"].isoformat(), "pantalla": "registro_jugador"},
        )
    if d and d.vencimiento_documento and d.vencimiento_documento < reloj.hoy_bogota():
        raise ErrorClover("DOCUMENTO_VENCIDO", "Tu documento está vencido. Actualiza tus datos para comprar.", 422)
    return True


# ---- Ubicación de la compra ----------------------------------------------------------------------------------


def ubicacion_obligatoria(db: Session) -> bool:
    exigida = obtener_settings().ubicacion_compra_exigida
    return bool(_parametro(db, "ubicacion_compra_requerida", True)) and exigida


def validar_ubicacion(db: Session, ubicacion: dict[str, Any] | None) -> None:
    if ubicacion is None and ubicacion_obligatoria(db):
        raise ErrorClover(
            "UBICACION_REQUERIDA",
            "Para comprar necesitamos tu ubicación. Activa el permiso de ubicación e inténtalo de nuevo.",
            422,
            detalles={"campo": "ubicacion"},
        )


def registrar_ubicacion(
    db: Session,
    etapa: str,
    reserva_id: uuid.UUID,
    pago_id: uuid.UUID | None,
    usuario_id: uuid.UUID | None,
    ubicacion: dict[str, Any] | None,
) -> UbicacionCompra:
    """Guarda la ubicación (o la marca de que no vino). No hace commit."""
    fila = UbicacionCompra(
        etapa=etapa,
        reserva_id=reserva_id,
        pago_id=pago_id,
        usuario_id=usuario_id,
        registrada_en=reloj.ahora(),
    )
    if ubicacion is None:
        fila.sin_ubicacion = True
        fila.motivo = "no_enviada_en_ensayo" if not ubicacion_obligatoria(db) else "no_enviada"
    else:
        lat, lon = float(ubicacion["latitud"]), float(ubicacion["longitud"])
        fila.latitud, fila.longitud = ubicacion["latitud"], ubicacion["longitud"]
        fila.precision_m = ubicacion.get("precision_m")
        fila.capturada_en = ubicacion.get("capturada_en")
        u = ubicar_punto(db, lat, lon)
        fila.municipio = u.municipio.codigo if u.municipio else None
        fila.metodo = u.metodo
    db.add(fila)
    db.flush()
    return fila


def ubicacion_salida(u: UbicacionCompra) -> dict[str, Any]:
    return {
        "registrada": not u.sin_ubicacion,
        "municipio": u.municipio,
        "metodo": u.metodo,
        "marca": u.motivo,
        "registrada_en": reloj.en_zona(u.registrada_en),
    }


def ubicar_punto(db: Session, latitud: float, longitud: float) -> municipios.Ubicado:
    return municipios.ubicar(db, latitud, longitud, float(_parametro(db, "ubicacion_distancia_maxima_km", 120)))


def ubicar_publico(db: Session, latitud: float, longitud: float) -> dict[str, Any]:
    u = ubicar_punto(db, latitud, longitud)
    return {
        "municipio": municipios.a_salida(u.municipio) if u.municipio else None,
        "metodo": u.metodo,
        "en_colombia": u.en_colombia,
        "distancia_km": u.distancia_km,
        "aproximado": u.metodo != "limite_oficial",
    }
