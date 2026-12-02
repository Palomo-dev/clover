'use client';

import { useSyncExternalStore } from 'react';

const nada = () => () => {};

/** true solo en el cliente, después de hidratar el componente que lo pide. */
export function useHidratado(): boolean {
  return useSyncExternalStore(nada, () => true, () => false);
}
