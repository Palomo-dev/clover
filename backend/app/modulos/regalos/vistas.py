"""Lo que ve cada quien. El rifador ve alias; el público, puestos y claves que no dicen quién es."""

import json
import uuid
from typing import Any

from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import Conflicto, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.regalos import azar, comun, entrega, servicio
from app.modulos.regalos.comun import iso, parametro
from app.modulos.regalos.modelos import (
    SIN_ELEGIR,
    AvisoPedido,
    EstadoGanador,
    EstadoRonda,
    Ganador,
    Participante,
    Prueba,
    Ronda,
    TipoRegalo,
)
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import adaptadores
from app.modulos.transparencia import comun as transparencia

G, R = EstadoGanador, EstadoRonda
TEXTO_GANADOR = {
    G.POR_DATOS: "Sin datos",
    G.POR_ENTREGAR: "Por entregar",
    G.ENVIADO: "Por confirmar",
    G.CUMPLIDO: "Recibido",
    G.VENCIDO: "No dejó sus datos",
    G.ATRASADO: "Atrasado",
    G.EN_REVISION: "Por aclarar",
}


def ganadores(db: Session, r: Ronda) -> list[Ganador]:
    return list(db.scalars(select(Ganador).where(Ganador.ronda_id == r.id).order_by(Ganador.orden)))


def pruebas(db: Session, g: Ganador) -> list[Prueba]:
    return list(db.scalars(select(Prueba).where(Prueba.ganador_id == g.id).order_by(Prueba.subida_en.desc())))


def estado_texto(r: Ronda, gs: list[Ganador]) -> str:
    if r.estado != R.ENTREGANDO:
        return {
            R.PROGRAMADO: "Programado",
            R.CERRADO: "Eligiendo",
            R.SOLICITADO: "Eligiendo",
            R.CUMPLIDO: "Cumplido",
            R.CANCELADO: "Cancelado",
        }[R(r.estado)]
    estados = {g.estado for g in gs}
    for estado in (G.ATRASADO, G.EN_REVISION, G.POR_ENTREGAR, G.POR_DATOS, G.ENVIADO):
        if estado in estados:
            return TEXTO_GANADOR[estado]
    return "Cumplido"


def ronda(db: Session, r: Ronda) -> dict[str, Any]:
    """La parte común: qué se regala, cuándo y cómo va."""
    gs = ganadores(db, r)
    return {
        "codigo": r.codigo,
        "nombre": r.nombre,
        "tipo": r.tipo,
        "que": servicio.titulo(r),
        "descripcion": r.descripcion,
        "foto_ref": r.foto_ref,
        "valor": r.valor,
        "cantidad": r.cantidad,
        "total": r.valor * r.cantidad,
        "bono_vence": r.vence_bono.isoformat() if r.vence_bono else None,
        "estado": r.estado,
        "estado_texto": estado_texto(r, gs),
        "elegir_en": iso(r.elegir_en),
        "lista_cerrada_en": iso(r.lista_cerrada_en),
        "participantes": r.participantes,
        "elegidos_en": iso(r.elegidos_en),
        "cerrado_en": iso(r.cerrado_en),
        "cancelado": {"cuando": iso(r.cancelado_en), "motivo": r.cancelado_motivo} if r.cancelado_en else None,
        "prueba": f"/regalos/{r.codigo}/prueba" if r.huella_lista else None,
        "nota": comun.NOTA,
    }


def ganador(db: Session, g: Ganador) -> dict[str, Any]:
    ficha = proveedores.obtener("relaciones").fichas(db, {g.usuario_id}).get(g.usuario_id) or {}
    return {
        "id": str(g.id),
        "alias": g.alias,
        "foto_url": ficha.get("foto_url"),  # solo si la muestra
        "puesto": g.puesto,
        "boleto": g.boleto,
        "suplente": g.en_lugar_de is not None,
        "estado": g.estado,
        "estado_texto": TEXTO_GANADOR[G(g.estado)],
        "elegido_en": iso(g.elegido_en),
        "avisos": g.avisos_datos,
        "datos_hasta": iso(g.datos_vence_en) if g.estado == G.POR_DATOS else None,
        "entregar_hasta": iso(g.ultimo_plazo_en or g.entrega_vence_en),
        "enviado_en": iso(g.enviado_en),
        "arreglar_hasta": iso(g.arreglo_vence_en),
        "a_tiempo": g.a_tiempo,
        "cerrado_en": iso(g.cerrado_en),
        "cerrado_por": g.cerrado_por,
        "agradecimiento": g.agradecimiento,
    }


def prueba(p: Prueba) -> dict[str, Any]:
    return {
        "archivo_ref": p.archivo_ref,
        "subida_en": iso(p.subida_en),
        "estado": p.estado,
        "coincide": all(c["cumplido"] for c in p.chequeos),
        "chequeos": p.chequeos,
        "motivo": p.motivo,
    }


def reclamo(db: Session, g: Ganador) -> dict[str, Any] | None:
    if g.reclamo_en is None:
        return None
    return {
        "motivo": g.reclamo_motivo,
        "motivo_texto": entrega.MOTIVOS_NO_LLEGO[str(g.reclamo_motivo)],
        "detalle": g.reclamo_detalle,
        "cuando": iso(g.reclamo_en),
        "archivo_ref": g.reclamo_ref,
        "respuesta_rifador": g.respuesta_rifador,
        "respuesta_en": iso(g.respuesta_en),
        "informacion": [
            {"id": str(i.id), "texto": i.texto, "archivo_ref": i.archivo_ref, "cuando": iso(i.agregada_en)}
            for i in entrega.informacion(db, g)
        ],
    }


# ---- Rifador ----------------------------------------


def del_rifador(db: Session, rifador: Usuario, codigo: str) -> dict[str, Any]:
    """«Regalos» de una rifa: rondas usadas, quiénes participan y si puede crear otra."""
    rifa = servicio.rifa_propia(db, rifador, codigo)
    rondas = list(db.scalars(select(Ronda).where(Ronda.rifa_id == rifa.id).order_by(Ronda.consecutivo.desc())))
    dentro, fuera = servicio.compradores(db, rifa, reloj.ahora())
    problema = servicio.impedimento(db, rifa)
    if problema is None and not dentro:
        problema = Conflicto("REGALO_SIN_COMPRADORES", "Cuando alguien compre, podrás hacerle un regalo.")
    con_dinero = parametro(db, "regalos_dinero_activo") is True
    dias = int(parametro(db, "regalo_dias_entrega"))
    return {
        "rifa": rifa.codigo,
        "rondas_usadas": servicio.rondas_usadas(db, rifa.id),
        "rondas_maximo": int(parametro(db, "regalo_rondas_maximo")),
        "ganadores_maximo": int(parametro(db, "regalo_ganadores_maximo")),
        "valor_minimo": int(parametro(db, "regalo_valor_minimo")),
        "participan": len(dentro),
        "por_fuera": fuera,
        "antes_de": iso(rifa.cierre_ventas_en),
        "puede_crear": problema is None,
        "impedimento": {"codigo": problema.codigo, "mensaje": problema.mensaje} if problema else None,
        "tipos": [
            {"tipo": "dinero", "disponible": con_dinero, "nota": None if con_dinero else comun.SIN_DINERO},
            {"tipo": "bono", "disponible": True, "nota": None},
            {"tipo": "producto", "disponible": True, "nota": None},
        ],
        "compromiso": comun.COMPROMISO.format(dias=dias),
        "resumen": entrega.resumen(db, rifador.id),
        "rondas": [ronda(db, r) for r in rondas],
        "nota": comun.NOTA,
    }


def ronda_rifador(db: Session, r: Ronda) -> dict[str, Any]:
    participan = r.participantes
    if participan is None and r.estado == R.PROGRAMADO:
        participan = len(servicio.compradores(db, servicio.rifa_de(db, r), reloj.ahora())[0])
    editable = r.estado == R.PROGRAMADO
    gs = ganadores(db, r)
    por_entregar = (G.POR_ENTREGAR, G.ATRASADO, G.EN_REVISION)
    return {
        **ronda(db, r),
        "programado_en": iso(r.compromiso_en),
        "participan": participan,
        "acciones": {"cambiar_fecha": editable, "elegir_ahora": editable, "cancelar": editable},
        "ganadores": [
            {
                **ganador(db, g),
                "pruebas": [prueba(p) for p in pruebas(db, g)],
                "reclamo": reclamo(db, g),
                "decision": g.decision_texto,
                "acciones": {
                    "ver_datos": g.estado in por_entregar and g.datos is not None,
                    "subir_prueba": g.estado in por_entregar and g.persona_motivo != "no_llego",
                    "responder": g.estado == G.EN_REVISION,
                },
            }
            for g in gs
        ],
    }


# ---- Quien compró ----------------------------------------


def _nombre_rifador(db: Session, id_: uuid.UUID) -> str | None:
    perfil = db.get(PerfilRifador, id_)
    return perfil.nombre_titular if perfil else None


def los_ve(usuario: Usuario) -> Any:
    """Las rondas que puede ver: las de las rifas donde compró (también después del sorteo, cuando el boleto ya ganó o
    no ganó) y las que le salieron, aunque la rifa se haya cancelado y su boleto esté anulado."""
    compro = select(Boleto.rifa_id).where(Boleto.titular_id == usuario.id, Boleto.estado != EstadoBoleto.ANULADO)
    le_salio = select(Ganador.ronda_id).where(Ganador.usuario_id == usuario.id)
    return or_(Ronda.rifa_id.in_(compro), Ronda.id.in_(le_salio))


def _exigir_comprador(db: Session, usuario: Usuario, r: Ronda) -> None:
    """Solo lo ve quien ya tiene boleto: un regalo nunca se usa para vender."""
    if db.scalar(select(Ronda.id).where(Ronda.id == r.id, los_ve(usuario))) is None:
        raise NoEncontrado("No encontramos ese regalo.", "REGALO_NO_ENCONTRADO")


def para_comprador(db: Session, usuario: Usuario, r: Ronda) -> dict[str, Any]:
    _exigir_comprador(db, usuario, r)
    rifa = servicio.rifa_de(db, r)
    base = ronda(db, r)
    for solo_rifador in ("total", "cancelado"):
        base.pop(solo_rifador)
    participan, participas = r.participantes, None
    if r.huella_lista:
        participas = db.scalar(
            select(Participante.puesto).where(Participante.ronda_id == r.id, Participante.usuario_id == usuario.id)
        )
    elif r.estado in SIN_ELEGIR:
        dentro = servicio.compradores(db, rifa, reloj.ahora())[0]
        participan, participas = len(dentro), any(u == usuario.id for u, _ in dentro)
    g = db.scalar(select(Ganador).where(Ganador.ronda_id == r.id, Ganador.usuario_id == usuario.id))
    return {
        **base,
        "rifa": {"codigo": rifa.codigo, "premio": rifa.nombre_premio},
        "rifador": _nombre_rifador(db, r.rifador_id),
        "participan": participan,
        "participas": bool(participas),
        "tu_puesto": participas if r.huella_lista else None,
        "cancelado": r.estado == R.CANCELADO,
        "te_salio": None if g is None else _mi_regalo(db, r, g),
        "avisame": {
            "pedido": db.get(AvisoPedido, (r.id, usuario.id)) is not None,
            "disponible": bool(participas) and r.estado in SIN_ELEGIR,
        },
    }


def _archivo_de(db: Session, r: Ronda, g: Ganador, que: str, referencia: str | None) -> dict[str, Any] | None:
    """Con qué abrirlo y qué es: una prueba puede ser foto, video o PDF. None: no hay archivo."""
    tipo = archivos.tipo_contenido(db, referencia)
    if tipo is None:
        return None
    return {
        "url": f"/regalos/{r.codigo}/ganadores/{g.id}/archivo?que={que}",
        "tipo_contenido": tipo,
        "es_imagen": tipo.startswith("image/"),
    }


def _prueba_mia(db: Session, r: Ronda, g: Ganador) -> dict[str, Any] | None:
    p = next((p for p in pruebas(db, g) if p.estado != "rechazada"), None)
    return None if p is None else {**prueba(p), "archivo": _archivo_de(db, r, g, "prueba", p.archivo_ref)}


def _mi_regalo(db: Session, r: Ronda, g: Ganador) -> dict[str, Any]:
    base, quedan = ganador(db, g), entrega.informacion_quedan(db, g)
    return {
        "ganador_id": str(g.id),
        "alias": g.alias,  # con el que lo ven los demás
        **{k: base[k] for k in ("estado", "elegido_en", "datos_hasta", "entregar_hasta", "enviado_en", "cerrado_en")},
        "que": comun.que_es(r.tipo, 1, r.valor, r.descripcion),
        "datos": g.datos,
        "datos_pide": {
            TipoRegalo.BONO: ["correo"],
            TipoRegalo.PRODUCTO: ["direccion", "ciudad", "talla"],
            TipoRegalo.DINERO: ["medio", "numero", "llave", "banco", "tipo_cuenta", "titular", "documento"],
        }[TipoRegalo(r.tipo)],
        "datos_se_borran_en": iso(g.datos_borrar_en),
        "plazos": {
            "dejar_datos": iso(g.datos_vence_en),
            "entrega": iso(g.ultimo_plazo_en or g.entrega_vence_en),
            "confirmar": iso(g.confirmar_vence_en),
            "arreglo": iso(g.arreglo_vence_en),
        },
        "lo_ve_clover": {"desde": iso(g.persona_desde), "responde_antes_de": iso(g.persona_vence_en)}
        if g.persona_desde
        else None,
        "prueba": _prueba_mia(db, r, g),
        "reclamo": reclamo(db, g),
        "informacion_quedan": quedan,
        "respuesta_de_clover": g.decision_texto if g.reclamo_en else None,
        "acciones": {
            "dejar_datos": g.estado in (G.POR_DATOS, G.POR_ENTREGAR, G.ATRASADO),
            "confirmar": g.estado in (G.ENVIADO, G.EN_REVISION, G.ATRASADO) and g.datos is not None,
            "no_llego": g.estado == G.ENVIADO,
            "agregar_informacion": quedan > 0,
        },
        "seguridad": "Con esto basta. No des claves, códigos ni el número de tu tarjeta.",
    }


def mis_regalos(db: Session, usuario: Usuario) -> list[dict[str, Any]]:
    """Los de las rifas donde tiene boleto, los más recientes primero. Los cancelados salen solo si no se eligió."""
    rondas = db.scalars(select(Ronda).where(los_ve(usuario)).order_by(Ronda.elegir_en.desc()).limit(100))
    return [para_comprador(db, usuario, r) for r in rondas]


def de_rifa_para_comprador(db: Session, usuario: Usuario, rifa: Rifa) -> list[dict[str, Any]]:
    """Sin boleto, la lista llega vacía: no dice si la rifa tiene regalos ni cuántos."""
    q = select(Ronda).where(Ronda.rifa_id == rifa.id, los_ve(usuario)).order_by(Ronda.consecutivo.desc())
    rondas = db.scalars(q).all()
    return [para_comprador(db, usuario, r) for r in rondas]


def pedir_aviso(db: Session, usuario: Usuario, codigo: str) -> Ronda:
    """«Avísame cuando elijan»: solo a quien participa y antes de elegir. Pedirlo dos veces no cambia nada."""
    r = servicio.por_codigo(db, codigo)
    vista = para_comprador(db, usuario, r)["avisame"]
    if vista["pedido"]:
        return r
    if r.estado not in SIN_ELEGIR:
        raise Conflicto("REGALO_AVISO_TARDE", "Este regalo ya no está por elegir.", detalles={"estado": r.estado})
    if not vista["disponible"]:
        raise Conflicto("REGALO_NO_PARTICIPAS", "No participas en este regalo.")
    fila = {"ronda_id": r.id, "usuario_id": usuario.id, "pedido_en": reloj.ahora()}
    db.execute(insert(AvisoPedido).values(**fila).on_conflict_do_nothing())
    db.commit()
    return r


def quitar_aviso(db: Session, usuario: Usuario, codigo: str) -> Ronda:
    r = servicio.por_codigo(db, codigo)
    _exigir_comprador(db, usuario, r)
    db.execute(delete(AvisoPedido).where(AvisoPedido.ronda_id == r.id, AvisoPedido.usuario_id == usuario.id))
    db.commit()
    return r


def archivo(
    db: Session, persona: Usuario, codigo: str, ganador_id: uuid.UUID, que: str, informacion: uuid.UUID | None = None
) -> str:
    """La referencia de la prueba o del pantallazo, solo para quien ganó y para el rifador de ese regalo.
    `informacion`: el de algo que se agregó después al reclamo."""
    r = servicio.por_codigo(db, codigo)
    g = db.get(Ganador, ganador_id)
    if g is None or g.ronda_id != r.id or persona.id not in (g.usuario_id, r.rifador_id):
        raise NoEncontrado("No encontramos ese archivo.", "ARCHIVO_NO_ENCONTRADO")
    referencia = g.reclamo_ref
    if que == "prueba":
        referencia = next((p.archivo_ref for p in pruebas(db, g) if p.estado != "rechazada"), None)
    elif informacion is not None:
        referencia = next((i.archivo_ref for i in entrega.informacion(db, g) if i.id == informacion), None)
    if not referencia:
        raise NoEncontrado("No encontramos ese archivo.", "ARCHIVO_NO_ENCONTRADO")
    return referencia


# ---- Prueba pública: cualquiera repite la cuenta ----------------------------------------


def _con_lista(db: Session, codigo: str) -> Ronda:
    r = servicio.por_codigo(db, codigo)
    if r.huella_lista is None:
        raise Conflicto(
            "REGALO_SIN_ELEGIR", "La lista todavía no se ha cerrado.", detalles={"elegir_en": iso(r.elegir_en)}
        )
    return r


def claves(db: Session, r: Ronda) -> list[str]:
    return list(
        db.scalars(select(Participante.clave).where(Participante.ronda_id == r.id).order_by(Participante.puesto))
    )


def repetir_cuenta(db: Session, r: Ronda) -> dict[str, Any]:
    """Vuelve a hacer la cuenta desde la lista guardada y el número, sin mirar el resultado."""
    lista = claves(db, r)
    huella = azar.huella_lista(r.codigo, lista)
    lista_bien = huella == r.huella_lista and len(lista) == r.participantes
    if r.numero_aleatorio is None:
        return {"lista_intacta": lista_bien, "numero_valido": None, "da_lo_mismo": None, "puestos": []}
    puestos = azar.primeros(huella, r.numero_aleatorio, len(lista), r.puestos_usados)
    guardados = [g.puesto for g in ganadores(db, r)]
    generador, valido = adaptadores.generador_del_servicio(r.generador), None
    if generador is not None:
        valido = servicio.numero_es_de(r, generador, int(r.numero_aleatorio), r.azar_prueba or {})
    return {
        "lista_intacta": lista_bien,
        "numero_valido": valido,  # None: se eligió con otro generador; se comprueba con su propia prueba
        "da_lo_mismo": lista_bien and puestos == guardados,
        "puestos": puestos,
    }


def prueba_publica(db: Session, codigo: str) -> dict[str, Any]:
    r = _con_lista(db, codigo)
    rifa = servicio.rifa_de(db, r)
    gs = ganadores(db, r)
    n = r.participantes or 0
    personas = "persona" if n == 1 else "personas"
    pasos = [
        {
            "titulo": "La lista se cerró",
            "cuando": iso(r.lista_cerrada_en),
            "texto": f"{transparencia.miles(n)} {personas}, una oportunidad cada una, sin importar cuántos boletos.",
            "hecho": True,
        },
        {
            "titulo": "Llegó el número al azar",
            "cuando": iso(r.azar_en),
            "texto": "Se pidió después de cerrar la lista. Nadie lo conocía ni lo pudo escoger.",
            "hecho": r.numero_aleatorio is not None,
        },
        {
            "titulo": "El número dijo quién ganó",
            "cuando": iso(r.elegidos_en),
            "texto": "Con la misma lista y el mismo número siempre salen los mismos puestos.",
            "hecho": r.elegidos_en is not None,
        },
    ]
    return {
        "codigo": r.codigo,
        "titulo": "Nadie pudo escoger",
        "regalo": servicio.titulo(r),
        "nombre": r.nombre,
        "rifa": {"codigo": rifa.codigo, "premio": rifa.nombre_premio},
        "rifador": _nombre_rifador(db, r.rifador_id),
        "estado": r.estado,
        "participantes": n,
        "por_fuera": r.excluidos,
        "pasos": pasos,
        "ganadores": [
            {
                "puesto": g.puesto,
                "alias": g.alias,
                "boleto": g.boleto,
                "suplente": g.en_lugar_de is not None,
                "dejo_datos": g.estado != G.VENCIDO,
            }
            for g in gs
        ],
        "huella_lista": r.huella_lista,
        "huella_en_grupos": transparencia.en_grupos(r.huella_lista),
        "numero_aleatorio": r.numero_aleatorio,
        "generador": {
            "servicio": r.generador,
            "es_real": r.generador_real,
            "solicitud": r.solicitud_ref,
            "solicitado_en": iso(r.solicitud_en),
            "prueba": r.azar_prueba,
        }
        if r.solicitud_ref
        else None,
        "como_repetir": {
            "version": r.version,
            "huella": "SHA-256 de la lista descargada, tal cual",
            "puestos": azar.FORMULA,
            "suplentes": "Si alguien no deja sus datos en 7 días, recibe el puesto que sigue en la misma cuenta.",
            "explicado": _explicado(r),
        },
        "comprobacion": repetir_cuenta(db, r),
        "lista": f"/regalos/{r.codigo}/lista.json",
        "documento": f"/regalos/{r.codigo}/documento.pdf",
        "nota": comun.NOTA,
    }


def _explicado(r: Ronda) -> list[str]:
    """Los pasos para repetir la cuenta sin Clover, en palabras."""
    if r.numero_aleatorio is None:
        return []
    generador = adaptadores.generador_del_servicio(r.generador)
    del_numero = generador.como_comprobarlo(r.azar_prueba) if hasattr(generador, "como_comprobarlo") else []
    return [
        "Descarga la lista: su SHA-256 es la huella.",
        *del_numero,
        f"Para cada puesto, calcula {azar.FORMULA}. Empieza con i = 0 y sube de uno en uno.",
        "Los puestos que salen, en ese orden, son los de arriba.",
    ]


def lista_sellada(db: Session, codigo: str) -> bytes:
    """Exactamente los bytes cuya SHA-256 es la huella publicada. Sin nombres, alias ni boletos."""
    r = _con_lista(db, codigo)
    datos = transparencia.canonico(azar.contenido_lista(r.codigo, claves(db, r)))
    assert json.loads(datos)["regalo"] == r.codigo
    return datos


def cuantas_por_resolver(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Ganador).where(Ganador.persona_desde.is_not(None))) or 0
