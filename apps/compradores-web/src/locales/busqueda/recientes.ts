'use client';

/** Lo que la persona buscó, guardado solo en este navegador. */
import { useMemo, useSyncExternalStore } from 'react';
import { conReciente, leerRecientes, sinReciente } from '@clover/datos-compradores';

const CLAVE = 'clover-compradores-busquedas';
const oyentes = new Set<() => void>();

const leer = (): string | null => {
  try {
    return window.localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
};
const guardar = (lista: string[]) => {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    // Almacenamiento bloqueado: no se recuerda.
  }
  oyentes.forEach((o) => o());
};
const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
};

export function useRecientes(): string[] {
  const texto = useSyncExternalStore(suscribir, leer, () => null);
  return useMemo(() => leerRecientes(texto), [texto]);
}
export const recordarBusqueda = (q: string) => guardar(conReciente(leerRecientes(leer()), q));
export const quitarBusqueda = (q: string) => guardar(sinReciente(leerRecientes(leer()), q));
export const borrarBusquedas = () => guardar([]);
