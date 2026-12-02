/**
 * A10–A12 · lectura de la URL y textos de los filtros (funciones puras, sin React).
 * La URL es la única fuente de verdad de filtros, página, registro abierto y
 * cambios sin guardar de A11, así que todo se puede compartir y volver a abrir.
 */
import type { ClavePersona, EstadoRifa, IdRifa, IdUsuario, Loteria, Rol } from "@/datos/tipos/comun";
import type {
  CategoriaPremio, CodigoEventoUsuario, FiltroBitacoraTabla, FiltroFiscalizacion, ObjetoCambio, OrigenBitacora, PersonaConfigurada,
  TipoAccionBitacora,
} from "@/datos/tipos/dinero";
import { EVENTO_USUARIO, TEXTO_ORIGEN, TEXTO_TIPO_ACCION } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";

/** Rango por omisión de la bitácora (A10 y la pestaña Bitácora de A12). */
export const DESDE_BITACORA = "2026-12-01";
export const HASTA_BITACORA = "2026-12-04";
/** Inicio por omisión de A12 (el final es hoy). */
export const DESDE_FISCAL = "2026-10-01";
/** Filas por página en las tablas del grupo. */
export const POR_PAGINA = 8;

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

export function filtrosBitacora(p: Parametros): FiltrosBitacoraUrl {
  const desde = aIso(uno(p, "desde")) ?? DESDE_BITACORA;
  const hasta = aIso(uno(p, "hasta")) ?? HASTA_BITACORA;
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
  const activos = !!(rifa || quien || busqueda || tipos.length || origenes.length || codigoUsuario || eventos.length || desde !== DESDE_BITACORA || hasta !== HASTA_BITACORA);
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

/** Línea Mono del diálogo de exportar: «Rifa: Todas · Usuario: Todos · Tipo de acción: Todas · Origen: Todos». */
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
  const desde = aIso(uno(p, "desde")) ?? DESDE_FISCAL;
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
  const activos = !!(filtro.loteria || filtro.estado || filtro.rifador || filtro.busqueda || desde !== DESDE_FISCAL || hasta !== hoy);
  return { filtro, pagina, activos };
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

const CLAVES_AJUSTE = ["derechos", "premio_minimo", "comision", "pasarela", "rifas_mes", "dias_sorteo", "plazo_entrega", "umbral_desembolso"];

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

/** Un cambio sin guardar de A11 (sin doble aprobación). */
export type CambioSinGuardar =
  | { tipo: "categoria"; codigo: string; nombre: string; antes: boolean; despues: boolean }
  | { tipo: "rol"; clave: ClavePersona; nombre: string; antes: Rol; despues: Rol };

/**
 * Cambios sin guardar de A11: la URL guarda el valor deseado (`cat=deportes:true`,
 * `rol=jtorres:cumplimiento`) y solo cuenta lo que difiere de lo guardado.
 */
export function cambiosSinGuardar(
  p: Parametros,
  categorias: CategoriaPremio[],
  equipo: Pick<PersonaConfigurada, "clave" | "nombre" | "rol">[],
): CambioSinGuardar[] {
  const r: CambioSinGuardar[] = [];
  const vistos = new Set<string>();
  for (const x of todos(p, "cat")) {
    const [codigo = "", v = ""] = x.split(":");
    const c = categorias.find((y) => y.codigo === codigo);
    if (!c || vistos.has(`c:${codigo}`) || (v !== "true" && v !== "false")) continue;
    vistos.add(`c:${codigo}`);
    const despues = v === "true";
    if (despues !== c.habilitada) r.push({ tipo: "categoria", codigo, nombre: c.nombre, antes: c.habilitada, despues });
  }
  for (const x of todos(p, "rol")) {
    const [clave = "", rol = ""] = x.split(":");
    const persona = equipo.find((y) => y.clave === clave);
    if (!persona || vistos.has(`r:${clave}`) || !rol) continue;
    vistos.add(`r:${clave}`);
    if (rol !== persona.rol) r.push({ tipo: "rol", clave: persona.clave, nombre: persona.nombre, antes: persona.rol, despues: rol as Rol });
  }
  return r;
}

/** Valores de la URL para un conjunto de cambios sin guardar. */
export function parametrosSinGuardar(cambios: CambioSinGuardar[]): { cat: string[]; rol: string[] } {
  return {
    cat: cambios.flatMap((c) => (c.tipo === "categoria" ? [`${c.codigo}:${c.despues}`] : [])),
    rol: cambios.flatMap((c) => (c.tipo === "rol" ? [`${c.clave}:${c.despues}`] : [])),
  };
}

/** Línea corta de la barra: «Categoría Deportes habilitada», «Julián Torres pasa a Cumplimiento». */
export function textoCambio(c: CambioSinGuardar, textoRol: (r: Rol) => string): string {
  if (c.tipo === "categoria") return `Categoría ${c.nombre} ${c.despues ? "habilitada" : "deshabilitada"}`;
  return `${c.nombre} pasa a ${textoRol(c.despues)}`;
}

/** Línea del resumen del diálogo: «Categorías de premio · Deportes: Deshabilitada → Habilitada». */
export function resumenCambio(c: CambioSinGuardar, textoRol: (r: Rol) => string): string {
  if (c.tipo === "categoria") {
    return `Categorías de premio · ${c.nombre}: ${c.antes ? "Habilitada" : "Deshabilitada"} → ${c.despues ? "Habilitada" : "Deshabilitada"}`;
  }
  return `Personas del equipo · ${c.nombre}: ${textoRol(c.antes)} → ${textoRol(c.despues)}`;
}
