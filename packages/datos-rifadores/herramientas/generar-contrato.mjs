// Genera src/api/contrato.ts con los tipos de docs/api/openapi.json (sin dependencias).
// Uso: npm run contrato -w @clover/datos-rifadores
// Cada esquema de `components.schemas` se vuelve un tipo de TypeScript con el mismo nombre;
// los nombres largos de FastAPI (`app__modulos__rifas__esquemas__LoteriaSalida`) quedan
// como `LoteriaSalida_rifas`. También exporta `RUTAS`: método y ruta de cada operación.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const ORIGEN = resolve(aqui, "../../../docs/api/openapi.json");
const DESTINO = resolve(aqui, "../src/api/contrato.ts");

const spec = JSON.parse(readFileSync(ORIGEN, "utf8"));
const esquemas = spec.components?.schemas ?? {};

function nombre(n) {
  n = n.replace(/-/g, "_"); // FastAPI separa `X-Input` y `X-Output`; el guion no sirve en un nombre de tipo
  if (!n.includes("__")) return n;
  const partes = n.split("__");
  return `${partes[partes.length - 1]}_${partes[2] ?? partes[0]}`;
}

function tipo(s) {
  if (!s || typeof s !== "object") return "unknown";
  if (s.$ref) return nombre(s.$ref.split("/").pop());
  if (s.anyOf || s.oneOf) return [...new Set((s.anyOf ?? s.oneOf).map(tipo))].join(" | ");
  if (s.allOf) return s.allOf.map(tipo).join(" & ");
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ");
  if (s.const !== undefined) return JSON.stringify(s.const);
  switch (s.type) {
    case "string":
      return "string";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array":
      return `${envolver(tipo(s.items))}[]`;
    case "object":
      if (s.properties) return objeto(s, "  ");
      if (s.additionalProperties && s.additionalProperties !== true) return `Record<string, ${tipo(s.additionalProperties)}>`;
      return "Record<string, unknown>";
    default:
      return "unknown";
  }
}

function envolver(t) {
  return /[|&]/.test(t) ? `(${t})` : t;
}

function objeto(s, sangria) {
  const req = new Set(s.required ?? []);
  const filas = Object.entries(s.properties ?? {}).map(([k, v]) => {
    const doc = v.description ? `${sangria}/** ${v.description.replace(/\*\//g, "*\\/")} */\n` : "";
    const clave = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
    return `${doc}${sangria}${clave}${req.has(k) ? "" : "?"}: ${tipo(v)};`;
  });
  return `{\n${filas.join("\n")}\n${sangria.slice(2)}}`;
}

const salida = [
  "// GENERADO desde docs/api/openapi.json por herramientas/generar-contrato.mjs. No editar a mano.",
  `// ${spec.info?.title ?? "API"} ${spec.info?.version ?? ""} · ${Object.keys(spec.paths ?? {}).length} rutas · ${Object.keys(esquemas).length} esquemas`,
  "",
];

for (const [n, s] of Object.entries(esquemas).sort(([a], [b]) => nombre(a).localeCompare(nombre(b)))) {
  const doc = s.description ? `/** ${s.description.replace(/\*\//g, "*\\/").split("\n").join("\n * ")} */\n` : "";
  if (s.type === "object" || s.properties) salida.push(`${doc}export interface ${nombre(n)} ${objeto(s, "  ")}\n`);
  else salida.push(`${doc}export type ${nombre(n)} = ${tipo(s)};\n`);
}

const rutas = [];
for (const [ruta, metodos] of Object.entries(spec.paths ?? {})) {
  for (const [metodo, op] of Object.entries(metodos)) {
    if (!["get", "post", "put", "patch", "delete"].includes(metodo)) continue;
    const resp = Object.entries(op.responses ?? {}).find(([c]) => c.startsWith("2"))?.[1];
    const esquema = resp?.content ? Object.values(resp.content)[0]?.schema : undefined;
    rutas.push(`  ${JSON.stringify(`${metodo.toUpperCase()} ${ruta}`)}: ${JSON.stringify(esquema ? tipo(esquema) : "void")},`);
  }
}
salida.push("/** Cada operación del contrato y el tipo de su respuesta (como texto, para revisar la cobertura). */");
salida.push(`export const RUTAS = {\n${rutas.join("\n")}\n} as const;\n`);
salida.push("export type Ruta = keyof typeof RUTAS;\n");

writeFileSync(DESTINO, salida.join("\n"), "utf8");
console.log(`contrato.ts: ${Object.keys(esquemas).length} esquemas, ${rutas.length} operaciones`);
