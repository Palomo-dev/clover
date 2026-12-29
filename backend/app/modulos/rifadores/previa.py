"""R2 · Revisar los datos del registro ANTES de enviar el código, para no perder el formulario.

    validar(db, datos) -> {"puede_seguir", "campos", "aviso"}      # sin sesión y sin guardar nada

La ruta es pública, así que no puede servir para averiguar quién tiene cuenta:
- Un formato malo o un dígito de verificación equivocado se dice junto al campo: no revela nada.
- Un NIT o una cédula que ya tienen cuenta dan un solo mensaje, sin decir cuál de los datos fue, y solo cuando todo lo
  demás está bien escrito.
- Un correo o un celular que ya tienen cuenta NO se dicen. No hace falta: el código le llega a su dueño y lo entra a su
  cuenta de siempre. `aviso` es la misma frase en todos los casos.
- Tope de consultas por dirección IP (en la ruta).

Con la sesión abierta, `servicio.registrar` vuelve a revisar todo.
"""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.acceso import servicio as acceso
from app.modulos.acceso.modelos import Canal
from app.modulos.acceso.servicio import normalizar_destino
from app.modulos.rifadores.modelos import EstadoVerificacion, PerfilRifador, TipoPersona

AVISO = "Si ya tienes cuenta, el código te lleva a ella."


def cedula_ocupada(db: Session, cedula: str, salvo: Any = None) -> bool:
    """Otra persona natural ya verificó su identidad con esta cédula. Sin verificar no cuenta: si no, bastaría con
    escribir la cédula de alguien para dejarlo por fuera. En una empresa la cédula es del representante legal, que sí
    puede representar a varias. Una cuenta bloqueada tampoco cuenta: si suplantó a alguien, esa persona sí entra."""
    q = select(PerfilRifador.usuario_id).where(
        PerfilRifador.documento_numero == cedula,
        PerfilRifador.tipo_persona == TipoPersona.NATURAL,
        PerfilRifador.estado_verificacion == EstadoVerificacion.APROBADA,
    )
    if salvo is not None:
        q = q.where(PerfilRifador.usuario_id != salvo)
    return any(not acceso.cuenta_bloqueada(db, ident) for ident in db.scalars(q))


def validar(db: Session, datos: dict[str, Any]) -> dict[str, Any]:
    from app.modulos.rifadores import servicio

    campos: list[dict[str, str]] = []
    nit = cedula = None

    def revisar(campo: str, funcion: Any) -> str | None:
        try:
            return str(funcion())
        except ErrorClover as e:
            campos.append({"campo": campo, "codigo": e.codigo, "mensaje": e.mensaje})
            return None

    juridica = datos["tipo_persona"] == TipoPersona.JURIDICA
    if juridica:
        if not re.sub(r"\s", "", datos.get("nit") or ""):
            campos.append({"campo": "nit", "codigo": "CAMPO_REQUERIDO", "mensaje": "Escribe el NIT."})
        else:
            nit = revisar("nit", lambda: servicio.normalizar_nit(datos["nit"]))
    vacio = "Escribe la cédula del representante." if juridica else "Escribe tu número de cédula."
    cedula = revisar("cedula", lambda: servicio.leer_cedula(datos, "cedula", vacio))

    canal = datos["canal"]
    if canal == Canal.CELULAR and not obtener_settings().ingreso_celular:
        campos.append(
            {"campo": "destino", "codigo": "INGRESO_SOLO_CORREO", "mensaje": "Por ahora el ingreso es solo con correo."}
        )
    else:
        revisar("destino", lambda: normalizar_destino(canal, datos.get("destino") or ""))

    if not campos:
        ocupado = (
            db.scalar(select(PerfilRifador.usuario_id).where(PerfilRifador.nit == nit)) is not None
            if juridica
            else cedula_ocupada(db, str(cedula))
        )
        if ocupado:
            campos.append(
                {
                    "campo": "datos",
                    "codigo": "REGISTRO_NO_DISPONIBLE",
                    "mensaje": "Con estos datos no podemos crear una cuenta nueva. Revísalos, ingresa con la "
                    "cuenta que ya tienes o escríbenos.",
                }
            )
    return {"puede_seguir": not campos, "campos": campos, "aviso": AVISO}
