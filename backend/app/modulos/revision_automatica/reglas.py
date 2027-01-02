"""Las condiciones de cada área. Solo leen: devuelven la lista de condiciones, cada una con su color y su razón escrita
para una persona. Con una sola en rojo, el caso se detiene; con una en amarillo, lo ve una persona.

Las razones nunca llevan números de documento, de cuenta ni seriales, ni el nombre de otra persona.
"""

import difflib
import re
import uuid
from collections.abc import Iterable
from datetime import date, datetime
from typing import Any

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session, aliased

from app.core import proveedores, reloj
from app.core.analisis import CLARO_PB, AnalisisDocumento, AnalisisFoto, AnalisisVideo
from app.core.dinero import en_su_moneda, formato_pb, formato_pesos
from app.modulos.archivos.modelos import Archivo
from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.revision_automatica.modelos import Color
from app.modulos.rifadores import cifras
from app.modulos.rifadores.lecturas import lee_de_verdad
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, ResultadoProveedor, TipoPersona
from app.modulos.rifadores.proveedor import RespuestaProveedor
from app.modulos.rifas import facturas, lugares, premios, reglas
from app.modulos.rifas import servicio as rifas
from app.modulos.rifas.modelos import EstadoRifa, EvidenciaRifa, PremioRifa, Rifa, TipoEvidencia, TipoLugar
from app.modulos.social_contenido import comun as textos

Condicion = dict[str, Any]
FUERA_DE_JUEGO = (EstadoRifa.BORRADOR, EstadoRifa.CANCELADA, EstadoRifa.RECHAZADA)
# Palabras que no van en el nombre ni la descripción de un premio.
PROHIBIDAS = ("casino", "apuesta", "apuestas", "criptomoneda", "bitcoin", "arma", "armas", "licor", "cigarrillos")


def condicion(
    clave: str,
    titulo: str,
    cumple: bool,
    detalle: str,
    si_no: Color = Color.AMARILLO,
    valor_pb: int | None = None,
    minimo_pb: int | None = None,
) -> Condicion:
    return {
        "clave": clave,
        "titulo": titulo,
        "color": str(Color.VERDE if cumple else si_no),
        "detalle": detalle,
        "valor_pb": valor_pb,
        "minimo_pb": minimo_pb,
    }


SIN_MEDIR = "Clover no lo mide solo: lo mira una persona."
FALTA_ABRIR = "Clover no puede saber si un papel es falso: ábrelos y confirma que no están alterados."
# Lo que en los papeles siempre mira una persona, aunque todo lo demás esté bien.
SOLO_MIRAR = frozenset({"legible", "autentico"})


def con_minimo(
    clave: str, titulo: str, valor: int | None, minimo: int, si_no: Color = Color.AMARILLO, visto: str | None = None
) -> Condicion:
    """`visto`: lo que se encontró, en palabras."""
    if valor is None:
        return condicion(clave, titulo, False, SIN_MEDIR, Color.AMARILLO, None, minimo)
    cumple = valor >= minimo
    detalle = visto if visto and not cumple else f"{formato_pb(valor)}; el mínimo es {formato_pb(minimo)}."
    return condicion(clave, titulo, cumple, detalle, si_no, valor, minimo)


def _sano(valor: int | None, minimo: int, visto: str | None) -> Condicion:
    """Lo que se ve claro se frena; una duda la mira una persona."""
    si_no = Color.ROJO if valor is not None and valor <= CLARO_PB else Color.AMARILLO
    return con_minimo("violencia", "Sin violencia, sexo ni odio", valor, minimo, si_no, visto)


def siempre_persona(clave: str, titulo: str, detalle: str) -> Condicion:
    return condicion(clave, titulo, False, detalle)


def color_de(condiciones: Iterable[Condicion]) -> Color:
    colores = {c["color"] for c in condiciones}
    return Color.ROJO if Color.ROJO in colores else Color.AMARILLO if Color.AMARILLO in colores else Color.VERDE


# ---- Identidad -------------------------------------------------------------------------------------------------


def _nacimiento(valor: Any) -> date | None:
    if isinstance(valor, date):
        return valor
    try:
        return datetime.strptime(str(valor or "")[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _edad(nacio: date) -> int:
    hoy = reloj.hoy_bogota()
    return hoy.year - nacio.year - ((hoy.month, hoy.day) < (nacio.month, nacio.day))


def marca_parecida(nombre: str, marcas: Iterable[str]) -> str | None:
    """La marca conocida a la que se parece el nombre, si hay alguna: «Yamaha», «Samsumg Store»."""
    palabras = [premios.normalizar(p) for p in re.split(r"[\s,.&-]+", nombre) if p]
    for marca in marcas:
        m = premios.normalizar(marca)
        for p in palabras:
            if p == m or (len(p) >= 5 and difflib.SequenceMatcher(None, p, m).ratio() >= 0.85):
                return marca
    return None


def _sugerencia(respuesta: RespuestaProveedor) -> str:
    from app.modulos.rifadores.servicio import MOTIVOS_RECHAZO

    motivo = MOTIVOS_RECHAZO.get(respuesta.motivo_codigo or "")
    dijo = f"El proveedor la rechazó: «{motivo.texto}»" if motivo else "El proveedor la rechazó."
    return f"{dijo} Decide una persona."


def _otro_perfil(perfil: PerfilRifador) -> Any:
    return (
        select(PerfilRifador.tipo_persona)
        .where(PerfilRifador.documento_numero == perfil.documento_numero, PerfilRifador.usuario_id != perfil.usuario_id)
        .distinct()
    )


def cuenta_repetida(db: Session, rifador_id: uuid.UUID) -> bool:
    """La cuenta activa de este rifador es la misma de otro perfil (se compara la huella, no el número)."""
    otra = aliased(CuentaBancaria)
    return bool(
        db.scalar(
            select(
                exists()
                .where(
                    CuentaBancaria.rifador_id == rifador_id,
                    CuentaBancaria.activa.is_(True),
                    CuentaBancaria.huella_numero.is_not(None),
                )
                .where(
                    otra.huella_numero == CuentaBancaria.huella_numero,
                    otra.rifador_id != rifador_id,
                    otra.activa.is_(True),
                )
            )
        )
    )


def _cuenta_unica(db: Session, rifador_id: uuid.UUID) -> Condicion:
    repetida = cuenta_repetida(db, rifador_id)
    detalle = "Otro perfil ya tiene esta cuenta bancaria." if repetida else "Ningún otro perfil usa su cuenta."
    return condicion("cuenta_unica", "La cuenta bancaria no es de otro perfil", not repetida, detalle, Color.ROJO)


def identidad(
    db: Session, perfil: PerfilRifador, respuesta: RespuestaProveedor, biometria: bool, minimos: dict[str, Any]
) -> list[Condicion]:
    datos = respuesta.datos or {}
    salida = []
    if biometria:
        salida += [
            con_minimo(
                "rostro",
                "La cara es la del documento",
                datos.get("rostro_pb"),
                minimos["rev_identidad_rostro_pb"],
            ),
            con_minimo("vida", "Prueba de vida", datos.get("vida_pb"), minimos["rev_identidad_vida_pb"]),
        ]
    else:
        salida.append(
            siempre_persona(
                "rostro", "La cara es la del documento", "No autorizó comparar su cara: se hace por videollamada."
            )
        )
    salida.append(
        con_minimo(
            "documento", "El documento es auténtico", datos.get("documento_pb"), minimos["rev_identidad_documento_pb"]
        )
    )
    if respuesta.resultado != ResultadoProveedor.APROBADA:
        frenado = respuesta.resultado == ResultadoProveedor.RECHAZADA
        salida.append(
            condicion(
                "proveedor",
                "El proveedor de identidad la dio por buena",
                False,
                _sugerencia(respuesta) if frenado else "El proveedor pidió que la vean.",
                Color.ROJO if frenado else Color.AMARILLO,
            )
        )
    minima = int(minimos["rev_identidad_edad_minima"])
    jugador = db.get(DatosJugador, perfil.usuario_id)
    # Lo que leyó el proveedor y lo que ya se sabía: manda la fecha más reciente, que es la de menos edad.
    fechas = [_nacimiento(datos.get("fecha_nacimiento")), jugador.fecha_nacimiento if jugador else None]
    nacio = max((f for f in fechas if f is not None), default=None)
    if nacio is None:
        salida.append(siempre_persona("edad", f"Tiene {minima} años o más", "No se leyó la fecha de nacimiento."))
    else:
        mayor = _edad(nacio) >= minima
        detalle = f"Tiene {minima} años o más." if mayor else f"Tiene menos de {minima} años."
        salida.append(condicion("edad", f"Tiene {minima} años o más", mayor, detalle, Color.ROJO))
    otros = set(db.scalars(_otro_perfil(perfil)))
    # Una misma persona sí puede representar a dos empresas: eso lo mira alguien, no se frena.
    empresas = perfil.tipo_persona == TipoPersona.JURIDICA or otros == {TipoPersona.JURIDICA}
    salida.append(
        condicion(
            "perfil_unico",
            "Un solo perfil por persona",
            not otros,
            "No hay otro perfil con su documento."
            if not otros
            else (
                "El mismo documento representa a otra empresa." if empresas else "Ya hay otro perfil con su documento."
            ),
            Color.AMARILLO if empresas else Color.ROJO,
        )
    )
    if datos.get("rostro_repetido"):
        salida.append(
            condicion("rostro_unico", "La cara no es de otro perfil", False, str(datos["rostro_repetido"]), Color.ROJO)
        )
    salida.append(_cuenta_unica(db, perfil.usuario_id))
    if (
        perfil.tipo_persona == TipoPersona.JURIDICA
        and cifras.realizadas(db, perfil) == 0
        and minimos["rev_identidad_empresas_persona"]
    ):
        salida.append(
            siempre_persona(
                "empresa_nueva", "Empresa que ya rifó en Clover", "Es una empresa que rifa por primera vez."
            )
        )
    marca = marca_parecida(perfil.nombre_titular, minimos["rev_marcas_conocidas"])
    if marca:
        salida.append(
            siempre_persona(
                "nombre_de_marca", "No usa el nombre de una marca", f"Su nombre se parece a la marca {marca}."
            )
        )
    return salida


# ---- Papeles de un premio --------------------------------------------------------------------------------------

# Lo que nunca se acepta frena el caso: serial de otra rifa y vivienda con hipoteca o embargo.
_FRENAN = {"serial_unico", "tradicion_limpia"}
_DETALLE_PAPELES = {
    "factura": "La factura no está o está a nombre de otra persona.",
    "factura_valor": "La factura dice otro valor.",
    "factura_serial": "El serial no es el de la factura.",
    "tradicion_titular": "El inmueble está a nombre de otra persona.",
    "serial": "No está el serial o el número de chasis.",
    "serial_unico": "Ese serial ya está en otra rifa.",
    "tradicion_limpia": "El inmueble tiene una limitación.",
}


def archivos_repetidos(db: Session, rifa: Rifa) -> dict[uuid.UUID, tuple[str, bool]]:
    """Por evidencia: el código de otra rifa que ya usó el mismo archivo y si esa rifa es de otro rifador."""
    ev, archivo = aliased(EvidenciaRifa), aliased(Archivo)
    filas = db.execute(
        select(EvidenciaRifa.id, Rifa.codigo, Rifa.rifador_id)
        .join(Archivo, Archivo.referencia == EvidenciaRifa.archivo_ref)
        .join(archivo, archivo.sha256 == Archivo.sha256)
        .join(ev, ev.archivo_ref == archivo.referencia)
        .join(Rifa, Rifa.id == ev.rifa_id)
        .where(EvidenciaRifa.rifa_id == rifa.id, ev.rifa_id != rifa.id, Rifa.estado.not_in(FUERA_DE_JUEGO))
        .order_by(Rifa.codigo)
    ).all()
    salida: dict[uuid.UUID, tuple[str, bool]] = {}
    for evidencia_id, codigo, rifador_id in filas:
        ajena = rifador_id != rifa.rifador_id
        if evidencia_id not in salida or (ajena and not salida[evidencia_id][1]):
            salida[evidencia_id] = (codigo, ajena)
    return salida


def _se_lee(ctx: premios.Contexto, premio: PremioRifa, titulo: str) -> Condicion:
    """Sin una nota de qué tan nítidos están: si Clover ya sacó los datos de la factura, es que se lee."""
    factura = ctx.papel(premio, TipoEvidencia.FACTURA)
    if factura is not None and facturas.estados(factura).get("comprador", {}).get("estado") == "coincide":
        return condicion("legible", "La factura se lee", True, "Clover leyó sus datos.")
    return siempre_persona("legible", titulo, "Clover no alcanzó a leerlos: ábrelos y mira que estén claros.")


def papeles(
    ctx: premios.Contexto,
    premio: PremioRifa,
    repetidos: dict[uuid.UUID, tuple[str, bool]],
    leidos: dict[uuid.UUID, AnalisisDocumento] | None,
    minimos: dict[str, Any],
) -> list[Condicion]:
    """`leidos`: lo que dijo el análisis de cada papel; None si no respondió."""
    salida = []
    for fila in premios.chequear(ctx, premio):
        clave = fila["clave"]
        # Lo que nadie ha leído no cumple solo: lo mira una persona.
        por_confirmar = fila["por_confirmar"] and lee_de_verdad()
        cumple = fila["cumple"] and not por_confirmar
        # El dato de la regla puede traer un nombre o un serial: aquí va escrito sin ellos.
        neutro = clave in ("fotos", "avaluo_vigente", "tradicion_vigente", "paz_y_salvo")
        detalle = "Cumple." if cumple else _DETALLE_PAPELES.get(clave, "No cumple.")
        if neutro:
            detalle = f"{fila['dato']}."
        if por_confirmar:
            detalle = "No se alcanzó a leer: míralo en la factura."
        si_no = Color.ROJO if clave in _FRENAN else Color.AMARILLO
        salida.append(condicion(clave, fila["regla"], cumple, detalle, si_no))
    serial = ctx.papel(premio, TipoEvidencia.SERIAL)
    if serial is not None and not premios.serial_de(serial):
        salida.append(condicion("serial_legible", "El serial se lee", False, "El serial no se puede comparar."))
    suyas = [e for e in ctx.evidencias if e.premio_id == premio.id]
    usados = [(e, *repetidos[e.id]) for e in suyas if e.id in repetidos]
    if usados:
        ajeno = next((u for u in usados if u[2]), None)
        ev, codigo, _ = ajeno or usados[0]
        que = "foto" if ev.tipo == TipoEvidencia.FOTO else "un papel"
        detalle = f"Usa {'la misma ' + que if que == 'foto' else que} de {codigo}" + (
            ", de otro rifador." if ajeno else ", del mismo rifador."
        )
        salida.append(
            condicion(
                "archivos_propios",
                "Fotos y papeles que no están en otra rifa",
                False,
                detalle,
                Color.ROJO if ajeno else Color.AMARILLO,
            )
        )
    else:
        salida.append(
            condicion("archivos_propios", "Fotos y papeles que no están en otra rifa", True, "No están en otra rifa.")
        )
    if leidos is not None:
        docs = [(e, leidos[e.id]) for e in suyas if e.id in leidos]
        for clave, titulo, campo in (
            ("legible", "Los papeles se leen", "legible_pb"),
            ("autentico", "Los papeles parecen auténticos", "autentico_pb"),
        ):
            if not docs:
                continue
            notas = [getattr(a, campo) for _, a in docs]
            if None not in notas:
                salida.append(con_minimo(clave, titulo, min(notas), minimos[f"rev_papeles_{clave}_pb"]))
            elif clave == "legible":
                salida.append(_se_lee(ctx, premio, titulo))
            else:
                bien = all(c["color"] == Color.VERDE for c in salida)
                falta = "falta que una persona los abra y confirme que no están alterados."
                salida.append(siempre_persona(clave, titulo, f"Los datos coinciden; {falta}" if bien else FALTA_ABRIR))
    return salida


# ---- Rifas -----------------------------------------------------------------------------------------------------


def entregas_atrasadas(db: Session, rifador_id: uuid.UUID) -> int:
    from app.modulos.dinero_entrega.modelos import Entrega, EstadoEntrega

    finales = (EstadoEntrega.CERRADA, EstadoEntrega.ANULADA, EstadoEntrega.PRESCRITA)
    return (
        db.scalar(
            select(func.count())
            .select_from(Entrega)
            .where(
                Entrega.rifador_id == rifador_id,
                Entrega.vencida_en.is_not(None),
                Entrega.pausada_en.is_(None),
                Entrega.estado.not_in(finales),
            )
        )
        or 0
    )


def _textos(rifa: Rifa, lista: list[PremioRifa]) -> Condicion:
    todo = " · ".join(t for t in [rifa.nombre_premio, rifa.descripcion, *(p.descripcion for p in lista)] if t)
    nombres = " · ".join(p.nombre for p in lista if p.nombre)
    contacto = textos.tipo_contacto(f"{todo} · {nombres}")
    palabras = set(re.findall(r"\w+", textos.sin_tildes(f"{todo} {nombres}")))
    vetada = next((p for p in PROHIBIDAS if p in palabras), None)
    promesa = next(iter(textos.frases(todo, textos.PROMESAS)), None)
    if contacto:
        detalle = f"El texto trae un {'teléfono' if contacto == 'telefono' else 'enlace o correo'}."
    elif vetada or promesa:
        detalle = f"El texto dice «{vetada or promesa}»."
    else:
        detalle = "Sin teléfonos, enlaces ni palabras prohibidas."
    return condicion("textos", "Textos limpios", not (contacto or vetada or promesa), detalle)


@en_su_moneda
def rifa(
    db: Session,
    r: Rifa,
    perfil: PerfilRifador | None,
    color_papeles: Color,
    minimos: dict[str, Any],
    solo_mirar: bool = False,
) -> list[Condicion]:
    """`solo_mirar`: los papeles están en amarillo solo porque falta que una persona los abra."""
    params = rifas.params_rifa(db, r)
    lista = premios.de_rifa(db, r.id)
    salida = []
    for fila in rifas.chequeo_reglas(db, r):
        if fila["clave"] in ("factura", "premios"):
            continue  # van en los papeles
        salida.append(condicion(fila["clave"], fila["regla"], fila["cumple"], f"{fila['dato']}."))
    detalles = {
        Color.VERDE: "Todos los premios tienen sus papeles al día.",
        Color.AMARILLO: (
            "Nada está mal: falta que una persona abra los papeles y confirme que son auténticos."
            if solo_mirar
            else "Hay papeles por revisar: abre el premio y mira qué falta."
        ),
        Color.ROJO: "Hay un premio frenado por sus papeles.",
    }
    si_no = Color.ROJO if color_papeles == Color.ROJO else Color.AMARILLO
    salida.append(
        condicion("papeles", "Los papeles de los premios", color_papeles == Color.VERDE, detalles[color_papeles], si_no)
    )
    problema = reglas.problema_compra_minima(params, r.precio_boleto, r.compra_minima)
    salida.append(
        condicion(
            "compra_minima",
            "Compra mínima dentro del tope",
            problema is None,
            problema or "Dentro del tope.",
            Color.ROJO,
        )
    )
    donde = lugares.bloque(db, r)
    con_lugar = r.tipo_lugar == TipoLugar.PAIS or bool(donde["codigos"])
    salida.append(
        condicion(
            "lugar",
            "Dice dónde se vende",
            con_lugar,
            f"Se vende en {donde['texto']}." if con_lugar else "No dice en qué municipios o departamentos se vende.",
        )
    )
    a_tiempo = r.cierre_ventas_en is not None and r.cierre_ventas_en > reloj.ahora()
    salida.append(
        condicion(
            "cierre",
            "Todavía hay tiempo para vender",
            a_tiempo,
            "El cierre de ventas está en el futuro." if a_tiempo else "Ya pasó el cierre de ventas.",
        )
    )
    frenos = proveedores.frenos(db, r.rifador_id)
    if frenos:
        salida.append(condicion("frenos", "Sin pendientes con Clover", False, frenos[0]["mensaje"], Color.ROJO))
    atrasadas = entregas_atrasadas(db, r.rifador_id)
    salida.append(
        condicion(
            "entregas_al_dia",
            "Sin entregas atrasadas",
            atrasadas == 0,
            "No debe premios." if not atrasadas else f"Tiene {atrasadas} sin entregar y con el plazo vencido.",
            Color.ROJO,
        )
    )
    cuenta = db.scalar(
        select(CuentaBancaria).where(CuentaBancaria.rifador_id == r.rifador_id, CuentaBancaria.activa.is_(True))
    )
    propia = bool(cuenta and perfil and premios.normalizar(cuenta.titular) == premios.normalizar(perfil.nombre_titular))
    salida.append(
        condicion(
            "cuenta_propia",
            "La cuenta bancaria está a nombre del rifador",
            propia,
            "Está a su nombre."
            if propia
            else ("Está a nombre de otra persona." if cuenta else "No ha registrado cuenta."),
            Color.ROJO if cuenta else Color.AMARILLO,
        )
    )
    salida.append(_cuenta_unica(db, r.rifador_id))
    salida.append(_textos(r, lista))
    anteriores = db.scalar(
        select(exists().where(Rifa.rifador_id == r.rifador_id, Rifa.id != r.id, Rifa.publicada_en.is_not(None)))
    )
    if not anteriores:
        salida.append(siempre_persona("primera_rifa", "Ya publicó otra rifa", "Es la primera rifa de este rifador."))
    tope = int(minimos["rev_rifas_premios_persona"])
    if (r.valor_premio or 0) > tope:
        salida.append(
            siempre_persona(
                "premios_altos",
                f"Premios hasta {formato_pesos(tope)}",
                f"Los premios suman {formato_pesos(r.valor_premio or 0)}.",
            )
        )
    if r.nivel_garantias == "cinco_garantias":
        salida.append(siempre_persona("cinco_garantias", "Verificada por Clover", "Es de las de cinco garantías."))
    return salida


# ---- Videos ----------------------------------------------------------------------------------------------------

_LUGAR_DICHO = re.compile(r"\b(?:en|para) todo el pais\b|\btoda colombia\b")


def _lugar_dicho(db: Session, rifa_video: Rifa, dicho: str) -> Condicion:
    """Una rifa que se vende en unos lugares no puede decir que es para todo el país."""
    todo_el_pais = bool(_LUGAR_DICHO.search(textos.sin_tildes(dicho)))
    bien = rifa_video.tipo_lugar == TipoLugar.PAIS or not todo_el_pais
    donde = lugares.en_frase(lugares.bloque(db, rifa_video)["texto"])
    detalle = "No dice otra cosa." if bien else f"Dice «todo el país» y se vende en {donde}."
    return condicion("lugar", "Dice bien dónde se vende", bien, detalle)


def foto(db: Session, usuario_id: uuid.UUID, vista: AnalisisFoto | None, minimos: dict[str, Any]) -> list[Condicion]:
    salida = []
    if vista is not None:
        dice = vista.texto_en_pantalla
        contacto = textos.tipo_contacto(dice or "")
        promesa = next(iter(textos.frases(dice or "", textos.PROMESAS)), None)
        codigo = vista.detalles.get("contacto")
        if contacto:
            muestra = "Muestra un teléfono, enlace o correo."
        else:
            muestra = SIN_MEDIR if dice is None else "No los tiene."
        salida = [
            con_minimo(
                "adultos",
                "Solo salen adultos",
                vista.solo_adultos_pb,
                minimos["rev_fotos_adultos_pb"],
                visto=vista.detalles.get("adultos"),
            ),
            _sano(vista.sin_violencia_pb, minimos["rev_fotos_violencia_pb"], vista.detalles.get("violencia")),
            condicion(
                "contacto",
                "No muestra teléfonos, enlaces ni códigos",
                dice is not None and contacto is None and codigo is None,
                codigo or muestra,
            ),
            condicion(
                "promesas",
                "No promete ganar ni mete afán",
                dice is not None and promesa is None,
                SIN_MEDIR if dice is None else "No lo hace." if promesa is None else f"Dice «{promesa}».",
            ),
        ]
    if proveedores.obtener("sanciones").vigente(db, usuario_id):
        salida.append(siempre_persona("sancion", "Quien la subió no tiene sanciones", "Tiene una sanción vigente."))
    return salida


def video(
    db: Session,
    rifa_video: Rifa,
    rifador_id: uuid.UUID,
    chequeos: list[dict[str, Any]],
    visto: AnalisisVideo | None,
    primero: bool,
    reportes: int,
    minimos: dict[str, Any],
) -> list[Condicion]:
    salida = [
        condicion(c["clave"], c["titulo"], c["estado"] == "cumple", c["evidencia"])
        for c in chequeos
        if c["estado"] != "no_aplica"
    ]
    if visto is not None:
        seguridades = [p.seguridad_pb for p in visto.premios]
        cuantos = len(premios.de_rifa(db, rifa_video.id))
        medido = min(seguridades) if seguridades and len(seguridades) >= cuantos else 0
        premio = con_minimo(
            "premio",
            "El premio es el de la rifa",
            medido if visto.premios_medidos else None,
            minimos["rev_videos_premio_pb"],
        )
        if visto.se_ve:
            # El porcentaje es del premio, no de lo demás que sale.
            tambien = f"También se ve: {visto.se_ve}."
            premio["detalle"] = (
                f"{premio['detalle']} {tambien}" if medido else f"Se ve: {visto.se_ve}. {premio['detalle']}"
            )
        if premio["color"] != Color.VERDE and "premio" in visto.detalles:
            premio["detalle"] += f" {visto.detalles['premio']}"
        salida += [
            premio,
            con_minimo("voz", "Se entiende lo que dice", visto.voz_pb, minimos["rev_videos_voz_pb"])
            if visto.habla
            else condicion("voz", "Se entiende lo que dice", True, "No habla nadie."),
            con_minimo(
                "promesas_dichas",
                "No promete ganar ni finge escasez",
                visto.sin_promesas_pb,
                minimos["rev_videos_promesas_pb"],
                visto=visto.detalles.get("promesas_dichas"),
            ),
            con_minimo(
                "adultos",
                "Solo salen adultos",
                visto.solo_adultos_pb,
                minimos["rev_videos_adultos_pb"],
                visto=visto.detalles.get("adultos"),
            ),
            _sano(visto.sin_violencia_pb, minimos["rev_videos_violencia_pb"], visto.detalles.get("violencia")),
        ]
        dicho = f"{visto.transcripcion} {visto.texto_en_pantalla}"
        contacto = visto.detalles.get("contacto_dicho") or textos.tipo_contacto(dicho)
        oido = visto.voz_pb is not None or not visto.habla
        sin_contacto = "No los tiene." if oido else "No los muestra. Si los dice, hay que oírlo."
        salida.append(
            condicion(
                "contacto_dicho",
                "Ni dice ni muestra teléfonos, enlaces o códigos",
                contacto is None,
                sin_contacto
                if contacto is None
                else visto.detalles.get("contacto_dicho", "Dice o muestra un teléfono, enlace o correo."),
            )
        )
        salida.append(_lugar_dicho(db, rifa_video, dicho))
        otra = visto.detalles.get("distinto")
        salida.append(condicion("coincide", "Lo que dice es lo de la rifa", otra is None, otra or "No dice otra cosa."))
        copia = visto.detalles.get("copiado")
        salida.append(condicion("copiado", "No es de otro rifador", copia is None, copia or "No se parece a otro."))
    if primero:
        salida.append(siempre_persona("primer_video", "Ya publicó otro video", "Es el primer video de este rifador."))
    sancion = proveedores.obtener("sanciones").vigente(db, rifador_id)
    if sancion:
        salida.append(siempre_persona("sancion", "Rifador sin sanciones", "Tiene una sanción vigente."))
    if reportes >= int(minimos["rev_videos_reportes"]):
        salida.append(siempre_persona("reportes", "Sin reportes", f"Tiene {reportes} reportes."))
    return salida
