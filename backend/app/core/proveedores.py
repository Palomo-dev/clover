"""Interfaces entre módulos con un SUSTITUTO por defecto, para que nadie espere a nadie.

    proveedores.obtener("relaciones").esta_bloqueado(db, a, b)   # quien consume
    proveedores.registrar("relaciones", MiImplementacion())       # quien provee (en Modulo.al_iniciar)

Mientras el dueño no esté integrado (o no esté activo en tu sesión), `obtener` devuelve el sustituto, que se
comporta de forma neutra y conservadora. Cada interfaz dice su dueño. Detalle en docs/backend-modulos.md §7.
"""

import logging
import uuid
from collections.abc import Callable, Sequence
from datetime import datetime
from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.core.errores import Conflicto, ErrorClover

_log = logging.getLogger("clover.proveedores")

# ---- relaciones · dueño: social_contenido (bloqueos, privacidad, seguidores) ---------------------------------


class Relaciones(Protocol):
    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        """True si cualquiera de los dos bloqueó al otro."""

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        """Privacidad de mensajes de `a` («quién puede escribirme») y bloqueos."""

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool: ...

    def sigue_desde(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> datetime | None:
        """Cuándo empezó a seguirlo, o None si no lo sigue."""

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        """Sanción vigente que impide escribir o publicar (la decide social_mensajes vía «sanciones»)."""

    def bloquear(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        """`de` bloquea a `a` (C23; lo usa «Bloquear también» de C29). Corta los seguimientos entre los dos y publica
        `usuario.bloqueado`. Sin commit. True si queda bloqueado (también si ya lo estaba); False si no se puede
        (a sí mismo, una cuenta del panel, un usuario que no existe)."""

    def como_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> str:
        """Cómo le llega a `a` lo que `de` le escriba: «directo», «solicitud» (lo acepta o no antes de conversar) o
        «no» (bloqueo, o eligió no recibir mensajes de nadie)."""

    def fichas(self, db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        """`{id: {"alias", "foto_url", "muestra_rifas"}}` de quienes tienen perfil social. `foto_url` solo si la
        muestran; `muestra_rifas`: si se puede decir en cuáles rifas va."""

    def seguidos(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        """Compradores que `usuario` sigue, lo más reciente primero; `q` busca en el alias. Sin bloqueos."""

    def seguidores(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        """Compradores que siguen a `usuario`; igual que `seguidos`."""


class RelacionesSustituto:
    """Nadie está bloqueado, todos pueden escribir, nadie sigue a nadie, nadie está suspendido; bloquear no hace
    nada (y lo dice en el registro y con False)."""

    def esta_bloqueado(self, db: Session, entre: uuid.UUID, y: uuid.UUID) -> bool:
        return False

    def puede_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        return True

    def sigue_a(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> bool:
        return False

    def sigue_desde(self, db: Session, seguidor: uuid.UUID, seguido: uuid.UUID) -> datetime | None:
        return None

    def usuario_suspendido(self, db: Session, usuario: uuid.UUID) -> bool:
        return False

    def bloquear(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> bool:
        _log.warning("relaciones.bloquear sin social_contenido activo: no se bloqueó a nadie (sustituto).")
        return False

    def como_escribir(self, db: Session, de: uuid.UUID, a: uuid.UUID) -> str:
        return "directo"

    def fichas(self, db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
        return {}

    def seguidos(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return []

    def seguidores(self, db: Session, usuario: uuid.UUID, q: str | None = None, limite: int = 100) -> list[uuid.UUID]:
        return []


# ---- sanciones · dueño: social_mensajes (A15) ---------------------------------------------------------------


class Sanciones(Protocol):
    def vigente(self, db: Session, usuario: uuid.UUID) -> dict[str, Any] | None:
        """{tipo: advertencia|suspension|expulsion, hasta, motivo, codigo, preventiva} o None. La expulsión pedida y
        aún sin segunda aprobación sale como `suspension` con `preventiva: True`. El núcleo la consulta en
        `acceso.servicio` (expulsión: no entra; suspensión: no compra, no crea ni publica)."""

    def aplicar(
        self,
        db: Session,
        actor: Any,
        usuario: uuid.UUID,
        tipo: str,
        dias: int | None,
        motivo_codigo: str,
        detalle_usuario: str,
        nota_interna: str,
    ) -> str:
        """Advertencia o suspensión que ya aprobaron dos personas en otro módulo. Devuelve SN-…; sin commit."""

    def reportes_de(self, db: Session, usuario: uuid.UUID) -> dict[str, int]:
        """`{abiertos, total}`: casos por reportes sobre esa persona. Para el equipo, al revisar un perfil."""

    def proponer_advertencia(
        self,
        db: Session,
        actor: Any,
        usuario: uuid.UUID,
        motivo_codigo: str,
        detalle_usuario: str,
        nota_interna: str,
    ) -> str:
        """Advertencia que propone una persona y aprueba otra en A15. Hasta entonces no rige ni la ve la persona.
        Devuelve SN-…; sin commit."""


class SancionesSustituto:
    def vigente(self, db: Session, usuario: uuid.UUID) -> dict[str, Any] | None:
        return None

    def aplicar(self, *_: Any) -> str:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las sanciones todavía no están disponibles.", 503)

    def reportes_de(self, db: Session, usuario: uuid.UUID) -> dict[str, int]:
        return {"abiertos": 0, "total": 0}

    def proponer_advertencia(self, *_: Any) -> str:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las sanciones todavía no están disponibles.", 503)


# ---- mensajeria · dueño: social_mensajes (para el asistente) ------------------------------------------------


class Mensajeria(Protocol):
    def sin_leer(self, db: Session, usuario: Any) -> int | None:
        """Mensajes sin leer: la misma cifra de `GET /mensajes/contador`. None: no se sabe."""

    def codigos(self, db: Session, ids: list[str]) -> dict[str, str]:
        """El código («CV-000001») de cada conversación, por su id."""

    def contexto(self, db: Session, conversacion_id: str, limite: int = 20) -> list[dict[str, Any]]:
        """Últimos mensajes (ya filtrados) de una conversación: [{id, autor_id, texto, enviado_en}]."""

    def enviar_automatico(
        self, db: Session, conversacion_id: str, texto: str, en_nombre_de: uuid.UUID, etiqueta: str
    ) -> str:
        """Publica una respuesta marcada «Respuesta automática» (o la etiqueta dada) y devuelve su id."""


class MensajeriaSustituto:
    def sin_leer(self, db: Session, usuario: Any) -> int | None:
        return None

    def codigos(self, db: Session, ids: list[str]) -> dict[str, str]:
        return {}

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
        """Estado de la entrega del premio de esa rifa, o None si no hay. En un combo, el del premio más urgente."""

    def premios(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        """La entrega de cada premio de un combo; vacía si la rifa tiene un solo premio."""

    def premios_entregados(self, db: Session, rifa_id: uuid.UUID) -> int:
        """Cuántas actas de entrega ya se validaron."""

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        """¿Es un documento de una entrega (acta, declaración o papeles de la vivienda)? No se puede borrar."""

    def entregadas(self, db: Session, rifa_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[dict[str, Any]]]:
        """Entregas cerradas de cada rifa, en el orden de sus premios: `{orden, premio, entregada_en, ciudad}`.
        Es para el perfil público del rifador: la ciudad, nunca la dirección ni quién ganó."""

    def identidad_ganador(self, db: Session, rifa_id: uuid.UUID) -> dict[str, Any] | None:
        """En qué va la identidad de quien ganó: `{estado, texto, avisado_en, enviada_en, verificada_en}`, con
        `estado` pendiente | verificada | rechazada. None si todavía no hay entrega. Sin documentos ni fotos."""

    def actas(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        """El acta vigente de cada premio: `{premio_id, orden, premio, numero, entregado_en}`. En un combo `premio_id`
        dice cuál es; con un solo premio va en None. `numero` y `entregado_en` en None si aún no hay acta."""

    def a_tiempo(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int]:
        """`{a_tiempo, total}`: premios que el rifador ya entregó o que se le vencieron, y cuántos dentro del plazo."""


class EntregasSustituto:
    def pausar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return False

    def reanudar(self, db: Session, rifa_codigo: str, motivo: str, actor_id: uuid.UUID | None) -> bool:
        return False

    def estado(self, db: Session, rifa_codigo: str) -> str | None:
        return None

    def premios(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        return []

    def premios_entregados(self, db: Session, rifa_id: uuid.UUID) -> int:
        return 0

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        return False

    def entregadas(self, db: Session, rifa_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[dict[str, Any]]]:
        return {}

    def identidad_ganador(self, db: Session, rifa_id: uuid.UUID) -> dict[str, Any] | None:
        return None

    def actas(self, db: Session, rifa_id: uuid.UUID) -> list[dict[str, Any]]:
        return []

    def a_tiempo(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int]:
        return {"a_tiempo": 0, "total": 0}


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

    def texto_para_responder(self, db: Session, rifador: Any, pregunta_codigo: str) -> tuple[str, uuid.UUID]:
        """Para el asistente (R26): lo que preguntaron y el id de la rifa. 404 si la rifa no es de ese rifador."""


class PreguntasSustituto:
    """Sin capa de preguntas: 0 en la ficha, null en los contadores del rifador, responder → 503."""

    def contar(self, db: Session, rifa_id: uuid.UUID) -> int:
        return 0

    def pendientes_rifador(self, db: Session, rifador_id: uuid.UUID) -> int | None:
        return None

    def responder_automatico(self, db: Session, pregunta_codigo: str, texto: str) -> dict[str, Any]:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las preguntas de las rifas todavía no están disponibles.", 503)

    def texto_para_responder(self, db: Session, rifador: Any, pregunta_codigo: str) -> tuple[str, uuid.UUID]:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Las preguntas de las rifas todavía no están disponibles.", 503)


# ---- avisos · dueño: avisos (centro de avisos, correo y celular) --------------------------------------------


class Avisos(Protocol):
    def avisar(
        self,
        db: Session,
        usuario_id: uuid.UUID,
        tipo: str,
        titulo: str,
        detalle: str = "",
        *,
        clave: str | None = None,
        enlace: tuple[str, dict[str, Any]] | None = None,
        asunto: str = "",
        cuerpo: str = "",
        destacado: str | None = None,
        correo_a: str | None = None,
        **k: Any,
    ) -> bool:
        """El único camino para avisarle algo a una persona. `tipo` (app/modulos/avisos/tipos.py) decide app, ícono,
        preferencia y canales; `clave` evita repetir el mismo hecho; `enlace` es (pantalla, datos). `asunto`, `cuerpo`
        y `destacado` son solo del correo: ahí va lo que no se puede ver en la pantalla bloqueada. Sin commit; nunca
        rompe la operación que lo causó. True si avisó."""

    def leer_grupo(self, db: Session, usuario_id: uuid.UUID, grupo: str) -> None:
        """Ya lo vio donde pasó (abrió el chat `mensaje:<conversación>`). Sin commit."""


class AvisosSustituto:
    """Sin centro de avisos: solo el correo (o el SMS), por el notificador del núcleo."""

    def avisar(
        self,
        db: Session,
        usuario_id: uuid.UUID,
        tipo: str,
        titulo: str,
        detalle: str = "",
        *,
        asunto: str = "",
        cuerpo: str = "",
        correo_a: str | None = None,
        **k: Any,
    ) -> bool:
        from app.modulos.acceso.modelos import Usuario
        from app.modulos.acceso.notificador import notificador

        u = db.get(Usuario, usuario_id)
        destino = correo_a or (u.correo or u.celular_confirmado if u else None)
        if u is None or not destino:
            return False
        try:
            canal = "correo" if "@" in destino else "sms"
            notificador().enviar(db, canal, destino, asunto or titulo, cuerpo or detalle or titulo)
        except ErrorClover:
            return False
        return True

    def leer_grupo(self, db: Session, usuario_id: uuid.UUID, grupo: str) -> None:
        return None


# ---- objetivos de reporte · cada módulo dueño registra sus tipos (video, perfil, mensaje, grupo, rifa…) ------


class ObjetivoReporte(Protocol):
    def describir(self, db: Session, objetivo_id: str) -> dict[str, Any] | None:
        """{titulo, dueno_id, enlace, contexto} o None si no existe."""

    def ocultar(self, db: Session, objetivo_id: str, motivo: str, actor_id: uuid.UUID | None) -> bool: ...


# ---- fiscalizacion · dueño: soporte_control (qué puede ver la autoridad) --------------------------------------


class Fiscalizacion(Protocol):
    def documento_de_rifa(self, db: Session, lector: Any, referencia: str) -> dict[str, Any] | None:
        """Si el archivo es la factura o la póliza del premio de una rifa que `lector` (la autoridad) puede ver:
        `{"consulta": "factura" | "poliza", "rifa_codigo": "RF-00142"}`. Si no, None. Lo usa `archivos`."""


class FiscalizacionSustituto:
    """Sin fiscalización, la autoridad no abre archivos."""

    def documento_de_rifa(self, db: Session, lector: Any, referencia: str) -> dict[str, Any] | None:
        return None


# ---- grupos · dueño: social_mensajes (los grupos en un perfil y en Comunidad) ----------------------------------


class Grupos(Protocol):
    """Cada grupo sale como `{id, codigo, nombre, descripcion, miembros, categoria, publico, foto_url, tu_tambien,
    mi_estado, puedes_pedir}`, visto por `visor` (None: sin sesión)."""

    def de_perfil(self, db: Session, usuario: uuid.UUID, visor: uuid.UUID | None) -> list[dict[str, Any]]:
        """Los que la persona deja ver en su perfil. Con `visor == usuario`, todos los suyos y además `en_perfil`."""

    def en_comun(self, db: Session, a: uuid.UUID, b: uuid.UUID) -> int:
        """En cuántos grupos están los dos."""

    def publicos(
        self, db: Session, visor: uuid.UUID, q: str | None = None, categorias: list[str] | None = None, limite: int = 10
    ) -> list[dict[str, Any]]:
        """Grupos públicos en los que `visor` no está, los de más miembros primero."""


class GruposSustituto:
    """Sin mensajes no hay grupos."""

    def de_perfil(self, db: Session, usuario: uuid.UUID, visor: uuid.UUID | None) -> list[dict[str, Any]]:
        return []

    def en_comun(self, db: Session, a: uuid.UUID, b: uuid.UUID) -> int:
        return 0

    def publicos(
        self, db: Session, visor: uuid.UUID, q: str | None = None, categorias: list[str] | None = None, limite: int = 10
    ) -> list[dict[str, Any]]:
        return []


# ---- respaldos · dueño: respaldo (respaldo de entrega Clover, «Entrega respaldada» mientras no haya póliza) ---


class Respaldos(Protocol):
    def exigir_para_publicar(self, db: Session, rifa: Any) -> None:
        """Lanza 409 si la rifa no tiene ni compromiso firmado ni póliza aceptada."""

    def activar(self, db: Session, rifa: Any, actor: Any) -> None:
        """Al publicar: el respaldo firmado queda activo, con su código verificable. Sin commit."""

    def bloque(self, db: Session, rifa: Any) -> dict[str, Any] | None:
        """{tipo: respaldo|poliza, codigo, estado, vigente, cubre_hasta, dias_entrega, enlace, emitido, poliza} o None
        si la rifa no tiene. `vigente` es lo único que permite afirmar «Entrega respaldada»."""

    def vigentes(self, db: Session, rifas: Sequence[Any]) -> set[uuid.UUID]:
        """De esas rifas, las que tienen el respaldo vigente (lo mismo que `bloque()["vigente"]`, para listas)."""

    def tope_ampliado(self, db: Session, rifa: Any) -> bool:
        """True si la suma de los premios pasa del tope pero ya tiene un tope mayor aprobado o una póliza aceptada."""

    def usado(self, db: Session, rifa_id: uuid.UUID) -> bool:
        """¿Quien ganó pidió alguna vez que Clover respondiera? Ese pago siempre lo ve una persona."""

    def compra_en_curso(self, db: Session, entrega_id: uuid.UUID) -> bool:
        """True desde que dos personas aprobaron la compra del premio: el rifador ya no registra esa entrega."""


# ---- regalos · dueño: regalos (cumplimiento en el perfil del rifador) -------------------------------------------


class Regalos(Protocol):
    def resumen(self, db: Session, rifador_id: uuid.UUID) -> dict[str, Any] | None:
        """{cumplidos, total, texto: «5 de 5 a tiempo»}. None: no ha hecho regalos (o no hay módulo)."""

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        """True si es la foto o la prueba de un regalo: no se puede borrar."""

    def ve_foto(self, db: Session, usuario: Any, referencia: str) -> bool:
        """True si es la foto de un regalo que esa persona puede ver."""


class RegalosSustituto:
    def resumen(self, db: Session, rifador_id: uuid.UUID) -> dict[str, Any] | None:
        return None

    def archivo_en_uso(self, db: Session, referencia: str) -> bool:
        return False

    def ve_foto(self, db: Session, usuario: Any, referencia: str) -> bool:
        return False


# ---- asuntos_abiertos · dueño: soporte_control (la usa dinero_entrega para los pagos que salen solos) ----------


class AsuntosAbiertos(Protocol):
    def de_rifa(self, db: Session, rifa_id: uuid.UUID, rifador_id: uuid.UUID) -> dict[str, int] | None:
        """{reclamos, alertas} sin resolver de esa rifa o de su rifador. None: no se sabe (no hay módulo que diga)."""

    def reclamos_resueltos(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int] | None:
        """`{resueltos, total}`: reclamos por la rifa, el sorteo o la entrega. Sin los retirados."""

    def abrir_por_entrega(
        self,
        db: Session,
        actor: Any,
        *,
        rifa_id: uuid.UUID,
        rifador_id: uuid.UUID,
        entrega: str,
        asunto: str,
        descripcion: str,
        motivo_codigo: str,
    ) -> str | None:
        """Caso por el incumplimiento de una entrega: uno por entrega, así se pida dos veces. Devuelve CS-…; sin commit.
        None: no hay módulo que lleve casos."""


class AsuntosAbiertosSustituto:
    """Sin módulo de control no se sabe si hay reclamos: el pago lo ve una persona."""

    def abrir_por_entrega(self, db: Session, actor: Any, **_: Any) -> str | None:
        return None

    def de_rifa(self, db: Session, rifa_id: uuid.UUID, rifador_id: uuid.UUID) -> dict[str, int] | None:
        return None

    def reclamos_resueltos(self, db: Session, rifador_id: uuid.UUID) -> dict[str, int] | None:
        return None


class RespaldosSustituto:
    """Sin módulo de respaldo: nada que exigir ni que afirmar."""

    def exigir_para_publicar(self, db: Session, rifa: Any) -> None:
        return None

    def activar(self, db: Session, rifa: Any, actor: Any) -> None:
        return None

    def bloque(self, db: Session, rifa: Any) -> dict[str, Any] | None:
        return None

    def vigentes(self, db: Session, rifas: Sequence[Any]) -> set[uuid.UUID]:
        return set()

    def tope_ampliado(self, db: Session, rifa: Any) -> bool:
        return False

    def usado(self, db: Session, rifa_id: uuid.UUID) -> bool:
        return False

    def compra_en_curso(self, db: Session, entrega_id: uuid.UUID) -> bool:
        return False


# ---- revision_automatica · dueño: revision_automatica (semáforo de identidad, papeles, videos y rifas) ---------


class RevisionAutomatica(Protocol):
    """Áreas: «identidad», «papeles», «videos», «fotos» y «rifas». Nunca rechaza."""

    def identidad(self, db: Session, verificacion: Any, perfil: Any, respuesta: Any) -> bool:
        """Revisa lo que respondió el proveedor de identidad. True: se aprueba sola; False: la ve una persona.
        Sin commit."""

    def de(self, db: Session, area: str, objeto_id: str) -> dict[str, Any] | None:
        """Color y razones de la última revisión, para la cola de quien decide."""

    def de_varios(self, db: Session, area: str, objetos: list[str]) -> dict[str, dict[str, Any]]:
        """Lo mismo para una lista, en una sola consulta. El que no tiene revisión no viene."""

    def exigir_para_aprobar(self, db: Session, area: str, objeto_id: str, actor: Any, explicacion: str | None) -> None:
        """Lanza si la revisión lo frenó y no viene la explicación, o si quien aprueba lo marcó como error."""


class RevisionAutomaticaSustituto:
    """Sin el módulo, todo lo ve una persona."""

    def identidad(self, db: Session, verificacion: Any, perfil: Any, respuesta: Any) -> bool:
        return False

    def de(self, db: Session, area: str, objeto_id: str) -> dict[str, Any] | None:
        return None

    def de_varios(self, db: Session, area: str, objetos: list[str]) -> dict[str, dict[str, Any]]:
        return {}

    def exigir_para_aprobar(self, db: Session, area: str, objeto_id: str, actor: Any, explicacion: str | None) -> None:
        return None


# ---- finanzas · dueño: dinero_entrega (A7 en el menú del panel) ------------------------------------------------


class Finanzas(Protocol):
    def pendientes(self, db: Session) -> dict[str, Any]:
        """`{pendientes, vencen_hoy, vencidos, mas_antiguo}`: la misma cifra de «pendientes» del encabezado de A7. Solo
        cuenta: no escribe nada."""


class FinanzasSustituto:
    def pendientes(self, db: Session) -> dict[str, Any]:
        return {"pendientes": 0, "vencen_hoy": None, "vencidos": None, "mas_antiguo": None}


class Autoridad(Protocol):
    """Los avisos a la autoridad (transparencia), vistos desde la configuración del panel."""

    def correo(self, db: Session) -> str | None:
        """A dónde salen. None: sin configurar."""

    def avisos_guardados(self, db: Session) -> int:
        """Cuántos esperan para salir."""


class AutoridadSustituto:
    def correo(self, db: Session) -> str | None:
        return None

    def avisos_guardados(self, db: Session) -> int:
        return 0


# ---- juego_responsable · dueño: juego_responsable (límites de gasto, pausas y autoexclusión) -------------------


class JuegoResponsable(Protocol):
    def tomar_turno(self, db: Session, usuario_id: uuid.UUID) -> None:
        """Candado de la persona hasta el commit. Va ANTES de bloquear rifas o reservas."""

    def exigir_puede_comprar(self, db: Session, usuario: Any, monto: int = 0) -> None:
        """403 CUENTA_EN_PAUSA, CUENTA_AUTOEXCLUIDA o VERIFICACION_PEDIDA. Con `monto` cuenta el intento frenado."""

    def exigir_limite(
        self,
        db: Session,
        usuario: Any,
        precio: int,
        cantidad: int,
        moneda: str = "COP",
        minimo: int = 1,
        reserva_id: uuid.UUID | None = None,
    ) -> None:
        """409 LIMITE_DE_GASTO con cuántos boletos alcanzan. `reserva_id`: la que se paga, para no sumarla dos veces."""

    def cobro_tarde(self, db: Session, usuario: Any) -> bool:
        """La pasarela confirmó un cobro y la persona se autoexcluyó entre tanto: no se entrega, se devuelve."""

    def bloqueo(self, db: Session, usuario: Any) -> dict[str, Any] | None:
        """{motivo: pausa|autoexclusion, hasta, titulo, texto}: no se le muestran rifas en venta. None: nada."""

    def silencia(self, db: Session, usuario: Any, tipo: str, de_grupo: bool = False) -> bool:
        """True si ese tipo de aviso no se le manda ahora (promociones y grupos)."""

    def documento_en_otra_cuenta(self, db: Session, usuario: Any, tipo: str, numero: str) -> None:
        """Quiso registrar una cédula que ya tiene cuenta. Se anota aparte; aquí no cambia nada."""

    def al_guardar_documento(self, db: Session, usuario: Any) -> None:
        """La persona guardó su cédula. Sin commit."""

    def celular_compartido(self, db: Session, antes: uuid.UUID, ahora: uuid.UUID) -> None:
        """Un mismo celular pasó de una cuenta a otra. Sin commit."""


class JuegoResponsableSustituto:
    def tomar_turno(self, db: Session, usuario_id: uuid.UUID) -> None:
        return None

    def exigir_puede_comprar(self, db: Session, usuario: Any, monto: int = 0) -> None:
        return None

    def exigir_limite(self, db: Session, usuario: Any, precio: int, cantidad: int, *_: Any, **__: Any) -> None:
        return None

    def cobro_tarde(self, db: Session, usuario: Any) -> bool:
        return False

    def bloqueo(self, db: Session, usuario: Any) -> dict[str, Any] | None:
        return None

    def silencia(self, db: Session, usuario: Any, tipo: str, de_grupo: bool = False) -> bool:
        return False

    def documento_en_otra_cuenta(self, db: Session, usuario: Any, tipo: str, numero: str) -> None:
        return None

    def al_guardar_documento(self, db: Session, usuario: Any) -> None:
        return None

    def celular_compartido(self, db: Session, antes: uuid.UUID, ahora: uuid.UUID) -> None:
        return None


# ---- frenos · cada módulo registra por qué un rifador no puede crear, enviar ni publicar otra rifa ------------

Freno = Callable[[Session, uuid.UUID], dict[str, str] | None]  # {codigo, mensaje} o None


# ---- transferencias · dueño: breb (pagar con la llave Bre-B) -------------------------------------------------


class Transferencias(Protocol):
    """La persona transfiere desde su banco a la llave de Clover, y el correo del banco confirma que llegó."""

    def se_ofrece(self, db: Session, monto: int) -> bool:
        """Está prendida, lista para confirmar sola y queda un valor libre para ese precio."""

    def abrir(self, db: Session, reserva: Any, usuario: Any, tope: datetime | None, detalle: dict[str, Any]) -> Any:
        """Crea el pago con un valor que nadie más espera y alarga la reserva lo que dura, sin pasar de `tope` (el
        cierre de ventas). 409 si no se puede. Sin commit."""

    def en_curso(self, db: Session, pago: Any) -> bool:
        """Ese pago todavía espera la transferencia: pedirla otra vez muestra la misma."""

    def dejar(self, db: Session, pago: Any, aunque_aviso: bool = False) -> None:
        """La persona va a pagar de otra forma. 409 si ya dijo que transfirió. Hace commit."""

    def bloque(self, db: Session, pago: Any) -> dict[str, Any] | None:
        """Lo que ve quien paga (`transferencia` en la compra), con `titulo` y `textos`."""

    def devuelta(self, db: Session, transferencia_id: uuid.UUID, bien: bool) -> None:
        """Se cerró la orden de devolver una transferencia que no era de ningún pago. Sin commit."""


class TransferenciasSustituto:
    """Sin el módulo, ese medio no existe."""

    def se_ofrece(self, db: Session, monto: int) -> bool:
        return False

    def abrir(self, *_: Any) -> Any:
        raise ErrorClover("MODULO_NO_DISPONIBLE", "Pagar con llave Bre-B todavía no está disponible.", 503)

    def en_curso(self, db: Session, pago: Any) -> bool:
        return False

    def dejar(self, db: Session, pago: Any, aunque_aviso: bool = False) -> None:
        return None

    def bloque(self, db: Session, pago: Any) -> dict[str, Any] | None:
        return None

    def devuelta(self, db: Session, transferencia_id: uuid.UUID, bien: bool) -> None:
        return None


_SUSTITUTOS: dict[str, Any] = {
    "relaciones": RelacionesSustituto(),
    "sanciones": SancionesSustituto(),
    "mensajeria": MensajeriaSustituto(),
    "riesgo_rifas": RiesgoRifasSustituto(),
    "entregas": EntregasSustituto(),
    "bloqueos_cuenta": BloqueosCuentaSustituto(),
    "preguntas": PreguntasSustituto(),
    "avisos": AvisosSustituto(),
    "fiscalizacion": FiscalizacionSustituto(),
    "respaldos": RespaldosSustituto(),
    "asuntos_abiertos": AsuntosAbiertosSustituto(),
    "regalos": RegalosSustituto(),
    "grupos": GruposSustituto(),
    "revision_automatica": RevisionAutomaticaSustituto(),
    "finanzas": FinanzasSustituto(),
    "autoridad": AutoridadSustituto(),
    "juego_responsable": JuegoResponsableSustituto(),
    "transferencias": TransferenciasSustituto(),
}
_registrados: dict[str, Any] = {}
_objetivos: dict[str, ObjetivoReporte] = {}
_frenos: dict[str, Freno] = {}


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


def registrar_freno(nombre: str, freno: Freno) -> None:
    _frenos[nombre] = freno


def frenos(db: Session, rifador_id: uuid.UUID) -> list[dict[str, str]]:
    """Lo que el rifador debe resolver antes de crear, enviar o publicar otra rifa. Vacío = puede."""
    return [f for freno in _frenos.values() if (f := freno(db, rifador_id)) is not None]


def exigir_sin_frenos(db: Session, rifador_id: uuid.UUID) -> None:
    puestos = frenos(db, rifador_id)
    if puestos:
        raise Conflicto(puestos[0]["codigo"], puestos[0]["mensaje"], detalles={"frenos": puestos})


def limpiar() -> None:
    """Solo para pruebas."""
    _frenos.clear()
    _registrados.clear()
    _objetivos.clear()
