/** Posición de cada campo dentro del desplazable, para subir al primer error. */
import { useState } from "react";

export interface Anclas<T extends string> {
  /** Se esparce en la `View` que envuelve el campo. */
  marcar: (campo: T) => { onLayout: (e: { nativeEvent: { layout: { y: number } } }) => void };
  y: (campo: T) => number;
}

function crearAnclas<T extends string>(): Anclas<T> {
  const posiciones = new Map<T, number>();
  return {
    marcar: (campo) => ({ onLayout: (e) => void posiciones.set(campo, e.nativeEvent.layout.y) }),
    y: (campo) => posiciones.get(campo) ?? 0,
  };
}

export function useAnclas<T extends string>(): Anclas<T> {
  return useState(() => crearAnclas<T>())[0];
}
