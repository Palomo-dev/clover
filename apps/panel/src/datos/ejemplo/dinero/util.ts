/**
 * Ayudas del repositorio de ejemplo del grupo «dinero»: resultados, permisos,
 * motivos, páginas, fechas hábiles, bitácora con datos extra y archivos (CSV y PDF).
 */
import type {
  Actor, ClavePersona, EventoHistorial, Fecha, FechaHora, IdRifa, IdUsuario, Motivo, Pagina, Permiso, Resultado, Sesion,
} from "../../tipos/comun";
import type { RegistroBitacora } from "../../repositorio";
import type {
  ArchivoExportado, Bloqueo, ListaMotivosDinero, OrigenBitacora, ResultadoVisible, RifaBreve, TipoAccionBitacora, UsuarioBreve,
} from "../../tipos/dinero";
import { cifrasDe } from "../../../reglas/tamano";
import { sumarDiasHabiles as sumarHabilesComun } from "../../../reglas/dias-habiles";
import { FESTIVOS_EJEMPLO } from "../parametros";
import type { CargosDerechos, CodigoEventoUsuario, EstadoNumero } from "../../tipos/dinero";
import type { Parametro, Parametros, Rifa } from "../../tipos/comun";
import { MOTIVOS_DINERO, OTRO_MOTIVO } from "../../tipos/dinero";
import { TEXTO_ERROR_MOTIVO, validarMotivo } from "../../../reglas/motivo";
import { huellaDeEjemplo, type Contexto } from "../contexto";

// ───────────────────────────── Resultados ─────────────────────────────

export type Falla = Extract<Resultado, { ok: false }>;

export function exito<T>(valor: T, mensaje = ""): Resultado<T> {
  return { ok: true, valor, mensaje };
}

export function falla(error: Falla["error"], mensaje: string): Falla {
  return { ok: false, error, mensaje };
}

export const NO_ENCONTRADO = (que: string): Falla => falla("no_encontrado", `No encontramos ${que}.`);

/** Permiso de lectura con cualquiera de varios permisos (A10 lo leen el equipo y la autoridad). */
export function exigirAlguno(
  ctx: Contexto, token: string, permisos: Permiso[], escribe = false,
): { ok: true; sesion: Sesion } | Falla {
  let ultimo: Falla | null = null;
  for (const p of permisos) {
    const r = ctx.exigir(token, p, escribe);
    if (r.ok) return r;
    if (r.error === "solo_lectura") return r;
    ultimo = r;
  }
  return ultimo ?? falla("sin_permiso", "Tu rol no tiene permiso para esto.");
}

// ───────────────────────────── Motivos ─────────────────────────────

/**
 * Motivo de una decisión negativa o de un cambio de configuración: opción de la
 * lista + texto libre obligatorio (reglas/motivo.ts).
 */
export function exigirMotivo(motivo: Motivo | undefined, lista: ListaMotivosDinero): Falla | null {
  const e = validarMotivo(motivo, MOTIVOS_DINERO[lista]);
  return e ? falla("motivo_requerido", TEXTO_ERROR_MOTIVO[e]) : null;
}

/**
 * Motivo de una aprobación (desembolso de más de $ 20.000.000): opción de la lista
 * obligatoria; el texto es un comentario opcional, salvo con «Otro motivo» (g2 §7).
 */
export function exigirMotivoAprobacion(motivo: Motivo | undefined, lista: ListaMotivosDinero): Falla | null {
  if (!motivo?.codigo || !MOTIVOS_DINERO[lista].some((o) => o.codigo === motivo.codigo)) {
    return falla("motivo_requerido", TEXTO_ERROR_MOTIVO.sin_opcion);
  }
  return motivo.codigo === OTRO_MOTIVO ? exigirMotivo(motivo, lista) : null;
}

// ───────────────────────────── Páginas ─────────────────────────────

/** Las colas del diseño muestran 8 filas por página («1 a 8 de 10»). */
export const POR_PAGINA = 8;

export function paginar<T>(lista: T[], pagina = 1, porPagina = POR_PAGINA): Pagina<T> {
  const p = Math.max(1, Math.floor(pagina));
  return { elementos: lista.slice((p - 1) * porPagina, p * porPagina), total: lista.length, pagina: p, porPagina };
}

export function coincide(texto: string, busqueda?: string): boolean {
  if (!busqueda?.trim()) return true;
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return n(texto).includes(n(busqueda.trim()));
}

// ───────────────────────────── Fechas (hora de Bogotá) ─────────────────────────────

const MS_DIA = 86_400_000;

/** "2026-12-04T10:42:00-05:00" → "2026-12-04" (fecha en Bogotá). */
export function fechaDe(iso: FechaHora): Fecha {
  return new Date(new Date(iso).getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

function desdeFecha(f: Fecha): Date {
  return new Date(`${f}T12:00:00Z`);
}

export function sumarDias(f: Fecha, dias: number): Fecha {
  return new Date(desdeFecha(f).getTime() + dias * MS_DIA).toISOString().slice(0, 10);
}

/**
 * N días hábiles desde una fecha, con los festivos de `repo.festivos()` (los de ejemplo
 * son `FESTIVOS_EJEMPLO`) y la regla común de `reglas/dias-habiles.ts`.
 */
export function sumarDiasHabiles(f: Fecha, dias: number): Fecha {
  return sumarHabilesComun(f, dias, FESTIVOS_EJEMPLO);
}

/** Suma meses conservando el día («2026-11-29» + 12 → «2027-11-29»). */
export function sumarMeses(f: Fecha, meses: number): Fecha {
  const [a = 2026, m = 1, d = 1] = f.split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const anio = Math.floor(total / 12), mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

// ───────────────────────────── Parámetros (Coljuegos) ─────────────────────────────

/** Valor numérico de un parámetro vigente; `undefined` si no existe (nunca se inventa). */
export function numeroParametro(p: Parametros, clave: string): number | undefined {
  const v = p[clave]?.valor;
  return typeof v === "number" ? v : undefined;
}

export function parametro(p: Parametros, clave: string): Parametro | undefined {
  return p[clave];
}

/**
 * A-21: gastos de administración y timbre sobre los derechos, con los porcentajes de los
 * parámetros (en puntos básicos). El timbre aplica si los derechos superan
 * `timbre_umbral_uvt` × `uvt_valor`; sin `uvt_valor` queda «pendiente_uvt».
 */
export function cargosDerechos(p: Parametros, derechos: number): CargosDerechos {
  const gastosPb = numeroParametro(p, "gastos_administracion_pb") ?? 0;
  const timbrePb = numeroParametro(p, "timbre_pb") ?? 0;
  const umbralUvt = numeroParametro(p, "timbre_umbral_uvt") ?? 0;
  const uvt = numeroParametro(p, "uvt_valor");
  const gastos = Math.round((derechos * gastosPb) / 10_000);
  const c: CargosDerechos = {
    gastosAdministracion: { pb: gastosPb, valor: gastos },
    timbre: { pb: timbrePb, umbralUvt, estado: "pendiente_uvt" },
    total: derechos + gastos,
  };
  const tg = p.gastos_administracion_pb?.texto;
  if (tg) c.gastosAdministracion.texto = tg;
  const tt = p.timbre_pb?.texto;
  if (tt) c.timbre.texto = tt;
  if (uvt !== undefined) {
    const umbral = umbralUvt * uvt;
    c.timbre.uvt = uvt;
    c.timbre.umbral = umbral;
    if (derechos > umbral) {
      const valor = Math.round((derechos * timbrePb) / 10_000);
      c.timbre.estado = "aplica";
      c.timbre.valor = valor;
      c.total += valor;
    } else c.timbre.estado = "no_aplica";
  }
  return c;
}

/** A-10: cuántos números de la rifa hay en cada estado de la norma. */
export function numerosDe(r: Rifa, reservados = 0): Record<EstadoNumero, number> {
  const n: Record<EstadoNumero, number> = { autorizado: 0, disponible: 0, reservado: 0, vendido: 0, no_vendido: 0, ganador: 0 };
  switch (r.estado) {
    case "autorizada":
      n.autorizado = r.boletos;
      break;
    case "en_venta":
      n.vendido = r.vendidos;
      n.reservado = reservados;
      n.disponible = Math.max(0, r.boletos - r.vendidos - reservados);
      break;
    case "ventas_cerradas":
    case "sorteo_por_confirmar":
    case "suspendida":
      n.vendido = r.vendidos;
      n.no_vendido = r.boletos - r.vendidos;
      break;
    case "sorteada":
    case "premio_entregado":
    case "liquidada": {
      const gano = r.resultado?.ganadorId ? 1 : 0;
      n.ganador = gano;
      n.vendido = r.vendidos - gano;
      n.no_vendido = r.boletos - r.vendidos;
      break;
    }
    default:
      break;
  }
  return n;
}

/** A-25: código de evento por usuario de una acción de la bitácora (o nada si no aplica). */
export function eventoDeAccion(accion: string): CodigoEventoUsuario | undefined {
  const a = accion.toLowerCase();
  if (a.startsWith("ingres")) return "ingreso";
  if (a.startsWith("salió") || a.includes("cerró la sesión")) return "cierre";
  if (a.includes("bloque") && a.includes("cuenta")) return "bloqueo";
  if (a.includes("ingreso bloqueado")) return "bloqueo";
  if (a.includes("actualizó sus datos") || a.includes("cambió sus datos")) return "cambio_datos";
  if (a.includes("reserv") || a.includes("venció una reserva")) return "reserva";
  if (a.includes("anul") || a.includes("contracargo")) return "anulacion";
  if (a.includes("compró") || a.includes("pagó dos veces") || a.includes("pago sin boleto") || a.includes("pago rechazado")) return "compra";
  if (a.includes("ganador") || a.includes("ganadora") || a.includes("premio") || a.includes("entrega")) return "premio";
  return undefined;
}

export function sumarHoras(iso: FechaHora, horas: number): FechaHora {
  const d = new Date(new Date(iso).getTime() + horas * 3600_000 - 5 * 3600_000);
  return d.toISOString().slice(0, 19) + "-05:00";
}

/** Meses entre dos fechas (para el límite de 12 meses por exportación). */
export function mesesEntre(desde: Fecha, hasta: Fecha): number {
  const a = desdeFecha(desde), b = desdeFecha(hasta);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) + (b.getUTCDate() > a.getUTCDate() ? 1 : 0);
}

export const inicioDia = (f: Fecha): FechaHora => `${f}T00:00:00-05:00`;
export const finDia = (f: Fecha): FechaHora => `${f}T23:59:59-05:00`;
export const ms = (iso: string): number => new Date(iso).getTime();

// ───────────────────────────── Rifas y usuarios ─────────────────────────────

export function rifaBreve(ctx: Contexto, id: IdRifa): RifaBreve {
  const r = ctx.rifas.get(id);
  if (!r) throw new Error(`Rifa desconocida en los datos de dinero: ${id}`);
  return { id: r.id, nombre: r.nombre, rifadorId: r.rifadorId, rifador: r.rifador, loteria: r.loteria, sorteo: r.sorteo, boletos: r.boletos };
}

export function usuarioBreve(ctx: Contexto, id: IdUsuario): UsuarioBreve {
  const u = ctx.usuarios.get(id);
  if (!u) throw new Error(`Usuario desconocido en los datos de dinero: ${id}`);
  return u.nombre ? { id: u.id, alias: u.alias, nombre: u.nombre } : { id: u.id, alias: u.alias };
}

/** Resultado confirmado de una rifa (lo escribe A6 en `Rifa.resultado`), como lo muestran A8 y A12. */
export function resultadoDe(ctx: Contexto, id: IdRifa, fuentes: 1 | 2 = 2): (ResultadoVisible & { boleto: number; ganadorId?: IdUsuario }) | undefined {
  const r = ctx.rifas.get(id);
  const x = r?.resultado;
  if (!r || !x) return undefined;
  const v: ResultadoVisible & { boleto: number; ganadorId?: IdUsuario } = {
    premioMayor: x.premioMayor.numero, serie: x.premioMayor.serie, cifras: cifrasDe(r.boletos), numero: x.numero,
    confirmado: x.confirmado, confirmadoPor: x.confirmadoPor, fuentes, boleto: Number(x.numero),
  };
  if (x.ganadorId) v.ganadorId = x.ganadorId;
  return v;
}

// ───────────────────────────── Bitácora con datos extra ─────────────────────────────

/**
 * Lo que A10 necesita además de la bitácora común: tipo de acción, a qué historiales
 * pertenece el registro y el texto corto de esos historiales. Los campos que la
 * bitácora común ya tiene (área, motivo, objeto, antes, después, sesión, IP) se
 * escriben en el registro: `separarExtra` los pasa ahí.
 */
export interface ExtraBitacora {
  /** Solo al escribir: una regla automática se guarda como actor `{ tipo: "regla" }`. */
  origen?: OrigenBitacora;
  area?: string;
  tipo?: TipoAccionBitacora;
  motivo?: string;
  /** Texto del objeto: «MV-004812 · Desembolso a Electro Antioquia S.A.S.». El id va al registro. */
  objeto?: string;
  antes?: string;
  despues?: string;
  sesion?: string;
  ip?: string;
  /** Ids a cuyo historial pertenece: «MV-004812», «entrega:RF-00143», «CS-0418». */
  objetos?: string[];
  /** Texto corto del historial, por objeto («*» para todos). */
  historial?: Record<string, string>;
}

/** Lo que se guarda aparte (en el mapa del grupo) y no en el registro común. */
export type ExtraPropio = Pick<ExtraBitacora, "tipo" | "objetos" | "historial" | "objeto">;

type CamposComunes = Pick<RegistroBitacora, "area" | "motivo" | "antes" | "despues" | "sesion" | "ip" | "objeto">;

const ID_OBJETO = /\b(MV-\d{6}|CS-\d{4}|CF-\d{4}|RF-\d{5}|BT-\d{7})\b/;

/** Reparte un extra entre los campos del registro común y lo propio del grupo. */
export function separarExtra(actor: Actor, extra: ExtraBitacora = {}): { actor: Actor; campos: CamposComunes; propio: ExtraPropio } {
  const campos: CamposComunes = {};
  if (extra.area) campos.area = extra.area;
  if (extra.motivo) campos.motivo = extra.motivo;
  if (extra.antes) campos.antes = extra.antes;
  if (extra.despues) campos.despues = extra.despues;
  if (extra.sesion) campos.sesion = extra.sesion;
  if (extra.ip) campos.ip = extra.ip;
  const id = ID_OBJETO.exec(extra.objeto ?? "")?.[1] ?? (extra.objetos ?? []).map((o) => ID_OBJETO.exec(o)?.[1]).find(Boolean);
  if (id) campos.objeto = id;
  const propio: ExtraPropio = {};
  if (extra.tipo) propio.tipo = extra.tipo;
  if (extra.objetos) propio.objetos = extra.objetos;
  if (extra.historial) propio.historial = extra.historial;
  if (extra.objeto) propio.objeto = extra.objeto;
  const regla = extra.origen === "regla" && actor.tipo === "sistema";
  return { actor: regla ? { tipo: "regla", nombre: extra.area ?? "Regla automática" } : actor, campos, propio };
}

export const claveSemilla = (cuando: FechaHora, accion: string, detalle?: string): string => `${cuando}|${accion}|${detalle ?? ""}`;

export function extraDe(extras: Map<string, ExtraPropio>, r: RegistroBitacora): ExtraPropio {
  return extras.get(r.id) ?? extras.get(claveSemilla(r.cuando, r.accion, r.detalle)) ?? {};
}

export interface NuevoRegistro {
  actor: Actor;
  accion: string;
  pantalla: string;
  detalle?: string;
  rifa?: IdRifa;
  usuario?: IdUsuario;
  extra?: ExtraBitacora;
}

/** Deja un registro en la bitácora común (con área, motivo, antes y después) y guarda lo propio del grupo. */
export function registrar(ctx: Contexto, extras: Map<string, ExtraPropio>, n: NuevoRegistro): RegistroBitacora {
  const { actor, campos, propio } = separarExtra(n.actor, n.extra);
  const base: Omit<RegistroBitacora, "id" | "cuando" | "huella"> = { actor, accion: n.accion, pantalla: n.pantalla, ...campos };
  if (n.detalle !== undefined) base.detalle = n.detalle;
  if (n.rifa) base.rifa = n.rifa;
  if (n.usuario) base.usuario = n.usuario;
  const r = ctx.registrar(base);
  extras.set(r.id, propio);
  return r;
}

export const persona = (clave: ClavePersona): Actor => ({ tipo: "persona", clave });

/** Últimas acciones de un objeto, más recientes primero (bloque «Historial» de cada detalle). */
export function historialDe(ctx: Contexto, extras: Map<string, ExtraPropio>, objetos: string[], maximo = 4): EventoHistorial[] {
  const salida: EventoHistorial[] = [];
  for (let i = ctx.bitacora.length - 1; i >= 0 && salida.length < maximo; i--) {
    const r = ctx.bitacora[i];
    if (!r) continue;
    const e = extraDe(extras, r);
    const objeto = objetos.find((o) => e.objetos?.includes(o));
    if (!objeto) continue;
    const ev: EventoHistorial = { cuando: r.cuando, actor: r.actor, accion: e.historial?.[objeto] ?? e.historial?.["*"] ?? r.accion };
    salida.push(ev);
  }
  return salida.sort((a, b) => ms(b.cuando) - ms(a.cuando));
}

// ───────────────────────────── Acciones permitidas ─────────────────────────────

export function bloqueoPorSesion(sesion: Sesion, permiso: Permiso): Bloqueo | null {
  if (sesion.persona.rol === "fiscalizacion") return { razon: "solo_lectura" };
  if (!sesion.permisos.includes(permiso)) return { razon: "sin_permiso" };
  return null;
}

// ───────────────────────────── Archivos ─────────────────────────────

/** CSV con punto y coma (Excel en español lo abre bien con coma decimal) y comillas cuando hace falta. */
export function csv(filas: (string | number | undefined)[][]): string {
  const celda = (v: string | number | undefined) => {
    const s = v === undefined ? "" : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + filas.map((f) => f.map(celda).join(";")).join("\r\n") + "\r\n";
}

const WIN_ANSI: Record<string, number> = { "—": 0x97, "–": 0x96, "’": 0x92, "‘": 0x91, "“": 0x93, "”": 0x94, "•": 0x95, "€": 0x80, "…": 0x85 };

function textoPdf(s: string): string {
  let salida = "";
  for (const c of s.replace(/−/g, "-")) {
    const code = c.codePointAt(0) ?? 63;
    if (c === "(" || c === ")" || c === "\\") salida += "\\" + c;
    else if (code >= 0x20 && code < 0x7f) salida += c;
    else {
      const ansi = WIN_ANSI[c] ?? (code >= 0xa0 && code <= 0xff ? code : 63);
      salida += "\\" + ansi.toString(8).padStart(3, "0");
    }
  }
  return salida;
}

/**
 * PDF mínimo de texto (Helvetica, A4 horizontal, 46 líneas por página), escrito
 * solo con caracteres ASCII para que el texto y los bytes coincidan.
 */
export function pdf(lineas: string[]): string {
  const porPagina = 46;
  const paginas: string[][] = [];
  for (let i = 0; i < Math.max(1, lineas.length); i += porPagina) paginas.push(lineas.slice(i, i + porPagina));
  const objetos: string[] = [];
  const nPaginas = paginas.length;
  // 1 catálogo, 2 páginas, 3 fuente, luego por página: página y contenido.
  objetos.push("<< /Type /Catalog /Pages 2 0 R >>");
  const kids = paginas.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  objetos.push(`<< /Type /Pages /Kids [${kids}] /Count ${nPaginas} >>`);
  objetos.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  paginas.forEach((pag, i) => {
    const cuerpo = ["BT", "/F1 9 Tf", "12 TL", "36 560 Td", ...pag.map((l) => `(${textoPdf(l)}) Tj T*`), "ET"].join("\n");
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objetos.push(`<< /Length ${cuerpo.length} >>\nstream\n${cuerpo}\nendstream`);
  });
  let salida = "%PDF-1.4\n";
  const posiciones: number[] = [];
  objetos.forEach((o, i) => {
    posiciones.push(salida.length);
    salida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (const p of posiciones) salida += `${String(p).padStart(10, "0")} 00000 n \n`;
  salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return salida;
}

export function archivo(
  nombre: string, formato: "csv" | "pdf", contenido: string, registros: number, generado: FechaHora, pidio: ClavePersona,
): ArchivoExportado {
  return {
    nombre,
    tipoContenido: formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf",
    contenido,
    registros,
    generado,
    pidio,
    huella: huellaDeEjemplo(nombre + generado + contenido),
  };
}
