"""Entrar a un grupo y encontrarlo: enlace, grupos públicos, pedir entrar, a quién invitar y el perfil.

- **Con invitación** se entra al aceptarla. **Con el enlace, por ser público o por seguir al rifador que lo creó** se
  pide entrar: la persona queda «solicitado» y no ve los mensajes ni los miembros hasta que un administrador la acepte.
- A quien no aceptaron no se le avisa; puede volver a pedirlo después de unos días. Quien salió o fue quitado vuelve
  solo si alguien lo invita («Para volver, alguien tiene que invitarte»).
- Un grupo público muestra su nombre, descripción, foto, categoría y cuántas personas tiene. Nunca quiénes.
- Quien está bloqueado con quien creó el grupo recibe 404, igual que si no existiera.
- Los rifadores crean grupos, pero no entran a los de otros (C27).
"""

import uuid
from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado, SinPermiso
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import enlaces
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.social_mensajes import grupos, personas, reglas, sanciones, servicio, tarjetas, timbre
from app.modulos.social_mensajes.modelos import (
    MAQUINA_PARTICIPANTE,
    Conversacion,
    EntradaGrupo,
    EstadoConversacion,
    EstadoParticipante,
    Participante,
    RolParticipante,
    TipoConversacion,
)

_ACTIVO = EstadoParticipante.ACTIVO
BUSQUEDA_MINIMO = 3


# ---- Lo que ve quien no está adentro ------------------------------------------------------------------------------


def _espera_hasta(db: Session, p: Participante | None) -> datetime | None:
    """Hasta cuándo no puede volver a pedir entrar, si no lo aceptaron hace poco."""
    if p is None or p.estado != EstadoParticipante.RECHAZO or p.solicitud_rechazada_en is None:
        return None
    hasta = p.solicitud_rechazada_en + timedelta(days=int(reglas.parametro(db, "grupo_espera_dias")))
    return hasta if hasta > reloj.ahora() else None


def _cupo_abierto(db: Session, conv: Conversacion, miembros: int) -> bool:
    return miembros < int(reglas.parametro(db, "grupo_miembros_maximo"))


def _abierto_a(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> bool:
    """¿Se puede pedir entrar sin el enlace?"""
    if conv.publico:
        return True
    return (
        conv.entrada == EntradaGrupo.SEGUIDORES
        and conv.creado_por is not None
        and servicio.relaciones().sigue_a(db, usuario_id, conv.creado_por)
    )


def _bloqueado(db: Session, conv: Conversacion, usuario_id: uuid.UUID) -> bool:
    return bool(conv.creado_por and servicio.relaciones().esta_bloqueado(db, usuario_id, conv.creado_por))


def fichas(db: Session, convs: list[Conversacion], visor: uuid.UUID | None) -> list[dict[str, Any]]:
    """`Grupos` (proveedor): cada grupo como lo ve `visor`. De uno privado en el que no está, solo nombre y cantidad."""
    if not convs:
        return []
    ids = [c.id for c in convs]
    cantidades: dict[uuid.UUID, int] = {
        cid: n
        for cid, n in db.execute(
            select(Participante.conversacion_id, func.count())
            .where(Participante.conversacion_id.in_(ids), Participante.estado == _ACTIVO)
            .group_by(Participante.conversacion_id)
        )
    }
    mios = (
        {
            p.conversacion_id: p
            for p in db.scalars(
                select(Participante).where(Participante.conversacion_id.in_(ids), Participante.usuario_id == visor)
            )
        }
        if visor
        else {}
    )
    nombres = {c.grupo: c.grupo_nombre for c in catalogo.categorias(db, solo_usables=False)}
    puede_entrar = visor is not None and not personas.es_rifador(db, visor)
    salida = []
    for c in convs:
        p = mios.get(c.id)
        dentro = p is not None and p.estado == _ACTIVO
        se_ve = c.publico or dentro
        miembros = cantidades.get(c.id, 0)
        libre = p is None or (p.estado == EstadoParticipante.RECHAZO and _espera_hasta(db, p) is None)
        salida.append(
            {
                "id": str(c.id),
                "codigo": c.codigo,
                "nombre": c.nombre,
                "descripcion": c.descripcion if se_ve else None,
                "miembros": miembros,
                "miembros_texto": f"{miembros} miembro" + ("" if miembros == 1 else "s"),
                "categoria": {"codigo": c.categoria, "nombre": nombres.get(c.categoria, c.categoria)}
                if c.categoria and se_ve
                else None,
                "publico": c.publico,
                "foto_url": enlaces.foto_grupo(c.codigo, c.foto_ref) if se_ve else None,
                "tu_tambien": dentro,
                "mi_estado": p.estado
                if p and p.estado in (_ACTIVO, EstadoParticipante.INVITADO, EstadoParticipante.SOLICITADO)
                else None,
                "puedes_pedir": bool(
                    visor
                    and puede_entrar
                    and libre
                    and c.estado == EstadoConversacion.ACTIVA
                    and _cupo_abierto(db, c, miembros)
                    and _abierto_a(db, c, visor)
                ),
            }
        )
    return salida


def vista(db: Session, usuario: Usuario, conv: Conversacion, p: Participante | None) -> dict[str, Any]:
    """`GET /grupos/{ident}` de quien no está adentro: un grupo público, o uno al que ya pidió entrar."""
    pidio = p is not None and p.estado == EstadoParticipante.SOLICITADO
    if conv.estado != EstadoConversacion.ACTIVA or not (conv.publico or pidio) or _bloqueado(db, conv, usuario.id):
        raise NoEncontrado(grupos.NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    creador = personas.persona(db, conv.creado_por) if conv.creado_por else None
    return {
        **fichas(db, [conv], usuario.id)[0],
        "estado": conv.estado,
        "entrada": conv.entrada,
        "mi_rol": None,
        "reglas": reglas.REGLAS_GRUPO,
        "creado_por": creador.salida() if creador else None,
        "creado_en": conv.creada_en,
        "enlace": None,
        "puede_escribir": False,
        "razon": "solicitud_pendiente" if pidio else "no_eres_miembro",
    }


def vista_enlace(db: Session, usuario: Usuario | None, codigo: str) -> dict[str, Any]:
    """Lo que dice un enlace de invitación. Sin sesión: nombre, tema, descripción y cuántas personas hay, nada más.

    Vencido, anulado, de un grupo cerrado o inventado responden lo mismo."""
    if usuario is not None:
        sanciones.exigir_no_expulsado(db, usuario)
    conv = db.scalar(
        select(Conversacion).where(
            Conversacion.enlace_codigo == (codigo or "").strip(),
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.enlace_activo.is_(True),
            Conversacion.estado == EstadoConversacion.ACTIVA,
        )
    )
    if conv is None or not grupos.enlace_vigente(conv) or (usuario is not None and _bloqueado(db, conv, usuario.id)):
        raise NoEncontrado("Este enlace ya no sirve. Pide uno nuevo a quien te invitó.", "ENLACE_NO_VALIDO")
    publica = {
        "nombre": conv.nombre,
        "tema": _tema(db, conv),
        "descripcion": conv.descripcion,
        "miembros": grupos.miembros_activos(db, conv),
    }
    if usuario is None:
        return publica
    p = grupos.participante(db, conv, usuario.id)
    foto = enlaces.foto_grupo(conv.codigo, conv.foto_ref)
    return {
        "grupo_id": str(conv.id),
        "codigo": conv.codigo,
        **publica,
        "foto_url": f"{foto}&enlace={conv.enlace_codigo}" if foto else None,
        "publico": conv.publico,
        "ya_eres_miembro": bool(p and p.estado == _ACTIVO),
        "solicitud_enviada": bool(p and p.estado == EstadoParticipante.SOLICITADO),
        "vence_en": conv.enlace_vence_en,
        "entra_directo": bool(p and p.estado == EstadoParticipante.INVITADO),
        "reglas": reglas.REGLAS_GRUPO,
    }


def _tema(db: Session, conv: Conversacion) -> dict[str, Any] | None:
    if not conv.categoria:
        return None
    nombres = {c.grupo: c.grupo_nombre for c in catalogo.categorias(db, solo_usables=False)}
    return {"codigo": conv.categoria, "nombre": nombres.get(conv.categoria, conv.categoria)}


def foto(db: Session, usuario: Usuario, ident: str, enlace: str | None = None) -> Archivo:
    """La foto, para quien está, a quien invitaron, quien pidió entrar, quien tiene el enlace o si es público."""
    no = NoEncontrado("Este grupo no tiene foto.", "FOTO_NO_ENCONTRADA")
    sanciones.exigir_no_expulsado(db, usuario)
    conv = grupos.buscar(db, ident)
    p = grupos.participante(db, conv, usuario.id)
    adentro = p is not None and p.estado == _ACTIVO
    por_enlace = bool(enlace) and grupos.enlace_vigente(conv) and conv.enlace_codigo == enlace
    cerca = p is not None and p.estado in (EstadoParticipante.INVITADO, EstadoParticipante.SOLICITADO)
    if not adentro and (
        conv.estado != EstadoConversacion.ACTIVA
        or not (cerca or por_enlace or conv.publico)
        or _bloqueado(db, conv, usuario.id)
    ):
        raise no
    if not conv.foto_ref:
        raise no
    return archivos.publico(db, conv.foto_ref, {grupos.PROPOSITO_FOTO_GRUPO})


# ---- Grupos públicos ------------------------------------------------------------------------------------------------


def validar_categoria(db: Session, categoria: str | None) -> str | None:
    """Un grupo de interés del catálogo («vehiculos»): los mismos que la persona elige en sus intereses."""
    valor = (categoria or "").strip().lower() or None
    if valor is not None and valor not in {c.grupo for c in catalogo.categorias(db, solo_usables=False)}:
        raise ErrorClover(
            "CATEGORIA_INVALIDA", "Elige una categoría de la lista.", 422, detalles={"campo": "categoria"}
        )
    return valor


def _buscar_publicos(
    db: Session, visor: uuid.UUID, q: str | None, categorias: Iterable[str] | None, limite: int
) -> list[Conversacion]:
    yo = aliased(Participante)
    cantidad = (
        select(func.count())
        .where(Participante.conversacion_id == Conversacion.id, Participante.estado == _ACTIVO)
        .correlate(Conversacion)
        .scalar_subquery()
    )
    consulta = (
        select(Conversacion)
        .outerjoin(yo, (yo.conversacion_id == Conversacion.id) & (yo.usuario_id == visor))
        .where(
            Conversacion.publico.is_(True),
            Conversacion.tipo == TipoConversacion.GRUPO,
            Conversacion.estado == EstadoConversacion.ACTIVA,
            or_(yo.estado.is_(None), yo.estado != _ACTIVO),
        )
        .order_by(cantidad.desc(), Conversacion.creada_en.desc(), Conversacion.id)
    )
    if categorias:
        consulta = consulta.where(Conversacion.categoria.in_(list(categorias)))
    termino = (q or "").strip().lower()
    if termino:
        consulta = consulta.where(func.lower(Conversacion.nombre).contains(termino, autoescape=True))
    rel = servicio.relaciones()
    salida: list[Conversacion] = []
    for c in db.scalars(consulta.limit(limite * 3)):
        if c.creado_por and rel.esta_bloqueado(db, visor, c.creado_por):
            continue
        salida.append(c)
        if len(salida) >= limite:
            break
    return salida


def publicos(db: Session, usuario: Usuario, q: str | None, categoria: str | None) -> dict[str, Any]:
    sanciones.exigir_no_expulsado(db, usuario)
    _exigir_comprador(db, usuario)
    if q and len(q.strip()) < BUSQUEDA_MINIMO:
        raise ErrorClover("BUSQUEDA_CORTA", f"Escribe al menos {BUSQUEDA_MINIMO} letras.", 422, detalles={"campo": "q"})
    valor = validar_categoria(db, categoria)
    filas = _buscar_publicos(db, usuario.id, q, [valor] if valor else None, 50)
    return {
        "items": fichas(db, filas, usuario.id),
        "total": len(filas),
        "vacio": None if filas else "No encontramos grupos abiertos.",
    }


class ProveedorGrupos:
    """Proveedor `grupos`: lo que otros módulos muestran de los grupos (perfil, comunidad)."""

    def de_perfil(self, db: Session, usuario: uuid.UUID, visor: uuid.UUID | None) -> list[dict[str, Any]]:
        filas = db.execute(
            select(Conversacion, Participante)
            .join(Participante, Participante.conversacion_id == Conversacion.id)
            .where(
                Participante.usuario_id == usuario,
                Participante.estado == _ACTIVO,
                Conversacion.tipo == TipoConversacion.GRUPO,
                Conversacion.estado == EstadoConversacion.ACTIVA,
            )
            .order_by(Conversacion.creada_en, Conversacion.id)
        ).all()
        if visor != usuario:
            filas = [
                (c, p)
                for c, p in filas
                if servicio.en_perfil(c, p) and not (visor and _bloqueado(db, c, visor) and c.creado_por != visor)
            ]
        salida = fichas(db, [c for c, _ in filas], visor)
        if visor == usuario:
            for ficha, (c, p) in zip(salida, filas, strict=True):
                ficha["en_perfil"] = servicio.en_perfil(c, p)
        return salida

    def en_comun(self, db: Session, a: uuid.UUID, b: uuid.UUID) -> int:
        otra = aliased(Participante)
        return (
            db.scalar(
                select(func.count())
                .select_from(Participante)
                .join(otra, otra.conversacion_id == Participante.conversacion_id)
                .join(Conversacion, Conversacion.id == Participante.conversacion_id)
                .where(
                    Participante.usuario_id == a,
                    otra.usuario_id == b,
                    Participante.estado == _ACTIVO,
                    otra.estado == _ACTIVO,
                    Conversacion.tipo == TipoConversacion.GRUPO,
                    Conversacion.estado == EstadoConversacion.ACTIVA,
                )
            )
            or 0
        )

    def publicos(
        self, db: Session, visor: uuid.UUID, q: str | None = None, categorias: list[str] | None = None, limite: int = 10
    ) -> list[dict[str, Any]]:
        return fichas(db, _buscar_publicos(db, visor, q, categorias, limite), visor)


# ---- Entrar o pedir entrar ------------------------------------------------------------------------------------------


def _exigir_comprador(db: Session, usuario: Usuario) -> None:
    if personas.es_rifador(db, usuario.id) or personas.es_del_panel_solamente(db, usuario.id):
        raise SinPermiso("Los grupos de otras personas son para quienes compran boletos.")


def _exigir_cupo(db: Session, conv: Conversacion) -> None:
    maximo = int(reglas.parametro(db, "grupo_miembros_maximo"))
    if grupos.miembros_activos(db, conv) >= maximo:
        raise Conflicto("GRUPO_LLENO", f"Este grupo llegó al máximo de {maximo:,} miembros.".replace(",", "."))


def _activar(db: Session, conv: Conversacion, p: Participante, texto: str) -> None:
    MAQUINA_PARTICIPANTE.validar(p.estado, _ACTIVO)
    p.estado = _ACTIVO
    p.rol = RolParticipante.MIEMBRO
    p.unido_en = reloj.ahora()
    p.salio_en = None
    p.leido_hasta = conv.ultima_secuencia  # no hereda «no leídos» del historial
    db.flush()
    grupos.mensaje_sistema(db, conv, texto, {"evento": "miembro_entro", "usuario": str(p.usuario_id)})


def unirse(db: Session, usuario: Usuario, ident: str, enlace: str | None = None) -> dict[str, Any]:
    """Con invitación, entra. Si no, pide entrar (`mi_estado` = «solicitado»). Se puede repetir sin duplicar."""
    no = NoEncontrado(grupos.NO_ENCONTRADO, "GRUPO_NO_ENCONTRADO")
    conv = grupos.buscar(db, ident, bloquear=True)
    sanciones.exigir_no_expulsado(db, usuario)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise no
    p = grupos.participante(db, conv, usuario.id)
    if p is not None and p.estado == _ACTIVO:
        return grupos.detalle(db, usuario, str(conv.id))
    invitado = p is not None and p.estado == EstadoParticipante.INVITADO
    pedido = p is not None and p.estado == EstadoParticipante.SOLICITADO
    por_enlace = bool(enlace) and grupos.enlace_vigente(conv) and conv.enlace_codigo == (enlace or "").strip()
    if not (invitado or pedido or por_enlace or _abierto_a(db, conv, usuario.id)):
        raise no
    if _bloqueado(db, conv, usuario.id):
        raise no
    if pedido:
        return grupos.detalle(db, usuario, str(conv.id))
    if p is not None and p.estado == EstadoParticipante.QUITADO:
        raise SinPermiso("Te quitaron de este grupo. Puedes volver si alguien te invita.")
    if p is not None and p.estado == EstadoParticipante.SALIO:
        raise SinPermiso("Saliste de este grupo. Para volver, alguien tiene que invitarte.")
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    _exigir_comprador(db, usuario)
    if usuario.mayor_de_edad_declarado_en is None:
        raise ErrorClover(
            "MAYOR_DE_EDAD_REQUERIDO", "Para entrar a un grupo confirma primero que eres mayor de edad.", 403
        )
    _exigir_cupo(db, conv)
    if invitado:
        assert p is not None
        quien = grupos.alias(db, usuario.id)
        texto = (
            f"{grupos.alias(db, p.invitado_por)} agregó a {quien}." if p.invitado_por else f"{quien} entró al grupo."
        )
        _activar(db, conv, p, texto)
    else:
        _pedir(db, usuario, conv, p)
    db.commit()
    timbre.tocar()
    return grupos.detalle(db, usuario, str(conv.id))


def _pedir(db: Session, usuario: Usuario, conv: Conversacion, p: Participante | None) -> None:
    espera = _espera_hasta(db, p)
    if espera is not None:
        fecha = f"{espera.astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}"
        raise Conflicto(
            "SOLICITUD_EN_ESPERA",
            f"Ya pediste entrar a este grupo. Puedes volver a pedirlo desde el {fecha}.",
            detalles={"desde": espera.isoformat()},
        )
    hoy = reloj.en_bogota(reloj.hoy_bogota(), datetime.min.time())
    repite_hoy = p is not None and p.solicitado_en is not None and p.solicitado_en >= hoy
    maximo = int(reglas.parametro(db, "solicitudes_grupo_por_dia"))
    pedidas = db.scalar(
        select(func.count()).where(Participante.usuario_id == usuario.id, Participante.solicitado_en >= hoy)
    )
    if not repite_hoy and (pedidas or 0) >= maximo:
        raise ErrorClover(
            "DEMASIADAS_SOLICITUDES",
            f"Puedes pedir entrar hasta a {maximo} grupos al día.",
            429,
            detalles={"limite": maximo},
        )
    if p is None:
        p = Participante(
            conversacion_id=conv.id,
            usuario_id=usuario.id,
            rol=RolParticipante.MIEMBRO,
            estado=EstadoParticipante.SOLICITADO,
        )
        db.add(p)
    else:
        MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.SOLICITADO)
        p.estado = EstadoParticipante.SOLICITADO
    p.solicitado_en = reloj.ahora()
    p.solicitud_rechazada_en = None
    p.invitado_por = None
    db.flush()
    if not repite_hoy:  # pedir, cancelar y volver a pedir no llena de avisos a quien administra
        eventos.publicar(
            db,
            "grupo.solicitud_recibida",
            {
                **grupos.datos_evento(conv),
                "usuario_id": str(usuario.id),
                "administradores": [str(i) for i in grupos.administradores(db, conv)],
            },
        )


def cancelar_solicitud(db: Session, usuario: Usuario, ident: str) -> None:
    conv = grupos.buscar(db, ident, bloquear=True)
    p = grupos.participante(db, conv, usuario.id)
    if p is None or p.estado != EstadoParticipante.SOLICITADO:
        raise NoEncontrado("No has pedido entrar a este grupo.", "SOLICITUD_NO_ENCONTRADA")
    p.estado = EstadoParticipante.RECHAZO  # sin `solicitud_rechazada_en`: la retiró ella misma y puede volver a pedir
    db.commit()


def mis_solicitudes(db: Session, usuario: Usuario) -> list[dict[str, Any]]:
    filas = db.execute(
        select(Conversacion, Participante.solicitado_en)
        .join(Participante, Participante.conversacion_id == Conversacion.id)
        .where(
            Participante.usuario_id == usuario.id,
            Participante.estado == EstadoParticipante.SOLICITADO,
            Conversacion.estado == EstadoConversacion.ACTIVA,
        )
        .order_by(Participante.solicitado_en.desc())
    ).all()
    visibles = [(c, en) for c, en in filas if not _bloqueado(db, c, usuario.id)]
    salida = fichas(db, [c for c, _ in visibles], usuario.id)
    return [{**f, "solicitado_en": en} for f, (_, en) in zip(salida, visibles, strict=True)]


# ---- Lo que decide quien administra ---------------------------------------------------------------------------------


def _pendientes_sql(conv_id: uuid.UUID) -> Any:
    return (
        select(Participante)
        .join(Usuario, Usuario.id == Participante.usuario_id)
        .where(
            Participante.conversacion_id == conv_id,
            Participante.estado == EstadoParticipante.SOLICITADO,
            Usuario.activo.is_(True),
            Usuario.eliminado_en.is_(None),
        )
        .order_by(Participante.solicitado_en, Participante.usuario_id)
    )


def _por_decidir(db: Session, conv: Conversacion) -> list[Participante]:
    """Sin cuentas expulsadas ni bloqueadas con quien creó el grupo."""
    filas = list(db.scalars(_pendientes_sql(conv.id)))
    fuera = sanciones.expulsados(db, {p.usuario_id for p in filas})
    return [p for p in filas if p.usuario_id not in fuera and not _bloqueado(db, conv, p.usuario_id)]


def contar_solicitudes(db: Session, conv: Conversacion) -> int:
    return len(_por_decidir(db, conv))


def solicitudes(db: Session, usuario: Usuario, ident: str) -> dict[str, Any]:
    conv = grupos.buscar(db, ident)
    grupos.exigir_admin(db, conv, usuario)
    filas = _por_decidir(db, conv)
    gente = personas.personas(db, {p.usuario_id for p in filas})
    items = [{**gente[p.usuario_id].salida(), "solicitado_en": p.solicitado_en} for p in filas if p.usuario_id in gente]
    return {"items": items, "total": len(items), "vacio": None if items else "Nadie ha pedido entrar."}


def _decidir(db: Session, usuario: Usuario, ident: str, persona: str) -> tuple[Conversacion, Participante]:
    conv = grupos.buscar(db, ident, bloquear=True)
    grupos.exigir_admin(db, conv, usuario)
    sanciones.exigir_puede_escribir(db, usuario, conv.id)
    if conv.estado != EstadoConversacion.ACTIVA:
        raise Conflicto("GRUPO_EN_REVISION", "Este grupo está en revisión o cerrado.")
    u = personas.buscar_usuario(db, persona)
    p = grupos.participante(db, conv, u.id) if u else None
    if p is None or p not in _por_decidir(db, conv):
        raise NoEncontrado("Esa persona ya no está pidiendo entrar.", "SOLICITUD_NO_ENCONTRADA")
    return conv, p


def aceptar(db: Session, usuario: Usuario, ident: str, persona: str) -> dict[str, Any]:
    conv, p = _decidir(db, usuario, ident, persona)
    _exigir_cupo(db, conv)
    _activar(db, conv, p, f"{grupos.alias(db, usuario.id)} aceptó a {grupos.alias(db, p.usuario_id)}.")
    eventos.publicar(db, "grupo.solicitud_aceptada", {**grupos.datos_evento(conv), "usuario_id": str(p.usuario_id)})
    auditoria.registrar(
        db, "grupo.solicitud_aceptada", "conversacion", conv.id, usuario, {"usuario": str(p.usuario_id)}
    )
    db.commit()
    timbre.tocar()
    return {"usuario": str(p.usuario_id), "miembros": grupos.miembros_activos(db, conv)}


def rechazar(db: Session, usuario: Usuario, ident: str, persona: str) -> None:
    conv, p = _decidir(db, usuario, ident, persona)
    MAQUINA_PARTICIPANTE.validar(p.estado, EstadoParticipante.RECHAZO)
    p.estado = EstadoParticipante.RECHAZO
    p.solicitud_rechazada_en = reloj.ahora()
    auditoria.registrar(
        db, "grupo.solicitud_rechazada", "conversacion", conv.id, usuario, {"usuario": str(p.usuario_id)}
    )
    db.commit()


# ---- A quién invitar -------------------------------------------------------------------------------------------------


def invitables(db: Session, usuario: Usuario, ident: str, q: str | None) -> dict[str, Any]:
    """«Invitar»: a quienes sigo; un rifador, a sus seguidores."""
    conv = grupos.buscar(db, ident)
    grupos.exigir_activo(db, conv, usuario)
    rel = proveedores.obtener("relaciones")
    soy_rifador = personas.es_rifador(db, usuario.id)
    fuente = rel.seguidores if soy_rifador else rel.seguidos
    ids = fuente(db, usuario.id, q, 50)
    gente = personas.personas(db, set(ids))
    estados = {
        p.usuario_id: p.estado
        for p in db.scalars(
            select(Participante).where(Participante.conversacion_id == conv.id, Participante.usuario_id.in_(ids))
        )
    }
    # Solo a un rifador: en cuántas de SUS rifas compró cada seguidor.
    compras = tarjetas.rifas_compradas_a(db, usuario.id, ids) if soy_rifador else {}
    items = []
    for uid in ids:
        if uid not in gente:
            continue
        razon = grupos.razon_no_invitar(db, usuario, uid)
        if razon == "no_existe":
            continue
        items.append(
            {
                **gente[uid].salida(),
                "recibe_invitaciones": razon is None,
                "en_el_grupo": estados.get(uid) == _ACTIVO,
                "ya_invitado": estados.get(uid) == EstadoParticipante.INVITADO,
                "rifas_que_te_compro": compras.get(uid, 0) if soy_rifador else None,
            }
        )
    return {"items": items, "total": len(items), "vacio": None if items else "No hay a quién invitar todavía."}


def para_invitar(db: Session, usuario: Usuario, persona: str) -> dict[str, Any]:
    """«Invitar a un grupo» desde el perfil de alguien: mis grupos, y en cuáles ya está."""
    sanciones.exigir_no_expulsado(db, usuario)
    u = personas.buscar_usuario(db, persona)
    razon = grupos.razon_no_invitar(db, usuario, u.id) if u else "no_existe"
    if u is None or razon in ("no_existe", "eres_tu") or servicio.relaciones().esta_bloqueado(db, usuario.id, u.id):
        raise NoEncontrado("No encontramos a esa persona.", "USUARIO_NO_ENCONTRADO")
    convs = list(
        db.scalars(
            select(Conversacion)
            .join(Participante, Participante.conversacion_id == Conversacion.id)
            .where(
                Participante.usuario_id == usuario.id,
                Participante.estado == _ACTIVO,
                Conversacion.tipo == TipoConversacion.GRUPO,
                Conversacion.estado == EstadoConversacion.ACTIVA,
            )
            .order_by(Conversacion.nombre, Conversacion.id)
        )
    )
    estados = {
        p.conversacion_id: p.estado
        for p in db.scalars(
            select(Participante).where(
                Participante.usuario_id == u.id, Participante.conversacion_id.in_([c.id for c in convs])
            )
        )
    }
    items = [
        {
            **f,
            "ya_esta": estados.get(c.id) == _ACTIVO,
            "ya_invitado": estados.get(c.id) == EstadoParticipante.INVITADO,
        }
        for f, c in zip(fichas(db, convs, usuario.id), convs, strict=True)
    ]
    return {"recibe_invitaciones": razon is None, "items": items, "total": len(items)}
