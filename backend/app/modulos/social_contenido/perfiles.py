"""Perfiles (C19, C21, C22, C23) y listas de seguidores.

- C19 extiende el perfil público de R19 (módulo rifadores): se lee con su contrato `perfil_publico.ver`, no se
  duplica. Aquí se agregan seguidores, si lo sigo, bloqueo, suspensión, videos, rifas activas y pasadas y entregas.
- El perfil del comprador es privado por defecto: a otros solo se les entrega lo que la persona activó en C23.
- Con bloqueo: quien fue bloqueado recibe 404 «Este perfil ya no está disponible»; quien bloqueó ve la cabecera
  mínima con «Desbloquear».
"""

import re
import uuid
from typing import Any

from sqlalchemy import and_, false, func, or_, select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.archivos import enlaces
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.boletos.modelos import Boleto, EstadoBoleto
from app.modulos.boletos.numeros import formato_numero
from app.modulos.catalogo import servicio as catalogo
from app.modulos.jugadores.lugar import LugarPersona
from app.modulos.rifadores import perfil_publico
from app.modulos.rifadores.modelos import PerfilRifador
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.social_contenido import comun, orden, relaciones, tarjetas
from app.modulos.social_contenido.descubrir import _salidas
from app.modulos.social_contenido.modelos import PerfilSocial, Seguimiento, Video
from app.modulos.social_contenido.videos import metricas

_PASADAS = (EstadoRifa.SORTEADA, EstadoRifa.GANADOR_NO_VENDIDO, EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
_ENTREGADAS = (EstadoRifa.PREMIO_ENTREGADO, EstadoRifa.LIQUIDADA)
ETIQUETA_PASADA = {
    EstadoRifa.SORTEADA: "Sorteada",
    EstadoRifa.GANADOR_NO_VENDIDO: "Ganador no vendido",
    EstadoRifa.PREMIO_ENTREGADO: "Premio entregado",
    EstadoRifa.LIQUIDADA: "Premio entregado",
}


def _no_disponible() -> NoEncontrado:
    return NoEncontrado(comun.PERFIL_NO_DISPONIBLE, "PERFIL_NO_DISPONIBLE")


def url_foto(u: Usuario, ref: str | None) -> str | None:
    return enlaces.foto_perfil(u.codigo, ref)


# ---- C19 · Perfil del rifador --------------------------------------------------------------------------------


def _rifador(db: Session, codigo: str) -> tuple[Usuario, PerfilRifador]:
    u = comun.usuario_por_codigo(db, codigo)
    perfil = db.get(PerfilRifador, u.id)
    if perfil is None or not u.tiene_rol(Rol.RIFADOR):
        raise _no_disponible()
    return u, perfil


def _exigir_no_me_bloqueo(db: Session, visor: Usuario | None, dueno_id: uuid.UUID) -> bool:
    """True si el visor bloqueó al dueño; 404 si el dueño bloqueó al visor."""
    if visor is None:
        return False
    if relaciones.bloqueo_de(db, dueno_id, visor.id):
        raise _no_disponible()
    return relaciones.bloqueo_de(db, visor.id, dueno_id)


def perfil_rifador(db: Session, visor: Usuario | None, codigo: str) -> dict[str, Any]:
    u, perfil = _rifador(db, codigo)
    bloqueado_por_mi = _exigir_no_me_bloqueo(db, visor, u.id)
    base = perfil_publico.ver(db, u)
    base.pop("editables", None)
    seguidores = relaciones.contar_seguidores(db, u.id)
    base["seguidores"] = seguidores
    base["seguidores_texto"] = tarjetas.miles(seguidores)
    sancion = proveedores.obtener("sanciones").vigente(db, u.id)
    suspendido = bool(sancion and sancion.get("tipo") in ("suspension", "expulsion"))
    if bloqueado_por_mi:
        return {
            "codigo": u.codigo,
            "nombre_publico": base["nombre_publico"],
            "foto_url": url_foto(u, perfil.foto_ref),
            "verificado": base["verificado"],
            "bloqueado_por_mi": True,
            "texto_bloqueo": f"Bloqueaste a {base['nombre_publico']}. No puede escribirte.",
            "nota": "Sus rifas siguen visibles en el catálogo.",
        }
    activas = (
        db.scalar(
            select(func.count()).select_from(Rifa).where(Rifa.rifador_id == u.id, Rifa.estado == EstadoRifa.EN_VENTA)
        )
        or 0
    )
    pasadas = (
        db.scalar(select(func.count()).select_from(Rifa).where(Rifa.rifador_id == u.id, Rifa.estado.in_(_PASADAS))) or 0
    )
    return {
        "codigo": u.codigo,
        **base,
        "foto_url": url_foto(u, perfil.foto_ref),
        "insignia": {
            **base["insignia"],
            "titulo": "Rifador verificado",
            "texto_ayuda": (
                f"Clover revisó la identidad, el registro y la cuenta bancaria de {base['nombre_publico']}. "
                "La insignia la pone Clover; el rifador no puede agregarla ni quitarla."
            ),
        },
        "lo_sigo": bool(visor and relaciones.sigue_a(db, visor.id, u.id)),
        "bloqueado_por_mi": False,
        "puede_escribirle": bool(visor and relaciones.puede_escribir(db, visor.id, u.id)),
        "suspendido": suspendido,
        "aviso_suspension": "Este perfil está en revisión. Sus rifas no aceptan compras por ahora."
        if suspendido
        else None,
        "conteos": {"activas": activas, "pasadas": pasadas},
        # Los grupos que abrió para quienes lo siguen: «Lo ven en tu perfil y piden entrar».
        "grupos": proveedores.obtener("grupos").de_perfil(db, u.id, visor.id) if visor else [],
        "es_yo": bool(visor and visor.id == u.id),
    }


def rifas_rifador(db: Session, visor: Usuario | None, codigo: str, tipo: str, corte: comun.Corte) -> dict[str, Any]:
    u, _ = _rifador(db, codigo)
    _exigir_no_me_bloqueo(db, visor, u.id)
    if tipo not in ("activas", "pasadas"):
        raise ErrorClover("FILTRO_INVALIDO", "Elige «activas» o «pasadas».", 422)
    cur = comun.cursor_de(corte, f"rifas_{tipo}")
    q = select(Rifa).where(Rifa.rifador_id == u.id)
    if tipo == "activas":
        q = q.where(Rifa.estado == EstadoRifa.EN_VENTA)
        if cur:
            q = q.where(or_(Rifa.fecha_sorteo > cur["f"], and_(Rifa.fecha_sorteo == cur["f"], Rifa.codigo > cur["c"])))
        q = q.order_by(Rifa.fecha_sorteo, Rifa.codigo)
    else:
        q = q.where(Rifa.estado.in_(_PASADAS))
        if cur:
            q = q.where(or_(Rifa.fecha_sorteo < cur["f"], and_(Rifa.fecha_sorteo == cur["f"], Rifa.codigo < cur["c"])))
        q = q.order_by(Rifa.fecha_sorteo.desc(), Rifa.codigo.desc())
    filas = list(db.scalars(q.limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    resumen = tarjetas.rifas(db, filas)
    ganadores = numeros_ganadores(db, filas)
    items = []
    for r in filas:
        item = resumen[r.id]
        if tipo == "pasadas":
            n = ganadores.get(r.id)
            item = {
                **item,
                "numero_ganador": n,
                "resultado_texto": f"Ganó el {n}" if n else None,
                "etiqueta": ETIQUETA_PASADA.get(EstadoRifa(r.estado)),
                "url_resultado": f"/rifas/{r.codigo}/resultado",
            }
        items.append(item)
    ultimo = filas[-1] if filas else None
    vacio = None
    if not filas and not cur:
        vacio = (
            "No tiene rifas en venta ahora. Síguelo para enterarte cuando publique la próxima."
            if tipo == "activas"
            else "Todavía no tiene rifas sorteadas en Clover."
        )
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": f"rifas_{tipo}", "f": ultimo.fecha_sorteo, "c": ultimo.codigo} if ultimo else None,
        vacio=vacio,
        linea_responsable=tarjetas.LINEA_RESPONSABLE if tipo == "activas" and filas else None,
    )


def numeros_ganadores(db: Session, rifas: list[Rifa]) -> dict[uuid.UUID, str]:
    from app.modulos.sorteos.modelos import Sorteo

    if not rifas:
        return {}
    por_id = {r.id: r for r in rifas}
    salida: dict[uuid.UUID, str] = {}
    for s in db.scalars(
        select(Sorteo)
        .where(Sorteo.rifa_id.in_(por_id), Sorteo.numero_ganador.is_not(None))
        .order_by(Sorteo.rifa_id, Sorteo.intento.desc())
    ):
        if s.rifa_id not in salida and s.numero_ganador is not None:
            salida[s.rifa_id] = formato_numero(s.numero_ganador, por_id[s.rifa_id].cantidad_boletos)
    return salida


def entregas_rifador(db: Session, visor: Usuario | None, codigo: str, corte: comun.Corte) -> dict[str, Any]:
    """Premios entregados: fecha y ciudad salen del acta (`entregas`, dinero_entrega). Nunca la dirección, el acta ni
    quién ganó. En un combo, `entregas` trae cada premio y arriba van la última fecha y su ciudad."""
    u, _ = _rifador(db, codigo)
    _exigir_no_me_bloqueo(db, visor, u.id)
    cur = comun.cursor_de(corte, "entregas")
    q = select(Rifa).where(Rifa.rifador_id == u.id, Rifa.estado.in_(_ENTREGADAS))
    if cur:
        q = q.where(or_(Rifa.fecha_sorteo < cur["f"], and_(Rifa.fecha_sorteo == cur["f"], Rifa.codigo < cur["c"])))
    filas = list(db.scalars(q.order_by(Rifa.fecha_sorteo.desc(), Rifa.codigo.desc()).limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    resumen = tarjetas.rifas(db, filas)
    ganadores = numeros_ganadores(db, filas)
    actas = proveedores.obtener("entregas").entregadas(db, [r.id for r in filas]) if filas else {}
    items = []
    for r in filas:
        ficha = resumen[r.id]
        entregas = [
            {
                "orden": e["orden"],
                "nombre_premio": e["premio"] or r.nombre_premio,
                "entregada_en": e["entregada_en"],
                "entregada_texto": comun.fecha(e["entregada_en"]),
                "ciudad": e["ciudad"],
            }
            for e in actas.get(r.id, [])
        ]
        ultima = max(entregas, key=lambda e: e["entregada_en"], default=None)
        items.append(
            {
                "rifa_codigo": r.codigo,
                "nombre_premio": r.nombre_premio,
                "foto_url": ficha["foto_url"],
                "categoria": ficha["categoria"],
                "categoria_grupo": ficha["categoria_grupo"],
                "boleto_ganador": ganadores.get(r.id),
                "fecha_sorteo": ficha["fecha_sorteo"],
                "sorteo_texto": f"Sorteo {ficha['fecha_sorteo_texto']} · {ficha['loteria']}",
                "entregada_en": ultima["entregada_en"] if ultima else None,
                "entregada_texto": ultima["entregada_texto"] if ultima else None,
                "ciudad": ultima["ciudad"] if ultima else None,
                "lugar": ultima["ciudad"] if ultima else None,
                "entregas": entregas,
                "acta_url": None,
                "url_resultado": f"/rifas/{r.codigo}/resultado",
            }
        )
    ultimo = filas[-1] if filas else None
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": "entregas", "f": ultimo.fecha_sorteo, "c": ultimo.codigo} if ultimo else None,
        nota="Mostramos el número ganador, no el nombre de quien ganó.",
        vacio=None
        if filas or cur
        else "Todavía no ha entregado premios en Clover. Aquí verás cada entrega con su acta.",
    )


def videos_rifador(
    db: Session, visor: Usuario | None, codigo: str, persona: LugarPersona, corte: comun.Corte, todas: bool = False
) -> dict[str, Any]:
    u, _ = _rifador(db, codigo)
    _exigir_no_me_bloqueo(db, visor, u.id)
    cur = comun.cursor_de(corte, "videos_rifador")
    q = (
        select(Video)
        .join(Rifa, Rifa.id == Video.rifa_id)
        .where(
            Video.rifador_id == u.id, *orden.filtros_publicos(visor.id if visor else None, None if todas else persona)
        )
    )
    if cur:
        q = q.where(or_(Video.publicado_en < cur["p"], and_(Video.publicado_en == cur["p"], Video.codigo < cur["c"])))
    filas = list(db.scalars(q.order_by(Video.publicado_en.desc(), Video.codigo.desc()).limit(corte.limite + 1)))
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    met = metricas(db, [v.id for v in filas])
    extra = {
        v.id: {"vistas": met[v.id]["vistas"], "vistas_texto": f"{tarjetas.miles(met[v.id]['vistas'])} vistas"}
        for v in filas
    }
    ultimo = filas[-1] if filas else None
    return comun.pagina(
        _salidas(db, filas, visor, persona, extra),
        hay_mas,
        {"tipo": "videos_rifador", "p": ultimo.publicado_en, "c": ultimo.codigo} if ultimo else None,
        titulo="Videos de la rifa en venta",
    )


# ---- C21 · Mi perfil -----------------------------------------------------------------------------------------


def _intereses_nombres(db: Session, intereses: list[str] | None) -> list[dict[str, str]]:
    if not intereses:
        return []
    todas = catalogo.categorias(db, solo_usables=False)
    salida: list[dict[str, str]] = []
    vistos: set[str] = set()
    for i in intereses:
        for c in todas:
            if i == c.grupo and c.grupo not in vistos:
                salida.append({"codigo": c.grupo, "nombre": c.grupo_nombre})
                vistos.add(c.grupo)
                break
            if i == c.codigo and c.codigo not in vistos:
                salida.append({"codigo": c.codigo, "nombre": c.nombre})
                vistos.add(c.codigo)
                break
    return salida


def premios_ganados(db: Session, usuario_id: uuid.UUID, publico: bool) -> list[dict[str, Any]]:
    filas = db.execute(
        select(Boleto, Rifa)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(Boleto.titular_id == usuario_id, Boleto.estado == EstadoBoleto.GANADOR)
        .order_by(Rifa.fecha_sorteo.desc())
        .limit(20)
    ).all()
    resumen = tarjetas.rifas(db, [r for _, r in filas])
    salida = []
    for b, r in filas:
        item = {
            "rifa_codigo": r.codigo,
            "nombre_premio": r.nombre_premio,
            "numero": formato_numero(b.numero, r.cantidad_boletos),
            "linea": f"Boleto {formato_numero(b.numero, r.cantidad_boletos)} · Sorteo "
            f"{resumen[r.id]['fecha_sorteo_texto']} · {resumen[r.id]['loteria']}",
            "etiqueta": "Ganador",
            "foto_url": resumen[r.id]["foto_url"],
            "ganada_en": resumen[r.id]["fecha_sorteo"],
            "ganada_texto": f"Se la ganó el {resumen[r.id]['fecha_sorteo_texto']}",
        }
        if not publico:
            item["boleto_id"] = str(b.id)
        salida.append(item)
    return salida


def _vista_previa_seguidos(db: Session, usuario_id: uuid.UUID, visor_id: uuid.UUID | None) -> list[dict[str, Any]]:
    q = (
        select(Usuario)
        .join(Seguimiento, Seguimiento.seguido_id == Usuario.id)
        .where(Seguimiento.seguidor_id == usuario_id, Usuario.activo.is_(True))
        .order_by(Seguimiento.creado_en.desc())
        .limit(4)
    )
    if visor_id is not None:
        q = q.where(~Usuario.id.in_(relaciones.ids_bloqueados_con_sub(visor_id)))
    return [_persona(db, u, con_ciudad=visor_id is not None) for u in db.scalars(q)]


def ciudad_publica(u: Usuario, perfil: PerfilSocial | None) -> str | None:
    """La ciudad de su cuenta, si eligió mostrarla. Es texto libre: con cifras o un contacto no se publica (podría ser
    una dirección o un teléfono)."""
    ciudad = (u.ciudad or "").strip()
    if perfil is None or not perfil.mostrar_ciudad or not ciudad:
        return None
    return None if any(c.isdigit() for c in ciudad) or comun.tipo_contacto(ciudad) else ciudad


def _persona(db: Session, u: Usuario, perfil: PerfilSocial | None = None, con_ciudad: bool = False) -> dict[str, Any]:
    es_rifador = u.tiene_rol(Rol.RIFADOR) and db.get(PerfilRifador, u.id) is not None
    if es_rifador:
        pr = db.get(PerfilRifador, u.id)
        assert pr is not None
        return {
            "id": str(u.id),
            "codigo": u.codigo,
            "nombre": pr.nombre_titular,
            "tipo": "rifador",
            "ciudad": pr.ciudad,
            "es_rifador": True,
            "verificado": pr.verificado,
            "foto_url": url_foto(u, pr.foto_ref),
        }
    perfil = perfil or relaciones.perfil_de(db, u.id, crear=False)
    return {
        "id": str(u.id),
        "codigo": u.codigo,
        "nombre": perfil.alias if perfil else relaciones._alias_base(u),
        "tipo": "comprador",
        "ciudad": ciudad_publica(u, perfil) if con_ciudad else None,
        "alias": perfil.alias if perfil else None,
        "es_rifador": False,
        "verificado": False,
        "foto_url": url_foto(u, perfil.foto_ref) if perfil and perfil.mostrar_foto else None,
    }


def mi_perfil(db: Session, usuario: Usuario) -> dict[str, Any]:
    perfil = relaciones.perfil_de(db, usuario.id)
    assert perfil is not None
    db.commit()
    premios = premios_ganados(db, usuario.id, publico=False)
    return {
        "id": str(usuario.id),
        "codigo": usuario.codigo,
        "alias": perfil.alias,
        "foto_url": url_foto(usuario, perfil.foto_ref),
        "foto_ref": perfil.foto_ref,
        "ciudad": usuario.ciudad,
        "en_clover_desde": _anio(usuario),
        "nota": "Tu nombre y tus datos de contacto no se muestran en tu perfil.",
        "cifras": {
            "siguiendo": relaciones.contar_seguidos(db, usuario.id),
            "seguidores": relaciones.contar_seguidores(db, usuario.id),
            "amigos": relaciones.contar_amigos(db, usuario.id),
            "rifadores": relaciones.contar_rifadores_seguidos(db, usuario.id),
        },
        "grupos": proveedores.obtener("grupos").de_perfil(db, usuario.id, usuario.id),
        "intereses": _intereses_nombres(db, usuario.intereses),
        "intereses_vacio": None if usuario.intereses else "Todavía no elegiste intereses.",
        "siguiendo": _vista_previa_seguidos(db, usuario.id, None),
        "siguiendo_vacio": None
        if relaciones.contar_seguidos(db, usuario.id)
        else "Sigue a rifadores para ver sus rifas primero.",
        "premios": {
            "items": premios,
            "visible": perfil.mostrar_premios,
            "texto": "Visible en tu perfil"
            if perfil.mostrar_premios
            else "Solo tú lo ves. Puedes mostrarlo en tu perfil desde Privacidad.",
        }
        if premios
        else None,
        "privacidad": relaciones.privacidad(perfil),
        "editar": {
            "alias_ayuda": relaciones.TEXTO_ALIAS,
            "ciudad": "La ciudad se guarda con PATCH /usuarios/yo.",
        },
    }


def actualizar_mi_perfil(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    perfil = relaciones.perfil_de(db, usuario.id)
    assert perfil is not None
    cambios: dict[str, Any] = {}
    if "alias" in datos and datos["alias"] is not None:
        alias = relaciones.validar_alias(db, datos["alias"], usuario.id)
        if alias != perfil.alias:
            cambios["alias"] = {"antes": perfil.alias, "despues": alias}
            perfil.alias = alias
        usuario.alias = alias  # el alias es uno solo: el mismo que ve el rifador en sus ventas
    if "foto_ref" in datos:
        foto = (datos["foto_ref"] or "").strip() or None
        if foto is not None:
            if not foto.startswith(archivos.PREFIJO_REFERENCIA):
                raise ErrorClover(
                    "ARCHIVO_INVALIDO", "Sube la foto antes de guardarla.", 422, detalles={"campo": "foto_ref"}
                )
            archivos.validar_referencia(db, foto, usuario.id, {PropositoArchivo.FOTO_PERFIL})
        if foto != perfil.foto_ref:
            perfil.foto_ref = foto
            cambios["foto"] = "cambiada" if foto else "quitada"
    if cambios:
        perfil.actualizado_en = comun.ahora()
        auditoria.registrar(db, "social.perfil_actualizado", "usuario", usuario.codigo, usuario, {"cambios": cambios})
    db.commit()
    salida = mi_perfil(db, usuario)
    salida["mensaje"] = "Guardamos tu perfil." if cambios else "No había cambios para guardar."
    return salida


# ---- C22 · Perfil de otro comprador -------------------------------------------------------------------------


def _lista_natural(partes: list[str]) -> str:
    if len(partes) == 1:
        return partes[0]
    return ", ".join(partes[:-1]) + " y " + partes[-1]


def _es_comprador(visor: Usuario | None) -> bool:
    return visor is not None and visor.tiene_rol(Rol.COMPRADOR) and not visor.tiene_rol(Rol.RIFADOR)


def iniciales(alias: str) -> str:
    """«andres.m» → AM. Si solo hay una palabra («comprador.0040»), sus dos primeras letras."""
    partes = [p for p in re.split(r"[\s._-]+", alias) if p[:1].isalpha()]
    return (partes[0][0] + partes[1][0] if len(partes) > 1 else (partes[0] if partes else alias)[:2]).upper()


def _anio(u: Usuario) -> int:
    return u.creado_en.astimezone(reloj.ZONA_NEGOCIO).year


_EN_CURSO = (EstadoRifa.EN_VENTA, EstadoRifa.VENTAS_CERRADAS)


def rifas_en_curso_de(usuario_id: uuid.UUID) -> Any:
    """Subconsulta: ids de las rifas por sortear en las que la persona tiene boleto."""
    return (
        select(Boleto.rifa_id)
        .join(Rifa, Rifa.id == Boleto.rifa_id)
        .where(Boleto.titular_id == usuario_id, Boleto.estado == EstadoBoleto.VIGENTE, Rifa.estado.in_(_EN_CURSO))
        .distinct()
    )


def _va_por(db: Session, usuario_id: uuid.UUID, visor_id: uuid.UUID | None) -> dict[str, Any]:
    """«Va por estas rifas»: cuáles, nunca sus números, cuántos boletos tiene ni cuánto pagó."""
    filas = list(
        db.scalars(select(Rifa).where(Rifa.id.in_(rifas_en_curso_de(usuario_id))).order_by(Rifa.fecha_sorteo, Rifa.id))
    )
    mias = set(db.scalars(rifas_en_curso_de(visor_id))) if visor_id else set()
    resumen = tarjetas.rifas(db, filas[:20])
    ahora = reloj.ahora()
    return {
        "cantidad": len(filas),
        "en_comun": sum(1 for r in filas if r.id in mias),
        "items": [
            {
                "codigo": r.codigo,
                "nombre_premio": r.nombre_premio,
                "foto_url": resumen[r.id]["foto_url"],
                "categoria": resumen[r.id]["categoria"],
                "categoria_grupo": resumen[r.id]["categoria_grupo"],
                "fecha_sorteo": resumen[r.id]["fecha_sorteo"],
                "sorteo_texto": f"Sortea {resumen[r.id]['fecha_sorteo_texto']}"
                if r.fecha_sorteo and r.fecha_sorteo > ahora
                else "Esperando el resultado",
                "loteria": resumen[r.id]["loteria"],
                "en_venta": resumen[r.id]["en_venta"],
                "tu_tambien": r.id in mias,
            }
            for r in filas[:20]
        ],
        "nota": "Nunca se ven sus números ni cuánto gasta.",
    }


def _texto_en_comun(grupos: int, rifas: int) -> str | None:
    partes = []
    if grupos:
        partes.append(f"{grupos} grupo" + ("s" if grupos != 1 else ""))
    if rifas:
        partes.append(f"{rifas} rifa" + ("s" if rifas != 1 else ""))
    return f"Tienen en común {_lista_natural(partes)}" if partes else None


def salida_comprador(
    db: Session, u: Usuario, perfil: PerfilSocial, visor: Usuario | None, con_sesion: bool | None = None
) -> dict[str, Any]:
    """Lo que `visor` ve de `u`. Lo que la persona no muestra llega en null (la pantalla pinta «–»).

    Su ciudad, sus grupos y sus rifas son para otros compradores: sin sesión, y para un rifador, también van en null.
    `con_sesion` es para «Ver cómo te ven»."""
    if con_sesion is None:
        con_sesion = _es_comprador(visor)
    visor_id = visor.id if visor else None
    muestra = ["su alias"]
    salida: dict[str, Any] = {
        "id": str(u.id),
        "codigo": u.codigo,
        "alias": perfil.alias,
        "iniciales": iniciales(perfil.alias),
        "es_rifador": False,
        "en_clover_desde": _anio(u),
        "seguidores": relaciones.contar_seguidores(db, u.id),
        "foto_url": None,
        "ciudad": None,
        "intereses": None,
        "siguiendo": None,
        "premios": None,
        "grupos": None,
        "rifas": None,
        "en_comun": None,
    }
    if perfil.mostrar_foto and perfil.foto_ref:
        salida["foto_url"] = url_foto(u, perfil.foto_ref)
        muestra.append("su foto")
    if perfil.mostrar_ciudad and con_sesion:
        salida["ciudad"] = ciudad_publica(u, perfil)
        muestra.append("su ciudad")
    if perfil.mostrar_intereses:
        salida["intereses"] = _intereses_nombres(db, u.intereses)
        muestra.append("sus intereses")
    if perfil.mostrar_siguiendo:
        salida["siguiendo"] = {
            "cantidad": relaciones.contar_seguidos(db, u.id),
            "primeros": _vista_previa_seguidos(db, u.id, visor_id),
        }
        muestra.append("a quién sigue")
    grupos_en_comun = 0
    if perfil.mostrar_grupos and con_sesion:
        proveedor = proveedores.obtener("grupos")
        lista = proveedor.de_perfil(db, u.id, visor_id)
        salida["grupos"] = {"cantidad": len(lista), "items": lista}
        grupos_en_comun = proveedor.en_comun(db, visor_id, u.id) if visor_id and visor_id != u.id else 0
        muestra.append("sus grupos")
    if perfil.mostrar_rifas and con_sesion:
        salida["rifas"] = _va_por(db, u.id, visor_id)
        muestra.append("las rifas en las que va")
    if perfil.mostrar_premios:
        salida["premios"] = premios_ganados(db, u.id, publico=True)
        muestra.append("sus premios")
    if visor_id and visor_id != u.id and (salida["grupos"] or salida["rifas"]):
        rifas_en_comun = salida["rifas"]["en_comun"] if salida["rifas"] else 0
        salida["en_comun"] = {
            "grupos": grupos_en_comun if salida["grupos"] else None,
            "rifas": rifas_en_comun if salida["rifas"] else None,
            "texto": _texto_en_comun(grupos_en_comun, rifas_en_comun),
        }
    salida["nota_privacidad"] = f"{perfil.alias} eligió mostrar solo {_lista_natural(muestra)}."
    salida["lo_sigo"] = bool(visor_id and relaciones.sigue_a(db, visor_id, u.id))
    salida["me_sigue"] = bool(visor_id and relaciones.sigue_a(db, u.id, visor_id))
    salida["es_amigo"] = bool(visor_id and relaciones.son_amigos(db, visor_id, u.id))
    no_escribe = relaciones.texto_no_escribe(db, perfil.alias, visor_id, u.id)
    salida["puede_escribirle"] = no_escribe is None
    salida["texto_no_escribe"] = no_escribe
    # «solicitud»: le puede mandar un mensaje y la persona decide si lo acepta.
    salida["como_escribirle"] = relaciones.como_escribir(db, visor_id, u.id) if visor_id else "no"
    salida["bloqueado_por_mi"] = False
    return salida


def perfil_comprador(db: Session, visor: Usuario | None, alias: str) -> dict[str, Any]:
    perfil = relaciones.perfil_por_alias(db, alias)
    if perfil is None and visor is not None:  # sin sesión no: ese alias sale del código de la cuenta
        perfil = relaciones.estrenar_perfil(db, alias)
    if perfil is None:
        raise _no_disponible()
    u = db.get(Usuario, perfil.usuario_id)
    if not comun.activo(u):
        raise _no_disponible()
    assert u is not None
    if relaciones.solo_del_panel(u):
        raise _no_disponible()
    if u.tiene_rol(Rol.RIFADOR) and db.get(PerfilRifador, u.id) is not None:
        return {"codigo": u.codigo, "es_rifador": True, "url_perfil": f"/rifadores/{u.codigo}/perfil"}
    if visor is not None and visor.id != u.id:
        if relaciones.bloqueo_de(db, u.id, visor.id):
            raise _no_disponible()
        if relaciones.bloqueo_de(db, visor.id, u.id):
            return {
                "codigo": u.codigo,
                "alias": perfil.alias,
                "iniciales": iniciales(perfil.alias),
                "bloqueado_por_mi": True,
                "texto_bloqueo": f"Bloqueaste a {perfil.alias}. No puede escribirte ni ver tu perfil.",
            }
    return salida_comprador(db, u, perfil, visor)


def vista_publica(db: Session, usuario: Usuario) -> dict[str, Any]:
    perfil = relaciones.perfil_de(db, usuario.id)
    assert perfil is not None
    db.commit()
    return {
        **salida_comprador(db, usuario, perfil, None, con_sesion=True),
        "franja": "Así te ven otros compradores",
        "puede_escribirle": None,
        "texto_no_escribe": None,
        "como_escribirle": None,
    }


# ---- Fotos ------------------------------------------------------------------------------------------------


def referencia_foto(db: Session, visor: Usuario | None, codigo: str) -> str:
    u = comun.usuario_por_codigo(db, codigo)
    if visor is not None and visor.id != u.id and relaciones.bloqueo_de(db, u.id, visor.id):
        raise _no_disponible()
    pr = db.get(PerfilRifador, u.id) if u.tiene_rol(Rol.RIFADOR) else None
    if pr is not None and pr.foto_ref and pr.foto_ref.startswith(archivos.PREFIJO_REFERENCIA):
        return pr.foto_ref
    perfil = relaciones.perfil_de(db, u.id, crear=False)
    if perfil is None or not perfil.foto_ref:
        raise NoEncontrado("Este perfil no tiene foto.", "FOTO_NO_ENCONTRADA")
    if visor is not None and visor.id == u.id:
        return perfil.foto_ref
    if not perfil.mostrar_foto:
        raise NoEncontrado("Este perfil no tiene foto.", "FOTO_NO_ENCONTRADA")
    return perfil.foto_ref


def referencia_foto_panel(db: Session, codigo: str) -> str:
    """La que ve el equipo de Clover: la de quien rifa y, si no tiene, la de su cuenta, aunque no la muestre a otros."""
    u = comun.usuario_por_codigo(db, codigo)
    pr = db.get(PerfilRifador, u.id)
    perfil = relaciones.perfil_de(db, u.id, crear=False)
    for ref in (pr and pr.foto_ref, perfil and perfil.foto_ref):
        if ref and ref.startswith(archivos.PREFIJO_REFERENCIA):
            return ref
    raise NoEncontrado("Este perfil no tiene foto.", "FOTO_NO_ENCONTRADA")


# ---- Seguidores, seguidos, bloqueados ----------------------------------------------------------------------


TIPOS_PERSONA = ("comprador", "rifador")


def _de_tipo(base: Any, tipo: str | None) -> Any:
    if tipo is None:
        return base
    if tipo not in TIPOS_PERSONA:
        raise ErrorClover("FILTRO_INVALIDO", "Elige «comprador» o «rifador».", 422)
    es_comprador = comun.es_comprador_sql()
    return base.where(es_comprador if tipo == "comprador" else ~es_comprador)


def marcas(db: Session, visor_id: uuid.UUID | None, ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, bool]]:
    """`lo_sigo` y `me_sigue` de cada persona frente a quien mira."""
    if visor_id is None or not ids:
        return {i: {"lo_sigo": False, "me_sigue": False} for i in ids}
    sigo = set(
        db.scalars(
            select(Seguimiento.seguido_id).where(Seguimiento.seguidor_id == visor_id, Seguimiento.seguido_id.in_(ids))
        )
    )
    me_siguen = set(
        db.scalars(
            select(Seguimiento.seguidor_id).where(Seguimiento.seguido_id == visor_id, Seguimiento.seguidor_id.in_(ids))
        )
    )
    return {i: {"lo_sigo": i in sigo, "me_sigue": i in me_siguen} for i in ids}


def _lista_personas(
    db: Session, visor: Usuario | None, base: Any, columna_persona: Any, corte: comun.Corte, tipo: str, vacio: str
) -> dict[str, Any]:
    cur = comun.cursor_de(corte, tipo)
    q = base.where(Usuario.activo.is_(True), Usuario.eliminado_en.is_(None))
    if visor is not None:
        q = q.where(~columna_persona.in_(relaciones.ids_bloqueados_con_sub(visor.id)))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    if cur:
        q = q.where(
            or_(
                Seguimiento.creado_en < cur["t"],
                and_(Seguimiento.creado_en == cur["t"], columna_persona < uuid.UUID(cur["i"])),
            )
        )
    filas = db.execute(q.order_by(Seguimiento.creado_en.desc(), columna_persona.desc()).limit(corte.limite + 1)).all()
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    marca = marcas(db, visor.id if visor else None, [f.Usuario.id for f in filas])
    yo_rifador = bool(visor and relaciones.es_rifador(db, visor.id))
    items = []
    for f in filas:
        persona = _persona(db, f.Usuario, con_ciudad=_es_comprador(visor))
        m = marca[f.Usuario.id]
        items.append(
            {
                **persona,
                **m,
                "es_amigo": m["lo_sigo"] and m["me_sigue"] and not persona["es_rifador"] and not yo_rifador,
                "es_yo": bool(visor and visor.id == f.Usuario.id),
            }
        )
    ultimo = filas[-1] if filas else None
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": tipo, "t": ultimo.creado_en, "i": str(ultimo.Usuario.id)} if ultimo else None,
        total=total,
        vacio=None if total else vacio,
    )


def seguidores(
    db: Session, visor: Usuario, codigo: str, corte: comun.Corte, tipo: str | None = None, sin_seguir: bool = False
) -> dict[str, Any]:
    """`sin_seguir`: solo quienes me siguen y yo no sigo («Te siguen · Seguir también»)."""
    u = comun.usuario_por_codigo(db, codigo)
    if visor.id != u.id:
        raise ErrorClover("LISTA_PRIVADA", "Solo tú ves quién te sigue. Los demás ven la cifra.", 403)
    base = (
        select(Usuario, Seguimiento.creado_en)
        .join(Seguimiento, Seguimiento.seguidor_id == Usuario.id)
        .where(Seguimiento.seguido_id == u.id)
    )
    if sin_seguir:
        base = base.where(~relaciones.lo_sigo_sql(u.id))
    return _lista_personas(
        db, visor, _de_tipo(base, tipo), Usuario.id, corte, "seguidores", "Todavía no te sigue nadie."
    )


def _base_seguidos(usuario_id: uuid.UUID) -> Any:
    return (
        select(Usuario, Seguimiento.creado_en)
        .join(Seguimiento, Seguimiento.seguido_id == Usuario.id)
        .where(Seguimiento.seguidor_id == usuario_id)
    )


def seguidos(
    db: Session, visor: Usuario | None, codigo: str, corte: comun.Corte, tipo: str | None = None
) -> dict[str, Any]:
    u = comun.usuario_por_codigo(db, codigo)
    if visor is None or visor.id != u.id:
        if visor is not None and relaciones.bloqueo_de(db, u.id, visor.id):
            raise _no_disponible()
        perfil = relaciones.perfil_de(db, u.id, crear=False)
        if perfil is None or not perfil.mostrar_siguiendo:
            raise ErrorClover("LISTA_PRIVADA", "Esta persona no muestra a quién sigue.", 403)
    return _lista_personas(
        db, visor, _de_tipo(_base_seguidos(u.id), tipo), Usuario.id, corte, "seguidos", "Todavía no sigue a nadie."
    )


def amigos(db: Session, usuario: Usuario, corte: comun.Corte) -> dict[str, Any]:
    """Compradores que se siguen los dos: se escriben directo y se invitan a grupos. Solo la ve cada quien."""
    base = _base_seguidos(usuario.id).where(relaciones.me_sigue_sql(usuario.id))
    if relaciones.es_rifador(db, usuario.id):
        base = base.where(false())
    return _lista_personas(
        db,
        usuario,
        _de_tipo(base, "comprador"),
        Usuario.id,
        corte,
        "amigos",
        "Son amigos cuando los dos se siguen. Se escriben directo y se invitan a grupos.",
    )


def bloqueados(db: Session, usuario: Usuario, corte: comun.Corte) -> dict[str, Any]:
    from app.modulos.social_contenido.modelos import Bloqueo

    cur = comun.cursor_de(corte, "bloqueados")
    q = (
        select(Usuario, Bloqueo.creado_en)
        .join(Bloqueo, Bloqueo.bloqueado_id == Usuario.id)
        .where(Bloqueo.bloqueador_id == usuario.id)
    )
    if cur:
        q = q.where(
            or_(Bloqueo.creado_en < cur["t"], and_(Bloqueo.creado_en == cur["t"], Usuario.id < uuid.UUID(cur["i"])))
        )
    filas = db.execute(q.order_by(Bloqueo.creado_en.desc(), Usuario.id.desc()).limit(corte.limite + 1)).all()
    hay_mas = len(filas) > corte.limite
    filas = filas[: corte.limite]
    items = [
        {
            **_persona(db, f.Usuario),
            "accion": "desbloquear",
            "bloqueado_en": f.creado_en,
            "desde_texto": f"Desde el {comun.fecha(f.creado_en)}",
        }
        for f in filas
    ]
    ultimo = filas[-1] if filas else None
    total = db.scalar(select(func.count()).select_from(Bloqueo).where(Bloqueo.bloqueador_id == usuario.id)) or 0
    return comun.pagina(
        items,
        hay_mas,
        {"tipo": "bloqueados", "t": ultimo.creado_en, "i": str(ultimo.Usuario.id)} if ultimo else None,
        total=total,
        titulo=f"Bloqueados · {total}",
        vacio=None if total else "No has bloqueado a nadie.",
        ayuda="Las personas bloqueadas no pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.",
    )
