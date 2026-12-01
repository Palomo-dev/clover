// Captura una ruta de la app a 390 px (u otro ancho) emulando el dispositivo por DevTools.
// Chrome sin ventana no baja de ~500 px con --window-size; aquí se fija el ancho con
// Emulation.setDeviceMetricsOverride, así las reglas de celular (< 768) se aplican de verdad.
//
// Uso: node herramientas/foto-celular.mjs /rifas/moto-yamaha-mt03 [ancho=390] [alto=844] [salida.png] [--completa]
//   --completa  captura la página entera (no solo el primer pliegue)
// Guarda en .capturas/<ruta>-<ancho>.png
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const completa = process.argv.includes('--completa');
const ruta = args[0] ?? '/';
const ancho = Number(args[1] ?? 390);
const alto = Number(args[2] ?? 844);
const nombre = (ruta.replace(/^\//, '').replace(/[/?=&]/g, '-') || 'inicio') + `-${ancho}${completa ? '-completa' : ''}.png`;
mkdirSync(join(RAIZ, '.capturas'), { recursive: true });
const salida = args[3] ?? join(RAIZ, '.capturas', nombre);

const perfil = mkdtempSync(join(tmpdir(), 'cw-cdp-'));
const puerto = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function objetivo() {
  for (let i = 0; i < 50; i++) {
    try {
      const lista = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
      const pagina = lista.find((t) => t.type === 'page');
      if (pagina) return pagina.webSocketDebuggerUrl;
    } catch { /* aún arrancando */ }
    await espera(200);
  }
  throw new Error('Chrome no respondió');
}

try {
  const ws = new WebSocket(await objetivo());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pendientes = new Map();
  const eventos = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); }
    else if (m.method) eventos.push(m.method);
  });
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pendientes.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });

  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 768 });
  if (ancho < 768) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp('Page.navigate', { url: `http://localhost:3101${ruta}` });
  for (let i = 0; i < 100 && !eventos.includes('Page.loadEventFired'); i++) await espera(100);
  await espera(2500); // datos de ejemplo con latencia y fuentes
  let clip;
  if (completa) {
    const r = await cdp('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true });
    const total = Math.min(r.result.result.value, 8000);
    await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: total, deviceScaleFactor: 1, mobile: ancho < 768 });
    await espera(800);
    clip = { x: 0, y: 0, width: ancho, height: total, scale: 1 };
  }
  const foto = await cdp('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
  writeFileSync(salida, Buffer.from(foto.result.data, 'base64'));
  const ancho2 = await cdp('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth', returnByValue: true });
  let desborde = ancho2.result.result.value > ancho ? `  ¡DESBORDE horizontal: ${ancho2.result.result.value} px!` : '';
  if (desborde) {
    // Los elementos más internos que se salen del ancho, para saber a quién corregir.
    const culpables = await cdp('Runtime.evaluate', {
      returnByValue: true,
      expression: `[...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > ${ancho} + 1 && r.width > 0 && ![...e.children].some(h => h.getBoundingClientRect().right > ${ancho} + 1); }).slice(0, 4).map(e => e.tagName.toLowerCase() + '.' + [...e.classList].join('.') + ' (' + Math.round(e.getBoundingClientRect().right) + ')').join(' · ')`,
    });
    desborde += `
    se salen: ${culpables.result.result.value}`;
  }
  console.log(`${salida}  ${ancho}x${clip ? clip.height : alto}${desborde}`);
  ws.close();
} finally {
  chrome.kill();
  // Espera a que Chrome suelte sus archivos antes de borrar el perfil (si no, quedan en %TEMP%).
  await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
  await espera(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* Chrome aún suelta archivos */ }
}
