/**
 * Prueba de anchos del panel con Chrome real (sin interfaz), contra `next dev` en el 3103
 * con datos de ejemplo. Recorre 768, 1024, 1280 y 1440 px en el tablero y en una cola con
 * detalle, y falla si la navegación no se ve o no se puede usar.
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/anchos.config.mts
 *
 * Con CLOVER_ANCHOS_FOTOS=1 deja capturas a 1024 y 1440, con el menú abierto y cerrado,
 * en plan/anchos/.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Navegador, espera } from "./cdp.mts";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const ANCHOS = [768, 1024, 1280, 1440] as const;
const PAGINAS = [
  { nombre: "tablero", ruta: "/tablero" },
  { nombre: "cola con detalle (A4)", ruta: "/rifas?id=RF-00170" },
] as const;
const FOTOS = process.env.CLOVER_ANCHOS_FOTOS === "1";
const CARPETA_FOTOS = fileURLToPath(new URL("../plan/anchos/", import.meta.url));

/** Lo que la página dice de su navegación, medido en el navegador. */
interface Medida {
  hayMenu: boolean;
  menu: { left: number; right: number; width: number; height: number };
  ventana: number;
  enlaces: { texto: string; dentro: boolean; nombre: boolean }[];
  boton: { existe: boolean; dentro: boolean; expandido: string | null; etiqueta: string | null };
  contenidoDesplazable: boolean;
}

const MEDIR = `(() => {
  const nav = document.querySelector('nav[aria-label="Panel"]');
  const r = nav ? nav.getBoundingClientRect() : { left: 0, right: 0, width: 0, height: 0 };
  const dentro = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= innerWidth + 0.5 && b.top < innerHeight; };
  const enlaces = nav ? [...nav.querySelectorAll('a[href]')].map((a) => ({ texto: a.textContent.trim(), dentro: dentro(a), nombre: a.textContent.trim().length > 0 })) : [];
  const b = nav ? nav.querySelector('button[aria-expanded]') : null;
  const main = document.querySelector('main#contenido');
  return {
    hayMenu: !!nav && getComputedStyle(nav).visibility !== 'hidden' && getComputedStyle(nav).display !== 'none',
    menu: { left: r.left, right: r.right, width: r.width, height: r.height },
    ventana: innerWidth,
    enlaces,
    boton: { existe: !!b, dentro: b ? dentro(b) : false, expandido: b ? b.getAttribute('aria-expanded') : null, etiqueta: b ? b.getAttribute('aria-label') : null },
    contenidoDesplazable: main ? main.scrollWidth > main.clientWidth : false,
  };
})()`;

const LISTO = `document.querySelector('nav[aria-label="Panel"][data-medido="si"] button[aria-expanded]') && document.readyState === 'complete'`;

let nav: Navegador;

beforeAll(async () => {
  nav = await Navegador.abrir();
  await nav.preparar();
  await nav.ancho(1440);
  // Ingreso de ensayo (solo desarrollo con datos de ejemplo); deja la cookie de sesión.
  await nav.ir(`${BASE}/ensayo/entrar?como=agomez&ir=%2Ftablero`, LISTO);
  if (FOTOS) mkdirSync(CARPETA_FOTOS, { recursive: true });
});

afterAll(() => nav?.cerrar());

const sinPreferencia = () => nav.evaluar("document.cookie = 'clover_panel_menu=; Max-Age=0; path=/'");

describe.each(PAGINAS)("$nombre", ({ ruta }) => {
  it.each(ANCHOS)("a %i px la navegación se ve y se puede usar", async (ancho) => {
    await sinPreferencia();
    await nav.ancho(ancho);
    await nav.ir(`${BASE}${ruta}`, LISTO);
    await espera(300);
    const m = await nav.evaluar<Medida>(MEDIR);

    expect(m.hayMenu, "hay menú lateral").toBe(true);
    expect(m.menu.left, "el menú empieza en el borde").toBeGreaterThanOrEqual(0);
    expect(m.menu.right, "el menú cabe en la ventana").toBeLessThanOrEqual(m.ventana);
    expect(m.menu.width, "el menú tiene ancho").toBeGreaterThanOrEqual(56);
    expect(m.menu.height, "el menú ocupa el alto").toBeGreaterThan(400);
    expect(m.enlaces.length, "17 destinos en el menú").toBe(17);
    for (const e of m.enlaces) {
      expect(e.dentro, `«${e.texto}» se ve dentro de la ventana`).toBe(true);
      expect(e.nombre, "cada enlace tiene nombre accesible").toBe(true);
    }
    expect(m.boton.existe && m.boton.dentro, "el botón del menú se ve").toBe(true);
    // Sin elección guardada: abierto desde 1440, contraído por debajo.
    expect(m.boton.expandido).toBe(ancho >= 1440 ? "true" : "false");
    expect(m.boton.etiqueta).toBe(ancho >= 1440 ? "Cerrar menú" : "Abrir menú");
    if (ancho < 1440) expect(m.menu.width, "contraído es una franja de íconos").toBeLessThan(100);
    if (ancho < 1024) expect(m.contenidoDesplazable, "el contenido se desplaza en horizontal en su zona").toBe(true);

    // Utilizable: un clic real en «Perfiles» lleva a la cola de perfiles.
    const punto = await nav.evaluar<{ x: number; y: number }>(
      `(() => { const b = document.querySelector('nav[aria-label="Panel"] a[href="/perfiles"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`,
    );
    await nav.clic(punto.x, punto.y);
    for (let i = 0; i < 60 && (await nav.evaluar<string>("location.pathname")) !== "/perfiles"; i++) await espera(250);
    expect(await nav.evaluar<string>("location.pathname")).toBe("/perfiles");
  });
});

describe("botón del menú", () => {
  it("se abre y se cierra con el teclado, recuerda la elección y contraído muestra el nombre y los conteos", async () => {
    await sinPreferencia();
    await nav.ancho(1024);
    await nav.ir(`${BASE}/rifas?id=RF-00170`, LISTO);
    const estado = () => nav.evaluar<string | null>(`document.querySelector('nav[aria-label="Panel"] button[aria-expanded]').getAttribute('aria-expanded')`);
    const anchoMenu = () => nav.evaluar<number>(`document.querySelector('nav[aria-label="Panel"]').getBoundingClientRect().width`);
    expect(await estado()).toBe("false");

    // Contraído: los contadores siguen visibles y la burbuja muestra el nombre al pasar el cursor.
    const cuentas = await nav.evaluar<number>(
      `[...document.querySelectorAll('nav[aria-label="Panel"] .cl-menu-lateral__cuenta')].filter((c) => { const b = c.getBoundingClientRect(); return b.width > 0 && b.right <= innerWidth; }).length`,
    );
    expect(cuentas, "11 contadores visibles").toBe(11);
    const p = await nav.evaluar<{ x: number; y: number }>(
      `(() => { const b = document.querySelector('nav[aria-label="Panel"] a[href="/rifas"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`,
    );
    await nav.raton(p.x, p.y);
    await espera(200);
    expect(await nav.evaluar<string>(`document.querySelector('.px-menu-burbuja')?.textContent ?? ''`)).toContain("Revisión de rifas");
    await nav.raton(900, 600);

    // Teclado: foco en el botón y Enter (tecla real).
    await nav.evaluar(`document.querySelector('nav[aria-label="Panel"] button[aria-expanded]').focus()`);
    await nav.tecla("Enter");
    await espera(300);
    expect(await estado()).toBe("true");
    expect(await anchoMenu()).toBeGreaterThan(250);
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A04-1024-abierto.png`);

    // Se recuerda entre visitas.
    await nav.ir(`${BASE}/tablero`, LISTO);
    expect(await estado()).toBe("true");
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A02-1024-abierto.png`);

    // La barra espaciadora también lo acciona (es un botón de verdad).
    await nav.evaluar(`document.querySelector('nav[aria-label="Panel"] button[aria-expanded]').focus()`);
    await nav.tecla(" ");
    await espera(300);
    expect(await estado()).toBe("false");
    await nav.ir(`${BASE}/tablero`, LISTO);
    expect(await estado()).toBe("false");
    expect(await anchoMenu()).toBeLessThan(100);
    if (FOTOS) {
      await nav.foto(`${CARPETA_FOTOS}A02-1024-cerrado.png`);
      await nav.ir(`${BASE}/rifas?id=RF-00170`, LISTO);
      await nav.foto(`${CARPETA_FOTOS}A04-1024-cerrado.png`);
    }
  });

  it("a 1440 se puede cerrar y volver a abrir", async () => {
    await sinPreferencia();
    await nav.ancho(1440);
    await nav.ir(`${BASE}/rifas?id=RF-00170`, LISTO);
    const boton = `document.querySelector('nav[aria-label="Panel"] button[aria-expanded]')`;
    expect(await nav.evaluar<string>(`${boton}.getAttribute('aria-expanded')`)).toBe("true");
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A04-1440-abierto.png`);
    await nav.evaluar(`${boton}.click()`);
    await espera(300);
    expect(await nav.evaluar<string>(`${boton}.getAttribute('aria-expanded')`)).toBe("false");
    expect(await nav.evaluar<string>(`${boton}.getAttribute('aria-label')`)).toBe("Abrir menú");
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A04-1440-cerrado.png`);
    await nav.ir(`${BASE}/tablero`, LISTO);
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A02-1440-cerrado.png`);
    await nav.evaluar(`${boton}.click()`);
    await espera(300);
    expect(await nav.evaluar<string>(`${boton}.getAttribute('aria-expanded')`)).toBe("true");
    if (FOTOS) await nav.foto(`${CARPETA_FOTOS}A02-1440-abierto.png`);
  });
});

describe("aviso de ancho", () => {
  it("por debajo de 1280 se muestra una sola vez", async () => {
    await nav.evaluar("localStorage.removeItem('clover_panel_aviso_ancho')");
    await nav.ancho(1024);
    await nav.ir(`${BASE}/tablero`, LISTO);
    await espera(400);
    expect(await nav.evaluar<string>(`document.querySelector('.px-aviso-ancho')?.textContent ?? ''`)).toContain(
      "El panel está pensado para pantallas de 1280 px o más.",
    );
    await nav.ir(`${BASE}/tablero`, LISTO);
    await espera(400);
    expect(await nav.evaluar<boolean>(`!!document.querySelector('.px-aviso-ancho')`)).toBe(false);
  });
});
