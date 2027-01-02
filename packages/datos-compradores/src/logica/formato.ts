/**
 * Formato de pesos, fechas y números para Colombia, sin depender de Intl
 * (el resultado es idéntico en Node, navegadores y Hermes de React Native).
 */
import type { NivelRifa, Rifa } from '../tipos';
import type { FechaISO, Pesos } from '../tipos';

/** Pone punto de miles: 32000000 → «32.000.000». */
export function miles(n: number): string {
  const signo = n < 0 ? '-' : '';
  const entero = Math.round(Math.abs(n)).toString();
  return signo + entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * «$ 80.000». Siempre completo, nunca abreviado. Con la moneda de otro país dice cuál es: «MXN 1.500». El signo «$»
 * solo quiere decir pesos colombianos. Los montos van en unidades enteras, sin centavos, en todas las monedas.
 */
export function pesos(valor: Pesos, moneda?: string): string {
  return moneda && moneda !== 'COP' ? `${moneda} ${miles(valor)}` : `$ ${miles(valor)}`;
}

/** Cifras de un entero: 0 → 1, 999 → 3, 99999 → 5. */
export function cifrasEntero(n: number): number {
  return Math.trunc(Math.abs(n)).toString().length;
}

/**
 * Cifras con que se escriben los números de una rifa: las de (cantidad − 1), nunca menos de 4.
 * 100 → 4, 1.000 → 4, 10.000 → 4, 100.000 → 5.
 */
export function cifrasDe(cantidad: number): number {
  return Math.max(4, cifrasEntero(Math.max(0, cantidad - 1)));
}

/**
 * Número de boleto con ceros a la izquierda: (427) → «0427»; (427, 5) → «00427».
 * Nunca recorta: si el número tiene más cifras que `cifras`, se escribe completo.
 */
export function numeroBoleto(n: number | string, cifras = 4): string {
  const limpio = typeof n === 'number' ? Math.trunc(Math.abs(n)).toString() : n.replace(/\D/g, '');
  return limpio.replace(/^0+(?=\d)/, '').padStart(cifras, '0');
}

/** Rango legible de una rifa: 1000 → «0000 a 0999»; 100000 → «00000 a 99999». */
export function rangoBoletos(cantidad: number, cifras = cifrasDe(cantidad)): string {
  return `${numeroBoleto(0, cifras)} a ${numeroBoleto(cantidad - 1, cifras)}`;
}

interface PartesFecha {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  segundo: number;
}

/**
 * Lee la fecha y hora «de pared» de un texto ISO en hora de Colombia (UTC-5, sin horario de verano).
 * Si el texto trae otra zona, se convierte a Colombia.
 */
export function partesColombia(fecha: FechaISO | Date): PartesFecha {
  // Una fecha sin hora («2027-02-02», como llegan las citas) es ese día en Colombia, no la medianoche en Greenwich.
  const ms = typeof fecha === 'string' ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? `${fecha}T00:00:00-05:00` : fecha) : fecha.getTime();
  if (Number.isNaN(ms)) throw new Error(`Fecha no válida: ${String(fecha)}`);
  const d = new Date(ms - 5 * 60 * 60 * 1000);
  return {
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
    segundo: d.getUTCSeconds(),
  };
}

const dos = (n: number) => n.toString().padStart(2, '0');

/** «15/01/2027» */
export function fecha(valor: FechaISO | Date): string {
  // Hay pasos sin fecha todavía (el resultado de una rifa en venta): se dejan en blanco en vez de tumbar la pantalla.
  if (valor === '') return '';
  const p = partesColombia(valor);
  return `${dos(p.dia)}/${dos(p.mes)}/${p.anio}`;
}

/** «23:00» */
export function hora(valor: FechaISO | Date): string {
  if (valor === '') return '';
  const p = partesColombia(valor);
  return `${dos(p.hora)}:${dos(p.minuto)}`;
}

/** «15/01/2027 · 23:00» */
export function fechaHora(valor: FechaISO | Date): string {
  if (valor === '') return '';
  return `${fecha(valor)} · ${hora(valor)}`;
}

/** «03/2025» */
export function mesAnio(valor: FechaISO | Date): string {
  if (valor === '') return '';
  const p = partesColombia(valor);
  return `${dos(p.mes)}/${p.anio}`;
}

/**
 * Fecha corta de una bandeja: hora si es del mismo día que `hoy`, fecha completa si no.
 * «10:45» o «28/11/2026».
 */
export function fechaBandeja(valor: FechaISO, hoy: FechaISO | Date): string {
  // Una conversación sin mensajes puede llegar sin fecha.
  if (!valor) return '';
  return fecha(valor) === fecha(hoy) ? hora(valor) : fecha(valor);
}

/** Porcentaje entero, redondeado hacia abajo para no exagerar lo vendido: 640/1000 → 64. */
export function porcentaje(parte: number, total: number): number {
  if (total <= 0) return 0;
  return Math.floor((parte * 100) / total);
}

/** «64 %». Con ventas que no llegan al 1 %, «Menos del 1 %»: nunca «0 %» si ya se vendió algo. */
export function textoPorcentaje(parte: number, total: number): string {
  const p = porcentaje(parte, total);
  return p === 0 && parte > 0 && total > 0 ? 'Menos del 1 %' : `${p} %`;
}

/** Ancho de la barra, en porcentaje: lo vendido, pero desde la primera venta se alcanza a ver. */
export function anchoAvance(parte: number, total: number): number {
  return parte > 0 && total > 0 ? Math.max(2, porcentaje(parte, total)) : 0;
}

/** «640 de 1.000 vendidos · 64 %» */
export function textoVendidos(vendidos: number, total: number): string {
  return `${miles(vendidos)} de ${miles(total)} vendidos · ${textoPorcentaje(vendidos, total)}`;
}

const LOTERIAS_CON_DEL = /^(Valle|Cauca|Huila|Tolima|Quindío|Meta)\b/;

/** «Lotería de Medellín», «Lotería del Valle». */
export function nombreLoteria(loteria: string): string {
  // Las rifas con número al azar no llevan lotería.
  if (!loteria.trim()) return 'Número aleatorio';
  if (LOTERIAS_CON_DEL.test(loteria)) return `Lotería del ${loteria}`;
  return loteria === 'Cruz Roja' ? 'Lotería de la Cruz Roja' : `Lotería de ${loteria}`;
}

/** Plural sencillo: (1, 'boleto') → «1 boleto»; (3, 'boleto') → «3 boletos». */
export function cantidad(n: number, singular: string, plural = `${singular}s`): string {
  return `${miles(n)} ${n === 1 ? singular : plural}`;
}

/**
 * Cuenta regresiva para mostrar: «Faltan 45 días», «Falta 1 día», «Faltan 3 horas»,
 * «Falta menos de una hora». Usa las mismas unidades que `faltan`.
 */
export function cuentaRegresiva(desde: FechaISO | Date, hasta: FechaISO | Date): string {
  const a = typeof desde === 'string' ? Date.parse(desde) : desde.getTime();
  const b = typeof hasta === 'string' ? Date.parse(hasta) : hasta.getTime();
  if (b - a < 60 * 60 * 1000) return 'Falta menos de una hora';
  const texto = faltan(desde, hasta);
  return texto.startsWith('1 ') ? `Falta ${texto}` : `Faltan ${texto}`;
}

/** Tiempo que falta en palabras: «45 días», «3 horas», «12 minutos». */
export function faltan(desde: FechaISO | Date, hasta: FechaISO | Date): string {
  const a = typeof desde === 'string' ? Date.parse(desde) : desde.getTime();
  const b = typeof hasta === 'string' ? Date.parse(hasta) : hasta.getTime();
  const min = Math.max(0, Math.floor((b - a) / 60000));
  if (min >= 60 * 24) return cantidad(Math.floor(min / (60 * 24)), 'día');
  if (min >= 60) return cantidad(Math.floor(min / 60), 'hora');
  return cantidad(min, 'minuto');
}

/**
 * Qué se puede decir de las garantías de una rifa. Si la fuente no lo dice, «cinco» solo cuando todo está cumplido
 * y hay número de autorización; ante cualquier duda, «verificada», que es lo que menos promete.
 */
export function nivelDe(rifa: Pick<Rifa, 'garantias' | 'nivel'>): NivelRifa {
  if (rifa.nivel) return rifa.nivel;
  const g = rifa.garantias;
  return g.rifadorVerificado && g.premioVerificado && g.autorizacion && g.polizaVigente && g.derechosPagados ? 'cinco' : 'verificada';
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

/** «15 ene»: la fecha corta de las cifras grandes. El año va en el texto completo. */
export function diaMes(valor: FechaISO | Date): string {
  const p = partesColombia(valor);
  return `${p.dia} ${MESES[p.mes - 1]}`;
}
