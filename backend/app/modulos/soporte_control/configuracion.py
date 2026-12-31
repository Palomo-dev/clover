"""Configuración con escritura (A11): todo cambio pide motivo, queda pendiente de una segunda aprobación de OTRA
persona (servicio `aprobaciones`, que ya existe) y solo entonces rige; si trae `vigente_desde` futuro, rige ese día.

Acciones registradas en la doble aprobación (en `registrar_acciones`, llamado desde `al_iniciar`):

| Acción                     | Objeto        | Pide                     | Aprueba                 |
| configuracion.parametro    | clave         | configuracion.proponer   | configuracion.aprobar   |
| configuracion.loteria      | código        | configuracion.proponer   | configuracion.aprobar   |
| configuracion.tamano       | cantidad      | configuracion.proponer   | configuracion.aprobar   |
| configuracion.categoria    | código        | configuracion.editar     | configuracion.aprobar   |
| configuracion.permiso      | rol           | configuracion.editar     | configuracion.aprobar   |
| configuracion.rol_persona  | código US-…   | configuracion.editar     | configuracion.aprobar   |
| configuracion.pais         | código ISO    | configuracion.proponer   | configuracion.aprobar   |

Contrato:
    pedir_cambio(db, actor, datos) -> Aprobacion            # hace commit (lo hace aprobaciones.pedir)
    vista(db, lector) -> dict                               # todo A11
    historial(db, seccion, pag) -> (filas, total)
    trabajo_aplicar_programados(db) -> int                  # aplica los cambios cuya fecha llegó (hace commit)
"""

import re
import uuid
from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import eventos, proveedores, reloj
from app.core.errores import Conflicto, ErrorClover, NoEncontrado
from app.core.idiomas import IDIOMAS
from app.core.paginacion import Paginacion
from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import ROLES_PANEL, PermisoRol, Usuario, UsuarioRol
from app.modulos.aprobaciones import servicio as aprobaciones
from app.modulos.aprobaciones.configuracion import validar_valor
from app.modulos.aprobaciones.modelos import Aprobacion, EstadoAprobacion
from app.modulos.auditoria import servicio as auditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.catalogo.modelos import CategoriaPremio, FuenteLoteria, Loteria, Parametro, ReglaFestivo, TamanoRifa
from app.modulos.internacional import carga
from app.modulos.internacional import servicio as internacional
from app.modulos.juego_responsable import comun as juego
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.soporte_control import comun, escritura_nucleo
from app.modulos.soporte_control.modelos import (
    MAQUINA_CAMBIO_CONFIG,
    EstadoCambioConfig,
    SeccionConfig,
    SopCambioConfig,
)
from app.modulos.sorteos import cambio_fecha, fuentes

LISTA_MOTIVOS = "configuracion"
LISTA_RECHAZO = "sop_rechazo_configuracion"
MOTIVO_NORMA = "norma_autoridad"  # los parámetros con fuente «ley» solo cambian con este motivo

ACCIONES = {
    SeccionConfig.PARAMETRO: ("configuracion.parametro", "parametro", "configuracion.proponer"),
    SeccionConfig.LOTERIA: ("configuracion.loteria", "loteria", "configuracion.proponer"),
    SeccionConfig.TAMANO: ("configuracion.tamano", "tamano_rifa", "configuracion.proponer"),
    SeccionConfig.CATEGORIA: ("configuracion.categoria", "categoria", "configuracion.editar"),
    SeccionConfig.PERMISO: ("configuracion.permiso", "rol", "configuracion.editar"),
    SeccionConfig.ROL_PERSONA: ("configuracion.rol_persona", "usuario", "configuracion.editar"),
    SeccionConfig.PAIS: ("configuracion.pais", "pais", "configuracion.proponer"),
}
SECCION_DE_ACCION = {accion: seccion for seccion, (accion, _, _) in ACCIONES.items()}
TITULOS = {
    SeccionConfig.PARAMETRO: "Cambiar un porcentaje o un límite",
    SeccionConfig.LOTERIA: "Cambiar o agregar una lotería",
    SeccionConfig.TAMANO: "Cambiar el estado de un tamaño de rifa",
    SeccionConfig.CATEGORIA: "Habilitar, quitar o agregar una categoría de premio",
    SeccionConfig.PERMISO: "Dar o quitar un permiso a un rol",
    SeccionConfig.ROL_PERSONA: "Cambiar el rol de una persona del equipo",
    SeccionConfig.PAIS: "Cambiar los datos de un país",
}

ROLES_ASIGNABLES = ["operaciones", "finanzas", "moderacion", "cumplimiento", "superadministrador", "fiscalizacion"]
# Sin estos permisos nadie podría volver a aprobar configuración: no se le quitan al superadministrador.
PERMISOS_PROTEGIDOS = {("superadministrador", "configuracion.aprobar"), ("superadministrador", "configuracion.editar")}
DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
ESTADOS_RIFA_ABIERTA = [
    EstadoRifa.EN_REVISION,
    EstadoRifa.APROBADA,
    EstadoRifa.RADICADA,
    EstadoRifa.AUTORIZADA,
    EstadoRifa.EN_VENTA,
    EstadoRifa.VENTAS_CERRADAS,
]
# Diseño A11 §6.3: vienen de las reglas del producto y no se desactivan desde el panel.
CATEGORIAS_PROHIBIDAS = [
    "Dinero en efectivo, transferencias, cheques o criptomonedas",
    "Bonos o tarjetas canjeables por dinero",
    "Bienes usados o reacondicionados",
    "Armas y municiones",
    "Bebidas alcohólicas y tabaco",
    "Medicamentos",
    "Animales",
]
_SLUG = re.compile(r"^[a-z][a-z0-9_-]{2,39}$")
_HORA = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_URL_SEGURA = re.compile(r"^https://[^\s/?#@:]+\.[a-z]{2,}(/\S*)?$", re.IGNORECASE)


def _error(codigo: str, mensaje: str, **detalles: Any) -> ErrorClover:
    return ErrorClover(codigo, mensaje, 422, detalles=detalles or None)


def _vigente_desde(valor: Any) -> str | None:
    if valor in (None, ""):
        return None
    try:
        d = date.fromisoformat(str(valor))
    except ValueError as e:
        raise _error("FECHA_INVALIDA", "Escribe la fecha como AAAA-MM-DD.", campo="vigente_desde") from e
    if d < reloj.hoy_bogota():
        raise _error("FECHA_PASADA", "La fecha de vigencia no puede ser anterior a hoy.", campo="vigente_desde")
    return d.isoformat()


# ---- Validación de cada sección (al pedir; se repite al aprobar) -----------------------------------------


def _validar_parametro(db: Session, clave: str, cambio: dict[str, Any], motivo: str | None) -> dict[str, Any]:
    param = escritura_nucleo.parametro(db, clave)
    if "valor" not in cambio:
        raise _error("VALOR_REQUERIDO", "Escribe el valor nuevo.", campo="valor")
    valor = validar_valor(param, cambio["valor"])
    if valor == param.valor:
        raise _error("SIN_CAMBIOS", "El valor nuevo es igual al vigente.", clave=clave)
    # «Fuente ley ⇒ motivo norma_autoridad» se revisa en _separacion(paso="pedir"), que ve el motivo.
    return {"valor": valor, "valor_anterior": param.valor, "unidad": param.unidad, "fuente": param.fuente}


def _validar_loteria(db: Session, codigo: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    if not _SLUG.match(codigo) or len(codigo) > 32:
        raise _error("CODIGO_INVALIDO", "El código de la lotería va en minúsculas, sin espacios.", campo="objeto")
    lot = escritura_nucleo.loteria(db, codigo)
    nuevo: dict[str, Any] = {}
    if "nombre" in cambio:
        nombre = str(cambio["nombre"] or "").strip()
        if not 3 <= len(nombre) <= 80:
            raise _error("NOMBRE_INVALIDO", "Escribe el nombre de la lotería (3 a 80 caracteres).", campo="nombre")
        nuevo["nombre"] = nombre
    if "dia_semana" in cambio:
        dia = cambio["dia_semana"]
        if isinstance(dia, bool) or not isinstance(dia, int) or not 0 <= dia <= 6:
            raise _error("DIA_INVALIDO", "El día de juego va de 0 (lunes) a 6 (domingo).", campo="dia_semana")
        nuevo["dia_semana"] = dia
    if "hora_sorteo" in cambio:
        hora = str(cambio["hora_sorteo"] or "").strip()
        if not _HORA.match(hora):
            raise _error("HORA_INVALIDA", "Escribe la hora en formato HH:MM (24 horas).", campo="hora_sorteo")
        nuevo["hora_sorteo"] = hora
    if "habilitada" in cambio:
        if not isinstance(cambio["habilitada"], bool):
            raise _error("VALOR_INVALIDO", "«habilitada» es sí o no (true o false).", campo="habilitada")
        nuevo["habilitada"] = cambio["habilitada"]
    if "resultados_url" in cambio:
        url = str(cambio["resultados_url"] or "").strip()
        if url and not _URL_SEGURA.match(url):
            raise _error(
                "ENLACE_INVALIDO",
                "Escribe la dirección completa de la página de resultados: empieza por https://.",
                campo="resultados_url",
            )
        nuevo["resultados_url"] = url or None
    if "regla_festivo" in cambio:
        if cambio["regla_festivo"] not in tuple(ReglaFestivo):
            raise _error("VALOR_INVALIDO", "Elige qué hace la lotería cuando es festivo.", campo="regla_festivo")
        nuevo["regla_festivo"] = str(cambio["regla_festivo"])
    for clave, numero in escritura_nucleo.LECTURAS.items():
        if clave not in cambio:
            continue
        if not isinstance(cambio[clave], bool):
            raise _error("VALOR_INVALIDO", "Que Clover lea la página es sí o no.", campo=clave)
        if cambio[clave] and fuentes.de(codigo, numero) is None:
            raise _error(
                "SIN_LECTOR", "Clover todavía no sabe leer esa página. Pide primero que la agreguemos.", campo=clave
            )
        nuevo[clave] = cambio[clave]
    if lot is None and not {"nombre", "dia_semana", "hora_sorteo"} <= set(nuevo):
        raise _error(
            "LOTERIA_INCOMPLETA",
            "Para agregar una lotería escribe su nombre, el día y la hora de juego.",
            faltan=sorted({"nombre", "dia_semana", "hora_sorteo"} - set(nuevo)),
        )
    antes = escritura_nucleo.foto_loteria(lot)
    if not nuevo or (antes is not None and all(antes.get(k) == v for k, v in nuevo.items())):
        raise _error("SIN_CAMBIOS", "No hay cambios en la lotería.", loteria=codigo)
    return {"cambio": nuevo, "antes": antes, "nueva": lot is None}


def _validar_tamano(db: Session, objeto: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    try:
        cantidad = int(objeto)
    except ValueError as e:
        raise _error("TAMANO_INVALIDO", "El tamaño es la cantidad de boletos (100, 1000…).", campo="objeto") from e
    t = escritura_nucleo.tamano(db, cantidad)
    if t is None:
        raise NoEncontrado("No existe ese tamaño de rifa.", "TAMANO_INEXISTENTE")
    estado = cambio.get("estado")
    if estado not in ("habilitado", "por_validar"):
        raise _error("ESTADO_INVALIDO", "El estado es «habilitado» o «por_validar».", campo="estado")
    if estado == t.estado:
        raise _error("SIN_CAMBIOS", "El tamaño ya está en ese estado.", cantidad=cantidad)
    return {"estado": estado, "antes": t.estado}


def _validar_categoria(db: Session, codigo: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    if not _SLUG.match(codigo):
        raise _error("CODIGO_INVALIDO", "El código de la categoría va en minúsculas, sin espacios.", campo="objeto")
    c = escritura_nucleo.categoria(db, codigo)
    estado = cambio.get("estado", "habilitada")
    if estado not in ("habilitada", "por_validar"):
        raise _error(
            "ESTADO_INVALIDO",
            "El estado es «habilitada» o «por_validar» (quitar una categoría la deja «por_validar»).",
            campo="estado",
        )
    if c is None:
        nombre = str(cambio.get("nombre") or "").strip()
        grupo = str(cambio.get("grupo") or "").strip()
        grupo_nombre = str(cambio.get("grupo_nombre") or "").strip()
        if not (3 <= len(nombre) <= 60 and _SLUG.match(grupo) and 3 <= len(grupo_nombre) <= 60):
            raise _error(
                "CATEGORIA_INCOMPLETA",
                "Para agregar una categoría escribe su nombre, su grupo (código) y el nombre del grupo.",
            )
        if db.scalar(select(CategoriaPremio).where(func.lower(CategoriaPremio.nombre) == nombre.lower())):
            raise Conflicto("CATEGORIA_REPETIDA", "Ya existe una categoría con ese nombre.")
        return {
            "cambio": {"nombre": nombre, "grupo": grupo, "grupo_nombre": grupo_nombre, "estado": estado},
            "antes": None,
            "nueva": True,
        }
    if c.estado == estado:
        raise _error("SIN_CAMBIOS", "La categoría ya está en ese estado.", categoria=codigo)
    return {"cambio": {"estado": estado}, "antes": escritura_nucleo.foto_categoria(c), "nueva": False}


def _permisos_conocidos(db: Session) -> set[str]:
    from app.modulos.acceso.permisos_base import PERMISOS_POR_ROL

    conocidos = {p for lista in PERMISOS_POR_ROL.values() for p in lista}
    return conocidos | set(db.scalars(select(PermisoRol.permiso).distinct()))


def _validar_permiso(db: Session, rol: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    if rol not in {str(r) for r in ROLES_PANEL}:
        raise _error("ROL_INVALIDO", "Ese no es un rol del panel.", campo="objeto")
    permiso = str(cambio.get("permiso") or "").strip()
    if permiso not in _permisos_conocidos(db):
        raise _error("PERMISO_DESCONOCIDO", "Ese permiso no existe en la matriz.", campo="permiso")
    dar = cambio.get("dar")
    if not isinstance(dar, bool):
        raise _error("VALOR_INVALIDO", "Di si se da (true) o se quita (false) el permiso.", campo="dar")
    if not dar and (rol, permiso) in PERMISOS_PROTEGIDOS:
        raise Conflicto(
            "PERMISO_PROTEGIDO",
            "Ese permiso no se le quita al superadministrador: nadie podría volver a aprobar la configuración.",
        )
    tiene = db.get(PermisoRol, (rol, permiso)) is not None
    if tiene == dar:
        raise _error("SIN_CAMBIOS", "El rol ya está así.", rol=rol, permiso=permiso)
    return {"permiso": permiso, "dar": dar, "antes": tiene}


def _validar_rol_persona(db: Session, codigo: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    u = comun.usuario_por_codigo(db, codigo)
    if not permisos.tiene_acceso_panel(u):
        raise _error("NO_ES_DEL_EQUIPO", "Esa persona no es del equipo del panel.", usuario=u.codigo)
    rol = str(cambio.get("rol") or "").strip()
    if rol not in ROLES_ASIGNABLES:
        raise _error("ROL_INVALIDO", "Elige un rol del panel.", campo="rol", opciones=ROLES_ASIGNABLES)
    actuales = permisos.roles_panel(u)
    if actuales == [rol]:
        raise _error("SIN_CAMBIOS", "La persona ya tiene ese rol.", usuario=u.codigo)
    return {"rol": rol, "antes": actuales, "usuario_id": str(u.id)}


def _validar_pais(db: Session, codigo: str, cambio: dict[str, Any], _m: str | None) -> dict[str, Any]:
    p = escritura_nucleo.pais(db, codigo)
    sobran = sorted(set(cambio) - {"autoridad", "idioma_legal", "activo"})
    if sobran:
        raise _error("CAMBIO_INVALIDO", "De un país cambian la autoridad, el idioma legal y el estado.", campos=sobran)
    nuevo: dict[str, Any] = {}
    if "autoridad" in cambio:
        nombre = str(cambio["autoridad"] or "").strip()
        if not 3 <= len(nombre) <= 80:
            raise _error("CAMBIO_INVALIDO", "Escribe el nombre de la autoridad (3 a 80 caracteres).", campo="autoridad")
        nuevo["autoridad"] = nombre
    if "idioma_legal" in cambio:
        idioma = cambio["idioma_legal"]
        if idioma not in IDIOMAS:
            raise _error("CAMBIO_INVALIDO", "Elige español, inglés o portugués.", campo="idioma_legal")
        faltan = internacional.textos_que_faltan(db, p, idioma)
        if faltan:
            raise _error(
                "CAMBIO_INVALIDO",
                "Faltan los textos legales de este país en ese idioma.",
                campo="idioma_legal",
                faltan=faltan,
            )
        nuevo["idioma_legal"] = idioma
    if "activo" in cambio:
        activo = cambio["activo"]
        if not isinstance(activo, bool):
            raise _error("CAMBIO_INVALIDO", "Di si el país queda abierto (true) o cerrado (false).", campo="activo")
        if activo and codigo not in internacional.CON_REGLAS:
            raise Conflicto("PAIS_SIN_REGLAS", internacional.SIN_REGLAS, detalles={"pais": codigo})
        if activo and (faltan := internacional.sin_textos(db, p)):
            raise Conflicto(
                "PAIS_SIN_TEXTOS",
                "Este país todavía no se puede abrir: faltan sus textos legales revisados.",
                detalles={"pais": codigo, "faltan": faltan},
            )
        if not activo and p.activo and [x.codigo for x in internacional.paises(db) if x.activo] == [codigo]:
            raise Conflicto(
                "UNICO_PAIS_ABIERTO",
                "Es el único país abierto y no se puede cerrar. Para parar las compras, suspende las ventas.",
            )
        nuevo["activo"] = activo
    antes = escritura_nucleo.foto_pais(p)
    if all(antes[k] == v for k, v in nuevo.items()):
        raise _error("SIN_CAMBIOS", "No hay cambios en el país.", pais=codigo)
    return {"cambio": nuevo, "antes": antes}


VALIDADORES = {
    SeccionConfig.PARAMETRO: _validar_parametro,
    SeccionConfig.LOTERIA: _validar_loteria,
    SeccionConfig.TAMANO: _validar_tamano,
    SeccionConfig.CATEGORIA: _validar_categoria,
    SeccionConfig.PERMISO: _validar_permiso,
    SeccionConfig.ROL_PERSONA: _validar_rol_persona,
    SeccionConfig.PAIS: _validar_pais,
}


def _normalizar_objeto(seccion: str, objeto: str) -> str:
    objeto = (objeto or "").strip()
    return objeto.upper() if seccion in (SeccionConfig.ROL_PERSONA, SeccionConfig.PAIS) else objeto.lower()


# ---- Pedir (primera aprobación) --------------------------------------------------------------------------


def pedir_cambio(db: Session, actor: Usuario, datos: dict[str, Any]) -> Aprobacion:
    seccion = datos.get("seccion")
    if seccion not in ACCIONES:
        raise _error("SECCION_INVALIDA", "Elige qué cambias.", campo="seccion", opciones=sorted(ACCIONES))
    accion = ACCIONES[seccion][0]
    objeto = _normalizar_objeto(seccion, str(datos.get("objeto") or ""))
    pedido = {"cambio": datos.get("cambio") or {}, "vigente_desde": datos.get("vigente_desde")}
    # aprobaciones.pedir valida permiso, motivo y «una pendiente por objeto»; llama a _validar_pedido y hace commit.
    return aprobaciones.pedir(
        db, actor, accion, objeto, datos.get("motivo_codigo"), datos.get("motivo_detalle"), pedido
    )


def _hacer_validar_pedido(seccion: str):  # type: ignore[no-untyped-def]
    def validar_pedido(db: Session, objeto_id: str, datos: dict[str, Any], actor: Usuario) -> dict[str, Any]:
        cambio = datos.get("cambio")
        if not isinstance(cambio, dict) or not cambio:
            raise _error("CAMBIO_REQUERIDO", "Di qué cambia.", campo="cambio")
        normalizado = VALIDADORES[seccion](db, objeto_id, cambio, None)
        vigente = _vigente_desde(datos.get("vigente_desde"))
        return {"seccion": seccion, "objeto": objeto_id, **normalizado, "vigente_desde": vigente}

    return validar_pedido


def _separacion(db: Session, ap: Aprobacion, actor: Usuario, paso: str) -> str | None:
    """Nadie cambia su propio rol ni aprueba un cambio sobre sí mismo. Un parámetro de ley pide motivo de norma."""
    seccion = SECCION_DE_ACCION.get(ap.accion)
    if seccion == SeccionConfig.ROL_PERSONA and (ap.datos or {}).get("usuario_id") == str(actor.id):
        return "No puedes pedir ni aprobar un cambio sobre tu propio rol: lo hacen otras dos personas."
    es_ley = (ap.datos or {}).get("fuente") == "ley"
    if paso == "pedir" and seccion == SeccionConfig.PARAMETRO and es_ley and ap.motivo_codigo != MOTIVO_NORMA:
        raise ErrorClover(
            "NORMA_REQUERIDA",
            "Este valor viene de la ley: solo cambia con una norma o una instrucción de la autoridad. "
            "Elige ese motivo y cita la norma en el detalle.",
            422,
            detalles={"clave": ap.objeto_id, "motivo_requerido": MOTIVO_NORMA},
        )
    return None


# ---- Aprobar (segunda aprobación): aplica ya o programa ----------------------------------------------------


def _aplicar(db: Session, seccion: str, objeto: str, datos: dict[str, Any]) -> tuple[Any, Any]:
    """Escribe el cambio en el núcleo (adaptador aislado). Verifica que nada cambió desde el pedido."""
    if seccion == SeccionConfig.PARAMETRO:
        vigente = escritura_nucleo.parametro(db, objeto, bloquear=True).valor
        if vigente != datos.get("valor_anterior"):
            raise Conflicto(
                "CAMBIO_ENTRE_TANTO",
                "El valor cambió después de este pedido. Recházalo y pide uno nuevo sobre el valor vigente.",
                detalles={"objeto": objeto, "vigente": vigente},
            )
        param = escritura_nucleo.parametro(db, objeto)
        return escritura_nucleo.cambiar_parametro(db, objeto, validar_valor(param, datos["valor"]))
    if seccion == SeccionConfig.LOTERIA:
        actual = escritura_nucleo.foto_loteria(escritura_nucleo.loteria(db, objeto, bloquear=True))
        if actual != datos.get("antes"):
            raise Conflicto("CAMBIO_ENTRE_TANTO", "La lotería cambió después de este pedido. Pide uno nuevo.")
        return escritura_nucleo.cambiar_loteria(db, objeto, datos["cambio"])
    if seccion == SeccionConfig.TAMANO:
        t = escritura_nucleo.tamano(db, int(objeto), bloquear=True)
        if t is None or t.estado != datos.get("antes"):
            raise Conflicto("CAMBIO_ENTRE_TANTO", "El tamaño cambió después de este pedido. Pide uno nuevo.")
        return escritura_nucleo.cambiar_tamano(db, int(objeto), datos["estado"])
    if seccion == SeccionConfig.CATEGORIA:
        actual = escritura_nucleo.foto_categoria(escritura_nucleo.categoria(db, objeto, bloquear=True))
        if actual != datos.get("antes"):
            raise Conflicto("CAMBIO_ENTRE_TANTO", "La categoría cambió después de este pedido. Pide uno nuevo.")
        return escritura_nucleo.cambiar_categoria(db, objeto, datos["cambio"])
    if seccion == SeccionConfig.PERMISO:
        return escritura_nucleo.cambiar_permiso(db, objeto, datos["permiso"], datos["dar"])
    if seccion == SeccionConfig.ROL_PERSONA:
        u = comun.usuario_por_codigo(db, objeto)
        if permisos.roles_panel(u) != datos.get("antes"):
            raise Conflicto("CAMBIO_ENTRE_TANTO", "El rol de la persona cambió después de este pedido.")
        return escritura_nucleo.cambiar_rol_persona(db, u, datos["rol"], {str(r) for r in ROLES_PANEL})
    if seccion == SeccionConfig.PAIS:
        if escritura_nucleo.foto_pais(escritura_nucleo.pais(db, objeto, bloquear=True)) != datos.get("antes"):
            raise Conflicto("CAMBIO_ENTRE_TANTO", "El país cambió después de este pedido. Pide uno nuevo.")
        _validar_pais(db, objeto, datos["cambio"], None)  # lo que se podía al pedir pudo cambiar
        return escritura_nucleo.cambiar_pais(db, objeto, datos["cambio"])
    raise _error("SECCION_INVALIDA", "Sección desconocida.")


def _despues_esperado(seccion: str, datos: dict[str, Any]) -> Any:
    if seccion == SeccionConfig.PARAMETRO:
        return datos["valor"]
    if seccion == SeccionConfig.TAMANO:
        return datos["estado"]
    if seccion == SeccionConfig.PERMISO:
        return {"permiso": datos["permiso"], "dar": datos["dar"]}
    if seccion == SeccionConfig.ROL_PERSONA:
        return {"rol": datos["rol"]}
    return datos.get("cambio")


def al_aprobar(db: Session, ap: Aprobacion, actor: Usuario) -> dict[str, Any]:
    datos = ap.datos or {}
    seccion = datos["seccion"]
    objeto = datos["objeto"]
    vigente = date.fromisoformat(datos["vigente_desde"]) if datos.get("vigente_desde") else None
    ahora = reloj.ahora()
    cambio = SopCambioConfig(
        id=uuid.uuid4(),
        seccion=seccion,
        objeto=objeto,
        antes=datos.get("valor_anterior", datos.get("antes")),
        despues=_despues_esperado(seccion, datos),
        aprobacion_codigo=ap.codigo,
        motivo_codigo=ap.motivo_codigo,
        motivo_detalle=ap.motivo_detalle,
        pedido_por=ap.pedida_por,
        aprobado_por=actor.id,
        aprobado_en=ahora,
        vigente_desde=vigente,
        estado=EstadoCambioConfig.PROGRAMADO,
    )
    db.add(cambio)
    if vigente is not None and vigente > reloj.hoy_bogota():
        db.flush()
        auditoria.registrar(
            db,
            "configuracion.cambio_programado",
            "configuracion",
            f"{seccion}:{objeto}",
            actor,
            {"seccion": seccion, "objeto": objeto, "vigente_desde": vigente.isoformat(), "aprobacion": ap.codigo},
        )
        return {"estado": "programado", "vigente_desde": vigente.isoformat(), "seccion": seccion, "objeto": objeto}
    antes, despues = _aplicar(db, seccion, objeto, datos)
    _marcar_aplicado(db, cambio, antes, despues, actor)
    return {"estado": "aplicado", "seccion": seccion, "objeto": objeto, "antes": antes, "despues": despues}


def _marcar_aplicado(db: Session, cambio: SopCambioConfig, antes: Any, despues: Any, actor: Usuario | None) -> None:
    MAQUINA_CAMBIO_CONFIG.validar(cambio.estado, EstadoCambioConfig.APLICADO)
    cambio.estado = EstadoCambioConfig.APLICADO
    cambio.antes = antes
    cambio.despues = despues
    cambio.aplicado_en = reloj.ahora()
    # Un cambio aplicado deja sin efecto los programados anteriores sobre el mismo objeto.
    for viejo in db.scalars(
        select(SopCambioConfig).where(
            SopCambioConfig.seccion == cambio.seccion,
            SopCambioConfig.objeto == cambio.objeto,
            SopCambioConfig.estado == EstadoCambioConfig.PROGRAMADO,
            SopCambioConfig.id != cambio.id,
        )
    ):
        viejo.estado = EstadoCambioConfig.ANULADO
    db.flush()
    auditoria.registrar(
        db,
        "configuracion.cambio_aplicado",
        "configuracion",
        f"{cambio.seccion}:{cambio.objeto}",
        actor,
        {
            "seccion": cambio.seccion,
            "objeto": cambio.objeto,
            "antes": antes,
            "despues": despues,
            "aprobacion": cambio.aprobacion_codigo,
            "pedido_por": str(cambio.pedido_por),
            "aprobado_por": str(cambio.aprobado_por),
        },
        actor_rol=None if actor else "sistema",
    )
    eventos.publicar(db, "configuracion.cambio_aplicado", {"seccion": cambio.seccion, "objeto": cambio.objeto})


def trabajo_aplicar_programados(db: Session) -> int:
    """Aplica los cambios programados cuya fecha llegó. Si el objeto cambió entre tanto, el cambio queda anulado."""
    hoy = reloj.hoy_bogota()
    aplicados = 0
    for cambio in list(
        db.scalars(
            select(SopCambioConfig)
            .where(SopCambioConfig.estado == EstadoCambioConfig.PROGRAMADO, SopCambioConfig.vigente_desde <= hoy)
            .order_by(SopCambioConfig.aprobado_en)
            .with_for_update(skip_locked=True)
        )
    ):
        ap = aprobaciones.obtener(db, cambio.aprobacion_codigo)
        punto = db.begin_nested()
        try:
            antes, despues = _aplicar(db, cambio.seccion, cambio.objeto, ap.datos or {})
            _marcar_aplicado(db, cambio, antes, despues, None)
            punto.commit()
            aplicados += 1
        except ErrorClover as e:
            punto.rollback()
            cambio.estado = EstadoCambioConfig.ANULADO
            auditoria.registrar(
                db,
                "configuracion.cambio_anulado",
                "configuracion",
                f"{cambio.seccion}:{cambio.objeto}",
                None,
                {"aprobacion": cambio.aprobacion_codigo, "codigo_error": e.codigo, "motivo": e.mensaje},
            )
    db.commit()
    return aplicados


def registrar_acciones() -> None:
    for seccion, (accion, objeto_tipo, permiso_pedir) in ACCIONES.items():
        validar = _hacer_validar_pedido(seccion)
        aprobaciones.registrar_accion(
            accion,
            objeto_tipo,
            permiso_pedir,
            "configuracion.aprobar",
            al_aprobar,
            validar,
            _separacion,
            lista_motivos=LISTA_MOTIVOS,
            lista_rechazo=LISTA_RECHAZO,
            titulo=TITULOS[seccion],
        )


# ---- Vista de A11 e historial ------------------------------------------------------------------------------


def _rifas_abiertas_por(db: Session, columna: Any) -> dict[Any, int]:
    return dict(
        db.execute(select(columna, func.count()).where(Rifa.estado.in_(ESTADOS_RIFA_ABIERTA)).group_by(columna)).all()
    )


def _pendientes(db: Session, lector: Usuario) -> list[dict[str, Any]]:
    filas = db.scalars(
        select(Aprobacion)
        .where(
            Aprobacion.accion.in_([*SECCION_DE_ACCION, "configuracion.cambiar_parametro"]),
            Aprobacion.estado == EstadoAprobacion.PENDIENTE,
        )
        .order_by(Aprobacion.pedida_en)
    )
    return [aprobaciones.salida(db, ap, lector) for ap in filas]


def _programados(db: Session) -> list[dict[str, Any]]:
    filas = db.scalars(
        select(SopCambioConfig)
        .where(SopCambioConfig.estado == EstadoCambioConfig.PROGRAMADO)
        .order_by(SopCambioConfig.vigente_desde)
    )
    return [_salida_cambio(db, c) for c in filas]


def _personas(db: Session, ids: set[uuid.UUID]) -> dict[uuid.UUID, Usuario]:
    return {u.id: u for u in db.scalars(select(Usuario).where(Usuario.id.in_(ids)))} if ids else {}


def _salida_cambio(db: Session, c: SopCambioConfig, personas: dict[uuid.UUID, Usuario] | None = None) -> dict:
    personas = personas or _personas(db, {c.pedido_por, c.aprobado_por})
    return {
        "id": str(c.id),
        "seccion": c.seccion,
        "objeto": c.objeto,
        "antes": c.antes,
        "despues": c.despues,
        "estado": c.estado,
        "vigente_desde": c.vigente_desde,
        "aplicado_en": c.aplicado_en,
        "aprobacion_codigo": c.aprobacion_codigo,
        "motivo_codigo": c.motivo_codigo,
        "motivo_detalle": c.motivo_detalle,
        "pedido_por": comun.persona_equipo(personas.get(c.pedido_por)),
        "aprobado_por": comun.persona_equipo(personas.get(c.aprobado_por)),
        "aprobado_en": c.aprobado_en,
    }


def historial(db: Session, seccion: str | None, pag: Paginacion) -> tuple[list[dict[str, Any]], int]:
    filtros = [SopCambioConfig.seccion == seccion] if seccion else []
    total = db.scalar(select(func.count()).select_from(SopCambioConfig).where(*filtros)) or 0
    filas = list(
        db.scalars(
            select(SopCambioConfig)
            .where(*filtros)
            .order_by(SopCambioConfig.aprobado_en.desc())
            .offset(pag.desde)
            .limit(pag.por_pagina)
        )
    )
    personas = _personas(db, {c.pedido_por for c in filas} | {c.aprobado_por for c in filas})
    return [_salida_cambio(db, c, personas) for c in filas], total


def aviso_sin_segunda(db: Session, ap: Aprobacion) -> str | None:
    """Texto si nadie distinto de quien propuso (ni la persona a quien le cambian el rol) puede aprobar el pedido."""
    fuera = {str(ap.pedida_por), (ap.datos or {}).get("usuario_id")}
    if any(str(u.id) not in fuera for u in permisos.personas_con(db, "configuracion.aprobar")):
        return None
    return "El cambio queda esperando: nadie más del equipo lo puede aprobar. Asigna el rol a otra persona."


def _proximo_sorteo(db: Session, lot: Loteria) -> dict[str, Any]:
    f = catalogo.proximo_sorteo(db, lot)
    return {
        "fecha": f.fecha,
        "sorteo_en": f.sorteo_en.astimezone(reloj.ZONA_NEGOCIO),
        "en_vez_de": f.en_vez_de,
        "festivo": f.festivo,
    }


def _fuentes(db: Session, lot: Loteria) -> list[dict[str, Any]]:
    """La página oficial y la segunda fuente: si Clover las lee solo y cómo le fue la última vez."""
    salida = []
    for numero in escritura_nucleo.LECTURAS.values():
        fila, lector = db.get(FuenteLoteria, (lot.codigo, numero)), fuentes.de(lot.codigo, numero)
        salida.append(
            {
                "fuente": numero,
                "nombre": lector.nombre if lector else None,
                "pagina": lector.pagina if lector else (lot.resultados_url if numero == 1 else None),
                "tiene_lector": lector is not None,
                "lee_sola": bool(fila and fila.habilitada and lector),
                "ultima_lectura_en": fila.ultima_lectura_en if fila else None,
                "falla": fila.ultima_falla if fila else None,
            }
        )
    return salida


def vista(db: Session, lector: Usuario) -> dict[str, Any]:
    por_loteria = _rifas_abiertas_por(db, Rifa.loteria_codigo)
    por_tamano = _rifas_abiertas_por(db, Rifa.cantidad_boletos)
    programados = _programados(db)
    pendientes = _pendientes(db, lector)

    def pendiente_de(seccion: str, objeto: str) -> dict[str, Any] | None:
        for p in pendientes:
            if SECCION_DE_ACCION.get(p["accion"], SeccionConfig.PARAMETRO) == seccion and p["objeto_id"] == objeto:
                return {"codigo": p["codigo"], "datos": p["datos"]}
        return None

    def programado_de(seccion: str, objeto: str) -> dict[str, Any] | None:
        for c in programados:
            if c["seccion"] == seccion and c["objeto"] == objeto:
                return {"despues": c["despues"], "vigente_desde": c["vigente_desde"]}
        return None

    loterias = [
        {
            "codigo": lot.codigo,
            "nombre": lot.nombre,
            "dia_semana": lot.dia_semana,
            "dia_texto": DIAS[lot.dia_semana],
            "hora_sorteo": lot.hora_sorteo.strftime("%H:%M"),
            "habilitada": lot.habilitada,
            "resultados_url": lot.resultados_url,
            "regla_festivo": lot.regla_festivo,
            "proximo_sorteo": _proximo_sorteo(db, lot),
            "fuentes": _fuentes(db, lot),
            "rifas_abiertas": por_loteria.get(lot.codigo, 0),
            "pendiente": pendiente_de(SeccionConfig.LOTERIA, lot.codigo),
            "programado": programado_de(SeccionConfig.LOTERIA, lot.codigo),
        }
        for lot in db.scalars(select(Loteria).order_by(Loteria.dia_semana, Loteria.codigo))
    ]
    parametros = [
        {
            "clave": p.clave,
            "valor": p.valor,
            "unidad": p.unidad,
            "fuente": p.fuente,
            "descripcion": p.descripcion,
            "pide_norma": p.fuente == "ley",
            "rango": juego.rango(p.clave),
            "pendiente": pendiente_de(SeccionConfig.PARAMETRO, p.clave),
            "programado": programado_de(SeccionConfig.PARAMETRO, p.clave),
        }
        for p in db.scalars(select(Parametro).order_by(Parametro.clave))
    ]
    tamanos = [
        {
            "cantidad": t.cantidad,
            "cifras": t.cifras,
            "estado": t.estado,
            "fuente": t.fuente,
            "descripcion": t.descripcion,
            "rifas_abiertas": por_tamano.get(t.cantidad, 0),
            "pendiente": pendiente_de(SeccionConfig.TAMANO, str(t.cantidad)),
            "programado": programado_de(SeccionConfig.TAMANO, str(t.cantidad)),
        }
        for t in db.scalars(select(TamanoRifa).order_by(TamanoRifa.cantidad))
    ]
    categorias = [
        {
            "codigo": c.codigo,
            "nombre": c.nombre,
            "grupo": c.grupo,
            "grupo_nombre": c.grupo_nombre,
            "estado": c.estado,
            "pendiente": pendiente_de(SeccionConfig.CATEGORIA, c.codigo),
        }
        for c in db.scalars(select(CategoriaPremio).order_by(CategoriaPremio.orden, CategoriaPremio.nombre))
    ]
    equipo_ids = set(db.scalars(select(UsuarioRol.usuario_id).where(UsuarioRol.rol.in_([str(r) for r in ROLES_PANEL]))))
    equipo = [
        {
            **comun.persona_equipo(u),
            "roles": permisos.roles_panel(u),
            "ultimo_ingreso": u.ultimo_ingreso,
            "segundo_factor": "activo" if u.contrasena_huella else "inactivo",
            "pendiente": pendiente_de(SeccionConfig.ROL_PERSONA, u.codigo),
        }
        for u in sorted(_personas(db, equipo_ids).values(), key=comun.nombre)
    ]
    autoridad = proveedores.obtener("autoridad")
    falta = carga.que_falta(db, internacional.paises(db))
    paises = [
        {
            "que_falta": falta[p.codigo],
            "codigo": p.codigo,
            "nombre": p.nombre,
            "moneda": p.moneda,
            "idioma_legal": p.idioma_legal,
            "activo": p.activo,
            "autoridad": p.autoridad,
            "correo_autoridad": autoridad.correo(db) if p.codigo == "CO" else None,
            "avisos_guardados": autoridad.avisos_guardados(db) if p.codigo == "CO" else None,
            "se_puede_abrir": p.codigo in internacional.CON_REGLAS,
            "por_que_no": None if p.codigo in internacional.CON_REGLAS else internacional.SIN_REGLAS,
            "pendiente": pendiente_de(SeccionConfig.PAIS, p.codigo),
        }
        for p in internacional.paises(db)
    ]
    ultimo = db.scalar(select(func.max(SopCambioConfig.aplicado_en)))
    return {
        "vigente_desde": ultimo,
        "pendientes": pendientes,
        "programados": programados,
        "loterias": loterias,
        "festivos_loterias": cambio_fecha.festivos_que_mueven(db),
        "parametros": parametros,
        "tamanos": tamanos,
        "categorias": categorias,
        "categorias_prohibidas": CATEGORIAS_PROHIBIDAS,
        "matriz": permisos.matriz(db),
        "equipo": equipo,
        "paises": paises,
        "segunda_aprobacion": permisos.segunda_aprobacion(db),
        "roles_asignables": ROLES_ASIGNABLES,
        "puedes": {
            "proponer": permisos.puede(db, lector, "configuracion.proponer"),
            "editar": permisos.puede(db, lector, "configuracion.editar"),
            "aprobar": permisos.puede(db, lector, "configuracion.aprobar"),
        },
    }
