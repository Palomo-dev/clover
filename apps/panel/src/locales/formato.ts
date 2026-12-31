/**
 * Formatos de Clover: `$ 80.000`, `04/12/2026`, `10:42`. Todo número, monto,
 * fecha, hora, id y código se muestra sin abreviar y con cifras de igual ancho.
 * Las fechas se leen como hora de Bogotá (UTC−5, sin horario de verano).
 */
import type { Loteria, ModoOperador } from "../datos/tipos/comun";

const BOGOTA_MS = -5 * 60 * 60 * 1000;

function partes(iso: string) {
  const d = new Date(new Date(iso).getTime() + BOGOTA_MS);
  const dos = (n: number) => String(n).padStart(2, "0");
  return {
    dia: dos(d.getUTCDate()), mes: dos(d.getUTCMonth() + 1), anio: String(d.getUTCFullYear()),
    hora: dos(d.getUTCHours()), minuto: dos(d.getUTCMinutes()), semana: d.getUTCDay(),
  };
}

/** 80000 → "$ 80.000"; -12000 → "−$ 12.000". Con la moneda de otro país dice cuál es: "MXN 1.500". */
export function pesos(valor: number, moneda?: string): string {
  const n = Math.round(Math.abs(valor)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${valor < 0 ? "−" : ""}${moneda && moneda !== "COP" ? moneda : "$"} ${n}`;
}

/** 1000 → "1.000". */
export function numero(valor: number): string {
  return Math.round(valor).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 2.9 → "2,9 %"; 64 → "64 %". */
export function porcentaje(valor: number, decimales = 0): string {
  const texto = decimales > 0 ? valor.toFixed(decimales) : String(Math.round(valor * 10) / 10);
  return `${texto.replace(".", ",")} %`;
}

/** Fecha que no se puede leer (vacía o mal escrita): se muestra «—», nunca «NaN». */
function valida(iso: string): boolean {
  return Boolean(iso) && !Number.isNaN(new Date(iso).getTime());
}

export function fecha(iso: string): string {
  if (!valida(iso)) return "—";
  const p = partes(iso);
  return `${p.dia}/${p.mes}/${p.anio}`;
}

export function hora(iso: string): string {
  if (!valida(iso)) return "—";
  const p = partes(iso);
  return `${p.hora}:${p.minuto}`;
}

/** «6:30 p. m.»: como se dice en voz alta. La usa En vivo. */
export function hora12(iso: string): string {
  if (!valida(iso)) return "—";
  const p = partes(iso);
  const h = Number(p.hora);
  return `${h % 12 || 12}:${p.minuto}\u00a0${h < 12 ? "a" : "p"}.\u00a0m.`;
}

export function fechaHora(iso: string): string {
  if (!valida(iso)) return "—";
  return `${fecha(iso)} ${hora(iso)}`;
}

/** «04/12 09:15»: en colas e historiales, donde el año sobra. */
export function fechaCorta(iso: string): string {
  if (!valida(iso)) return "—";
  const p = partes(iso);
  return `${p.dia}/${p.mes} ${p.hora}:${p.minuto}`;
}

/** «hoy 14:12», «ayer 10:55» o «05/12 07:15»: cuándo, visto desde `ahora`. */
export function cuando(iso: string, ahora: string): string {
  if (!valida(iso)) return "—";
  const f = fecha(iso);
  if (f === fecha(ahora)) return `hoy ${hora(iso)}`;
  if (f === fecha(new Date(new Date(ahora).getTime() - 24 * 60 * 60 * 1000).toISOString())) return `ayer ${hora(iso)}`;
  return fechaCorta(iso);
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export function diaSemana(iso: string): string {
  if (!valida(iso)) return "";
  return DIAS[partes(iso).semana] ?? "";
}

/**
 * Número de boleto con todas sus cifras y ceros a la izquierda, nunca menos de
 * cuatro: boleto(427) → "0427"; boleto(7431, 100_000) → "07431".
 */
export function boleto(n: number | string, totalBoletos = 10_000): string {
  const cifras = Math.max(4, String(Math.max(1, totalBoletos - 1)).length);
  return String(n).padStart(cifras, "0");
}

const LOTERIAS: Record<string, string> = {
  medellin: "Lotería de Medellín",
  manizales: "Lotería de Manizales",
  bogota: "Lotería de Bogotá",
  boyaca: "Lotería de Boyacá",
  tolima: "Lotería del Tolima",
  huila: "Lotería del Huila",
};

/** El servidor puede traer otras loterías, y las rifas con número al azar no tienen ninguna. */
export const NOMBRE_LOTERIA = new Proxy(LOTERIAS, {
  get: (t, k) => (typeof k !== "string" ? undefined : (t[k] ?? (k === "" || k === "undefined" || /aleatorio|azar/i.test(k) ? "Número al azar" : `Lotería de ${k.charAt(0).toUpperCase()}${k.slice(1)}`))),
}) as Record<Loteria, string>;

export const NOMBRE_MODO: Record<ModoOperador, string> = {
  simulado: "Simulado",
  aliado: "Aliado",
  propio: "Propio",
};
