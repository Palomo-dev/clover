'use client';

/**
 * Reservar números y seguir al pago: el mismo camino para la página de números y para la hoja del en vivo. Aquí se pide la
 * reserva, se recuerda la compra y se abre el paso que sigue; lo que no deja reservar vuelve dicho en un solo formato.
 */
import { useRouter } from 'next/navigation';
import { ErrorDatos, frenoDe, type FrenoDeCompra, type VentasSuspendidas } from '@clover/datos-compradores';
import { useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { memoria } from '@/locales/f1/memoria';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';
import { pausaDeError } from '@/locales/ventas-pausa';
import { lugaresDeError, pideUbicacion, type LugaresDeError } from './ubicacion-pago';

export type FalloReserva =
  | { tipo: 'freno'; freno: FrenoDeCompra }
  | { tipo: 'pausa'; pausa: VentasSuspendidas }
  /** Otra persona reservó antes: cuáles y cuáles siguen libres. */
  | { tipo: 'tomados'; ocupados: string[]; libres: string[] }
  | { tipo: 'ubicacion' }
  | { tipo: 'lugar'; lugares: LugaresDeError }
  /** Lo que dijo el servidor, tal cual. */
  | { tipo: 'mensaje'; texto: string }
  /** La venta cerró o se acabaron los boletos mientras elegía. */
  | { tipo: 'cerrada'; texto: string }
  | { tipo: 'conexion' };

function falloDe(e: unknown, numeros: string[]): FalloReserva {
  const freno = frenoDe(e);
  if (freno) return { tipo: 'freno', freno };
  const pausa = pausaDeError(e);
  if (pausa) return { tipo: 'pausa', pausa };
  if (e instanceof ErrorDatos && e.codigo === 'no_disponible') {
    const ocupados = (e.detalle as { numeros?: string[] } | undefined)?.numeros?.filter((n) => numeros.includes(n)) ?? [];
    if (ocupados.length > 0) return { tipo: 'tomados', ocupados, libres: numeros.filter((n) => !ocupados.includes(n)) };
    return { tipo: 'cerrada', texto: e.message };
  }
  if (pideUbicacion(e)) return { tipo: 'ubicacion' };
  const lugares = lugaresDeError(e);
  if (lugares) return { tipo: 'lugar', lugares };
  if (e instanceof ErrorDatos && (e.codigo === 'compra_minima' || e.codigo === 'fuera_de_lugar')) return { tipo: 'mensaje', texto: e.message };
  return { tipo: 'conexion' };
}

/** `origen`: a dónde vuelve quien deja la compra a medias, si la pantalla no lo guardó antes (`memoria.guardarOrigen`). */
export function useReservar(rifaId: string, origen: string) {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador } = useSesion();
  const { recargar } = useControl();
  /** Reserva y abre el pago (o el ingreso, sin cuenta). Devuelve `null` si salió bien. */
  return async (numeros: string[]): Promise<FalloReserva | null> => {
    try {
      // Ubicación al reservar (RQ-109), solo si ya dio el permiso: aquí no se pregunta.
      const { ubicacion } = await ubicacionParaCompra();
      const reserva = await repo.reservar(rifaId, numeros, ubicacion ? { ubicacion } : undefined);
      memoria.guardarCompra(reserva.id, { rifaId, numeros: reserva.numeros, origen: memoria.origen(rifaId) ?? origen });
      memoria.guardarSeleccion(rifaId, []);
      void recargar();
      router.push(comprador ? `/compra/${reserva.id}/pago` : `/compra/${reserva.id}/ingreso`);
      return null;
    } catch (e) {
      const fallo = falloDe(e, numeros);
      if (fallo.tipo === 'freno') void recargar();
      return fallo;
    }
  };
}
