"""R19 · Perfil público del rifador: lo que ven los compradores (C19).

Contrato:
    ver(db, usuario) -> dict
    actualizar(db, usuario, datos) -> dict      # descripción, foto y ciudad; hace commit
    ciudad_de_cedula(db, usuario) -> str | None # para proponerla; no se guarda sola

El rifador edita la descripción, la foto y la ciudad. La insignia, las rifas realizadas, los premios
entregados, los seguidores y «En Clover desde» los pone el sistema.
"""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import proveedores, reloj
from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.archivos import servicio as archivos
from app.modulos.archivos.modelos import PropositoArchivo
from app.modulos.auditoria import servicio as auditoria
from app.modulos.identidad import comparar, lectura
from app.modulos.jugadores import municipios
from app.modulos.rifadores import cifras, lecturas
from app.modulos.rifadores.modelos import PerfilRifador, VerificacionIdentidad
from app.modulos.rifadores.servicio import perfil_de
from app.modulos.social_contenido import relaciones

# Largo de las columnas (técnico, no regla del negocio).
DESCRIPCION_MAXIMO = 600
CIUDAD_MAXIMO = 80

TEXTO_INSIGNIA_ACTIVA = (
    "Clover la pone cuando apruebas la verificación de identidad y la quita si la verificación deja de estar "
    "vigente. No la puedes editar ni quitar desde aquí."
)
TEXTO_INSIGNIA_INACTIVA = "Tu verificación necesita una actualización. La insignia vuelve cuando Clover la apruebe."
TEXTO_CIFRAS = "Estas cifras las calcula Clover con tus rifas cerradas y tus actas de entrega."

# Datos de contacto en la descripción (R19 «Errores de formulario»): 7 o más cifras seguidas (con espacios
# o guiones entre ellas; los puntos no, para no confundir un precio como 32.000.000) y enlaces o correos.
_RE_TELEFONO = re.compile(r"(?:\+?\d[\s\-]?){7,}")
_RE_ENLACE = re.compile(
    r"(https?://|www\.|\S+@\S+\.\w+|\b[\w-]+\.(?:com|co|net|org|io|me|ly|info|store|shop)\b)", re.IGNORECASE
)


def _cumplimiento(cuantos: int, total: int, texto: str) -> dict[str, Any] | None:
    """null si no hay nada que contar: «0 de 0» no dice nada de quien apenas empieza."""
    return {"cuantos": cuantos, "total": total, "texto": f"{cuantos} de {total} {texto}"} if total else None


def cumplimiento(db: Session, rifador_id: Any) -> dict[str, Any]:
    """Premios que entregó dentro del plazo y reclamos de quienes compraron que ya tienen respuesta."""
    entregas = proveedores.obtener("entregas").a_tiempo(db, rifador_id)
    reclamos = proveedores.obtener("asuntos_abiertos").reclamos_resueltos(db, rifador_id) or {}
    return {
        "entregas_a_tiempo": _cumplimiento(entregas["a_tiempo"], entregas["total"], "a tiempo"),
        "reclamos_resueltos": _cumplimiento(reclamos.get("resueltos", 0), reclamos.get("total", 0), "resueltos"),
    }


def _salida(db: Session, perfil: PerfilRifador) -> dict[str, Any]:
    desde = perfil.creado_en.astimezone(reloj.ZONA_NEGOCIO)
    return {
        "nombre_publico": perfil.nombre_titular,
        "descripcion": perfil.descripcion,
        "foto_ref": perfil.foto_ref,
        "ciudad": perfil.ciudad,
        "verificado": perfil.verificado,
        "insignia": {
            "activa": perfil.verificado,
            "texto": "Rifador verificado",
            "etiqueta": "Activa" if perfil.verificado else "Inactiva",
            "explicacion": TEXTO_INSIGNIA_ACTIVA if perfil.verificado else TEXTO_INSIGNIA_INACTIVA,
        },
        "rifas_realizadas": cifras.realizadas(db, perfil),
        "premios_entregados": cifras.entregados(db, perfil),
        **cumplimiento(db, perfil.usuario_id),
        "regalos": proveedores.obtener("regalos").resumen(db, perfil.usuario_id),
        "en_clover_desde": f"{desde:%m/%Y}",
        "en_clover_desde_en": desde,
        "linea": " · ".join(x for x in (perfil.ciudad, f"En Clover desde {desde:%m/%Y}") if x),
        "cifras_pie": TEXTO_CIFRAS,
        "seguidores": relaciones.contar_seguidores(db, perfil.usuario_id),
        "editables": ["descripcion", "foto_ref", "ciudad"],
    }


def ver(db: Session, usuario: Usuario) -> dict[str, Any]:
    return _salida(db, perfil_de(db, usuario.id))


def ciudad_de_cedula(db: Session, usuario: Usuario) -> str | None:
    """Donde se expidió la cédula que envió para verificarse. Es solo una propuesta: puede vivir en otra ciudad.
    None si no hay fotos, no se leyó o el lector no es el propio (uno simulado inventaría el dato)."""
    if not lecturas.lee_de_verdad():
        return None
    fotos = db.execute(
        select(VerificacionIdentidad.cedula_frente_ref, VerificacionIdentidad.cedula_reverso_ref)
        .where(VerificacionIdentidad.rifador_id == usuario.id)
        .order_by(VerificacionIdentidad.enviada_en.desc())
        .limit(1)
    ).one_or_none()
    if fotos is None or not fotos[0] or not fotos[1]:
        return None
    try:
        juntas = comparar.juntar(db, usuario, fotos[0], fotos[1], None)
        db.commit()  # leer la cédula toma unos segundos: no se deja una transacción abierta
        cedula = lectura.leer([juntas.frente, juntas.respaldo], reloj.hoy_bogota())
    except ErrorClover:
        return None
    dato = cedula.datos.get("expedicion_municipio")
    if dato is None or not municipios.existe(db, dato.valor):
        return None
    return municipios.nombre_propio(municipios.obtener(db, dato.valor).nombre.split(",")[0])  # «Bogotá, D.C.»


def _error(codigo: str, mensaje: str, campo: str) -> ErrorClover:
    return ErrorClover(codigo, mensaje, 422, {"campo": campo})


def _descripcion(valor: str | None) -> str | None:
    texto = (valor or "").strip()
    if not texto:
        return None
    if len(texto) > DESCRIPCION_MAXIMO:
        raise _error(
            "DESCRIPCION_LARGA", f"Máximo {DESCRIPCION_MAXIMO} caracteres. Llevas {len(texto)}.", "descripcion"
        )
    if _RE_TELEFONO.search(texto):
        raise _error(
            "DESCRIPCION_CON_TELEFONO",
            "Quita el número de teléfono. Los datos de contacto no se publican en Clover.",
            "descripcion",
        )
    if _RE_ENLACE.search(texto):
        raise _error("DESCRIPCION_CON_ENLACE", "Quita el enlace. Tu perfil no puede llevar enlaces.", "descripcion")
    return texto


def actualizar(db: Session, usuario: Usuario, datos: dict[str, Any]) -> dict[str, Any]:
    """PATCH: solo cambia los campos que llegan. `foto_ref` vacío o null quita la foto."""
    perfil = perfil_de(db, usuario.id, bloquear=True)
    cambios: dict[str, Any] = {}
    if "descripcion" in datos:
        nueva = _descripcion(datos["descripcion"])
        if nueva != perfil.descripcion:
            perfil.descripcion = nueva
            cambios["descripcion"] = len(nueva or "")
    if "ciudad" in datos:
        ciudad = re.sub(r"\s+", " ", datos["ciudad"] or "").strip() or None
        if ciudad and len(ciudad) > CIUDAD_MAXIMO:
            raise _error("CIUDAD_LARGA", f"Máximo {CIUDAD_MAXIMO} caracteres.", "ciudad")
        if ciudad != perfil.ciudad:
            perfil.ciudad = ciudad
            cambios["ciudad"] = ciudad
    if "foto_ref" in datos:
        foto = (datos["foto_ref"] or "").strip() or None
        if foto is not None:
            archivos.validar_referencia(db, foto, usuario.id, {PropositoArchivo.FOTO_PERFIL})
        if foto != perfil.foto_ref:
            perfil.foto_ref = foto
            cambios["foto"] = "cambiada" if foto else "quitada"
    if cambios:
        auditoria.registrar(
            db, "rifador.perfil_publico_actualizado", "rifador", perfil.usuario_id, usuario, {"cambios": cambios}
        )
    db.commit()
    db.refresh(perfil)
    salida = _salida(db, perfil)
    salida["mensaje"] = "Guardamos tu perfil." if cambios else "No había cambios para guardar."
    return salida
