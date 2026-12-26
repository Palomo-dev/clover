/* eslint-disable no-console -- herramienta de línea de comandos: su salida es el informe */
// Prueba de navegación por anchos (Edge sin interfaz por CDP, sin dependencias).
// Uso: node herramientas/navegacion.mjs [http://localhost:3102]   (o: npm run prueba:navegacion)
// Para cada pantalla y ancho exige una navegación visible y utilizable:
//   · al menos 4 opciones visibles, dentro de la ventana y sin nada encima (elementFromPoint), en una sola navegación;
//   · el menú del perfil abre, Escape lo cierra y el foco vuelve al botón;
//   · menú (≥ 1024): se contrae, se vuelve a abrir y se recuerda;
//   · barra (768 a 1023) y pestañas (< 768, cinco): el contenido no queda debajo;
//   · en crear rifa, que no lleva menú: la firma o «Paso anterior», y «Guardar y salir».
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
  // En crear no hay menú: basta con la firma, los pasos y «Guardar y salir».
  if (document.querySelector('.rw-pasos')) {
    const falta = ['.rw-pasos__firma, .rw-pasos__atras', '.rw-pasos__salida'].filter((q) => ![...document.querySelectorAll(q)].some(usable));
    return { ok: !falta.length, detalle: 'pasos' + (falta.length ? ': no se puede usar ' + falta.join('; ') : '') };
  }
  const navs = [...document.querySelectorAll('.rw-lado, .rw-barra-tableta, .rw-barra-celular')].filter(visible);
  const usables = navs.map((n) => ({ n, enlaces: [...n.querySelectorAll('a[href], button')].filter(usable) })).filter((x) => x.enlaces.length >= 4);
  if (!usables.length) return { ok: false, detalle: 'sin navegación visible y utilizable' };
  const nav = usables[0].n;
  const tipo = nav.classList.contains('rw-lado') ? 'menú' : nav.classList.contains('rw-barra-tableta') ? 'barra' : 'pestañas';
  const fallas = [];
  if (usables.length > 1) fallas.push('hay dos navegaciones a la vez');
  if (usables[0].enlaces.some((a) => !(a.getAttribute('aria-label') || a.textContent.trim()))) fallas.push('enlaces sin nombre accesible');
  const perfil = [...document.querySelectorAll('.rw-sup__perfil')].find(usable);
  if (!perfil) fallas.push('no se puede abrir el menú del perfil');
  else {
    perfil.focus(); perfil.click(); await dormir(400);
    const menu = [...document.querySelectorAll('.rw-pop')].find(visible);
    if (!menu) fallas.push('el menú del perfil no abre');
    else {
      if ([...menu.querySelectorAll('a[href], button')].filter(visible).length < 5) fallas.push('menú del perfil con pocas opciones');
      if (menu.getBoundingClientRect().right > innerWidth + 1 || menu.getBoundingClientRect().left < 0) fallas.push('el menú del perfil se sale de la ventana');
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await dormir(400);
      if ([...document.querySelectorAll('.rw-pop')].some(visible)) fallas.push('Escape no cierra el menú del perfil');
      if (document.activeElement !== perfil) fallas.push('el foco no vuelve al botón del perfil');
    }
  }
  if (tipo === 'menú') {
    const boton = () => [...nav.querySelectorAll('button')].filter((b) => /menú/.test(b.getAttribute('aria-label') || b.textContent)).find(usable);
    const inicial = nav.classList.contains('is-contraido');
    for (const esperado of [!inicial, inicial]) {
      boton()?.click(); await dormir(500);
      if (nav.classList.contains('is-contraido') !== esperado) fallas.push(esperado ? 'el menú no se contrae' : 'el menú no se abre');
      if (localStorage.getItem('clover-rifadores-menu-contraido') !== (esperado ? '1' : '0')) fallas.push('no recuerda cómo quedó el menú');
    }
  } else {
    if (tipo === 'pestañas' && usables[0].enlaces.length !== 5) fallas.push('la barra no tiene 5 pestañas utilizables');
    const alto = innerHeight - nav.getBoundingClientRect().top;
    const relleno = parseFloat(getComputedStyle(document.querySelector('.rw-sitio__cuerpo')).paddingBottom);
    if (relleno + 1 < alto) fallas.push('el contenido queda debajo de la barra (relleno ' + relleno + ' < ' + alto + ')');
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
