/**
 * Utilidades de fecha del Calendario. Trabajan con textos ISO «AAAA-MM-DD» y en UTC,
 * para que la zona horaria del teléfono nunca corra un día.
 */

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

/** Lunes primero, como se usa en Colombia. */
export const DIAS_CORTOS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"] as const;
export const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;

const dos = (n: number): string => String(n).padStart(2, "0");

export interface PartesFecha {
  anio: number;
  /** 1 a 12 */
  mes: number;
  dia: number;
}

export const leerIso = (iso: string): PartesFecha | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasDelMes(anio, mes)) return null;
  return { anio, mes, dia };
};

export const aIso = ({ anio, mes, dia }: PartesFecha): string => `${anio}-${dos(mes)}-${dos(dia)}`;

/** «15/01/2027» */
export const aTextoFecha = (iso: string): string => {
  const p = leerIso(iso);
  return p ? `${dos(p.dia)}/${dos(p.mes)}/${p.anio}` : iso;
};

/** «viernes 15 de enero de 2027» (para lectores de pantalla). */
export const aTextoLargo = (iso: string): string => {
  const p = leerIso(iso);
  if (!p) return iso;
  return `${DIAS_LARGOS[diaSemana(p)]} ${p.dia} de ${MESES[p.mes - 1]} de ${p.anio}`;
};

export const diasDelMes = (anio: number, mes: number): number => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

/** 0 = lunes … 6 = domingo. */
export const diaSemana = ({ anio, mes, dia }: PartesFecha): number => (new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() + 6) % 7;

/** Mueve un mes: devuelve { anio, mes } del mes vecino. */
export const moverMes = (anio: number, mes: number, delta: number): { anio: number; mes: number } => {
  const total = anio * 12 + (mes - 1) + delta;
  return { anio: Math.floor(total / 12), mes: (total % 12) + 1 };
};

/** Compara textos ISO (el orden de texto coincide con el de fecha). */
export const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Primer día del mes como ISO. */
export const inicioMes = (anio: number, mes: number): string => aIso({ anio, mes, dia: 1 });
export const finMes = (anio: number, mes: number): string => aIso({ anio, mes, dia: diasDelMes(anio, mes) });

/** «Enero» */
export const nombreMes = (mes: number): string => {
  const n = MESES[mes - 1] ?? "";
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** Fecha de hoy en ISO, en la hora local del teléfono. */
export const hoyIso = (): string => {
  const d = new Date();
  return aIso({ anio: d.getFullYear(), mes: d.getMonth() + 1, dia: d.getDate() });
};
