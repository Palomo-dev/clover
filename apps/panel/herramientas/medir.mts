/**
 * Mide cuánto ocupa el contenido principal en varios anchos (para diagnosticar bandas
 * vacías). Uso: node --experimental-strip-types herramientas/medir.mts
 * (con `next dev` en el 3103 y datos de ejemplo).
 */
import { Navegador } from "./cdp.mts";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
export const MEDIR_CONTENIDO = `(() => {
  const main = document.querySelector('main#contenido');
  const m = main.getBoundingClientRect();
  let izq = Infinity, der = -Infinity;
  for (const el of main.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.closest('dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    // Recortado por un contenedor que desplaza: cuenta solo la parte visible en el main.
    izq = Math.min(izq, Math.max(r.left, m.left));
    der = Math.max(der, Math.min(r.right, m.right));
  }
  return { main: { left: m.left, right: m.right, width: m.width }, margenIzq: izq - m.left, bandaDer: m.right - der };
})()`;

const nav = await Navegador.abrir(9334);
try {
  await nav.preparar();
  await nav.ancho(1440);
  await nav.ir(`${BASE}/ensayo/entrar?como=agomez&ir=%2Ftablero`, "document.readyState === 'complete'");
  for (const menu of ["abierto", "contraido"]) {
    for (const ancho of [1280, 1440, 1600, 1920]) {
      await nav.evaluar(`document.cookie = 'clover_panel_menu=${menu}; path=/'`);
      await nav.ancho(ancho);
      for (const ruta of ["/tablero", "/rifas?id=RF-00170", "/bitacora"]) {
        await nav.ir(`${BASE}${ruta}`, `document.querySelector('nav[data-medido="si"]')`);
        const r = await nav.evaluar<{ margenIzq: number; bandaDer: number; main: { width: number } }>(MEDIR_CONTENIDO);
        console.warn(`${menu.padEnd(9)} ${ancho} ${ruta.padEnd(22)} main=${Math.round(r.main.width)} izq=${Math.round(r.margenIzq)} banda=${Math.round(r.bandaDer)}`);
      }
    }
  }
} finally {
  nav.cerrar();
}
