'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { obtenerRepositorio } from './proveedor';

export type EstadoConsulta<T> =
  | { estado: 'cargando'; datos?: undefined; error?: undefined }
  | { estado: 'listo'; datos: T; error?: undefined }
  | { estado: 'error'; datos?: undefined; error: unknown };

/**
 * Estado forzado para revisar diseños: `?demo=cargando`, `?demo=error` o `?demo=vacio`.
 * Cada pantalla decide qué hacer con `vacio`; `cargando` y `error` los aplica `useConsulta`.
 */
export function useDemo(): string | null {
  const params = useSearchParams();
  return params.get('demo');
}

type Guardado<T> = { clave: string } & ({ estado: 'listo'; datos: T } | { estado: 'error'; error: unknown });

/**
 * Lee del repositorio y expone cargando, listo o error, con `recargar` y `poner`.
 * `deps` funciona como en useEffect: cuando cambia, se vuelve a leer. Mientras llega la respuesta
 * de las `deps` actuales, el estado es «cargando» (se deriva de la clave, sin setState en el efecto).
 * `activa: false` deja la consulta en «cargando» sin pedir nada (p. ej. mientras se confirma la sesión),
 * para no hacer una petición que se va a repetir enseguida.
 */
export function useConsulta<T>(
  leer: (repo: RepositorioCompradores) => Promise<T>,
  deps: readonly unknown[],
  opciones: { activa?: boolean } = {},
): EstadoConsulta<T> & { recargar: () => void; poner: (datos: T) => void } {
  const demo = useDemo();
  const activa = opciones.activa ?? true;
  const [vuelta, setVuelta] = useState(0);
  const [guardado, setGuardado] = useState<Guardado<T> | null>(null);
  const clave = JSON.stringify([...deps, vuelta]);

  useEffect(() => {
    if (demo === 'cargando' || demo === 'error' || !activa) return;
    let vigente = true;
    leer(obtenerRepositorio()).then(
      (datos) => vigente && setGuardado({ clave, estado: 'listo', datos }),
      (error: unknown) => vigente && setGuardado({ clave, estado: 'error', error }),
    );
    return () => {
      vigente = false;
    };
    // `leer` cambia en cada render; las dependencias reales son `deps` (dentro de `clave`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, demo, activa]);

  const recargar = useCallback(() => {
    obtenerRepositorio().olvidar?.();
    setVuelta((v) => v + 1);
  }, []);
  const poner = useCallback((datos: T) => setGuardado({ clave, estado: 'listo', datos }), [clave]);

  let estado: EstadoConsulta<T>;
  if (demo === 'cargando') estado = { estado: 'cargando' };
  else if (demo === 'error') estado = { estado: 'error', error: new Error('demo') };
  else if (!activa || !guardado || guardado.clave !== clave) estado = { estado: 'cargando' };
  else estado = guardado.estado === 'listo' ? { estado: 'listo', datos: guardado.datos } : { estado: 'error', error: guardado.error };
  return { ...estado, recargar, poner };
}
