"""Ensayo: enciende la identidad (ya aprobaba sola) y las fotos (para que las novedades de prueba no se queden sin foto)
y deja las demás áreas en observación. Encola lo que está en revisión para que el panel tenga casos. Idempotente."""

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.modulos.catalogo.modelos import Parametro
from app.modulos.revision_automatica import motor, parametros
from app.modulos.revision_automatica.modelos import Area, CambioArea, Modo, Revision
from app.modulos.rifas import premios
from app.modulos.rifas.modelos import EstadoPremio, EstadoRifa, Rifa
from app.modulos.social_contenido.modelos import EstadoVideo, Video


def ensayo(db: Session) -> list[str]:
    for area in (Area.IDENTIDAD, Area.FOTOS):
        param = db.get(Parametro, parametros.clave_modo(area))
        tocada = db.scalar(select(exists().where(CambioArea.area == area)))
        if param is not None and param.valor == Modo.OBSERVACION and not tocada:
            param.valor = str(Modo.ENCENDIDA)

    def falta(area: Area, objeto_id: object) -> bool:
        return not db.scalar(select(exists().where(Revision.area == area, Revision.objeto_id == str(objeto_id))))

    n = 0
    for v in db.scalars(select(Video).where(Video.estado == EstadoVideo.EN_REVISION)):
        if falta(Area.VIDEOS, v.id):
            n += motor.encolar(db, Area.VIDEOS, str(v.id), v.codigo, "Video de muestra", v.rifador_id) is not None
    for r in db.scalars(select(Rifa).where(Rifa.estado == EstadoRifa.EN_REVISION)):
        for p in premios.de_rifa(db, r.id):
            if p.estado != EstadoPremio.APROBADO and falta(Area.PAPELES, p.id):
                codigo = f"{r.codigo}-{p.orden}" if r.es_combo else r.codigo
                motor.encolar(db, Area.PAPELES, str(p.id), codigo, p.nombre, r.rifador_id)
                n += 1
        if falta(Area.RIFAS, r.id):
            motor.encolar(db, Area.RIFAS, str(r.id), r.codigo, r.nombre_premio, r.rifador_id)
            n += 1
    db.commit()
    return [f"Revisión automática: identidad y fotos encendidas, lo demás en observación; {n} casos en la fila"]
