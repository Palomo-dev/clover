"""Lo que se le hace a los premios de una rifa: armar el combo (R7 y R10), revisarlos uno por uno (A4) y aceptar con
doble aprobación un papel que no cumple su regla.

Un premio que ya se aprobó no se vuelve a tocar ni a revisar: en una corrección solo se abre el que se devolvió.
Después de publicar no cambia ninguno. Lo que solo lee y calcula está en `premios.py`.

Las funciones de escritura hacen commit al final y esperan la rifa bloqueada (`ciclo.obtener(..., bloquear=True)`).
"""

import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.dinero import en_su_moneda
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.aprobaciones.modelos import Aprobacion
from app.modulos.aprobaciones.servicio import registrar_accion
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import motivos as catalogo_motivos
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.servicio import Parametros
from app.modulos.rifadores import requisitos
from app.modulos.rifas import ciclo, facturas, garantias, premios, servicio
from app.modulos.rifas.modelos import EstadoPremio, EstadoRifa, EvidenciaRifa, PremioRifa, Rifa, TipoEvidencia

E = EstadoRifa
T = TipoEvidencia
ACCION_ACEPTAR = "rifa.aceptar_papel"
LISTA_ACEPTAR = "aceptar_papel_premio"

_TEXTO_ESTADO = {
    EstadoPremio.POR_REVISAR: "Por revisar",
    EstadoPremio.APROBADO: "Aprobado",
    EstadoPremio.DEVUELTO: "Corrige esto",
}


# ---- El plan de premios (lo ven el rifador y el panel) ---------------------------------------------------------


def _contexto(db: Session, rifa: Rifa, params: Parametros | None = None) -> premios.Contexto:
    return premios.contexto(
        db,
        rifa,
        params or servicio.params_rifa(db, rifa),
        requisitos.perfil(db, rifa.rifador_id),
        servicio.evidencias(db, rifa.id),
    )


def _texto_papeles(ctx: premios.Contexto, p: PremioRifa) -> str:
    listos, pide = premios.papeles_listos(ctx, p)
    if listos == pide:
        return "Listo"
    if pide - listos == 1:
        falta = next(t for t in ctx.papeles(p) if ctx.papel(p, t) is None)
        articulo = "la" if falta in (T.FACTURA, T.PROPIEDAD) else "el"
        return f"Falta {articulo} {premios.NOMBRE_PAPEL[falta].lower()}"
    return f"{listos} de {pide}"


def _puede_editar(rifa: Rifa, p: PremioRifa) -> bool:
    return rifa.estado == E.BORRADOR or (rifa.estado == E.DEVUELTA and p.estado == EstadoPremio.DEVUELTO)


@en_su_moneda
def _premio_salida(
    db: Session, rifa: Rifa, ctx: premios.Contexto, breve: dict[str, Any], p: PremioRifa
) -> dict[str, Any]:
    chequeo = premios.chequear(ctx, p)
    fotos = premios.fotos_de(ctx.evidencias, p.id)
    papeles = []
    for tipo in ctx.papeles(p):
        nombre = "Número de chasis" if tipo == T.SERIAL and ctx.tipo(p) == premios.VEHICULO else None
        evs = ctx.de(p, tipo) or [None]
        for ev in evs:
            papeles.append(
                {
                    "tipo": str(tipo),
                    "nombre": nombre or premios.NOMBRE_PAPEL[tipo],
                    "listo": ev is not None,
                    "id": str(ev.id) if ev else None,
                    "archivo_ref": ev.archivo_ref if ev else None,
                    "datos": (ev.datos or {}) if ev else {},
                    "lectura": facturas.salida(ev.lectura) if ev else None,
                    "subido_en": servicio.bogota(ev.creada_en) if ev else None,
                }
            )
    sin_enviar = rifa.estado == E.BORRADOR
    return {
        **breve,
        "tipo": ctx.tipo(p),
        "descripcion": p.descripcion,
        "datos": p.datos or {},
        "fotos": fotos,
        "portada": fotos[0] if fotos else None,
        "papeles": papeles,
        "papeles_texto": _texto_papeles(ctx, p),
        "listo": not premios.faltantes(ctx, p),
        "estado": p.estado,
        "estado_texto": "Sin enviar" if sin_enviar else _TEXTO_ESTADO[EstadoPremio(p.estado)],
        "revisado_en": servicio.bogota(p.revisado_en),
        "motivos": p.motivos or [],
        "observacion": p.observacion,
        "puede_editar": _puede_editar(rifa, p),
        "chequeo": [{k: v for k, v in c.items() if k != "falta"} for c in chequeo],
        "cumple": all(c["cumple"] for c in chequeo),
        "plazo_dias": catalogo.dias_de_entrega(db, p.categoria),
    }


@en_su_moneda
def plan(db: Session, rifa: Rifa, params: Parametros | None = None) -> dict[str, Any]:
    params = params or servicio.params_rifa(db, rifa)
    ctx = _contexto(db, rifa, params)
    lista = premios.de_rifa(db, rifa.id)
    breves = premios.breves(lista, ctx.codigos)
    salidas = [_premio_salida(db, rifa, ctx, b, p) for b, p in zip(breves, lista, strict=True)]
    n = len(lista)
    listos = sum(1 for s in salidas if s["listo"])
    cumplen = sum(1 for s in salidas if s["cumple"])
    return {
        "es_combo": rifa.es_combo,
        "nombre": rifa.nombre_premio,
        "nombre_automatico": rifa.es_combo and rifa.nombre_automatico,
        "minimo": params.combo_minimo_premios if rifa.es_combo else 1,
        "maximo": params.combo_maximo_premios if rifa.es_combo else 1,
        "cuantos": n,
        "suma": premios.suma(lista),
        "suma_texto": premios.texto_suma(lista) if rifa.es_combo and lista else None,
        "listos_texto": f"{listos} de {n} {'premio' if n == 1 else 'premios'} con todo listo",
        "cumplen_texto": f"{cumplen} de {n} {'cumple' if n == 1 else 'cumplen'}",
        "premios": salidas,
        "gastos": premios.gastos(params, lista, ctx.codigos, rifa.quien_paga_gastos),
        "arreglos": premios.arreglos(params, rifa, not rifa.es_combo or n >= params.combo_maximo_premios),
        "entrega_texto": premios.texto_entrega(db, lista) if any(p.categoria for p in lista) else None,
    }


def nota_correccion(db: Session, rifa: Rifa) -> str:
    """R13 · «Ya revisamos 2 de 3. Solo falta que corrijas: apartamento.»"""
    lista = premios.de_rifa(db, rifa.id)
    faltan = [p for p in lista if p.estado == EstadoPremio.DEVUELTO]
    if len(faltan) == len(lista):
        return "Corrige lo que te pedimos y vuelve a enviarla."
    codigos = premios.codigos_categoria(db)
    cuales = premios.unir(premios.nombre_corto(p, codigos.get((p.categoria or "").lower())) for p in faltan)
    return f"Ya revisamos {len(lista) - len(faltan)} de {len(lista)}. Solo falta que corrijas: {cuales}."


@en_su_moneda
def salida_premio(db: Session, rifa: Rifa, premio_id: uuid.UUID) -> dict[str, Any]:
    return next(p for p in plan(db, rifa)["premios"] if p["id"] == str(premio_id))


# ---- Armar el combo (rifador) ----------------------------------------------------------------------------------


def _exigir_combo(rifa: Rifa) -> None:
    if not rifa.es_combo:
        raise Conflicto("RIFA_NO_ES_COMBO", "Esta rifa es de un solo premio. Cámbiala a combo para agregar otros.")


def _bitacora(db: Session, rifa: Rifa, accion: str, actor: Usuario, datos: dict[str, Any]) -> None:
    auditoria.registrar(db, accion, "rifa", rifa.codigo, actor, datos)


def _cerrar(db: Session, rifa: Rifa) -> None:
    """Después de cambiar un premio: la suma, el nombre y la póliza de la rifa quedan al día."""
    premios.sincronizar(db, rifa)
    servicio.actualizar_poliza_aliada(rifa, servicio.vigentes(db, rifa))
    servicio.tocar(rifa)
    db.commit()


def premio_de(db: Session, rifa: Rifa, premio_id: str | uuid.UUID) -> PremioRifa:
    try:
        ident = uuid.UUID(str(premio_id))
    except ValueError:
        ident = None
    premio = db.get(PremioRifa, ident) if ident else None
    if premio is None or premio.rifa_id != rifa.id:
        raise NoEncontrado("No encontramos ese premio en la rifa.", "PREMIO_NO_ENCONTRADO")
    return premio


def _en_blanco(db: Session, rifa: Rifa, p: PremioRifa) -> bool:
    vacio = not (p.nombre or p.categoria or p.valor or p.descripcion or p.datos)
    return vacio and not any(e.premio_id == p.id for e in servicio.evidencias(db, rifa.id))


def elegir_modo(db: Session, rifa: Rifa, es_combo: bool, actor: Usuario) -> Rifa:
    """Paso 1 · «Un solo premio» o «Un combo». Lo que ya se escribió se conserva como el primer premio."""
    servicio.exigir_editable(db, rifa, bloqueable=es_combo != rifa.es_combo)
    if es_combo == rifa.es_combo:
        return rifa
    lista = premios.de_rifa(db, rifa.id)
    if es_combo:
        rifa.es_combo = True
        rifa.nombre_automatico = True
        rifa.descripcion = None  # la que había es del primer premio, y allá sigue
        if lista and _en_blanco(db, rifa, lista[0]):
            db.delete(lista[0])
    else:
        if len(lista) > 1:
            raise Conflicto(
                "COMBO_CON_VARIOS_PREMIOS",
                f"Este combo tiene {len(lista)} premios. Quita los demás y deja uno solo.",
                detalles={"premios": len(lista)},
            )
        unico = lista[0] if lista else PremioRifa(rifa_id=rifa.id, orden=1)
        if not lista:
            db.add(unico)
        rifa.es_combo = False
        rifa.quien_paga_gastos = None
        rifa.nombre_premio, rifa.categoria = unico.nombre, unico.categoria
        rifa.descripcion, rifa.valor_premio = unico.descripcion, unico.valor
    _bitacora(db, rifa, "rifa.modo_premio", actor, {"es_combo": es_combo})
    _cerrar(db, rifa)
    return rifa


def agregar_premio(db: Session, rifa: Rifa, datos: dict[str, Any], actor: Usuario, parcial: bool = False) -> PremioRifa:
    _exigir_combo(rifa)
    servicio.exigir_editable(db, rifa, bloqueable=True)
    maximo = servicio.vigentes(db, rifa).combo_maximo_premios
    lista = premios.de_rifa(db, rifa.id)
    if len(lista) >= maximo:
        raise Conflicto("COMBO_LLENO", f"Llegaste a los {maximo} premios, el máximo.", detalles={"maximo": maximo})
    premio = PremioRifa(id=uuid.uuid4(), rifa_id=rifa.id, orden=len(lista) + 1, datos={}, aceptaciones=[])
    _aplicar(db, rifa, premio, datos, parcial, nuevo=True)
    _bitacora(db, rifa, "rifa.premio_agregado", actor, {"premio": premio.nombre, "valor": premio.valor})
    _cerrar(db, rifa)
    return premio


def editar_premio(db: Session, rifa: Rifa, premio_id: str, datos: dict[str, Any], parcial: bool = False) -> PremioRifa:
    premio = premio_de(db, rifa, premio_id)
    _aplicar(db, rifa, premio, datos, parcial, nuevo=False)
    _cerrar(db, rifa)
    return premio


def _exigir_premio_editable(db: Session, rifa: Rifa, premio: PremioRifa, bloqueable: bool) -> None:
    servicio.exigir_editable(db, rifa, bloqueable)
    if rifa.estado == E.DEVUELTA and premio.estado != EstadoPremio.DEVUELTO:
        raise premios.ya_aprobado(premio)


@en_su_moneda
def _aplicar(db: Session, rifa: Rifa, premio: PremioRifa, datos: dict[str, Any], parcial: bool, nuevo: bool) -> None:
    propios = datos.pop("datos", None)
    datos = {k: servicio.limpio(v) for k, v in datos.items()}
    if datos.get("categoria") is not None:
        datos["categoria"] = catalogo.categoria(db, datos["categoria"]).nombre
    if not nuevo:
        fijos = any(k in datos and datos[k] != getattr(premio, k) for k in ("nombre", "categoria", "valor"))
        _exigir_premio_editable(db, rifa, premio, fijos)
    if datos.get("valor") is not None and datos["valor"] <= 0:
        raise ErrorClover("VALOR_PREMIO_INVALIDO", "El valor del premio debe ser mayor que $ 0.", 422)
    if rifa.es_combo and premios.es_dinero(datos.get("nombre")):
        raise ErrorClover("PREMIO_EN_DINERO", "Un combo no lleva dinero, ni como parte ni a cambio.", 422)
    if propios is not None:
        propios = {**(premio.datos or {}), **{k: servicio.limpio(v) for k, v in propios.items()}}
        propios = {k: v for k, v in propios.items() if v is not None}
        if propios.get("nuevo") is False:
            raise ErrorClover("PREMIO_USADO", "El premio debe ser nuevo.", 422)
    fotos = servicio.validar_fotos(db, rifa, datos.get("fotos"))

    evs = servicio.evidencias(db, rifa.id)
    if not parcial:
        final = {k: datos.get(k, getattr(premio, k)) for k in ("nombre", "categoria", "valor")}
        n = len(fotos) if fotos is not None else len(premios.fotos_de(evs, premio.id))
        errores = []
        if not final["nombre"]:
            errores.append(("nombre", "Escribe el nombre del premio."))
        if not final["categoria"]:
            errores.append(("categoria", "Elige una categoría."))
        if final["valor"] is None:
            errores.append(("valor", "Escribe el valor del premio."))
        if n < premios.FOTOS_MINIMO:
            errores.append(("fotos", f"Agrega al menos {premios.FOTOS_MINIMO} fotos. Llevas {n}."))
        servicio.paso_incompleto(errores)

    for campo in ("nombre", "categoria", "descripcion", "valor"):
        if campo in datos:
            setattr(premio, campo, datos[campo])
            if not rifa.es_combo:
                setattr(rifa, "nombre_premio" if campo == "nombre" else "valor_premio" if campo == "valor" else campo,
                        datos[campo])  # fmt: skip
    if propios is not None:
        premio.datos = propios
    if nuevo:
        db.add(premio)
        db.flush()
    if fotos is not None:
        for e in evs:
            if e.premio_id == premio.id and e.tipo == T.FOTO:
                db.delete(e)
        ahora = reloj.ahora()
        for i, ref in enumerate(fotos):
            db.add(
                EvidenciaRifa(
                    rifa_id=rifa.id, premio_id=premio.id, tipo=T.FOTO, archivo_ref=ref, orden=i, creada_en=ahora
                )
            )


def quitar_premio(db: Session, rifa: Rifa, premio_id: str, actor: Usuario) -> Rifa:
    """«El combo queda en $ X»: el precio hay que revisarlo, porque el mínimo en premios se mide con la suma."""
    _exigir_combo(rifa)
    servicio.exigir_editable(db, rifa, bloqueable=True)
    premio = premio_de(db, rifa, premio_id)
    datos = {"premio": premio.nombre, "valor": premio.valor}
    db.delete(premio)
    db.flush()
    db.expire_all()
    for i, p in enumerate(premios.de_rifa(db, rifa.id), start=1):
        p.orden = i
    _bitacora(db, rifa, "rifa.premio_quitado", actor, datos)
    _cerrar(db, rifa)
    return rifa


def ordenar(db: Session, rifa: Rifa, ids: list[str]) -> Rifa:
    """El orden de la lista; el primero es la portada («Ponerlo de portada»)."""
    _exigir_combo(rifa)
    servicio.exigir_editable(db, rifa, bloqueable=True)
    por_id = {str(p.id): p for p in premios.de_rifa(db, rifa.id)}
    if sorted(ids) != sorted(por_id):
        raise ErrorClover("ORDEN_INVALIDO", "Manda todos los premios del combo, cada uno una vez.", 422)
    for i, ident in enumerate(ids, start=1):
        por_id[ident].orden = i
    _cerrar(db, rifa)
    return rifa


def guardar_gastos(db: Session, rifa: Rifa, quien: str) -> Rifa:
    """¿Quién paga el impuesto, la escritura y los traspasos? Sale en la rifa, junto al precio."""
    servicio.exigir_editable(db, rifa, bloqueable=quien != rifa.quien_paga_gastos)
    rifa.quien_paga_gastos = quien
    servicio.tocar(rifa)
    db.commit()
    return rifa


def _validar_papel(ctx: premios.Contexto, premio: PremioRifa, tipo: str, datos: dict[str, Any]) -> None:
    perfil = ctx.perfil
    vivienda_sola = ctx.tipo(premio) == premios.VIVIENDA and not ctx.combo
    sirven = premios.DOCUMENTOS if vivienda_sola else ctx.papeles(premio)
    if tipo not in sirven:
        pide = premios.unir(premios.NOMBRE_PAPEL[t].lower() for t in sirven)
        raise ErrorClover("PAPEL_NO_APLICA", f"Este premio pide {pide}.", 422, detalles={"tipo": tipo})
    servicio.validar_datos_evidencia(tipo, datos, perfil)
    if tipo == T.SERIAL and ctx.combo and ctx.tipo(premio) == premios.VEHICULO:
        chasis = str(datos.get("vin") or datos.get("serial") or "").strip()
        if len(chasis) != premios.LARGO_CHASIS:
            raise ErrorClover(
                "VIN_INVALIDO",
                f"El número de chasis tiene {premios.LARGO_CHASIS} caracteres. Llevas {len(chasis)}.",
                422,
            )
    if tipo in (T.TRADICION, T.AVALUO):
        fecha = premios.leer_fecha(datos.get("fecha"))
        if fecha is None or fecha > reloj.hoy_bogota():
            raise ErrorClover("FALTA_FECHA_PAPEL", "Escribe la fecha del documento, como aparece en él.", 422)
    if tipo == T.AVALUO and (not isinstance(datos.get("valor"), int) or isinstance(datos.get("valor"), bool)):
        raise ErrorClover("FALTA_VALOR_AVALUO", "Escribe el valor que dice el avalúo, en pesos.", 422)
    if tipo == T.TRADICION:
        if perfil is not None and datos.get("a_nombre_de"):
            propio = premios.normalizar(str(datos["a_nombre_de"])) == premios.normalizar(perfil.nombre_titular)
            if not propio:
                raise ErrorClover(
                    "TRADICION_A_NOMBRE_DE_OTRO", f"El inmueble debe estar a nombre de {perfil.nombre_titular}.", 422
                )
        if datos.get("sin_limitaciones") is False:
            raise ErrorClover(
                "INMUEBLE_CON_LIMITACIONES",
                "Un inmueble con hipoteca, embargo u otra limitación no se puede rifar.",
                422,
            )
    if tipo == T.PAZ_Y_SALVO:
        cubre = datos.get("cubre")
        if cubre is not None and (
            not isinstance(cubre, list) or not cubre or set(map(str, cubre)) - {"administracion", "predial"}
        ):
            raise ErrorClover("PAZ_Y_SALVO_INVALIDO", "Di si es de administración, del predial o de los dos.", 422)


@en_su_moneda
def agregar_papel(
    db: Session, rifa: Rifa, premio_id: str, tipo: str, archivo_ref: str, datos: dict[str, Any]
) -> EvidenciaRifa:
    """R10 · Uno por tipo: subir otro reemplaza el anterior. Los paz y salvos de administración y de predial pueden
    venir en archivos distintos."""
    premio = premio_de(db, rifa, premio_id)
    _exigir_premio_editable(db, rifa, premio, bloqueable=False)
    archivo_ref = archivo_ref.strip()
    archivos.validar_referencia(db, archivo_ref, rifa.rifador_id, {PropositoArchivo.EVIDENCIA})
    ctx = _contexto(db, rifa)
    _validar_papel(ctx, premio, tipo, datos)
    lectura = None
    if tipo == T.FACTURA:
        lectura = facturas.revisar(db, rifa, premio, archivo_ref, premios.serial_de(ctx.papel(premio, T.SERIAL)))
    todos = {"administracion", "predial"}
    cubre = set(datos.get("cubre") or todos)
    for e in ctx.de(premio, tipo):
        if tipo != T.PAZ_Y_SALVO or set((e.datos or {}).get("cubre") or todos) & cubre:
            db.delete(e)
    ev = EvidenciaRifa(
        rifa_id=rifa.id,
        premio_id=premio.id,
        tipo=tipo,
        archivo_ref=archivo_ref,
        datos=datos,
        lectura=lectura,
        orden=0,
        creada_en=reloj.ahora(),
    )
    db.add(ev)
    if tipo == T.SERIAL and (factura := ctx.papel(premio, T.FACTURA)) is not None:
        facturas.al_dia(db, rifa, premio, factura, premios.serial_de(ev))
    servicio.tocar(rifa)
    db.commit()
    db.refresh(ev)
    return ev


# ---- Revisar premio por premio (A4) ----------------------------------------------------------------------------


def _para_revisar(db: Session, codigo: str, actor: Usuario) -> Rifa:
    rifa = ciclo.obtener(db, codigo, bloquear=True)
    if rifa.estado != E.EN_REVISION:
        raise Conflicto(
            "RIFA_NO_EN_REVISION",
            "Solo se revisan los premios de una rifa en revisión.",
            detalles={"estado": rifa.estado},
        )
    _exigir_combo(rifa)
    servicio.exigir_quien_decide(db, rifa, actor)
    return rifa


def _sin_cumplir(ctx: premios.Contexto, p: PremioRifa) -> list[dict[str, Any]]:
    return [c for c in premios.chequear(ctx, p) if not c["cumple"]]


def aprobar_premio(
    db: Session,
    codigo: str,
    premio_id: str,
    comprobaciones: list[dict[str, Any]] | None,
    actor: Usuario,
    explicacion: str | None = None,
) -> dict[str, Any]:
    """Un premio con todos sus papeles al día queda aprobado y no se vuelve a revisar, aunque se devuelva otro."""
    rifa = _para_revisar(db, codigo, actor)
    premio = premio_de(db, rifa, premio_id)
    if premio.estado == EstadoPremio.APROBADO:
        raise Conflicto("PREMIO_YA_APROBADO", "Este premio ya está aprobado.", detalles={"premio_id": str(premio.id)})
    if rifa.rifador_id == actor.id:
        raise Conflicto(
            "SEPARACION_DE_FUNCIONES", "Esta rifa es tuya: la aprueba otra persona.", detalles={"paso": "decidir"}
        )
    fallan = _sin_cumplir(_contexto(db, rifa), premio)
    if fallan:
        raise Conflicto(
            "PREMIO_NO_CUMPLE",
            f"{premio.nombre} no cumple: {fallan[0]['regla']}. Devuélvelo o pide que se acepte el papel.",
            detalles={"premio_id": str(premio.id), "reglas": [c["clave"] for c in fallan]},
        )
    proveedores.obtener("revision_automatica").exigir_para_aprobar(db, "papeles", str(premio.id), actor, explicacion)
    hechas = garantias.comprobar_premio(db, rifa, premio, comprobaciones) if garantias.es_verificada(rifa) else None
    premios.aprobar(premio, actor, hechas)
    datos = {"premio_id": str(premio.id), "premio": premio.nombre, "explicacion": (explicacion or "").strip() or None}
    _bitacora(db, rifa, "rifa.premio_aprobado", actor, datos)
    db.commit()
    return _resultado(db, rifa, f"{premio.nombre}: aprobado. Queda en la bitácora.")


def devolver_premios(
    db: Session, codigo: str, ids: list[str], motivos: list[str], detalle: str, actor: Usuario
) -> dict[str, Any]:
    """«Devolver un premio»: el rifador corrige solo ese. Los demás quedan aprobados y no se vuelven a revisar."""
    rifa = _para_revisar(db, codigo, actor)
    devueltos = {premio_de(db, rifa, i).id for i in ids}
    elegidos = [catalogo_motivos.validar(db, servicio.LISTA_DEVOLVER, m, detalle) for m in dict.fromkeys(motivos)]
    ctx = _contexto(db, rifa)
    lista = premios.de_rifa(db, rifa.id)
    for p in lista:
        if p.id not in devueltos and p.estado != EstadoPremio.APROBADO:
            fallan = _sin_cumplir(ctx, p)
            if fallan:
                raise Conflicto(
                    "OTRO_PREMIO_NO_CUMPLE",
                    f"{p.nombre} tampoco cumple: {fallan[0]['regla']}. Devuélvelo también.",
                    detalles={"premio_id": str(p.id), "reglas": [c["clave"] for c in fallan]},
                )
    detalle = detalle.strip()
    for p in lista:
        if p.id in devueltos:
            p.estado = EstadoPremio.DEVUELTO
            p.motivos = [m.codigo for m in elegidos]
            p.observacion = detalle
            p.revisado_en, p.revisado_por = reloj.ahora(), actor.id
            p.comprobaciones = []
        elif p.estado != EstadoPremio.APROBADO:
            premios.aprobar(p, actor)
    nombres = premios.unir(p.nombre or "premio" for p in lista if p.id in devueltos)
    rifa.observaciones = f"{nombres}: {detalle}"
    ciclo.cambiar_estado(
        db,
        rifa,
        E.DEVUELTA,
        actor,
        "; ".join(m.texto for m in elegidos),
        {
            "observaciones": rifa.observaciones,
            "motivo_codigos": [m.codigo for m in elegidos],
            "premios": [str(i) for i in devueltos],
        },
    )
    db.commit()
    return _resultado(db, rifa, f"Devuelto: {nombres}. Los demás premios no se vuelven a revisar.")


@en_su_moneda
def _resultado(db: Session, rifa: Rifa, mensaje: str) -> dict[str, Any]:
    return {"codigo": rifa.codigo, "estado": rifa.estado, "mensaje": mensaje, "plan_premios": plan(db, rifa)}


# ---- Aceptar un papel que no cumple (dos personas) -------------------------------------------------------------


@en_su_moneda
def _regla_por_aceptar(db: Session, rifa: Rifa, premio: PremioRifa, regla: str) -> tuple[premios.Contexto, dict]:
    if rifa.estado != E.EN_REVISION:
        raise Conflicto(
            "RIFA_NO_EN_REVISION",
            "Solo se revisan los premios de una rifa en revisión.",
            detalles={"estado": rifa.estado},
        )
    ctx = _contexto(db, rifa)
    fila = next((c for c in premios.chequear(ctx, premio) if c["clave"] == regla), None)
    if fila is None or fila["cumple"]:
        raise Conflicto("REGLA_YA_CUMPLE", "Esa regla no está pendiente en este premio.", detalles={"regla": regla})
    if not fila["aceptable"]:
        raise Conflicto(
            "REGLA_NO_SE_ACEPTA",
            f"«{fila['regla']}» no se puede pasar por alto. Devuelve el premio.",
            detalles={"regla": regla},
        )
    return ctx, fila


def _de_aprobacion(db: Session, objeto_id: str, bloquear: bool = False) -> tuple[Rifa, PremioRifa]:
    try:
        premio = db.get(PremioRifa, uuid.UUID(objeto_id))
    except ValueError:
        premio = None
    if premio is None:
        raise NoEncontrado("No encontramos ese premio.", "PREMIO_NO_ENCONTRADO")
    rifa = db.get(Rifa, premio.rifa_id)
    assert rifa is not None
    return ciclo.obtener(db, rifa.codigo, bloquear), premio


def _validar_aceptar(db: Session, objeto_id: str, datos: dict[str, Any], _actor: Usuario) -> dict[str, Any]:
    rifa, premio = _de_aprobacion(db, objeto_id)
    ctx, fila = _regla_por_aceptar(db, rifa, premio, str(datos.get("regla") or ""))
    return {
        "rifa_codigo": rifa.codigo,
        "premio": premio.nombre,
        "regla": fila["clave"],
        "regla_texto": fila["regla"],
        "dato": fila["dato"],
        "evidencias": premios.ids_de_papel(ctx, premio, fila["papel"]),
    }


def _separacion_aceptar(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    rifa, _ = _de_aprobacion(db, ap.objeto_id)
    return "Esta rifa es tuya: el papel lo aceptan otras personas del equipo." if rifa.rifador_id == actor.id else None


def _al_aceptar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    rifa, premio = _de_aprobacion(db, ap.objeto_id, bloquear=True)
    ctx, fila = _regla_por_aceptar(db, rifa, premio, ap.datos["regla"])
    if premios.ids_de_papel(ctx, premio, fila["papel"]) != ap.datos["evidencias"]:
        raise Conflicto("PAPEL_CAMBIO", "El papel cambió después de este pedido. Recházalo y revisa el nuevo.")
    premio.aceptaciones = [
        *(premio.aceptaciones or []),
        {
            "regla": fila["clave"],
            "dato": fila["dato"],
            "evidencias": ap.datos["evidencias"],
            "motivo_codigo": ap.motivo_codigo,
            "motivo": ap.motivo_detalle,
            "aprobacion": ap.codigo,
            "pedida_por": str(ap.pedida_por),
            "aprobada_por": str(actor.id),
            "aceptada_en": reloj.ahora().isoformat(),
        },
    ]
    _bitacora(
        db,
        rifa,
        "rifa.papel_aceptado",
        actor,
        {"premio_id": str(premio.id), "premio": premio.nombre, "regla": fila["clave"], "aprobacion": ap.codigo},
    )
    return {"rifa_codigo": rifa.codigo, "premio_id": str(premio.id), "regla": fila["clave"]}


registrar_accion(
    ACCION_ACEPTAR,
    "premio",
    "rifas.decidir",
    "rifas.decidir",
    _al_aceptar,
    _validar_aceptar,
    _separacion_aceptar,
    lista_motivos=LISTA_ACEPTAR,
    lista_rechazo="rechazo_papel_premio",
    titulo="Aceptar un papel que no cumple su regla",
)
