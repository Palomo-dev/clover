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
 *   · A7 liquidación con su cuenta · A10/A12 bitácora `/eventos`, detalle y exportación en PDF, Excel y CSV
 *   · A12 exportar reportes, ver y descargar comprobantes (`/fiscalizacion/*`)
 *   · A11 tamaños, parámetros, matriz, equipo y cambio de un parámetro con doble aprobación.
 *
 * - Lo demás está repartido por tema: tablero.ts, rifas.ts, dinero.ts, casos.ts, moderacion.ts,
 *   transparencia.ts, configuracion.ts, fiscal.ts, automatica.ts, respaldos.ts, regalos.ts y pagosSolos.ts.
 *
 * Aquí NUNCA entran datos de ejemplo: lo que el servidor no tiene responde vacío o «todavía no está disponible».
 *
 * Las reglas (permisos por la matriz, motivo, doble aprobación, separación de funciones)
 * ahora las valida el servidor: el panel manda lo que la persona eligió y muestra el
 * `mensaje` del error tal cual.
 */
import { createHash } from "node:crypto";
import { nombreArchivo } from "../archivos";
import type { RegistroBitacora, Repositorio } from "../repositorio";
import type {
  ClavePersona, DobleAprobacion, Festivo, IdRifa, IdUsuario, Pagina, Parametro, Parametros, Pendientes, Permiso, Persona,
  Resultado, Sesion,
} from "../tipos/comun";
import type {
  Archivo, CalendarioSorteos, DetalleSorteo, DiaCalendario, FilaPerfil, FilaRevision, FilaSorteo, FilaTramite, PestanaAutorizaciones,
  PestanaPerfiles, PestanaRifas, PestanaSorteos, Radicado,
} from "../tipos/operacion";
import type {
  ArchivoExportado, DetalleRegistroBitacora, EntradaExportarBitacora, TablaBitacora,
} from "../tipos/dinero";
import { PERMISOS_POR_ROL } from "../../reglas/permisos";
import type * as C from "./contrato";
import { ErrorApi, comoFallo, crearCliente, type Metodo, type OpcionesPedido } from "./cliente";
import * as M from "./mapeo";
import { operacionesAutomatica } from "./automatica";
import { operacionesCasos } from "./casos";
import { hecho, type Nucleo } from "./comun";
import { operacionesComplementos } from "./complementos";
import { operacionesConfiguracion, operacionesPaises } from "./configuracion";
import { operacionesDescargasDinero, operacionesDinero, operacionesEntregas, type J } from "./dinero";
import { operacionesFiscal } from "./fiscal";
import { operacionesModeracion } from "./moderacion";
import { operacionesCuentasFotos } from "./cuentasFotos";
import { operacionesPagosSolos, operacionesVideollamadas } from "./pagosSolos";
import { operacionesJuego } from "./juego";
import { operacionesRegalos } from "./regalos";
import { operacionesEnVivo } from "./envivo";
import { cambioEnLista, fechaSorteoDe, historialDeFecha, lecturaDe, operacionesLectura, tieneFecha } from "./lectura";
import { operacionesPedidos, operacionesRespaldos, subir } from "./respaldos";
import { operacionesRifas, rifaServidorDe, sugerenciaDe } from "./rifas";
import { operacionesTablero } from "./tablero";
import { operacionesTransparencia } from "./transparencia";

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

const SIN_PENDIENTES: Pendientes = { A3: 0, A4: 0, A5: 0, A6: 0, A7: 0, A8: 0, A9: 0, A13: 0, A14: 0, A15: 0, A16: 0 };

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
  borradores: ["borrador"],
  en_venta: ["en_venta"],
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
/** La API compara con la hora: un día sin hora deja por fuera todo lo que pasó en él. */
const inicioDelDia = (d: string | undefined): string | undefined => (d?.length === 10 ? `${d}T00:00:00-05:00` : d);
const finDelDia = (d: string | undefined): string | undefined => (d?.length === 10 ? `${d}T23:59:59-05:00` : d);
const SESION_TERMINADA = "Tu sesión terminó. Vuelve a ingresar.";

/** Nombres del servidor → permisos con los que trabajan las pantallas de transparencia. */
const PERMISOS_TRANSPARENCIA: Record<string, Permiso[]> = {
  "transparencia.sorteo": ["sorteos.armar", "sorteos.firmar_acta"],
  "transparencia.transmision": ["transmision.operar"],
  "transparencia.sellos": ["sellado.reintentar"],
  "transparencia.ver": ["transmision.ver", "sellado.ver"],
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
  const cli = crearCliente({ base: opciones.base, fetch: opciones.fetch });
  const tokenDeLaPeticion = opciones.tokenDeLaPeticion ?? tokenDeCookie;
  const cacheMs = (opciones.cacheSegundos ?? 30) * 1000;
  const sesiones = new Map<string, SesionApi>();

  /** Todo pedido con sesión pasa por aquí: un 401 por inactividad cierra la sesión en el panel. */
  async function conSesion<T>(token: string | undefined, hacer: () => Promise<T>): Promise<T> {
    try {
      return await hacer();
    } catch (e) {
      if (token && e instanceof ErrorApi && (e.codigoApi === "NO_AUTENTICADO" || e.codigoApi === "SESION_REEMPLAZADA")) {
        if (e.codigoApi === "SESION_REEMPLAZADA") CIERRES.set(token, "reemplazada");
        else if (e.detalles.motivo === "inactividad") CIERRES.set(token, "inactividad");
        sesiones.delete(token);
      }
      throw e;
    }
  }
  const pedir = <T>(metodo: Metodo, ruta: string, token: string | undefined, o: Omit<OpcionesPedido, "token"> = {}) =>
    conSesion(token, () => cli.pedir<T>(metodo, ruta, { ...o, token }));
  /** Un archivo del servidor (PDF, Excel, CSV) con sus bytes intactos y el nombre, la huella y las filas de sus cabeceras. */
  async function bajar(s: SesionApi, token: string, metodo: Metodo, ruta: string, nombre: string, o: Omit<OpcionesPedido, "token"> = {}): Promise<ArchivoExportado> {
    const a = await conSesion(token, () => cli.bajar(metodo, ruta, { ...o, token }));
    return {
      nombre: a.nombre ?? nombre,
      tipoContenido: a.tipo,
      contenido: a.bytes,
      registros: a.filas ?? 1,
      generado: await ahoraApi(),
      pidio: s.persona.clave,
      huella: a.huella ?? createHash("sha256").update(a.bytes).digest("hex"),
      ...(a.exportacion ? { exportacion: a.exportacion } : {}),
    };
  }
  // Dos partes de una misma pantalla que piden lo mismo a la vez comparten la respuesta.
  const enCurso = new Map<string, Promise<unknown>>();
  const get = <T>(token: string | undefined, ruta: string, consulta?: OpcionesPedido["consulta"]): Promise<T> => {
    const clave = JSON.stringify([token, ruta, consulta]);
    const ya = enCurso.get(clave);
    if (ya) return ya as Promise<T>;
    const x = pedir<T>("GET", ruta, token, { consulta }).finally(() => enCurso.delete(clave));
    enCurso.set(clave, x);
    return x;
  };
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
      permisos: (u.permisos ?? PERMISOS_POR_ROL[persona.rol]).flatMap((p) => [p, ...(PERMISOS_TRANSPARENCIA[p] ?? [])]),
      soloLectura: u.solo_lectura ?? persona.rol === "fiscalizacion",
    };
    sesiones.set(token, s);
    CIERRES.delete(token);
    ACTORES.set(u.id, persona.clave);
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
  const operadorApi = () =>
    entornoApi()
      .then((e) => M.modoDe(e.modo_operador) ?? (e.modo_operador === "sin_operador" ? ("sin_operador" as const) : null))
      .catch(() => null);
  const aSesion = async (s: SesionApi): Promise<Sesion> => ({
    persona: s.persona,
    permisos: s.permisos as Permiso[],
    entorno: (await esEnsayo()) ? "ensayo" : "produccion",
    ahora: await ahoraApi(),
    operador: await operadorApi(),
  });
  /** Una escritura completa: sesión, pedido y `Resultado` con el mensaje de la API. */
  async function escribir<T>(token: string, fn: (s: SesionApi) => Promise<Resultado<T>>): Promise<Resultado<T>> {
    const s = await escritura(token);
    if (!s.ok) return s;
    try {
      return await fn(s.sesion);
    } catch (e) {
      return (e as { falla?: Extract<Resultado, { ok: false }> }).falla ?? comoFallo(e);
    } finally {
      // Lo que cambió puede mover los pendientes del menú y las alertas.
      for (const k of memo.keys()) if (k.startsWith("pendientes:")) memo.delete(k);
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
  /** La cola y la ficha de una misma pantalla salen de la misma lectura. Al decidir se lee siempre de nuevo. */
  const verificacionesDeLaPantalla = (token: string) => guardado(`pendientes:perfiles:${token}`, () => verificaciones(token), 5_000);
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
    const [ss, enVenta, proximas] = await Promise.all([
      sorteos(token),
      rifas(token, { estado: "en_venta" }),
      todas<C.ProximoSorteo>(token, "/admin/sorteos/proximos").catch(() => []),
    ]);
    const deFecha = new Map(proximas.map((p) => [p.rifa_codigo, p]));
    const conFecha = (f: FilaSorteo): FilaSorteo => {
      const p = deFecha.get(f.id);
      const cambio = p && cambioEnLista(p);
      return p ? { ...f, vendidos: p.vendidos, ...(cambio ? { cambioFecha: cambio } : {}) } : f;
    };
    const conSorteo = new Set(ss.map((s) => s.rifa_codigo));
    const ultimos = new Map<string, C.SorteoResumen>();
    for (const s of ss) if ((ultimos.get(s.rifa_codigo)?.intento ?? 0) < s.intento) ultimos.set(s.rifa_codigo, s);
    // Las rifas en venta todavía no tienen sorteo (se programa al cerrar las ventas): su fila sale del detalle.
    const sinSorteo = enVenta.filter((f) => !conSorteo.has(f.codigo));
    const detalles = await Promise.all(sinSorteo.map((f) => detalleRifa(token, f.codigo)));
    return [
      ...[...ultimos.values()].map((s) => M.filaSorteo(s, ahora)),
      ...sinSorteo.map((f, i) => M.filaSorteoDeRifa(detalles[i] as C.RifaPanelDetalle, f)),
    ].map(conFecha);
  }
  const pestanaSorteo = (f: FilaSorteo, ahora: string): PestanaSorteos => {
    if (f.falta.tipo === "nada" || f.falta.tipo === "correccion") return "confirmados";
    if (f.cambioFecha === "espera_firma") return "pendientes";
    if (f.falta.tipo === "reprogramar") return f.falta.respuesta === "esperando" ? "pendientes" : "proximos";
    if (f.falta.tipo === "capturar_fuentes" || f.falta.tipo === "confirmar" || f.falta.tipo === "decidir") return "pendientes";
    if (f.falta.tipo === "leyendo") return "hoy";
    return M.mismoDia(f.sorteo, ahora) ? "hoy" : "proximos";
  };
  async function correccionDe(token: string, s: C.SorteoDetalle): Promise<C.AprobacionSalida | null> {
    if (!s.correccion || s.correccion.estado !== "pendiente") return null;
    return get<C.AprobacionSalida>(token, `/admin/aprobaciones/${r(s.correccion.codigo)}`).catch(() => null);
  }
  const conFechas = (historial: DetalleSorteo["historial"], p: C.ProximoSorteoDetalle) =>
    [...historialDeFecha(p), ...historial].sort((a, b) => b.cuando.localeCompare(a.cuando));
  async function detalleA6(token: string, s: SesionApi, id: IdRifa): Promise<DetalleSorteo | null> {
    const ahora = await ahoraApi();
    const [res, d, cat] = await Promise.all([sorteoDe(token, id), detalleRifa(token, id), tamanos()]);
    const permisos = {
      capturar: puede(s, "sorteos.capturar"),
      confirmar: puede(s, "sorteos.confirmar"),
      reporte: puede(s, "sorteos.capturar"),
      corregir: puede(s, "sorteos.corregir"),
      yo: s.persona.clave,
    };
    const proximo = () => get<C.ProximoSorteoDetalle>(token, `/admin/sorteos/proximos/${r(id)}`).catch(() => null);
    if (!res) {
      if (d.estado !== "en_venta") return null;
      const p = await proximo();
      const det = M.detalleSorteoDeRifa(d, cat, permisos.reporte);
      const fecha = fechaSorteoDe(p?.fecha);
      return { ...det, ...(p ? { vendidos: p.vendidos, historial: conFechas(det.historial, p) } : {}), ...(fecha ? { fecha } : {}) };
    }
    const det = await get<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}`);
    const confirman = (await equipoDe(token)).filter((p) => PERMISOS_POR_ROL[p.rol].includes("sorteos.confirmar")).map((p) => M.claveONombre(p.nombre));
    const numeros = M.conteoNumeros(det);
    const base = { ...M.detalleSorteo(det, d, cat, ahora, permisos, confirman, await correccionDe(token, det)), ...(numeros ? { numeros } : {}) };
    const lecturaSorteo = lecturaDe(det, permisos.confirmar, s.persona.clave);
    const fecha = fechaSorteoDe(det.fecha);
    if (lecturaSorteo) Object.assign(base, { lectura: lecturaSorteo });
    if (fecha) Object.assign(base, { fecha });
    if (det.confirmado_en) Object.assign(base, { confirmadoEn: M.aBogota(det.confirmado_en) });
    if (tieneFecha(det.fecha)) {
      const p = await proximo();
      if (p) base.historial = conFechas(base.historial, p);
    }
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

  // ── A10 y A12 · archivos ──
  /** El mismo servicio para A10 y para la pestaña Bitácora de A12: es el que acepta los filtros de la tabla. */
  function bajarBitacora(s: SesionApi, token: string, e: EntradaExportarBitacora): Promise<ArchivoExportado> {
    const f = e.filtros ?? {};
    return bajar(s, token, "POST", "/admin/bitacora/exportaciones", nombreArchivo(e.formato, "bitacora", e.desde, e.hasta), {
      cuerpo: {
        formato: e.formato,
        desde: `${e.desde}T00:00:00-05:00`,
        hasta: `${e.hasta}T23:59:59-05:00`,
        filtros: { rifa_codigo: f.rifa, quien: f.quien ?? f.persona ?? f.codigoUsuario ?? f.usuario, q: f.busqueda, tipo: f.tipos, evento: f.eventos, origen: f.origenes },
      },
    });
  }
  // ── Equipo ──
  /** Un rol que no ve el equipo trabaja sin esa lista. */
  async function equipoDe(token: string): Promise<Persona[]> {
    const lista = await guardado(`equipo:${token}`, () => get<C.PersonaEquipo[]>(token, "/admin/equipo")).catch(() => []);
    return lista.map(M.personaDeEquipo).filter((p): p is Persona => Boolean(p));
  }

  /** Sube el archivo y devuelve su referencia. Si no hay archivo nuevo, queda el nombre que ya había. */
  const referencia = async (token: string, a: Archivo, proposito: string): Promise<string> => (a.subido ? await subir(n, token, proposito, a.subido) : a.nombre.trim());

  /** Lo que usan los adaptadores de cada tema. */
  const n: Nucleo = {
    get: (token, ruta, consulta) => get(token, ruta, consulta),
    pedir: (metodo, ruta, token, o = {}) => pedir(metodo, ruta, token, o),
    todas: (token, ruta, consulta) => todas<J>(token, ruta, consulta),
    async bajar(token, metodo, ruta, nombre, o = {}) {
      const s = await asegurarSesion(token);
      if (!s) throw new ErrorApi(401, "sin_permiso", SESION_TERMINADA);
      return bajar(s, token, metodo, ruta, nombre, o);
    },
    async abrir(token, ruta, o) {
      if (!(await asegurarSesion(token))) throw new ErrorApi(401, "sin_permiso", SESION_TERMINADA);
      return conSesion(token, () => cli.abrir(ruta, { ...o, token }));
    },
    escribir: (token, fn) => escribir(token, fn),
    lectura,
    puede: (s, p) => Boolean(s && !s.soloLectura && s.permisos.includes(p)),
    ahora: ahoraApi,
    equipo: equipoDe,
  };
  const porcentajes = async () => {
    const p = await parametrosPanel();
    const pct = (k: string) => (typeof p[k]?.valor === "number" ? (p[k]?.valor as number) / 100 : 0);
    return { comision: pct("comision_plataforma_pb"), derechos: pct("derechos_explotacion_pb"), pasarela: pct("pasarela_pb") };
  };
  const { pendientesDe: pendientesDelMenu, ...tablero } = operacionesTablero(n, (clave, fn) => guardado(clave, fn, 10_000));

  const repo: RepositorioApi = {
    ...tablero,
    ...operacionesRifas(n),
    ...operacionesDinero({
      get: <T>(token: string, ruta: string, consulta?: OpcionesPedido["consulta"]) => get<T>(token, ruta, consulta),
      pedir: <T>(metodo: "POST" | "DELETE", ruta: string, token: string, o: { cuerpo?: unknown; consulta?: OpcionesPedido["consulta"] } = {}) =>
        pedir<T>(metodo, ruta, token, o),
      escribir: (token, fn) => escribir(token, () => fn()),
      leer,
      porcentajes,
      ahora: ahoraApi,
    }),
    ...operacionesDescargasDinero(n),
    ...operacionesEntregas(n),
    pasarAOtraPersona: (token, ref, a, m) =>
      escribir(token, async () => {
        const v = ref.pantalla === "A3" ? await verificacionDe(token, ref.id) : undefined;
        if (ref.pantalla === "A3" && !v) return falla("no_encontrado", "No encontramos ese perfil.");
        const objeto = v ? `verificaciones/${r(v.id)}` : `${ref.pantalla === "A4" ? "rifas" : "tramites"}/${r(ref.id)}`;
        const x = await pedir<J>("POST", `/admin/${objeto}/asignacion`, token, { cuerpo: { responsable: a, ...(m ? motivoApi(m) : {}) } });
        return hecho(undefined, x, "Ya lo tiene la otra persona.");
      }),
    // La única lectura con el número completo: vuelve al diálogo y no se guarda en ninguna parte.
    verDocumento: (token, id, _para, m) =>
      escribir(token, async () => {
        const v = await verificacionDe(token, id);
        if (!v) return falla("no_encontrado", "No encontramos ese perfil.");
        const x = await pedir<J>("POST", `/admin/verificaciones/${r(v.id)}/documento`, token, { cuerpo: m ? motivoApi(m) : {} });
        return { ok: true, valor: { documento: [x.tipo, x.numero].filter(Boolean).join(" ") }, mensaje: "" };
      }),
    ...operacionesCasos(n),
    ...operacionesModeracion(n),
    ...operacionesTransparencia(n),
    ...operacionesConfiguracion(n, () => memo.clear()),
    ...operacionesFiscal({
      ...n,
      porcentajes,
      async bajarBitacora(token, e) {
        const s = await asegurarSesion(token);
        if (!s) throw new ErrorApi(401, "sin_permiso", SESION_TERMINADA);
        return bajarBitacora(s, token, e);
      },
    }),
    ...operacionesAutomatica(n),
    ...operacionesRespaldos(n),
    ...operacionesPedidos(n),
    ...operacionesLectura(n, sorteoDe),
    ...operacionesRegalos(n),
    ...operacionesEnVivo(n),
    ...operacionesJuego(n),
    ...operacionesPagosSolos(n),
    ...operacionesVideollamadas(n),
    ...operacionesCuentasFotos(n),
    ...operacionesComplementos(n),
    ...operacionesPaises(n),

    // ═════════════ Común · parámetros y festivos ═════════════

    parametros: parametrosPanel,

    async tamanosRifa(token) {
      if (!(await lectura(token, "configuracion.ver", "rifas.ver", "sorteos.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver los tamaños de rifa.");
      try {
        return { ok: true, valor: (await tamanos()).map((t) => M.tamanoConfigurado(t)), mensaje: "" };
      } catch (e) {
        return comoFallo(e);
      }
    },

    async festivos() {
      const anio = Number((await ahoraApi()).slice(0, 4));
      const listas = await Promise.all(
        [anio, anio + 1].map((a) => guardado(`festivos:${a}`, () => get<C.FestivoSalida[]>(undefined, "/calendario/festivos", { anio: a }))),
      );
      return listas.flat().map((f): Festivo => ({ fecha: f.fecha, nombre: f.nombre }));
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
    },

    async equipo() {
      const token = await tokenDeLaPeticion();
      return token ? equipoDe(token) : [];
    },

    // ═════════════ Común · pendientes, rifa y bitácora ═════════════

    async pendientes() {
      const token = await tokenDeLaPeticion();
      return token ? pendientesDelMenu(token) : SIN_PENDIENTES;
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
      return null;
    },

    /** El panel no tiene una ficha suelta de usuario en el servidor: cada pantalla trae la suya. */
    usuario: () => Promise.resolve(null),

    async bitacora(f) {
      const token = await tokenDeLaPeticion();
      if (!token || !(await lectura(token, "bitacora.ver", "fiscalizacion.ver"))) return { elementos: [], total: 0, pagina: 1, porPagina: f.porPagina ?? 25 };
      const porPagina = f.porPagina ?? 25;
      const p = await get<PaginaApi<C.EventoPanel>>(token, "/admin/bitacora/eventos", {
        desde: inicioDelDia(f.desde), hasta: finDelDia(f.hasta), rifa_codigo: f.rifa, quien: f.persona, q: f.busqueda, pagina: f.pagina ?? 1, por_pagina: Math.min(100, porPagina),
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
      const todasLasFilas = (await verificacionesDeLaPantalla(token)).map(M.filaPerfil);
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
      const fila = (await verificacionesDeLaPantalla(token)).find((v) => M.idPerfil(v) === id);
      if (!fila) return null;
      const [v, evs] = await Promise.all([
        get<C.VerificacionPanel>(token, `/admin/verificaciones/${r(fila.id)}`),
        eventosDe(token, { entidad: "verificacion_identidad", entidad_id: fila.id }),
      ]);
      const decision = evs.find((e) => /aprob|rechaz|decision/.test(e.accion));
      return {
        // Cada vez que alguien abre el perfil queda en la bitácora; aquí solo va lo que le pasó al caso.
        ...M.detallePerfil(v, historialDeEventos(evs.filter((e) => !/consultadas?$/.test(e.accion))), puede(s, "perfiles.decidir"), (decision?.actor?.clave ?? undefined) as ClavePersona | undefined),
      };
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
          ...(opciones?.personasDistintas ? { personas_distintas: true } : {}),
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
      const pestanas = { borradores: 0, en_venta: 0, por_revisar: 0, devueltas: 0, aprobadas: 0, rechazadas: 0 };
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
      // Sin plazo todavía: la que empezó de última va primero.
      if (pestana === "borradores") lista.sort((a, b) => b.recibido.localeCompare(a.recibido));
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
        const papeles = d.estado === "en_revision" ? await pendientesDe(token, { accion: "rifa.aceptar_papel", rifa_codigo: id }) : [];
        const sugerencia = sugerenciaDe((d as unknown as J).sugerencia);
        const det = {
          ...M.detalleRevision(d, cat, puede(s, "rifas.decidir")),
          ...M.responsableDe(d),
          servidor: rifaServidorDe(d, papeles as unknown as J[]),
          ...(sugerencia ? { sugerencia } : {}),
        };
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
        return { ...M.detalleTramite(d, await ahoraApi(), { tramitar: puede(s, "autorizaciones.tramitar"), ensayo }, undefined, t), ...M.responsableDe(d) };
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === "no_encontrado") return null;
        throw e;
      }
    },

    async radicar(token, id, datos) {
      return escribir(token, async (s) => {
        // Modo propio: lo escrito a mano. En ensayo, el operador simulado espera la respuesta para poder registrarla.
        const cuerpo = datos
          ? { radicado: datos.radicado, fecha: datos.fecha, comprobante_ref: await referencia(token, datos.comprobante, "evidencia") }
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
                documento_ref: respuesta.documento ? await referencia(token, respuesta.documento, "evidencia") : undefined,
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
          esperanPersona: filas.filter((f) => f.falta.tipo === "decidir").length,
          cambianDeDia: filas.filter((f) => f.cambioFecha === "por_decidir").length,
          diasPorDecidir: [...new Set(filas.filter((f) => f.falta.tipo === "decidir" || f.cambioFecha === "por_decidir").map((f) => M.fechaDe(f.sorteo)))],
          esperanFirma: filas.filter((f) => f.cambioFecha === "espera_firma").length,
          confirmoClover: filas.filter((f) => f.confirmado?.deClover && M.mismoDia(f.sorteo, ahora)).length,
        },
      };
    },

    async calendarioSorteos(token, mes) {
      if (!(await lectura(token, "sorteos.ver"))) return null;
      const [ahora, dias, festivos] = await Promise.all([
        ahoraApi(),
        get<C.DiaCalendario[]>(token, "/admin/sorteos/calendario", { mes }),
        guardado(`festivos:${mes.slice(0, 4)}`, () => get<C.FestivoSalida[]>(undefined, "/calendario/festivos", { anio: Number(mes.slice(0, 4)) })).catch(() => []),
      ]);
      const libres = new Set(festivos.map((f) => f.fecha));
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
            ...(libres.has(fecha) ? { festivo: true } : {}),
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
          evidencia_ref: await referencia(token, datos.evidencia, "evidencia_resultado"),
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

    async pedirConfirmacion(token, id, a, nota) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const det = await post<C.SorteoDetalle>(token, `/admin/sorteos/${res.id}/pedidos-confirmacion`, { responsable: a, ...(nota?.trim() ? { nota: nota.trim() } : {}) });
        const quien = det.pedido_confirmacion?.responsable?.nombre;
        return { ok: true, valor: undefined, mensaje: `Le pedimos a ${quien ?? "esa persona"} que confirme. El sorteo sigue sin confirmar.` };
      });
    },

    async pedirCorreccionResultado(token, id, motivo, fuentes) {
      return escribir(token, async () => {
        const res = await sorteoDe(token, id);
        if (!res) return falla("estado_invalido", "Esta rifa todavía no tiene sorteo.");
        const a = await post<C.AprobacionSalida>(token, `/admin/sorteos/${res.id}/correccion`, {
          ...motivoApi(motivo),
          fuentes: await Promise.all(fuentes.map(async (f, i) => ({
            fuente: i + 1,
            nombre_fuente: f.tipo.trim(),
            numero_premio_mayor: f.premio.numero,
            serie: f.premio.serie,
            evidencia_ref: await referencia(token, f.evidencia, "evidencia_resultado"),
            ...(f.numeroSorteo?.trim() ? { numero_sorteo_loteria: f.numeroSorteo.trim() } : {}),
            ...(f.fechaSorteo ? { fecha_sorteo_loteria: f.fechaSorteo.slice(0, 10) } : {}),
          }))),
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
        const consulta = { desde: inicioDelDia(f.desde), hasta: finDelDia(f.hasta), rifa_codigo: f.rifa, quien: f.quien ?? f.persona ?? f.codigoUsuario, q: f.busqueda, tipo: f.tipos, evento: f.eventos, origen: f.origenes };
        const porPagina = f.porPagina ?? 25;
        const pagina = f.pagina ?? 1;
        const p = await get<PaginaApi<C.EventoPanel>>(token, "/admin/bitacora/eventos", { ...consulta, pagina, por_pagina: Math.min(100, porPagina) });
        const filas = p.items.map(M.filaBitacoraEvento);
        const total = p.total;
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
        const archivo = await bajarBitacora(s, token, entrada);
        return { ok: true, valor: archivo, mensaje: `Exportación lista: ${archivo.nombre}. Queda en la bitácora.` };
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
