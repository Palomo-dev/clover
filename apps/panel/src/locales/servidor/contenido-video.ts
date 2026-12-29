/** Qué es cada premio de un video y qué tipo de video es: las frases y lo que viaja al guardar. */
import type { DatoContenido, SugeridoPremio } from "@/datos/tipos/servidor";
import { porcentaje } from "@/locales/formato";

/** Lo que lleva la lista cuando la persona dice que no se sabe. Al servidor va `null`. */
export const NO_SE_SABE = "no_se_sabe";

export const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const pct = (pb: number) => porcentaje(Math.floor(pb / 100));

/** Los que no siguen la regla «termina en a → una». Con "" el nombre va sin artículo. */
const ARTICULO: Record<string, string> = { moto: "una", otro: "", otra: "", decoración: "" };

/** «Moto deportiva» → «una moto deportiva». */
export function conArticulo(nombre: string): string {
  const primera = (nombre.split(" ")[0] ?? "").toLowerCase();
  const articulo = ARTICULO[primera] ?? (primera.endsWith("as") ? "unas" : primera.endsWith("s") ? "unos" : primera.endsWith("a") ? "una" : "un");
  return [articulo, minuscula(nombre)].filter(Boolean).join(" ");
}

const esPlural = (nombre: string) => /^un[oa]s /.test(conArticulo(nombre));
export const preguntaEs = (nombre: string) => `¿${esPlural(nombre) ? "Son" : "Es"} ${conArticulo(nombre)}?`;

/** De dónde salió. Sin origen, todavía nadie lo sabe. */
export function fuenteDe(d: DatoContenido): string | undefined {
  if (d.origen === "declarado") return "Lo escribió el rifador";
  if (d.origen === "persona") return "Lo dijo el equipo";
  if (d.origen === "reconocido") return ["Se vio en el video", d.seguridadPb !== undefined && pct(d.seguridadPb)].filter(Boolean).join(" · ");
  return undefined;
}

export const valorDe = (d: DatoContenido) => d.nombre ?? (d.origen === "persona" ? "No se sabe" : "Todavía no se sabe");

export function fraseSugerido(actual: DatoContenido, s: SugeridoPremio): string {
  if (!s.contradice || !actual.nombre) return `Parece ${conArticulo(s.nombre)} (${pct(s.seguridadPb)})`;
  const antes = actual.origen === "declarado" ? "El rifador escribió" : "Antes se vio";
  return `${antes} ${minuscula(actual.nombre)}, pero en el video se ve${esPlural(s.nombre) ? "n" : ""} ${conArticulo(s.nombre)}`;
}

export const fraseTipo = (s: { nombre: string; seguridadPb?: number }) => `Parece «${s.nombre}»${s.seguridadPb === undefined ? "" : ` (${pct(s.seguridadPb)})`}`;

/** El servidor manda los segundos de cada foto que miró: [6, 8, 12] → «segundos 6 a 12». */
export function segundosVistos(segundos: number[]): string | undefined {
  if (segundos.length === 0) return undefined;
  const [desde, hasta] = [Math.min(...segundos), Math.max(...segundos)];
  return desde === hasta ? `segundo ${desde}` : `segundos ${desde} a ${hasta}`;
}

/** En qué arranca la lista. Vacío: nadie lo ha dicho. */
export const elegidoDe = (d: DatoContenido): string => d.codigo ?? (d.origen === "persona" ? NO_SE_SABE : "");

/** Lo que se manda: `undefined` si no se cambió ni se confirmó, y `null` si no se sabe. */
export function cambioDe(valor: string, antes: string, confirmado: boolean): string | null | undefined {
  if (!valor || (valor === antes && !confirmado)) return undefined;
  return valor === NO_SE_SABE ? null : valor;
}
