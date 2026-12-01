/**
 * Lecturas EN VIVO del repositorio «api» contra la API que ya corre (no la arranca,
 * no la reinicia, no siembra ni migra). SOLO LECTURAS: un guardián en `fetch` rechaza
 * cualquier escritura que no sea el ingreso de dos pasos o cerrar la sesión.
 * También compara las listas de motivos del panel con `GET /admin/motivos`.
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/vivo.config.mts probar-api
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearRepositorioApi, type RepositorioApi } from "../src/datos/api";
import type { ClavePersona, OpcionMotivo } from "../src/datos/tipos/comun";
import * as Operacion from "../src/datos/tipos/operacion";
import * as Dinero from "../src/datos/tipos/dinero";
import * as Moderacion from "../src/datos/tipos/moderacion";
import { Navegador, espera } from "./cdp.mts";
import { BASE_API, ingresarEnVivo } from "./vivo-sesion.mts";

const USUARIO = (process.env.CLOVER_VIVO_USUARIO ?? "jtorres") as ClavePersona;
const PANEL = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const CARPETA = fileURLToPath(new URL("../plan/vivo2/", import.meta.url));
const PERMITIDAS = new Set(["POST /acceso/panel/ingreso", "POST /acceso/panel/segundo-factor", "DELETE /acceso/sesiones/actual"]);

const informe: string[] = [];
const anotar = (t: string) => informe.push(t);
const escrituras: string[] = [];

const fetchGuardado: typeof fetch = async (entrada, init) => {
  const metodo = (init?.method ?? "GET").toUpperCase();
  const ruta = new URL(String(entrada)).pathname;
  if (metodo !== "GET") {
    if (!PERMITIDAS.has(`${metodo} ${ruta}`)) throw new Error(`Escritura bloqueada en la prueba en vivo: ${metodo} ${ruta}`);
    escrituras.push(`${metodo} ${ruta}`);
  }
  return fetch(entrada, init);
};

let repo: RepositorioApi;
let token = "";

beforeAll(async () => {
  repo = crearRepositorioApi("ensayo", { base: BASE_API, fetch: fetchGuardado, tokenDeLaPeticion: async () => token || null });
  const salud = await fetch(`${BASE_API}/salud`).then((r) => r.json() as Promise<{ estado?: string }>);
  if (salud.estado !== "ok") throw new Error(`La API no responde en ${BASE_API}`);
  token = await ingresarEnVivo(repo, USUARIO);
}, 60_000);

afterAll(async () => {
  if (token) await repo.salir(token);
  process.stdout.write(`\n── Lecturas en vivo contra ${BASE_API} (${USUARIO}) ──\n${informe.join("\n")}\nEscrituras hechas: ${escrituras.join(", ") || "ninguna"}\n`);
});

/** Listas de motivos del panel: todo `MOTIVOS_*` que sea una lista de opciones, y las de `MOTIVOS_DINERO`. */
function listasLocales(): Record<string, OpcionMotivo[]> {
  const salida: Record<string, OpcionMotivo[]> = {};
  const esLista = (v: unknown): v is OpcionMotivo[] =>
    Array.isArray(v) && v.every((x) => typeof (x as OpcionMotivo)?.codigo === "string" && typeof (x as OpcionMotivo)?.texto === "string");
  for (const m of [Operacion, Dinero, Moderacion] as Record<string, unknown>[]) {
    for (const [k, v] of Object.entries(m)) {
      if (!k.startsWith("MOTIVOS_")) continue;
      if (esLista(v)) salida[k] = v;
      else if (v && typeof v === "object") for (const [k2, v2] of Object.entries(v)) if (esLista(v2)) salida[`${k}.${k2}`] = v2;
    }
  }
  return salida;
}

describe(`en vivo · ${BASE_API}`, () => {
  it("sesión, entorno, pendientes y equipo", async () => {
    const s = await repo.sesion(token);
    anotar(`sesión · ${s?.persona.nombre} (${s?.persona.rolTexto}) · ${s?.permisos.length} permisos del servidor · entorno ${s?.entorno}`);
    expect(s?.persona.clave).toBe(USUARIO);
    const p = await repo.pendientes();
    anotar(`pendientes (GET /admin/pendientes) · A3 ${p.A3} · A4 ${p.A4} · A5 ${p.A5} · A6 ${p.A6}`);
    const e = await repo.equipo();
    anotar(`equipo (GET /admin/equipo) · ${e.map((x) => `${x.clave} (${x.rol})`).join(", ")}`);
  });

  it("A3–A6, bitácora y A11: lecturas", async () => {
    const a3 = await repo.colaPerfiles(token, { pestana: "todos" });
    anotar(`A3 · ${JSON.stringify(a3.pestanas)}`);
    const a4 = await repo.colaRevision(token, {});
    anotar(`A4 · ${JSON.stringify(a4.pestanas)} · ${a4.resumen.porRevisar} por revisar`);
    const a5 = await repo.colaAutorizaciones(token, { pestana: "autorizadas" });
    anotar(`A5 · ${JSON.stringify(a5.pestanas)} · autorizadas: ${a5.elementos.map((f) => f.id).join(", ")}`);
    expect(a5.pestanas.autorizadas).toBeGreaterThan(0);
    const a6 = await repo.colaSorteos(token, { pestana: "confirmados" });
    anotar(`A6 · ${JSON.stringify(a6.pestanas)} · correcciones ${a6.resumen.correcciones}`);
    const cal = await repo.calendarioSorteos(token, "2026-12");
    anotar(`A6 · calendario 2026-12 (GET /admin/sorteos/calendario): ${cal?.semanas.flat().filter((d) => d.sorteos && d.delMes).map((d) => `${d.fecha}×${d.sorteos}`).join(", ")}`);
    const b = await repo.bitacoraTabla(token, { porPagina: 3 });
    anotar(`A10 · ${b.ok ? `${b.valor.filas.total} registros · ${b.valor.filas.elementos.map((f) => `${f.id} ${f.responsable} «${f.accion}»`).join(" · ")}` : b.mensaje}`);
    const id = b.ok ? b.valor.filas.elementos[0]?.id : undefined;
    if (id) {
      const r = await repo.registroBitacora(token, id);
      anotar(`A10 · registro ${id}: ${r.ok ? `huella ${r.valor.huella.slice(0, 12)}…` : r.mensaje}`);
    }
    const i = await repo.integridadBitacora(token);
    anotar(`A10 · integridad: ${i.ok ? `${i.valor.integra ? "íntegra" : "ROTA"} · ${i.valor.eventos} eventos` : i.mensaje}`);
    const c = await repo.configuracion(token);
    anotar(`A11 · ${c.ok ? `ajustes ${c.valor.ajustes.map((a) => `${a.clave}=${a.valor}`).join(", ")} · equipo ${c.valor.equipo.length} · cambios pendientes ${c.valor.cambios.length}` : `${c.error} · ${c.mensaje}`}`);
  });

  it("listas de motivos: las del panel frente a GET /admin/motivos", async () => {
    const r = await repo.motivosApi(token);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const servidor = new Map<string, Map<string, string>>();
    for (const m of r.valor) {
      const l = servidor.get(m.lista) ?? new Map<string, string>();
      l.set(m.codigo, m.texto);
      servidor.set(m.lista, l);
    }
    anotar(`motivos · el servidor tiene ${servidor.size} listas y ${r.valor.length} opciones`);
    let iguales = 0;
    const distintas: string[] = [];
    for (const [nombre, opciones] of Object.entries(listasLocales())) {
      const candidatas = [...servidor].filter(([, l]) => opciones.every((o) => l.has(o.codigo)));
      // La más parecida: la que menos opciones de más tiene.
      const candidata = candidatas.sort((a, b) => a[1].size - b[1].size)[0];
      if (!candidata) {
        distintas.push(`${nombre}: sin lista equivalente (${opciones.map((o) => o.codigo).join(", ")})`);
        continue;
      }
      const [lista, l] = candidata;
      const textos = opciones.filter((o) => l.get(o.codigo) !== o.texto).map((o) => `${o.codigo} («${o.texto}» ≠ «${l.get(o.codigo)}»)`);
      const sobran = [...l.keys()].filter((k) => !opciones.some((o) => o.codigo === k));
      if (textos.length || sobran.length) distintas.push(`${nombre} ↔ ${lista}: ${textos.join("; ")}${sobran.length ? ` · el servidor suma ${sobran.join(", ")}` : ""}`);
      else iguales += 1;
    }
    anotar(`motivos · ${iguales} listas del panel iguales a las del servidor (códigos y textos)`);
    for (const d of distintas) anotar(`motivos · distinta: ${d}`);
  });

  it("captura de A5 «Autorizadas» (después del arreglo de la pestaña)", async () => {
    let nav: Navegador | null = null;
    try {
      mkdirSync(CARPETA, { recursive: true });
      nav = await Navegador.abrir(9342);
      await nav.preparar();
      await nav.enviar("Network.enable");
      await nav.ancho(1440, 900);
      await nav.enviar("Network.setCookie", { name: "clover_panel_sesion", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" });
      await nav.ir(`${PANEL}/autorizaciones?pestana=autorizadas&id=RF-00207`, "document.readyState === 'complete' && document.querySelector('main')");
      await espera(800);
      await nav.foto(`${CARPETA}a5-3-autorizadas.png`);
      anotar("captura plan/vivo2/a5-3-autorizadas.png");
    } catch (e) {
      anotar(`sin captura: ${(e as Error).message}`);
    } finally {
      nav?.cerrar();
    }
  });
});
