"""Los textos legales de cada país los carga el equipo y no se publican hasta que otra persona anota quién los revisó.

    cargar(db, actor, pais, datos) -> TextoLegal                          # sin publicar
    revisar(db, actor, pais, texto_id, abogado, tarjeta) -> TextoLegal    # lo publica; repetir no cambia nada
    listar(db, pais) -> list[TextoLegal]
    que_falta(db, paises) -> {codigo: [{clave, texto, listo}]}            # para abrir el país

Clover no escribe las leyes de otro país: aquí entra el texto que redacta su abogado. Una traducción lleva la versión
del texto que vale; si se corrige antes de publicarla, reemplaza a la anterior.
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.modulos.acceso.modelos import Usuario
from app.modulos.auditoria import servicio as auditoria
from app.modulos.internacional import servicio, textos
from app.modulos.internacional.modelos import Pais, TextoLegal

NOMBRES = {
    "terminos": "Términos y condiciones",
    "terminos-rifadores": "Términos de rifadores",
    "politica-datos": "Política de datos",
}


def _de(db: Session, pais: str, clave: str, idioma: str) -> list[TextoLegal]:
    q = select(TextoLegal).where(TextoLegal.pais == pais, TextoLegal.clave == clave, TextoLegal.idioma == idioma)
    return list(db.scalars(q.order_by(TextoLegal.vigente_desde.desc(), TextoLegal.creado_en.desc())))


def _pais(db: Session, codigo: str) -> Pais:
    """Con candado: dos cargas a la vez no se quedan con la misma versión."""
    pais = servicio.pais(db, codigo)
    db.refresh(pais, with_for_update=True)
    return pais


def _anotar(db: Session, accion: str, t: TextoLegal, actor: Usuario) -> None:
    datos = {"clave": t.clave, "pais": t.pais, "idioma": t.idioma, "version": t.version, "huella": t.huella}
    auditoria.registrar(db, f"texto_legal.{accion}", "texto_legal", t.id, actor, datos)


def cargar(db: Session, actor: Usuario, codigo: str, datos: dict[str, Any]) -> TextoLegal:
    pais = _pais(db, codigo)
    clave, idioma, hoy = datos["clave"], datos["idioma"], reloj.hoy_bogota()
    desde = datos.get("vigente_desde") or hoy
    if desde < hoy:
        raise ErrorClover("FECHA_PASADA", "Elige desde hoy en adelante.", 422, detalles={"campo": "vigente_desde"})
    titulo = datos["titulo"].strip()
    contenido = {k: [[p["titulo"].strip(), p["texto"].strip()] for p in datos[k]] for k in ("corto", "puntos")}
    huella = textos.huella(titulo, contenido)
    ya = _de(db, pais.codigo, clave, idioma)
    if any(t.huella == huella for t in ya):
        raise Conflicto("TEXTO_IGUAL", "Ese mismo texto ya está cargado.")
    version = desde.isoformat()
    if idioma == pais.idioma_legal:
        usadas = {t.version for t in ya}
        n = 2
        while version in usadas:
            version, n = f"{desde.isoformat()}-{n}", n + 1
    else:
        original = next(iter(_de(db, pais.codigo, clave, pais.idioma_legal)), None)
        if original is None:
            raise Conflicto("FALTA_EL_ORIGINAL", "Primero carga el texto en el idioma legal del país.")
        version, desde = original.version, original.vigente_desde
        anterior = next((t for t in ya if t.version == version), None)
        if anterior is not None and anterior.publicado:
            raise Conflicto("TRADUCCION_PUBLICADA", "Esa versión ya tiene su traducción publicada.")
        if anterior is not None:
            _anotar(db, "reemplazado", anterior, actor)
            db.delete(anterior)
            db.flush()
    t = TextoLegal(
        id=uuid.uuid4(),
        clave=clave,
        pais=pais.codigo,
        idioma=idioma,
        version=version,
        titulo=titulo,
        contenido=contenido,
        huella=huella,
        revision="por_revisar",
        vigente_desde=desde,
        publicado=False,
        cargado_por=actor.id,
    )
    db.add(t)
    db.flush()
    _anotar(db, "cargado", t, actor)
    db.commit()
    return t


def revisar(db: Session, actor: Usuario, codigo: str, texto_id: uuid.UUID, abogado: str, tarjeta: str) -> TextoLegal:
    pais = _pais(db, codigo)
    t = db.get(TextoLegal, texto_id, populate_existing=True)
    if t is None or t.pais != pais.codigo or t.cargado_por is None:
        raise NoEncontrado("No encontramos ese texto.", "TEXTO_NO_ENCONTRADO")
    if t.publicado:
        return t
    if t.cargado_por == actor.id:
        raise Conflicto("MISMA_PERSONA", "Tú cargaste este texto. La revisión la anota otra persona.")
    t.revision, t.publicado = "revisado", True
    t.abogado, t.tarjeta_profesional = abogado.strip(), tarjeta.strip()
    t.revisado_por, t.revisado_en = actor.id, reloj.ahora()
    t.vigente_desde = max(t.vigente_desde, reloj.hoy_bogota())  # nadie lo pudo leer antes
    _anotar(db, "revisado", t, actor)
    db.commit()
    return t


def listar(db: Session, codigo: str) -> list[TextoLegal]:
    q = select(TextoLegal).where(TextoLegal.pais == servicio.pais(db, codigo).codigo)
    orden = (TextoLegal.clave, TextoLegal.idioma, TextoLegal.vigente_desde.desc(), TextoLegal.creado_en.desc())
    return list(db.scalars(q.order_by(*orden)))


def que_falta(db: Session, paises: list[Pais]) -> dict[str, list[dict[str, Any]]]:
    """Lo que necesita cada país para abrir, y qué ya está."""
    q = select(TextoLegal.pais, TextoLegal.clave, TextoLegal.idioma, TextoLegal.publicado, TextoLegal.revision)
    filas = {tuple(f) for f in db.execute(q)}
    salida = {}
    for p in paises:
        cosas = [{"clave": "autoridad", "texto": "Autoridad que vigila las rifas", "listo": p.autoridad is not None}]
        for clave in textos.CLAVES:
            suyos = {(pub, rev) for pais, c, i, pub, rev in filas if (pais, c, i) == (p.codigo, clave, p.idioma_legal)}
            listo = (True, "revisado") in suyos
            nota = "" if listo else " · falta la revisión de un abogado" if suyos else " · falta el texto"
            cosas.append({"clave": clave, "texto": NOMBRES[clave] + nota, "listo": listo})
        reglas = "Reglas del país: límites, impuestos, loterías y quién autoriza"
        cosas.append({"clave": "reglas", "texto": reglas, "listo": p.codigo in servicio.CON_REGLAS})
        salida[p.codigo] = cosas
    return salida
