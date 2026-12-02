import type { PantallaCola } from "@/datos/tipos/comun";
import type { NombreIcono } from "./Icono";

export interface ElementoMenu {
  pantalla: string;
  texto: string;
  ruta: string;
  icono: NombreIcono;
  cola?: PantallaCola;
}

/** Menú lateral: mismo orden, íconos y grupos que diseno/panel/armar.py. */
export const MENU: (ElementoMenu | { grupo: string })[] = [
  { pantalla: "A2", texto: "Tablero", ruta: "/tablero", icono: "tablero" },
  { grupo: "Operación" },
  { pantalla: "A3", texto: "Perfiles", ruta: "/perfiles", icono: "usuarios", cola: "A3" },
  { pantalla: "A4", texto: "Revisión de rifas", ruta: "/rifas", icono: "rifas", cola: "A4" },
  { pantalla: "A5", texto: "Autorizaciones", ruta: "/autorizaciones", icono: "autorizacion", cola: "A5" },
  { pantalla: "A6", texto: "Sorteos", ruta: "/sorteos", icono: "sorteo", cola: "A6" },
  { pantalla: "TA2", texto: "Transmisión", ruta: "/sorteos/transmision", icono: "video" },
  { pantalla: "TA3", texto: "Sellado de boletos", ruta: "/sellado", icono: "candado" },
  { grupo: "Dinero" },
  { pantalla: "A7", texto: "Finanzas", ruta: "/finanzas", icono: "finanzas", cola: "A7" },
  { pantalla: "A8", texto: "Entregas", ruta: "/entregas", icono: "entregas", cola: "A8" },
  { pantalla: "A9", texto: "Reclamos y fraude", ruta: "/reclamos", icono: "alerta", cola: "A9" },
  { grupo: "Moderación" },
  { pantalla: "A13", texto: "Videos", ruta: "/videos", icono: "video-revisado", cola: "A13" },
  { pantalla: "A14", texto: "Reportes", ruta: "/reportes", icono: "reportar", cola: "A14" },
  { pantalla: "A15", texto: "Sanciones", ruta: "/sanciones", icono: "bloquear", cola: "A15" },
  { pantalla: "A16", texto: "Calidad del asistente", ruta: "/asistente", icono: "asistente", cola: "A16" },
  { grupo: "Control" },
  { pantalla: "A10", texto: "Bitácora", ruta: "/bitacora", icono: "bitacora" },
  { pantalla: "A11", texto: "Configuración", ruta: "/configuracion", icono: "ajustes" },
  { pantalla: "A12", texto: "Fiscalización", ruta: "/fiscalizacion/rifas", icono: "auditar" },
];

/** Pestañas del rol de fiscalización (A12). */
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

/** Ruta de cada pantalla (para enlaces del tablero y de los avisos). */
export const RUTA_PANTALLA: Record<string, string> = Object.fromEntries(
  MENU.filter((e): e is ElementoMenu => "ruta" in e).map((e) => [e.pantalla, e.ruta]),
);
