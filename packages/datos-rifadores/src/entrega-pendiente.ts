import type { Entrega, FechaISO } from './tipos';

export type FaltaEntrega = 'corregir' | 'atrasada' | 'coordinar' | 'acta' | 'nada';

/** Lo que le toca a quien rifa en la entrega. En un combo manda el premio más atrasado. */
export function faltaEnEntrega(e: Entrega | null, hoy: FechaISO): FaltaEntrega {
  if (!e) return 'coordinar';
  const vencio = (vence?: string) => !!vence && vence.slice(0, 10) < hoy;
  if (e.combo) {
    const estados = e.combo.premios.map((p) => p.estado);
    if (estados.includes('por_corregir')) return 'corregir';
    if (e.combo.premios.some((p) => p.estado === 'atrasado' || (['por_coordinar', 'cita_acordada'].includes(p.estado) && vencio(p.vence)))) return 'atrasada';
    if (estados.some((x) => x === 'por_coordinar' || x === 'en_escritura' || x === 'en_registro')) return 'coordinar';
    return estados.includes('cita_acordada') ? 'acta' : 'nada';
  }
  if (e.correccion && e.puedeRegistrarActa) return 'corregir';
  if (e.estado === 'Validada' || e.estado === 'Pendiente de validación') return 'nada';
  if (vencio(e.vence)) return 'atrasada';
  return e.acordada ? 'acta' : 'coordinar';
}
