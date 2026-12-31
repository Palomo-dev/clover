"""Dónde está quien compra o quien mira (códigos DANE), para saber qué rifas le venden.

Contrato público:
    de_compra(db, usuario, ubicacion, reserva_id=None) -> LugarPersona   la ubicación del dispositivo si vino; si no,
        la que dejó al reservar; si no, el municipio de su registro
    de_consulta(db, usuario, municipio, departamento) -> LugarPersona    lo que dice la consulta; si no, su registro

El lugar es una aproximación mientras no se carguen los límites oficiales (ver `municipios.ubicar`).
"""

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import Usuario
from app.modulos.jugadores import municipios
from app.modulos.jugadores.modelos import DatosJugador, Municipio, UbicacionCompra


@dataclass(frozen=True)
class LugarPersona:
    municipio: Municipio | None = None
    departamento: str | None = None  # código de 2 cifras; se puede saber sin el municipio
    origen: str = "desconocido"  # dispositivo | reserva | registro | consulta | desconocido
    fuera_del_pais: bool = False  # solo cuando es seguro (límites oficiales o fuera del recuadro de Colombia)

    @property
    def codigos(self) -> list[str]:
        """Los códigos con que una rifa puede cubrir a esta persona: su municipio y su departamento."""
        return [c for c in (self.municipio.codigo if self.municipio else None, self.departamento) if c]

    def salida(self) -> dict[str, Any]:
        m = self.municipio
        return {
            "municipio": m.codigo if m else None,
            "municipio_nombre": municipios.nombre_propio(m.nombre) if m else None,
            "departamento": self.departamento,
            "departamento_nombre": municipios.nombre_propio(m.departamento) if m else None,
            "origen": self.origen,
        }


DESCONOCIDO = LugarPersona()


def _en_municipio(m: Municipio | None, origen: str) -> LugarPersona:
    return LugarPersona(m, m.departamento_codigo, origen) if m else DESCONOCIDO


def _de_registro(db: Session, usuario: Usuario | None) -> LugarPersona:
    if usuario is None:
        return DESCONOCIDO
    suyo = select(Municipio).join(DatosJugador, DatosJugador.municipio == Municipio.codigo)
    return _en_municipio(db.scalar(suyo.where(DatosJugador.usuario_id == usuario.id)), "registro")


def de_compra(
    db: Session, usuario: Usuario | None, ubicacion: dict[str, Any] | None, reserva_id: uuid.UUID | None = None
) -> LugarPersona:
    if ubicacion is not None:
        from app.modulos.jugadores import servicio

        u = servicio.ubicar_punto(db, float(ubicacion["latitud"]), float(ubicacion["longitud"]))
        if u.municipio is not None:
            return _en_municipio(u.municipio, "dispositivo")
        return LugarPersona(origen="dispositivo", fuera_del_pais=u.en_colombia is False)
    if reserva_id is not None:
        codigo = db.scalar(
            select(UbicacionCompra.municipio)
            .where(UbicacionCompra.reserva_id == reserva_id, UbicacionCompra.etapa == "reserva")
            .order_by(UbicacionCompra.registrada_en.desc())
            .limit(1)
        )
        if codigo:
            return _en_municipio(db.get(Municipio, codigo), "reserva")
    return _de_registro(db, usuario)


def de_consulta(db: Session, usuario: Usuario | None, municipio: str | None, departamento: str | None) -> LugarPersona:
    codigo = (municipio or "").strip()
    if codigo:
        return _en_municipio(municipios.obtener(db, codigo), "consulta")
    d = (departamento or "").strip()
    if d:
        if len(d) != 2 or not d.isdigit():
            raise ErrorClover(
                "DEPARTAMENTO_INVALIDO", "El departamento va con su código DANE de 2 cifras (05, 11…).", 422
            )
        return LugarPersona(departamento=d, origen="consulta")
    return _de_registro(db, usuario)
