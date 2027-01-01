'use client';

/** Utilidades del flujo 2 (C9 a C16): sesión, medidas de pantalla y navegación completa. */
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSesion } from '@/datos/proveedor';
import { cuentaDelSorteo, type Cuenta } from './formato';

/** El error de C12–C14 es que este boleto no tiene premio (la API responde 404 en `/premios/{boleto}`). */
export function esSinPremio(error: unknown): boolean {
  return (error as { codigo?: unknown } | null)?.codigo === 'no_encontrado';
}

/** Cuenta regresiva en vivo (cada segundo solo en las últimas 24 horas). No se anuncia cada segundo. */
export function useCuenta(fechaSorteo: string | undefined): Cuenta | null {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t0 = window.setTimeout(() => setAhora(new Date()), 0);
    const t = window.setInterval(() => setAhora(new Date()), 1000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(t);
    };
  }, []);
  if (!fechaSorteo || !ahora) return null;
  return cuentaDelSorteo(fechaSorteo, ahora);
}

/** La hora actual del navegador (null en el servidor, para no descuadrar la hidratación). */
export function useAhora(): Date | null {
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setAhora(new Date()), 0);
    return () => window.clearTimeout(t);
  }, []);
  return ahora;
}

/**
 * Pantallas con sesión: sin sesión se va a /ingresar?volver=<ruta>. Devuelve true cuando ya hay sesión.
 * `quieta`: se queda aquí, porque la pantalla invita a ingresar (celular).
 */
export function useRequiereSesion(quieta = false): boolean {
  const { comprador, cargando } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  useEffect(() => {
    if (!quieta && !cargando && !comprador) {
      const volver = `${ruta}${window.location.search}`;
      router.replace(`/ingresar?volver=${encodeURIComponent(volver)}`);
    }
  }, [quieta, cargando, comprador, router, ruta]);
  return Boolean(comprador);
}

/** Consulta de medios (p. ej. `(max-width: 1279px)`); en el servidor, falso. */
export function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      if (!window.matchMedia) return () => undefined;
      const m = window.matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    // Sin matchMedia (jsdom en las pruebas) se toma el celular.
    () => (window.matchMedia ? window.matchMedia(consulta).matches : false),
    () => false,
  );
}

/** Navegación completa (recarga la página): para salir de una pantalla con sesión justo al cerrarla (C16). */
export function navegarCompleto(ruta: string): void {
  window.location.replace(ruta);
}
