/**
 * Prueba con Chrome real de la insignia de rifador verificado (InsigniaVerificado de
 * @clover/ui-web), que reemplazó al escudo el 01/12/2026: A3 (fila de la cola y detalle),
 * A4 (ficha del rifador) y A13 (detalle y vista previa del video).
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/anchos.config.mts
 *
 * Con CLOVER_ANCHOS_FOTOS=1 deja capturas en plan/insignia/.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Navegador, espera } from "./cdp.mts";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const FOTOS = process.env.CLOVER_ANCHOS_FOTOS === "1";
const CARPETA = fileURLToPath(new URL("../plan/insignia/", import.meta.url));
const LISTO = `document.querySelector('nav[aria-label="Panel"][data-medido="si"]') && document.readyState === 'complete'`;

interface Insignia {
  ancho: number;
  alto: number;
  rol: string | null;
  nombre: string | null;
  oculta: string | null;
  rellenos: string[];
  trazo: string | null;
  usaColorDelTexto: boolean;
  escudos: number;
}

/** Mide las insignias de `zona` y cuenta escudos (ícono «verificado» de línea) en esa misma zona. */
const medir = (zona: string) => `(() => {
  const z = document.querySelector(${JSON.stringify(zona)});
  if (!z) return null;
  const s = z.querySelector('svg.cl-insignia-verificado');
  if (!s) return { ancho: 0, alto: 0, rol: null, nombre: null, oculta: null, rellenos: [], trazo: null, usaColorDelTexto: false, escudos: 0 };
  const r = s.getBoundingClientRect();
  const caminos = [...s.querySelectorAll('path')];
  // Cambiar el color del texto alrededor no debe cambiar la insignia.
  const antes = caminos.map((c) => getComputedStyle(c).fill + '|' + getComputedStyle(c).stroke).join(',');
  z.style.color = 'rgb(255, 0, 0)';
  const despues = caminos.map((c) => getComputedStyle(c).fill + '|' + getComputedStyle(c).stroke).join(',');
  z.style.color = '';
  const escudos = [...z.querySelectorAll('svg.cl-icono use, svg.cl-icono')].filter((e) => (e.outerHTML || '').includes('verificado') && !e.closest('.cl-estado')).length;
  return {
    ancho: r.width, alto: r.height,
    rol: s.getAttribute('role'), nombre: s.getAttribute('aria-label'), oculta: s.getAttribute('aria-hidden'),
    rellenos: caminos.map((c) => c.getAttribute('fill')).filter(Boolean),
    trazo: caminos[1] ? caminos[1].getAttribute('stroke') : null,
    usaColorDelTexto: antes !== despues || caminos.some((c) => /currentColor/i.test(c.getAttribute('fill') || '') || /currentColor/i.test(c.getAttribute('stroke') || '')),
    escudos,
  };
})()`;

let nav: Navegador;

beforeAll(async () => {
  nav = await Navegador.abrir(9337);
  await nav.preparar();
  await nav.ancho(1440);
  await nav.ir(`${BASE}/ensayo/entrar?como=agomez&ir=%2Ftablero`, LISTO);
  await nav.evaluar("document.cookie = 'clover_panel_menu=abierto; path=/'");
  if (FOTOS) mkdirSync(CARPETA, { recursive: true });
});

afterAll(async () => {
  // Deja los datos de ejemplo como estaban (conserva las sesiones).
  await nav?.ir(`${BASE}/ensayo/reiniciar`).catch(() => undefined);
  nav?.cerrar();
});

const comprobar = (m: Insignia | null, { sola }: { sola: boolean }) => {
  expect(m, "la zona existe").not.toBeNull();
  if (!m) return;
  expect(m.ancho, "16 px de ancho").toBe(16);
  expect(m.alto, "16 px de alto").toBe(16);
  expect(m.usaColorDelTexto, "no hereda el color del texto").toBe(false);
  expect(m.rellenos.map((f) => f.toUpperCase()), "sello en Verde Trébol").toContain("#00B86B");
  expect(m.trazo?.toUpperCase(), "chulo en tinta").toBe("#000000");
  if (sola) {
    expect(m.rol).toBe("img");
    expect(m.nombre).toBe("Rifador verificado");
  } else {
    expect(m.oculta, "decorativa junto al texto").toBe("true");
  }
  expect(m.escudos, "ningún escudo en la zona").toBe(0);
};

describe("insignia de rifador verificado", () => {
  it("A3: en la fila de la cola (tabla densa, 16 px) y en el detalle de un rifador aprobado", async () => {
    // Escenario de ejemplo: aprueba a un rifador (acción real del repositorio).
    await nav.ir(`${BASE}/ensayo/escenario?nombre=a3-rifador-aprobado&como=agomez&ir=%2Fperfiles%3Fpestana%3Daprobados`, LISTO);
    await espera(300);
    const id = await nav.evaluar<string | null>(
      `(() => { const s = document.querySelector('table.cl-tabla tbody svg.cl-insignia-verificado'); const a = s && s.closest('tr').querySelector('a.px-fila-enlace'); return a ? new URL(a.href).searchParams.get('id') : null; })()`,
    );
    expect(id, "hay al menos un rifador aprobado con insignia en la cola").not.toBeNull();
    comprobar(await nav.evaluar<Insignia>(medir("table.cl-tabla tbody")), { sola: true });
    await nav.ir(`${BASE}/perfiles?pestana=aprobados&id=${id}`, LISTO);
    await espera(300);
    comprobar(await nav.evaluar<Insignia>(medir(".cl-detalle__cabeza")), { sola: true });
    if (FOTOS) await nav.foto(`${CARPETA}A03-aprobado.png`);
  });

  it("A4: en la ficha del rifador", async () => {
    await nav.ir(`${BASE}/rifas?id=RF-00170`, LISTO);
    await espera(300);
    comprobar(await nav.evaluar<Insignia>(medir(".cl-detalle")), { sola: true });
    if (FOTOS) {
      await nav.evaluar(`document.querySelector('.cl-detalle svg.cl-insignia-verificado').scrollIntoView({ block: 'center' })`);
      await nav.foto(`${CARPETA}A04-ficha-rifador.png`);
    }
  });

  it("A13: en el detalle, con su texto, y sola en la vista previa del video", async () => {
    await nav.ir(`${BASE}/videos`, LISTO);
    await espera(300);
    comprobar(await nav.evaluar<Insignia>(medir(".px-g3-vista__arriba")), { sola: true });
    const conTexto = await nav.evaluar<Insignia | null>(medir(".cl-detalle__cuerpo :not(.px-g3-vista__arriba) > .cl-verificado"));
    comprobar(conTexto, { sola: false });
    if (FOTOS) await nav.foto(`${CARPETA}A13-video.png`);
  });
});
