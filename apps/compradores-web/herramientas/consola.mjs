// Abre rutas de la app en Chrome sin ventana y reporta errores de consola y excepciones
// (hidratación, errores de React, recursos que fallan). Sirve para recorrer toda la app.
//
// Uso: node herramientas/consola.mjs [--ancho=1440] /ruta1 /ruta2 ...
//      node herramientas/consola.mjs --todas        (las rutas de PLAN.md con ids de ejemplo)
//      node herramientas/consola.mjs --todas-api --token=<token> [--boletos=<id1>,<id2>]   (las mismas con ids reales de la API de ensayo;
//      (--fotos=<carpeta> guarda una captura por ruta) el token es el de una sesión de compradores, p. ej. la de Laura, y se pone en el navegador antes de recorrer)
// Desde Git Bash: MSYS_NO_PATHCONV=1 node herramientas/consola.mjs /rifas
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const TODAS = [
  '/descubrir', '/intereses', '/perfil/intereses', '/rifas', '/rifas/moto-yamaha-mt03', '/rifas/moto-yamaha-mt03/garantias',
  '/rifas/moto-yamaha-mt03/numeros', '/rifas/carro-electrico-compacto/numeros', '/rifas/moto-yamaha-mt03/preguntas', '/ingresar',
  '/compra/b-0427/boleto', '/compra/nueva/fallido?motivo=vencida', '/boletos', '/boletos/b-0427', '/boletos/b-0058/resultado',
  '/boletos/b-0012/resultado', '/boletos/b-0058/premio', '/boletos/b-0058/premio/identidad', '/boletos/b-0058/premio/entrega',
  '/verificar', '/verificar?codigo=CLV-0427-7KQ2', '/perfil/cuenta', '/perfil/cuenta/reclamo', '/rifadores/motos-del-valle',
  '/perfil', '/perfil/privacidad', '/compradores/andres.m', '/mensajes', '/mensajes/asistente', '/mensajes/nuevo-grupo',
];

// Con NEXT_PUBLIC_CLOVER_DATOS=api: ids de la base de ensayo (boletos sembrados de Laura, la moto RF-00142,
// la rifa de 100.000 RF-00200 creada en la prueba en vivo del 01/12/2026). Lo delegado al respaldo
// (premio C12–C14, lo social, Descubrir) se recorre igual: debe degradar sin errores.
export const TODAS_API = [
  '/descubrir', '/intereses', '/perfil/intereses', '/rifas', '/rifas/RF-00142', '/rifas/RF-00142/garantias',
  '/rifas/RF-00142/numeros', '/rifas/RF-00200', '/rifas/RF-00200/numeros', '/rifas/RF-00142/preguntas', '/ingresar',
  '/compra/nueva/fallido?motivo=vencida&rifa=RF-00142&numeros=0700', '/boletos', '/boletos/85862fc7-cf43-4466-985b-0e03a8acf0d7',
  '/boletos/9dbcbf54-8e37-496a-8b5e-8a5c0bbd62be', '/boletos/85862fc7-cf43-4466-985b-0e03a8acf0d7/premio',
  '/boletos/85862fc7-cf43-4466-985b-0e03a8acf0d7/premio/identidad', '/boletos/85862fc7-cf43-4466-985b-0e03a8acf0d7/premio/entrega',
  '/verificar', '/verificar?codigo=ENSAYO-CLV-0427-7KQ2', '/verificar?codigo=CLV-0427-7KQ2', '/perfil/cuenta', '/perfil/cuenta/reclamo',
  '/rifadores/US-200005', '/rifadores/US-200014', '/perfil', '/perfil/privacidad', '/compradores/andres.m',
  '/mensajes', '/mensajes/asistente', '/mensajes/nuevo-grupo',
];

const argv = process.argv.slice(2);
const ancho = Number(argv.find((a) => a.startsWith('--ancho='))?.split('=')[1] ?? 1440);
// --fotos=<carpeta>: guarda una captura de cada ruta (para revisar cómo degrada lo que no está en la API).
const fotos = argv.find((a) => a.startsWith('--fotos='))?.slice('--fotos='.length);
const token = argv.find((a) => a.startsWith('--token='))?.slice('--token='.length);
// --boletos=<id1>,<id2>: con la sesión de una cuenta propia, sus boletos en lugar de los dos de Laura.
const boletos = argv.find((a) => a.startsWith('--boletos='))?.slice('--boletos='.length).split(',').filter(Boolean) ?? [];
const LAURA = ['85862fc7-cf43-4466-985b-0e03a8acf0d7', '9dbcbf54-8e37-496a-8b5e-8a5c0bbd62be'];
const conBoletos = (r) => LAURA.reduce((x, id, i) => (boletos[i] ?? boletos[0] ? x.replaceAll(id, boletos[i] ?? boletos[0]) : x), r);
const rutas = argv.includes('--todas') ? TODAS : argv.includes('--todas-api') ? TODAS_API.map(conBoletos) : argv.filter((a) => !a.startsWith('--'));

const perfil = mkdtempSync(join(tmpdir(), 'cw-consola-'));
const puerto = 9800 + Math.floor(Math.random() * 150);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function socket() {
  for (let i = 0; i < 50; i++) {
    try {
      const t = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((x) => x.type === 'page');
      if (t) return t.webSocketDebuggerUrl;
    } catch { /* arrancando */ }
    await espera(200);
  }
  throw new Error('Chrome no respondió');
}

let fallos = 0;
try {
  const ws = new WebSocket(await socket());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pendientes = new Map();
  let errores = [];
  let cargada = false;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); return; }
    if (m.method === 'Page.loadEventFired') cargada = true;
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errores.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0].slice(0, 300));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`.slice(0, 300));
  });
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pendientes.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: ancho < 768 ? 844 : 900, deviceScaleFactor: 1, mobile: ancho < 768 });
  if (token) {
    // Sesión de la API: el proveedor de datos lee el token de localStorage.
    await cdp('Page.navigate', { url: 'http://localhost:3101/ingresar' });
    for (let i = 0; i < 100 && !cargada; i++) await espera(100);
    await cdp('Runtime.evaluate', { expression: `localStorage.setItem('clover-compradores-token', ${JSON.stringify(token)}); localStorage.setItem('clover-compradores-sesion', 'si');` });
  }
  for (const ruta of rutas) {
    errores = []; cargada = false;
    await cdp('Page.navigate', { url: `http://localhost:3101${ruta}` });
    for (let i = 0; i < 300 && !cargada; i++) await espera(100);
    await espera(2500);
    const r = await cdp('Runtime.evaluate', { expression: 'document.title + " | " + (document.querySelector("h1")?.innerText ?? "(sin h1)")', returnByValue: true });
    const ok = errores.length === 0;
    if (!ok) fallos++;
    console.log(`${ok ? 'OK ' : 'ERR'} ${ruta}  · ${r.result?.result?.value ?? ''}`);
    for (const e of [...new Set(errores)]) console.log(`      ${e}`);
    if (fotos) {
      const f = await cdp('Page.captureScreenshot', { format: 'png' });
      const nombre = ruta.replace(/^\//, '').replace(/[^a-zA-Z0-9.-]+/g, '_').slice(0, 80) || 'inicio';
      writeFileSync(join(fotos, `${nombre}-${ancho}.png`), Buffer.from(f.result.data, 'base64'));
    }
  }
  ws.close();
} finally {
  chrome.kill();
  // Espera a que Chrome suelte sus archivos antes de borrar el perfil (si no, quedan en %TEMP%).
  await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
  await espera(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* */ }
}
console.log(`\n${rutas.length - fallos} de ${rutas.length} rutas sin errores de consola`);
process.exitCode = fallos ? 1 : 0;
