/**
 * Borradores en la pestaña (sessionStorage): lo que la persona escribe o llena a medias sobrevive a un cambio de
 * pantalla, a una recarga o a volver a ingresar (sesión única, plan A-06). Nada de esto sale del navegador y se
 * borra al cerrar la pestaña. `maximoMs` descarta un borrador viejo.
 */
const PREFIJO = 'clover-borrador:';

export function leerBorrador<T>(clave: string, maximoMs?: number): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const crudo = window.sessionStorage.getItem(PREFIJO + clave);
    if (!crudo) return null;
    const { v, en } = JSON.parse(crudo) as { v: T; en: number };
    if (maximoMs !== undefined && Date.now() - en > maximoMs) {
      window.sessionStorage.removeItem(PREFIJO + clave);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

/** Guarda el borrador; `null` (o texto vacío) lo borra. */
export function guardarBorrador(clave: string, valor: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    if (valor === null || valor === undefined || valor === '') window.sessionStorage.removeItem(PREFIJO + clave);
    else window.sessionStorage.setItem(PREFIJO + clave, JSON.stringify({ v: valor, en: Date.now() }));
  } catch {
    /* almacenamiento bloqueado o lleno: se sigue sin borrador */
  }
}
