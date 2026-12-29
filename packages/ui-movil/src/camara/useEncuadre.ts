import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Platform } from "react-native";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { decode } from "jpeg-js";
import { cedulaEncuadrada } from "./cedula";

/** Lo que devuelve la cámara: un archivo, o en iOS la imagen que todavía está en memoria. */
interface Foto {
  uri?: string;
  width: number;
  height: number;
  release?: () => void;
}
type Fuente = Parameters<typeof ImageManipulator.manipulate>[0];
declare const atob: (base64: string) => string;
/** Lo que se usa de `CameraView`. */
interface Camara {
  takePictureAsync: (opciones: { quality: number; shutterSound: boolean; pictureRef: true }) => Promise<unknown>;
}
export interface Rectangulo {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface OpcionesEncuadre {
  camara: RefObject<unknown>;
  /** Mira solo mientras la cámara está lista y nadie está tomando la foto. */
  activo: boolean;
  /** Tamaño de la vista de la cámara. */
  area: { ancho: number; alto: number };
  /** Dónde está el marco dentro de esa vista. */
  marco: Rectangulo;
}

const PAUSA_MS = 350;
/** Si la mirada en curso no termina, la foto de la persona no se queda esperando. */
const ESPERA_MS = 1500;
/** Lo que se mira por fuera del marco a cada lado, en anchos del marco. */
const AIRE = 0.12;
/** Ancho de la imagen que se mira: alcanza para ver los bordes y tarda milésimas. */
const ANCHO_MIRADA = 240;

/** El pedazo de la foto que se ve en el marco, con un poco de aire. La cámara llena su vista y recorta lo que sobra. */
export function recorteDelMarco(foto: { width: number; height: number }, area: { ancho: number; alto: number }, marco: Rectangulo) {
  const escala = Math.max(area.ancho / foto.width, area.alto / foto.height);
  const ancho = marco.ancho / escala;
  const alto = marco.alto / escala;
  const x = (marco.x - (area.ancho - foto.width * escala) / 2) / escala;
  const y = (marco.y - (area.alto - foto.height * escala) / 2) / escala;
  const aire = ancho * AIRE;
  // Un marco casi tan ancho como la pantalla deja menos aire a los lados: se recorta lo que haya.
  const originX = Math.max(0, Math.round(x - aire));
  const originY = Math.max(0, Math.round(y - aire));
  return {
    recorte: { originX, originY, width: Math.min(foto.width, Math.round(x + ancho + aire)) - originX, height: Math.min(foto.height, Math.round(y + alto + aire)) - originY },
    marco: { x: x - originX, y: y - originY, ancho },
  };
}

function borrar(uri: string | undefined) {
  if (!uri?.startsWith("file:")) return;
  try {
    new File(uri).delete();
  } catch {
    /* El teléfono la limpia solo. */
  }
}

async function mirar(camara: Camara, area: OpcionesEncuadre["area"], marco: Rectangulo): Promise<boolean> {
  const foto = (await camara.takePictureAsync({ quality: 0.4, shutterSound: false, pictureRef: true })) as Foto | undefined;
  if (!foto?.width) return false;
  try {
    const { recorte, marco: m } = recorteDelMarco(foto, area, marco);
    if (recorte.width < 50 || recorte.height < 50) return false;
    const imagen = await ImageManipulator.manipulate(foto.uri ?? (foto as unknown as Fuente)).crop(recorte).resize({ width: ANCHO_MIRADA }).renderAsync();
    const chica = await imagen.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    imagen.release();
    borrar(chica.uri);
    const letras = atob((chica.base64 ?? "").replace(/^data:[^,]*,/, ""));
    const vista = decode(Uint8Array.from(letras, (l) => l.charCodeAt(0)), { useTArray: true });
    const k = vista.width / recorte.width;
    return cedulaEncuadrada(vista, { x: m.x * k, y: m.y * k, ancho: m.ancho * k });
  } finally {
    borrar(foto.uri);
    foto.release?.();
  }
}

/**
 * Avisa cuando la cédula ya está bien puesta en el marco. Mira cada segundo, más o menos, dentro del teléfono: esas
 * miradas no se guardan ni se mandan. Si algo falla, no avisa y la foto se toma como siempre.
 */
export function useEncuadre({ camara, activo, area, marco }: OpcionesEncuadre): {
  encuadrada: boolean;
  /** Espera a que termine la mirada en curso: iOS no toma dos fotos a la vez. */
  soltar: () => Promise<void>;
} {
  const [encuadrada, setEncuadrada] = useState(false);
  const enCurso = useRef<Promise<unknown>>(Promise.resolve());
  const pausada = useRef(false);
  const medidas = useRef({ area, marco });
  useEffect(() => {
    medidas.current = { area, marco };
  });
  const mira = activo && area.alto > 0;

  useEffect(() => {
    if (!mira) return;
    pausada.current = false;
    let vigente = true;
    let reloj: ReturnType<typeof setTimeout>;
    let fallas = 0;
    const vuelta = async () => {
      const c = camara.current as Camara | null;
      if (!vigente || pausada.current) return;
      if (c) {
        const m = medidas.current;
        const mirada = mirar(c, m.area, m.marco);
        enCurso.current = mirada.catch(() => undefined);
        try {
          const bien = await mirada;
          fallas = 0;
          if (vigente && !pausada.current) setEncuadrada(bien);
        } catch {
          fallas++;
          if (vigente) setEncuadrada(false);
        }
      }
      if (vigente && fallas < 5) reloj = setTimeout(() => void vuelta(), PAUSA_MS);
    };
    reloj = setTimeout(() => void vuelta(), Platform.OS === "web" ? 200 : 600);
    return () => {
      vigente = false;
      clearTimeout(reloj);
      setEncuadrada(false);
    };
  }, [mira, camara]);

  const soltar = useCallback(async () => {
    pausada.current = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([enCurso.current, new Promise<void>((listo) => (reloj = setTimeout(listo, ESPERA_MS)))]);
    clearTimeout(reloj);
  }, []);
  return { encuadrada, soltar };
}
