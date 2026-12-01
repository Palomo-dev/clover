/**
 * Formatos de Clover: `$ 80.000`, `04/12/2026`, `10:42`. Todo número, monto,
 * fecha, hora, id y código se muestra en Geist Mono y sin abreviar.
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

/** 80000 → "$ 80.000"; -12000 → "−$ 12.000". */
export function pesos(valor: number): string {
  const n = Math.round(Math.abs(valor)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${valor < 0 ? "−" : ""}$ ${n}`;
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

export function fechaHora(iso: string): string {
  if (!valida(iso)) return "—";
  return `${fecha(iso)} ${hora(iso)}`;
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

export const NOMBRE_LOTERIA: Record<Loteria, string> = {
  medellin: "Lotería de Medellín",
  manizales: "Lotería de Manizales",
  bogota: "Lotería de Bogotá",
  boyaca: "Lotería de Boyacá",
};

export const NOMBRE_MODO: Record<ModoOperador, string> = {
  simulado: "Simulado",
  aliado: "Aliado",
  propio: "Propio",
};
