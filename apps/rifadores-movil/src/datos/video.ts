/** El video guardado, para verlo de nuevo, y el cuadro elegido como portada. */
import type { ArchivoParaSubir } from "@clover/datos-rifadores";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { aDataUrl } from "./documentos";

const EN_WEB = Platform.OS === "web";

/** Deja el video en un archivo que se pueda reproducir: `blob:` en web, la caché en el celular. */
export async function videoParaVer(id: string, traer: () => Promise<Blob>): Promise<string> {
  const archivo = EN_WEB ? null : new File(Paths.cache, `video-${id.replace(/[^\w-]+/g, "-")}.mp4`);
  if (archivo?.exists) return archivo.uri;
  const contenido = await traer();
  if (!archivo) return URL.createObjectURL(contenido);
  const url = await aDataUrl(contenido);
  archivo.create();
  archivo.write(url.slice(url.indexOf(",") + 1), { encoding: "base64" });
  return archivo.uri;
}

/**
 * Sacar un cuadro del video solo se puede en el navegador. En el celular haría falta otra librería: allá la portada es
 * una imagen que se elige.
 */
export const SE_SACAN_CUADROS = EN_WEB;

interface VideoWeb {
  muted: boolean;
  preload: string;
  src: string;
  currentTime: number;
  duration: number;
  videoWidth: number;
  videoHeight: number;
  onerror: (() => void) | null;
  onloadeddata: (() => void) | null;
  onseeked: (() => void) | null;
}
interface LienzoWeb {
  width: number;
  height: number;
  getContext(tipo: "2d"): { drawImage(v: VideoWeb, x: number, y: number): void } | null;
  toBlob(listo: (b: Blob | null) => void, tipo: string, calidad: number): void;
}
interface DocumentoWeb {
  createElement(t: "video"): VideoWeb;
  createElement(t: "canvas"): LienzoWeb;
}

/** El cuadro de ese segundo, en JPG. `null` si no se pudo sacar. */
export function cuadroDeVideo(uri: string, segundo: number): Promise<ArchivoParaSubir | null> {
  if (!EN_WEB) return Promise.resolve(null);
  const { document } = globalThis as unknown as { document: DocumentoWeb };
  return new Promise((listo) => {
    const v = document.createElement("video");
    const limite = setTimeout(() => listo(null), 8000);
    const fin = (b: Blob | null) => {
      clearTimeout(limite);
      listo(b);
    };
    v.muted = true;
    v.preload = "auto";
    v.onerror = () => fin(null);
    v.onloadeddata = () => {
      v.onseeked = () => {
        const lienzo = document.createElement("canvas");
        lienzo.width = v.videoWidth;
        lienzo.height = v.videoHeight;
        const dibujo = lienzo.getContext("2d");
        if (!dibujo || !v.videoWidth) return fin(null);
        dibujo.drawImage(v, 0, 0);
        lienzo.toBlob(fin, "image/jpeg", 0.88);
      };
      v.currentTime = Math.min(segundo, Math.max(0, v.duration - 0.1));
    };
    v.src = uri;
  });
}
