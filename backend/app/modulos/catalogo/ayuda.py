"""Preguntas frecuentes de cada app. Los números salen de los parámetros: si cambia una regla, cambia la respuesta.

    preguntas(db, app) -> list[{titulo, preguntas: [{clave, pregunta, respuesta}]}]

De las garantías solo se dice lo que vale para todas las rifas: las de cada una están en su ficha.
"""

from typing import Any

from sqlalchemy.orm import Session

from app.core.dinero import formato_pb
from app.modulos.catalogo import niveles
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.catalogo.servicio import parametro, parametros
from app.modulos.pagos.pasarela import medios_que_se_cobran

_MEDIO = {
    "pse": "PSE",
    "tarjeta": "tarjeta",
    "nequi": "Nequi",
    "daviplata": "Daviplata",
    "bre_b": "llave Bre-B",
    "bancolombia": "Bancolombia",
}


def _lista(cosas: list[str]) -> str:
    return cosas[0] if len(cosas) == 1 else f"{', '.join(cosas[:-1])} o {cosas[-1]}"


def _n(n: int, uno: str, varios: str) -> str:
    return f"{n} {uno if n == 1 else varios}"


def _seccion(titulo: str, *filas: tuple[str, str, str] | None) -> dict[str, Any]:
    return {
        "titulo": titulo,
        "preguntas": [{"clave": c, "pregunta": p, "respuesta": r} for c, p, r in (f for f in filas if f)],
    }


def _no_vendido(regla: str) -> str:
    if regla == "sortear_de_nuevo":
        return "Se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería."
    return "El equipo de Clover lo revisa y le avisa a todas las personas que compraron qué sigue."


def _entrega(db: Session) -> tuple[int, int]:
    return int(parametro(db, "plazo_entrega_dias")), int(parametro(db, "plazo_entrega_vivienda_dias"))


def _compradores(db: Session) -> list[dict[str, Any]]:
    p = parametros(db)
    edad = p.edad_minima
    medios = _lista([_MEDIO.get(m, m) for m in medios_que_se_cobran(p.medios_pago)])
    entrega, vivienda = _entrega(db)
    fotos = int(parametro(db, "documento_imagen_retencion_minutos"))
    return [
        _seccion(
            "Comprar",
            (
                "comprar",
                "¿Cómo compro un boleto?",
                f"Eliges la rifa y tus números, y pagas en Clover con {medios}. Apartamos tus números "
                f"{p.reserva_minutos} minutos mientras pagas. Apenas se aprueba el pago, el boleto queda a tu nombre "
                "en Mis boletos.",
            ),
            (
                "cedula",
                "¿Por qué me piden la cédula?",
                f"Para comprar hay que tener {edad} años o más, y cada boleto va a nombre de una persona. Así sabemos "
                f"a quién entregarle el premio. Las fotos que tomas al registrarte se borran cuando confirmas tus "
                f"datos o, a más tardar, en {fotos} minutos.",
            ),
            (
                "cuantos",
                "¿Cuántos boletos puedo comprar?",
                f"Hasta {p.max_numeros_por_compra} en cada compra. Algunas rifas piden un mínimo: lo ves en su ficha.",
            ),
            (
                "hasta_cuando",
                "¿Hasta cuándo puedo comprar?",
                f"Hasta las {p.cierre_ventas_hora} del día hábil anterior al sorteo.",
            )
            if p.cierre_ventas_regla == "dia_habil_anterior"
            else None,
            (
                "pago_fallido",
                "¿Qué pasa si mi pago falla?",
                "No se hace la compra y puedes intentar de nuevo. Si ves un cobro en tu cuenta, abre un reclamo y lo "
                "revisamos.",
            ),
            (
                "pasar_boleto",
                "¿Puedo pasarle mi boleto a otra persona?",
                "No. Cada boleto es de quien lo compró: no se revende ni se cambia de nombre.",
            ),
        ),
        _seccion(
            "El sorteo",
            (
                "ganador",
                "¿Cómo se elige al ganador?",
                "La ficha de cada rifa dice con qué sorteo se elige. En la página del sorteo ves el resultado y cómo "
                "se calculó el número ganador.",
            ),
            (
                "probabilidad",
                "¿Hay números con más posibilidades?",
                "No. Todos los números tienen la misma probabilidad.",
            ),
            ("no_vendido", "¿Y si sale un número que nadie compró?", _no_vendido(p.regla_ganador_no_vendido)),
        ),
        _seccion(
            "El premio",
            (
                "reclamar",
                "¿Cuánto tiempo tengo para reclamar?",
                f"{_n(int(parametro(db, 'plazo_reclamo_premio_meses')), 'mes', 'meses')} desde el día del sorteo. Lo "
                "reclamas desde tu boleto.",
            ),
            (
                "entrega",
                "¿Cuándo me lo entregan?",
                f"A más tardar {entrega} días después de que lo reclames. Si es una vivienda, {vivienda} días, por "
                "los trámites.",
            ),
            (
                "no_entregan",
                "¿Y si no me lo entregan?",
                "Abre un reclamo desde tu cuenta y lo revisa una persona de Clover. Quien rifa no recibe su plata "
                "mientras no recibas tu premio.",
            ),
        ),
        _seccion(
            "Confianza",
            (
                "garantias",
                "¿Qué garantías tiene una rifa?",
                "Las garantías son de cada rifa y están en su ficha, con su comprobante. En todas, el equipo de Clover "
                "revisa al rifador y el premio antes de publicarla. No todas tienen autorización de operador, póliza y "
                "derechos pagados: la ficha dice cuáles tiene y cuáles no.",
            ),
            (
                "verificar",
                "¿Cómo sé que un boleto es de verdad?",
                "Escanea su código QR o escribe su código en Verificar un boleto.",
            ),
            (
                "limites",
                "¿Cómo controlo lo que gasto?",
                "En Tu control puedes ponerte un límite, tomar una pausa o cerrarte la compra por más tiempo.",
            ),
        ),
    ]


def _rifadores(db: Session) -> list[dict[str, Any]]:
    nivel = niveles.nivel_defecto(db)
    p = niveles.params_de_nivel(parametros(db), nivel)
    verificada = nivel == NivelGarantias.VERIFICADA
    entrega, vivienda = _entrega(db)
    comision, pasarela = formato_pb(p.comision_plataforma_pb), formato_pb(p.pasarela_pb)
    if verificada:
        cobro = (
            f"La comisión de Clover es el {comision} de lo que vendas y la pasarela de pagos cobra el {pasarela}. No "
            "pagas nada por adelantado: se descuenta cuando te pagamos."
        )
    else:
        cobro = (
            f"Antes de publicar pagas la comisión de Clover ({comision}) y los derechos "
            f"({formato_pb(p.derechos_explotacion_pb)}) sobre el valor de todos los boletos. Al cerrar se ajustan a lo "
            f"que vendiste y te devolvemos la diferencia. La pasarela de pagos cobra el {pasarela} de lo vendido."
        )
    desembolso = _n(int(parametro(db, "desembolso_plazo_dias_habiles")), "día hábil", "días hábiles")
    minimo, maximo = int(parametro(db, "combo_minimo_premios")), int(parametro(db, "combo_maximo_premios"))
    return [
        _seccion(
            "Crear tu rifa",
            (
                "requisitos",
                "¿Qué necesito para rifar?",
                f"Tener {p.edad_minima} años o más, verificar tu identidad y registrar una cuenta bancaria a tu "
                "nombre. Si rifas como empresa, también el certificado de Cámara de Comercio.",
            ),
            (
                "premio",
                "¿Qué puedo rifar?",
                "Un premio nuevo, con factura a tu nombre. Si es una vivienda, con sus papeles al día. Nunca plata ni "
                "cosas usadas.",
            ),
            (
                "valor",
                "¿Cuánto debe valer el premio?",
                f"Al menos el {formato_pb(p.premio_minimo_pb)} de lo que suman todos los boletos.",
            ),
            (
                "varios_premios",
                "¿Puedo rifar varios premios?",
                f"Sí, de {minimo} a {maximo} en la misma rifa. Una sola persona los gana todos.",
            ),
            (
                "fecha",
                "¿Cuándo puede ser el sorteo?",
                f"A más de {p.dias_minimos_sorteo} días de hoy.",
            ),
            (
                "cuantas",
                "¿Cuántas rifas puedo hacer?",
                f"Hasta {_n(p.max_rifas_mes, 'rifa', 'rifas')} al mes.",
            ),
        ),
        _seccion(
            "Tu plata",
            ("cobro", "¿Cuánto cobra Clover?", cobro),
            (
                "pago",
                "¿Cuándo me pagan?",
                "Cuando quien ganó recibe el premio y Clover valida el acta de entrega. Desde ahí, hasta "
                f"{desembolso}.",
            ),
        ),
        _seccion(
            "Sorteo y entrega",
            (
                "sin_vender_todo",
                "¿Qué pasa si no vendo todos los boletos?",
                "El sorteo se hace igual, el día que anunciaste.",
            ),
            ("no_vendido", "¿Y si sale un número sin vender?", _no_vendido(p.regla_ganador_no_vendido)),
            (
                "entrega",
                "¿Cuánto tiempo tengo para entregar?",
                f"Hasta {entrega} días desde que quien ganó lo reclama. Si es una vivienda, {vivienda} días.",
            ),
        ),
        _seccion(
            "Tu cuenta",
            (
                "verificacion",
                "¿Cuánto tarda la verificación?",
                f"Hasta {_n(int(parametro(db, 'verificacion_dias_habiles')), 'día hábil', 'días hábiles')}. Te "
                "avisamos apenas esté.",
            ),
            (
                "certificado",
                "¿Cómo renuevo el certificado de mi empresa?",
                "En Historial, Documentos, abre el certificado y sube el nuevo. Mientras lo revisamos sigue vigente el "
                "anterior.",
            ),
        ),
    ]


def preguntas(db: Session, app: str) -> list[dict[str, Any]]:
    return _rifadores(db) if app == "rifadores" else _compradores(db)
