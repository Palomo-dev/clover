import { useSyncExternalStore } from 'react';

/** ¿Se cumple esta consulta de pantalla? En el servidor y en las pruebas, `inicial` (escritorio). */
export function useMedia(consulta: string, inicial = false): boolean {
  return useSyncExternalStore(
    (aviso) => {
      if (!window.matchMedia) return () => undefined;
      const m = window.matchMedia(consulta);
      m.addEventListener('change', aviso);
      return () => m.removeEventListener('change', aviso);
    },
    () => (window.matchMedia ? window.matchMedia(consulta).matches : inicial),
    () => inicial,
  );
}

/** Celular: menos de 768. Ahí la web se ve igual que la app. */
export const useCelular = (): boolean => useMedia('(max-width: 767px)');
