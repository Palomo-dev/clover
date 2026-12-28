import type { ImagenDocumento } from "@clover/datos-compradores";
import { Platform } from "react-native";

/** En la web la foto se manda como Blob; en el teléfono, con su dirección. */
export async function imagenDe(uri: string, nombre: string, tipo = "image/jpeg"): Promise<ImagenDocumento> {
  if (Platform.OS === "web") return (await fetch(uri)).blob();
  return { uri, nombre, tipo };
}
