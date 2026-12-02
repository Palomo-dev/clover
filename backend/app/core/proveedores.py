"""Interfaces entre módulos con un SUSTITUTO por defecto, para que nadie espere a nadie.

    proveedores.obtener("relaciones").esta_bloqueado(db, a, b)   # quien consume
    proveedores.registrar("relaciones", MiImplementacion())       # quien provee (en Modulo.al_iniciar)

Mientras el dueño no esté integrado (o no esté activo en tu sesión), `obtener` devuelve el sustituto, que se
comporta de forma neutra y conservadora. Cada interfaz dice su dueño. Detalle en docs/backend-modulos.md §7.
"""

import logging
import uuid
from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.core.errores import ErrorClover

_log = logging.getLogger("clover.proveedores")

# ---- relaciones · dueño: social_contenido (bloqueos, privacidad, seguidores) ---------------------------------


class Relaciones(Protocol):
    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        """True si cualquiera de los dos bloqueó al otro."""

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        """Privacidad de mensajes de `a` («quién puede escribirme») y bloqueos."""

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool: ...

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        """Sanción vigente que impide escribir o publicar (la decide social_mensajes vía «sanciones»)."""

    def bloquear(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        """`de` bloquea a `a` (C23; lo usa «Bloquear también» de C29). Corta los seguimientos entre los dos y publica
        `usuario.bloqueado`. Sin commit. True si queda bloqueado (también si ya lo estaba); False si no se puede
        (a sí mismo, una cuenta del panel, un usuario que no existe)."""


class RelacionesSustituto:
    """Nadie está bloqueado, todos pueden escribir, nadie sigue a nadie, nadie está suspendido; bloquear no hace
    nada (y lo dice en el registro y con False)."""

    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        return False

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        return True

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool:
        return False

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        return False

    def bloquear(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        _log.warning("relaciones.bloquear sin social_contenido activo: no se bloqueó a nadie (sustituto).")
        return False


# ---- sanciones · dueño: social_mensajes (A15) ---------------------------------------------------------------


class Sanciones(Protocol):
    def vigente(self, db: Session, usuario: uuid.UUID) -> dict[str, Any] | None:
        """{tipo: advertencia|suspension|expulsion, hasta, motivo, codigo, preventiva} o None. La expulsión pedida y
        aún sin segunda aprobación sale como `suspension` con `preventiva: True`. El núcleo la consulta en
        `acceso.servicio` (expulsión: no entra; suspensión: no compra, no crea ni publica)."""


class SancionesSustituto:
    def vigente(self, db: Session, usuario: uuid.UUID) -> dict[str, Any] | None:
        return None


# ---- mensajeria · dueño: social_mensajes (para el asistente) ------------------------------------------------


class Mensajeria(Protocol):
    def contexto(self, db: Session, conversacion_id: str, limite: int = 20) -> list[dict[str, Any]]:
        """Últimos mensajes (ya filtrados) de una conversación: [{id, autor_id, texto, enviado_en}]."""

    def enviar_automatico(
        self, db: Session, conversacion_id: str, texto: str, en_nombre_de: uuid.UUID, etiqueta: str
    ) -> str:
        """Publica una respuesta marcada «Respuesta automática» (o la etiqueta dada) y devuelve su id."""


class MensajeriaSustituto:
    def contexto(self, db: Session, conversacion_id: str, limite: int = 20) -> list[dict[str, Any]]:
        return []

    def enviar_automatico(
        self, db: Session, conversacion_id: str, texto: str, en_nombre_de: uuid.UUID, etiqueta: str
    ) -> str:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "La mensajería todavía no está disponible.", 503)


# ---- riesgo_rifas · dueño: asistente (sugerencia en A4) ----------------------------------------------------


class RiesgoRifas(Protocol):
    def sugerencia(self, db: Session, rifa_codigo: str) -> dict[str, Any] | None:
        """{accion, motivo, confianza (0–100), senales: [..], modelo, cuando} o None. Nunca decide: sugiere."""


class RiesgoRifasSustituto:
    def sugerencia(self, db: Session, rifa_codigo: str) -> dict[str, Any] | None:
        return None


# ---- entregas · dueño: dinero_entrega (para pausar una entrega desde A6 o A9) ------------------------------


class Entregas(Protocol):
    def pausar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool: ...

    def reanudar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool: ...

    def estado(self, db: Session, rifa_codigo: str) -> str | None:
        """Estado de la entrega del premio de esa rifa, o None si no hay."""


class EntregasSustituto:
    def pausar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return False

    def reanudar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return False

    def estado(self, db: Session, rifa_codigo: str) -> str | None:
        return None


# ---- bloqueos_cuenta · dueño: soporte_control (A9: bloqueo de una cuenta decidido por una persona) ----------


class BloqueosCuenta(Protocol):
    def cuenta_bloqueada(self, db: Session, usuario_id: uuid.UUID) -> bool:
        """True si la cuenta tiene un bloqueo vigente. El núcleo lo consulta al ingresar y en cada sesión
        (`acceso.servicio`): una cuenta bloqueada no entra ni usa una sesión ya abierta."""


class BloqueosCuentaSustituto:
    """Nadie está bloqueado."""

    def cuenta_bloqueada(self, db: Session, usuario_id: uuid.UUID) -> bool:
        return False


# ---- preguntas · dueño: social_contenido (C20/R26: conteos para C2, R6 y R22; respuesta automática del asistente) --


class Preguntas(Protocol):
    def contar(self, db: Session, rifa_id: uuid.UUID) -> int:
        """Preguntas visibles de una rifa (ficha C2)."""

    def pendientes_rifador(self, db: Session, rifador_id: uuid.UUID) -> int | None:
        """Preguntas sin responder de las rifas del rifador (R6, R22). None = la capa de preguntas no existe."""

    def responder_automatico(self, db: Session, pregunta_codigo: str, texto: str) -> dict[str, Any]:
        """Para el asistente (R28): respuesta marcada «Respuesta automática». No hace commit."""


class PreguntasSustituto:
    """Sin capa de preguntas: 0 en la ficha, null en los contadores del rifador, responder → 503."""

    def contar(self, db: Session, rifa_id: uuid.UUID) -> int:
        return 0

    def pendientes_rifador(self, db: Session, rifador_id: uuid.UUID) -> int | None:
        return None

    def responder_automatico(self, db: Session, pregunta_codigo: str, texto: str) -> dict[str, Any]:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las preguntas de las rifas todavía no están disponibles.", 503)


# ---- objetivos de reporte · cada módulo dueño registra sus tipos (video, perfil, mensaje, grupo, rifa…) ------


class ObjetivoReporte(Protocol):
    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        """{titulo, dueno_id, enlace, contexto} o None si no existe."""

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool: ...


_SUSTITUTOS: dict[str, Any] = {
    "relaciones": RelacionesSustituto(),
    "sanciones": SancionesSustituto(),
    "mensajeria": MensajeriaSustituto(),
    "riesgo_rifas": RiesgoRifasSustituto(),
    "entregas": EntregasSustituto(),
    "bloqueos_cuenta": BloqueosCuentaSustituto(),
    "preguntas": PreguntasSustituto(),
}
_registrados: dict[str, Any] = {}
_objetivos: dict[str, ObjetivoReporte] = {}


def registrar(nombre: str, implementacion: Any) -> None:
    if nombre not in _SUSTITUTOS:
        raise ValueError(f"Interfaz desconocida: {nombre}. Pídela en tu INTEGRAR.md.")
    _registrados[nombre] = implementacion


def obtener(nombre: str) -> Any:
    return _registrados.get(nombre, _SUSTITUTOS[nombre])


def es_sustituto(nombre: str) -> bool:
    return nombre not in _registrados


def registrar_objetivo_reporte(tipo: str, implementacion: ObjetivoReporte) -> None:
    _objetivos[tipo] = implementacion


def objetivo_reporte(tipo: str) -> ObjetivoReporte | None:
    return _objetivos.get(tipo)


def tipos_reportables() -> list[str]:
    return sorted(_objetivos)


def limpiar() -> None:
    """Solo para pruebas."""
    _registrados.clear()
    _objetivos.clear()
