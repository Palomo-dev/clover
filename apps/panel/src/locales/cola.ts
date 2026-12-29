/**
 * La dirección guarda el estado de cada cola: ?pestana=, ?q=, ?pagina=, ?id=, ?accion=.
 * Todo es enlace o formulario GET, así que funciona con teclado y sin JavaScript.
 */
export type Parametros = Record<string, string | string[] | undefined>;

/** Lee un parámetro de búsqueda como texto. */
export function param(p: Parametros, clave: string): string | undefined {
  const v = p[clave];
  return Array.isArray(v) ? v[0] : v;
}

/** Arma una URL conservando los parámetros dados y cambiando los indicados (undefined borra). */
export function urlCon(ruta: string, actuales: Parametros, cambios: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(actuales)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s !== undefined && s !== "") sp.set(k, s);
  }
  for (const [k, v] of Object.entries(cambios)) {
    if (v === undefined || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const q = sp.toString();
  return q ? `${ruta}?${q}` : ruta;
}
