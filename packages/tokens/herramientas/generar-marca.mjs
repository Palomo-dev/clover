// Genera los datos de íconos y logos de Clover, compartidos por web y React Native.
//   diseno/clover/iconos.svg  -> src/iconos.generado.ts  (88 íconos como árbol de nodos)
//   diseno/marca/logo/*.svg   -> src/logos.generado.ts   (SVG original, tal cual) y logos/*.svg
// Los logos no se redibujan: se guarda el archivo original byte a byte.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PAQUETE = join(AQUI, "..");
const RAIZ = join(PAQUETE, "..", "..");
const SPRITE = join(RAIZ, "diseno", "clover", "iconos.svg");
const LOGOS = join(RAIZ, "diseno", "marca", "logo");
const CABECERA =
  "// GENERADO por herramientas/generar-marca.mjs. No editar a mano: corre `npm run generar -w @clover/tokens`.\n";

/* ---------- Íconos ---------- */

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const atributos = (texto) => {
  const salida = {};
  for (const m of texto.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) salida[camel(m[1])] = m[2];
  return salida;
};

/** Analizador mínimo para el sprite (solo <g>, <path> y <circle>, sin texto). */
function nodos(xml) {
  const raiz = { hijos: [] };
  const pila = [raiz];
  for (const m of xml.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>/g)) {
    const [, cierre, tipo, resto, autocierre] = m;
    const tope = pila[pila.length - 1];
    if (cierre) {
      pila.pop();
      continue;
    }
    const nodo = { tipo, atributos: atributos(resto) };
    if (!["g", "path", "circle"].includes(tipo)) throw new Error(`Elemento no previsto en el sprite: ${tipo}`);
    tope.hijos.push(nodo);
    if (!autocierre) {
      nodo.hijos = [];
      pila.push(nodo);
    }
  }
  return raiz.hijos;
}

const sprite = readFileSync(SPRITE, "utf8");
const iconos = {};
for (const m of sprite.matchAll(/<symbol id="cl-i-([a-z0-9-]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)) {
  iconos[m[1]] = { viewBox: m[2], nodos: nodos(m[3]) };
}
const nombres = Object.keys(iconos);
if (nombres.length !== 88) throw new Error(`Esperaba 88 íconos y encontré ${nombres.length}`);
const OFICIALES = ["boleto", "balota", "sorteo", "premio", "fecha", "ganador", "verificado", "compartir"];

writeFileSync(
  join(PAQUETE, "src", "iconos.generado.ts"),
  `${CABECERA}
export interface NodoIcono {
  tipo: "g" | "path" | "circle";
  atributos: Readonly<Record<string, string>>;
  hijos?: readonly NodoIcono[];
}
export interface DatosIcono {
  viewBox: string;
  nodos: readonly NodoIcono[];
}

/** Los 88 íconos de Clover (8 oficiales del manual + 80 del sistema). Color: currentColor. */
export const nombresIcono = ${JSON.stringify(nombres)} as const;
export type NombreIcono = (typeof nombresIcono)[number];

/** Los ocho del manual: contornos rellenos, tal cual. */
export const iconosOficiales = ${JSON.stringify(OFICIALES)} as const satisfies readonly NombreIcono[];

export const iconos: Readonly<Record<NombreIcono, DatosIcono>> = ${JSON.stringify(iconos)};
`,
);

/* ---------- Logos ---------- */

mkdirSync(join(PAQUETE, "logos"), { recursive: true });
const logos = {};
for (const archivo of readdirSync(LOGOS).filter((f) => f.endsWith(".svg")).sort()) {
  const svg = readFileSync(join(LOGOS, archivo), "utf8");
  copyFileSync(join(LOGOS, archivo), join(PAQUETE, "logos", archivo));
  const caja = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1 1";
  const [, , ancho, alto] = caja.split(/\s+/).map(Number);
  const nombre = archivo.replace(/^clover_/, "").replace(/\.svg$/, "");
  logos[nombre] = { archivo, viewBox: caja, proporcion: Math.round((ancho / alto) * 10000) / 10000, svg };
}

writeFileSync(
  join(PAQUETE, "src", "logos.generado.ts"),
  `${CABECERA}
export interface DatosLogo {
  /** Archivo original en diseno/marca/logo (copiado a @clover/tokens/logos). */
  archivo: string;
  viewBox: string;
  /** ancho / alto */
  proporcion: number;
  /** SVG original, sin modificar. */
  svg: string;
}

export const logos = ${JSON.stringify(logos, null, 1)} as const satisfies Record<string, DatosLogo>;
export type NombreLogo = keyof typeof logos;
`,
);

console.warn(`Marca generada: ${nombres.length} íconos y ${Object.keys(logos).length} logos.`);
