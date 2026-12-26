/**
 * Archivos del alta (R2 certificado de Cámara de Comercio, R5 certificación bancaria) según la tabla del paquete
 * `LIMITES_ARCHIVO` (Coljuegos 2025, A-13: documentos solo en PDF). Nada de tipos ni tamaños escritos a mano.
 */
import { LIMITES_ARCHIVO, textoArchivosPermitidos, validarArchivo, type PropositoArchivo } from "@clover/datos-rifadores";

const MIME: Record<string, string> = { PDF: "application/pdf", JPG: "image/jpeg", PNG: "image/png", WEBP: "image/webp" };

/** true si el propósito solo admite documentos PDF (no se ofrecen fotos ni cámara). */
export function soloPdf(proposito: PropositoArchivo): boolean {
  return LIMITES_ARCHIVO[proposito].tipos.every((t) => t === "PDF");
}

/** Tipos MIME para `DocumentPicker.getDocumentAsync({ type })`. */
export function tiposSelector(proposito: PropositoArchivo): string[] {
  return LIMITES_ARCHIVO[proposito].tipos.map((t) => MIME[t]).filter((m): m is string => Boolean(m));
}

/** Lo que se dice antes de subir: «Solo PDF, hasta 10 MB.». */
export const textoPermitidos = textoArchivosPermitidos;

/** Mensaje de error del archivo elegido, o null si sirve (los mismos mensajes que la API). */
export function errorArchivo(proposito: PropositoArchivo, a: { name: string; mimeType?: string | null; size?: number | null }): string | null {
  return validarArchivo(proposito, { nombre: a.name, ...(a.mimeType ? { tipo: a.mimeType } : {}), tamano: a.size ?? 0 })?.mensaje ?? null;
}

/** «420 KB» o «1,2 MB». */
export function textoTamano(bytes: number): string {
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** «PDF · 420 KB»; en el ejemplo, también «expedido el 27/02/2025». */
export function detalleArchivo(a: { nombre: string; expedido?: string; tamano?: number }, expedido = "expedido"): string {
  const tipo = a.nombre.includes(".") ? a.nombre.split(".").pop()?.toUpperCase() : undefined;
  return [tipo, a.tamano ? textoTamano(a.tamano) : undefined, a.expedido ? `${expedido} el ${a.expedido}` : undefined].filter(Boolean).join(" · ");
}
