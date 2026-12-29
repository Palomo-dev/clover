/** Dirección de la API (solo se usa con `NEXT_PUBLIC_CLOVER_DATOS=api`). */
export const URL_API = process.env.NEXT_PUBLIC_CLOVER_API_URL ?? 'http://127.0.0.1:8000';

/**
 * En el computador la página puede abrir como `localhost` y la API estar en `127.0.0.1`: para el navegador son dos sitios
 * y no manda la cookie de la sesión. Aquí la API toma el mismo nombre de la página. En internet no cambia nada.
 */
export function comoEstaPagina(url: string): string {
  if (typeof window === 'undefined') return url;
  const api = new URL(url);
  if (!['127.0.0.1', 'localhost'].includes(api.hostname)) return url;
  api.hostname = window.location.hostname;
  return api.toString().replace(/\/$/, '');
}
