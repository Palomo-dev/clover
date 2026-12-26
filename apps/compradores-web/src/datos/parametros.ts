'use client';

/**
 * Parámetros de la compra (norma de Coljuegos, plan A-01 a A-03, A-12, A-14): plazos, porcentajes y medios de
 * pago que las pantallas muestran sin escribirlos a mano. Vienen de `repositorio.parametros()` (en la API,
 * `GET /parametros`, que el paquete guarda un rato). Mientras cargan, `null`: el texto se dice sin la cifra.
 */
import type { ParametrosCompra } from '@clover/datos-compradores';
import { useConsulta, useDemo } from './consulta';

export function useParametros(): ParametrosCompra | null {
  const c = useConsulta((r) => r.parametros(), []);
  // `?demo=pausa`: ventas en pausa, para revisar el diseño (como los demás `?demo=` de consulta.ts).
  const enPausa = useDemo() === 'pausa';
  if (c.estado !== 'listo') return null;
  return enPausa ? { ...c.datos, ventasSuspendidas: { motivo: 'Estamos revisando esta rifa.' } } : c.datos;
}

/** «Al reservar, los guardamos 10 minutos mientras pagas.» (sin cifra mientras cargan los parámetros). */
export function textoGuardamosReserva(p: ParametrosCompra | null): string {
  return p ? `Al reservar, los guardamos ${p.textos.reserva} mientras pagas.` : 'Al reservar, los guardamos mientras pagas.';
}
