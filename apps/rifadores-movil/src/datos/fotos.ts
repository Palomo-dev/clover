/** Fotos que el servidor solo da con la sesión: se piden una vez y quedan en memoria como `data:`. */
import type { RepositorioRifadores } from "@clover/datos-rifadores";
import { useEffect, useState } from "react";
import { aDataUrl } from "./documentos";
import { useRepositorio } from "./repositorio";

const guardadas = new Map<string, string>();

/** Al cerrar sesión, ninguna foto de esa cuenta se queda en la memoria. */
export const olvidarFotos = (): void => guardadas.clear();
export const olvidarFoto = (clave: string): void => void guardadas.delete(clave);

/** `clave` nula: no hay foto que pedir. Si falla, `uri` queda vacía y `fallo` en verdadero. */
export function useFoto(clave: string | null | undefined, pedir: (r: RepositorioRifadores) => Promise<Blob>): { uri?: string; fallo: boolean } {
  const repo = useRepositorio();
  const [lista, setLista] = useState<{ clave: string; uri?: string } | null>(null);
  useEffect(() => {
    if (!clave || guardadas.has(clave)) return;
    let vivo = true;
    pedir(repo)
      .then(aDataUrl)
      .then(
        (uri) => {
          guardadas.set(clave, uri);
          if (vivo) setLista({ clave, uri });
        },
        () => vivo && setLista({ clave }),
      );
    return () => {
      vivo = false;
    };
    // `pedir` cambia en cada dibujo; lo que manda es la clave.
  }, [repo, clave]);
  const uri = clave ? (guardadas.get(clave) ?? (lista?.clave === clave ? lista.uri : undefined)) : undefined;
  return { ...(uri ? { uri } : {}), fallo: Boolean(clave) && !uri && lista?.clave === clave };
}

/** La foto del perfil público, si tiene. */
export const useFotoPerfil = (fotoRef: string | undefined): string | undefined => useFoto(fotoRef ? `perfil:${fotoRef}` : null, (r) => r.leerFotoPerfil()).uri;
