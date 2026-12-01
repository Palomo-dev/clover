'use client';

/**
 * Proveedor de datos: un solo repositorio por pestaña del navegador y la sesión del comprador.
 * Las pantallas solo leen por `useRepositorio`, `useConsulta` y `useSesion`.
 *
 * Variables de entorno:
 * - NEXT_PUBLIC_CLOVER_DATOS = ejemplo | api (por defecto, ejemplo)
 * - NEXT_PUBLIC_CLOVER_API_URL = URL base de la API (solo con api)
 * - NEXT_PUBLIC_CLOVER_ENSAYO = 1 para la banda de ensayo
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Comprador, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { crearRepositorioApi } from '@clover/datos-compradores/api';

const CLAVE_SESION = 'clover-compradores-sesion';
const CLAVE_TOKEN = 'clover-compradores-token';

let repositorio: RepositorioCompradores | null = null;

function sesionGuardada(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(CLAVE_SESION) !== 'no';
}

/** Repositorio único de la pestaña (el de ejemplo vive en memoria). */
export function obtenerRepositorio(): RepositorioCompradores {
  if (repositorio) return repositorio;
  const modo = process.env.NEXT_PUBLIC_CLOVER_DATOS ?? 'ejemplo';
  if (modo === 'api') {
    // Lo que el contrato aún no ofrece (lo social, el premio, Descubrir) sale del repositorio de ejemplo.
    repositorio = crearRepositorioApi({
      baseUrl: process.env.NEXT_PUBLIC_CLOVER_API_URL ?? 'http://127.0.0.1:8000',
      token: () => (typeof window === 'undefined' ? null : window.localStorage.getItem(CLAVE_TOKEN)),
      guardarToken: (t) => {
        if (typeof window === 'undefined') return;
        if (t) window.localStorage.setItem(CLAVE_TOKEN, t);
        else window.localStorage.removeItem(CLAVE_TOKEN);
      },
      respaldo: crearRepositorioEjemplo({ latenciaMs: 300, sesionIniciada: sesionGuardada() }),
    });
  } else {
    repositorio = crearRepositorioEjemplo({ latenciaMs: 300, sesionIniciada: sesionGuardada() });
  }
  return repositorio;
}

export const ensayo = process.env.NEXT_PUBLIC_CLOVER_ENSAYO === '1';

interface ContextoSesion {
  comprador: Comprador | null;
  /** true mientras se averigua si hay sesión. */
  cargando: boolean;
  refrescar: () => Promise<void>;
  salir: () => Promise<void>;
  /** Marca la sesión como iniciada tras C5 o /ingresar. */
  marcarIngreso: () => Promise<void>;
}

const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [comprador, setComprador] = useState<Comprador | null>(null);
  const [cargando, setCargando] = useState(true);

  const refrescar = useCallback(async () => {
    try {
      setComprador(await obtenerRepositorio().sesion());
    } catch {
      setComprador(null);
    } finally {
      setCargando(false);
    }
  }, []);

  // Primera lectura de la sesión: el estado se pone solo en las respuestas, no en el cuerpo del efecto.
  useEffect(() => {
    let vigente = true;
    obtenerRepositorio()
      .sesion()
      .then(
        (c) => vigente && (setComprador(c), setCargando(false)),
        () => vigente && (setComprador(null), setCargando(false)),
      );
    return () => {
      vigente = false;
    };
  }, []);

  const salir = useCallback(async () => {
    await obtenerRepositorio().cerrarSesion();
    window.localStorage.setItem(CLAVE_SESION, 'no');
    setComprador(null);
  }, []);

  const marcarIngreso = useCallback(async () => {
    window.localStorage.setItem(CLAVE_SESION, 'si');
    await refrescar();
  }, [refrescar]);

  const valor = useMemo(
    () => ({ comprador, cargando, refrescar, salir, marcarIngreso }),
    [comprador, cargando, refrescar, salir, marcarIngreso],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

const nada = () => () => {};

/** true solo en el cliente, después de hidratar el componente que lo pide. */
export function useHidratado(): boolean {
  return useSyncExternalStore(nada, () => true, () => false);
}

/**
 * Sesión del comprador. Mientras el componente se hidrata devuelve lo mismo que pintó el servidor
 * (sin sesión, cargando), porque las páginas dentro de Suspense se hidratan después de que el
 * proveedor ya leyó la sesión y, si no, el HTML no coincide.
 */
export function useSesion(): ContextoSesion {
  const c = useContext(Contexto);
  const hidratado = useHidratado();
  if (!c) throw new Error('useSesion debe usarse dentro de ProveedorDatos');
  if (!hidratado) return { ...c, comprador: null, cargando: true };
  return c;
}

export function useRepositorio(): RepositorioCompradores {
  return obtenerRepositorio();
}
