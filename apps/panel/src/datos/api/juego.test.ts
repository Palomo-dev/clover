/** Juego responsable contra el servidor: lo que se lee, lo que se manda y cómo se escriben las reglas de cada país. */
import { beforeEach, describe, expect, it } from "vitest";
import { dinero, pedidoEnPalabras, rangoRegla, sePuedeCambiar, valorRegla } from "@/locales/servidor/juego-reglas";
import { periodoInforme } from "@/locales/servidor/juego-periodo";
import { crearRepositorioApi, type RepositorioApi } from "./index";
import { filaExclusion, reglasDe } from "./juego";
import { pedidoDe } from "./respaldos";

const T = "token-de-prueba";
const AHORA = "2026-12-26T10:00:00-05:00";
let llamadas: { metodo: string; ruta: string; consulta: Record<string, string>; cuerpo: unknown }[];
let rutas: Map<string, unknown>;
let repo: RepositorioApi;
const con = (permisos: string[]) =>
  rutas.set("GET /usuarios/yo", { id: "u-1", codigo: "US-200001", nombres: "Valentina", apellidos: "Ortiz", nombre_publico: "Valentina O.", roles: ["cumplimiento"], permisos, solo_lectura: false, usuario_panel: "vortiz" });

beforeEach(() => {
  llamadas = [];
  rutas = new Map<string, unknown>([["GET /entorno", { entorno: "ensayo", es_ensayo: true, hora_servidor: AHORA }]]);
  repo = crearRepositorioApi("ensayo", {
    base: "http://api.prueba",
    tokenDeLaPeticion: async () => T,
    fetch: async (entrada, init) => {
      const url = new URL(String(entrada));
      const clave = `${init?.method ?? "GET"} ${url.pathname}`;
      llamadas.push({ metodo: init?.method ?? "GET", ruta: url.pathname, consulta: Object.fromEntries(url.searchParams), cuerpo: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      const hay = rutas.has(clave);
      return new Response(JSON.stringify(hay ? rutas.get(clave) : { error: { codigo: "NO_ENCONTRADO", mensaje: "No encontramos lo que buscas.", detalles: {} } }), { status: hay ? 200 : 404, headers: { "Content-Type": "application/json" } });
    },
  });
});

const EX = { codigo: "CLV-AE-00031", usuario: "US-104233", origen: "app", origen_texto: "La activó en la app", estado: "activa", plazo: "sin_fecha", plazo_texto: "sin fecha", desde: AHORA, hasta: null, cumplida: false };

describe("lecturas", () => {
  it("sin el permiso no llama a la sección", async () => {
    con(["finanzas.ver"]);
    expect(await repo.resumenJuego(T)).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(await repo.autoexclusion(T, "CLV-AE-00031")).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(llamadas.some((l) => l.ruta.startsWith("/admin/juego"))).toBe(false);
  });

  it("sin fecha no inventa cuándo termina, y un estado desconocido sigue activo", () => {
    expect(filaExclusion(EX)).not.toHaveProperty("hasta");
    expect(filaExclusion({ ...EX, estado: "raro" }).estado).toBe("activa");
  });

  it("la lista manda el segmento y la búsqueda", async () => {
    con(["juego.ver"]);
    rutas.set("GET /admin/juego/autoexclusiones", { items: [EX], total: 1, pagina: 1 });
    expect(await repo.autoexclusiones(T, { segmento: "regresos", busqueda: "US-1" })).toMatchObject({ ok: true, valor: { total: 1, elementos: [{ usuario: "US-104233" }] } });
    expect(llamadas.at(-1)?.consulta).toMatchObject({ segmento: "regresos", q: "US-1" });
  });
});

describe("acciones", () => {
  it("ver los datos pide motivo y devuelve hasta cuándo se ven", async () => {
    con(["juego.ver", "juego.gestionar"]);
    rutas.set("POST /admin/juego/autoexclusiones/CLV-AE-00031/datos", { nombre: "Laura Restrepo", tipo_documento: "cc", documento: "1000012345", correo: "laura@ejemplo.com", celular: null, hasta: AHORA });
    const r = await repo.verDatosExclusion(T, "CLV-AE-00031", { codigo: "responder_persona", detalle: "Me pidió la constancia por correo." });
    expect(r).toMatchObject({ ok: true, valor: { nombre: "Laura Restrepo", documento: "CC 1000012345", hasta: AHORA } });
    expect(llamadas.find((l) => l.metodo === "POST")?.cuerpo).toMatchObject({ motivo_codigo: "responder_persona" });
  });

  it("aplicar un pedido manda el código y la comprobación", async () => {
    con(["juego.ver", "juego.gestionar"]);
    rutas.set("POST /admin/juego/pedidos/p-1/aplicacion", { autoexclusion: "CLV-AE-00032" });
    expect(await repo.aplicarPedidoExclusion(T, "p-1", { plazo: "1_ano", codigo: "482190", explicacion: "Me dictó el código por teléfono", esLaPersona: true })).toMatchObject({ ok: true, valor: "CLV-AE-00032" });
    expect(llamadas.find((l) => l.metodo === "POST")?.cuerpo).toEqual({ plazo: "1_ano", codigo: "482190", explicacion: "Me dictó el código por teléfono", es_la_persona: true });
  });
});

describe("reglas de Tu control", () => {
  const [dia, aviso, corta, linea] = reglasDe({
    parametros: [
      { clave: "juego_botones_dia_mx", valor: [250, 500, 1000, 2500], unidad: "MXN", rango: { cuantos: 4, desde: 25, hasta: 100000 } },
      { clave: "juego_aviso_pb", valor: 8000, unidad: "pb", rango: { cuantos: 1, desde: 5000, hasta: 9500 }, pendiente: { codigo: "PA-1" } },
      { clave: "juego_exclusion_minimo_meses", valor: 6, unidad: "meses", rango: { cuantos: 1, desde: 6, hasta: 6 } },
      { clave: "juego_linea_ayuda", valor: "106", unidad: "texto", rango: null },
      { clave: "comision_pb", valor: 800, unidad: "pb" },
    ],
  });

  it("cada país en su moneda", () => {
    expect(dia).toMatchObject({ base: "juego_botones_dia", pais: "MX" });
    expect(valorRegla(dia!, "dinero", "MXN")).toBe("MXN\u00a0250, MXN\u00a0500, MXN\u00a01.000 y MXN\u00a02.500");
    expect(rangoRegla(dia!, "dinero", "MXN")).toBe("4 valores, de MXN\u00a025 a MXN\u00a0100.000");
    expect(dinero(80000)).toBe("$\u00a080.000");
  });

  it("no deja cambiar lo que tiene un pedido en curso ni lo fijo", () => {
    expect(valorRegla(aviso!, "porcentaje")).toBe("80 %");
    expect(rangoRegla(aviso!, "porcentaje")).toBe("50 a 95 %");
    expect(sePuedeCambiar(aviso!)).toBe(false);
    expect(rangoRegla(corta!, "meses")).toBe("Fijo");
    expect(sePuedeCambiar(corta!)).toBe(false);
    expect(sePuedeCambiar(linea!)).toBe(true);
  });
});

it("el informe de los últimos 3 meses cruza el año", () => {
  expect(periodoInforme("trimestre", "2027-01-15")).toEqual({ desde: "2026-11-01", hasta: "2027-01-15" });
  expect(periodoInforme("mes", "2026-12-26")).toEqual({ desde: "2026-12-01", hasta: "2026-12-26" });
  expect(periodoInforme("ano", "2026-12-26")).toEqual({ desde: "2026-01-01", hasta: "2026-12-26" });
});

it("un cambio propuesto dice qué regla, de qué país, y de cuánto a cuánto", () => {
  const p = pedidoEnPalabras(pedidoDe({ codigo: "DA-1", accion: "configuracion.parametro", titulo: "Cambiar un porcentaje o un límite", objeto_id: "juego_aviso_sin_limite_mx", datos: { valor: 8000, valor_anterior: 5000 }, puedes_aprobar: true }));
  expect(p).toMatchObject({ titulo: "Aviso a quien no tiene límite · México", cambio: "Hoy: MXN\u00a05.000. Quedaría: MXN\u00a08.000.", puedeAprobar: true });
});
