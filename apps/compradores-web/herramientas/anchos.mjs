// Prueba automática de navegación por ancho (regla del 01/12/2026: nunca hay un ancho sin navegación completa).
//
// Recorre Descubrir, Rifas, la ficha y el selector de números en 360, 600, 768, 820, 1024, 1280 y 1440,
// como visitante y con sesión, y falla si:
//  - alguna de las cinco secciones (Descubrir, Rifas, Boletos, Mensajes, Perfil) no es alcanzable:
//    un elemento [data-seccion] visible, dentro de la ventana y no tapado por otro;
//  - algún control de la cabecera o de la barra de pestañas queda cortado fuera de la ventana;
//  - la página se desborda a lo ancho;
//  - falta la línea «Juega con responsabilidad · +18 · Aplican condiciones» en un punto de compra.
//
// Uso (con el servidor de desarrollo en 3101): npm run prueba:anchos -w @clover/compradores-web
//   o: node herramientas/anchos.mjs [--ancho=820] [--fotos]   (--fotos guarda capturas en .capturas/anchos/)
// Si la API de ensayo responde en 127.0.0.1:8000, la pasada con sesión entra como Laura con el código del buzón.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = process.env.CLOVER_APP_URL ?? 'http://localhost:3101';
const API = process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8000';
const unAncho = Number(process.argv.find((a) => a.startsWith('--ancho='))?.slice(8));
const ANCHOS = unAncho ? [unAncho] : [360, 600, 768, 820, 1024, 1280, 1440];
const SECCIONES = ['descubrir', 'rifas', 'boletos', 'mensajes', 'perfil'];
const RESPONSABLE = 'Juega con responsabilidad · +18 · Aplican condiciones';
const FOTOS = process.argv.includes('--fotos');
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Token de Laura en la API de ensayo, o null si la API no está o no se puede entrar. */
async function tokenLaura() {
  // CLOVER_TOKEN o CLOVER_CORREO_PRUEBA: una cuenta propia (…@ejemplo.test). Entrar como Laura cierra su sesión en
  // sus otros dispositivos (sesión única): evítalo cuando ella esté usando la app.
  if (process.env.CLOVER_TOKEN) return process.env.CLOVER_TOKEN;
  try {
    const correo = process.env.CLOVER_CORREO_PRUEBA ?? 'laura@ejemplo.com';
    const ok = await fetch(`${API}/salud`, { signal: AbortSignal.timeout(3000) });
    if (!ok.ok) return null;
    const pedir = await fetch(`${API}/acceso/codigos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ canal: 'correo', destino: correo }),
    });
    if (!pedir.ok) return null;
    const buzon = await (await fetch(`${API}/ensayo/buzon?destino=${encodeURIComponent(correo)}`)).json();
    const ultimo = [...buzon].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0];
    const codigo = ultimo?.cuerpo.match(/\b(\d{6})\b/)?.[1];
    if (!codigo) return null;
    const s = await fetch(`${API}/acceso/sesiones`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ canal: 'correo', destino: correo, codigo, app: 'compradores' }),
    });
    return s.ok ? (await s.json()).token : null;
  } catch {
    return null;
  }
}

const REVISAR = `(() => {
  const W = innerWidth, H = innerHeight;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(e);
    return cs.visibility !== 'hidden' && cs.opacity !== '0';
  };
  const alcanzable = (e) => {
    if (!visible(e)) return false;
    const r = e.getBoundingClientRect();
    if (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5) return false;
    const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!t && (t === e || e.contains(t));
  };
  const secciones = {};
  for (const s of ${JSON.stringify(SECCIONES)}) secciones[s] = [...document.querySelectorAll('[data-seccion="' + s + '"]')].some(alcanzable);
  // Con la barra de compra a la vista (ficha, tableros FichaT y Ficha), las secciones ceden su lugar: se exige el botón y la salida por la firma.
  const compraFija = [...document.querySelectorAll('.cw-accion a, .cw-accion button')].some(alcanzable) && [...document.querySelectorAll('header a[href="/descubrir"]')].some(alcanzable);
  const cortados = [...document.querySelectorAll('header a, header button, header input, .cl-tabbar a')]
    .filter((e) => visible(e))
    .filter((e) => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > W + 0.5; })
    .map((e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30));
  const responsable = [...document.querySelectorAll('.cl-responsable, p, span')].some((e) => visible(e) && e.textContent.trim() === ${JSON.stringify(RESPONSABLE)});
  return { secciones, compraFija, cortados, desborde: document.documentElement.scrollWidth > W + 1 ? document.documentElement.scrollWidth : 0, responsable };
})()`;

const perfil = mkdtempSync(join(tmpdir(), 'cw-anchos-'));
const puerto = 9700 + Math.floor(Math.random() * 90);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
let fallos = 0;
try {
  let url;
  for (let i = 0; i < 50 && !url; i++) {
    try {
      url = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch { /* arrancando */ }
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
    await espera(2500);
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');

  // La ficha y el selector: la primera rifa del catálogo (sirve en modo ejemplo y en modo API).
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await ir('/rifas');
  const rifa = await evaluar(`[...document.querySelectorAll('a[href^="/rifas/"]')].map((a) => a.getAttribute('href')).find((h) => /^\\/rifas\\/[^/?#]+$/.test(h))`);
  if (!rifa) throw new Error('No encontré una rifa en /rifas');
  const rutas = [
    { ruta: '/descubrir', compra: true },
    { ruta: '/rifas', compra: true },
    { ruta: rifa, compra: true, barraDeCompra: true },
    { ruta: `${rifa}/numeros`, compra: true },
    // Transparencia del sorteo (TC2, TC4, TC5)
    { ruta: '/verificar', compra: false },
    { ruta: '/rifas/yamaha-tracer-9gt/sorteo', compra: false },
    { ruta: '/sorteos/RF-00231', compra: false },
  ];

  const token = await tokenLaura();
  const estados = [
    { nombre: 'visitante', guion: `localStorage.setItem('clover-compradores-sesion','no');localStorage.removeItem('clover-compradores-token');` },
    {
      nombre: 'con sesión',
      guion: `localStorage.setItem('clover-compradores-sesion','si');${token ? `localStorage.setItem('clover-compradores-token',${JSON.stringify(token)});` : ''}`,
    },
  ];
  if (FOTOS) mkdirSync(join(RAIZ, '.capturas', 'anchos'), { recursive: true });

  for (const estado of estados) {
    const { result } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: estado.guion });
    console.log(`\n== ${estado.nombre}${estado.nombre === 'con sesión' && !token ? ' (sin API: sesión de ejemplo)' : ''}`);
    for (const ancho of ANCHOS) {
      const alto = ancho < 768 ? 800 : 900;
      await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 768 });
      for (const { ruta, compra, barraDeCompra } of rutas) {
        await ir(ruta);
        const r = await evaluar(REVISAR);
        const faltan = barraDeCompra && ancho < 1024 && r?.compraFija ? [] : SECCIONES.filter((s) => !r?.secciones?.[s]);
        const problemas = [
          faltan.length ? `sin alcanzar: ${faltan.join(', ')}` : '',
          r?.cortados?.length ? `cortados: ${r.cortados.join(' | ')}` : '',
          r?.desborde ? `desborde: ${r.desborde} px` : '',
          compra && !r?.responsable ? 'sin línea de juego responsable' : '',
        ].filter(Boolean);
        if (problemas.length) fallos++;
        console.log(`${problemas.length ? 'FALLA' : 'ok   '} ${String(ancho).padStart(4)} ${ruta}${problemas.length ? '  · ' + problemas.join(' · ') : ''}`);
        if (FOTOS) {
          const foto = await cdp('Page.captureScreenshot', { format: 'png' });
          const nombre = `${estado.nombre === 'visitante' ? 'visitante' : 'sesion'}-${ruta.replace(/^\//, '').replace(/[/?=&]/g, '-')}-${ancho}.png`;
          writeFileSync(join(RAIZ, '.capturas', 'anchos', nombre), Buffer.from(foto.result.data, 'base64'));
        }
      }
    }
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
  }
  ws.close();
} finally {
  chrome.kill();
  await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
  await espera(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* */ }
}
console.log(fallos ? `\n${fallos} combinaciones con problemas` : '\nTodas las combinaciones tienen las cinco secciones alcanzables');
process.exitCode = fallos ? 1 : 0;
