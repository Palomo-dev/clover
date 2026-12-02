/**
 * Capturas de TA1 y TA2 (transparencia del sorteo, grupo 1) con datos de ejemplo (`next dev` en el 3103).
 *   node --experimental-strip-types plan/fotos-transparencia.mts
 * Escribe en plan/vista-g1/. Antes de cada una devuelve los datos a la semilla, y al final también.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Navegador, espera } from "../herramientas/cdp.mts";

const BASE = "http://localhost:3103";
const CARPETA = fileURLToPath(new URL("./vista-g1/", import.meta.url));
const LISTO = `document.readyState === 'complete' && document.querySelector('nav[data-medido="si"]')`;
const e = encodeURIComponent;

const FOTOS: { archivo: string; persona: string; ruta: string; escenario?: string }[] = [
  { archivo: "TA1a", persona: "agomez", ruta: "/sorteos?id=RF-00231" },
  { archivo: "TA1b", persona: "vortiz", ruta: "/sorteos?id=RF-00231", escenario: "ta1-armado" },
  { archivo: "TA1c", persona: "agomez", ruta: "/sorteos?id=RF-00233" },
  { archivo: "TA1d", persona: "vortiz", ruta: "/sorteos?id=RF-00232" },
  { archivo: "TA1e", persona: "agomez", ruta: "/sorteos?id=RF-00234" },
  { archivo: "TA2a", persona: "jtorres", ruta: "/sorteos/transmision?id=RF-00233" },
  { archivo: "TA2b", persona: "jtorres", ruta: "/sorteos/transmision?id=RF-00232" },
  { archivo: "TA2c", persona: "jtorres", ruta: "/sorteos/transmision?id=RF-00231" },
];

const solo = process.argv.slice(2);
mkdirSync(CARPETA, { recursive: true });
const nav = await Navegador.abrir(9341);
try {
  await nav.preparar();
  await nav.ancho(1440, 900);
  for (const f of FOTOS.filter((x) => solo.length === 0 || solo.includes(x.archivo))) {
    await nav.ir(`${BASE}/ensayo/reiniciar`);
    const url = f.escenario
      ? `${BASE}/ensayo/escenario?nombre=${f.escenario}&como=${f.persona}&ir=${e(f.ruta)}`
      : `${BASE}/ensayo/entrar?como=${f.persona}&ir=${e(f.ruta)}`;
    await nav.evaluar("document.cookie = 'clover_panel_menu=abierto; path=/'");
    await nav.ir(url, LISTO);
    await espera(600);
    await nav.foto(`${CARPETA}${f.archivo}.png`);
    console.warn(`captura ${f.archivo}`);
  }
  await nav.ir(`${BASE}/ensayo/reiniciar`);
} finally {
  nav.cerrar();
}
