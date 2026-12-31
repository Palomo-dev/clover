'use client';

/**
 * Fotos que se bajan con sesión y, aparte, la foto del perfil de quien rifa, donde salga (menú, perfil, historial, regalos). La del servidor, o la recién
 * cambiada: al cambiarla o quitarla en Perfil se ve de una en todas partes, sin recargar.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RepositorioRifadores, Rifador } from '@clover/datos-rifadores';
import { useRepositorio } from './proveedor';

/** Una función que no cambia de una vez a otra pero siempre corre la última versión (los diálogos la necesitan). */
export function useEstable<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  const ref = useRef(f);
  useLayoutEffect(() => {
    ref.current = f;
  });
  return useCallback((...a: A) => ref.current(...a), []);
}

/** Una foto que da el repositorio: su dirección local, o si no se pudo abrir. `clave` null: no hay foto que pedir. */
export function useFoto(clave: string | null, leer: (r: RepositorioRifadores) => Promise<Blob>): { url: string | null; fallo: boolean } {
  const repo = useRepositorio();
  const pedir = useEstable(leer);
  const [foto, setFoto] = useState<{ clave: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!clave) return;
    let vivo = true;
    let url: string | null = null;
    pedir(repo).then(
      (b) => {
        if (!vivo) return;
        url = URL.createObjectURL(b);
        setFoto({ clave, url });
      },
      () => vivo && setFoto({ clave, url: null }),
    );
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [clave, repo, pedir]);
  const suya = foto?.clave === clave ? foto : null;
  return { url: suya?.url ?? null, fallo: Boolean(suya && !suya.url) };
}

/** De qué rifador y con qué referencia quedó; `''`: la quitó. */
let cambiada: { de: string; ref: string } | null = null;
const oyentes = new Set<() => void>();
const escuchar = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};

export function cambioMiFoto(de: string, ref: string) {
  cambiada = { de, ref };
  oyentes.forEach((o) => o());
}

export function useMiFoto(rifador: Pick<Rifador, 'id' | 'fotoRef'> | null | undefined): string | undefined {
  const nueva = useSyncExternalStore(escuchar, () => cambiada, () => null);
  const ref = rifador ? (nueva?.de === rifador.id ? nueva.ref : rifador.fotoRef) : undefined;
  return useFoto(ref ? `perfil:${ref}` : null, (r) => r.leerFotoPerfil(ref)).url ?? undefined;
}
