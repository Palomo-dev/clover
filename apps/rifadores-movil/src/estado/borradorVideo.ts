/**
 * El video a medio enviar: el archivo, el texto, la rifa y la portada. Hay uno solo y lo comparten «Nuevo video» y el
 * asistente. Se guarda en los archivos privados de la app, así que sigue ahí si la persona sale, pide ayuda o se cierra
 * Clover. Se borra al enviarlo, al descartarlo y al cerrar sesión. En web dura lo que dure la página.
 */
import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import type { ArchivoVideo } from "@/flujos/f7/archivo";

export interface VideoCargado extends ArchivoVideo {
  uri: string | null;
}

export interface BorradorVideo {
  archivo: VideoCargado | null;
  texto: string;
  rifaId: string | null;
  /** Cuál de los cuadros del video es la portada. */
  cuadro: number;
  /** Una imagen que se eligió en vez de un cuadro. */
  imagen: string | null;
  /** En un combo, los premios que salen. `null` mientras no lo diga. */
  salen: string[] | null;
  otraCosa: boolean;
}

export const VIDEO_VACIO: BorradorVideo = { archivo: null, texto: "", rifaId: null, cuadro: 0, imagen: null, salen: null, otraCosa: false };

const CARPETA = "video-sin-enviar";
const nativo = Platform.OS !== "web";
const carpeta = () => new Directory(Paths.document, CARPETA);
const ficha = () => new File(Paths.document, CARPETA, "borrador.json");

/** Lo que va al disco: la dirección de la app cambia al actualizarla, así que de los archivos se guarda solo el nombre. */
interface Guardado extends Omit<BorradorVideo, "archivo" | "imagen"> {
  archivo: (ArchivoVideo & { copia: string }) | null;
  imagen: string | null;
}

let actual: BorradorVideo | null = null;
/** Las copias propias de lo elegido, por la dirección de donde salió. */
const copias = new Map<string, string>();
const copiando = new Set<string>();
const oyentes = new Set<() => void>();

function leerDisco(): BorradorVideo {
  if (!nativo) return VIDEO_VACIO;
  try {
    if (!ficha().exists) return VIDEO_VACIO;
    const { archivo: a, imagen: i, ...resto } = JSON.parse(ficha().textSync()) as Guardado;
    const abrir = (nombre: string): string | null => {
      const f = new File(Paths.document, CARPETA, nombre);
      if (!f.exists) return null;
      copias.set(f.uri, nombre);
      return f.uri;
    };
    const uri = a ? abrir(a.copia) : null;
    const { copia: _copia, ...medidas } = a ?? { copia: "" };
    return { ...VIDEO_VACIO, ...resto, archivo: a && uri ? { ...(medidas as ArchivoVideo), uri } : null, imagen: i ? abrir(i) : null };
  } catch {
    return VIDEO_VACIO;
  }
}

function escribirDisco(b: BorradorVideo) {
  if (!nativo) return;
  try {
    if (!carpeta().exists) carpeta().create({ intermediates: true });
    const { archivo, imagen, ...resto } = b;
    const copia = archivo?.uri ? copias.get(archivo.uri) : undefined;
    const { uri: _uri, ...medidas } = archivo ?? { uri: null };
    const g: Guardado = { ...resto, archivo: copia ? { ...(medidas as ArchivoVideo), copia } : null, imagen: (imagen && copias.get(imagen)) ?? null };
    const f = ficha();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(g));
  } catch {
    // Sin espacio en el celular: sigue en la memoria.
  }
}

/** Una copia propia: lo que da la galería o la cámara está en la caché y el sistema la puede vaciar. */
async function copiar(uri: string, sigue: () => boolean) {
  if (!nativo || copias.has(uri) || copiando.has(uri)) return;
  copiando.add(uri);
  try {
    if (!carpeta().exists) carpeta().create({ intermediates: true });
    const nombre = `${Date.now().toString(36)}-${Math.round(Math.random() * 1e6)}.${/\.(\w{2,4})$/.exec(uri.split("?")[0] ?? "")?.[1] ?? "bin"}`;
    const destino = new File(Paths.document, CARPETA, nombre);
    await new File(uri).copy(destino);
    if (!sigue()) return destino.delete();
    copias.set(uri, nombre);
    escribirDisco(leerBorradorVideo());
  } catch {
    // Sigue con la de la caché.
  } finally {
    copiando.delete(uri);
  }
}

function soltar(uri: string | null | undefined) {
  const nombre = uri ? copias.get(uri) : undefined;
  if (!uri || !nombre) return;
  copias.delete(uri);
  try {
    const f = new File(Paths.document, CARPETA, nombre);
    if (f.exists) f.delete();
  } catch {
    // Nada que borrar.
  }
}

const avisar = () => oyentes.forEach((f) => f());

export const leerBorradorVideo = (): BorradorVideo => (actual ??= leerDisco());
export const hayBorradorVideo = (): boolean => Boolean(leerBorradorVideo().archivo) || Boolean(leerBorradorVideo().texto.trim());

export function cambiarBorradorVideo(cambios: Partial<BorradorVideo>) {
  const antes = leerBorradorVideo();
  const ahora = { ...antes, ...cambios };
  actual = ahora;
  const dejo = [antes.archivo?.uri, antes.imagen].filter((u) => u && u !== ahora.archivo?.uri && u !== ahora.imagen);
  escribirDisco(ahora);
  dejo.forEach(soltar);
  for (const uri of [ahora.archivo?.uri, ahora.imagen]) if (uri) void copiar(uri, () => [actual?.archivo?.uri, actual?.imagen].includes(uri));
  avisar();
}

export function descartarBorradorVideo() {
  actual = VIDEO_VACIO;
  copias.clear();
  if (nativo) {
    try {
      if (carpeta().exists) carpeta().delete();
    } catch {
      // Nada que borrar.
    }
  }
  avisar();
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

/** Con `fijo` (las vistas de revisión del diseño) no se guarda nada. */
export function useBorradorVideo(fijo?: Partial<BorradorVideo> | null): { b: BorradorVideo; cambiar: (c: Partial<BorradorVideo>) => void; descartar: () => void } {
  const guardado = useSyncExternalStore(suscribir, leerBorradorVideo, leerBorradorVideo);
  const [suelto, setSuelto] = useState<BorradorVideo>(() => ({ ...VIDEO_VACIO, ...fijo }));
  const local = Boolean(fijo);
  const cambiar = useCallback((c: Partial<BorradorVideo>) => (local ? setSuelto((x) => ({ ...x, ...c })) : cambiarBorradorVideo(c)), [local]);
  const descartar = useCallback(() => (local ? setSuelto(VIDEO_VACIO) : descartarBorradorVideo()), [local]);
  return { b: local ? suelto : guardado, cambiar, descartar };
}

/** Solo para pruebas: como si se hubiera cerrado la app. */
export function cerrarBorradorVideo() {
  actual = null;
  copias.clear();
}
