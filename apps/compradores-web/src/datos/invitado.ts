'use client';

/** Lo que la persona hace sin cuenta (a quién sigue, qué guarda, qué le gusta) queda en este navegador hasta que ingresa. */
import { useMemo, useSyncExternalStore } from 'react';
import { leerInvitado, type AlmacenInvitado, type LoDelInvitado } from '@clover/datos-compradores';

const CLAVE = 'clover-compradores-invitado';
const CLAVE_AVISO = 'clover-compradores-invitado-aviso';
const oyentes = new Set<() => void>();

const leerClave = (clave: string): string | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(clave);
  } catch {
    return null;
  }
};
const guardarClave = (clave: string, texto: string) => {
  try {
    window.localStorage.setItem(clave, texto);
  } catch {
    // Almacenamiento bloqueado: no queda para la próxima visita.
  }
  oyentes.forEach((o) => o());
};
const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
};

export const almacenInvitado: AlmacenInvitado = { leer: () => leerClave(CLAVE), guardar: (texto) => guardarClave(CLAVE, texto) };

export function useInvitado(): LoDelInvitado {
  const texto = useSyncExternalStore(suscribir, almacenInvitado.leer, () => null);
  return useMemo(() => leerInvitado(texto), [texto]);
}

/** Si ya se le dijo dónde queda lo que hace sin cuenta. En el servidor cuenta como dicho: no se pinta nada. */
export const useAvisoInvitadoVisto = () => useSyncExternalStore(suscribir, () => leerClave(CLAVE_AVISO) !== null, () => true);
export const marcarAvisoInvitado = () => guardarClave(CLAVE_AVISO, 'visto');
