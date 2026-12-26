/** A qué pantalla lleva cada rifa según su estado (rweb/base.md · Navegación). */
import type { Rifa } from '@clover/datos-rifadores';

export function rutaDeRifa(rifa: Pick<Rifa, 'id' | 'estado'>): string {
  switch (rifa.estado) {
    case 'En revisión':
    case 'Con observaciones':
    case 'Radicada':
    case 'Autorizada':
    case 'Aprobada':
    case 'Rechazada':
    case 'Cancelada':
      return `/rifas/${rifa.id}/revision`;
    case 'En venta':
      return `/rifas/${rifa.id}`;
    case 'Ventas cerradas':
    case 'Sorteada':
    case 'Ganador no vendido':
      return `/rifas/${rifa.id}/sorteo`;
    case 'Premio entregado':
      return `/rifas/${rifa.id}/entrega`;
    case 'Liquidada':
      return `/rifas/${rifa.id}/liquidacion`;
    default:
      return '/crear/premio';
  }
}
