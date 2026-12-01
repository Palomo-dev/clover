/**
 * Reglas del archivo de video (R20, supuestos del diseño: 15 a 60 segundos, hasta 200 MB,
 * MP4 o MOV, vertical 9:16). Devuelven el texto exacto del error o `null`.
 */
export const VIDEO_MIN_SEGUNDOS = 15;
export const VIDEO_MAX_SEGUNDOS = 60;
export const VIDEO_MAX_MB = 200;

export interface ArchivoVideo {
  nombre: string;
  ancho?: number;
  alto?: number;
  /** Duración en milisegundos (como la da expo-image-picker). */
  duracionMs?: number | null;
  bytes?: number | null;
  tipo?: string | null;
}

/** `102` → `01:42`. */
export function mmss(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function validarVideo(a: ArchivoVideo): string | null {
  const formato = /\.(mp4|mov)$/i.test(a.nombre) || /video\/(mp4|quicktime)/i.test(a.tipo ?? "");
  if (!formato) return "No podemos leer este archivo. Usa un video MP4 o MOV.";
  if (a.ancho && a.alto && a.ancho > a.alto) return "Este video es horizontal. Clover solo publica videos verticales (9:16).";
  if (a.duracionMs) {
    const s = a.duracionMs / 1000;
    if (s > VIDEO_MAX_SEGUNDOS) return `El video dura ${mmss(s)}. El máximo es ${mmss(VIDEO_MAX_SEGUNDOS)}.`;
    if (s < VIDEO_MIN_SEGUNDOS) return `El video dura ${mmss(s)}. El mínimo es ${mmss(VIDEO_MIN_SEGUNDOS)}.`;
  }
  if (a.bytes && a.bytes > VIDEO_MAX_MB * 1024 * 1024) return `El video pesa ${Math.round(a.bytes / 1024 / 1024)} MB. El máximo es ${VIDEO_MAX_MB} MB.`;
  return null;
}

/** «00:30 · 48 MB · 1080 × 1920». */
export function datosArchivo(a: ArchivoVideo): string {
  const partes = [
    a.duracionMs ? mmss(a.duracionMs / 1000) : null,
    a.bytes ? `${Math.round(a.bytes / 1024 / 1024)} MB` : null,
    a.ancho && a.alto ? `${a.ancho} × ${a.alto}` : null,
  ].filter(Boolean);
  return partes.join(" · ");
}

/** Errores de ejemplo para revisar con `?variante=error-…`. */
export const ARCHIVOS_CON_ERROR: Record<string, ArchivoVideo> = {
  "error-horizontal": { nombre: "moto.mp4", ancho: 1920, alto: 1080, duracionMs: 30000 },
  "error-largo": { nombre: "moto.mp4", ancho: 1080, alto: 1920, duracionMs: 102000 },
  "error-corto": { nombre: "moto.mp4", ancho: 1080, alto: 1920, duracionMs: 9000 },
  "error-pesado": { nombre: "moto.mov", ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 312 * 1024 * 1024 },
  "error-formato": { nombre: "moto.avi" },
};
