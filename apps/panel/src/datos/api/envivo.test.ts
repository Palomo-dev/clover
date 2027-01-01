/** En vivo contra el servidor: lo que se lee, lo que se manda y el número del menú. */
import { beforeEach, describe, expect, it } from "vitest";
import { RUTAS_CONTRATO } from "./contrato";
import { detalleEnVivo } from "./envivo";
import { crearRepositorioApi, type RepositorioApi } from "./index";

const T = "token-de-prueba";
const ID = "0b6f7c1e-1111-4222-8333-444455556666";
const AHORA = "2026-12-31T15:00:00-05:00";
let llamadas: { metodo: string; ruta: string; consulta: Record<string, string>; cuerpo: unknown }[];
let rutas: Map<string, { estado?: number; cuerpo: unknown }>;
let repo: RepositorioApi;

const con = (permisos: string[]) =>
  rutas.set("GET /usuarios/yo", { cuerpo: { id: "u-1", codigo: "US-200001", nombres: "Valentina", apellidos: "Ortiz", nombre_publico: "Valentina O.", roles: ["cumplimiento"], permisos, solo_lectura: false, usuario_panel: "vortiz" } });
const error = (codigo: string, mensaje: string, detalles = {}) => ({ error: { codigo, mensaje, detalles } });

beforeEach(() => {
  llamadas = [];
  rutas = new Map([["GET /entorno", { cuerpo: { entorno: "ensayo", es_ensayo: true, hora_servidor: AHORA } }]]);
  repo = crearRepositorioApi("ensayo", {
    base: "http://api.prueba",
    tokenDeLaPeticion: async () => T,
    fetch: async (entrada, init) => {
      const url = new URL(String(entrada));
      const metodo = init?.method ?? "GET";
      llamadas.push({ metodo, ruta: url.pathname, consulta: Object.fromEntries(url.searchParams), cuerpo: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      const x = rutas.get(`${metodo} ${url.pathname}`) ?? { estado: 404, cuerpo: error("NO_ENCONTRADO", "No encontramos lo que buscas.") };
      return new Response(JSON.stringify(x.cuerpo), { status: x.estado ?? 200, headers: { "Content-Type": "application/json" } });
    },
  });
});

const FILA = {
  id: ID, rifa: { codigo: "RF-00212", nombre_premio: "Moto Yamaha MT-03 2027" }, rifador: { codigo: "US-1", nombre: "Motos del Valle", verificado: true, foto_url: null },
  estado: "en_vivo", programado_para: null, inicio: "2026-12-31T14:48:00-05:00", fin: null, conectados: 128, reportes_abiertos: 2, reporte_principal: "Pide que le paguen por fuera de Clover", recordatorios: 0, grabacion: null,
};
const comentario = (id: number, texto: string, extra = {}) => ({ id, autor: "comprador", alias: `persona${id}`, foto_url: null, texto, responde_a: null, en: AHORA, quitado: false, ...extra });
const DETALLE = {
  ...FILA, video: "https://stream.mux.com/v1.m3u8", resumen: null,
  comentarios: [comentario(1, "Hola"), comentario(2, "Hola"), comentario(3, "Págame al 300"), comentario(4, "Aquí está la moto", { autor: "rifador", alias: "Motos del Valle" })],
  reportes: [
    { id: "r1", motivo: "Ofende o amenaza", detalle: null, comentario: "Págame al 300", en: AHORA, estado: "abierto" },
    { id: "r2", motivo: "Ofende o amenaza", detalle: "Mira esto", comentario: "Hola", en: AHORA, estado: "abierto" },
    { id: "r3", motivo: "Otra cosa", detalle: null, comentario: null, en: AHORA, estado: "sin_falta" },
  ],
  se_puede_cortar: true, se_puede_levantar: false,
};
const ruta = (resto = "") => `/admin/en-vivos/${ID}${resto}`;

describe("lecturas", () => {
  it("sin el permiso no llama a la sección", async () => {
    con(["rifas.ver"]);
    expect(await repo.enVivos(T, { filtro: "ahora" })).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(await repo.enVivo(T, ID)).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(llamadas.some((l) => l.ruta.startsWith("/admin/en-vivos"))).toBe(false);
  });

  it("la lista manda el filtro y trae las filas", async () => {
    con(["en_vivo.ver"]);
    rutas.set("GET /admin/en-vivos", { cuerpo: { items: [FILA], total: 1, pagina: 1 } });
    const r = await repo.enVivos(T, { filtro: "ahora" });
    expect(r).toMatchObject({ ok: true, valor: { total: 1, elementos: [{ id: ID, rifa: "RF-00212", premio: "Moto Yamaha MT-03 2027", rifador: "Motos del Valle", estado: "en_vivo", conectados: 128, reportes: 2 }] } });
    expect(llamadas.at(-1)?.consulta).toMatchObject({ filtro: "ahora" });
  });

  it("un estado desconocido nunca queda como al aire", () => {
    expect(detalleEnVivo({ ...DETALLE, estado: "raro" }).estado).toBe("terminado");
  });

  it("un reporte se empareja con su comentario solo si no hay duda de cuál es", () => {
    const d = detalleEnVivo(DETALLE);
    expect(d.reportesTodos.map((r) => r.comentarioId)).toEqual([3, undefined, undefined]);
    // Si el servidor manda el número, ese es.
    expect(detalleEnVivo({ ...DETALLE, reportes: [{ ...DETALLE.reportes[1], comentario_id: 2 }] }).reportesTodos[0]?.comentarioId).toBe(2);
    // Uno ya quitado no se puede volver a quitar.
    expect(detalleEnVivo({ ...DETALLE, comentarios: [comentario(3, "Págame al 300", { quitado: true })] }).reportesTodos[0]).not.toHaveProperty("comentarioId");
  });

  it("el corte trae el motivo, y quién solo si el servidor lo dice", () => {
    const resumen = { fin_motivo: "clover", grabacion: { estado: "procesando" }, corte: { motivo: "Ofende o amenaza", detalle: null, levantado: false } };
    const d = detalleEnVivo({ ...DETALLE, estado: "cortado", resumen, se_puede_cortar: false, se_puede_levantar: true });
    expect(d).toMatchObject({ grabacion: "procesando", corte: { motivo: "Ofende o amenaza", levantado: false }, puedeLevantar: true });
    expect(d.corte).not.toHaveProperty("por");
    expect(detalleEnVivo({ ...DETALLE, resumen: { ...resumen, corte: { ...resumen.corte, por: { nombre: "Andrea Gómez" } } } }).corte?.por).toBe("Andrea Gómez");
  });
});

describe("acciones", () => {
  beforeEach(() => con(["en_vivo.ver", "en_vivo.cortar"]));

  it("cada una llama su ruta y devuelve cómo quedó", async () => {
    for (const clave of [`POST ${ruta("/corte")}`, `POST ${ruta("/comentarios")}`, `DELETE ${ruta("/comentarios/3")}`, `POST ${ruta("/sin-falta")}`, `POST ${ruta("/levantar")}`]) rutas.set(clave, { cuerpo: DETALLE });
    const hechas = [
      await repo.cortarEnVivo(T, ID, { codigo: "pago_por_fuera", detalle: "" }),
      await repo.comentarEnVivo(T, ID, "Solo se paga dentro de Clover."),
      await repo.quitarComentarioEnVivo(T, ID, 3),
      await repo.sinFaltaEnVivo(T, ID),
      await repo.levantarCorteEnVivo(T, ID),
    ];
    for (const r of hechas) expect(r).toMatchObject({ ok: true, valor: { id: ID } });
    const escrituras = llamadas.filter((l) => l.metodo !== "GET");
    expect(escrituras.map((l) => [l.metodo, l.ruta, l.cuerpo])).toEqual([
      ["POST", ruta("/corte"), { motivo_codigo: "pago_por_fuera", motivo_detalle: "" }],
      ["POST", ruta("/comentarios"), { texto: "Solo se paga dentro de Clover." }],
      ["DELETE", ruta("/comentarios/3"), undefined],
      ["POST", ruta("/sin-falta"), undefined],
      ["POST", ruta("/levantar"), undefined],
    ]);
    const contrato = RUTAS_CONTRATO as readonly string[];
    for (const c of ["GET /admin/en-vivos", "GET /admin/en-vivos/{en_vivo_id}", "POST /admin/en-vivos/{en_vivo_id}/corte", "POST /admin/en-vivos/{en_vivo_id}/comentarios", "DELETE /admin/en-vivos/{en_vivo_id}/comentarios/{comentario_id}", "POST /admin/en-vivos/{en_vivo_id}/sin-falta", "POST /admin/en-vivos/{en_vivo_id}/levantar"])
      expect(contrato).toContain(c);
  });

  it("quien cortó no puede levantar: llega la razón del servidor", async () => {
    rutas.set(`POST ${ruta("/levantar")}`, { estado: 403, cuerpo: error("SIN_PERMISO", "Tú hiciste el corte. Lo tiene que revisar otra persona.") });
    expect(await repo.levantarCorteEnVivo(T, ID)).toMatchObject({ ok: false, mensaje: "Tú hiciste el corte. Lo tiene que revisar otra persona." });
  });

  it("si ya terminó, no se corta y lo dice", async () => {
    rutas.set(`POST ${ruta("/corte")}`, { estado: 409, cuerpo: error("EN_VIVO_CERRADO", "Ese en vivo ya terminó.") });
    expect(await repo.cortarEnVivo(T, ID, { codigo: "ofende", detalle: "" })).toMatchObject({ ok: false, mensaje: "Ese en vivo ya terminó." });
  });
});

describe("el número del menú", () => {
  it("son los que están al aire, y sin permiso no se pregunta", async () => {
    con(["en_vivo.ver"]);
    rutas.set("GET /admin/en-vivos", { cuerpo: { items: [FILA], total: 3, pagina: 1 } });
    expect((await repo.pendientes()).EV).toBe(3);
    expect(llamadas.find((l) => l.ruta === "/admin/en-vivos")?.consulta).toMatchObject({ filtro: "ahora", por_pagina: "1" });
  });

  it("sin permiso no hay número", async () => {
    con(["rifas.ver"]);
    expect(await repo.pendientes()).not.toHaveProperty("EV");
    expect(llamadas.some((l) => l.ruta === "/admin/en-vivos")).toBe(false);
  });

  it("si falla, el menú sale igual", async () => {
    con(["en_vivo.ver"]);
    rutas.set("GET /admin/en-vivos", { estado: 500, cuerpo: error("ERROR", "Algo falló.") });
    expect(await repo.pendientes()).not.toHaveProperty("EV");
  });
});
