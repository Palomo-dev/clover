/**
 * Capturas de los cambios de Coljuegos con datos de ejemplo (`next dev` en el 3103).
 *   node --experimental-strip-types herramientas/fotos-coljuegos.mts
 * Escribe en plan/coljuegos/. Al final devuelve los datos a la semilla.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Navegador, espera } from "./cdp.mts";

const BASE = "http://localhost:3103";
const CARPETA = fileURLToPath(new URL("../plan/coljuegos/", import.meta.url));
const LISTO = `document.readyState === 'complete' && (document.querySelector('nav[data-medido="si"]') || document.querySelector('.px-ingreso'))`;
const e = encodeURIComponent;

const FOTOS: { archivo: string; persona: string; ruta: string; escenario?: string; bajar?: string }[] = [
  { archivo: "A01-sesion-reemplazada", persona: "", ruta: "/ingreso?motivo=reemplazada" },
  { archivo: "A02-ventas-suspendidas", persona: "dcardenas", ruta: "/tablero", escenario: "a11-ventas-suspendidas" },
  { archivo: "A11-ventas-suspendidas", persona: "dcardenas", ruta: "/configuracion", escenario: "a11-ventas-suspendidas" },
  { archivo: "A04-fechas-y-numeros", persona: "agomez", ruta: "/rifas?id=RF-00170", bajar: "Estado de los números" },
  { archivo: "A05-dias-minimos", persona: "agomez", ruta: "/autorizaciones" },
  { archivo: "A06-proximo-a-reprogramar", persona: "agomez", ruta: "/sorteos?pestana=confirmados&id=RF-00314" },
  { archivo: "A06-boleteria", persona: "agomez", ruta: "/sorteos?id=RF-00163", bajar: "Boletería" },
  { archivo: "A07-gastos-y-timbre", persona: "crios", ruta: "/finanzas?pestana=derechos&id=RF-00158", bajar: "Liquidación de los derechos" },
  { archivo: "A08-premio-codigo-declaracion", persona: "agomez", ruta: "/entregas?id=RF-00149" },
  { archivo: "A08-codigo-enmascarado", persona: "crios", ruta: "/entregas?id=RF-00149", bajar: "Código" },
  { archivo: "A09-ingreso-bloqueado", persona: "agomez", ruta: "/reclamos?pestana=alertas&segmento=cerrados&id=CS-0414" },
  { archivo: "A09-datos-del-jugador", persona: "agomez", ruta: "/reclamos?id=CS-0418", bajar: "Datos del jugador" },
  { archivo: "A10-eventos-por-usuario", persona: "agomez", ruta: "/bitacora?usuario_codigo=US-104871&evento=compra" },
  { archivo: "A12-estados-de-los-numeros", persona: "fiscal.01", ruta: "/fiscalizacion/rifas?id=RF-00144" },
];

mkdirSync(CARPETA, { recursive: true });
const nav = await Navegador.abrir(9339);
try {
  await nav.preparar();
  await nav.ancho(1440, 900);
  for (const f of FOTOS) {
    await nav.ir(`${BASE}/ensayo/reiniciar`);
    const url = f.escenario
      ? `${BASE}/ensayo/escenario?nombre=${f.escenario}&como=${f.persona}&ir=${e(f.ruta)}`
      : f.persona
        ? `${BASE}/ensayo/entrar?como=${f.persona}&ir=${e(f.ruta)}`
        : `${BASE}${f.ruta}`;
    if (!f.persona) await nav.evaluar("document.cookie = 'clover_panel_sesion=; Max-Age=0; path=/'");
    await nav.evaluar("document.cookie = 'clover_panel_menu=abierto; path=/'");
    await nav.ir(url, LISTO);
    await espera(600);
    if (f.bajar) {
      await nav.evaluar(`(() => { const t = ${JSON.stringify(f.bajar)}; const el = [...document.querySelectorAll('main h2, main h3, main dt, main p, main span')].find((x) => x.textContent.trim().startsWith(t)); if (el) el.scrollIntoView({ block: 'start' }); })()`);
      await espera(300);
    }
    await nav.foto(`${CARPETA}${f.archivo}.png`);
    console.warn(`captura ${f.archivo}`);
  }
  await nav.ir(`${BASE}/ensayo/reiniciar`);
} finally {
  nav.cerrar();
}
