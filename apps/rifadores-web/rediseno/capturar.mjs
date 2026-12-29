/* eslint-disable no-console -- herramienta de línea de comandos: su salida es el informe */
// Capturas del rediseño 2026: recorre los estados de `estados.json` a 390, 768 y 1440.
// La carpeta 768 es la tableta de los tableros: se captura a 820×1180.
//
// Uso (con la app en 3102 y datos de ejemplo):
//   node rediseno/capturar.mjs despues            toma todo en rediseno/despues/<ancho>/<id>.jpg
//   node rediseno/capturar.mjs despues R14 TR3    solo los estados cuyo id empieza por R14 o TR3 (con «=R14», solo ese)
//   Opciones: --ancho=390 (uno solo) · --faltan (solo los que no existen todavía)
//             --puerto=9410 (el del Chrome de captura: uno distinto por persona) · --app=http://localhost:3102
//   Si Next está mostrando un error de compilación (alguien está editando), espera 6 s y reintenta hasta 3 veces;
//   si sigue, el estado queda como FALLA, no se guarda la foto y el programa termina con código 1.
//   Láminas para comparar con lo de antes y con los tableros: python rediseno/lamina.py salida.jpg …
//
// `antes/` guarda las capturas de antes de empezar, con otro nombre: antes/<id>-<ancho>.png. No se vuelven a tomar.
// El reloj del navegador se fija en la historia de ejemplo (30/11/2026 10:50, Colombia). Cada Chrome usa un perfil
// temporal que se borra al terminar. La máquina va justa de memoria: un solo Chrome de captura a la vez.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const AQUI = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const APP = opcion('app') ?? process.env.CLOVER_APP_URL ?? 'http://localhost:3102';
const [fase = 'despues', ...prefijos] = args.filter((a) => !a.startsWith('--'));
const uno = opcion('ancho');
const soloFaltan = args.includes('--faltan');
const ANCHOS = uno ? [Number(uno)] : [390, 768, 1440];
/** Medida real de la ventana de cada carpeta. */
const VENTANA = { 390: [390, 844], 768: [820, 1180], 1440: [1440, 900] };
let fallas = 0;
const RELOJ = '2026-11-30T10:50:00-05:00';
const MAX_ALTO = 4200;
// Sin código ni texto, Chrome no trata Enter como envío del formulario.
const TECLAS = { Enter: { windowsVirtualKeyCode: 13, text: '\r' }, Tab: { windowsVirtualKeyCode: 9 }, Escape: { windowsVirtualKeyCode: 27 } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const { estados } = JSON.parse(readFileSync(join(AQUI, 'estados.json'), 'utf8'));
const lista = estados.filter((e) => !prefijos.length || prefijos.some((p) => (p.startsWith('=') ? e.id === p.slice(1) : e.id.startsWith(p))));

/** Fija Date.now() en `iso` y lo deja avanzar normal desde ahí. */
const guionReloj = (iso) => `(() => {
  const Real = Date, base = Real.parse(${JSON.stringify(iso)}), t0 = Real.now();
  const ahora = () => base + (Real.now() - t0);
  class Falso extends Real { constructor(...a) { if (a.length) super(...a); else super(ahora()); } static now() { return ahora(); } }
  window.Date = Falso;
})();`;

const BUSCAR = `(q) => {
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  if (q.startsWith('css:')) return [...document.querySelectorAll(q.slice(4))].find(visible);
  const todos = [...document.querySelectorAll('button,a,[role=tab],[role=radio],[role=option],label,summary,input')].filter(visible);
  const nombre = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ');
  return todos.find((e) => nombre(e) === q) || todos.find((e) => nombre(e).startsWith(q)) || todos.find((e) => e.textContent.trim().includes(q));
}`;

/** El texto del error de compilación que Next está mostrando, o null. */
const COMPILACION = `(() => {
  const capa = document.querySelector('nextjs-portal')?.shadowRoot?.querySelector('[data-nextjs-dialog],[data-nextjs-dialog-content],[role="dialog"]');
  const texto = (capa?.textContent ?? '') + (document.querySelector('main') ? '' : document.body?.innerText ?? '');
  return /Build Error|Failed to compile|Module not found|Parsing (ecmascript|css)|Export .* doesn't exist|Internal Server Error/.test(texto) ? texto.replace(/\\s+/g, ' ').slice(0, 200) : null;
})()`;

async function recorrer(nombreAncho) {
  const [ancho, altoVentana] = VENTANA[nombreAncho] ?? [nombreAncho, 900];
  const carpeta = join(AQUI, fase, String(nombreAncho));
  mkdirSync(carpeta, { recursive: true });
  const perfil = mkdtempSync(join(tmpdir(), 'rw-rediseno-'));
  const puerto = Number(opcion('puerto')) || 9400 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
  const problemas = [];
  let hechas = 0;
  try {
    let url;
    for (let i = 0; i < 100 && !url; i++) {
      try { url = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* arrancando */ }
      await espera(200);
    }
    const ws = new WebSocket(url);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    let cargada = false;
    const pendientes = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m); pendientes.delete(m.id); } else if (m.method === 'Page.loadEventFired') cargada = true;
    });
    // Si Chrome no contesta en 30 s, la orden se da por perdida y el recorrido sigue (el estado queda anotado).
    const cdp = (method, params = {}) => new Promise((r) => {
      const n = ++id;
      const limite = setTimeout(() => { pendientes.delete(n); problemas.push(`Chrome no contestó a ${method}`); r({}); }, 30000);
      pendientes.set(n, (m) => { clearTimeout(limite); r(m); });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    const evaluar = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: ancho < 768, maxTouchPoints: ancho < 768 ? 5 : 1 });

    for (const e of lista) {
      const salida = join(carpeta, `${e.id}.jpg`);
      if ((e.anchos && !e.anchos.includes(nombreAncho)) || (soloFaltan && existsSync(salida))) continue;
      const medida = (height) => cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height, deviceScaleFactor: 1, mobile: ancho < 768 });
      await medida(altoVentana);
      const guion = `${guionReloj(e.reloj ?? RELOJ)}
        try { localStorage.removeItem('clover-rifadores-menu-contraido');
          for (const [k, v] of Object.entries(${JSON.stringify(e.guarda ?? {})})) localStorage.setItem(k, v);
          ${e.invitacion ? "sessionStorage.removeItem('clover-rifadores-invitacion-cerrada');" : "sessionStorage.setItem('clover-rifadores-invitacion-cerrada','1');"} } catch {}`;
      await cdp('Page.navigate', { url: 'about:blank' });
      const { result } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: guion });
      if (e.permisos) await cdp('Browser.grantPermissions', { origin: APP, permissions: e.permisos });
      if (e.permisos?.includes('geolocation')) await cdp('Emulation.setGeolocationOverride', { latitude: 6.2442, longitude: -75.5812, accuracy: 30 });
      let roto = null;
      for (let intento = 0; intento <= 3; intento++) {
        if (intento) await espera(6000);
        cargada = false;
        await cdp('Page.navigate', { url: APP + e.ruta });
        for (let i = 0; i < 600 && !cargada; i++) await espera(100);
        // Listo: fuentes cargadas y sin zonas ocupadas (salvo que se quiera ver la carga).
        const cargando = /estado=cargando/.test(e.ruta);
        for (let i = 0; i < 60; i++) {
          await espera(250);
          if (i >= 5 && (cargando || !(await evaluar(`!!document.querySelector('[aria-busy="true"],.r-cargando')`)))) break;
        }
        roto = await evaluar(COMPILACION);
        if (!roto) break;
      }
      if (roto) {
        fallas++;
        problemas.push(`FALLA ${e.id}: la app no compila · ${roto}`);
        await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: result?.identifier });
        continue;
      }
      await evaluar('document.fonts.ready.then(() => true)');
      for (const paso of e.pasos ?? []) {
        if (paso.clic) {
          const ok = await evaluar(`(() => { const e = (${BUSCAR})(${JSON.stringify(paso.clic)}); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; })()`);
          if (!ok) problemas.push(`${e.id}: no encontré «${paso.clic}»`);
        }
        if (paso.escribe) {
          await evaluar(`(() => { const e = (${BUSCAR})(${JSON.stringify(paso.en)}); e?.focus(); return !!e; })()`);
          await cdp('Input.insertText', { text: paso.escribe });
        }
        if (paso.evento) await evaluar(`window.dispatchEvent(new CustomEvent(${JSON.stringify(paso.evento)}, { detail: ${JSON.stringify(paso.detalle ?? null)} }))`);
        if (paso.soltar) {
          const datos = readFileSync(join(AQUI, paso.soltar)).toString('base64');
          const ok = await evaluar(`(() => {
            const zona = [...document.querySelectorAll(${JSON.stringify(paso.zona)})].find((e) => e.offsetParent);
            if (!zona) return false;
            const archivo = new File([Uint8Array.from(atob(${JSON.stringify(datos)}), (c) => c.charCodeAt(0))], ${JSON.stringify(paso.soltar)}, { type: 'application/pdf' });
            const dt = new DataTransfer(); dt.items.add(archivo);
            for (const t of ['dragenter', 'dragover', 'drop']) zona.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
            return true;
          })()`);
          if (!ok) problemas.push(`${e.id}: no encontré la zona ${paso.zona}`);
        }
        if (paso.tecla) for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: paso.tecla, code: paso.tecla, ...(TECLAS[paso.tecla] ?? {}) });
        await espera(paso.espera ?? 900);
      }
      if (e.espera) await espera(e.espera);
      const dialogo = await evaluar(`!!document.querySelector('[role=dialog],[aria-modal=true]')`);
      const medirAlto = async () => Math.min(Math.max(await evaluar('document.documentElement.scrollHeight'), altoVentana), MAX_ALTO);
      let alto = altoVentana;
      if (e.baja) await evaluar(`window.scrollTo(0,${e.baja})`);
      else if (!e.pasos?.length || !dialogo) await evaluar('window.scrollTo(0,0)');
      // Página larga: la ventana crece hasta su alto, así lo que va fijo abajo queda al final, como en los tableros.
      // Se mide varias veces porque hay columnas que crecen con la ventana.
      if (!dialogo && !e.pliegue) {
        for (let k = 0; k < 4; k++) {
          const nuevo = await medirAlto();
          if (nuevo === alto) break;
          alto = nuevo;
          await medida(alto);
          await espera(150);
        }
      }
      await espera(300);
      const foto = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82, clip: { x: 0, y: e.baja || dialogo ? await evaluar('window.scrollY') : 0, width: ancho, height: alto, scale: 1 } });
      if (foto.result?.data) { writeFileSync(salida, Buffer.from(foto.result.data, 'base64')); hechas++; } else problemas.push(`${e.id}: sin foto`);
      const ruta = await evaluar('location.pathname');
      if (ruta !== e.ruta.split('?')[0] && !e.redirige) problemas.push(`${e.id}: terminó en ${ruta}`);
      if (await evaluar('document.documentElement.scrollWidth > innerWidth + 1')) problemas.push(`${e.id}: desborde horizontal`);
      await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: result?.identifier });
      if (e.permisos) await cdp('Browser.resetPermissions');
    }
    ws.close();
  } finally {
    chrome.kill();
    await new Promise((r) => { if (chrome.exitCode !== null) r(); else chrome.once('exit', r); });
    await espera(500);
    try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* */ }
  }
  console.log(`\n== ${nombreAncho}: ${hechas} capturas`);
  for (const p of problemas) console.log(`   ${p}`);
}

for (const ancho of ANCHOS) await recorrer(ancho);
if (fallas) process.exitCode = 1;
