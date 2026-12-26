/**
 * A10–A12 · lectura de la URL y textos de los filtros (funciones puras, sin React).
 * La URL es la única fuente de verdad de filtros, página, registro abierto y
 * cambios sin guardar de A11, así que todo se puede compartir y volver a abrir.
 */
import type { EstadoRifa, IdRifa, IdUsuario, Loteria } from "@/datos/tipos/comun";
import type {
  CategoriaPremio, CodigoEventoUsuario, FiltroBitacoraTabla, FiltroFiscalizacion, ObjetoCambio, OrigenBitacora,
  TipoAccionBitacora,
} from "@/datos/tipos/dinero";
import { EVENTO_USUARIO, TEXTO_ORIGEN, TEXTO_TIPO_ACCION } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";

/** Rango por omisión de la bitácora (A10 y la pestaña Bitácora de A12). */
export const DESDE_BITACORA = "2026-12-01";
export const HASTA_BITACORA = "2026-12-04";
/** Inicio por omisión de A12 (el final es hoy): el primer día de hace dos meses. */
export function desdeFiscal(hoy: string): string {
  const [a = 0, m = 1] = hoy.split("-").map(Number);
  return new Date(Date.UTC(a, m - 3, 1)).toISOString().slice(0, 10);
}
/** `n` días antes de `hoy` («2026-12-04»). */
const diasAntes = (hoy: string, n: number): string => new Date(Date.parse(`${hoy}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/** Filas por página en las tablas del grupo; la bitácora, que es solo una lista, lleva diez. */
export const POR_PAGINA = 8;
export const POR_PAGINA_BITACORA = 10;

// ───────────────────────────── Parámetros ─────────────────────────────

/** Todos los valores de un parámetro, aceptando repetidos (`tipo=a&tipo=b`) y con coma (`tipo=a,b`). */
export function todos(p: Parametros, clave: string): string[] {
  const v = p[clave];
  const lista = v === undefined ? [] : Array.isArray(v) ? v : [v];
  return lista.flatMap((x) => x.split(",")).map((x) => x.trim()).filter(Boolean);
}

/** Primer valor no vacío de un parámetro. */
export function uno(p: Parametros, clave: string): string | undefined {
  return todos(p, clave)[0];
}

/**
 * Arma una URL desde parámetros, admitiendo listas. `cambios` reemplaza (o borra con
 * `undefined`) las claves dadas; el resto de `actuales` se conserva tal cual.
 */
export function urlLista(
  ruta: string,
  actuales: Parametros,
  cambios: Record<string, string | number | string[] | undefined> = {},
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(actuales)) {
    if (k in cambios) continue;
    for (const x of v === undefined ? [] : Array.isArray(v) ? v : [v]) if (x !== "") sp.append(k, x);
  }
  for (const [k, v] of Object.entries(cambios)) {
    if (v === undefined) continue;
    for (const x of Array.isArray(v) ? v : [String(v)]) if (x !== "") sp.append(k, x);
  }
  const q = sp.toString();
  return q ? `${ruta}?${q}` : ruta;
}

/**
 * Los mismos parámetros con cada lista en un solo valor («tipo=a,b»), para las piezas del marco
 * que conservan un valor por parámetro. Suelta el panel de filtros y lo que se le pida.
 */
export function plano(p: Parametros, soltar: string[] = []): Parametros {
  const fuera = new Set(["filtros", ...soltar]);
  return Object.fromEntries(Object.keys(p).filter((k) => !fuera.has(k) && todos(p, k).length > 0).map((k) => [k, todos(p, k).join(",")]));
}

/** Un filtro puesto: su texto y la dirección sin él. */
export interface FiltroPuesto {
  clave: string;
  texto: string;
  href: string;
}

// ───────────────────────────── Fechas ─────────────────────────────

/** «04/12/2026» o «2026-12-04» → «2026-12-04». Devuelve `undefined` si no es una fecha válida. */
export function aIso(texto: string | null | undefined): string | undefined {
  const t = (texto ?? "").trim();
  let a: string, m: string, d: string;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const dia = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (iso) [, a, m, d] = iso as unknown as [string, string, string, string];
  else if (dia) {
    a = dia[3] ?? "";
    m = (dia[2] ?? "").padStart(2, "0");
    d = (dia[1] ?? "").padStart(2, "0");
  } else return undefined;
  const f = new Date(`${a}-${m}-${d}T12:00:00Z`);
  if (Number.isNaN(f.getTime()) || f.getUTCDate() !== Number(d) || f.getUTCMonth() + 1 !== Number(m)) return undefined;
  return `${a}-${m}-${d}`;
}

/** «2026-12-04» → «04/12/2026». */
export function aDia(iso: string): string {
  const [a = "", m = "", d = ""] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «del 1 al 4 de diciembre», «del 28/11/2026 al 04/12/2026» o «del 4 de diciembre». */
export function textoRango(desde: string, hasta: string): string {
  const [ad, md, dd] = desde.split("-").map(Number);
  const [ah, mh, dh] = hasta.split("-").map(Number);
  if (ad !== ah || md !== mh) return `del ${aDia(desde)} al ${aDia(hasta)}`;
  const mes = MESES[(md ?? 1) - 1];
  return dd === dh ? `del ${dd} de ${mes}` : `del ${dd} al ${dh} de ${mes}`;
}

/** Primer día del mes siguiente a `hoy` («2026-12-04» → «2027-01-01»): vigencia por omisión de un cambio. */
export function primeroDelMesSiguiente(hoy: string): string {
  const [a = 0, m = 0] = hoy.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}

// ───────────────────────────── A10 · Bitácora ─────────────────────────────

export interface FiltrosBitacoraUrl {
  /** Filtro listo para `bitacoraTabla` (sin página). */
  filtro: Omit<FiltroBitacoraTabla, "pagina" | "porPagina">;
  desde: string;
  hasta: string;
  pagina: number;
  /** ¿Hay algún filtro distinto del rango por omisión? */
  activos: boolean;
}

const TIPOS = Object.keys(TEXTO_TIPO_ACCION) as TipoAccionBitacora[];
const ORIGENES = Object.keys(TEXTO_ORIGEN) as OrigenBitacora[];
const EVENTOS = Object.keys(EVENTO_USUARIO) as CodigoEventoUsuario[];

/** «EV-06 · Compra». */
export function textoEvento(e: CodigoEventoUsuario): string {
  return `${EVENTO_USUARIO[e].codigo} · ${EVENTO_USUARIO[e].texto}`;
}

/**
 * `hoy` llega solo con el servidor: el rango por omisión son los últimos 30 días, o el último año
 * si ya se busca algo puntual (una rifa, una persona, un caso). Sin `hoy`, el rango del ejemplo.
 */
export function filtrosBitacora(p: Parametros, hoy?: string): FiltrosBitacoraUrl {
  const puntual = ["rifa", "quien", "q", "usuario_codigo"].some((k) => uno(p, k));
  const desdeOmision = hoy ? diasAntes(hoy, puntual ? 365 : 29) : DESDE_BITACORA;
  const hastaOmision = hoy ?? HASTA_BITACORA;
  const desde = aIso(uno(p, "desde")) ?? desdeOmision;
  const hasta = aIso(uno(p, "hasta")) ?? hastaOmision;
  const rifa = uno(p, "rifa")?.toUpperCase();
  const quien = uno(p, "quien");
  const busqueda = uno(p, "q");
  const tipos = todos(p, "tipo").filter((t): t is TipoAccionBitacora => (TIPOS as string[]).includes(t));
  const origenes = todos(p, "origen").filter((o): o is OrigenBitacora => (ORIGENES as string[]).includes(o));
  // A-25: código de usuario de la app (US-…) y eventos por usuario (EV-01 a EV-08).
  const codigo = uno(p, "usuario_codigo")?.toUpperCase().replace(/\s/g, "");
  const codigoUsuario = codigo && /^US-\d+$/.test(codigo) ? (codigo as IdUsuario) : undefined;
  const eventos = todos(p, "evento").filter((e): e is CodigoEventoUsuario => (EVENTOS as string[]).includes(e));
  const filtro: FiltrosBitacoraUrl["filtro"] = { desde, hasta };
  if (codigoUsuario) filtro.codigoUsuario = codigoUsuario;
  if (eventos.length) filtro.eventos = eventos;
  if (rifa) filtro.rifa = rifa as IdRifa;
  if (quien) filtro.quien = quien;
  if (busqueda) filtro.busqueda = busqueda;
  if (tipos.length) filtro.tipos = tipos;
  if (origenes.length) filtro.origenes = origenes;
  const pagina = Math.max(1, Math.floor(Number(uno(p, "pagina") ?? 1)) || 1);
  const activos = !!(rifa || quien || busqueda || tipos.length || origenes.length || codigoUsuario || eventos.length || desde !== desdeOmision || hasta !== hastaOmision);
  return { filtro, desde, hasta, pagina, activos };
}

/** Textos de los chips: «Rifa: Todas», «Tipo de acción: Desembolso», «Origen: 2». */
export function textosFiltroBitacora(f: FiltrosBitacoraUrl["filtro"]): {
  rifa: string; usuario: string; tipos: string; origenes: string; codigo: string; eventos: string;
} {
  const lista = (v: string[], todas: string) => (v.length === 0 ? todas : v.length === 1 ? (v[0] ?? todas) : String(v.length));
  return {
    rifa: `Rifa: ${f.rifa ?? "Todas"}`,
    usuario: `Usuario: ${f.quien ?? "Todos"}`,
    tipos: `Tipo de acción: ${lista((f.tipos ?? []).map((t) => TEXTO_TIPO_ACCION[t]), "Todas")}`,
    origenes: `Origen: ${lista((f.origenes ?? []).map((o) => TEXTO_ORIGEN[o]), "Todos")}`,
    codigo: `Código de usuario: ${f.codigoUsuario ?? "Todos"}`,
    eventos: `Evento: ${lista((f.eventos ?? []).map((e) => EVENTO_USUARIO[e].codigo), "Todos")}`,
  };
}

/** Los filtros puestos de la bitácora, cada uno con la dirección que lo quita. */
export function puestosBitacora(ruta: string, p: Parametros, f: FiltrosBitacoraUrl["filtro"]): FiltroPuesto[] {
  const base = plano(p, ["pagina", "id", "accion"]);
  const sin = (clave: string, resto: string[] = []) => urlLista(ruta, base, { [clave]: resto.length ? resto.join(",") : undefined });
  const r: FiltroPuesto[] = [];
  if (f.busqueda) r.push({ clave: "q", texto: `«${f.busqueda}»`, href: sin("q") });
  if (f.rifa) r.push({ clave: "rifa", texto: f.rifa, href: sin("rifa") });
  if (f.codigoUsuario) r.push({ clave: "usuario_codigo", texto: f.codigoUsuario, href: sin("usuario_codigo") });
  if (f.quien) r.push({ clave: "quien", texto: f.quien, href: sin("quien") });
  for (const t of f.tipos ?? []) r.push({ clave: `tipo-${t}`, texto: TEXTO_TIPO_ACCION[t], href: sin("tipo", (f.tipos ?? []).filter((x) => x !== t)) });
  for (const o of f.origenes ?? []) r.push({ clave: `origen-${o}`, texto: `Origen: ${TEXTO_ORIGEN[o]}`, href: sin("origen", (f.origenes ?? []).filter((x) => x !== o)) });
  for (const e of f.eventos ?? []) r.push({ clave: `evento-${e}`, texto: `Evento: ${EVENTO_USUARIO[e].texto}`, href: sin("evento", (f.eventos ?? []).filter((x) => x !== e)) });
  return r;
}

/** Línea del diálogo de exportar: «Rifa: Todas · Usuario: Todos · Tipo de acción: Todas · Origen: Todos». */
export function resumenFiltrosBitacora(f: FiltrosBitacoraUrl["filtro"]): string {
  const t = textosFiltroBitacora(f);
  const todosLosTipos = (f.tipos ?? []).map((x) => TEXTO_TIPO_ACCION[x]).join(", ") || "Todas";
  const todosLosOrigenes = (f.origenes ?? []).map((x) => TEXTO_ORIGEN[x]).join(", ") || "Todos";
  const eventos = (f.eventos ?? []).map(textoEvento).join(", ");
  const extra = `${f.codigoUsuario ? ` · ${t.codigo}` : ""}${eventos ? ` · Evento: ${eventos}` : ""}${f.busqueda ? ` · Búsqueda: ${f.busqueda}` : ""}`;
  return `${t.rifa} · ${t.usuario} · Tipo de acción: ${todosLosTipos} · Origen: ${todosLosOrigenes}${extra}`;
}

/** Parámetros de los filtros de la tabla (sin fechas ni página) para enviarlos al exportar. */
export function parametrosFiltroBitacora(f: FiltrosBitacoraUrl["filtro"]): [string, string][] {
  const r: [string, string][] = [];
  if (f.rifa) r.push(["rifa", f.rifa]);
  if (f.quien) r.push(["quien", f.quien]);
  if (f.busqueda) r.push(["q", f.busqueda]);
  for (const t of f.tipos ?? []) r.push(["tipo", t]);
  for (const o of f.origenes ?? []) r.push(["origen", o]);
  if (f.codigoUsuario) r.push(["usuario_codigo", f.codigoUsuario]);
  for (const e of f.eventos ?? []) r.push(["evento", e]);
  return r;
}

/** Lee los filtros de una exportación de la bitácora desde la URL del route handler. */
export function filtrosExportacionBitacora(sp: URLSearchParams): Omit<FiltroBitacoraTabla, "desde" | "hasta" | "pagina" | "porPagina"> {
  const p: Parametros = {};
  for (const k of new Set(sp.keys())) p[k] = sp.getAll(k);
  const { filtro } = filtrosBitacora(p);
  const { desde: _d, hasta: _h, ...resto } = filtro;
  void _d;
  void _h;
  return resto;
}

// ───────────────────────────── A12 · Fiscalización ─────────────────────────────

export const PESTANAS_FISCAL = ["rifas", "ventas", "resultados", "derechos", "bitacora"] as const;
export type PestanaFiscal = (typeof PESTANAS_FISCAL)[number];
export const TEXTO_PESTANA_FISCAL: Record<PestanaFiscal, string> = {
  rifas: "Rifas",
  ventas: "Ventas",
  resultados: "Resultados",
  derechos: "Derechos",
  bitacora: "Bitácora",
};

/** TA4 · transparencia del sorteo (amplía A12, solo lectura). */
export const PESTANAS_TRANSPARENCIA = ["sorteos", "sellos", "transmisiones"] as const;
export type PestanaTransparencia = (typeof PESTANAS_TRANSPARENCIA)[number];
export const TEXTO_PESTANA_TRANSPARENCIA: Record<PestanaTransparencia, string> = {
  sorteos: "Sorteos y pruebas",
  sellos: "Boletos sellados",
  transmisiones: "Transmisiones",
};
export const esPestanaTransparencia = (x: string): x is PestanaTransparencia => (PESTANAS_TRANSPARENCIA as readonly string[]).includes(x);

const LOTERIAS: Loteria[] = ["medellin", "manizales", "bogota", "boyaca"];

export interface FiltrosFiscalUrl {
  filtro: FiltroFiscalizacion & { desde: string; hasta: string };
  pagina: number;
  activos: boolean;
}

export function filtrosFiscal(p: Parametros, hoy: string): FiltrosFiscalUrl {
  const desde = aIso(uno(p, "desde")) ?? desdeFiscal(hoy);
  const hasta = aIso(uno(p, "hasta")) ?? hoy;
  const filtro: FiltrosFiscalUrl["filtro"] = { desde, hasta };
  const loteria = uno(p, "loteria");
  if (loteria && (LOTERIAS as string[]).includes(loteria)) filtro.loteria = loteria as Loteria;
  const estado = uno(p, "estado");
  if (estado) filtro.estado = estado as EstadoRifa;
  const rifador = uno(p, "rifador");
  if (rifador) filtro.rifador = rifador as IdUsuario;
  const q = uno(p, "q");
  if (q) filtro.busqueda = q;
  const pagina = Math.max(1, Math.floor(Number(uno(p, "pagina") ?? 1)) || 1);
  const activos = !!(filtro.loteria || filtro.estado || filtro.rifador || filtro.busqueda || desde !== desdeFiscal(hoy) || hasta !== hoy);
  return { filtro, pagina, activos };
}

/** Los filtros puestos de A12, cada uno con la dirección que lo quita. */
export function puestosFiscal(ruta: string, p: Parametros, f: FiltroFiscalizacion, textos: { loteria?: string; estado?: string; rifador?: string }): FiltroPuesto[] {
  const base = plano(p, ["pagina", "id", "accion", "comprobante", "desde_ficha"]);
  const sin = (clave: string) => urlLista(ruta, base, { [clave]: undefined });
  const r = new Array<FiltroPuesto>();
  if (f.busqueda) r.push({ clave: "q", texto: `«${f.busqueda}»`, href: sin("q") });
  if (f.loteria) r.push({ clave: "loteria", texto: textos.loteria ?? f.loteria, href: sin("loteria") });
  if (f.estado) r.push({ clave: "estado", texto: textos.estado ?? f.estado, href: sin("estado") });
  if (f.rifador) r.push({ clave: "rifador", texto: textos.rifador ?? f.rifador, href: sin("rifador") });
  return r;
}

/** Parámetros de los filtros de A12 (sin fechas ni página) para exportar con «Aplicar los filtros actuales». */
export function parametrosFiltroFiscal(f: FiltroFiscalizacion): [string, string][] {
  const r: [string, string][] = [];
  if (f.loteria) r.push(["loteria", f.loteria]);
  if (f.estado) r.push(["estado", f.estado]);
  if (f.rifador) r.push(["rifador", f.rifador]);
  if (f.busqueda) r.push(["q", f.busqueda]);
  return r;
}

// ───────────────────────────── A11 · Configuración ─────────────────────────────

/**
 * Codifica un objeto de cambio en la URL: «ajuste:pasarela», «loteria:boyaca:habilitada»,
 * «tamano:100000».
 */
export function codificarObjeto(o: ObjetoCambio): string {
  if (o.tipo === "ajuste") return `ajuste:${o.clave}`;
  if (o.tipo === "loteria") return `loteria:${o.loteria}:${o.campo}`;
  if (o.tipo === "ventas") return "ventas";
  return `tamano:${o.boletos}`;
}

const CLAVES_AJUSTE = ["regalo_dinero", "derechos", "premio_minimo", "premio_minimo_verificada", "comision", "pasarela", "rifas_mes", "dias_sorteo", "plazo_entrega", "umbral_desembolso", "rifas_mes_verificada", "dias_sorteo_verificada", "compra_minima_pesos", "compra_minima_boletos", "pago_solo_tope", "combo_tope"];

export function leerObjeto(texto: string | undefined): ObjetoCambio | undefined {
  const [tipo, a, b] = (texto ?? "").split(":");
  if (tipo === "ajuste" && a && CLAVES_AJUSTE.includes(a)) return { tipo: "ajuste", clave: a as Extract<ObjetoCambio, { tipo: "ajuste" }>["clave"] };
  if (tipo === "loteria" && a && (LOTERIAS as string[]).includes(a)) {
    const campo = b === "dia" || b === "hora" || b === "habilitada" ? b : "dia";
    return { tipo: "loteria", loteria: a as Loteria, campo };
  }
  if (tipo === "tamano" && a && /^\d+$/.test(a)) return { tipo: "tamano", boletos: Number(a) };
  if (tipo === "ventas") return { tipo: "ventas" };
  return undefined;
}

/** Una categoría cambiada sin guardar (A11, no pide doble aprobación). */
export interface CambioSinGuardar {
  codigo: string;
  nombre: string;
  antes: boolean;
  despues: boolean;
}

/** Cambios sin guardar de A11: la URL guarda el valor deseado (`cat=deportes:true`) y solo cuenta lo que difiere de lo guardado. */
export function cambiosSinGuardar(p: Parametros, categorias: CategoriaPremio[]): CambioSinGuardar[] {
  const r: CambioSinGuardar[] = [];
  const vistos = new Set<string>();
  for (const x of todos(p, "cat")) {
    const [codigo = "", v = ""] = x.split(":");
    const c = categorias.find((y) => y.codigo === codigo);
    if (!c || vistos.has(codigo) || (v !== "true" && v !== "false")) continue;
    vistos.add(codigo);
    const despues = v === "true";
    if (despues !== c.habilitada) r.push({ codigo, nombre: c.nombre, antes: c.habilitada, despues });
  }
  return r;
}

/** Valores de `cat=` para un conjunto de cambios sin guardar. */
export const parametrosSinGuardar = (cambios: CambioSinGuardar[]): string[] => cambios.map((c) => `${c.codigo}:${c.despues}`);
