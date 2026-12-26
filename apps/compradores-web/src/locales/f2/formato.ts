/**
 * Textos armados del flujo 2 que no están en @clover/datos-compradores (presentación pura).
 * Si el paquete los suma, se cambian aquí por los suyos.
 */
import { cuentaRegresiva, type EstadoBoleto, type Rifa } from '@clover/datos-compradores';

const UNA_HORA = 60 * 60 * 1000;
const UN_DIA = 24 * UNA_HORA;
const dos = (n: number) => n.toString().padStart(2, '0');

/**
 * Cuenta regresiva de comp/f2: «Faltan N días» («Falta 1 día»), «Faltan HH:MM:SS» en las últimas 24 horas,
 * «Sorteo en curso» a la hora del sorteo (la primera hora) y «Confirmando el resultado» después.
 */
export type Cuenta =
  | { tipo: 'dias'; antes: string; cifra: string; despues: string }
  | { tipo: 'horas'; antes: string; cifra: string; despues: '' }
  | { tipo: 'curso' | 'confirmando'; texto: string };

export function cuentaDelSorteo(fechaSorteo: string, ahora: Date): Cuenta {
  const ms = Date.parse(fechaSorteo) - ahora.getTime();
  if (ms >= UN_DIA) {
    // «Faltan 45 días» / «Falta 1 día» del paquete, partido para resaltar la cifra.
    const m = cuentaRegresiva(ahora, fechaSorteo).match(/^(\S+ )(\d+)( .*)$/);
    return { tipo: 'dias', antes: m?.[1] ?? '', cifra: m?.[2] ?? '', despues: m?.[3] ?? '' };
  }
  if (ms > 0) {
    const s = Math.floor(ms / 1000);
    return { tipo: 'horas', antes: 'Faltan ', cifra: `${dos(Math.floor(s / 3600))}:${dos(Math.floor((s % 3600) / 60))}:${dos(s % 60)}`, despues: '' };
  }
  if (-ms < UNA_HORA) return { tipo: 'curso', texto: 'Sorteo en curso' };
  return { tipo: 'confirmando', texto: 'Confirmando el resultado' };
}

export function textoCuenta(c: Cuenta): string {
  return 'texto' in c ? c.texto : `${c.antes}${c.cifra}${c.despues}`;
}

/** Días enteros que quedan hasta `hasta` (al menos 0). */
export function diasHasta(hasta: string, ahora: Date): number {
  return Math.max(0, Math.floor((Date.parse(hasta) - ahora.getTime()) / UN_DIA));
}

export const TEXTO_ESTADO: Record<EstadoBoleto, string> = {
  en_venta: 'En venta',
  sorteo_pendiente: 'Sorteo pendiente',
  ganador: 'Ganador',
  no_ganador: 'No ganador',
};

/**
 * Nombre corto del premio con su artículo, para frases de comp/f2 («la nevera», «la moto», «el iPhone»).
 * Regla sencilla sobre la primera palabra del nombre.
 */
export function premioCorto(rifa: Pick<Rifa, 'nombre' | 'premioCorto'>): string {
  if (rifa.premioCorto) return rifa.premioCorto;
  // «Combo: nevera, televisor y celular» → «el combo».
  const primera = (rifa.nombre.split(' ')[0] ?? rifa.nombre).replace(/[:,]$/, '');
  const palabra = /^[a-z][A-Z]/.test(primera) ? primera : primera.toLowerCase();
  return `${/a$/i.test(primera) ? 'la' : 'el'} ${palabra}`;
}

/** El premio se nombra en femenino: «la nevera» sí, «el carro» no. */
const enFemenino = (rifa: Pick<Rifa, 'nombre' | 'premioCorto'>) => premioCorto(rifa).startsWith('la ');

/** Pone un adjetivo o participio («nuevo», «tuyo») en el género del premio. */
export function segunPremio(rifa: Pick<Rifa, 'nombre' | 'premioCorto'>, enMasculino: string): string {
  return enFemenino(rifa) ? enMasculino.replace(/o$/, 'a') : enMasculino;
}

/** «la recibí» o «lo recibí»: el pronombre que reemplaza al premio. */
export function pronombrePremio(rifa: Pick<Rifa, 'nombre' | 'premioCorto'>): 'la' | 'lo' {
  return enFemenino(rifa) ? 'la' : 'lo';
}

/** «Premio de la nevera», «Premio del carro». */
export function premioDe(rifa: Pick<Rifa, 'nombre' | 'premioCorto'>): string {
  return `Premio de ${premioCorto(rifa)}`.replace('de el ', 'del ');
}

export function mayuscula(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Cierra la frase sin repetir el punto de «S.A.S.». */
export function conPunto(t: string): string {
  return t.endsWith('.') ? t : `${t}.`;
}

/** «Entre 09:00 y 12:00» → «entre 09:00 y 12:00». */
export function minuscula(t: string): string {
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/** «las 3 últimas cifras», «la última cifra». */
export function ultimasCifras(n: number): string {
  return n === 1 ? 'la última cifra' : `las ${n} últimas cifras`;
}
