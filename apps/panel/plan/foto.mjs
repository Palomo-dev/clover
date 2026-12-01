// Capturas de la app a 1440 × 900 con sesión, para comparar con diseno/panel/vista/*.png.
// Uso (con `next dev` corriendo en el puerto 3103):
//   node plan/foto.mjs <salida.png> <ruta> [persona]
//   node plan/foto.mjs vista/A03.png "/perfiles?id=US-100745" agomez
// Escribe la captura en apps/panel/plan/<salida>. Persona por omisión: agomez.
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const [salida, rutaCruda, persona = "agomez"] = process.argv.slice(2);
// Git Bash convierte "/videos" en "C:/Program Files/Git/videos"; se deshace aquí.
const ruta = rutaCruda?.replace(/^[A-Za-z]:[\\/]Program Files[\\/]Git/, "").replace(/\\/g, "/");
if (!salida || !rutaCruda) {
  console.error("Uso: node plan/foto.mjs <salida.png> <ruta> [persona]");
  process.exit(1);
}
const archivo = resolve(aqui, salida);
mkdirSync(dirname(archivo), { recursive: true });
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
// En Git Bash, corre con MSYS_NO_PATHCONV=1 delante para que "/ingreso" no se vuelva una ruta de Windows.
const url = ruta.startsWith("/ingreso") || ruta.startsWith("/ensayo/")
  ? `http://localhost:3103${ruta}`
  : `http://localhost:3103/ensayo/entrar?como=${encodeURIComponent(persona)}&ir=${encodeURIComponent(ruta)}`;
const r = spawnSync(chrome, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
  "--window-size=1440,900", "--virtual-time-budget=15000", `--screenshot=${archivo}`, url,
], { encoding: "utf8", timeout: 300000 });
if (r.status !== 0 || r.error) {
  console.error(r.error ? `Chrome no terminó: ${r.error.message} (¿el servidor tarda?)` : r.stderr);
  process.exit(r.status ?? 1);
}
process.stdout.write(`captura: ${archivo}
`);
// Estados que solo se alcanzan actuando: usa la ruta del escenario como <ruta>, por ejemplo
//   node plan/foto.mjs vista/A06-1.png "/ensayo/escenario?nombre=a6-no-coinciden&como=agomez&ir=%2Fsorteos%3Fid%3DRF-00139"
// (foto.mjs la pasa tal cual si empieza por /ensayo/).
