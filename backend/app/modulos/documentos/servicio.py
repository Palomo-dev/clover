"""Qué documento le toca a cada quien: lo de quien compra, lo público y las piezas comunes del módulo.

Cada función comprueba y junta los datos, y devuelve un `Listo`: el archivo todavía sin hacer. Así la lista de
descargas y la descarga preguntan lo mismo (si no se puede, `ErrorClover` dice por qué) y la lista no arma PDF.
Aquí no hay commit salvo donde se dice.
"""

import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime
from io import BytesIO
from typing import Any, Literal

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session, object_session

from app.core import modulos, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.documentos import archivos, datos, legales, personas, rifadores
from app.documentos.archivos import nombre
from app.documentos.piezas import plano
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as almacen
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.documentos import armar
from app.modulos.internacional import textos as textos_legales
from app.modulos.pagos import servicio as pagos
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifas import catalogo_publico, premios
from app.modulos.rifas.modelos import PremioRifa, Rifa
from app.modulos.sorteos.modelos import CapturaResultado, EstadoSorteo, ReporteVentas, ResultadoSorteo, Sorteo

log = structlog.get_logger("clover.documentos")

VERSION_LEGAL = legales.VERSION
Lector = Literal["ganador", "rifador", "autoridad"]  # para quién sale el acta: cambia lo que dice de quien ganó
TIPOS = {"pdf": archivos.PDF, "xlsx": archivos.EXCEL, "csv": archivos.CSV, "json": archivos.JSON, "zip": archivos.ZIP}


@dataclass
class Listo:
    """Un archivo que ya se puede entregar. `hacer` lo arma: tarda unos 55 ms por hoja."""

    nombre: str
    hacer: Callable[[], bytes]
    # Solo para lo público: de qué contenido es. Con la misma huella el archivo es el mismo y no se vuelve a armar.
    huella: str | None = None

    @property
    def tipo(self) -> str:
        return TIPOS[self.nombre.rsplit(".", 1)[-1]]


def activo(modulo: str) -> bool:
    return modulo in modulos.nombres_activos()


def consecutivo(r: Rifa) -> str:
    """«00142» de «RF-00142»: los documentos de la rifa llevan su mismo número."""
    return r.codigo.split("-", 1)[-1]


# ---- La lista de lo que hay para descargar -------------------------------------------------------------------------


def en_lista(
    clave: str,
    titulo: str,
    detalle: str,
    ruta: str,
    preparar: Callable[[], Any],
    formatos: Sequence[str] = ("pdf",),
) -> dict[str, Any]:
    """Un renglón de la lista. Si todavía no se puede bajar, `detalle` dice por qué."""
    disponible = True
    try:
        preparar()
    except ErrorClover as e:
        disponible, detalle = False, e.mensaje
    return {
        "clave": clave,
        "titulo": titulo,
        "detalle": detalle,
        "formatos": list(formatos),
        "disponible": disponible,
        "ruta": f"{ruta}.{formatos[0]}",
    }


# ---- Compras -------------------------------------------------------------------------------------------------------


def pago_propio(db: Session, referencia: str, usuario: Usuario) -> Pago:
    pago = pagos.obtener_pago(db, referencia)
    if pago.pagador_id != usuario.id:
        raise NoEncontrado("No encontramos ese pago.", "PAGO_NO_ENCONTRADO")
    return pago


def _boletos_de(db: Session, pago: Pago) -> tuple[Rifa, list[Boleto]]:
    lista = list(db.scalars(select(Boleto).where(Boleto.pago_id == pago.id).order_by(Boleto.numero)))
    if not lista:
        raise NoEncontrado("Este pago todavía no tiene boletos.", "COMPRA_SIN_BOLETOS")
    r = db.get(Rifa, lista[0].rifa_id)
    assert r is not None
    return r, lista


def _huella(db: Session, b: Boleto) -> str:
    """La huella pública del boleto, si el módulo que la sella está activo."""
    if not activo("transparencia"):
        return "—"
    from app.modulos.transparencia import verificador

    return verificador.huella_de_boleto(db, b).huella


def comprobante_compra(db: Session, pago: Pago) -> Listo:
    r, lista = _boletos_de(db, pago)
    if all(b.estado == EstadoBoleto.ANULADO for b in lista):
        raise Conflicto("COMPRA_ANULADA", "Los boletos de esta compra se anularon: ya no tiene comprobante de compra.")
    return Listo(
        nombre("comprobante-compra", pago.referencia, ext="pdf"),
        lambda: personas.comprobante_compra(armar.rifa(db, r), [armar.boleto(db, r, b, "") for b in lista]),
    )


def boletos_compra(db: Session, pago: Pago) -> Listo:
    r, lista = _boletos_de(db, pago)
    return Listo(
        nombre("boletos", pago.referencia, ext="pdf"),
        lambda: personas.boletos(armar.rifa(db, r), [armar.boleto(db, r, b, _huella(db, b)) for b in lista]),
    )


def comprobante_devolucion(db: Session, pago: Pago) -> Listo:
    from app.modulos.catalogo import motivos
    from app.modulos.dinero_entrega.modelos import (
        DestinatarioDevolucion,
        Devolucion,
        EstadoDestinatario,
        TipoDevolucion,
    )

    filas = db.execute(
        select(DestinatarioDevolucion, Devolucion)
        .join(Devolucion, Devolucion.id == DestinatarioDevolucion.devolucion_id)
        .where(
            DestinatarioDevolucion.pago_id == pago.id,
            DestinatarioDevolucion.usuario_id == pago.pagador_id,
            DestinatarioDevolucion.estado == EstadoDestinatario.DEVUELTA,
        )
        .order_by(DestinatarioDevolucion.devuelta_en.desc())
    ).all()
    if not filas or pago.tipo != TipoPago.COMPRA_BOLETOS:
        raise NoEncontrado("Este pago no tiene una devolución hecha.", "DEVOLUCION_NO_HECHA")
    dev = filas[0][1]
    destinos = [d for d, v in filas if v.id == dev.id]
    r = db.get(Rifa, pago.rifa_id or dev.rifa_id)
    if r is None:
        raise Conflicto("DEVOLUCION_SIN_RIFA", "Esta devolución no dice de qué rifa es.")
    textos = {m.codigo: m.texto for m in motivos.listar(db, "devolucion")}
    duplicado = dev.tipo == TipoDevolucion.COBRO_DUPLICADO

    def hacer() -> bytes:
        valor = sum(d.valor for d in destinos)
        suyos = {d.boleto_id for d in destinos if d.boleto_id}
        q = select(Boleto).where(Boleto.pago_id == pago.id).order_by(Boleto.numero)
        lista = [
            armar.boleto(db, r, b, "")
            for b in db.scalars(q if duplicado or not suyos else q.where(Boleto.id.in_(suyos)))
        ]
        if sum(b.valor for b in lista) != valor:  # pago sin boletos, o devolución de una parte
            titular = db.get(Usuario, pago.pagador_id)
            assert titular is not None
            lista = [
                datos.Boleto(
                    numero=", ".join(b.numero for b in lista) or "Sin boleto",
                    codigo="—",
                    titular=" ".join(t for t in (titular.nombres, titular.apellidos) if t) or titular.nombre_publico,
                    documento=armar.terminado(titular.tipo_documento, titular.numero_documento),
                    valor=valor,
                    comprado=pago.resuelto_en or pago.creado_en,
                    medio="",
                    referencia=pago.referencia,
                    lugar="",
                    huella="",
                )
            ]
        medio = armar.MEDIO.get(pago.medio or "", pago.medio or "")
        return personas.comprobante_devolucion(
            armar.rifa(db, r),
            lista,
            dev.codigo,
            textos.get(dev.motivo_codigo) or MOTIVO_DEVOLUCION.get(dev.tipo, "Devolución de Clover"),
            destinos[0].devuelta_en or dev.pagada_en or dev.pedida_en,
            f"El mismo medio de pago · {medio}" if medio else "El mismo medio de pago",
            sigue=duplicado,
        )

    return Listo(nombre("comprobante-devolucion", dev.codigo, ext="pdf"), hacer)


# Por si el motivo no está en el catálogo: qué pasó, sin copiar notas internas del equipo.
MOTIVO_DEVOLUCION = {
    "compradores_rifa": "La rifa no siguió",
    "cobro_duplicado": "Te cobraron dos veces la misma compra",
    "pago_sin_boleto": "El pago llegó, pero no se pudo asignar el boleto",
    "boleto": "Se anuló el boleto",
}


def lista_pago(db: Session, pago: Pago) -> list[dict[str, Any]]:
    base = f"/pagos/{pago.referencia}"
    if pago.tipo == TipoPago.PAGO_PREVIO_RIFA:
        from app.modulos.documentos import de_rifador

        r = db.get(Rifa, pago.rifa_id) if pago.rifa_id else None
        if r is None or r.pago_previo_referencia != pago.referencia:
            return []
        return [
            en_lista(
                "comprobante_publicacion",
                "Comprobante de pago",
                "Lo que pagaste para enviar tu rifa a revisión.",
                f"/rifador/rifas/{r.codigo}/comprobante-publicacion",
                lambda: de_rifador.comprobante_publicacion(db, r),
            )
        ]
    salida = [
        en_lista(
            "comprobante_compra",
            "Comprobante de compra",
            "Tus números, lo que pagaste y la referencia.",
            f"{base}/comprobante",
            lambda: comprobante_compra(db, pago),
        ),
        en_lista(
            "boletos",
            "Tus boletos",
            "Todos los boletos de esta compra, uno por hoja.",
            f"{base}/boletos",
            lambda: boletos_compra(db, pago),
        ),
    ]
    devolucion = en_lista(
        "comprobante_devolucion",
        "Comprobante de devolución",
        "Lo que te devolvimos y por qué.",
        f"{base}/devolucion",
        lambda: comprobante_devolucion(db, pago),
    )
    if devolucion["disponible"] or pago.estado in (EstadoPago.POR_DEVOLVER, EstadoPago.DEVUELTO):
        salida.append(devolucion)
    return salida


# ---- Rifa pública --------------------------------------------------------------------------------------------------


def reglamento(db: Session, r: Rifa) -> Listo:
    d = armar.rifa(db, r)
    # La fecha del reglamento es la de publicación; antes de publicar es un borrador con fecha de hoy.
    fecha = d.publicada or reloj.hoy_bogota()
    return Listo(
        nombre("reglamento", r.codigo, ext="pdf"), lambda: rifadores.reglamento(d, fecha), f"reglamento {fecha} {d!r}"
    )


def acta_resultado(db: Session, r: Rifa, usuario: Usuario | None = None, intento: int | None = None) -> Listo:
    """Pública: el nombre de quien ganó solo sale si la descarga esa misma persona."""
    if not armar.usa_loteria(db, r):
        raise NoEncontrado(
            "Esta rifa sale con un número al azar: descarga la prueba del sorteo.", "ACTA_SOLO_CON_LOTERIA"
        )
    q = select(Sorteo).where(Sorteo.rifa_id == r.id, Sorteo.estado == EstadoSorteo.CONFIRMADO)
    q = q.where(Sorteo.intento == intento) if intento else q.order_by(Sorteo.intento.desc())
    s = db.scalar(q.limit(1))
    if s is None or s.numero_ganador is None or s.confirmado_en is None:
        raise NoEncontrado("Esta rifa todavía no tiene un resultado confirmado.", "RESULTADO_SIN_CONFIRMAR")
    codigo = f"AR-{consecutivo(r)}" + (f"-{s.intento}" if s.intento > 1 else "")

    ganador = db.get(Boleto, s.boleto_ganador_id) if s.boleto_ganador_id else None
    propio = ganador is not None and usuario is not None and ganador.titular_id == usuario.id
    rep = db.scalar(select(ReporteVentas).where(ReporteVentas.rifa_id == r.id))
    capturas = db.scalars(
        select(CapturaResultado).where(CapturaResultado.sorteo_id == s.id).order_by(CapturaResultado.fuente)
    )
    d = replace(armar.rifa(db, r), sorteo=s.fecha_sorteo)
    datos: dict[str, Any] = {
        "codigo": codigo,
        "premio_mayor": str(s.numero_premio_mayor or ""),
        "serie": s.serie or "—",
        "ganador": armar.numero(db, r, s.numero_ganador or 0),
        "vendido": s.resultado == ResultadoSorteo.GANADOR_VENDIDO,
        "confirmado": s.confirmado_en or s.fecha_sorteo,
        "fuentes": [(c.nombre_fuente, c.numero_premio_mayor, c.serie, c.capturado_en) for c in capturas],
        "vendidos": rep.vendidos if rep else 0,
        "gana": ganador.titular_nombre_publico if ganador is not None and propio else None,
        "intento": s.intento,
    }
    return Listo(
        nombre("acta-resultado", codigo, ext="pdf"),
        lambda: personas.acta_resultado(d, **datos),
        None if propio else f"acta {d!r} {datos!r}",  # la de quien ganó lleva su nombre: no se guarda
    )


def lista_publica(db: Session, codigo: str) -> list[dict[str, Any]]:
    r = catalogo_publico.rifa_publica(db, codigo)
    base = f"/rifas/{r.codigo}"
    salida = [
        en_lista(
            "reglamento",
            "Reglamento de la rifa",
            "Quién responde, cómo sale el ganador y cómo se entrega el premio.",
            f"{base}/reglamento",
            lambda: reglamento(db, r),
        )
    ]
    if armar.usa_loteria(db, r):
        salida.append(
            en_lista(
                "acta_resultado",
                "Acta del resultado",
                "El número de la lotería, las dos fuentes y el boleto ganador.",
                f"{base}/acta-resultado",
                lambda: acta_resultado(db, r),
            )
        )
    if activo("transparencia"):
        from app.modulos.documentos import pruebas

        salida += pruebas.lista(db, r)
    from app.modulos.documentos import de_garantias

    return salida + de_garantias.lista(db, r)


# ---- Premio --------------------------------------------------------------------------------------------------------


def _imagen(db: Session, ref: str | None) -> BytesIO | None:
    """La foto o la firma, si el archivo existe de verdad. Un archivo dañado no puede tumbar el acta."""
    if not ref or not ref.startswith("ARC-"):
        return None
    from reportlab.lib.utils import ImageReader

    try:
        _, flujo = almacen.abrir_publico(db, ref)
        with flujo:
            contenido = flujo.read()
        ImageReader(BytesIO(contenido)).getSize()
    except Exception as e:
        log.warning("imagen_del_acta_sin_leer", archivo=ref, error=type(e).__name__)
        return None
    return BytesIO(contenido)


def entrega_de_rifa(db: Session, r: Rifa, premio: uuid.UUID | None) -> Any:
    """La entrega vigente de la rifa; en un combo hay una por premio y se pide con `?premio=`."""
    from app.modulos.dinero_entrega import por_premio

    entregas = por_premio.activas(db, r.id)
    if not entregas:
        raise NoEncontrado("Esta rifa todavía no tiene un premio por entregar.", "ENTREGA_NO_ENCONTRADA")
    return por_premio.elegir(entregas, premio, exigir=True, para="panel")


def filas_de_entrega(
    db: Session, r: Rifa, base: str, piezas: Sequence[tuple[str, str, str, str, Callable[[uuid.UUID | None], Any]]]
) -> list[dict[str, Any]]:
    """Las mismas piezas (clave, título, detalle, ruta, preparar) para cada premio. Sin entrega todavía, una fila de
    cada una que dice por qué."""
    from app.modulos.dinero_entrega import por_premio

    entregas = por_premio.activas(db, r.id)
    combo = len(entregas) > 1
    salida = []
    for e in entregas or [None]:
        premio = e.premio_id if e is not None and combo else None
        for clave, titulo, detalle, ruta, preparar in piezas:
            fila = en_lista(
                clave,
                f"{titulo} · premio {e.orden}" if e is not None and combo else titulo,
                detalle,
                f"{base}/{ruta}",
                lambda f=preparar, k=premio: f(k),
            )
            if premio:
                fila["ruta"] += f"?premio={premio}"
            salida.append(fila)
    return salida


def _de_ganador(db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio: uuid.UUID | None) -> Any:
    """La entrega del premio de quien ganó. Puede crear la que faltaba."""
    from app.modulos.dinero_entrega import entregas

    return entregas._de_ganador(db, usuario, boleto_id, premio)


def _acta(db: Session, e: Any) -> Any:
    from app.modulos.dinero_entrega.modelos import Acta

    return db.scalar(select(Acta).where(Acta.entrega_id == e.id, Acta.vigente.is_(True)))


def _con_acta(db: Session, e: Any) -> tuple[Rifa, Any]:
    acta = _acta(db, e)
    if acta is None:
        raise NoEncontrado("El rifador todavía no registra el acta de entrega de este premio.", "ACTA_NO_REGISTRADA")
    r = db.get(Rifa, e.rifa_id)
    assert r is not None
    return r, acta


def _de_entrega(
    db: Session, r: Rifa, e: Any, acta: Any, para: Lector
) -> tuple[datos.Rifa, datos.Entrega, dict[str, Any]]:
    """Solo quien ganó ve su documento completo: para el rifador y para la autoridad sale terminado en…"""
    d = armar.rifa(db, r, completo=para == "autoridad")
    premio = d.premios[0]
    if e.premio_id and len(d.premios) > 1:  # combo: cada premio tiene su acta
        p = db.get(PremioRifa, e.premio_id)
        if p is not None:
            premio = next((x for x in d.premios if x.nombre == p.nombre and x.valor == p.valor), premio)
        d = replace(d, premios=[premio])
    b = db.get(Boleto, e.boleto_id)
    gana = db.get(Usuario, e.ganador_id)
    assert b is not None and gana is not None
    cedula = (armar.documento if para == "ganador" else armar.terminado)(gana.tipo_documento, gana.numero_documento)
    entrega = e.quien_entrega or d.representante or d.rifador
    es_rifador = premios.normalizar(entrega) == premios.normalizar(d.rifador)
    ficha = datos.Entrega(
        acta=acta.numero if acta else e.codigo,
        premio=f"{premio.nombre}. {premio.detalle}" if premio.detalle else premio.nombre,
        serial=(plano(acta.serial) if acta.serial else armar.SIN_DATO) if acta else "",
        recibe=b.titular_nombre,
        recibe_documento=cedula,
        entrega=entrega,
        entrega_documento=d.identificacion if es_rifador else f"Documento: {armar.SIN_DATO.lower()}",
        cuando=acta.entregado_en if acta else None,
        lugar=acta.lugar if acta else "",
        boleto=armar.numero(db, r, b.numero),
        declaracion_hasta=armar.dia(e.declaracion_vence_en),
    )
    refs = ((entrega, acta.firma_entrega_ref), (b.titular_nombre, acta.firma_recibe_ref)) if acta else ()
    firmas = {quien: img for quien, ref in refs if (img := _imagen(db, ref)) is not None}
    return d, ficha, firmas


def acta_de(db: Session, e: Any, *, para: Lector) -> Listo:
    r, acta = _con_acta(db, e)

    def hacer() -> bytes:
        d, ficha, firmas = _de_entrega(db, r, e, acta, para)
        fotos: list[tuple[str, Any]] = [("El premio", _imagen(db, acta.foto_premio_ref))]
        if acta.autoriza_fotos:
            fotos.append(("La entrega", _imagen(db, acta.foto_con_ganador_ref)))
        ficha.fotos = [(t, img) for t, img in fotos if img is not None]
        return personas.acta_entrega(d, ficha, firmas=firmas)

    return Listo(nombre("acta-entrega", acta.numero, ext="pdf"), hacer)


def declaracion_de(db: Session, e: Any, *, para: Lector) -> Listo:
    """El texto para firmar. El archivo ya firmado es otro: lo sube la persona y es sensible.

    Quien ganó lo puede bajar antes de la entrega, porque la notaría va primero: lo que falta sale en blanco."""
    r = db.get(Rifa, e.rifa_id)
    assert r is not None
    acta = _acta(db, e) if para == "ganador" else _con_acta(db, e)[1]
    numero = acta.numero.replace("AE", "DJ") if acta else e.codigo

    def hacer() -> bytes:
        d, ficha, _ = _de_entrega(db, r, e, acta, para)
        return personas.declaracion(d, ficha)

    return Listo(nombre("declaracion", numero, ext="pdf"), hacer)


def acta_entrega(db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio: uuid.UUID | None = None) -> Listo:
    return acta_de(db, _de_ganador(db, usuario, boleto_id, premio), para="ganador")


def declaracion(db: Session, usuario: Usuario, boleto_id: uuid.UUID, premio: uuid.UUID | None = None) -> Listo:
    return declaracion_de(db, _de_ganador(db, usuario, boleto_id, premio), para="ganador")


def lista_premio(db: Session, usuario: Usuario, boleto_id: uuid.UUID) -> list[dict[str, Any]]:
    from app.modulos.dinero_entrega import entregas
    from app.modulos.dinero_entrega.modelos import Entrega, EstadoEntrega

    entregas._de_ganador(db, usuario, boleto_id)
    base = f"/premios/{boleto_id}"
    combo = list(
        db.scalars(
            select(Entrega)
            .where(Entrega.boleto_id == boleto_id, Entrega.estado != EstadoEntrega.ANULADA)
            .order_by(Entrega.orden)
        )
    )
    salida = []
    for e in combo:
        cual = f" · premio {e.orden}" if len(combo) > 1 else ""
        for clave, titulo, detalle, ruta, funcion in (
            ("acta_entrega", "Acta de entrega", "Lo que recibiste, cuándo y dónde.", "acta", acta_entrega),
            (
                "declaracion",
                "Declaración jurada para firmar",
                "Imprímela, fírmala ante notario y súbela en PDF.",
                "declaracion",
                declaracion,
            ),
        ):
            fila = en_lista(
                clave,
                titulo + cual,
                detalle,
                f"{base}/{ruta}",
                lambda f=funcion, k=e.premio_id: f(db, usuario, boleto_id, k),
            )
            if len(combo) > 1:
                fila["ruta"] += f"?premio={e.premio_id}"
            salida.append(fila)
    from app.modulos.documentos import de_garantias

    r = db.get(Rifa, combo[0].rifa_id) if combo else None
    return salida + (de_garantias.lista(db, r) if r is not None else [])


# ---- Reclamos ------------------------------------------------------------------------------------------------------


def respuesta_reclamo(db: Session, usuario: Usuario, perfil: str, numero: str) -> Listo:
    from app.modulos.soporte_control import casos
    from app.modulos.soporte_control.modelos import ResultadoCaso

    caso = casos.propio(db, usuario, perfil, numero)
    if not caso.respuesta_final or caso.cerrado_en is None:
        raise NoEncontrado("Este reclamo todavía no tiene una respuesta final.", "RECLAMO_SIN_RESPUESTA")
    parrafos = [plano(p.strip()) for p in caso.respuesta_final.splitlines() if p.strip()]
    return Listo(
        nombre("respuesta-reclamo", caso.numero_publico, ext="pdf"),
        lambda: personas.respuesta_reclamo(
            codigo=caso.numero_publico,
            nombre=usuario.nombres or usuario.nombre_publico,
            asunto=caso.asunto,
            recibido=armar.dia(caso.recibido_en) or reloj.hoy_bogota(),
            respondido=armar.dia(caso.cerrado_en) or reloj.hoy_bogota(),
            decision="Resuelto" if caso.resultado == ResultadoCaso.ACCION_TOMADA else "Cerrado",
            parrafos=parrafos,
            firma=("Equipo de soporte", "Clover S.A.S."),
        ),
    )


# ---- Textos legales y permisos de la persona -------------------------------------------------------------------------

LEGALES: dict[str, Callable[[date], bytes]] = {
    "terminos": legales.terminos_compradores,
    "terminos-rifadores": legales.terminos_rifadores,
    "politica-datos": legales.politica_datos,
}


def legal(cual: str) -> Listo:
    return Listo(nombre(cual, ext="pdf"), lambda: LEGALES[cual](VERSION_LEGAL), f"legal {cual} {VERSION_LEGAL}")


def autorizaciones(usuario: Usuario) -> Listo:
    db = object_session(usuario)
    assert db is not None
    registradas = textos_legales.aceptaciones(db, usuario.id)
    con_version = {a.clave for a in registradas}
    aceptadas: list[tuple[str, str, datetime, bool]] = [
        (legales.TEXTOS[a.clave][0], a.version, a.aceptado_en, True) for a in registradas
    ]
    aceptadas += [
        (texto, version, cuando, True)
        # Quien aceptó antes de que se guardara la versión: no se inventa.
        for clave, texto, version, cuando in (
            ("terminos", "Términos y condiciones", armar.SIN_DATO, usuario.terminos_aceptados_en),
            ("politica-datos", "Política de tratamiento de datos", armar.SIN_DATO, usuario.datos_autorizados_en),
            ("", "Soy mayor de 18 años", "—", usuario.mayor_de_edad_declarado_en),
        )
        if cuando is not None and clave not in con_version
    ]
    if not aceptadas:
        raise NoEncontrado("Todavía no has aceptado los términos ni la política de datos.", "SIN_AUTORIZACIONES")
    return Listo(
        nombre("autorizaciones", usuario.codigo, ext="pdf"),
        lambda: legales.constancia(
            codigo=f"AU-{usuario.codigo.split('-', 1)[-1]}",
            nombre=" ".join(t for t in (usuario.nombres, usuario.apellidos) if t) or usuario.nombre_publico,
            documento=armar.terminado(usuario.tipo_documento, usuario.numero_documento),
            cuando=reloj.ahora(),
            aceptadas=aceptadas,
        ),
    )
