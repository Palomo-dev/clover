'use client';

/**
 * Diálogo centrado sobre la pantalla (las hojas inferiores de la app pasan a esto en escritorio).
 * Foco atrapado, Escape cierra y el foco vuelve a quien lo abrió.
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

export function Dialogo({ etiqueta, alCerrar, children, ancho, className }: { etiqueta: string; alCerrar?: () => void; children: ReactNode; ancho?: number; className?: string }) {
  const ref = useFocoAtrapado<HTMLDivElement>(alCerrar);
  return (
    <div className="w-velo" onMouseDown={(e) => e.target === e.currentTarget && alCerrar?.()}>
      <div ref={ref} className={`w-dialogo${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={etiqueta} style={ancho ? { width: ancho } : undefined}>
        {children}
      </div>
    </div>
  );
}

/** Panel lateral derecho (detalles y selecciones). */
export function PanelDerecho({ etiqueta, alCerrar, children, className }: { etiqueta: string; alCerrar?: () => void; children: ReactNode; className?: string }) {
  const ref = useFocoAtrapado<HTMLElement>(alCerrar);
  return (
    <aside ref={ref} className={`w-panel-der${className ? ` ${className}` : ''}`} role="dialog" aria-modal="false" aria-label={etiqueta}>
      {children}
    </aside>
  );
}
