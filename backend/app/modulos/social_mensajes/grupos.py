"""Grupos (C26, C27, R25): crear, invitar desde seguidos o por enlace, miembros y roles, salir, rifas compartidas.

Reglas del servidor:
- Nombre de 3 a 40 caracteres y descripción de hasta 200, sin teléfonos, correos ni enlaces (C27).
- Máximo de grupos creados por persona y de miembros por grupo (parámetros «supuesto»).
- Un comprador invita solo a compradores (C27: «Los rifadores no se invitan a grupos»). Un rifador crea grupos
  de seguidores (R25). Invitar respeta «Quién puede escribirte» y los bloqueos (`relaciones.puede_escribir`).
- Nadie entra sin aceptar: la invitación queda «invitado» hasta que la persona entra. Entrar por enlace, a un grupo
  público o como seguidor es pedirlo y que un administrador acepte: todo eso está en `entrada_grupos`.
- Un grupo es privado salvo que quien lo administra lo haga público, con una categoría.
- El enlace de invitación vence y se puede revocar. Uno revocado, vencido o cambiado no vuelve a servir nunca.
- Cerrar un grupo: solo quien lo creó, y no se puede volver a abrir. Quien estaba lo sigue leyendo.
- Quitar miembros: administradores (no al creador). Nombrar o quitar administradores: el creador.
- Con una sanción que impide escribir no se crea, no se invita ni se entra a grupos.
"""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.core.seguridad import codigo_alfanumerico
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.social_mensajes import (
    entrada_grupos,
    filtro,
    fotos,
    personas,
    reglas,
    sanciones,
    servicio,
    tarjetas,
    timbre,
)
from app.modulos.social_mensajes.modelos import (
    MAQUINA_CONVERSACION,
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
NO_ENCONTRADO = "No encontramos ese grupo."


def buscar(db: Session, ident: str, bloquear: bool = False) -> Conversacion:
    try:
        conv = servicio.obtener(db, ident, bloquear=bloquear)
    except NoEncontrado as exc:
        raise NoEncontrado(NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO") from exc
    if conv.tipo != TipoConversacion.GRUPO:
        raise NoEncontrado(NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    return conv


def participante(db: Session, conv: Conversacion, uid: uuid.UUID) -> Participante | None:
    return db.get(Participante, (conv.id, uid))


def exigir_activo(db: Session, conv: Conversacion, usuario: Usuario) -> Participante:
    sanciones.exigir_no_expulsado(db, usuario)
    p = participante(db, conv, usuario.id)
    if p is None or p.estado != EstadoParticipante.ACTIVO:
        raise NoEncontrado(NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    return p


def exigir_admin(db: Session, conv: Conversacion, usuario: Usuario) -> Participante:
    p = exigir_activo(db, conv, usuario)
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


def _poner_enlace(db: Session, conv: Conversacion, dias: int | None = None) -> None:
    conv.enlace_codigo = _nuevo_enlace(db)
    conv.enlace_activo = True
    conv.enlace_vence_en = reloj.ahora() + timedelta(days=dias or int(reglas.parametro(db, "grupo_enlace_dias")))


def quitar_enlace(conv: Conversacion) -> None:
    """El código se borra: activar el enlace otra vez crea uno nuevo."""
    conv.enlace_codigo = None
    conv.enlace_activo = False
    conv.enlace_vence_en = None


def enlace_vigente(conv: Conversacion) -> bool:
    return bool(
        conv.enlace_activo
        and conv.enlace_codigo
        and conv.enlace_vence_en is not None
        and conv.enlace_vence_en > reloj.ahora()
    )


def _salida_enlace(conv: Conversacion) -> dict[str, Any]:
    vigente = enlace_vigente(conv)
    return {
        "activo": vigente,
        "codigo": conv.enlace_codigo if vigente else None,
        "url": f"/g/{conv.enlace_codigo}" if vigente else None,
        "vence_en": conv.enlace_vence_en,
        "vencido": bool(conv.enlace_codigo and not vigente),
    }


def miembros_activos(db: Session, conv: Conversacion) -> int:
    return int(
        db.scalar(
            select(func.count()).where(
                Participante.conversacion_id == conv.id, Participante.estado == EstadoParticipante.ACTIVO
            )
        )
        or 0
    )


def mensaje_sistema(db: Session, conv: Conversacion, texto: str, datos: dict[str, Any] | None = None) -> Mensaje:
    return servicio.insertar_mensaje(db, conv, None, TipoMensaje.SISTEMA, texto, datos=datos or {})


def alias(db: Session, uid: uuid.UUID) -> str:
    p = personas.persona(db, uid)
    return p.nombre if p else "alguien"


def administradores(db: Session, conv: Conversacion) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(Participante.usuario_id).where(
                Participante.conversacion_id == conv.id,
                Participante.estado == EstadoParticipante.ACTIVO,
                Participante.rol.in_(_ADMIN),
            )
        )
    )


def datos_evento(conv: Conversacion) -> dict[str, Any]:
    return {"grupo_id": str(conv.id), "grupo_codigo": conv.codigo}


def razon_no_invitar(db: Session, invitador: Usuario, invitado_id: uuid.UUID) -> str | None:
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
        razon = razon_no_invitar(db, invitador, uid)
        p = participante(db, conv, uid)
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
        db.flush()
        eventos.publicar(
            db, "grupo.invitacion", {**datos_evento(conv), "usuario_id": str(uid), "invitado_por": str(invitador.id)}
        )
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
    publico, categoria = _publico_y_categoria(db, bool(datos.get("publico")), datos.get("categoria"))
    ahora = reloj.ahora()
    conv = Conversacion(
        tipo=TipoConversacion.GRUPO,
        nombre=nombre,
        descripcion=descripcion,
        creado_por=usuario.id,
        entrada=entrada,
        publico=publico,
        categoria=categoria,
        enlace_activo=False,
        estado=EstadoConversacion.ACTIVA,
    )
    if datos.get("enlace_activo", True):
        _poner_enlace(db, conv)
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
    if foto:
        fotos.enviar_a_revision(db, conv, usuario.id, foto)
    invitaciones = _invitar(db, conv, usuario, list(datos.get("invitar") or []))
    invitados = [i for i in invitaciones if i["invitado"]]
    texto = "Creaste el grupo."
    if invitados:
        nombres = [alias(db, uuid.UUID(i["usuario"])) for i in invitados]
        texto = f"Creaste el grupo. Invitaste a {_lista(nombres)}."
    mensaje_sistema(db, conv, texto, {"evento": "grupo_creado", "por": str(usuario.id)})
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


def _publico_y_categoria(db: Session, publico: bool, categoria: str | None) -> tuple[bool, str | None]:
    valor = entrada_grupos.validar_categoria(db, categoria)
    if publico and valor is None:
        raise ErrorClover(
            "CATEGORIA_REQUERIDA",
            "Elige de qué es el grupo: así lo encuentra la gente a la que le gusta.",
            422,
            detalles={"campo": "categoria"},
        )
    return publico, valor


def editar(db: Session, usuario: Usuario, ident: str, cambios: dict[str, Any]) -> dict[str, Any]:
    conv = buscar(db, ident, bloquear=True)
    exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión o cerrado: no se puede editar.")
    if "nombre" in cambios or "descripcion" in cambios:
        nombre, descripcion = _validar_textos(
            db, usuario, cambios.get("nombre", conv.nombre), cambios.get("descripcion", conv.descripcion)
        )
        conv = buscar(db, ident, bloquear=True)
        conv.nombre, conv.descripcion = nombre, descripcion
    if "foto_ref" in cambios:
        foto = (cambios.get("foto_ref") or "").strip() or None
        if foto:
            if foto != conv.foto_ref:
                archivos.validar_referencia(db, foto, usuario.id, {PROPOSITO_FOTO_GRUPO})
                fotos.enviar_a_revision(db, conv, usuario.id, foto)  # la anterior se ve hasta que se apruebe
        else:
            fotos.retirar_del_grupo(db, conv)
            conv.foto_ref = None
    if cambios.get("enlace_activo") is not None:
        if not cambios["enlace_activo"]:
            quitar_enlace(conv)
        elif not enlace_vigente(conv):
            _poner_enlace(db, conv)
    if cambios.get("entrada") is not None:
        if cambios["entrada"] not in {e.value for e in EntradaGrupo}:
            raise ErrorClover("ENTRADA_INVALIDA", "Elige quién puede entrar al grupo.", 422)
        if cambios["entrada"] == EntradaGrupo.SEGUIDORES and not personas.es_rifador(db, conv.creado_por):
            raise ErrorClover("ENTRADA_INVALIDA", "Solo los grupos de un rifador admiten a sus seguidores.", 422)
        conv.entrada = cambios["entrada"]
    if "publico" in cambios or "categoria" in cambios:
        era_publico = conv.publico
        quiere = era_publico if cambios.get("publico") is None else bool(cambios["publico"])
        conv.publico, conv.categoria = _publico_y_categoria(db, quiere, cambios.get("categoria", conv.categoria))
        if conv.publico and not era_publico:
            fotos.revisar_lo_anterior(db, conv)
            # Quien entró cuando era privado no eligió que se supiera: no aparece en su perfil hasta que lo active.
            db.execute(
                update(Participante)
                .where(Participante.conversacion_id == conv.id, Participante.en_perfil.is_(None))
                .values(en_perfil=False)
            )
        if conv.publico != era_publico:
            mensaje_sistema(
                db,
                conv,
                f"{alias(db, usuario.id)} hizo {'público' if conv.publico else 'privado'} el grupo.",
                {"evento": "grupo_publico" if conv.publico else "grupo_privado"},
            )
    auditoria.registrar(db, "grupo.editado", "conversacion", conv.id, usuario, {"campos": sorted(cambios)})
    db.commit()
    return detalle(db, usuario, str(conv.id))


def regenerar_enlace(db: Session, usuario: Usuario, ident: str, dias: int | None = None) -> dict[str, Any]:
    """Un enlace nuevo; el anterior deja de servir en ese momento."""
    conv = buscar(db, ident, bloquear=True)
    exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión o cerrado: no se puede editar.")
    _poner_enlace(db, conv, dias)
    # El código no va a la bitácora: con él se pide entrar.
    auditoria.registrar(
        db, "grupo.enlace_creado", "conversacion", conv.id, usuario, {"vence_en": conv.enlace_vence_en.isoformat()}
    )
    db.commit()
    return {"enlace": conv.enlace_codigo, **_salida_enlace(conv)}


def revocar_enlace(db: Session, usuario: Usuario, ident: str) -> None:
    """Se puede repetir. Quien ya pidió entrar sigue en la lista: decide quien administra."""
    conv = buscar(db, ident, bloquear=True)
    exigir_admin(db, conv, usuario)
    if conv.enlace_codigo is not None:
        quitar_enlace(conv)
        auditoria.registrar(db, "grupo.enlace_revocado", "conversacion", conv.id, usuario, {})
    db.commit()


# ---- Consultas ------------------------------------------------------------------------------------------------


def detalle(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    conv = buscar(db, ident)
    sanciones.exigir_no_expulsado(db, usuario)
    p = participante(db, conv, usuario.id)
    if p is None or p.estado not in (
        EstadoParticipante.ACTIVO,
        EstadoParticipante.INVITADO,
        EstadoParticipante.SALIO,
        EstadoParticipante.QUITADO,
    ):
        return entrada_grupos.vista(db, usuario, conv, p)
    admin = p.rol in _ADMIN and p.estado == EstadoParticipante.ACTIVO
    salida: dict[str, Any] = {
        "id": str(conv.id),
        "codigo": conv.codigo,
        "nombre": conv.nombre,
        "descripcion": conv.descripcion,
        "foto_ref": conv.foto_ref,
        "estado": conv.estado,
        "entrada": conv.entrada,
        "publico": conv.publico,
        "categoria": conv.categoria,
        "foto_url": enlaces.foto_grupo(conv.codigo, conv.foto_ref),
        "foto_en_revision": fotos.del_grupo(db, conv, usuario.id),
        "miembros": miembros_activos(db, conv),
        "mi_rol": p.rol,
        "mi_estado": p.estado,
        "reglas": reglas.REGLAS_GRUPO,
        "creado_por": personas.persona(db, conv.creado_por).salida() if conv.creado_por else None,
        "creado_en": conv.creada_en,
        "enlace": None,
        "en_perfil": servicio.en_perfil(conv, p) if p.estado == EstadoParticipante.ACTIVO else None,
        "solicitudes_pendientes": entrada_grupos.contar_solicitudes(db, conv) if admin else None,
    }
    if admin:
        salida["enlace"] = _salida_enlace(conv)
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
        conv = db.get(Conversacion, uuid.UUID(str(f["id"]))) if f["rol"] in _ADMIN else None
        f["solicitudes_pendientes"] = entrada_grupos.contar_solicitudes(db, conv) if conv else None
    creados = db.scalar(
        select(func.count()).where(
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.creado_por == usuario.id,
            Conversacion.estado != EstadoConversacion.CERRADA,
        )
    )
    return {
        "items": filas,
        "creados": int(creados or 0),
        "maximo": int(reglas.parametro(db, "grupos_creados_maximo")),
        "solicitudes_enviadas": entrada_grupos.mis_solicitudes(db, usuario),
        "cerrados": _cerrados(db, usuario),
    }


def _cerrados(db: Session, usuario: Usuario) -> list[dict[str, Any]]:
    """Los grupos cerrados en los que estaba: solo para leer lo que se habló."""
    filas = db.execute(
        select(Conversacion, Participante.rol)
        .join(Participante, Participante.conversacion_id == Conversacion.id)
        .where(
            Participante.usuario_id == usuario.id,
            Participante.estado == EstadoParticipante.ACTIVO,
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.estado == EstadoConversacion.CERRADA,
        )
        .order_by(Conversacion.ultimo_mensaje_en.desc().nulls_last(), Conversacion.id)
        .limit(50)
    ).all()
    return [
        {
            "id": str(c.id),
            "codigo": c.codigo,
            "nombre": c.nombre,
            "foto_url": enlaces.foto_grupo(c.codigo, c.foto_ref),
            "rol": rol,
            "estado": c.estado,
            "miembros": miembros_activos(db, c),
            "ultimo_mensaje_en": c.ultimo_mensaje_en,
        }
        for c, rol in filas
    ]


def miembros(db: Session, usuario: Usuario, ident: str, q: str | None = None) -> list[dict[str, Any]]:
    conv = buscar(db, ident)
    yo = exigir_activo(db, conv, usuario)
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
    conv = buscar(db, ident)
    exigir_activo(db, conv, usuario)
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
    conv = buscar(db, ident, bloquear=True)
    exigir_activo(db, conv, usuario)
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
            "miembros": miembros_activos(db, c),
            "invitado_por": gente[p.invitado_por].salida() if p.invitado_por in gente else None,
            "invitado_en": p.invitado_en,
        }
        for p, c in filas
    ]


def rechazar_invitacion(db: Session, usuario: Usuario, ident: str) -> None:
    conv = buscar(db, ident, bloquear=True)
    p = participante(db, conv, usuario.id)
    if p is None or p.estado != EstadoParticipante.INVITADO:
        raise NoEncontrado("No tienes una invitación a este grupo.", "INVITACION_NO_ENCONTRADA")
    p.estado = EstadoParticipante.RECHAZO
    db.commit()


# ---- Salir, quitar y roles -------------------------------------------------------------------------------------


def salir(db: Session, usuario: Usuario, ident: str) -> None:
    conv = buscar(db, ident, bloquear=True)
    p = exigir_activo(db, conv, usuario)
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
    mensaje_sistema(
        db, conv, f"{alias(db, usuario.id)} salió del grupo.", {"evento": "miembro_salio", "usuario": str(usuario.id)}
    )
    db.commit()
    timbre.tocar()


def cerrar(db: Session, usuario: Usuario, ident: str) -> None:
    """«Los miembros dejan de poder escribir. No se puede volver a abrir.»"""
    conv = buscar(db, ident, bloquear=True)
    yo = exigir_activo(db, conv, usuario)
    if yo.rol != RolParticipante.CREADOR:
        raise SinPermiso("Solo quien creó el grupo puede cerrarlo.")
    if conv.estado != EstadoConversacion.ACTIVA:
        # En revisión decide el equipo de Clover: cerrarlo no borra un reporte.
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión o ya está cerrado.")
    mensaje_sistema(db, conv, f"{alias(db, usuario.id)} cerró el grupo.", {"evento": "grupo_cerrado"})
    MAQUINA_CONVERSACION.validar(conv.estado, EstadoConversacion.CERRADA)
    conv.estado = EstadoConversacion.CERRADA
    quitar_enlace(conv)
    auditoria.registrar(db, "grupo.cerrado", "conversacion", conv.id, usuario, {"codigo": conv.codigo})
    db.commit()
    timbre.tocar()


def quitar(db: Session, usuario: Usuario, ident: str, miembro: str) -> None:
    conv = buscar(db, ident, bloquear=True)
    exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    u = personas.buscar_usuario(db, miembro)
    p = participante(db, conv, u.id) if u else None
    if p is None or p.estado != EstadoParticipante.ACTIVO:
        raise NoEncontrado("Esa persona no está en el grupo.", "MIEMBRO_NO_ENCONTRADO")
    if p.rol == RolParticipante.CREADOR or p.usuario_id == usuario.id:
        raise SinPermiso("No puedes quitar a quien creó el grupo ni quitarte a ti. Para irte, sal del grupo.")
    MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.QUITADO)
    p.estado = EstadoParticipante.QUITADO
    p.salio_en = reloj.ahora()
    p.rol = RolParticipante.MIEMBRO
    mensaje_sistema(
        db, conv, f"{alias(db, usuario.id)} quitó a {alias(db, p.usuario_id)}.", {"evento": "miembro_quitado"}
    )
    auditoria.registrar(db, "grupo.miembro_quitado", "conversacion", conv.id, usuario, {"usuario": str(p.usuario_id)})
    db.commit()
    timbre.tocar()


def cambiar_rol(db: Session, usuario: Usuario, ident: str, miembro: str, rol: str) -> dict[str, Any]:
    conv = buscar(db, ident, bloquear=True)
    yo = exigir_activo(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if yo.rol != RolParticipante.CREADOR:
        raise SinPermiso("Solo quien creó el grupo nombra o quita administradores.")
    if rol not in (RolParticipante.ADMINISTRADOR, RolParticipante.MIEMBRO):
        raise ErrorClover("ROL_INVALIDO", "El rol puede ser «administrador» o «miembro».", 422)
    u = personas.buscar_usuario(db, miembro)
    p = participante(db, conv, u.id) if u else None
    if p is None or p.estado != EstadoParticipante.ACTIVO or p.usuario_id == usuario.id:
        raise NoEncontrado("Esa persona no está en el grupo.", "MIEMBRO_NO_ENCONTRADO")
    p.rol = rol
    db.commit()
    return {"usuario": str(p.usuario_id), "rol": p.rol}


def compartir_rifa(
    db: Session, usuario: Usuario, ident: str, rifa_codigo: str, id_cliente: str | None
) -> dict[str, Any]:
    buscar(db, ident)
    m, _ = servicio.enviar(db, usuario, ident, "", [], rifa_codigo, id_cliente)
    return servicio.salidas(db, [m], usuario.id)[0]
