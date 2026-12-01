// Corre scripts solo en los paquetes del sistema de diseño (no en las apps,
// que pueden estar a medio hacer). Uso: node herramientas-sistema/por-paquete.mjs tipos lint test
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const PAQUETES = [
  "packages/config",
  "packages/tokens",
  "packages/ui-web",
  "packages/ui-movil",
  "apps/galeria/web",
  "apps/galeria/movil",
];

const scripts = process.argv.slice(2);
if (scripts.length === 0) {
  console.error("Indica al menos un script: tipos, lint o test.");
  process.exit(2);
}

let fallos = 0;
for (const dir of PAQUETES) {
  const pj = join(RAIZ, dir, "package.json");
  if (!existsSync(pj)) continue;
  const paquete = JSON.parse(readFileSync(pj, "utf8"));
  for (const script of scripts) {
    if (!paquete.scripts?.[script]) continue;
    console.log(`\n▶ ${paquete.name} · ${script}`);
    const r = spawnSync("npm", ["run", script, "-w", paquete.name], {
      cwd: RAIZ,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (r.status !== 0) {
      fallos += 1;
      console.error(`✖ ${paquete.name} · ${script} falló (código ${r.status})`);
    }
  }
}
console.log(fallos === 0 ? "\n✔ Todo pasó." : `\n✖ ${fallos} tarea(s) fallaron.`);
process.exit(fallos === 0 ? 0 : 1);
