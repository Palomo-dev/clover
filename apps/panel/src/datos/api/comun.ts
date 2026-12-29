/**
 * Lo que comparten los adaptadores de la API (moderación, casos, transparencia, respaldos…):
 * lectores que no confían en la forma, nombres del equipo y las dependencias que arma `index.ts`.
 *
 * Regla de la casa: lo que el servidor no manda queda vacío y la pantalla no lo pinta. Nunca se
 * rellena con el ejemplo.
 */
import type { Actor, ClavePersona, EventoHistorial, Fecha, Pagina, Permiso, Persona, Resultado } from "../tipos/comun";
import type { ArchivoExportado } from "../tipos/dinero";
import type { RevisionAutomatica } from "../tipos/automatica";
import type { ImagenVerificacion } from "../tipos/operacion";
import { comoFallo, ErrorApi, type Metodo, type OpcionesPedido } from "./cliente";
import { claveDeNombre } from "./equipo";
import { accionLegible, aBogota, fechaDe } from "./mapeo";

/** Un objeto JSON cualquiera de la API. */
export type J = Record<string, unknown>;

export const obj = (v: unknown): J | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as J) : null);
export const lista = (v: unknown): J[] => (Array.isArray(v) ? v.map((x) => obj(x)).filter((x): x is J => x !== null) : []);
export const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);
export const texto = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
export const numero = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined;
export const fecha = (v: unknown): Fecha | undefined => (texto(v) ? fechaDe(v as string) : undefined);
export const fechaHora = (v: unknown): string | undefined => aBogota(texto(v));
/** `{clave: valor}` solo si hay valor: `exactOptionalPropertyTypes` no deja asignar `undefined`. */
export const si = <K extends string, V>(clave: K, valor: V | null | undefined): Partial<Record<K, V>> =>
  valor === undefined || valor === null ? {} : ({ [clave]: valor } as Record<K, V>);

/**
 * El servidor manda a la gente del equipo de tres formas: `{clave, nombre}`, `{nombre}` o el nombre
 * suelto. Si no está en el equipo del panel queda su nombre, y así se muestra.
 */
export function clavePersona(p: unknown): ClavePersona {
  if (typeof p === "string") return (claveDeNombre(p) ?? p) as ClavePersona;
  const x = obj(p);
  const nombre = texto(x?.nombre);
  return (texto(x?.clave) ?? claveDeNombre(nombre) ?? nombre ?? "") as ClavePersona;
}

export function actorDeNombre(p: unknown): Actor {
  const nombre = typeof p === "string" ? p : (texto(obj(p)?.nombre) ?? texto(obj(p)?.clave));
  // La siembra firma con un nombre interno («… de ensayo»): para quien lee es el sistema.
  if (!nombre || /^(el )?sistema$|\bensayo\b/i.test(nombre)) return { tipo: "sistema" };
  const clave = claveDeNombre(nombre);
  return clave ? { tipo: "persona", clave } : { tipo: "externo", nombre };
}

/** Un evento del historial, venga como venga: `{en|cuando, actor|quien, texto|accion|que}`. */
export function eventos(v: unknown): EventoHistorial[] {
  return lista(v).map((h) => {
    const frase = texto(h.texto) ?? texto(h.que) ?? texto(h.accion) ?? "";
    return {
      cuando: fechaHora(h.cuando ?? h.en ?? h.fecha) ?? "",
      actor: actorDeNombre(h.actor ?? h.quien),
      accion: /^[a-z_]+(\.[a-z_]+)*$/.test(frase) ? accionLegible(frase) : frase,
    };
  });
}

export const iniciales = (nombre: string): string =>
  nombre
    .replace(/^@/, "")
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase() ?? "")
    .join("");

/** Lo que trae la revisión automática en cada detalle (perfil, rifa, premio, video). */
const CODIGOS_FOTO = ["cedula_frente", "cedula_reverso", "selfie"] as const;
const FALTAS = ["borrada", "sin_foto", "reservada"] as const;

/** Las fotos de una verificación de identidad (A3 y A8). */
export function imagenesDe(v: unknown): ImagenVerificacion[] {
  const llegaron = lista(v);
  return CODIGOS_FOTO.map((codigo) => {
    const x = llegaron.find((y) => y.codigo === codigo) ?? {};
    const archivo = x.estado === "disponible" ? texto(x.referencia) : undefined;
    return {
      codigo,
      disponible: archivo !== undefined,
      ...si("archivo", archivo),
      ...(archivo === undefined ? { falta: FALTAS.find((f) => f === x.estado) ?? "sin_foto" } : {}),
      ...si("tomada", fechaHora(x.tomada)),
    };
  });
}

export function revisionDe(v: unknown): RevisionAutomatica | undefined {
  const x = obj(v);
  if (!x) return undefined;
  const color = texto(x.color);
  return {
    codigo: texto(x.codigo) ?? "",
    color: color === "verde" || color === "amarillo" || color === "rojo" ? color : null,
    texto: texto(x.texto) ?? "",
    accion: texto(x.accion) ?? "",
    enObservacion: x.en_observacion === true,
    razones: lista(x.razones).map((c) => ({
      clave: texto(c.clave) ?? "",
      titulo: texto(c.titulo) ?? "",
      color: c.color === "rojo" ? "rojo" : "amarillo",
      detalle: texto(c.detalle) ?? "",
    })),
    // El valor se corta, no se redondea: 94,6 % no llega a un mínimo de 95 %.
    puntajes: lista(x.puntajes).map((c) => {
      const [valor, minimo] = [numero(c.valor_pb) ?? 0, numero(c.minimo_pb) ?? 0];
      return { clave: texto(c.clave) ?? "", valor: Math.floor(valor / 100), minimo: Math.ceil(minimo / 100), cumple: valor >= minimo };
    }),
    ...si("version", texto(x.version_reglas)),
    ...si("revisada", fechaHora(x.revisada_en)),
  };
}

export type Falla = Extract<Resultado, { ok: false }>;
export function falla(error: Falla["error"], mensaje: string): Falla {
  return { ok: false, error, mensaje };
}
/** Una operación que el servidor todavía no tiene. */
export const sinRuta = (que: string) => () => Promise.resolve(falla("estado_invalido", `${que} todavía no está disponible.`));

export function paginar<T>(elementos: T[], pagina = 1, porPagina = 8): Pagina<T> {
  const p = Math.max(1, pagina);
  return { elementos: elementos.slice((p - 1) * porPagina, p * porPagina), total: elementos.length, pagina: p, porPagina };
}

export function coincide(busca: string | undefined, ...campos: (string | undefined | null)[]): boolean {
  if (!busca) return true;
  const q = busca.trim().toLowerCase();
  return campos.some((c) => (c ?? "").toLowerCase().includes(q));
}

/** Motivo del panel → cuerpo de la API (`motivo_codigo` + `motivo_detalle`). */
export const motivoApi = (m: { codigo: string; detalle: string }) => ({ motivo_codigo: m.codigo, motivo_detalle: m.detalle.trim() });

/** `null` si no existe o el rol no lo ve; cualquier otro error sigue su camino a `error.tsx`. */
export async function oNada<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ErrorApi && [400, 403, 404, 422].includes(e.estado)) return null;
    throw e;
  }
}

/** Una lectura con `Resultado`: el error llega con el mensaje del servidor. */
export async function leido<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn(), mensaje: "" };
  } catch (e) {
    return (e as { falla?: Falla }).falla ?? comoFallo(e);
  }
}

/** Para cortar una lectura con un mensaje propio: `leido` lo devuelve tal cual. */
export const corta = (error: Falla["error"], mensaje: string): Error => Object.assign(new Error(mensaje), { falla: falla(error, mensaje) });

/** Sesión de la API ya leída (solo lo que usan los adaptadores). */
export interface SesionNucleo {
  persona: Persona;
  permisos: string[];
  soloLectura: boolean;
}

export type Consulta = OpcionesPedido["consulta"];

/** Lo que `index.ts` le presta a cada adaptador. */
export interface Nucleo {
  get<T = J>(token: string, ruta: string, consulta?: Consulta): Promise<T>;
  pedir<T = J>(metodo: Metodo, ruta: string, token: string, o?: { cuerpo?: unknown; consulta?: Consulta; formulario?: FormData }): Promise<T>;
  /** Todas las páginas (`pagina`/`paginas`). */
  todas(token: string, ruta: string, consulta?: Consulta): Promise<J[]>;
  bajar(token: string, metodo: Metodo, ruta: string, nombre: string, o?: { cuerpo?: unknown; consulta?: Consulta }): Promise<ArchivoExportado>;
  /** La respuesta del servidor sin abrirla, para pasarla al navegador. */
  abrir(token: string, ruta: string, o: { consulta?: Consulta; cabeceras: Record<string, string> }): Promise<Response>;
  escribir<T>(token: string, fn: (s: SesionNucleo) => Promise<Resultado<T>>): Promise<Resultado<T>>;
  /** La sesión si tiene alguno de los permisos del panel. */
  lectura(token: string, ...permisos: Permiso[]): Promise<SesionNucleo | null>;
  puede(s: SesionNucleo | null, p: Permiso): boolean;
  ahora(): Promise<string>;
  /** El equipo del panel tal como lo da el servidor. */
  equipo(token: string): Promise<Persona[]>;
}

/** Escritura con el mensaje del servidor cuando lo trae. */
export const hecho = <T>(valor: T, x: unknown, mensaje: string): Resultado<T> => ({ ok: true, valor, mensaje: texto(obj(x)?.mensaje) ?? mensaje });

export const r = (id: string) => encodeURIComponent(id);
