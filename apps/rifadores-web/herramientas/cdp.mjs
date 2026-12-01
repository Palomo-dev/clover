// Captura con Edge por CDP (sin iframe: dentro de un iframe la app no hidrata los datos).
// Uso: node cdp.mjs salida.png ancho alto url [esperaMs]. Lo llama captura.py.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [salida, w, h, url, espera = '2000'] = process.argv.slice(2);
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const perfil = mkdtempSync(join(tmpdir(), 'cdp-'));
const puerto = 9300 + Math.floor(Math.random() * 500);
const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let objetivos;
for (let i = 0; i < 50; i++) { try { objetivos = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json(); if (objetivos.length) break; } catch { /* Edge aún no abre el puerto */ } await dormir(200); }
const pagina = objetivos.find((t) => t.type === 'page');
const ws = new WebSocket(pagina.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
await cmd('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false });
await cmd('Page.enable');
await cmd('Page.navigate', { url });
await dormir(1500);
// Listo = hidratado por React, sin esqueletos ni «Cargando», estable durante 1,5 s.
const LISTO = `(() => {
  const raiz = document.querySelector('.r-raiz');
  const hidratado = !!raiz && Object.keys(raiz).some((k) => k.startsWith('__react'));
  const ocupado = document.querySelector('.r-cargando, .cl-esqueleto, [aria-busy="true"]');
  return document.readyState === 'complete' && hidratado && !ocupado;
})()`;
let seguidos = 0;
for (let i = 0; i < 180 && seguidos < 3; i++) {
  const r = await cmd('Runtime.evaluate', { expression: LISTO, returnByValue: true });
  seguidos = r.result?.result?.value ? seguidos + 1 : 0;
  await dormir(500);
}
await dormir(+espera);
const r = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync(salida, Buffer.from(r.result.data, 'base64'));
await Promise.race([cmd('Browser.close'), dormir(2000)]);
ws.close();
p.kill();
// Edge suelta los archivos del perfil unos segundos después de cerrarse: se reintenta el borrado.
for (let i = 0; i < 20; i++) {
  await dormir(500);
  try { rmSync(perfil, { recursive: true, force: true }); break; } catch { /* aún ocupado */ }
}
process.exit(0);
