"""Alertas de fraude, bloqueos en chats y bloqueos de cuenta (A9).

Regla de oro: **una alerta señala, no condena.** Nada en este archivo bloquea a nadie por su cuenta: `registrar`
solo crea o actualiza la alerta; bloquear exige una persona del equipo con `reclamos.bloquear`, un motivo de la
lista `bloquear_cuenta` y deja evento en la bitácora.

Contrato:
    registrar(db, *, clase, regla, origen, nivel, confianza, titulo, explicacion, evidencia, usuarios, rifa_id,
              sujetos) -> (SopAlerta, creada: bool) | (None, False)      # NO hace commit
    decidir(db, actor, codigo, datos) -> SopAlerta                       # hace commit
    bloquear(db, actor, usuario, motivo_codigo, motivo_detalle, alerta=None, caso=None) -> SopBloqueo  # sin commit
    levantar(db, actor, usuario, motivo_codigo, motivo_detalle) -> SopBloqueo                           # sin commit
    cuenta_bloqueada(db, usuario_id) -> bool
"""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.seguridad import huella
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import comun, declaraciones
from app.modulos.soporte_control.modelos import (
    ESTADOS_ALERTA_ABIERTOS,
    MAQUINA_ALERTA,
    MAQUINA_BLOQUEO,
    AreaCaso,
    ClaseAlerta,
    EstadoAlerta,
    EstadoBloqueo,
    SopAlerta,
    SopBloqueo,
)

# Una alerta descartada no se vuelve a abrir con la misma evidencia: solo si creció o pasaron estos días.
DIAS_SILENCIO_TRAS_DESCARTE = 7

ORIGEN_ROL = {"regla": "regla_automatica", "asistente": "asistente", "mensajes": "regla_mensajes", "equipo": None}
NIVEL_TEXTO = {"alto": "Riesgo alto", "medio": "Riesgo medio", "bajo": "Riesgo bajo"}
ORIGEN_TEXTO = {
    "regla": "Regla automática",
    "asistente": "Asistente",
    "mensajes": "Filtro de mensajes",
    "equipo": "Equipo",
}


def huella_de(regla: str, sujetos: list[str], rifa_id: uuid.UUID | None) -> str:
    """Huella con la que una regla reconoce su propia alerta (regla + sujetos + rifa)."""
    return _huella(regla, sujetos, rifa_id)


def _huella(regla: str, sujetos: list[str], rifa_id: uuid.UUID | None) -> str:
    return huella(f"{regla}|{','.join(sorted(sujetos))}|{rifa_id or ''}")


def registrar(
    db: Session,
    *,
    clase: str,
    regla: str,
    origen: str,
    nivel: str,
    confianza: int,
    titulo: str,
    explicacion: str,
    evidencia: dict[str, Any],
    usuarios: list[uuid.UUID | str],
    rifa_id: uuid.UUID | None = None,
    sujetos: list[str] | None = None,
    conteo: int = 1,
) -> tuple[SopAlerta | None, bool]:
    """Crea la alerta, o actualiza la abierta con la misma huella. NO bloquea a nadie y NO hace commit."""
    ids = sorted({str(u) for u in usuarios})
    h = _huella(regla, sujetos if sujetos is not None else ids, rifa_id)
    ahora = reloj.ahora()
    abierta = db.scalar(
        select(SopAlerta).where(SopAlerta.huella == h, SopAlerta.estado.in_(ESTADOS_ALERTA_ABIERTOS)).with_for_update()
    )
    if abierta is not None:
        if conteo > abierta.conteo:
            abierta.conteo = conteo
            abierta.evidencia = evidencia
            abierta.explicacion = explicacion
            abierta.nivel = nivel
            abierta.confianza = max(abierta.confianza, confianza)
            abierta.actualizado_en = ahora
            comun.evento(db, "La evidencia creció", explicacion[:200], None, alerta_id=abierta.id)
        return abierta, False
    cerrada = db.scalar(
        select(SopAlerta)
        .where(SopAlerta.huella == h, SopAlerta.estado == EstadoAlerta.DESCARTADA)
        .order_by(SopAlerta.decidida_en.desc())
        .limit(1)
    )
    if (
        cerrada is not None
        and conteo <= cerrada.conteo
        and cerrada.decidida_en is not None
        and ahora - cerrada.decidida_en < timedelta(days=DIAS_SILENCIO_TRAS_DESCARTE)
    ):
        return None, False
    alerta = SopAlerta(
        id=uuid.uuid4(),
        clase=clase,
        regla=regla,
        origen=origen,
        nivel=nivel,
        confianza=max(0, min(100, int(confianza))),
        titulo=titulo[:160],
        explicacion=explicacion,
        evidencia=evidencia,
        usuarios=ids,
        rifa_id=rifa_id,
        huella=h,
        conteo=conteo,
        estado=EstadoAlerta.ABIERTA,
        area=AreaCaso.OPERACIONES,
        recibida_en=ahora,
        vence_en=comun.mas_dias_habiles(db, ahora, declaraciones.P_PLAZO_ALERTA),
        actualizado_en=ahora,
    )
    db.add(alerta)
    db.flush()
    db.refresh(alerta)
    comun.evento(db, "Abrió la alerta", ORIGEN_TEXTO.get(origen, origen), None, alerta_id=alerta.id)
    auditoria.registrar(
        db,
        "alerta.abierta",
        "alerta",
        alerta.codigo,
        None,
        {
            "codigo": alerta.codigo,
            "clase": clase,
            "regla": regla,
            "origen": origen,
            "nivel": nivel,
            "confianza": alerta.confianza,
            "usuarios": ids,
            "rifa_codigo": _rifa_codigo(db, rifa_id),
            "explicacion": explicacion[:300],
        },
        actor_rol=ORIGEN_ROL.get(origen) or "sistema",
    )
    return alerta, True


def _rifa_codigo(db: Session, rifa_id: uuid.UUID | None) -> str | None:
    return db.scalar(select(Rifa.codigo).where(Rifa.id == rifa_id)) if rifa_id else None


def por_codigo(db: Session, codigo: str, bloquear: bool = False) -> SopAlerta | None:
    q = select(SopAlerta).where(SopAlerta.codigo == codigo.strip().upper())
    return db.scalar(q.with_for_update() if bloquear else q)


def _cambiar(alerta: SopAlerta, hacia: EstadoAlerta) -> None:
    if alerta.estado == hacia:
        return
    MAQUINA_ALERTA.validar(alerta.estado, hacia)
    alerta.estado = hacia
    alerta.actualizado_en = reloj.ahora()


def _bitacora(db: Session, accion: str, alerta: SopAlerta, actor: Usuario, extra: dict | None = None) -> None:
    auditoria.registrar(
        db,
        accion,
        "alerta",
        alerta.codigo,
        actor,
        {
            "codigo": alerta.codigo,
            "clase": alerta.clase,
            "regla": alerta.regla,
            "estado": alerta.estado,
            "rifa_codigo": _rifa_codigo(db, alerta.rifa_id),
            **(extra or {}),
        },
    )


def tomar(db: Session, actor: Usuario, alerta: SopAlerta, responsable: Usuario) -> None:
    """No hace commit."""
    if alerta.estado not in ESTADOS_ALERTA_ABIERTOS:
        raise ErrorClover("ALERTA_CERRADA", "Esta alerta ya se decidió.", 409, detalles={"estado": alerta.estado})
    alerta.responsable_id = responsable.id
    if alerta.estado == EstadoAlerta.ABIERTA:
        _cambiar(alerta, EstadoAlerta.EN_REVISION)
    texto = "Tomó la alerta" if responsable.id == actor.id else f"Asignó la alerta a {comun.nombre(responsable)}"
    comun.evento(db, texto, "", actor, alerta_id=alerta.id)
    _bitacora(db, "alerta.asignada", alerta, actor, {"responsable": responsable.codigo})


def escalar(db: Session, actor: Usuario, alerta: SopAlerta, area: str, motivo_codigo: str, motivo_detalle: str) -> None:
    """No hace commit."""
    if alerta.estado not in ESTADOS_ALERTA_ABIERTOS:
        raise ErrorClover("ALERTA_CERRADA", "Esta alerta ya se decidió.", 409, detalles={"estado": alerta.estado})
    _cambiar(alerta, EstadoAlerta.ESCALADA)
    alerta.area = area
    comun.evento(db, f"Escaló a {area.capitalize()}", motivo_detalle, actor, alerta_id=alerta.id)
    _bitacora(db, "alerta.escalada", alerta, actor, {"area": area, "motivo_codigo": motivo_codigo})


# ---- Bloqueos de cuenta ----------------------------------------------------------------------------------


def bloqueo_vigente(db: Session, usuario_id: uuid.UUID) -> SopBloqueo | None:
    return db.scalar(
        select(SopBloqueo).where(SopBloqueo.usuario_id == usuario_id, SopBloqueo.estado == EstadoBloqueo.VIGENTE)
    )


def cuenta_bloqueada(db: Session, usuario_id: uuid.UUID) -> bool:
    return bloqueo_vigente(db, usuario_id) is not None


def bloquear(
    db: Session,
    actor: Usuario,
    usuario: Usuario,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
    alerta: SopAlerta | None = None,
    caso_id: uuid.UUID | None = None,
) -> SopBloqueo:
    """Decisión de una persona. NO hace commit. Pide `reclamos.bloquear` y motivo de la lista."""
    permisos.exigir(db, actor, "reclamos.bloquear")
    motivo = motivos.validar(db, "bloquear_cuenta", motivo_codigo, motivo_detalle)
    if usuario.id == actor.id:
        raise Conflicto("NO_TE_BLOQUEAS", "No puedes bloquear tu propia cuenta.")
    if permisos.tiene_acceso_panel(usuario):
        raise Conflicto(
            "CUENTA_DEL_EQUIPO",
            "Esa es una cuenta del equipo del panel: su acceso se cambia en Configuración, no aquí.",
        )
    if cuenta_bloqueada(db, usuario.id):
        raise Conflicto("CUENTA_YA_BLOQUEADA", "Esa cuenta ya está bloqueada.", detalles={"usuario": usuario.codigo})
    bloqueo = SopBloqueo(
        usuario_id=usuario.id,
        estado=EstadoBloqueo.VIGENTE,
        motivo_codigo=motivo.codigo,
        motivo_detalle=(motivo_detalle or "").strip(),
        alerta_id=alerta.id if alerta else None,
        caso_id=caso_id,
        bloqueado_por=actor.id,
        bloqueado_en=reloj.ahora(),
    )
    db.add(bloqueo)
    db.flush()
    datos = {
        "usuario": usuario.codigo,
        "motivo_codigo": motivo.codigo,
        "motivo": bloqueo.motivo_detalle,
        "alerta": alerta.codigo if alerta else None,
    }
    auditoria.registrar(db, "cuenta.bloqueada", "usuario", usuario.codigo, actor, datos)
    if alerta is not None:
        comun.evento(
            db, f"Bloqueó la cuenta {usuario.alias or usuario.codigo}", motivo.texto, actor, alerta_id=alerta.id
        )
    eventos.publicar(
        db,
        "cuenta.bloqueada",
        {"usuario_id": str(usuario.id), "usuario_codigo": usuario.codigo, "motivo_codigo": motivo.codigo},
    )
    return bloqueo


def levantar(
    db: Session, actor: Usuario, usuario: Usuario, motivo_codigo: str | None, motivo_detalle: str | None
) -> SopBloqueo:
    """«Deshacer» un bloqueo (A9). NO hace commit."""
    permisos.exigir(db, actor, "reclamos.bloquear")
    motivo = motivos.validar(db, "levantar_bloqueo_cuenta", motivo_codigo, motivo_detalle)
    bloqueo = db.scalar(
        select(SopBloqueo)
        .where(SopBloqueo.usuario_id == usuario.id, SopBloqueo.estado == EstadoBloqueo.VIGENTE)
        .with_for_update()
    )
    if bloqueo is None:
        raise NoEncontrado("Esa cuenta no tiene un bloqueo vigente.", "BLOQUEO_NO_ENCONTRADO")
    MAQUINA_BLOQUEO.validar(bloqueo.estado, EstadoBloqueo.LEVANTADO)
    bloqueo.estado = EstadoBloqueo.LEVANTADO
    bloqueo.levantado_por = actor.id
    bloqueo.levantado_en = reloj.ahora()
    bloqueo.levantamiento_motivo_codigo = motivo.codigo
    bloqueo.levantamiento_motivo_detalle = (motivo_detalle or "").strip()
    auditoria.registrar(
        db,
        "cuenta.desbloqueada",
        "usuario",
        usuario.codigo,
        actor,
        {"usuario": usuario.codigo, "motivo_codigo": motivo.codigo, "motivo": bloqueo.levantamiento_motivo_detalle},
    )
    eventos.publicar(db, "cuenta.desbloqueada", {"usuario_id": str(usuario.id), "usuario_codigo": usuario.codigo})
    return bloqueo


# ---- Decisión sobre una alerta (A9) -------------------------------------------------------------------------

DECISIONES_FRAUDE = {"descartar", "bloquear", "escalar"}
DECISIONES_CHAT = {"mantener_bloqueo", "levantar_bloqueo", "escalar"}


def decidir(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> SopAlerta:
    """Una persona decide. Fraude: descartar (motivo), bloquear cuentas (permiso + motivo) o escalar.
    Chat: mantener el bloqueo del mensaje o levantarlo (motivo), o escalar. Todo queda en la bitácora."""
    try:
        alerta = por_codigo(db, codigo, bloquear=True)
        if alerta is None:
            raise NoEncontrado("No encontramos esa alerta.", "ALERTA_NO_ENCONTRADA")
        if alerta.estado not in ESTADOS_ALERTA_ABIERTOS:
            raise ErrorClover("ALERTA_CERRADA", "Esta alerta ya se decidió.", 409, detalles={"estado": alerta.estado})
        decision = (datos.get("decision") or "").strip()
        validas = DECISIONES_FRAUDE if alerta.clase == ClaseAlerta.FRAUDE else DECISIONES_CHAT
        if decision not in validas:
            raise ErrorClover(
                "DECISION_INVALIDA",
                "Elige una decisión de la lista.",
                422,
                detalles={"campo": "decision", "opciones": sorted(validas)},
            )
        if decision == "escalar":
            area = datos.get("area") or AreaCaso.CUMPLIMIENTO
            if area not in set(AreaCaso):
                raise ErrorClover("AREA_INVALIDA", "Elige a qué área escalas.", 422, detalles={"campo": "area"})
            motivo = motivos.validar(db, "sop_escalar_caso", datos.get("motivo_codigo"), datos.get("motivo_detalle"))
            escalar(db, actor, alerta, area, motivo.codigo, (datos.get("motivo_detalle") or "").strip())
            db.commit()
            return alerta
        resultado: dict[str, Any] = {"decision": decision}
        if decision == "descartar":
            motivo = motivos.validar(db, "descartar_alerta", datos.get("motivo_codigo"), datos.get("motivo_detalle"))
            _cerrar(alerta, actor, EstadoAlerta.DESCARTADA, decision, motivo.codigo, datos.get("motivo_detalle"))
            comun.evento(db, "Descartó la alerta", motivo.texto, actor, alerta_id=alerta.id)
        elif decision == "bloquear":
            ids = [str(x) for x in (datos.get("usuarios") or [])]
            if not ids:
                raise ErrorClover(
                    "CUENTAS_REQUERIDAS", "Elige qué cuentas bloqueas.", 422, detalles={"campo": "usuarios"}
                )
            de_la_alerta = set(alerta.usuarios or [])
            bloqueadas = []
            for ident in ids:
                u = comun.usuario_por_codigo(db, ident)
                if str(u.id) not in de_la_alerta:
                    raise ErrorClover(
                        "CUENTA_FUERA_DE_LA_ALERTA",
                        "Solo puedes bloquear desde aquí las cuentas que están en la alerta.",
                        422,
                        detalles={"usuario": u.codigo},
                    )
                bloquear(db, actor, u, datos.get("motivo_codigo"), datos.get("motivo_detalle"), alerta=alerta)
                bloqueadas.append(u.codigo)
            resultado["bloqueadas"] = bloqueadas
            pausar = (datos.get("pausar_entrega_rifa") or "").strip().upper()
            if pausar:
                hecho = proveedores.obtener("entregas").pausar(
                    db, pausar, f"Alerta {alerta.codigo}: {(datos.get('motivo_detalle') or '').strip()}", actor.id
                )
                resultado["entrega_pausada"] = {"rifa_codigo": pausar, "pausada": bool(hecho)}
            _cerrar(
                alerta,
                actor,
                EstadoAlerta.ACCION_TOMADA,
                decision,
                datos.get("motivo_codigo"),
                datos.get("motivo_detalle"),
            )
        elif decision == "mantener_bloqueo":
            _cerrar(alerta, actor, EstadoAlerta.ACCION_TOMADA, decision, None, datos.get("nota"))
            comun.evento(db, "Mantuvo el bloqueo del mensaje", "", actor, alerta_id=alerta.id)
        elif decision == "levantar_bloqueo":
            motivo = motivos.validar(
                db, "levantar_bloqueo_chat", datos.get("motivo_codigo"), datos.get("motivo_detalle")
            )
            _cerrar(alerta, actor, EstadoAlerta.DESCARTADA, decision, motivo.codigo, datos.get("motivo_detalle"))
            comun.evento(db, "Levantó el bloqueo del mensaje", motivo.texto, actor, alerta_id=alerta.id)
        # Acciones que acompañan la decisión en un chat (A9 6.b): avisar al usuario y proponer una advertencia.
        aviso = (datos.get("mensaje_al_usuario") or "").strip()
        if aviso:
            destino = comun.usuario_por_codigo(db, datos.get("mensaje_para") or _a_quien_avisar(db, alerta))
            comun.avisar(db, destino, "Un mensaje del equipo de Clover", aviso[:1000])
            resultado["mensaje_enviado_a"] = destino.codigo
        if datos.get("proponer_advertencia"):
            resultado["advertencia_propuesta"] = True
            resultado["advertencia"] = _proponer_advertencia(db, actor, alerta, datos.get("advertencia_para"))
        alerta.decision_datos = resultado
        _bitacora(
            db,
            "alerta.decidida",
            alerta,
            actor,
            {
                **resultado,
                "motivo_codigo": alerta.motivo_codigo,
                "motivo": alerta.motivo_detalle,
            },
        )
        eventos.publicar(
            db,
            "alerta.decidida",
            {
                "codigo": alerta.codigo,
                "clase": alerta.clase,
                "regla": alerta.regla,
                "decision": decision,
                "evidencia_ref": (alerta.evidencia or {}).get("conversacion_ref"),
                "mensaje_ref": (alerta.evidencia or {}).get("mensaje_ref"),
                "proponer_advertencia": bool(datos.get("proponer_advertencia")),
                "actor_id": str(actor.id),
            },
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return alerta


def autor_de(db: Session, alerta: SopAlerta, cuentas: list[Usuario]) -> Usuario | None:
    """Quién escribió el mensaje de una alerta de chat (o la única cuenta de la alerta)."""
    evidencia = alerta.evidencia or {}
    if codigo := evidencia.get("emisor_codigo"):
        return next((u for u in cuentas if u.codigo == codigo), None)
    if len(cuentas) == 1:
        return cuentas[0]
    # Alertas de antes: solo guardaban el nombre de quien escribió.
    nombre = evidencia.get("emisor")
    iguales = []
    for u in cuentas:
        perfil = db.get(PerfilRifador, u.id)
        propio = perfil.nombre_titular if perfil else u.alias or u.nombre_publico or u.codigo
        iguales += [u] if nombre and propio == nombre else []
    return iguales[0] if len(iguales) == 1 else None


def _cuentas(db: Session, alerta: SopAlerta) -> list[Usuario]:
    ids = [uuid.UUID(str(i)) for i in alerta.usuarios or []]
    return list(db.scalars(select(Usuario).where(Usuario.id.in_(ids)).order_by(Usuario.id)))


def _a_quien_avisar(db: Session, alerta: SopAlerta) -> str:
    """En un chat, a quien recibió el mensaje; en lo demás, a la última cuenta de la alerta."""
    cuentas = _cuentas(db, alerta)
    autor = autor_de(db, alerta, cuentas) if alerta.clase == ClaseAlerta.CHAT else None
    otras = [u for u in cuentas if autor is not None and u.id != autor.id] or cuentas
    return otras[-1].codigo if otras else ""


def _proponer_advertencia(db: Session, actor: Usuario, alerta: SopAlerta, para: str | None) -> str:
    """Deja la advertencia por aprobar en Sanciones. La aprueba otra persona; hasta entonces no rige."""
    cuentas = _cuentas(db, alerta)
    if para:
        pedida = comun.usuario_por_codigo(db, para)
        destino = next((u for u in cuentas if u.id == pedida.id), None)
    else:
        destino = autor_de(db, alerta, cuentas)
    if destino is None:
        raise ErrorClover(
            "CUENTA_REQUERIDA",
            "Elige a qué cuenta de la alerta le propones la advertencia.",
            422,
            detalles={"campo": "advertencia_para", "opciones": sorted(u.codigo for u in cuentas)},
        )
    enlace = (alerta.evidencia or {}).get("tipo") == "enlace_pago"
    if alerta.clase == ClaseAlerta.CHAT:
        motivo = "estafa" if enlace else "datos_contacto"
        que = "un enlace de pago" if enlace else "un número de teléfono"
        detalle = f"Intentaste enviar {que} en un chat. Los pagos y el contacto van dentro de Clover."
    else:
        motivo, detalle = "otro", "Vimos un uso de tu cuenta que no cumple las reglas de Clover."
    return proveedores.obtener("sanciones").proponer_advertencia(
        db, actor, destino.id, motivo, detalle, f"Propuesta al decidir la alerta {alerta.codigo}: {alerta.titulo}"
    )


def _cerrar(
    alerta: SopAlerta,
    actor: Usuario,
    hacia: EstadoAlerta,
    decision: str,
    motivo_codigo: str | None,
    motivo_detalle: str | None,
) -> None:
    _cambiar(alerta, hacia)
    alerta.decision = decision
    alerta.motivo_codigo = motivo_codigo
    alerta.motivo_detalle = (motivo_detalle or "").strip() or None
    alerta.decidida_por = actor.id
    alerta.decidida_en = reloj.ahora()
    if alerta.responsable_id is None:
        alerta.responsable_id = actor.id
