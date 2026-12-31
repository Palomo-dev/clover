'use client';

/**
 * La foto de quien tiene la sesión, para la barra de arriba y los miembros de un grupo. Se pide una vez por cuenta y
 * cambia en todas partes apenas se guarda una nueva.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useRepositorio, useSesion } from './proveedor';

let actual: { de: string; foto: string | null } | null = null;
let pidiendo: string | null = null;
const oyentes = new Set<() => void>();
const escuchar = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};

export function ponerMiFoto(de: string, foto: string | null) {
  if (actual?.de === de && actual.foto === foto) return;
  actual = { de, foto };
  oyentes.forEach((o) => o());
}

export function useMiFoto(): string | null {
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const id = comprador?.id;
  const estado = useSyncExternalStore(escuchar, () => actual, () => null);
  useEffect(() => {
    if (!id || actual?.de === id || pidiendo === id) return;
    pidiendo = id;
    repo
      .perfilComprador(id)
      .then((p) => ponerMiFoto(id, p.foto ?? null))
      .catch(() => undefined) // Sin la foto quedan las iniciales; se vuelve a pedir en la próxima página.
      .finally(() => {
        pidiendo = null;
      });
  }, [repo, id]);
  return id && estado?.de === id ? estado.foto : null;
}
