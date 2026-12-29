/**
 * Fotos de cada pantalla y estado del panel, a 1440 de ancho y con todo su alto.
 *
 *   node --experimental-strip-types rediseno/capturar.mts                 todas
 *   node --experimental-strip-types rediseno/capturar.mts A07 TA1         solo las que empiezan así
 *   ANCHOS=1 node --experimental-strip-types rediseno/capturar.mts A07    además a 1024 y 1920
 *   PUERTO=9346 …                                                        si otra captura corre a la vez
 *
 * Deja `despues/<nombre>.png`. Necesita `next dev` en el 3103 con datos de ejemplo, y
 * `rediseno/.estados.json` (`vitest run -c rediseno/estados.config.mts`) para cargando y error.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Navegador, espera } from "../herramientas/cdp.mts";
import { ESTADOS, type Estado } from "./estados.mts";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const solo = process.argv.slice(2);
const CARPETA = fileURLToPath(new URL("./despues/", import.meta.url));
const ANCHOS = process.env.ANCHOS ? ([[1024, Number(process.env.ALTO ?? 768)], [1920, 1080]] as const) : [];
const LISTO = `document.readyState === 'complete' && (document.querySelector('nav[data-medido="si"]') || !document.querySelector('nav[aria-label="Panel"]'))`;
const e = encodeURIComponent;
const FRAGMENTOS = new URL("./.estados.json", import.meta.url);
const fragmentos: Record<string, string> = existsSync(FRAGMENTOS) ? JSON.parse(readFileSync(FRAGMENTOS, "utf8")) : {};

function url(s: Estado): string {
  if (!s.persona) return `${BASE}${s.ruta}`;
  const cola = `como=${s.persona}&ir=${e(s.ruta)}`;
  return s.escenario ? `${BASE}/ensayo/escenario?nombre=${s.escenario}&${cola}` : `${BASE}/ensayo/entrar?${cola}`;
}

mkdirSync(CARPETA, { recursive: true });
const nav = await Navegador.abrir(Number(process.env.PUERTO ?? 9345));
const ROTA = `[...document.querySelectorAll('nextjs-portal')].some((n) => /Build Error|Failed to compile/.test(n.shadowRoot?.textContent ?? ''))`;
const fallas: string[] = [];
let sucio = false; // un escenario cambió los datos compartidos
try {
  await nav.preparar();
  await nav.ancho(1440);
  await nav.ir(`${BASE}/ensayo/reiniciar`);
  for (const s of ESTADOS.filter((x) => solo.length === 0 || solo.some((p) => x.nombre.startsWith(p)))) {
    try {
      if (sucio || s.fresco) {
        await nav.ir(`${BASE}/ensayo/reiniciar`);
        sucio = false;
      }
      if (s.escenario) sucio = true;
      await nav.ancho(1440, 900);
      await nav.evaluar(
        `document.cookie = 'clover_panel_menu=; Max-Age=0; path=/'; ${s.nombre === "AVISO-ancho" ? "localStorage.removeItem('clover_panel_aviso_ancho')" : "localStorage.setItem('clover_panel_aviso_ancho', 'visto')"}`,
      );
      if (s.nombre === "AVISO-ancho") await nav.ancho(1024, 768);
      if (s.aviso) await nav.evaluar(`document.cookie = 'clover_panel_aviso=' + encodeURIComponent(${JSON.stringify(s.aviso)}) + '; path=/'`);
      // El ingreso solo se ve sin sesión.
      if (!s.persona) await nav.enviar("Network.clearBrowserCookies");
      await nav.ir(url(s), LISTO);
      // Un error de compilación (alguien guardando otro archivo) no es la pantalla: se espera y se reintenta.
      for (let i = 0; await nav.evaluar<boolean>(ROTA); i++) {
        if (i === 3) throw new Error("la app no compila");
        await espera(6000);
        await nav.ir(url(s), LISTO);
      }
      if (s.inyectar) {
        // Cuando React termina de tomar la página; si no, borra lo inyectado.
        await espera(1800);
        const html = fragmentos[s.inyectar];
        if (!html) throw new Error(`falta el fragmento ${s.inyectar}`);
        await nav.evaluar(`document.querySelector('main#contenido').outerHTML = ${JSON.stringify(html)}`);
      }
      if (s.hacer) await nav.evaluar(s.hacer);
      // Sin el indicador de Next en desarrollo.
      await nav.evaluar(`document.querySelectorAll('nextjs-portal').forEach((n) => n.remove())`);
      for (const [ancho, alto] of ANCHOS) {
        await nav.ancho(ancho, alto);
        await espera(350);
        await nav.foto(`${CARPETA}${s.nombre}-${ancho}.png`);
      }
      // La ventana crece hasta lo que pida la zona con más desplazamiento.
      await nav.ancho(1440, 900);
      const falta = await nav.evaluar<number>(
        s.completa === false || (s.ruta.includes("accion=") && !s.ruta.includes("accion=comparar"))
          ? "0"
          : `Math.max(0, ...[...document.querySelectorAll('main, main *')].filter((x) => /auto|scroll/.test(getComputedStyle(x).overflowY)).map((x) => x.scrollHeight - x.clientHeight), document.documentElement.scrollHeight - innerHeight)`,
      );
      if (falta > 0) await nav.ancho(1440, Math.min(900 + falta, 4200));
      await espera(350);
      await nav.foto(`${CARPETA}${s.nombre}.png`);
      console.warn(`ok ${s.nombre}`);
    } catch (err) {
      fallas.push(`${s.nombre}: ${(err as Error).message}`);
      console.warn(`FALLA ${s.nombre}: ${(err as Error).message}`);
    }
  }
  await nav.ir(`${BASE}/ensayo/reiniciar`);
} finally {
  nav.cerrar();
}
console.warn(`${fallas.length} fallas`);
