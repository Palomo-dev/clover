"""C16 · Cuenta del comprador: datos sueltos, cambio de correo o celular con código, preferencias de
notificación, dispositivos para push y eliminación de la cuenta.

Contrato (todas las funciones de escritura hacen commit):
    cuenta(db, usuario) -> dict                                   # CuentaSalida
    actualizar(db, usuario, cambios) -> dict                      # PATCH /usuarios/yo
    pedir_cambio_contacto(db, usuario, canal, destino) -> dict    # código al destino NUEVO
    confirmar_cambio_contacto(db, usuario, canal, destino, codigo) -> dict
    preferencias(usuario) -> dict / guardar_preferencias(db, usuario, cambios) -> dict
    registrar_dispositivo(db, usuario, token, plataforma) -> dict / quitar_dispositivo(db, usuario, token)
    eliminar(db, usuario) -> dict

Reglas:
- El boleto es nominativo: con boletos emitidos, nombres y apellidos ya no se cambian (409 DATOS_NOMINATIVOS).
  El documento nunca se cambia aquí (lo dice C5 y la pantalla C16).
- Eliminar: con boletos vigentes, premios por entregar o reservas activas no se puede (409). Si se puede, la
  cuenta se desactiva, se borran contacto, alias, ciudad, intereses, preferencias y dispositivos, se marca
  `eliminado_en` y se revocan las sesiones. Los boletos ya emitidos conservan su copia nominativa (obligación
  legal de conservar el registro de la boletería vendida).
"""

import re
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.idiomas import nombre_en_espanol
from app.modulos.acceso import servicio
from app.modulos.acceso.modelos import Canal, DispositivoPush, Rol, Sesion, Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto, EstadoReserva, Reserva
from app.modulos.catalogo import servicio as catalogo
from app.modulos.internacional import servicio as internacional
from app.modulos.rifas.modelos import EstadoRifa, Rifa

# Preferencias de notificación (C16). Las rifas nuevas vienen encendidas; cada persona las apaga cuando quiera.
# «resultados» va siempre activa: «Siempre te avisamos si ganas o no.»
PREFERENCIAS_BASE: dict[str, bool] = {
    "sorteos": True,  # recordatorio el día del sorteo
    "resultados": True,
    "novedades_rifas": True,  # rifas nuevas según tus intereses
    "mensajes": True,
    "premios": True,  # premios y entregas
    "seguidos": True,  # rifas nuevas de quienes sigo
    "correo": True,  # recibir también por correo las rifas nuevas
    # Quien rifa. Los avisos de seguridad y de pagos no tienen preferencia: siempre llegan.
    "preguntas": True,
    "revisiones": True,
    "sorteo_entrega": True,
    "resumen_ventas": False,  # cada día a las 20:00
}
PREFERENCIAS_FIJAS = ("resultados", "premios")
MAX_INTERESES = 20

# Estados de la rifa en los que un boleto «ganador» todavía tiene un premio por entregar.
_PREMIO_EN_CURSO = (EstadoRifa.SORTEADA,)
# Estados finales de la rifa: con rifas en otros estados (salvo borrador) el rifador no puede irse.
_RIFA_TERMINADA = (EstadoRifa.BORRADOR, EstadoRifa.CANCELADA, EstadoRifa.RECHAZADA, EstadoRifa.LIQUIDADA)

_RE_ALIAS = re.compile(r"^[\w.\- ]{2,40}$")


# ---- Lectura --------------------------------------------------------------------------------------------


def preferencias(usuario: Usuario) -> dict[str, Any]:
    guardadas = usuario.preferencias_notificacion or {}
    valores = {k: bool(guardadas.get(k, v)) for k, v in PREFERENCIAS_BASE.items()}
    for k in PREFERENCIAS_FIJAS:
        valores[k] = True
    return {**valores, "fijas": list(PREFERENCIAS_FIJAS)}


def _tiene_boletos(db: Session, usuario: Usuario) -> bool:
    return db.scalar(select(Boleto.id).where(Boleto.titular_id == usuario.id).limit(1)) is not None


def celular_por_confirmar(db: Session, usuario: Usuario) -> str | None:
    """El celular que escribió en su registro, mientras no lo confirme con un código. No sirve para ingresar."""
    from app.modulos.jugadores.modelos import DatosJugador

    escrito = db.scalar(select(DatosJugador.celular).where(DatosJugador.usuario_id == usuario.id))
    return escrito if escrito != usuario.celular_confirmado else None


def cuenta(db: Session, usuario: Usuario) -> dict[str, Any]:
    nominativo = _tiene_boletos(db, usuario)
    return {
        "id": str(usuario.id),
        "codigo": usuario.codigo,
        "correo": usuario.correo,
        "celular": usuario.celular_confirmado,
        "celular_por_confirmar": celular_por_confirmar(db, usuario),
        "alias": usuario.alias,
        "nombres": usuario.nombres,
        "apellidos": usuario.apellidos,
        "nombre_publico": usuario.nombre_publico,
        "tipo_documento": usuario.tipo_documento,
        "documento": usuario.documento_enmascarado,
        "roles": usuario.lista_roles,
        "datos_completos": usuario.datos_completos,
        "ciudad": usuario.ciudad,
        "intereses": list(usuario.intereses or []),
        "preferencias": preferencias(usuario),
        "mayor_de_edad_declarado_en": usuario.mayor_de_edad_declarado_en,
        "mayor_de_edad": usuario.mayor_de_edad_declarado_en is not None,
        "puede_cambiar_nombre": not nominativo,
        "documento_texto": (
            "Tu documento no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo."
            if nominativo
            else None
        ),
        "creado_en": usuario.creado_en,
        "idioma": usuario.idioma,
        "pais": usuario.pais,
    }


# ---- PATCH /usuarios/yo -----------------------------------------------------------------------------------


def _texto(valor: Any, campo: str, maximo: int, minimo: int = 1) -> str | None:
    if valor is None:
        return None
    limpio = re.sub(r"\s+", " ", str(valor)).strip()
    if not limpio:
        return None
    if len(limpio) < minimo or len(limpio) > maximo:
        raise ErrorClover(
            "DATOS_INVALIDOS",
            f"Revisa {campo}: debe tener entre {minimo} y {maximo} caracteres.",
            422,
            detalles={"campos": [{"campo": campo, "problema": "largo"}]},
        )
    return limpio


def normalizar_intereses(db: Session, valores: list[str]) -> list[str]:
    """Cada interés es una categoría (código o nombre) o un grupo (código o nombre) de la lista única.
    Se guardan los códigos, sin repetir, en el orden recibido."""
    if len(valores) > MAX_INTERESES:
        raise ErrorClover("DEMASIADOS_INTERESES", f"Elige hasta {MAX_INTERESES} intereses.", 422)
    todas = catalogo.categorias(db, solo_usables=False)
    por_clave: dict[str, str] = {}
    for c in todas:
        por_clave[c.codigo] = c.codigo
        por_clave[c.nombre.lower()] = c.codigo
    for c in todas:
        por_clave.setdefault(c.grupo, c.grupo)
        por_clave.setdefault(c.grupo_nombre.lower(), c.grupo)
    salida: list[str] = []
    desconocidos = []
    for v in valores:
        clave = por_clave.get(nombre_en_espanol(str(v).strip()).lower())
        if clave is None:
            desconocidos.append(v)
        elif clave not in salida:
            salida.append(clave)
    if desconocidos:
        raise ErrorClover(
            "INTERES_NO_PERMITIDO",
            "Elige tus intereses de la lista de categorías.",
            422,
            detalles={"no_permitidos": desconocidos, "permitidos": sorted({c.codigo for c in todas})},
        )
    return salida


def actualizar(db: Session, usuario: Usuario, cambios: dict[str, Any]) -> dict[str, Any]:
    """Cambia los datos sueltos que llegan (los que no llegan no se tocan; `null` borra alias o ciudad)."""
    cambiados: list[str] = []
    if "nombres" in cambios or "apellidos" in cambios:
        nombres = _texto(cambios.get("nombres", usuario.nombres), "nombres", 80)
        apellidos = _texto(cambios.get("apellidos", usuario.apellidos), "apellidos", 80)
        if not nombres or not apellidos:
            raise ErrorClover("DATOS_INVALIDOS", "Escribe tus nombres y apellidos como están en tu documento.", 422)
        if (nombres, apellidos) != (usuario.nombres, usuario.apellidos):
            servicio.exigir_nombre_sin_numeros("nombres", nombres)
            servicio.exigir_nombre_sin_numeros("apellidos", apellidos)
            if _tiene_boletos(db, usuario):
                raise Conflicto(
                    "DATOS_NOMINATIVOS",
                    "Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un "
                    "reclamo.",
                )
            usuario.nombres, usuario.apellidos = nombres, apellidos
            cambiados += ["nombres", "apellidos"]
    if "alias" in cambios:
        alias = _texto(cambios["alias"], "alias", 40, 2)
        if alias is not None and not _RE_ALIAS.match(alias):
            raise ErrorClover("ALIAS_INVALIDO", "Usa letras, números, punto, guion o espacio en tu alias.", 422)
        if alias != usuario.alias:
            usuario.alias = alias
            cambiados.append("alias")
    if "ciudad" in cambios:
        ciudad = _texto(cambios["ciudad"], "ciudad", 80, 2)
        if ciudad != usuario.ciudad:
            usuario.ciudad = ciudad
            cambiados.append("ciudad")
    if "intereses" in cambios:
        intereses = normalizar_intereses(db, list(cambios["intereses"] or []))
        if intereses != list(usuario.intereses or []):
            usuario.intereses = intereses
            cambiados.append("intereses")
    if "idioma" in cambios:
        idioma = internacional.idioma_valido(cambios["idioma"])
        if idioma != usuario.idioma:
            usuario.idioma = idioma
            cambiados.append("idioma")
    if cambios.get("pais") is not None:
        pais = internacional.activo(db, cambios["pais"]).codigo
        if pais != usuario.pais:
            usuario.pais = pais
            cambiados.append("pais")
    if cambiados:
        auditoria.registrar(db, "usuario.cuenta_actualizada", "usuario", usuario.id, usuario, {"campos": cambiados})
        eventos.publicar(db, "usuario.cuenta_actualizada", {"usuario_id": str(usuario.id), "campos": cambiados})
        db.commit()
        db.refresh(usuario)
    return cuenta(db, usuario)


# ---- Cambio de correo o celular con código --------------------------------------------------------------


def _destino_libre(db: Session, usuario: Usuario, canal: str, destino: str) -> None:
    # Un celular sin confirmar no cuenta como suyo: pedir el código es confirmarlo.
    actual = usuario.correo if canal == Canal.CORREO else usuario.celular_confirmado
    if actual == destino:
        dato = "correo" if canal == Canal.CORREO else "celular"
        raise ErrorClover("MISMO_DESTINO", f"Ese ya es tu {dato}. Escribe uno nuevo.", 422)
    otro = servicio.buscar_por_destino(db, canal, destino)
    if otro is not None and otro.id != usuario.id:
        dato = "correo" if canal == Canal.CORREO else "celular"
        raise Conflicto(
            "DESTINO_EN_USO",
            f"Ese {dato} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.",
        )


def pedir_cambio_contacto(db: Session, usuario: Usuario, canal: str, destino: str) -> dict[str, Any]:
    """Envía un código de un solo uso al correo o celular NUEVO (mismas reglas de reenvío e intentos)."""
    destino = servicio.normalizar_destino(canal, destino)
    _destino_libre(db, usuario, canal, destino)
    db.info[servicio.QUIEN_PIDE] = usuario  # el contacto es nuevo: vale la invitación de quien lo agrega
    try:
        return servicio.solicitar_codigo(db, canal, destino)
    finally:
        db.info.pop(servicio.QUIEN_PIDE, None)


def confirmar_cambio_contacto(db: Session, usuario: Usuario, canal: str, destino: str, codigo: str) -> dict[str, Any]:
    destino = servicio.normalizar_destino(canal, destino)
    _destino_libre(db, usuario, canal, destino)
    servicio.verificar_codigo(db, destino, codigo)  # mismo código y mismos intentos que el ingreso (C5)
    anterior = usuario.correo if canal == Canal.CORREO else usuario.celular_confirmado
    if canal == Canal.CORREO:
        usuario.correo = destino
    else:
        servicio.liberar_celular(db, destino, usuario.id)
        usuario.celular = destino
    servicio.contacto_confirmado(usuario, canal, cambiado=True)
    auditoria.registrar(db, "usuario.contacto_cambiado", "usuario", usuario.id, usuario, {"canal": canal})
    try:
        db.flush()
        # Al correo o celular de antes: si no fue la persona, ahí se entera.
        dato = "correo" if canal == Canal.CORREO else "celular"
        proveedores.obtener("avisos").avisar(
            db,
            usuario.id,
            "seguridad",
            f"Cambiaste el {dato} de tu cuenta",
            "Si no lo hiciste tú, escríbenos ya.",
            correo_a=anterior,
            enlace=("cuenta", {}),
        )
        db.commit()
    except IntegrityError as e:  # otra cuenta lo tomó entre la consulta y el guardado
        db.rollback()
        raise Conflicto("DESTINO_EN_USO", "Ese dato ya es de otra cuenta. Usa otro.") from e
    db.refresh(usuario)
    return cuenta(db, usuario)


# ---- Notificaciones y dispositivos --------------------------------------------------------------------------


def guardar_preferencias(db: Session, usuario: Usuario, cambios: dict[str, Any]) -> dict[str, Any]:
    actuales = preferencias(usuario)
    nuevas = {k: bool(cambios[k]) if cambios.get(k) is not None else actuales[k] for k in PREFERENCIAS_BASE}
    for k in PREFERENCIAS_FIJAS:
        nuevas[k] = True
    if nuevas != {k: actuales[k] for k in PREFERENCIAS_BASE}:
        usuario.preferencias_notificacion = nuevas  # objeto nuevo: SQLAlchemy detecta el cambio del JSONB
        auditoria.registrar(db, "usuario.preferencias_notificacion", "usuario", usuario.id, usuario, nuevas)
        db.commit()
        db.refresh(usuario)
    return preferencias(usuario)


def _dispositivo_salida(d: DispositivoPush) -> dict[str, Any]:
    return {"token": d.token, "plataforma": d.plataforma, "registrado_en": d.creado_en, "ultimo_uso": d.ultimo_uso}


def registrar_dispositivo(db: Session, usuario: Usuario, token: str, plataforma: str) -> dict[str, Any]:
    """Guarda el token de push del teléfono o navegador. Si el token era de otra cuenta (se cambió de cuenta en
    el mismo teléfono), pasa a esta."""
    token = token.strip()
    if not token:
        raise ErrorClover("DATOS_INVALIDOS", "Falta el token del dispositivo.", 422)
    ahora = reloj.ahora()
    d = db.scalar(select(DispositivoPush).where(DispositivoPush.token == token).with_for_update())
    if d is None:
        d = DispositivoPush(usuario_id=usuario.id, token=token, plataforma=plataforma, creado_en=ahora)
        db.add(d)
    else:
        proveedores.obtener("juego_responsable").celular_compartido(db, d.usuario_id, usuario.id)
        d.usuario_id = usuario.id
        d.plataforma = plataforma
    d.ultimo_uso = ahora
    try:
        db.commit()
    except IntegrityError:  # el mismo token llegó dos veces a la vez: el otro ya lo guardó
        db.rollback()
        d = db.scalar(select(DispositivoPush).where(DispositivoPush.token == token))
        if d is None:
            raise
    db.refresh(d)
    return _dispositivo_salida(d)


def quitar_dispositivo(db: Session, usuario: Usuario, token: str) -> None:
    n = db.execute(
        delete(DispositivoPush).where(DispositivoPush.token == token, DispositivoPush.usuario_id == usuario.id)
    ).rowcount
    if not n:
        db.rollback()
        raise NoEncontrado("No encontramos ese dispositivo en tu cuenta.", "DISPOSITIVO_NO_ENCONTRADO")
    db.commit()


# ---- Eliminar la cuenta ----------------------------------------------------------------------------------


TEXTO_ELIMINADA = (
    "Eliminamos tu cuenta y tus datos de contacto. Los boletos que ya compraste conservan tu nombre y tu "
    "documento: la ley nos obliga a guardar el registro de los boletos vendidos."
)


def eliminar(db: Session, usuario: Usuario) -> dict[str, Any]:
    ahora = reloj.ahora()
    vigentes = db.scalar(
        select(func.count())
        .select_from(Boleto)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(
            Boleto.titular_id == usuario.id,
            (Boleto.estado == EstadoBoleto.VIGENTE)
            | ((Boleto.estado == EstadoBoleto.GANADOR) & Rifa.estado.in_(_PREMIO_EN_CURSO)),
        )
    )
    reservas = db.scalar(
        select(func.count())
        .select_from(Reserva)
        .where(
            Reserva.usuario_id == usuario.id,
            Reserva.estado == EstadoReserva.ACTIVA,
            Reserva.expira_en > ahora,
        )
    )
    if vigentes or reservas:
        raise Conflicto(
            "CUENTA_CON_BOLETOS",
            "No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una "
            "reserva activa. Cuando terminen, vuelve a intentarlo.",
            detalles={"boletos_vigentes": int(vigentes or 0), "reservas_activas": int(reservas or 0)},
        )
    if usuario.tiene_rol(Rol.RIFADOR):
        rifas = db.scalar(
            select(func.count())
            .select_from(Rifa)
            .where(Rifa.rifador_id == usuario.id, Rifa.estado.notin_(_RIFA_TERMINADA))
        )
        if rifas:
            raise Conflicto(
                "CUENTA_CON_RIFAS",
                "No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.",
                detalles={"rifas_en_curso": int(rifas)},
            )
    usuario.activo = False
    usuario.correo = None
    usuario.celular = None
    usuario.correo_confirmado_en = usuario.correo_cambiado_en = None
    usuario.celular_confirmado_en = usuario.celular_cambiado_en = None
    usuario.alias = None
    usuario.ciudad = None
    usuario.intereses = None
    usuario.preferencias_notificacion = None
    usuario.idioma = None
    usuario.eliminado_en = ahora
    eventos.publicar(db, "usuario.cuenta_eliminada", {"usuario_id": str(usuario.id)})
    db.execute(
        update(Sesion).where(Sesion.usuario_id == usuario.id, Sesion.revocada_en.is_(None)).values(revocada_en=ahora)
    )
    db.execute(delete(DispositivoPush).where(DispositivoPush.usuario_id == usuario.id))
    auditoria.registrar(
        db,
        "usuario.cuenta_eliminada",
        "usuario",
        usuario.id,
        usuario,
        {"con_boletos": _tiene_boletos(db, usuario)},
    )
    db.commit()
    return {"eliminada": True, "eliminado_en": ahora, "texto": TEXTO_ELIMINADA, "boletos_conservan_titular": True}
