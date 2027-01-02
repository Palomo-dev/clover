/** Lo que el servidor sumó el 25/12/2026: cuentas bancarias, fotos, videollamadas, países, sellos y revisión automática. */
import { beforeEach, describe, expect, it } from "vitest";
import { areaDe } from "./automatica";
import { revisionDe } from "./comun";
import { certificadoDe, cuentaDe, fotoDe } from "./cuentasFotos";
import { crearRepositorioApi, type RepositorioApi } from "./index";

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
}

const T = "token-de-prueba";
let llamadas: Llamada[];
let rutas: Map<string, (l: Llamada) => { estado?: number; cuerpo: unknown }>;
let repo: RepositorioApi;

const usuario = (permisos: string[]) => ({
  id: "u-1", codigo: "US-200001", nombres: "Camila", apellidos: "Ríos", nombre_publico: "Camila R.", roles: ["finanzas"], permisos, solo_lectura: false, usuario_panel: "crios",
});
const con = (permisos: string[]) => rutas.set("GET /usuarios/yo", () => ({ cuerpo: usuario(permisos) }));
const pagina = (items: unknown[]) => ({ items, total: items.length, pagina: 1, por_pagina: 100, paginas: 1 });
const ultima = () => llamadas.at(-1);

beforeEach(() => {
  llamadas = [];
  rutas = new Map();
  rutas.set("GET /entorno", () => ({ cuerpo: { entorno: "ensayo", es_ensayo: true, hora_servidor: "2026-12-25T10:00:00-05:00" } }));
  repo = crearRepositorioApi("ensayo", {
    base: "http://api.prueba",
    tokenDeLaPeticion: async () => T,
    fetch: async (entrada, init) => {
      const url = new URL(String(entrada));
      const l: Llamada = { metodo: init?.method ?? "GET", ruta: url.pathname, consulta: Object.fromEntries(url.searchParams), cuerpo: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      llamadas.push(l);
      const x = rutas.get(`${l.metodo} ${l.ruta}`)?.(l) ?? { estado: 404, cuerpo: { error: { codigo: "NO_ENCONTRADO", mensaje: "No encontramos lo que buscas.", detalles: {} } } };
      return new Response(JSON.stringify(x.cuerpo), { status: x.estado ?? 200, headers: { "Content-Type": "application/json" } });
    },
  });
});

describe("certificados de empresa por revisar", () => {
  const cert = {
    id: "k-1", estado: "en_revision", estado_visible: "En revisión", usuario_codigo: "US-200005", nombre_titular: "Motos del Valle S.A.S.", nit: "900123456",
    certificado_url: "/archivos/AR-9/contenido", certificado_actual_url: "/archivos/AR-3/contenido", enviada_en: "2026-12-28T07:00:00-05:00",
  };

  it("se ven el nuevo y el vigente, para compararlos", () => {
    expect(certificadoDe(cert)).toMatchObject({ estado: "en_revision", empresa: "Motos del Valle S.A.S.", nuevo: "AR-9", vigente: "AR-3" });
  });

  it("devolver manda el motivo; aprobar no", async () => {
    con(["perfiles.ver", "perfiles.decidir"]);
    rutas.set("POST /admin/certificados/k-1/decision", () => ({ cuerpo: {} }));
    expect(await repo.decidirCertificado(T, "k-1", { aprobar: false, motivo: { codigo: "otra_empresa", detalle: " Es de otro NIT. " } })).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ decision: "devolver", motivo_codigo: "otra_empresa", motivo_detalle: "Es de otro NIT." });
    await repo.decidirCertificado(T, "k-1", { aprobar: true });
    expect(ultima()?.cuerpo).toEqual({ decision: "aprobar" });
  });
});

describe("cuentas bancarias de rifadores", () => {
  const cuenta = {
    id: "c-1", estado: "por_confirmar", estado_visible: "Por confirmar", usuario_codigo: "US-200005", nombre_titular: "Hernán Duque", titular: "Otra Persona", titular_coincide: false,
    banco: "Banco Ejemplo", tipo_visible: "Ahorros", ultimos4: "4321", certificacion_url: "/archivos/AR-9/contenido", registrada_en: "2026-12-25T07:00:00-05:00",
  };

  it("lee la cuenta: avisa si el titular no es el del perfil y nunca trae el número completo", () => {
    expect(cuentaDe(cuenta)).toMatchObject({ estado: "por_confirmar", titularCoincide: false, ultimos4: "4321", certificacion: "AR-9" });
  });

  it("finanzas confirma; quien solo mira no puede", async () => {
    rutas.set("GET /admin/cuentas-bancarias", () => ({ cuerpo: pagina([cuenta]) }));
    con(["finanzas.ver", "cuentas.confirmar"]);
    expect(await repo.cuentasBancarias(T, "por_confirmar")).toMatchObject({ ok: true, valor: { puede: true, filas: [{ id: "c-1" }] } });
    expect(ultima()?.consulta).toMatchObject({ estado: "por_confirmar" });
  });

  it("devolver manda el motivo; confirmar no", async () => {
    con(["finanzas.ver", "cuentas.confirmar"]);
    rutas.set("POST /admin/cuentas-bancarias/c-1/decision", () => ({ cuerpo: {} }));
    expect(await repo.decidirCuentaBancaria(T, "c-1", { confirmar: false, motivo: { codigo: "titular_distinto", detalle: " No es el titular. " } })).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ decision: "devolver", motivo_codigo: "titular_distinto", motivo_detalle: "No es el titular." });
    await repo.decidirCuentaBancaria(T, "c-1", { confirmar: true });
    expect(ultima()?.cuerpo).toEqual({ decision: "confirmar" });
  });

  it("sin permiso no consulta la cola", async () => {
    con(["videos.ver"]);
    expect(await repo.cuentasBancarias(T, "por_confirmar")).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(llamadas.some((l) => l.ruta.startsWith("/admin/cuentas"))).toBe(false);
  });
});

describe("fotos por revisar", () => {
  it("lee la foto y su revisión, y manda la decisión", async () => {
    const f = fotoDe({ codigo: "FT-000001", estado: "en_revision", objeto_visible: "Foto de un grupo", foto_url: "/archivos/AR-3/contenido", conversacion: { nombre: "Rifas del barrio" }, subida_por: { codigo: "US-1", nombre: "Laura R." }, subida_en: "2026-12-25T08:00:00-05:00" });
    expect(f).toMatchObject({ estado: "en_revision", archivo: "AR-3", donde: "Rifas del barrio", subio: { nombre: "Laura R." } });
    con(["fotos.decidir"]);
    rutas.set("POST /admin/fotos/FT-000001/decision", () => ({ cuerpo: {} }));
    expect(await repo.decidirFoto(T, "FT-000001", { aprobar: true, explicacion: "Es un dibujo." })).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ decision: "aprobar", motivo_detalle: "Es un dibujo." });
  });
});

describe("videollamadas y países", () => {
  it("agendar y decidir van a sus rutas", async () => {
    con(["perfiles.ver", "perfiles.decidir"]);
    rutas.set("PUT /admin/videollamadas/v-1/agenda", () => ({ cuerpo: {} }));
    rutas.set("POST /admin/videollamadas/v-1/resultado", () => ({ cuerpo: {} }));
    await repo.agendarVideollamada(T, "v-1", "2026-12-26T10:00:00-05:00", "https://meet.example.com/abc");
    expect(ultima()).toMatchObject({ metodo: "PUT", cuerpo: { cuando: "2026-12-26T10:00:00-05:00", enlace: "https://meet.example.com/abc" } });
    await repo.resolverVideollamada(T, "v-1", { resultado: "aprobada", confirmaRevision: true });
    expect(ultima()?.cuerpo).toEqual({ resultado: "aprobada", confirma_revision: true });
  });

  it("los países traen la autoridad solo si existe", async () => {
    con(["configuracion.ver"]);
    rutas.set("GET /admin/configuracion/paises", () => ({ cuerpo: [{ codigo: "CO", nombre: "Colombia", activo: true, autoridad: "Coljuegos" }, { codigo: "MX", nombre: "México", activo: false, interesados: 12 }] }));
    rutas.set("GET /admin/configuracion", () => ({ cuerpo: { paises: [] } }));
    const x = await repo.paises(T);
    expect(x).toMatchObject({ ok: true, valor: [{ codigo: "CO", autoridad: "Coljuegos" }, { codigo: "MX", activo: false, interesados: 12 }] });
    expect(x.ok && x.valor[1]).not.toHaveProperty("autoridad");
  });

  it("los textos de un país se cargan y otra persona los publica", async () => {
    con(["configuracion.ver", "configuracion.editar"]);
    const t = { id: "t-1", clave: "terminos", nombre: "Términos y condiciones", idioma: "es", vale: true, version: "2026-12-28", vigente_desde: "2026-12-28", titulo: "Términos", corto: [], puntos: [{ titulo: "1", texto: "Uno" }], revision: "por_revisar", publicado: false, abogado: null, puedo_revisar: true };
    rutas.set("GET /admin/configuracion/paises/MX/textos", () => ({ cuerpo: [t] }));
    const x = await repo.textosDePais(T, "MX");
    expect(x).toMatchObject({ ok: true, valor: [{ id: "t-1", publicado: false, revisado: false, puedoRevisar: true }] });
    expect(x.ok && x.valor[0]).not.toHaveProperty("abogado");
    rutas.set("POST /admin/configuracion/paises/MX/textos/t-1/revision", () => ({ cuerpo: { ...t, publicado: true } }));
    expect(await repo.revisarTextoPais(T, "MX", "t-1", "Abogada de ejemplo", "TP-1")).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ revisado_por_abogado: "Abogada de ejemplo", tarjeta_profesional: "TP-1" });
  });
});

describe("boletos sellados para la autoridad", () => {
  it("pide solo la página; una rifa se busca por su código y lo demás por texto", async () => {
    con(["fiscalizacion.ver"]);
    rutas.set("GET /admin/transparencia/autoridad/boletos", () => ({ cuerpo: { total: 3375, boletos: [] } }));
    const pedida = () => llamadas.findLast((l) => l.ruta.endsWith("/autoridad/boletos"))?.consulta;
    await repo.fiscalSellos(T, { pagina: 2 });
    expect(pedida()).toEqual({ pagina: "2", por_pagina: "8" });
    await repo.fiscalSellos(T, { busqueda: "rf-00194" });
    expect(pedida()).toMatchObject({ rifa: "RF-00194" });
    await repo.fiscalSellos(T, { busqueda: "0427" });
    expect(pedida()).toMatchObject({ q: "0427" });
  });
});

describe("detalle de un lote sellado", () => {
  it("los válidos son los que el servidor comprobó; si no lo dice, no se inventan", async () => {
    con(["sellado.ver"]);
    rutas.set("GET /admin/transparencia/lotes", () => ({ cuerpo: { lotes: [] } }));
    const lote = { codigo: "L-0001", estado: "sellado", boletos: 3, huellas: [], intentos_detalle: [] };
    rutas.set("GET /admin/transparencia/lotes/L-0001", () => ({ cuerpo: { ...lote, comprobacion: { boletos: 3, validos: 2, comprobado_en: "2026-12-25T10:00:00-05:00" } } }));
    expect(await repo.detalleLote(T, "L-0001")).toMatchObject({ ok: true, valor: { comprobados: { boletos: 3, validos: 2 } } });
    rutas.set("GET /admin/transparencia/lotes/L-0001", () => ({ cuerpo: lote }));
    const sin = await repo.detalleLote(T, "L-0001");
    expect(sin.ok && sin.valor).not.toHaveProperty("comprobados");
  });
});

describe("revisión automática", () => {
  it("un área desconocida o sin estado nunca se lee como encendida", () => {
    expect(areaDe({ area: "fotos", nombre: "Fotos", estado: "otra", modo: "otra" })).toMatchObject({ estado: "apagada", modo: "apagada" });
    expect(areaDe({ area: "identidad", estado: "sin_respuesta", modo: "encendida" }).estado).toBe("sin_respuesta");
  });

  it("sin revisión no hay semáforo", () => {
    expect(revisionDe(null)).toBeUndefined();
  });
});
