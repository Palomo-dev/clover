/** Un archivo del celular listo para `repo.subirArchivo`. */
import type { ArchivoParaSubir, PropositoArchivo, RepositorioRifadores } from "@clover/datos-rifadores";
import { Platform } from "react-native";

const TIPOS: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" };

export interface ArchivoElegido {
  uri: string;
  nombre: string;
  tipo?: string | null;
}

/**
 * En el celular se manda la dirección del archivo. En la versión de navegador de Expo la dirección es `blob:` o `data:`
 * y se manda el contenido.
 */
export async function contenidoParaSubir(a: ArchivoElegido): Promise<ArchivoParaSubir> {
  if (Platform.OS === "web") return (await fetch(a.uri)).blob();
  const type = a.tipo || TIPOS[a.nombre.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream";
  return { uri: a.uri, name: a.nombre, type };
}

/** Sube el archivo al servidor y devuelve su referencia. */
export async function subirAlServidor(repo: Pick<RepositorioRifadores, "subirArchivo">, proposito: PropositoArchivo, a: ArchivoElegido): Promise<string> {
  return (await repo.subirArchivo(proposito, await contenidoParaSubir(a), a.nombre)).referencia;
}
