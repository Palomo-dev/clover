/**
 * Nombres y tipos de los archivos que entrega Clover (docs/documentos.md). Funciones puras:
 * las usan los dos repositorios («ejemplo» y «api») y los route handlers de descarga.
 */
import type { FormatoExportacion } from "./tipos/dinero";

export const TIPO_CONTENIDO = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
} as const satisfies Record<FormatoExportacion, string>;

/** Lee el formato de la URL; lo que no se reconoce queda en `omision`. */
export function leerFormato(v: string | null, omision: FormatoExportacion): FormatoExportacion {
  return v === "pdf" || v === "xlsx" || v === "csv" ? v : omision;
}

/** `clover-<qué es>-<código>[-<fecha>].<ext>`, igual que `archivos.nombre` del servidor. */
export function nombreArchivo(ext: FormatoExportacion, que: string, ...partes: (string | undefined)[]): string {
  const texto = ["clover", que, ...partes.filter(Boolean)].join("-");
  const limpio = texto.normalize("NFKD").replace(/\P{ASCII}/gu, "").toLowerCase();
  return `${limpio.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}.${ext}`;
}

/** El nombre que trae `Content-Disposition` (`filename*` manda sobre `filename`), sin carpetas ni comillas. */
export function nombreDeCabecera(cabecera: string | null): string | undefined {
  if (!cabecera) return undefined;
  const extendido = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(cabecera)?.[1];
  let nombre = /filename\s*=\s*"([^"]*)"/i.exec(cabecera)?.[1] ?? /filename\s*=\s*([^;\s]+)/i.exec(cabecera)?.[1];
  if (extendido) {
    try {
      nombre = decodeURIComponent(extendido.trim());
    } catch {
      // Mal escrito: queda el `filename` normal.
    }
  }
  return nombre?.split(/[\\/]/).pop()?.replace(/["\r\n]/g, "").trim() || undefined;
}

export type Celda = string | number | undefined;
/** Un reporte de datos: las claves de la primera fila y los valores crudos (fechas ISO, pesos enteros). */
export interface TablaCsv {
  claves: string[];
  filas: Celda[][];
}

/**
 * CSV limpio, igual que `a_csv` del servidor: las claves en la primera fila, coma, UTF-8 con BOM y nada más.
 * Lo que una hoja de cálculo leería como fórmula lleva un apóstrofo delante.
 */
export function csv({ claves, filas }: TablaCsv): string {
  const celda = (v: Celda) => {
    if (typeof v === "number") return String(v);
    const s = v === undefined ? "" : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[,"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [claves, ...filas].map((f) => f.map(celda).join(",")).join("\r\n") + "\r\n";
}
