import type { ConteosRifa, Rifa } from '../tipos';

/** La rifa con lo último que se sabe de sus boletos. */
export function conConteos(rifa: Rifa, c: ConteosRifa | null): Rifa {
  if (!c || c.rifaId !== rifa.id) return rifa;
  return { ...rifa, vendidos: c.vendidos, reservados: c.reservados, estado: c.estado };
}
