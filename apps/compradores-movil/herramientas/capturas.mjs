/**
 * Capturas de la app en Expo para web a 390 × 844 (teléfono emulado con el protocolo de Chrome).
 * Chrome sin ventana tiene un ancho mínimo de ventana; por eso se emula el dispositivo en lugar de
 * usar --window-size.
 *
 * Uso (con Expo para web corriendo en el 8101), desde apps/compradores-movil:
 *   node herramientas/capturas.mjs              # todas
 *   node herramientas/capturas.mjs C2 C4-100k   # algunas
 * Guarda en capturas/web/<nombre>.png (390 × 844 a 2x).
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://localhost:8101";
const PUERTO = 9333;
const SALIDA = join(dirname(fileURLToPath(import.meta.url)), "..", "capturas", "web");

export const RUTAS = [
  ["C18", "/intereses"],
  ["C17", "/descubrir"],
  ["C1", "/rifas"],
  ["C2", "/rifa/moto-yamaha-mt03"],
  ["C2-100k", "/rifa/carro-electrico-2027"],
  ["C3", "/rifa/moto-yamaha-mt03/garantias"],
  ["C4", "/numeros/moto-yamaha-mt03"],
  ["C4-100", "/numeros/portatil-14"],
  ["C4-100k", "/numeros/carro-electrico-2027"],
  ["C5", "/ingreso"],
  ["C8", "/compra/pendiente/fallo?motivo=vencida"],
  ["C9", "/boletos"],
  ["C10", "/boleto/b-0427"],
  ["C10-ganador", "/boleto/b-0058"],
  ["C11", "/rifa/nevera-samsung-400/resultado"],
  ["C11-no-ganador", "/rifa/televisor-55-4k/resultado"],
  ["C12", "/premio/b-0058"],
  ["C13", "/verificacion/b-0058"],
  ["C14", "/premio/b-0058/entrega"],
  ["C15", "/verificar"],
  ["C15-valido", "/verificar/CLV-0427-7KQ2"],
  ["C15-anulado", "/verificar/CLV-0311-9TX4"],
  ["C16", "/perfil/cuenta"],
  ["C16-reclamo", "/reclamo/nuevo"],
  ["C19", "/rifador/motos-del-valle"],
  ["C20", "/rifa/moto-yamaha-mt03/preguntas"],
  ["C21", "/perfil"],
  ["C21-editar", "/perfil/editar"],
  ["C22", "/comprador/andres-m"],
  ["C23", "/perfil/privacidad"],
  ["C24", "/mensajes"],
  ["C25", "/chat/c-motos-del-valle"],
  ["C26", "/grupo/g-moteros-medellin"],
  ["C27", "/grupo/nuevo"],
  ["C28", "/canal/canal-moto-yamaha-mt03"],
  ["C29", "/reportar?tipo=perfil&id=andres-m"],
  ["C30", "/asistente"],
];

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function conectar() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO}/json/list`);
      const paginas = await r.json();
      const p = paginas.find((x) => x.type === "page");
      if (p) return p.webSocketDebuggerUrl;
    } catch {
      /* Chrome aún arranca */
    }
    await esperar(500);
  }
  throw new Error("Chrome no abrió el puerto de depuración");
}

function cliente(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pendientes = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pendientes.has(m.id)) {
      const { ok, ko } = pendientes.get(m.id);
      pendientes.delete(m.id);
      if (m.error) ko(new Error(m.error.message));
      else ok(m.result);
    }
  });
  const abierto = new Promise((r) => ws.addEventListener("open", r));
  const enviar = async (method, params = {}) => {
    await abierto;
    return new Promise((ok, ko) => {
      const n = ++id;
      pendientes.set(n, { ok, ko });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  };
  return { enviar, cerrar: () => ws.close() };
}

/** Espera a que la app pinte texto y deje de cambiar. */
async function esperarPintado(c, maxMs = 90000) {
  const inicio = Date.now();
  let anterior = "";
  let estable = 0;
  while (Date.now() - inicio < maxMs) {
    const { result } = await c.enviar("Runtime.evaluate", { expression: "document.body ? document.body.innerText.length + ':' + document.body.innerText.slice(0,200) : ''", returnByValue: true });
    const v = String(result.value ?? "");
    const largo = Number.parseInt(v, 10) || 0;
    if (largo > 20 && v === anterior) {
      estable++;
      if (estable >= 3) return;
    } else estable = 0;
    anterior = v;
    await esperar(700);
  }
}

async function principal() {
  const pedidas = process.argv.slice(2);
  const lista = RUTAS.filter(([n]) => pedidas.length === 0 || pedidas.includes(n));
  mkdirSync(SALIDA, { recursive: true });
  const perfil = mkdtempSync(join(tmpdir(), "clover-capturas-"));
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, "about:blank"], { stdio: "ignore" });
  try {
    const c = cliente(await conectar());
    await c.enviar("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await c.enviar("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await c.enviar("Page.enable");
    await c.enviar("Runtime.enable");
    for (const [nombre, ruta] of lista) {
      await c.enviar("Page.navigate", { url: BASE + ruta });
      await esperarPintado(c);
      await esperar(1200);
      const { data } = await c.enviar("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(SALIDA, `${nombre}.png`), Buffer.from(data, "base64"));
      console.log(`${nombre.padEnd(16)} ok`);
    }
    c.cerrar();
  } finally {
    chrome.kill();
  }
}

principal().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
