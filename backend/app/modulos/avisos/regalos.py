"""Los avisos de los regalos: a quien le salió uno y a quien lo entrega (`regalo.*`, los publica `regalos`).

- Un regalo nunca se anuncia para vender: solo se avisa a quien ya le salió, y a quien pidió «Avísame cuando elijan».
- Quien rifa ve el alias de la persona, nunca su nombre ni sus datos.
- Correo solo para «te salió un regalo» y para los plazos que hacen perder algo (`regalo_plazo`,
  `regalo_plazo_rifador`). Nada de esto es urgente: de noche espera a la mañana.
- La clave lleva el plazo o el momento del hecho: si algo se repite de verdad (otra entrega, otro reclamo), se avisa.
"""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.avisos import difusiones, servicio
from app.modulos.avisos.difusiones import fecha
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.modelos import AvisoDifusion

if TYPE_CHECKING:
    from app.modulos.regalos.modelos import Ganador, Ronda

Datos = dict[str, Any]


def _ronda(db: Session, codigo: str) -> "Ronda":
    from app.modulos.regalos.modelos import Ronda

    r = db.scalar(select(Ronda).where(Ronda.codigo == codigo))
    assert r is not None
    return r


def _los_dos(db: Session, d: Datos) -> tuple["Ronda", "Ganador"]:
    from app.modulos.regalos.modelos import Ganador

    g = db.get(Ganador, uuid.UUID(d["ganador_id"]))
    assert g is not None
    return _ronda(db, d["regalo"]), g


def _uno(r: "Ronda") -> str:
    """Lo que recibe una persona: «1 bono de $ 100.000»."""
    from app.modulos.regalos.comun import que_es

    return que_es(r.tipo, 1, r.valor, r.descripcion)


def _momento(d: datetime | None) -> str:
    return d.isoformat() if d else ""


def _hasta(d: datetime | None) -> str:
    """«hoy 28/12/2026», «mañana 29/12/2026» o «el 30/12/2026»."""
    if d is None:
        return ""
    dias = (d.astimezone(reloj.ZONA_NEGOCIO).date() - reloj.hoy_bogota()).days
    return {0: "hoy ", 1: "mañana "}.get(dias, "el ") + fecha(d)


def _a_la_persona(
    db: Session, r: "Ronda", g: "Ganador", tipo: str, titulo: str, detalle: str, clave: str, datos: bool = False
) -> None:
    pantalla = enlace("regalo_datos" if datos else "regalo", regalo=r.codigo)
    servicio.avisar(db, g.usuario_id, tipo, titulo, detalle, clave=f"{clave}:{g.id}", enlace=pantalla)


def _al_rifador(
    db: Session, r: "Ronda", rifa: str, titulo: str, detalle: str, clave: str, tipo: str = "regalo_rifador"
) -> None:
    pantalla = enlace("mi_regalo", rifa=rifa, regalo=r.codigo)
    servicio.avisar(db, r.rifador_id, tipo, titulo, detalle, clave=clave, enlace=pantalla)


def _dijo(d: Datos) -> str:
    """Lo que escribió la persona de Clover, terminado en punto para seguir la frase."""
    texto = str(d["explicacion"]).strip()
    return texto if texto.endswith((".", "!", "?")) else f"{texto}."


PLAZO_RIFADOR = "regalo_plazo_rifador"


# ---- se elige, o no ----------------------------------------------------------------------------------------------


def elegido(db: Session, d: Datos) -> None:
    """Un solo aviso a quien rifa con todas las personas, y el de quienes pidieron saberlo."""
    from app.modulos.regalos.modelos import Participante

    r = _ronda(db, d["regalo"])
    filas = select(Participante.alias).where(Participante.ronda_id == r.id, Participante.puesto.in_(d["puestos"]))
    alias = list(db.scalars(filas.order_by(Participante.puesto)))
    if len(alias) == 1:
        quienes = f"Le salió a {alias[0]}. Cuando deje sus datos, te avisamos para que se lo entregues."
    else:
        unos = ", ".join(alias[:3]) + (f" y {len(alias) - 3} más" if len(alias) > 3 else "")
        quienes = f"Les salió a {unos}. Te avisamos a medida que dejen sus datos."
    _al_rifador(db, r, d["rifa_codigo"], f"Ya se eligió: {r.nombre}", quienes, f"regalo_elegido:{r.codigo}")
    difusiones.abrir(db, f"regalo_elegido:{r.codigo}", "regalo_elegido", {"regalo": r.codigo})


def cancelado(db: Session, d: Datos) -> None:
    r = _ronda(db, d["regalo"])
    if d.get("quien") != "rifador":
        quien = "Clover canceló" if d.get("quien") == "clover" else "Se canceló"
        _al_rifador(
            db, r, d["rifa_codigo"], f"{quien} tu regalo: {r.nombre}", d["motivo"], f"regalo_cancelado:{r.codigo}"
        )
    difusiones.abrir(db, f"regalo_cancelado:{r.codigo}", "regalo_cancelado", {"regalo": r.codigo})


def lo_pidieron(db: Session, d: Datos) -> Select[Any]:
    from app.modulos.regalos.modelos import AvisoPedido

    return select(AvisoPedido.usuario_id.label("persona")).where(AvisoPedido.ronda_id == _ronda(db, d["regalo"]).id)


def participaron(db: Session, d: Datos) -> Select[Any]:
    """Quienes pidieron el aviso y quedaron en la lista. A quien le salió ya le llegó el suyo."""
    from app.modulos.regalos.modelos import Ganador, Participante

    id_ = _ronda(db, d["regalo"]).id
    return lo_pidieron(db, d).where(
        _persona().in_(select(Participante.usuario_id).where(Participante.ronda_id == id_)),
        _persona().not_in(select(Ganador.usuario_id).where(Ganador.ronda_id == id_)),
    )


def _persona() -> Any:
    from app.modulos.regalos.modelos import AvisoPedido

    return AvisoPedido.usuario_id


def ya_eligieron(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    r = _ronda(db, dif.datos["regalo"])
    servicio.avisar(
        db,
        persona,
        "regalo",
        f"Ya eligieron: {r.nombre}",
        "Esta vez no te salió a ti. Puedes comprobar cómo se eligió.",
        clave=dif.clave,
        enlace=enlace("regalo", regalo=r.codigo),
    )


def ya_no_va(db: Session, dif: AvisoDifusion, persona: uuid.UUID) -> None:
    r = _ronda(db, dif.datos["regalo"])
    servicio.avisar(
        db,
        persona,
        "regalo",
        f"Se canceló el regalo: {r.nombre}",
        "No se va a elegir. Tus boletos siguen igual.",
        clave=dif.clave,
        enlace=enlace("regalo", regalo=r.codigo),
    )


difusiones.registrar("regalo_elegido", participaron, ya_eligieron)
difusiones.registrar("regalo_cancelado", lo_pidieron, ya_no_va)


# ---- los datos ---------------------------------------------------------------------------------------------------


def te_salio(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _a_la_persona(
        db,
        r,
        g,
        "regalo_ganado",
        f"Te salió un regalo: {_uno(r)}",
        f"Deja tus datos antes de que termine {_hasta(g.datos_vence_en)} para que te lo entreguen.",
        "regalo_ganado",
        datos=True,
    )
    if d.get("suplente"):
        _al_rifador(
            db,
            r,
            d["rifa_codigo"],
            f"Ahora tu regalo es para {g.alias}",
            "La otra persona no dejó sus datos a tiempo. Te avisamos cuando puedas entregarlo.",
            f"regalo_suplente:{g.id}",
        )


def recordar_datos(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _a_la_persona(
        db,
        r,
        g,
        "regalo_plazo",
        "Te falta dejar tus datos para recibir el regalo",
        f"Tienes plazo hasta {_hasta(g.datos_vence_en)}. Si no, el regalo pasa a otra persona.",
        f"regalo_datos:{d['aviso']}",
        datos=True,
    )


def vencido(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _a_la_persona(
        db,
        r,
        g,
        "regalo",
        "Se venció el plazo de tu regalo",
        "No dejaste tus datos a tiempo y ya no lo puedes recibir.",
        "regalo_vencido",
    )


# ---- la entrega --------------------------------------------------------------------------------------------------


def por_entregar(db: Session, d: Datos) -> None:
    """La persona dejó sus datos, o alguien de Clover pidió otra entrega u otra prueba."""
    r, g = _los_dos(db, d)
    respuesta, plazo = d.get("respuesta"), _hasta(g.entrega_vence_en)
    clave = f"regalo_entregar:{g.id}:{_momento(g.decidido_en if respuesta else g.datos_en)}"
    if respuesta is None:
        titulo = f"Entrégale el regalo a {g.alias}"
        detalle = f"Ya dejó sus datos. Tienes hasta {plazo} para entregarlo y subir la prueba."
    elif respuesta == "otra_prueba":
        titulo = f"Sube otra prueba del regalo de {g.alias}"
        detalle = f"{_dijo(d)} Tienes hasta {plazo}."
    elif respuesta == "bono_mismo_valor":
        titulo = f"Entrégale a {g.alias} un bono del mismo valor"
        detalle = f"{_dijo(d)} Tienes hasta {plazo}."
    else:
        titulo = f"Entrégale otra vez el regalo a {g.alias}"
        detalle = f"{_dijo(d)} Tienes hasta {plazo}."
    _al_rifador(db, r, d["rifa_codigo"], titulo, detalle, clave, PLAZO_RIFADOR)
    if respuesta in ("entregar_otra_vez", "bono_mismo_valor"):
        que = "un bono del mismo valor" if respuesta == "bono_mismo_valor" else "el regalo otra vez"
        _a_la_persona(
            db,
            r,
            g,
            "regalo",
            f"Clover lo revisó: te deben entregar {que}",
            f"{_dijo(d)} El plazo es {plazo}.",
            f"regalo_resuelto:{_momento(g.decidido_en)}",
        )


def plazo_cerca(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _al_rifador(
        db,
        r,
        d["rifa_codigo"],
        f"Se acaba el plazo para entregarle el regalo a {g.alias}",
        f"Es {_hasta(g.entrega_vence_en)}. Si se vence, no podrás crear regalos ni rifas.",
        f"regalo_plazo:{g.id}:{_momento(g.entrega_vence_en)}",
        PLAZO_RIFADOR,
    )


def atrasado(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _al_rifador(
        db,
        r,
        d["rifa_codigo"],
        f"No le has entregado el regalo a {g.alias}",
        "Mientras tanto no puedes crear regalos ni rifas. Entrégalo y sube la prueba.",
        f"regalo_atrasado:{g.id}:{_momento(g.atrasado_en)}:{d['aviso']}",
        PLAZO_RIFADOR,
    )


def ultimo_plazo(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _al_rifador(
        db,
        r,
        d["rifa_codigo"],
        f"Último plazo para entregarle el regalo a {g.alias}",
        f"Es {_hasta(g.ultimo_plazo_en)}. Después lo decide una persona de Clover.",
        f"regalo_ultimo:{g.id}:{_momento(g.ultimo_plazo_en)}",
        PLAZO_RIFADOR,
    )


def enviado(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _a_la_persona(
        db,
        r,
        g,
        "regalo",
        "Te enviaron tu regalo otra vez" if g.reclamos else "Ya te enviaron tu regalo",
        f"¿Te llegó completo? Confírmalo o avísanos que no. Tienes hasta {_hasta(g.confirmar_vence_en)}.",
        f"regalo_enviado:{_momento(g.enviado_en)}",
    )


def recordar_confirmar(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _a_la_persona(
        db,
        r,
        g,
        "regalo_plazo",
        "Falta que nos digas si te llegó el regalo",
        f"Tienes hasta {_hasta(g.confirmar_vence_en)}. Si no contestas, lo damos por recibido.",
        f"regalo_confirmar:{_momento(g.confirmar_vence_en)}",
    )


# ---- dice que no le llegó, y cómo termina ------------------------------------------------------------------------


def en_revision(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    if d["motivo"] == "prueba":
        return  # la prueba que no coincide: quien la subió lo ve en el momento
    from app.modulos.regalos.entrega import MOTIVOS_NO_LLEGO

    que = MOTIVOS_NO_LLEGO[d["motivo"]]
    if g.reclamos > 1:
        detalle = f"Nos dijo: «{que}». Es la segunda vez: lo revisa una persona de Clover."
    else:
        detalle = f"Nos dijo: «{que}». Tienes hasta {_hasta(g.arreglo_vence_en)} para arreglarlo."
    _al_rifador(
        db,
        r,
        d["rifa_codigo"],
        f"{g.alias} dice que no le llegó bien el regalo",
        detalle,
        f"regalo_reclamo:{g.id}:{g.reclamos}",
        PLAZO_RIFADOR,
    )


def mas_informacion(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    _al_rifador(
        db,
        r,
        d["rifa_codigo"],
        f"{g.alias} agregó información sobre el regalo",
        "Mírala y cuéntanos qué pasó.",
        f"regalo_informacion:{d['informacion_id']}",
    )


def lo_ve_una_persona(db: Session, d: Datos) -> None:
    r, g = _los_dos(db, d)
    if d["motivo"] != "no_llego":
        return
    _a_la_persona(
        db,
        r,
        g,
        "regalo",
        "Una persona de Clover está viendo tu regalo",
        f"Te contestamos antes de que termine {_hasta(g.persona_vence_en)}.",
        f"regalo_en_clover:{_momento(g.persona_desde)}",
    )


def terminado(db: Session, d: Datos) -> None:
    """Quien confirmó ya lo sabe. Se avisa lo que cerró el sistema o decidió una persona de Clover."""
    r, g = _los_dos(db, d)
    if d["quien"] == "sistema":
        _a_la_persona(
            db,
            r,
            g,
            "regalo",
            "Dimos tu regalo por recibido",
            "Se venció el plazo para contestar y la prueba de entrega está completa.",
            "regalo_cerrado",
        )
    elif d["quien"] == "persona":
        titulo = "Clover lo revisó: el regalo sí se entregó"
        _a_la_persona(db, r, g, "regalo", titulo, _dijo(d), "regalo_cerrado")
        _al_rifador(
            db,
            r,
            d["rifa_codigo"],
            f"Clover cerró el regalo de {g.alias}: sí se entregó",
            _dijo(d),
            f"regalo_cerrado:{g.id}",
        )


def mensaje(db: Session, d: Datos) -> None:
    _al_rifador(
        db,
        _ronda(db, d["regalo"]),
        d["rifa_codigo"],
        "Clover te escribió sobre un regalo",
        d["texto"],
        f"regalo_mensaje:{uuid.uuid4()}",  # cada mensaje es distinto, aunque diga lo mismo
    )


SUSCRIPCIONES = {
    "regalo.entregando": elegido,
    "regalo.cancelado": cancelado,
    "regalo.ganador_elegido": te_salio,
    "regalo.recordar_datos": recordar_datos,
    "regalo.entrega_vencido": vencido,
    "regalo.entrega_por_entregar": por_entregar,
    "regalo.plazo_de_entrega_cerca": plazo_cerca,
    "regalo.recordar_entrega": atrasado,
    "regalo.ultimo_plazo": ultimo_plazo,
    "regalo.entrega_enviado": enviado,
    "regalo.recordar_confirmar": recordar_confirmar,
    "regalo.entrega_en_revision": en_revision,
    "regalo.informacion_agregada": mas_informacion,
    "regalo.a_una_persona": lo_ve_una_persona,
    "regalo.entrega_cumplido": terminado,
    "regalo.mensaje_al_rifador": mensaje,
}
