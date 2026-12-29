/**
 * Los pasos de crear rifa en la web. `guarda` es el número con el que queda en el borrador (el del servidor y la app):
 * «Dónde» y «Sorteo» se guardan juntos en el 3. Una «Verificada por Clover» no lleva el paso de la garantía.
 */
import type { BorradorRifa } from '@clover/datos-rifadores';

export const PASOS = [
  { n: 1, nombre: 'Premio', ruta: '/crear/premio', guarda: 1 },
  { n: 2, nombre: 'Números', ruta: '/crear/numeros', guarda: 2 },
  { n: 3, nombre: 'Dónde', ruta: '/crear/donde', guarda: 3 },
  { n: 4, nombre: 'Sorteo', ruta: '/crear/sorteo', guarda: 3 },
  { n: 5, nombre: 'Pruebas', ruta: '/crear/evidencias', guarda: 4 },
  { n: 6, nombre: 'Garantía', ruta: '/crear/poliza', guarda: 5 },
  { n: 7, nombre: 'Revisar', ruta: '/crear/resumen', guarda: 6 },
] as const;

export type Paso = (typeof PASOS)[number];
export type NumeroPaso = Paso['n'];

export const pasosDe = (conPoliza: boolean): Paso[] => PASOS.filter((p) => conPoliza || p.n !== 6);

type Guardado = Pick<BorradorRifa, 'paso' | 'lugar' | 'fechaSorteo'>;

/** El paso de la web en el que quedó un borrador guardado. */
export function pasoGuardado(b: Guardado, conPoliza: boolean): Paso {
  // Sin póliza, el servidor cuenta «Revisar» como el 5.
  const guardado = Math.min(Math.max(b.paso, 1), 6);
  if (guardado === 3 && (b.lugar || b.fechaSorteo)) return PASOS[3];
  if (guardado === 5 && !conPoliza) return PASOS[6];
  return PASOS.find((p) => p.guarda === guardado) ?? PASOS[0];
}

/** «Paso 4 de 6»: en qué va un borrador y a dónde se vuelve. */
export function avanceDeBorrador(b: Guardado & Pick<BorradorRifa, 'nivelGarantias'>): { numero: number; total: number; ruta: string } {
  const conPoliza = b.nivelGarantias === 'cinco_garantias';
  const pasos = pasosDe(conPoliza);
  const paso = pasoGuardado(b, conPoliza);
  return { numero: pasos.findIndex((p) => p.n === paso.n) + 1, total: pasos.length, ruta: `${paso.ruta}?sigue=1` };
}
