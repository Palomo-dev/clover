/**
 * Descarga un archivo de un route handler GET del panel (exportaciones de A10 y A12,
 * ficha y comprobantes). Si el handler responde un error, devuelve su texto para
 * mostrarlo junto al campo; si sale bien, dispara la descarga con el nombre que
 * trae `Content-Disposition`. Solo en el navegador.
 */
export type ResultadoDescarga = { ok: true; nombre: string } | { ok: false; mensaje: string };

const SIN_RED = "No pudimos preparar el archivo. Revisa tu conexión e inténtalo de nuevo.";

export async function descargar(url: string): Promise<ResultadoDescarga> {
  let r: Response;
  try {
    r = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  } catch {
    return { ok: false, mensaje: SIN_RED };
  }
  if (!r.ok) {
    const texto = (await r.text().catch(() => "")).trim();
    return { ok: false, mensaje: texto || SIN_RED };
  }
  const blob = await r.blob();
  const nombre = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? "archivo";
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  return { ok: true, nombre };
}
