'use client';

/**
 * La foto de verdad del premio: la que subió el rifador. El servidor solo la da con la sesión, así que se trae una vez
 * y queda en la memoria de la página mientras dure.
 */
import { useEffect, useState } from 'react';
import type { AnchoFotoPremio, RepositorioRifadores } from '@clover/datos-rifadores';
import { useRepositorioSiHay } from './proveedor';

const guardadas = new Map<string, string>();
/** La misma foto en dos partes de la página se pide una sola vez. */
const enCamino = new Map<string, Promise<string>>();
/** Cambia al cerrar sesión: lo que venga en camino ya no se guarda. */
let turno = 0;

/** Al cerrar sesión, ninguna foto de esa cuenta se queda en la página. */
export function olvidarFotos(): void {
  turno++;
  for (const url of guardadas.values()) URL.revokeObjectURL(url);
  guardadas.clear();
  enCamino.clear();
}

function traer(repo: RepositorioRifadores, clave: string, ref: string, ancho: AnchoFotoPremio): Promise<string> {
  const ya = enCamino.get(clave);
  if (ya) return ya;
  const mio = turno;
  const foto = repo
    .leerFotoPremio(ref, ancho)
    .then((b) => {
      const url = URL.createObjectURL(b);
      if (mio === turno) guardadas.set(clave, url);
      return url;
    })
    .finally(() => {
      if (enCamino.get(clave) === foto) enCamino.delete(clave);
    });
  enCamino.set(clave, foto);
  return foto;
}

export interface PremioConFoto {
  categoria?: string | undefined;
  fotosRef?: readonly string[] | undefined;
}

/** La portada (la primera de `fotosRef`). `cargando`: tiene foto y viene en camino, así que todavía no va el dibujo. */
export function useFotoPremio(premio: PremioConFoto | null | undefined, ancho: AnchoFotoPremio = 320): { url: string | null; cargando: boolean } {
  const repo = useRepositorioSiHay();
  const ref = premio?.fotosRef?.[0];
  const clave = ref && repo ? `${ref}:${ancho}` : null;
  const [lista, setLista] = useState<{ clave: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!clave || !ref || !repo || guardadas.has(clave)) return;
    let vivo = true;
    traer(repo, clave, ref, ancho).then(
      (url) => vivo && setLista({ clave, url }),
      () => vivo && setLista({ clave, url: null }),
    );
    return () => {
      vivo = false;
    };
  }, [repo, clave, ref, ancho]);
  if (!clave) return { url: null, cargando: false };
  const suya = lista?.clave === clave ? lista : null;
  const url = guardadas.get(clave) ?? suya?.url ?? null;
  return { url, cargando: !url && !suya };
}
