'use client';

/**
 * Panel lateral del asistente. Foco atrapado, Escape cierra y el foco vuelve a quien lo abrió.
 * Para diálogos: `kit/dialogo.tsx`.
 */
import { useEffect, useRef, type ReactNode } from 'react';

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useFocoAtrapado<T extends HTMLElement>(alCerrar?: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const nodo = ref.current;
    const primero = nodo?.querySelector<HTMLElement>('[data-foco-inicial]') ?? nodo?.querySelector<HTMLElement>(ENFOCABLES);
    primero?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (!nodo) return;
      if (e.key === 'Escape' && alCerrar) {
        e.preventDefault();
        alCerrar();
        return;
      }
      if (e.key !== 'Tab') return;
      const lista = Array.from(nodo.querySelectorAll<HTMLElement>(ENFOCABLES));
      const a = lista[0];
      const z = lista[lista.length - 1];
      if (!a || !z) return;
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      previo?.focus?.();
    };
  }, [alCerrar]);
  return ref;
}

/** Panel lateral derecho (detalles y selecciones). */
export function PanelDerecho({ etiqueta, alCerrar, children, className }: { etiqueta: string; alCerrar?: () => void; children: ReactNode; className?: string }) {
  const ref = useFocoAtrapado<HTMLElement>(alCerrar);
  return (
    <aside ref={ref} className={`rw-panel-derecho${className ? ` ${className}` : ''}`} role="dialog" aria-modal="false" aria-label={etiqueta}>
      {children}
    </aside>
  );
}
