'use client';

/** Reglas y plazos de `GET /parametros` (o del ejemplo). `undefined` mientras cargan: nada se escribe a mano. */
import type { ReglasRifa } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';

export function useReglas(): ReglasRifa | undefined {
  const r = useDatos((repo) => repo.obtenerReglas(), []);
  return r.estado === 'listo' ? r.datos : undefined;
}

/** «Solo mayores de 18 años» con la edad del parámetro; «Solo mayores de edad» si aún no llega. */
export function textoMayores(reglas: ReglasRifa | undefined): string {
  return reglas?.edadMinima !== undefined ? `Solo mayores de ${reglas.edadMinima} años.` : 'Solo mayores de edad.';
}
