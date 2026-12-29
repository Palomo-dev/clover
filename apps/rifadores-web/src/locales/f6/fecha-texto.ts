/** `22/01/2027` → `2027-01-22`; `null` si la fecha no existe. */
export function fechaDeTexto(texto: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const iso = `${m[3]}-${(m[2] ?? '').padStart(2, '0')}-${(m[1] ?? '').padStart(2, '0')}`;
  const f = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Pone las barras mientras se escribe. */
export function normalizarFecha(texto: string): string {
  if (/^\d{1,2}\/\d{1,2}(\/\d{0,4})?$/.test(texto) || texto.endsWith('/')) return texto;
  const c = texto.replace(/\D/g, '').slice(0, 8);
  return [c.slice(0, 2), c.slice(2, 4), c.slice(4)].filter(Boolean).join('/');
}
