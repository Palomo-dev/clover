'use client';

import { useEffect, useRef } from 'react';

const ENFOCABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Capa a pantalla completa (el visor de la cámara): foco atrapado, Escape cierra, la página no se desplaza y al salir devuelve el foco. */
export function useCapa(abierta: boolean, alCerrar: () => void) {
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });
  useEffect(() => {
    if (!abierta) return;
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar.current();
      }
      if (e.key === 'Tab' && caja.current) {
        const lista = Array.from(caja.current.querySelectorAll<HTMLElement>(ENFOCABLES));
        const a = lista[0];
        const z = lista[lista.length - 1];
        if (!a || !z) return;
        const foco = document.activeElement;
        if (e.shiftKey && (foco === a || foco === caja.current)) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && foco === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
      previo?.focus();
    };
  }, [abierta]);
  return caja;
}
