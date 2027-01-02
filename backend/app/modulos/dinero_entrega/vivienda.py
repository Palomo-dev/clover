"""Entregar una vivienda: certificado de tradición al día → escritura en la notaría → registro → certificado nuevo a
nombre de quien ganó → llaves, con acta y fotos. Va por aparte de los otros premios del combo.

El trámite se guarda en `Entrega.tramite` y nunca cambia el estado de la entrega: la cita, el acta y la declaración
siguen el mismo camino de cualquier premio. En un combo, el acta de la vivienda pide el certificado nuevo.

El plazo es `plazo_entrega_vivienda_dias`. Si la escritura ya está firmada y radicada, el panel puede dar una sola vez
`prorroga_vivienda_dias` más.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.core import eventos, reloj
from app.core.errores import Conflicto, ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo import servicio as catalogo
from app.modulos.dinero_entrega import comun, entregas, por_premio, premio
from app.modulos.dinero_entrega.comun import iso
from app.modulos.dinero_entrega.modelos import IDENTIDAD_RESUELTA, Entrega, EstadoEntrega
from app.modulos.rifas.modelos import QuienPagaGastos, Rifa
from app.modulos.rifas.premios import leer_fecha

E = EstadoEntrega
PASOS = ("tradicion", "cita", "escritura", "registro", "certificado")
CON_ARCHIVO = set(entregas.PASOS_VIVIENDA_CON_ARCHIVO)
ANTERIOR = {"escritura": "tradicion", "registro": "escritura", "certificado": "registro"}
FALTA_ANTERIOR = {
    "escritura": "Sube primero el certificado de tradición al día.",
    "registro": "Sube primero la escritura firmada.",
    "certificado": "Sube primero el recibo de registro.",
}
SE_PUEDE_EN = {E.POR_COORDINAR, E.PROPUESTA_RIFADOR, E.PROPUESTA_GANADOR, E.AGENDADA, E.CORRECCION_PEDIDA}


def _hoy() -> date:
    return reloj.hoy_bogota()


def _error(campo: str, mensaje: str) -> ErrorClover:
    return ErrorClover("TRAMITE_INVALIDO", mensaje, 422, detalles={"campo": campo})


def _exigir_vivienda(db: Session, rifa: Rifa, entrega: Entrega) -> None:
    if not por_premio.es_vivienda(db, rifa, entrega):
        raise Conflicto("TRAMITE_NO_APLICA", "La escritura y el registro son solo para un premio que es vivienda.")


def _fecha(datos: dict[str, Any], campo: str = "fecha") -> date:
    fecha = leer_fecha(datos.get(campo))
    if fecha is None:
        raise _error(campo, "Escribe la fecha como AAAA-MM-DD.")
    return fecha


def _notaria(datos: dict[str, Any], antes: dict[str, Any]) -> str:
    notaria = str(datos.get("notaria") or "").strip() or str((antes.get("cita") or {}).get("notaria") or "")
    if len(notaria) < 5:
        raise _error("notaria", "Escribe la notaría, con su ciudad.")
    return notaria[:120]


# ---- Los pasos del rifador ---------------------------------------------------------------------------------


def _validar_paso(
    db: Session, entrega: Entrega, paso: str, datos: dict[str, Any], antes: dict[str, Any]
) -> dict[str, Any]:
    hoy = _hoy()
    if paso == "cita":
        fecha = _fecha(datos)
        limite = entrega.vence_en.astimezone(reloj.ZONA_NEGOCIO).date()
        if fecha < hoy:
            raise _error("fecha", "Elige una fecha a partir de hoy.")
        if fecha > limite:
            raise _error("fecha", f"La cita debe ser a más tardar el {comun.fecha_txt(limite)}.")
        try:
            hora = datetime.strptime(str(datos.get("hora") or ""), "%H:%M").strftime("%H:%M")
        except ValueError as e:
            raise _error("hora", "Escribe la hora como HH:MM.") from e
        return {"notaria": _notaria(datos, {}), "fecha": fecha.isoformat(), "hora": hora}
    fecha = _fecha(datos)
    if fecha > hoy:
        raise _error("fecha", "La fecha del documento no puede ser futura.")
    if paso == "tradicion":
        dias = catalogo.parametros(db).vigencia_tradicion_dias
        if hoy - fecha > timedelta(days=dias):
            raise _error("fecha", f"El certificado de tradición debe tener máximo {dias} días.")
        return {"fecha": fecha.isoformat()}
    previa = leer_fecha((antes.get(ANTERIOR[paso]) or {}).get("fecha"))
    if paso != "escritura" and previa and fecha < previa:
        raise _error("fecha", f"La fecha no puede ser anterior al {comun.fecha_txt(previa)}, la del paso anterior.")
    if paso == "escritura":
        numero = str(datos.get("numero") or "").strip()[:40] or None
        return {"fecha": fecha.isoformat(), "notaria": _notaria(datos, antes), "numero": numero}
    if paso == "registro":
        radicado = str(datos.get("numero") or "").strip()[:40]
        if not radicado:
            raise _error("numero", "Escribe el número de radicado que trae el recibo.")
        return {"fecha": fecha.isoformat(), "numero": radicado}
    if datos.get("a_nombre_de_quien_gano") is not True:
        raise _error("a_nombre_de_quien_gano", "El certificado nuevo debe estar a nombre de quien ganó.")
    return {"fecha": fecha.isoformat(), "a_nombre_de_quien_gano": True}


def guardar_paso(
    db: Session,
    rifador: Usuario,
    codigo: str,
    paso: str,
    datos: dict[str, Any],
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    entrega = entregas.del_rifador(db, rifador, codigo, premio_id, bloquear=True)
    rifa = entregas.rifa_de(db, entrega)
    _exigir_vivienda(db, rifa, entrega)
    entregas.exigir_sin_pausa(entrega)
    if entrega.estado not in SE_PUEDE_EN:
        mensaje = (
            "Podrás empezar la escritura cuando Clover verifique a quien ganó."
            if entrega.estado not in IDENTIDAD_RESUELTA
            else "El acta ya está registrada: los papeles de la vivienda no se cambian en este paso."
        )
        raise Conflicto("TRAMITE_NO_DISPONIBLE", mensaje, detalles={"estado": entrega.estado})
    antes = dict(entrega.tramite or {})
    if paso in ANTERIOR and not antes.get(ANTERIOR[paso]):
        raise Conflicto("TRAMITE_FUERA_DE_ORDEN", FALTA_ANTERIOR[paso], detalles={"falta": ANTERIOR[paso]})
    if paso == "cita" and antes.get("escritura"):
        raise Conflicto("ESCRITURA_YA_FIRMADA", "La escritura ya está firmada: no hace falta otra cita.")
    hecho = _validar_paso(db, entrega, paso, datos, antes)
    if paso in CON_ARCHIVO:
        ref = datos.get("archivo_ref")
        if not ref:
            raise ErrorClover("ARCHIVO_REQUERIDO", "Sube el documento en PDF.", 422)
        archivos.validar_referencia(db, ref, rifador.id, entregas.PROPOSITOS_DOCUMENTO_ACTA)
        hecho["archivo_ref"] = ref
    hecho["guardado_en"] = iso(reloj.ahora())
    entrega.tramite = {**antes, paso: hecho}
    entrega.actualizada_en = reloj.ahora()
    auditoria.registrar(
        db,
        f"entrega.vivienda_{paso}",
        "entrega",
        entrega.codigo,
        rifador,
        {"rifa": rifa.codigo, "fecha": hecho["fecha"]},
    )
    _avisar_paso(db, rifa, entrega, paso, hecho)
    db.commit()
    return entregas.vista_rifador(db, rifador, codigo, entrega.premio_id)


def _avisar_paso(db: Session, rifa: Rifa, entrega: Entrega, paso: str, hecho: dict[str, Any]) -> None:
    nombre = por_premio.nombre(db, rifa, entrega)
    dia = comun.fecha_txt(leer_fecha(hecho["fecha"]))
    if paso == "cita":
        entregas.avisar(
            db,
            entrega,
            "ganador",
            f"Tu cita en la notaría para {nombre}",
            f"Es el {dia} a las {hecho['hora']} en {hecho['notaria']}. Lleva tu cédula original. "
            + entregas.AVISO_ANTIFRAUDE,
            detalle=f"Es el {dia}. Mira la hora y el lugar en Clover.",
        )
    elif paso == "registro":
        entregas.avisar(
            db,
            entrega,
            "ganador",
            f"La escritura de {nombre} ya está en registro",
            f"La radicaron el {dia}. Cuando salga el certificado a tu nombre, coordinan la entrega de las llaves.",
        )


# ---- Prórroga (panel) ----------------------------------------------------------------------------------------


def _por_que_no_prorroga(db: Session, rifa: Rifa, entrega: Entrega) -> Conflicto | None:
    """El error que explica por qué no se puede dar más plazo; `None` si se puede."""
    tramite = entrega.tramite or {}
    if entrega.estado not in SE_PUEDE_EN:
        return Conflicto("PRORROGA_NO_APLICA", "Esta entrega ya no espera la escritura ni el registro.")
    if not tramite.get("escritura") or not tramite.get("registro"):
        return Conflicto(
            "ESCRITURA_SIN_RADICAR", "Solo se da más plazo con la escritura firmada y radicada en registro."
        )
    if tramite.get("certificado"):
        return Conflicto("PRORROGA_NO_APLICA", "El registro ya salió: solo falta entregar las llaves.")
    if entrega.prorrogas:
        return Conflicto("PRORROGA_YA_DADA", "Este premio ya tuvo más plazo. Se da una sola vez.")
    nueva = nueva_fecha(db, entrega)
    if nueva <= reloj.ahora():
        return Conflicto("PRORROGA_TARDE", "Ni con más días alcanza el plazo. Abre un caso de incumplimiento.")
    cubre = rifa.poliza_vigente_hasta
    if cubre is not None and cubre < nueva.astimezone(reloj.ZONA_NEGOCIO).date():
        return Conflicto(
            "POLIZA_NO_CUBRE", f"La póliza cubre hasta el {comun.fecha_txt(cubre)}, antes de la fecha nueva."
        )
    return None


def nueva_fecha(db: Session, entrega: Entrega) -> datetime:
    return premio.fin_del_dia(entrega.vence_en + timedelta(days=catalogo.parametros(db).prorroga_vivienda_dias))


def dar_prorroga(
    db: Session,
    actor: Usuario,
    codigo: str,
    motivo_codigo: str | None,
    detalle: str | None,
    premio_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    entrega = entregas.del_panel(db, codigo, premio_id, bloquear=True)
    rifa = entregas.rifa_de(db, entrega)
    _exigir_vivienda(db, rifa, entrega)
    entregas.exigir_sin_pausa(entrega)
    razon = _por_que_no_prorroga(db, rifa, entrega)
    if razon is not None:
        raise razon
    motivo, texto = comun.validar_motivo(db, "prorroga_vivienda", motivo_codigo, detalle)
    antes, despues = entrega.vence_en, nueva_fecha(db, entrega)
    dias = catalogo.parametros(db).prorroga_vivienda_dias
    entrega.prorrogas = [
        *(entrega.prorrogas or []),
        {
            "dias": dias,
            "antes": iso(antes),
            "despues": iso(despues),
            "motivo_codigo": motivo,
            "detalle": texto,
            "por": str(actor.id),
            "cuando": iso(reloj.ahora()),
        },
    ]
    entrega.vence_en = despues
    entrega.vencida_en = None  # la fecha nueva es futura: deja de estar atrasada
    datos = {"rifa": rifa.codigo, "antes": iso(antes), "despues": iso(despues), "motivo": motivo, "detalle": texto}
    auditoria.registrar(db, "entrega.prorroga", "entrega", entrega.codigo, actor, datos)
    eventos.publicar(
        db, "entrega.prorroga", {"rifa_codigo": rifa.codigo, "entrega": entrega.codigo, "vence": iso(despues)}
    )
    nombre = por_premio.nombre(db, rifa, entrega)
    dia = despues.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y")
    entregas.avisar(
        db,
        entrega,
        "ganador",
        f"{nombre}: la entrega tiene una fecha nueva",
        f"La escritura ya está firmada y falta que salga el registro. La fecha máxima de entrega pasa al {dia}.",
    )
    entregas.avisar(
        db,
        entrega,
        "rifador",
        f"Tienes {dias} días más para entregar {nombre}",
        f"La fecha máxima pasa al {dia}. Sube el certificado nuevo apenas salga y coordina la entrega de las llaves.",
    )
    db.commit()
    salida = entregas.detalle_panel(db, codigo, actor, entrega.premio_id)
    salida["mensaje"] = f"El plazo pasa al {dia}. Le avisamos a quien ganó. Queda en la bitácora."
    return salida


# ---- Vista ------------------------------------------------------------------------------------------------------


def _dias_habiles_desde(db: Session, desde: date) -> int:
    hoy = _hoy()
    libres = catalogo.festivos(db, desde, hoy)
    dias = (desde + timedelta(days=i) for i in range(1, (hoy - desde).days + 1))
    return sum(1 for d in dias if d.weekday() < 5 and d not in libres)


def falta_certificado(db: Session, rifa: Rifa, entrega: Entrega) -> bool:
    """El acta de una vivienda pide el certificado nuevo en un combo, y en cualquier rifa que ya empezó el trámite."""
    if not (rifa.es_combo or entrega.tramite):
        return False
    return por_premio.es_vivienda(db, rifa, entrega) and not (entrega.tramite or {}).get("certificado")


def _gastos(rifa: Rifa, para: str) -> dict[str, Any] | None:
    if rifa.quien_paga_gastos is None:
        return None
    paga_rifador = rifa.quien_paga_gastos == QuienPagaGastos.RIFADOR
    if para == "rifador":
        texto = "Los pagas tú, así lo declaraste" if paga_rifador else "Los paga quien ganó, así lo declaraste"
    elif para == "ganador":
        texto = "Los paga el rifador" if paga_rifador else "Los pagas tú, como decía la rifa"
    else:
        texto = "Los paga el rifador" if paga_rifador else "Los paga quien ganó"
    return {"quien_paga": rifa.quien_paga_gastos, "texto": texto}


def salida(db: Session, rifa: Rifa, entrega: Entrega, para: str) -> dict[str, Any] | None:
    """El trámite de la vivienda para el rifador, quien ganó o el panel. `None` si el premio no es vivienda."""
    if not por_premio.es_vivienda(db, rifa, entrega):
        return None
    t = entrega.tramite or {}
    boleto = db.get(Boleto, entrega.boleto_id)
    gano = boleto.titular_nombre if boleto and entrega.estado in IDENTIDAD_RESUELTA else "quien ganó"
    registro = leer_fecha((t.get("registro") or {}).get("fecha"))
    lleva = _dias_habiles_desde(db, registro) if registro and not t.get("certificado") else None
    vence = entrega.vence_en.astimezone(reloj.ZONA_NEGOCIO).strftime("%d/%m/%Y")
    cita = t.get("cita")

    def fecha(paso: str) -> str | None:
        return (t.get(paso) or {}).get("fecha")

    escritura = t.get("escritura")
    detalle_escritura = None
    if escritura:
        detalle_escritura = f"{comun.fecha_txt(leer_fecha(escritura['fecha']))} · {escritura['notaria']}"
    elif cita:
        detalle_escritura = f"{comun.fecha_txt(leer_fecha(cita['fecha']))} · {cita['hora']} · {cita['notaria']}"
    detalle_registro = None
    if registro:
        detalle_registro = f"Desde el {comun.fecha_txt(registro)}"
        if lleva is not None:
            detalle_registro += f" · lleva {lleva} día{'s' if lleva != 1 else ''} hábil{'es' if lleva != 1 else ''}"
    filas = [
        (
            "identidad",
            f"Identidad de {gano} verificada",
            entregas._identidad_vista(db, entrega),
            iso(entrega.identidad_verificada_en),
            None,
        ),
        ("tradicion", "Certificado de tradición al día", bool(t.get("tradicion")), fecha("tradicion"), None),
        (
            "escritura",
            "Firmaron la escritura" if escritura else "Firman la escritura",
            bool(escritura),
            fecha("escritura"),
            detalle_escritura,
        ),
        ("registro", f"En registro a nombre de {gano}", bool(registro), fecha("registro"), detalle_registro),
        (
            "certificado",
            f"Certificado nuevo a nombre de {gano}",
            bool(t.get("certificado")),
            fecha("certificado"),
            None,
        ),
        (
            "llaves",
            "Entrega de las llaves",
            entrega.acta_registrada_en is not None,
            iso(entrega.acta_registrada_en),
            f"Con acta y fotos, máximo el {vence}",
        ),
    ]
    actual = next((f[0] for f in filas if not f[2]), None)
    pasos = [
        {
            "codigo": c,
            "texto": x,
            "estado": "hecho" if hecho else ("actual" if c == actual else "pendiente"),
            "fecha": f,
            "detalle": d,
        }
        for c, x, hecho, f, d in filas
    ]
    nombres = {
        "tradicion": "Certificado de tradición al día",
        "escritura": "Escritura pública firmada",
        "registro": "Recibo de registro",
        "certificado": "Certificado a nombre de quien ganó",
    }
    bloque: dict[str, Any] = {
        "pasos": pasos,
        "cita": {"notaria": cita["notaria"], "fecha": cita["fecha"], "hora": cita["hora"]} if cita else None,
        "dias_habiles_en_registro": lleva,
        "gastos": _gastos(rifa, para),
        "prorrogas": [
            {"dias": p["dias"], "antes": p["antes"], "despues": p["despues"]} for p in entrega.prorrogas or []
        ],
    }
    if para != "ganador":
        bloque["documentos"] = [
            {
                "tipo": k,
                "texto": n,
                "referencia": (t.get(k) or {}).get("archivo_ref"),
                "numero": (t.get(k) or {}).get("numero"),
                "subido": (t.get(k) or {}).get("guardado_en"),
                "falta": not t.get(k),
            }
            for k, n in nombres.items()
        ]
    if para == "rifador":
        bloque["puede_editar"] = entrega.estado in SE_PUEDE_EN and entrega.pausada_en is None
        bloque["que_llevar"] = [
            {"titulo": "Cédula del representante", "detalle": "Y certificado de Cámara de Comercio, si es empresa"},
            {"titulo": "Paz y salvos", "detalle": "Administración y predial"},
        ]
    if para == "panel":
        razon = _por_que_no_prorroga(db, rifa, entrega)
        bloque["prorroga"] = {
            "se_puede": razon is None and entrega.pausada_en is None,
            "razon": razon.mensaje if razon else ("La entrega está en pausa." if entrega.pausada_en else None),
            "dias": catalogo.parametros(db).prorroga_vivienda_dias,
            "vence_ahora": iso(entrega.vence_en),
            "vence_nuevo": iso(nueva_fecha(db, entrega)),
        }
        bloque["prorrogas"] = [
            {
                **p,
                "por": comun.persona(db, uuid.UUID(p["por"])),
                "motivo": comun.texto_motivo(db, "prorroga_vivienda", p["motivo_codigo"]),
            }
            for p in entrega.prorrogas or []
        ]
    return bloque
