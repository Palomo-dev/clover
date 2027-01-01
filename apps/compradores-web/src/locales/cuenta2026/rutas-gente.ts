import type { Persona } from '@clover/datos-compradores';

/** La página de una persona o de un rifador; `desde` dice a dónde vuelve. */
export const rutaPersona = (p: Pick<Persona, 'id' | 'tipo' | 'nombre' | 'alias'>, desde: string) =>
  p.tipo === 'rifador' ? `/rifadores/${p.id}?desde=${desde}` : `/compradores/${encodeURIComponent(p.alias ?? p.nombre)}?desde=${desde}`;
