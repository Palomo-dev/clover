/**
 * La firma dibujada con el dedo, como imagen PNG para el acta (el servidor pide imagen, no trazos).
 * Se pinta aquí mismo, en grises y sin librerías: los trazos son segmentos rectos cortos («M10 20 L12 21…»).
 */
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { ArchivoParaSubir } from "@clover/datos-rifadores";

export interface TrazosFirma {
  trazos: string[];
  ancho: number;
  alto: number;
}

const ANCHO = 600;
const MARGEN = 24;
const GROSOR = 2.6;

type Punto = [number, number];

/** Los puntos de cada trazo. */
export const puntosDe = (d: string): Punto[] => [...d.matchAll(/(-?\d+(?:\.\d+)?)[ ,]+(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);

/** Cada tramo recto de un trazo; un solo punto es un tramo de largo cero. */
const tramosDe = (p: Punto[]): [Punto, Punto][] => p.flatMap((b, i): [Punto, Punto][] => (i ? [[p[i - 1] ?? b, b]] : p.length === 1 ? [[b, b]] : []));

/** ¿Hay una firma de verdad? Un toque o una rayita no cuentan. */
export function firmaSirve(trazos: readonly string[]): boolean {
  return trazos.flatMap((d) => tramosDe(puntosDe(d))).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0) >= 60;
}

/** Pinta los trazos en una hoja blanca de grises (0 negro, 255 blanco), ajustados al recuadro que ocupan. */
export function pintarFirma({ trazos }: Pick<TrazosFirma, "trazos">): { ancho: number; alto: number; grises: Uint8Array } {
  const lineas = trazos.map(puntosDe).filter((p) => p.length);
  const xs = lineas.flat().map((p) => p[0]);
  const ys = lineas.flat().map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(1, Math.max(...xs) - x0), Math.max(1, Math.max(...ys) - y0)];
  const escala = Math.min((ANCHO - MARGEN * 2) / w, 260 / h);
  const alto = Math.max(80, Math.round(h * escala + MARGEN * 2));
  const grises = new Uint8Array(ANCHO * alto).fill(255);
  const punto = (p: Punto): Punto => [(p[0] - x0) * escala + MARGEN, (p[1] - y0) * escala + MARGEN];
  const segmento = (a: Punto, b: Punto) => {
    const r = GROSOR + 1;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l2 = dx * dx + dy * dy;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); y <= Math.min(alto - 1, Math.ceil(Math.max(a[1], b[1]) + r)); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); x <= Math.min(ANCHO - 1, Math.ceil(Math.max(a[0], b[0]) + r)); x++) {
        const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
        const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
        // Medio píxel de borde suave.
        const gris = Math.round(255 * Math.max(0, Math.min(1, d - GROSOR + 0.5)));
        const i = y * ANCHO + x;
        grises[i] = Math.min(grises[i] ?? 255, gris);
      }
    }
  };
  for (const l of lineas) for (const [a, b] of tramosDe(l.map(punto))) segmento(a, b);
  return { ancho: ANCHO, alto, grises };
}

const TABLA = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = (TABLA[(c ^ x) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** PNG de grises de 8 bits. Los datos van sin comprimir: pesa menos de 200 KB y no necesita librerías. */
export function codificarPng({ ancho, alto, grises }: { ancho: number; alto: number; grises: Uint8Array }): Uint8Array<ArrayBuffer> {
  const crudo = new Uint8Array((ancho + 1) * alto);
  for (let y = 0; y < alto; y++) crudo.set(grises.subarray(y * ancho, (y + 1) * ancho), y * (ancho + 1) + 1);
  const partes: (number[] | Uint8Array)[] = [[0x78, 0x01]];
  for (let i = 0; i < crudo.length; i += 65535) {
    const trozo = crudo.subarray(i, i + 65535);
    const n = trozo.length;
    partes.push([i + 65535 >= crudo.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255], trozo);
  }
  let [a, b] = [1, 0];
  for (const x of crudo) {
    a = (a + x) % 65521;
    b = (b + a) % 65521;
  }
  partes.push(u32(((b << 16) | a) >>> 0));
  const unir = (p: (number[] | Uint8Array)[]) => {
    const r = new Uint8Array(p.reduce((s, x) => s + x.length, 0));
    let i = 0;
    for (const x of p) {
      r.set(x, i);
      i += x.length;
    }
    return r;
  };
  const bloque = (tipo: string, datos: number[] | Uint8Array) => {
    const cuerpo = unir([[...tipo].map((c) => c.charCodeAt(0)), datos]);
    return unir([u32(datos.length), cuerpo, u32(crc32(cuerpo))]);
  };
  return unir([
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    bloque("IHDR", [...u32(ancho), ...u32(alto), 8, 0, 0, 0, 0]),
    bloque("IDAT", unir(partes)),
    bloque("IEND", []),
  ]);
}

/** La firma lista para `repo.subirArchivo`. En el celular queda un momento en la caché: así la pide la subida. */
export function firmaParaSubir(f: Pick<TrazosFirma, "trazos">, nombre: string): ArchivoParaSubir {
  const png = codificarPng(pintarFirma(f));
  if (Platform.OS === "web") return new Blob([png] as unknown as string[], { type: "image/png", lastModified: Date.now() });
  const archivo = new File(Paths.cache, nombre);
  if (archivo.exists) archivo.delete();
  archivo.create();
  archivo.writeSync(png);
  return { uri: archivo.uri, name: nombre, type: "image/png" };
}
