/**
 * Capturas de la app en Expo para web a 390 × 844 (teléfono emulado con el protocolo de Chrome).
 * Chrome sin ventana tiene un ancho mínimo de ventana; por eso se emula el dispositivo en lugar de
 * usar --window-size.
 *
 * Uso (con Expo para web corriendo en el 8104, o el que diga la variable BASE), desde apps/compradores-movil:
 *   node herramientas/capturas.mjs              # todas
 *   node herramientas/capturas.mjs C2 C4-100k   # algunas
 * Guarda en capturas/web/<nombre>.png (390 × 844 a 2x).
 *
 * El tercer dato de una ruta son los toques antes de la foto: el texto o la etiqueta de lo que se toca
 * (si empieza por «~» basta con que lo contenga) o «campo=valor» para escribir.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = process.env.BASE ?? "http://localhost:8104";
const PUERTO = Number(process.env.PUERTO ?? 9333);
const SALIDA = join(dirname(fileURLToPath(import.meta.url)), "..", "capturas", process.env.CARPETA ?? "web");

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
  /* Pantallas secundarias */
  ["C3-comprobante", "/rifa/carro-electrico-2027/garantias/carro-electrico-2027-poliza"],
  ["C13-camara", "/verificacion/b-0058/camara"],
  ["C13-selfie", "/verificacion/b-0058/selfie"],
  ["C15-escaner", "/verificar/escaner"],
  ["C16-permiso", "/notificaciones/permiso"],
  ["C18-editar", "/perfil/intereses"],
  ["C26-miembros", "/grupo/g-moteros-medellin/miembros"],
  ["C26-rifas", "/grupo/g-moteros-medellin/rifas"],
  /* Compra completa y lo que se abre encima */
  ["C1-filtros", "/rifas", ["~Filtr"]],
  ["C4-elegidos", "/numeros/moto-yamaha-mt03", ["~, disponible", "~, disponible"]],
  ["C6", "/numeros/moto-yamaha-mt03", ["~, disponible", "~Reservar 1 número"]],
  ["C6-medios", "/numeros/moto-yamaha-mt03", ["~, disponible", "~Reservar 1 número", "~Pasarela|Elige cómo pagar|Cambiar"]],
  ["C6-pasarela", "/numeros/moto-yamaha-mt03", ["~, disponible", "~Reservar 1 número", "~Pagar $"]],
  ["C7", "/numeros/moto-yamaha-mt03", ["~, disponible", "~Reservar 1 número", "~Pagar $", "~Pagar $"]],
  ["C10-opciones", "/boleto/b-0427", ["Guardar o compartir"]],
  ["C14-fecha", "/premio/b-0058/entrega", ["Otra fecha"]],
  ["C17-info", "/descubrir", ["~Video de la rifa"]],
  ["C17-mas", "/descubrir", ["~Video de la rifa", "Más"]],
  ["C19-verificado", "/rifador/motos-del-valle", ["~Rifador verificado por Clover"]],
  ["C20-preguntar", "/rifa/moto-yamaha-mt03/preguntas", ["Hacer una pregunta", "Tu pregunta=¿La moto trae garantía de fábrica?"]],
  ["C24-nuevo", "/mensajes", ["Nuevo mensaje"]],
  ["C25-menu", "/chat/c-motos-del-valle", ["Más opciones"]],
  ["C30-compra", "/asistente", ["Mensaje=¿Está libre el 0426?", "Enviar"]],
  ["C30-pago", "/asistente", ["Mensaje=¿Está libre el 0426?", "Enviar", "Sí, reservar"]],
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

/** Busca lo que se toca por su etiqueta o su texto; devuelve el centro del último que coincide a la vista. */
const BUSCAR = `(q) => {
  const parcial = q.startsWith("~");
  const opciones = (parcial ? q.slice(1) : q).split("|");
  const sirve = (t) => t && opciones.some((o) => (parcial ? t.includes(o) : t === o));
  const lista = [...document.querySelectorAll("[role],input,textarea,button,a,[tabindex]")].filter((e) => {
    if (e.getAttribute("aria-disabled") === "true" || e.closest('[aria-hidden="true"]')) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) return false;
    return sirve(e.getAttribute("aria-label")) || sirve((e.innerText || "").trim());
  });
  const vistos = lista.filter((e) => {
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const arriba = document.elementFromPoint(x, y);
    return arriba && (e.contains(arriba) || arriba.contains(e));
  });
  const interactivos = vistos.filter((e) => /button|link|checkbox|tab|radio|textbox/.test(e.getAttribute("role") || "") || /INPUT|TEXTAREA|BUTTON|A/.test(e.tagName));
  const e = (interactivos.length ? interactivos : vistos)[parcial && q.includes("disponible") ? Math.min(7, vistos.length - 1) : (interactivos.length ? interactivos : vistos).length - 1];
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}`;

async function tocar(c, paso) {
  const i = paso.startsWith("~") ? -1 : paso.indexOf("=");
  const objetivo = i > 0 ? paso.slice(0, i) : paso;
  for (let n = 0; n < 20; n++) {
    const { result } = await c.enviar("Runtime.evaluate", { expression: `(${BUSCAR})(${JSON.stringify(objetivo)})`, returnByValue: true });
    if (result.value) {
      const { x, y } = result.value;
      for (const type of ["mousePressed", "mouseReleased"]) await c.enviar("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await esperar(300);
      if (i > 0) await c.enviar("Input.insertText", { text: paso.slice(i + 1) });
      await esperar(1100);
      return true;
    }
    await esperar(400);
  }
  return false;
}

async function principal() {
  const pedidas = process.argv.slice(2);
  const lista = RUTAS.filter(([n]) => pedidas.length === 0 || pedidas.includes(n));
  mkdirSync(SALIDA, { recursive: true });
  const perfil = mkdtempSync(join(tmpdir(), "clover-capturas-"));
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, "about:blank"], { stdio: "ignore" });
  try {
    const c = cliente(await conectar());
    await c.enviar("Emulation.setDeviceMetricsOverride", { width: 390, height: Number(process.env.ALTO ?? 844), deviceScaleFactor: 2, mobile: true });
    await c.enviar("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await c.enviar("Page.enable");
    await c.enviar("Runtime.enable");
    for (const [nombre, ruta, pasos = []] of lista) {
      await c.enviar("Page.navigate", { url: BASE + ruta });
      await esperarPintado(c);
      await esperar(1200);
      let falta = null;
      for (const paso of pasos) if (!falta && !(await tocar(c, paso))) falta = paso;
      if (pasos.length > 0) await esperar(900);
      const { data } = await c.enviar("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(SALIDA, `${nombre}.png`), Buffer.from(data, "base64"));
      console.log(`${nombre.padEnd(16)} ${falta ? `no encontró «${falta}»` : "ok"}`);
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
