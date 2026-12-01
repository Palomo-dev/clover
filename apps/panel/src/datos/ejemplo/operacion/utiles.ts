/**
 * Utilidades del repositorio de ejemplo del grupo «Operación»: fechas de Bogotá,
 * días hábiles, historial a partir de la bitácora, paginación y resultados.
 */
import type {
  Actor, ClavePersona, CodigoError, Fecha, FechaHora, FiltroCola, IdRifa, IdUsuario, Motivo, OpcionMotivo,
  Pagina, Permiso, Resultado, Riesgo,
} from "../../tipos/comun";
import type { RegistroBitacora } from "../../repositorio";
import type { EventoDetalle } from "../../tipos/operacion";
import type { RegistroSemilla } from "../tipos";
import type { Contexto } from "../contexto";
import { EQUIPO, persona } from "../equipo";
import { PERMISOS_POR_ROL, TEXTO_ERROR_MOTIVO, validarMotivo } from "../../../reglas";

// ───────────────────────────── Fechas (hora de Bogotá, UTC−5) ─────────────────────────────

const HORA = 3_600_000;
const DIA = 24 * HORA;

export const ms = (x: FechaHora): number => new Date(x).getTime();

export function iso(t: number): FechaHora {
  return new Date(t - 5 * HORA).toISOString().slice(0, 19) + "-05:00";
}

export const fechaDe = (x: FechaHora): Fecha => iso(ms(x)).slice(0, 10);
export const sumarHoras = (x: FechaHora, horas: number): FechaHora => iso(ms(x) + horas * HORA);
export const mismoDia = (a: FechaHora, b: FechaHora): boolean => fechaDe(a) === fechaDe(b);
/** «2026-12-04» + «18:00» → «2026-12-04T18:00:00-05:00». */
export const alas = (f: Fecha, hhmm: string): FechaHora => `${f}T${hhmm}:00-05:00`;
export const diaSiguiente = (f: Fecha): Fecha => fechaDe(iso(ms(alas(f, "12:00")) + DIA));
export const diaAnterior = (f: Fecha): Fecha => fechaDe(iso(ms(alas(f, "12:00")) - DIA));
/** Días calendario entre dos fechas (01/12/2026 → 13/01/2027 = 43). */
export const diasEntre = (a: FechaHora, b: FechaHora): number =>
  Math.round((ms(alas(fechaDe(b), "12:00")) - ms(alas(fechaDe(a), "12:00"))) / DIA);

/** Festivos de Colombia del periodo de la historia (se descuentan de los plazos). */
export const FESTIVOS: ReadonlySet<Fecha> = new Set([
  "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25", "2027-01-01", "2027-01-11",
]);

export function esHabil(f: Fecha): boolean {
  const dia = new Date(alas(f, "12:00")).getUTCDay();
  return dia !== 0 && dia !== 6 && !FESTIVOS.has(f);
}

/** Suma `n` días hábiles a una fecha (sin contarla). */
export function sumarDiasHabiles(f: Fecha, n: number): Fecha {
  let d = f;
  let k = 0;
  while (k < n) {
    d = diaSiguiente(d);
    if (esHabil(d)) k++;
  }
  return d;
}

/** Días hábiles después de `desde` y hasta `hasta` inclusive (24/11 → 04/12 = 8). */
export function diasHabilesEntre(desde: Fecha, hasta: Fecha): number {
  let d = desde;
  let k = 0;
  while (d < hasta) {
    d = diaSiguiente(d);
    if (esHabil(d)) k++;
  }
  return k;
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
/** «2026-12-01» → «diciembre de 2026». */
export function mesTexto(f: Fecha): string {
  return `${MESES[Number(f.slice(5, 7)) - 1] ?? ""} de ${f.slice(0, 4)}`;
}

// ───────────────────────────── Bitácora e historial ─────────────────────────────

/** Semilla de bitácora (un texto como actor es alguien externo: «Proveedor de identidad»). */
export type Semilla = RegistroSemilla;

export const P = (clave: ClavePersona): Actor => ({ tipo: "persona", clave });
export const U = (id: IdUsuario): Actor => ({ tipo: "usuario", id });
export const ASISTENTE: Actor = { tipo: "asistente" };
export const SISTEMA: Actor = { tipo: "sistema" };

export function ev(
  cuando: FechaHora,
  actor: Actor | string,
  accion: string,
  ref: { pantalla: string; rifa?: IdRifa; usuario?: IdUsuario; detalle?: string },
): Semilla {
  return { cuando, actor: typeof actor === "string" ? { tipo: "externo", nombre: actor } : actor, accion, ...ref };
}

/** Pantallas del grupo: el historial de un detalle solo muestra lo que pasó aquí o en las apps. */
const PANTALLAS_GRUPO = new Set(["A2", "A3", "A4", "A5", "A6"]);

export function nombreActor(ctx: Contexto, r: RegistroBitacora): string {
  switch (r.actor.tipo) {
    case "persona":
      return persona(r.actor.clave).nombre;
    case "usuario": {
      const u = ctx.usuarios.get(r.actor.id);
      return u?.nombre ?? u?.alias ?? r.actor.id;
    }
    case "asistente":
      return "Asistente";
    case "sistema":
      return "Sistema";
    case "externo":
      return r.actor.nombre;
    case "regla":
      return `Regla: ${r.actor.nombre}`;
  }
}

/** Historial de un detalle: lo más reciente primero, hasta `maximo` filas. */
export function historial(
  ctx: Contexto,
  ref: { rifa?: IdRifa; usuario?: IdUsuario },
  maximo = 5,
): EventoDetalle[] {
  return ctx.bitacora
    .filter((r) => (r.pantalla === undefined || PANTALLAS_GRUPO.has(r.pantalla)))
    .filter((r) => (ref.rifa ? r.rifa === ref.rifa : r.usuario === ref.usuario))
    .sort((a, b) => ms(b.cuando) - ms(a.cuando))
    .slice(0, maximo)
    .map((r) => ({
      cuando: r.cuando,
      actor: r.actor,
      accion: r.accion,
      ...(r.detalle ? { detalle: r.detalle } : {}),
      quien: nombreActor(ctx, r),
    }));
}

// ───────────────────────────── Resultados y validaciones ─────────────────────────────

export type Falla = Extract<Resultado, { ok: false }>;

export const falla = (error: CodigoError, mensaje: string): Falla => ({ ok: false, error, mensaje });
export const exito = <T>(valor: T, mensaje: string): Resultado<T> => ({ ok: true, valor, mensaje });

/** Motivo obligatorio: opción de la lista + texto libre (reglas/motivo.ts). */
export function revisarMotivo(motivo: Partial<Motivo> | undefined, opciones: OpcionMotivo[]): Falla | null {
  const e = validarMotivo(motivo, opciones);
  return e ? falla("motivo_requerido", TEXTO_ERROR_MOTIVO[e]) : null;
}

/** Nota libre obligatoria (sin lista): «Qué debe revisar», «Tu nota». */
export function revisarNota(nota: string | undefined, minimo = 10): Falla | null {
  return (nota ?? "").trim().length < minimo
    ? falla("motivo_requerido", `Escribe la nota con al menos ${minimo} caracteres.`)
    : null;
}

export function textoOpcion(opciones: OpcionMotivo[], codigo: string): string {
  return opciones.find((o) => o.codigo === codigo)?.texto ?? codigo;
}

// ───────────────────────────── Equipo ─────────────────────────────

export const nombre = (clave: ClavePersona): string => persona(clave).nombre;

/** Personas del equipo con un permiso (sin la autoridad). */
export function conPermiso(permiso: Permiso): ClavePersona[] {
  return EQUIPO.filter((p) => PERMISOS_POR_ROL[p.rol].includes(permiso)).map((p) => p.clave);
}

/** «Daniel Cárdenas», «Andrea Gómez y Daniel Cárdenas». */
export function listaNombres(claves: ClavePersona[]): string {
  const n = claves.map(nombre);
  if (n.length <= 1) return n[0] ?? "nadie del equipo";
  return `${n.slice(0, -1).join(", ")} y ${n.at(-1) ?? ""}`;
}

// ───────────────────────────── Colas ─────────────────────────────

export const RANGO_RIESGO: Record<Riesgo, number> = { alto: 0, medio: 1, bajo: 2 };

export function paginar<T>(lista: T[], filtro: FiltroCola, porPaginaBase: number): Pagina<T> {
  const porPagina = Math.max(1, filtro.porPagina ?? porPaginaBase);
  const total = lista.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(Math.max(1, filtro.pagina ?? 1), paginas);
  return { elementos: lista.slice((pagina - 1) * porPagina, pagina * porPagina), total, pagina, porPagina };
}

/** Búsqueda sin tildes ni mayúsculas sobre varios textos. */
export function coincide(busqueda: string | undefined, ...textos: (string | undefined)[]): boolean {
  if (!busqueda?.trim()) return true;
  const limpiar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = limpiar(busqueda.trim());
  return textos.some((t) => t !== undefined && limpiar(t).includes(q));
}

export function porcentajeDe(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 1000) / 10 : 0;
}
