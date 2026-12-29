/**
 * Respuestas de los route handlers de descarga de A6, A7, A10 y A12: el archivo con
 * `Content-Disposition: attachment`, o el mensaje de error en texto para que el
 * diálogo lo muestre junto al campo.
 */
import type { CodigoError } from "@/datos/tipos/comun";
import type { ArchivoExportado } from "@/datos/tipos/dinero";

/** El archivo sale con los mismos bytes con que llegó: aquí no se convierte nada a texto. */
export function respuestaArchivo(a: Pick<ArchivoExportado, "nombre" | "tipoContenido" | "contenido"> & Partial<ArchivoExportado>): Response {
  return new Response(a.contenido, {
    headers: {
      "Content-Type": a.tipoContenido,
      "Content-Disposition": `attachment; filename="${a.nombre.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(a.huella ? { "X-Huella": a.huella } : {}),
      ...(a.registros !== undefined ? { "X-Filas": String(a.registros) } : {}),
      ...(a.exportacion ? { "X-Exportacion": a.exportacion } : {}),
    },
  });
}

const ESTADO_HTTP: Partial<Record<CodigoError, number>> = { sin_permiso: 403, solo_lectura: 403, no_encontrado: 404 };

export function respuestaError(mensaje: string, error?: CodigoError): Response {
  return new Response(mensaje, {
    status: (error && ESTADO_HTTP[error]) ?? 400,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
