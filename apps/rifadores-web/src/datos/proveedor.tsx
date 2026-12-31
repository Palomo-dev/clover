'use client';

/**
 * Proveedor del repositorio de datos. Las pantallas SIEMPRE leen por aquí.
 * `NEXT_PUBLIC_CLOVER_DATOS=api` usa la API; cualquier otro valor, los datos de ejemplo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { useIdiomaApp } from '@/idiomas';
import { crearRepositorioApi } from './api';

export const ORIGEN_DATOS: 'ejemplo' | 'api' = process.env.NEXT_PUBLIC_CLOVER_DATOS === 'api' ? 'api' : 'ejemplo';
/** Por defecto, el proxy de next.config.ts hacia la API (CLOVER_API_INTERNA, http://127.0.0.1:8000). */
export const URL_API = process.env.NEXT_PUBLIC_CLOVER_API ?? '/api-clover';
export const ENSAYO = process.env.NEXT_PUBLIC_CLOVER_ENSAYO === '1';

let compartido: RepositorioRifadores | null = null;

/** Un solo repositorio por pestaña del navegador, para que el chat y el borrador tengan eco local. */
export function repositorio(): RepositorioRifadores {
  if (!compartido) {
    // Con el ejemplo, `?nivel=autorizada` al abrir la página muestra el camino con autorización, póliza y pago previo.
    const autorizada = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('nivel') === 'autorizada';
    compartido = ORIGEN_DATOS === 'api' ? crearRepositorioApi(URL_API) : crearRepositorioEjemplo({ latencia: 120, ensayo: ENSAYO, completo: true, cincoGarantias: autorizada });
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

/** Para piezas del kit que también se dibujan sueltas. */
export const useRepositorioSiHay = (): RepositorioRifadores | null => useContext(Contexto);

export type Carga<T> =
  | { estado: 'cargando'; datos?: undefined; error?: undefined; recargar: () => void }
  | { estado: 'listo'; datos: T; error?: undefined; recargar: () => void }
  | { estado: 'error'; datos?: undefined; error: string; codigo?: ErrorRepositorio['codigo']; recargar: () => void };

/**
 * Carga datos del repositorio: `useDatos((r) => r.obtenerInicio(), [])`.
 * Devuelve el estado (cargando, listo, error) y `recargar` para «Reintentar».
 */
export function useDatos<T>(leer: (r: RepositorioRifadores) => Promise<T>, deps: readonly unknown[]): Carga<T> {
  const repo = useRepositorio();
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => {
    repo.olvidar?.();
    setVuelta((v) => v + 1);
  }, [repo]);
  // Los textos que arma el servidor llegan en el idioma de la app: al cambiarlo se vuelven a pedir.
  const idioma = useIdiomaApp();
  // Una clave por pedido (cambian las dependencias o se pide «Reintentar»). El resultado guardado solo vale
  // para su clave: mientras llega el nuevo, se ve «cargando» sin poner estado dentro del efecto.
  // Las dependencias son valores simples (ids, variantes); los objetos se comparan por su JSON.
  const pedido = `${repo.origen === 'api' ? idioma : ''}${vuelta}|${deps.map((d) => (typeof d === 'object' && d !== null ? JSON.stringify(d) : String(d))).join('|')}`;
  type Resultado = { estado: 'listo'; datos: T } | { estado: 'error'; error: string; codigo?: ErrorRepositorio['codigo'] };
  const [res, setRes] = useState<{ repo: RepositorioRifadores; para: string; valor: Resultado } | null>(null);

  useEffect(() => {
    let vivo = true;
    leer(repo).then(
      (datos) => vivo && setRes({ repo, para: pedido, valor: { estado: 'listo', datos } }),
      (e: unknown) => vivo && setRes({ repo, para: pedido, valor: { estado: 'error', error: e instanceof Error ? e.message : 'No pudimos cargar la información.', ...(e instanceof ErrorRepositorio ? { codigo: e.codigo } : {}) } }),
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
