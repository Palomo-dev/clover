"use client";
import { useRef, type KeyboardEvent } from "react";

/**
 * Teclado del patrón tablist de ARIA: flechas izquierda/derecha, Inicio y Fin.
 * Activación automática: mover el foco cambia la pestaña activa.
 */
export function useListaPestanas<C extends string>(claves: readonly C[], activa: C, alCambiar: (clave: C) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const indice = Math.max(0, claves.indexOf(activa));

  const alTeclear = (e: KeyboardEvent<HTMLElement>) => {
    const ultimo = claves.length - 1;
    const destinos: Record<string, number> = {
      ArrowRight: indice === ultimo ? 0 : indice + 1,
      ArrowLeft: indice === 0 ? ultimo : indice - 1,
      Home: 0,
      End: ultimo,
    };
    const destino = destinos[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    const clave = claves[destino];
    if (clave === undefined) return;
    alCambiar(clave);
    refs.current[destino]?.focus();
  };

  const propsPestana = (clave: C, i: number) => ({
    ref: (el: HTMLButtonElement | null) => {
      refs.current[i] = el;
    },
    role: "tab" as const,
    type: "button" as const,
    "aria-selected": clave === activa,
    tabIndex: clave === activa ? 0 : -1,
    onClick: () => alCambiar(clave),
  });

  return { alTeclear, propsPestana };
}
