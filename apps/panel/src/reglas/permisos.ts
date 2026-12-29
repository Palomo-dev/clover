import type { Permiso, Rol, Sesion } from "../datos/tipos/comun";

/**
 * Permisos por rol, según la matriz «Roles y permisos» de A11 (diseno/panel/g2.md):
 *
 * | Fila de la matriz                    | Op | Fin | Mod | Cum | Sup | Fis |
 * | Ver el tablero y las colas           | Sí | Sí  | Sí  | Sí  | Sí  | —   |
 * | Aprobar o rechazar perfiles          | Sí | —   | —   | Sí  | Sí  | —   |
 * | Aprobar, devolver o rechazar rifas   | Sí | —   | —   | Sí  | Sí  | —   |
 * | Radicar y registrar autorizaciones   | Sí | —   | —   | Sí  | Sí  | —   |
 * | Confirmar resultados de sorteos      | Sí | —   | —   | —   | Sí  | —   |
 * | Cerrar entregas                      | Sí | —   | —   | —   | Sí  | —   |
 * | Pedir desembolsos                    | Sí | Sí  | —   | —   | Sí  | —   |
 * | Aprobar desembolsos                  | —  | Sí  | —   | —   | Sí  | —   |
 * | Pedir y aprobar devoluciones         | —  | Sí  | —   | Sí  | Sí  | —   |
 * | Resolver casos y alertas de fraude   | Sí | —   | —   | Sí  | Sí  | —   |
 * | Moderar videos y reportes            | —* | —   | Sí  | —   | Sí  | —   |
 * | Sancionar usuarios                   | —* | —   | Sí  | Sí  | Sí  | —   |
 * | Ver la bitácora                      | Sí | Sí  | Sí  | Sí  | Sí  | Ver |
 * | Exportar reportes y bitácora         | —  | Sí  | —   | Sí  | Sí  | Sí  |
 * | Cambiar porcentajes y loterías       | —  | Prop| —   | Prop| Sí  | —   |
 * | Gestionar roles y permisos           | —  | —   | —   | —   | Sí  | —   |
 * | Consultar la fiscalización           | —  | —   | —   | Ver | Sí  | Sí  |
 * | Armar el sorteo con número aleatorio | Sí | —   | —   | Sí  | Sí  | —   |
 * | Firmar el acta del sorteo            | Sí | —   | —   | Sí  | Sí  | —   |
 * | Ver la transmisión                   | Sí | —   | —   | Sí  | Sí  | Ver |
 * | Operar la transmisión                | Sí | —   | —   | —   | Sí  | —   |
 * | Ver la cola de sellado               | Sí | Sí  | —   | Sí  | Sí  | Ver |
 * | Reintentar un lote de sellado        | —  | —   | —   | Sí  | Sí  | —   |
 * | Confirmar cuentas bancarias          | —  | Sí  | —   | —   | Sí  | —   |
 * | Decidir las fotos por revisar        | Sí | —   | Sí  | —   | Sí  | —   |
 *
 * Transparencia (TA1–TA4): el doble control son dos personas distintas con `sorteos.armar`
 * (una arma, otra aprueba el armado) y dos con `sorteos.firmar_acta`. Nadie pide, repite ni
 * elige el número: lo pide el sistema a la hora autorizada. La autoridad ve TA4 en A12.
 *
 * (*) El diseño de A14 y A15 muestra a Operaciones (Andrea Gómez) sancionando y dando
 * la primera aprobación de una expulsión: Operaciones también modera.
 * Cumplimiento captura fuentes y pide correcciones de sorteos (A6), pero no confirma.
 * Del equipo, quien tiene `fiscalizacion.ver` ve A12 en solo lectura; nadie del
 * equipo tiene `fiscalizacion.exportar` (exporta la autoridad).
 */

const VER_COLAS: Permiso[] = [
  "tablero.ver", "perfiles.ver", "rifas.ver", "autorizaciones.ver", "sorteos.ver", "finanzas.ver", "entregas.ver",
  "reclamos.ver", "videos.ver", "reportes.ver", "sanciones.ver", "asistente.ver", "bitacora.ver", "configuracion.ver",
];
const OPERAR_RIFAS: Permiso[] = ["perfiles.decidir", "rifas.decidir", "rifas.reabrir", "autorizaciones.tramitar"];
const RESOLVER_CASOS: Permiso[] = ["reclamos.resolver", "reclamos.bloquear"];
const MODERAR: Permiso[] = ["videos.decidir", "reportes.sancionar", "asistente.corregir"];
const SANCIONAR: Permiso[] = ["reportes.sancionar", "sanciones.decidir", "sanciones.expulsar"];

const unicos = (...listas: Permiso[][]): Permiso[] => [...new Set(listas.flat())];

/** Permisos por rol. La matriz editable de A11 parte de aquí. */
export const PERMISOS_POR_ROL: Record<Rol, Permiso[]> = {
  operaciones: unicos(
    VER_COLAS, OPERAR_RIFAS, RESOLVER_CASOS,
    ["sorteos.capturar", "sorteos.confirmar", "sorteos.corregir", "entregas.cerrar", "finanzas.pedir"],
    ["sorteos.armar", "sorteos.firmar_acta", "transmision.ver", "transmision.operar", "sellado.ver"],
    MODERAR, SANCIONAR, ["fotos.decidir"],
  ),
  finanzas: [
    "tablero.ver", "finanzas.ver", "finanzas.pedir", "finanzas.aprobar", "finanzas.devolver", "cuentas.confirmar",
    "entregas.ver", "reclamos.ver", "bitacora.ver", "bitacora.exportar", "configuracion.ver", "configuracion.proponer",
    "sellado.ver",
  ],
  moderacion: unicos(
    ["tablero.ver", "videos.ver", "reportes.ver", "sanciones.ver", "asistente.ver", "reclamos.ver", "bitacora.ver", "configuracion.ver"],
    MODERAR, SANCIONAR, ["fotos.decidir"],
  ),
  cumplimiento: unicos(
    VER_COLAS, OPERAR_RIFAS, RESOLVER_CASOS,
    ["sorteos.capturar", "sorteos.corregir", "finanzas.devolver", "bitacora.exportar", "configuracion.proponer", "fiscalizacion.ver"],
    ["sorteos.armar", "sorteos.firmar_acta", "transmision.ver", "sellado.ver", "sellado.reintentar"],
    SANCIONAR,
  ),
  superadministrador: unicos(
    VER_COLAS, OPERAR_RIFAS, RESOLVER_CASOS,
    ["sorteos.capturar", "sorteos.confirmar", "sorteos.corregir", "entregas.cerrar"],
    ["sorteos.armar", "sorteos.firmar_acta", "transmision.ver", "transmision.operar", "sellado.ver", "sellado.reintentar"],
    ["finanzas.pedir", "finanzas.aprobar", "finanzas.devolver", "cuentas.confirmar"],
    MODERAR, SANCIONAR, ["fotos.decidir"],
    ["bitacora.exportar", "configuracion.proponer", "configuracion.editar", "configuracion.aprobar", "fiscalizacion.ver"],
  ),
  fiscalizacion: ["fiscalizacion.ver", "fiscalizacion.exportar"],
};

export function tienePermiso(sesion: Pick<Sesion, "permisos">, permiso: Permiso): boolean {
  return sesion.permisos.includes(permiso);
}

export function esSoloLectura(sesion: Pick<Sesion, "persona">): boolean {
  return sesion.persona.rol === "fiscalizacion";
}
