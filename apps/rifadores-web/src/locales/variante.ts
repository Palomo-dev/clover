'use client';

import { useSearchParams } from 'next/navigation';

/**
 * Variante de la pantalla para revisarla contra su mesa: `?estado=compartir` ↔ `R14-1440-compartir`.
 * Sin parámetro devuelve `''` (la mesa principal). También sirve para cargando, vacío y error.
 */
export function useVariante(): string {
  return useSearchParams().get('estado') ?? '';
}
