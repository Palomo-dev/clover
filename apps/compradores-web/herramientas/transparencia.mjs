// Capturas de la transparencia del sorteo (TC1–TC5) para compararlas con las mesas de diseno/sorteo/ver/.
// Un solo Chrome sin ventana con un perfil temporal que se borra al terminar. Las de 390 emulan el celular.
//
// Uso (con el servidor en 3101):
//   node herramientas/transparencia.mjs --token=<token de una cuenta PROPIA> --boleto=<id de un boleto suyo> [--solo=TC1a,TC2d] [--pasada]
//     --token   sesión de una cuenta de prueba (…@ejemplo.test). NUNCA la de Laura: la sesión única cerraría la suya.
//     --boleto  boleto de esa cuenta para C10 y C7 (en modo API el sello sale del boleto de ejemplo con ?estado=).
//     --pasada  además de los anchos de las mesas, las de 390 a 1440 y TC5 a 390.
// Guarda en capturas/transparencia/<mesa>-<ancho>.png y avisa si hay desborde horizontal.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP = process.env.CLOVER_APP_URL ?? 'http://localhost:3101';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CARPETA = join(RAIZ, 'capturas', 'transparencia');
const argv = process.argv.slice(2);
const opcion = (n) => argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const token = opcion('token');
const boleto = opcion('boleto');
const solo = opcion('solo')?.split(',');
const pasada = argv.includes('--pasada');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
if (!token || !boleto) {
  console.error('Uso: node herramientas/transparencia.mjs --token=<t> --boleto=<id> [--solo=TC1a,…] [--pasada]');
  process.exit(2);
}

// Mesa · ruta · ancho de la mesa · acciones. `sesion: false` = visitante.
const C10 = `/boletos/${boleto}`;
const FOTOS = [
  { mesa: 'TC1a', ruta: `${C10}?estado=sellado`, ancho: 390 },
  { mesa: 'TC1b', ruta: `${C10}?estado=sellando`, ancho: 390 },
  { mesa: 'TC1c', ruta: `${C10}?estado=sellado`, ancho: 390, clic: 'Ver la prueba completa', alto: 1300 },
  { mesa: 'TC1d', ruta: `${C10}?estado=demorado`, ancho: 390 },
  { mesa: 'TC1-C7', ruta: `/compra/${boleto}/boleto?estado=sellando`, ancho: 390 },
  { mesa: 'TC2a', ruta: '/verificar', ancho: 390, sesion: false },
  { mesa: 'TC2b', ruta: '/verificar?codigo=CLV-0427-7KQ2&estado=coincide', ancho: 390, sesion: false },
  { mesa: 'TC2c', ruta: '/verificar', ancho: 390, sesion: false, soltar: 'boleto-0472.pdf' },
  { mesa: 'TC2d', ruta: '/verificar', ancho: 1440, sesion: false, clic: 'PDF', soltar: 'boleto-0427.pdf', alto: 1200 },
  { mesa: 'TC3a', ruta: '/rifas/yamaha-tracer-9gt/sorteo/como?estado=antes', ancho: 390 },
  { mesa: 'TC3b', ruta: '/rifas/yamaha-tracer-9gt/sorteo/prueba?estado=resultado', ancho: 390 },
  { mesa: 'TC3c', ruta: '/rifas/yamaha-tracer-9gt/sorteo/prueba?estado=resultado&dialogo=tecnicos', ancho: 390, alto: 1080 },
  { mesa: 'TC4a', ruta: '/rifas/yamaha-tracer-9gt/sorteo?estado=antes', ancho: 390 },
  { mesa: 'TC4b', ruta: '/rifas/yamaha-tracer-9gt/sorteo?estado=en_vivo', ancho: 390 },
  { mesa: 'TC4c', ruta: '/rifas/yamaha-tracer-9gt/sorteo?estado=resultado', ancho: 390 },
  { mesa: 'TC4d', ruta: '/rifas/yamaha-tracer-9gt/sorteo?estado=senal_caida', ancho: 390 },
  { mesa: 'TC4e', ruta: '/rifas/yamaha-tracer-9gt/sorteo?estado=sin_vender', ancho: 390 },
  { mesa: 'TC4f', ruta: '/rifas/moto-yamaha-mt03/sorteo', ancho: 390 },
  { mesa: 'TC5a', ruta: '/sorteos/RF-00231?estado=numero_recibido', ancho: 1440, sesion: false, alto: 1100 },
];
const lista = FOTOS.filter((f) => !solo || solo.includes(f.mesa)).flatMap((f) =>
  pasada ? [f, { ...f, ancho: f.ancho === 390 ? 1440 : 390, alto: undefined }] : [f],
);

const perfil = mkdtempSync(join(tmpdir(), 'cw-transparencia-'));
const puerto = 9800 + Math.floor(Math.random() * 150);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });

async function objetivo() {
  for (let i = 0; i < 50; i++) {
    try {
      const pagina = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page');
      if (pagina) return pagina.webSocketDebuggerUrl;
    } catch { /* arrancando */ }
    await espera(200);
  }
  throw new Error('Chrome no respondió');
}

try {
  mkdirSync(CARPETA, { recursive: true });
  const ws = new WebSocket(await objetivo());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pendientes = new Map();
  let cargada = false;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); }
    else if (m.method === 'Page.loadEventFired') cargada = true;
  });
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; pendientes.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluar = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const ir = async (url) => {
    cargada = false;
    await cdp('Page.navigate', { url });
    for (let i = 0; i < 200 && !cargada; i++) await espera(100);
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');

  for (const f of lista) {
    const ancho = f.ancho;
    const movil = ancho < 768;
    await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: f.alto ?? (movil ? 844 : 900), deviceScaleFactor: 1, mobile: movil });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: movil, maxTouchPoints: movil ? 5 : 1 });
    // La sesión se pone en el origen de la app antes de abrir la ruta.
    await ir(`${APP}/robots.txt`);
    await evaluar(
      f.sesion === false
        ? `localStorage.setItem('clover-compradores-sesion','no');localStorage.removeItem('clover-compradores-token');sessionStorage.setItem('clover-invitacion-cerrada','1')`
        : `localStorage.setItem('clover-compradores-sesion','si');localStorage.setItem('clover-compradores-token',${JSON.stringify(token)});sessionStorage.setItem('clover-invitacion-cerrada','1')`,
    );
    await ir(APP + f.ruta);
    await espera(3500);
    if (f.clic) {
      await evaluar(`(() => { const b = [...document.querySelectorAll('button,[role=tab],a')].find((e) => e.textContent.trim() === ${JSON.stringify(f.clic)} && e.offsetParent); b?.click(); return !!b; })()`);
      await espera(1200);
    }
    if (f.soltar) {
      const datos = readFileSync(join(RAIZ, 'public', 'ejemplo', f.soltar)).toString('base64');
      const ok = await evaluar(`(() => {
        const zona = [...document.querySelectorAll('.cw-s-arrastrar')].find((e) => e.offsetParent);
        if (!zona) return false;
        const bytes = Uint8Array.from(atob(${JSON.stringify(datos)}), (c) => c.charCodeAt(0));
        const archivo = new File([bytes], ${JSON.stringify(f.soltar)}, { type: 'application/pdf' });
        const dt = new DataTransfer(); dt.items.add(archivo);
        for (const tipo of ['dragenter', 'dragover', 'drop']) zona.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: dt }));
        return true;
      })()`);
      if (!ok) console.log(`  ${f.mesa}: no encontré la zona para soltar`);
      await espera(2500);
    }
    let clip;
    const dialogo = await evaluar(`!!document.querySelector('[role=dialog]')`);
    if (!dialogo && !f.alto) {
      await evaluar('window.scrollTo(0,0)');
      const total = Math.min(await evaluar('document.documentElement.scrollHeight'), 9000);
      await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: total, deviceScaleFactor: 1, mobile: movil });
      await espera(900);
      clip = { x: 0, y: 0, width: ancho, height: total, scale: 1 };
    }
    const foto = await cdp('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    const salida = join(CARPETA, `${f.mesa}-${ancho}.png`);
    writeFileSync(salida, Buffer.from(foto.result.data, 'base64'));
    const anchoPagina = await evaluar('document.documentElement.scrollWidth');
    const desborde = anchoPagina > ancho ? `  ¡DESBORDE: ${anchoPagina} px!` : '';
    console.log(`${f.mesa.padEnd(7)} ${String(ancho).padStart(4)}  ${f.ruta}${desborde}`);
  }
  ws.close();
} finally {
  chrome.kill();
  await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
  await espera(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* */ }
}
