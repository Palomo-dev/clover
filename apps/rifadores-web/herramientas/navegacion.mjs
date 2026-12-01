/* eslint-disable no-console -- herramienta de línea de comandos: su salida es el informe */
// Prueba de navegación por anchos (Edge sin interfaz por CDP, sin dependencias).
// Uso: node herramientas/navegacion.mjs [http://localhost:3102]   (o: npm run prueba:navegacion)
// Para cada pantalla y ancho exige una navegación visible y utilizable:
//   · al menos 4 enlaces visibles, dentro de la ventana y sin nada encima (elementFromPoint);
//   · franja: «Abrir menú» abre el panel, Escape lo cierra y el foco vuelve al botón;
//   · escritorio (≥ 1200): «Cerrar menú» contrae a la franja, «Abrir menú» la vuelve a abrir y se recuerda;
//   · celular (< 768): barra de 5 pestañas y el contenido no queda debajo de ella.
// Sale con código 1 si algo falla.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:3102';
const RUTAS = ['/inicio', '/crear/numeros', '/rifas/RF-00142'];
const ANCHOS = [360, 600, 768, 820, 1024, 1280, 1440];
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const perfil = mkdtempSync(join(tmpdir(), 'cdp-nav-'));
const puerto = 9800 + Math.floor(Math.random() * 150);
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });

let objetivos = [];
for (let i = 0; i < 60 && !objetivos.length; i++) {
  try {
    objetivos = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).filter((t) => t.type === 'page');
  } catch {
    /* Edge aún no abre el puerto */
  }
  await dormir(250);
}
const ws = new WebSocket(objetivos[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pendientes = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pendientes.has(m.id)) {
    pendientes.get(m.id)(m);
    pendientes.delete(m.id);
  }
});
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; pendientes.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluar = async (expr) => (await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

const LISTO = `(() => {
  const raiz = document.querySelector('.r-raiz');
  const hidratado = !!raiz && Object.keys(raiz).some((k) => k.startsWith('__react'));
  return document.readyState === 'complete' && hidratado && !document.querySelector('.r-cargando, .cl-esqueleto');
})()`;

/** Comprobaciones dentro de la página: devuelve { ok, detalle }. */
const REVISAR = `(async () => {
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const usable = (el) => {
    if (!visible(el)) return false;
    const r = el.getBoundingClientRect();
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const arriba = document.elementFromPoint(x, y);
    return !!arriba && (arriba === el || el.contains(arriba));
  };
  const navs = [...document.querySelectorAll('.r-nav-completo, .r-nav-riel, .r-tabbar')].filter(visible);
  const usables = navs.map((n) => ({ n, enlaces: [...n.querySelectorAll('a[href]')].filter(usable) })).filter((x) => x.enlaces.length >= 4);
  if (!usables.length) return { ok: false, detalle: 'sin navegación visible y utilizable' };
  const tipo = usables[0].n.classList.contains('r-tabbar') ? 'pestañas' : usables[0].n.classList.contains('r-nav-riel') ? 'franja' : 'menú';
  const fallas = [];
  const sinNombre = usables[0].enlaces.filter((a) => !(a.getAttribute('aria-label') || a.textContent.trim()));
  if (sinNombre.length) fallas.push('enlaces sin nombre accesible');

  if (tipo === 'franja') {
    const b = document.querySelector('.r-nav-riel .r-riel-boton');
    if (!usable(b) || b.getAttribute('aria-label') !== 'Abrir menú' || b.getAttribute('aria-expanded') !== 'false') fallas.push('franja sin botón «Abrir menú» utilizable');
    else {
      b.focus(); b.click(); await dormir(400);
      const panel = document.querySelector('.r-panel-menu');
      if (!visible(panel)) fallas.push('«Abrir menú» no abre el panel');
      else {
        const enlacesPanel = [...panel.querySelectorAll('a[href]')].filter(usable).length;
        if (enlacesPanel < 8) fallas.push('panel con pocos enlaces utilizables (' + enlacesPanel + ')');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await dormir(400);
        if (document.querySelector('.r-panel-menu')) fallas.push('Escape no cierra el panel');
        if (document.activeElement !== b) fallas.push('el foco no vuelve a «Abrir menú»');
      }
    }
  }
  if (tipo === 'menú') {
    const cerrar = document.querySelector('.r-nav-completo .r-boton-menu');
    if (!usable(cerrar) || cerrar.getAttribute('aria-label') !== 'Cerrar menú') fallas.push('menú sin botón «Cerrar menú» utilizable');
    else {
      cerrar.click(); await dormir(500);
      const riel = document.querySelector('.r-nav-riel');
      if (visible(document.querySelector('.r-nav-completo')) || !visible(riel)) fallas.push('«Cerrar menú» no contrae a la franja');
      if (localStorage.getItem('clover-rifadores-menu-contraido') !== '1') fallas.push('no recuerda el menú contraído');
      const abrir = riel?.querySelector('.r-riel-boton');
      abrir?.click(); await dormir(500);
      if (!visible(document.querySelector('.r-nav-completo'))) fallas.push('«Abrir menú» no vuelve a abrir el menú');
      if (localStorage.getItem('clover-rifadores-menu-contraido') !== '0') fallas.push('no recuerda el menú abierto');
    }
  }
  if (tipo === 'pestañas') {
    const tab = usables[0].n;
    if (usables[0].enlaces.length !== 5) fallas.push('la barra no tiene 5 pestañas utilizables');
    const alto = tab.getBoundingClientRect().height;
    const relleno = parseFloat(getComputedStyle(document.querySelector('.w-mesa')).paddingBottom);
    if (relleno + 1 < alto) fallas.push('el contenido queda debajo de la barra (relleno ' + relleno + ' < ' + alto + ')');
    const menu = document.querySelector('.w-cabecera-movil .r-boton-menu');
    if (!usable(menu)) fallas.push('cabecera de celular sin «Abrir menú»');
  }
  return { ok: !fallas.length, detalle: tipo + (fallas.length ? ': ' + fallas.join('; ') : '') };
})()`;

let fallos = 0;
await cmd('Page.enable');
for (const ruta of RUTAS) {
  for (const ancho of ANCHOS) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: ancho, height: 900, deviceScaleFactor: 1, mobile: false });
    await cmd('Page.navigate', { url: BASE + ruta });
    await dormir(1200);
    let listo = false;
    for (let i = 0; i < 120 && !listo; i++) {
      listo = await evaluar(LISTO);
      if (!listo) await dormir(500);
    }
    await evaluar("localStorage.removeItem('clover-rifadores-menu-contraido')");
    await dormir(600);
    const r = listo ? await evaluar(REVISAR) : { ok: false, detalle: 'la página no terminó de cargar' };
    if (!r?.ok) fallos++;
    console.log(`${r?.ok ? 'OK   ' : 'FALLA'} ${String(ancho).padStart(4)}  ${ruta.padEnd(18)} ${r?.detalle ?? ''}`);
  }
}
ws.close();
edge.kill();
for (let i = 0; i < 20; i++) {
  await dormir(300);
  try { rmSync(perfil, { recursive: true, force: true }); break; } catch { /* aún ocupado */ }
}
console.log(fallos ? `\n${fallos} combinaciones sin navegación utilizable.` : `\nNavegación visible y utilizable en ${RUTAS.length * ANCHOS.length} combinaciones.`);
process.exit(fallos ? 1 : 0);
