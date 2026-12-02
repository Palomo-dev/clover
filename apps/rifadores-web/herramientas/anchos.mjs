/* eslint-disable no-console -- herramienta de línea de comandos: su salida es el informe */
// Prueba de anchos: el contenido ocupa el área al lado del menú (Edge sin interfaz por CDP).
// Uso: node herramientas/anchos.mjs [http://localhost:3102] [filtro-de-ruta]   (o: npm run prueba:anchos)
// En 1280, 1440, 1600 y 1920, con el menú abierto y contraído, mide el contenido de cada pantalla:
// el área es todo lo que queda al lado del menú; el contenido va del borde izquierdo de lo primero que
// se ve al borde derecho de lo último. Falla si a la derecha queda una banda vacía mayor que el margen
// izquierdo (contenido pegado a la izquierda), salvo que esté centrado con márgenes iguales. También
// falla si el contenido pasa de 1600 px de ancho o se sale del área. Sale con código 1 si algo falla.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:3102';
const FILTRO = process.argv[3] ?? '';
/** Las 28 pantallas (R1–R28) y sus vistas principales. Las del alta no tienen menú: se miden una vez por ancho. */
const RUTAS = [
  '/bienvenida', '/registro', '/identidad', '/identidad/estado', '/banco',
  '/inicio', '/rifas', '/crear/premio', '/crear/numeros', '/crear/sorteo', '/crear/evidencias', '/crear/poliza', '/crear/resumen',
  '/rifas/RF-00142/revision', '/rifas/RF-00142', '/rifas/RF-00142/sorteo', '/rifas/RF-00142/sello', '/rifas/RF-00231/sorteo', '/rifas/RF-00142/entrega', '/rifas/RF-00142/liquidacion',
  '/historial', '/perfil', '/videos', '/videos/nuevo', '/mensajes', '/mensajes/CV-laura', '/mensajes/CV-canal', '/mensajes/grupos',
  '/preguntas', '/asistente', '/respuestas-automaticas', '/cuenta/banco',
].filter((r) => r.includes(FILTRO));
const ANCHOS = [1280, 1440, 1600, 1920];
const TOPE = 1600;
const TOLERANCIA = 24;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const perfil = mkdtempSync(join(tmpdir(), 'cdp-anchos-'));
const puerto = 9500 + Math.floor(Math.random() * 90);
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--window-size=2000,1100', 'about:blank'], { stdio: 'ignore' });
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

/** Mide el área y el contenido. Devuelve { menu, area, contenido, izq, der } en px. */
const MEDIR = `(() => {
  // Alta: el área es la columna de trabajo y el contenido su cuerpo (la barra de arriba, con «×», es cabecera).
  const trabajo = document.querySelector('.w-entrada__trabajo');
  const principal = trabajo ? (trabajo.querySelector('.w4-cuerpo, .w4-r1-blanco') ?? trabajo) : document.getElementById('contenido');
  if (!principal) return null;
  const area = trabajo ?? principal.closest('.w-area') ?? principal;
  const a = area.getBoundingClientRect();
  const MEDIOS = new Set(['IMG', 'SVG', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'CANVAS', 'VIDEO']);
  let izq = Infinity, der = -Infinity;
  const fijos = [];
  // La franja de datos de la rifa va con la cabecera (su línea cruza el área a propósito).
  const fuera = [...principal.querySelectorAll('.w6-franja')];
  /** Recorta la caja con los contenedores que esconden lo que se sale (listas con desplazamiento, pestañas). */
  const recortar = (el, ri, rd) => {
    for (let p = el.parentElement; p && p !== principal.parentElement; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') { const c = p.getBoundingClientRect(); ri = Math.max(ri, c.left); rd = Math.min(rd, c.right); }
    }
    return [ri, rd];
  };
  for (const el of principal.querySelectorAll('*')) {
    if (fijos.some((f) => f.contains(el)) || fuera.some((f) => f.contains(el))) continue;
    const s = getComputedStyle(el);
    if (s.position === 'fixed') { fijos.push(el); continue; }
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const texto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const caja = (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || ['Top', 'Right', 'Bottom', 'Left'].some((l) => parseFloat(s['border' + l + 'Width']) > 0);
    if (!texto && !caja && !MEDIOS.has(el.tagName.toUpperCase())) continue;
    let ri = r.left, rd = r.right;
    if (texto && !caja) {
      // Un párrafo ocupa su caja, pero el texto puede ser más corto: se mide el texto.
      const rango = document.createRange(); rango.selectNodeContents(el);
      const t = rango.getBoundingClientRect(); if (t.width > 0) { ri = Math.max(ri, t.left); rd = Math.min(rd, t.right); }
    }
    [ri, rd] = recortar(el, ri, rd);
    if (rd - ri < 1) continue;
    izq = Math.min(izq, ri); der = Math.max(der, rd);
  }
  if (!Number.isFinite(izq)) return null;
  const menu = document.querySelector('.w-mesa.r-contraido, .w-mesa--enfoque') ? 'contraído' : trabajo ? 'sin menú' : 'abierto';
  return { menu, area: Math.round(a.width), contenido: Math.round(der - izq), izq: Math.round(izq - a.left), der: Math.round(a.right - der) };
})()`;

async function cargar(ruta, ancho, contraido) {
  await cmd('Emulation.setDeviceMetricsOverride', { width: ancho, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cmd('Page.navigate', { url: BASE + ruta });
  await dormir(700);
  await evaluar(`localStorage.setItem('clover-rifadores-menu-contraido', '${contraido ? '1' : '0'}')`);
  await cmd('Page.navigate', { url: BASE + ruta });
  await dormir(900);
  for (let i = 0; i < 120; i++) { if (await evaluar(LISTO)) break; await dormir(400); }
  await dormir(700);
}

let fallos = 0;
await cmd('Page.enable');
for (const ruta of RUTAS) {
  for (const ancho of ANCHOS) {
    for (const contraido of [false, true]) {
      await cargar(ruta, ancho, contraido);
      const m = await evaluar(MEDIR);
      if (!m) { fallos++; console.log(`FALLA ${ancho} ${ruta.padEnd(26)} sin contenido que medir`); continue; }
      if (contraido && m.menu !== 'contraído') continue; // sin menú o siempre en franja: ya se midió
      const pegado = m.der > m.izq + TOLERANCIA && m.der > TOLERANCIA * 2;
      const ancho_ = m.contenido > TOPE + 2;
      const sale = m.der < -2 || m.izq < -2;
      const ok = !pegado && !ancho_ && !sale;
      if (!ok) fallos++;
      const motivo = pegado
        ? `banda vacía a la derecha de ${m.der} px (margen izquierdo ${m.izq})`
        : sale
          ? 'el contenido se sale del área'
          : ancho_
            ? `contenido de ${m.contenido} px, más que el tope de ${TOPE}`
            : '';
      console.log(`${ok ? 'OK   ' : 'FALLA'} ${ancho} ${m.menu.padEnd(9)} ${ruta.padEnd(26)} área ${m.area} · contenido ${m.contenido} · izq ${m.izq} · der ${m.der}${motivo ? ' · ' + motivo : ''}`);
    }
  }
}
ws.close();
edge.kill();
for (let i = 0; i < 20; i++) {
  await dormir(300);
  try { rmSync(perfil, { recursive: true, force: true }); break; } catch { /* aún ocupado */ }
}
console.log(fallos ? `\n${fallos} combinaciones con el contenido pegado a la izquierda o demasiado ancho.` : '\nEl contenido ocupa su área en todas las combinaciones.');
process.exit(fallos ? 1 : 0);
