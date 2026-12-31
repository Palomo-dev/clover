'use client';

/**
 * La foto de quien tiene la sesión, para la barra de arriba y los miembros de un grupo. Se pide una vez por cuenta y
 * cambia en todas partes apenas se guarda una nueva.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { fotoEnAncho } from '@clover/tokens/fotos';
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

/** La API da la foto propia como ruta: la imagen de una página va sin la sesión, y si está oculta no la entrega. */
export const esFotoPropia = (foto: string | null | undefined): foto is string => Boolean(foto?.startsWith('/perfiles/'));

/** Lista para pintar. La que ya es una dirección completa, o la que se acaba de elegir, queda igual. */
export async function bajarFotoPropia(repo: RepositorioCompradores, foto: string): Promise<string> {
  return esFotoPropia(foto) ? URL.createObjectURL((await repo.descargar(fotoEnAncho(foto, 320))).contenido) : foto;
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
      .then(async (p) => ponerMiFoto(id, p.foto ? await bajarFotoPropia(repo, p.foto) : null))
      .catch(() => undefined) // Sin la foto quedan las iniciales; se vuelve a pedir en la próxima página.
      .finally(() => {
        pidiendo = null;
      });
  }, [repo, id]);
  return id && estado?.de === id ? estado.foto : null;
}
