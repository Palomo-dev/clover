/**
 * Lecturas EN VIVO de la tercera ronda: parámetros, festivos, A7 (finanzas), A8 (entregas)
 * y A6 «ganador no vendido». SOLO LECTURAS: el guardián en `fetch` rechaza cualquier escritura
 * que no sea el ingreso de dos pasos o cerrar la sesión. No imprime contraseñas, códigos ni tokens.
 *
 *   CLOVER_VIVO_USUARIO=dcardenas node ../../node_modules/vitest/vitest.mjs run -c herramientas/vivo.config.mts dinero
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearRepositorioApi, type RepositorioApi } from "../src/datos/api";
import type { ClavePersona } from "../src/datos/tipos/comun";
import { BASE_API, ingresarEnVivo } from "./vivo-sesion.mts";

const USUARIO = (process.env.CLOVER_VIVO_USUARIO ?? "dcardenas") as ClavePersona;
const PERMITIDAS = new Set(["POST /acceso/panel/ingreso", "POST /acceso/panel/segundo-factor", "DELETE /acceso/sesiones/actual"]);
const informe: string[] = [];
const anotar = (t: string) => informe.push(t);
const escrituras: string[] = [];
const fallos: string[] = [];

const fetchGuardado: typeof fetch = async (entrada, init) => {
  const metodo = (init?.method ?? "GET").toUpperCase();
  const url = new URL(String(entrada));
  if (metodo !== "GET") {
    if (!PERMITIDAS.has(`${metodo} ${url.pathname}`)) throw new Error(`Escritura bloqueada en la prueba en vivo: ${metodo} ${url.pathname}`);
    escrituras.push(`${metodo} ${url.pathname}`);
  }
  const r = await fetch(entrada, init);
  if (r.status >= 500) fallos.push(`${r.status} ${metodo} ${url.pathname}${url.search}`);
  return r;
};

let repo: RepositorioApi;
let token = "";

beforeAll(async () => {
  repo = crearRepositorioApi("ensayo", { base: BASE_API, fetch: fetchGuardado, tokenDeLaPeticion: async () => token || null, cacheSegundos: 0 });
  token = await ingresarEnVivo(repo, USUARIO);
}, 60_000);

afterAll(async () => {
  if (token) await repo.salir(token);
  process.stdout.write(
    `\n── Ronda 3 en vivo contra ${BASE_API} (${USUARIO}) ──\n${informe.join("\n")}\n` +
      `Respuestas 5xx: ${fallos.join(" · ") || "ninguna"}\nEscrituras hechas: ${escrituras.join(", ") || "ninguna"}\n`,
  );
});

describe(`ronda 3 en vivo · ${BASE_API}`, () => {
  it("parámetros y festivos", async () => {
    const p = await repo.parametros();
    anotar(`parámetros · ${Object.keys(p).length} claves · ${Object.values(p).map((x) => `${x.clave}=${JSON.stringify(x.valor)} (${x.fuente})`).join(" · ")}`);
    const faltan = ["cierre_ventas_regla", "cierre_ventas_hora", "plazo_reclamo_premio_meses", "ventas_suspendidas", "declaracion_jurada_dias_habiles", "gastos_administracion_pb", "timbre_pb", "timbre_umbral_uvt", "uvt_valor"].filter((k) => !(k in p));
    anotar(`parámetros · faltan en la API: ${faltan.join(", ") || "ninguno"}`);
    const f = await repo.festivos();
    anotar(`festivos · ${f.length} fechas · primeras: ${f.slice(0, 3).map((x) => `${x.fecha} ${x.nombre}`).join(" · ")}`);
    expect(Object.keys(p).length).toBeGreaterThan(0);
  });

  it("A7 · finanzas: encabezado, pestañas y detalles", async () => {
    for (const pestana of ["conciliacion", "desembolsos", "devoluciones", "contracargos", "derechos"] as const) {
      const r = await repo.colaFinanzas(token, { pestana });
      if (!r.ok) {
        anotar(`A7 · ${pestana}: ${r.error} · ${r.mensaje}`);
        continue;
      }
      const filas = "filas" in r.valor ? r.valor.filas : undefined;
      anotar(`A7 · ${pestana}: ${filas ? `${filas.total} filas` : "sin filas"}${pestana === "conciliacion" ? ` · encabezado ${JSON.stringify(r.valor.resumen)}` : ""}`);
      if (r.valor.pestana === "conciliacion") {
        const id = r.valor.filas.elementos[0]?.rifa.id;
        if (id) {
          const d = await repo.detalleConciliacion(token, id);
          anotar(`A7 · conciliación ${id}: ${d.ok ? `${d.valor.estado} · diferencia ${d.valor.diferencia} · ${d.valor.lista.length} partidas` : d.mensaje}`);
        }
      }
    }
    const ret = await repo.colaFinanzas(token, { pestana: "desembolsos", segmento: "retenidos" });
    anotar(`A7 · desembolsos retenidos: ${ret.ok && ret.valor.pestana === "desembolsos" ? `${ret.valor.filas.total} · ${ret.valor.filas.elementos.map((f) => `${f.movimiento} ${f.rifa.id} ${f.estado}`).join(", ")}` : !ret.ok ? `${ret.error} · ${ret.mensaje}` : ""}`);
    const mv = ret.ok && ret.valor.pestana === "desembolsos" ? ret.valor.filas.elementos[0]?.movimiento : undefined;
    if (mv) {
      const d = await repo.detalleDesembolso(token, mv);
      anotar(`A7 · desembolso ${mv}: ${d.ok ? `${d.valor.estado} · neto ${d.valor.liquidacion.neto} · cuenta ${d.valor.cuenta?.terminacion ?? "—"} · aprobaciones ${d.valor.aprobacionesRequeridas}` : `${d.error} · ${d.mensaje}`}`);
    }
  });

  it("A8 · entregas", async () => {
    const r = await repo.colaEntregas(token, { pestana: "pendientes" });
    anotar(`A8 · cola: ${r.ok ? `${JSON.stringify(r.valor.resumen)} · ${r.valor.filas.elementos.map((f) => `${f.rifa.id} ${f.estado}`).join(", ")}` : `${r.error} · ${r.mensaje}`}`);
    const id = r.ok ? r.valor.filas.elementos[0]?.rifa.id : undefined;
    if (id) {
      const d = await repo.detalleEntrega(token, id);
      anotar(`A8 · detalle ${id}: ${d.ok ? `${d.valor.estado} · ${d.valor.documentos.length} documentos` : d.mensaje}`);
    }
  });

  it("A6 · ganador no vendido («Próximo a reprogramar»)", async () => {
    const cola = await repo.colaSorteos(token, { pestana: "proximos" });
    const pend = await repo.colaSorteos(token, { pestana: "pendientes" });
    const candidatas = [...cola.elementos, ...pend.elementos].filter((f) => f.falta?.tipo === "reprogramar").map((f) => f.id);
    anotar(`A6 · filas con «reprogramar»: ${candidatas.join(", ") || "ninguna"}`);
    for (const id of new Set([...candidatas, "RF-00243", "RF-00244"])) {
      const d = await repo.detalleSorteo(token, id);
      anotar(`A6 · ${id}: ${d ? `falta ${JSON.stringify(d.falta)} · ganador ${JSON.stringify(d.ganador ?? null)} · reprogramación ${JSON.stringify(d.reprogramacion ?? null)}` : "sin detalle"}`);
    }
  });
});
