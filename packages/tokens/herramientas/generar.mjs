// Genera css/tokens.css, css/fuentes.css y src/generado.ts desde herramientas/fuente-2026.mjs.
// Uso: npm run generar -w @clover/tokens
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as f from "./fuente-2026.mjs";

const PAQUETE = join(dirname(fileURLToPath(import.meta.url)), "..");
const reglas = (vars, sangria = "  ") => Object.entries(vars).map(([k, v]) => `${sangria}${k}:${v};`).join("\n");
const bloque = (sel, vars) => `${sel}{\n${reglas(vars)}\n}`;

/* Los alias se repiten en cada bloque: `var()` se resuelve donde se declara, no donde se usa. */
const aliasDe = (vars) =>
  Object.fromEntries(Object.entries(f.alias).filter(([, n]) => n in vars).map(([viejo, n]) => [viejo, `var(${n})`]));
const conAlias = (vars) => ({ ...vars, ...aliasDe(vars) });

const media = (consulta, sel, vars) => `@media ${consulta}{\n  ${sel}{\n${reglas(vars, "    ")}\n  }\n}`;

const css = [
  "/* GENERADO desde herramientas/fuente-2026.mjs (npm run generar -w @clover/tokens). No editar a mano. */",
  bloque(":root", f.variables),
  `/* Cifras tabulares en todo: precios, fechas y números alinean sin una fuente monoespaciada. */\n:root{font-variant-numeric:tabular-nums}`,
  `/* Nombres de 2025: obsoletos. La guía de migración está en docs-ui/SISTEMA-2026.md. */\n${bloque(":root", f.heredadas)}`,
  media("(min-width:1024px)", ":root", f.escritorio),
  "/* Un teléfono dibujado dentro de una página ancha conserva la escala móvil. */",
  media("(min-width:1024px)", ".cl-mesa-movil", conAlias(Object.fromEntries(Object.keys(f.escritorio).map((k) => [k, f.variables[k]])))),
  "/* Bloques de color: los mismos papeles sobre negro, Pino, Trébol o Menta. */",
  ...Object.entries(f.bloques).map(([n, v]) => bloque(n === "negativo" ? ".cl-negativo,.cl-bloque--negro" : `.cl-bloque--${n}`, conAlias(v))),
  ".cl-negativo,.cl-bloque--negro,.cl-bloque--pino,.cl-bloque--trebol,.cl-bloque--menta{background-color:var(--cl-lienzo);color:var(--cl-texto)}",
  "/* Tema por app, en el contenedor raíz: <body class=\"cl-app\" data-cl-tema=\"panel\">. */",
  ...Object.entries(f.temasApp).map(([n, v]) => bloque(`[data-cl-tema="${n}"]`, conAlias(v))),
  "/* Preferencias de la persona. data-cl-transparencia=\"reducida\" y data-cl-movimiento=\"reducido\" las fuerzan (ajuste propio y galería). */",
  media("(prefers-reduced-transparency:reduce)", ":root", f.vidrioSolido),
  media("(prefers-contrast:more)", ":root", { ...f.vidrioSolido, ...conAlias(f.masContraste) }),
  media("(prefers-reduced-motion:reduce)", ":root", { ...f.menosMovimiento, ...aliasDe(f.menosMovimiento) }),
  bloque('[data-cl-transparencia="reducida"]', f.vidrioSolido),
  bloque('[data-cl-movimiento="reducido"]', { ...f.menosMovimiento, ...aliasDe(f.menosMovimiento) }),
].join("\n\n");
if (css.includes("undefined")) throw new Error("Hay un token sin valor");
writeFileSync(join(PAQUETE, "css", "tokens.css"), `${css}\n`);

writeFileSync(
  join(PAQUETE, "css", "fuentes.css"),
  `/* Plus Jakarta Sans e Inter (OFL 1.1, de Google Fonts), recortadas a latín con todas sus funciones, incluida tnum.
   Licencias en ../fuentes. Se vuelven a generar con herramientas/fuentes.py. */
@font-face{font-family:"Plus Jakarta Sans";src:url("../fuentes/web/PlusJakartaSans-wght.woff2") format("woff2");font-weight:400 800;font-style:normal;font-display:swap}
@font-face{font-family:"Inter";src:url("../fuentes/web/Inter-wght.woff2") format("woff2");font-weight:400 700;font-style:normal;font-display:swap}
`,
);

const todas = { ...f.variables, ...f.heredadas };
const resolver = (valor, tabla) => valor.replace(/var\((--cl-[a-z0-9-]+)\)/g, (_, n) => resolver(tabla[n], tabla));
const resolverTodo = (tabla) => Object.fromEntries(Object.entries(tabla).map(([k, v]) => [k, resolver(v, tabla)]));
const claves = [...Object.keys(f.papeles), ...Object.entries(f.alias).filter(([, n]) => n in f.papeles).map(([v]) => v)];
const tema = (extra) => {
  const r = resolverTodo({ ...todas, ...extra });
  return Object.fromEntries(claves.map((k) => [k.replace("--cl-", ""), r[k]]));
};
const datos = {
  version: "2026.1",
  variables: resolverTodo(todas),
  temas: { claro: tema({}), ...Object.fromEntries(Object.entries(f.bloques).map(([n, v]) => [n, tema(v)])) },
  escala: f.escala,
  radios: f.radios,
  luces: f.luces,
  temasApp: f.temasApp,
  estadosNumero: f.estadosNumero,
  obsoletas: f.obsoletas,
  alias: f.alias,
  pares: f.pares,
  paresVidrio: f.paresVidrio,
};
writeFileSync(
  join(PAQUETE, "src", "generado.ts"),
  `// GENERADO desde herramientas/fuente-2026.mjs. No editar a mano: npm run generar -w @clover/tokens\n\nexport const generado = ${JSON.stringify(datos, null, 2)} as const;\n`,
);
console.warn(`Tokens 2026: ${Object.keys(f.variables).length} variables, ${f.obsoletas.length} nombres obsoletos con alias, ${Object.keys(f.bloques).length} bloques.`);
