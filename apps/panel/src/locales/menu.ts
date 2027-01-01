import type { Pendientes, Permiso } from "@/datos/tipos/comun";
import type { NombreIcono } from "./Icono";

export interface ElementoMenu {
  pantalla: string;
  texto: string;
  ruta: string;
  icono: NombreIcono;
  /** Rótulo del grupo al que pertenece. */
  grupo?: string;
  /** De dónde sale su número. */
  cola?: keyof Pendientes;
  /** Solo se muestra a quien tiene este permiso: el mismo que pide la pantalla. */
  permiso?: Permiso;
}

/** Menú del equipo: mismo orden, íconos y grupos que el diseño 2026. */
export const MENU: ElementoMenu[] = [
  { pantalla: "A2", texto: "Tablero", ruta: "/tablero", icono: "tablero", permiso: "tablero.ver" },
  { pantalla: "RV", texto: "Revisión automática", ruta: "/automatica", icono: "automatica", permiso: "revision.ver" },
  { pantalla: "A3", texto: "Perfiles", ruta: "/perfiles", icono: "usuarios", cola: "A3", grupo: "Operación", permiso: "perfiles.ver" },
  { pantalla: "A4", texto: "Revisión de rifas", ruta: "/rifas", icono: "rifas", cola: "A4", grupo: "Operación", permiso: "rifas.ver" },
  { pantalla: "A5", texto: "Autorizaciones", ruta: "/autorizaciones", icono: "autorizacion", cola: "A5", grupo: "Operación", permiso: "autorizaciones.ver" },
  { pantalla: "A6", texto: "Sorteos", ruta: "/sorteos", icono: "sorteo", cola: "A6", grupo: "Operación", permiso: "sorteos.ver" },
  { pantalla: "TA2", texto: "Transmisión", ruta: "/sorteos/transmision", icono: "video", grupo: "Operación", permiso: "transmision.ver" },
  { pantalla: "EV", texto: "En vivo", ruta: "/en-vivo", icono: "camara", cola: "EV", grupo: "Operación", permiso: "en_vivo.ver" },
  { pantalla: "TA3", texto: "Sellado de boletos", ruta: "/sellado", icono: "candado", grupo: "Operación", permiso: "sellado.ver" },
  { pantalla: "A7", texto: "Finanzas", ruta: "/finanzas", icono: "finanzas", cola: "A7", grupo: "Dinero", permiso: "finanzas.ver" },
  { pantalla: "A8", texto: "Entregas", ruta: "/entregas", icono: "entregas", cola: "A8", grupo: "Dinero", permiso: "entregas.ver" },
  { pantalla: "RC", texto: "Respaldos", ruta: "/respaldos", icono: "firma", grupo: "Dinero", permiso: "respaldos.ver" },
  { pantalla: "RG", texto: "Regalos", ruta: "/regalos", icono: "regalo", grupo: "Dinero", permiso: "regalos.ver" },
  { pantalla: "A9", texto: "Reclamos y fraude", ruta: "/reclamos", icono: "alerta", cola: "A9", grupo: "Dinero", permiso: "reclamos.ver" },
  { pantalla: "A13", texto: "Videos", ruta: "/videos", icono: "video-revisado", cola: "A13", grupo: "Moderación", permiso: "videos.ver" },
  { pantalla: "A14", texto: "Reportes", ruta: "/reportes", icono: "reportar", cola: "A14", grupo: "Moderación", permiso: "reportes.ver" },
  { pantalla: "A15", texto: "Sanciones", ruta: "/sanciones", icono: "bloquear", cola: "A15", grupo: "Moderación", permiso: "sanciones.ver" },
  { pantalla: "A16", texto: "Calidad del asistente", ruta: "/asistente", icono: "asistente", cola: "A16", grupo: "Moderación", permiso: "asistente.ver" },
  { pantalla: "JR", texto: "Juego responsable", ruta: "/juego", icono: "reloj", grupo: "Moderación", permiso: "juego.ver" },
  { pantalla: "A10", texto: "Bitácora", ruta: "/bitacora", icono: "bitacora", grupo: "Control", permiso: "bitacora.ver" },
  { pantalla: "A11", texto: "Configuración", ruta: "/configuracion", icono: "ajustes", grupo: "Control", permiso: "configuracion.ver" },
  { pantalla: "A12", texto: "Fiscalización", ruta: "/fiscalizacion/rifas", icono: "auditar", grupo: "Control", permiso: "fiscalizacion.ver" },
];

/** Menú de la autoridad (A12 y TA4): todo es de solo lectura. */
export const MENU_FISCAL: ElementoMenu[] = [
  { pantalla: "A12", texto: "Rifas", ruta: "/fiscalizacion/rifas", icono: "rifas" },
  { pantalla: "A12", texto: "Ventas", ruta: "/fiscalizacion/ventas", icono: "finanzas" },
  { pantalla: "A12", texto: "Resultados", ruta: "/fiscalizacion/resultados", icono: "sorteo" },
  { pantalla: "A12", texto: "Derechos", ruta: "/fiscalizacion/derechos", icono: "derechos-pagados" },
  { pantalla: "A12", texto: "Bitácora", ruta: "/fiscalizacion/bitacora", icono: "bitacora" },
  // TA4 · transparencia del sorteo (solo lectura)
  { pantalla: "TA4", texto: "Sorteos y pruebas", ruta: "/fiscalizacion/sorteos", icono: "sorteo" },
  { pantalla: "TA4", texto: "Boletos sellados", ruta: "/fiscalizacion/sellos", icono: "candado" },
  { pantalla: "TA4", texto: "Transmisiones", ruta: "/fiscalizacion/transmisiones", icono: "video" },
];
