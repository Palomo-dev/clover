/**
 * Estado del proceso del ganador (C12 a C14): pasos, avance y variante de la pantalla, a partir del `Reclamo`.
 * Lógica pura; también arma las variantes forzadas para revisar las mesas (`?reclamo=`).
 */
import type { Reclamo } from '@clover/datos-compradores';

export type VariantePremio =
  | 'inicial'
  | 'revision'
  | 'rechazado'
  | 'propuesta'
  | 'coordinar'
  | 'declaracion'
  | 'completo'
  | 'vencido';

export function variantePremio(r: Reclamo, ahora: Date): VariantePremio {
  const { identidad, entrega, declaracion } = r.pasos;
  if (declaracion === 'hecho' || r.entrega?.recibido) return 'completo';
  if (identidad !== 'hecho' && ahora.getTime() > Date.parse(r.plazo)) return 'vencido';
  if (identidad === 'pendiente') return 'inicial';
  if (identidad === 'en_revision') return 'revision';
  if (identidad === 'rechazado') return 'rechazado';
  if (entrega !== 'hecho') return r.entrega && !r.entrega.acordada ? 'propuesta' : 'coordinar';
  return 'declaracion';
}

export function pasosHechos(r: Reclamo): number {
  return (['identidad', 'entrega', 'declaracion'] as const).filter((p) => r.pasos[p] === 'hecho').length;
}

/** Cambia el reclamo para revisar una mesa: `?reclamo=inicial|revision|rechazado|propuesta|enviada|declaracion|subida|completo|vencido`. */
export function reclamoDemo(r: Reclamo, v: string | null): Reclamo {
  const entrega = r.entrega;
  const base = { ...r, pasos: { ...r.pasos }, entrega: entrega ? { ...entrega } : undefined };
  switch (v) {
    case 'inicial':
      return { ...base, pasos: { identidad: 'pendiente', entrega: 'pendiente', declaracion: 'pendiente' } };
    case 'revision':
      return { ...base, pasos: { identidad: 'en_revision', entrega: 'pendiente', declaracion: 'pendiente' } };
    case 'rechazado':
      return { ...base, pasos: { identidad: 'rechazado', entrega: 'pendiente', declaracion: 'pendiente' } };
    case 'propuesta':
      return {
        ...base,
        pasos: { identidad: 'hecho', entrega: 'pendiente', declaracion: 'pendiente' },
        entrega: base.entrega && { ...base.entrega, acordada: false },
      };
    case 'enviada':
      return {
        ...base,
        pasos: { identidad: 'hecho', entrega: 'en_revision', declaracion: 'pendiente' },
        entrega: base.entrega && { ...base.entrega, acordada: false },
      };
    case 'declaracion':
      return { ...base, pasos: { identidad: 'hecho', entrega: 'hecho', declaracion: 'pendiente' } };
    case 'subida':
      return {
        ...base,
        pasos: { identidad: 'hecho', entrega: 'hecho', declaracion: 'pendiente' },
        entrega: base.entrega && { ...base.entrega, declaracionSubida: true },
      };
    case 'completo':
      return {
        ...base,
        pasos: { identidad: 'hecho', entrega: 'hecho', declaracion: 'hecho' },
        entrega: base.entrega && { ...base.entrega, actaFirmada: true, declaracionSubida: true, recibido: true },
      };
    case 'vencido':
      return { ...base, plazo: '2026-11-01T23:59:00-05:00', pasos: { identidad: 'pendiente', entrega: 'pendiente', declaracion: 'pendiente' } };
    default:
      return r;
  }
}
