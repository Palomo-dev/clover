#!/usr/bin/env node
/**
 * Genera `src/datos/api/contrato.ts` a partir del contrato OpenAPI del backend
 * (`docs/api/openapi.json`). Node puro, sin dependencias.
 *
 * Uso (desde apps/panel):  npm run api:tipos
 *                          node herramientas/generar-tipos-api.mjs [ruta/al/openapi.json]
 *
 * Qué genera:
 * - un tipo TS por cada `components.schemas` (objetos, enums, nullables, arrays,
 *   `$ref`, `allOf`, `anyOf`/`oneOf`, `const`, `additionalProperties`);
 * - `Esquemas`: mapa nombre → tipo;
 * - `RUTAS_CONTRATO`: las rutas con su método, para que las pruebas comprueben que
 *   el cliente solo llama rutas del contrato.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raizApp = resolve(aqui, "..");
const entrada = resolve(process.argv[2] ?? resolve(raizApp, "../../docs/api/openapi.json"));
const salida = resolve(raizApp, "src/datos/api/contrato.ts");

const contrato = JSON.parse(readFileSync(entrada, "utf8"));
const esquemas = contrato.components?.schemas ?? {};

/** Nombre de tipo válido en TS: «app__modulos__rifas__esquemas__LoteriaSalida» → «App_LoteriaSalida»… se conserva tal cual, solo se limpian caracteres. */
function nombreTipo(nombre) {
  let n = nombre.replace(/[^A-Za-z0-9_]/g, "_");
  if (/^[0-9]/.test(n)) n = `_${n}`;
  return n;
}

function nombreDeRef(ref) {
  const partes = ref.split("/");
  return nombreTipo(partes[partes.length - 1]);
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const clave = (k) => (IDENT.test(k) ? k : JSON.stringify(k));

function comentario(texto, sangria) {
  if (!texto) return "";
  const lineas = String(texto).trim().replace(/\*\//g, "*\\/").split(/\r?\n/);
  if (lineas.length === 1) return `${sangria}/** ${lineas[0]} */\n`;
  return `${sangria}/**\n${lineas.map((l) => `${sangria} * ${l}`.trimEnd()).join("\n")}\n${sangria} */\n`;
}

function literal(v) {
  return JSON.stringify(v);
}

function union(partes) {
  const unicas = [...new Set(partes)];
  if (unicas.length === 0) return "never";
  return unicas.length === 1 ? unicas[0] : unicas.map((p) => (p.includes("=>") ? `(${p})` : p)).join(" | ");
}

/** Convierte un esquema a una expresión de tipo TS. */
function tipo(s, sangria = "") {
  if (s === true || s === undefined || s === null) return "unknown";
  if (s === false) return "never";
  if (s.$ref) return conNulo(nombreDeRef(s.$ref), s);
  if (s.const !== undefined) return literal(s.const);
  if (Array.isArray(s.enum)) return conNulo(union(s.enum.map(literal)), s);
  if (Array.isArray(s.allOf)) {
    const t = s.allOf.map((x) => tipo(x, sangria));
    return conNulo(t.length === 1 ? t[0] : t.map((x) => (x.includes("|") ? `(${x})` : x)).join(" & "), s);
  }
  const alternativas = s.anyOf ?? s.oneOf;
  if (Array.isArray(alternativas)) return conNulo(union(alternativas.map((x) => tipo(x, sangria))), s);
  const tipos = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  if (tipos.length > 1) return union(tipos.map((t) => tipo({ ...s, type: t }, sangria)));
  switch (tipos[0]) {
    case "string":
      return conNulo("string", s);
    case "integer":
    case "number":
      return conNulo("number", s);
    case "boolean":
      return conNulo("boolean", s);
    case "null":
      return "null";
    case "array": {
      const item = tipo(s.items, sangria);
      return conNulo(/[|&]/.test(item) ? `(${item})[]` : `${item}[]`, s);
    }
    case "object":
      return conNulo(objeto(s, sangria), s);
    default:
      if (s.properties || s.additionalProperties) return conNulo(objeto(s, sangria), s);
      return "unknown";
  }
}

function conNulo(t, s) {
  return s && s.nullable === true ? `${t} | null` : t;
}

function objeto(s, sangria) {
  const props = s.properties ?? {};
  const requeridos = new Set(s.required ?? []);
  const nombres = Object.keys(props);
  const adicional = s.additionalProperties;
  if (nombres.length === 0) {
    if (adicional && adicional !== true) return `Record<string, ${tipo(adicional, sangria)}>`;
    return "Record<string, unknown>";
  }
  const dentro = `${sangria}  `;
  let cuerpo = "{\n";
  for (const n of nombres) {
    const p = props[n];
    cuerpo += comentario(p?.description, dentro);
    cuerpo += `${dentro}${clave(n)}${requeridos.has(n) ? "" : "?"}: ${tipo(p, dentro)};\n`;
  }
  if (adicional && adicional !== true) cuerpo += `${dentro}[clave: string]: unknown;\n`;
  return `${cuerpo}${sangria}}`;
}

let texto = `/**
 * GENERADO, no editar. Sale de docs/api/openapi.json con herramientas/generar-tipos-api.mjs.
 * Para regenerar (desde apps/panel): npm run api:tipos
 *
 * Contrato: ${contrato.info?.title ?? "API"} ${contrato.info?.version ?? ""} · OpenAPI ${contrato.openapi ?? "?"}
 * Esquemas: ${Object.keys(esquemas).length} · Rutas: ${Object.keys(contrato.paths ?? {}).length}
 */

`;

const nombres = Object.keys(esquemas).sort((a, b) => a.localeCompare(b));
for (const n of nombres) {
  const s = esquemas[n];
  texto += comentario(s.description ?? (s.title && s.title !== n ? s.title : undefined), "");
  const t = tipo(s);
  if (t.startsWith("{")) texto += `export interface ${nombreTipo(n)} ${t}\n\n`;
  else texto += `export type ${nombreTipo(n)} = ${t};\n\n`;
}

texto += "/** Todos los esquemas del contrato, por nombre. */\nexport interface Esquemas {\n";
for (const n of nombres) texto += `  ${clave(n)}: ${nombreTipo(n)};\n`;
texto += "}\n\n";

const METODOS = ["get", "post", "put", "patch", "delete"];
const rutas = [];
for (const [ruta, ops] of Object.entries(contrato.paths ?? {})) {
  for (const m of METODOS) if (ops[m]) rutas.push(`${m.toUpperCase()} ${ruta}`);
}
rutas.sort();
texto += "/** Método y ruta de cada operación del contrato («GET /admin/rifas/{codigo}»). */\n";
texto += `export const RUTAS_CONTRATO: readonly string[] = [\n${rutas.map((r) => `  ${JSON.stringify(r)},`).join("\n")}\n];\n`;

mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, texto, "utf8");
process.stdout.write(
  `Listo: ${relative(raizApp, salida)} · ${nombres.length} esquemas · ${rutas.length} operaciones (desde ${relative(raizApp, entrada)})\n`,
);
