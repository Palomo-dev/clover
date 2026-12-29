"""Textos legales con la misma hoja. Son borradores hasta que los revise una persona abogada: por eso el estado lo dice.

Al aprobarlos se cambia `EN_REVISION` a False y se sube la versión; quien ya aceptó una versión conserva su copia.
"""

from collections.abc import Sequence
from datetime import date, datetime

from app.documentos.datos import fecha, fecha_hora
from app.documentos.piezas import Aviso, Columna, Filas, Pasos, Tabla, Texto, plano
from app.documentos.plantilla import Documento

EN_REVISION = True
# La versión que hoy muestra Clover. Si cambia un punto, sube: hay personas que aceptaron la anterior.
VERSION = date(2026, 12, 28)

COMPRADORES_CORTO = [
    ("Solo mayores de 18", "Y con tus datos reales."),
    ("Cada boleto es a tu nombre", "No se revende ni se pasa a otra persona."),
    ("Se compra solo en Clover", "Lo que pagues por fuera no participa."),
    ("El premio se entrega", "Nunca se cambia por dinero."),
]
COMPRADORES = [
    (
        "Quiénes somos",
        "Clover S.A.S. presta una plataforma para publicar rifas, comprar boletos, seguir el sorteo y recibir el "
        "premio. Cada rifa la hace un rifador, que responde por ella. Clover verifica su identidad y el premio antes de publicarla.",
    ),
    (
        "Niveles de garantía",
        "«Verificada por Clover» quiere decir que revisamos a quien rifa y el premio, y que Clover respalda la "
        "entrega. Esas rifas no tienen todavía autorización de operador, y así lo dicen la ficha y el boleto.\n«5 garantías» "
        "quiere decir que, además, la rifa tiene número de autorización y derechos pagados.",
    ),
    (
        "Tu cuenta",
        "Necesitas ser mayor de 18 años y registrarte con tus datos reales. Tu cuenta es personal. Cuida tu código de "
        "ingreso: Clover nunca te lo pide por teléfono ni por mensaje.",
    ),
    (
        "Compra de boletos",
        "Eliges los números y tienes 10 minutos para pagar. El pago lo procesa una pasarela; Clover no ve los datos "
        "de tu tarjeta ni de tu cuenta. Puedes comprar hasta 100 boletos por compra. Algunas rifas tienen compra mínima: lo ves antes "
        "de elegir.",
    ),
    (
        "Dónde puedes comprar",
        "Cada rifa dice dónde se vende: un municipio, un departamento o todo el país. Confirmamos tu ubicación al "
        "pagar.",
    ),
    (
        "Sorteos y resultados",
        "El ganador sale del premio mayor de una lotería o de un número al azar que llega de un servicio externo. "
        "La ficha dice cuál. Publicamos el resultado con su prueba, para que cualquiera lo compruebe.",
    ),
    (
        "Premios y entregas",
        "El rifador entrega el premio en un máximo de 30 días desde que Clover verifica a quien ganó, con acta y firmas. Tienes un año desde el sorteo para "
        "reclamarlo. Los premios pagan el impuesto de ganancia ocasional. Nadie puede pedirte dinero para entregarte un premio.",
    ),
    (
        "Devoluciones",
        "Si una rifa se cancela, te devolvemos todo lo que pagaste. También si te cobramos dos veces o si el pago quedó "
        "hecho y el boleto no. Un boleto pagado no se anula por cambio de opinión, salvo que la ley lo permita.",
    ),
    (
        "Mensajes, grupos y videos",
        "Trata bien a las demás personas. Quitamos lo que ofrezca pagos por fuera, engañe, ofenda o muestre "
        "datos de otra persona. Puedes reportar cualquier contenido.",
    ),
    (
        "El Asistente",
        "Responde preguntas con ayuda de inteligencia artificial. Puede equivocarse: para comprar, reclamar o cobrar, vale lo "
        "que dicen la ficha, el reglamento y tu boleto.",
    ),
    ("Juego responsable", "Juega solo con lo que puedas gastar. Rifar es un gusto, no una forma de ganar plata."),
    (
        "Reclamos",
        "Los abres en la app o en la web y te respondemos en máximo 15 días hábiles. También puedes acudir a la "
        "Superintendencia de Industria y Comercio.",
    ),
    ("Cambios", "Si cambiamos estos términos te avisamos antes. Las rifas en que ya compraste conservan sus reglas."),
]
RIFADORES_CORTO = [
    ("Tu identidad, verificada", "Personas mayores de 18 y empresas."),
    ("Premios nuevos y con factura", "A tu nombre. Nada de dinero, bienes usados, armas, alcohol ni tabaco."),
    ("Hasta 2 rifas por mes", "Y el sorteo, a más de 30 días."),
    ("La plata llega al final", "Después de entregar el premio y de que Clover valide el acta."),
]
RIFADORES = [
    (
        "Quién puede rifar",
        "Personas mayores de 18 años y empresas con identidad verificada por Clover. La cuenta bancaria debe estar a "
        "tu nombre o al de tu empresa.",
    ),
    (
        "Qué revisamos",
        "Tu identidad, la factura, el serial y la prueba de propiedad de cada premio. Clover puede pedir más soportes, "
        "devolver la rifa para corregir o no aprobarla.",
    ),
    (
        "El premio",
        "Vale como mínimo el 30 % del total de boletos. Es nuevo, está a tu nombre y no se vende ni se entrega antes del "
        "sorteo.",
    ),
    (
        "Lo que pagas",
        "La comisión de Clover es del 8 % del total de boletos y se paga al enviar la rifa a revisión. La pasarela cobra el "
        "2,9 % de lo vendido. Si vendes menos, te devolvemos la parte de la comisión que corresponde. Si la rifa se autoriza, también "
        "pagas los derechos de explotación, del 14 %.",
    ),
    (
        "Ventas",
        "Se vende solo en Clover, con tus números y en los lugares que elegiste. Las ventas cierran el día hábil anterior al "
        "sorteo, a las 23:00. No puedes comprar en tu propia rifa.",
    ),
    (
        "Sorteo",
        "No interviene nadie: ni tú ni Clover escogen al ganador. La lista de vendidos se guarda antes y no cambia.",
    ),
    (
        "Entrega",
        "Tienes 30 días para entregar el premio desde que Clover verifica a quien ganó, con acta, fotos y firmas. Los gastos que anunciaste como incluidos van por tu "
        "cuenta.",
    ),
    (
        "Cuándo recibes la plata",
        "Después de entregar el premio y de que Clover valide el acta. Llega a tu cuenta verificada.",
    ),
    ("Respaldo de entrega", "Si no entregas, Clover responde ante quien ganó y te cobra lo que pagó, más los gastos."),
    (
        "Si incumples",
        "Pausamos las ventas, devolvemos la plata a quienes compraron y podemos cerrar tu cuenta. Si hay engaño, lo "
        "informamos a las autoridades.",
    ),
    (
        "Publicidad y videos",
        "Muestra el premio real. No prometas ganancias, no pidas pagos por fuera y no quites la línea de juego "
        "responsable.",
    ),
    (
        "Datos de quienes compran",
        "Ves su alias. El nombre y el documento de quien gana se usan solo para entregar el premio.",
    ),
    (
        "Cambios",
        "Si cambiamos estos términos te avisamos antes. Las rifas publicadas conservan las reglas con que salieron.",
    ),
]
DATOS_CORTO = [
    ("Pedimos lo necesario", "Para tu cuenta, tus boletos y la entrega del premio."),
    ("No vendemos tus datos", "Ni los usamos para otra cosa sin tu permiso."),
    ("Tú decides", "Puedes verlos, corregirlos o pedir que los borremos."),
]
DATOS = [
    ("Quién responde por tus datos", "Clover S.A.S., como responsable del tratamiento, según la Ley 1581 de 2012."),
    (
        "Qué datos usamos",
        "Nombre, documento, fecha de nacimiento, correo, celular y municipio. Para verificar tu identidad: fotos del "
        "documento y del rostro. Para vender y pagar: compras, referencias de pago y cuenta bancaria de quien rifa. Del uso de la app: "
        "ubicación aproximada, equipo y actividad.",
    ),
    (
        "Datos sensibles",
        "La foto de tu rostro es un dato sensible. Se usa para comprobar que eres tú y, si rifas, para saber si tu cara "
        "ya está en otro perfil: de ella sale un patrón cifrado, y a los 90 días borramos las fotos y el patrón. No estás en la "
        "obligación de autorizarla. Sin ella no puedes rifar ni cobrar un premio.",
    ),
    (
        "Para qué los usamos",
        "Crear tu cuenta, emitir boletos, hacer sorteos, entregar premios, prevenir fraude, cumplir la ley y, si lo "
        "autorizas, enviarte novedades.",
    ),
    (
        "Con quién los compartimos",
        "Con la pasarela de pagos, los proveedores que verifican la identidad y envían avisos, el rifador que te "
        "entrega un premio y las autoridades que los pidan por ley. Algunos proveedores guardan datos fuera de Colombia.",
    ),
    ("El registro público", "Guarda la huella de tu boleto. Tu nombre y tu documento no salen ahí."),
    (
        "Tus derechos",
        "Conocer, actualizar, corregir y borrar tus datos, pedir prueba de tu autorización y retirarla. Lo haces en «Cuenta», "
        "en «Tus datos». Respondemos consultas en 10 días hábiles y reclamos en 15.",
    ),
    ("Cuánto los guardamos", "Mientras tengas cuenta y el tiempo que exige la ley para compras, premios y pagos."),
    (
        "Cómo los cuidamos",
        "Van cifrados. Solo los ve quien los necesita para su trabajo, y cada consulta queda registrada.",
    ),
    ("Menores de edad", "Clover es solo para mayores de 18 años. Si vemos una cuenta de alguien menor, la cerramos."),
]


# clave: (título, lo importante en corto, texto completo). De aquí sale también la tabla `textos_legales`.
TEXTOS: dict[str, tuple[str, list[tuple[str, str]], list[tuple[str, str]]]] = {
    "terminos": ("Términos y condiciones", COMPRADORES_CORTO, COMPRADORES),
    "terminos-rifadores": ("Términos para rifadores", RIFADORES_CORTO, RIFADORES),
    "politica-datos": ("Política de tratamiento de datos", DATOS_CORTO, DATOS),
}


def _legal(
    titulo: str,
    codigo: str,
    para: str,
    version: date,
    corto: Sequence[tuple[str, str]],
    puntos: Sequence[tuple[str, str]],
) -> bytes:
    doc = Documento(
        titulo,
        codigo,
        subtitulo=para,
        emitido=f"Versión del {fecha(version)}",
        estado="En revisión legal" if EN_REVISION else None,
    )
    doc.seccion("Lo importante, en corto")
    doc.poner(Pasos([(t, d, True) for t, d in corto]), aire=20)
    doc.seccion("Texto completo")
    doc.clausulas(puntos)
    return doc.bytes()


def terminos_compradores(version: date) -> bytes:
    return _legal(
        "Términos y condiciones",
        "TC-01",
        "Para quienes compran boletos en Clover",
        version,
        COMPRADORES_CORTO,
        COMPRADORES,
    )


def terminos_rifadores(version: date) -> bytes:
    return _legal(
        "Términos para rifadores", "TR-01", "Para quienes publican rifas en Clover", version, RIFADORES_CORTO, RIFADORES
    )


def politica_datos(version: date) -> bytes:
    return _legal(
        "Política de tratamiento de datos", "PD-01", "Cómo cuidamos tus datos personales", version, DATOS_CORTO, DATOS
    )


def constancia(
    *, codigo: str, nombre: str, documento: str, cuando: datetime, aceptadas: Sequence[tuple[str, str, datetime, bool]]
) -> bytes:
    """Lo que una persona aceptó, con versión y fecha: es la prueba de la autorización que pide la ley."""
    doc = Documento("Tus autorizaciones", codigo, subtitulo="Lo que aceptaste en Clover", emitido=fecha_hora(cuando))
    doc.poner(Filas([("Nombre", plano(nombre)), ("Documento", documento)], 9.4), aire=18)
    doc.poner(
        Tabla(
            [
                Columna("Documento o permiso", 2.6, fuerte=True),
                Columna("Versión", 1),
                Columna("Fecha y hora", 1.5),
                Columna("Estado", 0.9),
            ],
            [[n, v, fecha_hora(t, True), "Aceptado" if si else "Retirado"] for n, v, t, si in aceptadas],
        ),
        aire=18,
    )
    doc.poner(Aviso("Puedes retirar un permiso cuando quieras en «Cuenta», en «Tus datos».", "Tú decides"), aire=14)
    doc.poner(Texto("Clover guarda esta constancia mientras tengas cuenta.", 8.6))
    return doc.bytes()
