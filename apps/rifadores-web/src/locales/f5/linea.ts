/**
 * Línea de tiempo de R13 a partir de `rifa.linea` (los hitos del repositorio), con los nombres y
 * notas de los pasos de la app (rifa/f5.md, R13). `corte` es el índice del hito que se ve «Ahora».
 */
import type { EstadoRifa, HitoRevision } from '@clover/datos-rifadores';

export type TipoPaso = 'hecho' | 'actual' | 'pendiente' | 'desvio';

export interface PasoLinea {
  titulo: string;
  tipo: TipoPaso;
  fecha?: string;
  nota?: string;
  /** Estado de la rifa que representa el paso (para el chip y el detalle). */
  estado: EstadoRifa | 'Corregida' | 'Enviada';
}

const ESTADOS_REVISION: readonly EstadoRifa[] = ['En revisión', 'Con observaciones', 'Radicada', 'Autorizada'];

export function estaEnRevision(e: EstadoRifa): boolean {
  return ESTADOS_REVISION.includes(e);
}

/** Índice del hito que corresponde a la variante pedida (`?estado=`) o al estado real. */
export function corteDe(linea: readonly HitoRevision[], estadoRifa: EstadoRifa, variante: string): number {
  const buscar = (e: EstadoRifa) => linea.findIndex((h) => h.estado === e);
  if (variante === 'autorizada') {
    const i = buscar('Autorizada');
    if (i >= 0) return i;
  }
  if (variante === 'observaciones' || variante === 'con-observaciones') {
    const i = buscar('Con observaciones');
    if (i >= 0) return i;
  }
  if (estaEnRevision(estadoRifa)) return linea.length - 1;
  // Rifa ya en venta (RF-00142): la mesa principal es «Con observaciones», dibujada con sus hitos.
  const obs = buscar('Con observaciones');
  return obs >= 0 ? obs : linea.length - 1;
}

/** Hitos que cuentan hasta el corte: si hubo una corrección, se salta lo que quedó en medio. */
function efectivos(linea: readonly HitoRevision[], corte: number): HitoRevision[] {
  const hasta = linea.slice(0, corte + 1);
  let corr = -1;
  hasta.forEach((h, i) => {
    if (i > 0 && h.estado === 'En revisión') corr = i;
  });
  if (corr > 0) {
    let obs = -1;
    hasta.slice(0, corr).forEach((h, i) => {
      if (h.estado === 'Con observaciones') obs = i;
    });
    if (obs >= 0) return [...hasta.slice(0, obs + 1), ...hasta.slice(corr)];
  }
  return hasta;
}

export function construirLinea(linea: readonly HitoRevision[], corte: number, cierreVentas?: string): PasoLinea[] {
  const seq = efectivos(linea, corte);
  const primero = seq[0];
  if (!primero) return [];
  const pasos: PasoLinea[] = [{ titulo: 'Enviada', tipo: 'hecho', fecha: primero.fecha, estado: 'Enviada' }];
  const ultimo = seq.length - 1;
  if (ultimo === 0) pasos.push({ titulo: 'En revisión', tipo: 'actual', estado: 'En revisión' });
  for (let i = 1; i <= ultimo; i++) {
    const h = seq[i];
    if (!h) continue;
    const esActual = i === ultimo;
    switch (h.estado) {
      case 'Con observaciones':
        if (esActual) {
          pasos.push({ titulo: 'En revisión', tipo: 'hecho', fecha: seq[i - 1]?.fecha ?? h.fecha, estado: 'En revisión' });
          pasos.push({ titulo: 'Con observaciones', tipo: 'actual', fecha: h.fecha, estado: 'Con observaciones' });
        } else {
          pasos.push({ titulo: 'Con observaciones', tipo: 'desvio', fecha: h.fecha, nota: h.nota ?? 'Pedimos la factura legible.', estado: 'Con observaciones' });
        }
        break;
      case 'En revisión':
        pasos.push({ titulo: 'Corregida', tipo: 'hecho', fecha: h.fecha, nota: 'Subiste la factura de nuevo.', estado: 'Corregida' });
        if (esActual) pasos.push({ titulo: 'En revisión', tipo: 'actual', estado: 'En revisión' });
        break;
      case 'Radicada':
        pasos.push({ titulo: 'Radicada ante el operador', tipo: esActual ? 'actual' : 'hecho', fecha: h.fecha, estado: 'Radicada' });
        break;
      default:
        pasos.push({ titulo: h.estado, tipo: esActual ? 'actual' : 'hecho', fecha: h.fecha, estado: h.estado });
    }
  }
  const actual = pasos.find((p) => p.tipo === 'actual');
  const primeraVez = actual?.estado === 'En revisión' && !pasos.some((p) => p.estado === 'Corregida');
  const pendientes: [string, EstadoRifa, string | undefined][] = [
    ['Radicada ante el operador', 'Radicada', primeraVez ? 'Clover presenta tu rifa al operador para que la autorice.' : undefined],
    ['Autorizada', 'Autorizada', primeraVez ? 'Recibes el número de resolución.' : undefined],
    [
      'En venta',
      'En venta',
      primeraVez && cierreVentas ? `Desde que la publiques hasta el ${cierreVentas}.` : actual?.estado === 'Autorizada' ? 'Desde que la publiques.' : undefined,
    ],
  ];
  for (const [titulo, estado, nota] of pendientes) {
    if (!pasos.some((p) => p.titulo === titulo)) pasos.push({ titulo, tipo: 'pendiente', estado, ...(nota ? { nota } : {}) });
  }
  return pasos;
}
