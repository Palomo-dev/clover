// Genera los tokens de Clover desde las fuentes del diseño (nunca editar a mano lo generado):
//   diseno/marca/tokens/clover-tokens.json  (oficiales)
//   diseno/clover/clover.css                (añadidos del sistema: :root y .cl-negativo)
// Salidas: src/generado.ts y css/tokens.css. Uso: npm run generar -w @clover/tokens
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PAQUETE = join(AQUI, "..");
const RAIZ = join(PAQUETE, "..", "..");
const JSON_OFICIAL = join(RAIZ, "diseno", "marca", "tokens", "clover-tokens.json");
const CSS_SISTEMA = join(RAIZ, "diseno", "clover", "clover.css");

const oficial = JSON.parse(readFileSync(JSON_OFICIAL, "utf8"));
const css = readFileSync(CSS_SISTEMA, "utf8");

/** Extrae las propiedades personalizadas de un bloque `selector{...}`. */
function variablesDe(selector) {
  const inicio = css.indexOf(`${selector}{`);
  if (inicio < 0) throw new Error(`No encontré ${selector} en clover.css`);
  const fin = css.indexOf("\n}", inicio);
  const cuerpo = css.slice(inicio, fin).replace(/\/\*[\s\S]*?\*\//g, "");
  const vars = {};
  for (const m of cuerpo.matchAll(/(--cl-[a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

const raiz = variablesDe(":root");
const negativo = variablesDe(".cl-negativo");

// Comprobación: los oficiales de clover.css deben coincidir con el JSON oficial.
function aplanar(obj, prefijo, salida = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const nombre = `${prefijo}-${k}`;
    if (v && typeof v === "object") aplanar(v, nombre, salida);
    else salida[nombre] = String(v);
  }
  return salida;
}
const oficialesPlanos = {
  ...aplanar(oficial.color, "--cl-color"),
  ...aplanar(oficial.tipografia, "--cl-tipografia"),
  ...aplanar({ radio: oficial.forma.radio }, "--cl-forma"),
  ...aplanar(oficial.espacio, "--cl-espacio"),
  ...aplanar(oficial.movimiento.giro, "--cl-movimiento-giro"),
};
const diferencias = [];
for (const [k, v] of Object.entries(oficialesPlanos)) {
  if (k.endsWith("-family")) continue;
  if (raiz[k] !== undefined && raiz[k].toLowerCase() !== v.toLowerCase()) diferencias.push(`${k}: css=${raiz[k]} json=${v}`);
}
if (diferencias.length) {
  console.error("Los tokens de clover.css no coinciden con los oficiales:\n" + diferencias.join("\n"));
  process.exit(1);
}

const resolver = (valor, tabla) =>
  valor.replace(/var\((--cl-[a-z0-9-]+)\)/g, (_, n) => resolver(tabla[n] ?? raiz[n] ?? "", tabla));
const semanticos = (tabla) =>
  Object.fromEntries(
    Object.keys(negativo).map((k) => [k.replace("--cl-", ""), resolver(tabla[k] ?? raiz[k], tabla)]),
  );

const datos = {
  version: oficial.meta.version,
  variables: raiz,
  negativo,
  semanticoClaro: semanticos(raiz),
  semanticoNegativo: semanticos({ ...raiz, ...negativo }),
};

const cabecera = "// GENERADO por herramientas/generar.mjs desde diseno/marca/tokens/clover-tokens.json y diseno/clover/clover.css.\n// No editar a mano: corre `npm run generar -w @clover/tokens`.\n";
mkdirSync(join(PAQUETE, "src"), { recursive: true });
writeFileSync(
  join(PAQUETE, "src", "generado.ts"),
  `${cabecera}\nexport const generado = ${JSON.stringify(datos, null, 2)} as const;\n`,
);

const bloque = (sel, vars) => `${sel}{\n${Object.entries(vars).map(([k, v]) => `  ${k}:${v};`).join("\n")}\n}`;
mkdirSync(join(PAQUETE, "css"), { recursive: true });
writeFileSync(
  join(PAQUETE, "css", "tokens.css"),
  `/* GENERADO por @clover/tokens (herramientas/generar.mjs). No editar a mano. */\n` +
    `${bloque(":root", raiz)}\n\n/* Negro para entrar: contenedor en negativo */\n${bloque(".cl-negativo", negativo)}\n` +
    `.cl-negativo{background:var(--cl-fondo);color:var(--cl-texto)}\n`,
);

// Fuentes de marca (copia desde diseno/marca/fonts; se anotan en la entrega).
const FUENTES = join(RAIZ, "diseno", "marca", "fonts");
mkdirSync(join(PAQUETE, "fuentes"), { recursive: true });
for (const f of ["Geist-VariableFont_wght.ttf", "GeistMono-VariableFont_wght.ttf", "OFL_Geist.txt", "OFL_GeistMono.txt"]) {
  if (existsSync(join(FUENTES, f))) copyFileSync(join(FUENTES, f), join(PAQUETE, "fuentes", f));
}
writeFileSync(
  join(PAQUETE, "css", "fuentes.css"),
  `/* Geist y Geist Mono (OFL) de diseno/marca/fonts. Respaldo: system-ui. */\n` +
    `@font-face{font-family:"Geist";src:url("../fuentes/Geist-VariableFont_wght.ttf") format("truetype");font-weight:100 900;font-style:normal;font-display:swap}\n` +
    `@font-face{font-family:"Geist Mono";src:url("../fuentes/GeistMono-VariableFont_wght.ttf") format("truetype");font-weight:100 900;font-style:normal;font-display:swap}\n`,
);
console.warn(`Tokens generados: ${Object.keys(raiz).length} variables, ${Object.keys(negativo).length} semánticos en negativo.`);
