/** Fotos que el servidor solo da con la sesión: se piden una vez y quedan en memoria como `data:`. */
import type { AnchoFotoPremio, RepositorioRifadores } from "@clover/datos-rifadores";
import { useEffect, useState } from "react";
import { PixelRatio } from "react-native";
import { aDataUrl } from "./documentos";
import { useRepositorio } from "./repositorio";

const guardadas = new Map<string, string>();
/** Las que ya se están trayendo: la misma foto en dos partes de la pantalla se pide una sola vez. */
const enCamino = new Map<string, Promise<string>>();
/** Cambia al cerrar sesión: lo que venga en camino ya no se guarda. */
let turno = 0;

/** Al cerrar sesión, ninguna foto de esa cuenta se queda en la memoria. */
export const olvidarFotos = (): void => {
  turno++;
  guardadas.clear();
  enCamino.clear();
};
export const olvidarFoto = (clave: string): void => void guardadas.delete(clave);

function traer(clave: string, pedir: () => Promise<Blob>): Promise<string> {
  const ya = enCamino.get(clave);
  if (ya) return ya;
  const mio = turno;
  const foto = pedir()
    .then(aDataUrl)
    .then((uri) => {
      if (mio === turno) guardadas.set(clave, uri);
      return uri;
    })
    .finally(() => {
      if (enCamino.get(clave) === foto) enCamino.delete(clave);
    });
  enCamino.set(clave, foto);
  return foto;
}

/** `clave` nula: no hay foto que pedir. Si falla, `uri` queda vacía y `fallo` en verdadero. */
export function useFoto(clave: string | null | undefined, pedir: (r: RepositorioRifadores) => Promise<Blob>): { uri?: string; fallo: boolean } {
  const repo = useRepositorio();
  const [lista, setLista] = useState<{ clave: string; uri?: string } | null>(null);
  useEffect(() => {
    if (!clave || guardadas.has(clave)) return;
    let vivo = true;
    traer(clave, () => pedir(repo)).then(
      (uri) => vivo && setLista({ clave, uri }),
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

const anchoPara = (lado: number): AnchoFotoPremio => {
  const puntos = PixelRatio.getPixelSizeForLayoutSize(lado);
  return puntos <= 320 ? 320 : puntos <= 1000 ? 800 : 1600;
};

/**
 * La portada de un premio (la primera de `fotosRef`) para verla de ese ancho en pantalla. `cargando`: tiene foto y
 * viene en camino, así que todavía no va el dibujo de la categoría.
 */
export function useFotoPremio(premio: { fotosRef?: readonly string[] } | null | undefined, lado: number): { uri?: string; cargando: boolean } {
  const ref = premio?.fotosRef?.[0];
  const ancho = anchoPara(lado);
  const { uri, fallo } = useFoto(ref ? `premio:${ref}:${ancho}` : null, (r) => r.leerFotoPremio(ref ?? "", ancho));
  return { ...(uri ? { uri } : {}), cargando: Boolean(ref) && !uri && !fallo };
}

/** La foto del perfil público, si tiene. */
export const useFotoPerfil = (fotoRef: string | undefined): string | undefined => useFoto(fotoRef ? `perfil:${fotoRef}` : null, (r) => r.leerFotoPerfil(fotoRef)).uri;
