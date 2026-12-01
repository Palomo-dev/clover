/**
 * Fechas de calendario sin zona horaria: «AAAA-MM-DD» ⇄ Date en UTC.
 * Así el día elegido nunca se corre por la zona horaria del navegador.
 */

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

/** Lunes primero, como en Colombia. */
export const DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;
export const DIAS_CORTOS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"] as const;

export interface DiaCalendario {
  anio: number;
  /** 0 = enero. */
  mes: number;
  dia: number;
}

const dos = (n: number) => String(n).padStart(2, "0");

export function leerFecha(texto: string | undefined): DiaCalendario | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto ?? "");
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth(), dia: d.getUTCDate() };
}

export const escribirFecha = ({ anio, mes, dia }: DiaCalendario): string => `${anio}-${dos(mes + 1)}-${dos(dia)}`;

/** «15/01/2027», el formato visible de las fechas en Clover. */
export const fechaVisible = ({ anio, mes, dia }: DiaCalendario): string => `${dos(dia)}/${dos(mes + 1)}/${anio}`;

const aUtc = (d: DiaCalendario) => Date.UTC(d.anio, d.mes, d.dia);
const deUtc = (ms: number): DiaCalendario => {
  const f = new Date(ms);
  return { anio: f.getUTCFullYear(), mes: f.getUTCMonth(), dia: f.getUTCDate() };
};

export const sumarDias = (d: DiaCalendario, n: number): DiaCalendario => deUtc(aUtc(d) + n * 86_400_000);

/** Mueve meses conservando el día cuando existe (31 de enero + 1 mes = 28 o 29 de febrero). */
export function sumarMeses(d: DiaCalendario, n: number): DiaCalendario {
  const total = d.anio * 12 + d.mes + n;
  const anio = Math.floor(total / 12);
  const mes = total - anio * 12;
  return { anio, mes, dia: Math.min(d.dia, diasDelMes(anio, mes)) };
}

export const diasDelMes = (anio: number, mes: number): number => new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();

/** 0 = lunes … 6 = domingo. */
export const diaSemana = (d: DiaCalendario): number => (new Date(aUtc(d)).getUTCDay() + 6) % 7;

export const comparar = (a: DiaCalendario, b: DiaCalendario): number => aUtc(a) - aUtc(b);
export const igual = (a: DiaCalendario | null, b: DiaCalendario | null): boolean =>
  Boolean(a && b && a.anio === b.anio && a.mes === b.mes && a.dia === b.dia);

/** «viernes 15 de enero de 2027», la etiqueta del día en palabras. */
export const fechaEnPalabras = (d: DiaCalendario): string =>
  `${DIAS_SEMANA[diaSemana(d)]} ${d.dia} de ${MESES[d.mes]} de ${d.anio}`;

export function hoy(): DiaCalendario {
  const f = new Date();
  return { anio: f.getFullYear(), mes: f.getMonth(), dia: f.getDate() };
}
