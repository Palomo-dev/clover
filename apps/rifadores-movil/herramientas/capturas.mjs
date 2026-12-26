/**
 * Capturas de la app en Expo para web a 390 × 844, con los estados del recorrido (src/flujos/fN/recorrido.ts).
 * Uso, con la app en el puerto 8102 (o el que diga BASE), desde apps/rifadores-movil:
 *   node herramientas/capturas.mjs --lista           # número, código y nombre de cada estado
 *   node herramientas/capturas.mjs 1 2 40-52 R14     # por número, tramo o código
 *   ENTERA=1 node herramientas/capturas.mjs 25       # el alto completo del contenido
 *   node herramientas/capturas.mjs "x:/ruta?a=1>Texto que se toca>campo=valor"   # una ruta suelta con toques
 * Guarda en capturas/nuevo/<número>.png (o en la carpeta CARPETA). Para varias a la vez, cambia PUERTO.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = process.env.BASE ?? "http://localhost:8102";
const PUERTO = Number(process.env.PUERTO ?? 9333);
const SALIDA = join(dirname(fileURLToPath(import.meta.url)), "..", "capturas", process.env.CARPETA ?? "nuevo");

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Los estados salen de los recorridos: «codigo», «nombre» y «ruta», en orden. */
export const ESTADOS = ["f4", "f5", "f6", "f7"].flatMap((f) =>
  [...readFileSync(join(RAIZ, "src", "flujos", f, "recorrido.ts"), "utf8").matchAll(/codigo:\s*"([^"]+)",\s*nombre:\s*"([^"]+)",\s*ruta:\s*["`]([^"`]+)["`]/g)].map((m) => ({ flujo: f, codigo: m[1], nombre: m[2], ruta: m[3] })),
).map((e, i) => ({ numero: String(i + 1).padStart(3, "0"), ...e }));

function elegir(pedidas) {
  if (pedidas.length === 0) return ESTADOS.map((e) => [e.numero, e.ruta]);
  return pedidas.flatMap((p) => {
    if (p.includes(":/")) {
      const [cabeza, ...pasos] = p.split(">");
      const c = cabeza.indexOf(":/");
      return [[cabeza.slice(0, c), cabeza.slice(c + 1), pasos]];
    }
    const tramo = p.match(/^(\d+)(?:-(\d+))?$/);
    if (tramo) return ESTADOS.slice(Number(tramo[1]) - 1, Number(tramo[2] ?? tramo[1])).map((e) => [e.numero, e.ruta]);
    return ESTADOS.filter((e) => e.codigo === p).map((e) => [e.numero, e.ruta]);
  });
}

/** RITMO=0.4 acorta las esperas: solo con la app compilada, que abre de inmediato. */
const RITMO = Number(process.env.RITMO ?? 1);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms * RITMO));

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
  if (!e) {
    // Está más abajo o tapado por la barra: se trae al centro y se busca otra vez.
    const fuera = [...document.querySelectorAll("[role],input,textarea,button,a,[tabindex]")].filter((o) => o.getAttribute("aria-disabled") !== "true" && !o.closest('[aria-hidden="true"]') && (sirve(o.getAttribute("aria-label")) || sirve((o.innerText || "").trim())));
    if (fuera.length) fuera[fuera.length - 1].scrollIntoView({ block: "center" });
    return null;
  }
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
  if (pedidas[0] === "--lista") return ESTADOS.forEach((e) => console.log(`${e.numero} ${e.flujo} ${e.codigo.padEnd(6)} ${e.nombre}  ${e.ruta}`));
  const lista = elegir(pedidas);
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
      if (process.env.ENTERA) {
        // El contenido se desplaza dentro de la app: se agranda la ventana hasta que quepa.
        const { result } = await c.enviar("Runtime.evaluate", { expression: "Math.max(0, ...[...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight - e.clientHeight))", returnByValue: true });
        await c.enviar("Emulation.setDeviceMetricsOverride", { width: 390, height: Math.min(4200, 844 + Math.ceil(result.value ?? 0)), deviceScaleFactor: 2, mobile: true });
        await esperar(500);
      }
      const { data } = await c.enviar("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(SALIDA, `${nombre}.png`), Buffer.from(data, "base64"));
      if (process.env.ENTERA) await c.enviar("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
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
