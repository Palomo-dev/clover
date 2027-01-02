/**
 * Módulo «dinero y entrega» (A7, A8), parámetros y festivos, sesión reemplazada, A6
 * «Próximo a reprogramar» y el interruptor de ventas de A11, con `fetch` simulado.
 * Las respuestas copian la forma del código del módulo (backend/app/modulos/dinero_entrega),
 * porque esas rutas todavía no tienen `response_model`. Nunca se llama a la API real.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type * as C from "./contrato";
import { crearRepositorioApi, type PaginaApi, type RepositorioApi } from "./index";
import { detalleContracargo, type J } from "./dinero";
import { PERMISOS_POR_ROL } from "../../reglas/permisos";

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
  token?: string;
}
type Manejador = (l: Llamada) => { estado?: number; cuerpo?: unknown } | undefined;
const errorApi = (codigo: string, mensaje: string, detalles: Record<string, unknown> = {}) => ({ error: { codigo, mensaje, detalles } });

function apiFalsa() {
  const llamadas: Llamada[] = [];
  const rutas = new Map<string, Manejador>();
  const f: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada));
    const h = (init?.headers ?? {}) as Record<string, string>;
    const l: Llamada = {
      metodo: init?.method ?? "GET",
      ruta: url.pathname,
      consulta: Object.fromEntries(url.searchParams),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      token: h.Authorization?.replace(/^Bearer /, ""),
    };
    llamadas.push(l);
    for (const [patron, fn] of [...rutas].reverse()) {
      const [m, p] = patron.split(" ");
      if (m === l.metodo && new RegExp(`^${(p ?? "").replace(/\{[^}]+\}/g, "[^/]+")}$`).test(l.ruta)) {
        const r = fn(l);
        if (r) return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), { status: r.estado ?? 200, headers: { "Content-Type": "application/json" } });
      }
    }
    return new Response(JSON.stringify(errorApi("NO_ENCONTRADO", "No encontramos lo que buscas.")), { status: 404 });
  };
  return {
    llamadas,
    fetch: f,
    en(patron: string, fn: Manejador) {
      rutas.delete(patron);
      rutas.set(patron, fn);
    },
    escrituras: () => llamadas.filter((l) => l.metodo !== "GET" && !l.ruta.startsWith("/acceso/")),
  };
}

const AHORA = "2026-12-04T10:42:00-05:00";
const pag = <T>(items: T[], extra: J = {}): PaginaApi<T> & J => ({ items, total: items.length, pagina: 1, por_pagina: 8, paginas: 1, ...extra });

function usuario(clave: string, rol: keyof typeof PERMISOS_POR_ROL, nombres: string, apellidos: string): C.UsuarioPublico {
  return {
    id: `u-${clave}`, codigo: `US-${clave}`, correo: null, celular: null, alias: null, nombres, apellidos, nombre_publico: nombres,
    tipo_documento: null, documento: null, roles: [rol], datos_completos: false, permisos: [...PERMISOS_POR_ROL[rol]],
    solo_lectura: rol === "fiscalizacion", usuario_panel: clave,
  };
}
const USUARIOS: Record<string, C.UsuarioPublico> = {
  crios: usuario("crios", "finanzas", "Camila", "Ríos"),
  agomez: usuario("agomez", "operaciones", "Andrea", "Gómez"),
  dcardenas: usuario("dcardenas", "superadministrador", "Daniel", "Cárdenas"),
};

const rifaBreve: J = { codigo: "RF-00210", nombre: "Moto Yamaha MT-03 2027", rifador_id: "u-rif", rifador: "Motos del Pacífico S.A.S.", loteria: "medellin", sorteo: "2027-01-02T23:00:00-05:00", boletos: 1000, estado: "premio_entregado" };
const persona = (clave: string, nombre: string): J => ({ id: `u-${clave}`, clave, nombre });

function filaEntrega(extra: J = {}): J {
  return {
    rifa: rifaBreve, entrega: "EN-000001", estado: "acta_por_revisar", estado_texto: "Acta por revisar",
    ganador: { id: "u-laura", codigo: "US-100214", alias: "laura.r", nombre: "Laura R." }, boleto: "0427",
    vence: "2027-02-03T23:59:00-05:00", agendada: null, alerta: null, pausada: false, cerrada: null,
    desembolso: { estado: "retenido", valor: 17_780_240 },
    estado_premio: { codigo: "entregado", texto: "Pagado", reporte: "Pagado", fecha_pago: AHORA, prescrito_en: null },
    plazo_reclamo: "2028-01-02T23:59:00-05:00",
    declaracion: { estado: "recibida", vence: "2027-01-12T23:59:00-05:00", vencida: false },
    ...extra,
  };
}

function detalleEntrega(extra: J = {}): J {
  return {
    ...filaEntrega(),
    estado_interno: "acta_por_revisar",
    ganador_datos: {
      usuario: { id: "u-laura", codigo: "US-100214", alias: "laura.r", nombre: "Laura R." },
      verificado: { cuando: "2027-01-03T10:00:00-05:00", modalidad: "biometria", quien: null },
      documento_coincide: true, mayor_de_edad: true, verificacion: { resultado: "aprobada", intento: 2 },
    },
    resultado: { premio_mayor: "5427", serie: "117", cifras: 3, numero: "0427", confirmado: "2027-01-02T23:40:00-05:00", confirmado_por: persona("vortiz", "Valentina Ortiz"), fuentes: 2 },
    premio: { valor: 32_000_000, serial: "9C6KM5H", poliza_hasta: "2027-05-02", lugar: "Cali" },
    documentos: [
      { tipo: "acta", referencia: null, numero: "AE-000003", subido: AHORA },
      { tipo: "declaracion", referencia: "ARC-1", subido: AHORA, estado: "recibida" },
      { tipo: "foto", referencia: "ARC-2", subido: AHORA },
      { tipo: "tarjeta_propiedad", referencia: "ARC-3", subido: AHORA },
    ],
    acta: { numero: "AE-000003" },
    revision: [
      { codigo: "acta_nombre_boleto", texto: "El acta trae el nombre y el boleto", marcado: true },
      { codigo: "serial_factura", texto: "El serial coincide con la factura", marcado: false },
    ],
    declaracion: "Declaro bajo juramento que entregué el premio…",
    seguimiento: [{ texto: "Sorteo confirmado", cuando: "2027-01-02T23:40:00-05:00", hecho: true }, { texto: "Entrega cerrada", cuando: null, hecho: false }],
    correccion: null, incumplimiento: null, pausa: null,
    historial: [{ cuando: AHORA, actor: persona("agomez", "Andrea Gómez"), accion: "entrega.acta_registrada", datos: {} }, { cuando: AHORA, actor: { tipo: "sistema" }, accion: "entrega.creada", datos: {} }],
    acciones: { cerrar: true, pedir_correccion: true, abrir_caso_incumplimiento: true, decidir_verificacion: { razon: "estado" } },
    ...extra,
  };
}

function detalleDesembolso(extra: J = {}): J {
  return {
    rifa: rifaBreve, movimiento: "MV-004802", estado: "por_aprobar", estado_interno: "por_aprobar", valor: 25_000_000, valor_texto: "$ 25.000.000",
    vence: "2027-01-08T23:59:00-05:00", retencion: null, pagado: null, mas_del_umbral: true,
    liquidacion: {
      boletos: 1000, precio: 80_000, total_emitido: 80_000_000, vendidos: 400, vendido: 32_000_000, recaudado_pasarela: 31_920_000, pasarela: 928_000, pasarela_porcentaje: "2,9 %",
      derechos_pagados: 11_200_000, derechos_causados: 4_480_000, devolucion_derechos: 6_720_000, comision_pagada: 6_400_000,
      comision_causada: 2_560_000, devolucion_comision: 3_840_000, contracargos_y_devoluciones: 0, desembolso_liquidado: 25_000_000,
      neto: 25_000_000, conciliado: false, formula: "…",
    },
    ajustes: [],
    cuenta: { banco: "Banco Ejemplo", titular: "Motos del Pacífico S.A.S.", nit: "915510805-1", tipo: "corriente", terminacion: "4321", verificada: true, verificada_en: "2026-11-01T10:00:00-05:00" },
    chequeos: [{ codigo: "sorteo_confirmado", cumplido: true, fecha: AHORA }, { codigo: "sin_reclamos", cumplido: true }],
    pidio: { quien: persona("agomez", "Andrea Gómez"), cuando: AHORA },
    doble: null, aprobaciones_requeridas: 2, umbral: 20_000_000, historial: [],
    acciones: { pedir: { razon: "estado" }, aprobar: true, retener: true, liberar: { razon: "estado" } },
    ...extra,
  };
}

let api: ReturnType<typeof apiFalsa>;
let repo: RepositorioApi;
let tokenPeticion: string | null;
const tokens = new Map<string, C.UsuarioPublico>();

async function ingresar(clave: string): Promise<string> {
  const p1 = await repo.ingresar(clave, "x".repeat(12));
  if (!p1.ok) throw new Error(p1.mensaje);
  const p2 = await repo.verificarCodigo(p1.valor.intento, "123456");
  if (!p2.ok) throw new Error(p2.mensaje);
  tokenPeticion = p2.valor.token;
  return p2.valor.token;
}

beforeEach(() => {
  api = apiFalsa();
  tokens.clear();
  tokenPeticion = null;
  api.en("GET /entorno", () => ({ cuerpo: { entorno: "ensayo", es_ensayo: true, banda: { visible: true, texto: "Ensayo" }, modo_operador: "simulado", hora_servidor: AHORA, reloj_desplazado: false, version: "0.3" } }));
  api.en("POST /acceso/panel/ingreso", (l) => ({ estado: 201, cuerpo: { intento: `int-${(l.cuerpo as J).usuario}`, canal: "correo", destino: "x•••@clover.example", expira_en: AHORA, intentos_restantes: 3 } }));
  api.en("POST /acceso/panel/segundo-factor", (l) => {
    const u = USUARIOS[String((l.cuerpo as J).intento).replace("int-", "")] as C.UsuarioPublico;
    tokens.set(`tk-${u.id}`, u);
    return { estado: 201, cuerpo: { token: `tk-${u.id}`, tipo: "bearer", expira_inactividad: AHORA, usuario: u } };
  });
  api.en("GET /usuarios/yo", (l) => {
    const u = l.token ? tokens.get(l.token) : undefined;
    return u ? { cuerpo: u } : { estado: 401, cuerpo: errorApi("NO_AUTENTICADO", "Ingresa de nuevo para seguir.") };
  });
  api.en("GET /parametros", () => ({
    cuerpo: {
      parametros: [
        { clave: "derechos_explotacion_pb", valor: 1400, unidad: "pb", texto: "14 %", fuente: "ley", referencia: "Ley 643 de 2001", descripcion: "" },
        { clave: "comision_plataforma_pb", valor: 800, unidad: "pb", texto: "8 %", fuente: "supuesto", referencia: "", descripcion: "" },
        { clave: "cierre_ventas_horas_antes", valor: 3, unidad: "horas", texto: null, fuente: "supuesto", referencia: "", descripcion: "" },
        { clave: "entrega_franjas", valor: ["09:00-12:00"], unidad: "lista", texto: null, fuente: "supuesto", referencia: "", descripcion: "" },
        { clave: "regla_ganador_no_vendido", valor: "sortear_de_nuevo", unidad: "regla", texto: null, fuente: "supuesto", referencia: "", descripcion: "" },
      ],
      tamanos_rifa: [],
    },
  }));
  repo = crearRepositorioApi("ensayo", { base: "http://api.prueba", fetch: api.fetch, tokenDeLaPeticion: async () => tokenPeticion, cacheSegundos: 0 });
});

describe("común · parámetros, festivos y sesión reemplazada", () => {
  it("parametros() sale de GET /parametros con fuente, texto y referencia (sin inventar lo que falta)", async () => {
    const p = await repo.parametros();
    expect(p.derechos_explotacion_pb).toEqual({ clave: "derechos_explotacion_pb", valor: 1400, fuente: "ley", texto: "14 %", referencia: "Ley 643 de 2001" });
    expect(p.cierre_ventas_horas_antes).toEqual({ clave: "cierre_ventas_horas_antes", valor: 3, fuente: "supuesto" });
    expect(p.entrega_franjas?.valor).toEqual(["09:00-12:00"]);
    // A-01 y A-14 todavía no están en la API: no aparecen.
    expect(p.cierre_ventas_regla).toBeUndefined();
    expect(p.ventas_suspendidas).toBeUndefined();
  });

  it("festivos() pide este año y el siguiente a GET /calendario/festivos", async () => {
    api.en("GET /calendario/festivos", (l) => ({ cuerpo: [{ fecha: `${l.consulta.anio}-12-25`, nombre: "Navidad" }] }));
    expect(await repo.festivos()).toEqual([{ fecha: "2026-12-25", nombre: "Navidad" }, { fecha: "2027-12-25", nombre: "Navidad" }]);
  });

  it("401 SESION_REEMPLAZADA → motivoCierre «reemplazada»", async () => {
    const t = await ingresar("crios");
    api.en("GET /usuarios/yo", () => ({ estado: 401, cuerpo: errorApi("SESION_REEMPLAZADA", "Abriste Clover en otro dispositivo.") }));
    expect(await repo.sesion(t)).toBeNull();
    expect(await repo.motivoCierre(t)).toBe("reemplazada");
  });
});

describe("A8 · entregas (/admin/entregas)", () => {
  let t: string;
  beforeEach(async () => {
    t = await ingresar("agomez");
    api.en("GET /admin/entregas", (l) => ({
      cuerpo: pag(l.consulta.pestana === "cerradas" ? [] : [filaEntrega()], {
        resumen: { pendientes: 1, vencidas: 0, prescritas: 0, declaraciones_vencidas: 0, plazo_dias: 30, plazo_texto: "…" },
      }),
    }));
    api.en("GET /admin/entregas/{codigo}", () => ({ cuerpo: detalleEntrega() }));
  });

  it("cola con pestañas, estado del premio y plazo de reclamo", async () => {
    const r = await repo.colaEntregas(t, { pestana: "pendientes", vencidas: true, busqueda: "Moto" });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.valor.resumen).toEqual({ pendientes: 1, vencidas: 0, plazoDias: 30, pestanas: { pendientes: 1, cerradas: 0, todas: 1 } });
    expect(r.valor.filas.elementos[0]).toMatchObject({
      rifa: { id: "RF-00210", loteria: "medellin" }, estado: "acta_por_revisar", ganador: { id: "US-100214", alias: "laura.r" },
      boleto: 427, vence: "2027-02-03", estadoPremio: "entregado", prescribe: "2028-01-02", declaracionVencida: false,
    });
    expect(api.llamadas.find((l) => l.ruta === "/admin/entregas" && l.consulta.pestana === "pendientes")?.consulta).toMatchObject({ vencidas: "true", q: "Moto" });
  });

  it("quien no cierra entregas no recibe la referencia de los archivos", async () => {
    api.en("GET /admin/entregas/{codigo}", () => ({ cuerpo: detalleEntrega({ acciones: { cerrar: { razon: "sin_permiso" } } }) }));
    const r = await repo.detalleEntrega(t, "RF-00210");
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.valor.documentos.every((d) => d.archivo === undefined && d.subido)).toBe(true);
  });

  it("detalle: ganador, resultado, documentos, revisión y acciones", async () => {
    const r = await repo.detalleEntrega(t, "RF-00210");
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.valor.resultado).toMatchObject({ premioMayor: "5427", serie: "117", numero: "0427", confirmadoPor: "vortiz" });
    expect(r.valor.documentos.map((d) => d.tipo)).toEqual(["acta", "declaracion", "foto"]);
    expect(r.valor.documentos.map((d) => d.archivo)).toEqual(["acta_entrega", "ARC-1", "ARC-2"]);
    expect(r.valor.premio).toMatchObject({ valor: 32_000_000, serial: { valor: "9C6KM5H" }, polizaHasta: "2027-05-02" });
    expect(r.valor.historial[0]).toMatchObject({ actor: { tipo: "persona", clave: "agomez" } });
    expect(r.valor.historial[1]?.actor).toEqual({ tipo: "sistema" });
    expect(r.valor.acciones).toMatchObject({ cerrar: true, pedirCorreccion: true, pausar: true, abrirCasoIncumplimiento: true, escribirAlRifador: true, decidirGanador: { razon: "estado" } });
    expect(r.valor.desembolso).toEqual({ estado: "retenido", valor: 17_780_240 });
  });

  it("cerrar (con lo que quedó sin marcar), pedir corrección e incumplimiento", async () => {
    api.en("POST /admin/entregas/{codigo}/cierre", () => ({ cuerpo: detalleEntrega({ estado: "cerrada" }) }));
    api.en("POST /admin/entregas/{codigo}/correccion", () => ({ cuerpo: detalleEntrega({ estado: "correccion_pedida" }) }));
    api.en("POST /admin/entregas/{codigo}/incumplimiento", () => ({ cuerpo: detalleEntrega({ incumplimiento: { caso: "CS-0430", cuando: AHORA } }) }));
    const c = await repo.cerrarEntrega(t, "RF-00210", { revisado: true, revision: { acta_nombre_boleto: true } });
    expect(c).toMatchObject({ ok: true, valor: { fila: { estado: "cerrada" }, sinMarcar: ["serial_factura"] } });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ revisado: true, revision: { acta_nombre_boleto: true } });
    const p = await repo.pedirCorreccion(t, "RF-00210", { codigo: "acta_sin_firma", detalle: "Falta la firma de quien recibe." });
    expect(p).toMatchObject({ ok: true, valor: { estado: "correccion_pedida" } });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ motivo_codigo: "acta_sin_firma", motivo_detalle: "Falta la firma de quien recibe." });
    const i = await repo.abrirCasoIncumplimiento(t, "RF-00210", { codigo: "entrega_vencida", detalle: "Venció el plazo sin entrega." });
    expect(i).toMatchObject({ ok: true, valor: { id: "CS-0430", rifa: { id: "RF-00210" } } });
  });

  it("500 de la API (falta la migración) llega como error con su mensaje, sin romper", async () => {
    api.en("GET /admin/entregas", () => ({ estado: 500, cuerpo: errorApi("ERROR_INTERNO", "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento.") }));
    expect(await repo.colaEntregas(t, {})).toEqual({ ok: false, error: "red", mensaje: "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento." });
  });
});

describe("A7 · finanzas (/admin/finanzas)", () => {
  let t: string;
  beforeEach(async () => {
    t = await ingresar("crios");
    api.en("GET /admin/finanzas/resumen", () => ({
      cuerpo: { pendientes: 3, partidas_abiertas: 1, desembolsos_por_aprobar: 1, corte: { cuando: AHORA }, pestanas: { conciliacion: 1, derechos: null, comisiones: null, desembolsos: 2, devoluciones: 1, contracargos: 1 }, segmentos: { abiertos: 0, por_aprobar: 1, retenidos: 1, pagados: 0 } },
    }));
    api.en("GET /admin/finanzas/desembolsos", () => ({ cuerpo: pag([detalleDesembolso()], { segmento: "por_aprobar", segmentos: { abiertos: 0, por_aprobar: 1, retenidos: 1, pagados: 0 } }) }));
    api.en("GET /admin/finanzas/desembolsos/{codigo}", () => ({ cuerpo: detalleDesembolso() }));
  });

  it("cola: encabezado y desembolsos de la API; «Derechos» se lee aparte", async () => {
    const r = await repo.colaFinanzas(t, { pestana: "desembolsos", segmento: "por_aprobar", masDelUmbral: true });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.valor.resumen).toMatchObject({ pendientes: 3, partidasAbiertas: 1, corte: { cuando: AHORA }, segmentos: { por_aprobar: 1 } });
    expect(r.valor.pestana === "desembolsos" && r.valor.filas.elementos[0]).toMatchObject({ movimiento: "MV-004802", estado: "por_aprobar", valor: 25_000_000, masDelUmbral: true, vence: "2027-01-08" });
    expect(api.llamadas.find((l) => l.ruta === "/admin/finanzas/desembolsos")?.consulta).toMatchObject({ segmento: "por_aprobar", mas_del_umbral: "true" });
    const der = await repo.colaFinanzas(t, { pestana: "derechos" });
    expect(der).toMatchObject({ ok: true, valor: { pestana: "libro" } });
  });

  it("detalle del desembolso: liquidación, cuenta, chequeos y acciones (por el código MV)", async () => {
    await repo.colaFinanzas(t, { pestana: "desembolsos", segmento: "por_aprobar" });
    const r = await repo.detalleDesembolso(t, "MV-004802");
    if (!r.ok) throw new Error(r.mensaje);
    expect(api.llamadas.map((l) => l.ruta)).toContain("/admin/finanzas/desembolsos/RF-00210");
    expect(r.valor.liquidacion).toMatchObject({ vendidos: 400, vendido: 32_000_000, recaudadoPasarela: 31_920_000, comision: 0, devolucionComision: 3_840_000, devolucionDerechos: 6_720_000, comisionPorcentaje: 8, pasarelaPorcentaje: 2.9, derechos: { porcentaje: 14, valor: 11_200_000 } });
    expect(r.valor.cuenta).toEqual({ titular: "Motos del Pacífico S.A.S.", nit: "915510805-1", tipo: "corriente", terminacion: "4321", verificada: "2026-11-01" });
    expect(r.valor.aprobacionesRequeridas).toBe(2);
    expect(r.valor.pidio).toEqual({ quien: "agomez", cuando: AHORA });
    expect(r.valor.acciones).toEqual({ pedir: { razon: "estado" }, aprobar: true, retener: true, liberar: { razon: "estado" } });
  });

  it("aprobar: la 1 por el módulo; la 2 por /admin/aprobaciones (desembolso.aprobar_mayor); quien pidió → MISMA_PERSONA", async () => {
    let estado = "por_aprobar";
    api.en("GET /admin/finanzas/desembolsos/{codigo}", () => ({ cuerpo: detalleDesembolso({ estado, doble: estado === "aprobacion_1" ? { accion: "desembolso_mayor", aprobacion: "DA-000010", motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" }, primera: { quien: persona("crios", "Camila Ríos"), cuando: AHORA }, segunda: null } : null }) }));
    api.en("POST /admin/finanzas/desembolsos/{codigo}/aprobacion", () => {
      estado = "aprobacion_1";
      return { cuerpo: detalleDesembolso({ estado }) };
    });
    api.en("POST /admin/aprobaciones/{id}/aprobacion", (l) =>
      l.token === t ? { estado: 409, cuerpo: errorApi("MISMA_PERSONA", "Ya diste la primera aprobación.") } : { cuerpo: {} },
    );
    const a1 = await repo.aprobarDesembolso(t, "RF-00210" as never, { revisado: true, motivo: { codigo: "entrega_cerrada_conciliado", detalle: "" } });
    expect(a1).toMatchObject({ ok: true, valor: { estado: "aprobacion_1" } });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/finanzas/desembolsos/RF-00210/aprobacion", cuerpo: { revisado: true, motivo_codigo: "entrega_cerrada_conciliado" } });
    const a2 = await repo.aprobarDesembolso(t, "RF-00210" as never, { revisado: true, motivo: { codigo: "otro", detalle: "Revisé la cuenta." } });
    expect(a2).toEqual({ ok: false, error: "misma_persona", mensaje: "Ya diste la primera aprobación." });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/aprobaciones/DA-000010/aprobacion", cuerpo: { nota: "Revisé la cuenta." } });
    const otra = await ingresar("dcardenas");
    expect(await repo.aprobarDesembolso(otra, "RF-00210" as never, { revisado: true })).toMatchObject({ ok: true });
  });

  it("retener (POST) y liberar (DELETE con el motivo en la consulta)", async () => {
    api.en("POST /admin/finanzas/desembolsos/{codigo}/retencion", () => ({ cuerpo: detalleDesembolso({ estado: "retenido", retencion: { causa: "manual", motivo: { codigo: "investigacion_fraude", detalle: "Revisión" }, quien: persona("crios", "Camila Ríos"), cuando: AHORA } }) }));
    api.en("DELETE /admin/finanzas/desembolsos/{codigo}/retencion", () => ({ cuerpo: detalleDesembolso() }));
    const r = await repo.retenerDesembolso(t, "RF-00210" as never, { codigo: "investigacion_fraude", detalle: "Revisión de compras." });
    expect(r).toMatchObject({ ok: true, valor: { estado: "retenido", retencion: { causa: "manual", quien: "crios", motivo: { codigo: "investigacion_fraude" } } } });
    await repo.liberarDesembolso(t, "RF-00210" as never, { codigo: "revision_terminada", detalle: "Sin hallazgos." });
    expect(api.escrituras().at(-1)).toMatchObject({ metodo: "DELETE", consulta: { motivo_codigo: "revision_terminada", motivo_detalle: "Sin hallazgos." } });
  });

  it("conciliación: detalle con partidas, explicar una partida y conciliar", async () => {
    const det: J = {
      rifa: rifaBreve, estado: "con_diferencia", diferencia: 80_000, boletos: 400, pagos: 401, partidas: 1, partidas_abiertas: 1, corte: AHORA,
      clover: { boletos: 400, valor: 32_000_000 }, pasarela: { pagos: 401, valor: 32_080_000, contracargos: { cantidad: 0, valor: 0 }, neto: 32_080_000 },
      lista: [{ id: "PT-0001", usuario: { codigo: "US-104871", alias: "compras.ya" }, tipo: "cobro_duplicado", boleto: 12, detalle: "Cobro doble", valor: 80_000, estado: "abierta", nota: null, caso: null, acciones: ["pedir_devolucion", "marcar_explicada", "abrir_caso"] }],
      acciones: { conciliar: { razon: "partidas_abiertas", cantidad: 1 } },
    };
    api.en("GET /admin/finanzas/conciliacion/{codigo}", () => ({ cuerpo: det }));
    api.en("POST /admin/finanzas/conciliacion/{codigo}/partidas/{p}/explicacion", () => ({ cuerpo: { ...det, lista: [{ ...(det.lista as J[])[0], estado: "explicada", nota: "Ajuste" }] } }));
    api.en("POST /admin/finanzas/conciliacion/{codigo}/cierre", () => ({ cuerpo: { ...det, estado: "conciliado", partidas_abiertas: 0 } }));
    const d = await repo.detalleConciliacion(t, "RF-00210");
    expect(d).toMatchObject({ ok: true, valor: { diferencia: 80_000, partidasAbiertas: 1, lista: [{ id: "PT-0001", tipo: "cobro_duplicado", usuario: { id: "US-104871" } }], acciones: { conciliar: { razon: "partidas_abiertas", cantidad: 1 } } } });
    const e = await repo.marcarPartidaExplicada(t, "RF-00210", "PT-0001" as never, { codigo: "ajuste_pasarela", detalle: "La pasarela corrigió el cobro." });
    expect(e).toMatchObject({ ok: true, valor: { estado: "explicada" } });
    expect((await repo.conciliarRifa(t, "RF-00210")).ok).toBe(true);
  });

  it("devoluciones: la segunda aprobación va por /admin/aprobaciones; pedir sin partida no se puede con la API", async () => {
    const dev = (estado: string): J => ({
      id: "DV-000001", tipo: "compradores_rifa", rifa: rifaBreve, estado, valor: 160_000, destinatarios: 2, primer_destinatario: { codigo: "US-1", alias: "a" }, vence: AHORA, pagada: null,
      lista: [{ usuario: { codigo: "US-1", alias: "a" }, boleto: 1, valor: 80_000, estado: "pendiente" }], boletos: 2, precio: 80_000, comision: 0,
      motivo: { codigo: "rifa_suspendida", texto: "Rifa suspendida", detalle: "Ganador no vendido" }, contexto: null,
      pidio: { actor: { tipo: "sistema" }, cuando: AHORA },
      doble: estado === "aprobacion_1" ? { accion: "devolver_dinero", aprobacion: "DA-000011", primera: { quien: persona("crios", "Camila Ríos"), cuando: AHORA }, segunda: null } : null,
      retencion: null, caso: null, partida: null, acciones: { aprobar: true, retener: true, reintentar: { razon: "estado" } },
    });
    api.en("GET /admin/finanzas/devoluciones/{codigo}", () => ({ cuerpo: dev("aprobacion_1") }));
    api.en("POST /admin/aprobaciones/{id}/aprobacion", () => ({ cuerpo: {} }));
    const r = await repo.detalleDevolucion(t, "DV-000001" as never);
    expect(r).toMatchObject({ ok: true, valor: { estado: "aprobacion_1", pidio: { actor: { tipo: "sistema" } }, doble: { accion: "devolver_dinero", primera: { quien: "crios" } } } });
    const a = await repo.aprobarDevolucion(t, "DV-000001" as never, { codigo: "otro", detalle: "Revisé la lista de compradores." });
    expect(a.ok).toBe(true);
    expect(api.escrituras().at(-1)?.ruta).toBe("/admin/aprobaciones/DA-000011/aprobacion");
    const sinPartida = await repo.pedirDevolucion(t, { rifa: "RF-00210", destinatarios: [], motivo: { codigo: "otro", detalle: "x".repeat(12) } });
    expect(sinPartida).toMatchObject({ ok: false, error: "estado_invalido" });
  });

  it("contracargos: detalle, responder con evidencias y aceptar con motivo", async () => {
    const cc = (estado: string): J => ({
      id: "CC-000001", rifa: rifaBreve, usuario: { codigo: "US-104871", alias: "compras.ya" }, boleto: 12, valor: 80_000, estado, recibido: AHORA, vence: "2026-12-11T23:59:00-05:00",
      pago: { referencia: "PG-1", cuando: AHORA, nominativo_a: "Diana S.", medio: "tarjeta" }, motivo_banco: "No reconoce la compra",
      evidencias: [{ codigo: "boleto_nominativo", texto: "Boleto nominativo", disponible: true }],
      respuesta: null, aceptado: null, acciones: { responder: true, aceptar: true }, respuesta_llega_al_banco: false,
    });
    api.en("GET /admin/finanzas/contracargos/{codigo}", () => ({ cuerpo: cc("por_responder") }));
    api.en("POST /admin/finanzas/contracargos/{codigo}/respuesta", () => ({ cuerpo: { ...cc("respondido"), mensaje: "Guardamos la respuesta. Todavía no le llega al banco." } }));
    api.en("POST /admin/finanzas/contracargos/{codigo}/aceptacion", () => ({ cuerpo: cc("perdido") }));
    // Nadie miró si el banco verificó el pago: no se dice «Sin verificación».
    expect(detalleContracargo(cc("por_responder")).pago).not.toHaveProperty("verificacionBanco");
    expect(await repo.detalleContracargo(t, "CC-000001" as never)).toMatchObject({ ok: true, valor: { boleto: 12, motivoBanco: "No reconoce la compra", pago: { nominativoA: "Diana S." }, vence: "2026-12-11" } });
    expect(await repo.responderContracargo(t, "CC-000001" as never, ["boleto_nominativo"])).toMatchObject({ ok: true, valor: { estado: "respondido" }, mensaje: "Guardamos la respuesta. Todavía no le llega al banco." });
    expect(detalleContracargo({ ...cc("respondido"), respuesta: { quien: null, cuando: AHORA, evidencias: ["boleto_nominativo"], envio: "enviada", enviada_en: AHORA } }).respuesta).toMatchObject({ envio: "enviada", enviadaEn: expect.any(String) });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ evidencias: ["boleto_nominativo"] });
    expect(await repo.aceptarContracargo(t, "CC-000001" as never, { codigo: "sin_evidencia", detalle: "No hay cómo probarlo." })).toMatchObject({ ok: true, valor: { estado: "perdido" } });
  });
});

describe("A6 · ganador no vendido y A11 · interruptor de ventas", () => {
  const sorteo = (extra: Partial<C.SorteoDetalle> = {}): C.SorteoDetalle => ({
    id: "sor-2", rifa_codigo: "RF-00244", rifa_nombre: "Televisor", rifa_estado: "ganador_no_vendido", loteria: "Lotería de Medellín",
    fecha_sorteo: "2026-12-04T23:00:00-05:00", intento: 2, cifras: 2, estado: "programado", resultado: null, fuentes_capturadas: 0, coinciden: null,
    vendidos: 30, emitidos: 100, correccion_pendiente: false, regla: "", capturas: [], diferencias: [], numero_premio_mayor: null, serie: null,
    numero_ganador: null, boleto_ganador: null, reporte: null,
    separacion: { aprobaron_la_rifa: [], fuente_1: null, fuente_2: null, confirmo: null, puedes_capturar: true, puedes_confirmar: true, razon: null },
    confirmado_en: null, siguiente_intento: null, mensaje: null, anteriores: [], correccion: null, ...extra,
  });
  const rifa: J = {
    codigo: "RF-00244", estado: "ganador_no_vendido", modo_operador: "simulado",
    premio: { nombre: "Televisor", categoria: null, descripcion: null, valor: 3_000_000, fotos: [], portada: null, video: null },
    numeros: { cantidad: 100, precio: 150_000, total_emitido: 15_000_000, numeracion: null, ayuda: null, ayuda_precio: null, regla_40: null },
    sorteo: { loteria: { codigo: "medellin", nombre: "Lotería de Medellín", juega: "" }, fecha_sorteo: "2026-12-04T23:00:00-05:00", fecha_texto: null, cierre_texto: null, cierre_ventas_en: null, ganador: null, como_se_elige: null, ejemplo: null, rango: null, regla_no_vendido: null, siguiente_sorteo: null },
    evidencias: [], poliza: { modo: null, aseguradora: null, numero: null, valor_asegurado: null, vigente_hasta: null, documento_ref: null, tipo: null, prima: null, prima_texto: null, vigencia_minima: null, requisitos: [], texto: null },
    pagos_previos: [], derechos_pagados: null, comision_pagada: null, poliza_pagada: null, comprobante_derechos: null, rifador: null, chequeo: [], chequeo_resumen: "",
    observaciones: null, radicado: null, numero_autorizacion: null, autorizada_en: null, historial: [], tramites: [],
  };

  it("«Próximo a reprogramar» con la decisión de la API (regla automática → nuevo intento)", async () => {
    const t = await ingresar("dcardenas");
    api.en("GET /admin/sorteos", () => ({ cuerpo: pag([{ ...sorteo(), separacion: undefined } as unknown as C.SorteoResumen]) }));
    api.en("GET /admin/sorteos/{id}", () => ({ cuerpo: sorteo() }));
    api.en("GET /admin/rifas/{codigo}", () => ({ cuerpo: rifa }));
    api.en("GET /tamanos-rifa", () => ({ cuerpo: [] }));
    api.en("GET /admin/rifas/{codigo}/ganador-no-vendido", () => ({
      cuerpo: { rifa_codigo: "RF-00244", estado_rifa: "ganador_no_vendido", regla: "sortear_de_nuevo", sin_resolver: false, nuevo_intento: { intento: 2, fecha: "2026-12-04T23:00:00-05:00" }, resolucion: null, opciones: ["sortear_de_nuevo", "devolver_a_compradores"] },
    }));
    const d = await repo.detalleSorteo(t, "RF-00244");
    expect(d?.falta).toEqual({ tipo: "reprogramar", respuesta: "aprobada" });
    expect(d?.numeros).toEqual({ vendido: 30, disponible: 70 });
    expect(d?.reprogramacion).toMatchObject({ nuevaFecha: "2026-12-04T23:00:00-05:00", loteria: "medellin", respuesta: { tipo: "aprobada", detalle: "Intento 2" } });
    // 503 MODULO_NO_DISPONIBLE: sigue el detalle, sin la reprogramación.
    api.en("GET /admin/rifas/{codigo}/ganador-no-vendido", () => ({ estado: 503, cuerpo: errorApi("MODULO_NO_DISPONIBLE", "Todavía no disponible.") }));
    const sin = await repo.detalleSorteo(t, "RF-00244");
    expect(sin?.reprogramacion).toBeUndefined();
    expect(sin?.falta.tipo).toBe("reprogramar");
  });

  it("resolver el ganador no vendido: POST …/resolucion; 409 YA_RESUELTO y 503 llegan con su mensaje", async () => {
    const t = await ingresar("dcardenas");
    let veces = 0;
    api.en("POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion", () => {
      veces += 1;
      if (veces === 1) return { cuerpo: { rifa_codigo: "RF-00244", efecto: { nuevo_intento: 2 } } };
      if (veces === 2) return { estado: 409, cuerpo: errorApi("YA_RESUELTO", "Esta rifa ya tiene una decisión.") };
      return { estado: 503, cuerpo: errorApi("MODULO_NO_DISPONIBLE", "Todavía no está disponible.") };
    });
    expect(await repo.resolverGanadorNoVendido(t, "RF-00244", "sortear_de_nuevo", "Regla vigente.")).toMatchObject({ ok: true, mensaje: "Se programó un nuevo sorteo. Queda en la bitácora." });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/rifas/RF-00244/ganador-no-vendido/resolucion", cuerpo: { opcion: "sortear_de_nuevo", nota: "Regla vigente." } });
    expect(await repo.resolverGanadorNoVendido(t, "RF-00244", "devolver_a_compradores")).toMatchObject({ ok: false, mensaje: "Esta rifa ya tiene una decisión." });
    expect(await repo.resolverGanadorNoVendido(t, "RF-00244", "devolver_a_compradores")).toEqual({ ok: false, error: "red", mensaje: "Todavía no está disponible." });
  });

  it("A11 suspender es inmediato; pedir que se reanuden deja un pedido de dos personas", async () => {
    const t = await ingresar("dcardenas");
    api.en("GET /admin/configuracion", () => ({ cuerpo: { puedes: { editar: true } } }));
    api.en("GET /admin/configuracion/historial", () => ({ cuerpo: pag([]) }));
    let reanudacion: Record<string, unknown> | null = null;
    let suspendidas = false;
    const ventas = () => ({ cuerpo: { suspendidas, desde: suspendidas ? AHORA : null, por: null, motivo: null, reanudacion, puedes_suspender: true, puedes_reanudar: true, aviso: null } });
    api.en("GET /admin/ventas/suspension", ventas);
    api.en("POST /admin/ventas/suspension", () => ((suspendidas = true), ventas()));
    api.en("DELETE /admin/ventas/suspension", () => {
      reanudacion = {
        codigo: "DA-00030", estado: "pendiente", motivo: { codigo: "falla_resuelta", detalle: "La pasarela ya responde." }, datos: {},
        primera: { quien: persona("dcardenas", "Daniel Cárdenas"), cuando: AHORA }, segunda: null, puedes_aprobar: false, puedes_rechazar: false, razon: null,
      };
      return ventas();
    });
    const c = await repo.configuracion(t);
    if (!c.ok) throw new Error(c.mensaje);
    expect(c.valor.ventas.suspendidas).toBe(false);
    expect(c.valor.acciones.suspender).toBe(true);
    expect(await repo.suspenderVentas(t, { codigo: "falla_pasarela", detalle: "La pasarela no responde." })).toMatchObject({ ok: true });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ motivo_codigo: "falla_pasarela", motivo_detalle: "La pasarela no responde." });
    const p = await repo.proponerCambioConfiguracion(t, { objeto: { tipo: "ventas" }, nuevo: false, vigenteDesde: "2026-12-04", motivo: { codigo: "falla_resuelta", detalle: "La pasarela ya responde." } });
    expect(p).toMatchObject({ ok: true, valor: { id: "DA-00030", estado: "pendiente" } });
    expect(api.escrituras().at(-1)).toMatchObject({ metodo: "DELETE", ruta: "/admin/ventas/suspension" });
    const d = await repo.configuracion(t);
    expect(d.ok && d.valor.ventas.suspendidas).toBe(true);
    expect(d.ok && d.valor.cambios.filter((x) => x.id === ("DA-00030" as never))).toHaveLength(1);
  });
});
