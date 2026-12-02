/**
 * Repositorio «api»: la misma interfaz `Repositorio` contra el backend real
 * (docs/api/openapi.json, segunda ronda: 128 de 128). Se elige con CLOVER_DATOS=api.
 *
 * Qué va contra la API:
 * - A1: usuario + contraseña (`/acceso/panel/ingreso`) y código (`/acceso/panel/segundo-factor`);
 *   sesión con `usuario.permisos`/`solo_lectura`; cierre por inactividad (`motivoCierre`).
 * - Menú y A2: `GET /admin/pendientes` (no escribe en la bitácora).
 * - A3 verificaciones · A4 rifas (cola sin N+1, decisión con códigos, reapertura con doble
 *   aprobación) · A5 trámites (`/admin/tramites`, radicar, respuesta del operador, desistir,
 *   respuesta simulada en ensayo) · A6 sorteos (calendario, capturas con número y serie,
 *   nueva captura, confirmación, corrección con doble aprobación, cierre y reporte previo)
 *   · A7 liquidación con su cuenta · A10/A12 bitácora `/eventos`, detalle y exportación CSV
 *   · A11 tamaños, parámetros, matriz, equipo y cambio de un parámetro con doble aprobación.
 *
 * Todo lo demás (finanzas, entregas, reclamos, moderación, sanciones, asistente, alertas…)
 * sale del repositorio de ejemplo con la misma sesión: el token de la API se registra en
 * `ctx.sesiones` del ejemplo con la persona del equipo.
 *
 * Las reglas (permisos por la matriz, motivo, doble aprobación, separación de funciones)
 * ahora las valida el servidor: el panel manda lo que la persona eligió y muestra el
 * `mensaje` del error tal cual.
 */
import { createHash } from "node:crypto";
import type { RegistroBitacora, Repositorio } from "../repositorio";
import type {
  ClavePersona, DobleAprobacion, Festivo, IdRifa, IdUsuario, Pagina, Parametro, Parametros, Pendientes, Permiso, Persona,
  Resultado, Rol, Sesion,
} from "../tipos/comun";
import type {
  CalendarioSorteos, DiaCalendario, FilaPerfil, FilaRevision, FilaSorteo, FilaTramite, PestanaAutorizaciones,
  PestanaPerfiles, PestanaRifas, PestanaSorteos, Radicado,
} from "../tipos/operacion";
import type {
  ArchivoExportado, Bloqueo as BloqueoDinero, CambioConfiguracion, ClaveAjuste, Configuracion,
  DetalleRegistroBitacora, FilaMatrizPermisos, IdCambioConfiguracion, PersonaConfigurada, TablaBitacora, ValorMatriz,
} from "../tipos/dinero";
import { crearRepositorioEjemplo } from "../ejemplo";
import type { Contexto } from "../ejemplo/contexto";
import { EQUIPO } from "../ejemplo/equipo";
import { PERMISOS_POR_ROL } from "../../reglas/permisos";
import type * as C from "./contrato";
import { ErrorApi, comoFallo, crearCliente, type Metodo, type OpcionesPedido } from "./cliente";
import * as M from "./mapeo";
import { operacionesDinero, type J } from "./dinero";

/** Página de la API: `{items, total, pagina, por_pagina, paginas}` (ESTADO.md). */
export interface PaginaApi<T> {
  items: T[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
}

export interface OpcionesApi {
  /** CLOVER_API_URL por omisión. */
  base?: string;
  /** Para las pruebas: `fetch` simulado. */
  fetch?: typeof fetch;
  /** Repositorio de ejemplo para lo que la API no cubre (se crea uno si no se da). */
  ejemplo?: Repositorio & { ctx: Contexto };
  /**
   * Token de la petición en curso, para las operaciones comunes que no reciben token
   * (`pendientes`, `rifa`, `bitacora`, `equipo`). Por omisión lee la cookie de la sesión del panel.
   */
  tokenDeLaPeticion?: () => Promise<string | null>;
  /** Segundos que se guardan en memoria el entorno, los parámetros y los tamaños. */
  cacheSegundos?: number;
}

export interface Integridad {
  integra: boolean;
  eventos: number;
  rotoEn: string | null;
  ultimaHuella: string;
}

/** Lo que el repositorio «api» agrega a la interfaz común (ver «Pedidos a la sesión» en BRECHAS-api.md). */
export interface ExtrasApi {
  ctx: Contexto;
  /** A6: cierre de ventas y reporte previo (`POST /admin/rifas/{codigo}/cierre-ventas`). */
  cerrarVentas(token: string, id: IdRifa): Promise<Resultado<C.CierreSalida>>;
  /**
   * A6 «ganador no vendido»: decidir si se sortea de nuevo o se devuelve a los compradores
   * (`POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion`). `503 MODULO_NO_DISPONIBLE` → «todavía no disponible».
   */
  resolverGanadorNoVendido(token: string, id: IdRifa, opcion: "sortear_de_nuevo" | "devolver_a_compradores", nota?: string): Promise<Resultado<null>>;
  /** A7: calcular y registrar la liquidación (`POST /admin/rifas/{codigo}/liquidacion`). */
  calcularLiquidacion(token: string, id: IdRifa): Promise<Resultado<C.LiquidacionSalida>>;
  /** A10/A12: integridad de la cadena de huellas (`GET /admin/bitacora/integridad`). */
  integridadBitacora(token: string): Promise<Resultado<Integridad>>;
  /** Listas de motivos del servidor (`GET /admin/motivos`), por lista. */
  motivosApi(token: string, lista?: string): Promise<Resultado<C.MotivoSalida[]>>;
  /** Pendientes de doble aprobación (`GET /admin/aprobaciones`). */
  aprobacionesPendientes(token: string, accion?: string): Promise<Resultado<C.AprobacionSalida[]>>;
  /** Banda de ensayo y modo del operador tal como los da `GET /entorno`. */
  entornoApi(): Promise<C.InfoEntorno>;
}

export type RepositorioApi = Repositorio & ExtrasApi;

/** Nombre de la cookie de sesión del panel (src/locales/sesion.ts). */
const COOKIE_SESION = "clover_panel_sesion";

async function tokenDeCookie(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    return (await cookies()).get(COOKIE_SESION)?.value ?? null;
  } catch {
    return null; // fuera de una petición de Next (pruebas, scripts)
  }
}

/** Sesión de la API ya leída: persona del panel y permisos que da el servidor. */
interface SesionApi {
  usuario: C.UsuarioPublico;
  persona: Persona;
  permisos: string[];
  soloLectura: boolean;
}

/**
 * Lo que sobrevive a la recreación del repositorio (datos/index.ts lo recrea en desarrollo):
 * personas por id de la API (para la bitácora vieja) y sesiones cerradas por inactividad.
 */
type MotivoCierre = "inactividad" | "reemplazada";
const g = globalThis as unknown as { __cloverPanelActores?: Map<string, ClavePersona>; __cloverPanelCierres2?: Map<string, MotivoCierre> };
const ACTORES = (g.__cloverPanelActores ??= new Map<string, ClavePersona>());
const CIERRES = (g.__cloverPanelCierres2 ??= new Map<string, MotivoCierre>());

const PESTANA_A3_PANEL: Record<Exclude<PestanaPerfiles, "todos">, FilaPerfil["estado"]> = {
  por_revisar: "por_revisar",
  aprobados: "aprobado",
  rechazados: "rechazado",
};
/** «Aprobadas» en A4 = toda rifa que ya pasó la revisión, en cualquier estado posterior. */
const DESPUES_DE_APROBAR: string[] = [
  "aprobada", "radicada", "autorizada", "en_venta", "ventas_cerradas", "ganador_no_vendido",
  "sorteada", "premio_entregado", "liquidada",
];
const PESTANA_A4: Record<PestanaRifas, string[]> = {
  por_revisar: ["en_revision"],
  devueltas: ["devuelta"],
  aprobadas: DESPUES_DE_APROBAR,
  rechazadas: ["rechazada"],
};
const PESTANA_A5: Record<FilaTramite["paso"], PestanaAutorizaciones | null> = {
  por_radicar: "por_radicar",
  esperando: "esperando",
  respuesta_por_simular: "esperando",
  respuesta_por_registrar: "por_registrar",
  observaciones_por_registrar: "por_registrar",
  negacion_por_registrar: "por_registrar",
  autorizada: "autorizadas",
  negada: "negadas",
  devuelta: null,
  desistida: null,
};
const ORDEN_RIESGO = { alto: 0, medio: 1, bajo: 2 } as const;
const MSJ_NO_CONECTADO_A11 =
  "Con la API, por ahora solo se cambian los porcentajes y límites (con doble aprobación). Loterías, tamaños, categorías, permisos y roles se cambian desde el backend.";
const SESION_TERMINADA = "Tu sesión terminó. Vuelve a ingresar.";

/** Ajustes de A11 → clave del parámetro de la API. */
const CLAVE_AJUSTE: Partial<Record<ClaveAjuste, string>> = {
  derechos: "derechos_explotacion_pb",
  premio_minimo: "premio_minimo_pb",
  comision: "comision_plataforma_pb",
  pasarela: "pasarela_pb",
  rifas_mes: "max_rifas_mes",
  dias_sorteo: "dias_minimos_sorteo",
  plazo_entrega: "plazo_entrega_dias",
  umbral_desembolso: "umbral_doble_aprobacion",
};

/** Filas de la matriz de A11 → permiso que la decide en la API. */
const PERMISO_FILA: Record<string, string> = {
  tablero: "tablero.ver",
  perfiles: "perfiles.decidir",
  rifas: "rifas.decidir",
  autorizaciones: "autorizaciones.tramitar",
  sorteos: "sorteos.confirmar",
  entregas: "entregas.cerrar",
  pedir_desembolsos: "finanzas.pedir",
  aprobar_desembolsos: "finanzas.aprobar",
  devoluciones: "finanzas.devolver",
  casos: "reclamos.resolver",
  moderar: "videos.decidir",
  sancionar: "sanciones.decidir",
  bitacora: "bitacora.ver",
  exportar: "bitacora.exportar",
  porcentajes: "configuracion.editar",
  roles: "configuracion.editar",
  fiscalizacion: "fiscalizacion.ver",
};

function falla(error: Extract<Resultado, { ok: false }>["error"], mensaje: string): Extract<Resultado, { ok: false }> {
  return { ok: false, error, mensaje };
}

function paginar<T>(lista: T[], pagina = 1, porPagina = 8): Pagina<T> {
  const p = Math.max(1, pagina);
  return { elementos: lista.slice((p - 1) * porPagina, p * porPagina), total: lista.length, pagina: p, porPagina };
}

function coincide(texto: string | undefined, ...campos: (string | undefined | null)[]): boolean {
  if (!texto) return true;
  const q = texto.trim().toLowerCase();
  return campos.some((c) => (c ?? "").toLowerCase().includes(q));
}

/** Motivo del panel → cuerpo de la API (`motivo_codigo` + `motivo_detalle`). */
const motivoApi = (m: { codigo: string; detalle: string }) => ({ motivo_codigo: m.codigo, motivo_detalle: m.detalle.trim() });

export function crearRepositorioApi(entorno: Sesion["entorno"], opciones: OpcionesApi = {}): RepositorioApi {
  const ej = opciones.ejemplo ?? crearRepositorioEjemplo(entorno);
  const ctx = ej.ctx;
  const cli = crearCliente({ base: opciones.base, fetch: opciones.fetch });
  const tokenDeLaPeticion = opciones.tokenDeLaPeticion ?? tokenDeCookie;
  const cacheMs = (opciones.cacheSegundos ?? 30) * 1000;
  const sesiones = new Map<string, SesionApi>();

  /** Todo pedido con sesión pasa por aquí: un 401 por inactividad cierra la sesión en el panel. */
  async function pedir<T>(metodo: Metodo, ruta: string, token: string | undefined, o: Omit<OpcionesPedido, "token"> = {}): Promise<T> {
    try {
      return await cli.pedir<T>(metodo, ruta, { ...o, token });
    } catch (e) {
      if (token && e instanceof ErrorApi && (e.codigoApi === "NO_AUTENTICADO" || e.codigoApi === "SESION_REEMPLAZADA")) {
        if (e.codigoApi === "SESION_REEMPLAZADA") CIERRES.set(token, "reemplazada");
        else if (e.detalles.motivo === "inactividad") CIERRES.set(token, "inactividad");
        sesiones.delete(token);
        ctx.sesiones.delete(token);
      }
      throw e;
    }
  }
  const get = <T>(token: string | undefined, ruta: string, consulta?: OpcionesPedido["consulta"]) => pedir<T>("GET", ruta, token, { consulta });
  const post = <T>(token: string, ruta: string, cuerpo?: unknown) => pedir<T>("POST", ruta, token, { cuerpo });
  const r = (id: string) => encodeURIComponent(id);

  // ── Memoria corta para lo que casi no cambia ──
  const memo = new Map<string, { hasta: number; valor: Promise<unknown>; en: number }>();
  function guardado<T>(clave: string, fn: () => Promise<T>, ms = cacheMs): Promise<T> {
    const ahora = Date.now();
    const m = memo.get(clave);
    if (m && m.hasta > ahora) return m.valor as Promise<T>;
    const valor = fn();
    memo.set(clave, { hasta: ahora + ms, valor, en: ahora });
    valor.catch(() => memo.delete(clave));
    return valor;
  }
  const entornoApi = () => guardado("entorno", () => get<C.InfoEntorno>(undefined, "/entorno"));
  const tamanos = () => guardado("tamanos", () => get<C.TamanoSalida[]>(undefined, "/tamanos-rifa"));
  const parametros = () => guardado("parametros", () => get<C.ParametrosSalida>(undefined, "/parametros"));
  const esEnsayo = () => entornoApi().then((e) => e.es_ensayo).catch(() => entorno === "ensayo");

  /** Hora de la API (respeta el reloj de ensayo); si no responde, la del sistema. */
  async function ahoraApi(): Promise<string> {
    try {
      const e = await entornoApi();
      const en = memo.get("entorno")?.en ?? Date.now();
      return M.aBogota(new Date(new Date(e.hora_servidor).getTime() + (Date.now() - en)).toISOString());
    } catch {
      return M.aBogota(new Date().toISOString());
    }
  }

  // ── Listados paginados ──
  type Lista<T> = T[] | PaginaApi<T>;
  const partes = <T>(x: Lista<T>) => (Array.isArray(x) ? { items: x, total: x.length, paginas: 1 } : x);
  /** Recorre todas las páginas (100 por página, el máximo de la API). */
  async function todas<T>(token: string, ruta: string, consulta: OpcionesPedido["consulta"] = {}): Promise<T[]> {
    const salida: T[] = [];
    for (let pagina = 1; pagina <= 50; pagina++) {
      const p = partes(await get<Lista<T>>(token, ruta, { ...consulta, pagina, por_pagina: 100 }));
      salida.push(...p.items);
      if (pagina >= p.paginas || p.items.length === 0) break;
    }
    return salida;
  }

  // ── Sesión ──
  function registrar(token: string, u: C.UsuarioPublico): SesionApi | null {
    const persona = M.personaDeUsuarioApi(u);
    if (!persona) return null;
    const s: SesionApi = {
      usuario: u,
      persona,
      permisos: u.permisos ?? PERMISOS_POR_ROL[persona.rol],
      soloLectura: u.solo_lectura ?? persona.rol === "fiscalizacion",
    };
    sesiones.set(token, s);
    CIERRES.delete(token);
    ACTORES.set(u.id, persona.clave);
    // Las partes de ejemplo aceptan la sesión si la persona está en el equipo de ejemplo.
    if (EQUIPO.some((p) => p.clave === persona.clave)) ctx.sesiones.set(token, persona.clave);
    return s;
  }
  async function yo(token: string): Promise<C.UsuarioPublico | null> {
    try {
      return await get<C.UsuarioPublico>(token, "/usuarios/yo");
    } catch (e) {
      if (e instanceof ErrorApi && (e.estado === 401 || e.estado === 403)) return null;
      throw e;
    }
  }
  /** La sesión de la API del token (la lee de `/usuarios/yo` si no está en memoria). */
  async function asegurarSesion(token: string): Promise<SesionApi | null> {
    const conocida = sesiones.get(token);
    if (conocida) return conocida;
    try {
      const u = await yo(token);
      return u ? registrar(token, u) : null;
    } catch {
      return null;
    }
  }
  /** Para las lecturas: la sesión si tiene alguno de los permisos (los que da el servidor). */
  async function lectura(token: string, ...permisos: Permiso[]): Promise<SesionApi | null> {
    const s = await asegurarSesion(token);
    return s && permisos.some((p) => s.permisos.includes(p)) ? s : null;
  }
  /** Para las escrituras: solo hace falta la sesión; el permiso lo decide el servidor (403 SIN_PERMISO / SOLO_LECTURA). */
  async function escritura(token: string): Promise<{ ok: true; sesion: SesionApi } | Extract<Resultado, { ok: false }>> {
    const s = await asegurarSesion(token);
    if (s) return { ok: true, sesion: s };
    const cierre = CIERRES.get(token);
    return falla(
      "sin_permiso",
      cierre === "inactividad"
        ? "Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir."
        : cierre === "reemplazada"
          ? "Abriste el panel en otro dispositivo. Ingresa de nuevo para seguir."
          : SESION_TERMINADA,
    );
  }
  const puede = (s: SesionApi | null, p: Permiso) => Boolean(s && !s.soloLectura && s.permisos.includes(p));
  const aSesion = async (s: SesionApi): Promise<Sesion> => ({
    persona: s.persona,
    permisos: s.permisos as Permiso[],
    entorno: (await esEnsayo()) ? "ensayo" : "produccion",
    ahora: await ahoraApi(),
  });
  /** Una escritura completa: sesión, pedido y `Resultado` con el mensaje de la API. */
  async function escribir<T>(token: string, fn: (s: SesionApi) => Promise<Resultado<T>>): Promise<Resultado<T>> {
    const s = await escritura(token);
    if (!s.ok) return s;
    try {
      return await fn(s.sesion);
    } catch (e) {
      return comoFallo(e);
    }
  }

  /** Lectura con `Resultado`: sin sesión, `sin_permiso`; el error de la API llega con su mensaje. */
  async function leer<T>(token: string, fn: () => Promise<T>): Promise<Resultado<T>> {
    if (!(await asegurarSesion(token))) return falla("sin_permiso", SESION_TERMINADA);
    try {
      return { ok: true, valor: await fn(), mensaje: "" };
    } catch (e) {
      const propia = (e as { falla?: Extract<Resultado, { ok: false }> }).falla;
      return propia ?? comoFallo(e);
    }
  }
  /** Parámetros de la API (`GET /parametros`) con su fuente, texto y referencia. */
  async function parametrosPanel(): Promise<Parametros> {
    const par = await parametros();
    const salida: Parametros = {};
    for (const p of par.parametros) {
      const valor = p.valor;
      if (!(typeof valor === "number" || typeof valor === "string" || typeof valor === "boolean" || (Array.isArray(valor) && valor.every((x) => typeof x === "string")))) continue;
      const parametro: Parametro = { clave: p.clave, valor: valor as Parametro["valor"], fuente: p.fuente === "ley" ? "ley" : "supuesto" };
      if (p.texto) parametro.texto = p.texto;
      if (p.referencia) parametro.referencia = p.referencia;
      salida[p.clave] = parametro;
    }
    return salida;
  }

  // ── Rifas ──
  const detalleRifa = (token: string, id: string) => get<C.RifaPanelDetalle>(token, `/admin/rifas/${r(id)}`);
  const rifas = (token: string, consulta: OpcionesPedido["consulta"] = {}) => todas<C.RifaPanelFila>(token, "/admin/rifas", consulta);

  // ── Doble aprobación ──
  async function pendientesDe(token: string, consulta: OpcionesPedido["consulta"]): Promise<C.AprobacionSalida[]> {
    return todas<C.AprobacionSalida>(token, "/admin/aprobaciones", { estado: "pendiente", ...consulta }).catch(() => []);
  }

  // ── A3 ──
  const verificaciones = (token: string, estado = "todas") => todas<C.VerificacionPanel>(token, "/admin/verificaciones", { estado });
  async function verificacionDe(token: string, id: IdUsuario): Promise<C.VerificacionPanel | undefined> {
    return (await verificaciones(token)).find((v) => M.idPerfil(v) === id);
  }
  async function eventosDe(token: string, consulta: OpcionesPedido["consulta"]): Promise<C.EventoPanel[]> {
    return todas<C.EventoPanel>(token, "/admin/bitacora/eventos", consulta).catch(() => []);
  }
  const historialDeEventos = (evs: C.EventoPanel[]) =>
    evs.map((e) => {
      const f = M.filaBitacoraEvento(e);
      return { cuando: f.cuando, actor: M.actorDeEventoPanel(e), accion: f.accion, detalle: f.motivo, quien: f.responsable };
    });

  // ── A5 ──
  const tramites = (token: string, consulta: OpcionesPedido["consulta"] = {}) => todas<C.FilaTramite>(token, "/admin/tramites", consulta);
  /** Sin `paso`, la API da solo los pendientes; las autorizadas y negadas se piden aparte. */
  async function tramiteDe(token: string, id: IdRifa): Promise<C.FilaTramite | undefined> {
    for (const paso of [undefined, "autorizada", "negada"]) {
      const t = (await tramites(token, { q: id, paso })).find((x) => x.rifa_codigo === id);
      if (t) return t;
    }
    return undefined;
  }
  async function filaTramiteDe(token: string, id: IdRifa): Promise<FilaTramite> {
    const t = await tramiteDe(token, id).catch(() => undefined);
    return t ? M.filaTramiteApi(t) : M.filaTramite(await detalleRifa(token, id), await ahoraApi());
  }

  // ── A6 ──
  const sorteos = (token: string) => todas<C.SorteoResumen>(token, "/admin/sorteos");
  async function sorteoDe(token: string, id: IdRifa): Promise<C.SorteoResumen | undefined> {
    return (await sorteos(token)).filter((s) => s.rifa_codigo === id).sort((a, b) => b.intento - a.intento)[0];
  }
  async function filasA6(token: string, ahora: string): Promise<FilaSorteo[]> {
    const [ss, enVenta] = await Promise.all([sorteos(token), rifas(token, { estado: "en_venta" })]);
    const conSorteo = new Set(ss.map((s) => s.rifa_codigo));
    const ultimos = new Map<string, C.SorteoResumen>();
    for (const s of ss) if ((ultimos.get(s.rifa_codigo)?.intento ?? 0) < s.intento) ultimos.set(s.rifa_codigo, s);
    // Las rifas en venta todavía no tienen sorteo (se programa al cerrar las ventas): su fila sale del detalle.
    const sinSorteo = enVenta.filter((f) => !conSorteo.has(f.codigo));
    const detalles = await Promise.all(sinSorteo.map((f) => detalleRifa(token, f.codigo)));
    return [
      ...[...ultimos.values()].map((s) => M.filaSorteo(s, ahora)),
      ...sinSorteo.map((f, i) => M.filaSorteoDeRifa(detalles[i] as C.RifaPanelDetalle, f)),
    ];
  }
  const pestanaSorteo = (f: FilaSorteo, ahora: string): PestanaSorteos => {
    if (f.falta.tipo === "nada" || f.falta.tipo === "correccion") return "confirmados";
    if (f.falta.tipo === "reprogramar") return f.falta.respuesta === "esperando" ? "pendientes" : "proximos";
    if (f.falta.tipo === "capturar_fuentes" || f.falta.tipo === "confirmar") return "pendientes";
    return M.mismoDia(f.sorteo, ahora) ? "hoy" : "proximos";
  };
  async function correccionDe(token: string, s: C.SorteoDetalle): Promise<C.AprobacionSalida | null> {
    if (!s.correccion || s.correccion.estado !== "pendiente") return null;
    return get<C.AprobacionSalida>(token, `/admin/aprobaciones/${r(s.correccion.codigo)}`).catch(() => null);
  }
  async function detalleA6(token: string, s: SesionApi, id: IdRifa) {
    const ahora = await ahoraApi();
    const [res, d, cat] = await Promise.all([sorteoDe(token, id), detalleRifa(token, id), tamanos()]);
    const permisos = {
      capturar: puede(s, "sorteos.capturar"),
      confirmar: puede(s, "sorteos.confirmar"),
      reporte: puede(s, "sorteos.capturar"),
      corregir: puede(s, "sorteos.corregir"),
    };
    if (!res) return d.estado === "en_venta" ? M.detalleSorteoDeRifa(d, cat, permisos.reporte) : null;
    const det = await get<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}`);
    const confirman = EQUIPO.filter((p) => PERMISOS_POR_ROL[p.rol].includes("sorteos.confirmar")).map((p) => p.clave);
    const numeros = M.conteoNumeros(det);
    const base = { ...M.detalleSorteo(det, d, cat, ahora, permisos, confirman, await correccionDe(token, det)), ...(numeros ? { numeros } : {}) };
    // A-20: número ganador no vendido → «Próximo a reprogramar» con la decisión que da la API.
    if (d.estado !== "ganador_no_vendido" && det.resultado !== "ganador_no_vendido" && det.intento < 2) return base;
    let nv: J | null = null;
    try {
      nv = await get<J>(token, `/admin/rifas/${r(id)}/ganador-no-vendido`);
    } catch (e) {
      // 503 MODULO_NO_DISPONIBLE (o cualquier error): todavía no disponible; el detalle sigue sin la reprogramación.
      if (!(e instanceof ErrorApi)) throw e;
    }
    const reprogramacion = M.reprogramacionDe(nv, det, base.loteria);
    return reprogramacion ? { ...base, reprogramacion } : base;
  }

  // ── A11 ──
  function cambioDe(a: C.AprobacionSalida, par: C.ParametroSalida[]): CambioConfiguracion {
    const clave = (Object.entries(CLAVE_AJUSTE) as [ClaveAjuste, string][]).find(([, v]) => v === a.objeto_id)?.[0] ?? (a.objeto_id as ClaveAjuste);
    const p = par.find((x) => x.clave === a.objeto_id);
    const enPanel = (v: unknown) => (typeof v === "number" && p?.unidad === "pb" ? v / 100 : (v as number | boolean | string));
    const datos = (a.datos ?? {}) as Record<string, unknown>;
    const doble = M.dobleAprobacion(a);
    return {
      id: a.codigo as IdCambioConfiguracion,
      objeto: { tipo: "ajuste", clave },
      nombre: p?.descripcion || a.titulo,
      anterior: enPanel(datos.anterior ?? datos.valor_anterior ?? p?.valor ?? ""),
      nuevo: enPanel(datos.valor ?? ""),
      vigenteDesde: typeof datos.vigente_desde === "string" ? datos.vigente_desde : M.fechaDe(a.primera.cuando ?? new Date().toISOString()),
      doble,
      estado: a.estado === "aprobada" ? "aprobado" : a.estado === "rechazada" || a.estado === "cancelada" ? "rechazado" : "pendiente",
      comentario: a.segunda?.nota ?? undefined,
    };
  }
  function matrizDe(m: C.MatrizPermisos, base: FilaMatrizPermisos[]): FilaMatrizPermisos[] {
    const tiene = (rol: string, p: string) => ((m.matriz as Record<string, string[] | undefined>)[rol] ?? []).includes(p);
    const valor = (codigo: string, rol: Rol): ValorMatriz => {
      if (codigo === "porcentajes") return tiene(rol, "configuracion.editar") ? "si" : tiene(rol, "configuracion.proponer") ? "proponer" : "no";
      if (codigo === "exportar") return tiene(rol, "bitacora.exportar") || tiene(rol, "fiscalizacion.exportar") ? "si" : "no";
      if (codigo === "bitacora") return tiene(rol, "bitacora.ver") ? "si" : tiene(rol, "fiscalizacion.ver") ? "ver" : "no";
      if (codigo === "fiscalizacion") return tiene(rol, "fiscalizacion.exportar") || rol === "superadministrador" ? (tiene(rol, "fiscalizacion.ver") ? "si" : "no") : tiene(rol, "fiscalizacion.ver") ? "ver" : "no";
      const p = PERMISO_FILA[codigo];
      return p && tiene(rol, p) ? "si" : "no";
    };
    const roles: Rol[] = ["operaciones", "finanzas", "moderacion", "cumplimiento", "superadministrador", "fiscalizacion"];
    return base.map((f) => (PERMISO_FILA[f.codigo] ? { ...f, valores: Object.fromEntries(roles.map((rol) => [rol, valor(f.codigo, rol)])) as Record<Rol, ValorMatriz> } : f));
  }

  const repo: RepositorioApi = {
    ...ej,
    ctx,

    // ═════════════ A7 y A8 · módulo «dinero y entrega» (ver dinero.ts) ═════════════
    ...operacionesDinero({
      ej,
      get: <T>(token: string, ruta: string, consulta?: OpcionesPedido["consulta"]) => get<T>(token, ruta, consulta),
      pedir: <T>(metodo: "POST" | "DELETE", ruta: string, token: string, o: { cuerpo?: unknown; consulta?: OpcionesPedido["consulta"] } = {}) =>
        pedir<T>(metodo, ruta, token, o),
      escribir: (token, fn) => escribir(token, () => fn()),
      leer,
      porcentajes: async () => {
        const p = await parametrosPanel();
        const pct = (k: string) => (typeof p[k]?.valor === "number" ? (p[k]?.valor as number) / 100 : 0);
        return { comision: pct("comision_plataforma_pb"), derechos: pct("derechos_explotacion_pb") };
      },
      ahora: ahoraApi,
    }),

    // ═════════════ Común · parámetros y festivos ═════════════

    async parametros() {
      try {
        return await parametrosPanel();
      } catch {
        return ej.parametros(); // la API no responde: los de ejemplo, para no romper la pantalla
      }
    },

    async festivos() {
      try {
        const ahora = await ahoraApi();
        const anio = Number(ahora.slice(0, 4));
        const listas = await Promise.all(
          [anio, anio + 1].map((a) => guardado(`festivos:${a}`, () => get<C.FestivoSalida[]>(undefined, "/calendario/festivos", { anio: a }))),
        );
        const festivos: Festivo[] = listas.flat().map((f) => ({ fecha: f.fecha, nombre: f.nombre }));
        return festivos;
      } catch {
        return ej.festivos();
      }
    },

    // ═════════════ Común · A1 ingreso, sesión y salir ═════════════

    async ingresar(usuario, contrasena) {
      try {
        const e = await post<C.SegundoFactorEnviado>("", "/acceso/panel/ingreso", { usuario: usuario.trim(), contrasena });
        const destino = e.canal === "celular" ? `al celular ${e.destino}` : `al correo ${e.destino}`;
        return { ok: true, valor: { intento: e.intento, destino, intentosRestantes: e.intentos_restantes }, mensaje: "Te enviamos un código." };
      } catch (err) {
        if (err instanceof ErrorApi && err.codigoApi === "CREDENCIALES_INVALIDAS" && !err.message.includes("intento")) {
          const quedan = typeof err.detalles.intentos_restantes === "number" ? err.detalles.intentos_restantes : null;
          return falla(
            "credenciales",
            quedan === null ? err.message : `El usuario o la contraseña no coinciden. Te ${quedan === 1 ? "queda 1 intento" : `quedan ${quedan} intentos`}.`,
          );
        }
        return comoFallo(err);
      }
    },

    async verificarCodigo(intento, codigo) {
      let s: C.SesionPanel;
      try {
        s = await post<C.SesionPanel>("", "/acceso/panel/segundo-factor", { intento, codigo: codigo.trim() });
      } catch (e) {
        return comoFallo(e);
      }
      if (!registrar(s.token, s.usuario)) {
        await cli.pedir("DELETE", "/acceso/sesiones/actual", { token: s.token }).catch(() => undefined);
        return falla("sin_permiso", "Tu cuenta no tiene un rol del panel. Pide acceso al superadministrador.");
      }
      return { ok: true, valor: { token: s.token }, mensaje: "Ingresaste." };
    },

    async sesion(token) {
      let u: C.UsuarioPublico | null;
      try {
        u = await yo(token);
      } catch {
        return null; // la API no responde: no se puede confirmar la sesión
      }
      const s = u ? registrar(token, u) : null;
      if (!s) {
        sesiones.delete(token);
        ctx.sesiones.delete(token);
        return null;
      }
      return aSesion(s);
    },

    async motivoCierre(token) {
      return CIERRES.get(token) ?? null;
    },

    async salir(token) {
      await cli.pedir("DELETE", "/acceso/sesiones/actual", { token }).catch(() => undefined);
      sesiones.delete(token);
      ctx.sesiones.delete(token);
    },

    async equipo() {
      const token = await tokenDeLaPeticion();
      if (!token || !(await asegurarSesion(token))) return ej.equipo();
      try {
        const lista = await guardado(`equipo:${token}`, () => get<C.PersonaEquipo[]>(token, "/admin/equipo"));
        const personas = lista.map(M.personaDeEquipo).filter((p): p is Persona => Boolean(p));
        return personas.length ? personas : ej.equipo();
      } catch {
        return ej.equipo();
      }
    },

    // ═════════════ Común · pendientes, rifa y bitácora ═════════════

    async pendientes() {
      const base = await ej.pendientes();
      const token = await tokenDeLaPeticion();
      if (!token || !(await asegurarSesion(token))) return base;
      try {
        // GET /admin/pendientes no escribe en la bitácora; se guarda 2 s porque el menú y el tablero lo piden juntos.
        const p = await guardado(`pendientes:${token}`, () => get<C.Pendientes>(token, "/admin/pendientes"), 2000);
        const valor: Pendientes = { ...base, A3: p.A3.pendientes, A4: p.A4.pendientes, A5: p.A5.pendientes, A6: p.A6.pendientes };
        return valor;
      } catch {
        return base;
      }
    },

    async rifa(id) {
      const token = await tokenDeLaPeticion();
      if (token && (await lectura(token, "rifas.ver", "autorizaciones.ver", "sorteos.ver"))) {
        try {
          return M.rifaComun(await detalleRifa(token, id));
        } catch (e) {
          if (!(e instanceof ErrorApi && (e.codigo === "no_encontrado" || e.codigo === "sin_permiso"))) throw e;
        }
      }
      return ej.rifa(id);
    },

    async bitacora(f) {
      const token = await tokenDeLaPeticion();
      if (!token || !(await lectura(token, "bitacora.ver", "fiscalizacion.ver"))) return ej.bitacora(f);
      const porPagina = f.porPagina ?? 25;
      const p = await get<PaginaApi<C.EventoPanel>>(token, "/admin/bitacora/eventos", {
        desde: f.desde, hasta: f.hasta, rifa_codigo: f.rifa, quien: f.persona, q: f.busqueda, pagina: f.pagina ?? 1, por_pagina: Math.min(100, porPagina),
      });
      const elementos: RegistroBitacora[] = p.items.map((e) => {
        const fila = M.filaBitacoraEvento(e);
        return {
          cuando: fila.cuando, actor: M.actorDeEventoPanel(e), accion: fila.accion, detalle: fila.detalle,
          id: fila.id, rifa: fila.rifa?.id, objeto: e.entidad_id ?? undefined, motivo: fila.motivo, huella: e.huella,
        };
      });
      return { elementos, total: p.total, pagina: p.pagina, porPagina: p.por_pagina };
    },

    // ═════════════ A2 · Tablero (ejemplo, con los pendientes de A3–A6 de la API) ═════════════

    async tablero(token) {
      const t = await ej.tablero(token);
      if (!t || !(await asegurarSesion(token))) return t;
      let p: C.Pendientes | null = null;
      try {
        p = await guardado(`pendientes:${token}`, () => get<C.Pendientes>(token, "/admin/pendientes"), 2000);
      } catch {
        p = null;
      }
      const deApi = (c: { cola: string }): c is { cola: "A3" | "A4" | "A5" | "A6" } => ["A3", "A4", "A5", "A6"].includes(c.cola);
      // A3–A6: pendientes, vencen hoy y el más antiguo salen de /admin/pendientes; «riesgo alto» no viene.
      const colas = t.colas.map((c) => {
        if (!deApi(c) || !p) return c;
        const x = p[c.cola];
        return { ...c, pendientes: x.pendientes, vencenHoy: x.vencen_hoy ?? 0, masAntiguo: M.aBogota(x.mas_antiguo), riesgoAlto: null };
      });
      const primero = t.cifras.primeroQueVence;
      return {
        ...t,
        ahora: await ahoraApi(),
        colas,
        cifras: {
          ...t.cifras,
          pendientes: colas.reduce((s, c) => s + (c.conAcceso ? c.pendientes : 0), 0),
          vencenHoy: colas.reduce((s, c) => s + (c.conAcceso ? c.vencenHoy : 0), 0),
          primeroQueVence: primero && !deApi(primero) ? primero : undefined,
        },
      };
    },

    // ═════════════ A3 · Perfiles ═════════════

    async colaPerfiles(token, filtro) {
      const pestana = filtro.pestana ?? "por_revisar";
      const porPagina = filtro.porPagina ?? 8;
      const vacia = {
        elementos: [], total: 0, pagina: 1, porPagina, pestana,
        pestanas: { por_revisar: 0, aprobados: 0, rechazados: 0, todos: 0 },
        resumen: { porRevisar: 0, riesgoAlto: 0, vencenHoy: 0, plazoHoras: 24 as const },
      };
      if (!(await lectura(token, "perfiles.ver"))) return vacia;
      const ahora = await ahoraApi();
      // Un solo listado: cada consulta de esta cola queda en la bitácora de la API.
      const todasLasFilas = (await verificaciones(token, "todas")).map(M.filaPerfil);
      const porEstado = (e: FilaPerfil["estado"]) => todasLasFilas.filter((f) => f.estado === e);
      const filasPorRevisar = porEstado("por_revisar");
      const lista = pestana === "todos" ? todasLasFilas : porEstado(PESTANA_A3_PANEL[pestana]);
      const filas = lista
        .filter(
          (f) =>
            (!filtro.tipo || f.tipo === filtro.tipo) &&
            (!filtro.riesgo || f.riesgo === filtro.riesgo) &&
            (!filtro.responsable || f.responsable === filtro.responsable) &&
            coincide(filtro.busqueda, f.nombre, f.id, f.empresa, f.motivoCola),
        )
        .sort((a, b) => ORDEN_RIESGO[a.riesgo] - ORDEN_RIESGO[b.riesgo] || a.vence.localeCompare(b.vence));
      return {
        ...paginar(filas, filtro.pagina, porPagina),
        pestana,
        pestanas: { por_revisar: filasPorRevisar.length, aprobados: porEstado("aprobado").length, rechazados: porEstado("rechazado").length, todos: todasLasFilas.length },
        resumen: {
          porRevisar: filasPorRevisar.length,
          riesgoAlto: filasPorRevisar.filter((f) => f.riesgo === "alto").length,
          vencenHoy: filasPorRevisar.filter((f) => M.mismoDia(f.vence, ahora)).length,
          plazoHoras: 24,
        },
      };
    },

    async detallePerfil(token, id) {
      const s = await lectura(token, "perfiles.ver");
      if (!s) return null;
      const v = await verificacionDe(token, id);
      if (!v) return null;
      const evs = await eventosDe(token, { entidad: "verificacion_identidad", entidad_id: v.id });
      const decision = evs.find((e) => /aprob|rechaz|decision/.test(e.accion));
      return M.detallePerfil(v, historialDeEventos(evs), puede(s, "perfiles.decidir"), (decision?.actor?.clave ?? undefined) as ClavePersona | undefined);
    },

    async aprobarPerfil(token, id, opciones) {
      return escribir(token, async () => {
        const v = await verificacionDe(token, id);
        if (!v) return falla("no_encontrado", "No encontramos ese perfil.");
        const nota = (opciones?.nota ?? "").trim();
        const res = await post<C.DecisionRespuesta>(token, `/admin/verificaciones/${v.id}/decision`, {
          decision: "aprobar",
          ...(nota ? { nota } : {}),
          // Si se manda, tiene que ser true (422 CONFIRMACION_REQUERIDA).
          ...(opciones?.revisionConfirmada ? { confirma_revision: true } : {}),
        });
        return { ok: true, valor: M.filaPerfil(res.verificacion), mensaje: res.mensaje };
      });
    },

    async rechazarPerfil(token, id, motivo, opciones) {
      return escribir(token, async () => {
        const v = await verificacionDe(token, id);
        if (!v) return falla("no_encontrado", "No encontramos ese perfil.");
        const res = await post<C.DecisionRespuesta>(token, `/admin/verificaciones/${v.id}/decision`, {
          decision: "rechazar",
          ...motivoApi(motivo),
          permitir_nuevo_intento: opciones.permitirNuevoIntento,
        });
        return { ok: true, valor: M.filaPerfil(res.verificacion), mensaje: res.mensaje };
      });
    },

    // ═════════════ A4 · Revisión de rifas ═════════════

    async colaRevision(token, filtro) {
      const pestana = filtro.pestana ?? "por_revisar";
      const porPagina = filtro.porPagina ?? 8;
      const pestanas = { por_revisar: 0, devueltas: 0, aprobadas: 0, rechazadas: 0 };
      const resumen = { porRevisar: 0, riesgoAlto: 0, vencenHoy: 0, plazoHoras: 72 as const };
      if (!(await lectura(token, "rifas.ver"))) return { elementos: [], total: 0, pagina: 1, porPagina, pestana, pestanas, resumen };
      const ahora = await ahoraApi();
      // Búsqueda, lotería y riesgo los filtra la API; la cola ya trae reglas, riesgo y vence (sin N+1).
      const [filas, reaperturas] = await Promise.all([
        rifas(token, { q: filtro.busqueda, loteria: filtro.loteria, riesgo: filtro.riesgo, orden: "riesgo_y_vencimiento" }),
        pestana === "rechazadas" ? pendientesDe(token, { accion: "rifa.reabrir" }) : Promise.resolve([] as C.AprobacionSalida[]),
      ]);
      const reapertura = (codigo: string) => reaperturas.find((a) => a.rifa_codigo === codigo || a.objeto_id === codigo);
      const de = (p: PestanaRifas) => filas.filter((f) => PESTANA_A4[p].includes(f.estado));
      for (const p of Object.keys(pestanas) as PestanaRifas[]) pestanas[p] = de(p).length;
      const porRevisar = de("por_revisar").map((f) => M.filaRevisionDeFila(f));
      const lista = de(pestana)
        .map((f) => M.filaRevisionDeFila(f, reapertura(f.codigo)))
        .filter((f) => (!filtro.regla || f.reglasQueFallan.includes(filtro.regla)) && (!filtro.responsable || f.responsable === filtro.responsable));
      return {
        ...paginar(lista, filtro.pagina, porPagina),
        pestana,
        pestanas,
        resumen: {
          porRevisar: porRevisar.length,
          riesgoAlto: porRevisar.filter((f) => f.riesgo === "alto").length,
          vencenHoy: porRevisar.filter((f) => f.vence && M.mismoDia(f.vence, ahora)).length,
          plazoHoras: 72,
        },
      };
    },

    async detalleRevision(token, id) {
      const s = await lectura(token, "rifas.ver");
      if (!s) return null;
      try {
        const [d, cat] = await Promise.all([detalleRifa(token, id), tamanos()]);
        const det = M.detalleRevision(d, cat, puede(s, "rifas.decidir"));
        if (d.estado !== "rechazada") return det;
        const ap = (await pendientesDe(token, { accion: "rifa.reabrir", rifa_codigo: id }))[0] ?? null;
        return {
          ...det,
          reapertura: ap ? M.dobleAprobacion(ap) : undefined,
          acciones: [...det.acciones, ...M.accionesReapertura(ap, puede(s, "rifas.reabrir"))],
        };
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === "no_encontrado") return null;
        throw e;
      }
    },

    async aprobarRifa(token, id) {
      return decidirRifa(token, id, { decision: "aprobar" });
    },

    async devolverRifa(token, id, devolucion) {
      const mensaje = devolucion.mensaje.trim();
      return decidirRifa(token, id, { decision: "devolver", motivos: devolucion.motivos, motivo_detalle: mensaje, observaciones: mensaje });
    },

    async rechazarRifa(token, id, motivo) {
      return decidirRifa(token, id, { decision: "rechazar", ...motivoApi(motivo) });
    },

    async pedirReapertura(token, id, motivo) {
      return dobleRifa(token, `/admin/rifas/${r(id)}/reapertura`, motivoApi(motivo), "Pediste la reapertura. Falta la segunda aprobación.");
    },

    async aprobarReapertura(token, id, nota) {
      return dobleRifa(token, `/admin/rifas/${r(id)}/reapertura/aprobacion`, { nota: nota.trim() }, "Reapertura aprobada. La rifa vuelve a revisión.");
    },

    async rechazarReapertura(token, id, motivo) {
      return dobleRifa(token, `/admin/rifas/${r(id)}/reapertura/rechazo`, motivoApi(motivo), "Reapertura rechazada. Queda en la bitácora.");
    },

    // ═════════════ A5 · Autorizaciones ═════════════

    async colaAutorizaciones(token, filtro) {
      const pestana = filtro.pestana ?? "pendientes";
      const porPagina = filtro.porPagina ?? 7;
      const pestanas: Record<PestanaAutorizaciones, number> = {
        pendientes: 0, por_registrar: 0, por_radicar: 0, esperando: 0, autorizadas: 0, negadas: 0,
      };
      const resumen = { pendientes: 0, porRegistrar: 0, porRadicar: 0, esperando: 0 };
      if (!(await lectura(token, "autorizaciones.ver"))) return { elementos: [], total: 0, pagina: 1, porPagina, pestana, pestanas, resumen };
      // Modo, lotería y búsqueda los filtra la API. Sin `paso` trae los pendientes (por radicar,
      // esperando y por registrar); «Autorizadas» y «Negadas» se piden con su paso: la lista completa
      // solo si es la pestaña abierta, y si no, solo el total.
      const consulta = { modo: filtro.modo, loteria: filtro.loteria, q: filtro.busqueda };
      const totalDe = (paso: string) =>
        get<PaginaApi<C.FilaTramite>>(token, "/admin/tramites", { ...consulta, paso, pagina: 1, por_pagina: 1 }).then((x) => x.total);
      const [pendientes, autorizadas, negadas] = await Promise.all([
        tramites(token, consulta),
        pestana === "autorizadas" ? tramites(token, { ...consulta, paso: "autorizada" }) : Promise.resolve(null),
        pestana === "negadas" ? tramites(token, { ...consulta, paso: "negada" }) : Promise.resolve(null),
      ]);
      const filas = [...pendientes, ...(autorizadas ?? []), ...(negadas ?? [])].map(M.filaTramiteApi);
      const enPestana = (f: FilaTramite, p: PestanaAutorizaciones) => {
        const propia = PESTANA_A5[f.paso];
        return p === "pendientes" ? propia === "por_radicar" || propia === "por_registrar" || propia === "esperando" : propia === p;
      };
      for (const p of Object.keys(pestanas) as PestanaAutorizaciones[]) pestanas[p] = filas.filter((f) => enPestana(f, p)).length;
      if (!autorizadas) pestanas.autorizadas = await totalDe("autorizada");
      if (!negadas) pestanas.negadas = await totalDe("negada");
      const lista = filas
        .filter((f) => enPestana(f, pestana) && (!filtro.responsable || f.responsable === filtro.responsable))
        .sort((x, y) => x.vence.localeCompare(y.vence));
      return {
        ...paginar(lista, filtro.pagina, porPagina),
        pestana,
        pestanas,
        resumen: { pendientes: pestanas.pendientes, porRegistrar: pestanas.por_registrar, porRadicar: pestanas.por_radicar, esperando: pestanas.esperando },
      };
    },

    async detalleTramite(token, id) {
      const s = await lectura(token, "autorizaciones.ver");
      if (!s) return null;
      try {
        const [d, t, ensayo] = await Promise.all([detalleRifa(token, id), tramiteDe(token, id).catch(() => undefined), esEnsayo()]);
        return M.detalleTramite(d, await ahoraApi(), { tramitar: puede(s, "autorizaciones.tramitar"), ensayo }, undefined, t);
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === "no_encontrado") return null;
        throw e;
      }
    },

    async radicar(token, id, datos) {
      return escribir(token, async (s) => {
        // Modo propio: lo escrito a mano. En ensayo, el operador simulado espera la respuesta para poder registrarla.
        const cuerpo = datos
          ? { radicado: datos.radicado, fecha: datos.fecha, comprobante_ref: datos.comprobante.nombre }
          : (await esEnsayo())
            ? { esperar_respuesta: true }
            : undefined;
        const res = await post<C.AccionPanelSalida>(token, `/admin/rifas/${r(id)}/radicacion`, cuerpo);
        const ahora = await ahoraApi();
        const d = await detalleRifa(token, id).catch(() => null);
        const t = await tramiteDe(token, id).catch(() => undefined);
        const datosRad = d ? M.detalleTramite(d, ahora, true, undefined, t).radicadoDatos : undefined;
        const radicado: Radicado = datosRad ?? {
          numero: (res.radicado ?? "") as Radicado["numero"],
          fecha: ahora,
          quien: s.persona.clave,
          ante: M.anteDe(d?.modo_operador ?? "simulado"),
          simulado: (d?.modo_operador ?? "simulado") === "simulado",
          venceRespuesta: M.masDiasHabiles(ahora, 15),
        };
        return { ok: true, valor: radicado, mensaje: res.mensaje };
      });
    },

    async registrarRespuesta(token, id, respuesta) {
      return escribir(token, async () => {
        const cuerpo =
          respuesta.tipo === "autorizada"
            ? {
                tipo: "autorizada",
                numero: respuesta.numero,
                fecha_resolucion: respuesta.fechaResolucion,
                vigente_hasta: respuesta.vigenteHasta,
                documento_ref: respuesta.documento?.nombre,
                observacion: respuesta.nota,
              }
            : respuesta.tipo === "con_observaciones"
              ? { tipo: "con_observaciones", observacion: respuesta.observacion, ...motivoApi(respuesta.motivo) }
              : { tipo: "negada", ...motivoApi(respuesta.motivo) };
        const res = await post<C.AccionTramiteSalida>(token, `/admin/rifas/${r(id)}/respuesta-operador`, cuerpo);
        return { ok: true, valor: res.tramite ? M.filaTramiteApi(res.tramite) : await filaTramiteDe(token, id), mensaje: res.mensaje };
      });
    },

    async simularRespuesta(token, id, simulada) {
      return escribir(token, async () => {
        // registrar: false → queda «por registrar» para que una persona registre la respuesta.
        const res = await post<C.AccionTramiteSalida>(token, `/ensayo/operador/${r(id)}/respuesta`, {
          tipo: simulada.tipo,
          demora_dias: simulada.demoraDias,
          registrar: false,
        });
        return { ok: true, valor: res.tramite ? M.filaTramiteApi(res.tramite) : await filaTramiteDe(token, id), mensaje: res.mensaje };
      });
    },

    async desistirTramite(token, id, motivo) {
      return escribir(token, async () => {
        const res = await post<C.AccionPanelSalida>(token, `/admin/rifas/${r(id)}/desistimiento`, motivoApi(motivo));
        return { ok: true, valor: M.filaTramite(await detalleRifa(token, id), await ahoraApi()), mensaje: res.mensaje };
      });
    },

    // ═════════════ A6 · Sorteos ═════════════

    async colaSorteos(token, filtro) {
      const pestana = filtro.pestana ?? "pendientes";
      const porPagina = filtro.porPagina ?? 8;
      const pestanas: Record<PestanaSorteos, number> = { pendientes: 0, hoy: 0, proximos: 0, confirmados: 0 };
      const resumen = { pendientes: 0, porConfirmar: 0, hoy: 0, correcciones: 0 };
      if (!(await lectura(token, "sorteos.ver"))) return { elementos: [], total: 0, pagina: 1, porPagina, pestana, pestanas, resumen };
      const ahora = await ahoraApi();
      const filas = await filasA6(token, ahora);
      for (const f of filas) pestanas[pestanaSorteo(f, ahora)] += 1;
      const lista = filas
        .filter(
          (f) =>
            pestanaSorteo(f, ahora) === pestana &&
            (!filtro.loteria || f.loteria === filtro.loteria) &&
            (!filtro.mes || M.fechaDe(f.sorteo).startsWith(filtro.mes)) &&
            coincide(filtro.busqueda, f.nombre, f.id),
        )
        .sort((a, b) => (pestana === "confirmados" ? b.sorteo.localeCompare(a.sorteo) : a.sorteo.localeCompare(b.sorteo)));
      return {
        ...paginar(lista, filtro.pagina, porPagina),
        pestana,
        pestanas,
        resumen: {
          pendientes: pestanas.pendientes,
          porConfirmar: filas.filter((f) => f.falta.tipo === "confirmar").length,
          hoy: filas.filter((f) => M.mismoDia(f.sorteo, ahora)).length,
          correcciones: filas.filter((f) => f.enCorreccion).length,
        },
      };
    },

    async calendarioSorteos(token, mes) {
      if (!(await lectura(token, "sorteos.ver"))) return null;
      const [ahora, dias] = await Promise.all([ahoraApi(), get<C.DiaCalendario[]>(token, "/admin/sorteos/calendario", { mes })]);
      const porFecha = new Map(dias.map((d) => [d.fecha, d]));
      const [anio, numMes] = mes.split("-").map(Number) as [number, number];
      const primero = new Date(Date.UTC(anio, numMes - 1, 1));
      const inicio = new Date(primero.getTime() - ((primero.getUTCDay() + 6) % 7) * 86_400_000);
      const semanas: DiaCalendario[][] = [];
      for (let t = inicio.getTime(); semanas.length < 6; ) {
        const semana: DiaCalendario[] = [];
        for (let i = 0; i < 7; i++, t += 86_400_000) {
          const fecha = new Date(t).toISOString().slice(0, 10);
          const d = porFecha.get(fecha);
          semana.push({
            fecha,
            sorteos: d ? d.sorteos + d.rifas_en_venta : 0,
            porConfirmar: Boolean(d && d.por_confirmar > 0),
            esHoy: fecha === M.fechaDe(ahora),
            delMes: fecha.startsWith(mes),
          });
        }
        semanas.push(semana);
        if (!new Date(t).toISOString().startsWith(mes)) break;
      }
      const calendario: CalendarioSorteos = { mes, semanas };
      return calendario;
    },

    async detalleSorteo(token, id) {
      const s = await lectura(token, "sorteos.ver");
      if (!s) return null;
      try {
        return await detalleA6(token, s, id);
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === "no_encontrado") return null;
        throw e;
      }
    },

    async capturarFuente(token, id, fuente, datos) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas.");
        const det = await post<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}/capturas`, {
          fuente,
          nombre_fuente: datos.tipo.trim(),
          numero_premio_mayor: datos.premio.numero,
          serie: datos.premio.serie,
          evidencia_ref: datos.evidencia.nombre.trim(),
          ...(datos.numeroSorteo?.trim() ? { numero_sorteo_loteria: datos.numeroSorteo.trim() } : {}),
          ...(datos.fechaSorteo ? { fecha_sorteo_loteria: datos.fechaSorteo.slice(0, 10) } : {}),
        });
        const c = det.capturas.find((x) => x.fuente === fuente);
        if (!c) return falla("estado_invalido", "La API no devolvió la captura.");
        return { ok: true, valor: M.capturaFuente(c, det.fecha_sorteo), mensaje: det.mensaje ?? `Fuente ${fuente} capturada. Queda en la bitácora.` };
      });
    },

    async confirmarResultado(token, id, opciones) {
      return escribir(token, async () => {
        if (!opciones.revisoEvidencias) return falla("motivo_requerido", "Marca la casilla «Revisé las dos evidencias».");
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const det = await post<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}/confirmacion`);
        const bg = det.boleto_ganador;
        const ganador = bg
          ? {
              numero: bg.numero,
              comprador: { id: (bg.comprador?.codigo ?? "") as IdUsuario, nombre: bg.titular_nombre, alias: bg.comprador?.alias ?? bg.titular_nombre_publico },
              comprado: M.aBogota(bg.comprado_en),
              valor: bg.valor ?? undefined,
              confirmado: true,
            }
          : { numero: det.numero_ganador ?? "", confirmado: true };
        return { ok: true, valor: ganador, mensaje: det.mensaje ?? "Resultado confirmado. Queda en la bitácora." };
      });
    },

    async pedirNuevaCaptura(token, id, fuente, nota) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const det = await post<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}/pedidos-captura`, { fuente, nota: nota.trim() });
        return { ok: true, valor: undefined, mensaje: det.mensaje ?? `Pediste una nueva captura de la fuente ${fuente}. Queda en la bitácora.` };
      });
    },

    async pedirCorreccionResultado(token, id, motivo, fuentes) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const a = await post<C.AprobacionSalida>(token, `/admin/sorteos/${res.id}/correccion`, {
          ...motivoApi(motivo),
          fuentes: fuentes.map((f, i) => ({
            fuente: i + 1,
            nombre_fuente: f.tipo.trim(),
            numero_premio_mayor: f.premio.numero,
            serie: f.premio.serie,
            evidencia_ref: f.evidencia.nombre.trim(),
            ...(f.numeroSorteo?.trim() ? { numero_sorteo_loteria: f.numeroSorteo.trim() } : {}),
            ...(f.fechaSorteo ? { fecha_sorteo_loteria: f.fechaSorteo.slice(0, 10) } : {}),
          })),
        });
        return { ok: true, valor: M.dobleAprobacion(a), mensaje: `Pediste la corrección (${a.codigo}). Falta la segunda aprobación; la entrega queda en pausa.` };
      });
    },

    async aprobarCorreccionResultado(token, id, opciones) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const a = await post<C.AprobacionSalida>(token, `/admin/sorteos/${res.id}/correccion/aprobacion`, {
          nota: opciones.nota.trim() || null,
          reviso_evidencias: opciones.revisoEvidencias,
        });
        return { ok: true, valor: M.dobleAprobacion(a), mensaje: "Corrección aprobada. El resultado quedó corregido y queda en la bitácora." };
      });
    },

    async rechazarCorreccionResultado(token, id, motivo) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const a = await post<C.AprobacionSalida>(token, `/admin/sorteos/${res.id}/correccion/rechazo`, motivoApi(motivo));
        return { ok: true, valor: M.dobleAprobacion(a), mensaje: "Corrección rechazada. El resultado sigue igual." };
      });
    },

    async enviarReportePrevio(token, id) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) {
          // Sin sorteo todavía: el cierre de ventas genera y envía el reporte previo.
          const c = await post<C.CierreSalida>(token, `/admin/rifas/${r(id)}/cierre-ventas`);
          return { ok: true, valor: undefined, mensaje: c.mensaje };
        }
        await post<C.ReporteSalida>(token, `/admin/rifas/${r(id)}/reporte-previo`);
        return { ok: true, valor: undefined, mensaje: "Reporte previo enviado al operador. Queda en la bitácora." };
      });
    },

    async cerrarVentas(token, id) {
      return escribir(token, async () => {
        const c = await post<C.CierreSalida>(token, `/admin/rifas/${r(id)}/cierre-ventas`);
        return { ok: true, valor: c, mensaje: c.mensaje };
      });
    },

    async resolverGanadorNoVendido(token, id, opcion, nota) {
      return escribir(token, async () => {
        await post<J>(token, `/admin/rifas/${r(id)}/ganador-no-vendido/resolucion`, { opcion, nota: nota || null });
        const texto = opcion === "sortear_de_nuevo" ? "Se programó un nuevo sorteo." : "Se devolverá el dinero a los compradores.";
        return { ok: true, valor: null, mensaje: `${texto} Queda en la bitácora.` };
      });
    },

    // ═════════════ A7 · Liquidación ═════════════

    async calcularLiquidacion(token, id) {
      return escribir(token, async () => {
        const l = await post<C.LiquidacionSalida>(token, `/admin/rifas/${r(id)}/liquidacion`);
        return { ok: true, valor: l, mensaje: "Liquidación calculada. Queda en la bitácora." };
      });
    },

    // ═════════════ A10 · Bitácora (y pestaña Bitácora de A12) ═════════════

    async bitacoraTabla(token, f) {
      if (!(await lectura(token, "bitacora.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver la bitácora.");
      try {
        const consulta = { desde: f.desde, hasta: f.hasta, rifa_codigo: f.rifa, quien: f.quien ?? f.persona, q: f.busqueda };
        const porPagina = f.porPagina ?? 25;
        const pagina = f.pagina ?? 1;
        // Tipo y origen no son filtros de la API: con ellos se trae todo y se filtra aquí.
        const local = Boolean(f.tipos?.length || f.origenes?.length);
        let filas: ReturnType<typeof M.filaBitacoraEvento>[];
        let total: number;
        if (local) {
          filas = (await eventosDe(token, consulta))
            .map(M.filaBitacoraEvento)
            .filter((x) => (!f.tipos?.length || f.tipos.includes(x.tipo)) && (!f.origenes?.length || f.origenes.includes(x.origen)));
          total = filas.length;
          filas = filas.slice((pagina - 1) * porPagina, pagina * porPagina);
        } else {
          const p = await get<PaginaApi<C.EventoPanel>>(token, "/admin/bitacora/eventos", { ...consulta, pagina, por_pagina: Math.min(100, porPagina) });
          filas = p.items.map(M.filaBitacoraEvento);
          total = p.total;
        }
        const tabla: TablaBitacora = {
          resumen: { total, desde: f.desde, hasta: f.hasta, ultimo: pagina === 1 ? filas[0]?.cuando : undefined },
          filas: { elementos: filas, total, pagina, porPagina },
        };
        return { ok: true, valor: tabla, mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async registroBitacora(token, id) {
      const s = await lectura(token, "bitacora.ver", "fiscalizacion.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver la bitácora.");
      const n = M.numeroBitacora(id);
      if (!n) return falla("no_encontrado", "No encontramos ese registro.");
      try {
        const e = await get<C.EventoDetalle>(token, `/admin/bitacora/eventos/${n}`);
        const fila = M.filaBitacoraEvento(e);
        const valor: DetalleRegistroBitacora = {
          ...fila,
          actor: M.actorDeEventoPanel(e),
          responsableCompleto: [fila.responsable, e.actor?.clave, fila.responsableDetalle].filter(Boolean).join(" · "),
          objeto: e.entidad_id ? `${e.entidad} ${e.entidad_id}` : e.entidad,
          despues: Object.keys(e.datos ?? {}).length ? JSON.stringify(e.datos) : undefined,
          usuario: (e.actor?.codigo ?? undefined) as IdUsuario | undefined,
          anterior: n > 1 ? M.idBitacora(n - 1) : undefined,
          siguiente: M.idBitacora(n + 1),
          huella: e.huella,
          enlaces: fila.rifa && !s.soloLectura ? [{ texto: "Ver la rifa", ruta: `/rifas?id=${fila.rifa.id}` }] : [],
        };
        return { ok: true, valor, mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async exportarBitacora(token, entrada) {
      return escribir(token, async (s) => {
        const filtros = entrada.filtros ?? {};
        const contenido = await pedir<string>("POST", "/admin/bitacora/exportaciones", token, {
          cuerpo: {
            formato: entrada.formato,
            desde: `${entrada.desde}T00:00:00-05:00`,
            hasta: `${entrada.hasta}T23:59:59-05:00`,
            filtros: { rifa_codigo: filtros.rifa, quien: filtros.quien ?? filtros.persona, q: filtros.busqueda },
          },
        });
        const texto = typeof contenido === "string" ? contenido : JSON.stringify(contenido);
        // Sin la marca de orden de bytes (BOM) del CSV.
        const lineas = (texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
        const archivo: ArchivoExportado = {
          nombre: `bitacora_${entrada.desde}_a_${entrada.hasta}.csv`,
          tipoContenido: "text/csv; charset=utf-8",
          contenido: texto,
          registros: Math.max(0, lineas.length - 1),
          generado: await ahoraApi(),
          pidio: s.persona.clave,
          huella: createHash("sha256").update(texto).digest("hex"),
        };
        return { ok: true, valor: archivo, mensaje: "Bitácora exportada. La exportación queda en la bitácora." };
      });
    },

    async integridadBitacora(token) {
      if (!(await lectura(token, "bitacora.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver la bitácora.");
      try {
        const x = await get<Record<string, unknown>>(token, "/admin/bitacora/integridad");
        return {
          ok: true,
          valor: {
            integra: x.integra === true,
            eventos: typeof x.eventos === "number" ? x.eventos : 0,
            rotoEn: typeof x.roto_en === "string" || typeof x.roto_en === "number" ? String(x.roto_en) : null,
            ultimaHuella: typeof x.ultima_huella === "string" ? x.ultima_huella : "",
          },
          mensaje: x.integra === true ? "La cadena de huellas está íntegra." : "La cadena de huellas está rota.",
        };
      } catch (e) {
        return comoFallo(e);
      }
    },

    // ═════════════ A11 · Configuración ═════════════

    async configuracion(token) {
      const base = await ej.configuracion(token);
      const s = await lectura(token, "configuracion.ver");
      if (!base.ok || !s) return base;
      try {
        const [cat, par, matriz, equipo, cambios] = await Promise.all([
          tamanos(),
          parametros(),
          get<C.MatrizPermisos>(token, "/admin/permisos").catch(() => null),
          get<C.PersonaEquipo[]>(token, "/admin/equipo").catch(() => null),
          pendientesDe(token, { accion: "configuracion.cambiar_parametro" }),
        ]);
        const porClave = new Map(par.parametros.map((p) => [p.clave, p]));
        const listaCambios = cambios.map((a) => cambioDe(a, par.parametros));
        const categorias = porClave.get("categorias_premio")?.valor;
        const noConectado: BloqueoDinero = { razon: "estado" };
        const sinPermiso: BloqueoDinero = { razon: s.soloLectura ? "solo_lectura" : "sin_permiso" };
        const equipoConfig: PersonaConfigurada[] | null = equipo
          ? equipo
              .map((p) => ({ p, persona: M.personaDeEquipo(p) }))
              .filter((x): x is { p: C.PersonaEquipo; persona: Persona } => Boolean(x.persona))
              .map(({ p, persona }) => ({
                clave: persona.clave,
                nombre: persona.nombre,
                rol: persona.rol,
                rolTexto: persona.rolTexto,
                ultimoIngreso: M.aBogota(p.ultimo_ingreso),
                segundoPaso: p.segundo_factor,
              }))
          : null;
        const valor: Configuracion = {
          ...base.valor,
          ajustes: base.valor.ajustes.map((a) => {
            const clave = CLAVE_AJUSTE[a.clave];
            const v = M.valorParametro(porClave.get(clave ?? ""));
            const pendiente = listaCambios.find((c) => c.objeto.tipo === "ajuste" && c.objeto.clave === a.clave)?.id;
            return v === undefined ? { ...a, pendiente } : { ...a, valor: v, pendiente, programado: undefined };
          }),
          tamanos: cat.map((t) => M.tamanoConfigurado(t, base.valor.tamanos.find((x) => x.boletos === t.cantidad)?.rifasAbiertas ?? 0)),
          categorias: Array.isArray(categorias)
            ? {
                ...base.valor.categorias,
                permitidas: categorias.map((nombre) => ({
                  codigo: String(nombre).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                  nombre: String(nombre),
                  habilitada: true,
                })),
              }
            : base.valor.categorias,
          // A-14: el interruptor sale de `ventas_suspendidas`. Mientras la API no lo tenga, las ventas siguen
          // activas (no hay cómo suspenderlas) y el botón queda bloqueado (BRECHAS-api.md, A11).
          ventas: porClave.has("ventas_suspendidas")
            ? {
                suspendidas: porClave.get("ventas_suspendidas")?.valor === true,
                texto: porClave.get("ventas_suspendidas")?.texto ?? undefined,
                referencia: porClave.get("ventas_suspendidas")?.referencia || undefined,
              }
            : { suspendidas: false },
          matriz: matriz ? matrizDe(matriz, base.valor.matriz) : base.valor.matriz,
          equipo: equipoConfig ?? base.valor.equipo,
          cambios: listaCambios,
          acciones: {
            proponer: puede(s, "configuracion.proponer") ? true : sinPermiso,
            guardar: noConectado,
            suspender: noConectado,
            reanudar: noConectado,
            cambios: Object.fromEntries(
              cambios.map((a) => [
                a.codigo,
                {
                  aprobar: a.puedes_aprobar ? true : { razon: /pediste|propusiste/i.test(a.razon ?? "") ? "propusiste_el_cambio" : "sin_permiso" },
                  rechazar: a.puedes_rechazar ? true : { razon: /pediste|propusiste/i.test(a.razon ?? "") ? "propusiste_el_cambio" : "sin_permiso" },
                },
              ]),
            ) as Configuracion["acciones"]["cambios"],
          },
        };
        return { ok: true, valor, mensaje: base.mensaje };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async tamanosRifa(token) {
      if (!(await lectura(token, "configuracion.ver", "rifas.ver", "sorteos.ver", "fiscalizacion.ver"))) {
        return falla("sin_permiso", "Tu rol no puede ver los tamaños de rifa.");
      }
      try {
        return { ok: true, valor: (await tamanos()).map((t) => M.tamanoConfigurado(t)), mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async proponerCambioConfiguracion(token, entrada) {
      if (entrada.objeto.tipo !== "ajuste" || !CLAVE_AJUSTE[entrada.objeto.clave]) return falla("estado_invalido", MSJ_NO_CONECTADO_A11);
      const clave = CLAVE_AJUSTE[entrada.objeto.clave] as string;
      return escribir(token, async () => {
        const par = await parametros();
        const p = par.parametros.find((x) => x.clave === clave);
        const valor = typeof entrada.nuevo === "number" && p?.unidad === "pb" ? Math.round(entrada.nuevo * 100) : entrada.nuevo;
        const a = await post<C.AprobacionSalida>(token, "/admin/aprobaciones", {
          accion: "configuracion.cambiar_parametro",
          objeto_id: clave,
          ...motivoApi(entrada.motivo),
          datos: { valor },
        });
        return { ok: true, valor: cambioDe(a, par.parametros), mensaje: `Cambio propuesto (${a.codigo}). Falta la segunda aprobación.` };
      });
    },

    async aprobarCambioConfiguracion(token, id, entrada) {
      return escribir(token, async () => {
        const a = await post<C.AprobacionSalida>(token, `/admin/aprobaciones/${r(id)}/aprobacion`, { nota: entrada.comentario?.trim() || null });
        return { ok: true, valor: cambioDe(a, (await parametros()).parametros), mensaje: "Cambio aprobado. Queda en la bitácora." };
      });
    },

    async rechazarCambioConfiguracion(token, id, motivo) {
      return escribir(token, async () => {
        const a = await post<C.AprobacionSalida>(token, `/admin/aprobaciones/${r(id)}/rechazo`, motivoApi(motivo));
        return { ok: true, valor: cambioDe(a, (await parametros()).parametros), mensaje: "Cambio rechazado. Queda en la bitácora." };
      });
    },

    guardarConfiguracion: () => Promise.resolve(falla("estado_invalido", MSJ_NO_CONECTADO_A11)),

    // A-14: la API todavía no tiene el interruptor general de ventas (parámetro `ventas_suspendidas`).
    suspenderVentas: () =>
      Promise.resolve(falla("estado_invalido", "Con la API todavía no se pueden suspender las ventas: falta el interruptor en el backend.")),

    // ═════════════ Extras ═════════════

    async motivosApi(token, lista) {
      if (!(await asegurarSesion(token))) return falla("sin_permiso", SESION_TERMINADA);
      try {
        return { ok: true, valor: await get<C.MotivoSalida[]>(token, "/admin/motivos", { lista }), mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async aprobacionesPendientes(token, accion) {
      if (!(await asegurarSesion(token))) return falla("sin_permiso", SESION_TERMINADA);
      try {
        return { ok: true, valor: await todas<C.AprobacionSalida>(token, "/admin/aprobaciones", { estado: "pendiente", accion }), mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    entornoApi,
  };

  async function decidirRifa(
    token: string,
    id: IdRifa,
    cuerpo: { decision: "aprobar" | "devolver" | "rechazar"; [k: string]: unknown },
  ): Promise<Resultado<FilaRevision>> {
    return escribir(token, async () => {
      const res = await post<C.AccionPanelSalida>(token, `/admin/rifas/${r(id)}/decision`, cuerpo);
      const d = await detalleRifa(token, id);
      return { ok: true, valor: M.filaRevision(d), mensaje: res.mensaje };
    });
  }

  async function dobleRifa(token: string, ruta: string, cuerpo: unknown, mensaje: string): Promise<Resultado<DobleAprobacion>> {
    return escribir(token, async () => {
      const a = await post<C.AprobacionSalida>(token, ruta, cuerpo);
      return { ok: true, valor: M.dobleAprobacion(a), mensaje };
    });
  }

  return repo;
}
