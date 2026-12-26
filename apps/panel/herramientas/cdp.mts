/**
 * Cliente mínimo del protocolo de depuración de Chrome (CDP), sin dependencias:
 * lanza el Chrome instalado sin interfaz y lo maneja por WebSocket (Node 22).
 * Lo usan las pruebas de anchos (`anchos.test.mts`). Solo para desarrollo.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const CHROME = process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Pendiente {
  resolver: (v: unknown) => void;
  rechazar: (e: Error) => void;
}

export class Navegador {
  private ws!: WebSocket;
  private id = 0;
  private pendientes = new Map<number, Pendiente>();
  private oyentes = new Map<string, ((p: unknown) => void)[]>();

  private readonly proceso: ChildProcess;
  private readonly perfil: string;

  // Sin propiedades en el constructor: así el archivo también corre con
  // `node --experimental-strip-types`.
  private constructor(proceso: ChildProcess, perfil: string) {
    this.proceso = proceso;
    this.perfil = perfil;
  }

  static async abrir(puerto = 9333): Promise<Navegador> {
    const perfil = mkdtempSync(join(tmpdir(), "clover-anchos-"));
    const proceso = spawn(
      CHROME,
      ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, "about:blank"],
      { stdio: "ignore" },
    );
    const n = new Navegador(proceso, perfil);
    for (let i = 0; i < 100; i++) {
      try {
        const lista = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
        const pagina = lista.find((t) => t.type === "page");
        if (pagina) {
          await n.conectar(pagina.webSocketDebuggerUrl);
          return n;
        }
      } catch {
        // Chrome todavía arranca.
      }
      await espera(200);
    }
    n.cerrar();
    throw new Error("Chrome no abrió el puerto de depuración");
  }

  private conectar(url: string): Promise<void> {
    return new Promise((resolver, rechazar) => {
      this.ws = new WebSocket(url);
      this.ws.onopen = () => resolver();
      this.ws.onerror = () => rechazar(new Error("No pude conectarme a Chrome"));
      this.ws.onmessage = (ev) => {
        const m = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string }; method?: string; params?: unknown };
        if (m.id !== undefined) {
          const p = this.pendientes.get(m.id);
          this.pendientes.delete(m.id);
          if (m.error) p?.rechazar(new Error(m.error.message));
          else p?.resolver(m.result);
        } else if (m.method) {
          for (const f of this.oyentes.get(m.method) ?? []) f(m.params);
        }
      };
    });
  }

  enviar<T = unknown>(metodo: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method: metodo, params }));
    return new Promise<T>((resolver, rechazar) => this.pendientes.set(id, { resolver: resolver as (v: unknown) => void, rechazar }));
  }

  private una(evento: string, ms = 60_000): Promise<void> {
    return new Promise((resolver, rechazar) => {
      const t = setTimeout(() => rechazar(new Error(`Tiempo agotado esperando ${evento}`)), ms);
      const lista = this.oyentes.get(evento) ?? [];
      const f = () => {
        clearTimeout(t);
        this.oyentes.set(evento, (this.oyentes.get(evento) ?? []).filter((x) => x !== f));
        resolver();
      };
      this.oyentes.set(evento, [...lista, f]);
    });
  }

  async preparar(): Promise<void> {
    await this.enviar("Page.enable");
    await this.enviar("Runtime.enable");
  }

  async ancho(ancho: number, alto = 900): Promise<void> {
    await this.enviar("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
  }

  /** Navega y espera a que cargue y React hidrate (hasta que `listo` sea verdadero). */
  async ir(url: string, listo = "document.readyState === 'complete'"): Promise<void> {
    const carga = this.una("Page.loadEventFired");
    await this.enviar("Page.navigate", { url });
    await carga;
    for (let i = 0; i < 100; i++) {
      if (await this.evaluar<boolean>(`Boolean(${listo})`)) return;
      await espera(150);
    }
    throw new Error(`La página no quedó lista: ${url}`);
  }

  async evaluar<T>(expresion: string): Promise<T> {
    const r = await this.enviar<{ result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }>("Runtime.evaluate", {
      expression: expresion,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) throw new Error(`Error en la página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** Tecla real (no un evento sintético), para probar el uso con teclado. */
  async tecla(tecla: "Enter" | "Tab" | " "): Promise<void> {
    const codigo = tecla === "Enter" ? 13 : tecla === "Tab" ? 9 : 32;
    const base = { key: tecla, code: tecla === " " ? "Space" : tecla, windowsVirtualKeyCode: codigo };
    await this.enviar("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: tecla === "Enter" ? "\r" : tecla === " " ? " " : undefined });
    await this.enviar("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  }

  async raton(x: number, y: number, tipo: "mouseMoved" | "mousePressed" | "mouseReleased" = "mouseMoved"): Promise<void> {
    await this.enviar("Input.dispatchMouseEvent", { type: tipo, x, y, button: tipo === "mouseMoved" ? "none" : "left", clickCount: 1 });
  }

  async clic(x: number, y: number): Promise<void> {
    await this.raton(x, y, "mousePressed");
    await this.raton(x, y, "mouseReleased");
  }

  async foto(archivo: string): Promise<void> {
    const r = await this.enviar<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(archivo, Buffer.from(r.data, "base64"));
  }

  cerrar(): void {
    try {
      this.ws?.close();
    } catch {
      // ya cerrado
    }
    this.proceso.kill();
    try {
      rmSync(this.perfil, { recursive: true, force: true });
    } catch {
      // Chrome puede tardar en soltar el perfil; queda en la carpeta temporal.
    }
  }
}

export { espera };
