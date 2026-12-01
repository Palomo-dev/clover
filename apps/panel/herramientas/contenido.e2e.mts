/**
 * Prueba con Chrome real: el contenido ocupa el área que deja el menú, sin banda vacía
 * a la derecha, en 1280, 1440, 1600 y 1920 px con el menú abierto y contraído (tablero,
 * una cola con detalle y la bitácora). Por encima de 1920 de contenido se centra.
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/anchos.config.mts
 *
 * Con CLOVER_ANCHOS_FOTOS=1 deja capturas a 1600 y 1920 en plan/anchos/.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Navegador, espera } from "./cdp.mts";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const FOTOS = process.env.CLOVER_ANCHOS_FOTOS === "1";
const CARPETA_FOTOS = fileURLToPath(new URL("../plan/anchos/", import.meta.url));
const PAGINAS = [
  { nombre: "tablero", ruta: "/tablero", foto: "A02" },
  { nombre: "cola con detalle (A4)", ruta: "/rifas?id=RF-00170", foto: "A04" },
  { nombre: "bitácora (A10)", ruta: "/bitacora", foto: "A10" },
] as const;
const CASOS = [1280, 1440, 1600, 1920].flatMap((ancho) => (["abierto", "contraido"] as const).map((menu) => ({ ancho, menu })));
const LISTO = `document.querySelector('nav[aria-label="Panel"][data-medido="si"]') && document.readyState === 'complete'`;

interface Medida {
  main: number;
  raiz: { izq: number; banda: number; ancho: number };
  contenido: { izq: number; banda: number };
  tablas: { ancho: number; padre: number }[];
  detalle?: { banda: number; proporcion: number };
  lado?: { columnas: number };
  accion?: number;
}

/** Mide el área principal: la caja de la página, lo que hay dentro, tablas, detalle y tablero. */
const MEDIR = `(() => {
  const main = document.querySelector('main#contenido');
  const m = main.getBoundingClientRect();
  const raiz = main.firstElementChild.getBoundingClientRect();
  let izq = Infinity, der = -Infinity;
  for (const el of main.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || el.closest('dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    izq = Math.min(izq, Math.max(r.left, m.left));
    der = Math.max(der, Math.min(r.right, m.right));
  }
  const tablas = [...main.querySelectorAll('table.cl-tabla')].map((t) => ({ ancho: t.getBoundingClientRect().width, padre: t.parentElement.clientWidth }));
  const area = main.querySelector('.cl-panel-area');
  const det = main.querySelector('.cl-panel-area > .cl-detalle');
  const lado = main.querySelector('.px-tablero__lado');
  const thAccion = [...main.querySelectorAll('th')].find((th) => th.textContent.trim().toLowerCase() === 'acción');
  return {
    main: m.width,
    raiz: { izq: raiz.left - m.left, banda: m.right - raiz.right, ancho: raiz.width },
    contenido: { izq: izq - m.left, banda: m.right - der },
    tablas,
    detalle: area && det ? { banda: area.getBoundingClientRect().right - det.getBoundingClientRect().right, proporcion: det.getBoundingClientRect().width / area.getBoundingClientRect().width } : undefined,
    lado: lado ? { columnas: getComputedStyle(lado).display === 'grid' ? getComputedStyle(lado).gridTemplateColumns.split(' ').length : 1 } : undefined,
    accion: thAccion ? thAccion.getBoundingClientRect().width / thAccion.closest('table').getBoundingClientRect().width : undefined,
  };
})()`;

let nav: Navegador;

beforeAll(async () => {
  nav = await Navegador.abrir(9336);
  await nav.preparar();
  await nav.ancho(1440);
  await nav.ir(`${BASE}/ensayo/entrar?como=agomez&ir=%2Ftablero`, LISTO);
  if (FOTOS) mkdirSync(CARPETA_FOTOS, { recursive: true });
});

afterAll(() => nav?.cerrar());

describe.each(PAGINAS)("$nombre", ({ ruta, foto }) => {
  it.each(CASOS)("a $ancho px con el menú $menu no queda banda vacía", async ({ ancho, menu }) => {
    await nav.evaluar(`document.cookie = 'clover_panel_menu=${menu}; path=/'`);
    await nav.ancho(ancho, 900);
    await nav.ir(`${BASE}${ruta}`, LISTO);
    await espera(300);
    const m = await nav.evaluar<Medida>(MEDIR);

    // La página ocupa todo el ancho del área (hasta 1920 px), sin banda a la derecha.
    expect(m.raiz.banda, "banda a la derecha de la página").toBeLessThanOrEqual(Math.max(m.raiz.izq, 0) + 1);
    expect(m.contenido.banda, "banda a la derecha del contenido").toBeLessThanOrEqual(Math.max(m.contenido.izq, 0) + 1);
    // Las tablas se ensanchan hasta su contenedor.
    for (const t of m.tablas) expect(t.ancho, "la tabla llena su contenedor").toBeGreaterThanOrEqual(t.padre - 2);
    if (m.detalle) {
      expect(m.detalle.banda, "el detalle llega al borde derecho").toBeLessThanOrEqual(1);
      // El detalle toma parte del espacio extra: nunca menos de un tercio del área.
      expect(m.detalle.proporcion, "proporción del detalle").toBeGreaterThanOrEqual(0.33);
    }
    // El tablero usa el ancho extra para mostrar más columnas.
    if (m.lado && m.main >= 1400) expect(m.lado.columnas, "el lateral del tablero en dos columnas").toBe(2);
    // La bitácora reparte el espacio en sus columnas de texto.
    if (m.accion !== undefined) expect(m.accion, "la columna Acción crece con la tabla").toBeGreaterThanOrEqual(0.2);

    if (FOTOS && (ancho === 1600 || ancho === 1920)) await nav.foto(`${CARPETA_FOTOS}${foto}-${ancho}-${menu === "abierto" ? "abierto" : "cerrado"}.png`);
  });
});

it("por encima de 1920 px de contenido se centra con márgenes iguales", async () => {
  await nav.evaluar(`document.cookie = 'clover_panel_menu=contraido; path=/'`);
  await nav.ancho(2560, 1080);
  await nav.ir(`${BASE}/rifas?id=RF-00170`, LISTO);
  await espera(300);
  const m = await nav.evaluar<Medida>(MEDIR);
  expect(m.raiz.ancho).toBe(1920);
  expect(Math.abs(m.raiz.izq - m.raiz.banda), "márgenes iguales").toBeLessThanOrEqual(1);
});
