/** «Cómo quedaría» el orden de Descubrir con otros pesos: cada parte del puntaje es proporcional a su peso. */
import type { ClavePeso, OrdenDescubrir, VideoEjemplo } from "@/datos/tipos/servidor";

export type Pesos = Record<ClavePeso, number>;
export const CLAVES_PESO: ClavePeso[] = ["gusto", "cierra_pronto", "interesa", "nueva", "variedad"];

export const pesosDeHoy = (o: Pick<OrdenDescubrir, "pesos">): Pesos =>
  Object.fromEntries(CLAVES_PESO.map((k) => [k, o.pesos.find((p) => p.clave === k)?.valor ?? 0])) as Pesos;

export const suma = (p: Pesos) => CLAVES_PESO.reduce((a, k) => a + p[k], 0);
export const cambian = (a: Pesos, b: Pesos) => CLAVES_PESO.some((k) => a[k] !== b[k]);

/** Los que hoy pesan 0 no se pueden calcular: el servidor no dice cuánto habrían sumado. */
export const sinCalcular = (hoy: Pesos, nuevos: Pesos): ClavePeso[] => CLAVES_PESO.filter((k) => hoy[k] === 0 && nuevos[k] > 0);

export interface VideoConPesos extends VideoEjemplo {
  /** En qué lugar sale hoy, desde 1. */
  antes: number;
}

export function conPesos(videos: VideoEjemplo[], hoy: Pesos, nuevos: Pesos): VideoConPesos[] {
  const iguales = !cambian(hoy, nuevos);
  const filas = videos.map((v, i) => {
    const partes = Object.fromEntries(CLAVES_PESO.map((k) => [k, hoy[k] === 0 ? 0 : ((v.partes[k] ?? 0) * nuevos[k]) / hoy[k]])) as Pesos;
    return { ...v, partes: iguales ? v.partes : partes, puntaje: iguales ? v.puntaje : suma(partes), antes: i + 1 };
  });
  // El que sale para mostrar algo distinto conserva su lugar en el empate; el orden de hoy desempata.
  return iguales ? filas : filas.sort((a, b) => b.puntaje - a.puntaje || a.antes - b.antes);
}
