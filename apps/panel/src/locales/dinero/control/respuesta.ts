/**
 * Respuestas de los route handlers de descarga de A6, A7, A10 y A12: el archivo con
 * `Content-Disposition: attachment`, o el mensaje de error en texto para que el
 * diálogo lo muestre junto al campo.
 */
import type { CodigoError } from "@/datos/tipos/comun";
import type { ArchivoExportado } from "@/datos/tipos/dinero";

/** Lo que el navegador puede mostrar sin riesgo. Nada que pueda traer código, como HTML o SVG. */
const SE_MUESTRAN = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

/** El archivo sale con los mismos bytes con que llegó: aquí no se convierte nada a texto. Con `mostrar` se abre en la pestaña en vez de bajarse. */
export function respuestaArchivo(a: Pick<ArchivoExportado, "nombre" | "tipoContenido" | "contenido"> & Partial<ArchivoExportado>, mostrar = false): Response {
  const modo = mostrar && SE_MUESTRAN.has(a.tipoContenido.split(";")[0]?.trim().toLowerCase() ?? "") ? "inline" : "attachment";
  return new Response(a.contenido, {
    headers: {
      "Content-Type": a.tipoContenido,
      "Content-Disposition": `${modo}; filename="${a.nombre.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(a.huella ? { "X-Huella": a.huella } : {}),
      ...(a.registros !== undefined ? { "X-Filas": String(a.registros) } : {}),
      ...(a.exportacion ? { "X-Exportacion": a.exportacion } : {}),
    },
  });
}

/** Lo que el navegador pide de un video: qué pedazo, y si el que tiene a medias todavía sirve. */
export function pedazoPedido(cabeceras: Headers): Record<string, string> {
  return Object.fromEntries(["range", "if-range"].flatMap((c) => (cabeceras.get(c) ? [[c, cabeceras.get(c) as string]] : [])));
}

const DEL_VIDEO = ["content-type", "content-length", "content-range", "accept-ranges", "etag"];

/**
 * Pasa el video del servidor al navegador mientras llega, sin juntarlo aquí. Si el servidor dio un enlace firmado del
 * almacén, el navegador lo baja directo.
 */
export function pasarVideo(res: Response): Response {
  const enlace = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && enlace) return new Response(null, { status: 307, headers: { Location: enlace, "Cache-Control": "private, no-store" } });
  if (res.status !== 416 && !res.headers.get("content-type")?.startsWith("video/")) {
    void res.body?.cancel();
    return respuestaError("Ese archivo no es un video.");
  }
  const cabeceras = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const c of DEL_VIDEO) {
    const v = res.headers.get(c);
    if (v) cabeceras.set(c, v);
  }
  return new Response(res.body, { status: res.status, headers: cabeceras });
}

const ESTADO_HTTP: Partial<Record<CodigoError, number>> = { sin_permiso: 403, solo_lectura: 403, no_encontrado: 404 };

export function respuestaError(mensaje: string, error?: CodigoError): Response {
  return new Response(mensaje, {
    status: (error && ESTADO_HTTP[error]) ?? 400,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
