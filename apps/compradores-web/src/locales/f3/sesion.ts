'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useSesion } from '@/datos/proveedor';

/** Las rutas del flujo 3 que piden sesión mandan a `/ingresar?volver=<ruta>` si no la hay. */
export function useExigirSesion(ruta?: string) {
  const sesion = useSesion();
  const router = useRouter();
  const actual = usePathname();
  const params = useSearchParams();
  const volver = ruta ?? `${actual}${params.toString() ? `?${params.toString()}` : ''}`;
  useEffect(() => {
    if (!sesion.cargando && !sesion.comprador) router.replace(`/ingresar?volver=${encodeURIComponent(volver)}`);
  }, [sesion.cargando, sesion.comprador, router, volver]);
  return sesion;
}
