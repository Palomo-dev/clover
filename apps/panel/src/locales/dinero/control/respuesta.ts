/**
 * Respuestas de los route handlers de exportación de A10 y A12: el archivo con
 * `Content-Disposition: attachment`, o el mensaje de error en texto para que el
 * diálogo lo muestre junto al campo.
 */
import type { CodigoError } from "@/datos/tipos/comun";
import type { ArchivoExportado } from "@/datos/tipos/dinero";

export function respuestaArchivo(a: Pick<ArchivoExportado, "nombre" | "tipoContenido" | "contenido" | "huella">): Response {
  return new Response(a.contenido, {
    headers: {
      "Content-Type": a.tipoContenido,
      "Content-Disposition": `attachment; filename="${a.nombre.replace(/"/g, "")}"`,
      "Cache-Control": "no-store",
      ...(a.huella ? { "X-Huella-Integridad": a.huella } : {}),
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

/** Quita lo que no cabe en WinAnsi básico (el PDF mínimo es ASCII). */
function ascii(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[«»“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/º/g, "o")
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/([\\()])/g, "\\$1");
}

/**
 * PDF mínimo de una página (Helvetica, ASCII) con líneas de texto. Lo usa la descarga
 * de un comprobante mientras el repositorio no entregue el PDF original.
 */
export function pdfMinimo(lineas: string[]): string {
  const cuerpo = ["BT", "/F1 11 Tf", "14 TL", "56 780 Td", ...lineas.map((l) => `(${ascii(l)}) '`), "ET"].join("\n");
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${cuerpo.length} >>\nstream\n${cuerpo}\nendstream`,
  ];
  let salida = "%PDF-1.4\n";
  const posiciones: number[] = [];
  objetos.forEach((o, i) => {
    posiciones.push(salida.length);
    salida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (const p of posiciones) salida += `${String(p).padStart(10, "0")} 00000 n \n`;
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return salida;
}
