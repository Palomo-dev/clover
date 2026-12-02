/* eslint-disable no-console -- herramienta de línea de comandos: su salida es el informe */
// Revisión de cabeceras y barras de acción en anchos intermedios (Edge sin interfaz por CDP).
// Uso: node herramientas/cabeceras.mjs [http://localhost:3102]
// En cada pantalla y ancho busca: desborde horizontal de la página, títulos o acciones de la cabecera
// cortados, elementos de la cabecera o de la barra de acciones que se salen de la ventana o quedan
// debajo de la franja de navegación. Sale con código 1 si encuentra algo.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:3102';
const RUTAS = [
  '/inicio', '/rifas', '/crear/premio', '/crear/numeros', '/crear/sorteo', '/crear/evidencias', '/crear/poliza', '/crear/resumen',
  '/rifas/RF-00142/revision', '/rifas/RF-00142', '/rifas/RF-00142/sorteo', '/rifas/RF-00142/sello', '/rifas/RF-00231/sorteo', '/rifas/RF-00142/entrega', '/rifas/RF-00142/liquidacion',
  '/historial', '/perfil', '/videos', '/videos/nuevo', '/mensajes', '/mensajes/CV-laura', '/mensajes/CV-canal', '/mensajes/grupos',
  '/preguntas', '/asistente', '/respuestas-automaticas', '/cuenta/banco',
];
const ANCHOS = [768, 820, 1024, 1280];
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const perfil = mkdtempSync(join(tmpdir(), 'cdp-cab-'));
const puerto = 9950 + Math.floor(Math.random() * 40);
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
let objetivos = [];
for (let i = 0; i < 60 && !objetivos.length; i++) {
  try {
    objetivos = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).filter((t) => t.type === 'page');
  } catch {
    /* aún no */
  }
  await dormir(250);
}
const ws = new WebSocket(objetivos[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluar = async (expr) => (await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const LISTO = `(() => { const r = document.querySelector('.r-raiz'); return document.readyState === 'complete' && !!r && Object.keys(r).some((k) => k.startsWith('__react')) && !document.querySelector('.r-cargando, .cl-esqueleto'); })()`;
const REVISAR = `(() => {
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const fallas = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) fallas.push('la página se desborda a lo ancho (' + document.documentElement.scrollWidth + ')');
  const riel = [...document.querySelectorAll('.r-nav-riel, .r-nav-completo')].find(vis);
  const borde = riel ? riel.getBoundingClientRect().right : 0;
  const zonas = [...document.querySelectorAll('.w-cabecera, .w-crear__barra')].filter(vis);
  for (const z of zonas) {
    const nombre = z.classList.contains('w-cabecera') ? 'cabecera' : 'barra de acciones';
    const t = z.querySelector('.w-cabecera__titulo');
    if (t && t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).textOverflow !== 'ellipsis') fallas.push(nombre + ': título cortado');
    for (const el of z.querySelectorAll('button, a, h1, .w-cabecera__migas')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 1) fallas.push(nombre + ': «' + (el.getAttribute('aria-label') || el.textContent.trim()).slice(0, 30) + '» se sale de la ventana');
      if (r.left < borde - 1) fallas.push(nombre + ': «' + (el.getAttribute('aria-label') || el.textContent.trim()).slice(0, 30) + '» queda debajo de la navegación');
      if (el.scrollWidth > el.clientWidth + 2 && el.tagName === 'BUTTON') fallas.push(nombre + ': botón «' + el.textContent.trim().slice(0, 30) + '» cortado');
    }
  }
  return [...new Set(fallas)];
})()`;
let total = 0;
await cmd('Page.enable');
for (const ancho of ANCHOS) {
  for (const ruta of RUTAS) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: ancho, height: 900, deviceScaleFactor: 1, mobile: false });
    await cmd('Page.navigate', { url: BASE + ruta });
    await dormir(900);
    let listo = false;
    for (let i = 0; i < 120 && !listo; i++) { listo = await evaluar(LISTO); if (!listo) await dormir(400); }
    await dormir(400);
    const f = listo ? await evaluar(REVISAR) : ['no terminó de cargar'];
    if (f?.length) { total += f.length; console.log(`FALLA ${ancho} ${ruta}: ${f.join(' | ')}`); }
  }
  console.log(`— ${ancho} revisado`);
}
ws.close();
edge.kill();
for (let i = 0; i < 20; i++) { await dormir(300); try { rmSync(perfil, { recursive: true, force: true }); break; } catch { /* ocupado */ } }
console.log(total ? `\n${total} problemas.` : `\nSin problemas en ${RUTAS.length * ANCHOS.length} combinaciones.`);
process.exit(total ? 1 : 0);
