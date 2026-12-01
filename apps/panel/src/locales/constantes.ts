/** Nombres de cookies del panel (módulo sin "use client" para poder leerlo en el servidor). */
export const COOKIE_AVISO = "clover_panel_aviso";

/** Preferencia del menú lateral: «abierto», «contraido» o, si nunca eligió, «auto». */
export const COOKIE_MENU = "clover_panel_menu";
export type PreferenciaMenu = "abierto" | "contraido" | "auto";

export function leerPreferenciaMenu(valor: string | undefined): PreferenciaMenu {
  return valor === "abierto" || valor === "contraido" ? valor : "auto";
}

/** Ancho mínimo para el que se pensó el panel; por debajo se avisa una vez. */
export const ANCHO_RECOMENDADO = 1280;
export const CLAVE_AVISO_ANCHO = "clover_panel_aviso_ancho";
