'use client';

/**
 * Proveedor del repositorio de datos. Las pantallas SIEMPRE leen por aquí.
 * `NEXT_PUBLIC_CLOVER_DATOS=api` usa la API; cualquier otro valor, los datos de ejemplo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { crearRepositorioApi } from './api';

export const ORIGEN_DATOS: 'ejemplo' | 'api' = process.env.NEXT_PUBLIC_CLOVER_DATOS === 'api' ? 'api' : 'ejemplo';
/** Por defecto, el proxy de next.config.ts hacia la API (CLOVER_API_INTERNA, http://127.0.0.1:8000). */
export const URL_API = process.env.NEXT_PUBLIC_CLOVER_API ?? '/api-clover';
export const ENSAYO = process.env.NEXT_PUBLIC_CLOVER_ENSAYO === '1';

let compartido: RepositorioRifadores | null = null;

/** Un solo repositorio por pestaña del navegador, para que el chat y el borrador tengan eco local. */
export function repositorio(): RepositorioRifadores {
  if (!compartido) {
    compartido = ORIGEN_DATOS === 'api' ? crearRepositorioApi(URL_API) : crearRepositorioEjemplo({ latencia: 120, ensayo: ENSAYO });
  }
  return compartido;
}

const Contexto = createContext<RepositorioRifadores | null>(null);

export function ProveedorDatos({ children, repo }: { children: ReactNode; repo?: RepositorioRifadores }) {
  const valor = useMemo(() => repo ?? repositorio(), [repo]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useRepositorio(): RepositorioRifadores {
  const r = useContext(Contexto);
  if (!r) throw new Error('useRepositorio va dentro de <ProveedorDatos>.');
  return r;
}

export type Carga<T> =
  | { estado: 'cargando'; datos?: undefined; error?: undefined; recargar: () => void }
  | { estado: 'listo'; datos: T; error?: undefined; recargar: () => void }
  | { estado: 'error'; datos?: undefined; error: string; recargar: () => void };

/**
 * Carga datos del repositorio: `useDatos((r) => r.obtenerInicio(), [])`.
 * Devuelve el estado (cargando, listo, error) y `recargar` para «Reintentar».
 */
export function useDatos<T>(leer: (r: RepositorioRifadores) => Promise<T>, deps: readonly unknown[]): Carga<T> {
  const repo = useRepositorio();
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => setVuelta((v) => v + 1), []);
  // Una clave por pedido (cambian las dependencias o se pide «Reintentar»). El resultado guardado solo vale
  // para su clave: mientras llega el nuevo, se ve «cargando» sin poner estado dentro del efecto.
  // Las dependencias son valores simples (ids, variantes); los objetos se comparan por su JSON.
  const pedido = `${vuelta}|${deps.map((d) => (typeof d === 'object' && d !== null ? JSON.stringify(d) : String(d))).join('|')}`;
  type Resultado = { estado: 'listo'; datos: T } | { estado: 'error'; error: string };
  const [res, setRes] = useState<{ repo: RepositorioRifadores; para: string; valor: Resultado } | null>(null);

  useEffect(() => {
    let vivo = true;
    leer(repo).then(
      (datos) => vivo && setRes({ repo, para: pedido, valor: { estado: 'listo', datos } }),
      (e: unknown) => vivo && setRes({ repo, para: pedido, valor: { estado: 'error', error: e instanceof Error ? e.message : 'No pudimos cargar la información.' } }),
    );
    return () => {
      vivo = false;
    };
    // `leer` cambia en cada render; lo que decide un nuevo pedido es la clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, pedido]);

  const actual = res && res.repo === repo && res.para === pedido ? res.valor : { estado: 'cargando' as const };
  return { ...actual, recargar } as Carga<T>;
}
