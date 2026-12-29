/**
 * Partes de una fecha de la API. Desde la segunda ronda toda fecha viene con la zona de Bogotá
 * (`2027-01-15T23:00:00-05:00`): se lee tal cual, sin convertir. También acepta `AAAA-MM-DD`.
 */
export function enBogota(iso: string): { fecha: string; hora: string; instante: string } {
  const fecha = iso.slice(0, 10);
  const hora = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : '00:00';
  const segundos = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(iso) ? iso.slice(17, 19) : '00';
  return { fecha, hora, instante: `${fecha}T${hora}:${segundos}-05:00` };
}

/** Fecha opcional de la API → `AAAA-MM-DD`, o `undefined`. */
export const soloFecha = (iso: string | null | undefined): string | undefined => (iso ? enBogota(iso).fecha : undefined);
/** Instante opcional de la API → `…-05:00`, o `undefined`. */
export const instante = (iso: string | null | undefined): string | undefined => (iso ? enBogota(iso).instante : undefined);
