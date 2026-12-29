"""Los avisos de «Tu control»: límites, pausa y autoexclusión (`juego.*`, los publica `juego_responsable`).

Llegan siempre, a la app y al correo, porque los pidió la persona para cuidarse. Nunca llevan rifas ni promociones. El
que dice que el límite se renovó va solo a la app: por correo sería una invitación a comprar.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.dinero import formato_pesos
from app.modulos.avisos import servicio
from app.modulos.avisos.enlaces import enlace
from app.modulos.avisos.envios import Correo

Datos = dict[str, Any]


def _uno(db: Session, d: Datos, titulo: str, detalle: str, clave: str, **k: Any) -> None:
    servicio.avisar(
        db,
        uuid.UUID(d["usuario_id"]),
        k.pop("tipo", "control"),
        titulo,
        detalle,
        clave=clave,
        enlace=enlace(k.pop("pantalla", "control")),
        **k,
    )


def _nombre(periodo: str) -> tuple[str, str]:
    """(«esta semana», «semana»)"""
    from app.modulos.juego_responsable import comun

    return comun.ESTE_PERIODO[periodo], comun.NOMBRE_PERIODO[periodo]  # type: ignore[index]


def _dia(texto: str) -> str:
    return f"{datetime.fromisoformat(texto).astimezone(reloj.ZONA_NEGOCIO):%d/%m/%Y}"


def cerca_del_limite(db: Session, d: Datos) -> None:
    from app.modulos.juego_responsable import comun

    este, nombre = _nombre(d["periodo"])
    limite, lleva = d["limite"], d["lleva"]
    queda = formato_pesos(max(0, limite - lleva), d["moneda"])
    renueva = comun.cuando_se_renueva(d["periodo"], datetime.fromisoformat(d["renueva"]))
    parte = min(100, lleva * 100 // limite)
    _uno(
        db,
        d,
        f"Llevas el {parte} % de tu límite" if parte < 100 else "Llegaste a tu límite",
        f"{este.capitalize()} te quedan {queda}. Se renueva {renueva}.",
        f"control_cerca:{d['periodo']}:{d['inicio']}:{limite}",
        correo=Correo(
            texto=f"Tú pusiste el tope en {formato_pesos(limite, d['moneda'])} por {nombre} y llevas "
            f"{formato_pesos(lleva, d['moneda'])}. Te quedan {queda}. Se renueva {renueva}.\n\n"
            "Si lo necesitas, también puedes tomar una pausa."
        ),
    )


def confirmar_cambio(db: Session, d: Datos) -> None:
    _, nombre = _nombre(d["periodo"])
    antes, hasta = formato_pesos(d["antes"], d["moneda"]), _dia(d["hasta"])
    if d["valor"] is None:
        titulo = "¿Todavía quieres quitar tu límite?"
        pedido = f"Pediste quitar tu límite de {antes} por {nombre}."
    else:
        titulo = "¿Todavía quieres subir tu límite?"
        pedido = f"Pediste pasar de {antes} a {formato_pesos(d['valor'], d['moneda'])} por {nombre}."
    _uno(
        db,
        d,
        titulo,
        f"Tienes hasta el {hasta} para confirmarlo.",
        f"control_cambio:{d['cambio_id']}",
        correo=Correo(
            texto=f"{pedido} Si no respondes antes del {hasta}, queda como está.\n\nSi no lo pediste tú, escríbenos."
        ),
    )


def limite_renovado(db: Session, d: Datos) -> None:
    _, nombre = _nombre(d["periodo"])
    otro = "otra semana" if d["periodo"] == "semana" else f"otro {nombre}"
    _uno(
        db,
        d,
        "Tu límite se renovó",
        f"Empieza {otro} con {formato_pesos(d['limite'], d['moneda'])}.",
        f"control_renovado:{d['periodo']}:{d['inicio']}",
        tipo="control_app",
    )


def en_pausa(db: Session, d: Datos) -> None:
    from app.modulos.juego_responsable import comun
    from app.modulos.juego_responsable.modelos import Pausa

    p = db.get(Pausa, uuid.UUID(d["pausa_id"]))
    assert p is not None
    cuando = comun.dia_y_hora(p.fin)
    _uno(
        db,
        d,
        "Tu pausa ya empezó" if not d["alargada"] else "Alargaste tu pausa",
        f"No puedes comprar hasta el {cuando}.",
        f"control_pausa:{p.id}:{p.fin.isoformat()}",
        correo=Correo(
            asunto=f"Estás en pausa hasta el {cuando}",
            texto=f"No puedes comprar hasta el {cuando}. Termina sola y no se puede acortar.\n\n"
            "Tus boletos siguen en juego y tus premios se reclaman igual.",
        ),
    )


def pausa_terminada(db: Session, d: Datos) -> None:
    _uno(
        db,
        d,
        "Tu pausa terminó",
        "Si quieres, ponte un límite antes de volver.",
        f"control_pausa_fin:{d['pausa_id']}",
    )


def _autoexclusion(db: Session, codigo: str) -> Any:
    from app.modulos.juego_responsable.modelos import Autoexclusion

    return db.scalar(select(Autoexclusion).where(Autoexclusion.codigo == codigo))


def autoexclusion(db: Session, d: Datos) -> None:
    from app.modulos.juego_responsable import comun

    ex = _autoexclusion(db, d["codigo"])
    hasta = f"Hasta el {comun.dia_largo(ex.fin)}" if ex.fin else "Desde hoy, y sin fecha de fin,"
    _uno(
        db,
        d,
        "Tu autoexclusión quedó activa" if not d["alargada"] else "Alargaste tu autoexclusión",
        f"{hasta} no puedes comprar en Clover.",
        f"control_autoexclusion:{ex.codigo}:{ex.minimo_hasta.isoformat()}",
        correo=Correo(
            texto=f"{hasta} no puedes comprar en Clover. Nadie la puede acortar, tampoco nosotros.\n\n"
            f"Tu constancia es la {ex.codigo}. La descargas en Tu control.\n\n"
            "Tus boletos siguen en juego. Si ganas, te avisamos y el premio es tuyo.\n\n"
            f"{comun.texto_linea(comun.parametro(db, 'juego_linea_ayuda', ex.pais))}"
        ),
    )


def plazo_cumplido(db: Session, d: Datos) -> None:
    from app.modulos.juego_responsable import comun

    plazo = comun.NOMBRE_PLAZO[_autoexclusion(db, d["codigo"]).plazo]
    _uno(
        db,
        d,
        f"Se {'cumplió' if plazo == '1 año' else 'cumplieron los'} {plazo}",
        "Tu autoexclusión sigue activa hasta que tú decidas.",
        f"control_cumplida:{d['codigo']}",
        correo=Correo(
            texto="Tu autoexclusión sigue activa hasta que tú decidas. No tienes que hacer nada para dejarla.\n\n"
            "Si algún día quieres volver, lo pides en Tu control y esperas unos días."
        ),
    )


def confirmar_regreso(db: Session, d: Datos) -> None:
    ex = _autoexclusion(db, d["codigo"])
    _uno(
        db,
        d,
        "¿Todavía quieres volver?",
        f"Tienes hasta el {_dia(ex.regreso_hasta.isoformat())}. Si no respondes, tu autoexclusión sigue.",
        f"control_regreso:{ex.codigo}:{ex.regreso_pedido_en.isoformat()}",
    )


def cedula_repetida(db: Session, d: Datos) -> None:
    _uno(
        db,
        d,
        "Alguien usó tu cédula para registrarse",
        "No abrimos la cuenta: ya tienes una y su autoexclusión está activa.",
        f"control_cedula:{d['intento_id']}",
        correo=Correo(
            texto="No abrimos la cuenta: ya tienes una y su autoexclusión está activa.\n\n"
            "Si no fuiste tú, escríbenos. A quien intentó el registro no le contamos nada."
        ),
    )


SUSCRIPCIONES = {
    "juego.cerca_del_limite": cerca_del_limite,
    "juego.confirmar_cambio": confirmar_cambio,
    "juego.limite_renovado": limite_renovado,
    "juego.pausa": en_pausa,
    "juego.pausa_terminada": pausa_terminada,
    "juego.autoexclusion": autoexclusion,
    "juego.plazo_cumplido": plazo_cumplido,
    "juego.confirmar_regreso": confirmar_regreso,
    "juego.cedula_repetida": cedula_repetida,
}
