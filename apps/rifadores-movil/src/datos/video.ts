/** El video guardado, para verlo de nuevo, y los cuadros para elegir la portada. */
import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { createVideoPlayer, type VideoPlayer } from "expo-video";
import { Platform } from "react-native";
import { aDataUrl } from "./documentos";

const EN_WEB = Platform.OS === "web";

/** Deja el video en un archivo que se pueda reproducir: `blob:` en web, la caché en el celular. */
export async function videoParaVer(id: string, traer: () => Promise<Blob>): Promise<string> {
  const archivo = EN_WEB ? null : enCache(id);
  if (archivo?.exists) return archivo.uri;
  const contenido = await traer();
  if (!archivo) return URL.createObjectURL(contenido);
  const url = await aDataUrl(contenido);
  // Se escribe con otro nombre y se le pone el suyo al terminar: a medio guardar, el celular no lo abre y queda negro.
  const parte = new File(Paths.cache, `${nombreDe(id)}.parte`);
  if (parte.exists) parte.delete();
  parte.create();
  await parte.write(url.slice(url.indexOf(",") + 1), { encoding: "base64" });
  await parte.move(enCache(id));
  return enCache(id).uri;
}

/** El guardado no abre: la próxima vez se vuelve a traer. */
export function olvidarVideo(id: string): void {
  if (EN_WEB) return;
  const archivo = enCache(id);
  if (archivo.exists) archivo.delete();
}

const nombreDe = (id: string) => `video-${id.replace(/[^\w-]+/g, "-")}-completo`;
const enCache = (id: string) => new File(Paths.cache, `${nombreDe(id)}.mp4`);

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

/** Los cuadros de esos segundos, en JPG y en el mismo orden. Vacío si no se pudieron sacar: el servidor saca el suyo. */
export function cuadrosDeVideo(uri: string, segundos: readonly number[]): Promise<string[]> {
  return (EN_WEB ? cuadrosEnWeb(uri, segundos) : cuadrosEnCelular(uri, segundos)).catch(() => []);
}

const ESPERA = 12_000;

async function cuadrosEnCelular(uri: string, segundos: readonly number[]): Promise<string[]> {
  const jugador = createVideoPlayer(uri);
  try {
    await alEstarListo(jugador);
    const fotos = await jugador.generateThumbnailsAsync([...segundos], { maxWidth: 720, maxHeight: 1280 });
    if (fotos.length !== segundos.length) return [];
    const listas: string[] = [];
    // De a una: cada foto abierta ocupa varios megas.
    for (const f of fotos) {
      const imagen = await ImageManipulator.manipulate(f).renderAsync();
      listas.push((await imagen.saveAsync({ format: SaveFormat.JPEG, compress: 0.88 })).uri);
    }
    return listas;
  } finally {
    jugador.release();
  }
}

/** Recién creado, el video todavía no se ha leído y no hay de dónde sacar la foto. */
function alEstarListo(jugador: VideoPlayer): Promise<void> {
  if (jugador.status === "readyToPlay") return Promise.resolve();
  return new Promise((listo, mal) => {
    const fin = (bien: boolean) => {
      clearTimeout(limite);
      oyente.remove();
      if (bien) listo();
      else mal(new Error("No se pudo leer el video"));
    };
    const limite = setTimeout(() => fin(false), ESPERA);
    const oyente = jugador.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay" || status === "error") fin(status === "readyToPlay");
    });
  });
}

function cuadrosEnWeb(uri: string, segundos: readonly number[]): Promise<string[]> {
  const { document } = globalThis as unknown as { document: DocumentoWeb };
  return new Promise((listo, mal) => {
    const v = document.createElement("video");
    const listas: string[] = [];
    const limite = setTimeout(() => mal(new Error("Se demoró")), ESPERA);
    const seguir = () => {
      const segundo = segundos[listas.length];
      if (segundo === undefined) {
        clearTimeout(limite);
        return listo(listas);
      }
      v.currentTime = Math.min(segundo, Math.max(0, v.duration - 0.1));
    };
    v.muted = true;
    v.preload = "auto";
    v.onerror = () => mal(new Error("No se pudo leer el video"));
    v.onseeked = () => {
      const lienzo = document.createElement("canvas");
      lienzo.width = v.videoWidth;
      lienzo.height = v.videoHeight;
      const dibujo = lienzo.getContext("2d");
      if (!dibujo || !v.videoWidth) return mal(new Error("Sin imagen"));
      dibujo.drawImage(v, 0, 0);
      lienzo.toBlob(
        (b) => {
          if (!b) return mal(new Error("Sin imagen"));
          listas.push(URL.createObjectURL(b));
          seguir();
        },
        "image/jpeg",
        0.88,
      );
    };
    v.onloadeddata = seguir;
    v.src = uri;
  });
}
