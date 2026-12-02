"""Grupos (C26, C27, R25): crear, invitar desde seguidos o por enlace, miembros y roles, salir, rifas compartidas.

Reglas del servidor:
- Nombre de 3 a 40 caracteres y descripción de hasta 200, sin teléfonos, correos ni enlaces (C27).
- Máximo de grupos creados por persona y de miembros por grupo (parámetros «supuesto»).
- Un comprador invita solo a compradores (C27: «Los rifadores no se invitan a grupos»). Un rifador crea grupos
  de seguidores (R25). Invitar respeta «Quién puede escribirte» y los bloqueos (`relaciones.puede_escribir`).
- Nadie entra sin aceptar: la invitación queda «invitado» hasta que la persona entra.
- Por enlace: quien tiene el enlace activo entra al aceptarlo. Con entrada «seguidores», un seguidor del
  creador entra sin invitación.
- Quitar miembros: administradores (no al creador). Nombrar o quitar administradores: el creador.
- Con una sanción que impide escribir no se crea, no se invita ni se entra a grupos.
"""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.seguridad import codigo_alfanumerico
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_mensajes import filtro, personas, reglas, sanciones, servicio, tarjetas, timbre
from app.modulos.social_mensajes.modelos import (
    MAQUINA_PARTICIPANTE,
    Conversacion,
    EntradaGrupo,
    EstadoConversacion,
    EstadoParticipante,
    Mensaje,
    Participante,
    RolParticipante,
    TipoConversacion,
    TipoMensaje,
)

PROPOSITO_FOTO_GRUPO = "foto_grupo"
_ADMIN = (RolParticipante.CREADOR, RolParticipante.ADMINISTRADOR)
_NO_ENCONTRADO = "No encontramos ese grupo."


def _grupo(db: Session, ident: str, bloquear: bool = False) -> Conversacion:
    try:
        conv = servicio.obtener(db, ident, bloquear=bloquear)
    except NoEncontrado as exc:
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO") from exc
    if conv.tipo != TipoConversacion.GRUPO:
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    return conv


def _part(db: Session, conv: Conversacion, uid: uuid.UUID) -> Participante | None:
    return db.get(Participante, (conv.id, uid))


def _exigir_activo(db: Session, conv: Conversacion, usuario: Usuario) -> Participante:
    sanciones.exigir_no_expulsado(db, usuario)
    p = _part(db, conv, usuario.id)
    if p is None or p.estado != EstadoParticipante.ACTIVO:
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    return p


def _exigir_admin(db: Session, conv: Conversacion, usuario: Usuario) -> Participante:
    p = _exigir_activo(db, conv, usuario)
    if p.rol not in _ADMIN:
        raise SinPermiso("Solo quien administra el grupo puede hacer esto.")
    return p


def _validar_textos(
    db: Session, usuario: Usuario, nombre: str | None, descripcion: str | None
) -> tuple[str, str | None]:
    nombre = " ".join((nombre or "").split())
    descripcion = (descripcion or "").strip() or None
    if len(nombre) < 3:
        raise ErrorClover(
            "NOMBRE_CORTO", "Escribe un nombre de al menos 3 caracteres.", 422, detalles={"campo": "nombre"}
        )
    if len(nombre) > 40:
        raise ErrorClover(
            "NOMBRE_LARGO", "El nombre puede tener hasta 40 caracteres.", 422, detalles={"campo": "nombre"}
        )
    if descripcion and len(descripcion) > 200:
        raise ErrorClover(
            "DESCRIPCION_LARGA",
            "La descripción puede tener hasta 200 caracteres.",
            422,
            detalles={"campo": "descripcion"},
        )
    for campo, valor in (("nombre", nombre), ("descripcion", descripcion)):
        if valor and (filtro.filtrar(valor).hubo_filtro or _tiene_enlace(valor)):
            db.rollback()
            sanciones.registrar_intento(db, usuario.id, "nombre_rechazado")
            db.commit()
            raise ErrorClover(
                "NOMBRE_CON_CONTACTO",
                "El nombre no puede tener teléfonos, correos ni enlaces."
                if campo == "nombre"
                else "La descripción no puede tener teléfonos, correos ni enlaces.",
                422,
                detalles={"campo": campo},
            )
    return nombre, descripcion


def _tiene_enlace(valor: str) -> bool:
    import re

    return bool(re.search(r"(https?://|www\.|\b[a-z0-9-]+\.(com|co|me|net|org|link|la|io|app)\b)", valor.lower()))


def _nuevo_enlace(db: Session) -> str:
    for _ in range(8):
        cod = codigo_alfanumerico(8)
        if not db.scalar(select(Conversacion.id).where(Conversacion.enlace_codigo == cod)):
            return cod
    return codigo_alfanumerico(12)  # pragma: no cover


def _miembros_activos(db: Session, conv: Conversacion) -> int:
    return int(
        db.scalar(
            select(func.count()).where(
                Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
            )
        )
        or 0
    )


def _sistema(db: Session, conv: Conversacion, texto: str, datos: dict[str, Any] | None = None) -> Mensaje:
    return servicio.insertar_mensaje(db, conv, None, TipoMensaje.SISTEMA, texto, datos=datos or {})


def _alias(db: Session, uid: uuid.UUID) -> str:
    p = personas.persona(db, uid)
    return p.nombre if p else "alguien"


def _puede_invitar_a(db: Session, invitador: Usuario, invitado_id: uuid.UUID) -> str | None:
    """Razón por la que no se puede invitar a esa persona (o None)."""
    invitado = db.get(Usuario, invitado_id)
    if invitado is None or not invitado.activo or invitado.eliminado_en is not None:
        return "no_existe"
    if invitado_id == invitador.id:
        return "eres_tu"
    if personas.es_rifador(db, invitado_id) or personas.es_del_panel_solamente(db, invitado_id):
        return "no_recibe_invitaciones"
    rel = servicio.relaciones()
    if rel.esta_bloqueado(db, invitador.id, invitado_id) or not rel.puede_escribir(db, invitador.id, invitado_id):
        return "no_recibe_invitaciones"
    if sanciones.expulsados(db, {invitado_id}):
        return "no_existe"
    return None


def _exigir_cupo_invitaciones(db: Session, usuario: Usuario, nuevas: int) -> None:
    desde = reloj.ahora().replace(hour=0, minute=0, second=0, microsecond=0)
    hechas = db.scalar(
        select(func.count()).where(Participante.invitado_por == usuario.id, Participante.invitado_en >= desde)
    )
    maximo = int(reglas.parametro(db, "invitaciones_por_dia"))
    if (hechas or 0) + nuevas > maximo:
        raise ErrorClover(
            "DEMASIADAS_INVITACIONES",
            f"Puedes enviar hasta {maximo} invitaciones al día.",
            429,
            detalles={"limite": maximo},
        )


def _invitar(db: Session, conv: Conversacion, invitador: Usuario, ids: list[str]) -> list[dict[str, Any]]:
    resultado = []
    ahora = reloj.ahora()
    pedidas: list[uuid.UUID] = []
    for ident in ids:
        u = personas.buscar_usuario(db, str(ident))
        if u is None:
            resultado.append({"usuario": str(ident), "invitado": False, "razon": "no_existe"})
            continue
        if u.id not in pedidas:
            pedidas.append(u.id)
    _exigir_cupo_invitaciones(db, invitador, len(pedidas))
    for uid in pedidas:
        razon = _puede_invitar_a(db, invitador, uid)
        p = _part(db, conv, uid)
        if razon is None and p is not None and p.estado in (EstadoParticipante.ACTIVO, EstadoParticipante.INVITADO):
            razon = "ya_esta" if p.estado == EstadoParticipante.ACTIVO else "ya_invitado"
        if razon is not None:
            resultado.append({"usuario": str(uid), "invitado": False, "razon": razon})
            continue
        if p is None:
            p = Participante(
                conversacion_id=conv.id, usuario_id=uid, rol=RolParticipante.MIEMBRO, estado=EstadoParticipante.INVITADO
            )
            db.add(p)
        else:
            MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.INVITADO)
            p.estado = EstadoParticipante.INVITADO
            p.rol = RolParticipante.MIEMBRO
        p.invitado_por = invitador.id
        p.invitado_en = ahora
        resultado.append({"usuario": str(uid), "invitado": True, "razon": None})
    return resultado


# ---- Crear y editar -----------------------------------------------------------------------------------------


def crear(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    sanciones.exigir_puede_escribir(db, usuario)
    if usuario.mayor_de_edad_declarado_en is None:
        raise ErrorClover(
            "MAYOR_DE_EDAD_REQUERIDO", "Para crear un grupo confirma primero que eres mayor de edad.", 403
        )
    nombre, descripcion = _validar_textos(db, usuario, datos.get("nombre"), datos.get("descripcion"))
    creados = db.scalar(
        select(func.count()).where(
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.creado_por == usuario.id,
            Conversacion.estado != EstadoConversacion.CERRADA,
        )
    )
    maximo = int(reglas.parametro(db, "grupos_creados_maximo"))
    if (creados or 0) >= maximo:
        raise Conflicto(
            "LIMITE_GRUPOS",
            f"Ya creaste {maximo} grupos, el máximo. Para crear otro, cierra uno.",
            detalles={"maximo": maximo},
        )
    foto = (datos.get("foto_ref") or "").strip() or None
    if foto:
        archivos.validar_referencia(db, foto, usuario.id, {PROPOSITO_FOTO_GRUPO})
    entrada = datos.get("entrada") or EntradaGrupo.INVITACION
    if entrada not in {e.value for e in EntradaGrupo}:
        raise ErrorClover("ENTRADA_INVALIDA", "Elige quién puede entrar al grupo.", 422)
    if entrada == EntradaGrupo.SEGUIDORES and not personas.es_rifador(db, usuario.id):
        raise ErrorClover("ENTRADA_INVALIDA", "Solo los grupos de un rifador admiten a sus seguidores.", 422)
    ahora = reloj.ahora()
    conv = Conversacion(
        tipo=TipoConversacion.GRUPO,
        nombre=nombre,
        descripcion=descripcion,
        foto_ref=foto,
        creado_por=usuario.id,
        entrada=entrada,
        enlace_activo=bool(datos.get("enlace_activo", True)),
        estado=EstadoConversacion.ACTIVA,
    )
    if conv.enlace_activo:
        conv.enlace_codigo = _nuevo_enlace(db)
    db.add(conv)
    db.flush()
    db.add(
        Participante(
            conversacion_id=conv.id,
            usuario_id=usuario.id,
            rol=RolParticipante.CREADOR,
            estado=EstadoParticipante.ACTIVO,
            unido_en=ahora,
        )
    )
    db.flush()
    invitaciones = _invitar(db, conv, usuario, list(datos.get("invitar") or []))
    invitados = [i for i in invitaciones if i["invitado"]]
    texto = "Creaste el grupo."
    if invitados:
        alias = [_alias(db, uuid.UUID(i["usuario"])) for i in invitados]
        texto = f"Creaste el grupo. Invitaste a {_lista(alias)}."
    _sistema(db, conv, texto, {"evento": "grupo_creado", "por": str(usuario.id)})
    auditoria.registrar(
        db, "grupo.creado", "conversacion", conv.id, usuario, {"codigo": conv.codigo, "invitados": len(invitados)}
    )
    db.commit()
    timbre.tocar()
    return {**detalle(db, usuario, str(conv.id)), "invitaciones": invitaciones}


def _lista(nombres: list[str]) -> str:
    if len(nombres) <= 1:
        return "".join(nombres)
    return ", ".join(nombres[:-1]) + " y " + nombres[-1]


def editar(db: Session, usuario: Usuario, ident: str, cambios: dict[str, Any]) -> dict[str, Any]:
    conv = _grupo(db, ident, bloquear=True)
    _exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión o cerrado: no se puede editar.")
    if "nombre" in cambios or "descripcion" in cambios:
        nombre, descripcion = _validar_textos(
            db, usuario, cambios.get("nombre", conv.nombre), cambios.get("descripcion", conv.descripcion)
        )
        conv = _grupo(db, ident, bloquear=True)
        conv.nombre, conv.descripcion = nombre, descripcion
    if "foto_ref" in cambios:
        foto = (cambios.get("foto_ref") or "").strip() or None
        if foto:
            archivos.validar_referencia(db, foto, usuario.id, {PROPOSITO_FOTO_GRUPO})
        conv.foto_ref = foto
    if cambios.get("enlace_activo") is not None:
        conv.enlace_activo = bool(cambios["enlace_activo"])
        if conv.enlace_activo and not conv.enlace_codigo:
            conv.enlace_codigo = _nuevo_enlace(db)
    if cambios.get("entrada") is not None:
        if cambios["entrada"] not in {e.value for e in EntradaGrupo}:
            raise ErrorClover("ENTRADA_INVALIDA", "Elige quién puede entrar al grupo.", 422)
        if cambios["entrada"] == EntradaGrupo.SEGUIDORES and not personas.es_rifador(db, conv.creado_por):
            raise ErrorClover("ENTRADA_INVALIDA", "Solo los grupos de un rifador admiten a sus seguidores.", 422)
        conv.entrada = cambios["entrada"]
    auditoria.registrar(db, "grupo.editado", "conversacion", conv.id, usuario, {"campos": sorted(cambios)})
    db.commit()
    return detalle(db, usuario, str(conv.id))


def regenerar_enlace(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    conv = _grupo(db, ident, bloquear=True)
    _exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    conv.enlace_codigo = _nuevo_enlace(db)
    conv.enlace_activo = True
    db.commit()
    return {"enlace": conv.enlace_codigo, "url": f"/g/{conv.enlace_codigo}"}


# ---- Consultas ------------------------------------------------------------------------------------------------


def detalle(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    conv = _grupo(db, ident)
    sanciones.exigir_no_expulsado(db, usuario)
    p = _part(db, conv, usuario.id)
    if p is None or p.estado not in (
        EstadoParticipante.ACTIVO,
        EstadoParticipante.INVITADO,
        EstadoParticipante.SALIO,
        EstadoParticipante.QUITADO,
    ):
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    admin = p.rol in _ADMIN and p.estado == EstadoParticipante.ACTIVO
    salida: dict[str, Any] = {
        "id": str(conv.id),
        "codigo": conv.codigo,
        "nombre": conv.nombre,
        "descripcion": conv.descripcion,
        "foto_ref": conv.foto_ref,
        "estado": conv.estado,
        "entrada": conv.entrada,
        "miembros": _miembros_activos(db, conv),
        "mi_rol": p.rol,
        "mi_estado": p.estado,
        "reglas": reglas.REGLAS_GRUPO,
        "creado_por": personas.persona(db, conv.creado_por).salida() if conv.creado_por else None,
        "creado_en": conv.creada_en,
        "enlace": None,
    }
    if admin:
        salida["enlace"] = {
            "activo": conv.enlace_activo,
            "codigo": conv.enlace_codigo,
            "url": f"/g/{conv.enlace_codigo}" if conv.enlace_codigo else None,
        }
    if p.estado == EstadoParticipante.ACTIVO:
        acc = servicio.acceso(db, conv, usuario)
        razon = servicio.razon_no_escribir(db, conv, usuario, acc)
        salida["puede_escribir"] = razon is None
        salida["razon"] = razon
    else:
        salida["puede_escribir"] = False
        salida["razon"] = "ya_no_eres_miembro" if p.estado != EstadoParticipante.INVITADO else "invitacion_pendiente"
    return salida


def mis_grupos(db: Session, usuario: Usuario) -> dict[str, Any]:
    sanciones.exigir_no_expulsado(db, usuario)
    filas = [
        f for f in servicio.bandeja(db, usuario, "grupos") + servicio.bandeja(db, usuario, "grupos", archivadas=True)
    ]
    for f in filas:
        f["etiqueta_rol"] = (
            "Creado por ti"
            if f["rol"] == RolParticipante.CREADOR
            else "Administras"
            if f["rol"] == RolParticipante.ADMINISTRADOR
            else None
        )
    creados = db.scalar(
        select(func.count()).where(
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.creado_por == usuario.id,
            Conversacion.estado != EstadoConversacion.CERRADA,
        )
    )
    return {"items": filas, "creados": int(creados or 0), "maximo": int(reglas.parametro(db, "grupos_creados_maximo"))}


def miembros(db: Session, usuario: Usuario, ident: str, q: str | None = None) -> list[dict[str, Any]]:
    conv = _grupo(db, ident)
    yo = _exigir_activo(db, conv, usuario)
    filas = list(
        db.scalars(
            select(Participante).where(
                Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
            )
        )
    )
    gente = personas.personas(db, {p.usuario_id for p in filas})
    fuera = sanciones.expulsados(db, set(gente))
    salida = []
    for p in filas:
        persona = gente.get(p.usuario_id)
        if persona is None or p.usuario_id in fuera:
            continue
        salida.append(
            {
                **persona.salida(),
                "rol": p.rol,
                "es_yo": p.usuario_id == usuario.id,
                "puedo_quitar": yo.rol in _ADMIN and p.rol != RolParticipante.CREADOR and p.usuario_id != usuario.id,
            }
        )
    termino = (q or "").strip().lower()
    if termino:
        salida = [m for m in salida if termino in m["nombre"].lower()]
    orden = {RolParticipante.CREADOR: 0, RolParticipante.ADMINISTRADOR: 1}
    salida.sort(key=lambda m: (orden.get(m["rol"], 2), m["nombre"].lower()))
    return salida


def rifas_compartidas(db: Session, usuario: Usuario, ident: str) -> list[dict[str, Any]]:
    conv = _grupo(db, ident)
    _exigir_activo(db, conv, usuario)
    filas = list(
        db.scalars(
            select(Mensaje)
            .where(
                Mensaje.conversacion_id == conv.id,
                Mensaje.tipo == TipoMensaje.RIFA,
                Mensaje.estado == "visible",
                Mensaje.rifa_id.is_not(None),
            )
            .order_by(Mensaje.secuencia.desc())
        )
    )
    vistas: dict[uuid.UUID, Mensaje] = {}
    for m in filas:
        vistas.setdefault(m.rifa_id, m)  # type: ignore[arg-type]
    fichas = tarjetas.tarjetas(db, set(vistas), usuario.id)
    gente = personas.personas(db, {m.autor_id for m in vistas.values()})
    salida = []
    for rifa_id, m in vistas.items():
        ficha = fichas.get(rifa_id)
        if ficha is None:
            continue
        autor = gente.get(m.autor_id)
        salida.append({**ficha, "compartida_por": autor.nombre if autor else None, "compartida_en": m.creado_en})
    return salida


# ---- Invitaciones y entrada -----------------------------------------------------------------------------------


def invitar(db: Session, usuario: Usuario, ident: str, ids: list[str]) -> dict[str, Any]:
    conv = _grupo(db, ident, bloquear=True)
    _exigir_activo(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión: por ahora no se puede invitar.")
    resultado = _invitar(db, conv, usuario, ids)
    db.commit()
    return {"invitaciones": resultado}


def mis_invitaciones(db: Session, usuario: Usuario) -> list[dict[str, Any]]:
    sanciones.exigir_no_expulsado(db, usuario)
    filas = list(
        db.execute(
            select(Participante, Conversacion)
            .join(Conversacion, Conversacion.id == Participante.conversacion_id)
            .where(
                Participante.usuario_id == usuario.id,
                Participante.estado == EstadoParticipante.INVITADO,
                Conversacion.estado == EstadoConversacion.ACTIVA,
            )
        ).all()
    )
    gente = personas.personas(db, {p.invitado_por for p, _ in filas})
    return [
        {
            "grupo_id": str(c.id),
            "codigo": c.codigo,
            "nombre": c.nombre,
            "miembros": _miembros_activos(db, c),
            "invitado_por": gente[p.invitado_por].salida() if p.invitado_por in gente else None,
            "invitado_en": p.invitado_en,
        }
        for p, c in filas
    ]


def vista_enlace(db: Session, usuario: Usuario, codigo: str) -> dict[str, Any]:
    sanciones.exigir_no_expulsado(db, usuario)
    conv = db.scalar(
        select(Conversacion).where(
            Conversacion.enlace_codigo == (codigo or "").strip(),
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.enlace_activo.is_(True),
            Conversacion.estado == EstadoConversacion.ACTIVA,
        )
    )
    if conv is None:
        raise NoEncontrado("Este enlace ya no sirve. Pide uno nuevo a quien te invitó.", "ENLACE_NO_VALIDO")
    p = _part(db, conv, usuario.id)
    return {
        "grupo_id": str(conv.id),
        "nombre": conv.nombre,
        "descripcion": conv.descripcion,
        "miembros": _miembros_activos(db, conv),
        "ya_eres_miembro": bool(p and p.estado == EstadoParticipante.ACTIVO),
        "reglas": reglas.REGLAS_GRUPO,
    }


def unirse(db: Session, usuario: Usuario, ident: str, enlace: str | None = None) -> dict[str, Any]:
    conv = _grupo(db, ident, bloquear=True)
    sanciones.exigir_no_expulsado(db, usuario)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    p = _part(db, conv, usuario.id)
    if p is not None and p.estado == EstadoParticipante.ACTIVO:
        return detalle(db, usuario, str(conv.id))
    por_invitacion = p is not None and p.estado == EstadoParticipante.INVITADO
    por_enlace = bool(enlace) and conv.enlace_activo and conv.enlace_codigo == (enlace or "").strip()
    por_seguir = (
        conv.entrada == EntradaGrupo.SEGUIDORES
        and conv.creado_por is not None
        and servicio.relaciones().sigue_a(db, usuario.id, conv.creado_por)
    )
    if not (por_invitacion or por_enlace or por_seguir):
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    if p is not None and p.estado == EstadoParticipante.QUITADO and not por_invitacion:
        raise SinPermiso("Te quitaron de este grupo. Puedes volver si alguien te invita.")
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if usuario.mayor_de_edad_declarado_en is None:
        raise ErrorClover(
            "MAYOR_DE_EDAD_REQUERIDO", "Para entrar a un grupo confirma primero que eres mayor de edad.", 403
        )
    if conv.creado_por and servicio.relaciones().esta_bloqueado(db, usuario.id, conv.creado_por):
        raise NoEncontrado(_NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    maximo = int(reglas.parametro(db, "grupo_miembros_maximo"))
    if _miembros_activos(db, conv) >= maximo:
        raise Conflicto("GRUPO_LLENO", f"Este grupo llegó al máximo de {maximo:,} miembros.".replace(",", "."))
    ahora = reloj.ahora()
    if p is None:
        p = Participante(
            conversacion_id=conv.id,
            usuario_id=usuario.id,
            rol=RolParticipante.MIEMBRO,
            estado=EstadoParticipante.ACTIVO,
        )
        db.add(p)
    else:
        MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.ACTIVO)
        p.estado = EstadoParticipante.ACTIVO
        p.rol = RolParticipante.MIEMBRO
    p.unido_en = ahora
    p.salio_en = None
    p.leido_hasta = conv.ultima_secuencia  # no hereda «no leídos» del historial
    db.flush()
    if por_invitacion and p.invitado_por:
        texto = f"{_alias(db, p.invitado_por)} agregó a {_alias(db, usuario.id)}."
    else:
        texto = f"{_alias(db, usuario.id)} entró al grupo."
    _sistema(db, conv, texto, {"evento": "miembro_entro", "usuario": str(usuario.id)})
    db.commit()
    timbre.tocar()
    return detalle(db, usuario, str(conv.id))


def rechazar_invitacion(db: Session, usuario: Usuario, ident: str) -> None:
    conv = _grupo(db, ident, bloquear=True)
    p = _part(db, conv, usuario.id)
    if p is None or p.estado != EstadoParticipante.INVITADO:
        raise NoEncontrado("No tienes una invitación a este grupo.", "INVITACION_NO_ENCONTRADA")
    p.estado = EstadoParticipante.RECHAZO
    db.commit()


# ---- Salir, quitar y roles -------------------------------------------------------------------------------------


def salir(db: Session, usuario: Usuario, ident: str) -> None:
    conv = _grupo(db, ident, bloquear=True)
    p = _exigir_activo(db, conv, usuario)
    if p.rol == RolParticipante.CREADOR:
        otro_admin = db.scalar(
            select(Participante)
            .where(
                Participante.conversacion_id == conv.id,
                Participante.estado == EstadoParticipante.ACTIVO,
                Participante.usuario_id != usuario.id,
            )
            .order_by((Participante.rol == RolParticipante.ADMINISTRADOR).desc(), Participante.unido_en)
            .limit(1)
        )
        if otro_admin is not None:
            otro_admin.rol = RolParticipante.CREADOR  # el grupo no queda sin quien lo administre
    MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.SALIO)
    p.estado = EstadoParticipante.SALIO
    p.salio_en = reloj.ahora()
    p.rol = RolParticipante.MIEMBRO
    _sistema(
        db, conv, f"{_alias(db, usuario.id)} salió del grupo.", {"evento": "miembro_salio", "usuario": str(usuario.id)}
    )
    db.commit()
    timbre.tocar()


def quitar(db: Session, usuario: Usuario, ident: str, miembro: str) -> None:
    conv = _grupo(db, ident, bloquear=True)
    _exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    u = personas.buscar_usuario(db, miembro)
    p = _part(db, conv, u.id) if u else None
    if p is None or p.estado != EstadoParticipante.ACTIVO:
        raise NoEncontrado("Esa persona no está en el grupo.", "MIEMBRO_NO_ENCONTRADO")
    if p.rol == RolParticipante.CREADOR or p.usuario_id == usuario.id:
        raise SinPermiso("No puedes quitar a quien creó el grupo ni quitarte a ti. Para irte, sal del grupo.")
    MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.QUITADO)
    p.estado = EstadoParticipante.QUITADO
    p.salio_en = reloj.ahora()
    p.rol = RolParticipante.MIEMBRO
    _sistema(db, conv, f"{_alias(db, usuario.id)} quitó a {_alias(db, p.usuario_id)}.", {"evento": "miembro_quitado"})
    auditoria.registrar(db, "grupo.miembro_quitado", "conversacion", conv.id, usuario, {"usuario": str(p.usuario_id)})
    db.commit()
    timbre.tocar()


def cambiar_rol(db: Session, usuario: Usuario, ident: str, miembro: str, rol: str) -> dict[str, Any]:
    conv = _grupo(db, ident, bloquear=True)
    yo = _exigir_activo(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if yo.rol != RolParticipante.CREADOR:
        raise SinPermiso("Solo quien creó el grupo nombra o quita administradores.")
    if rol not in (RolParticipante.ADMINISTRADOR, RolParticipante.MIEMBRO):
        raise ErrorClover("ROL_INVALIDO", "El rol puede ser «administrador» o «miembro».", 422)
    u = personas.buscar_usuario(db, miembro)
    p = _part(db, conv, u.id) if u else None
    if p is None or p.estado != EstadoParticipante.ACTIVO or p.usuario_id == usuario.id:
        raise NoEncontrado("Esa persona no está en el grupo.", "MIEMBRO_NO_ENCONTRADO")
    p.rol = rol
    db.commit()
    return {"usuario": str(p.usuario_id), "rol": p.rol}


def compartir_rifa(
    db: Session, usuario: Usuario, ident: str, rifa_codigo: str, id_cliente: str | None
) -> dict[str, Any]:
    _grupo(db, ident)
    m, _ = servicio.enviar(db, usuario, ident, "", [], rifa_codigo, id_cliente)
    return servicio.salidas(db, [m], usuario.id)[0]
