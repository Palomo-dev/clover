/**
 * Ayudantes para manejar la app en Expo para web con Chrome sin ventana y el protocolo de depuración:
 * teléfono emulado de 390 × 844, tocar por texto o etiqueta, escribir, esperar texto y capturar.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function conectar(puerto) {
  for (let i = 0; i < 60; i++) {
    try {
      const paginas = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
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
    if (!m.id && api.alEvento) api.alEvento(m);
    if (m.id && pendientes.has(m.id)) {
      const { ok, ko } = pendientes.get(m.id);
      pendientes.delete(m.id);
      if (m.error) ko(new Error(m.error.message));
      else ok(m.result);
    }
  });
  const abierto = new Promise((r) => ws.addEventListener("open", r));
  const api = {
    alEvento: null,
    enviar: async (method, params = {}) => {
      await abierto;
      return new Promise((ok, ko) => {
        const n = ++id;
        pendientes.set(n, { ok, ko });
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    },
    cerrar: () => ws.close(),
  };
  return api;
}

export async function abrirNavegador({ base = "http://localhost:8101", salida, puerto = 9334 } = {}) {
  mkdirSync(salida, { recursive: true });
  const perfil = mkdtempSync(join(tmpdir(), "clover-cdp-"));
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, "about:blank"], { stdio: "ignore" });
  const c = cliente(await conectar(puerto));
  await c.enviar("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.enviar("Page.enable");
  await c.enviar("Runtime.enable");
  const errores = [];
  await c.enviar("Log.enable");
  c.alEvento = (m) => {
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) {
      errores.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 400)}`);
    }
    if (m.method === "Runtime.exceptionThrown") errores.push(`excepción: ${m.params.exceptionDetails.exception?.description?.slice(0, 400)}`);
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errores.push(`red: ${m.params.entry.text} ${m.params.entry.url ?? ""}`.slice(0, 300));
  };
  const evaluar = async (expresion) => {
    const r = await c.enviar("Runtime.evaluate", { expression: expresion, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description ?? ""));
    return r.result.value;
  };
  const texto = () => evaluar("document.body ? document.body.innerText : ''");

  const api = {
    /** Cliente del protocolo, para eventos que no cubren los ayudantes (p. ej. mantener presionado). */
    cdp: c,
    errores,
    evaluar,
    texto,
    async ir(ruta) {
      await c.enviar("Page.navigate", { url: base + ruta });
      await esperar(1500);
    },
    /** Espera a que aparezca un texto (o una expresión regular) en la página. */
    async esperarTexto(patron, maxMs = 90000) {
      const inicio = Date.now();
      while (Date.now() - inicio < maxMs) {
        const t = await texto().catch(() => "");
        if (typeof patron === "string" ? t.includes(patron) : patron.test(t)) return t;
        await esperar(700);
      }
      throw new Error(`No apareció «${patron}» en ${maxMs / 1000} s. Texto: ${(await texto()).slice(0, 400)}`);
    },
    /** Lista los controles visibles (para explorar una pantalla). */
    async controles() {
      return evaluar(`[...document.querySelectorAll('[role=button],[role=tab],[role=checkbox],[role=radio],[role=link],input,textarea,a')]
        .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
        .map(e => (e.getAttribute('role') || e.tagName) + ' | ' + (e.getAttribute('aria-label') || '') + ' | ' + (e.innerText || e.placeholder || '').replace(/\\s+/g,' ').slice(0,60))`);
    },
    /** Toca el primer control visible cuya etiqueta o texto coincide (texto exacto o expresión regular). */
    async tocar(patron, { indice = 0 } = {}) {
      const fuente = typeof patron === "string" ? JSON.stringify(patron) : patron.toString();
      const punto = await evaluar(`(() => {
        const p = ${fuente};
        const coincide = (s) => typeof p === 'string' ? s.trim() === p || s.trim().startsWith(p) : p.test(s);
        const todos = [...document.querySelectorAll('[role=button],[role=tab],[role=checkbox],[role=radio],[role=link],[role=switch],a,button')]
          .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
          .filter(e => coincide(e.getAttribute('aria-label') || '') || coincide((e.innerText || '').replace(/\\s+/g,' ')));
        const e = todos[${indice}];
        if (!e) return null;
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!punto) throw new Error(`No encontré un control «${patron}». Controles: ${(await api.controles()).join(" || ").slice(0, 1500)}`);
      await esperar(300);
      for (const type of ["mousePressed", "mouseReleased"]) {
        await c.enviar("Input.dispatchMouseEvent", { type, x: punto.x, y: punto.y, button: "left", clickCount: 1 });
      }
      await esperar(900);
    },
    /** Escribe en el campo cuya etiqueta coincide (borra antes lo que tenga). */
    async escribir(etiqueta, valor) {
      const ok = await evaluar(`(() => {
        const e = [...document.querySelectorAll('input,textarea')].find(x => (x.getAttribute('aria-label') || '').startsWith(${JSON.stringify(etiqueta)}) || (x.placeholder || '').startsWith(${JSON.stringify(etiqueta)}));
        if (!e) return false;
        e.scrollIntoView({ block: 'center' }); e.focus(); e.select && e.select(); return true;
      })()`);
      if (!ok) throw new Error(`No encontré el campo «${etiqueta}». Controles: ${(await api.controles()).join(" || ").slice(0, 1500)}`);
      await c.enviar("Input.insertText", { text: valor });
      await esperar(500);
    },
    async capturar(nombre) {
      await esperar(800);
      const { data } = await c.enviar("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(salida, `${nombre}.png`), Buffer.from(data, "base64"));
      console.log(`captura ${nombre}`);
    },
    async cerrar() {
      c.cerrar();
      chrome.kill();
    },
  };
  return api;
}
