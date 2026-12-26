/**
 * Reserva de números, temporizador y número ganador. Lógica pura, sin reloj propio:
 * quien la usa pasa la hora actual.
 */
import type { FechaISO, Pesos, ReglaSorteo } from '../tipos';
import { cifrasEntero, numeroBoleto } from './formato';

/**
 * La reserva dura 10 minutos (norma, A-03). Es el valor por defecto: la duración vigente la dicen
 * `repositorio.parametros().reservaMinutos` y el vencimiento de cada reserva.
 */
export const DURACION_RESERVA_MS = 10 * 60 * 1000;

/** Máximo de números por compra, el mismo de la API (`max_numeros_por_compra`). */
export const MAXIMO_NUMEROS = 100;

export function venceReserva(creada: FechaISO | Date): Date {
  const ms = typeof creada === 'string' ? Date.parse(creada) : creada.getTime();
  return new Date(ms + DURACION_RESERVA_MS);
}

export function segundosRestantes(vence: FechaISO | Date, ahora: Date): number {
  const ms = (typeof vence === 'string' ? Date.parse(vence) : vence.getTime()) - ahora.getTime();
  return Math.max(0, Math.ceil(ms / 1000));
}

export function reservaVencida(vence: FechaISO | Date, ahora: Date): boolean {
  return segundosRestantes(vence, ahora) === 0;
}

/** 462 → «07:42». */
export function temporizador(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const m = Math.floor(s / 60);
  return `${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}

/** Nombre accesible para lectores de pantalla: «7 minutos y 42 segundos». */
export function temporizadorHablado(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const m = Math.floor(s / 60);
  const r = s % 60;
  const min = `${m} ${m === 1 ? 'minuto' : 'minutos'}`;
  const seg = `${r} ${r === 1 ? 'segundo' : 'segundos'}`;
  if (m === 0) return seg;
  if (r === 0) return min;
  return `${min} y ${seg}`;
}

/** Último minuto: el temporizador se marca para avisar. */
export function reservaPorVencer(segundos: number): boolean {
  return segundos > 0 && segundos <= 60;
}

export function total(precio: Pesos, cantidadNumeros: number): Pesos {
  return precio * cantidadNumeros;
}

/** Cifras del premio mayor en las loterías de Colombia. */
export const CIFRAS_PREMIO_MAYOR = 4;
/** Cifras de la serie. */
export const CIFRAS_SERIE = 3;

/** Cifras del resultado que cuentan: las de (cantidad − 1). 100 → 2, 1.000 → 3, 100.000 → 5. */
export function cifrasQueCuentan(cantidad: number): number {
  return cifrasEntero(Math.max(0, cantidad - 1));
}

const soloCifras = (t: string | undefined) => (t ?? '').replace(/\D/g, '');

function textoCifras(n: number, total: number, de: string): string {
  if (n >= total) return `las ${n} cifras ${de}`;
  if (n === 1) return `la última cifra ${de}`;
  return `las ${n} últimas cifras ${de}`;
}

/**
 * Regla del sorteo de una rifa. Si cuentan más cifras que las del premio mayor, se escriben juntos
 * la serie y el premio mayor (en ese orden) y cuentan las últimas cifras de ese número.
 * Con premio mayor de 4 cifras y serie de 3, el máximo es de 7 cifras (10.000.000 de boletos).
 */
export function reglaSorteo(cantidad: number): ReglaSorteo {
  const cuentan = cifrasQueCuentan(cantidad);
  const maximo = CIFRAS_PREMIO_MAYOR + CIFRAS_SERIE;
  if (cuentan > maximo) {
    throw new Error(`Con la serie y el premio mayor solo alcanzan ${maximo} cifras; esta rifa necesita ${cuentan}.`);
  }
  const usaSerie = cuentan > CIFRAS_PREMIO_MAYOR;
  const descripcion = usaSerie
    ? `Se escriben juntos la serie y el premio mayor, en ese orden, y cuentan las ${cuentan} últimas cifras: ${textoCifras(cuentan - CIFRAS_PREMIO_MAYOR, CIFRAS_SERIE, 'de la serie')} y las ${CIFRAS_PREMIO_MAYOR} cifras del premio mayor.`
    : `Cuentan ${textoCifras(cuentan, CIFRAS_PREMIO_MAYOR, 'del premio mayor')}. La serie no cuenta.`;
  return { cifrasQueCuentan: cuentan, usaSerie, descripcion };
}

/**
 * Número ganador. Premio mayor «4058» con 2 cifras que cuentan → «0058»;
 * serie «117» y premio mayor «4058» con 5 cifras que cuentan → «74058».
 */
export function numeroGanador(
  premioMayor: string,
  serie: string | undefined,
  cuentan: number,
  cifras = 4,
): string {
  const premio = soloCifras(premioMayor);
  const base = cuentan > premio.length ? soloCifras(serie) + premio : premio;
  if (base.length < cuentan) {
    throw new Error(`Faltan cifras para el número ganador: cuentan ${cuentan} y solo hay ${base.length}.`);
  }
  return numeroBoleto(base.slice(-cuentan), cifras);
}

/**
 * Explica cómo sale el número ganador, p. ej.:
 * «Premio mayor 4058, serie 117. Cuentan la última cifra de la serie (7) y las 4 cifras del premio mayor (4058). Gana el 74058.»
 */
export function explicarGanador(
  premioMayor: string,
  serie: string | undefined,
  cuentan: number,
  cifras = 4,
): string {
  const ganador = numeroGanador(premioMayor, serie, cuentan, cifras);
  const premio = soloCifras(premioMayor);
  const s = soloCifras(serie);
  const encabezado = s ? `Premio mayor ${premio}, serie ${s}.` : `Premio mayor ${premio}.`;
  if (cuentan > premio.length) {
    const deSerie = cuentan - premio.length;
    return `${encabezado} Cuentan ${textoCifras(deSerie, s.length, 'de la serie')} (${s.slice(-deSerie)}) y ${textoCifras(premio.length, premio.length, 'del premio mayor')} (${premio}). Gana el ${ganador}.`;
  }
  const serieNoCuenta = s ? ' La serie no cuenta.' : '';
  return `${encabezado} Cuentan ${textoCifras(cuentan, premio.length, 'del premio mayor')} (${premio.slice(-cuentan)}).${serieNoCuenta} Gana el ${ganador}.`;
}

/** Elige `n` números disponibles al azar. `azar` permite pruebas repetibles. */
export function alAzar(disponibles: string[], n: number, azar: () => number = Math.random): string[] {
  const copia = [...disponibles];
  const elegidos: string[] = [];
  while (elegidos.length < n && copia.length > 0) {
    const i = Math.floor(azar() * copia.length);
    const [elegido] = copia.splice(i, 1);
    if (elegido !== undefined) elegidos.push(elegido);
  }
  return elegidos.sort();
}

/**
 * Las ventas cierran a las 18:00 del día del sorteo (acuerdo viejo de compradores).
 * @deprecated La norma (A-01) cierra un día hábil antes del sorteo: `cierreVentasNorma`. La fecha real de cada
 * rifa es `Rifa.cierreVentas`, que calcula el backend.
 */
export function cierreVentas(fechaSorteo: FechaISO): FechaISO {
  return `${fechaSorteo.slice(0, 10)}T18:00:00-05:00`;
}

/** Día anterior hábil (sin sábados, domingos ni los `festivos` AAAA-MM-DD) a una fecha AAAA-MM-DD. */
export function diaHabilAnterior(dia: string, festivos: readonly string[] = []): string {
  const d = new Date(`${dia.slice(0, 10)}T12:00:00Z`);
  do {
    d.setUTCDate(d.getUTCDate() - 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || festivos.includes(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

/**
 * Cierre de ventas de la norma (A-01): el día hábil anterior al del sorteo, a `hora` (por defecto, la hora del
 * sorteo). Solo para el ejemplo y para explicar la regla: la fecha real la calcula el backend con los festivos.
 */
export function cierreVentasNorma(fechaSorteo: FechaISO, opciones: { hora?: string; festivos?: readonly string[] } = {}): FechaISO {
  const hora = opciones.hora ?? (/T(\d{2}:\d{2})/.exec(fechaSorteo)?.[1] ?? '18:00');
  return `${diaHabilAnterior(fechaSorteo.slice(0, 10), opciones.festivos)}T${hora}:00-05:00`;
}

export function ventasAbiertas(cierre: FechaISO, ahora: Date): boolean {
  return ahora.getTime() < Date.parse(cierre);
}
