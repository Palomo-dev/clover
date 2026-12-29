// Prueba automática de pantallas anchas (regla del 01/12/2026): el contenido crece con la pantalla hasta
// 1600 px y por encima se centra; nunca pegado a un lado con una banda en blanco al otro.
//
// Mide el contenido principal (`main#contenido`) de Descubrir, Rifas, la ficha, Boletos y Perfil en
// 1280, 1440, 1600 y 1920, con sesión, y falla si:
//  - la banda vacía de un lado supera a la del otro en más que el margen lateral (la menor de las dos);
//  - el contenedor de página no crece hasta min(1600, espacio − 2 × margen).
// El espacio es lo que queda a la derecha del menú lateral (240 px, u 80 contraído); el margen es `--cw-margen`.
//
// Uso (con el servidor de desarrollo en 3101): npm run prueba:anchas -w @clover/compradores-web
//   o: node herramientas/pantallas-anchas.mjs [--fotos]   (--fotos guarda capturas en .capturas/anchas/)
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = process.env.CLOVER_APP_URL ?? 'http://localhost:3101';
const API = process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8000';
const ANCHOS = [1280, 1440, 1600, 1920];
const FOTOS = process.argv.includes('--fotos');
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function tokenLaura() {
  // CLOVER_TOKEN o CLOVER_CORREO_PRUEBA: una cuenta propia (…@ejemplo.test). Entrar como Laura cierra su sesión en
  // sus otros dispositivos (sesión única): evítalo cuando ella esté usando la app.
  if (process.env.CLOVER_TOKEN) return process.env.CLOVER_TOKEN;
  try {
    const correo = process.env.CLOVER_CORREO_PRUEBA ?? 'laura@ejemplo.com';
    if (!(await fetch(`${API}/salud`, { signal: AbortSignal.timeout(3000) })).ok) return null;
    await fetch(`${API}/acceso/codigos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ canal: 'correo', destino: correo }) });
    const buzon = await (await fetch(`${API}/ensayo/buzon?destino=${encodeURIComponent(correo)}`)).json();
    const codigo = [...buzon].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0]?.cuerpo.match(/\b(\d{6})\b/)?.[1];
    if (!codigo) return null;
    const s = await fetch(`${API}/acceso/sesiones`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ canal: 'correo', destino: correo, codigo, app: 'compradores' }) });
    return s.ok ? (await s.json()).token : null;
  } catch {
    return null;
  }
}

const MEDIR = `(() => {
  const W = innerWidth;
  const menu = document.querySelector('.cl-menu-sitio');
  const ini = menu ? Math.round(Math.max(0, menu.getBoundingClientRect().right)) : 0;
  const margen = parseFloat(getComputedStyle(document.querySelector('.cw-raiz') || document.body).getPropertyValue('--cw-margen')) || 40;
  const main = document.querySelector('main#contenido') || document.querySelector('main');
  if (!main) return { error: 'sin main' };
  const fijo = (e) => { for (let a = e; a && a !== main; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed') return true; } return false; };
  const hojas = [...main.querySelectorAll('*')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || r.width >= W - ini - 2) return false; // sin los avisos solo para lectores de pantalla
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.opacity === '0') return false;
    if (fijo(e)) return false;
    // Una tarjeta con fondo propio cuenta hasta su borde, aunque su texto sea más angosto.
    if (/tarjeta|verificador__inicio|cl-hero/.test(String(e.className)) && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') return true;
    // Contenido real: hojas, imágenes, controles y bloques con texto propio.
    return e.children.length === 0 || /^(IMG|SVG|BUTTON|INPUT|A|P|H1|H2|H3|LABEL)$/.test(e.tagName.toUpperCase());
  });
  if (!hojas.length) return { error: 'sin contenido' };
  let izq = Infinity, der = -Infinity;
  for (const e of hojas) { const r = e.getBoundingClientRect(); izq = Math.min(izq, r.left); der = Math.max(der, r.right); }
  const cont = [...main.querySelectorAll('.cw-contenedor')].map((e) => Math.round(e.getBoundingClientRect().width));
  return { ini, margen, izq: Math.round(Math.max(0, izq - ini)), der: Math.round(Math.max(0, W - der)), contenedor: cont.length ? Math.max(...cont) : null };
})()`;

const perfil = mkdtempSync(join(tmpdir(), 'cw-anchas-'));
const puerto = 9600 + Math.floor(Math.random() * 90);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
let fallos = 0;
try {
  let url;
  for (let i = 0; i < 50 && !url; i++) {
    try { url = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* arrancando */ }
    await espera(200);
  }
  const ws = new WebSocket(url);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pendientes = new Map();
  let cargada = false;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); }
    if (m.method === 'Page.loadEventFired') cargada = true;
  });
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pendientes.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluar = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;
  const ir = async (ruta) => {
    cargada = false;
    await cdp('Page.navigate', { url: APP + ruta });
    for (let i = 0; i < 300 && !cargada; i++) await espera(100);
    await espera(3000);
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  const token = await tokenLaura();
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('clover-compradores-sesion','si');${token ? `localStorage.setItem('clover-compradores-token',${JSON.stringify(token)});` : ''}`,
  });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await ir('/rifas');
  const rifa = await evaluar(`[...document.querySelectorAll('a[href^="/rifas/"]')].map((a) => a.getAttribute('href')).find((h) => /^\\/rifas\\/[^/?#]+$/.test(h))`);
  const rutas = ['/descubrir', '/rifas', rifa, '/boletos', '/perfil', '/verificar', '/rifas/yamaha-tracer-9gt/sorteo', '/sorteos/RF-00231'].filter(Boolean);
  if (FOTOS) mkdirSync(join(RAIZ, '.capturas', 'anchas'), { recursive: true });

  for (const ancho of ANCHOS) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: 1000, deviceScaleFactor: 1, mobile: false });
    for (const ruta of rutas) {
      await ir(ruta);
      const m = await evaluar(MEDIR);
      const problemas = [];
      if (m?.error) problemas.push(m.error);
      else {
        const esperado = Math.min(1600, ancho - m.ini - 2 * m.margen);
        const menor = Math.min(m.izq, m.der);
        const sobra = Math.abs(m.izq - m.der);
        if (sobra > Math.max(menor, 24)) problemas.push(`banda de ${sobra} px de más a la ${m.der > m.izq ? 'derecha' : 'izquierda'} (márgenes ${m.izq} | ${m.der})`);
        if (m.contenedor !== null && m.contenedor < esperado - 2) problemas.push(`contenedor de ${m.contenedor} px; debería crecer a ${Math.round(esperado)}`);
      }
      if (problemas.length) fallos++;
      const detalle = m && !m.error ? `márgenes ${m.izq} | ${m.der}${m.contenedor ? ` · contenedor ${m.contenedor}` : ''}` : '';
      console.log(`${problemas.length ? 'FALLA' : 'ok   '} ${ancho} ${ruta}  · ${problemas.length ? problemas.join(' · ') : detalle}`);
      if (FOTOS) {
        const foto = await cdp('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(RAIZ, '.capturas', 'anchas', `${ruta.replace(/^\//, '').replace(/[/?=&]/g, '-')}-${ancho}.png`), Buffer.from(foto.result.data, 'base64'));
      }
    }
  }
  ws.close();
} finally {
  chrome.kill();
  await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
  await espera(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* */ }
}
console.log(fallos ? `\n${fallos} combinaciones con problemas` : '\nEl contenido crece y queda centrado en todas las combinaciones');
process.exitCode = fallos ? 1 : 0;
