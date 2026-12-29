"""Reglas de fraude: sencillas, explicables y que **solo señalan**.

Cada regla lee tablas del núcleo (solo lectura, permitido por arquitectura §1), arma hechos con su evidencia y
llama a `alertas.registrar`. Ninguna bloquea, sanciona ni cambia datos de nadie. Umbrales en parámetros
(`sop_regla_*`, fuente «supuesto»). La evidencia nunca lleva documentos ni cuentas completas: solo últimos 4.

    evaluar(db) -> int                         # corre todas; devuelve cuántas alertas nuevas abrió (sin commit)
    trabajo_evaluar(db) -> int                 # para el trabajo en segundo plano (hace commit)
    al_cambiar_pago(db, datos)                 # suscriptor de «pago.estado_cambiado»
    al_contacto_bloqueado(db, datos)           # suscriptor de «mensaje.contacto_bloqueado» (social_mensajes)
    al_mensaje_filtrado(db, datos)             # suscriptor de «mensaje.filtrado» (social_mensajes): adapta y llama
    al_acceso_bloqueado(db, datos)             # suscriptor de «acceso.bloqueado» (núcleo, A-07 de Coljuegos)
"""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select, union_all
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto, EstadoReserva, Reserva
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador
from app.modulos.rifas.modelos import Rifa
from app.modulos.soporte_control import alertas, comun, declaraciones
from app.modulos.soporte_control.modelos import ClaseAlerta, NivelAlerta, OrigenAlerta, SopAlerta

CONFIANZA = {
    "reservas_vencidas": {"medio": 70, "alto": 85},
    "pagos_rechazados": {"medio": 72, "alto": 88},
    "documento_compartido": 94,
    "cuenta_bancaria_compartida": 60,
    "compra_masiva": 76,
    "contacto_fuera": {"enlace_pago": 89, "telefono": 68},
    "acceso_bloqueado": {"app": 55, "equipo": 80},
    "identidad_suplantada": 96,
}


def _quien(u: Usuario) -> str:
    return u.alias or u.nombre_publico or u.codigo


def _cuentas(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, Usuario]:
    return {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_(ids)))} if ids else {}


def _ficha(db: Session, u: Usuario) -> dict[str, Any]:
    boletos = db.scalar(select(func.count()).select_from(Boleto).where(Boleto.titular_id == u.id)) or 0
    return {
        "usuario": u.codigo,
        "alias": u.alias,
        "nombre": u.nombre_publico,
        "documento": u.documento_enmascarado,
        "creada_en": u.creado_en.isoformat() if u.creado_en else None,
        "boletos": boletos,
    }


# ---- 1. Muchas reservas vencidas desde una cuenta --------------------------------------------------------


def reservas_vencidas(db: Session) -> int:
    cfg = declaraciones.valor(db, declaraciones.P_REGLA_RESERVAS)
    desde = reloj.ahora() - timedelta(hours=int(cfg["ventana_horas"]))
    filas = db.execute(
        select(Reserva.usuario_id, func.count(), func.array_agg(func.distinct(Rifa.codigo)))
        .join(Rifa, Rifa.id == Reserva.rifa_id)
        .where(Reserva.estado == EstadoReserva.VENCIDA, Reserva.usuario_id.is_not(None), Reserva.creada_en >= desde)
        .group_by(Reserva.usuario_id)
        .having(func.count() >= int(cfg["medio"]))
    ).all()
    cuentas = _cuentas(db, {f[0] for f in filas})
    nuevas = 0
    for usuario_id, total, rifas in filas:
        u = cuentas[usuario_id]
        nivel = NivelAlerta.ALTO if total >= int(cfg["alto"]) else NivelAlerta.MEDIO
        _, creada = alertas.registrar(
            db,
            clase=ClaseAlerta.FRAUDE,
            regla="reservas_vencidas",
            origen=OrigenAlerta.REGLA,
            nivel=nivel,
            confianza=CONFIANZA["reservas_vencidas"][nivel],
            titulo="Muchas reservas vencidas",
            explicacion=(
                f"{_quien(u)} dejó vencer {total} reservas en las últimas {cfg['ventana_horas']} horas "
                f"(en {', '.join(sorted(rifas))}). Puede estar bloqueando números sin comprar."
            ),
            evidencia={
                "reservas_vencidas": total,
                "ventana_horas": cfg["ventana_horas"],
                "rifas": sorted(rifas),
                "cuentas": [_ficha(db, u)],
            },
            usuarios=[usuario_id],
            conteo=total,
        )
        nuevas += int(creada)
    return nuevas


# ---- 2. Varios pagos rechazados seguidos -------------------------------------------------------------------


def _pagos_rechazados_de(db: Session, pagador_id: uuid.UUID) -> int:
    cfg = declaraciones.valor(db, declaraciones.P_REGLA_PAGOS)
    desde = reloj.ahora() - timedelta(hours=int(cfg["ventana_horas"]))
    estados = list(
        db.scalars(
            select(Pago.estado)
            .where(
                Pago.pagador_id == pagador_id,
                Pago.tipo == TipoPago.COMPRA_BOLETOS,
                Pago.creado_en >= desde,
                Pago.estado != EstadoPago.PENDIENTE,
            )
            .order_by(Pago.creado_en.desc())
            .limit(50)
        )
    )
    seguidos = 0
    for e in estados:
        if e != EstadoPago.RECHAZADO:
            break
        seguidos += 1
    if seguidos < int(cfg["medio"]):
        return 0
    u = db.get(Usuario, pagador_id)
    nivel = NivelAlerta.ALTO if seguidos >= int(cfg["alto"]) else NivelAlerta.MEDIO
    _, creada = alertas.registrar(
        db,
        clase=ClaseAlerta.FRAUDE,
        regla="pagos_rechazados",
        origen=OrigenAlerta.REGLA,
        nivel=nivel,
        confianza=CONFIANZA["pagos_rechazados"][nivel],
        titulo="Varios pagos rechazados seguidos",
        explicacion=(
            f"Los últimos {seguidos} pagos de {_quien(u)} salieron rechazados por la pasarela en las últimas "
            f"{cfg['ventana_horas']} horas. Puede estar probando medios de pago."
        ),
        evidencia={"rechazados_seguidos": seguidos, "ventana_horas": cfg["ventana_horas"], "cuentas": [_ficha(db, u)]},
        usuarios=[pagador_id],
        conteo=seguidos,
    )
    return int(creada)


def pagos_rechazados(db: Session) -> int:
    cfg = declaraciones.valor(db, declaraciones.P_REGLA_PAGOS)
    desde = reloj.ahora() - timedelta(hours=int(cfg["ventana_horas"]))
    candidatos = db.scalars(
        select(Pago.pagador_id)
        .where(Pago.estado == EstadoPago.RECHAZADO, Pago.tipo == TipoPago.COMPRA_BOLETOS, Pago.creado_en >= desde)
        .group_by(Pago.pagador_id)
        .having(func.count() >= int(cfg["medio"]))
    )
    return sum(_pagos_rechazados_de(db, p) for p in list(candidatos))


def al_cambiar_pago(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de «pago.estado_cambiado»: si un pago de boletos queda rechazado, revisa a ese pagador."""
    if datos.get("hacia") != EstadoPago.RECHAZADO or not datos.get("pagador_id"):
        return
    if datos.get("tipo") not in (None, TipoPago.COMPRA_BOLETOS):
        return
    _pagos_rechazados_de(db, uuid.UUID(str(datos["pagador_id"])))


# ---- 3. Varias cuentas con el mismo documento ------------------------------------------------------------


def documento_compartido(db: Session) -> int:
    # Agrupado en SQL: solo vuelven los documentos repetidos (no se recorren todas las cuentas en Python).
    pares = union_all(
        select(Usuario.id.label("uid"), func.trim(Usuario.numero_documento).label("doc")).where(
            Usuario.numero_documento.is_not(None)
        ),
        select(PerfilRifador.usuario_id.label("uid"), func.trim(PerfilRifador.documento_numero).label("doc")).where(
            PerfilRifador.documento_numero.is_not(None)
        ),
    ).subquery()
    repetidos = db.execute(
        select(pares.c.doc, func.array_agg(func.distinct(pares.c.uid)))
        .group_by(pares.c.doc)
        .having(func.count(func.distinct(pares.c.uid)) >= 2)
    ).all()
    por_documento = {doc: set(ids) for doc, ids in repetidos}
    nuevas = 0
    for doc, ids in por_documento.items():
        if len(ids) < 2:
            continue
        cuentas = _cuentas(db, ids)
        lista = sorted(cuentas.values(), key=lambda u: u.creado_en)
        nombres = " y ".join(_quien(u) for u in lista[:4]) + (f" y {len(lista) - 4} más" if len(lista) > 4 else "")
        _, creada = alertas.registrar(
            db,
            clase=ClaseAlerta.FRAUDE,
            regla="documento_compartido",
            origen=OrigenAlerta.REGLA,
            nivel=NivelAlerta.ALTO,
            confianza=CONFIANZA["documento_compartido"],
            titulo="Varias cuentas con el mismo documento",
            explicacion=(
                f"Las cuentas {nombres} usan el mismo número de documento, terminado en {doc[-4:]}. "
                "Puede ser una misma persona con varias cuentas o una suplantación."
            ),
            evidencia={"documento_ultimos4": doc[-4:], "cuentas": [_ficha(db, u) for u in lista]},
            usuarios=list(ids),
            sujetos=[f"doc:{doc}"],
            conteo=len(ids),
        )
        nuevas += int(creada)
    return nuevas


# ---- 4. Varias cuentas de rifador con la misma cuenta bancaria -------------------------------------------


def cuenta_bancaria_compartida(db: Session) -> int:
    banco_n = func.lower(func.trim(CuentaBancaria.banco))
    filas = db.execute(
        select(
            banco_n,
            CuentaBancaria.tipo,
            CuentaBancaria.ultimos4,
            func.array_agg(func.distinct(CuentaBancaria.rifador_id)),
        )
        .where(CuentaBancaria.activa.is_(True))
        .group_by(banco_n, CuentaBancaria.tipo, CuentaBancaria.ultimos4)
        .having(func.count(func.distinct(CuentaBancaria.rifador_id)) >= 2)
    ).all()
    grupos = {(banco, tipo, ultimos4): set(ids) for banco, tipo, ultimos4, ids in filas}
    nuevas = 0
    for (banco, tipo, ultimos4), ids in grupos.items():
        if len(ids) < 2:
            continue
        perfiles = {p.usuario_id: p for p in db.scalars(select(PerfilRifador).where(PerfilRifador.usuario_id.in_(ids)))}
        nombres = sorted(p.nombre_titular for p in perfiles.values())
        _, creada = alertas.registrar(
            db,
            clase=ClaseAlerta.FRAUDE,
            regla="cuenta_bancaria_compartida",
            origen=OrigenAlerta.REGLA,
            nivel=NivelAlerta.MEDIO,
            confianza=CONFIANZA["cuenta_bancaria_compartida"],
            titulo="Varios rifadores con la misma cuenta bancaria",
            explicacion=(
                f"{' y '.join(nombres[:4])} registraron una cuenta {tipo} de {banco.title()} terminada en "
                f"{ultimos4}. Coincidencia parcial: el número completo no se guarda, así que revisa las "
                "certificaciones antes de decidir."
            ),
            evidencia={
                "banco": banco.title(),
                "tipo": tipo,
                "cuenta_ultimos4": ultimos4,
                "coincidencia": "parcial (banco, tipo y últimos 4 dígitos)",
                "rifadores": [{"usuario": str(i), "titular": perfiles[i].nombre_titular} for i in ids if i in perfiles],
            },
            usuarios=list(ids),
            sujetos=[f"cuenta:{banco}|{tipo}|{ultimos4}"],
            conteo=len(ids),
        )
        nuevas += int(creada)
    return nuevas


# ---- 5. Compra masiva ----------------------------------------------------------------------------------------


def compra_masiva(db: Session) -> int:
    """Varias compras de la misma persona que juntas pasan del tope en la ventana. Una sola compra grande (se permiten
    hasta 100 boletos) no abre alerta: lo raro es repetirlas seguidas."""
    cfg = declaraciones.valor(db, declaraciones.P_REGLA_COMPRA)
    minutos = int(cfg["ventana_minutos"])
    desde = reloj.ahora() - timedelta(minutes=minutos)
    # Una compra es un pago (o su reserva); un boleto emitido sin ninguno de los dos cuenta como su propia compra.
    compra = func.coalesce(Boleto.pago_id, Boleto.reserva_id, Boleto.id)
    filas = db.execute(
        select(
            Boleto.titular_id,
            func.count(),
            func.count(compra.distinct()),
            func.array_agg(Boleto.rifa_id.distinct()),
            func.min(Boleto.emitido_en),
            func.max(Boleto.emitido_en),
        )
        .where(Boleto.emitido_en >= desde)
        .group_by(Boleto.titular_id)
        .having(func.count() > int(cfg["boletos"]), func.count(compra.distinct()) >= int(cfg.get("compras", 2)))
    ).all()
    nuevas = 0
    for titular, total, compras, rifa_ids, primero, ultimo in filas:
        u = db.get(Usuario, titular)
        codigos = sorted(db.scalars(select(Rifa.codigo).where(Rifa.id.in_(rifa_ids))))
        duracion = max(1, int((ultimo - primero).total_seconds() // 60) + 1)
        de = codigos[0] if len(codigos) == 1 else f"{len(codigos)} rifas ({', '.join(codigos)})"
        _, creada = alertas.registrar(
            db,
            clase=ClaseAlerta.FRAUDE,
            regla="compra_masiva",
            origen=OrigenAlerta.REGLA,
            nivel=NivelAlerta.MEDIO,
            confianza=CONFIANZA["compra_masiva"],
            titulo="Compra masiva",
            explicacion=f"{_quien(u)} compró {total} boletos de {de} en {compras} compras y {duracion} minutos.",
            evidencia={
                "boletos": total,
                "compras": compras,
                "minutos": duracion,
                "rifa_codigo": codigos[0] if len(codigos) == 1 else None,
                "rifas": codigos,
                "cuentas": [_ficha(db, u)],
            },
            usuarios=[titular],
            rifa_id=rifa_ids[0] if len(rifa_ids) == 1 else None,
            conteo=total,
        )
        nuevas += int(creada)
    return nuevas


# ---- 6. Contacto fuera de la plataforma (lo reporta social_mensajes) ----------------------------------------


def al_contacto_bloqueado(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de «mensaje.contacto_bloqueado». Datos esperados (ver INTEGRAR.md):
    emisor_id, receptor_id, rifa_codigo?, tipo («telefono»|«enlace_pago»), extracto (ya enmascarado),
    conversacion_ref, mensaje_ref, confianza? (0–100)."""
    tipo = datos.get("tipo") if datos.get("tipo") in ("telefono", "enlace_pago") else "telefono"
    emisor = db.get(Usuario, uuid.UUID(str(datos["emisor_id"])))
    receptor = db.get(Usuario, uuid.UUID(str(datos["receptor_id"]))) if datos.get("receptor_id") else None
    rifa = db.scalar(select(Rifa).where(Rifa.codigo == str(datos.get("rifa_codigo") or "").upper()))
    perfil = db.get(PerfilRifador, emisor.id) if emisor else None
    quien = perfil.nombre_titular if perfil else _quien(emisor)
    destino = f" a {_quien(receptor)}" if receptor else ""
    que = "un enlace de pago" if tipo == "enlace_pago" else "un número de teléfono"
    alertas.registrar(
        db,
        clase=ClaseAlerta.CHAT,
        regla="contacto_fuera",
        origen=OrigenAlerta.MENSAJES,
        nivel=NivelAlerta.ALTO if tipo == "enlace_pago" else NivelAlerta.MEDIO,
        confianza=int(datos.get("confianza") or CONFIANZA["contacto_fuera"][tipo]),
        titulo="Enlace de pago bloqueado" if tipo == "enlace_pago" else "Teléfono bloqueado",
        explicacion=(
            f"{quien} intentó enviar {que}{destino} en el chat"
            f"{' de ' + rifa.codigo if rifa else ''}. Clover lo bloqueó: los pagos y el contacto van dentro de Clover."
        ),
        evidencia={
            "tipo": tipo,
            "extracto": str(datos.get("extracto") or "")[:500],
            "conversacion_ref": datos.get("conversacion_ref"),
            "mensaje_ref": datos.get("mensaje_ref"),
            "emisor": quien,
            "emisor_codigo": emisor.codigo if emisor else None,
            "receptor": _quien(receptor) if receptor else None,
        },
        usuarios=[x for x in (emisor.id if emisor else None, receptor.id if receptor else None) if x],
        rifa_id=rifa.id if rifa else None,
        sujetos=[f"msg:{datos.get('mensaje_ref') or uuid.uuid4().hex}"],
    )


def al_mensaje_filtrado(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de «mensaje.filtrado» (social_mensajes; lo agregó la integradora, pedido 4 de su INTEGRAR.md).
    Datos: mensaje_id, conversacion_id, autor_id, receptor_id, tipos[], rifa_codigo (sin texto). Solo teléfonos y
    datos o enlaces de pago abren la alerta «contacto_fuera»; un correo o un enlace de redes solo, no (la regla de A9
    no tiene esa clase). No hay extracto: el evento no lleva texto."""
    tipos = set(datos.get("tipos") or [])
    if tipos & {"enlace_pago", "dato_pago"}:
        tipo = "enlace_pago"
    elif "telefono" in tipos:
        tipo = "telefono"
    else:
        return
    al_contacto_bloqueado(
        db,
        {
            "emisor_id": datos["autor_id"],
            "receptor_id": datos.get("receptor_id"),
            "rifa_codigo": datos.get("rifa_codigo"),
            "tipo": tipo,
            "extracto": "",
            "conversacion_ref": datos.get("conversacion_id"),
            "mensaje_ref": datos.get("mensaje_id"),
        },
    )


# ---- 7. Ingreso bloqueado por intentos fallidos (A-07 de docs/coljuegos/PLAN.md, RQ-215) ----------------------

CANAL_TEXTO = {"correo": "código por correo", "celular": "código por celular", "panel": "contraseña del panel"}
MOTIVO_BLOQUEO_TEXTO = {
    "codigos_fallidos": "escribió mal el código de acceso varias veces",
    "contrasenas_fallidas": "escribió mal la contraseña varias veces",
    "segundo_factor_fallido": "escribió mal el código del segundo paso varias veces",
}


def al_acceso_bloqueado(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de «acceso.bloqueado» (lo publica el núcleo al bloquear un ingreso). Datos: usuario_id, canal,
    motivo y, si viene, hasta. Abre una alerta en A9 para que el equipo se entere (la norma pide avisar al
    administrador). NO guarda el correo ni el celular: solo el código de la cuenta, el canal y el motivo.
    Una alerta por cuenta y por día; cada bloqueo nuevo del mismo día suma al conteo."""
    if not datos.get("usuario_id"):
        return  # destino sin cuenta (registro nuevo): no hay a quién señalar sin guardar el correo o el celular
    try:
        usuario_id = uuid.UUID(str(datos["usuario_id"]))
    except ValueError:
        return
    u = db.get(Usuario, usuario_id)
    if u is None:
        return
    canal = str(datos.get("canal") or "")
    motivo = str(datos.get("motivo") or "")
    hoy = reloj.hoy_bogota().isoformat()
    sujetos = [f"acceso:{usuario_id}:{hoy}"]
    from app.modulos.acceso import permisos

    equipo = permisos.tiene_acceso_panel(u)
    previa = db.scalar(
        select(SopAlerta)
        .where(
            SopAlerta.regla == "acceso_bloqueado",
            SopAlerta.huella == alertas.huella_de("acceso_bloqueado", sujetos, None),
        )
        .order_by(SopAlerta.recibida_en.desc())
        .limit(1)
    )
    conteo = (previa.conteo if previa else 0) + 1
    quien = (comun.nombre(u) if equipo else (u.alias or u.nombre_publico)) or u.codigo
    que = MOTIVO_BLOQUEO_TEXTO.get(motivo, "falló varias veces al ingresar")
    explicacion = (
        f"Bloqueamos el ingreso de {quien} ({u.codigo}){' — cuenta del equipo del panel' if equipo else ''}: "
        f"{que} ({CANAL_TEXTO.get(canal, canal or 'canal sin dato')}). "
        f"{'Es el bloqueo número ' + str(conteo) + ' de hoy. ' if conteo > 1 else ''}"
        "Puede ser un olvido o alguien intentando entrar a una cuenta ajena. El bloqueo es temporal y lo puso el "
        "sistema de acceso; esta alerta no bloquea nada más."
    )
    alertas.registrar(
        db,
        clase=ClaseAlerta.FRAUDE,
        regla="acceso_bloqueado",
        origen=OrigenAlerta.REGLA,
        nivel=NivelAlerta.ALTO if (equipo or conteo >= 3) else NivelAlerta.MEDIO,
        confianza=CONFIANZA["acceso_bloqueado"]["equipo" if equipo else "app"],
        titulo="Ingreso bloqueado por intentos fallidos" + (" (equipo del panel)" if equipo else ""),
        explicacion=explicacion,
        evidencia={
            "usuario": u.codigo,
            "cuenta_del_equipo": equipo,
            "canal": canal or None,
            "motivo": motivo or None,
            "bloqueado_hasta": datos.get("hasta"),
            "bloqueos_hoy": conteo,
        },
        usuarios=[usuario_id],
        sujetos=sujetos,
        conteo=conteo,
    )


# ---- 8. Una persona del equipo dijo que alguien usa la identidad de otra ------------------------------------------


def al_decidir_identidad(db: Session, datos: dict[str, Any]) -> None:
    """Suscriptor de «identidad.decidida». Cumplimiento ve las dos cuentas y decide a cuál bloquear: puede que la que
    suplanta sea la que ya estaba verificada."""
    if datos.get("motivo_codigo") != "suplantacion":
        return
    from app.modulos.identidad import repetidas

    ident = uuid.UUID(str(datos["rifador_id"]))
    ids = {ident, *(c.usuario_id for c in repetidas.cuentas(db, ident))}
    lista = sorted(_cuentas(db, ids).values(), key=lambda u: u.id != ident)
    otras = " y ".join(_quien(u) for u in lista[1:])
    alertas.registrar(
        db,
        clase=ClaseAlerta.FRAUDE,
        regla="identidad_suplantada",
        origen=OrigenAlerta.EQUIPO,
        nivel=NivelAlerta.ALTO,
        confianza=CONFIANZA["identidad_suplantada"],
        titulo="Usa la identidad de otra persona",
        explicacion=(
            f"Al revisar la verificación de {_quien(lista[0])}, el equipo dijo que usa la identidad de otra persona"
            f"{f'. Coincide con {otras}' if otras else ''}. Decide qué cuenta se bloquea."
        ),
        evidencia={"verificacion": str(datos["verificacion_id"]), "cuentas": [_ficha(db, u) for u in lista]},
        usuarios=list(ids),
        sujetos=[f"identidad:{ident}"],
        conteo=len(ids),
    )


REGLAS = {
    "reservas_vencidas": reservas_vencidas,
    "pagos_rechazados": pagos_rechazados,
    "documento_compartido": documento_compartido,
    "cuenta_bancaria_compartida": cuenta_bancaria_compartida,
    "compra_masiva": compra_masiva,
}


def evaluar(db: Session) -> dict[str, int]:
    """Corre todas las reglas. NO hace commit. Devuelve alertas nuevas por regla."""
    return {nombre: regla(db) for nombre, regla in REGLAS.items()}


def trabajo_evaluar(db: Session) -> int:
    nuevas = sum(evaluar(db).values())
    db.commit()
    return nuevas
